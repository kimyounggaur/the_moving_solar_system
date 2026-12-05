// Run against a built Vite preview. Use QA_SECTIONS=MS-F-02,MS-F-03,MS-F-04
// to inspect the actual native scene separately from full integration tests.
// QA_BASELINE_REPORT can select a baseline from the same rendering environment.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const ids = ['MS-F-01', 'MS-F-02', 'MS-F-03', 'MS-F-04', 'MS-F-05', 'MS-F-06'];
const selected = (process.env.QA_SECTIONS || ids.join(',')).split(',').map(id => id.trim()).filter(Boolean);
for (const id of selected) assert.ok(ids.includes(id), 'Unknown QA case: ' + id);
const address = process.env.QA_URL || 'http://127.0.0.1:4196';
const output = resolve(process.env.QA_OUTPUT_DIR || '/tmp/mars-seasons-flight');
const require = createRequire(import.meta.url);
const report = {
  commit: process.env.QA_COMMIT || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  date: new Date().toISOString(), viewport: { width: 1440, height: 900, dpr: 1 },
  results: {}, errors: [], limitations: [
    'Chromium SwiftShader software rendering. Native clocks run through the existing animation callback at bounded timesteps for reproducibility.',
    'Browser checks measure native state and actual screenshots. Human visual review is recorded separately.',
  ],
};
await mkdir(output, { recursive: true });

