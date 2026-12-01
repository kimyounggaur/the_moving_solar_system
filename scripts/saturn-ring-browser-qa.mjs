// Run against a stable Vite development server. Set QA_BASELINE_URL to the
// baseline production build for canvas regression comparisons.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium: driver } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const bundled = process.env.CHROMIUM_MODULE
  ? (await import(pathToFileURL(process.env.CHROMIUM_MODULE))).default : null;
const browser = await driver.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || await bundled?.executablePath(),
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'],
});
const url = process.env.QA_URL || 'http://127.0.0.1:4780';
const baselineURL = process.env.QA_BASELINE_URL;
const output = process.env.QA_OUTPUT_DIR || '/tmp/saturn-qa';
await mkdir(output, { recursive: true });
const report = {
  date: new Date().toISOString(), browser: await browser.version(), results: {}, errors: [],
  limitations: [
    'Mobile checks use Chromium viewport and trusted touch emulation. Physical Android/iOS devices were not used.',
    'Controlled callbacks advance the existing app at60Hz; native WebGL renders the screenshots and pixel comparisons.',
  ],
};
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const state = page => page.evaluate(() => window.__dbgState());
const detail = async page => (await state(page)).saturnDetail;
const cueTotal = value => Object.values(value.audio.cueCounts).reduce((sum, count) => sum + count, 0);

async function fresh({ width = 1100, height = 760, mobile = false, capture = false,
  reducedMotion = 'no-preference', base = url } = {}) {
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: 1, reducedMotion,
    hasTouch: mobile, isMobile: mobile,
  });
  const page = await context.newPage();
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') report.errors.push(message.text());
  });
  if (!capture) {
    await page.addInitScript(() => {
      let renderer;
      Object.defineProperty(window, '__renderer', {
        configurable: true, get: () => renderer,
        set(value) {
          renderer = value;
          value.setAnimationLoop = callback => { if (callback) window.qaFrame = callback; };
        },
      });
    });
  }
  await page.goto(base + '/' + (capture ? '?capture&t=12' : ''));
  if (capture) {
    await page.waitForFunction(() => window.__SCENE_READY__, { timeout: 90000 });
  } else {
    await page.locator('#introGo.show').waitFor({ timeout: 90000 });
    if (mobile) await page.locator('#introGo').tap(); else await page.locator('#introGo').click();
    await page.waitForFunction(() => !document.querySelector('#intro'));
    await page.evaluate(() => {
      window.qaTime = performance.now();
      window.qaRender = window.__renderer.render;
      window.__renderer.render = () => {};
    });
  }
  await page.waitForLoadState('networkidle');
  return page;
}
async function step(page, count = 1, dt = 1 / 60) {
  return page.evaluate(({ count, dt }) => {
    for (let index = 0; index < count; index++) {
      window.qaTime = Math.max(window.qaTime, performance.now()) + dt * 1000;
      window.qaFrame(window.qaTime);
    }
    return window.__dbgState();
  }, { count, dt });
}
async function render(page, filename) {
  await page.evaluate(() => {
    const renderer = window.__renderer;
    const deferred = renderer.render;
    if (window.qaRender) renderer.render = window.qaRender;
    window.__render();
    renderer.render = deferred;
  });
  if (filename) await page.screenshot({ path: output + '/' + filename });
}
async function pixels(page) {
  return page.evaluate(async () => {
    const renderer = window.__renderer;
    const deferred = renderer.render;
    if (window.qaRender) renderer.render = window.qaRender;
    window.__render();
    renderer.render = deferred;
    const gl = renderer.getContext();
    const bytes = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return {
      hash: [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join(''),
      calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
    };
  });
}
async function stablePixels(page) {
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() => !document.getElementById('load-status')?.textContent, { timeout: 30000 });
  let previous = await pixels(page);
  for (let attempt = 0; attempt < 12; attempt++) {
    await pause(80);
    const next = await pixels(page);
    if (next.hash === previous.hash) return next;
    previous = next;
  }
  throw new Error('Selected texture did not settle');
}
async function openDetails(page) {
  if (!(await page.locator('#panel').isVisible())) await page.locator('#details').click();
}
async function enterClose(page, { mobile = false, sound = false } = {}) {
  await page.locator('#planet-list [data-id="saturn"]').click();
  await step(page);
  await openDetails(page);
  const button = page.locator('[data-hl="saturn-ring-close"]');
  await pause(100);
  const before = await state(page);
  if (mobile) await button.tap(); else await button.click();
  await step(page);
  await pause(300);
  const after = await state(page);
  assert.equal(after.viewMode, 4);
  assert.equal(after.targetId, 'saturn');
  assert.deepEqual(after.shipPosition, before.shipPosition);
  if (sound) {
    assert.equal(after.audio.cueCounts.observation - before.audio.cueCounts.observation, 1);
    assert.equal(cueTotal(after) - cueTotal(before), 1);
  }
  if (mobile) assert.equal(await page.locator('#panel').isVisible(), false);
  return after;
}
function assertSafe(value) {
  assert.ok(value.cameraLocal?.[1] >= .065 - 1e-8, JSON.stringify(value.cameraLocal));
}

