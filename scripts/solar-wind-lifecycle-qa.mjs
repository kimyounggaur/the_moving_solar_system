// Independent scan clock, lifecycle and depth diagnostics. Run against Vite.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output = process.env.QA_OUTPUT_DIR || '/tmp/wind-lifecycle-qa';
const base = process.env.QA_URL || 'http://127.0.0.1:4783';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'],
});
const report = { date: new Date().toISOString(), browser: await browser.version(),
  results: {}, errors: [], limitations: [
    'Chromium with SwiftShader; no physical Android/iOS measurements.',
    'Clock tests control the existing application callback at 60Hz and defer rendering.',
    'Visibility uses an explicit document.hidden getter fixture plus native visibility events.',
    'Depth uses the production scan module in a separate diagnostic scene with the app renderer; spacecraft physics are unchanged.',
  ] };
const close = (a, b, tolerance = 1e-6) => assert.ok(Math.abs(a - b) <= tolerance, `${a} != ${b}`);
const context = await browser.newContext({ viewport: { width: 1100, height: 760 }, deviceScaleFactor: 1 });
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
const step = (count = 1, dt = 1 / 60) => page.evaluate(({ count, dt }) => {
  for (let index = 0; index < count; index++) {
    window.qaTime += dt * 1000;
    window.qaFrame(window.qaTime);
  }
  return window.__dbgState();
}, { count, dt });
const resetClock = () => page.evaluate(() => {
  document.dispatchEvent(new Event('visibilitychange'));
  window.qaTime = performance.now();
});

