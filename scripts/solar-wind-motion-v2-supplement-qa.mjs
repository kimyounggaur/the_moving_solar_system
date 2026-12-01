// Supplemental v2 evidence. QA_URL may be preview; QA_MODULE_URL must be Vite.
// QA_SECTIONS can select atlasDepth,dpr,initialize,memory,failedCapture,occlusion,videos,context.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.QA_URL || 'http://127.0.0.1:4788';
const moduleBase = process.env.QA_MODULE_URL || base;
const output = process.env.QA_OUTPUT_DIR || '/tmp/wind-v2-supplement';
const sections = new Set((process.env.QA_SECTIONS || 'atlasDepth,dpr,initialize,memory,failedCapture,occlusion,videos,context').split(','));
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--use-gl=angle',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'],
});
const report = { date: new Date().toISOString(), browser: await browser.version(), base, moduleBase,
  results: {}, errors: [], failures: {}, limitations: [
    'Chromium SwiftShader and emulated DPR; physical Android/iOS GPUs are not measured.',
    'Video frames represent 60Hz controlled simulation sampled at10fps, not measured real-time throughput.',
    'Initialization fault injection and isolated shader imports require the unminified Vite source route.',
    'Live DPR records the app-applied renderer ratio separately from emulated devicePixelRatio.',
  ] };
const state = page => page.evaluate(() => window.__dbgState());

async function enter(page, address = base, capture = false) {
  await page.goto(address + (capture ? '/?capture&t=12' : '/'));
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
}

async function fresh({ width = 960, height = 600, mobile = false, capture = false,
  failAtlas = false, initializeFault = false, address = base } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1,
    hasTouch: mobile, isMobile: mobile, reducedMotion: capture ? 'reduce' : 'no-preference' });
  const page = await context.newPage();
  const atlasRequests = [];
  page.on('request', request => { if (request.url().includes('wind-masks-v2.png')) atlasRequests.push(request.url()); });
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !(failAtlas && /404|Failed to load resource/.test(message.text()))) report.errors.push(message.text());
  });
  if (failAtlas) await page.route('**/wind-masks-v2.png', route => route.fulfill({ status: 404, body: 'QA missing atlas' }));
  if (initializeFault) await page.route('**/src/solar-wind-visuals.js*', async route => {
    const response = await route.fetch();
    const text = await response.text();
    assert.ok(text.includes('function initialize() {'), 'The initialization fault must target the actual initialize function.');
    const headers = { ...response.headers(), 'cache-control': 'no-store' };
    delete headers.etag;
    await route.fulfill({ status: response.status(), headers, body: text.replace('function initialize() {',
      "function initialize() { throw new Error('QA_INITIALIZE_FAILURE');") });
  });
  if (!capture) await page.addInitScript(() => {
    let renderer;
    Object.defineProperty(window, '__renderer', { configurable: true, get: () => renderer, set(value) {
      renderer = value;
      value.setAnimationLoop = callback => { if (callback) window.qaFrame = callback; };
    } });
  });
  await enter(page, address, capture);
  return { context, page, atlasRequests };
}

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
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.qaTime = performance.now(); });
}
async function render(page, name, finish = true) {
  const value = await page.evaluate(finish => {
    const renderer = window.__renderer;
    const deferred = renderer.render;
    renderer.render = window.qaRender || renderer.render;
    window.__render();
    const gl = renderer.getContext();
    if (finish) gl.finish();
    const value = { glError: gl.getError(), contextLost: gl.isContextLost(), calls: renderer.info.render.calls,
      memory: { ...renderer.info.memory }, programs: renderer.info.programs?.length };
    renderer.render = deferred;
    return value;
  }, finish);
  assert.equal(value.glError, 0);
  assert.equal(value.contextLost, false);
  if (name) await page.screenshot({ path: `${output}/${name}.png`, animations: 'disabled' });
  return value;
}
async function key(page, key) { await page.locator('#viewport').focus(); await page.keyboard.press(key); }
async function toggle(page) {
  if (!await page.locator('#wind-toggle').isVisible()) await page.locator('#flight-tools-toggle').click();
  await page.locator('#wind-toggle').click();
  if (await page.locator('#flight-tools-toggle').getAttribute('aria-expanded') === 'true') await page.locator('#flight-tools-toggle').click();
}
async function pauseWorld(page) {
  const pause = page.locator('#pp');
  if (!(await pause.innerText()).includes('일시정지')) return;
  if (!await pause.isVisible()) await page.locator('#flight-tools-toggle').click();
  await pause.click();
  if (await page.locator('#flight-tools-toggle').getAttribute('aria-expanded') === 'true') await page.locator('#flight-tools-toggle').click();
}
async function enable(page) {
  if (!(await state(page)).wind.enabled) await toggle(page);
  await resetClock(page);
  await step(page, 30);
  await page.waitForFunction(() => window.__dbgState().wind.atlas?.status === 'ready', undefined, { timeout: 15000 });
  await render(page);
}
async function frozenHeads(page) {
  return page.evaluate(() => {
    const object = window.__scene.getObjectByName('solar-wind-particles');
    return Array.from(object.geometry.attributes.windHead.array.subarray(0, object.geometry.instanceCount * 3));
  });
}
async function stableHash(page) {
  await page.waitForLoadState('networkidle');
  const hash = () => page.evaluate(async () => {
    window.__render();
    const gl = window.__renderer.getContext();
    gl.finish();
    const bytes = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, '0')).join('');
  });
  let previous = await hash();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(100);
    const next = await hash();
    if (previous === next) return next;
    previous = next;
  }
  throw new Error('Capture pixels did not settle.');
}