try {
  if (!process.env.QA_CAPTURE_ONLY && !process.env.QA_FOCUSED) {
    const page = await fresh();
    let current = await state(page);
    assert.equal(current.viewMode, 1);
    assert.equal(current.targetId, 'moon');
    assert.equal(current.audio.contextCount, 0);
    await page.locator('#audio-toggle').click();
    await page.waitForFunction(() => window.__dbgState().audio.active);
    await enterClose(page, { sound: true });
    assertSafe(await detail(page));
    await render(page, 'desktop-close.png');
    report.results.closeEntry = { oneCue: true, targetRetained: true, shipRetained: true, state: await detail(page) };
    await page.mouse.move(460, 340);
    await page.mouse.down();
    await page.mouse.move(490, 680, { steps: 16 });
    await page.mouse.up();
    await step(page, 30);
    assertSafe(await detail(page));
    await page.mouse.wheel(0, -2200);
    await step(page, 30);
    assertSafe(await detail(page));
    await render(page, 'desktop-drag-zoom.png');
    report.results.cameraSafety = { dragAndWheel: true, state: await detail(page) };
    for (const key of ['1', '2', '3', '4', '1']) {
      await page.locator('#viewport').focus();
      const before = await state(page);
      await page.keyboard.press(key);
      current = await state(page);
      assert.equal(current.targetId, 'saturn');
      assert.deepEqual(current.shipPosition, before.shipPosition);
      await step(page, 3);
    }
    report.results.modePreservation = '1→2→3→4→1 retains Saturn and exact immediate ship position.';
    await page.evaluate(() => window.__views.saturnClose());
    await step(page);
    if (await page.locator('#panel').isVisible()) await page.locator('#close-panel').click();
    await page.locator('#pp').click();
    await step(page);
    const paused = await state(page);
    await step(page, 90);
    assert.equal((await state(page)).simOrbit, paused.simOrbit);
    await page.locator('#pp').click();
    await page.locator('#orb').click();
    await step(page, 90);
    assert.equal((await state(page)).simOrbit, paused.simOrbit);
    await page.locator('#orb').click();
    await page.locator('#spd').focus();
    await page.keyboard.press('Home');
    await step(page, 60);
    assert.equal((await state(page)).simOrbit, paused.simOrbit);
    await page.locator('#spd').focus();
    await page.keyboard.press('End');
    await step(page, 60);
    assert.ok((await state(page)).simOrbit > paused.simOrbit);
    report.results.clock = { pause: true, orbitOff: true, zeroSpeed: true, fourSpeed: true };
    await page.locator('#planet-list [data-id="earth"]').click();
    await step(page);
    await openDetails(page);
    assert.equal(await page.locator('[data-hl="saturn-ring-close"]').count(), 0);
    report.results.panelScope = true;
    await page.close();

    for (const [width, height] of [[390, 844], [320, 568]]) {
      const mobile = await fresh({ width, height, mobile: true });
      await mobile.locator('#audio-toggle').tap();
      await mobile.waitForFunction(() => window.__dbgState().audio.active);
      await enterClose(mobile, { mobile: true, sound: true });
      assertSafe(await detail(mobile));
      await render(mobile, `mobile-${width}-close.png`);
      const cdp = await mobile.context().newCDPSession(mobile);
      const centerX = width / 2;
      const centerY = Math.min(height * .4, 230);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [
        { x: centerX - 35, y: centerY }, { x: centerX + 35, y: centerY },
      ] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [
        { x: centerX - 65, y: centerY }, { x: centerX + 65, y: centerY },
      ] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await step(mobile, 30);
      assertSafe(await detail(mobile));
      await mobile.setViewportSize({ width: 844, height: 390 });
      await step(mobile);
      assertSafe(await detail(mobile));
      await render(mobile, `mobile-${width}-landscape.png`);
      report.results['mobile' + width] = { pinch: true, rotation: true, state: await detail(mobile) };
      await mobile.close();
    }
  }

  const capture = await fresh({ width: 640, height: 400, capture: true, reducedMotion: 'reduce' });
  await capture.evaluate(() => { window.__views.saturnClose(); window.__seek(12); });
  await capture.waitForLoadState('networkidle');
  const first = await stablePixels(capture);
  const firstState = await detail(capture);
  await capture.evaluate(() => { window.__views.saturnClose(); window.__seek(12); });
  const second = await stablePixels(capture);
  assert.equal(first.hash, second.hash, JSON.stringify({ firstState, secondState: await detail(capture) }));
  report.results.closeCapture = { ...first, contextCount: (await state(capture)).audio.contextCount, state: firstState };
  await render(capture, 'capture-close.png');
  if (baselineURL) {
    const baseline = await fresh({ width: 640, height: 400, capture: true, reducedMotion: 'reduce', base: baselineURL });
    const compared = [];
    for (const view of ['moon', 'saturn', 'neptuneRings']) {
      for (const candidate of [baseline, capture]) {
        await candidate.evaluate(view => { window.__views[view](); window.__seek(12); }, view);
        await candidate.waitForLoadState('networkidle');
      }
      const before = await stablePixels(baseline);
      const after = await stablePixels(capture);
      assert.equal(before.hash, after.hash, JSON.stringify({ view, before, after }));
      compared.push({ view, hash: before.hash, calls: after.calls });
    }
    report.results.farBaseline = compared;
    await baseline.close();
  }
  await capture.evaluate(() => { window.__views.saturnClose(); window.__seek(12); });
  await stablePixels(capture);
  report.results.batchBounds = await capture.evaluate(() => {
    const records = [];
    for (let index = 0; index < 20; index++) {
      window.__views.saturn(); window.__render();
      const far = window.__dbgState().saturnDetail;
      window.__views.saturnClose(); window.__render();
      const near = window.__dbgState().saturnDetail;
      records.push({ farVisible: far.visible, solidCount: near.solidCount,
        dustCount: near.dustCount, geometryIds: near.geometryIds, materialIds: near.materialIds });
    }
    const renderer = window.__renderer;
    const ring = window.__scene.getObjectByName('saturn-ring-detail');
    window.__render(); const withDetail = renderer.info.render.calls;
    ring.visible = false;
    renderer.render(window.__scene, window.__camera);
    const withoutDetail = renderer.info.render.calls;
    ring.visible = true;
    return { records, withDetail, withoutDetail, addedCalls: withDetail - withoutDetail };
  });
  assert.ok(report.results.batchBounds.addedCalls <= 3);
  const initialBatch = report.results.batchBounds.records[0];
  for (const batch of report.results.batchBounds.records) {
    assert.equal(batch.farVisible, false);
    assert.ok(batch.solidCount <= 256 && batch.dustCount <= 1600);
    assert.deepEqual(batch.geometryIds, initialBatch.geometryIds);
    assert.deepEqual(batch.materialIds, initialBatch.materialIds);
  }
  report.results.brightness = await capture.evaluate(() => {
    const renderer = window.__renderer;
    const camera = window.__camera;
    const gl = renderer.getContext();
    const group = window.__scene.getObjectByName('saturn-ring-detail');
    const frame = group.parent;
    let baseRing;
    frame.traverse(object => { if (object.userData.detailMask) baseRing = object; });
    const Vector = camera.position.constructor;
    const localTarget = frame.worldToLocal(window.__controls.target.clone());
    const originalOffset = frame.worldToLocal(camera.position.clone()).sub(localTarget);
    const originalRender = renderer.render;
    const observations = [];
    for (const factor of [1, 1.6, 2.3]) {
      camera.position.copy(frame.localToWorld(localTarget.clone().addScaledVector(originalOffset, factor)));
      camera.lookAt(window.__controls.target);
      const levels = [];
      for (const shown of [false, true]) {
        renderer.render = function(scene, view) {
          const strength = baseRing.userData.detailMask.uniforms.saturnDetailStrength;
          const savedStrength = strength.value, savedVisible = group.visible;
          if (!shown) { strength.value = 0; group.visible = false; }
          originalRender.call(renderer, scene, view);
          strength.value = savedStrength; group.visible = savedVisible;
        };
        window.__render(); gl.finish();
        const center = window.__controls.target.clone().project(camera);
        const cx = Math.round((center.x + 1) * innerWidth / 2);
        const cy = Math.round((1 - center.y) * innerHeight / 2);
        const width = 100, height = 70;
        const x = Math.max(0, Math.min(gl.drawingBufferWidth - width, cx - width / 2));
        const y = Math.max(0, Math.min(gl.drawingBufferHeight - height, gl.drawingBufferHeight - cy - height / 2));
        const bytes = new Uint8Array(width * height * 4);
        gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
        let sum = 0;
        for (let index = 0; index < bytes.length; index += 4) {
          sum += .2126 * bytes[index] + .7152 * bytes[index + 1] + .0722 * bytes[index + 2];
        }
        levels.push(sum / (width * height));
      }
      observations.push({ factor, detail: window.__dbgState().saturnDetail.detail,
        baseLuminance: levels[0], detailedLuminance: levels[1], difference: levels[1] / levels[0] - 1 });
    }
    renderer.render = originalRender;
    camera.position.copy(frame.localToWorld(localTarget.clone().add(originalOffset)));
    camera.lookAt(window.__controls.target); window.__render();
    return observations;
  });
  for (const sample of report.results.brightness) assert.ok(Math.abs(sample.difference) <= .15, JSON.stringify(sample));
  report.results.renderTiming = await capture.evaluate(() => {
    const renderer = window.__renderer;
    const camera = window.__camera;
    const gl = renderer.getContext();
    const group = window.__scene.getObjectByName('saturn-ring-detail');
    const frame = group.parent;
    let baseRing;
    frame.traverse(object => { if (object.userData.detailMask) baseRing = object; });
    const target = window.__controls.target.clone();
    const localTarget = frame.worldToLocal(target.clone());
    const localOffset = frame.worldToLocal(camera.position.clone()).sub(localTarget);
    const originalRender = renderer.render;
    const observations = [];
    for (const shown of [false, true, true, false]) {
      renderer.render = function(scene, view) {
        const strength = baseRing.userData.detailMask.uniforms.saturnDetailStrength;
        const savedStrength = strength.value, savedVisible = group.visible;
        if (!shown) { strength.value = 0; group.visible = false; }
        originalRender.call(renderer, scene, view);
        strength.value = savedStrength; group.visible = savedVisible;
      };
      const cpu = [], completed = [];
      for (let index = -10; index < 120; index++) {
        const offset = localOffset.clone();
        offset.z += Math.sin(index / 119 * Math.PI * 2) * .015;
        camera.position.copy(frame.localToWorld(localTarget.clone().add(offset)));
        camera.lookAt(target);
        const start = performance.now(); window.__render(); const submitted = performance.now(); gl.finish();
        if (index >= 0) { cpu.push(submitted - start); completed.push(performance.now() - start); }
      }
      cpu.sort((a,b) => a-b); completed.sort((a,b) => a-b);
      observations.push({ shown, cpuMedian: cpu[60], cpuP95: cpu[114], completedMedian: completed[60], completedP95: completed[114] });
    }
    renderer.render = originalRender;
    return { rendersPerBlock: 120, order: 'off/on/on/off', observations };
  });
  await capture.evaluate(() => { window.__views.saturnClose(); window.__seek(12); });
  report.results.depthProbe = await capture.evaluate(() => {
    const scene = window.__scene, camera = window.__camera, renderer = window.__renderer;
    const gl = renderer.getContext();
    const group = scene.getObjectByName('saturn-ring-detail');
    const frame = group.parent;
    const ice = scene.getObjectByName('saturn-ring-ice');
    const rock = scene.getObjectByName('saturn-ring-rock');
    const dust = scene.getObjectByName('saturn-ring-dust');
    let baseRing;
    frame.traverse(object => { if (object.userData.detailMask) baseRing = object; });
    const Matrix = camera.matrixWorld.constructor;
    const Vector = camera.position.constructor;
    const savedMatrix = new Matrix(); ice.getMatrixAt(0, savedMatrix);
    const saved = { count: ice.count, group: group.visible, ice: ice.visible,
      rock: rock.visible, dust: dust.visible, base: baseRing.visible };
    const center = frame.getWorldPosition(new Vector());
    const direction = new Vector(0, .35, 2.6).normalize();
    camera.clearViewOffset();
    camera.position.copy(frame.localToWorld(direction.clone().multiplyScalar(2.6)));
    camera.lookAt(center); camera.updateMatrixWorld();
    baseRing.visible = false; group.visible = false;
    function read() {
      renderer.render(scene, camera); gl.finish();
      const values = new Uint8Array(7 * 7 * 4);
      gl.readPixels(Math.round(gl.drawingBufferWidth / 2) - 3,
        Math.round(gl.drawingBufferHeight / 2) - 3, 7, 7, gl.RGBA, gl.UNSIGNED_BYTE, values);
      return values;
    }
    const background = read();
    group.visible = true; ice.visible = true; rock.visible = false; dust.visible = false; ice.count = 1;
    const differences = [];
    for (const sign of [1, -1]) {
      const transform = new Matrix().makeScale(.03, .03, .03);
      transform.setPosition(direction.clone().multiplyScalar(.8 * sign));
      ice.setMatrixAt(0, transform); ice.instanceMatrix.needsUpdate = true;
      const values = read();
      differences.push(Math.max(...values.map((value, index) => Math.abs(value - background[index]))));
    }
    ice.setMatrixAt(0, savedMatrix); ice.instanceMatrix.needsUpdate = true;
    ice.count = saved.count; group.visible = saved.group; ice.visible = saved.ice;
    rock.visible = saved.rock; dust.visible = saved.dust; baseRing.visible = saved.base;
    window.__views.saturnClose(); window.__render();
    return { frontDifference: differences[0], behindBodyDifference: differences[1],
      method: 'One existing ice instance temporarily placed at front/back diagnostic positions.' };
  });
  assert.ok(report.results.depthProbe.frontDifference > 0);
  assert.equal(report.results.depthProbe.behindBodyDifference, 0);
  const beforeLoss = await detail(capture);
  const lost = await capture.evaluate(() => {
    const extension = window.__renderer.getContext().getExtension('WEBGL_lose_context');
    if (!extension) return false;
    window.qaLoss = extension; extension.loseContext(); return true;
  });
  if (lost) {
    await pause(150);
    await capture.evaluate(() => window.qaLoss.restoreContext());
    await pause(450);
    await render(capture);
    const restored = await detail(capture);
    assert.deepEqual(restored.geometryIds, beforeLoss.geometryIds);
    assert.deepEqual(restored.materialIds, beforeLoss.materialIds);
    assertSafe(restored);
  }
  report.results.webglRestore = { actualLoss: lost, stableResources: true };
  const motion = await fresh({ width: 640, height: 400, capture: true, reducedMotion: 'no-preference' });
  await motion.evaluate(() => { window.__views.saturnClose(); window.__seek(12); });
  const moving = await detail(motion);
  await capture.evaluate(() => { window.__views.saturnClose(); window.__seek(12); });
  const reduced = await detail(capture);
  assert.deepEqual(moving.solidIds, reduced.solidIds);
  assert.deepEqual(moving.positions, reduced.positions);
  assert.notDeepEqual(moving.spins, reduced.spins);
  report.results.reducedMotion = { orbitPositionsIdentical: true, selfRotationDifferent: true };
  await motion.close();
  await capture.close();
  assert.deepEqual(report.errors, []);
} finally {
  await browser.close();
  await writeFile(output + '/results.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
