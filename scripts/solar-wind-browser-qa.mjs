// Reproducible scan integration checks. Browser dependencies stay outside this repository.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'] });
const url = process.env.QA_URL || 'http://127.0.0.1:4780';
const output = process.env.QA_OUTPUT_DIR || '/tmp/wind-qa';
await mkdir(output, { recursive: true });
const report = { date: new Date().toISOString(), browser: await browser.version(), results: {}, errors: [],
  limitations: ['Chromium SwiftShader; mobile checks emulate touch and viewports, not physical devices.',
    'Normal entry uses trusted UI input; frame callbacks are controlled for reproducible clocks.',
    'Pixel/depth/performance fixtures use the existing renderer and explicit diagnostic camera poses.'] };
const state = page => page.evaluate(() => window.__dbgState());
async function fresh({ width = 1440, height = 900, mobile = false, capture = false, reducedMotion = 'no-preference', base = url } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1,
    reducedMotion, hasTouch: mobile, isMobile: mobile });
  const page = await context.newPage();
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') report.errors.push(message.text()); });
  if (!capture) await page.addInitScript(() => {
    let renderer;
    Object.defineProperty(window, '__renderer', { configurable: true, get: () => renderer, set(value) {
      renderer = value;
      value.setAnimationLoop = callback => { if (callback) window.qaFrame = callback; };
    } });
  });
  await page.goto(base + (capture ? '/?capture&t=12' : '/'));
  if (capture) await page.waitForFunction(() => window.__SCENE_READY__, { timeout: 90000 });
  else {
    await page.locator('#introGo.show').waitFor({ timeout: 90000 });
    if (mobile) await page.locator('#introGo').tap(); else await page.locator('#introGo').click();
    await page.waitForFunction(() => !document.querySelector('#intro'));
    await page.evaluate(() => { window.qaTime = performance.now(); window.qaRender = window.__renderer.render;
      window.__renderer.render = () => {}; });
  }
  await page.waitForLoadState('networkidle');
  return page;
}
async function step(page, count = 1, dt = 1 / 60) {
  return page.evaluate(({ count, dt }) => {
    for (let i = 0; i < count; i++) { window.qaTime = Math.max(window.qaTime, performance.now()) + dt * 1000; window.qaFrame(window.qaTime); }
    return window.__dbgState();
  }, { count, dt });
}
async function render(page, file) {
  await page.evaluate(() => { const renderer = window.__renderer, deferred = renderer.render;
    if (window.qaRender) renderer.render = window.qaRender;
    window.__render(); renderer.render = deferred; });
  if (file) await page.screenshot({ path: output + '/' + file });
}
async function key(page, value) { await page.locator('#viewport').focus(); await page.keyboard.press(value); }
async function toggle(page, mobile = false) {
  if (!(await page.locator('#wind-toggle').isVisible())) {
    if (mobile) await page.locator('#flight-tools-toggle').tap(); else await page.locator('#flight-tools-toggle').click();
  }
  if (mobile) await page.locator('#wind-toggle').tap(); else await page.locator('#wind-toggle').click();
  if (await page.locator('#flight-tools-toggle').isVisible() && await page.locator('#flight-tools-toggle').getAttribute('aria-expanded') === 'true') {
    if (mobile) await page.locator('#flight-tools-toggle').tap(); else await page.locator('#flight-tools-toggle').click();
  }
}
async function hash(page) {
  return page.evaluate(async () => { const renderer = window.__renderer;
    window.__render();
    const gl = renderer.getContext(), bytes = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return { hash: [...new Uint8Array(digest)].map(v => v.toString(16).padStart(2, '0')).join(''), calls: renderer.info.render.calls };
  });
}
async function stableHash(page) {
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() => !document.getElementById('load-status')?.textContent, { timeout: 30000 });
  let previous = await hash(page);
  for (let attempt = 0; attempt < 12; attempt++) {
    await page.waitForTimeout(80);
    const next = await hash(page);
    if (next.hash === previous.hash) return next;
    previous = next;
  }
  throw new Error('Selected scene did not settle');
}
try {
  if (!process.env.QA_CAPTURE_ONLY) {
    if (!process.env.QA_MOBILE_ONLY && !process.env.QA_REDUCED_ONLY) {
    console.log('Checking desktop entry, clocks, transitions and resource reuse');
    const page = await fresh();
    let s = await state(page);
    assert.equal(s.viewMode, 1); assert.equal(s.wind.enabled, false); assert.equal(s.wind.ready, undefined);
    await toggle(page); await step(page, 30); await render(page, 'desktop-cockpit.png');
    s = await state(page);
    assert.equal(s.wind.fade, 1); assert.equal(s.wind.mode, 'flight'); assert.ok(s.wind.pointCount > 0);
    assert.ok(s.wind.arrowCount > 0); assert.ok(s.wind.drawCalls <= 2);
    report.results.cockpit = s.wind;
    await page.locator('#wind-pause').click();
    const paused = await state(page); await step(page, 60); s = await state(page);
    assert.equal(s.wind.scanTime, paused.wind.scanTime); assert.ok(s.simOrbit > paused.simOrbit);
    await page.locator('#wind-pause').click();
    await page.locator('#pp').click(); await step(page);
    const orbitStopped = await state(page); await step(page, 60); s = await state(page);
    assert.equal(s.simOrbit, orbitStopped.simOrbit); assert.ok(s.wind.scanTime > orbitStopped.wind.scanTime);
    await page.locator('#pp').click();
    report.results.independentClocks = true;
    await page.locator('#planet-list [data-id="saturn"]').click();
    const before = await state(page); await page.locator('#navOverview').click(); s = await state(page);
    assert.equal(s.wind.overviewActive, true); assert.equal(s.targetId, 'saturn');
    assert.deepEqual(s.shipPosition, before.shipPosition);
    await step(page, 70); await render(page, 'desktop-overview.png');
    s = await state(page); assert.equal(s.wind.mode, 'overview'); assert.ok(s.wind.fieldVertices > 0); assert.ok(s.wind.arrowCount > 0);
    const geometryIds = s.wind.geometryIds;
    await page.locator('#wind-field').click(); await render(page); s = await state(page);
    assert.equal(s.wind.fieldVertices, 0); assert.ok(s.wind.arrowCount > 0); assert.equal(s.wind.drawCalls, 1);
    await page.locator('#wind-field').click();
    await page.locator('#resetV').click(); await step(page, 70); s = await state(page);
    assert.deepEqual(s.tgt, [0, 0, 0]);
    const preReturn = await state(page); await key(page, '1'); s = await state(page);
    assert.equal(s.wind.overviewActive, false); assert.equal(s.viewMode, 1); assert.equal(s.targetId, 'saturn');
    assert.deepEqual(s.shipPosition, preReturn.shipPosition);
    assert.equal(await page.locator('#navOverview').evaluate(el => el.classList.contains('on')), false);
    await key(page, 'o'); await step(page, 70); await key(page, '4'); await step(page, 70); s = await state(page);
    assert.equal(s.viewMode, 4); assert.equal(s.wind.overviewActive, false); assert.equal(s.focused, 'saturn');
    await key(page, 'o'); await step(page, 70);
    const scanTime = (await state(page)).wind.scanTime;
    await toggle(page); await step(page, 30); s = await state(page);
    assert.equal(s.wind.overviewActive, true); assert.equal(s.wind.fade, 0); assert.equal(s.wind.drawCalls, 0);
    assert.equal(s.wind.scanTime, scanTime);
    await toggle(page); await step(page, 30); s = await state(page);
    assert.equal(s.wind.showField, true); assert.deepEqual(s.wind.geometryIds, geometryIds);
    await page.locator('#planet-list [data-id="moon"]').click(); await step(page, 70);
    assert.equal((await state(page)).wind.overviewActive, false);
    await key(page, 'o'); await step(page, 70);
    // Rings use distance LOD, so verify selection eligibility from a close diagnostic eye.
    assert.equal(await page.evaluate(() => {
      const camera = window.__camera, saved = camera.position.clone(), rotation = camera.quaternion.clone();
      const center = window.__dbgState().targets.find(body => body.id === 'neptune').center;
      const Vector = camera.position.constructor, target = new Vector().fromArray(center);
      camera.position.copy(target).add(new Vector(.15, .25, .35)); camera.lookAt(target); window.__render();
      const visible = window.__dbgState().neptune.visible;
      camera.position.copy(saved); camera.quaternion.copy(rotation); window.__render();
      return visible;
    }), true);
    const ids = (await state(page)).wind.geometryIds;
    for (let i = 0; i < 20; i++) {
      await key(page, '1'); await step(page); await key(page, 'o'); await step(page, 3);
      await toggle(page); await step(page, 22); await toggle(page); await step(page, 22);
    }
    assert.deepEqual((await state(page)).wind.geometryIds, ids);
    report.results.transitionsAndLifetime = { targetAndShipPreserved: true, toggleCycles: 20, geometryIds: ids };
    await key(page, '1'); await step(page); await key(page, 'o');
    await page.setViewportSize({ width: 390, height: 844 }); await step(page, 70);
    const afterResize = await state(page); await step(page, 20); s = await state(page);
    assert.ok(Math.hypot(...s.cam) >= Math.hypot(...afterResize.cam) - .001);
    report.results.resizeDuringTransition = { position: s.cam, target: s.tgt };
    const panStart = await page.evaluate(() => {
      const rect = window.__dbgState().wind.safeRect;
      for (let y=rect.top+20;y<rect.bottom-30;y+=24) for(let x=rect.left+20;x<rect.right-50;x+=24) {
        if (document.elementFromPoint(x,y) === window.__renderer.domElement) return { x,y };
      }
      throw new Error('No clear canvas area for pan gesture');
    });
    await page.mouse.move(panStart.x, panStart.y); await page.mouse.down({ button:'right' });
    await page.mouse.move(panStart.x+35, panStart.y+20, { steps:8 }); await page.mouse.up({ button:'right' });
    await step(page, 120);
    const panned = await page.evaluate(() => {
      const center = window.__controls.target.clone();
      const direction = window.__camera.position.clone().sub(center).normalize();
      window.addEventListener('resize', () => { window.qaPannedResize = {
        center:window.__controls.target.toArray(), direction:window.__camera.position.clone().sub(window.__controls.target).normalize().toArray(),
      }; }, { once:true });
      return { center:center.toArray(), direction:direction.toArray() };
    });
    assert.ok(Math.hypot(...panned.center) > .001);
    await page.setViewportSize({ width:844, height:390 });
    await page.waitForFunction(() => window.qaPannedResize);
    const pannedResize = await page.evaluate(() => window.qaPannedResize);
    for (let axis=0;axis<3;axis++) {
      assert.ok(Math.abs(panned.center[axis]-pannedResize.center[axis]) < 1e-8);
      assert.ok(Math.abs(panned.direction[axis]-pannedResize.direction[axis]) < 1e-8);
    }
    report.results.pannedResize = { centerPreserved:true, directionPreserved:true };
    await page.context().close();
    }

    if (!process.env.QA_DESKTOP_ONLY) {
    for (const [width, height] of (process.env.QA_REDUCED_ONLY ? [] : [[320,568],[390,844],[844,390]])) {
      console.log(`Checking mobile ${width}x${height}`);
      const mobile = await fresh({ width, height, mobile: true });
      await toggle(mobile, true); await step(mobile, 30); await render(mobile, `mobile-${width}x${height}.png`);
      const bounds = await mobile.locator('#wind-controls button:visible').evaluateAll(elements => elements.map(el => {
        const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2);
        return { id: el.id, x:r.x, y:r.y, width:r.width, height:r.height, reachable: el === hit || el.contains(hit) };
      }));
      for (const r of bounds) { assert.ok(r.width >= 44 && r.height >= 44); assert.ok(r.x >= 0 && r.x+r.width <= width); assert.ok(r.y >= 0 && r.y+r.height <= height); assert.ok(r.reachable, JSON.stringify(r)); }
      let s = await state(mobile); assert.ok(s.wind.arrowCount > 0, `${width}x${height} has no arrows`);
      assert.ok(s.wind.pointCount <= 343 && s.wind.arrowCount <= 12, JSON.stringify(s.wind));
      await mobile.locator('#wind-pause').tap(); await step(mobile, 15); assert.equal((await state(mobile)).wind.paused, true);
      await mobile.locator('#navOverview').tap(); await step(mobile, 70); await render(mobile, `mobile-overview-${width}x${height}.png`);
      assert.equal((await state(mobile)).wind.overviewActive, true);
      const framing = await mobile.evaluate(() => {
        const camera = window.__camera, Vector = camera.position.constructor;
        const bounds = window.__dbgState().wind.safeRect;
        const points = [];
        for (let index = 0; index < 64; index++) {
          const angle = index * Math.PI * 2 / 64;
          const p = new Vector(Math.cos(angle) * 30.3656, 0, Math.sin(angle) * 30.3656).project(camera);
          points.push({ x:(p.x+1)*innerWidth/2, y:(1-p.y)*innerHeight/2 });
        }
        return { bounds, points, captionHidden: getComputedStyle(document.querySelector('.caption')).visibility === 'hidden' };
      });
      assert.equal(framing.captionHidden, true);
      for (const p of framing.points) assert.ok(p.x >= framing.bounds.left && p.x <= framing.bounds.right &&
        p.y >= framing.bounds.top && p.y <= framing.bounds.bottom, JSON.stringify({ p, bounds:framing.bounds }));
      await mobile.locator('#wind-field').tap(); await step(mobile); assert.equal((await state(mobile)).wind.showField, false);
      report.results[`mobile${width}x${height}`] = { bounds, arrows: s.wind.arrowCount, points: s.wind.pointCount,
        overviewBounds: framing.bounds, wholeExtentFits: true };
      await mobile.context().close();
    }
    console.log('Checking reduced motion');
    const reduced = await fresh({ reducedMotion: 'reduce' }); await toggle(reduced); await step(reduced, 30); let s = await state(reduced);
    assert.equal(s.wind.paused, true); assert.equal(s.wind.fade, 1); assert.equal(s.wind.scanTime, 0);
    await reduced.locator('#wind-pause').click(); await step(reduced, 30); assert.ok((await state(reduced)).wind.scanTime > 0);
    await reduced.emulateMedia({ reducedMotion: 'no-preference' });
    await reduced.waitForFunction(() => window.__dbgState().wind.reduceMotion === false);
    await reduced.emulateMedia({ reducedMotion: 'reduce' });
    await reduced.waitForFunction(() => window.__dbgState().wind.reduceMotion && window.__dbgState().wind.paused);
    assert.equal((await state(reduced)).wind.paused, true);
    report.results.reducedMotion = true; await reduced.context().close();
    }
  }

  if (!process.env.QA_DESKTOP_ONLY) {
  console.log('Checking capture regression and render timing');
  const capture = await fresh({ capture: true, width: 640, height: 400, reducedMotion: 'reduce' });
  if (process.env.QA_BASELINE_URL) {
    const baseline = await fresh({ capture: true, width: 640, height: 400, reducedMotion: 'reduce', base: process.env.QA_BASELINE_URL });
    const comparisons = [];
    for (const view of ['home','moon','saturnClose','neptuneRings','prominence','heart','pair']) {
      console.log(`Comparing baseline ${view}`);
      for (const p of [baseline,capture]) { await p.evaluate(view => { window.__views[view](); window.__seek(12); }, view); await p.waitForLoadState('networkidle'); }
      const old = await stableHash(baseline), current = await stableHash(capture);
      if (current.hash !== old.hash) {
        for (const [label, p] of [['baseline', baseline], ['current', capture]]) {
          await p.locator('canvas').screenshot({ path: `${output}/${view}-${label}.png` });
          await writeFile(`${output}/${view}-${label}-state.json`, JSON.stringify(await p.evaluate(() => ({
            state: window.__dbgState(), matrix: window.__camera.matrixWorld.toArray(),
            projection: window.__camera.projectionMatrix.toArray(),
          })), null, 2));
        }
      }
      assert.equal(current.hash, old.hash, JSON.stringify({ view, old, current }));
      comparisons.push({ view, ...current });
    }
    report.results.offBaseline = comparisons; await baseline.context().close();
  }
  await capture.evaluate(() => { window.__windSet({ enabled: true, paused: true }); window.__overview(); window.__windSeek(2); window.__seek(12); });
  const first = await hash(capture); await capture.evaluate(() => window.__seek(12)); const second = await hash(capture);
  assert.equal(first.hash, second.hash); assert.equal((await state(capture)).wind.scanTime, 2);
  report.results.fixedCapture = first;
  report.results.performance = await capture.evaluate(() => {
    const renderer = window.__renderer, group = window.__scene.getObjectByName('solar-wind-scan');
    const gl = renderer.getContext(), measurements = [];
    for (const visible of [false,true,true,false]) {
      const cpu = [], complete = []; let calls;
      for (let i=0;i<130;i++) {
        const start = performance.now(); window.__render(); group.visible = visible;
        const drawStart=performance.now(); renderer.render(window.__scene,window.__camera);
        const drawn=performance.now(); gl.finish(); const done=performance.now();
        if(i>=10){ cpu.push(drawn-drawStart);complete.push(done-drawStart); }
        calls=renderer.info.render.calls;
      }
      cpu.sort((a,b)=>a-b);complete.sort((a,b)=>a-b);
      measurements.push({ visible,calls,cpuMedian:cpu[60],cpuP95:cpu[114],completeMedian:complete[60],completeP95:complete[114] });
    }
    return measurements;
  });
  const perf = report.results.performance;
  assert.ok(perf[1].calls - perf[0].calls <= 2);
  await render(capture);
  await capture.context().close();
  }
  assert.deepEqual(report.errors, []);
  report.passed = true;
} catch(error) { report.failure = error.stack; process.exitCode = 1; }
finally { await writeFile(output + '/report.json', JSON.stringify(report,null,2)); await browser.close(); }
console.log(JSON.stringify(report,null,2));