async function prepareModules(page) {
  await page.evaluate(async address => {
    const materialsUrl = `${address}/src/solar-wind-materials.js`;
    const source = await (await fetch(materialsUrl)).text();
    const dependency = source.match(/from ["']([^"']*three\.js[^"']*)["']/)?.[1];
    if (!dependency) throw new Error('Cannot locate the Vite Three dependency URL.');
    window.qaTHREE = await import(new URL(dependency, materialsUrl).href);
    window.qaMaterials = await import(materialsUrl);
  }, moduleBase);
}

async function readyAtlasDepth() {
  const fixture = await fresh();
  try {
    await enable(fixture.page);
    await prepareModules(fixture.page);
    const result = await markerDepth(fixture.page);
    for (const [name, sample] of Object.entries(result.layers)) {
      assert.ok(sample.clearDifference > 0, `${name} loaded atlas visible`);
      assert.ok(sample.inFrontDifference > 0, `${name} loaded atlas foreground`);
      assert.equal(sample.occludedDifference, 0, `${name} loaded atlas occluded`);
    }
    assert.ok(result.contact.behindDifference > 0);
    assert.equal(result.contact.frontDifference, 0);
    assert.ok(result.nearCases.every(sample => sample.error === 0));
    assert.equal(result.atlasReady, 1);
    return result;
  } finally { await fixture.context.close(); }
}

async function markerDepth(page) {
  return page.evaluate(async () => {
    const THREE = window.qaTHREE;
    const { createWindMarkerBatch } = window.qaMaterials;
    const source = window.__scene.getObjectByName('solar-wind-particles');
    const atlas = { uniforms: { windAtlas: source.material.uniforms.windAtlas, windAtlasReady: source.material.uniforms.windAtlasReady } };
    if (atlas.uniforms.windAtlasReady.value !== 1) throw new Error('Expected shared ready atlas');
    const renderer = window.__renderer;
    const savedRender = renderer.render;
    if (window.qaRender) renderer.render = window.qaRender;
    const savedSize = renderer.getSize(new THREE.Vector2());
    renderer.setSize(640, 400);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0);
    const camera = new THREE.PerspectiveCamera(50, 1.6, .01, 100);
    camera.position.set(0, 0, 2);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const marker = createWindMarkerBatch('qa-depth-marker', 1, { atlas });
    marker.geometry.instanceCount = 1;
    const attributes = marker.geometry.attributes;
    attributes.windHead.setXYZ(0, .03, 0, 0);
    attributes.windTail.setXYZ(0, -.03, 0, -.015);
    attributes.windSize.setX(0, 3);
    attributes.windAlpha.setX(0, .95);
    attributes.windShape.setX(0, 0);
    attributes.windTrail.setX(0, .35);
    marker.material.uniforms.visibility.value = 1;
    marker.material.uniforms.viewport.value.set(640, 400);
    marker.material.uniforms.cameraNear.value = .01;
    scene.add(marker);
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32),
      new THREE.MeshBasicMaterial({ color: 0 }));
    scene.add(sphere);
    sphere.visible = false;
    const gl = renderer.getContext();
    let patchSize = 11;
    const readPatch = target => {
      const projected = target.clone().project(camera);
      const x = Math.round((projected.x + 1) * gl.drawingBufferWidth / 2);
      const y = Math.round((projected.y + 1) * gl.drawingBufferHeight / 2);
      const half = Math.floor(patchSize / 2);
      const bytes = new Uint8Array(patchSize * patchSize * 4);
      gl.readPixels(x - half, y - half, patchSize, patchSize, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      return bytes;
    };
    const capture = target => {
      renderer.render(scene, camera);
      gl.finish();
      return readPatch(target);
    };
    const difference = (a, b) => a.reduce((maximum, value, index) =>
      Math.max(maximum, Math.abs(value - b[index])), 0);
    const results = {};
    for (const name of ['core', 'trail', 'overview-arrow']) {
      patchSize = name === 'trail' ? 3 : 11;
      attributes.windShape.setX(0, name === 'overview-arrow' ? 1 : 0);
      attributes.windShape.needsUpdate = true;
      const target = name === 'core' ? new THREE.Vector3(.03, 0, 0)
        : new THREE.Vector3(0, 0, -.0075);
      const direction = target.clone().sub(camera.position).normalize();
      const distance = target.distanceTo(camera.position);
      sphere.visible = false;
      marker.visible = true;
      const clearShown = capture(target);
      marker.visible = false;
      const clearHidden = capture(target);
      sphere.visible = true;
      const placeSphere = factor => {
        const depth = distance * factor;
        sphere.position.copy(camera.position).addScaledVector(direction, depth);
        sphere.scale.setScalar(depth * Math.tan(Math.PI * 50 / 360) * 20 / 400);
      };
      placeSphere(1.25);
      marker.visible = true;
      const frontShown = capture(target);
      marker.visible = false;
      const frontHidden = capture(target);
      placeSphere(.5);
      marker.visible = true;
      const hiddenShown = capture(target);
      marker.visible = false;
      const hiddenHidden = capture(target);
      results[name] = {
        clearDifference: difference(clearShown, clearHidden),
        inFrontDifference: difference(frontShown, frontHidden),
        occludedDifference: difference(hiddenShown, hiddenHidden),
      };
    }
    sphere.visible = false;
    marker.visible = true;
    attributes.windShape.setX(0, 0);
    attributes.windShape.needsUpdate = true;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: 0 }));
    scene.add(plane);
    const contactTarget = new THREE.Vector3(.03, 0, 0);
    patchSize = 3;
    plane.position.z = -.0002;
    const contactBehind = capture(contactTarget);
    marker.visible = false;
    const contactBehindEmpty = capture(contactTarget);
    marker.visible = true;
    plane.position.z = .0002;
    const contactFront = capture(contactTarget);
    marker.visible = false;
    const contactFrontEmpty = capture(contactTarget);
    const contact = { gap: .0002,
      behindDifference: difference(contactBehind, contactBehindEmpty),
      frontDifference: difference(contactFront, contactFrontEmpty) };
    plane.visible = false;
    const nearCases = [];
    for (const [headZ, tailZ] of [[1.995, 0], [0, 1.995], [1.5, 1.5], [0, 0]]) {
      attributes.windHead.setXYZ(0, 0, 0, headZ);
      attributes.windTail.setXYZ(0, 0, 0, tailZ);
      attributes.windHead.needsUpdate = true;
      attributes.windTail.needsUpdate = true;
      marker.visible = true;
      sphere.visible = false;
      renderer.render(scene, camera);
      gl.finish();
      nearCases.push({ headZ, tailZ, error: gl.getError() });
    }
    marker.geometry.dispose();
    marker.material.dispose();
    sphere.geometry.dispose();
    sphere.material.dispose();
    plane.geometry.dispose();
    plane.material.dispose();
    renderer.setSize(savedSize.x, savedSize.y);
    renderer.render = savedRender;
    return { layers: results, contact, nearCases, atlasReady: atlas.uniforms.windAtlasReady.value, borrowedAtlas: true };
  });
}


