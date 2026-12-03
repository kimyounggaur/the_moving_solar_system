// Io volcano acceptance checks in the real production build. No app dependency.
import assert from 'node:assert/strict';
import { selectExplorationTool } from './panel-qa-controls.mjs';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
// pngjs is external QA tooling, like Playwright; no app runtime dependency.
const { PNG } = require(process.env.PNGJS_MODULE || 'pngjs');
const address = process.env.QA_URL || 'http://127.0.0.1:4192';
const output = process.env.QA_OUTPUT_DIR || '/tmp/io-volcano-qa';
const sections = (process.env.QA_SECTIONS || 'webgl,fallback,mobile,mobile-webgl,keyboard,storage,context-loss,renderer-fallback,asset-fallback,lifecycle,playback,mobile-playback').split(',');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'],
});
await mkdir(output, { recursive: true });
const report = { date: new Date().toISOString(), url: address, browser: browser.version(), results: {}, failures: {}, limitations: ['Software WebGL2 via SwiftShader. Mobile sizes and touch are emulated; physical GPU, Safari, and screen reader are not measured.'] };
const screen = page => page.getByTestId('exploration-screen');
const result = page => page.getByTestId('instrument-panel');
const tools = page => page.locator('.instrument-layer');
const target = page => screen(page).getByRole('combobox', { name: '천체 선택' });
const feature = page => page.getByTestId('observation-feature');
const scanButton = page => page.getByTestId('instrument-scan');
const saveButton = page => page.getByTestId('instrument-save');
const live = page => result(page).locator('.inst-live');
const journal = page => page.getByTestId('journal-dialog');
const id = (page, name) => page.getByTestId('io-volcano-' + name);
async function eventually(check, description, timeout = 20000) {
  const deadline = Date.now() + timeout;
  do {
    const value = await check();
    if (value) return value;
    await new Promise(resolve => setTimeout(resolve, 100));
  } while (Date.now() < deadline);
  assert.fail(description);
}
const hasText = (locator, value, timeout) => eventually(async () => await locator.textContent() === value, 'Missing text ' + value, timeout);
const hasAttr = (locator, name, value, timeout) => eventually(async () => await locator.getAttribute(name) === value, 'Missing attribute ' + name + '=' + value, timeout);
const enabled = locator => eventually(() => locator.isEnabled(), 'Expected enabled control');
const visible = locator => locator.waitFor({ state: 'visible', timeout: 30000 });
const hidden = locator => locator.waitFor({ state: 'hidden', timeout: 30000 });
const screenshot = (page, name) => page.screenshot({ path: output + '/' + name + '.png', animations: 'disabled', timeout: 30000 });
async function rows(page, store = 'observations') {
  return page.evaluate(store => new Promise((resolve, reject) => {
    const open = indexedDB.open('solar-exploration', 2);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(store, 'readonly').objectStore(store).getAll();
      tx.onerror = () => { db.close(); reject(tx.error); };
      tx.onsuccess = () => {
        db.close();
        resolve(tx.result.map(({ photo, ...record }) => ({ ...record, photoSize: photo?.size ?? 0, photoType: photo?.type })));
      };
    };
  }),store);
}
async function newContext({ width = 1280, height = 800, mobile = false, fallback = false, blocked = false, normal = false, forceLessonFallback = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, reducedMotion: normal ? 'no-preference' : 'reduce' });
  const page = await context.newPage();
  const errors = [];
  const failedResponses = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('response', response => {
    if (response.status() >= 400 && new URL(response.url()).origin === new URL(address).origin) failedResponses.push([response.status(), response.url()]);
  });
  await page.addInitScript(({ fallback, blocked, forceLessonFallback }) => {
    if (fallback) {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
        if (/webgl/i.test(kind) && this.classList.contains('exploration-canvas')) return null;
        return original.call(this, kind, ...args);
      };
    }
    if (blocked) {
      const originalOpen = Object.getOwnPropertyDescriptor(IDBFactory.prototype, 'open');
      Object.defineProperty(IDBFactory.prototype, 'open', { configurable:true, value() { throw new DOMException('Blocked by browser settings', 'SecurityError'); } });
      window.__ioQARestoreIDB = () => Object.defineProperty(IDBFactory.prototype,'open',originalOpen);
    }
    if (forceLessonFallback) {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
        if (/webgl/i.test(kind) && this.classList.contains('io-volcano-canvas')) return null;
        return getContext.call(this, kind, ...args);
      };
    }
    const contexts = new Map();
    const contextLost = new WeakSet();
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
      const context = getContext.call(this, kind, ...args);
      if (context && /webgl/i.test(kind) && !contexts.has(this)) {
        contexts.set(this, context);
        this.addEventListener('webglcontextlost', () => contextLost.add(context));
      }
      return context;
    };
    const counts = new WeakMap();
    for (const type of ['Buffer', 'Texture', 'Program', 'VertexArray', 'Framebuffer', 'Renderbuffer']) {
      const proto = WebGL2RenderingContext.prototype;
      const create = proto['create' + type], remove = proto['delete' + type];
      if (!create || !remove) continue;
      proto['create' + type] = function(...args) {
        const object = create.apply(this, args);
        const current = counts.get(this) ?? {};
        if (object) (current[type] ??= new Set()).add(object);
        counts.set(this, current);
        return object;
      };
      proto['delete' + type] = function(object) {
        counts.get(this)?.[type]?.delete(object);
        return remove.call(this, object);
      };
    }
    window.__ioQAGL = () => [...contexts].map(([canvas, context])=>({className:canvas.className, connected:canvas.isConnected, lost:contextLost.has(context)||context.isContextLost(), resources:Object.fromEntries(Object.entries(counts.get(context)??{}).map(([name,set])=>[name,set.size]))}));
    window.__ioQALose = () => {
      const panel = document.querySelector('[data-testid="io-volcano-panel"]');
      const entry = [...contexts].find(([canvas,context]) => panel?.contains(canvas) && !context.isContextLost());
      if (!entry) return false;
      entry[1].getExtension('WEBGL_lose_context')?.loseContext();
      return true;
    };
  }, { fallback, blocked, forceLessonFallback });
  return { page, context, errors, failedResponses };
}
async function start(page, fallback = false) {
  await page.goto(address.replace(/\/$/, '') + '/', {waitUntil:'domcontentloaded',timeout:60000});
  await page.locator('#introGo.show').waitFor({timeout:60000});
  await page.locator('#introGo').click({timeout:60000});
  await hidden(page.locator('#intro'));
  await page.locator('#exploration-open').click({timeout:20000});
  await visible(screen(page));
  await hasAttr(screen(page), 'data-ready', 'true', 30000);
  await hasAttr(screen(page), 'data-static', String(fallback), 30000);
}
async function chooseTool(page, tool) {
  if (!await tools(page).isVisible()) await page.getByTestId('open-instruments').click();
  await visible(tools(page));
  const button = page.getByTestId('instrument-tool-' + tool);
  await selectExplorationTool(page, tool);
  await hasAttr(button,'aria-pressed','true');
}
async function aimAt(page, body, tool, point) {
  await target(page).selectOption(body);
  await chooseTool(page, tool);
  await feature(page).selectOption(point);
  await result(page).getByRole('button', { name:'관측 위치로 이동', exact:true }).click();
  if (!['gravity','magnetometer','particle'].includes(tool)) {
    await result(page).getByRole('button', {name:/선택 지점 조준|표면을 정면으로 조준/}).click();
  }
  await enabled(scanButton(page));
}
async function acquire(page, save=true) {
  await scanButton(page).click();
  await hasText(live(page),'관측 완료',25000);
  if (save) {
    await saveButton(page).click();
    await hasText(live(page),'일지 저장 완료',15000);
  }
}
async function openJournal(page) {
  if (await tools(page).isVisible()) await result(page).locator('.inst-close').click();
  await page.getByTestId('exploration-journal-open').click();
  await visible(journal(page));
}
async function oldIoObservation(page, point) {
  await aimAt(page,'io','thermal',point);
  await acquire(page);
  const observation = (await rows(page)).find(r=>r.bodyId==='io' && r.instrument==='thermal' && r.featureId===point);
  assert.equal(observation.measurement.scenario, 'thermal-relative-v1');
  assert.equal(observation.measurement.unit, '상대 열 신호');
  assert.deepEqual(observation.measurement.range, [0,1]);
  assert.equal(observation.measurement.quality, 'valid');
  assert.equal(observation.measurement.values[0], point==='hotspot'?.78:.22);
  return observation;
}

