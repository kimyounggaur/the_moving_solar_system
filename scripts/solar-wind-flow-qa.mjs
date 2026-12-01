// Targeted browser checks for filled arrows, seeded trails and Earth observation.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.QA_URL || 'http://127.0.0.1:4803';
const baseline = process.env.QA_BASELINE_URL;
const output = process.env.QA_OUTPUT_DIR || '/tmp/wind-flow-qa';
const sections = new Set((process.env.QA_SECTIONS || 'desktop,mobile,lifecycle,clock,off').split(','));
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--use-gl=angle',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'] });
const report = { date: new Date().toISOString(), browser: await browser.version(), base, baseline,
  results: {}, errors: [], failures: {}, limitations: [
    'Chromium SwiftShader; mobile sizes and DPR are emulated. No physical GPU/Safari measurements.',
    'Normal exploration and mode changes use trusted UI. Existing frame callbacks run under a controlled 60Hz clock.',
    'World seeking and diagnostic geometry are explicit fixtures. Screenshots use the native WebGL renderer.',
    'Hidden-tab checks control document.hidden and visibility events. Context loss uses the actual WebGL extension.',
  ] };
const state = page => page.evaluate(() => window.__dbgState());
const near = (a, b, tolerance = 1e-6) => assert.ok(Math.abs(a - b) <= tolerance, `${a} differs from ${b}`);
async function fresh({ width = 1440, height = 900, dpr = 1, mobile = false, capture = false,
  reduced = false, address = base, fault = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr,
    hasTouch: mobile, isMobile: mobile, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await context.newPage();
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') report.errors.push(message.text()); });
  if (fault) await page.route(/\/src\/earth-magnetosphere-visuals\.js(?:\?|$)/, async route => {
    const response = await route.fetch();
    const source = await response.text();
    const declaration = 'export function createEarthMagnetosphereVisuals({ scene } = {}) {';
    assert.ok(source.includes(declaration), 'Fault fixture must match the actual constructor');
    await route.fulfill({ response, body: source.replace(declaration, declaration +
      '\n  if (!window.qaMagnetosphereConstructorAttempt++) throw new Error("QA one-shot constructor failure");') });
  });
  if (fault) await page.addInitScript(() => { window.qaMagnetosphereConstructorAttempt = 0; });
  if (!capture) await page.addInitScript(() => {
    let renderer;
    Object.defineProperty(window, '__renderer', { configurable: true, get: () => renderer, set(value) {
      renderer = value;
      value.setAnimationLoop = callback => { if (callback) window.qaFrame = callback; };
    } });
  });
  await page.goto(address.replace(/\/$/, '') + (capture ? '/?capture&t=12' : '/'));
  if (capture) await page.waitForFunction(() => window.__SCENE_READY__, undefined, { timeout: 90000 });
  else {
    await page.locator('#introGo.show').waitFor({ timeout: 90000 });
    await page.locator('#introGo').click();
    await page.waitForFunction(() => !document.querySelector('#intro'));
    await page.evaluate(() => {
      window.qaTime = performance.now();
      window.qaRender = window.__renderer.render;
      window.__renderer.render = (_scene, camera) => { window.qaActiveCamera = camera; };
    });
  }
  await page.waitForLoadState('networkidle');
  return { page, context };
}
async function step(page, count = 1) {
  return page.evaluate(count => {
    for (let index = 0; index < count; index++) {
      window.qaTime += 1000 / 60;
      window.qaFrame(window.qaTime);
    }
    return window.__dbgState();
  }, count);
}
async function resetClock(page) {
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.qaTime = performance.now(); });
}
async function render(page, name) {
  const value = await page.evaluate(() => {
    const r = window.__renderer, saved = r.render;
    if (window.qaRender) r.render = window.qaRender;
    window.__render();
    const gl = r.getContext();
    const result = { glError: gl.getError(), contextLost: gl.isContextLost(), calls: r.info.render.calls,
      memory: { ...r.info.memory }, programs: r.info.programs?.length,
      css: [r.domElement.clientWidth, r.domElement.clientHeight], pixelRatio: r.getPixelRatio() };
    r.render = saved;
    return result;
  });
  assert.equal(value.glError, 0); assert.equal(value.contextLost, false);
  if (name) await page.screenshot({ path: `${output}/${name}.png`, animations: 'disabled', timeout: 90000 });
  return value;
}
async function key(page, key) { await page.locator('#viewport').focus(); await page.keyboard.press(key); }
async function click(page, selector) { await page.locator(selector).click(); }
async function toggle(page) {
  if (!(await page.locator('#wind-toggle').isVisible())) await click(page, '#flight-tools-toggle');
  await click(page, '#wind-toggle');
  if (await page.locator('#flight-tools-toggle').getAttribute('aria-expanded') === 'true') await click(page, '#flight-tools-toggle');
}
async function pauseWorld(page) {
  if (!(await page.locator('#pp').innerText()).includes('일시정지')) return;
  if (!(await page.locator('#pp').isVisible())) await click(page, '#flight-tools-toggle');
  await click(page, '#pp');
  if (await page.locator('#flight-tools-toggle').getAttribute('aria-expanded') === 'true') await click(page, '#flight-tools-toggle');
}
async function freeze(page) {
  await pauseWorld(page);
  await page.evaluate(() => { window.__windSet({ paused: true }); window.__windSeek(2); window.__seek(12); });
  await resetClock(page); await step(page, 60);
  await page.waitForLoadState('networkidle');
}
async function markers(page, name = 'solar-wind-particles') {
  return page.evaluate(name => {
    const batch = window.__scene.getObjectByName(name);
    if (!batch) return null;
    const count = batch.geometry.instanceCount;
    const attributes = {};
    for (const key of ['windHead', 'windTail', 'windSize', 'windAlpha', 'windShape', 'windTrail', 'windPalette', 'windLimit']) {
      const a = batch.geometry.getAttribute(key);
      if (a) attributes[key] = Array.from(a.array.subarray(0, count * a.itemSize));
    }
    return { count, attributes, geometryId: batch.geometry.id, materialId: batch.material.id,
      viewport: batch.material.uniforms.viewport.value.toArray() };
  }, name);
}
function assertPreserved(before, after) {
  assert.deepEqual(after.shipPosition, before.shipPosition);
  assert.equal(after.targetId, before.targetId);
  assert.equal(after.wind.scanTime, before.wind.scanTime);
  assert.equal(after.wind.paused, before.wind.paused);
}
async function earthEntry(page) {
  if (!(await page.locator('#wind-magnetosphere').isVisible())) {
    await click(page, '#planet-list [data-id="earth"]');
    await step(page, 2);
  }
  await click(page, '#wind-magnetosphere'); await step(page, 70); await render(page);
}
async function exitEarth(page) { await click(page, '#wind-magnetosphere'); await step(page, 70); await render(page); }
async function buttons(page, selector) {
  return page.locator(selector).evaluateAll(elements => elements.map(el => {
    const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return { text: el.textContent, x: r.x, y: r.y, width: r.width, height: r.height,
      reachable: el === hit || el.contains(hit) };
  }));
}
async function desktop() {
  const { page, context } = await fresh();
  try {
    const entry = await state(page);
    assert.equal(entry.viewMode, 1); assert.equal(entry.wind.enabled, false);
    await toggle(page); await freeze(page); await render(page, 'flight-away');
    let value = await state(page);
    assert.ok(value.wind.pointCount > 0 && value.wind.pointCount <= 480);
    assert.ok(value.wind.arrowCount <= 8); assert.ok(value.wind.drawCalls <= 2);
    const points = await markers(page), arrows = await markers(page, 'solar-wind-local-arrows');
    assert.ok(points.attributes.windPalette.some(v => v === 1), 'Golden seeded particles must exist');
    assert.ok(points.attributes.windPalette.some(v => v === 0), 'Cool seeded particles must exist');
    assert.ok(arrows?.count > 0); assert.ok(arrows.attributes.windShape.every(v => v === 1));
    const heads = points.attributes.windHead;
    await page.mouse.move(900, 450); await page.mouse.wheel(0, -500); await step(page, 4);
    const zoomed = await state(page); assert.notEqual(zoomed.cockpitFov, value.cockpitFov);
    const zoomedHeads = (await markers(page)).attributes.windHead;
    const tuples = values => Array.from({ length: values.length / 3 }, (_, i) => values.slice(i * 3, i * 3 + 3).join(','));
    const originalCoordinates = new Set(tuples(heads));
    const commonCoordinates = tuples(zoomedHeads).filter(key => originalCoordinates.has(key)).length;
    assert.ok(commonCoordinates >= Math.min(5, heads.length / 3, zoomedHeads.length / 3),
      'Common stationary samples must retain world coordinates after a FOV change');
    await page.mouse.wheel(0, 1000); await step(page, 4);
    await click(page, '#cockpit-zoom [data-zoom="reset"]'); await step(page, 2);
    await page.locator('#viewport').focus(); await page.keyboard.down('ArrowRight'); await step(page, 120);
    await page.keyboard.up('ArrowRight'); await step(page, 30); await render(page, 'flight-sunward');
    for (const mode of ['2', '3', '1']) { await key(page, mode); await step(page, 70); await render(page, `flight-${mode}`); }
    await click(page, '#planet-list [data-id="earth"]'); await step(page, 30);
    const beforeEarth = await state(page);
    await earthEntry(page); value = await state(page);
    assert.equal(value.magnetosphere.active, true); assert.equal(value.viewMode, 4);
    assert.equal(value.wind.drawCalls, 0); assert.ok(value.magnetosphere.drawCalls <= 2);
    assert.deepEqual(value.shipPosition, beforeEarth.shipPosition);
    await page.evaluate(() => { window.__magnetosphereSet({ paused: true }); window.__magnetosphereSeek(2); });
    await render(page, 'earth-magnetosphere');
    const fixed = (await state(page)).magnetosphere;
    await step(page, 60); near((await state(page)).magnetosphere.localTime, fixed.localTime, 0);
    await click(page, '#wind-pause'); await resetClock(page); await step(page, 60);
    const moved = (await state(page)).magnetosphere; near(moved.localTime - fixed.localTime, 1, .001);
    await click(page, '#wind-pause');
    const axisTrials = [];
    // Earth currently completes one model orbit in 2.5 ×20 =50 seconds.
    for (const t of [0, 12.5, 25, 37.5]) {
      await page.evaluate(t => window.__seek(t), t); await render(page);
      const sample = await page.evaluate(() => {
        const v = window.__dbgState(), b = v.magnetosphere.basis;
        let earth, sun;
        window.__scene.traverse(o => { if (o.userData.bodyId === 'earth') earth = o; if (o.userData.bodyId === 'sun') sun = o; });
        const e = earth.getWorldPosition(earth.position.clone());
        const s = sun ? sun.getWorldPosition(sun.position.clone()) : e.clone().set(0, 0, 0);
        const expected = e.sub(s).normalize();
        return { t: v.simOrbit, dot: expected.dot(expected.clone().fromArray(b.xAxis)), basis: b };
      });
      assert.ok(sample.dot >= .999); axisTrials.push(sample);
    }
    await page.evaluate(() => window.__seek(12)); await exitEarth(page);
    const returned = await state(page); assertPreserved(beforeEarth, returned); assert.equal(returned.viewMode, 1);
    await earthEntry(page); await key(page, '3'); await step(page, 70);
    const changedView = await state(page); assert.equal(changedView.viewMode, 3); assert.equal(changedView.magnetosphere.active, false);
    await key(page, '1'); await step(page, 70);
    await click(page, '#navOverview'); await step(page, 70); await render(page, 'overview-field-on');
    value = await state(page); assert.equal(value.wind.mode, 'overview'); assert.ok(value.wind.arrowCount <= 16);
    await click(page, '#wind-field'); await render(page, 'overview-field-off');
    assert.equal((await state(page)).wind.drawCalls, 1);
    await key(page, '1'); await step(page, 70); await toggle(page); await step(page, 30);
    await click(page, '#planet-list [data-id="earth"]'); await click(page, '#navSettings');
    await click(page, '#earth-magnetosphere-open'); await step(page, 70); await render(page, 'earth-scan-off');
    assert.equal((await state(page)).magnetosphere.active, true); assert.equal((await state(page)).wind.enabled, false);
    await exitEarth(page); assert.equal((await state(page)).wind.enabled, false);
    report.results.desktop = { entry: entry.wind, flight: value.wind, points: { count: points.count,
      palettes: [...new Set(points.attributes.windPalette)] }, filledArrows: arrows.count,
      fovBefore: entry.cockpitFov, fovAfter: zoomed.cockpitFov,
      commonCoordinatesAfterZoom: commonCoordinates,
      returnStatePreserved: true, localPausedTime: fixed.localTime, localResumedTime: moved.localTime, axisTrials,
      offEntryAndRequestedView: true };
  } finally { await context.close(); }
}
async function mobile() {
  const values = [];
  for (const [width, height, dpr] of [[320, 568, 1], [390, 844, 2], [390, 844, 3], [844, 390, 2]]) {
    const { page, context } = await fresh({ width, height, dpr, mobile: true });
    try {
      await toggle(page); await freeze(page); await render(page, `mobile-${width}-${height}-${dpr}`);
      const w = (await state(page)).wind; assert.ok(w.pointCount <= 240 && w.arrowCount <= 5 && w.drawCalls <= 2);
      let boxes = await buttons(page, '#wind-controls button:visible');
      for (const b of boxes) assert.ok(b.width >= 44 && b.height >= 44 && b.x >= 0 && b.x + b.width <= width && b.reachable, b.text);
      await earthEntry(page); await render(page, `mobile-earth-${width}-${height}-${dpr}`);
      const m = (await state(page)).magnetosphere;
      assert.equal(m.active, true); assert.ok(m.pointCount <= 24 && m.arrowCount <= 4 && m.drawCalls <= 2);
      boxes = await buttons(page, '#wind-controls button:visible');
      for (const b of boxes) assert.ok(b.width >= 44 && b.height >= 44 && b.x >= 0 && b.x + b.width <= width && b.reachable, b.text);
      const overflowing = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      assert.equal(overflowing, false);
      await exitEarth(page); assert.equal((await state(page)).viewMode, 1);
      values.push({ width, height, dpr, wind: w, magnetosphere: m, boxes });
    } finally { await context.close(); }
  }
  const reduced = await fresh({ reduced: true });
  try {
    await toggle(reduced.page); await step(reduced.page, 60);
    near((await state(reduced.page)).wind.scanTime, 0, 0);
    await earthEntry(reduced.page); const m = (await state(reduced.page)).magnetosphere;
    assert.equal(m.paused, true); await step(reduced.page, 60);
    near((await state(reduced.page)).magnetosphere.localTime, m.localTime, 0);
    await click(reduced.page, '#wind-pause'); await resetClock(reduced.page); await step(reduced.page, 60);
    assert.ok((await state(reduced.page)).magnetosphere.localTime > m.localTime);
  } finally { await reduced.context.close(); }
  report.results.mobile = { profiles: values, reducedMotion: true };
}
async function lifecycle() {
  const { page, context } = await fresh();
  try {
    await toggle(page); await freeze(page);
    const clocks = [];
    for (const speed of ['0', '4']) {
      await page.locator('#spd').focus(); await page.keyboard.press(speed === '0' ? 'Home' : 'End');
      assert.equal(await page.locator('#spd').inputValue(), speed);
      await page.evaluate(() => window.__windSet({ paused: false })); await resetClock(page);
      const before = await state(page), after = await step(page, 60);
      near(after.wind.scanTime - before.wind.scanTime, 1, .001); clocks.push({ speed, delta: after.wind.scanTime - before.wind.scanTime });
    }
    await page.evaluate(() => { window.__windSet({ paused: true }); window.__windSeek(2); });
    await earthEntry(page); await page.waitForLoadState('networkidle');
    await page.evaluate(() => { window.__magnetosphereSet({ paused: true }); window.__magnetosphereSeek(2); });
    // Render both modes before measuring ownership. Some base-scene GPU resources
    // are uploaded only on the first return from the isolated Earth view.
    for (let cycle = 0; cycle < 3; cycle++) { await exitEarth(page); await earthEntry(page); }
    await page.waitForLoadState('networkidle');
    const first = await state(page); const warm = await render(page);
    for (let cycle = 0; cycle < 20; cycle++) { await exitEarth(page); await earthEntry(page); }
    const final = await state(page), memory = await render(page);
    assert.deepEqual(final.magnetosphere.geometryIds, first.magnetosphere.geometryIds);
    assert.deepEqual(final.magnetosphere.materialIds, first.magnetosphere.materialIds);
    assert.deepEqual(memory.memory, warm.memory); assert.equal(memory.programs, warm.programs);
    await page.evaluate(() => window.__magnetosphereSet({ paused: false }));
    await resetClock(page); await step(page, 2);
    const beforeHidden = await state(page);
    await page.evaluate(() => {
      window.qaHidden = Object.getOwnPropertyDescriptor(document, 'hidden');
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await step(page, 120); near((await state(page)).magnetosphere.localTime, beforeHidden.magnetosphere.localTime, 0);
    await page.evaluate(() => {
      if (window.qaHidden) Object.defineProperty(document, 'hidden', window.qaHidden); else delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange')); window.qaTime = performance.now();
      const canvas = window.__renderer.domElement;
      window.qaLost = 0; window.qaRestored = 0;
      canvas.addEventListener('webglcontextlost', () => window.qaLost++);
      canvas.addEventListener('webglcontextrestored', () => window.qaRestored++);
      window.qaLoss = window.__renderer.getContext().getExtension('WEBGL_lose_context'); window.qaLoss.loseContext();
    });
    await page.waitForFunction(() => window.qaLost === 1, undefined, { timeout: 10000 });
    await step(page, 120); near((await state(page)).magnetosphere.localTime, beforeHidden.magnetosphere.localTime, 0);
    await page.waitForTimeout(250);
    await page.evaluate(() => window.qaLoss.restoreContext());
    await page.waitForFunction(() => window.qaRestored === 1, undefined, { timeout: 20000 });
    await resetClock(page); await step(page, 1); const restored = await render(page, 'earth-context-restored');
    const restoredState = await state(page);
    assert.deepEqual(restoredState.magnetosphere.geometryIds, first.magnetosphere.geometryIds);
    assert.equal(restoredState.magnetosphere.active, true);
    assert.equal(restoredState.magnetosphere.paused, false);
    near(restoredState.magnetosphere.localTime - beforeHidden.magnetosphere.localTime, 1 / 60, .001);
    report.results.lifecycle = { clocks, warmupCycles: 3, cycles: 20, memoryBefore: warm, memoryAfter: memory, restored,
      geometryIds: first.magnetosphere.geometryIds, hiddenFrames: 120, lostFrames: 120,
      hiddenAndLostLocalTime: beforeHidden.magnetosphere.localTime,
      resumedLocalTime: restoredState.magnetosphere.localTime };
  } finally { await context.close(); }
}
async function clock() {
  const { page, context } = await fresh();
  try {
    await toggle(page); await resetClock(page); await step(page, 30);
    const trials = [];
    for (const speed of ['0', '4']) {
      await page.locator('#spd').focus(); await page.keyboard.press(speed === '0' ? 'Home' : 'End');
      assert.equal(await page.locator('#spd').inputValue(), speed);
      if (!(await page.locator('#pp').innerText()).includes('일시정지')) await click(page, '#pp');
      await resetClock(page);
      const before = await state(page), after = await step(page, 60);
      const scanDelta = after.wind.scanTime - before.wind.scanTime, orbitDelta = after.simOrbit - before.simOrbit;
      near(scanDelta, 1, .001); near(orbitDelta, Number(speed), .005);
      trials.push({ speed, worldPlaying: true, scanDelta, orbitDelta });
    }
    await pauseWorld(page); await resetClock(page);
    const paused = await state(page), pausedAfter = await step(page, 60);
    near(pausedAfter.wind.scanTime - paused.wind.scanTime, 1, .001);
    near(pausedAfter.simOrbit - paused.simOrbit, 0, 0);
    trials.push({ globalPaused: true, scanDelta: pausedAfter.wind.scanTime - paused.wind.scanTime,
      orbitDelta: pausedAfter.simOrbit - paused.simOrbit });
    await click(page, '#wind-pause');
    const windPaused = await state(page); await step(page, 60);
    near((await state(page)).wind.scanTime, windPaused.wind.scanTime, 0);
    const rendering = await render(page);
    report.results.clock = { trials, ownPauseDelta: 0, rendering };
  } finally { await context.close(); }
}
async function failure() {
  const { page, context } = await fresh({ fault: true });
  try {
    await toggle(page); await freeze(page);
    await click(page, '#planet-list [data-id="earth"]'); await step(page, 2);
    const before = await state(page);
    await click(page, '#wind-magnetosphere'); await step(page, 70);
    const failed = await state(page), failureMessage = await page.locator('#load-status').innerText();
    assert.equal(failed.magnetosphere.active, false);
    assert.equal(failed.viewMode, before.viewMode); assertPreserved(before, failed);
    assert.match(failureMessage, /다시 열어 주세요/);
    await click(page, '#wind-magnetosphere'); await step(page, 70);
    const recovered = await state(page), rendering = await render(page);
    assert.equal(recovered.magnetosphere.active, true);
    assert.equal(recovered.magnetosphere.error, null);
    assert.equal(await page.locator('#load-status').innerText(), '');
    assert.equal(await page.evaluate(() => window.qaMagnetosphereConstructorAttempt), 2);
    assert.ok(recovered.magnetosphere.drawCalls <= 2);
    await exitEarth(page); const exited = await state(page);
    assertPreserved(before, exited); assert.equal(exited.viewMode, before.viewMode);
    report.results.failure = { injected: 'One-shot module response constructor throw before allocations',
      attempts: 2, failureMessage, failureActive: failed.magnetosphere.active,
      recoveredActive: recovered.magnetosphere.active, retryClearedStatus: true, rendering,
      restoredAfterExit: true };
  } finally { await context.close(); }
}
async function stableHash(page) {
  await page.waitForLoadState('networkidle');
  const hash = () => page.evaluate(async () => {
    window.__render(); const gl = window.__renderer.getContext();
    const bytes = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, '0')).join('');
  });
  let previous = await hash();
  for (let i = 0; i < 15; i++) { await page.waitForTimeout(100); const next = await hash(); if (next === previous) return next; previous = next; }
  throw new Error('Fixed canvas failed to stabilize');
}
async function off() {
  if (!baseline) return;
  const before = await fresh({ address: baseline, capture: true, width: 640, height: 400, reduced: true });
  const candidate = await fresh({ capture: true, width: 640, height: 400, reduced: true });
  try {
    const comparisons = [];
    for (const view of ['home', 'moon', 'saturnClose', 'neptuneRings', 'prominence', 'heart', 'pair']) {
      for (const p of [before.page, candidate.page]) await p.evaluate(view => { window.__views[view](); window.__seek(12); }, view);
      const oldHash = await stableHash(before.page), newHash = await stableHash(candidate.page);
      assert.equal(newHash, oldHash, view); comparisons.push({ view, hash: newHash });
    }
    report.results.off = comparisons;
  } finally { await before.context.close(); await candidate.context.close(); }
}

