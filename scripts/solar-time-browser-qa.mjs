// Run on the production build. Use a fresh browser context for each viewport.
// A fixed clock and paused loop are used solely for snapshots, not FPS claims.
import { createRequire } from 'node:module';
import { writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const output = process.env.QA_OUTPUT_DIR || '/tmp/solar-time-browser';
const base = process.env.QA_URL || 'http://127.0.0.1:4173/';
const widths = (process.env.QA_WIDTHS || '390,1280,844,1920,320').split(',').map(Number);
const height = {390:844,1280:800,844:390,1920:1080,320:568};
const report = {base, screenshots:process.env.QA_PICTURES!=='0', runs:[], errors:[]};
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader',
    '--enable-unsafe-swiftshader','--disable-gpu-watchdog'],
});
await mkdir(output,{recursive:true});
const save = () => writeFile(join(output,'report.json'),JSON.stringify(report,null,2));
async function check(width) {
  const mobile = width < 1000;
  const run = {width,height:height[width],errors:[]};
  report.runs.push(run);
  const p = await browser.newPage({viewport:{width,height:height[width]},deviceScaleFactor:Number(process.env.QA_DPR||1),
    isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',locale:'ko-KR',timezoneId:'Asia/Seoul'});
  p.setDefaultTimeout(120000);
  p.on('pageerror',error=>run.errors.push(error.message));
  p.on('response',r=>{ if(r.status()>=400) run.errors.push(r.url()+' '+r.status()); });
  const shot = name => report.screenshots && p.screenshot({path:join(output,width+'-'+name+'.png'),scale:'css',timeout:60000});
  await p.addInitScript(()=>{
    performance.setResourceTimingBufferSize(2000);
    const observer = new MutationObserver(()=>{
      if (document.querySelector('#introGo.show:enabled')) {
        window.firstReady=performance.now();
        observer.disconnect();
      }
    });
    observer.observe(document,{attributes:true,subtree:true,attributeFilter:['class','disabled']});
    // Same initial application path and real WebGL, but freeze between UI actions.
    let renderer;
    Object.defineProperty(window,'__renderer',{configurable:true,get:()=>renderer,set:r=>{
      renderer=r;
      r.setAnimationLoop=fn=>{window.frameForQA=fn;};
    }});
  });
  try {
    await p.goto(base,{waitUntil:'domcontentloaded'});
    await p.waitForSelector('#introGo.show:enabled');
    await shot('intro');
    await p.evaluate(()=>document.querySelector('#introGo').click());
    await p.waitForSelector('#intro',{state:'detached'});
    await p.evaluate(()=>window.frameForQA?.(performance.now()));
    await p.waitForLoadState('networkidle');
    run.loading=await p.evaluate(()=>{
      const files=performance.getEntriesByType('resource');
      const initial=files.filter(x=>x.startTime<=window.firstReady && /\.(?:webp|png|avif|jpe?g)(?:\?|$)/i.test(x.name));
      const total=(items,field)=>items.reduce((n,f)=>n+f[field],0);
      return {
        buttonMs:window.firstReady, initialBytes:total(initial,'encodedBodySize'),
        initialFiles:initial.map(x=>new URL(x.name).pathname),
        transferBytes:total(files,'transferSize'), high:files.filter(x=>x.name.includes('/hires/')).map(x=>x.name),
        quality:window.__dbgState().quality,
      };
    });
    await save();
    await shot('flight');
    const checkSettings=()=>p.evaluate(()=>{
      const el=id=>document.getElementById(id);
      el('navSettings').click();
      el('orbitT').click();
      el('labelT').click();
      el('solar-constellations').click();
      const version=el('solar-version').textContent;
      const value=JSON.parse(localStorage.getItem('movingSolarSystem.display.v1'));
      el('solar-reset').click();
      const reset=JSON.parse(localStorage.getItem('movingSolarSystem.display.v1'));
      el('spd').value='3';
      el('spd').dispatchEvent(new Event('input'));
      el('solar-speed-reset').click();
      const speed=el('spd').value;
      el('solar-perf-toggle').click();
      const perf=!!el('st-perf');
      el('solar-perf-toggle').click();
      return {version,value,reset,speed,perf,off:!el('st-perf')};
    });
    run.settings=await checkSettings();
    await shot('settings');
    await p.evaluate(()=>{document.getElementById('close-panel').click();document.getElementById('navOverview').click();window.frameForQA?.(performance.now()+2000);});
    await shot('overview');
    const s=run.settings;
    assert.equal(s.value.labelT,false);
    assert.equal(s.value.orbitT,false);
    assert.equal(s.value.constellations,true);
    assert.equal(s.reset.labelT,true);
    assert.equal(s.reset.orbitT,true);
    assert.equal(s.reset.constellations,false);
    assert.equal(s.speed,'1');
    assert.ok(s.perf&&s.off);
    assert.ok(run.loading.initialBytes>0 && run.loading.initialBytes<=1100000, JSON.stringify(run.loading));
    if(mobile) assert.deepEqual(run.loading.high,[]);
    assert.deepEqual(run.errors,[]);
  } finally {
    await save();
    await p.close();
  }
}
try {
  for(const w of widths) {
    try {await check(w);}
    catch(error){ report.errors.push([w,error.message]); console.error(w,error); }
    await save();
  }
} finally {await browser.close();}
if(report.errors.length) process.exitCode=1;
console.log(output,report.errors);
