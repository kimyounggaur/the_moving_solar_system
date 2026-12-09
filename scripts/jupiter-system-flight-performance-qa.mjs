// Serve built baseline and candidate checkouts on separate ports with npm run preview.
// QA_BASELINE_URL=http://127.0.0.1:4266 QA_URL=http://127.0.0.1:4267
// QA_BASELINE_COMMIT=<baseline SHA> QA_COMMIT=<candidate SHA>
// QA_OUTPUT_DIR=./qa-output/jupiter-system-flight node scripts/jupiter-system-flight-performance-qa.mjs
// Set PLAYWRIGHT_MODULE and CHROMIUM_EXECUTABLE if using a separately installed browser.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output = process.env.QA_OUTPUT_DIR || './qa-output/jupiter-system-flight';
await mkdir(output,{recursive:true});
const cases = [
  ['baseline', (process.env.QA_BASELINE_URL || 'http://127.0.0.1:4266').replace(/\/$/,''), process.env.QA_BASELINE_COMMIT || null],
  ['candidate', (process.env.QA_URL || 'http://127.0.0.1:4267').replace(/\/$/,''), process.env.QA_COMMIT || null],
];
const frames=30,warmups=12;
const args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2'];
const report={generatedAt:new Date().toISOString(),conditions:{viewport:{width:1440,height:900,deviceScaleFactor:1},capture:'?capture&t=3&solar=off',backend:'ANGLE SwiftShader',simSecondsSampling:'3 + i/60; fixed 1x simulation at 60 simulated samples/second; identical absolute timestamps in each view',warmups,frames,launchArgs:args,timing:'performance.now() around synchronous window.__seek(t). cpuSubmissionMs includes scene updates + render submission + QA hook; syncedMs adds full GPU pipeline completion via 1x1 readPixels, not display FPS. RAF disabled as in existing baseline capture. Software renderer, headless, shared host; do not extrapolate to real mobile GPU.'},runs:{}};
for(const [key,url,commit] of cases) {
 const browser=await chromium.launch({...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args});
 const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',message=>{if(message.type()==='error'&&/THREE\.WebGLProgram|shader error|VALIDATE_STATUS/i.test(message.text()))errors.push(message.text());});
 page.on('response',r=>{if(new URL(r.url()).origin===url&&r.status()>=400)errors.push(r.status()+' '+r.url());});
 await page.addInitScript(()=>{let renderer; Object.defineProperty(window,'__renderer',{configurable:true,get:()=>renderer,set(value){renderer=value;value.setAnimationLoop=()=>{};}});});
 try {
  const run={commit,url,browser:browser.version(),views:{},errors};
  report.runs[key]=run;
  await page.goto(url+report.conditions.capture,{waitUntil:'domcontentloaded',timeout:90000});
  await page.waitForFunction(()=>window.__SCENE_READY__&&window.__views&&window.__renderer,undefined,{timeout:90000});
  run.glInfo=await page.evaluate(()=>{const gl=window.__renderer.getContext(), ext=gl.getExtension('WEBGL_debug_renderer_info'); return {renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),vendor:ext?gl.getParameter(ext.UNMASKED_VENDOR_WEBGL):gl.getParameter(gl.VENDOR),drawingBufferWidth:gl.drawingBufferWidth,drawingBufferHeight:gl.drawingBufferHeight,quality:window.__dbgState().quality};});
  for(const view of ['home','top','jupiter']) {
   await page.evaluate(view=>{if(view==='jupiter')window.__select(view); else window.__views[view]();window.__seek(3);},view);
   await page.waitForLoadState('networkidle');
   await page.waitForTimeout(350);
   const samples=await page.evaluate(({frames,warmups})=>{
     const renderer=window.__renderer,gl=renderer.getContext(),pixel=new Uint8Array(4),samples=[];
     for(let i=-warmups;i<frames;i++){
       const time=3+i/60;
       const t0=performance.now();window.__seek(time);const t1=performance.now();
       gl.readPixels(720,450,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);const t2=performance.now();
       if(i>=0)samples.push({simSeconds:time,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,cpuSubmissionMs:t1-t0,syncedMs:t2-t0});
     }
     return samples;
   },{frames,warmups});
   const stats=field=>{const arr=samples.map(s=>s[field]).sort((a,b)=>a-b);return {min:arr[0],median:(arr[14]+arr[15])/2,p95:arr[Math.ceil(.95*arr.length)-1],max:arr.at(-1),mean:arr.reduce((a,b)=>a+b,0)/arr.length};};
   run.views[view]={samples,drawCalls:stats('drawCalls'),cpuSubmissionMs:stats('cpuSubmissionMs'),syncedMs:stats('syncedMs'),triangles:stats('triangles')};
   console.log(key,view,JSON.stringify({drawCalls:run.views[view].drawCalls,ms:run.views[view].syncedMs}));
  }
  if (key === 'candidate') {
    run.guideBudget = await page.evaluate(() => {
      window.__seek(6);
      document.getElementById('native-activities').click();
      window.__render();
      const guide = document.querySelector('[data-jovian-toggle="guides"]');
      if (!guide) throw new Error('Jupiter shadow guide control missing');
      const before = window.__renderer.info.render.calls;
      guide.click();
      window.__render();
      const after = window.__renderer.info.render.calls;
      const state = window.__dbgState().jupiterSystem;
      const result = { before, after, delta: after-before, casting: [...state.casting], guides: state.guides };
      guide.click();
      return result;
    });
    assert.equal(run.guideBudget.delta, 1, 'one draw call for visible shadow guides');
    assert.deepEqual(run.guideBudget.casting, ['io','europa']);
    assert.equal(run.guideBudget.guides, true);
  }
  assert.deepEqual(errors, [], 'Browser errors');
 }catch(err){report.runs[key].failure=err.stack;console.error(err);process.exitCode=1;}
 finally {await browser.close();await writeFile(join(output,'flight-performance.json'),JSON.stringify(report,null,2)+'\n');}
}

// Stage 6 baseline has the same planet/moon geometry with stage 7 ring disabled.
// Stage 7 ring is transparent and uses one pass. Guides are off by default. Timings are observations, not device-independent gates.
try {
  for (const view of ['home','top','jupiter']) {
    const baseline=report.runs.baseline.views[view].samples;
    const candidate=report.runs.candidate.views[view].samples;
    assert.equal(candidate.length,baseline.length);
    for (let i=0;i<baseline.length;i++) {
      assert.equal(candidate[i].simSeconds,baseline[i].simSeconds);
      const delta=candidate[i].drawCalls-baseline[i].drawCalls;
      assert.ok(delta >= 0 && delta <= 1, view+' additional draw-call budget: '+delta);
    }
  }
} catch (error) {
  report.failure=error.message;
  console.error(error);
  process.exitCode=1;
}
await writeFile(join(output,'flight-performance.json'),JSON.stringify(report,null,2)+'\n');