async function encodeVideo(frameDirectory, path) {
  await new Promise((resolve, reject) => {
    const process = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '10', '-i',
      `${frameDirectory}/%03d.png`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path]);
    let error = '';
    process.stderr.on('data', chunk => { error += chunk; });
    process.on('error', reject);
    process.on('close', code => code === 0 ? resolve() : reject(new Error(error)));
  });
}

async function windVideo() {
  const { page, context } = await fresh({ width: 960, height: 600 });
  try {
    await toggle(page); await freeze(page);
    await page.locator('#viewport').focus();
    await page.keyboard.down('ArrowRight'); await step(page, 120); await page.keyboard.up('ArrowRight');
    await step(page, 30);
    await page.evaluate(() => { window.__windSet({ paused: false }); window.__windSeek(2); });
    const clips = [];
    for (const [name, seconds, chase] of [['wind-stationary-10s', 10, false], ['wind-forward-ascent-5s', 5, true]]) {
      if (chase) { await resetClock(page); await key(page, '2'); await resetClock(page); await step(page, 30); }
      await resetClock(page);
      const initial = await state(page), frameDirectory = `${output}/${name}-frames`;
      await mkdir(frameDirectory, { recursive: true });
      if (chase) { await page.locator('#viewport').focus(); await page.keyboard.down('ArrowUp'); await page.keyboard.down('Space'); }
      for (let index = 0; index < seconds * 10; index++) {
        await step(page, 6); await render(page);
        await page.screenshot({ path: `${frameDirectory}/${String(index).padStart(3, '0')}.png`, animations: 'disabled' });
      }
      if (chase) { await page.keyboard.up('ArrowUp'); await page.keyboard.up('Space'); }
      const final = await state(page);
      near(final.wind.scanTime - initial.wind.scanTime, seconds, .001);
      const displacement = Math.hypot(...final.shipPosition.map((v, i) => v - initial.shipPosition[i]));
      if (chase) { assert.ok(displacement > .001); assert.ok(final.shipPosition[1] > initial.shipPosition[1]); }
      else near(displacement, 0, .001);
      await page.screenshot({ path: `${output}/${name}-end.png`, animations: 'disabled' });
      const path = `${output}/${name}.mp4`;
      await encodeVideo(frameDirectory, path); await rm(frameDirectory, { recursive: true, force: true });
      clips.push({ name, path, seconds, frames: seconds * 10, fps: 10, scanDelta: final.wind.scanTime - initial.wind.scanTime,
        displacement, initial: { world: initial.simOrbit, ship: initial.shipPosition, mode: initial.viewMode },
        final: { world: final.simOrbit, ship: final.shipPosition, mode: final.viewMode } });
    }
    report.results.windVideo = { clips, description: 'World12, controlled60Hz simulation sampled at10fps; no physical frame-rate claim.' };
  } finally { await context.close(); }
}

