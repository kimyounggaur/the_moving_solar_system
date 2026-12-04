// W50 isolation: identical production source before/after the two SPIN_T values.
// QA_BASELINE_URL and QA_URL must point to the two built apps on the same machine.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const oldUrl = process.env.QA_BASELINE_URL;
const newUrl = process.env.QA_URL;
const output = process.env.QA_OUTPUT_DIR || 'docs/qa/mercury-venus/stage5';
if (!oldUrl || !newUrl) throw new Error('QA_BASELINE_URL and QA_URL are required.');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'],
});
const viewport = { width: 1440, height: 900 };
const frames = { before: new Map(), after: new Map() };
const report = {
  date: new Date().toISOString(), browser: await browser.version(),
  viewport: { ...viewport, dpr: 1 }, capture: '?capture&t=3&solar=off',
  before: {}, after: {}, error: null,
};

async function stableHash(page) {
  const measure = () => page.evaluate(async () => {
    window.__render();
    const gl = window.__renderer.getContext();
    const bytes = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    if (gl.getError() !== gl.NO_ERROR) throw new Error('readPixels failed');
    const bytesHash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    return [...bytesHash].map(value => value.toString(16).padStart(2, '0')).join('');
  });
  let previous = await measure();
  for (let attempt = 0; attempt < 12; attempt++) {
    await page.waitForTimeout(100);
    const current = await measure();
    if (current === previous) return current;
    previous = current;
  }
  throw new Error('RGBA frame did not settle');
}

async function capture(url, side) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(url.replace(/\/$/, '') + report.capture, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.__SCENE_READY__, {}, { timeout: 90000 });
    await page.waitForLoadState('networkidle', { timeout: 30000 });
    for (const name of ['home', 'moon', 'saturn', 'sun']) {
      await page.evaluate(view => { window.__views[view](); window.__seek(3); }, name);
      const hash = await stableHash(page);
      const planetProjection = await page.evaluate(() => Object.fromEntries(['mercury', 'venus'].map(id => {
        let mesh;
        window.__scene.traverse(object => { if (object.userData.bodyId === id && object.isMesh && object.material?.visible) mesh = object; });
        const projected = window.__screenPosOf(id);
        let visible = !!mesh;
        for (let object = mesh; object; object = object.parent) visible = visible && object.visible !== false;
        mesh.geometry.computeBoundingSphere();
        const radius = mesh.geometry.boundingSphere.radius;
        const corners = [];
        for (const x of [-radius, radius]) for (const y of [-radius, radius]) for (const z of [-radius, radius]) {
          const v = mesh.localToWorld(mesh.position.clone().set(x, y, z)).project(window.__camera);
          corners.push([(v.x * .5 + .5) * innerWidth, (.5 - v.y * .5) * innerHeight]);
        }
        const bounds = [Math.min(...corners.map(v => v[0])), Math.min(...corners.map(v => v[1])), Math.max(...corners.map(v => v[0])), Math.max(...corners.map(v => v[1]))];
        const onScreen = visible && bounds[2] >= 0 && bounds[0] < innerWidth && bounds[3] >= 0 && bounds[1] < innerHeight && projected[2] >= -1 && projected[2] <= 1;
        return [id, { projected, visible, onScreen, bounds }];
      })));
      report[side][name] = { hash, planetProjection };
      const frame = await page.evaluate(() => {
        window.__render();
        const renderer = window.__renderer, gl = renderer.getContext();
        const bytes = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
        gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
        const parts = [];
        for (let i = 0; i < bytes.length; i += 30000) parts.push(String.fromCharCode(...bytes.subarray(i, i + 30000)));
        return { rgba: btoa(parts.join('')), png: renderer.domElement.toDataURL('image/png').split(',')[1] };
      });
      frames[side].set(name, { rgba: Buffer.from(frame.rgba, 'base64'), png: Buffer.from(frame.png, 'base64') });
    }
    // Sample a real mesh's inertial heading at fixed simulation times, not merely the configured constants.
    const orientation = await page.evaluate(() => {
      window.__select('venus');
      const headings = {};
      for (const t of [0, 3]) {
        window.__seek(t);
        let body;
        window.__scene.traverse(object => { if (object.userData.bodyId === 'venus' && object.isMesh && object.material?.visible) body = object; });
        const q = body.getWorldQuaternion(body.quaternion.clone());
        const v = body.position.clone().set(1, 0, 0).applyQuaternion(q);
        headings[t] = Math.atan2(-v.z, v.x);
      }
      return { headings, displacement: Math.atan2(Math.sin(headings[3] - headings[0]), Math.cos(headings[3] - headings[0])) };
    });
    report[side].venusOrientation = orientation;
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
}

try {
  await capture(oldUrl, 'before');
  await capture(newUrl, 'after');
  report.comparisons = {};
  for (const name of ['home', 'moon', 'saturn', 'sun']) {
    const a = report.before[name], b = report.after[name];
    const changed = a.hash !== b.hash;
    const innerPlanetVisible = Object.values(b.planetProjection).some(planet => planet.onScreen);
    const oldFrame = frames.before.get(name), newFrame = frames.after.get(name);
    let changedPixels = 0, changedOutsideInnerBounds = 0;
    for (let i = 0; i < oldFrame.rgba.length; i += 4) {
      if (oldFrame.rgba.readUInt32LE(i) === newFrame.rgba.readUInt32LE(i)) continue;
      changedPixels++;
      const x = i / 4 % viewport.width;
      const y = viewport.height - 1 - Math.floor(i / 4 / viewport.width);
      const inside = Object.values(b.planetProjection).some(planet => {
        const [left, top, right, bottom] = planet.bounds;
        return planet.onScreen && x >= left - 2 && x <= right + 2 && y >= top - 2 && y <= bottom + 2;
      });
      if (!inside) changedOutsideInnerBounds++;
    }
    report.comparisons[name] = { changed, innerPlanetVisible, changedPixels, changedOutsideInnerBounds };
    assert.equal(changedPixels > 0, changed);
    if (changed) {
      assert.ok(innerPlanetVisible, name + ' changed without a visible inner planet');
      assert.equal(changedOutsideInnerBounds, 0, name + ' changed pixels outside projected inner-planet bounds');
      await writeFile(output + '/before-' + name + '.png', oldFrame.png);
      await writeFile(output + '/after-' + name + '.png', newFrame.png);
    }
  }
  assert.ok(report.before.venusOrientation.displacement > 0, 'Original Venus rotates forward.');
  assert.ok(report.after.venusOrientation.displacement < 0, 'Corrected Venus rotates backwards.');
  report.passed = true;
} catch (error) {
  report.passed = false;
  report.error = error.stack;
  process.exitCode = 1;
} finally {
  await writeFile(output + '/report.json', JSON.stringify(report, null, 2) + '\n');
  if (report.passed) await writeFile(output + '/baseline.json', JSON.stringify({ date: report.date, browser: report.browser, viewport: report.viewport, hashes: Object.fromEntries(['home', 'moon', 'saturn', 'sun'].map(name => [name, report.after[name].hash])), repeatable: true, source: 'W50 corrected spin, isolation capture' }, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
}