async function ioMission(page, records, alreadyOpened = false, submit = true) {
  if (!alreadyOpened) {
    await openJournal(page);
    await journal(page).getByRole('button',{name:'관측 미션',exact:true}).click();
    await journal(page).getByTestId('mission-io').click();
  }
  const dialog = journal(page);
  await visible(dialog.getByTestId('mission-submit'));
  const picks = dialog.locator('[data-testid^="mission-pick-"]');
  for (const pick of await picks.all()) if (await pick.isChecked()) await pick.uncheck();
  for (const r of records) await dialog.getByTestId('mission-pick-'+r.id).check();
  await hasText(dialog.locator('.journal-verdict'), '두 기록을 근거로 사용할 수 있어요.');
  if (submit) {
    await dialog.getByTestId('mission-answer-2').check();
    await dialog.getByRole('textbox', {name:'관측한 근거로 설명하기'}).fill('같은 범례에서 열점의 상대 신호가 더 커요.');
    await dialog.getByTestId('mission-submit').click();
    await eventually(async()=> (await dialog.locator('.journal-mission').getByRole('status').textContent()).includes('근거와 결론을 저장했어요.'),'Missing mission completion');
  }
}

async function baseline({page}) {
  await start(page,true);
  const hot = await oldIoObservation(page,'hotspot');
  await screenshot(page,'baseline-hotspot');
  const control = await oldIoObservation(page,'control');
  await screenshot(page,'baseline-control');
  await ioMission(page,[hot,control]);
  await screenshot(page,'baseline-mission');
  await start(page,true);
  assert.equal((await rows(page)).length,2);
  assert.equal((await rows(page,'conclusions')).filter(c=>c.id==='io' && c.completed).length,1);
  return {values:[hot.measurement.values[0],control.measurement.values[0]],scenario:hot.measurement.scenario,unit:hot.measurement.unit,range:hot.measurement.range,ids:[hot.id,control.id],mission:'io',persisted:true};
}

