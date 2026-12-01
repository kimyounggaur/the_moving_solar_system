// Targeted surface QA. Browser dependencies remain outside the repository.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE
  || '/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.QA_URL || 'http://127.0.0.1:4800';
const output = process.env.QA_OUTPUT_DIR || '/tmp/pluto-surface-qa';
const baseline = process.env.QA_PHASE === 'baseline';
const mobile = process.env.QA_MOBILE_NOTE_ONLY === '1';
const preserved = process.env.QA_BASELINE_ASSETS || '/tmp/pluto-surface-baseline-assets';
const bodies = (process.env.QA_BODIES || (mobile ? '' : 'pluto,charon')).split(',').filter(id => ['pluto', 'charon'].includes(id));
const presets = new Set((process.env.QA_PRESETS || (mobile ? '' : 'heart,pair')).split(','));
await mkdir(output, { recursive: true });
const report = { date: new Date().toISOString(), phase: baseline ? 'baseline' : 'candidate',
  url: base, results: {}, textures: [], errors: [],
  limitations: ['Chromium SwiftShader, desktop1280×800 DPR1, not a physical GPU or mobile readability test.',
    'Trusted UI starts exploration, selects bodies/presets and quality. The existing app frame clock is controlled.',
    'South-pole and four longitude views explicitly position the existing free camera; body physics is not modified.',
    'Flat-fill statistics inspect decoded texture pixels, not an assertion of observed terrain truth.'] };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--use-gl=angle',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'] });
