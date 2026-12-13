// Production build acceptance for MS-A-01 through MS-A-17.
// npm run build && npm run preview -- --port 4196 --strictPort
// QA_URL=http://127.0.0.1:4196 QA_OUTPUT_DIR=docs/qa/mars-seasons/stage1 \
// PLAYWRIGHT_MODULE=/path/to/playwright CHROMIUM_EXECUTABLE=/path/to/chromium \
// node scripts/mars-seasons-browser-qa.mjs
// QA_SECTIONS selects independent cases. QA_VIEWPORTS=390x844,1440x900 runs all selected cases at those sizes.
// Default: desktop workflow for every case, and four-size stage-value/layout checks.
// Every browser context has independent storage. The fixed clock changes Date, not performance.now().
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chooseNativeBody, selectExplorationTool } from './panel-qa-controls.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.QA_URL || 'http://127.0.0.1:4196';
const output = process.env.QA_OUTPUT_DIR || '/tmp/mars-seasons-qa';
const sizes = [[390, 844], [320, 568], [844, 390], [1440, 900]];
const fixedDate = '2026-12-05T00:00:00+09:00';
const nextDate = '2027-04-17T08:00:00+09:00';
const allIds = Array.from({length: 17}, (_, i) => 'MS-A-' + String(i + 1).padStart(2, '0'));
const ids = (process.env.QA_SECTIONS || allIds.join(',')).split(',').map(s => s.trim()).filter(Boolean);
const requestedSizes = process.env.QA_VIEWPORTS?.split(',').map(s => {
  assert.ok(sizes.some(([w, h])=>s === w+'x'+h), 'Unknown viewport: '+s);
  return s.split('x').map(Number);
});
assert.ok(ids.length > 0 && ids.every(id => allIds.includes(id)), 'Unknown or empty QA_SECTIONS: '+ids.join(','));

// Independent acceptance values from docs/mars-seasons-design.ko.md, not the code under test.
const stages = [
  {id:'spring-equinox', sol:0, season:'north-spring', seasonName:'봄', ls:0.0, subsolar:'적도', north:55.0000, south:85.0000, km:'2억 3,306만 km', speed:'23.6'},
  {id:'aphelion', sol:151.1, season:'north-spring', seasonName:'봄', ls:71.0, subsolar:'북위 23.7°', north:74.7234, south:61.3319, km:'2억 4,927만 km', speed:'22.0'},
  {id:'summer-solstice', sol:193.4, season:'north-summer', seasonName:'여름', ls:90.0, subsolar:'북위 25.2°', north:80.0000, south:55.0000, km:'2억 4,787만 km', speed:'22.1'},
  {id:'autumn-equinox', sol:371.9, season:'north-autumn', seasonName:'가을', ls:180.0, subsolar:'적도', north:79.9996, south:55.0004, km:'2억 1,929만 km', speed:'25.1'},
  {id:'perihelion', sol:485.4, season:'north-autumn', seasonName:'가을', ls:251.0, subsolar:'남위 23.7°', north:60.2761, south:78.6687, km:'2억 664만 km', speed:'26.5'},
  {id:'winter-solstice', sol:514.7, season:'north-winter', seasonName:'겨울', ls:270.1, subsolar:'남위 25.2°', north:55.0000, south:85.0000, km:'2억 762만 km', speed:'26.4'},
];