const panel = page => id(page,'panel');
const canvas = page => panel(page).locator('.io-volcano-canvas');
const snapshot = async page => ({time:Number(await panel(page).getAttribute('data-time')),channel:await panel(page).getAttribute('data-channel'),feature:await panel(page).getAttribute('data-feature'),tide:await panel(page).getAttribute('data-tide'),view:await panel(page).getAttribute('data-view'),locked:await panel(page).getAttribute('data-locked')});
const row = (page, point) => id(page,'result-'+point);
const checkRow = (page, point, status) => hasAttr(row(page,point),'data-status',status);

async function enterLesson(page, view, checkDiscovery=false) {
  if (checkDiscovery) {
    await target(page).selectOption('earth'); await chooseTool(page,'optical');
    assert.equal(await id(page,'enter').count(),0);
    await target(page).selectOption('io'); await chooseTool(page,'thermal');
    assert.equal(await id(page,'enter').count(),0);
  }
  await target(page).selectOption('io'); await chooseTool(page,'optical');
  const flight = {target:await target(page).inputValue(), mode:await page.getByTestId('exploration-camera-toggle').getAttribute('data-mode'),tool:'optical'};
  await id(page,'enter').click();
  await visible(panel(page)); await visible(canvas(page));
  await visible(id(page,'marker-hotspot')); await visible(id(page,'marker-control'));
  await hasAttr(panel(page),'data-view',view);
  await hasAttr(panel(page),'data-time','0');
  await hasAttr(panel(page),'data-channel','optical');
  await hasAttr(panel(page),'data-locked','false');
  assert.equal(await panel(page).getAttribute('data-tide'),'false');
  return flight;
}

async function seek(page, value) {
  await id(page,'time').fill(String(value));
  await eventually(async()=>Math.abs((await snapshot(page)).time-value)<.001,'Seek to '+value);
}
async function selectChannel(page, channel) {
  await id(page,channel).click();
  await hasAttr(panel(page),'data-channel',channel);
}
async function markerPositions(page) {
  await canvas(page).scrollIntoViewIfNeeded();
  const result = {};
  for(const point of ['hotspot','control']) {
    await visible(id(page,'marker-'+point));
    const m=await id(page,'marker-'+point).boundingBox();
    result[point]=[m.x+m.width/2,m.y+m.height/2];
  }
  return result;
}
function assertSameMarkers(a,b) {
  for(const point of ['hotspot','control']) for(const [axis,n] of a[point].entries())
    assert.ok(Math.abs(n-b[point][axis])<=1,point+' marker projection changed');
}

async function captureCanvas(page, name) {
  const bytes=await canvas(page).screenshot({path:output+'/'+name+'.png',animations:'disabled',timeout:30000});
  return PNG.sync.read(bytes);
}
async function validateThermalPixels(page) {
  const p=await markerPositions(page);
  const b=await canvas(page).boundingBox();
  const lut=PNG.sync.read(await (await page.request.get(new URL('/exploration/textures/thermal_relative_lut.png',address).href)).body());
  // Hide selection labels only while taking an unobstructed diagnostic screenshot.
  for(const point of ['hotspot','control']) await id(page,'marker-'+point).evaluate(node=>node.style.visibility='hidden');
  const img=await captureCanvas(page,'thermal-pixels');
  for(const point of ['hotspot','control']) await id(page,'marker-'+point).evaluate(node=>node.style.removeProperty('visibility'));
  const result={};
  for(const point of ['hotspot','control']) {
    const signal=point==='hotspot'?.78:.22;
    const label=point;
    const x=Math.round((p[point][0]-b.x)*img.width/b.width);
    const y=Math.round((p[point][1]-b.y)*img.height/b.height);
    const expected=[...lut.data.subarray((Math.floor(lut.height/2)*lut.width+Math.round(signal*(lut.width-1)))*4,(Math.floor(lut.height/2)*lut.width+Math.round(signal*(lut.width-1)))*4+3)];
    const actual=[...img.data.subarray((y*img.width+x)*4,(y*img.width+x)*4+3)];
    result[label]={signal,xy:[x,y],expected,actual,maxChannelDelta:Math.max(...actual.map((v,i)=>Math.abs(v-expected[i])))};
  }
  return result;
}

