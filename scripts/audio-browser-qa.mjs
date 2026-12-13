// Run against `npm run dev -- --host 127.0.0.1 --port 4760`.
// PLAYWRIGHT_MODULE and CHROMIUM_MODULE (or CHROMIUM_EXECUTABLE) select local tools.
// QA_ENTRY_ONLY=1 exercises S01/S02 with normal browser rendering.
import assert from 'node:assert/strict';
import { chooseNativeBody, openNativeBodies } from './panel-qa-controls.mjs';
import { createRequire } from 'node:module';
import { writeFile, mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { dirname } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium: driver } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const bundled = process.env.CHROMIUM_MODULE ? (await import(pathToFileURL(process.env.CHROMIUM_MODULE))).default : null;
const browser = await driver.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || await bundled?.executablePath(), args: [
  '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2',
  '--disable-features=PreloadMediaEngagementData,MediaEngagementBypassAutoplayPolicies',
] });
const url = process.env.QA_URL || 'http://127.0.0.1:4760';
const entryOnly = process.env.QA_ENTRY_ONLY === '1';
const report = { date: new Date().toISOString(), browser: await browser.version(), results: {}, errors: [], limitations: ['Physical speakers, headphones, Chrome/Whale desktop builds, Android hardware and iOS Safari were not listened to.', entryOnly ? 'Entry checks used desktop Chromium in a 960×600 viewport with reduced motion and normal rendering.' : 'Mobile layout/touch uses Chromium emulation; page lifecycle events are dispatched through the application event path.'] };
const engineHoldSeconds = Number(process.env.QA_ENGINE_SECONDS || 10);
const out = process.env.QA_RESULT_PATH || '/tmp/audio-qa/results.json';
const state = p => p.evaluate(() => window.__dbgState());
const astate = async p => (await state(p)).audio;
const total = counts => Object.values(counts).reduce((a, b) => a + b, 0);
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function fresh({ storage, mobile = false, capture = '', controlled = true } = {}) {
  const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 960, height: 600 }, deviceScaleFactor: 1, reducedMotion: 'reduce', hasTouch: mobile, isMobile: mobile });
  const p = await context.newPage();
  p.on('pageerror', error => report.errors.push(error.message));
  if (storage !== undefined) await p.addInitScript(value => localStorage.setItem('movingSolarSystem.audio.v1', typeof value === 'string' ? value : JSON.stringify(value)), storage);
  if (controlled) await p.addInitScript(() => {
    let renderer;
    Object.defineProperty(window, '__renderer', { configurable: true, get: () => renderer, set: r => {
      renderer = r;
      r.setAnimationLoop = callback => { window.qaFrame = callback; if (callback) window.qaActiveFrame = callback; };
    } });
  });
  await p.goto(url + '/' + capture);
  if (capture) { await p.waitForFunction(() => window.__SCENE_READY__, { timeout: 90000 }); return p; }
  await p.locator('#introGo.show').waitFor({ timeout: 90000 });
  return p;
}
async function enter(p, touch = false, controlled = true) {
  if (touch) await p.locator('#introGo').tap(); else await p.locator('#introGo').click();
  await p.waitForFunction(() => !document.querySelector('#intro'));
  if (!controlled) return;
  await p.evaluate(() => {
    window.qaOriginalRender = window.__renderer.render;
    window.__renderer.render = () => {};
    window.qaTime = performance.now();
  });
}
async function step(p, seconds = 1 / 60, count = 1) {
  return p.evaluate(({ seconds, count }) => {
    for (let i = 0; i < count; i++) { window.qaTime += seconds * 1000; window.qaActiveFrame(window.qaTime); }
    return window.__dbgState();
  }, { seconds, count });
}
async function realtime(p, seconds) {
  await p.evaluate(seconds => new Promise(resolve => {
    const until = performance.now() + seconds * 1000;
    const timer = setInterval(() => {
      window.qaTime = performance.now(); window.qaActiveFrame(window.qaTime);
      if (performance.now() >= until) { clearInterval(timer); resolve(); }
    }, 16);
  }), seconds);
}
async function enable(p, keyboard = false) {
  if (keyboard) { await p.locator('#audio-toggle').focus(); await p.keyboard.press('Enter'); }
  else await p.locator('#audio-toggle').click();
  await p.waitForFunction(() => window.__dbgState().audio.active);
}
async function cueAction(p, action, expected) {
  await pause(100);
  const before = (await astate(p)).cueCounts;
  await action(); await step(p);
  const after = (await astate(p)).cueCounts;
  assert.equal(after[expected] - before[expected], 1, `${expected} cue`);
  assert.equal(total(after) - total(before), 1, 'one cue per action');
}
async function run() {
  if (entryOnly || !process.env.QA_REMAINING) {
  const p = await fresh({ controlled: !entryOnly });
  assert.equal((await astate(p)).contextCount, 0);
  await enter(p, false, !entryOnly);
  let s = await state(p);
  assert.equal(s.viewMode, 1); assert.equal(s.targetId, 'moon'); assert.equal(s.audio.contextCount, 0);
  assert.equal(s.audio.enabled, false); assert.equal(total(s.audio.cueCounts), 0);
  console.log('Passed S01');
  report.results.S01 = { target: s.targetId, view: s.viewMode, enabled: s.audio.enabled, audioContexts: s.audio.contextCount, totalCues: total(s.audio.cueCounts) };
  await p.locator('#native-menu summary').click();
  await p.getByRole('button', { name:'화면·소리 설정' }).click();
  const volume = p.getByRole('slider', { name:'효과음 음량' });
  assert.equal(await volume.inputValue(), '30');
  await volume.press('ArrowRight');
  const volumeFromSettings = Number(await volume.inputValue());
  assert.equal(volumeFromSettings, 31);
  await p.locator('#close-panel').click();
  await enable(p);
  assert.equal((await astate(p)).cueCounts['sound-on'], 1); assert.equal((await astate(p)).contextCount, 1);
  await p.reload(); await p.locator('#introGo.show').waitFor({ timeout: 90000 });
  assert.equal((await astate(p)).contextCount, 0);
  await enter(p, false, !entryOnly);
  s = await state(p);
  assert.equal(s.audio.contextCount, 1); assert.equal(s.audio.cueCounts.startup, 1); assert.equal(total(s.audio.cueCounts), 1);
  assert.equal(s.audio.volume, volumeFromSettings);
  await p.locator('#audio-toggle').click(); await enable(p, true);
  const reenabled = await astate(p);
  assert.equal(reenabled.contextCount, 1);
  assert.equal(reenabled.cueCounts['sound-on'], 1);
  console.log('Passed S02');
  report.results.S02 = { settingsVolume: volumeFromSettings, resumedVolume: s.audio.volume, startupCues: s.audio.cueCounts.startup, totalEntryCues: total(s.audio.cueCounts), trustedEnterSoundOnCues: reenabled.cueCounts['sound-on'], audioContexts: reenabled.contextCount };
  if (entryOnly) {
    await p.context().close();
    return;
  }
  await p.locator('#viewport').focus();
  for (const key of ['2', '3', '4', '1']) await cueAction(p, () => p.keyboard.press(key), 'switch');
  await cueAction(p, () => p.keyboard.press('Shift+4'), 'target');
  await p.keyboard.up('Shift');
  assert.equal((await state(p)).targetId, 'earth');
  const beforeSame = total((await astate(p)).cueCounts);
  await p.keyboard.press('Shift+4'); await p.keyboard.up('Shift'); await step(p);
  assert.equal(total((await astate(p)).cueCounts), beforeSame);
  await openNativeBodies(p);
  if (await p.locator('#body-choice-intent').isVisible()) {
    assert.equal(await p.locator('#body-choice-intent input[value="observe"]').isChecked(), true);
    const beforeObserve = (await astate(p)).cueCounts.target;
    await chooseNativeBody(p, 'saturn');
    await p.locator('#body-travel-skip').click();
    await step(p, 1 / 60, 3);
    const observed = await state(p);
    assert.equal(observed.currentId, 'saturn');
    assert.equal(observed.targetId, 'earth');
    assert.equal(observed.audio.cueCounts.target, beforeObserve);
    await p.locator('#body-travel-return').click();
    await step(p);
    assert.equal((await state(p)).targetId, 'earth');
    report.results.observeSaturn = { navigationTarget:'earth', targetCue:false };
  }
  // Opening the menu has its own switch cue. Count just the assignment.
  await openNativeBodies(p, 'navigate');
  await cueAction(p, () => chooseNativeBody(p, 'saturn', 'navigate'), 'target');
  const saturnStart = await state(p);
  for (const key of ['1', '2', '3', '4', '1']) {
    const before = await state(p);
    await p.locator('#viewport').focus(); await p.keyboard.press(key);
    const immediate = await state(p);
    assert.equal(immediate.targetId, 'saturn'); assert.deepEqual(immediate.shipPosition, before.shipPosition);
    await step(p, .05, 3);
  }
  const saturnEnd = await state(p);
  assert.ok(saturnEnd.simOrbit > saturnStart.simOrbit); assert.ok(saturnEnd.simSpin > saturnStart.simSpin);
  report.results.saturn = { targetRetained: true, immediateTeleport: false, continuedOrbitAndSpin: true };
  await pause(100); // Allow the documented same-type 70ms cooldown after the camera sequence.
  const beforeRepeat = (await astate(p)).cueCounts.switch;
  await p.locator('#viewport').focus(); await p.keyboard.down('2'); await step(p); await pause(100); await p.keyboard.down('2'); await step(p); await p.keyboard.up('2');
  assert.equal((await astate(p)).cueCounts.switch - beforeRepeat, 1);
  console.log('Passed S04');
  report.results.S04 = 'Mode changes, Shift+4, list target change produce one cue; same target/mode and repeated key do not duplicate.';
  await p.locator('#viewport').focus(); await p.keyboard.press('1'); await step(p);
  await p.keyboard.down('ArrowUp'); await realtime(p, engineHoldSeconds);
  const engineHeld = (await astate(p)).engine;
  assert.equal(engineHeld.sources, 2); assert.equal(engineHeld.targetGain, 1);
  await p.keyboard.up('ArrowUp'); await step(p); await pause(80); await p.keyboard.down('ArrowUp'); await step(p);
  assert.equal((await astate(p)).engine.starts, engineHeld.starts);
  await p.keyboard.down('ArrowDown'); await step(p); assert.equal((await astate(p)).engine.targetGain, 0);
  await p.keyboard.up('ArrowUp'); await p.keyboard.up('ArrowDown'); await step(p); await pause(400);
  assert.equal((await astate(p)).engine.sources, 0);
  await p.keyboard.down('ArrowLeft'); await step(p); assert.equal((await astate(p)).engine.targetGain, .35);
  await p.keyboard.up('ArrowLeft'); await step(p); await pause(400);
  await p.keyboard.down('Space'); await step(p); assert.equal((await astate(p)).engine.targetGain, .7);
  await p.keyboard.up('Space'); await step(p); await pause(400);
  console.log('Passed S05');
  report.results.S05 = { heldSeconds: engineHoldSeconds, heldSources: engineHeld.sources, sameSetOnQuickRepress: true, opposingInputCancels: true, turnGain: .35, liftGain: .7 };
  await p.keyboard.down('ArrowUp'); await step(p); await p.locator('#navSettings').click(); await step(p);
  assert.equal((await astate(p)).engine.targetGain, 0);
  await p.keyboard.up('ArrowUp'); await p.locator('#close-panel').click();
  await p.locator('#viewport').focus(); await p.keyboard.down('ArrowUp'); await step(p); await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await step(p);
  assert.equal((await astate(p)).engine.targetGain, 0); await p.keyboard.up('ArrowUp');
  await p.locator('#viewport').focus(); await p.keyboard.down('ArrowUp'); await step(p); await p.keyboard.press('4'); await step(p);
  assert.equal((await astate(p)).engine.targetGain, 0); await p.keyboard.up('ArrowUp');
  console.log('Passed S06');
  report.results.S06 = 'Panel, blur, mode4 clear shared effective input and fade engine.';
  await p.locator('#navSettings').click();
  await p.locator('#sSpin').focus();
  await pause(100);
  const spinBefore = await p.locator('#sSpin').getAttribute('aria-pressed');
  const spinCues = (await astate(p)).cueCounts.switch;
  await p.keyboard.down('Enter'); await step(p); await pause(100); await p.keyboard.down('Enter'); await step(p); await p.keyboard.up('Enter');
  assert.notEqual(await p.locator('#sSpin').getAttribute('aria-pressed'), spinBefore);
  assert.equal((await astate(p)).cueCounts.switch - spinCues, 1);
  report.results.nativeButtonRepeat = 'Trusted held Enter toggles native focused button once.';
  await p.locator('#audio-volume').focus(); await p.keyboard.press('Home'); await step(p); await pause(60);
  assert.equal((await astate(p)).volume, 0); assert.equal((await astate(p)).active, false); assert.equal((await astate(p)).enabled, true);
  await p.locator('#close-panel').click();
  await p.locator('#audio-toggle').click(); await p.waitForFunction(() => window.__dbgState().audio.active);
  assert.equal((await astate(p)).volume, 30);
  await p.locator('#navSettings').click();
  await p.locator('#audio-volume').focus(); await p.keyboard.press('End'); await p.keyboard.press('ArrowLeft');
  assert.equal((await astate(p)).volume, 99);
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('movingSolarSystem.audio.v1'))), { enabled: true, volume: 99 });
  await p.locator('#close-panel').click();
  console.log('Passed S03');
  report.results.S03 = 'Volume0 preserves enabled intent; toggle restores30; 99% saved. Corrupt storage checked separately.';
  await chooseNativeBody(p, 'pluto', 'navigate'); await step(p); await p.locator('#navSettings').click();
  await cueAction(p, () => p.locator('#pluto-observe-charon').click(), 'observation');
  await cueAction(p, () => p.locator('#pluto-observe-pair').click(), 'pair');
  await cueAction(p, () => p.locator('#pluto-observe-heart').click(), 'observation');
  await cueAction(p, () => p.locator('#pluto-haze').click(), 'switch');
  await p.locator('#close-panel').click();
  console.log('Passed S09');
  report.results.S09 = 'Charon, pair, heart and haze actions emit one correct cue each.';
  await chooseNativeBody(p, 'sun', 'navigate'); await step(p); await p.locator('#navSettings').click();
  const demoCases = [];
  for (const type of ['flare', 'cme']) {
    await p.locator('#sSpd').focus(); await p.keyboard.press('Home');
    for (let i = 0; i < 10; i++) await p.keyboard.press('ArrowRight');
    assert.equal(await p.locator('#sSpd').inputValue(), '1');
    await p.locator('#solar-' + type).click(); await step(p, .05, 8);
    let d = await state(p);
    assert.equal(d.audio.solar.runId, d.solar.demo.runId); assert.equal(d.audio.solar.type, type);
    assert.ok(Math.abs(d.audio.solar.targetGain - d.solar.demo.intensity) < 1e-12);
    const runId = d.solar.demo.runId;
    await p.locator('#solar-' + type).click(); await step(p); await pause(80); await step(p);
    d = await state(p); assert.ok(d.solar.demo.runId > runId); assert.equal(d.audio.solar.runId, d.solar.demo.runId); assert.equal(d.audio.solar.sources, 2);
    const startedAt = d.solar.time;
    await p.locator('#sSpd').focus(); await p.keyboard.press('End'); await step(p, .05, 5);
    d = await state(p); assert.ok(Math.abs(d.solar.time - startedAt - 1) < 1e-9);
    assert.ok(Math.abs(d.audio.solar.targetGain - d.solar.demo.intensity) < 1e-12);
    await p.locator('#sPause').click(); await step(p); await pause(110); await step(p);
    d = await state(p); assert.equal(d.audio.solar.sources, 0);
    const heldTime = d.solar.time; await step(p, .05, 20); assert.equal((await state(p)).solar.time, heldTime);
    await p.locator('#sPause').click(); await step(p); assert.equal((await astate(p)).solar.sources, 2);
    await p.locator('#solar-stop').click(); await step(p); await pause(110); assert.equal((await astate(p)).solar.sources, 0);
    demoCases.push({ type, oneTimesClock: true, fourTimesClock: true, restartId: true, pauseAndStopCleanup: true });
  }
  console.log('Passed S10');
  report.results.S10 = demoCases;
  await p.locator('#solar-cme').click(); await step(p, .05, 3);
  await p.locator('#solar-animate').click(); await step(p); await pause(110); await step(p);
  let frozen = await state(p); assert.equal(frozen.audio.solar.sources, 0);
  await step(p, .05, 5); assert.equal((await state(p)).solar.time, frozen.solar.time);
  await p.locator('#solar-animate').click(); await step(p); assert.equal((await astate(p)).solar.sources, 2);
  await p.locator('#sSpd').focus(); await p.keyboard.press('Home'); await step(p); await pause(110);
  frozen = await state(p); await step(p, .05, 5); assert.equal((await state(p)).solar.time, frozen.solar.time); assert.equal((await astate(p)).solar.sources, 0);
  await p.keyboard.press('End'); await step(p); assert.equal((await astate(p)).solar.sources, 2);
  await p.locator('#solar-enabled').click(); await step(p); await pause(110); const hiddenDemo = await state(p);
  await step(p, .05, 3); assert.ok((await state(p)).solar.time > hiddenDemo.solar.time); assert.equal((await astate(p)).solar.sources, 0);
  await p.locator('#solar-enabled').click(); await step(p); assert.equal((await astate(p)).solar.sources, 2);
  const beforeAwayRun = (await state(p)).solar.demo.runId;
  await chooseNativeBody(p, 'moon', 'navigate'); await step(p); await pause(110); assert.equal((await astate(p)).solar.sources, 0);
  await chooseNativeBody(p, 'sun', 'navigate'); await step(p);
  assert.equal((await state(p)).solar.demo.runId, beforeAwayRun); assert.equal((await astate(p)).solar.sources, 2);
  await p.locator('#solar-stop').click(); await step(p); await pause(110);
  report.results.solarGates = 'Animateoff and timeScale0 pause model+fade; effectsdisable/selectedaway fade while modelcontinues; return reuses same live run.';
  await p.locator('#sPause').click(); await p.locator('#close-panel').click();
  await p.locator('#viewport').focus(); await p.keyboard.press('1'); await step(p); await p.keyboard.down('ArrowUp'); await step(p);
  assert.equal((await astate(p)).engine.targetGain, 1); await p.keyboard.up('ArrowUp'); await step(p);
  console.log('Passed S11');
  report.results.S11 = 'Solar sources follow paused model and 4x model time; available flight still drives engine during celestial pause.';
  await p.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await pause(40);
  assert.equal((await astate(p)).activeVoices, 0); assert.equal((await astate(p)).engine.sources, 0); assert.equal((await astate(p)).solar.sources, 0);
  const countsAtHide = total((await astate(p)).cueCounts);
  await p.evaluate(() => window.dispatchEvent(new Event('pageshow'))); await pause(80); await step(p);
  assert.equal(total((await astate(p)).cueCounts), countsAtHide);
  if (!(await astate(p)).active) await enable(p);
  await p.locator('#viewport').focus(); await p.keyboard.down('ArrowUp'); await step(p);
  const loss = await p.evaluate(() => {
    const extension = window.__renderer.getContext().getExtension('WEBGL_lose_context');
    if (!extension) return false;
    window.qaLossExtension = extension; extension.loseContext(); return true;
  });
  if (loss) {
    await pause(100); assert.equal((await astate(p)).engine.sources, 0);
    await p.evaluate(() => window.qaLossExtension.restoreContext()); await pause(400);
  }
  await p.keyboard.up('ArrowUp');
  console.log('Passed S12');
  report.results.S12 = { pageLifecyclePath: true, staleCuesReplayed: 0, actualWebGLLoss: loss };
  await p.evaluate(() => window.__seek(12));
  assert.equal((await astate(p)).activeVoices, 0); assert.equal((await astate(p)).engine.sources, 0);
  await p.close();

  for (const query of ['?capture', '?t=12']) {
    const c = await fresh({ storage: { enabled: true, volume: 100 }, capture: query });
    assert.equal((await astate(c)).contextCount, 0); assert.equal((await astate(c)).active, false); await c.close();
  }
  console.log('Passed S13');
  report.results.S13 = 'capture and t queries create zero contexts despite stored enabled; live seek clears residual sources.';
  const bad = await fresh({ storage: '{invalid' }); await enter(bad);
  assert.equal((await astate(bad)).enabled, false); assert.equal((await astate(bad)).volume, 30); await bad.close();

  }
  const offline = await browser.newPage(); await offline.goto(url + '/?capture');
  await offline.waitForFunction(() => window.__SCENE_READY__, { timeout: 90000 });
  console.log('Passed S14');
  report.results.S14 = await offline.evaluate(async () => {
    const { createSceneAudio } = await import('/src/scene-audio.js');
    async function render(volume, change = false) {
      const context = new OfflineAudioContext(1, 48000 * 2, 48000);
      const facade = new Proxy(context, { get(target, property) {
        if (property === 'state') return 'running';
        const value = Reflect.get(target, property, target);
        return typeof value === 'function' ? value.bind(target) : value;
      }, set(target, property, value) { return Reflect.set(target, property, value, target); } });
      const audio = createSceneAudio({ contextFactory: () => facade, loadSettings: () => ({ enabled: true, volume }) });
      await audio.unlockFromGesture();
      for (const cue of ['target', 'observation', 'pair']) audio.playCue(cue);
      audio.setThrust({ mode: 1, forward: 1, lift: 0, turn: 0 });
      audio.setSolarDemo({ runId: 1, type: 'flare', phase: 'peak', intensity: 1, progress: .2, audible: true });
      const suspended = context.suspend(1);
      const rendered = context.startRendering();
      await suspended;
      if (change) audio.setVolume(0);
      else { audio.setThrust({}); audio.setSolarDemo({ audible: false }); }
      await context.resume();
      const samples = (await rendered).getChannelData(0);
      let peak = 0, maxDelta = 0, energy = 0, latePeak = 0;
      for (let i = 0; i < samples.length; i++) {
        if (!Number.isFinite(samples[i])) throw new Error('Non-finite audio sample');
        peak = Math.max(peak, Math.abs(samples[i])); energy += samples[i] * samples[i];
        if (i) maxDelta = Math.max(maxDelta, Math.abs(samples[i] - samples[i - 1]));
        if (i > 1.4 * context.sampleRate) latePeak = Math.max(latePeak, Math.abs(samples[i]));
      }
      const diagnostics = audio.getState(); audio.dispose();
      return { volume, change, peak, maxDelta, rms: Math.sqrt(energy / samples.length), latePeak, maxVoices: diagnostics.maxVoices };
    }
    return [await render(100), await render(0), await render(100, true)];
  });
  for (const item of report.results.S14) { assert.ok(item.peak <= .85); assert.ok(item.maxDelta < .08); assert.equal(item.latePeak, 0); assert.ok(item.maxVoices <= 3); }
  assert.ok(report.results.S14[0].peak > .001); assert.equal(report.results.S14[1].peak, 0);
  await offline.close();

  const mobile = await fresh({ mobile: true }); await enter(mobile, true); await mobile.locator('#audio-toggle').tap();
  await mobile.waitForFunction(() => window.__dbgState().audio.active);
  const rect = await mobile.locator('#audio-toggle').boundingBox(); assert.ok(rect.width >= 44 && rect.height >= 44);
  assert.ok(rect.x >= 0 && rect.x + rect.width <= 390);
  const pad = await mobile.locator('#flight-pad').boundingBox();
  const client = await mobile.context().newCDPSession(mobile);
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pad.x + pad.width / 2, y: pad.y + pad.height * .18 }] });
  await step(mobile); assert.ok((await astate(mobile)).engine.targetGain > 0);
  await client.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); await step(mobile); assert.equal((await astate(mobile)).engine.targetGain, 0);
  await mobile.setViewportSize({ width: 844, height: 390 }); await step(mobile); assert.equal((await astate(mobile)).engine.targetGain, 0);
  console.log('Passed mobile');
  report.results.mobile = { emulated: true, toggleWidth: rect.width, toggleHeight: rect.height, trustedTouchCancel: true, rotationClear: true };
  await mobile.close();

  const perf = await fresh(); await enter(perf); await enable(perf); await perf.locator('#viewport').focus();
  for (let i = 0; i < 20; i++) {
    await perf.keyboard.press(String(i % 4 + 1)); await step(perf); await pause(75);
    await chooseNativeBody(perf, i % 2 ? 'moon' : 'saturn', 'navigate'); await step(perf); await pause(75); await perf.locator('#viewport').focus();
    const a = await astate(perf); assert.ok(a.activeVoices <= 3); assert.ok(a.engine.sources <= 2); assert.ok(a.solar.sources <= 2);
  }
  await perf.keyboard.press('1'); await step(perf); await perf.locator('#viewport').focus();
  const measurements = [];
  for (const enabled of [false, true]) {
    const measuredPage = await fresh(); await enter(measuredPage);
    if (enabled) await enable(measuredPage);
    await measuredPage.locator('#viewport').focus(); await measuredPage.keyboard.down('ArrowUp');
    const measured = await measuredPage.evaluate(seconds => new Promise(resolve => {
      const times = [], cpu = []; let previous = performance.now(); const until = previous + seconds * 1000;
      const timer = setInterval(() => {
        const now = performance.now(); times.push(now - previous); previous = now;
        const start = performance.now(); window.qaTime = now; window.qaActiveFrame(now); cpu.push(performance.now() - start);
        if (performance.now() >= until) {
          clearInterval(timer); times.sort((a, b) => a - b); cpu.sort((a, b) => a - b);
          resolve({ samples: times.length, frameP95: times[Math.floor(times.length * .95)], cpuP95: cpu[Math.floor(cpu.length * .95)], cpuMedian: cpu[Math.floor(cpu.length * .5)], audio: window.__dbgState().audio });
        }
      }, 16);
    }), 30);
    await measuredPage.keyboard.up('ArrowUp'); await step(measuredPage); await pause(400);
    assert.equal((await astate(measuredPage)).engine.sources, 0);
    measurements.push({ enabled, ...measured }); await measuredPage.close();
  }
  assert.equal((await astate(perf)).contextCount, 1); assert.ok((await astate(perf)).maxVoices <= 3);
  console.log('Passed S15');
  report.results.S15 = { cycles: 20, rendering: 'Deferred canvas rendering; shared flight/model/UI frame callback at nominal16ms, fresh identical moon scene and held input for each condition.', measurements };
  await perf.close();
}
try {
  await run();
  assert.deepEqual(report.errors, []);
} finally {
  await browser.close();
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
