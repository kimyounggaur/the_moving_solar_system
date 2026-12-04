// Use an already running Vite preview; this checks the real optical-tool entry,
// valid and invalid recording dates, saved evidence, mission and reload.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { selectExplorationTool } from './panel-qa-controls.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const url=(process.env.QA_URL||'http://127.0.0.1:4181').replace(/\/$/,'');
const output=process.env.QA_OUTPUT_DIR||'/tmp/venus-day-classroom-qa';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2']});
const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
const page=await context.newPage();
const errors=[];page.on('pageerror',error=>errors.push(error.message));
async function enter(){
  await page.goto(url+'/');
  await page.locator('#intro-exploration.show').waitFor({timeout:60000});
  await page.locator('#intro-exploration').click();
  await page.locator('[data-testid=exploration-screen][data-ready=true]').waitFor({timeout:60000});
  await page.getByRole('combobox',{name:'천체 선택'}).selectOption('venus');
  await selectExplorationTool(page,'optical');
  await page.getByTestId('venus-day-enter').click();
  await page.getByTestId('venus-day-classroom').waitFor({timeout:30000});
}
const rows=store=>page.evaluate(store=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('solar-exploration',2);
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{const db=open.result;
    const read=db.transaction(store).objectStore(store).getAll();
    read.onsuccess=()=>{db.close();resolve(read.result)};
    read.onerror=()=>{db.close();reject(read.error)};
  };
}),store);
try{
  await enter();
  await page.getByTestId('venus-lesson-noon').click();
  await page.getByTestId('venus-lesson-save').click();
  await page.getByText('해돋이 또는 다음 해돋이에서만 기록할 수 있습니다.',{exact:true}).waitFor();
  await page.getByTestId('venus-lesson-sunrise').click();
  await page.getByTestId('venus-lesson-save').click();
  await page.getByText('관측 기록을 저장했습니다.',{exact:true}).waitFor();
  await page.getByTestId('venus-lesson-next-sunrise').click();
  await page.getByTestId('venus-lesson-save').click();
  await page.getByText('같은 묶음의 기록 2/2',{exact:false}).waitFor();
  await page.screenshot({path:join(output,'lesson.png')});
  await page.getByTestId('venus-lesson-journal').click();
  await page.getByTestId('journal-dialog').waitFor();
  await page.getByTestId('mission-answer-0').check();
  await page.getByTestId('journal-dialog').locator('textarea').fill('서쪽에서 해가 뜨고 약 117일 뒤에 다시 서쪽에서 떴습니다.');
  await page.getByTestId('mission-submit').click();
  await page.waitForFunction(()=>new Promise(resolve=>{
    const open=indexedDB.open('solar-exploration',2);
    open.onsuccess=()=>{const db=open.result;const read=db.transaction('conclusions').objectStore('conclusions').get('venus-day');
      read.onsuccess=()=>{db.close();resolve(read.result?.completed===true)};read.onerror=()=>resolve(false);};open.onerror=()=>resolve(false);
  }));
  const observations=(await rows('observations')).filter(r=>r.measurement.venusDay);
  assert.equal(observations.length,2);
  assert.equal(observations[0].measurement.venusDay.comparisonId,observations[1].measurement.venusDay.comparisonId);
  assert.deepEqual(observations.map(r=>r.measurement.values[0]).sort((a,b)=>a-b),[0,116.75]);
  await page.getByTestId('journal-return-activity').click();
  await page.getByTestId('venus-day-classroom').waitFor();
  await page.reload();
  const persisted=(await rows('observations')).filter(r=>r.measurement.venusDay);
  assert.equal(persisted.length,2);
  assert.ok((await rows('conclusions')).some(r=>r.id==='venus-day'&&r.completed));
  await page.locator('#intro-exploration.show').waitFor({timeout:60000});
  await page.locator('#intro-exploration').click();
  await page.locator('[data-testid=exploration-screen][data-ready=true]').waitFor({timeout:60000});
  await page.getByTestId('exploration-journal-open').click();
  await page.getByTestId('journal-record-'+persisted[0].id).click();
  await page.getByTestId('journal-venus-day-'+persisted[0].measurement.venusDay.phaseId).waitFor();
  await page.getByTestId('venus-day-record-observe').click();
  await page.getByTestId('venus-day-classroom').waitFor({timeout:30000});
  await page.getByText('같은 묶음의 기록 2/2',{exact:false}).waitFor();
  assert.deepEqual(errors,[]);
  await writeFile(join(output,'result.json'),JSON.stringify({pass:true,viewport:[390,844],persistedRecords:persisted.length,recordResume:true,errors},null,2));
  console.log('Venus classroom PASS: invalid date rejected, valid pair persisted, mission saved, return and reload.');
} finally {await browser.close();}