await mkdir(output, {recursive:true});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2'],
});
const report = {
  workingTreeDirty: Boolean(execFileSync('git',['status','--porcelain','--','src','scripts','tests'],{encoding:'utf8'}).trim()),
  runtimeSourceDirty: Boolean(execFileSync('git',['status','--porcelain','--','src'],{encoding:'utf8'}).trim()),
  builtIndexSha256: await readFile(process.env.QA_BUILD_INDEX || new URL('../dist/index.html',import.meta.url)).then(bytes=>createHash('sha256').update(bytes).digest('hex'),()=>null),
  commit:process.env.QA_COMMIT || execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  date:new Date().toISOString(), browser:browser.version(), url, timezone:'Asia/Seoul', fixedDate,
  deviceScaleFactor:1, requestedCases:ids, results:{}, failures:{},
  limitations:[
    'Software WebGL (Chromium SwiftShader); physical devices, Safari and real screen-reader speech are not confirmed.',
    'Replay uses true elapsed performance.now() and production animation frames; fixed Date is for the today calculation only.',
    'The status live-region attribute is observed during replay. The test does not synthesize actual screen-reader output.',
    'The IndexedDB test reads private contexts. Writes and all application state changes go through the actual UI.',
  ],
};

const by = (p, id) => p.getByTestId(id);
const mars = (p, id) => by(p, 'mars-seasons-' + id);
const panel = p => mars(p, 'panel');
const screen = p => by(p, 'exploration-screen');
const journal = p => by(p, 'journal-dialog');
const visible = loc => loc.waitFor({state:'visible', timeout:60000});
const hidden = loc => loc.waitFor({state:'hidden', timeout:60000});
const near = (a, b, tol, msg = 'numeric mismatch') => assert.ok(Number.isFinite(a) && Math.abs(a - b) <= tol + 1e-10, msg+': '+a+' != '+b+' ±'+tol);
const wait = ms => new Promise(r => setTimeout(r, ms));
async function eventually(check, description, timeout = 20000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    const result = await check();
    if (result) return result;
    await wait(80);
  }
  assert.fail(typeof description === 'function' ? description() : description);
}
async function attr(loc, key, expected, timeout = 20000) {
  let actual;
  await eventually(async()=> {
    actual = await loc.getAttribute(key, {timeout:60000});
    return actual === String(expected);
  }, ()=> 'Expected '+key+'='+expected+', actual '+actual, timeout);
}
async function textHas(loc, expected) {
  let actual;
  await eventually(async()=> {
    actual = (await loc.textContent({timeout:60000}) || '').replace(/\s+/g, ' ').trim();
    return typeof expected === 'string' ? actual.includes(expected) : expected.test(actual);
  }, ()=> 'Missing text '+expected+'; actual: '+actual);
  return actual;
}
async function focusIs(loc) {
  await eventually(()=>loc.evaluate(el=>document.activeElement===el), 'Focus did not return to the original lesson trigger');
}
async function rows(p, store = 'observations') {
  return p.evaluate(store=>new Promise((resolve,reject)=>{
    const request = indexedDB.open('solar-exploration');
    request.onerror = ()=>reject(request.error);
    request.onsuccess = ()=>{
      const db = request.result;
      if (!db.objectStoreNames.contains(store)) {db.close(); resolve([]); return;}
      const read = db.transaction(store, 'readonly').objectStore(store).getAll();
      read.onerror = ()=>{db.close(); reject(read.error);};
      read.onsuccess = ()=>{db.close(); resolve(read.result.map(({photo,...record})=>({...record, photoBytes:photo?.size||0})));};
    };
  }), store);
}
async function fresh(size, reduced = false) {
  const [width,height] = size;
  const context = await browser.newContext({viewport:{width,height},deviceScaleFactor:1,
    isMobile: width !== 1440, hasTouch:width !== 1440, timezoneId:'Asia/Seoul', reducedMotion:reduced?'reduce':'no-preference'});
  const p = await context.newPage();
  p.setDefaultTimeout(60000);
  await p.clock.setFixedTime(new Date(fixedDate));
  const errors = [];
  p.on('pageerror', error=>errors.push(error.message));
  p.on('response', response=>{
    if(response.status() >= 400 && new URL(response.url()).origin === new URL(url).origin) errors.push(response.status()+' '+response.url());
  });
  // Count actual exploration canvas draws, without changing scene time or frame scheduling.
  await p.addInitScript(()=>{
    window.__marsQADraws=0;
    for(const Proto of [window.WebGLRenderingContext?.prototype,window.WebGL2RenderingContext?.prototype]) {
      if (!Proto) continue;
      for(const key of ['drawElements','drawArrays']) {
        const original=Proto[key];
        if(typeof original!=='function') continue;
        Proto[key]=function(...args) {
          if(this.canvas?.classList?.contains('exploration-canvas')) window.__marsQADraws++;
          return original.apply(this,args);
        };
      }
    }
  });
  return {p, context, size, errors, reduced};
}
async function start(p, native = false) {
  assert.equal((await p.goto(url,{waitUntil:'domcontentloaded',timeout:90000})).status(),200);
  const entry = p.locator(native ? '#introGo' : '#intro-exploration');
  await visible(entry);
  await entry.click();
  if(native) await hidden(p.locator('#intro'));
  else await explorationReady(p);
}
async function explorationReady(p) {
  await visible(screen(p));
  await attr(screen(p), 'data-ready', 'true', 60000);
}
async function chooseMars(p) {
  const select = screen(p).getByRole('combobox',{name:'천체 선택'});
  if(!await select.isVisible()) await by(p,'exploration-target-toggle').click();
  await select.selectOption('mars');
  await visible(by(p,'lesson-mars-seasons'));
  await textHas(by(p,'flight-target'),'화성');
}
async function lesson(p, native = false) {
  await start(p,native);
  if(native) {
    await chooseNativeBody(p,'mars', 'navigate');
    await p.locator('#exploration-open').click();
    await explorationReady(p);
  }
  await chooseMars(p);
  await by(p,'lesson-mars-seasons').click();
  await visible(panel(p));
}
async function step(p, id) {
  const stage = stages.find(s=>s.id===id);
  assert.ok(stage, 'Unknown lesson stage '+id);
  await mars(p,'step-'+id).click();
  await attr(panel(p),'data-sol',stage.sol.toFixed(1));
  await attr(panel(p),'data-season',stage.season);
  await attr(mars(p,'step-'+id),'aria-pressed','true');
  await attr(panel(p),'data-playing','false');
}
async function view(p, name) {
  await mars(p,'view-'+name).click();
  await attr(panel(p),'data-view',name);
  await attr(mars(p,'view-'+name),'aria-pressed','true');
}
async function data(p) {return panel(p).evaluate(el=>Object.fromEntries(Object.entries(el.dataset)));}
async function screenshot(p, filename) {
  await p.screenshot({path:join(output,filename+'.png'), animations:'disabled',timeout:60000});
  return filename+'.png';
}
async function save(p) {
  const before=(await rows(p)).length;
  await mars(p,'record').click();
  await eventually(async()=>(await rows(p)).length===before+1,'Observation not persisted',30000);
  await textHas(mars(p,'save-status'),/기록했어요/);
  const saved=(await rows(p)).filter(r=>r.measurement?.scenario==='mars-seasons-v1');
  assert.ok(saved.every(r=>r.bodyId==='mars'&&r.featureId==='seasons'&&r.instrument==='optical'&&r.measurement.kind==='education_model'&&r.measurement.quality==='valid'&&r.photoBytes===0));
  return saved;
}
async function showMissionFromJournal(p) {
  await visible(journal(p));
  const mission=by(p,'mission-mars-seasons');
  if(!await mission.isVisible()) await journal(p).getByRole('button',{name:'관측 미션',exact:true}).click();
  await visible(mission);
  await mission.click();
  await textHas(journal(p),'화성의 극관은 왜 커졌다 작아질까');
}
async function seedMission(p, includeAutumn=false) {
  await lesson(p);
  await step(p,'summer-solstice'); await save(p);
  if(includeAutumn) { await step(p,'autumn-equinox'); await save(p); }
  await step(p,'winter-solstice'); await save(p);
  await mars(p,'mission').click();
  await visible(journal(p));
  await textHas(journal(p),'화성의 극관은 왜 커졌다 작아질까');
}
async function replay(p, expected) {
  await panel(p).evaluate(el=>{
    const status=el.querySelector('[data-testid="mars-seasons-status"]');
    window.__marsReplay={start:null,end:null,activeAnnouncement:false};
    const observer=new MutationObserver(()=>{
      if(el.dataset.playing==='true') {
        if(window.__marsReplay.start===null) window.__marsReplay.start=performance.now();
        // aria-live=off is required on the visible status region during moving frames.
        if(status.getAttribute('aria-live')!=='off') window.__marsReplay.activeAnnouncement=true;
      }
      if(el.dataset.playing==='false'&&window.__marsReplay.start!==null) {
        window.__marsReplay.end=performance.now(); observer.disconnect();
      }
    });
    observer.observe(el,{attributes:true,attributeFilter:['data-playing','data-sol'],subtree:true});
  });
  await mars(p,'play').click();
  await attr(panel(p),'data-playing','true');
  await attr(mars(p,'status'),'aria-live','off');
  await attr(panel(p),'data-playing','false',30000);
  await attr(panel(p),'data-sol',expected.toFixed(1));
  const timing=await p.evaluate(()=>window.__marsReplay);
  assert.ok(Number.isFinite(timing.start)&&Number.isFinite(timing.end)&&timing.end>timing.start,'Replay clock not observed');
  assert.equal(timing.activeAnnouncement,false,'Live announcement turned on during replay');
  return timing.end-timing.start;
}
async function verifyToday(p) {
  const d=await data(p);
  assert.equal(d.view,'caps'); assert.equal(d.sol,'63.6'); assert.equal(d.season,'north-spring'); assert.equal(d.playing,'false');
  near(Number(d.north),63.6506,.0001,'initial northern cap');
  near(Number(d.south),74.6192,.0001,'initial southern cap');
  await textHas(mars(p,'today'),'2027년 4월 17일');
  return d;
}
// The two strips have narrow adjacent cells, so the rendered glyph boxes must not
// touch each other or overlap the following strip heading (also at desktop scale).
async function stripTextGeometry(p) {
  const boxes = await mars(p,'aux').locator('.mars-seasons-strip text').evaluateAll(nodes=>nodes.map(el=>{
    const box=el.getBBox();
    return {text:el.textContent,x:box.x,y:box.y,width:box.width,height:box.height};
  }));
  assert.ok(boxes.length>=5,'Season strip labels not rendered');
  for(let i=0;i<boxes.length;i++) for(let j=i+1;j<boxes.length;j++) {
    const a=boxes[i], b=boxes[j];
    const overlapX=Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x);
    const overlapY=Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y);
    assert.ok(overlapX<=.2||overlapY<=.2,'Season strip text overlap: '+a.text+' / '+b.text+' = '+overlapX.toFixed(2)+' × '+overlapY.toFixed(2));
  }
  return boxes;
}
async function solCardValues(p) {
  const cards=by(p,'journal-mars-season');
  assert.equal(await cards.count(),2,'Compared cards must be exactly two');
  return cards.evaluateAll(els=>els.map(el=>(el.textContent||'').replace(/\s+/g,' ').trim()));
}
const cases = {
  'MS-A-01':async({p})=>{
    await lesson(p,true); const initial=await verifyToday(p);
    return {initial,entry:'Native Mars → exploration → lesson-mars-seasons'};
  },
  'MS-A-02':async({p})=>{
    await lesson(p,true); await p.keyboard.press('Escape'); await hidden(panel(p));
    const target=by(p,'lesson-mars-seasons');
    await visible(target); await focusIs(target);
    assert.equal(await screen(p).getAttribute('data-static'),'false','Actual flight scene unavailable');
    const before=await p.evaluate(()=>window.__marsQADraws);
    await eventually(async()=>await p.evaluate(()=>window.__marsQADraws)>before,'Flight did not resume drawing',20000);
    const after=await p.evaluate(()=>window.__marsQADraws);
    await by(p,'recommend-observation').click(); await visible(by(p,'mars-sunset-panel'));
    return {focus:'lesson-mars-seasons',drawsBefore:before,drawsAfter:after,recommendation:'mars-sunset-panel'};
  },
  'MS-A-03':async({p})=>{
    await start(p); await chooseMars(p); await selectExplorationTool(p,'optical');
    const trigger=mars(p,'enter');
    await visible(trigger); await trigger.click(); await visible(panel(p));
    await mars(p,'exit').click(); await hidden(panel(p)); await focusIs(trigger);
    await visible(by(p,'mars-sunset-enter'));
    return {entry:'mars-seasons-enter',focus:'mars-seasons-enter',sunsetAvailable:true};
  },
  'MS-A-04':async({p})=>{
    await lesson(p);
    const initial=await verifyToday(p);
    const result=[];
    for(const s of stages) {
      await view(p,'caps'); await step(p,s.id);
      const d=await data(p);
      near(Number(d.north),s.north,.0001,s.id+' north');
      near(Number(d.south),s.south,.0001,s.id+' south');
      assert.equal(Number(d.ls).toFixed(1),s.ls.toFixed(1),s.id+' Ls');
      await textHas(panel(p),'북반구 '+s.seasonName);
      await textHas(panel(p),s.subsolar);
      await textHas(panel(p),'북위 '+s.north.toFixed(1)+'°');
      await textHas(panel(p),'남위 '+s.south.toFixed(1)+'°');
      await textHas(mars(p,'orbit'),s.km);
      await view(p,'length');
      await textHas(panel(p),s.km);
      await textHas(panel(p),'초속 '+s.speed+' km');
      assert.equal((await data(p)).sol,s.sol.toFixed(1));
      result.push({expected:s, measured:d});
    }
    return {initial,stages:result};
  },
  'MS-A-05':async({p})=>{
    await lesson(p); await step(p,'spring-equinox');
    const first=await replay(p,151.1);
    assert.ok(first>=7000&&first<=8800,'0 → 151.1 took '+first+'ms; expected 7000–8800ms');
    const second=await replay(p,193.4);
    return {firstMs:first,secondMs:second,ariaLiveDuringReplay:'off',stops:[151.1,193.4]};
  },
  'MS-A-06':async({p})=>{
    await lesson(p); await step(p,'spring-equinox');
    await mars(p,'play').click(); await attr(panel(p),'data-playing','true');
    await p.waitForTimeout(500); await mars(p,'play').click(); await attr(panel(p),'data-playing','false');
    const sol=Number((await data(p)).sol);
    assert.ok(sol>0&&sol<151.1,'Manual pause must be between first two scenes: '+sol);
    near(sol*10,Math.round(sol*10),1e-8,'Manual pause sol interval');
    await p.waitForTimeout(350);
    assert.equal(Number((await data(p)).sol),sol);
    assert.equal(Number(await mars(p,'sol').inputValue()),sol);
    return {pausedSol:sol,stableAfterPause:true};
  },
  'MS-A-07':async({p})=>{
    await lesson(p); await step(p,'winter-solstice');
    const toEnd=await replay(p,668.6);
    await textHas(mars(p,'play'),'처음부터');
    const restart=await replay(p,151.1);
    return {end:668.6,toEndMs:toEnd,restartSol:151.1,restartMs:restart};
  },
  'MS-A-08':async({p})=>{
    await lesson(p); const slider=mars(p,'sol'); await slider.focus();
    const before=await p.evaluate(()=>window.__marsQADraws);
    const sequence=[];
    for(const [key,sol] of [['ArrowRight',64.6],['PageUp',94.6],['End',668.6],['Home',0]]) {
      await p.keyboard.press(key); await attr(panel(p),'data-sol',sol.toFixed(1));
      await focusIs(slider); assert.equal(await slider.getAttribute('aria-valuetext'),(await mars(p,'status').textContent()).trim());
      sequence.push({key,sol});
    }
    await p.waitForTimeout(150);
    assert.equal(await p.evaluate(()=>window.__marsQADraws),before,'Slider key input reached the paused flight scene');
    return {sequence,flightDrawsBefore:before,flightInputIsolated:true};
  },
  'MS-A-09':async({p})=>{
    await lesson(p); await step(p,'winter-solstice'); await mars(p,'today-go').click();
    await attr(panel(p),'data-sol','63.6'); await attr(mars(p,'today-go'),'aria-pressed','true');
    const before=await verifyToday(p);
    await mars(p,'exit').click(); await hidden(panel(p));
    await p.clock.setFixedTime(new Date(nextDate));
    await by(p,'lesson-mars-seasons').click(); await visible(panel(p));
    await attr(panel(p),'data-sol','193.4'); await attr(panel(p),'data-season','north-summer');
    await textHas(mars(p,'today'),'북반구의 여름'); await textHas(mars(p,'today'),'2027년 10월 17일');
    return {before,after:await data(p),today:await mars(p,'today').textContent()};
  },
  'MS-A-10':async({p})=>{
    await lesson(p); const result=[];
    for(const s of stages) {
      await step(p,s.id);
      const north=await mars(p,'north-frost').count(), south=await mars(p,'south-frost').count();
      assert.equal(north, ['summer-solstice','autumn-equinox'].includes(s.id)?0:1,s.id+' north frost path');
      assert.equal(south, ['spring-equinox','winter-solstice'].includes(s.id)?0:1,s.id+' south frost path');
      const axis=await mars(p,'axis').evaluate(el=>Object.fromEntries(['x1','y1','x2','y2'].map(k=>[k,Number(el.getAttribute(k))])));
      assert.ok(Math.hypot(axis.x1-axis.x2,axis.y1-axis.y2)>0,'Missing axis geometry');
      const measured=Math.atan2(axis.x2-axis.x1,axis.y2-axis.y1)*180/Math.PI;
      const delta=Number((await data(p)).subsolar);
      near(measured,delta,.1,s.id+' axis vs subsolar latitude');
      result.push({scene:s.id,north,south,delta,measured});
    }
    return result;
  },
  'MS-A-11':async({p})=>{
    await lesson(p); await view(p,'length');
    for(const text of ['봄 193.3솔','여름 178.6솔','가을 142.7솔','겨울 154.0솔']) await textHas(mars(p,'aux'),text);
    assert.equal(await mars(p,'orbit').locator('.mars-seasons-dot').count(),23);
    const labelGeometry=await stripTextGeometry(p);
    assert.equal((await data(p)).sol,'63.6');
    await view(p,'earth'); assert.equal((await data(p)).sol,'63.6');
    await step(p,'spring-equinox'); await mars(p,'play').click(); await attr(panel(p),'data-playing','true');
    const startSol=Number((await data(p)).sol);
    await view(p,'length'); await attr(panel(p),'data-playing','true');
    await view(p,'caps'); await attr(panel(p),'data-playing','true');
    const endSol=Number((await data(p)).sol);
    assert.ok(endSol>=startSol,'Switching views reset time');
    await mars(p,'play').click(); await attr(panel(p),'data-playing','false');
    return {dots:23, preservedSol:63.6,replay:{startSol,endSol},labelGeometry};
  },
  'MS-A-12':async({p})=>{
    await lesson(p); await view(p,'earth');
    for(const text of ['봄 92.8일','여름 93.6일','가을 89.8일','겨울 89.0일']) await textHas(mars(p,'aux'),text);
    const earth=mars(p,'earth-orbit');
    const r=Number(await earth.getAttribute('r'));
    near(r,73.5,.1,'Earth orbit radius');
    assert.ok(await earth.getAttribute('stroke-dasharray') || await earth.evaluate(el=>getComputedStyle(el).strokeDasharray!=='none'),'Earth orbit is not dashed');
    return {r,sol:(await data(p)).sol,labelGeometry:await stripTextGeometry(p)};
  },
  'MS-A-13':async({p})=>{
    await lesson(p); await step(p,'summer-solstice');
    const saved=await save(p); assert.equal(saved.length,1);
    assert.equal(saved[0].measurement.marsSeasons.sol,193.4);
    await mars(p,'record').click();
    await textHas(mars(p,'save-status'),'이미 기록한 솔이에요. 다른 솔을 골라 보세요.');
    assert.equal((await rows(p)).length,1);
    await mars(p,'open-journal').click(); await visible(journal(p));
    await textHas(journal(p),'화성의 계절 · 193.4솔째 북반구 여름');
    return {records:1,duplicateRejected:true,title:'화성의 계절 · 193.4솔째 북반구 여름'};
  },
  'MS-A-14':async({p})=>{
    await lesson(p); await step(p,'summer-solstice'); await save(p);
    await step(p,'autumn-equinox'); await save(p);
    await textHas(mars(p,'mission'),'미션 풀기 (기록 1/2)');
    await mars(p,'mission').click(); assert.equal(await journal(p).isVisible(),false);
    await textHas(mars(p,'save-status'),/10° 이상/);
    await step(p,'winter-solstice'); await save(p); await mars(p,'mission').click();
    await visible(journal(p)); await textHas(journal(p),'화성의 극관은 왜 커졌다 작아질까');
    const picked=await journal(p).locator('input[data-testid^="mission-pick-"]:checked').evaluateAll(els=>els.map(el=>el.closest('label').textContent.trim()));
    assert.equal(picked.length,2); assert.ok(picked.some(t=>t.includes('193.4솔째'))&&picked.some(t=>t.includes('514.7솔째')),JSON.stringify(picked));
    const cards=await solCardValues(p); assert.match(cards[0],/193\.4솔/); assert.match(cards[1],/514\.7솔/);
    return {insufficientPairRejected:true,recordCount:(await rows(p)).length,picked,cards};
  },
  'MS-A-15':async({p})=>{
    await seedMission(p,true);
    await journal(p).locator('.journal-mission textarea').fill('겨울에 북극으로 들어오는 햇빛이 줄면 이산화탄소가 얼어요.');
    const outcomes=[];
    for(const [answer,expected] of [[0,'두 기록의 태양까지 거리와 북극관 끝을 함께 보세요.'],[2,'북쪽의 물 얼음 극관은 여름에도 북위 80°까지 그대로 남아 있었어요.'],[1,'자전축이 기울어 북반구가 태양 반대쪽을 향하면 북극 둘레에 햇빛이 들지 않아요.']]) {
      await by(p,'mission-answer-'+answer).check(); await by(p,'mission-submit').click();
      await textHas(journal(p),expected);
      const conclusions=await rows(p,'conclusions');
      const completed=conclusions.some(c=>c.id==='mars-seasons'&&c.completed===true);
      assert.equal(completed,answer===1,'Unexpected mission completion for answer '+answer);
      if(answer===1) assert.ok(conclusions.some(c=>c.id==='mars-seasons'&&c.answer===1&&c.completed));
      outcomes.push({answer,completed});
    }
    await start(p); await by(p,'exploration-journal-open').click(); await visible(journal(p));
    await journal(p).getByRole('button',{name:'관측 미션',exact:true}).click();
    await textHas(by(p,'mission-mars-seasons'),'완료');
    return {outcomes,completedAfterReload:true};
  },
  'MS-A-16':async({p})=>{
    await start(p); await by(p,'exploration-journal-open').click(); await showMissionFromJournal(p);
    await textHas(by(p,'journal-mission-observe'),'화성의 계절 기록하기'); await by(p,'journal-mission-observe').click();
    await hidden(journal(p)); await visible(panel(p));
    await step(p,'summer-solstice'); await view(p,'earth');
    const before=await data(p);
    await mars(p,'open-journal').click(); await showMissionFromJournal(p);
    await by(p,'journal-mission-observe').click(); await hidden(journal(p)); await visible(panel(p));
    const after=await data(p); assert.equal(after.sol,before.sol); assert.equal(after.view,before.view);
    return {fromOutside:true,fromInside:{beforeSol:before.sol,afterSol:after.sol,beforeView:before.view,afterView:after.view}};
  },
  'MS-A-17':async({p,size,reduced})=>{
    await lesson(p);
    const layout=await panel(p).evaluate(el=>{
      const rect=n=>{let r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom,right:r.right};};
      const controls=[...el.querySelectorAll('button,input[type=range]')].filter(n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden').map(n=>({id:n.dataset.testid||n.textContent.trim(),...rect(n)}));
      return {viewport:[innerWidth,innerHeight],pageWidth:document.documentElement.scrollWidth,panelWidth:el.scrollWidth,panelClientWidth:el.clientWidth,controls,orbit:rect(el.querySelector('[data-testid="mars-seasons-orbit"]')),slider:rect(el.querySelector('[data-testid="mars-seasons-sol"]'))};
    });
    assert.ok(layout.pageWidth<=layout.viewport[0]+1,'Page horizontal overflow: '+layout.pageWidth);
    assert.ok(layout.panelWidth<=layout.panelClientWidth+1,'Panel horizontal overflow: '+JSON.stringify(layout));
    for(const c of layout.controls) assert.ok(c.width>=43.5&&c.height>=43.5,c.id+': '+c.width+' × '+c.height);
    if(size[0]<size[1]) for(const [key,r] of [['orbit',layout.orbit],['slider',layout.slider]]) assert.ok(r.y>=0&&r.bottom<=layout.viewport[1]+1,key+' clipped: '+JSON.stringify(r));
    const [w,h]=size, shots=[];
    for(const v of ['caps','length','earth']) {
      await view(p,v);
      if(v!=='caps') await stripTextGeometry(p);
      shots.push(await screenshot(p,w+'x'+h+'-'+v+(reduced?'-reduced':'')));
    }
    if(reduced) {
      assert.equal(await mars(p,'play').count(),0); await visible(mars(p,'next'));
      await step(p,'winter-solstice'); await mars(p,'next').click(); await attr(panel(p),'data-sol','668.6');
      await mars(p,'next').click(); await attr(panel(p),'data-sol','0.0');
    }
    return {layout,shots,reduced,nextSequence:reduced?[514.7,668.6,0]:undefined};
  },
};

