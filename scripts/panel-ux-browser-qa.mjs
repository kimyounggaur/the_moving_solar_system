// User journeys for the panel redesign. Each case uses a new in-memory browser context.
// Start the built preview and set QA_URL, CHROMIUM_EXECUTABLE and PLAYWRIGHT_MODULE.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { chooseNativeBody, selectExplorationTool } from './panel-qa-controls.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.QA_URL || 'http://127.0.0.1:4197';
const output = process.env.QA_OUTPUT_DIR || '/tmp/panel-ux-qa';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const flights = page => page.getByTestId('exploration-screen');
const by = (page, name) => page.getByTestId(name);
const journal = page => by(page, 'journal-dialog');
const label = loc => loc.evaluate(el => (el.getAttribute('aria-label') || el.textContent || '').trim());
const visible = async loc => loc.waitFor({ state:'visible', timeout:15000 });
async function waitValue(check, expected, message) {
  const limit = Date.now() + 15000;
  let value;
  while (Date.now() < limit) {
    value = await check();
    if (value === expected) return;
    await new Promise(resolve => setTimeout(resolve, 75));
  }
  assert.equal(value, expected, message);
}
const attr = (loc, key, value) => waitValue(() => loc.getAttribute(key, {timeout:15000}), value, key + ' on ' + loc);
async function previousRows(page, store='observations') {
  // Read-only access to this case's private test database. App UI performs all writes.
  return page.evaluate(store => new Promise((resolve,reject) => {
    const request = indexedDB.open('solar-exploration');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(store)) { database.close(); resolve([]); return; }
      const read = database.transaction(store,'readonly').objectStore(store).getAll();
      read.onerror = () => { database.close(); reject(read.error); };
      read.onsuccess = () => {
        database.close();
        resolve(read.result.map(({id,bodyId,measurement,instrument,note,photo}) => ({id,bodyId,instrument,note,photoBytes:photo?.size||0,phase:measurement?.jupiterMagnetic?.phaseId, group:measurement?.jupiterMagnetic?.comparisonId})));
      };
    };
  }), store);
}
async function start(page, native=false) {
  assert.equal((await page.goto(base, {waitUntil:'domcontentloaded'})).status(), 200);
  const button = page.locator(native ? '#introGo' : '#intro-exploration');
  await visible(button);
  assert.match(await label(button), native ? /우주선 조종하기/ : /장비로 관측하기/);
  await button.click();
  if (native) await page.locator('#intro').waitFor({state:'hidden'});
  else await attr(flights(page), 'data-ready', 'true');
}
async function chooseTarget(page, body) {
  const select = flights(page).getByRole('combobox', {name:'천체 선택'});
  if (!await select.isVisible()) await by(page, 'exploration-target-toggle').click();
  await select.selectOption(body);
  await visible(by(page, 'recommend-observation'));
}
async function activateRecommendation(page, body, lesson) {
  await chooseTarget(page, body);
  const recommendation = by(page, 'recommend-observation');
  const name = await label(recommendation);
  await recommendation.click();
  await visible(by(page, lesson));
  return name;
}
async function screenshot(page, name) {
  await page.screenshot({path:join(output, name + '.png'), animations:'disabled', timeout:20000});
}
async function assertRail(page, locators) {
  const boxes = [];
  for (const loc of locators) {
    await visible(loc);
    const b = await loc.boundingBox();
    assert.ok(b && b.width >= 43.5 && b.height >= 43.5, 'Small rail touch target: ' + JSON.stringify(b));
    assert.ok(b.x >= 0 && b.y >= 0 && b.x+b.width <= page.viewportSize().width+1 && b.y+b.height <= page.viewportSize().height+1, 'Clipped rail: '+JSON.stringify(b));
    boxes.push(b);
  }
  for (let i=1; i<boxes.length; i++) {
    assert.ok(Math.abs(boxes[i].x+boxes[i].width-boxes[0].x-boxes[0].width) <= 2,'Rail right edge misaligned');
    assert.ok(boxes[i].y>=boxes[i-1].y+boxes[i-1].height-1,'Rail entries overlap: '+JSON.stringify(boxes));
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth+1);
  assert.equal(overflow,false,'Page scrolls horizontally');
  return boxes.map(b=>[Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height)]);
}
async function native(page) {
  await start(page,true);
  await screenshot(page,'native-flight');
  const initial = await page.evaluate(()=>window.__dbgState());
  assert.equal(initial.viewMode,1);
  const rail = page.locator('#native-rail');
  assert.ok(await rail.locator('#ship-view-toggle').isVisible());
  await rail.locator('#ship-view-toggle').click();
  await page.locator('#ship-view-choices [data-mode="4"]').click();
  await waitValue(()=>page.evaluate(()=>window.__dbgState().viewMode),4,'Free camera');
  await page.locator('#viewport').focus();
  await page.keyboard.press('1');
  await page.keyboard.press('Shift+4');
  await waitValue(()=>page.evaluate(()=>window.__dbgState().targetId),'earth','Keyboard body shortcut');
  await chooseNativeBody(page,'pluto', 'navigate');
  await page.locator('#native-activities').click();
  await page.locator('#pluto-observe-pair').click();
  const marker = page.locator('#pluto-barycenter');
  if (!await marker.isVisible()) await page.locator('#native-activities').click();
  const before = await marker.getAttribute('aria-pressed');
  await marker.click();await attr(marker,'aria-pressed',String(before!=='true'));
  await marker.click();await attr(marker,'aria-pressed',before);
  return {defaultMode:initial.viewMode,keyboardEarth:true,pairViewAndOverlayIndependent:true};
}
async function railSizes(page) {
  await start(page);
  const results=[];
  for (const [width,height] of [[320,568],[390,844],[844,390],[1280,720]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const list=['exploration-camera-toggle','open-instruments','exploration-journal-open'].map(id=>by(page,id));
    const rects=await assertRail(page,list);
    await list[0].click();
    await visible(by(page,'camera-4'));
    await by(page,'camera-3').click();
    await attr(by(page,'exploration-camera-toggle'),'data-mode','3');
    await screenshot(page,'flight-'+width+'x'+height);
    results.push({width,height,rects});
  }
  return {layouts:results};
}
async function routes(page) {
  await start(page);
  const names=[];
  const lessons=[
    ['moon','moon-phases-panel','moon-phases-exit'],
    ['jupiter','jupiter-magnetic-panel','jupiter-exit'],
    ['mars','mars-sunset-panel','mars-sunset-exit'],
    ['io','io-volcano-panel','io-volcano-exit'],
    ['titan','titan-rain-panel','titan-exit'],
    ['earth','earth-lesson-exit','earth-lesson-exit'],
  ];
  for (const [body,panel,back] of lessons) {
    const name=await activateRecommendation(page,body,panel);
    await by(page,back).click();
    await visible(by(page,'recommend-observation'));
    const select=flights(page).getByRole('combobox',{name:'천체 선택'});
    assert.equal(await select.inputValue(),body);
    await waitValue(()=>by(page,'recommend-observation').evaluate(el=>el===document.activeElement),true,'Focus restores to clicked card '+body);
    names.push({body,name});
  }
  const ordinary=[
    ['sun','particle','wind'], ['mercury','thermal','day'], ['venus','radar','radar'],
    ['europa','optical','fissure'], ['saturn','optical','ring_overview'],
    ['enceladus','optical','plume'], ['uranus','spectrometer','spectral'], ['neptune','optical','ring_overview'],
  ];
  for(const [body,tool,site] of ordinary) {
    await chooseTarget(page,body);
    await by(page,'recommend-observation').click();
    await visible(by(page,'instrument-panel'));
    await attr(by(page,'instrument-tool-'+tool),'aria-pressed','true');
    await waitValue(()=>by(page,'observation-feature').inputValue(),site,'Selected site on '+body);
    await page.locator('.inst-close').click();
    await visible(by(page,'recommend-observation'));
  }
  assert.equal((await previousRows(page)).length,0,'Opening recommendations wrote measurements');
  return {lessons:names,ordinary,verifiedBodies:names.length+ordinary.length,emptyRecords:true};
}
async function findFootprint(page, phase) {
  const coords=phase==='A' ? [.587879158,.2858466995] : [-.0122206684,.4381733695];
  const candidates = by(page,'jupiter-magnetic-panel').locator('[data-candidate-uv]');
  const candidate = await candidates.evaluateAll((nodes,coords)=>nodes.find(el=>{
    const [u,v]=el.dataset.candidateUv.split(',').map(Number);
    return Math.hypot(u-coords[0],v-coords[1]) < .001;
  })?.dataset.testid, coords);
  assert.ok(candidate,'No equivalent keyboard candidate for phase '+phase);
  await by(page,candidate).focus();
  await page.keyboard.press('Enter');
  await attr(by(page,'jupiter-record-'+phase),'data-state','saved');
}
async function oneRecord(page) {
  await start(page);
  await activateRecommendation(page,'jupiter','jupiter-magnetic-panel');
  const lesson=by(page,'jupiter-magnetic-panel');
  const group=await lesson.getAttribute('data-comparison-id');
  await by(page,'jupiter-half').click();
  await by(page,'jupiter-uv').click();
  await attr(lesson,'data-view','uv');
  await findFootprint(page,'A');
  const [first]=await previousRows(page);
  assert.equal(first.group,group);
  assert.equal(first.phase,'A');
  const open=by(page,'jupiter-open-journal');
  await open.click();
  await visible(journal(page));
  const record=by(page,'journal-record-'+first.id);
  await record.click();
  await by(page,'journal-back').click();
  await visible(record);
  await by(page,'journal-back').click();
  await journal(page).waitFor({state:'hidden'});
  await attr(lesson,'data-phase','A');
  await attr(lesson,'data-view','uv');
  await attr(lesson,'data-comparison-id',group);
  await open.click();
  await record.click();
  const note=journal(page).getByRole('textbox').first();
  await page.setViewportSize({width:390,height:844});
  await note.fill('빛점 1 2 3 4');
  await page.setViewportSize({width:844,height:390});
  const noteId=await note.evaluate(el=>el.closest('[data-testid]')?.dataset.testid);
  assert.ok(noteId,'Journal text editing surface missing after rotation');
  assert.equal(await note.inputValue(),'빛점 1 2 3 4');
  await note.press('End');await note.press('Space');await note.press('1');
  assert.equal(await note.inputValue(),'빛점 1 2 3 4 1');
  const resume=by(page,'jupiter-record-observe');
  assert.match(await label(resume),/위치 B/);
  await resume.click();
  await journal(page).waitFor({state:'hidden'});
  await attr(lesson,'data-phase','B');
  await attr(lesson,'data-comparison-id',group);
  await findFootprint(page,'B');
  const records=await previousRows(page);
  assert.deepEqual(records.map(r=>r.phase).sort(),['A','B']);
  assert.ok(records.every(r=>r.group===group));
  await by(page,'jupiter-connection').click();
  await attr(lesson,'data-view','connection');
  await screenshot(page,'classroom-connection');
  return {sameGroup:true,directlyRestoredPhase:'A',explicitResume:'B',uniqueObservations:records.length,metadata:records.map(r=>({body:r.bodyId,phase:r.phase})),keyboardDraft:true};
}
async function races(page) {
  await start(page);
  await chooseTarget(page,'jupiter');
  const pattern='**/JupiterMagneticPanel-*.js';
  let seen=false;
  let release;
  const hold=new Promise(resolve=>{release=resolve;});
  await page.route(pattern,async route=>{seen=true; await hold; await route.continue().catch(()=>{});});
  try {
    await by(page,'recommend-observation').dblclick({timeout:6000}).catch(async error=>{
      // Temporary button removal after the first click is acceptable only if entry actually started.
      if(!seen)throw error;
    });
    await waitValue(()=>seen,true,'Jupiter chunk was not requested');
    const loading=page.getByRole('button',{name:/돌아가기/}).filter({visible:true});
    await loading.last().click();
    await chooseTarget(page,'mars');
    await by(page,'recommend-observation').click();
    release();
    await visible(by(page,'mars-sunset-panel'));
    await by(page,'mars-sunset-compare').click();
    assert.equal(await by(page,'jupiter-magnetic-panel').count(),0);
    assert.equal((await previousRows(page)).length,0);
  } finally {release();}
  return {cancelledJupiter:true,newTarget:'mars',spuriousRecords:0};
}
async function freeEquipment(page){
  await start(page);
  await chooseTarget(page,'moon');
  await selectExplorationTool(page,'gravity');
  const tool=by(page,'instrument-panel');
  await tool.getByRole('button',{name:'2 m',exact:true}).click();
  const feature=by(page,'observation-feature');
  if(await feature.isVisible()) await feature.selectOption('gravity');
  const act=by(page,'instrument-scan');
  await waitValue(()=>act.isEnabled(),true,'Gravity action ready');
  await act.click();
  await waitValue(()=>by(page,'instrument-save').isEnabled(),true,'Result available to save');
  await by(page,'instrument-save').click();
  await waitValue(async()=>(await previousRows(page)).length,1,'Manual measurement saved');
  const [entry]=await previousRows(page);
  assert.equal(entry.instrument,'gravity');assert.equal(entry.bodyId,'moon');
  return {body:entry.bodyId,instrument:entry.instrument,uniqueObservations:1};
}
async function nativeBridge(page) {
  await start(page,true);
  await chooseNativeBody(page,'jupiter', 'navigate');
  await page.locator('#viewport').focus();
  await page.keyboard.press('2');
  const before=await page.evaluate(()=>window.__dbgState());
  await page.locator('#native-primary-activity').click();
  await visible(by(page,'jupiter-magnetic-panel'));
  await by(page,'jupiter-exit').click();
  await visible(flights(page));
  await flights(page).locator('.exploration-back').click();
  await flights(page).waitFor({state:'hidden'});
  const after=await page.evaluate(()=>window.__dbgState());
  assert.equal(after.targetId,before.targetId);
  assert.equal(after.viewMode,before.viewMode);
  await waitValue(()=>page.evaluate(()=>document.activeElement?.id),'native-primary-activity','Native recommendation focus after survey return');
  const active=await page.evaluate(()=>document.activeElement.id);
  await chooseNativeBody(page,'charon', 'navigate');
  await page.locator('#exploration-open').click();
  const target=flights(page).getByRole('combobox',{name:'천체 선택'});
  assert.equal(await target.inputValue(),'','Native-only target should request a survey target');
  await flights(page).locator('.exploration-back').click();
  await flights(page).waitFor({state:'hidden'});
  assert.equal((await page.evaluate(()=>window.__dbgState())).targetId,'charon');
  return {nativeTarget:after.targetId,nativeCamera:after.viewMode,nativeFocus:active,unsupported:'charon'};
}

async function oldProfile(page) {
  const oldBase=process.env.QA_LEGACY_URL;
  assert.ok(oldBase,'For the upgrade case serve an unmodified build of the previous revision and set QA_LEGACY_URL.');
  const candidateOrigin=new URL(base).origin;
  // Serving the two revisions at one origin reproduces a deployed update without
  // seeding records through internal APIs. Only this isolated context is affected.
  const sameOrigin=url=>url.origin===candidateOrigin;
  await page.route(sameOrigin,async route=>{
    const original=new URL(route.request().url());
    const source=new URL(original.pathname+original.search,oldBase);
    await route.fulfill({response:await route.fetch({url:source.href})});
  });
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.locator('#intro-exploration.show').click();
  await attr(flights(page),'data-ready','true');
  await flights(page).getByRole('combobox',{name:'천체 선택'}).selectOption('moon');
  await by(page,'open-instruments').click();
  await by(page,'observation-feature').selectOption('crater');
  await by(page,'instrument-panel').getByRole('button',{name:'선택 지점 조준'}).click();
  await by(page,'instrument-scan').click();
  await by(page,'instrument-save').click();
  await waitValue(async()=>(await previousRows(page)).length,1,'Previous version saved a record');
  await by(page,'instrument-panel').getByRole('button',{name:'관측일지',exact:true}).click();
  const [record]=await previousRows(page);
  await by(page,'journal-record-'+record.id).click();
  const legacyNote='충돌구 가장자리를 관찰했어요.';
  await journal(page).getByRole('textbox').first().fill(legacyNote);
  await journal(page).getByRole('button',{name:'메모 저장',exact:true}).click();
  await waitValue(async()=>(await previousRows(page))[0]?.note,legacyNote,'Previous version saved note');
  await page.unroute(sameOrigin);
  await start(page);
  await by(page,'exploration-journal-open').click();
  await by(page,'journal-record-'+record.id).click();
  assert.equal(await journal(page).getByRole('textbox').first().inputValue(),legacyNote);
  const [after]=await previousRows(page);
  assert.ok(record.photoBytes>0);assert.equal(after.photoBytes,record.photoBytes);
  assert.equal(after.id,record.id);assert.equal(after.bodyId,'moon');assert.equal(after.instrument,'optical');
  await by(page,'journal-back').click();
  await journal(page).getByRole('button',{name:'관측 미션',exact:true}).click();
  assert.equal(await journal(page).locator('button[data-testid^="mission-"]').count(),22);
  return {previousRecordPersisted:true,oldPhotoRecord:true,oldNoteRestored:true,missions:22};
}
const tests={native,layouts:railSizes,routes,'one-record':oneRecord,race:races,equipment:freeEquipment,'native-bridge':nativeBridge,...(process.env.QA_LEGACY_URL?{upgrade:oldProfile}:{})};
const sections=(process.env.QA_SECTIONS||Object.keys(tests).join(',')).split(',');
await mkdir(output,{recursive:true});
const report={url:base,browser:browser.version(),results:{},failures:{},
  limitations:['Chromium software rendering. Touch layout emulation does not test physical devices, screen-readers or student learning.']};
try {
  for (const section of sections) {
    assert.ok(tests[section],'Unknown QA_SECTIONS value '+section);
    const context=await browser.newContext({viewport:{width:1280,height:720},reducedMotion:'reduce',hasTouch:section==='layouts'});
    if(!['native','native-bridge'].includes(section))await context.addInitScript(()=>{
      const getContext=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(kind,...args){
        if(this.classList.contains('exploration-canvas') && /webgl/i.test(kind))return null;
        return getContext.call(this,kind,...args);
      };
    });
    const page=await context.newPage();
    const errors=[];
    page.setDefaultTimeout(12000);
    page.on('pageerror',error=>errors.push(error.message));
    try {
      const result=await tests[section](page);
      assert.deepEqual(errors,[],'Unexpected page error');
      report.results[section]={...result,pageErrors:errors};
      console.log('PASS',section);
    } catch(error) {
      report.failures[section]={error:String(error.stack||error),pageErrors:errors};
      console.error('FAIL',section,String(error));
      await screenshot(page,'failure-'+section).catch(()=>{});
      process.exitCode=1;
    } finally {
      await context.close();
      await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
    }
  }
} finally {
  await browser.close();
}