async function liveDpr() {
  const fixture = await fresh({ width: 390, height: 844, mobile: true });
  try {
    const { page } = fixture;
    await enable(page);
    await pauseWorld(page);
    await step(page, 120);
    await page.evaluate(() => { window.__windSet({ paused: true }); window.__windSeek(2); });
    await step(page, 1);
    await render(page);
    const before = await frozenHeads(page);
    const session = await fixture.context.newCDPSession(page);
    const samples = [];
    for (const dpr of [1, 2, 3, 1]) {
      await session.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844,
        deviceScaleFactor: dpr, mobile: true, screenWidth: 390, screenHeight: 844 });
      await page.waitForFunction(expected => devicePixelRatio === expected, dpr, { timeout: 5000 });
      await page.evaluate(() => window.dispatchEvent(new Event('resize')));
      await step(page, 2);
      await render(page);
      const sample = await page.evaluate(() => {
        const renderer = window.__renderer, canvas = renderer.domElement;
        const object = window.__scene.getObjectByName('solar-wind-particles');
        return { deviceDpr: devicePixelRatio, appliedDpr: renderer.getPixelRatio(),
          css: [canvas.clientWidth, canvas.clientHeight], buffer: [canvas.width, canvas.height],
          uniformViewport: object.material.uniforms.viewport.value.toArray(),
          geometryIds: window.__dbgState().wind.geometryIds, scanTime: window.__dbgState().wind.scanTime };
      });
      assert.equal(sample.deviceDpr, dpr);
      assert.deepEqual(sample.css, [390, 844]);
      assert.deepEqual(sample.uniformViewport, sample.css);
      assert.ok(Math.abs(sample.buffer[0] / sample.appliedDpr - 390) <= 1);
      assert.ok(Math.abs(sample.buffer[1] / sample.appliedDpr - 844) <= 1);
      assert.equal(sample.scanTime, 2);
      assert.deepEqual(await frozenHeads(page), before);
      if (samples.length) assert.deepEqual(sample.geometryIds, samples[0].geometryIds);
      // Playwright's screenshot viewport restoration can reset this CDP override.
      const screenshot = await session.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, fromSurface: true });
      await writeFile(`${output}/live-dpr-${dpr}-${samples.length}.png`, Buffer.from(screenshot.data, 'base64'));
      samples.push(sample);
    }
    await session.detach();
    return samples;
  } finally { await fixture.context.close(); }
}

