// Cold mobile production check. The optional paused renderer isolates memory
// ownership on a software GPU; in that mode no full-scene FPS claim is valid.
import { createRequire } from 'node:module';
import { writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const out = process.env.QA_OUTPUT_DIR || '/tmp/solar-textures';
const base = process.env.QA_URL || 'http://127.0.0.1:4173/';
const paused = process.env.QA_PAUSE_RENDER === '1';
const dpr = Number(process.env.QA_DPR || 1);
const ids = ['earth','moon','mars','jupiter','saturn','sun','europa','pluto'];
const report = { base, paused, dpr, runs: [], errors: [] };
await mkdir(out, { recursive: true });
const save = () => writeFile(join(out,'textures.json'), JSON.stringify(report,null,2));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try {
  const p = await browser.newPage({ isMobile:true, hasTouch:true, viewport:{width:390,height:844},
    deviceScaleFactor:dpr, reducedMotion:'reduce' });
  p.setDefaultTimeout(180000);
  p.on('pageerror',error => report.errors.push(error.message));
  p.on('response',r => { if (r.status() >= 400) report.errors.push([r.status(),r.url()]); });
  await p.addInitScript(freeze => {
    performance.setResourceTimingBufferSize(4000);
    let renderer;
    window.uploadFrames = [];
    // Record durations from the start of an upload frame to the next animation
    // frame, including scheduling delays. These are not GPU query timings.
    Object.defineProperty(window,'__renderer',{configurable:true,get:()=>renderer,set:r=>{
      renderer=r;
      const init = r.initTexture.bind(r);
      r.initTexture = texture => {
        const t = document.timeline.currentTime;
        requestAnimationFrame(next=>window.uploadFrames.push({t,ms:next-t}));
        return init(texture);
      };
      if (freeze) r.setAnimationLoop = fn => { window.frameForQA=fn; };
    }});
  },paused);
  await p.goto(base, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#introGo.show:enabled');
  await p.evaluate(()=>document.querySelector('#introGo').click());
  await p.waitForSelector('#intro',{ state:'detached' });
  if (paused) await p.evaluate(()=>window.frameForQA?.(performance.now()));
  await p.waitForLoadState('networkidle');
  report.loading = await p.evaluate(()=>{
    const resources = performance.getEntriesByType('resource');
    const images = resources.filter(x=>/\.(?:png|webp|jpe?g|avif)(?:\?|$)/i.test(x.name));
    const marks = Object.fromEntries(performance.getEntriesByType('mark').filter(x=>x.name.startsWith('solar-')).map(x=>[x.name,x.startTime]));
    const button = marks['solar-start-enabled'];
    const bytes = entries => entries.reduce((sum,x)=>sum+x.transferSize,0);
    return { navigationStart:0, marks,
      imageBytesComplete:bytes(images.filter(x=>x.responseEnd<=button)),
      imageBytesStarted:bytes(images.filter(x=>x.startTime<=button)),
      cockpitBytes:bytes([...resources,...performance.getEntriesByType('navigation')]),
      large:images.filter(x=>x.name.includes('/hires/')).map(x=>new URL(x.name).pathname) };
  });
  const snapshot = async id => {
    await p.evaluate(target=>target ? window.__select(target) : window.__overview(),id);
    await p.waitForLoadState('networkidle');
    // Allow queued initTexture callbacks and the last shader mix to settle.
    await p.evaluate(async ()=>{
      for(let i=0;i<5;i++) await new Promise(resolve=>requestAnimationFrame(resolve));
    });
    await p.waitForTimeout(350);
    return p.evaluate(ids=>{
      const state = window.__dbgState();
      const maps = {};
      function read(key,texture) {
        const img = texture?.image;
        if (!img?.width || !img.src) return;
        maps[key] = {width:img.width,path:new URL(img.src).pathname,uuid:texture.uuid};
      }
      window.__scene.traverse(o=>{
        const body = o.userData.bodyId;
        if (!o.isMesh || !ids.includes(body) || !o.material.map) return;
        read(body+'.day',o.material.map);
        read(body+'.bump',o.material.bumpMap);
        if (body==='earth') {
          read(body+'.night',o.material.userData.nightMap?.value);
          for (const sibling of o.parent.children) read(body+'.clouds',sibling.material?.alphaMap);
        }
        if (body==='saturn') for (const sibling of o.parent.children) {
          if (sibling.userData.detailMask) read(body+'.ring',sibling.material?.map);
        }
      });
      return { current:state.currentId, quality:state.quality, store:state.surfaceTextures, maps };
    },ids);
  };
  report.initial = await snapshot(null);
  for (let i=0;i<3;i++) {
    const cycle = { samples:[] };
    report.runs.push(cycle);
    for (const id of ids) {
      const visit = await snapshot(id);
      const slots = Object.entries(visit.maps).filter(([key])=>key.startsWith(id+'.'));
      const promoted = slots.filter(([key,x])=>x.width > (report.initial.maps[key]?.width || 0)).map(([key])=>key);
      cycle.samples.push({ id, promoted, ...visit });
      if (paused) assert.ok(promoted.includes(id+'.day'),id+' surface was not upgraded');
      assert.equal(visit.current,id);
      assert.ok(visit.maps[id+'.day'],id+' has no map');
    }
    cycle.end = await snapshot(null);
    cycle.delta = cycle.end.store.bytes - report.initial.store.bytes;
    cycle.restored = Object.fromEntries(Object.entries(report.initial.maps)
      .map(([key,x])=>[key,x.uuid===cycle.end.maps[key]?.uuid]));
    // Multiple material slots can share one image, e.g. lunar bump and albedo.
    cycle.upgradedPaths = [...new Set(cycle.samples.flatMap(visit=>
      visit.promoted.map(key=>visit.maps[key].path)))];
    cycle.restored['pluto.day'] = cycle.end.maps['pluto.day']?.path.endsWith('/system/tex/pluto.webp');
    await save();
    assert.equal(cycle.end.current,null);
    assert.ok(Math.abs(cycle.delta)<=5*1024*1024, 'residual map bytes '+cycle.delta);
    assert.ok(Object.values(cycle.restored).every(Boolean),JSON.stringify(cycle.restored));
  }
  report.uploads = await p.evaluate(()=>{
    const samples = window.uploadFrames.map(x=>x.ms).sort((a,b)=>a-b);
    return { count:samples.length, p95Ms:samples[Math.ceil(samples.length*.95)-1], longestMs:samples.at(-1),
      distinctFrames:new Set(window.uploadFrames.map(x=>x.t)).size,
      requests:performance.getEntriesByType('resource').filter(x=>/\.(?:webp|png|jpg)(?:\?|$)/i.test(x.name))
        .map(x=>({ms:x.startTime,path:new URL(x.name).pathname,bytes:x.transferSize})) };
  });
  console.log(report.loading,report.runs.map(x=>x.delta),report.uploads.count,report.uploads.p95Ms,report.uploads.longestMs);
  const marks = ['solar-images-ready','solar-start-enabled','solar-first-input','solar-cockpit-first-frame'];
  for (const [index,key] of marks.entries()) {
    assert.ok(Number.isFinite(report.loading.marks[key]),'missing '+key);
    if (index) assert.ok(report.loading.marks[key]>=report.loading.marks[marks[index-1]],key);
  }
  assert.ok(report.loading.imageBytesStarted>0 && report.loading.imageBytesStarted<=1100000);
  assert.ok(report.loading.cockpitBytes<=4000000);
  assert.deepEqual(report.loading.large,[]);
  assert.ok(report.uploads.count>0);
  assert.equal(report.uploads.count,report.uploads.distinctFrames);
  assert.deepEqual(report.errors,[]);
} finally {
  await save();
  await browser.close();
}
