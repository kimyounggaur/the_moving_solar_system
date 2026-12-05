// Mars sunset acceptance checks in the real production build. No app dependency.
import assert from 'node:assert/strict';
import { selectExplorationCamera, selectExplorationTool } from './panel-qa-controls.mjs';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
// pngjs is external QA tooling, like Playwright; no app runtime dependency.
const { PNG } = require(process.env.PNGJS_MODULE || 'pngjs');
const address = process.env.QA_URL || 'http://127.0.0.1:4192';
const output = process.env.QA_OUTPUT_DIR || '/tmp/mars-sunset-qa';
const sections = (process.env.QA_SECTIONS || 'webgl,fallback,mobile,keyboard,storage,photo-failure,context-loss,lifecycle,motion').split(',');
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
const id = (page, name) => page.getByTestId('mars-sunset-' + name);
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
async function rows(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('solar-exploration', 2);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('observations', 'readonly').objectStore('observations').getAll();
      tx.onerror = () => { db.close(); reject(tx.error); };
      tx.onsuccess = () => {
        db.close();
        resolve(tx.result.map(({ photo, ...record }) => ({ ...record, photoSize: photo?.size ?? 0, photoType: photo?.type })));
      };
    };
  }));
}
async function newContext({ width = 1280, height = 800, mobile = false, fallback = false, blocked = false, normal = false, failPhoto = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, reducedMotion: normal ? 'no-preference' : 'reduce' });
  const page = await context.newPage();
  const errors = [];
  const failedResponses = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('response', response => {
    if (response.status() >= 400 && new URL(response.url()).origin === new URL(address).origin) failedResponses.push([response.status(), response.url()]);
  });
  await page.addInitScript(({ fallback, blocked, failPhoto }) => {
    if (fallback) {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
        if (/webgl/i.test(kind) && this.classList.contains('exploration-canvas')) return null;
        return original.call(this, kind, ...args);
      };
    }
    if (blocked) Object.defineProperty(IDBFactory.prototype, 'open', { configurable:true, value() { throw new DOMException('Blocked by browser settings', 'SecurityError'); } });
    if (failPhoto) {
      const original = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function(callback, ...args) {
        if (document.querySelector('[data-testid="mars-sunset-panel"]')) callback(null);
        else original.call(this, callback, ...args);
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
    window.__marsQAGL = () => [...contexts].map(([canvas, context])=>({className:canvas.className, connected:canvas.isConnected, lost:contextLost.has(context)||context.isContextLost(), resources:Object.fromEntries(Object.entries(counts.get(context)??{}).map(([name,set])=>[name,set.size]))}));
    window.__marsQALose = () => {
      const panel = document.querySelector('[data-testid="mars-sunset-panel"]');
      const entry = [...contexts].find(([canvas,context]) => panel?.contains(canvas) && !context.isContextLost());
      if (!entry) return false;
      entry[1].getExtension('WEBGL_lose_context')?.loseContext();
      return true;
    };
  }, { fallback, blocked, failPhoto });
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
async function oldMarsObservations(page) {
  await aimAt(page,'mars','optical','spectral');
  await acquire(page);
  await aimAt(page,'mars','spectrometer','spectral');
  await acquire(page);
  await aimAt(page,'mars','gravity','gravity');
  await acquire(page);
  const saved = await rows(page);
  assert.equal(saved.filter(row=>row.bodyId==='mars').length,3);
  assert.ok(saved.some(row=>row.instrument==='optical' && row.photoSize>0));
  assert.equal(new Set(saved.filter(row=>row.bodyId==='mars').map(row=>row.instrument)).size,3);
  return saved;
}
async function baseline({page}) {
  await start(page);
  await aimAt(page,'mars','optical','spectral');
  await screenshot(page,'baseline-desktop');
  const records = await oldMarsObservations(page);
  const saved = records.find(r=>r.instrument==='optical');
  await openJournal(page);
  await journal(page).getByTestId('journal-record-'+saved.id).click();
  await visible(journal(page).locator('.journal-photo'));
  await screenshot(page,'baseline-journal');
  const mobile = await newContext({width:320,height:568,mobile:true,fallback:true});
  try {
    await start(mobile.page,true);
    await target(mobile.page).selectOption('mars');
    await chooseTool(mobile.page,'optical');
    await screenshot(mobile.page,'baseline-mobile-320');
    assert.deepEqual(mobile.errors,[]);
    assert.deepEqual(mobile.failedResponses,[]);
  } finally { await mobile.context.close(); }
  return {observations:records.map(r=>({instrument:r.instrument,feature:r.featureId,photoSize:r.photoSize,kind:r.measurement.kind})),reopenedId:saved.id};
}
async function enterSunset(page, fallback=false, withOldRecords=false) {
  await start(page,fallback);
  if(withOldRecords) {
    await oldMarsObservations(page);
    assert.equal(await id(page,'enter').count(),0,'No lesson on gravity');
    await target(page).selectOption('earth');
    await chooseTool(page,'optical');
    assert.equal(await id(page,'enter').count(),0,'No lesson on Earth');
    await aimAt(page,'earth','optical','surface');
    await acquire(page);
    await target(page).selectOption('mars');
    await chooseTool(page,'spectrometer');
    assert.equal(await id(page,'enter').count(),0,'No lesson on spectrum');
  }
  await target(page).selectOption('mars');
  await chooseTool(page,'optical');
  await id(page,'enter').click();
  await visible(id(page,'panel'));
  await hasAttr(id(page,'panel'),'data-view',fallback?'2d':'webgl');
  await visible(id(page,'view-mars'));
}
async function seek(page, t) {
  await id(page,'time').fill(String(t));
  await eventually(async()=>Math.abs(Number(await id(page,'panel').getAttribute('data-time'))-t)<.000001,'Time did not update');
  const altitude=Number(await id(page,'panel').getAttribute('data-sun-altitude'));
  assert.ok(Math.abs(altitude-(16-18*t))<=.01,'Unexpected solar altitude');
  return altitude;
}
async function count(page,n) { await hasText(id(page,'count'),n+'/2'); }
function projection(azimuth,elevation,cameraAz,cameraEl,aspect) {
  const r=Math.PI/180;
  const a=azimuth*r, e=elevation*r, ca=cameraAz*r, ce=cameraEl*r;
  const dot=(u,v)=>u.reduce((sum,n,i)=>sum+n*v[i],0);
  const direction=[Math.cos(e)*Math.sin(a),Math.sin(e),Math.cos(e)*Math.cos(a)];
  const right=[Math.cos(ca),0,-Math.sin(ca)];
  const up=[-Math.sin(ca)*Math.sin(ce),Math.cos(ce),-Math.cos(ca)*Math.sin(ce)];
  const forward=[Math.cos(ce)*Math.sin(ca),Math.sin(ce),Math.cos(ce)*Math.cos(ca)];
  const tan=Math.tan(32*r);
  const depth=dot(direction,forward);
  return {x:.5+.5*dot(direction,right)/(depth*tan),y:.5-.5*dot(direction,up)/(depth*tan/aspect)};
}
function rgbAt(image,x,y) {
  const px=Math.max(0,Math.min(image.width-1,Math.round(x)));
  const py=Math.max(0,Math.min(image.height-1,Math.round(y)));
  const offset=(py*image.width+px)*4;
  return Array.from(image.data.subarray(offset,offset+3));
}
async function stageImage(page, name) {
  await page.waitForTimeout(160);
  const scene=id(page,'scene');
  const geometry=await scene.evaluate(el=>({
    width:el.clientWidth,height:el.clientHeight,
    offsetX:el.clientLeft,offsetY:el.clientTop,
    markers:[...el.querySelectorAll('[data-testid*="mars-sunset-marker-"]')].map(marker=>({id:marker.dataset.testid,x:parseFloat(marker.style.left),y:parseFloat(marker.style.top)})),
    labels:[...el.querySelectorAll('[data-testid*="mars-sunset-view-"]')].map(label=>({id:label.dataset.testid,x:parseFloat(label.style.left)-6,y:parseFloat(label.style.top)-6})),
  }));
  const buffer=await scene.screenshot({animations:'disabled',timeout:30000});
  if(name) await writeFile(output+'/'+name+'.png',buffer);
  return {image:PNG.sync.read(buffer),geometry};
}
async function compareSamplesFromPixels(page) {
  // The sky is rendered before marker DOM. Read it with temporary marker visibility
  // suppressed only for screenshot analysis; the lesson uses the same directions.
  await page.evaluate(()=>document.querySelectorAll('.mars-sunset-marker').forEach(el=>el.style.visibility='hidden'));
  try {
    const {image,geometry}=await stageImage(page,'sky-srgb-unmarked');
    const colors={};
    for(const p of geometry.markers) {
      const slot=p.id.endsWith('-near')?'near':'far';
      const planet=p.id.includes('-mars-')?'mars':'earth';
      (colors[slot]??={})[planet]=rgbAt(image,p.x+geometry.offsetX,p.y+geometry.offsetY);
    }
    assert.equal(Object.keys(colors).length,2);
    assert.ok(colors.near.mars[2]>colors.near.mars[0],'Near Mars sample was not blue-gray on screen');
    assert.ok(colors.far.mars[0]>colors.far.mars[2],'Far Mars sample was not ocher on screen');
    assert.ok(colors.near.earth[0]>colors.near.earth[2],'Earth near sample was not warm on screen');
    return {colors,geometry};
  } finally {
    await page.evaluate(()=>document.querySelectorAll('.mars-sunset-marker').forEach(el=>el.style.removeProperty('visibility')));
  }
}
function validateSunsetRecord(record, {photo=true,t=.75}={}) {
  assert.ok(record);
  assert.equal(record.instrument,'optical');
  assert.equal(record.measurement.kind,'education_model');
  assert.equal(record.measurement.scenario,'mars_sunset_comparison');
  assert.equal(record.featureId,'sunset');
  assert.equal(record.bodyId,'mars');
  if(photo) {
    assert.ok(record.photoSize>0);
    assert.equal(record.photoType,'image/png');
  } else assert.equal(record.photoSize,0);
  const m=record.measurement.marsSunset;
  assert.equal(m.version,1);
  assert.ok(Math.abs(m.t-t)<.00001);
  assert.ok(Math.abs(m.sunAltitudeDeg-(16-18*t))<.01);
  assert.deepEqual(Object.keys(m.samples).sort(),['far','near']);
  assert.equal(m.samples.near.azimuthOffsetDeg,3);
  assert.equal(m.samples.far.azimuthOffsetDeg,22);
  for(const slot of ['near','far']) {
    assert.equal(m.samples[slot].altitudeDeg,m.sunAltitudeDeg);
    for(const planet of ['mars','earth']) {
      const color=m.samples[slot][planet];
      assert.equal(color.srgb8.length,3);
      assert.ok(color.srgb8.every(v=>Number.isInteger(v)&&v>=0&&v<=255));
      assert.ok(color.colorName);
    }
  }
  assert.ok(m.samples.near.mars.srgb8[2]>m.samples.near.mars.srgb8[0]);
  assert.ok(m.samples.far.mars.srgb8[0]>m.samples.far.mars.srgb8[2]);
  assert.ok(m.samples.near.earth.srgb8[0]>m.samples.near.earth.srgb8[2]);
  assert.ok(record.sourcesAtCapture?.length>=4);
  return m;
}
async function prepareCollect(page) {
  await seek(page,.75);
  if(await id(page,'panel').getAttribute('data-compare')!=='true') await id(page,'compare').click();
  await id(page,'collect').click();
  await count(page,0);
  await visible(id(page,'marker-mars-near'));
  await visible(id(page,'marker-earth-far'));
}
async function collectBoth(page) {
  await id(page,'far').click();
  await count(page,1);
  assert.equal(await id(page,'time').isEnabled(),false);
  await id(page,'far').click();
  await count(page,1);
  await id(page,'near').click();
  await count(page,2);
  await visible(id(page,'save'));
}
async function saveAndCheck(page,{photo=true,t=.75}={}) {
  await id(page,'save').click();
  if(!photo) await id(page,'save-samples').click();
  await visible(id(page,'save-status'));
  assert.match(await id(page,'save-status').innerText(),/관측 일지에 저장했어요/);
  assert.equal(await id(page,'save').isEnabled(),false);
  const saved=(await rows(page)).filter(r=>r.measurement.marsSunset);
  const row=saved[0];
  const m=validateSunsetRecord(row,{photo,t});
  return {row,m,count:saved.length};
}
async function showRecord(page,row,name) {
  await id(page,'journal').click();
  await visible(journal(page));
  const table=journal(page).getByTestId('journal-mars-sunset');
  // The saved-record button opens its detail directly. Verify that path first,
  // then return to the list and reopen the same record as before.
  await visible(table);
  await journal(page).getByTestId('journal-back').click();
  await journal(page).getByTestId('journal-record-'+row.id).click();
  await visible(table);
  for(const slot of ['near','far']) for(const planet of ['mars','earth']) {
    const cell=journal(page).getByTestId('journal-sunset-'+slot+'-'+planet);
    await visible(cell);
    assert.match(await cell.innerText(),new RegExp(row.measurement.marsSunset.samples[slot][planet].colorName));
  }
  if(row.photoSize) {
    await visible(journal(page).locator('.journal-photo'));
    await eventually(()=>journal(page).locator('.journal-photo').evaluate(img=>img.complete&&img.naturalWidth>0),'Journal photograph did not decode');
  }
  if(name) await screenshot(page,name);
}
async function compareLayout(page) {
  const data=await id(page,'scene').evaluate(el=>({
    width:el.clientWidth,height:el.clientHeight,
    labels:[...el.querySelectorAll('.mars-sunset-planet')].map(n=>({id:n.dataset.testid,x:parseFloat(n.style.left)-6,y:parseFloat(n.style.top)-6})),
    markers:[...el.querySelectorAll('.mars-sunset-marker')].map(n=>({id:n.dataset.testid,x:parseFloat(n.style.left),y:parseFloat(n.style.top)})),
  }));
  const [mars,earth]=data.labels;
  assert.ok(mars&&earth);
  const stacked=earth.y>mars.y;
  const vw=stacked?data.width:Math.floor((data.width-2)/2);
  const vh=stacked?Math.floor((data.height-2)/2):data.height;
  for(const slot of ['near','far']) {
    const first=data.markers.find(m=>m.id==='mars-sunset-marker-mars-'+slot);
    const second=data.markers.find(m=>m.id==='mars-sunset-marker-earth-'+slot);
    assert.ok(first&&second,'Both markers visible');
    assert.ok(Math.abs((first.x-mars.x)/vw-(second.x-earth.x)/vw)<=.005);
    assert.ok(Math.abs((first.y-mars.y)/vh-(second.y-earth.y)/vh)<=.005);
  }
  return {stacked,vw,vh};
}
async function webgl({page}) {
  await enterSunset(page,false,true);
  const snapshots=[];
  for(const t of [0,.75,.875,1,.75]) {
    const altitude=await seek(page,t);
    await id(page,'sun').click();
    const {image,geometry}=await stageImage(page,'solar-t-'+String(t).replace('.','_'));
    const p=projection(0,altitude,0,altitude,geometry.width/geometry.height);
    const pixel=[Math.round(p.x*geometry.width+geometry.offsetX),Math.round(p.y*geometry.height+geometry.offsetY)];
    const center=rgbAt(image,...pixel);
    const upper=rgbAt(image,pixel[0],pixel[1]-2);
    const lower=rgbAt(image,pixel[0],pixel[1]+2);
    snapshots.push({t,altitude,center,upper,lower});
  }
  const brightDisc=rgb=>rgb[0]>=245&&rgb[1]>=225&&rgb[2]>=200;
  assert.ok(brightDisc(snapshots[1].center),'Unobscured solar disc');
  assert.ok(brightDisc(snapshots[2].upper)&&!brightDisc(snapshots[2].lower),'Ridge partially masks the solar disc');
  assert.ok(!brightDisc(snapshots[3].center)&&!brightDisc(snapshots[3].upper),'Sun hidden behind ridge');
  assert.deepEqual(snapshots[1].center,snapshots[4].center,'Rewind restores disc color');
  const central=await stageImage(page,'mars-sun-facing');
  const skyPoint=projection(3,2.5,0,2.5,central.geometry.width/central.geometry.height);
  const blue=rgbAt(central.image,skyPoint.x*central.geometry.width+central.geometry.offsetX,skyPoint.y*central.geometry.height+central.geometry.offsetY);
  assert.ok(blue[2]>blue[0],'Actual near-sun sky is blue-gray');
  await id(page,'side').click();
  await hasAttr(id(page,'panel'),'data-azimuth','55');
  const side=await stageImage(page,'mars-look-side');
  const warm=rgbAt(side.image,side.geometry.width/2+side.geometry.offsetX,side.geometry.height/2+side.geometry.offsetY);
  assert.ok(warm[0]>warm[2],'Camera-centered sky stays warm when looking away from Sun');
  await id(page,'compare').click();
  await hasAttr(id(page,'panel'),'data-azimuth','55');
  await visible(id(page,'view-earth'));
  await id(page,'sun').click();
  await seek(page,1);
  await id(page,'collect').click();
  await visible(id(page,'move'));
  assert.equal(await id(page,'panel').getAttribute('data-time'),'1');
  await id(page,'move').click();
  await count(page,0);
  assert.equal(await id(page,'panel').getAttribute('data-time'),'0.75');
  await visible(id(page,'marker-mars-near'));
  const layout=await compareLayout(page);
  const displayed=await compareSamplesFromPixels(page);
  // Exercise both marker pointer input and named buttons, including duplicate.
  await id(page,'marker-earth-far').click();
  await count(page,1);
  await id(page,'far').click();
  await count(page,1);
  assert.equal(await id(page,'time').isEnabled(),false);
  await id(page,'marker-mars-near').click();
  await count(page,2);
  const beforeReset=await id(page,'sample-near').innerText();
  await id(page,'reset').click();
  await count(page,0);
  assert.equal(await id(page,'time').isEnabled(),true);
  await collectBoth(page);
  assert.equal(await id(page,'sample-near').innerText(),beforeReset);
  await screenshot(page,'desktop-compare-collected');
  const {row,m,count:records}=await saveAndCheck(page);
  assert.equal(records,1,'One comparison record only');
  const screenDeltas=[];
  for(const slot of ['near','far']) for(const planet of ['mars','earth']) {
    const expected=m.samples[slot][planet].srgb8;
    const actual=displayed.colors[slot][planet];
    const delta=actual.map((v,i)=>v-expected[i]);
    screenDeltas.push({slot,planet,actual,expected,delta});
    assert.ok(delta.every(v=>Math.abs(v)<=3),'Rendered sky and sample differ: '+JSON.stringify({slot,planet,actual,expected}));
  }
  await showRecord(page,row,'desktop-journal');
  const links=await journal(page).locator('a[href*="science.nasa.gov"]').evaluateAll(links=>links.map(a=>a.href));
  assert.ok(links.some(link=>link.includes('sunset-sequence-in-mars-gale-crater')));
  assert.match(await journal(page).innerText(),/실제 관측 사진/);
  assert.match(await journal(page).innerText(),/교육용 일몰 재현/);
  // Links must launch the external source while the record remains available,
  // even if the remote photo page cannot be reached. Simulate source network loss
  // (content itself is not bundled and has been verified separately).
  const sourceLink=journal(page).locator('a[href*="sunset-sequence-in-mars-gale-crater"]');
  await page.context().route('https://science.nasa.gov/**', route=>route.abort());
  const popupPromise=page.waitForEvent('popup',{timeout:10000});
  await sourceLink.click();
  const popup=await popupPromise;
  await popup.close();
  await page.context().unroute('https://science.nasa.gov/**');
  assert.deepEqual((await rows(page)).find(item=>item.id===row.id).measurement.marsSunset,m);
  await page.reload();
  await start(page);
  await openJournal(page);
  await journal(page).getByTestId('journal-record-'+row.id).click();
  await visible(journal(page).getByTestId('journal-mars-sunset'));
  const reopened=(await rows(page)).find(item=>item.id===row.id);
  assert.deepEqual(reopened.measurement.marsSunset,m);
  const old=(await rows(page)).find(item=>item.instrument==='optical'&&item.bodyId==='mars'&&!item.measurement.marsSunset);
  assert.ok(old);
  await journal(page).getByTestId('journal-back').click();
  await journal(page).getByTestId('journal-record-'+old.id).click();
  assert.equal(await journal(page).getByTestId('journal-mars-sunset').count(),0);
  await visible(journal(page).locator('.journal-photo'));
  return {snapshots,blue,warm,layout,screenDeltas,samples:m.samples,photoSize:row.photoSize,oldRecords:(await rows(page)).length-1,reopened:true,links};
}
async function fallback({page}) {
  await enterSunset(page,true);
  await prepareCollect(page);
  await collectBoth(page);
  await screenshot(page,'fallback-collected');
  const {row,m}=await saveAndCheck(page);
  await showRecord(page,row,'fallback-journal');
  assert.equal(row.world.viewKind,'fixed');
  return {samples:m.samples,photoSize:row.photoSize,viewKind:row.world.viewKind};
}
async function mobile() {
  const outcomes=[];
  for(const [width,height] of [[320,568],[390,844],[844,390]]) {
    const test=await newContext({width,height,mobile:true,fallback:false});
    const {page}=test;
    try {
      await enterSunset(page);
      await prepareCollect(page);
      const layout=await compareLayout(page);
      assert.equal(layout.stacked,height>width);
      await id(page,'far').click();
      await count(page,1);
      const first=await id(page,'sample-far').innerText();
      if(width===390) {
        const focus=await page.evaluate(()=>document.activeElement?.dataset.testid);
        await page.setViewportSize({width:height,height:width});
        await page.waitForTimeout(250);
        await count(page,1);
        assert.equal(await id(page,'sample-far').innerText(),first);
        assert.equal(await page.evaluate(()=>document.activeElement?.dataset.testid),focus);
        await page.setViewportSize({width,height});
        await page.waitForTimeout(250);
        await count(page,1);
        assert.equal(await id(page,'sample-far').innerText(),first);
      }
      await id(page,'near').click();
      await count(page,2);
      const rects=await id(page,'panel').evaluate(el=>{
        const scene=el.querySelector('.mars-sunset-scene');
        const rail=el.querySelector('.mars-sunset-rail');
        const a=scene.getBoundingClientRect(),b=rail.getBoundingClientRect();
        const points=[...scene.querySelectorAll('.mars-sunset-marker')].map(p=>p.getBoundingClientRect().toJSON());
        return {panelWidth:el.clientWidth,panelScrollWidth:el.scrollWidth,scene:a.toJSON(),rail:b.toJSON(),points,windowWidth:window.innerWidth,documentScrollWidth:document.documentElement.scrollWidth};
      });
      assert.ok(rects.panelScrollWidth<=rects.panelWidth+1);
      assert.ok(rects.documentScrollWidth<=rects.windowWidth+1);
      assert.ok(rects.scene.right<=rects.rail.left+1,'Scene and action rail overlap');
      assert.equal(rects.points.length,4);
      assert.ok(rects.points.every(p=>p.right<=rects.rail.left+1),'Marker overlaps rail');
      await screenshot(page,'mobile-'+width+'x'+height);
      const {row,m}=await saveAndCheck(page);
      assert.deepEqual(test.errors,[]);
      assert.deepEqual(test.failedResponses,[]);
      outcomes.push({width,height,layout,photoSize:row.photoSize,samples:m.samples,rects});
    } finally { await test.context.close(); }
  }
  assert.deepEqual(outcomes[0].samples,outcomes[1].samples);
  assert.deepEqual(outcomes[1].samples,outcomes[2].samples);
  return outcomes;
}
async function storage({page}) {
  await enterSunset(page,true);
  await prepareCollect(page);
  await collectBoth(page);
  await id(page,'save').click();
  await visible(id(page,'save-status'));
  assert.match(await id(page,'save-status').innerText(),/이 탭에서만 보관 중/);
  assert.equal(await id(page,'save').isEnabled(),true,'Session save is retryable');
  await id(page,'save').click();
  await visible(id(page,'save-status'));
  await id(page,'journal').click();
  await visible(journal(page));
  await visible(journal(page).getByTestId('journal-mars-sunset'));
  await journal(page).getByTestId('journal-back').click();
  const saved=journal(page).locator('[data-testid^=journal-record-]');
  await visible(saved.first());
  assert.equal(await saved.count(),1);
  await saved.first().click();
  await visible(journal(page).getByTestId('journal-mars-sunset'));
  await screenshot(page,'session-only-journal');
  return {sessionFallback:true,oneRecord:true};
}
async function photoFailure({page}) {
  await enterSunset(page);
  await prepareCollect(page);
  await collectBoth(page);
  const {row,m}=await saveAndCheck(page,{photo:false});
  await showRecord(page,row,'metadata-only');
  return {photoSize:row.photoSize,samples:m.samples};
}
async function motion({page}) {
  await enterSunset(page);
  assert.equal(await id(page,'panel').getAttribute('data-time'),'0');
  const drawingRatio=()=>id(page,'webgl-canvas').evaluate(canvas=>canvas.width/canvas.clientWidth);
  const stationaryRatio=await drawingRatio();
  await id(page,'play').click();
  await hasAttr(id(page,'play'),'aria-pressed','true');
  await eventually(async()=>Number(await id(page,'panel').getAttribute('data-time'))>.015,'Animation did not advance');
  const playbackRatio=await drawingRatio();
  assert.ok(playbackRatio<.8*stationaryRatio,'Playback should lower raster resolution');
  await id(page,'play').click();
  await hasAttr(id(page,'play'),'aria-pressed','false');
  await eventually(async()=>Math.abs(await drawingRatio()-stationaryRatio)<.015,'Stopped rendering must restore original raster resolution');
  const restoredRatio=await drawingRatio();
  const paused=Number(await id(page,'panel').getAttribute('data-time'));
  await page.waitForTimeout(250);
  assert.equal(Number(await id(page,'panel').getAttribute('data-time')),paused);
  await id(page,'side').click();
  await id(page,'play').click();
  await id(page,'compare').click();
  await hasAttr(id(page,'play'),'aria-pressed','false');
  await hasAttr(id(page,'panel'),'data-azimuth','55');
  await seek(page,.995);
  await id(page,'play').click();
  await hasAttr(id(page,'play'),'aria-pressed','false',10000);
  assert.equal(await id(page,'panel').getAttribute('data-time'),'1');
  await id(page,'play').click();
  await hasAttr(id(page,'play'),'aria-pressed','true');
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await hasAttr(id(page,'play'),'aria-pressed','false');
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:false,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const hiddenTime=Number(await id(page,'panel').getAttribute('data-time'));
  await page.waitForTimeout(250);
  assert.equal(Number(await id(page,'panel').getAttribute('data-time')),hiddenTime);
  return {manualPause:true,comparePause:true,replay:true,autoStop:true,visibilityPause:true,pausedTime:paused,stationaryRatio,playbackRatio,restoredRatio};
}
async function performance({page}) {
  await enterSunset(page);
  await id(page,'compare').click();
  await id(page,'play').click();
  await page.waitForTimeout(5000);
  const trial=await page.evaluate(()=>new Promise(resolve=>{
    let began,last,values=[];
    const frame=time=>{
      began??=time;
      if(last!==undefined) values.push(time-last);
      last=time;
      if(time-began<30000) requestAnimationFrame(frame);
      else {
        values.sort((a,b)=>a-b);
        resolve({durationMs:time-began,frames:values.length,p95Ms:values[Math.floor(values.length*.95)],medianMs:values[Math.floor(values.length*.5)]});
      }
    };
    requestAnimationFrame(frame);
  }));
  if(await id(page,'play').getAttribute('aria-pressed')==='true') await id(page,'play').click();
  return {trial,targetMs:20,emulatedGoal:trial.p95Ms<=20,renderer:'SwiftShader software WebGL2',note:'One 30s browser RAF trial; physical-device performance not measured.'};
}
async function contextLoss({page}) {
  await enterSunset(page);
  await prepareCollect(page);
  await id(page,'far').click();
  await count(page,1);
  const previous=await id(page,'sample-far').innerText();
  assert.equal(await page.evaluate(()=>window.__marsQALose()),true);
  await hasAttr(id(page,'panel'),'data-view','2d');
  await count(page,1);
  assert.equal(await id(page,'sample-far').innerText(),previous);
  assert.equal(await id(page,'panel').getAttribute('data-time'),'0.75');
  await id(page,'near').click();
  await count(page,2);
  await screenshot(page,'context-loss-collected');
  const {row,m}=await saveAndCheck(page);
  return {photoSize:row.photoSize,viewKind:row.world.viewKind,samples:m.samples,retained:true};
}
async function lifecycle({page}) {
  await start(page);
  await target(page).selectOption('mars');
  await chooseTool(page,'optical');
  await selectExplorationCamera(page, 4);
  const before=await page.evaluate(()=>window.__marsQAGL().filter(x=>x.connected&&!x.lost));
  const restored=[];
  for(let i=0;i<20;i++) {
    await id(page,'enter').click();
    await visible(id(page,'panel'));
    await hasAttr(id(page,'panel'),'data-view','webgl');
    await visible(id(page,'view-mars'));
    await id(page,'exit').click();
    await hidden(id(page,'panel'));
    assert.equal(await target(page).inputValue(),'mars');
    assert.equal(await page.getByTestId('exploration-camera-toggle').getAttribute('data-mode'),'4');
    assert.equal(await page.getByTestId('instrument-tool-optical').getAttribute('aria-pressed'),'true');
    restored.push(await page.evaluate(()=>window.__marsQAGL().filter(x=>x.connected&&!x.lost).length));
  }
  await page.waitForTimeout(300);
  const after=await page.evaluate(()=>window.__marsQAGL());
  assert.ok(restored.every(n=>n===before.length),'Connected WebGL contexts increased: '+restored.join(','));
  assert.equal(after.filter(x=>x.connected&&!x.lost).length,before.length);
  assert.ok(after.filter(x=>!x.connected).every(x=>x.lost||Object.values(x.resources).every(n=>n===0)),'Detached lesson context leaked resources');
  const liveAfter=after.filter(x=>x.connected&&!x.lost);
  await target(page).selectOption('earth');
  await chooseTool(page,'magnetometer');
  await page.getByTestId('earth-lesson-enter').click();
  await visible(page.getByTestId('earth-lesson-equator'));
  await page.getByTestId('earth-lesson-exit').click();
  return {cycles:20,connectedBefore:before,connectedAfter:liveAfter,detachedContexts:after.filter(x=>!x.connected).length,restored,earthLesson:true};
}
async function keyboard({page}) {
  await enterSunset(page,true);
  async function tabTo(name) {
    for(let i=0;i<40;i++) {
      if(await page.evaluate(()=>document.activeElement?.dataset.testid)==='mars-sunset-'+name) return;
      await page.keyboard.press('Tab');
    }
    assert.fail('Keyboard did not reach '+name);
  }
  await tabTo('time');
  for(let i=0;i<75;i++) await page.keyboard.press('ArrowRight');
  assert.ok(Math.abs(Number(await id(page,'panel').getAttribute('data-time'))-.75)<.001);
  await tabTo('compare');await page.keyboard.press('Space');
  await tabTo('collect');await page.keyboard.press('Space');
  await tabTo('far');await page.keyboard.press('Space');
  await count(page,1);
  await tabTo('near');await page.keyboard.press('Space');
  await count(page,2);
  await tabTo('save');await page.keyboard.press('Space');
  await visible(id(page,'save-status'));
  const record=(await rows(page)).find(r=>r.measurement.marsSunset);
  assert.ok(record);
  assert.match(await id(page,'sample-near').innerText(),/청회색/);
  return {keyboardComplete:true,samples:record.measurement.marsSunset.samples};
}
const checks = { baseline,webgl,fallback,mobile,storage,'photo-failure':photoFailure,'context-loss':contextLoss,lifecycle,keyboard,motion,performance };
for (const section of sections) {
  let test;
  try {
    const started = Date.now();
    test = await newContext({fallback: section === 'fallback' || section === 'storage' || section === 'keyboard', blocked: section === 'storage', failPhoto: section === 'photo-failure', normal: section === 'motion'});
    const outcome = await checks[section](test);
    assert.deepEqual(test.errors, [], 'Page errors');
    assert.deepEqual(test.failedResponses, [], 'HTTP errors');
    report.results[section] = {durationMs: Date.now()-started,outcome};
    console.log('PASS',section,Date.now()-started);
  } catch(error) {
    report.failures[section] = {message:String(error.stack||error),pageErrors:test?.errors,failedResponses:test?.failedResponses};
    console.error('FAIL',section,error.message);
    if(test) await screenshot(test.page,'failed-'+section).catch(()=>{});
  } finally {
    await test?.context.close();
    await writeFile(output+'/report.json',JSON.stringify(report,null,2));
  }
}
await browser.close();
if(Object.keys(report.failures).length) process.exitCode=1;