async function initializationFailure() {
  const fixture = await fresh({ address: moduleBase, initializeFault: true });
  try {
    const { page } = fixture;
    await toggle(page);
    await resetClock(page);
    await step(page, 30);
    const failed = await state(page);
    assert.equal(failed.wind.enabled, false);
    assert.match(failed.wind.error, /준비하지 못했습니다/);
    assert.match(await page.locator('#wind-announcement').innerText(), /준비하지 못했습니다/);
    assert.equal(await page.locator('#wind-toggle').getAttribute('aria-pressed'), 'false');
    assert.equal(await page.locator('#wind-controls').isVisible(), false);
    assert.equal(fixture.atlasRequests.length, 0);
    const failedFrame = await render(page, 'initialize-failed');
    assert.ok(failedFrame.calls > 0);
    await key(page, '2');
    await step(page, 30);
    assert.equal((await state(page)).viewMode, 2);
    await page.unroute('**/src/solar-wind-visuals.js*');
    await enter(page, moduleBase);
    await enable(page);
    const recovered = await state(page);
    assert.equal(recovered.wind.error, null);
    assert.equal(recovered.wind.atlas.status, 'ready');
    return { message: failed.wind.error, failedFrame, navigationAfterFailure: true,
      recovery: 'reload with source fault removed', recovered: recovered.wind };
  } finally { await fixture.context.close(); }
}

