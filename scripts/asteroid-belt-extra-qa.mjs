// Supplementary W70/W72 built-preview acceptance. No source mocks; block the actual module load until its failure UI appears in a fresh context.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.QA_URL || 'http://127.0.0.1:4234';
const output = process.env.QA_OUTPUT || '/tmp/astra-extra-report.json';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2']
});
const report = {date:new Date().toISOString(),base,browser:browser.version(),results:{}};
const missions = [
  ['belt-crossing','map'], ['kirkwood-gap','gaps'], ['vesta-meteorite','worlds'],
  ['jupiter-trojans','trojans'], ['dimorphos-deflection','deflect'],
];
const pause = ms => new Promise(r=>setTimeout(r,ms));
async function eventually(fn,label,timeout=10000) {
  const end=Date.now()+timeout;
  do {if(await fn())return;await pause(60);} while(Date.now()<end);
  throw new Error(label);
}
const focus = l => l.evaluate(el=>el===document.activeElement);
const inert = l => l.evaluate(el=>el.inert);
async function scenario(id, run) {
  const context=await browser.newContext({viewport:{width:1280,height:720},reducedMotion:'reduce'});
  const page=await context.newPage();
  page.setDefaultTimeout(15000);
  const r=report.results[id]={pageerrors:[],httpErrors:[],checks:{}};
  page.on('pageerror',e=>r.pageerrors.push(e.message));
  page.on('response',res=>{if(res.status()>=400&&new URL(res.url()).origin===new URL(base).origin)r.httpErrors.push([res.status(),res.url()]);});
  try {await run(page,r);r.status=Object.values(r.checks).some(c=>c===false)?'fail':'pass';}
  catch(e){r.status='fail';r.error=e.stack||e.message;}
  finally {await context.close();console.log(id,JSON.stringify(r));await writeFile(output,JSON.stringify(report,null,2)+'\n');}
}
async function enter(page,native) {
  await page.goto(base,{waitUntil:'domcontentloaded',timeout:60000});
  await page.locator(native?'#introGo':'#intro-exploration').click({timeout:45000});
  if(native){await page.locator('#intro').waitFor({state:'hidden'});await page.evaluate(()=>window.__select('mars'));}
  else await eventually(()=>page.getByTestId('exploration-screen').getAttribute('data-ready').then(x=>x==='true'),'exploration ready');
}
function belt(page) {return page.getByTestId('belt-screen');}
function click(page,name,scope=belt(page)){return scope.getByRole('button',{name,exact:true}).click();}
async function closeBelt(page) {
  for(let i=0;i<2&&await belt(page).isVisible();i++){await page.keyboard.press('Escape');await pause(100);}
  await belt(page).waitFor({state:'hidden'});
}
async function failUntilRestored(page, filename, r) {
  r.injection={filename,aborted:[],succeeded:[]};
  let blocked=true;
  // Vite may preload and then import the same entry. Block both until the failure UI appears; never disturb dependencies, CSS, records or app data.
  await page.route(new RegExp('/assets/'+filename+'-[^/?]+\\.js(?:\\?.*)?$'),async route=>{
    const url=route.request().url();
    if(blocked){r.injection.aborted.push(url);await route.abort('failed');}
    else {r.injection.succeeded.push(url);await route.continue();}
  });
  return ()=>{blocked=false;};
}
const suite=process.env.QA_SUITE||'all';
if(suite!=='journal')for(const native of [true,false]) {
  await scenario(native?'W72-belt-load-native':'W72-belt-load-survey',async(page,r)=>{
    const restoreNetwork=await failUntilRestored(page,'AsteroidBeltScreen',r);
    await enter(page,native);
    const origin=native?page.locator('#belt-open'):page.getByTestId('exploration-belt-open');
    await origin.click();
    const alert=page.getByRole('alert').filter({hasText:'소행성대를 준비하지 못했어요.'});
    await alert.waitFor({timeout:15000});
    restoreNetwork();
    r.checks.injected=r.injection.aborted.length>=1;
    r.checks.errorWithBack=await alert.getByRole('button',{name:'돌아가기',exact:true}).isEnabled();
    await alert.getByRole('button',{name:'돌아가기',exact:true}).click();
    await alert.waitFor({state:'hidden'});
    await eventually(()=>focus(origin),'origin focus after returning');
    r.checks.originFocused=await focus(origin);
    if(native){
      r.checks.backgroundRestored=!(await inert(page.locator('#experience')))&&!(await inert(page.locator('#ui')));
      r.checks.hostClosed=await page.locator('#exploration-host').evaluate(el=>el.hidden);
    } else {
      r.checks.backgroundRestored=!(await inert(page.getByTestId('exploration-screen')));
      await page.getByTestId('exploration-journal-open').click();
      await page.getByTestId('journal-dialog').waitFor();
      await page.keyboard.press('Escape');
      await page.getByTestId('journal-dialog').waitFor({state:'hidden'});
      r.checks.otherControlUsable=true;
    }
    // Recovery should succeed without refreshing the entire app with network healthy.
    await origin.click();
    r.checks.reenterWithoutReload=await belt(page).waitFor({timeout:5000}).then(()=>true,()=>false);
    r.retryState=await page.locator('body').evaluate(el=>({failure:[...el.querySelectorAll('[role="alert"]')].map(x=>x.innerText).filter(t=>t.includes('소행성대')),screen:!!el.querySelector('[data-testid="belt-screen"]')}));
    if(!r.checks.reenterWithoutReload&&await alert.isVisible()) await alert.getByRole('button',{name:'돌아가기',exact:true}).click();
    if(r.checks.reenterWithoutReload)await closeBelt(page);
    // Browser reload is the fallback recovery path; never count it as in-session retry.
    await enter(page,native);await origin.click();await belt(page).waitFor();
    r.checks.reloadRecovery=true;
  });
}
if(suite!=='journal')await scenario('W72-rulebook-module-load',async(page,r)=>{
  const restoreNetwork=await failUntilRestored(page,'dialog',r);
  await enter(page,true);
  await page.locator('#belt-open').click();await belt(page).waitFor();
  const trigger=page.getByTestId('belt-rulebook-open');
  await trigger.click();
  const notice=page.getByTestId('belt-notice');
  await notice.getByText('롤북을 준비하지 못했어요. 다시 눌러 주세요.',{exact:true}).waitFor();
  restoreNetwork();
    r.checks.injected=r.injection.aborted.length>=1;
  r.checks.retryNotice=true;
  r.checks.backgroundRestored=!(await inert(belt(page)));
  r.checks.triggerEnabled=await trigger.isEnabled();
  r.checks.triggerFocused=await eventually(()=>focus(trigger),'guide trigger focus',2000).then(()=>true,()=>false);
  r.focusAfterFailure=await page.evaluate(()=>({tag:document.activeElement.tagName,id:document.activeElement.id,testId:document.activeElement.dataset.testid??null}));
  await click(page,'1년 뒤');r.checks.lessonUsable=await page.getByTestId('belt-chart').getAttribute('data-years')==='1.00';
  await trigger.click();
  r.checks.retryWithoutReload=await page.getByTestId('rulebook-dialog').waitFor({timeout:5000}).then(()=>true,()=>false);
  r.retryState={notice:await notice.innerText(),beltInert:await inert(belt(page))};
  if(r.checks.retryWithoutReload){
    r.checks.noticeCleared=r.retryState.notice==='';
    r.checks.nestedDialogSuspended=r.retryState.beltInert;
  }
  if(r.checks.retryWithoutReload){
    await page.keyboard.press('Escape');
    await page.getByTestId('rulebook-dialog').waitFor({state:'hidden'});
    await eventually(()=>focus(trigger),'rulebook focus after normal close');
    r.checks.closeRestoredFocus=true;
    r.checks.closeReleasedInert=!(await inert(belt(page)));
  }
  await closeBelt(page);
  await eventually(()=>focus(page.locator('#belt-open')),'native focus after belt close');
  r.checks.returnToNative=true;
  await enter(page,true);await page.locator('#belt-open').click();await belt(page).waitFor();await trigger.click();
  await page.getByTestId('rulebook-dialog').waitFor();r.checks.reloadRecovery=true;
});