async function scanPoint(page, point, useMarker=false) {
  await id(page,useMarker?'marker-'+point:point).click();
  await hasAttr(panel(page),'data-feature',point);
  await enabled(id(page,'scan'));
  await id(page,'scan').click();
  await checkRow(page,point,'measured');
  await hasAttr(panel(page),'data-locked','true');
  assert.ok((await row(page,point).textContent()).includes(point==='hotspot'?'0.78':'0.22'));
}

async function savePoint(page, point, expected='saved') {
  await enabled(id(page,'save'));
  await id(page,'save').click();
  await checkRow(page,point,expected);
}
async function validateTide(page) {
  const before=await snapshot(page);
  await id(page,'tide').click();
  await hasAttr(panel(page),'data-tide','true');
  const result=[];
  for(const phase of [0,25,50,75,100]) {
    await id(page,'orbit').fill(String(phase));
    const km = Number(await id(page,'distance').getAttribute('data-km'));
    const k = Number(await id(page,'elongation').getAttribute('data-scale'));
    const expected = {0:420100,25:421800,50:423500,75:421800,100:420100}[phase];
    assert.equal(Math.round(km/100)*100,expected);
    if([0,100].includes(phase)) assert.ok(Math.abs(k-1.10)<.001);
    if(phase===50) assert.ok(Math.abs(k-1.02)<.001);
    result.push({phase,km,k});
    if([0,50].includes(phase)) await screenshot(page,'tide-'+phase);
  }
  assert.ok(Math.abs(result[0].km-result.at(-1).km)<.000001);
  assert.ok(Math.abs(result[1].km-result[3].km)<.000001);
  await id(page,'return').click();
  await hasAttr(panel(page),'data-tide','false');
  assert.deepEqual(await snapshot(page),before,'Returning from tide must restore the still scene');
  return result;
}
async function verifySavedPair(page,pair,frame) {
  assert.equal(pair.length,2);
  assert.notEqual(pair[0].id,pair[1].id);
  const meta=pair.map(row=>row.measurement.ioVolcano);
  assert.ok(meta.every(m=>m.modelVersion==='io-volcano-v1' && m.cameraPreset==='terminator-side-v1' && Math.abs(m.plumeTimeSec-frame)<.001));
  assert.equal(meta[0].comparisonId,meta[1].comparisonId);
  assert.equal(new Set(meta.map(m=>m.featureId)).size,2);
  assert.equal(pair[0].world.viewKind,pair[1].world.viewKind);
  for(const r of pair) {
    assert.equal(r.measurement.scenario,'thermal-relative-v1');
    assert.equal(r.measurement.unit,'상대 열 신호');
    assert.deepEqual(r.measurement.range,[0,1]);
    assert.equal(r.measurement.quality,'valid');
    assert.equal(r.measurement.values[0],r.featureId==='hotspot'?.78:.22);
    assert.ok(r.measurement.sourceIds.includes('io-jiram'));
  }
  return meta;
}

