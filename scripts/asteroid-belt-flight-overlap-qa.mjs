// Compare actual render buffers with solar activity enabled. See the same environment
// variables as asteroid-belt-flight-performance-qa.mjs.
// Set QA_CAPTURE_IMAGES=1 to keep reviewable PNG screenshots beside the report.
import { createRequire } from 'node:module';
import { mkdir,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const out=process.env.QA_OUTPUT_DIR||'./qa-output/asteroid-belt-flight';
const captureImages=process.env.QA_CAPTURE_IMAGES==='1';
await mkdir(out,{recursive:true});
const results={conditions:{view:[1440,900],dpr:1,path:'/?capture&t=3 (solar activity on)',backend:'ANGLE SwiftShader',sampling:'same fixed sim 3s; two equal consecutive RGBA hashes'},runs:{}};
for(const [key,url,commit] of [['baseline',(process.env.QA_BASELINE_URL||'http://127.0.0.1:4266').replace(/\/$/,''),process.env.QA_BASELINE_COMMIT||null],['candidate',(process.env.QA_URL||'http://127.0.0.1:4267').replace(/\/$/,''),process.env.QA_COMMIT||null]]){
 const browser=await chromium.launch({...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2']});
 const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
 await page.addInitScript(()=>{let renderer;Object.defineProperty(window,'__renderer',{configurable:true,get:()=>renderer,set(v){renderer=v;v.setAnimationLoop=()=>{}}});});
 const run={commit,url,browser:browser.version(),errors:[],views:{}};results.runs[key]=run;
 page.on('pageerror',e=>run.errors.push(e.message));
 page.on('response',r=>{if(new URL(r.url()).origin===url&&r.status()>=400)run.errors.push(r.status()+' '+r.url());});
 try {
 await page.goto(url+'/?capture&t=3',{waitUntil:'domcontentloaded',timeout:90000});await page.waitForFunction(()=>window.__SCENE_READY__&&window.__renderer,undefined,{timeout:90000});
 const digest=()=>page.evaluate(async()=>{window.__render();const gl=window.__renderer.getContext();const bytes=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,bytes);return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')});
 for(const view of ['home','saturnClose','sun','cometTails','homeAfterComet']) {
   await page.evaluate(view=>{window.__views[view==='homeAfterComet'?'home':view]();window.__seek(3)},view);
   await page.waitForLoadState('networkidle',{timeout:90000});
   let previous=await digest(),hash=null;
   for(let i=0;i<10;i++){await page.waitForTimeout(120);let h=await digest();if(h===previous){hash=h;break;}previous=h}
   assert.ok(hash,view+' scene did not stabilize');
   run.views[view]=await page.evaluate(()=>{const g=window.__scene.getObjectByName('asteroid-belt'),s=window.__dbgState();let visible=null;if(g){visible=true;let node=g;while(node){if(!node.visible)visible=false;node=node.parent}}return {visible,groupVisible:g?.visible??null,parentVisible:g?.parent.visible??null,cometActive:s.comet.observation?.active,orbital:s.simOrbit,calls:s.calls}});
   run.views[view].hash=hash;
   if(captureImages)await page.screenshot({path:join(out,key+'-'+view+'.png')});
   console.log(key,view,JSON.stringify(run.views[view]));
 }
 if(key==='candidate'){
  run.orbitToggle=await page.evaluate(()=>{const g=window.__scene.getObjectByName('asteroid-belt'),b=document.getElementById('orbitT'),before={orbit:b.getAttribute('aria-pressed'),belt:g.visible};b.click();const after={orbit:b.getAttribute('aria-pressed'),belt:g.visible};b.click();return {before,after,restored:b.getAttribute('aria-pressed')}});
  run.windOverview=await page.evaluate(()=>{document.getElementById('wind-toggle').click();window.__views.home();window.__seek(3);const s=window.__dbgState(),g=window.__scene.getObjectByName('asteroid-belt');return {windEnabled:s.wind.enabled,overviewActive:s.wind.overviewActive,visible:g.visible&&g.parent.visible,belt:s.asteroidBelt}});
  if(captureImages)await page.screenshot({path:join(out,'candidate-wind-overview.png')});
  console.log(key,'orbit',run.orbitToggle,'wind',run.windOverview);
 }
 assert.deepEqual(run.errors,[],'Browser errors');
 }catch(err){run.failure=err.stack;console.error(err);process.exitCode=1}
 finally {await browser.close();await writeFile(join(out,'flight-overlap.json'),JSON.stringify(results,null,2)+'\n')}
}
results.hashComparison=Object.fromEntries(Object.keys(results.runs.baseline.views).map(view=>[view,results.runs.baseline.views[view].hash===results.runs.candidate.views[view]?.hash]));
try {
  const b=results.runs.baseline.views,c=results.runs.candidate.views;
  for (const view of ['saturnClose','sun','cometTails']) {
    assert.equal(c[view].hash,b[view].hash,view+' canvas changed');
    assert.equal(c[view].calls,b[view].calls,view+' draw calls changed');
    assert.equal(c[view].visible,false,view+' belt must be hidden');
  }
  assert.equal(c.home.visible,true);
  assert.equal(c.homeAfterComet.visible,true);
  assert.equal(c.homeAfterComet.hash,c.home.hash,'Home must return to the same view');
  assert.notEqual(c.home.hash,b.home.hash,'Visible belt must change home');
  const {orbitToggle,windOverview}=results.runs.candidate;
  assert.deepEqual(orbitToggle,{before:{orbit:'true',belt:true},after:{orbit:'false',belt:true},restored:'true'});
  assert.equal(windOverview.windEnabled,true);
  assert.equal(windOverview.overviewActive,true);
  assert.equal(windOverview.visible,true);
} catch(error) {
  results.failure=error.message;
  console.error(error);
  process.exitCode=1;
}
await writeFile(join(out,'flight-overlap.json'),JSON.stringify(results,null,2)+'\n');
