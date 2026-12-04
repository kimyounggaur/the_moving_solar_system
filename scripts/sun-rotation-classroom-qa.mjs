// SR-15 through SR-18: student-selected dates, pair validity, mission feedback, durable journal/resume.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {selectExplorationTool} from './panel-qa-controls.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const url=process.env.QA_URL||'http://127.0.0.1:4288';
const out=process.env.QA_OUTPUT_DIR||'/tmp/sun-rotation-classroom-qa';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/tmp/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2']});
const report={date:new Date().toISOString(),browser:browser.version(),results:{},limitations:['Software-rendered Chromium; physical device and screen reader review remains separate.']};
const id=(page,name)=>page.getByTestId('sun-rotation-'+name);
const panel=page=>id(page,'panel');
const journal=page=>page.getByTestId('journal-dialog');
const wait=async(fn,desc)=>{for(let i=0;i<200;i++){if(await fn())return;await new Promise(r=>setTimeout(r,100));}assert.fail(desc);};
const rows=page=>page.evaluate(()=>new Promise((resolve,reject)=>{
 const open=indexedDB.open('solar-exploration',2);
 open.onerror=()=>reject(open.error);
 open.onsuccess=()=>{const db=open.result; const req=db.transaction('observations','readonly').objectStore('observations').getAll();req.onsuccess=()=>{db.close();resolve(req.result.filter(r=>r.measurement?.sunRotation));};req.onerror=()=>reject(req.error);};
}));
async function openFlight(page){
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.locator('#intro-exploration.show').waitFor({timeout:60000});
 await page.locator('#intro-exploration').click();
 await page.locator('[data-testid="exploration-screen"][data-ready="true"]').waitFor({timeout:60000});
}
async function enter(page){
 await page.getByRole('combobox',{name:'천체 선택'}).selectOption('sun');
 await selectExplorationTool(page,'optical');
 await id(page,'enter').click();
 await panel(page).waitFor({timeout:30000});
}
async function seek(page,day){
 await id(page,'day').evaluate((range,day)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(range,String(day));range.dispatchEvent(new Event('input',{bubbles:true}));range.dispatchEvent(new Event('change',{bubbles:true}));},day);
 await wait(async()=>Math.abs(Number(await panel(page).getAttribute('data-day'))-day)<.005,'Slider did not set requested day '+day);
}
await mkdir(out,{recursive:true});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 await context.addInitScript(()=>{
   const get=HTMLCanvasElement.prototype.getContext;
   Object.defineProperty(HTMLCanvasElement.prototype,'getContext',{value:function(type,...args){if((this.classList.contains('exploration-canvas')||this.classList.contains('sr-visual-webgl'))&&/webgl/.test(type))return null;return get.call(this,type,...args);}});
 });
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 console.log('open flight mobile');await openFlight(page);console.log('enter mobile');await enter(page);console.log('mobile loaded');
 await wait(async()=>await panel(page).getAttribute('data-render-mode')==='2d','2d fallback');
 assert.equal(await panel(page).getAttribute('data-day'),'0.000');
 console.log('date invalid A');await seek(page,6);await id(page,'record').click();assert.match(await id(page,'notice').textContent(),/0일째/);
 assert.equal((await rows(page)).length,0);
 console.log('save A');await seek(page,0);await id(page,'record').click();await wait(async()=>(await rows(page)).length===1,'A saved');
 console.log('date invalid B');await seek(page,20);await id(page,'record').click();assert.match(await id(page,'notice').textContent(),/적도 표식이 흰 점선에 닿았을 때 기록하세요/);
 console.log('save B');await seek(page,24.9);await id(page,'record').click();await wait(async()=>(await rows(page)).length===2,'B saved');
 const pair=await rows(page);assert.deepEqual(pair.map(r=>r.measurement.sunRotation.phaseId).sort(),['A','B']);assert.equal(pair[0].measurement.sunRotation.comparisonId,pair[1].measurement.sunRotation.comparisonId);
 assert.equal(await panel(page).evaluate(el=>el.scrollWidth<=el.clientWidth),true);
 await page.screenshot({path:out+'/lesson-mobile.png',type:'png'});
 report.results['SR-15']='PASS: rejected nonzero A and out-of-range B; recorded A=0 and B=24.9';
 await id(page,'journal').click();await journal(page).waitFor();await page.getByTestId('journal-sun-rotation-A').waitFor();await page.getByTestId('journal-sun-rotation-B').waitFor();
 await journal(page).locator('textarea').fill('위도가 높은 표식은 더 뒤처졌습니다.');
 for(const [answer,feedback] of [[0,/두 번째 기록에서 30°/],[2,/기준선에 먼저 돌아온/]]){
   await page.getByTestId('mission-answer-'+answer).check();await page.getByTestId('mission-submit').click();
   await wait(async()=>feedback.test(await journal(page).textContent()),'wrong choice feedback');
 }
 await page.getByTestId('mission-answer-1').check();await page.getByTestId('mission-submit').click();await wait(async()=>/근거와 결론을 저장했어요/.test(await journal(page).textContent()),'correct answer');
 report.results['SR-17']='PASS: same-pair mission; two specific hints and correct answer';
 await page.getByTestId('sun-rotation-mission-observe').click();await journal(page).waitFor({state:'hidden'});await panel(page).waitFor();
 await page.reload();await openFlight(page);
 const after=await rows(page);assert.equal(after.length,2);assert.deepEqual(after.map(r=>r.id).sort(),pair.map(r=>r.id).sort());
 await page.getByTestId('exploration-journal-open').click();await journal(page).waitFor();
 await page.getByTestId('journal-record-'+pair[0].id).click();await page.getByTestId('sun-rotation-record-observe').click();await panel(page).waitFor();
 assert.equal(await panel(page).getAttribute('data-comparison-id'),pair[0].measurement.sunRotation.comparisonId);
 assert.deepEqual(errors,[]);
 report.results['SR-18']='PASS: same group reopened from journal, two records persisted through reload';
 report.results['SR-16']='Unit tests in sunRotation.test.ts recompute and reject corrupted data; no browser mutation of saved records';
 await context.close();
 // Test webgl scene and text fallback independently.
 for(const mode of ['webgl','text']){
   const cx=await browser.newContext({viewport:{width:1280,height:800},reducedMotion:'reduce'});
   if(mode==='text')await cx.addInitScript(()=>{const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){if(document.querySelector('.sr-classroom')&&!this.classList.contains('exploration-canvas')&&(kind==='2d'||/webgl/.test(kind)))return null;return orig.call(this,kind,...args);}});
   const p=await cx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&/shader/i.test(m.text()))errs.push(m.text());});
   await openFlight(p);await enter(p);
   await wait(async()=>await panel(p).getAttribute('data-render-mode')===mode,'renderer '+mode);
   await seek(p,24.9);await p.screenshot({path:out+'/'+mode+'.png'});assert.deepEqual(errs,[]);await cx.close();
   report.results[mode]='PASS';
 }
}catch(error){report.error=String(error.stack??error);throw error;}
finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();console.log(report);}