async function video() {
  const { page, context } = await fresh({ width: 960, height: 600 });
  const frameDirectory = `${output}/earth-local-frames`;
  await mkdir(frameDirectory, { recursive: true });
  try {
    await toggle(page); await freeze(page); await earthEntry(page);
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => { window.__magnetosphereSet({ paused: false }); window.__magnetosphereSeek(2); });
    await resetClock(page);
    const initial = await state(page);
    const firstMarkers = await markers(page, 'earth-magnetosphere-flow');
    for (let index = 0; index < 30; index++) {
      await step(page, 6); await render(page);
      await page.screenshot({ path: `${frameDirectory}/${String(index).padStart(3, '0')}.png`, animations: 'disabled' });
    }
    const final = await state(page);
    near(final.magnetosphere.localTime - initial.magnetosphere.localTime, 3, .001);
    assert.notDeepEqual((await markers(page, 'earth-magnetosphere-flow')).attributes.windHead,
      firstMarkers.attributes.windHead);
    const path = `${output}/earth-local-3s.mp4`;
    await encodeVideo(frameDirectory, path);
    await exitEarth(page);
    const exited = await state(page);
    assert.equal(exited.magnetosphere.active, false); assert.equal(exited.viewMode, 1);
    report.results.video = { path, frames: 30, fps: 10, durationSeconds: 3,
      localStart: initial.magnetosphere.localTime, localEnd: final.magnetosphere.localTime,
      exitedMode: exited.viewMode, normalReturn: true,
      description: 'Controlled 60Hz simulation sampled at10fps, not measured real-device frame rate.' };
    await rm(frameDirectory, { recursive: true, force: true });
  } finally { await context.close(); }
}

try {
  for (const [name, task] of Object.entries({ desktop, mobile, lifecycle, clock, failure, off, windVideo, video })) {
    if (!sections.has(name)) continue;
    console.log(JSON.stringify({ section: name, started: new Date().toISOString() }));
    try { await task(); } catch (error) { report.failures[name] = error.stack; }
    await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ section: name, passed: !report.failures[name] }));
  }
  report.passed = Object.keys(report.failures).length === 0 && report.errors.length === 0;
  if (!report.passed) process.exitCode = 1;
} finally { await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2)); await browser.close(); }
console.log(JSON.stringify({ passed: report.passed, errors: report.errors, failures: report.failures }));