async function runOne(id,size,reduced=false) {
  const session=await fresh(size,reduced), suffix=size.join('x')+(reduced?'-reduced':'');
  try {
    const detail=await cases[id](session);
    assert.deepEqual(session.errors,[],'Browser page/asset errors');
    return {viewport:size,reduced,pass:true,detail};
  } catch(err) {
    let shot;
    try {shot=await screenshot(session.p,id+'-'+suffix+'-failure');} catch {}
    process.exitCode=1;
    return {viewport:size,reduced,pass:false,detail:err.message,stack:err.stack,errors:session.errors,shot};
  } finally {
    await session.context.close();
  }
}
try {
  for(const id of ids) {
    const caseSizes=requestedSizes || (['MS-A-04','MS-A-17'].includes(id)?sizes:[[1440,900]]);
    const detail=[];
    for(const size of caseSizes) {
      detail.push(await runOne(id,size));
      if(id==='MS-A-17') detail.push(await runOne(id,size,true));
      const failed=detail.filter(x=>!x.pass);
      report.results[id]={pass:failed.length===0,viewport:caseSizes,detail};
      if(failed.length) report.failures[id]=failed;
      await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
    }
    console.log(report.results[id].pass?'PASS':'FAIL',id,report.failures[id]?.map(f=>({viewport:f.viewport,reduced:f.reduced,error:f.detail}))??'');
  }
} finally {
  report.finishedAt=new Date().toISOString();
  report.casesPassed=Object.values(report.results).filter(r=>r.pass).length;
  report.viewportExecutions=Object.values(report.results).reduce((n,r)=>n+r.detail.length,0);
  report.exitCode=process.exitCode||0;
  await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
