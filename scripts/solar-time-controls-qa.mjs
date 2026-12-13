// Deterministic control and persistence checks. No claims about GPU timing.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const base=process.env.QA_URL || 'http://127.0.0.1:4173/';
const out=process.env.QA_OUTPUT_DIR || '/tmp/solar-controls';
await mkdir(out,{recursive:true});
const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--enable-webgl','--use-gl=angle',
    '--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-watchdog']});
const report={errors:[],graphics:'WebGL context, manual stepping, draw calls suppressed'};
const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,reducedMotion:'reduce'});
p.setDefaultTimeout(90000);
p.on('pageerror',e=>{report.errors.push(e.message);console.error(e.message);});
await p.addInitScript(()=>{
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw new Error('Denied');}}});
  if(location.search.includes('deny=1')) Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Denied','SecurityError');}});
  let renderer;
  Object.defineProperty(window,'__renderer',{configurable:true,get:()=>renderer,set:r=>{
    renderer=r;
    r.compile=r.render=r.initTexture=()=>{};
    r.compileAsync=async()=>{};
    r.setAnimationLoop=fn=>{window.stepScene=fn;};
  }});
});
const go=async extra=>{
  await p.goto(base+extra,{waitUntil:'domcontentloaded'});
  await p.waitForSelector('#introGo.show:enabled');
  await p.evaluate(()=>document.querySelector('#introGo').click());
  await p.waitForSelector('#intro',{state:'detached'});
  await p.evaluate(()=>window.stepScene(performance.now()));
};
const press=id=>p.evaluate(id=>document.getElementById(id).click(),id);
const profile=mode=>p.evaluate(mode=>{
  const control=document.getElementById('solar-quality-mode');
  control.value=mode;
  control.dispatchEvent(new Event('change',{bubbles:true}));
  return {...window.__dbgState().adaptive,ratio:window.__renderer.getPixelRatio()};
},mode);
try {
  await go('');
  report.pace=await p.evaluate(()=>{
    const now=performance.now();
    window.stepScene(now+2100);
    const idle=window.__dbgState().adaptive.targetFps;
    window.dispatchEvent(new PointerEvent('pointerdown',{pointerId:57}));
    window.stepScene(now+2110);
    window.dispatchEvent(new PointerEvent('pointerup',{pointerId:57}));
    return [idle,window.__dbgState().adaptive.targetFps];
  });
  assert.deepEqual(report.pace,[30,60]);
  await press('navSettings');
  report.fast=await profile('fast');
  assert.equal(report.fast.appliedLevel,3);
  assert.equal(report.fast.ratio,.85);
  await press('solar-constellations');
  await press('solar-perf-toggle');
  await p.evaluate(()=>document.querySelector('#st-perf button').click());
  report.copy=await p.locator('#st-perf input').inputValue();
  assert.match(report.copy,/DPR/);
  await press('solar-perf-toggle');
  assert.equal(await p.locator('#st-perf').count(),0);
  await go('');
  await press('navSettings');
  assert.equal(await p.locator('#solar-constellations').getAttribute('aria-pressed'),'true');
  assert.equal(await p.locator('#solar-quality-mode').inputValue(),'fast');
  assert.equal((await profile('sharp')).ratio,1);
  await press('solar-reset');
  assert.equal(await p.locator('#solar-quality-mode').inputValue(),'auto');
  report.notes=await p.locator('#solar-release-notes li').count();
  assert.equal(report.notes,5);
  await press('close-panel');
  await press('solar-clock-info');
  await p.locator('#rulebook-search').fill('미션 25');
  await p.waitForFunction(()=>document.querySelector('dialog[open]')?.innerText.includes('미션 23~25'));
  report.guide=true;
  await p.keyboard.press('Escape');
  await go('?deny=1');
  report.touch=[];
  for (const [width,height] of [[844,390],[640,360],[390,844],[320,568]]) {
    await p.setViewportSize({width,height});
    await p.waitForFunction(w=>innerWidth===w,width);
    const result=await p.evaluate(async()=>{
      await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
      const rise=document.querySelector('#flight-lift [data-lift="1"]').getBoundingClientRect();
      return Array.from(document.querySelectorAll('#native-rail button'))
        .filter(b=>b.getClientRects().length && getComputedStyle(b).visibility!=='hidden')
        .map(b=>({id:b.id,r:b.getBoundingClientRect()}))
        .filter(({r})=>r.right>rise.left && r.left<rise.right && r.bottom>rise.top && r.top<rise.bottom)
        .map(({id})=>id);
    });
    report.touch.push({width,height,overlap:result});
    assert.deepEqual(result,[]);
  }
  await press('navSettings');
  assert.equal((await profile('fast')).appliedLevel,3);
  await press('solar-reset');
  report.storageDenied=true;
  assert.deepEqual(report.errors,[]);
  report.pass=true;
} finally {
  await writeFile(out+'/results.json',JSON.stringify(report,null,2));
  await b.close();
}
