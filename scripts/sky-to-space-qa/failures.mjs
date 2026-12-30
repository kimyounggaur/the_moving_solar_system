// Run from repository root with Playwright/Chromium installed. A short real
// context-loss test plus lightweight fallback tests, not a GPU benchmark.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const output=process.env.QA_OUTPUT_DIR||'/tmp/sky-failures';
await mkdir(output,{recursive:true});
const server=await createServer({cacheDir:'node_modules/.vite-sky-failures',server:{host:'127.0.0.1',hmr:false,watch:null}});
await server.listen();
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const report={method:'Chromium SwiftShader, actual WebGL context loss, injected draw failure and missing renderer',passed:[],errors:[]};
const url=new URL('scripts/sky-to-space-qa/failures-fixture.html',server.resolvedUrls.local[0]).href;
const expectedCanvas={parent:'original',next:'after',hidden:false,style:'display: block; width: 180px; height: 100px; border: 1px solid red;',size:[180,100],dpr:1,viewport:[3,4,150,80],scissor:[6,5,130,75],scissorTest:true,clearColor:0x123456,clearAlpha:.85};
async function open(options){
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:options.reduced?'reduce':'no-preference'});
 page.setDefaultTimeout(20000);
 page.on('pageerror',e=>report.errors.push(e.message));
 await page.goto(url);await page.waitForFunction(()=>window.ready===true);
 await page.evaluate(options=>window.start(options),options);await page.locator('#earth-ascent').waitFor();
 return page;
}
async function seek(page,h){
 await page.locator('#ascent-slider').evaluate((el,h)=>{el.value=String(h);el.dispatchEvent(new Event('input',{bubbles:true}));},h);
 await page.waitForFunction(h=>Math.abs(Number(document.querySelector('#earth-ascent').dataset.heightM)-h*1000)<12,h);
}
async function exit(page){
 await page.locator('#ascent-exit').click();
 await page.locator('#earth-ascent').waitFor({state:'detached'});
 return page.evaluate(()=>window.waitDone());
}
function verifyCanvas(state){
 // Browser serialization of style ordering is not the contract.
 assert.match(state.style,/width: 180px/);assert.match(state.style,/height: 100px/);assert.match(state.style,/border: 1px solid red/);
 delete state.style;const expected={...expectedCanvas};delete expected.style;assert.deepEqual(state,expected);
}
try{
 const page=await open({gpu:false,reduced:true});
 try{
  assert.equal(await page.locator('#ascent-manual').count(),0);
  await page.locator('#ascent-height-lab').click();await page.locator('#ascent-fallback').waitFor();
  await seek(page,19.7);assert.ok(Math.abs(Number(await page.locator('#earth-ascent').getAttribute('data-sun-visible'))-.5)<.003);
  await page.locator('[data-act=term][data-term=E05]').click();await page.locator('#ascent-principle svg').waitFor();
  await page.locator('[data-act=term][data-term=E11]').click();assert.equal(await page.locator('#ascent-detail-toggle').isDisabled(),true);
  await page.setViewportSize({width:844,height:390});await page.locator('#ascent-slider').waitFor();await seek(page,400);
  assert.ok(Number(await page.locator('#earth-ascent').getAttribute('data-sun-visible'))>.999);
  let done=await exit(page);assert.equal(done.flat,true);assert.equal(done.reason,'exit');
  await page.evaluate(()=>window.start({gpu:false,reduced:true}));await page.locator('#earth-ascent').waitFor();
  await page.evaluate(()=>window.abortLesson());await page.locator('#earth-ascent').waitFor({state:'detached'});
  done=await page.evaluate(()=>window.waitDone());assert.equal(done.reason,'abort');
  report.passed.push('missing WebGL · reduced motion · static SVG · exact sun geometry · rotation/resize · reentry · abort');
 }finally{await page.close();}
 const failed=await open({gpu:true,fault:true});
 try{
  await failed.waitForFunction(()=>document.querySelector('#earth-ascent')?.dataset.flat==='true');
  await failed.locator('#ascent-height-lab').click();await seek(failed,100);
  assert.equal((await exit(failed)).flat,true);
  verifyCanvas(await failed.evaluate(()=>window.canvasState()));
  report.passed.push('injected renderer exception · fallback navigation · shared renderer restoration');
 }finally{await failed.close();}
 const live=await open({gpu:true});
 try{
  await live.waitForFunction(()=>document.querySelector('#earth-ascent')?.dataset.drawCalls!==undefined);
  await live.locator('#ascent-height-lab').click();await seek(live,9);
  assert.equal(await live.evaluate(()=>window.lose()),true,'WEBGL_lose_context unavailable');
  await live.waitForFunction(()=>document.querySelector('#earth-ascent')?.dataset.flat==='true');
  await seek(live,400);assert.equal((await exit(live)).flat,true);
  verifyCanvas(await live.evaluate(()=>window.canvasState()));
  report.passed.push('real WebGL context loss · offline comparison · shared canvas restored while context lost');
 }finally{await live.close();}
}catch(error){report.errors.push(error.stack??String(error));}
finally{
 await writeFile(output+'/report.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));await browser.close();await server.close();
}
if(report.errors.length)process.exitCode=1;
