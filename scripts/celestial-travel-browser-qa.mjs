// Exercise public selection controls and actual flight input. By default use
// a fixed 60 Hz frame clock and real WebGL for representative screenshots.
// Logic-only frames skip drawing to make automated GPU-independent regression
// checking practical. QA_REALTIME=1 exercises continuous actual WebGL rendering.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const url = process.env.QA_URL || 'http://127.0.0.1:4173/';
const out = process.env.QA_OUTPUT_DIR || '/tmp/celestial-travel-qa';
const baseline = process.env.QA_BASELINE === '1';
const realtime = process.env.QA_REALTIME === '1';
const logicOnly = process.env.QA_LOGIC_ONLY === '1' && !realtime;
const canvasOnly = process.env.QA_CANVAS_ONLY === '1' && !realtime;
const renderScale = Math.max(.25,Math.min(1, Number(process.env.QA_RENDER_SCALE || 1)));
const selectedCases = new Set((process.env.QA_CASES || '').split(',').filter(Boolean));
const requested = id => !selectedCases.size || selectedCases.has(id);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog',
    '--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
await mkdir(out, { recursive: true });
const report = {
  url, baseline, realtime, logicOnly, renderScale, canvasOnly, browser: await browser.version(),
  method: realtime ? 'continuous software WebGL, real browser clock' : logicOnly ? 'actual controls and world update, fixed 60 Hz frame callback; all drawing stubbed from startup' : 'actual controls, fixed 60 Hz frame callback; draw skipped except screenshots',
  cases: {}, failures: {}, screenshotFailures: {}, errors: [],
  limitations: ['SwiftShader software GPU, Chromium only', 'Emulated handset and projection layouts; physical devices, classroom, assistive technology and true GPU performance are unmeasured'],
};
const write = () => writeFile(join(out, 'results.json'), JSON.stringify(report, null, 2));
const waitFor = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 20000, polling: 50 });
const get = p => p.evaluate(() => window.__dbgState());
const nav = s => {
  assert.ok(Object.hasOwn(s, 'navigationTargetId'), 'missing raw navigationTargetId diagnostic');
  return s.navigationTargetId;
};
const tr = s => {
  assert.ok(s.celestialTravel, 'missing celestialTravel diagnostic (make sure the feature is enabled)');
  return s.celestialTravel;
};
const euclid = (a,b) => Math.hypot(...a.map((v,i) => v-b[i]));
const qdist = (a,b) => 2*Math.acos(Math.min(1, Math.abs(a.reduce((sum,v,i)=>sum+v*b[i],0))))*180/Math.PI;
async function setup(viewport, { mobile = false, reduced = false } = {}) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1,
    hasTouch: mobile, isMobile: mobile, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const p = await context.newPage();
  p.on('pageerror', e => report.errors.push(e.message));
  p.on('console', m => { if (m.type()==='error') console.error('browser console:',m.text().slice(0,500)); });
  p.on('requestfailed', r=>console.error('request failed:',r.url().slice(0,140),r.failure()));
  p.setDefaultTimeout(20000);
  await p.addInitScript(({stepped,logicOnly}) => {
    localStorage.setItem('movingSolarSystem.intro.v1', JSON.stringify({ seen: true }));
    localStorage.setItem('movingSolarSystem.audio.v1', JSON.stringify({ enabled: false, volume: 0 }));
    if (!stepped) return;
    let renderer;
    Object.defineProperty(window, '__renderer', {
      configurable: true, get: () => renderer,
      set(value) {
        renderer = value;
        value.setAnimationLoop = callback => { window.qaTravelFrame = callback; };
        if (logicOnly) {
          value.render = value.compile = value.initTexture = () => {};
          value.compileAsync = async () => {};
        }
      },
    });
  }, { stepped:!realtime, logicOnly });
  try {
    assert.equal((await p.goto(url, { waitUntil:'domcontentloaded', timeout:90000 })).status(), 200);
    console.log('loaded',viewport.width+'x'+viewport.height, reduced?'reduced':'normal');
    await p.waitForFunction(() => Boolean(window.__intro?.state().ready), null, {timeout:90000,polling:100});
    console.log('intro ready');
    await p.locator('#introGo').click({timeout:45000});
    await p.locator('#intro').waitFor({ state:'detached', timeout:90000 });
    if (!realtime) {
      await p.evaluate(() => {
        window.qaTravelFrameTime = performance.now();
        Object.defineProperty(performance, 'now', { configurable:true, value:() => window.qaTravelFrameTime });
      });
      if (renderScale < 1) await p.evaluate(scale=>window.__renderer.setPixelRatio(scale),renderScale);
      await step(p, 3, true);
    }
    await waitFor(p, () => !!window.__dbgState?.()?.shipPosition);
    console.log('flight ready');
    return { p, context };
  } catch (error) {
    console.error('setup diagnostic',await p.evaluate(()=>({intro:window.__intro?.state(), title:document.title, readyState:document.readyState, renderer:!!window.__renderer, error:document.querySelector('#error-text')?.textContent})).catch(()=>null));
    await context.close();
    throw error;
  }
}
async function step(p, count = 1, render = false) {
  if (realtime) {
    await p.waitForTimeout(count * 1000/60);
    return get(p);
  }
  return p.evaluate(({ count, render }) => {
    const renderer = window.__renderer, original = renderer.render;
    try {
      for (let i = 0; i < count; i++) {
        renderer.render = render && i === count - 1 ? original : () => {};
        window.qaTravelFrameTime += 1000/60;
        window.qaTravelFrame?.(window.qaTravelFrameTime);
      }
      return window.__dbgState();
    } finally { renderer.render = original; }
  }, {count,render});
}
async function capture(p, name) {
  if (logicOnly) return;
  if (canvasOnly) {
    const data = await p.evaluate(scale => {
      const r = window.__renderer;
      r.setPixelRatio(scale);
      const draw = r.render;
      let png = null;
      try {
        r.render = function (...args) {
          const result = draw.apply(this,args);
          png = r.domElement.toDataURL('image/png');
          return result;
        };
        for (let i=0;i<3 && !png;i++) {
          window.qaTravelFrameTime += 1000/60;
          window.qaTravelFrame?.(window.qaTravelFrameTime);
        }
        if (!png && window.__dbgState().viewMode===4) r.render(window.__scene,window.__camera);
        return png;
      } finally { r.render = draw; }
    },renderScale);
    assert.ok(data?.startsWith('data:image/png;base64,'),'missing rendered canvas frame');
    await writeFile(join(out,name+'-canvas.png'), Buffer.from(data.split(',')[1],'base64'));
    return;
  }
  if (renderScale < 1) await p.evaluate(scale=>window.__renderer.setPixelRatio(scale),renderScale);
  if (!realtime) {
    // Force a few scheduled draws; never change the scene or selection.
    await step(p,3,true);
  }
  try {
    await p.screenshot({ path:join(out,name+'.png'), timeout:Number(process.env.QA_SCREENSHOT_TIMEOUT || 120000), scale:'css' });
  } catch (error) {
    report.screenshotFailures[name]=error.message;
    console.error('SCREENSHOT FAIL',name,error.message);
  }
}
async function openMenu(p) {
  if (await p.locator('#navBodies').getAttribute('aria-expanded') !== 'true')
    await p.locator('#navBodies').click();
  await p.locator('#selector').waitFor({state:'visible'});
}
async function choose(p,id,intent) {
  await openMenu(p);
  if (intent) await p.locator(`#body-choice-intent input[value="${intent}"]`).check();
  const button=p.locator('#planet-list [data-id="'+id+'"]');
  if (!await button.isVisible()) {
    const parent = await button.evaluate(el=>el.closest('[id^=moons-]')?.id);
    assert.ok(parent,'body not listed: '+id);
    await p.locator('#planet-list button[aria-controls="'+parent+'"]').click();
  }
  await button.click();
}
async function setView(p, mode) {
  await p.locator('#viewport').focus();
  await p.keyboard.press(String(mode));
  await step(p, realtime ? 2 : 20, false);
  assert.equal((await get(p)).viewMode, mode, 'view shortcut '+mode);
}
async function freeze(p) {
  await p.locator('#native-menu summary').click();
  await p.locator('#flight-tools-toggle').click();
  await p.locator('#pp').click();
  await p.locator('#native-time-close').click();
  await step(p,1);
  const before = await get(p), after = await step(p,2);
  assert.equal(before.simOrbit,after.simOrbit,'test requires paused orbit');
}
async function advanceActiveComet(p,quiet) {
  // Advance the actual astronomical model through the public time controls
  // instead of selecting an internal target or injecting a model position.
  await p.locator('#native-menu summary').click();
  await p.locator('#flight-tools-toggle').click();
  await p.locator('#spd').focus(); await p.keyboard.press('End');
  assert.equal(await p.locator('#spd').inputValue(),'4');
  await p.locator('#pp').click();
  await p.locator('#native-time-close').click();
  let moving=quiet;
  for(let i=0;i<160;i++) {
    moving=await step(p,10);
    if(moving.comet.normal.activity>=.98) break;
  }
  assert.ok(moving.comet.normal.activity>=.98,'4× time controls never reached an active comet');
  return moving;
}
async function finish(p,id,{ render = false }={}) {
  let state;
  for(let i=0;i<30;i++) {
    state=await step(p,10);
    const t=tr(state);
    if (state.currentId===id && t.phase==='tracking' && !t.pendingId) {
      if(render) state=await step(p,3,true);
      assert.ok(state.viewPosition.every(Number.isFinite) && state.viewQuaternion.every(Number.isFinite));
      assert.equal(state.viewMode,4);
      assert.equal(state.focused,id);
      assert.equal(tr(state).committedId,id);
      if (Number.isFinite(tr(state).minClearance)) assert.ok(tr(state).minClearance >= -1e-6,'negative clearance '+tr(state).minClearance);
      return state;
    }
  }
  throw new Error('did not settle '+id+': '+JSON.stringify({currentId:state?.currentId,travel:state?.celestialTravel}));
}
async function forceReturn(p) {
  await p.locator('#body-travel-return').click();
  await step(p,2);
  assert.notEqual((await get(p)).viewMode,4);
}
async function assertAnchors(p,state,expected) {
  assert.equal(nav(state),expected);
  assert.equal(state.parked,true);
  assert.equal(state.anchorId,null);
  const text=await p.locator('#body-travel-status').innerText();
  assert.ok(text.includes('관측 중'));
}
async function run(id, fn, always = false) {
  if (!always && !requested(id)) return;
  const started=Date.now();
  try {
    report.cases[id] = { passed:true, ...(await fn()), runtimeMs:Date.now()-started };
    console.log('PASS',id);
  } catch(error) {
    report.failures[id]=error.stack || String(error);
    console.error('FAIL',id,error.message);
  } finally { await write(); }
}
async function withPage(viewport, opts, fn) {
  const { p, context } = await setup(viewport,opts);
  try { return await fn(p); } finally { await context.close(); }
}
async function repeatCycles(p) {
  const baselineState=await get(p);
  const target=nav(baselineState);
  const samples=[], fallbacks=[];
  let expectedCompletions=0, visibleSkips=0;
  const count=Math.max(1,Math.min(200,Number(process.env.QA_CYCLES || 50)));
  const note = (cycle, s, explicitSkip = false) => {
    if (tr(s).fallbackReason) fallbacks.push({cycle,id:tr(s).pendingId ?? tr(s).committedId,reason:tr(s).fallbackReason,explicitSkip});
  };
  for(let i=0;i<count;i++) {
    const firstId=i%2?'jupiter':'saturn';
    await choose(p,firstId,'observe');
    const first = await step(p,2);
    assert.equal(first.viewMode,4);
    assert.equal(nav(first),target);
    assert.ok(['moving','tracking'].includes(tr(first).phase));
    note(i+1,first);
    if (tr(first).phase==='tracking') {
      assert.equal(tr(first).committedId,firstId);
      expectedCompletions++;
    }
    if(i%5===0) {
      const secondId=i%2?'io':'titan';
      await choose(p,secondId);
      const second=await step(p,1);
      let explicitSkip=false;
      if (tr(second).phase==='moving') {
        assert.equal(tr(second).pendingId,secondId);
        await p.locator('#body-travel-skip').click();
        visibleSkips++;
        explicitSkip=true;
      } else {
        assert.equal(tr(second).phase,'tracking');
        assert.equal(tr(second).committedId,secondId);
      }
      const settled=await finish(p,secondId);
      note(i+1,settled,explicitSkip);
      expectedCompletions++;
    }
    await forceReturn(p);
    const returned=await get(p);
    assert.equal(tr(returned).phase,'idle');
    assert.equal(tr(returned).pendingId,null);
    assert.equal(tr(returned).pauseReasons.length,0);
    assert.equal(nav(returned),target);
    assert.equal(returned.parked,false);
    assert.ok(!await p.locator('#body-travel-bar').isVisible());
    if(i===0 || (i+1)%10===0 || i+1===count) {
      const diagnostics=await p.evaluate(()=>({
        memory:window.__renderer.info.memory, programs:window.__renderer.info.programs?.length ?? null,
        barCount:document.querySelectorAll('#body-travel-bar').length,
        choicesCount:document.querySelectorAll('#body-choice-intent').length
      }));
      assert.equal(diagnostics.barCount,1);
      assert.equal(diagnostics.choicesCount,1);
      samples.push({cycle:i+1,requestId:tr(returned).requestId,completionCount:tr(returned).completionCount,...diagnostics});
      console.log('CYCLES',i+1,'/',count);
    }
  }
  const final=await get(p);
  assert.equal(tr(final).completionCount-tr(baselineState).completionCount,expectedCompletions);
  assert.ok(visibleSkips>0,'repeat QA must exercise the visible skip control');
  if(!realtime) assert.ok(fallbacks.every(entry=>entry.explicitSkip),'unexpected automatic fallback in this fixed-time repetition');
  return { count,visibleSkips,expectedCompletions,fallbacks,samples };
}
const desktop={width:1280,height:800}, mobile={width:390,height:844};
try {
  if (baseline) {
    for(const [id,viewport,opts] of [['baseline-desktop',desktop,{reduced:true}],['baseline-mobile',mobile,{mobile:true,reduced:true}]]) {
      await run(id,()=>withPage(viewport,opts,async p=>{
        await freeze(p); await capture(p,id+'-cockpit'); await openMenu(p);
        await capture(p,id+'-menu'); await choose(p,'saturn'); await setView(p,4);
        await step(p,70,true); await capture(p,id+'-saturn');
        await choose(p,'titan'); await step(p,70,true); await capture(p,id+'-titan');
        const s=await get(p);
        assert.equal(s.targetId,'titan');
        assert.equal(s.viewMode,4);
        for(const id of ['#body-choice-intent','#body-travel-bar','#body-travel-nucleus','#body-comet-nucleus-marker']) {
          assert.ok(!await p.locator(id).isVisible(),'disabled feature exposed '+id);
        }
        return { viewport, mode:s.viewMode, currentId:s.currentId, targetId:s.targetId };
      }));
    }
  } else {
    await run('desktop-core',()=>withPage(desktop,{},async p=>{
      await freeze(p);
      await choose(p,'mars','navigate');
      assert.equal(nav(await get(p)),'mars');
      await openMenu(p);
      assert.equal(await p.locator('#body-choice-intent input[value=navigate]').isChecked(),true);
      await p.locator('#body-choice-intent input[value=observe]').check();
      await capture(p,'desktop-menu');
      const before=await get(p);
      await choose(p,'saturn');
      const started = await step(p,1,true);
      assert.equal(nav(started),'mars');
      assert.equal(started.viewMode,4);
      assert.equal(started.parked,true);
      if (!realtime) assert.equal(tr(started).pendingId,'saturn');
      assert.equal(euclid(before.shipPosition,started.shipPosition)<1e-6,true);
      const startPositionDelta=euclid(before.viewPosition,started.viewPosition);
      const startRotationDelta=qdist(before.viewQuaternion,started.viewQuaternion);
      if (!realtime) {
        assert.ok(startPositionDelta<1e-6,'first frame position mismatch '+startPositionDelta);
        assert.ok(startRotationDelta<.01,'first frame attitude mismatch '+startRotationDelta);
      }
      await capture(p,'desktop-moving-saturn');
      const saturn=await finish(p,'saturn',{render:true});
      await assertAnchors(p,saturn,'mars'); await capture(p,'desktop-saturn');
      await choose(p,'titan');
      const first=await step(p,1);
      const duration=tr(first).durationMs;
      assert.equal(duration,1300);
      await step(p,20,true); await capture(p,'desktop-titan-approach');
      const titan=await finish(p,'titan',{render:true});
      await capture(p,'desktop-titan'); await assertAnchors(p,titan,'mars');
      await forceReturn(p);
      const returned=await get(p);
      assert.equal(returned.viewMode,1); assert.equal(nav(returned),'mars');
      assert.equal(tr(returned).phase,'idle');
      const finalExtra = {};
      if (process.env.QA_FINAL_FAST==='1') {
        await choose(p,'io','observe'); await finish(p,'io');
        await choose(p,'europa');
        const europa=await finish(p,'europa');
        assert.equal(tr(europa).fallbackReason,null,'Io→Europa must use a normal path');
        assert.equal(tr(europa).durationMs,1300);
        finalExtra.ioEuropa=tr(europa); await forceReturn(p);
        await run('repeat-cancel-return',()=>repeatCycles(p),true);
      }
      return {duration, startPositionDelta, startRotationDelta, beforeShip:before.shipPosition, afterShip:returned.shipPosition,
        saturn:tr(saturn), titan:tr(titan), returned:tr(returned), ...finalExtra};
    }));
    await run('reselection-arrows',()=>withPage(desktop,{},async p=>{
      await freeze(p);
      await choose(p,'mars','navigate');
      await setView(p,3);
      await choose(p,'saturn','observe');
      let a=await step(p,12);
      await choose(p,'titan');
      let b=await step(p,7);
      assert.notEqual(tr(a).requestId,tr(b).requestId);
      await choose(p,'moon');
      const c=await step(p,1);
      assert.notEqual(tr(b).requestId,tr(c).requestId);
      const result=await finish(p,'moon');
      assert.equal(nav(result),'mars');
      assert.equal(tr(result).completionCount-tr(a).completionCount,1);
      await choose(p,'earth');
      await step(p,10);
      await p.keyboard.down('ArrowUp');
      const pressed=await get(p);
      assert.equal(pressed.input.forward,1,'first keydown lost');
      assert.equal(pressed.viewMode,3); assert.equal(nav(pressed),'mars');
      assert.equal(tr(pressed).phase,'idle');
      await step(p,12,true); await p.keyboard.up('ArrowUp');
      const released=await get(p);
      assert.equal(released.input.forward,0);
      assert.ok(euclid(pressed.shipPosition,released.shipPosition)>1e-7);
      return { requests:[tr(a).requestId,tr(b).requestId,tr(c).requestId], last:tr(result),
        returnedMode:released.viewMode,movement:euclid(pressed.shipPosition,released.shipPosition)};
    }));
    await run('view-search-shortcuts',()=>withPage(desktop,{},async p=>{
      await freeze(p); await choose(p,'earth','navigate');
      const views=[];
      for (const mode of [1,2,3]) {
        await setView(p,mode); await choose(p,'mars','observe'); await step(p,5);
        await forceReturn(p);
        const s=await get(p); assert.equal(s.viewMode,mode); assert.equal(nav(s),'earth'); views.push(s.viewMode);
      }
      await setView(p,4);
      await choose(p,'venus'); const venus=await finish(p,'venus');
      assert.equal(nav(venus),'earth');
      await openMenu(p); await p.locator('#body-search').fill('타이탄');
      assert.equal(await p.locator('#body-match-titan').count(),1);
      // The selector and rulebook share the same already registered alias.
      await p.locator('#body-search').fill('티탄');
      assert.equal(await p.locator('#body-matches [role="option"]').count(),1);
      assert.equal(await p.locator('#body-search').getAttribute('aria-activedescendant'),'body-match-titan');
      const before=await get(p);
      await p.keyboard.press('ArrowDown');
      const highlighted=await get(p);
      assert.equal(tr(highlighted).requestId,tr(before).requestId);
      await p.keyboard.press('Enter');
      const titan=await finish(p,'titan');
      assert.equal(nav(titan),'earth');
      await forceReturn(p); await openMenu(p);
      await p.locator('#body-search').fill('no-match-0000'); await p.keyboard.press('Enter');
      assert.equal(tr(await get(p)).phase,'idle');
      assert.equal(await p.locator('#body-search').getAttribute('aria-activedescendant'),null);
      return {views, searchTarget:titan.currentId, alias:'티탄'};
    }));
    await run('skip-previous-drag',()=>withPage(desktop,{},async p=>{
      await freeze(p);
      await p.locator('#native-menu summary').click();
      await p.locator('#navOverview').click();
      await step(p,2);
      assert.equal(nav(await get(p)),null);
      await choose(p,'saturn','observe'); await step(p,4);
      await p.locator('#body-travel-skip').click();
      const observed=await finish(p,'saturn');
      assert.equal(nav(observed),null);
      const firstCompletion=tr(observed).completionCount;
      await choose(p,'saturn');
      const repeated=await step(p,2);
      assert.equal(tr(repeated).completionCount,firstCompletion);
      assert.equal(tr(repeated).requestId,tr(observed).requestId);
      await choose(p,'mars'); await step(p,6);
      const cam=p.locator('#viewport');
      const rect=await cam.boundingBox();
      // Begin a drag in the empty central canvas, away from menu, rail and card.
      await p.mouse.move(rect.x+rect.width*.62,rect.y+rect.height*.43);
      await p.mouse.down();
      await p.mouse.move(rect.x+rect.width*.62+40,rect.y+rect.height*.43+10,{steps:3});
      await p.mouse.up();
      const free=await step(p,3);
      assert.equal(tr(free).trackingKind,'free');
      assert.equal(tr(free).completionCount,firstCompletion);
      assert.equal(nav(free),null);
      await p.locator('#body-travel-previous').click();
      const previous=await step(p,2);
      assert.equal(previous.viewMode,4);
      assert.equal(nav(previous),null);
      assert.equal(tr(previous).phase,'idle');
      return { firstCompletion, dragState:tr(free), previous:tr(previous) };
    }));
    await run('motion-reduction',()=>withPage(desktop,{reduced:true},async p=>{
      await freeze(p);
      await openMenu(p);
      assert.equal(await p.locator('#body-choice-intent input[value=observe]').isChecked(),true);
      await choose(p,'mars');
      let s=await step(p,4,true);
      assert.equal(s.currentId,'mars'); assert.equal(tr(s).phase,'tracking');
      assert.equal(tr(s).durationMs,0);
      await p.emulateMedia({ reducedMotion:'no-preference' });
      await choose(p,'jupiter'); await step(p,5);
      const moving=tr(await get(p));
      assert.equal(moving.phase,'moving');
      await p.emulateMedia({ reducedMotion:'reduce' });
      s=await step(p,4,true);
      assert.equal(tr(s).phase,'tracking'); assert.equal(s.currentId,'jupiter');
      return { reducedFirst:true, dynamic:tr(s) };
    }));
    await run('mobile-layout',()=>withPage(mobile,{mobile:true},async p=>{
      await freeze(p); await openMenu(p);
      assert.equal(await p.locator('#body-choice-intent input[value=observe]').isChecked(),true);
      await capture(p,'mobile-menu'); await choose(p,'saturn');
      const saturn=await finish(p,'saturn',{render:true});
      await capture(p,'mobile-saturn');
      const button=p.locator('#body-travel-return');
      const initialBox=await button.boundingBox();
      assert.ok(initialBox.width>=44 && initialBox.height>=44,'return touch target too small');
      await p.setViewportSize({width:844,height:390}); await step(p,12,true);
      const horizontalBox=await button.boundingBox();
      assert.ok(horizontalBox.x>=0 && horizontalBox.y>=0 && horizontalBox.y+horizontalBox.height<=391,'return control clipped');
      await capture(p,'mobile-landscape-saturn');
      await p.setViewportSize(mobile);
      await step(p,12,true);
      await button.tap();
      await step(p,1);
      assert.equal((await get(p)).viewMode,1);
      assert.equal((await get(p)).input.forward,0);
      await p.locator('#flight-pad [data-steer=forward]').waitFor({state:'visible'});
      await capture(p,'mobile-return');
      return { saturn:tr(saturn), initialBox, horizontalBox };
    }));
    await run('keyboard-menu',()=>withPage(desktop,{},async p=>{
      await freeze(p);
      await choose(p,'mars','navigate');
      const baselineState=await get(p);
      await p.locator('#navBodies').focus();
      await p.keyboard.press('Enter');
      await p.locator('#selector').waitFor({state:'visible'});
      const search=p.locator('#body-search');
      assert.ok(await search.evaluate(el=>document.activeElement===el),'keyboard menu opening must focus search');
      const navigate=p.locator('#body-choice-intent [value="navigate"]');
      const observe=p.locator('#body-choice-intent [value="observe"]');
      await navigate.focus();
      await p.keyboard.press('ArrowLeft');
      assert.ok(await observe.isChecked());
      await p.keyboard.press('ArrowRight');
      assert.ok(await navigate.isChecked());
      await p.keyboard.press('ArrowLeft');
      assert.equal((await get(p)).input.yaw,baselineState.input.yaw);
      assert.equal(nav(await get(p)),'mars');
      await search.fill('타이탄');
      // Simulate an IME-composition key event, because headless Chromium
      // has no Korean OS keyboard installed. The final Enter remains real.
      await search.evaluate(el=>{
        for(const key of ['Enter','Escape']) el.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,isComposing:true}));
      });
      assert.equal(tr(await get(p)).requestId,tr(baselineState).requestId);
      assert.ok(await p.locator('#selector').isVisible());
      await p.keyboard.press('Escape');
      assert.ok(!await p.locator('#selector').isVisible());
      assert.ok(await p.locator('#navBodies').evaluate(el=>document.activeElement===el),'menu closure must restore trigger focus');
      await p.keyboard.press('Enter');
      await search.fill('titan');
      await p.keyboard.press('Enter');
      const titan=await finish(p,'titan');
      assert.equal(nav(titan),'mars');
      assert.equal(tr(titan).completionCount,tr(baselineState).completionCount+1);
      await p.locator('#navBodies').focus();
      await p.keyboard.press('Enter');
      await p.locator('#next').focus();
      await p.keyboard.press('Enter');
      const next=await step(p,1);
      const nextId=tr(next).pendingId ?? tr(next).committedId;
      assert.notEqual(nextId,'titan');
      await p.locator('#navBodies').focus();
      await p.keyboard.press('Enter');
      await p.locator('#previous').focus();
      await p.keyboard.press('Enter');
      const returned=await finish(p,'titan');
      assert.equal(nav(returned),'mars');
      await forceReturn(p);
      return {keyboardFocus:true,imeFaultInjection:true,nextId,completionCount:tr(returned).completionCount};
    }));
    await run('pause-overlay',()=>withPage(desktop,{},async p=>{
      await freeze(p);
      await choose(p,'mars','navigate');
      await choose(p,'saturn','observe');
      const before=await step(p,10);
      await p.keyboard.press('h');
      await p.locator('#kbd-help').waitFor({state:'visible'});
      const paused=await step(p,1);
      assert.equal(tr(paused).phase,'paused');
      assert.ok(tr(paused).pauseReasons.includes('dialog'));
      const elapsed=tr(paused).elapsedMs;
      const waiting=await step(p,120);
      assert.equal(tr(waiting).elapsedMs,elapsed,'help must pause presentation time');
      assert.equal(tr(waiting).requestId,tr(before).requestId);
      // Inject the same visibility event a background tab emits. Headless
      // Chromium does not reliably mark tabs hidden, so this is a lifecycle
      // fault-injection check, not proof of a physical-device tab switch.
      await p.evaluate(()=>{
        Object.defineProperty(document,'hidden',{configurable:true,value:true});
        document.dispatchEvent(new Event('visibilitychange'));
      });
      assert.deepEqual([...tr(await get(p)).pauseReasons].sort(),['dialog','hidden']);
      await p.evaluate(()=>{
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
      });
      const stillPaused=await step(p,60);
      assert.equal(tr(stillPaused).elapsedMs,elapsed);
      assert.deepEqual(tr(stillPaused).pauseReasons,['dialog']);
      await p.getByRole('button',{name:'조작법 닫기',exact:true}).click();
      await step(p,1);
      const resumed=await finish(p,'saturn');
      assert.equal(tr(resumed).requestId,tr(before).requestId);
      assert.equal(tr(resumed).completionCount,tr(before).completionCount+1);
      assert.equal(nav(resumed),'mars');
      return { pausedElapsedMs:elapsed,pausedMs:tr(resumed).pausedMs,completionCount:tr(resumed).completionCount,lifecycleFaultInjection:true };
    }));
    await run('surface-list-handoff',()=>withPage(desktop,{},async p=>{
      await freeze(p);
      await choose(p,'mars','navigate');
      await choose(p,'saturn','observe');
      const before=await step(p,10);
      await p.locator('#native-menu summary').click();
      await p.locator('#native-surface-list').click();
      const list=p.getByTestId('surface-list');
      await list.waitFor({state:'visible',timeout:45000});
      assert.equal(await list.locator('[data-testid^="surface-place-"]').count(),20);
      assert.ok(await p.locator('#ui').evaluate(el=>el.inert));
      const paused=await get(p);
      assert.equal(tr(paused).phase,'paused');
      assert.ok(tr(paused).pauseReasons.includes('lesson'));
      const waiting=await step(p,90);
      assert.equal(tr(waiting).elapsedMs,tr(paused).elapsedMs);
      assert.equal(tr(waiting).completionCount,tr(before).completionCount);
      assert.equal(nav(waiting),'mars');
      await list.getByTestId('surface-return').click();
      await list.waitFor({state:'detached',timeout:40000});
      const settled=await finish(p,'saturn');
      assert.equal(tr(settled).requestId,tr(before).requestId);
      assert.equal(tr(settled).completionCount,tr(before).completionCount+1);
      assert.equal(nav(settled),'mars');
      assert.ok(!await p.locator('#ui').evaluate(el=>el.inert));
      await forceReturn(p);
      assert.equal(nav(await get(p)),'mars');
      return { places:20, pausedElapsedMs:tr(paused).elapsedMs,completionCount:tr(settled).completionCount };
    }));
    await run('anchored-landing-handoff',()=>withPage(desktop,{reduced:true},async p=>{
      await freeze(p);
      assert.equal(nav(await get(p)),'moon');
      assert.ok(!await p.locator('#flight-land').isVisible());
      await p.locator('#viewport').focus();
      await p.keyboard.down('ArrowUp');
      try {
        for(let i=0;i<80;i++) {
          const sample=await step(p,2);
          if(sample.clearance<=.023) break;
        }
      } finally { await p.keyboard.up('ArrowUp'); }
      await step(p,60);
      await p.locator('#flight-observe').click();
      const anchored=await step(p,5);
      assert.equal(anchored.anchorId,'moon');
      await p.locator('#flight-land').waitFor({state:'visible'});
      await choose(p,'saturn','observe');
      const remote=await finish(p,'saturn');
      assert.equal(remote.anchorId,'moon');
      assert.equal(nav(remote),'moon');
      assert.ok(!await p.locator('#flight-land').isVisible());
      await forceReturn(p);
      const returned=await get(p);
      assert.equal(returned.anchorId,'moon');
      assert.equal(nav(returned),'moon');
      assert.equal(tr(returned).phase,'idle');
      await p.locator('#flight-land').waitFor({state:'visible'});
      await p.locator('#flight-land').click();
      await p.locator('#landing-exit').waitFor({state:'visible',timeout:45000});
      await p.locator('#landing-exit').click();
      await p.locator('#landing').waitFor({state:'detached',timeout:45000});
      const back=await step(p,4);
      assert.equal(back.anchorId,'moon');
      assert.equal(nav(back),'moon');
      assert.equal(tr(back).phase,'idle');
      return {anchorBefore:anchored.anchorId,anchorDuring:remote.anchorId,anchorAfter:back.anchorId,landingEntry:true,landingExit:true};
    }));
    await run('comet-activity',()=>withPage(desktop,{reduced:true},async p=>{
      await freeze(p);
      await choose(p,'mars','navigate');
      await choose(p,'comet','observe');
      const quiet=await finish(p,'comet');
      assert.ok(quiet.comet.normal.activity <= .05);
      assert.match(await p.locator('#body-travel-note').innerText(),/꼬리가 희미/);
      assert.ok(!await p.locator('#body-travel-nucleus').isVisible());
      assert.ok(!await p.locator('#body-comet-nucleus-marker').isVisible());
      await capture(p,'comet-quiet');
      await advanceActiveComet(p,quiet);
      await freeze(p);
      const active=await step(p,12);
      assert.equal(nav(active),'mars');
      assert.equal(tr(active).phase,'tracking');
      assert.equal(tr(active).requestId,tr(quiet).requestId);
      assert.equal(tr(active).completionCount,tr(quiet).completionCount);
      const nucleus=p.locator('#body-travel-nucleus');
      await nucleus.waitFor({state:'visible'});
      assert.ok(!await p.locator('#body-travel-note').isVisible());
      const marker=p.locator('#body-comet-nucleus-marker');
      await marker.waitFor({state:'visible'});
      const markerPosition=await marker.evaluate(el=>[parseFloat(el.style.left),parseFloat(el.style.top)]);
      const r=tr(active).safeRect;
      assert.ok(markerPosition[0]>=r.left && markerPosition[0]<=r.right && markerPosition[1]>=r.top && markerPosition[1]<=r.bottom,'nucleus marker outside visible safe area');
      await capture(p,'comet-active');
      await nucleus.click();
      const close=await step(p,60);
      assert.equal(nav(close),'mars');
      assert.equal(close.viewMode,4);
      assert.equal(close.currentId,'comet');
      assert.ok(!await marker.isVisible());
      assert.ok(!await nucleus.isVisible());
      assert.equal(tr(close).completionCount,tr(quiet).completionCount);
      assert.ok(euclid(close.viewPosition,close.comet.normal.center) < euclid(active.viewPosition,active.comet.normal.center),'nucleus action did not zoom toward the comet');
      await capture(p,'comet-nucleus');
      await forceReturn(p);
      assert.equal(nav(await get(p)),'mars');
      return {quietActivity:quiet.comet.normal.activity,activeActivity:active.comet.normal.activity,modelTime:active.simOrbit,markerPosition,nucleusAction:true};
    }));
    await run('comet-activity-mobile',()=>withPage(mobile,{mobile:true,reduced:true},async p=>{
      await freeze(p);
      await choose(p,'mars','navigate');
      await choose(p,'comet','observe');
      const quiet=await finish(p,'comet');
      await advanceActiveComet(p,quiet); await freeze(p);
      const frames=[];
      const nucleus=p.locator('#body-travel-nucleus');
      const marker=p.locator('#body-comet-nucleus-marker');
      for(const viewport of [mobile,{width:844,height:390},{width:320,height:568}]) {
        await p.setViewportSize(viewport); const active=await step(p,20);
        assert.equal(tr(active).phase,'tracking');
        assert.equal(nav(active),'mars');
        assert.equal(tr(active).completionCount,tr(quiet).completionCount);
        await nucleus.waitFor({state:'visible'});
        const button=await nucleus.boundingBox();
        assert.ok(button.width>=44 && button.height>=44,'nucleus action touch target too small');
        assert.ok(button.x>=0 && button.y>=0 && button.x+button.width<=viewport.width+1 && button.y+button.height<=viewport.height+1,'nucleus button clipped');
        await marker.waitFor({state:'visible'});
        const position=await marker.evaluate(el=>[parseFloat(el.style.left),parseFloat(el.style.top)]);
        const r=tr(active).safeRect;
        assert.ok(position[0]>=r.left && position[0]<=r.right && position[1]>=r.top && position[1]<=r.bottom,'mobile marker outside safe area');
        frames.push({viewport,button,marker:position,safeRect:r});
        await capture(p,'comet-mobile-'+viewport.width);
      }
      const before=await get(p);
      await nucleus.tap(); const close=await step(p,60);
      assert.equal(nav(close),'mars');
      assert.equal(close.currentId,'comet');
      assert.ok(!await marker.isVisible());
      assert.ok(euclid(close.viewPosition,close.comet.normal.center)<euclid(before.viewPosition,before.comet.normal.center));
      await forceReturn(p);
      assert.equal(nav(await get(p)),'mars');
      return {viewports:frames,nucleusTap:true};
    }));
    await run('comet-manual-tracking',()=>withPage(desktop,{reduced:true},async p=>{
      await freeze(p);
      await choose(p,'mars','navigate');
      await choose(p,'comet','observe');
      const quiet=await finish(p,'comet');
      const active=await advanceActiveComet(p,quiet);
      const relative=s=>s.viewPosition.map((v,i)=>v-s.comet.normal.center[i]);
      const distance=s=>Math.hypot(...relative(s));
      const direction=s=>relative(s).map(v=>v/distance(s));
      const c=await p.locator('#viewport').boundingBox();
      const x=c.x+c.width*.60, y=c.y+c.height*.43;
      await p.mouse.move(x,y); await p.mouse.wheel(0,-160);
      const zoomed=await step(p,30);
      assert.ok(distance(zoomed)<distance(active)*.99,'manual wheel zoom did not move in');
      await p.mouse.move(x,y); await p.mouse.down();
      await p.mouse.move(x+55,y+22,{steps:3}); await p.mouse.up();
      const moved=await step(p,40);
      assert.ok(euclid(direction(zoomed),direction(moved))>.01,'manual drag did not change relative camera direction');
      const later=await step(p,30);
      assert.ok(later.simOrbit>moved.simOrbit);
      assert.ok(euclid(direction(moved),direction(later))<.02,'autoframing overwrote the manual direction');
      assert.ok(Math.abs(distance(moved)-distance(later))/distance(moved)<.025,'autoframing overwrote manual zoom');
      assert.equal(tr(later).requestId,tr(active).requestId);
      assert.equal(tr(later).completionCount,tr(active).completionCount);
      assert.equal(nav(later),'mars');
      return {activeTime:active.simOrbit, laterTime:later.simOrbit,wheelScale:distance(zoomed)/distance(active),
        relativeDirectionDrift:euclid(direction(moved),direction(later)),relativeZoomDrift:Math.abs(distance(moved)-distance(later))/distance(moved)};
    }));
    await run('comet-exhibit-return',()=>withPage(desktop,{reduced:true},async p=>{
      await freeze(p);
      await choose(p,'mars','navigate');
      await choose(p,'comet','observe');
      const quiet=await finish(p,'comet');
      await advanceActiveComet(p,quiet); await freeze(p);
      const active=await step(p,5);
      await p.locator('#native-activities').click();
      await p.locator('#panel.open').waitFor({state:'visible'});
      await p.locator('[data-hl="comet-tails"]').click();
      await p.locator('#comet-observation').waitFor({state:'visible'});
      const exhibit=await step(p,3);
      assert.ok(exhibit.comet.observation.active);
      assert.equal(nav(exhibit),'mars');
      assert.ok(!await p.locator('#body-travel-bar').isVisible());
      await p.locator('[data-comet-preset="far"]').click();
      const far=await step(p,3);
      await p.locator('[data-comet-preset="perihelion"]').click();
      const near=await step(p,3);
      assert.notEqual(far.comet.observation.localOrbitTime,near.comet.observation.localOrbitTime);
      assert.equal(near.simOrbit,active.simOrbit,'two-tail lesson changed the main astronomical clock');
      await p.locator('#comet-exit').click();
      await p.locator('#comet-observation').waitFor({state:'hidden'});
      if(await p.locator('#panel.open').isVisible()) await p.locator('#close-panel').click();
      const returned=await step(p,14);
      assert.equal(returned.currentId,'comet');
      assert.equal(returned.viewMode,4);
      assert.equal(nav(returned),'mars');
      assert.equal(tr(returned).requestId,tr(active).requestId);
      assert.equal(tr(returned).completionCount,tr(active).completionCount);
      assert.ok(tr(returned).safeRect,'exhibit discarded the ordinary tracking plan');
      await p.locator('#body-travel-nucleus').waitFor({state:'visible'});
      // The ordinary framing must keep responding to the model after return.
      await p.locator('#native-menu summary').click();
      await p.locator('#flight-tools-toggle').click();
      await p.locator('#pp').click();
      await p.locator('#native-time-close').click();
      let leaving=returned;
      for(let i=0;i<120;i++) { leaving=await step(p,10); if(leaving.comet.normal.activity<=.05) break; }
      assert.ok(leaving.comet.normal.activity<=.05);
      await freeze(p); const weak=await step(p,10);
      assert.match(await p.locator('#body-travel-note').innerText(),/꼬리가 희미/);
      assert.ok(!await p.locator('#body-travel-nucleus').isVisible());
      assert.equal(tr(weak).requestId,tr(active).requestId);
      assert.equal(nav(weak),'mars');
      await forceReturn(p);
      return {localLessonTimes:[far.comet.observation.localOrbitTime,near.comet.observation.localOrbitTime], mainTime:active.simOrbit,
        returnedActivity:returned.comet.normal.activity, weakActivity:weak.comet.normal.activity, finalTime:weak.simOrbit};
    }));
    await run('nasa-modal-handoff',()=>withPage(desktop,{},async p=>{
      await freeze(p);
      await choose(p,'earth','navigate');
      await choose(p,'saturn','observe');
      const before=await step(p,10);
      const records=await p.evaluate(()=>localStorage.getItem('movingSolarSystem.nasaObservation.v1'));
      await p.locator('#native-menu summary').click();
      await p.locator('#remaster-open').click();
      const dialog=p.locator('.remaster-dialog[open]');
      await dialog.waitFor({state:'visible',timeout:45000});
      const paused=await step(p,1);
      assert.equal(tr(paused).phase,'paused');
      assert.ok(tr(paused).pauseReasons.includes('lesson'));
      const waiting=await step(p,120);
      assert.equal(tr(waiting).elapsedMs,tr(paused).elapsedMs);
      assert.equal(nav(waiting),'earth');
      await dialog.locator('[data-close]').click();
      await dialog.waitFor({state:'detached'});
      assert.ok(await p.locator('#remaster-open').evaluate(el=>document.activeElement===el),'NASA return focus not restored');
      if(await p.locator('#native-menu').getAttribute('open')!==null) await p.locator('#native-menu summary').click();
      const settled=await finish(p,'saturn');
      assert.equal(tr(settled).requestId,tr(before).requestId);
      assert.equal(tr(settled).completionCount,tr(before).completionCount+1);
      assert.equal(nav(settled),'earth');
      assert.equal(await p.evaluate(()=>localStorage.getItem('movingSolarSystem.nasaObservation.v1')),records,'observation-only transition created NASA records');
      return { pausedElapsedMs:tr(paused).elapsedMs,completionCount:tr(settled).completionCount,recordPreserved:true };
    }));
    if (selectedCases.has('jovian-retry')) await run('jovian-retry',()=>withPage(desktop,{},async p=>{
      await freeze(p);
      await choose(p,'io','observe');
      await finish(p,'io');
      await choose(p,'europa');
      const s=await finish(p,'europa');
      assert.equal(tr(s).fallbackReason,null,'Io→Europa must use a normal path');
      assert.equal(tr(s).durationMs,1300);
      return {ioEuropa:tr(s)};
    }));
    if (process.env.QA_FINAL_FAST!=='1') await run('repeat-cancel-return',()=>withPage(desktop,{},async p=>{
      await freeze(p); return repeatCycles(p);
    }));
    if (selectedCases.has('visual-pair')) await run('visual-pair',()=>withPage(desktop,{reduced:true},async p=>{
      await freeze(p);
      await openMenu(p);
      if (!canvasOnly) await capture(p,'visual-desktop-menu');
      await choose(p,'saturn','observe'); await finish(p,'saturn',{render:true});
      await capture(p,'visual-desktop-saturn');
      await choose(p,'titan'); await finish(p,'titan',{render:true});
      await capture(p,'visual-desktop-titan');
      await p.setViewportSize(mobile);
      await step(p,8,true);
      await capture(p,'visual-mobile-titan');
      await choose(p,'saturn'); await finish(p,'saturn',{render:true});
      await capture(p,'visual-mobile-saturn');
      return { resizedLayoutOnly:true, actualRender:!logicOnly, renderScale };
    }));
    if (!selectedCases.size || requested('all-native-bodies')) await run('all-native-bodies',()=>withPage(desktop,{},async p=>{
      await freeze(p);
      const ids=['sun','mercury','venus','earth','moon','mars','phobos','deimos','jupiter','io','europa','ganymede','callisto',
        'saturn','titan','enceladus','uranus','neptune','pluto','charon','comet'];
      const route=[];
      const target=nav(await get(p));
      for(const id of ids) {
        await choose(p,id);
        const s=await finish(p,id);
        assert.equal(nav(s),target);
        assert.equal(tr(s).fallbackReason,null,'unexpected safe-endpoint fallback for '+id);
        route.push({id,duration:tr(s).durationMs,clearance:tr(s).minClearance,fallback:tr(s).fallbackReason});
        console.log('BODY',id,tr(s).durationMs,tr(s).minClearance);
        if (['uranus','comet','phobos','neptune'].includes(id)) await capture(p,'body-'+id);
      }
      return {route};
    }));
  }
} finally {
  await write();
  await browser.close();
}
if (Object.keys(report.failures).length || Object.keys(report.screenshotFailures).length || report.errors.length || !Object.keys(report.cases).length) process.exitCode=1;
