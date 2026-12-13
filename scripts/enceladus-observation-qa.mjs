// Browser QA for scene registration and Enceladus's three observation modes.
// Example: QA_URL=http://127.0.0.1:4188 QA_BASELINE_URL=http://127.0.0.1:4187
//   PLAYWRIGHT_MODULE=/path/to/playwright CHROMIUM_EXECUTABLE=/path/to/chromium
//   node scripts/enceladus-observation-qa.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.QA_URL || 'http://127.0.0.1:4188';
const baseline = process.env.QA_BASELINE_URL;
const output = process.env.QA_OUTPUT_DIR || '/tmp/enceladus-qa';
const sections = (process.env.QA_SECTIONS || 'desktop,mobile,lifecycle,regression').split(',');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'],
});
await mkdir(output, { recursive: true });

const ui = {
  group: '[aria-controls="moons-saturn"]', moon: '#planet-list [data-id="enceladus"]',
  panel: '#enceladus-observation', exit: '#enceladus-exit', pause: '#enceladus-pause',
  demo: '#enceladus-demo', plume: '#enceladus-show-plume',
  ring: '#enceladus-show-e-ring', interior: '#enceladus-show-interior',
};
const report = { date: new Date().toISOString(), url, baseline, browser: await browser.version(),
  results: {}, failures: {}, errors: [],
  limitations: [
    'SwiftShader WebGL in headless Chromium; mobile viewport, DPR and touch are emulated.',
    'The browser supplies trusted interactions. A controlled callback clock drives the existing animation loop.',
    'Orbit positions and hidden-tab state are fixtures. Graphics loss uses WEBGL_lose_context.',
    'No physical GPU completion time, Safari, or physical touch device benchmark.',
  ] };