async function resourcePlateau() {
  const fixture = await fresh();
  try {
    const { page } = fixture;
    await enable(page);
    await pauseWorld(page);
    const cycle = async () => {
      for (const view of ['2', '3', 'o', '1']) { await key(page, view); await step(page, 24); await render(page, undefined, false); }
      await toggle(page); await step(page, 25); await render(page, undefined, false);
      assert.equal((await state(page)).wind.drawCalls, 0);
      await toggle(page); await step(page, 25); await render(page, undefined, false);
    };
    for (let i = 0; i < 3; i++) await cycle();
    await page.waitForLoadState('networkidle');
    const warm = await render(page);
    const geometryIds = (await state(page)).wind.geometryIds;
    const samples = [];
    for (let i = 0; i < 20; i++) {
      await cycle();
      const sample = await render(page, undefined, false);
      assert.deepEqual(sample.memory, warm.memory, `GPU allocation plateau cycle${i + 1}`);
      assert.equal(sample.programs, warm.programs);
      assert.deepEqual((await state(page)).wind.geometryIds, geometryIds);
      samples.push({ cycle: i + 1, ...sample.memory, programs: sample.programs });
    }
    assert.equal(fixture.atlasRequests.length, 1);
    return { warmupCycles: 3, warm, geometryIds, atlasRequests: 1, samples };
  } finally { await fixture.context.close(); }
}

async function failedCapture() {
  const hashes = [];
  for (let i = 0; i < 2; i++) {
    const fixture = await fresh({ width: 640, height: 400, capture: true, failAtlas: true });
    try {
      await fixture.page.evaluate(() => {
        window.__windSet({ enabled: true, paused: true }); window.__overview(); window.__windSeek(2); window.__seek(12);
      });
      await fixture.page.waitForFunction(() => window.__dbgState().wind.atlas?.status === 'failed');
      const hash = await stableHash(fixture.page);
      await fixture.page.screenshot({ path: `${output}/failed-atlas-fixed-${i + 1}.png` });
      hashes.push({ hash, atlas: (await state(fixture.page)).wind.atlas });
    } finally { await fixture.context.close(); }
  }
  assert.equal(hashes[0].hash, hashes[1].hash);
  return { independentPages: 2, hashes };
}