function near(actual, expected, tolerance, name) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${name}: ${actual} ≠ ${expected} (±${tolerance})`);
}
function sameAxis(a, b) {
  assert.equal(a.length, 3);
  assert.equal(b.length, 3);
  a.forEach((x, i) => near(x, b[i], 1e-9, 'axis component ' + i));
}
function sameSeason(a, b) {
  for (const key of ['ls', 'subsolarLatDeg', 'northEdgeDeg', 'southEdgeDeg']) near(a[key], b[key], 1e-9, key);
  assert.deepEqual(a.frost, b.frost);
  sameAxis(a.axisWorld, b.axisWorld);
}
let browser;
async function openScene() {
  if (!browser) {
    const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'],
    });
    report.browser = browser.version();
  }
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') report.errors.push(message.text()); });
  page.on('response', response => {
    if (response.status() >= 400 && new URL(response.url()).origin === new URL(address).origin) {
      report.errors.push(`${response.status()} ${response.url()}`);
    }
  });
  await page.addInitScript(() => {
    let renderer;
    Object.defineProperty(window, '__renderer', {
      configurable: true, get: () => renderer, set: value => {
        renderer = value;
        value.setAnimationLoop = callback => { window.qaFrame = callback; };
      },
    });
  });
  await page.goto(address.replace(/\/$/, '') + '/?capture&t=0&solar=off',
    { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.__SCENE_READY__ && window.__dbgState().mars, undefined, { timeout: 90000 });
  await page.waitForLoadState('networkidle', { timeout: 90000 });
  return { page, context };
}
function state(page) { return page.evaluate(() => window.__dbgState()); }
async function seek(page, seconds) {
  await page.evaluate(t => window.__seek(t), seconds);
  return state(page);
}
async function realAxis(page) {
  return page.evaluate(() => {
    const frame = window.__scene.getObjectByName('mars-axis');
    const body = frame.children.find(child => child.userData.bodyId === 'mars');
    body.updateWorldMatrix(true, false);
    return window.__camera.position.clone().set(0, 1, 0).transformDirection(body.matrixWorld).toArray();
  });
}
async function step(page, frames = 90) {
  return page.evaluate(count => {
    // Use the application's real frame callback and clock logic, while avoiding
    // rendering each intermediate software-GPU frame for the clock-only check.
    const renderer = window.__renderer, render = renderer.render;
    renderer.render = () => {};
    try {
      let now = Math.max(window.qaTime || 0, performance.now());
      for (let i = 0; i < count; i++) {
        now += 1000 / 60;
        window.qaFrame(now);
      }
      window.qaTime = now;
    } finally { renderer.render = render; }
    return window.__dbgState();
  }, frames);
}
async function setClockButton(page, id, pressed) {
  const button = page.locator('#' + id);
  if (await button.getAttribute('aria-pressed') !== String(pressed)) await button.click();
  assert.equal(await button.getAttribute('aria-pressed'), String(pressed));
}
async function openClockToolbar(page) {
  const button = page.locator('#flight-tools-toggle');
  if (!await button.isVisible()) await page.locator('#native-menu summary').click();
  if (await button.getAttribute('aria-expanded') !== 'true') await button.click();
}
async function withScene(run) {
  const { page, context } = await openScene();
  try { return await run(page); } finally { await context.close(); }
}
async function subcommand(label, command, args, directory, env = {}) {
  await mkdir(directory, { recursive: true });
  const log = join(directory, 'console.log');
  const result = spawnSync(command, args, {
    env: { ...process.env, QA_URL: address, QA_OUTPUT_DIR: directory, QA_SECTIONS: '', ...env },
    encoding: 'utf8', timeout: 720000, maxBuffer: 32 * 1024 * 1024,
  });
  await writeFile(log, (result.stdout || '') + (result.stderr || '') + (result.error ? '\n' + result.error.message : ''));
  assert.equal(result.status, 0, label + ' failed; see ' + log);
  return { status: result.status, command: [command, ...args].join(' '), log };
}

const cases = {
  'MS-F-01': () => subcommand('unit/type/build', 'npm', ['run', 'check'], join(output, 'check')),
  'MS-F-02': () => withScene(async page => {
    await page.evaluate(() => window.__select('mars'));
    const expectations = [[0, 90, 80, 55], [15.75, 180.7, 79.8, 55.2], [31.5, 271.4, 55, 85]];
    const results = [];
    for (const [time, ls, north, south] of expectations) {
      const sample = (await seek(page, time)).mars;
      near(sample.ls, ls, time === 0 ? .01 : .1, 'Ls at ' + time);
      near(sample.northEdgeDeg, north, .1, 'north frost edge');
      near(sample.southEdgeDeg, south, .1, 'south frost edge');
      if (results.length) sameAxis(sample.axisWorld, results[0].sample.axisWorld);
      sameAxis(sample.axisWorld, await realAxis(page));
      assert.ok(sample.frost.visible);
      const screenshot = 'mars-t-' + time + '.png';
      await page.screenshot({ path: join(output, screenshot), animations: 'disabled' });
      results.push({ time, sample, screenshot });
    }
    assert.deepEqual(results[0].sample.frost, { northEdgeDeg: 90, southEdgeDeg: 55, visible: true });
    assert.deepEqual(results[2].sample.frost, { northEdgeDeg: 55, southEdgeDeg: 90, visible: true });
    return results;
  }),
  'MS-F-03': () => withScene(async page => {
    // A time near Ls=0 makes northern frost retreat and southern frost advance
    // after the orbit resumes, independently of whether the surface is spinning.
    await seek(page, 47);
    await openClockToolbar(page);
    await setClockButton(page, 'orb', false);
    await setClockButton(page, 'spn', true);
    await page.evaluate(() => window.__play());
    await step(page, 2);
    const spinStart = await state(page), spinEnd = await step(page);
    assert.equal(spinEnd.simOrbit, spinStart.simOrbit);
    assert.ok(spinEnd.simSpin > spinStart.simSpin, 'surface spin clock did not progress');
    sameSeason(spinStart.mars, spinEnd.mars);
    await setClockButton(page, 'spn', false);
    await setClockButton(page, 'orb', true);
    await step(page, 2);
    const orbitStart = await state(page), orbitEnd = await step(page);
    assert.ok(orbitEnd.simOrbit > orbitStart.simOrbit, 'orbit clock did not progress');
    assert.equal(orbitEnd.simSpin, orbitStart.simSpin);
    assert.ok((orbitEnd.mars.ls - orbitStart.mars.ls + 360) % 360 > 0);
    assert.notEqual(orbitEnd.mars.northEdgeDeg, orbitStart.mars.northEdgeDeg);
    sameAxis(orbitStart.mars.axisWorld, orbitEnd.mars.axisWorld);
    sameAxis(orbitEnd.mars.axisWorld, await realAxis(page));
    return { spinStart: { orbit: spinStart.simOrbit, spin: spinStart.simSpin, mars: spinStart.mars },
      spinEnd: { orbit: spinEnd.simOrbit, spin: spinEnd.simSpin, mars: spinEnd.mars },
      orbitStart: { orbit: orbitStart.simOrbit, spin: orbitStart.simSpin, mars: orbitStart.mars },
      orbitEnd: { orbit: orbitEnd.simOrbit, spin: orbitEnd.simSpin, mars: orbitEnd.mars } };
  }),
  'MS-F-04': () => withScene(async page => {
    const results = [];
    for (const [time, expectation] of [[0, 17.5], [31.5, 19.0]]) {
      await seek(page, time);
      await page.evaluate(() => window.__select('mars'));
      if (await page.locator('#native-activities').getAttribute('aria-expanded') !== 'true') {
        await page.locator('#native-activities').click();
      }
      await page.locator('[data-hl="polar"]').click();
      const current = await state(page);
      assert.equal(current.currentHl, 'polar');
      const angle = await page.evaluate(() => {
        const camera = window.__camera, frame = window.__scene.getObjectByName('mars-axis');
        const center = frame.getWorldPosition(camera.position.clone());
        const axis = camera.position.clone().fromArray(window.__dbgState().mars.axisWorld);
        return camera.position.clone().sub(center).angleTo(axis) * 180 / Math.PI;
      });
      near(angle, expectation, .3, 'polar camera angle at ' + time);
      const screenshot = 'mars-polar-' + time + '.png';
      await page.screenshot({ path: join(output, screenshot), animations: 'disabled' });
      results.push({ time, angle, expected: expectation, screenshot });
    }
    return results;
  }),
  'MS-F-05': async () => {
    const baselinePath = resolve(process.env.QA_BASELINE_REPORT || 'docs/qa/mars-seasons/baseline/report.json');
    const baseline = JSON.parse(await readFile(baselinePath, 'utf8'));
    const directory = join(output, 'capture');
    await subcommand('fixed capture', process.execPath, ['scripts/mars-seasons-baseline-qa.mjs'],
      directory, { QA_CAPTURE_IMAGES: '1' });
    const captured = JSON.parse(await readFile(join(directory, 'report.json'), 'utf8'));
    assert.equal(captured.browser, baseline.browser);
    assert.deepEqual(captured.viewport, baseline.viewport);
    assert.equal(captured.capture, baseline.capture);
    assert.deepEqual(captured.repeatedHashes, captured.hashes);
    assert.deepEqual(baseline.repeatedHashes, baseline.hashes);
    assert.notEqual(captured.hashes.mars, baseline.hashes.mars, 'Mars capture must reflect the new polar axis and frost');
    assert.equal(captured.hashes.saturn, baseline.hashes.saturn, 'unrelated Saturn view changed');
    return Object.fromEntries(['home', 'mars', 'saturn', 'sun'].map(view => {
      const previous = baseline.hashes[view], actual = captured.hashes[view];
      const changed = previous !== actual;
      const position = captured.marsScreenPositions?.[view];
      if (changed) assert.ok(position?.onScreen, 'changed view without Mars: ' + view);
      return [view, { previous, actual, changed, marsScreenPosition: position,
        reason: changed ? '화성 자전축과 계절 서리 변경. 화성의 화면 위치 확인.' : '고정 캡처 동일' }];
    }));
  },
  'MS-F-06': async () => {
    const results = {};
    for (const suite of ['exploration', 'panel-ux', 'mars-seasons']) {
      results[suite] = await subcommand(suite, process.execPath, [`scripts/${suite}-browser-qa.mjs`],
        join(output, 'regression', suite), suite === 'mars-seasons' ? { QA_SECTIONS: 'MS-A-04' } : {});
    }
    return results;
  },
};
try {
  for (const id of selected) {
    try {
      const result = await cases[id]();
      report.results[id] = { pass: true, result };
      console.log(id + ' passed');
    } catch (error) {
      report.results[id] = { pass: false, error: error.message, stack: error.stack };
      process.exitCode = 1;
      console.error(id + ': ' + error.message);
    }
  }
  if (report.errors.length) process.exitCode = 1;
} finally {
  await browser?.close();
  await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
}