const state = page => page.evaluate(() => window.__dbgState());
const sectionState = async page => (await state(page)).enceladus;
function near(actual, target, tolerance = .001) {
  assert.ok(Math.abs(actual - target) <= tolerance, `${actual} not within ${tolerance} of ${target}`);
}
async function fresh(options = {}) {
  const { width = 1100, height = 740, dpr = 1, mobile = false, reduced = false,
    address = url, prepare, contextErrors = report.errors } = options;
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: dpr, hasTouch: mobile,
    isMobile: mobile, reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  const page = await context.newPage();
  page.on('pageerror', e => contextErrors.push({ type: 'pageerror', message: e.message }));
  page.on('console', m => { if (m.type() === 'error') contextErrors.push({ type: 'console', message: m.text() }); });
  await page.addInitScript(() => {
    let renderer;
    Object.defineProperty(window, '__renderer', {
      configurable: true,
      get: () => renderer,
      set(value) {
        renderer = value;
        value.setAnimationLoop = callback => { if (callback) window.qaFrame = callback; };
      },
    });
  });
  if (prepare) await prepare(page);
  try {
    await page.goto(address.replace(/\/$/, '') + '/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.locator('#introGo.show').waitFor({ timeout: 60000 });
    await tap(page, '#introGo');
    await page.waitForFunction(() => !document.querySelector('#intro') && typeof window.qaFrame === 'function',
      undefined, { timeout: 15000 });
    await page.evaluate(() => {
      window.qaTime = performance.now();
      window.qaNativeRender = window.__renderer.render;
      window.__renderer.render = (_scene, camera) => { window.qaCamera = camera; };
    });
    await page.waitForLoadState('networkidle', { timeout: 30000 });
    return { page, context };
  } catch (error) {
    await context.close(); throw error;
  }
}
async function tap(page, selector) {
  const locator = page.locator(selector);
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) {
    await locator.tap({ timeout: 6000 });
  } else {
    await locator.click({ timeout: 6000 });
  }
}
async function key(page, keyName) { await page.locator('#viewport').focus(); await page.keyboard.press(keyName); }
async function step(page, count = 1) {
  return page.evaluate(count => {
    for (let i = 0; i < count; i++) {
      window.qaTime += 1000 / 60;
      window.qaFrame(window.qaTime);
    }
    return window.__dbgState();
  }, count);
}
async function resetClock(page) {
  await page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'));
    window.qaTime = performance.now();
  });
}
async function render(page, screenshot) {
  const stats = await page.evaluate(() => {
    const renderer = window.__renderer, saved = renderer.render;
    renderer.render = window.qaNativeRender;
    try {
      const camera = window.qaCamera;
      if (!camera) throw new Error('No active camera produced by the app animation loop');
      camera.updateMatrixWorld();
      renderer.render(window.__scene, camera);
      const gl = renderer.getContext();
      return {
        calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
        memory: { ...renderer.info.memory }, programs: renderer.info.programs?.length,
        pixelRatio: renderer.getPixelRatio(), glError: gl.getError(), lost: gl.isContextLost(),
      };
    } finally { renderer.render = saved; }
  });
  assert.equal(stats.glError, 0);
  assert.equal(stats.lost, false);
  if (screenshot) await page.screenshot({ path: `${output}/${screenshot}.png`, animations: 'disabled', timeout: 25000 });
  return stats;
}
async function pauseWorld(page) {
  const control = page.locator('#pp');
  if (await control.getAttribute('aria-pressed') === 'false') return;
  if (!(await control.isVisible())) await tap(page, '#flight-tools-toggle');
  await tap(page, '#pp');
  if (await page.locator('#flight-tools-toggle').getAttribute('aria-expanded') === 'true') {
    await tap(page, '#flight-tools-toggle');
  }
  assert.equal(await control.getAttribute('aria-pressed'), 'false');
}
async function seek(page, time) {
  await page.evaluate(t => window.__seek(t), time);
  await step(page, 2);
}
async function chooseMoon(page) {
  if (!(await page.locator(ui.moon).isVisible())) await tap(page, ui.group);
  await tap(page, ui.moon);
  await step(page, 2);
  await page.waitForFunction(() => document.querySelector('#body-name')?.textContent === '엔셀라두스',
    undefined, { timeout: 3000 });
}
async function openDetails(page) {
  if (await page.locator('#details').getAttribute('aria-expanded') !== 'true') await tap(page, '#details');
  await page.locator('#panel.open').waitFor({ timeout: 5000 });
}
async function highlight(page, preset) {
  await openDetails(page);
  await tap(page, `[data-hl="${preset}"]`);
  await resetClock(page); await step(page, 70);
}
async function enter(page, mode = 'plume') {
  await highlight(page, `enceladus-${mode}`);
  assert.equal(await page.locator(ui.panel).getAttribute('data-mode'), mode);
  assert.equal((await sectionState(page)).mode, mode);
}
async function within(page, selector, count = 55) {
  await tap(page, selector);
  await resetClock(page); await step(page, count);
}
async function assertLayout(page) {
  const boxes = await page.locator(`${ui.panel} button:visible`).evaluateAll(elements => elements.map(el => {
    const rect = el.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return { label: el.textContent.trim(), x: rect.x, y: rect.y, w: rect.width, h: rect.height,
      visible: el === hit || el.contains(hit), window: [innerWidth, innerHeight] };
  }));
  assert.ok(boxes.length >= 2, 'The active observation has controls');
  for (const b of boxes) {
    assert.ok(b.w >= 43.9 && b.h >= 43.9, `Touchable area: ${JSON.stringify(b)}`);
    assert.ok(b.x >= -.1 && b.x + b.w <= b.window[0] + .1 && b.y >= -.1 && b.y + b.h <= b.window[1] + .1,
      `Viewport: ${JSON.stringify(b)}`);
    assert.ok(b.visible, `Unreachable: ${JSON.stringify(b)}`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  return boxes.map(({ label, w, h }) => ({ label, w, h }));
}
async function sceneSample(page) {
  return page.evaluate(() => {
    const scene = window.__scene;
    let body;
    scene.traverse(node => {
      if (node.userData.bodyId === 'enceladus' && node.geometry?.type === 'SphereGeometry') body = node;
    });
    if (!body) return null;
    body.updateWorldMatrix(true, true);
    const saturnFrame = body.parent.parent;
    saturnFrame.updateWorldMatrix(true, false);
    const center = body.getWorldPosition(body.position.clone());
    const saturn = saturnFrame.getWorldPosition(body.position.clone());
    const normal = body.position.clone().set(0, 1, 0).transformDirection(saturnFrame.matrixWorld);
    const facing = body.position.clone().set(-1, 0, 0).transformDirection(body.matrixWorld);
    const delta = center.clone().sub(saturn);
    const r = body.geometry.parameters.radius;
    return {
      distance: delta.length(), planeError: delta.dot(normal), saturnFacing: -facing.dot(delta.normalize()),
      radius: r, bodyVisible: body.visible, hasMap: Boolean(body.material.map),
      map: body.material.map?.image ? [body.material.map.image.width, body.material.map.image.height] : null,
      bodyMatrix: body.matrixWorld.toArray(), frameMatrix: saturnFrame.matrixWorld.toArray(),
      children: body.children.map(n => n.name).filter(Boolean),
      camera: window.qaCamera.position.toArray(),
    };
  });
}
function assertReturn(before, after) {
  assert.equal(after.targetId, before.targetId, 'Flight target returns');
  assert.equal(after.viewMode, before.viewMode, 'View mode returns');
  assert.deepEqual(after.shipPosition, before.shipPosition, 'Observation does not move the ship');
  assert.equal(after.wind.enabled, before.wind.enabled, 'Wind toggle returns');
  assert.equal(after.wind.paused, before.wind.paused, 'Wind pause returns');
}

function summary(value) {
  return {
    mode: value.mode, localTime: value.localTime, paused: value.paused,
    plume: value.plume && { pointCount: value.plume.pointCount, ribbonCount: value.plume.ribbonCount,
      drawCalls: value.plume.drawCalls, lod: value.plume.lod, projectedRadius: value.plume.projectedRadius },
    eRing: value.eRing, interior: value.interior, texture: value.texture,
  };
}
async function existingScenes(address, prefix) {
  const { page, context } = await fresh({ address });
  const captures = {};
  try {
    await pauseWorld(page); await seek(page, 12);
    captures.cockpit = { ...(await render(page, prefix + '-cockpit')), mode: (await state(page)).viewMode };
    for (const mode of ['2', '3', '4', '1']) {
      await key(page, mode); await step(page, 55);
      assert.equal((await state(page)).viewMode, Number(mode));
    }
    await tap(page, '#planet-list [data-id="saturn"]'); await step(page, 3);
    await highlight(page, 'saturn-ring-close');
    await page.waitForLoadState('networkidle');
    const saturn = await state(page);
    assert.equal(saturn.viewMode, 4); assert.equal(saturn.focused, 'saturn');
    assert.ok(saturn.saturnDetail.cameraLocal, 'Saturn close view still owns camera');
    captures.saturnClose = { ...(await render(page, prefix + '-saturn-close')), cameraLocal: saturn.saturnDetail.cameraLocal };
    if (await page.locator('#close-panel').isVisible()) await tap(page, '#close-panel');
    if (!(await page.locator('#planet-list [data-id="titan"]').isVisible())) await tap(page, ui.group);
    await tap(page, '#planet-list [data-id="titan"]'); await step(page, 55);
    assert.equal((await state(page)).targetId, 'titan');
    captures.titan = await render(page, prefix + '-titan');
    await key(page, '1'); await step(page, 5);
    await tap(page, '#planet-list [data-id="earth"]'); await step(page, 5);
    await tap(page, '#navSettings');
    await tap(page, '#earth-magnetosphere-open');
    await step(page, 55);
    assert.equal((await state(page)).magnetosphere.active, true);
    captures.earth = await render(page, prefix + '-earth');
    await key(page, '1'); await step(page, 10);
    assert.equal((await state(page)).magnetosphere.active, false);
    if (!(await page.locator('#wind-toggle').isVisible())) await tap(page, '#flight-tools-toggle');
    await tap(page, '#wind-toggle'); await step(page, 55);
    const wind = await state(page);
    assert.equal(wind.wind.enabled, true);
    assert.ok(wind.wind.pointCount > 0);
    captures.wind = { ...(await render(page, prefix + '-wind')), drawCalls: wind.wind.drawCalls, pointCount: wind.wind.pointCount };
    return captures;
  } finally { await context.close(); }
}
async function baselineCapture() {
  assert.ok(baseline, 'Set QA_BASELINE_URL to the unmodified app');
  report.results.baseline = await existingScenes(baseline, 'baseline');
}
async function regression() {
  report.results.regression = await existingScenes(url, 'candidate-legacy');
  if (!baseline) return;
  const old = await existingScenes(baseline, 'baseline');
  const current = report.results.regression;
  assert.deepEqual(current.saturnClose.cameraLocal.map(x => x.toFixed(5)), old.saturnClose.cameraLocal.map(x => x.toFixed(5)));
  assert.equal(current.wind.drawCalls, old.wind.drawCalls);
  report.results.baseline = old;
}

async function desktop() {
  const { page, context } = await fresh();
  try {
    await pauseWorld(page);
    assert.equal(await page.locator(ui.moon).count(), 1);
    assert.equal(await page.locator(ui.group).getAttribute('aria-label'), '토성의 위성 2개');
    await chooseMoon(page);
    assert.equal(await page.locator(ui.moon).getAttribute('aria-pressed'), 'true');
    assert.equal((await state(page)).targetId, 'enceladus');
    const trials = [];
    for (const t of [1, 3.4, 5.8, 8.2]) {
      await seek(page, t);
      const value = await sceneSample(page);
      near(value.radius, .015, 1e-8);
      near(value.distance, 1.515, 1e-8);
      near(value.planeError, 0, 1e-8);
      assert.ok(value.saturnFacing >= .999, 'Local −X face must point toward Saturn');
      const modelBody = (await state(page)).targets.find(b => b.id === 'enceladus');
      assert.equal(modelBody.parentId, 'saturn');
      assert.ok(modelBody.velocity.every(v => Math.abs(v) < 1e-8));
      trials.push({ time: t, planeError: value.planeError, saturnFacing: value.saturnFacing,
        centerDistance: value.distance });
    }
    await seek(page, 12);
    await page.waitForLoadState('networkidle');
    assert.equal((await sceneSample(page)).hasMap, true, 'Cassini-derived surface is ready');
    const before = await state(page);
    await enter(page);
    const first = await sectionState(page);
    assert.equal((await state(page)).viewMode, 4);
    const plumeFrame = await render(page, 'desktop-plume');
    assert.ok(first.plume.drawCalls > 0 && first.plume.drawCalls <= 2,
      JSON.stringify({ view: summary(first), scene: await sceneSample(page) }));
    assert.ok(first.plume.ribbonCount > 0);
    assert.ok(first.plume.pointCount > 0 && first.plume.pointCount <= 480);
    assert.ok((await sceneSample(page)).children.includes('enceladus-plume'));
    await assertLayout(page);
    await within(page, ui.pause, 2);
    const paused = await sectionState(page);
    assert.equal(paused.paused, true);
    await step(page, 60);
    near((await sectionState(page)).localTime, paused.localTime, 1e-8);
    await within(page, ui.pause, 1);
    const resumed = await sectionState(page);
    await step(page, 60);
    near((await sectionState(page)).localTime - resumed.localTime, 1);
    await within(page, ui.pause, 1);
    const beforeSwitch = (await sectionState(page)).localTime;
    await within(page, ui.ring);
    assert.equal((await sectionState(page)).mode, 'e-ring');
    assert.equal((await sceneSample(page)).bodyVisible, true);
    const ringFrame = await render(page, 'desktop-e-ring');
    await within(page, ui.demo, 180);
    const demoFrame = await render(page, 'desktop-e-ring-demo');
    const eRing = (await sectionState(page)).eRing;
    assert.ok(eRing.drawCalls > 0 && eRing.drawCalls <= 2);
    assert.ok(eRing.demoActive && eRing.returnCount > 0 && eRing.disperseCount > 0);
    assert.ok(eRing.innerRadius > 2.27 * .625 && eRing.outerRadius > eRing.centerRadius);
    near(eRing.centerRadius, 1.515, 1e-8);
    await within(page, ui.demo, 60);
    near((await sectionState(page)).eRing.elapsed, eRing.elapsed, 1e-8);
    await within(page, ui.plume);
    near((await sectionState(page)).localTime, beforeSwitch, 1e-8);
    await within(page, ui.interior);
    assert.equal((await sectionState(page)).mode, 'interior');
    assert.equal((await sceneSample(page)).bodyVisible, false);
    const inside = await sectionState(page);
    assert.ok(inside.interior.drawCalls > 0 && inside.interior.drawCalls <= 4);
    assert.match(await page.locator(ui.panel).innerText(), /학습용 모형/);
    const interiorFrame = await render(page, 'desktop-interior');
    await tap(page, ui.exit);
    assertReturn(before, await state(page));
    await resetClock(page); await step(page, 2);
    assert.equal((await sectionState(page)).mode, 'off');
    assert.equal((await sceneSample(page)).bodyVisible, true);
    const restoredMap = (await sceneSample(page)).map;
    await enter(page, 'interior');
    await key(page, '3'); await resetClock(page); await step(page, 55);
    assert.equal((await sectionState(page)).mode, 'off');
    assert.equal((await state(page)).viewMode, 3);
    await enter(page, 'e-ring');
    await tap(page, '#planet-list [data-id="saturn"]'); await resetClock(page); await step(page, 55);
    assert.equal((await sectionState(page)).mode, 'off');
    assert.equal((await state(page)).targetId, 'saturn');
    await chooseMoon(page);
    await enter(page);
    if ((await sectionState(page)).paused) await within(page, ui.pause, 1);
    const clocks = [];
    for (const speed of ['Home', 'End']) {
      await page.locator('#spd').focus(); await page.keyboard.press(speed);
      if (await page.locator('#pp').getAttribute('aria-pressed') === 'false') await tap(page, '#pp');
      const snap = await state(page); const advanced = await step(page, 60);
      near(advanced.enceladus.localTime - snap.enceladus.localTime, 1);
      near(advanced.simOrbit - snap.simOrbit, speed === 'Home' ? 0 : 4);
      clocks.push({ speed: speed === 'Home' ? 0 : 4, systemDelta: advanced.simOrbit - snap.simOrbit,
        localDelta: advanced.enceladus.localTime - snap.enceladus.localTime });
    }
    await pauseWorld(page);
    await tap(page, ui.exit);
    report.results.desktop = { clocks, orbit: trials, initial: summary(first), resumed: resumed.localTime,
      restoredMap, ring: eRing, interior: inside.interior, plumeFrame, ringFrame, demoFrame, interiorFrame,
      returnsPreserved: true, directViewAndBodySelection: true };
  } finally { await context.close(); }
}

async function mobile() {
  const samples = [];
  for (const [width, height, dpr, reduced] of [[320, 568, 1, false], [390, 844, 2, false],
    [390, 844, 3, true], [844, 390, 2, false]]) {
    const { page, context } = await fresh({ width, height, dpr, mobile: true, reduced });
    try {
      await pauseWorld(page); await chooseMoon(page); await enter(page);
      const prefix = `mobile-${width}-${height}-${dpr}`;
      const plume = await sectionState(page);
      await render(page, prefix + '-plume');
      assert.ok(plume.plume.ribbonCount > 0 && plume.plume.pointCount <= 200,
        JSON.stringify({ view: summary(plume), scene: await sceneSample(page) }));
      if (reduced) {
        assert.equal(plume.paused, true);
        await step(page, 60);
        near((await sectionState(page)).localTime, plume.localTime, 1e-8);
        await within(page, ui.pause, 60);
        assert.ok((await sectionState(page)).localTime > plume.localTime);
        assert.ok((await sectionState(page)).plume.pointCount <= 80);
      }
      const plumeButtons = await assertLayout(page);
      await within(page, ui.ring);
      const ringButtons = await assertLayout(page);
      await render(page, prefix + '-e-ring');
      await within(page, ui.interior);
      const interiorButtons = await assertLayout(page);
      await render(page, prefix + '-interior');
      if (width === 390 && dpr === 2) {
        await page.setViewportSize({ width: 844, height: 390 }); await step(page, 25);
        await assertLayout(page); await render(page, prefix + '-resized');
      }
      await within(page, ui.exit);
      assert.equal((await sectionState(page)).mode, 'off');
      assert.equal((await state(page)).viewMode, 1);
      samples.push({ width, height, dpr, reduced, pointCount: plume.plume.pointCount,
        controls: [plumeButtons, ringButtons, interiorButtons] });
    } finally { await context.close(); }
  }
  report.results.mobile = samples;
}

async function lifecycle() {
  const { page, context } = await fresh();
  try {
    await pauseWorld(page); await chooseMoon(page);
    async function cycle() {
      await enter(page); await render(page);
      await within(page, ui.ring); await within(page, ui.demo, 180); await render(page);
      await within(page, ui.interior); await render(page);
      await within(page, ui.exit); return render(page);
    }
    for (let i = 0; i < 3; i++) await cycle();
    const memoryBefore = await render(page);
    for (let i = 0; i < 20; i++) await cycle();
    const memoryAfter = await render(page);
    assert.deepEqual(memoryAfter.memory, memoryBefore.memory);
    assert.equal(memoryAfter.programs, memoryBefore.programs);
    await enter(page);
    const start = await sectionState(page);
    await page.evaluate(() => {
      window.qaHidden = Object.getOwnPropertyDescriptor(document, 'hidden');
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await step(page, 120);
    near((await sectionState(page)).localTime, start.localTime, 1e-8);
    await page.evaluate(() => {
      if (window.qaHidden) Object.defineProperty(document, 'hidden', window.qaHidden);
      else delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
      const renderer = window.__renderer;
      window.qaLost = 0; window.qaRestored = 0;
      renderer.domElement.addEventListener('webglcontextlost', () => window.qaLost++);
      renderer.domElement.addEventListener('webglcontextrestored', () => window.qaRestored++);
      window.qaLoss = renderer.getContext().getExtension('WEBGL_lose_context');
      if (!window.qaLoss) throw new Error('WEBGL_lose_context fixture unavailable');
      window.qaLoss.loseContext();
    });
    await page.waitForFunction(() => window.qaLost === 1, undefined, { timeout: 10000 });
    await step(page, 120);
    near((await sectionState(page)).localTime, start.localTime, 1e-8);
    await page.waitForTimeout(250);
    await page.evaluate(() => window.qaLoss.restoreContext());
    await page.waitForFunction(() => window.qaRestored === 1, undefined, { timeout: 15000 });
    await resetClock(page); await step(page, 1);
    near((await sectionState(page)).localTime - start.localTime, 1 / 60, .002);
    const after = await render(page, 'context-restored');
    await page.keyboard.press('Escape'); await step(page, 55);
    assert.equal((await sectionState(page)).mode, 'off');
    report.results.lifecycle = { warmup: 3, cycles: 20, memoryBefore, memoryAfter,
      restored: after, continuousLocalClock: true, escaped: true };
  } finally { await context.close(); }
}

async function textureFailure() {
  const variants = [
    ['standard', /\/assets\/(system\/tex\/enceladus|tiers\/enceladus\.(512|256)\.[a-f0-9]{16})\.webp$/, null],
    ['detail', '**/assets/enceladus/2k_enceladus.webp', [512, 256]],
  ];
  const results = [];
  for (const [failingTier, routePattern, expectedFallback] of variants) {
    const errors = [];
    let requests = 0;
    const { page, context } = await fresh({ contextErrors: errors, prepare: async page => {
      await page.route(routePattern, async route => {
        requests++;
        if (requests <= (failingTier === 'standard' ? 3 : 1)) await route.abort('failed');
        else await route.continue();
      });
    } });
    try {
      await pauseWorld(page); await chooseMoon(page);
      await page.waitForFunction(tier => window.__dbgState().enceladus?.texture?.error === tier,
        failingTier, { timeout: 6000 });
      assert.deepEqual((await sceneSample(page)).map, expectedFallback);
      await openDetails(page);
      await tap(page, '#enceladus-texture-retry');
      await page.waitForFunction(() => {
        const texture = window.__dbgState().enceladus?.texture;
        return texture?.standard && texture?.detail && !texture.error && !texture.pending;
      }, undefined, { timeout: 6000 });
      assert.deepEqual((await sceneSample(page)).map, [2048, 1024]);
      assert.equal(requests, failingTier === 'standard' ? 4 : 2);
      await render(page, 'surface-' + failingTier + '-retry');
      assert.ok(errors.every(e => e.type === 'console' && /ERR_FAILED|Failed to load resource/.test(e.message)),
        JSON.stringify(errors));
      results.push({ failingTier, expectedFallback, requests, reportedErrors: errors.length, retryRestored: true });
    } finally { await context.close(); }
  }
  report.results.textures = results;
}

async function encode(dir, path) {
  await new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '10',
      '-i', dir + '/%03d.png', '-c:v', 'libx264', '-threads', '2',
      '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path]);
    let errors = '';
    child.stderr.on('data', chunk => { errors += chunk; });
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve() : reject(new Error(errors)));
  });
}
async function videos() {
  const { page, context } = await fresh({ width: 800, height: 540 });
  try {
    await pauseWorld(page); await seek(page, 12); await chooseMoon(page); await enter(page);
    const clips = [];
    for (const [name, seconds] of [['south-pole-plume', 10], ['e-ring-paths', 8]]) {
      if (name === 'e-ring-paths') {
        await within(page, ui.ring); await tap(page, ui.demo);
      }
      const dir = `${output}/${name}-frames`;
      await mkdir(dir, { recursive: true });
      const first = await sectionState(page);
      for (let i = 0; i < seconds * 10; i++) {
        await step(page, 6); await render(page);
        await page.screenshot({ path: `${dir}/${String(i).padStart(3, '0')}.png`, animations: 'disabled' });
      }
      const final = await sectionState(page);
      const path = `${output}/${name}.mp4`;
      await encode(dir, path);
      await rm(dir, { recursive: true, force: true });
      clips.push({ name, duration: seconds, frames: seconds * 10, path,
        clocks: [first.localTime, final.localTime] });
    }
    report.results.video = { clips, description: 'Controlled 60 Hz scene, captured at 10 fps' };
  } finally { await context.close(); }
}

async function depth() {
  const { page, context } = await fresh({ width: 720, height: 520 });
  try {
    await pauseWorld(page); await seek(page, 12);
    await chooseMoon(page); await enter(page);
    async function checkOcclusion(bodyId, effectName, polar, cameraDistance) {
      const sample = await page.evaluate(({ bodyId, effectName, polar, cameraDistance }) => {
        const { __renderer: renderer, __scene: scene, qaCamera } = window;
        const nativeRender = window.qaNativeRender;
        let body;
        scene.traverse(n => {
          if (n.userData.bodyId === bodyId && n.geometry?.type === 'SphereGeometry' && n.material.map) body = n;
        });
        const effect = scene.getObjectByName(effectName);
        if (!body || !effect) throw new Error('Missing occluder or effect in displayed scene');
        const camera = qaCamera.clone();
        camera.clearViewOffset();
        camera.fov = 50;
        camera.updateProjectionMatrix();
        const center = body.getWorldPosition(body.position.clone());
        const direction = body.position.clone().fromArray(polar).normalize()
          .transformDirection(bodyId === 'saturn' ? effect.parent.matrixWorld : body.matrixWorld);
        camera.position.copy(center).addScaledVector(direction, cameraDistance);
        camera.lookAt(center);
        camera.updateMatrixWorld();
        const changes = [];
        scene.traverse(n => {
          if (n === body || !n.isMesh && !n.isPoints && !n.isLine && !n.isSprite) return;
          let ancestor = n;
          while (ancestor && ancestor !== effect) ancestor = ancestor.parent;
          if (ancestor === effect) return;
          changes.push([n, n.visible]);
          n.visible = false;
        });
        const material = body.material;
        const diagnostic = material.clone();
        diagnostic.emissive.setHex(0x445c81);
        diagnostic.emissiveIntensity = 1;
        diagnostic.map = null;
        const gl = renderer.getContext();
        const pixels = gl.drawingBufferWidth * gl.drawingBufferHeight;
        const original = [effect.visible, body.visible, scene.background, body.material];
        function capture(withBody, withEffect) {
          diagnostic.visible = withBody;
          diagnostic.needsUpdate = true;
          effect.visible = withEffect;
          nativeRender.call(renderer, scene, camera);
          const bytes = new Uint8Array(pixels * 4);
          gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
          return bytes;
        }
        try {
          body.visible = true;
          body.material = diagnostic;
          scene.background = null;
          const none = capture(false, false);
          const shell = capture(true, false);
          const flow = capture(false, true);
          const combined = capture(true, true);
          const delta = (a, b, i) => Math.max(Math.abs(a[i] - b[i]),
            Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
          let maskedEffectPixels = 0, hiddenEffectPixels = 0, unmaskedEffectPixels = 0;
          for (let i = 0; i < none.length; i += 4) {
            if (delta(flow, none, i) < 2) continue;
            if (delta(shell, none, i) < 20) { unmaskedEffectPixels++; continue; }
            maskedEffectPixels++;
            if (delta(combined, shell, i) === 0) hiddenEffectPixels++;
          }
          // Render again near enough to exercise triangle/point near clipping.
          camera.position.copy(center).addScaledVector(direction, body.geometry.parameters.radius + camera.near * 2);
          camera.lookAt(center);
          camera.updateMatrixWorld();
          nativeRender.call(renderer, scene, camera);
          return { maskedEffectPixels, hiddenEffectPixels, unmaskedEffectPixels, glError: gl.getError(),
            testedNear: camera.near };
        } finally {
          [effect.visible, body.visible, scene.background, body.material] = original;
          for (const [node, visible] of changes) node.visible = visible;
          diagnostic.dispose();
        }
      }, { bodyId, effectName, polar, cameraDistance });
      assert.equal(sample.glError, 0);
      assert.ok(sample.maskedEffectPixels > 0 && sample.hiddenEffectPixels > 0,
        'Opaque depth must hide actual effects: ' + JSON.stringify(sample));
      return sample;
    }
    const plume = await checkOcclusion('enceladus', 'enceladus-plume', [0, 1, 0], .075);
    await within(page, ui.ring);
    const ring = await checkOcclusion('saturn', 'enceladus-e-ring', [.3, .14, 1], 4);
    report.results.depth = { plume, ring, description: 'Same renderer, real effect meshes with isolated opaque planet geometry' };
  } finally { await context.close(); }
}

async function performanceCheck() {
  const { page, context } = await fresh({ width: 960, height: 600 });
  try {
    await pauseWorld(page); await seek(page, 12); await chooseMoon(page); await enter(page);
    await within(page, ui.pause, 1);
    const results = [];
    const modes = [
      ['plume', 'enceladus-plume', null, 2],
      ['e-ring', 'enceladus-e-ring', ui.ring, 2],
      ['interior', 'enceladus-interior', ui.interior, 4],
    ];
    for (const [mode, name, selector, limit] of modes) {
      if (selector) await within(page, selector);
      await render(page);
      const sample = await page.evaluate(async name => {
        const group = window.__scene.getObjectByName(name);
        const renderer = window.__renderer;
        const camera = window.qaCamera;
        const sourceVisibility = group.visible;
        const frames = 120;
        function sampleFrame() {
          const began = performance.now();
          window.qaNativeRender.call(renderer, window.__scene, camera);
          return performance.now() - began;
        }
        try {
          const blocks = [];
          for (const active of [false, true, true, false]) {
            group.visible = active;
            for (let frame = 0; frame < 30; frame++) sampleFrame();
            const durations = [];
            for (let frame = 0; frame < frames; frame++) {
              durations.push(sampleFrame());
              // Let Chromium drain submitted work without timing a GPU synchronization.
              if (frame % 10 === 9) await new Promise(resolve => setTimeout(resolve, 0));
            }
            durations.sort((left, right) => left - right);
            blocks.push({ active, frames, p95Ms: durations[Math.ceil(.95 * durations.length) - 1],
              calls: renderer.info.render.calls });
          }
          return { blocks, glError: renderer.getContext().getError() };
        } finally { group.visible = sourceVisibility; }
      }, name);
      assert.equal(sample.glError, 0);
      const [before, active1, active2, after] = sample.blocks;
      const calls = Math.max(active1.calls, active2.calls) - Math.min(before.calls, after.calls);
      assert.ok(calls > 0 && calls <= limit, JSON.stringify(sample.blocks));
      const p95DeltaMs = Math.max(active1.p95Ms - before.p95Ms, active2.p95Ms - after.p95Ms);
      results.push({ mode, addedCalls: calls, p95DeltaMs, withinTarget: p95DeltaMs <= 2, ...sample });
    }
    report.results.performance = { results, description: 'Fixed-camera CPU draw submission only. Geometry updates and GPU completion are excluded. Each ABBA block uses 30 warmups then 120 samples.' };
  } finally { await context.close(); }
}

async function interceptSource(page, path, transform) {
  await page.route(path, async route => {
    const response = await route.fetch();
    const source = await response.text();
    const body = transform(source);
    if (source === body) throw new Error('QA source fixture did not match the current development module');
    await route.fulfill({ response, body });
  });
}

async function recovery() {
  const { page, context } = await fresh({ prepare: async page => {
    await page.addInitScript(() => { window.qaPlumeFailures = 0; });
    await interceptSource(page, /\/src\/enceladus-plume\.js(?:\?|$)/, source => {
      const entry = 'export function createEnceladusPlume({ body, radius }) {';
      return source.replace(entry, entry + '\n  if (!window.qaPlumeFailures++) throw new Error("QA plume constructor failure");');
    });
  } });
  try {
    await pauseWorld(page); await chooseMoon(page); await openDetails(page);
    const before = await state(page);
    await tap(page, '[data-hl="enceladus-plume"]');
    assert.equal(await page.evaluate(() => window.qaPlumeFailures), 1);
    assert.equal((await sectionState(page)).mode, 'off');
    assertReturn(before, await state(page));
    assert.match(await page.locator('#load-status').innerText(), /다시 열어/);
    await enter(page);
    assert.equal(await page.evaluate(() => window.qaPlumeFailures), 2);
    assert.ok((await sectionState(page)).plume.drawCalls > 0);
    await render(page, 'constructor-recovered');
    report.results.recovery = { constructorFailures: 1, retries: 1, stateRestored: true, glError: 0 };
  } finally { await context.close(); }
}

async function framePerformance() {
  const results = [];
  for (const [width, height, mobile] of [[960, 600, false], [390, 844, true]]) {
    const { page, context } = await fresh({ width, height, mobile, prepare: async page => {
      await interceptSource(page, /\/src\/app\.js(?:\?|$)/, source => source
        .replace('function updateEnceladusObservation(view, dt = 0) {',
          'function updateEnceladusObservation(view, dt = 0) { if (window.qaWithoutEnceladus) return;'));
      await interceptSource(page, /\/src\/enceladus-observation\.js(?:\?|$)/, source => source
        .replace("function update(camera, settings) {",
          'function update(camera, settings) { if (Number.isFinite(window.qaEffectTime)) localTime = demoTime = window.qaEffectTime;'));
    } });
    try {
      await pauseWorld(page); await seek(page, 12); await chooseMoon(page); await enter(page);
      const modes = [
        ['plume', 'enceladus-plume', null, 2], ['e-ring', 'enceladus-e-ring', ui.ring, 2],
        ['interior', 'enceladus-interior', ui.interior, 4],
      ];
      for (const [mode, name, selector, limit] of modes) {
        if (selector) await within(page, selector);
        if (mode === 'e-ring') await within(page, ui.demo, 120);
        await render(page);
        const sample = await page.evaluate(async name => {
          const renderer = window.__renderer, originalRender = renderer.render;
          const effect = window.__scene.getObjectByName(name);
          const originalVisibility = effect.visible;
          renderer.render = window.qaNativeRender;
          try {
            const blocks = [];
            for (const enabled of [false, true, true, false]) {
              window.qaWithoutEnceladus = !enabled;
              effect.visible = enabled;
              const times = [];
              for (let i = -30; i < 120; i++) {
                window.qaEffectTime = 2 + i / 60;
                const started = performance.now();
                window.__render();
                const elapsed = performance.now() - started;
                if (i >= 0) times.push(elapsed);
                if (i % 10 === 9) await new Promise(resolve => setTimeout(resolve, 0));
              }
              times.sort((left, right) => left - right);
              blocks.push({ enabled, frames: times.length, p95Ms: times[Math.ceil(.95 * times.length) - 1],
                calls: renderer.info.render.calls, glError: renderer.getContext().getError() });
            }
            return blocks;
          } finally {
            delete window.qaEffectTime; delete window.qaWithoutEnceladus;
            effect.visible = originalVisibility;
            renderer.render = originalRender;
          }
        }, name);
        const [baseline1, active1, active2, baseline2] = sample;
        const addedCalls = Math.max(active1.calls - baseline1.calls, active2.calls - baseline2.calls);
        assert.ok(addedCalls > 0 && addedCalls <= limit, JSON.stringify(sample));
        assert.ok(sample.every(block => block.glError === 0));
        const p95DeltaMs = Math.max(active1.p95Ms - baseline1.p95Ms, active2.p95Ms - baseline2.p95Ms);
        assert.ok(p95DeltaMs <= 2, JSON.stringify({ mode, mobile, p95DeltaMs, sample }));
        results.push({ mode, viewport: [width, height], mobile, p95DeltaMs, addedCalls, blocks: sample });
      }
    } finally { await context.close(); }
  }
  report.results.framePerformance = { results,
    description: 'Two Vite source-only QA guards replay identical effect times and suppress only the selected effect in OFF. CPU __render includes scene/effect updates and native WebGL submission, with fixed camera and time; GPU completion excluded. 30 warmups plus 120 measured frames per ABBA block.' };
}

const checks = { baseline: baselineCapture, desktop, mobile, lifecycle, regression, textures: textureFailure, depth, performance: performanceCheck, video: videos, recovery,
  'frame-performance': framePerformance };
try {
  for (const section of sections) {
    if (!checks[section]) throw new Error(`Unknown section ${section}`);
    console.log(`Starting ${section}`);
    try { await checks[section](); console.log(`Passed ${section}`); }
    catch (error) {
      report.failures[section] = error.stack || String(error);
      console.error(report.failures[section]);
    } finally {
      await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2) + '\n');
    }
  }
  assert.deepEqual(report.failures, {});
  assert.deepEqual(report.errors, []);
} finally {
  await browser.close();
}