async function realOcclusion() {
  const fixture = await fresh();
  try {
    const { page } = fixture;
    await enable(page);
    await prepareModules(page);
    await pauseWorld(page);
    await page.evaluate(() => window.__windSet({ paused: true }));
    const cases = [];
    for (const [name, view, body] of [['hull-chase2', '2', 'hull'], ['hull-chase3', '3', 'hull'], ['moon-limb', '4', 'moon']]) {
      await key(page, view);
      if (body === 'moon') await page.evaluate(() => window.__select('moon'));
      await step(page, 120);
      await render(page, `actual-${name}`);
      const result = await page.evaluate(kind => {
        const THREE = window.qaTHREE;
        const { createWindMarkerBatch } = window.qaMaterials;
        const scene = window.__scene, renderer = window.__renderer;
        const deferred = renderer.render;
        let camera;
        renderer.render = (_scene, activeCamera) => { camera = activeCamera; };
        window.__render();
        renderer.render = window.qaRender;
        scene.updateMatrixWorld(true);
        camera.updateMatrixWorld(true);
        let target;
        if (kind === 'hull') target = scene.getObjectByName('Survey vessel hull');
        else scene.traverse(object => {
          if (object.isMesh && object.userData.bodyId === kind && object.material.visible && !object.material.transparent) target = object;
        });
        if (!target) throw new Error(`Actual opaque mesh missing: ${kind}`);
        const material = target.material;
        if (!material.depthWrite || !material.depthTest || material.transparent) throw new Error(`Nonopaque target: ${kind}`);
        const source = scene.getObjectByName('solar-wind-particles');
        const atlas = { uniforms: { windAtlas: source.material.uniforms.windAtlas, windAtlasReady: source.material.uniforms.windAtlasReady } };
        const marker = createWindMarkerBatch('qa-actual-occlusion', 1, { atlas });
        const scan = scene.getObjectByName('solar-wind-scan');
        const scanVisible = scan.visible;
        scan.visible = false;
        scene.add(marker);
        marker.geometry.instanceCount = 1;
        const attributes = marker.geometry.attributes;
        attributes.windSize.setX(0, 4);
        attributes.windAlpha.setX(0, .95);
        marker.material.uniforms.visibility.value = 1;
        marker.material.uniforms.viewport.value.set(renderer.domElement.clientWidth, renderer.domElement.clientHeight);
        marker.material.uniforms.cameraNear.value = camera.near;
        const gl = renderer.getContext();
        const box = new THREE.Box3().setFromObject(target);
        const center = box.getCenter(new THREE.Vector3());
        const centerNdc = center.clone().project(camera);
        const projected = [];
        for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
          projected.push(new THREE.Vector3(x, y, z).project(camera));
        }
        const lowX = Math.max(-.95, Math.min(...projected.map(p => p.x)));
        const highX = Math.min(.95, Math.max(...projected.map(p => p.x)));
        const lowY = Math.max(-.95, Math.min(...projected.map(p => p.y)));
        const highY = Math.min(.95, Math.max(...projected.map(p => p.y)));
        const raycaster = new THREE.Raycaster();
        const candidates = [];
        // Moon samples prefer its solid limb; hull samples prefer its broad interior.
        const horizontal = kind === 'moon' ? [.86, .8, .74, .68, .6, .55, .5, .45, -.86, -.8, -.74, -.6, -.5] : [0, -.25, .25, -.5, .5, -.7, .7];
        for (const fx of horizontal) for (const fy of [0, -.25, .25, -.5, .5]) {
          candidates.push(new THREE.Vector2((lowX + highX) / 2 + fx * (highX - lowX) / 2,
            (lowY + highY) / 2 + fy * (highY - lowY) / 2));
        }
        let sample;
        try {
          for (const candidate of candidates) {
            const x = Math.round((candidate.x + 1) * gl.drawingBufferWidth / 2);
            const y = Math.round((candidate.y + 1) * gl.drawingBufferHeight / 2);
            const hits = [];
            for (let dx = -4; dx <= 4; dx++) for (let dy = -4; dy <= 4; dy++) {
              const point = new THREE.Vector2((x + dx + .5) / gl.drawingBufferWidth * 2 - 1,
                (y + dy + .5) / gl.drawingBufferHeight * 2 - 1);
              raycaster.setFromCamera(point, camera);
              const hit = raycaster.intersectObject(target, false)[0];
              if (hit) hits.push(hit.distance);
            }
            if (hits.length === 81) { sample = { x, y, candidate, nearest: Math.min(...hits), farthest: Math.max(...hits) }; break; }
          }
          if (!sample) throw new Error(`No fully opaque9x9 patch on actual ${kind}`);
          raycaster.setFromCamera(sample.candidate, camera);
          const direction = raycaster.ray.direction.clone();
          const margin = Math.max(box.getSize(new THREE.Vector3()).length() * .05, camera.near * .05);
          const read = () => {
            renderer.render(scene, camera); gl.finish();
            const bytes = new Uint8Array(7 * 7 * 4);
            gl.readPixels(sample.x - 3, sample.y - 3, 7, 7, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
            return bytes;
          };
          const captureAt = distance => {
            const head = camera.position.clone().addScaledVector(direction, distance);
            attributes.windHead.setXYZ(0, ...head.toArray());
            attributes.windTail.setXYZ(0, ...head.toArray());
            for (const attribute of Object.values(attributes)) attribute.needsUpdate = true;
            marker.visible = true; const shown = read();
            marker.visible = false; const hidden = read();
            const maximum = shown.reduce((max, value, i) => Math.max(max, Math.abs(value - hidden[i])), 0);
            return { maximum, shown: Array.from(shown), hidden: Array.from(hidden) };
          };
          const front = captureAt(Math.max(camera.near * 1.1, sample.nearest - margin));
          const behind = captureAt(sample.farthest + margin);
          return { body: kind, meshName: target.name, geometryId: target.geometry.id,
            materialId: material.id, worldMatrix: target.matrixWorld.toArray(),
            cameraPosition: camera.position.toArray(), cameraQuaternion: camera.quaternion.toArray(),
            pixel: [sample.x, sample.y], opaqueProbePixels: 81,
            hitDistances: [sample.nearest, sample.farthest], margin,
            projectedCenter: centerNdc.toArray(), atlasReady: atlas.uniforms.windAtlasReady.value,
            front, behind, glError: gl.getError() };
        } finally {
          scene.remove(marker);
          marker.geometry.dispose(); marker.material.dispose();
          scan.visible = scanVisible;
          renderer.render = deferred;
        }
      }, body);
      assert.ok(result.front.maximum > 0, `${name} foreground core must show`);
      assert.equal(result.behind.maximum, 0, `${name} opaque app geometry must hide core`);
      assert.equal(result.glError, 0);
      assert.equal(result.atlasReady, 1);
      cases.push({ name, ...result });
    }
    return cases;
  } finally { await fixture.context.close(); }
}