async function functional({page},fallback=false) {
  await start(page,fallback);
  const oldHot = await oldIoObservation(page,'hotspot');
  const oldControl = await oldIoObservation(page,'control');
  const flight = await enterLesson(page,fallback?'2d':'webgl',true);
  await screenshot(page,'initial');
  await seek(page,3.4);
  const beforeTide=await snapshot(page);
  const tide=await validateTide(page);
  assert.deepEqual(await snapshot(page),beforeTide);
  assert.equal((await rows(page)).length,2,'Tide must not create observations');
  await id(page,'keyframe').click();
  await hasAttr(panel(page),'data-time','6');
  await page.waitForTimeout(400);
  await screenshot(page,'optical-6');
  const keyFrame=await captureCanvas(page,'optical-canvas-6');
  await seek(page,3);
  await seek(page,6);
  const repeat=await captureCanvas(page,'optical-repeat-6');
  const identicalPixels=keyFrame.data.equals(repeat.data);
  assert.ok(identicalPixels,'Fixed 3 -> 6s seek must reproduce the same canvas frame');
  await selectChannel(page,'thermal');
  const positions=await markerPositions(page);
  await screenshot(page,'thermal-6');
  const pixels=await validateThermalPixels(page);
  assert.ok(Object.values(pixels).every(v=>v.maxChannelDelta<=3),'Thermal target pixels must match the fixed LUT: '+JSON.stringify(pixels));
  for(let i=0;i<3;i++) {
    await selectChannel(page,'optical');
    await selectChannel(page,'thermal');
    assertSameMarkers(positions,await markerPositions(page));
  }
  const canvasBox=await canvas(page).boundingBox();
  await id(page,'scene').click({position:{x:canvasBox.width*.025,y:canvasBox.height*.025}});
  assert.equal(await id(page,'scan').isEnabled(),false);
  assert.equal((await rows(page)).length,2);
  // Scan cancellation via real DOM actions issued in one turn to leave time before the 800ms completion.
  await id(page,'hotspot').click();
  await page.evaluate(()=>{
    document.querySelector('[data-testid="io-volcano-scan"]').click();
    document.querySelector('[data-testid="io-volcano-control"]').click();
  });
  await page.waitForTimeout(1000);
  await checkRow(page,'hotspot','unobserved');
  await checkRow(page,'control','unobserved');
  await hasAttr(panel(page),'data-locked','false');
  await scanPoint(page,'hotspot',true);
  assert.equal(await id(page,'time').isEnabled(),false);
  assert.equal(await id(page,'play').isEnabled(),false);
  // Double action at save edge; lock is synchronous.
  await page.evaluate(()=>{
    const b=document.querySelector('[data-testid="io-volcano-save"]');
    b.click();b.click();
  });
  await checkRow(page,'hotspot','saved');
  assert.equal((await rows(page)).length,3);
  await selectChannel(page,'optical');
  await selectChannel(page,'thermal');
  assertSameMarkers(positions,await markerPositions(page));
  await scanPoint(page,'control',true);
  await savePoint(page,'control');
  const pair=(await rows(page)).filter(r=>r.measurement.ioVolcano);
  const meta=await verifySavedPair(page,pair,6);
  await screenshot(page,'pair-saved');
  await validateTide(page);
  assert.equal((await rows(page)).length,4);
  await id(page,'journal').click();
  await visible(journal(page));
  // With both existing and new records, confirm old+new and new+new pair predicates.
  const find=(records,feature)=>records.find(r=>r.featureId===feature);
  await ioMission(page,[oldHot,find(pair,'control')],true,false);
  await ioMission(page,[oldHot,oldControl],true,false);
  const picks=journal(page).locator('[data-testid^="mission-pick-"]');
  for(const pick of await picks.all()) if(await pick.isChecked()) await pick.uncheck();
  for(const r of [oldHot,find(pair,'hotspot')]) await journal(page).getByTestId('mission-pick-'+r.id).check();
  await eventually(async()=> (await journal(page).locator('.journal-verdict').textContent())!=='두 기록을 근거로 사용할 수 있어요.','Same-feature pair was accepted');
  assert.equal(await journal(page).getByTestId('mission-submit').isEnabled(),false);
  await ioMission(page,[find(pair,'hotspot'),find(pair,'control')],true,true);
  await screenshot(page,'mission-mixed-and-new');
  const ids=(await rows(page)).map(r=>r.id).sort();
  await start(page,fallback);
  assert.deepEqual((await rows(page)).map(r=>r.id).sort(),ids);
  assert.ok((await rows(page,'conclusions')).find(c=>c.id==='io')?.completed);
  await openJournal(page);
  await journal(page).getByTestId('journal-record-'+pair[0].id).click();
  await visible(journal(page).getByTestId('journal-io-volcano'));
  assert.ok((await journal(page).getByTestId('journal-io-volcano').textContent()).includes(meta[0].comparisonId));
  await screenshot(page,'stored-detail');
  await start(page,fallback);
  await enterLesson(page,fallback?'2d':'webgl');
  await id(page,'exit').click();
  await hidden(panel(page));
  assert.equal(await target(page).inputValue(),flight.target);
  await hasAttr(page.getByTestId('exploration-camera-toggle'),'data-mode',flight.mode);
  await hasAttr(page.getByTestId('instrument-tool-optical'),'aria-pressed','true');
  await eventually(()=>page.evaluate(()=>document.activeElement?.getAttribute('data-testid')==='io-volcano-enter'),'Entry focus not restored');
  return {existingRecords:[oldHot.id,oldControl.id],newPair:pair.map(r=>({id:r.id,feature:r.featureId,meta:r.measurement.ioVolcano,value:r.measurement.values[0]})),sameFrame:meta[0].plumeTimeSec,markerPositions:positions,thermalPixelSamples:pixels,seekPixelsIdentical:identicalPixels,tide,pairsAccepted:['old+new','old+old','new+new'],persistedAfterReload:true,selectionCancellation:true,duplicateSavePrevented:true,restoredFlight:true};
}

