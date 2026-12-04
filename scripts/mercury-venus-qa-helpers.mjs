import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chooseNativeBody,selectExplorationTool} from './panel-qa-controls.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
export const url=(process.env.QA_URL||'http://127.0.0.1:4196').replace(/\/$/,'');
export const sizes=[[1440,900],[390,844],[320,568],[844,390]];
export const near=(actual,expected,epsilon=.001)=>assert.ok(Math.abs(Number(actual)-expected)<=epsilon,`${actual} != ${expected} ±${epsilon}`);
export const get=(p,id)=>p.getByTestId(id);
export const attr=(p,name)=>p.getAttribute('data-'+name);
export const num=async(p,name)=>Number(await attr(p,name));
export const within=async(p,name,expected)=>assert.equal(await attr(p,name),String(expected));
export const ready=locator=>locator.waitFor({state:'visible',timeout:30000});
export async function waitUntil(fn,timeout=30000){let error;const until=Date.now()+timeout;while(Date.now()<until){try{const v=await fn();if(v)return v;}catch(e){error=e;}await new Promise(r=>setTimeout(r,100));}throw error||Error('condition timed out');}
export async function openQA(stage){
 const out=process.env.QA_OUTPUT_DIR||`/tmp/mercury-venus-${stage}`;await mkdir(out,{recursive:true});
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2']});
 const report={stage,date:new Date().toISOString(),browser:await b.version(),results:{},errors:[],limitations:['Chromium SwiftShader; viewport, keyboard, and CDP touch tests do not substitute for physical mobile GPU or assistive technology.']};
 function collect(p){p.on('pageerror',e=>report.errors.push(e.message));}
 async function page({width=1440,height=900,reducedMotion='reduce',fallback=true}={}){
   const context=await b.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:width<=844,hasTouch:width<=844,reducedMotion});const p=await context.newPage();collect(p);
   if(fallback)await p.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){if(this.classList.contains('exploration-canvas')&&/webgl/.test(type))return null;return original.call(this,type,...args);};});
   return {p,context};
 }
 async function check(id,fn){try{report.results[id]={status:'passed',evidence:await fn()};console.log(id,'PASS');}catch(error){report.results[id]={status:'failed',error:error.stack||String(error)};process.exitCode=1;console.error(id,'FAIL',error.message);}}
 async function finish(){await b.close();if(report.errors.length)process.exitCode=1;await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));}
 async function shot(p,name){await p.screenshot({path:join(out,name+'.png'),animations:'disabled',timeout:30000});}
 return {b,report,out,page,check,finish,shot};
}
export async function enterNative(p,body,lesson){await p.goto(url,{waitUntil:'domcontentloaded',timeout:90000});await p.locator('#introGo').click({timeout:60000});await p.locator('#intro').waitFor({state:'hidden',timeout:60000});await chooseNativeBody(p,body);const button=p.locator('#native-primary-activity');await ready(button);await button.click();const panel=get(p,lesson);await ready(panel);return panel;}
export async function enterExploration(p,body,lesson){await p.goto(url,{waitUntil:'domcontentloaded',timeout:90000});await p.locator('#intro-exploration').click({timeout:60000});await ready(get(p,'exploration-screen'));const select=get(p,'exploration-screen').getByRole('combobox',{name:'천체 선택'});if(!await select.isVisible())await get(p,'exploration-target-toggle').click();await select.selectOption(body);await get(p,'recommend-observation').click();const panel=get(p,lesson);await ready(panel);return panel;}
export async function rows(p,store='observations'){return p.evaluate(store=>new Promise((resolve,reject)=>{const open=indexedDB.open('solar-exploration',2);open.onerror=()=>reject(open.error);open.onsuccess=()=>{const db=open.result;const request=db.transaction(store,'readonly').objectStore(store).getAll();request.onsuccess=()=>{const rows=request.result.map(({photo,...r})=>r);db.close();resolve(rows);};request.onerror=()=>reject(request.error);};}),store);}
export async function rangeValue(locator,value){await locator.focus();const current=Number(await locator.inputValue());const step=Number(await locator.getAttribute('step'))||1;const desired=Math.round((value-current)/step);const key=desired>=0?'ArrowRight':'ArrowLeft';for(let i=0;i<Math.abs(desired);i++)await locator.press(key);near(await locator.inputValue(),value,1e-8);}
export async function layout(p,panel,images=[]){const rects=await panel.evaluate(el=>({overflow:document.documentElement.scrollWidth-innerWidth,dialogOverflow:el.scrollWidth-el.clientWidth,small:[...el.querySelectorAll('button,input[type="radio"],summary')].filter(e=>e.getClientRects().length&&!e.matches('input[type="radio"]')).map(e=>({id:e.dataset.testid||e.textContent,w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height})).filter(e=>e.w<43.5||e.h<43.5),viewport:[innerWidth,innerHeight]}));assert.ok(rects.overflow<=1,JSON.stringify(rects));assert.ok(rects.dialogOverflow<=1,JSON.stringify(rects));assert.deepEqual(rects.small,[]);if(p.viewportSize().width===320&&images.length){for(const id of images){const b=await get(p,id).boundingBox();assert.ok(b&&b.y>=0&&b.y+b.height<=568,`${id} clipped: ${JSON.stringify(b)}`);}}return rects;}
export async function tabTrap(p,panel){const focused=await panel.evaluate(e=>e.contains(document.activeElement));assert.ok(focused,'Initial focus outside dialog');for(let i=0;i<20;i++){await p.keyboard.press('Tab');assert.ok(await panel.evaluate(e=>e.contains(document.activeElement)),'Tab leaked from dialog');}await p.keyboard.press('Shift+Tab');assert.ok(await panel.evaluate(e=>e.contains(document.activeElement)));}
export async function record(p,button,predicate){await button.click();return waitUntil(async()=>{const records=await rows(p);return records.find(predicate);});}
export async function pickPair(journal,a,b){
 const desired=[a,b].map(r=>'mission-pick-'+r.id);
 const selected=journal.locator('input[data-testid^="mission-pick-"]:checked');
 // Change only the observations the student is replacing. Keep a shared
 // observation selected, preventing an entirely empty selection and keeping
 // React's asynchronous selection update visible before clicking the next box.
 for(let i=0;i<6;i++){const current=await selected.evaluateAll(nodes=>nodes.map(e=>e.dataset.testid));const unwanted=current.find(id=>!desired.includes(id));if(!unwanted)break;await get(journal,unwanted).uncheck();await waitUntil(async()=>!await get(journal,unwanted).isChecked());}
 for(const id of desired)if(!await get(journal,id).isChecked()){
   await waitUntil(()=>get(journal,id).isEnabled(),6000);await get(journal,id).check();await waitUntil(()=>get(journal,id).isChecked());
 }
 assert.deepEqual((await selected.evaluateAll(nodes=>nodes.map(e=>e.dataset.testid))).sort(),desired.sort());
}
export async function submitPair(p,journal,mission,answer=1){await get(journal,'mission-answer-'+answer).check();await journal.getByRole('textbox',{name:'관측한 근거로 설명하기'}).fill('교육용 모형의 두 관측을 비교했어요.');await get(journal,'mission-submit').click();return waitUntil(async()=>{const saved=(await rows(p,'conclusions')).find(x=>x.id===mission&&x.completed);return saved;});}
export {assert,chooseNativeBody,selectExplorationTool};

const installedClocks=new WeakSet();
export async function timedReplay(p,trigger,panel,target,ms,field='day'){if(!installedClocks.has(p)){await p.clock.install();installedClocks.add(p);}await trigger.click();await p.clock.runFor(ms-500);assert.notEqual(Number(await attr(panel,field)),target);await p.clock.runFor(1000);await waitUntil(async()=>Number(await attr(panel,field))===target&&(await attr(panel,'playing'))!=='true',5000);return {target,controlledMs:ms+500,toleranceMs:500};}
