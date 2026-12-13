// Same-sol lesson QA against a built preview; does not need a flight pose fixture.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chooseNativeBody} from './panel-qa-controls.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,
  args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const url=process.env.QA_URL||'http://127.0.0.1:4320/';
const output=process.env.QA_OUTPUT_DIR||'/tmp/deimos-captures';
await mkdir(output,{recursive:true});
const report={url,browser:browser.version(),altitudes:[],errors:[],viewports:[],nativeRoute:false,records:[],finished:false};
const context=await browser.newContext({viewport:{width:1280,height:900},deviceScaleFactor:1,reducedMotion:'reduce'});
const page=await context.newPage();
page.setDefaultTimeout(30000);
page.on('pageerror',e=>report.errors.push(e.message));
page.on('response',r=>{if(r.status()>=400&&new URL(r.url()).origin===new URL(url).origin)report.errors.push(r.status()+' '+r.url());});
await page.addInitScript(()=>{
  localStorage.setItem('movingSolarSystem.intro.v1',JSON.stringify({seen:true}));
  localStorage.setItem('movingSolarSystem.audio.v1',JSON.stringify({enabled:false,volume:0}));
});
const by=id=>page.getByTestId(id);
const panel=by('mars-moons-panel');
const click=id=>by(id).click();
const show=locator=>locator.waitFor({state:'visible'});
const hide=locator=>locator.waitFor({state:'hidden'});
const sol=async()=>Number(await by('mars-moons-sol').getAttribute('data-sol-index'));
const altitude=async()=>Number(await by('mars-moons-sky').getAttribute('data-altitude'));
const visibility=async()=>await by('mars-moons-sky').getAttribute('data-visible')==='true';
const orbit=()=>by('mars-moons-orbit').locator('[data-moon="deimos"]').innerHTML();
const shot=async(name)=>{
  await panel.locator('.mars-moons-scroll').evaluate(el=>el.scrollTop=0);
  await page.screenshot({path:join(output,name+'.png'),animations:'disabled'});
};
async function rows(){
  return page.evaluate(()=>new Promise((resolve,reject)=>{
    const q=indexedDB.open('solar-exploration');q.onerror=()=>reject(q.error);
    q.onsuccess=()=>{const db=q.result;const r=db.transaction('observations','readonly').objectStore('observations').getAll();
      r.onsuccess=()=>{db.close();resolve(r.result);};r.onerror=()=>{db.close();reject(r.error);};};
  }));
}
async function native(){
  assert.equal((await page.goto(url,{waitUntil:'domcontentloaded',timeout:90000})).status(),200);
  await page.waitForFunction(()=>Boolean(window.__intro?.state().ready),null,{timeout:90000});
  await page.locator('#introGo').click();await hide(page.locator('#intro'));
  await chooseNativeBody(page,'mars', 'navigate');
  await page.locator('#native-activities').click();
  await show(page.locator('#native-mars-lessons [data-activity="deimos-same-sol"]'));
}
async function expectSample(n){
  const expected=[90,14.4,-50.4,-70.2,-8.1,64.1];
  assert.equal(await sol(),n);
  const alt=await altitude();
  assert.ok(Math.abs(alt-expected[n])<=.2,'Unexpected altitude at sol '+n+': '+alt);
  const seen=await visibility();
  assert.equal(seen,n<=1||n===5,'Wrong visibility at sol '+n);
  assert.equal(await by('mars-moons-visible-marker').count(),seen?1:0);
  assert.match(await by('mars-moons-local-solar-time').innerText(),/20:00/);
  return {n,alt,seen,orbit:await orbit()};
}
try{
  await native();
  const nativeBefore=await page.evaluate(()=>window.__dbgState());
  await page.locator('#native-mars-lessons [data-activity="deimos-same-sol"]').click();
  await show(panel);report.nativeRoute=true;
  assert.equal(await panel.getAttribute('data-lesson'),'deimosSameSol');
  await show(by('mars-moons-sol'));
  assert.equal(await by('mars-moons-sol-prev').isDisabled(),true);
  report.altitudes.push(await expectSample(0));
  assert.equal(await by('mars-moons-sol-predict-hidden').isDisabled(),true);
  await click('mars-moons-sol-next');
  report.altitudes.push(await expectSample(1));
  assert.match(await by('mars-moons-readout').innerText(),/서쪽/);
  await shot('sol-visible');
  // Prediction precedes disclosure. Intentionally predict incorrectly to
  // verify the saved record distinguishes the guess and model result.
  await click('mars-moons-sol-next');assert.equal(await sol(),1);
  await click('mars-moons-sol-predict-visible');
  await click('mars-moons-sol-next');
  report.altitudes.push(await expectSample(2));
  assert.match(await by('mars-moons-sol-result').innerText(),/예측: 보인다.*지평선 아래/);
  await shot('sol-below');
  await click('mars-moons-sol-reason-opposite');assert.equal(await by('mars-moons-sol-save').isDisabled(),true);
  await click('mars-moons-sol-reason-relative-speed');assert.equal(await by('mars-moons-sol-save').isEnabled(),true);
  await click('mars-moons-sol-next');report.altitudes.push(await expectSample(3));
  await click('mars-moons-sol-next');report.altitudes.push(await expectSample(4));
  await click('mars-moons-sol-next');report.altitudes.push(await expectSample(5));
  assert.match(await by('mars-moons-readout').innerText(),/동쪽/);
  assert.equal(await by('mars-moons-sol-next').isDisabled(),true);
  assert.equal(new Set(report.altitudes.slice(2,5).map(s=>s.orbit)).size,3);
  for(let n=4;n>=0;n--){
    await click('mars-moons-sol-prev');
    assert.deepEqual(await expectSample(n),report.altitudes[n]);
  }
  await click('mars-moons-sol-next');
  const beforeSwitch=await expectSample(1);
  await click('mars-moons-select-phobos');assert.equal(await sol(),1);
  await click('mars-moons-select-deimos');assert.deepEqual(await expectSample(1),beforeSwitch);
  // The same shared classroom provides the original rise and transit controls.
  await click('mars-moons-sol-rise');await show(by('mars-moons-time'));
  assert.ok(Math.abs(await altitude())<.01);
  assert.match(await by('mars-moons-readout').innerText(),/동쪽/);
  assert.doesNotMatch(await by('mars-moons-local-solar-time').innerText(),/20:00/);
  await click('mars-moons-rise');const rise=Number(await by('mars-moons-time').inputValue());
  await click('mars-moons-set');const set=Number(await by('mars-moons-time').inputValue());
  assert.ok(Math.abs(set-rise-59.64)<=.1);
  report.durationHours=set-rise;
  await click('mars-moons-sol-mode');assert.deepEqual(await expectSample(1),beforeSwitch);
  await click('mars-moons-guide');await show(by('rulebook-dialog'));
  await click('rulebook-close');await hide(by('rulebook-dialog'));
  assert.deepEqual(await expectSample(1),beforeSwitch);
  await click('mars-moons-journal');await show(by('journal-dialog'));
  await click('journal-back');await hide(by('journal-dialog'));
  assert.deepEqual(await expectSample(1),beforeSwitch);
  for(const [width,height]of [[320,568],[390,844],[844,390],[1280,720]]){
    await page.setViewportSize({width,height});await page.waitForTimeout(100);
    await panel.getByRole('button',{name:'궤도',exact:true}).click();
    assert.equal(await by('mars-moons-sky').count(),0);
    await panel.getByRole('button',{name:'하늘',exact:true}).click();
    assert.ok(Math.abs(await altitude()-beforeSwitch.alt)<.0001);
    await panel.getByRole('button',{name:'두 그림',exact:true}).click();
    assert.deepEqual(await expectSample(1),beforeSwitch);
    assert.equal(await panel.evaluate(e=>e.scrollWidth>e.clientWidth+1),false);
    const box=await by('mars-moons-sol-next').boundingBox();
    assert.ok(box.height>=44);
    report.viewports.push({width,height,touchTarget:box.height});
  }
  await click('mars-moons-sol-reset');assert.equal(await sol(),0);
  await click('mars-moons-sol-next');await click('mars-moons-sol-next');
  await click('mars-moons-sol-save');
  await page.waitForFunction(()=>document.querySelector('[data-testid="mars-moons-sol-save"]')?.textContent==='저장 완료');
  const saved=(await rows()).find(r=>r.measurement?.marsMoons?.kind==='same-sol-comparison');
  assert.ok(saved);assert.equal(saved.bodyId,'mars');assert.equal(saved.featureId,'deimos-same-sol');
  assert.equal(saved.measurement.marsMoons.prediction,'visible');assert.equal(saved.measurement.marsMoons.deimos.visible,false);
  assert.equal(saved.measurement.marsMoons.localMeanSolarTime,'20:00');
  report.records.push({id:saved.id,featureId:saved.featureId,...saved.measurement.marsMoons});
  await click('mars-moons-journal');await show(by('journal-dialog'));
  await click('journal-record-'+saved.id);
  await show(by('journal-mars-moons-replay'));
  assert.equal(await by('journal-mars-moons-sky').getAttribute('data-visible'),'false');
  assert.equal(Number(await by('journal-mars-moons-sky').getAttribute('data-altitude')),report.altitudes[2].alt);
  await click('journal-back');await click('journal-back');await hide(by('journal-dialog'));
  assert.equal(await sol(),2);
  // Close the lesson then return from the exploration card. Native target and
  // view must survive; the independent class clock is not a travel command.
  await click('mars-moons-close');await hide(panel);
  if(await by('exploration-screen').isVisible()){
    await by('exploration-screen').locator('.exploration-back').click();await hide(by('exploration-screen'));
  }
  const nativeAfter=await page.evaluate(()=>window.__dbgState());
  assert.equal(nativeAfter.targetId,nativeBefore.targetId);
  assert.equal(nativeAfter.viewMode,nativeBefore.viewMode);
  // Reload and find the same record/diagram from the new session.
  await native();
  await page.locator('#native-mars-lessons [data-activity="mars-moons"]').click();
  await show(panel);
  assert.equal(await by('mars-moons-continuous-mode').getAttribute('aria-pressed'),'true');
  await click('mars-moons-sol-mode');await expectSample(0);
  await click('mars-moons-journal');await show(by('journal-dialog'));
  await click('journal-record-'+saved.id);await show(by('journal-mars-moons-replay'));
  assert.equal(await by('journal-mars-moons-sky').getAttribute('data-visible'),'false');
  assert.equal((await rows()).filter(r=>r.id===saved.id).length,1);
  report.reloaded=true;report.finished=true;console.log('PASS same-sol comparison',JSON.stringify(report));
}catch(error){
  report.failure=String(error.stack||error);console.error(report.failure);
  await page.screenshot({path:join(output,'sol-failure.png')}).catch(()=>{});
}finally{
  await writeFile(join(output,'same-sol-report.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
if(!report.finished||report.errors.length)process.exitCode=1;