async function fallback(test) {
  return functional(test,true);
}
async function webgl(test) {
  return functional(test,false);
}
async function keyboard({page}) {
  await start(page,true);
  await enterLesson(page,'2d');
  const focusTrail=[];
  for(let i=0;i<30;i++) {
    await page.keyboard.press('Tab');
    assert.ok(await panel(page).evaluate(node=>node.contains(document.activeElement)));
    focusTrail.push(await page.evaluate(()=>document.activeElement?.getAttribute('data-testid')||document.activeElement?.textContent?.trim().slice(0,35)));
  }
  const perform=async name=>{
    let reached=false;
    for(let i=0;i<70;i++){
      if(await page.evaluate(name=>document.activeElement?.getAttribute('data-testid')===name,'io-volcano-'+name)){reached=true;break}
      await page.keyboard.press('Tab');
    }
    assert.ok(reached,'Keyboard could not reach '+name);
    await page.keyboard.press('Enter');
  };
  await perform('keyframe');await hasAttr(panel(page),'data-time','6');
  await perform('thermal');
  await perform('control');await perform('scan');await checkRow(page,'control','measured');await perform('save');await checkRow(page,'control','saved');
  await perform('hotspot');await perform('scan');await checkRow(page,'hotspot','measured');await perform('save');await checkRow(page,'hotspot','saved');
  const pair=await rows(page);
  const first=await verifySavedPair(page,pair,6);
  await perform('tide');
  await page.keyboard.press('Escape');await hasAttr(panel(page),'data-tide','false');
  await perform('new-comparison');
  await hasAttr(panel(page),'data-locked','false');
  await perform('hotspot');await perform('scan');await checkRow(page,'hotspot','measured');await perform('save');await checkRow(page,'hotspot','saved');
  const extra=(await rows(page)).find(r=>!pair.some(old=>old.id===r.id));
  assert.notEqual(extra.measurement.ioVolcano.comparisonId,first[0].comparisonId);
  await page.keyboard.press('Escape');await hidden(panel(page));
  await eventually(()=>page.evaluate(()=>document.activeElement?.getAttribute('data-testid')==='io-volcano-enter'),'Keyboard entry focus restore');
  return {focusTrail,keyboardOnlySavedPair:true,reverseOrder:true,resetCreatesNewComparison:true,escapeAndFocusRestored:true,rows:3};
}
async function storage({page}) {
  await start(page,true);
  await enterLesson(page,'2d');
  await id(page,'keyframe').click();
  await selectChannel(page,'thermal');
  await scanPoint(page,'hotspot');
  await savePoint(page,'hotspot','session');
  await screenshot(page,'storage-session');
  // A session observation exists and is retriable from the existing journal.
  await id(page,'exit').click();
  await openJournal(page);
  const entries=journal(page).locator('[data-testid^="journal-record-"]');
  assert.equal(await entries.count(),1);
  await entries.first().click();
  assert.ok((await journal(page).textContent()).includes('이 탭에만 보관됨'));
  const text=await journal(page).textContent();
  await page.evaluate(()=>window.__ioQARestoreIDB());
  await journal(page).getByRole('button',{name:'저장 다시 시도',exact:true}).click();
  await eventually(async()=> (await rows(page)).length===1,'Retry did not persist observation');
  await hidden(journal(page).getByRole('button',{name:'저장 다시 시도',exact:true}));
  const [recovered]=await rows(page);
  assert.equal(recovered.measurement.values[0],.78);
  return {sessionOnly:true,oneSessionRecord:true,retryPersistedExactlyOne:true,recoveredId:recovered.id,notice:text.slice(0,500)};
}
async function contextLoss({page}) {
  await start(page,false);
  await enterLesson(page,'webgl');
  await id(page,'keyframe').click();
  await selectChannel(page,'thermal');
  await scanPoint(page,'hotspot');await savePoint(page,'hotspot');
  await id(page,'control').click();
  await page.evaluate(()=>{document.querySelector('[data-testid="io-volcano-scan"]').click();window.__ioQALose()});
  await hasAttr(panel(page),'data-view','2d',20000);
  await checkRow(page,'hotspot','saved');
  await checkRow(page,'control','unobserved');
  assert.equal((await snapshot(page)).time,6);
  await scanPoint(page,'control');await savePoint(page,'control');
  const pair=(await rows(page)).filter(r=>r.measurement.ioVolcano);
  await verifySavedPair(page,pair,6);
  assert.deepEqual(pair.map(r=>r.measurement.ioVolcano.renderMode).sort(),['2d','webgl']);
  await screenshot(page,'context-restoration');
  return {before:'webgl',after:'2d',sameFrame:true,unfinishedScanCancelled:true,alreadySavedRetained:true,recordCount:2};
}
async function mobile(_test,real=false) {
  const result=[];
  for(const [width,height] of [[320,568],[390,844],[844,390]]) {
    const test=await newContext({width,height,mobile:true,fallback:!real});
    const {page}=test;
    try {
      await start(page,!real);await enterLesson(page,real?'webgl':'2d');
      await id(page,'keyframe').click();await selectChannel(page,'thermal');
      const positions=await markerPositions(page);
      const b=await canvas(page).boundingBox();
      for (const [x,y] of Object.values(positions)) assert.ok(x>=b.x && x<=b.x+b.width && y>=b.y&&y<=b.y+b.height);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await screenshot(page,'mobile-'+width+'x'+height);
      await scanPoint(page,'hotspot');await savePoint(page,'hotspot');
      if(width===390) {
        const measured=await snapshot(page);
        await page.setViewportSize({width:844,height:390});
        await markerPositions(page);
        assert.deepEqual(await snapshot(page),measured);
        await page.setViewportSize({width,height});
        await markerPositions(page);
        assert.deepEqual(await snapshot(page),measured);
      }
      await scanPoint(page,'control');await savePoint(page,'control');
      await id(page,'tide').click();
      await id(page,'orbit').fill('50');
      await screenshot(page,'mobile-tide-'+width+'x'+height);
      await id(page,'return').click();
      const meta=await verifySavedPair(page,await rows(page),6);
      await id(page,'exit').click();await hidden(panel(page));
      assert.deepEqual(test.errors,[]);
      assert.deepEqual(test.failedResponses,[]);
      result.push({width,height,mode:real?'webgl':'2d',positions,canvasDimensions:[b.width,b.height],samples:meta.map(v=>v.featureId),tideAndExitReachable:true,rotatedRoundTrip:width===390});
    } finally {await test.context.close()}
  }
  return result;
}
async function lifecycle({page}) {
  await start(page,false);
  await target(page).selectOption('io');await chooseTool(page,'optical');
  // Allow lazy resources in the underlying flight to settle before measuring.
  for(let i=0;i<2;i++){await enterLesson(page,'webgl');await id(page,'exit').click();await hidden(panel(page))}
  await page.waitForTimeout(1000);
  const counts=()=>page.evaluate(()=>window.__ioQAGL());
  const before=(await counts()).filter(c=>c.connected&&!c.lost);
  for(let i=0;i<20;i++){
    await enterLesson(page,'webgl');
    await id(page,'keyframe').click();
    assert.equal(await panel(page).locator('.io-volcano-canvas').count(),1);
    await id(page,'exit').click();
    await hidden(panel(page));
  }
  await page.waitForTimeout(1000);
  const all=await counts();
  const after=all.filter(c=>c.connected&&!c.lost);
  assert.deepEqual(after,before,'Original/flight resources changed after repeated lesson entry');
  const lesson=all.filter(c=>c.className==='io-volcano-canvas');
  assert.ok(lesson.length>=20 && lesson.every(c=>c.lost&&!c.connected),'Lesson contexts were not disposed');
  return {cycles:20,before,after,lessonContexts:lesson.length,allLessonContextsLost:true};
}
async function playback({page}) {
  await start(page,false);
  await enterLesson(page,'webgl');
  await page.waitForTimeout(4000);
  await id(page,'play').click();
  await eventually(async()=> (await snapshot(page)).time>.3,'Timeline did not begin playing');
  await selectChannel(page,'thermal');
  const pausedTime=(await snapshot(page)).time;
  await page.waitForTimeout(2000);
  assert.equal((await snapshot(page)).time,pausedTime,'Channel change did not pause the running clock');
  await selectChannel(page,'optical');
  await seek(page,0);
  await id(page,'play').click();
  await eventually(async()=> (await snapshot(page)).time>.3,'Timeline did not resume');
  const hiddenClock=await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
    document.dispatchEvent(new Event('visibilitychange'));
    return Number(document.querySelector('[data-testid="io-volcano-panel"]').dataset.time);
  });
  await page.waitForTimeout(600);
  await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
  await page.waitForTimeout(400);
  assert.ok(Math.abs((await snapshot(page)).time-hiddenClock)<.12);
  await hasAttr(id(page,'play'),'aria-pressed','false');
  const trials=[];
  for(let i=0;i<3;i++){
    await seek(page,0);
    await id(page,'play').click();
    const stats=await page.evaluate(()=>new Promise(resolve=>{
      const samples=[];
      let previous;
      const frame=t=>{
        const p=document.querySelector('[data-testid="io-volcano-panel"]');
        if(!p){resolve({samples,expired:true});return}
        if(previous!==undefined)samples.push(t-previous);
        previous=t;
        if(Number(p.dataset.time)>=12 || samples.length>1200){resolve({samples});return}
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }));
    assert.equal((await snapshot(page)).time,12);
    await page.waitForTimeout(350);
    assert.equal((await snapshot(page)).time,12,'Timeline must be nonlooping');
    const sorted=stats.samples.sort((a,b)=>a-b);
    trials.push({frames:sorted.length,p50:sorted[Math.floor(sorted.length*.5)],p95:sorted[Math.floor(sorted.length*.95)]});
  }
  return {trials,renderer:'SwiftShader software WebGL',physicalTargetMeasured:false,channelChangePauses:true,simulatedTabVisibilityPauses:true};
}

