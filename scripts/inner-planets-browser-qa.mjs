import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chooseNativeBody } from './panel-qa-controls.mjs';
const require=createRequire(import.meta.url);
const { chromium }=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.QA_URL||'http://127.0.0.1:4181';
const dir=process.env.QA_OUTPUT_DIR||'/tmp/inner-planets-qa';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const results=[];
let errors=[];
async function enter(page,body,lesson) {
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.locator('#intro-exploration').click({timeout:30000});
  await page.getByTestId('exploration-screen').waitFor({timeout:30000});
  await page.getByTestId('exploration-screen').getByRole('combobox',{name:'천체 선택'}).selectOption(body);
  await page.getByTestId('inner-planet-lesson-card').click({timeout:30000});
  const panel=page.getByTestId(lesson+'-panel');
  await panel.waitFor({timeout:30000});return panel;
}
async function checkMobile(panel,page) {
  const bad=await panel.evaluate(root=>({
    overflow:root.scrollWidth-root.clientWidth,
    small:[...root.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().width<43.5||b.getBoundingClientRect().height<43.5).map(b=>b.textContent)
  }));
  assert.equal(bad.overflow,0);assert.deepEqual(bad.small,[]);
  assert.equal(await panel.getByRole('button',{name:'재생',exact:true}).isDisabled(),true);
}
async function recordPair(page,panel,body,lesson){
  if(body==='venus'){
    await panel.getByRole('button',{name:'수성으로 바꾸기'}).click();
    assert.match(await panel.innerText(),/22\.8°/u);
    await panel.getByRole('button',{name:'금성으로 돌아가기'}).click();
  }else{
    await panel.getByRole('button',{name:'90°',exact:true}).click();
    await panel.getByRole('button',{name:'0°',exact:true}).click();
  }
  await panel.getByRole('button',{name:'A 기록',exact:true}).click();
  if(body==='venus')assert.match(await panel.locator('p[role=status]').innerText(),/221일/);
  await panel.getByRole('button',{name:/A · .*일 보기/}).click();
  if(body==='venus')await panel.getByRole('button',{name:'A 기록',exact:true}).click();
  await panel.getByRole('button',{name:'✓ 기록 완료'}).first().waitFor();
  await panel.getByRole('button',{name:/B · .*일 보기/}).click();
  await panel.getByRole('button',{name:'B 기록',exact:true}).click();
  await panel.getByRole('button',{name:'✓ 기록 완료'}).nth(1).waitFor();
  await page.screenshot({path:join(dir,lesson+'.png'),animations:'disabled'});
  await panel.getByRole('button',{name:'일지에서 미션 비교 2/2'}).click();
  const journal=page.getByTestId('journal-dialog');
  await journal.waitFor();
  await journal.getByTestId('mission-answer-1').check();
  await journal.getByRole('textbox',{name:'관측한 근거로 설명하기'}).fill('두 모형의 기록을 비교했습니다.');
  await journal.getByTestId('mission-submit').click();
  await journal.getByText(/근거와 결론을 저장했어요/).waitFor();
  await page.screenshot({path:join(dir,lesson+'-journal.png')});
  const count=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('solar-exploration',2);
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{const db=req.result,r=db.transaction('observations','readonly').objectStore('observations').getAll();r.onsuccess=()=>{resolve(r.result.length);db.close();};r.onerror=()=>reject(r.error);};
  }));
  assert.equal(count,2);
  await journal.getByTestId('journal-return-activity').click();
  await panel.waitFor();
  assert.equal(await panel.getByRole('button',{name:'✓ 기록 완료'}).count(),2);
  // Reload and reopen from the existing target card: persisted pair is reused.
  const reopened=await enter(page,body,lesson);
  await reopened.getByRole('button',{name:'✓ 기록 완료'}).nth(1).waitFor();
}
try{
 for(const [body,lesson] of [['venus','venus-phases'],['mercury','mercury-day']]){
  for(const viewport of [{width:360,height:640},{width:844,height:390}]){
   const context=await browser.newContext({viewport,reducedMotion:'reduce'});
   await context.addInitScript(()=>Object.defineProperty(window,'WebGL2RenderingContext',{value:undefined,writable:true,configurable:true}));
   const page=await context.newPage();page.on('pageerror',err=>errors.push(err.message));
   const panel=await enter(page,body,lesson);
   await checkMobile(panel,page);
   if(viewport.width===360)await recordPair(page,panel,body,lesson);
   results.push({lesson,viewport,status:'pass'});
   await context.close();
  }
 }
 const native=await browser.newContext({viewport:{width:1024,height:768},reducedMotion:'reduce'});
 const page=await native.newPage();
 page.on('pageerror',err=>errors.push(err.message));
 await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.locator('#introGo').click({timeout:30000});
 await page.locator('#intro').waitFor({state:'hidden',timeout:30000});
 await chooseNativeBody(page,'mercury');
 await page.locator('#native-activities').click();
 await page.locator('[data-inner-lesson="mercury-day"]').click();
 await page.getByTestId('mercury-day-panel').waitFor({timeout:30000});
 results.push({lesson:'mercury-day',entry:'native other observations',status:'pass'});
 await native.close();
 assert.deepEqual(errors,[]);
 await writeFile(join(dir,'result.json'),JSON.stringify({results,errors},null,2));
 console.log(JSON.stringify(results,null,2));
}finally{await browser.close();}