let page;
async function step(count = 1) {
  return page.evaluate(count => {
    for (let i = 0; i < count; i++) {
      window.qaTime = Math.max(window.qaTime, performance.now()) + 1000 / 60;
      window.qaFrame(window.qaTime);
    }
    return window.__dbgState();
  }, count);
}
async function physical() {
  return page.evaluate(() => {
    const result = {};
    window.__scene.traverse(mesh => {
      if (['pluto', 'charon'].includes(mesh.userData.bodyId)) result[mesh.userData.bodyId] = {
        position: mesh.position.toArray(), quaternion: mesh.quaternion.toArray(),
      };
    });
    return result;
  });
}
async function draw(filename) {
  const result = await page.evaluate(() => {
    const r = window.__renderer, deferred = r.render;
    r.render = window.qaRender;
    window.__render();
    r.render = deferred;
    const gl = r.getContext();
    return { glError: gl.getError(), calls: r.info.render.calls, lost: gl.isContextLost() };
  });
  assert.equal(result.glError, 0);
  assert.equal(result.lost, false);
  if (filename) await page.screenshot({ path: join(output, filename), animations: 'disabled' });
  return result;
}
async function settings() {
  const open = await page.evaluate(() => document.querySelector('#panel').classList.contains('open'));
  if (!open || !(await page.locator('#qSel').isVisible())) await page.locator('#navSettings').click();
  await page.locator('#qSel').waitFor({ state: 'visible' });
}
async function observe(id, preset = id === 'charon' ? 'charon' : 'default') {
  await page.evaluate(() => window.__camera.up.set(0, 1, 0));
  const open = await page.evaluate(() => document.querySelector('#panel').classList.contains('open'));
  if (!open) {
    await page.locator('#planet-list [data-id="pluto"]').click();
    await settings();
  }
  await page.locator('#pluto-observe-' + preset).click();
  await step(80);
  assert.equal((await page.evaluate(() => window.__dbgState())).viewMode, 4);
  await settings();
}
async function quality(id, value) {
  await settings();
  await page.locator('#qSel').selectOption(value);
  await page.waitForFunction(({ id, width }) => {
    let selected;
    window.__scene.traverse(mesh => { if (mesh.userData.bodyId === id) selected = mesh; });
    return selected?.material.map?.image?.width === width;
  }, { id, width: value === 'standard' ? 1024 : 2048 }, { timeout: 30000 });
  await step(2);
  return page.evaluate(id => {
    let mesh;
    window.__scene.traverse(item => { if (item.userData.bodyId === id) mesh = item; });
    const map = mesh.material.map;
    return { width: map.image.width, height: map.image.height, source: new URL(map.image.src).pathname,
      flipY: map.flipY, offset: map.offset.toArray(), wrap: [map.wrapS, map.wrapT] };
  }, id);
}
async function pose(id, longitude, latitude) {
  return page.evaluate(({ id, longitude, latitude }) => {
    let mesh;
    window.__scene.traverse(item => { if (item.userData.bodyId === id) mesh = item; });
    const camera = window.__camera, controls = window.__controls;
    const center = mesh.getWorldPosition(camera.position.clone());
    const quaternion = mesh.getWorldQuaternion(camera.quaternion.clone());
    const lon = longitude * Math.PI / 180, lat = latitude * Math.PI / 180;
    const direction = center.clone().set(Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat))
      .applyQuaternion(quaternion);
    const radius = mesh.geometry.parameters.radius;
    camera.clearViewOffset();
    camera.up.set(0, 0, 1).applyQuaternion(quaternion);
    camera.position.copy(center).addScaledVector(direction, radius * 3.6);
    controls.target.copy(center);
    controls.update();
    camera.lookAt(center);
    camera.updateMatrixWorld();
    return { longitude, latitude, camera: camera.position.toArray(), up: camera.up.toArray(),
      center: center.toArray(), quaternion: mesh.quaternion.toArray(), radius };
  }, { id, longitude, latitude });
}
async function textureStatistics(id) {
  return page.evaluate(id => {
    let mesh;
    window.__scene.traverse(item => { if (item.userData.bodyId === id) mesh = item; });
    const image = mesh.material.map.image, canvas = document.createElement('canvas');
    canvas.width = image.width; canvas.height = image.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, image.width, image.height);
    const fill = id === 'pluto' ? [125, 119, 112] : [122, 122, 120];
    const width = image.width, height = image.height;
    let flat = 0, count = 0, seamSum = 0, seamCount = 0, flatTiles = 0, tileCount = 0;
    const rows = [];
    for (const yFraction of [.85, .95]) {
      const samples = [];
      const y = Math.min(height - 1, Math.floor(height * yFraction));
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        samples.push((data[i] + data[i + 1] + data[i + 2]) / 3);
      }
      const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
      rows.push({ yFraction, mean, std: Math.sqrt(samples.reduce((sum, value) => sum + (value - mean) ** 2, 0) / samples.length) });
    }
    for (let y = Math.floor(height * .5); y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        if (Math.max(...fill.map((v, c) => Math.abs(data[i + c] - v))) <= 5) flat++;
        count++;
      }
      if (y >= height * .65) for (let channel = 0; channel < 3; channel++) {
        seamSum += Math.abs(data[(y * width) * 4 + channel] - data[(y * width + width - 1) * 4 + channel]);
        seamCount++;
      }
    }
    // Exclude the final polar convergence rows, which may intentionally become
    // softly uniform to avoid a cylindrical-map pinwheel at the sphere pole.
    for (let y = Math.floor(height * .80); y + 16 < height * .94; y += 16) {
      for (let x = 0; x + 16 < width; x += 16) {
        let total = 0, squared = 0;
        for (let dy = 0; dy < 16; dy++) for (let dx = 0; dx < 16; dx++) {
          const index = ((y + dy) * width + x + dx) * 4;
          const value = (data[index] + data[index + 1] + data[index + 2]) / 3;
          total += value; squared += value * value;
        }
        const variance = squared / 256 - (total / 256) ** 2;
        if (variance < .75 ** 2) flatTiles++;
        tileCount++;
      }
    }
    return { width, height, lowerHalfNearOldFill: flat / count, rows,
      southFlatTileShare: flatTiles / tileCount, southFlatTileLatitudeRows: [.80, .94],
      southSeamMeanAbsChannel: seamSum / seamCount };
  }, id);
}