async function rendererFallback({page}) {
  await start(page,false);
  await enterLesson(page,'2d');
  await id(page,'keyframe').click();await selectChannel(page,'thermal');
  await scanPoint(page,'hotspot');await savePoint(page,'hotspot');
  const [record]=await rows(page);
  assert.equal(record.measurement.ioVolcano.renderMode,'2d');
  assert.equal(record.world.viewKind,'flight');
  await screenshot(page,'renderer-fallback');
  await id(page,'exit').click();
  await hidden(panel(page));
  await hasAttr(screen(page),'data-static','false');
  return {flight:'webgl',lesson:'2d',persisted:true,originalFlightRestored:true};
}
async function assetFallback({page}) {
  await start(page,false);
  let blocked=0;
  await page.route('**/exploration/models/io_hotspot_terrain.glb',route=>{blocked++;return route.abort('failed')});
  await enterLesson(page,'webgl');
  await id(page,'keyframe').click();await screenshot(page,'missing-terrain-optical');
  await selectChannel(page,'thermal');await scanPoint(page,'control');await savePoint(page,'control');
  const [record]=await rows(page);
  assert.ok(blocked>0);
  assert.equal(record.measurement.values[0],.22);
  return {blockedRequests:blocked,proceduralTerrainUsed:true,validControlSample:true};
}
async function production({page}) {
  const loaded=await page.goto(address.replace(/\/$/, '') + '/', {waitUntil:'domcontentloaded',timeout:60000});
  assert.equal(loaded.status(),200);
  const version=await page.locator('script[type=module][src]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('src')).filter(Boolean));
  await page.locator('#intro-exploration.show').waitFor({timeout:60000});
  await page.locator('#intro-exploration').click();
  await hidden(page.locator('#intro'));
  await hasAttr(screen(page),'data-ready','true',30000);
  await enterLesson(page,'webgl',true);
  await id(page,'keyframe').click();
  await screenshot(page,'production-optical');
  await selectChannel(page,'thermal');
  await scanPoint(page,'hotspot',true);await savePoint(page,'hotspot');
  await scanPoint(page,'control',true);await savePoint(page,'control');
  const pair=await rows(page);
  await verifySavedPair(page,pair,6);
  await screenshot(page,'production-thermal');
  await validateTide(page);
  await id(page,'journal').click();
  await visible(journal(page));
  await ioMission(page,pair,true);
  await screenshot(page,'production-mission');
  const ids=pair.map(r=>r.id).sort();
  await start(page,false);
  assert.deepEqual((await rows(page)).map(r=>r.id).sort(),ids);
  assert.ok((await rows(page,'conclusions')).find(c=>c.id==='io')?.completed);
  const versionReloaded=await page.locator('script[type=module][src]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('src')).filter(Boolean));
  assert.deepEqual(versionReloaded,version,'Deployment asset changed across reload');
  return {httpStatus:loaded.status(),version,versionReloaded,directIntro:true,view:'webgl',saved:pair.map(r=>({id:r.id,value:r.measurement.values[0],featureId:r.featureId,metadata:r.measurement.ioVolcano})),missionPersisted:true,observationsPersisted:true};
}
const checks={baseline,webgl,fallback,mobile,'mobile-webgl':test=>mobile(test,true),keyboard,storage,'context-loss':contextLoss,'renderer-fallback':rendererFallback,'asset-fallback':assetFallback,lifecycle,playback,'mobile-playback':playback,production};
for(const section of sections){
  let test;
  try {
    const started=Date.now();
    test=await newContext({fallback:['baseline','fallback','keyboard','storage'].includes(section),blocked:section==='storage',normal:section.endsWith('playback'),mobile:section==='mobile-playback',width:section==='mobile-playback'?390:1280,height:section==='mobile-playback'?844:800,forceLessonFallback:section==='renderer-fallback'});
    const outcome=await checks[section](test);
    assert.deepEqual(test.errors,[],'Page errors');
    assert.deepEqual(test.failedResponses,[],'Failed HTTP responses');
    report.results[section]={durationMs:Date.now()-started,outcome};
    console.log('PASS',section,Date.now()-started);
  } catch(error) {
    report.failures[section]=String(error.stack||error);
    console.error('FAIL',section,error.message);
    if(test){
      await screenshot(test.page,'failed-'+section).catch(()=>{});
      report.failures[section]+='\nPage errors: '+JSON.stringify(test.errors)+'\nHTTP errors: '+JSON.stringify(test.failedResponses);
      if(String(error).includes('focus')) {
        const detail=await test.page.evaluate(()=>{
          const button=document.querySelector('[data-testid="io-volcano-enter"]');
          const active=document.activeElement;
          return {active:active?.outerHTML?.slice(0,500),button:button?.outerHTML,buttonRect:button?.getBoundingClientRect()?.toJSON(),inertAncestor:button?.closest('[inert]')?.outerHTML?.slice(0,200),visibility:button&&getComputedStyle(button).visibility};
        }).catch(()=>null);
        report.failures[section]+='\nFocus detail: '+JSON.stringify(detail);
      }
    }
  } finally {
    await test?.context.close();
    await writeFile(output+'/report.json',JSON.stringify(report,null,2));
  }
}
await browser.close();
if(Object.keys(report.failures).length)process.exitCode=1;