try {
  await page.goto(base);
  await page.locator('#introGo.show').waitFor({ timeout: 90000 });
  await page.locator('#introGo').click();
  await page.waitForFunction(() => !document.querySelector('#intro'));
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => {
    window.qaTime = performance.now();
    window.qaRender = window.__renderer.render;
    window.__renderer.render = () => {};
  });
  await page.locator('#wind-toggle').click();
  await resetClock();
  await step(30);

  const clockTrials = [];
  for (const trial of [{ speed: '0', paused: false }, { speed: '4', paused: false },
    { speed: '1', paused: true }]) {
    await page.locator('#spd').fill(trial.speed);
    await page.locator('#spd').dispatchEvent('input');
    const text = await page.locator('#pp').innerText();
    if (trial.paused === text.includes('일시정지')) await page.locator('#pp').click();
    await resetClock();
    const before = await state();
    const after = await step(60);
    const delta = after.wind.scanTime - before.wind.scanTime;
    close(delta, 1, .001);
    clockTrials.push({ ...trial, scanDelta: delta, orbitDelta: after.simOrbit - before.simOrbit });
  }
  await page.locator('#wind-pause').click();
  const pausedBefore = await state();
  await step(90);
  const pausedAfter = await state();
  close(pausedAfter.wind.scanTime, pausedBefore.wind.scanTime, 0);
  report.results.clockIndependence = { trials: clockTrials, pausedDelta: 0 };
  const frozenPoints = await page.evaluate(() => {
    const points = window.__scene.getObjectByName('solar-wind-particles');
    return Array.from(points.geometry.attributes.windHead.array.subarray(0, points.geometry.instanceCount * 3));
  });
  await page.locator('#viewport').focus();
  await page.mouse.move(800, 400);
  await page.mouse.wheel(0, -400);
  await step(2);
  const zoomed = await state();
  assert.notEqual(zoomed.cockpitFov, pausedAfter.cockpitFov);
  await page.keyboard.down('ArrowRight');
  await step(12);
  await page.keyboard.up('ArrowRight');
  await step(1);
  const steered = await state();
  assert.notEqual(steered.heading, zoomed.heading);
  close(steered.wind.scanTime, pausedBefore.wind.scanTime, 0);
  const pointsAfterGestures = await page.evaluate(() => {
    const points = window.__scene.getObjectByName('solar-wind-particles');
    return Array.from(points.geometry.attributes.windHead.array.subarray(0, points.geometry.instanceCount * 3));
  });
  assert.deepEqual(pointsAfterGestures, frozenPoints);
  report.results.pausedGestures = { beforeFov: pausedAfter.cockpitFov, afterFov: zoomed.cockpitFov,
    beforeHeading: zoomed.heading, afterHeading: steered.heading, scanDelta: 0,
    frozenPointCoordinatesUnchanged: true };
  await page.locator('#wind-pause').click();

  await resetClock();
  const visibleBefore = await state();
  await page.evaluate(() => {
    window.qaHiddenDescriptor = Object.getOwnPropertyDescriptor(document, 'hidden');
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await step(180);
  const hiddenAfter = await state();
  close(hiddenAfter.wind.scanTime, visibleBefore.wind.scanTime, 0);
  await page.waitForTimeout(250);
  const hiddenReturn = await page.evaluate(() => {
    if (window.qaHiddenDescriptor) Object.defineProperty(document, 'hidden', window.qaHiddenDescriptor);
    else delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
    window.qaTime = performance.now() + 1000 / 60;
    window.qaFrame(window.qaTime);
    return window.__dbgState();
  });
  close(hiddenReturn.wind.scanTime - hiddenAfter.wind.scanTime, 1 / 60, .001);
  report.results.visibility = { hiddenFrames: 180, hiddenScanDelta: 0,
    resumedScanDelta: hiddenReturn.wind.scanTime - hiddenAfter.wind.scanTime };

  await resetClock();
  await step(2);
  const beforeLoss = await state();
  const supported = await page.evaluate(() => {
    const canvas = window.__renderer.domElement;
    window.qaLostCount = 0;
    window.qaRestoreCount = 0;
    canvas.addEventListener('webglcontextlost', () => window.qaLostCount++);
    canvas.addEventListener('webglcontextrestored', () => {
      window.qaRestoreCount++;
      window.qaTime = performance.now() + 1000 / 60;
      window.qaFrame(window.qaTime);
      window.qaRestoredScan = window.__dbgState().wind.scanTime;
    });
    window.qaLoss = window.__renderer.getContext().getExtension('WEBGL_lose_context');
    if (!window.qaLoss) return false;
    window.qaLoss.loseContext();
    return true;
  });
  assert.equal(supported, true, 'WEBGL_lose_context must be available');
  await page.waitForFunction(() => window.qaLostCount === 1);
  await step(120);
  const lostState = await state();
  close(lostState.wind.scanTime, beforeLoss.wind.scanTime, 0);
  await page.waitForTimeout(250);
  await page.evaluate(() => window.qaLoss.restoreContext());
  await page.waitForFunction(() => window.qaRestoreCount === 1, { timeout: 30000 });
  const afterRestore = await state();
  close(afterRestore.wind.scanTime - lostState.wind.scanTime, 1 / 60, .001);
  for (const key of ['enabled', 'paused', 'showField', 'overviewActive', 'geometryIds', 'materialIds']) {
    assert.deepEqual(afterRestore.wind[key], beforeLoss.wind[key]);
  }
  const rendering = await page.evaluate(() => {
    const renderer = window.__renderer;
    renderer.render = window.qaRender;
    window.__render();
    const gl = renderer.getContext();
    gl.finish();
    const bytes = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    const visibleChannels = bytes.reduce((sum, value, index) => sum + (index % 4 !== 3 && value > 0), 0);
    renderer.render = () => {};
    return { contextLost: gl.isContextLost(), glError: gl.getError(), visibleChannels,
      calls: renderer.info.render.calls };
  });
  assert.equal(rendering.contextLost, false);
  assert.equal(rendering.glError, 0);
  assert.ok(rendering.visibleChannels > 0);
  report.results.contextRestore = { lostFrames: 120, lostScanDelta: 0,
    restoredScanDelta: afterRestore.wind.scanTime - lostState.wind.scanTime,
    stateAndResourceIdsPreserved: true, rendering };

  report.results.depth = await page.evaluate(async () => {
    const THREE = await import('/node_modules/.vite/deps/three.js');
    const { createSolarWindVisuals } = await import('/src/solar-wind-visuals.js');
    const renderer = window.__renderer, deferred = renderer.render;
    renderer.render = window.qaRender;
    const originalSize = renderer.getSize(new THREE.Vector2());
    renderer.setSize(640, 400);
    const gl = renderer.getContext();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0);
    const camera = new THREE.PerspectiveCamera(50, 640 / 400, .01, 200);
    const scan = createSolarWindVisuals({ scene, captureMode: true });
    const material = new THREE.MeshBasicMaterial({ color: 0, depthWrite: true, depthTest: true });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material);
    scene.add(sphere);
    sphere.visible = false;
    const projected = new THREE.Vector3(), sample = new THREE.Vector3();
    const readPatch = target => {
      projected.copy(target).project(camera);
      const x = Math.round((projected.x * .5 + .5) * gl.drawingBufferWidth);
      const y = Math.round((projected.y * .5 + .5) * gl.drawingBufferHeight);
      const bytes = new Uint8Array(11 * 11 * 4);
      gl.readPixels(x - 5, y - 5, 11, 11, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      return bytes;
    };
    const capture = target => { renderer.render(scene, camera); gl.finish(); return readPatch(target); };
    const difference = (a, b) => a.reduce((maximum, value, i) => Math.max(maximum, Math.abs(value - b[i])), 0);
    const output = {};
    for (const [name, overview] of [['solar-wind-particles', false], ['solar-wind-local-arrows', false],
      ['solar-wind-overview-markers', true], ['solar-wind-parker-field', true]]) {
      camera.position.set(...(overview ? [0, 50, 20] : [5, 1, 5]));
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      scan.update(camera, { enabled: true, fade: 1, paused: true, scanTime: 12,
        flightView: !overview, overviewActive: overview, showField: true,
        width: 640, height: 400, pixelRatio: 1, quality: 'high', sunPosition: new THREE.Vector3() });
      const layer = scene.getObjectByName(name);
      for (const child of scan.group.children) child.visible = child === layer;
      const instanced = layer.geometry.isInstancedBufferGeometry;
      const positions = instanced ? layer.geometry.attributes.windHead : layer.geometry.attributes.position;
      const alpha = layer.geometry.attributes.windAlpha;
      const overviewMarkers = name === 'solar-wind-overview-markers';
      const stride = instanced ? 1 : name.includes('arrows') ? 6 : 2;
      const count = instanced ? layer.geometry.instanceCount : layer.geometry.drawRange.count;
      // The combined overview draw contains both points and arrows. Isolate its
      // arrows so that their depth proof is independent of nearby point pixels.
      if (overviewMarkers) {
        for (let i = 0; i < count; i++) {
          if (layer.geometry.attributes.windShape.getX(i) < 0.5) alpha.setX(i, 0);
        }
        alpha.needsUpdate = true;
      }
      let target = null, bestAlpha = -1;
      for (let i = 0; i < count; i += stride) {
        if (alpha.getX(i) <= 0) continue;
        sample.fromBufferAttribute(positions, i);
        if (overviewMarkers) {
          sample.add(new THREE.Vector3().fromBufferAttribute(layer.geometry.attributes.windTail, i)).multiplyScalar(.5);
        } else if (stride > 1) {
          sample.add(new THREE.Vector3().fromBufferAttribute(positions, i + 1)).multiplyScalar(.5);
        }
        projected.copy(sample).project(camera);
        if (Math.abs(projected.x) < .8 && Math.abs(projected.y) < .8 && projected.z > -1 && projected.z < 1
            && alpha.getX(i) > bestAlpha) {
          bestAlpha = alpha.getX(i); target = sample.clone();
        }
      }
      if (!target) throw new Error(`No visible sample in ${name}`);
      const direction = target.clone().sub(camera.position).normalize();
      const distance = camera.position.distanceTo(target);
      const radiusAt = d => d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 20 / 400;
      sphere.visible = false;
      layer.visible = true; const unobscured = capture(target);
      layer.visible = false; const empty = capture(target);
      const clearDifference = difference(unobscured, empty);
      // Sphere sits behind the candidate, so the scan must stay visible.
      sphere.visible = true;
      const behindDistance = distance * 1.25;
      sphere.position.copy(camera.position).addScaledVector(direction, behindDistance);
      sphere.scale.setScalar(radiusAt(behindDistance));
      layer.visible = true; const frontShown = capture(target);
      layer.visible = false; const frontHidden = capture(target);
      // Sphere sits in front of the candidate and should fully occlude it.
      const foregroundDistance = distance * .5;
      sphere.position.copy(camera.position).addScaledVector(direction, foregroundDistance);
      sphere.scale.setScalar(radiusAt(foregroundDistance));
      layer.visible = true; const behindShown = capture(target);
      layer.visible = false; const behindHidden = capture(target);
      output[name] = { target: target.toArray(), sampleAlpha: bestAlpha, clearDifference,
        inFrontDifference: difference(frontShown, frontHidden),
        occludedDifference: difference(behindShown, behindHidden),
        depthTest: layer.material.depthTest, depthWrite: layer.material.depthWrite };
      sphere.visible = false;
    }
    scan.dispose(); sphere.geometry.dispose(); material.dispose();
    renderer.setSize(originalSize.x, originalSize.y);
    window.__render();
    renderer.render = deferred;
    return output;
  });
  for (const [name, result] of Object.entries(report.results.depth)) {
    assert.ok(result.clearDifference > 0, `${name}: sample must be visible`);
    assert.ok(result.inFrontDifference > 0, `${name}: scan must render in front of a sphere`);
    assert.equal(result.occludedDifference, 0, `${name}: opaque foreground sphere must hide scan`);
    assert.equal(result.depthTest, true);
    assert.equal(result.depthWrite, false);
  }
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
