// Prior observation features and sound remain usable with the scan enabled.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output = process.env.QA_OUTPUT_DIR || '/tmp/wind-regression-qa';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'],
});
const report = { date: new Date().toISOString(), browser: await browser.version(), results: {}, errors: [],
  limitations: ['Chromium SwiftShader, desktop viewport1440×900 DPR1.',
    'Trusted input starts exploration, scan, solar demos and audio. Existing debug presets select the observation fixtures.',
    'The application callbacks are controlled at60Hz; screenshots use its native WebGL renderer.'] };
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.on('pageerror', error => report.errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') report.errors.push(message.text()); });
await page.addInitScript(() => {
  let renderer;
  Object.defineProperty(window, '__renderer', { configurable: true, get: () => renderer, set(value) {
    renderer = value;
    value.setAnimationLoop = callback => { if (callback) window.qaFrame = callback; };
  } });
});
const state = () => page.evaluate(() => window.__dbgState());
const step = count => page.evaluate(count => {
  for (let frame = 0; frame < count; frame++) {
    window.qaTime = Math.max(window.qaTime, performance.now()) + 1000 / 60;
    window.qaFrame(window.qaTime);
  }
  return window.__dbgState();
}, count);
const render = async filename => {
  await page.evaluate(() => {
    const deferred = window.__renderer.render;
    window.__renderer.render = window.qaNativeRender;
    window.__render();
    window.__renderer.render = deferred;
  });
  if (filename) await page.screenshot({ path: output + '/' + filename });
};
const key = async value => { await page.locator('#viewport').focus(); await page.keyboard.press(value); };
const assertScan = value => { assert.equal(value.wind.enabled, true); assert.equal(value.wind.error, null); };

try {
  await page.goto(process.env.QA_URL || 'http://127.0.0.1:4783');
  await page.locator('#introGo.show').waitFor({ timeout: 90000 });
  await page.locator('#introGo').click();
  await page.waitForFunction(() => !document.querySelector('#intro'));
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => {
    window.qaNativeRender = window.__renderer.render;
    window.__renderer.render = () => {};
    window.qaTime = performance.now();
  });
  await page.locator('#wind-toggle').click();
  await step(30);
  await page.locator('#audio-toggle').click();
  await page.waitForFunction(() => window.__dbgState().audio.active);
  await page.locator('#planet-list [data-id="sun"]').click();
  await page.locator('#navSettings').click();
  await page.locator('#solar-observe-prominence').click();
  await step(70);
  const prominence = await state();
  assertScan(prominence);
  assert.equal(prominence.targetId, 'sun');
  assert.equal(prominence.viewMode, 4);
  const demos = [];
  for (const type of ['flare', 'cme']) {
    await page.locator('#solar-' + type).click();
    await step(8);
    await page.waitForTimeout(80);
    const running = await step(1);
    assertScan(running);
    assert.equal(running.targetId, 'sun');
    assert.equal(running.solar.demo.type, type);
    assert.equal(running.audio.active, true);
    assert.equal(running.audio.solar.sources, 2);
    assert.equal(running.audio.solar.runId, running.solar.demo.runId);
    await render('scan-on-' + type + '.png');
    demos.push({ type, runId: running.solar.demo.runId, solarSources: running.audio.solar.sources,
      scanEnabled: running.wind.enabled, scanTime: running.wind.scanTime });
  }
  await page.locator('#close-panel').click();
  await page.waitForFunction(() => document.getElementById('panel').hidden);
  await key('1');
  const combined = await step(12);
  assertScan(combined);
  assert.equal(combined.targetId, 'sun');
  assert.equal(combined.wind.mode, 'flight');
  assert.ok(combined.wind.pointCount > 0);
  assert.equal(combined.audio.solar.sources, 2);
  report.results.solarAndAudio = { demos, concurrentCockpit: { target: combined.targetId,
    scanMode: combined.wind.mode, particles: combined.wind.pointCount, solarSources: combined.audio.solar.sources } };
  await page.locator('#navSettings').click();
  await page.locator('#solar-stop').click();
  await step(1);
  await page.waitForTimeout(150);
  const stopped = await step(1);
  assert.equal(stopped.audio.solar.sources, 0);
  await page.locator('#close-panel').click();
  await page.waitForFunction(() => document.getElementById('panel').hidden);
  await page.locator('#details').click();
  await page.locator('#close-panel').click();
  await page.waitForFunction(() => document.getElementById('panel').hidden);
  await page.locator('#wind-pause').click();
  const paused = await state();
  await step(12);
  assert.equal((await state()).wind.scanTime, paused.wind.scanTime);
  await page.locator('#wind-pause').click();
  const resumed = await step(12);
  assert.ok(resumed.wind.scanTime > paused.wind.scanTime);
  assert.equal(await page.locator('#wind-toggle').getAttribute('aria-pressed'), 'true');
  report.results.controlsAfterInfo = { pausedAndResumed: true, scanTogglePressed: true,
    audioSolarStopped: true };

  const presets = [];
  for (const [view, target] of [['moon', 'moon'], ['saturnClose', 'saturn'], ['neptuneRings', 'neptune'],
    ['heart', 'pluto'], ['pair', 'pluto']]) {
    await page.evaluate(view => window.__views[view](), view);
    const selected = await step(70);
    await page.waitForLoadState('networkidle');
    await render();
    const drawn = await state();
    assertScan(drawn);
    assert.equal(drawn.targetId, target);
    assert.equal(drawn.focused, target);
    assert.equal(drawn.viewMode, 4);
    assert.ok(drawn.viewPosition.every(Number.isFinite));
    if (view === 'saturnClose') assert.ok(drawn.saturnDetail.detail > 0);
    if (view === 'neptuneRings') {
      assert.equal(drawn.neptune.preset, 'neptune-rings');
      assert.equal(drawn.neptune.visible, true);
    }
    if (view === 'pair') assert.equal(drawn.pluto.pair, true);
    presets.push({ view, target: drawn.targetId, mode: drawn.viewMode, scanEnabled: drawn.wind.enabled,
      scanTime: selected.wind.scanTime, calls: drawn.calls });
  }
  report.results.observationPresets = presets;
  await key('1');
  const returned = await step(24);
  assertScan(returned);
  assert.equal(returned.targetId, 'pluto');
  assert.equal(returned.wind.mode, 'flight');
  await page.keyboard.down('ArrowUp');
  const thrust = await step(3);
  await page.keyboard.up('ArrowUp');
  assert.equal(thrust.audio.engine.targetGain, 1);
  await step(4);
  await page.locator('#audio-toggle').click();
  await page.waitForFunction(() => !window.__dbgState().audio.active);
  const final = await state();
  assertScan(final);
  assert.equal(final.targetId, 'pluto');
  report.results.returnToFlight = { target: final.targetId, scanMode: final.wind.mode,
    engineDrivenByTrustedInput: true, audioToggledOff: true };
  assert.deepEqual(report.errors, []);
  report.passed = true;
} catch (error) {
  report.passed = false;
  report.failure = { message: error.message, stack: error.stack };
  process.exitCode = 1;
} finally {
  await writeFile(output + '/report.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
}