async function encodeFrames(directory, name, fps) {
  const target = `${output}/${name}.mp4`;
  const args = ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', `${directory}/%04d.png`,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-movflags', '+faststart', target];
  await new Promise((resolve, reject) => {
    const child = spawn(process.env.FFMPEG_EXECUTABLE || 'ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let error = '';
    child.stderr.on('data', text => { error += text; });
    child.once('error', reject);
    child.once('exit', code => code === 0 ? resolve() : reject(new Error(`ffmpeg ${code}: ${error}`)));
  });
  return target;
}

async function motionVideos() {
  const fixture = await fresh();
  try {
    const { page } = fixture;
    await enable(page);
    await pauseWorld(page);
    await page.locator('#viewport').focus();
    await page.keyboard.down('ArrowRight'); await step(page, 120); await page.keyboard.up('ArrowRight');
    await step(page, 60);
    await page.evaluate(() => window.__windSeek(2));
    const clips = [];
    for (const [name, duration, chase] of [['stationary-10s', 10, false], ['chase-forward-ascent-5s', 5, true]]) {
      if (chase) { await resetClock(page); await key(page, '2'); await resetClock(page); await step(page, 30); }
      await resetClock(page);
      const initial = await state(page);
      await page.evaluate(() => {
        const label = document.createElement('div'); label.id = 'qa-simulation-label';
        label.style.cssText = 'position:fixed;bottom:12px;left:12px;z-index:1000;padding:5px 8px;background:#000c;color:#fff;font:12px monospace;pointer-events:none';
        document.body.append(label);
      });
      if (chase) { await page.locator('#viewport').focus(); await page.keyboard.down('ArrowUp'); await page.keyboard.down('Space'); }
      const directory = `${output}/${name}-frames`;
      await mkdir(directory, { recursive: true });
      const samples = [];
      for (let i = 0; i < duration * 10; i++) {
        await step(page, 6);
        await page.evaluate(({ time, duration, chase }) => {
          document.querySelector('#qa-simulation-label').textContent =
            `${chase ? 'Forward + ascent' : 'Stationary'} | simulated ${time.toFixed(1)}/${duration}s | 10fps / controlled60Hz`;
        }, { time: (i + 1) / 10, duration, chase });
        await render(page, undefined, false);
        await page.screenshot({ path: `${directory}/${String(i).padStart(4, '0')}.png`, animations: 'disabled' });
        if (i % 10 === 0 || i === duration * 10 - 1) samples.push(await state(page));
      }
      if (chase) { await page.keyboard.up('ArrowUp'); await page.keyboard.up('Space'); }
      const final = await state(page);
      await page.screenshot({ path: `${output}/${name}-end.png`, animations: 'disabled' });
      await page.locator('#qa-simulation-label').evaluate(element => element.remove());
      assert.ok(Math.abs(final.wind.scanTime - initial.wind.scanTime - duration) < .001);
      const distance = Math.hypot(...final.shipPosition.map((value, i) => value - initial.shipPosition[i]));
      if (chase) {
        assert.ok(distance > .001);
        assert.ok(final.shipPosition[1] > initial.shipPosition[1]);
        assert.ok(samples.every(sample => sample.input.forward === 1 && sample.input.lift === 1));
      } else assert.ok(distance < .001, `Stationary ship drift${distance}`);
      const path = await encodeFrames(directory, name, 10);
      clips.push({ name, duration, fps: 10, simulationHz: 60, frames: duration * 10, path,
        scanDelta: final.wind.scanTime - initial.wind.scanTime, shipDisplacement: distance,
        start: initial, end: final, samples });
      await rm(directory, { recursive: true });
    }
    return clips;
  } finally { await fixture.context.close(); }
}