try {
  report.browser = await browser.version();
  const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  page = await context.newPage();
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') report.errors.push(message.text()); });
  page.on('response', response => {
    if (/\/(?:2k_)?(?:pluto|charon)\.webp(?:\?|$)/.test(response.url())) {
      report.textures.push({ url: new URL(response.url()).pathname, status: response.status() });
    }
  });
  if (baseline) await page.route(/\/(?:2k_)?(?:pluto|charon)\.webp(?:\?|$)/, route =>
    route.fulfill({ path: join(preserved, 'public', new URL(route.request().url()).pathname.slice(1)), contentType: 'image/webp' }));
  await page.addInitScript(() => {
    let renderer;
    Object.defineProperty(window, '__renderer', { configurable: true, get: () => renderer, set(value) {
      renderer = value;
      value.setAnimationLoop = callback => { if (callback) window.qaFrame = callback; };
    } });
  });
  await page.goto(base);
  await page.locator('#introGo.show').waitFor({ timeout: 90000 });
  await page.locator('#introGo').click();
  await page.waitForFunction(() => !document.querySelector('#intro'));
  await page.evaluate(() => { window.qaTime = performance.now(); window.qaRender = window.__renderer.render;
    window.__renderer.render = () => {}; });
  await page.waitForLoadState('networkidle');
  if (!(await page.locator('#pp').isVisible())) await page.locator('#flight-tools-toggle').click();
  await page.locator('#pp').click();
  if (await page.locator('#flight-tools-toggle').isVisible() &&
      await page.locator('#flight-tools-toggle').getAttribute('aria-expanded') === 'true') {
    await page.locator('#flight-tools-toggle').click();
  }
  await page.evaluate(() => window.__seek(12));
  await step(2);
  const initialPhysical = await physical();
  report.physicalBefore = initialPhysical;
  if (mobile) {
    report.mobile = {};
    for (const id of ['pluto', 'charon']) {
      await observe(id);
      await page.locator('#pluto-surface-note').scrollIntoViewIfNeeded();
      const layout = await page.evaluate(() => {
        const note = document.querySelector('#pluto-surface-note'), rect = note.getBoundingClientRect();
        return { width: innerWidth, height: innerHeight, documentWidth: document.documentElement.scrollWidth,
          text: note.textContent, note: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
          noteTopElement: document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)?.id,
          buttons: [...document.querySelectorAll('#pluto-panel button')].map(button => {
            const box = button.getBoundingClientRect();
            return { id: button.id, width: box.width, height: box.height, left: box.left, right: box.right };
          }) };
      });
      assert.match(layout.text, /미관측.*시각화/);
      assert.ok(layout.documentWidth <= layout.width + 1);
      assert.ok(layout.note.left >= 0 && layout.note.right <= layout.width + 1);
      assert.ok(layout.note.top >= 0 && layout.note.bottom <= layout.height);
      assert.equal(layout.noteTopElement, 'pluto-surface-note');
      assert.ok(layout.buttons.every(button => button.width >= 44 && button.height >= 44 &&
        button.left >= 0 && button.right <= layout.width + 1));
      report.mobile[id] = layout;
    }
    await draw('mobile-surface-note.png');
  }
  for (const id of bodies) {
    await observe(id);
    if (!baseline) {
      await page.locator('#pluto-surface-note').waitFor({ state: 'visible' });
      assert.match(await page.locator('#pluto-surface-note').textContent(), /미관측.*시각화/);
    }
    const high = await quality(id, 'high');
    assert.deepEqual(high.offset, [id === 'pluto' ? .75 : .25, 0]);
    assert.equal(high.flipY, true);
    report.results[id] = { high, statistics: await textureStatistics(id), views: [] };
    if (await page.locator('#close-panel').isVisible()) await page.locator('#close-panel').click();
    const pole = await pose(id, 0, -89);
    report.results[id].views.push({ name: 'south-pole', ...pole, rendering: await draw(`${id}-high-south-pole.png`) });
    if (!baseline) {
      assert.ok(report.results[id].statistics.southFlatTileShare < .2, `${id}: south cap has many uniform16px tiles`);
      assert.ok(report.results[id].statistics.rows[0].std > 1, `${id}: former south cap texture is flat`);
      for (const longitude of [0, 90, 180, 270]) {
        const position = await pose(id, longitude, -50);
        report.results[id].views.push({ name: `south-longitude-${longitude}`, ...position,
          rendering: await draw(longitude === (id === 'pluto' ? 0 : 180)
            ? `${id}-high-map-seam.png` : null) });
      }
      const standard = await quality(id, 'standard');
      report.results[id].standard = standard;
      await page.locator('#close-panel').click();
      await pose(id, 0, -89);
      await draw(`${id}-standard-south-pole.png`);
      assert.deepEqual(await physical(), initialPhysical, 'Surface/quality/camera changes modified physical state');
    }
  }
  if (!baseline) {
    for (const preset of ['heart', 'pair'].filter(preset => presets.has(preset))) {
      await observe('pluto', preset);
      await quality('pluto', 'high');
      await page.locator('#close-panel').click();
      report.results[preset] = { state: await page.evaluate(() => window.__dbgState().pluto),
        rendering: await draw(preset === 'heart' ? 'pluto-heart.png' : 'pluto-charon-pair.png') };
      if (preset === 'pair') assert.equal(report.results.pair.state.pair, true);
    }
    assert.deepEqual(await physical(), initialPhysical);
  }
  assert.deepEqual(report.errors, []);
  assert.ok(report.textures.every(texture => texture.status === 200));
  report.physicalAfter = await physical();
  assert.deepEqual(report.physicalAfter, initialPhysical);
  report.passed = true;
} catch (error) {
  report.passed = false; report.failure = error.stack;
  process.exitCode = 1;
} finally {
  await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2));
  await browser.close();
}
console.log(JSON.stringify({ phase: report.phase, passed: report.passed, errors: report.errors,
  failure: report.failure, output }));