if(suite!=='modules')await scenario('W70-common-journal-reverse-and-five-routes',async(page,r)=>{
  await enter(page,false);
  const by=id=>page.getByTestId(id), common=by('journal-dialog');
  async function openCommonMission(id){
    await by('exploration-journal-open').click();
    await common.waitFor();
    await common.getByRole('button',{name:'관측 미션',exact:true}).click();
    await by('mission-'+id).click();
  }
  async function record(scope=belt(page),name='기록'){
    await click(page,name,scope);
    await eventually(()=>by('belt-notice').innerText().then(t=>t.includes('저장됨')),'observation saved');
    await eventually(()=>by('belt-back').isEnabled(),'record transaction unlocked');
  }
  r.paths={};
  for(const [id,view] of missions){
    await openCommonMission(id);
    await common.getByRole('button',{name:'소행성대에서 기록하기',exact:true}).click();
    await belt(page).waitFor();
    await eventually(()=>belt(page).getAttribute('data-view').then(v=>v===view),'route '+id);
    r.paths[id]={view,route:true};
    if(view==='map'){
      await click(page,'우주선 지나가기');await record();await click(page,'실제 비율');await click(page,'우주선 지나가기');await record();
    }else if(view==='gaps'){
      await click(page,'만나는 자리');
      for(const label of ['2.50 AU · 3:1','2.74 AU']){await click(page,label);await click(page,'만남 10',by('belt-meeting'));await record(by('belt-meeting'));}
    }else if(view==='worlds'){
      await record(by('belt-spectrum'),'HED 운석 기록');await click(page,'베스타 재기');await record(by('belt-spectrum'),'베스타 기록');
    }else if(view==='trojans'){
      await click(page,'처음');await record(by('belt-trojans'));await click(page,'반 바퀴');await record(by('belt-trojans'));
    }else if(view==='deflect'){
      const dim=by('belt-dimorphos');
      await click(page,'한 바퀴 재기',dim);await record(dim);await click(page,'DART 충돌',dim);await click(page,'한 바퀴 재기',dim);await record(dim);
    }
    await closeBelt(page);
    await openCommonMission(id);
    const selected=common.locator('input[data-testid^="mission-pick-"]:checked');
    await eventually(()=>selected.count().then(c=>c===2),'auto-pick evidence '+id);
    const ids=await selected.evaluateAll(els=>els.map(e=>e.dataset.testid.replace('mission-pick-','')).sort());
    const explanation='공통 일지에서 직접 저장한 근거 비교 '+id;
    await by('mission-answer-1').check();
    await common.locator('textarea').fill(explanation);
    await by('mission-submit').click();
    await common.locator('.journal-prior summary').getByText(/완료/).waitFor();
    await page.keyboard.press('Escape');
    // ESC may go back a level from mission detail before closing.
    for(let i=0;i<2&&await common.isVisible();i++){await by('journal-back').click();await pause(100);}
    await common.waitFor({state:'hidden'});
    await by('exploration-belt-open').click();await belt(page).waitFor();
    await by('belt-journal-open').click();
    await by('belt-mission-'+id).click();
    await by('belt-conclusion').getByText('미션 완료',{exact:true}).waitFor();
    assert.equal(await by('belt-explanation').inputValue(),explanation);
    assert.equal(await by('belt-answer-1').isChecked(),true);
    const restored=await belt(page).locator('[data-testid="belt-record-pick"][aria-pressed="true"]').evaluateAll(els=>els.map(e=>e.dataset.recordId).sort());
    assert.deepEqual(restored,ids);
    r.paths[id]={...r.paths[id],evidenceCount:ids.length,reverseConclusion:true,answer:true,explanation:true,recordIds:true};
    await closeBelt(page);
    console.log('W70 verified',id);
  }
  r.checks.allFiveRoutes=Object.values(r.paths).every(row=>row.route)&&Object.keys(r.paths).length===5;
  r.checks.allFiveReverseConclusions=Object.values(r.paths).every(row=>row.reverseConclusion)&&Object.keys(r.paths).length===5;
  assert.deepEqual(r.pageerrors,[]);
  assert.deepEqual(r.httpErrors,[]);
});
await browser.close();
console.log(JSON.stringify(report,null,2));
if(Object.values(report.results).some(r=>r.status!=='pass'))process.exitCode=1;