async function contextRestore() {
  // This fixture has its own fresh page and runs after all visual evidence.
  const fixture = await fresh();
  try {
    const { page } = fixture;
    await enable(page);
    await pauseWorld(page);
    await step(page, 120);
    await page.evaluate(() => { window.__windSet({ paused: true }); window.__windSeek(2); });
    await step(page, 1); await render(page);
    const before = await state(page), heads = await frozenHeads(page);
    const supported = await page.evaluate(() => {
      const canvas = window.__renderer.domElement;
      window.qaLost = 0; window.qaRestored = 0;
      canvas.addEventListener('webglcontextlost', () => window.qaLost++);
      canvas.addEventListener('webglcontextrestored', () => window.qaRestored++);
      window.qaLossExtension = window.__renderer.getContext().getExtension('WEBGL_lose_context');
      if (!window.qaLossExtension) return false;
      window.qaLossExtension.loseContext();
      return true;
    });
    assert.equal(supported, true);
    await page.waitForFunction(() => window.qaLost === 1, undefined, { timeout: 10000 });
    await step(page, 120);
    assert.equal((await state(page)).wind.scanTime, 2);
    await page.waitForTimeout(250);
    await page.evaluate(() => window.qaLossExtension.restoreContext());
    await page.waitForFunction(() => window.qaRestored === 1, undefined, { timeout: 15000 });
    await resetClock(page);
    await step(page, 1);
    const restoredFrame = await render(page, 'restored-context');
    const after = await state(page);
    for (const property of ['enabled', 'paused', 'showField', 'overviewActive', 'geometryIds', 'materialIds']) {
      assert.deepEqual(after.wind[property], before.wind[property]);
    }
    assert.equal(after.wind.atlas.status, 'ready');
    assert.deepEqual(await frozenHeads(page), heads);
    await page.locator('#wind-pause').click();
    await resetClock(page);
    const scanBeforeResume = (await state(page)).wind.scanTime;
    await step(page, 1); await render(page);
    const delta = (await state(page)).wind.scanTime - scanBeforeResume;
    assert.ok(Math.abs(delta - 1 / 60) < .001);
    return { lostFrames: 120, frozenScanTime: 2, resumedScanDelta: delta, restoredFrame,
      geometryIds: after.wind.geometryIds, atlas: after.wind.atlas };
  } finally { await fixture.context.close(); }
}

try {
  const checks = { atlasDepth: readyAtlasDepth, dpr: liveDpr, initialize: initializationFailure,
    memory: resourcePlateau, failedCapture, occlusion: realOcclusion, videos: motionVideos, context: contextRestore };
  for (const [name, check] of Object.entries(checks)) {
    if (!sections.has(name)) continue;
    console.log(JSON.stringify({ stage: name, started: new Date().toISOString() }));
    // Exit this own QA process if a native-driver call prevents Playwright returning.
    // Existing checkpoints preserve which sections were completed or left unverified.
    const watchdog = setTimeout(() => {
      report.passed = false;
      report.failures[name] = `Section exceeded${process.env.QA_SECTION_TIMEOUT_MS || 150000}ms; completion unverified.`;
      writeFileSync(`${output}/report.json`, JSON.stringify(report, null, 2));
      process.exit(2);
    }, Number(process.env.QA_SECTION_TIMEOUT_MS || 150000));
    try {
      report.results[name] = await check();
    } catch (error) {
      // A failed fixture requires diagnosis before being attributed to runtime code.
      report.failures[name] = error.stack;
      console.log(JSON.stringify({ stage: name, fixtureFailure: error.message }));
    } finally {
      clearTimeout(watchdog);
    }
    await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ stage: name, completed: new Date().toISOString() }));
  }
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.failures, {});
  report.passed = true;
} catch (error) {
  report.passed = false;
  report.failure = error.stack;
  process.exitCode = 1;
} finally {
  await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ passed: report.passed, errors: report.errors, failure: report.failure }));
  await browser.close();
}
