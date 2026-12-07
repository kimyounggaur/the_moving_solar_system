// Run against a built preview. QA_OUTPUT_DIR receives the captures and JSON measurements.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output = process.env.QA_OUTPUT_DIR || '/tmp/solar-ux-viewports';
const endpoint = process.env.QA_URL || 'http://127.0.0.1:4197';
const profiles = [
  { mobile: true, sizes: [[390, 844], [360, 800], [844, 390]] },
  { mobile: false, sizes: [[1440, 900], [1280, 820], [1024, 768], [1920, 1080]] },
];

function layout() {
  const selectors = ['.topbar', '#native-rail', '.caption', '#flight-pad', '#flight-lift',
    '#ship-view-toggle', '#navBodies', '#rulebook-open', '#audio-toggle'];
  const boxes = Object.fromEntries(selectors.map(selector => {
    const r = document.querySelector(selector)?.getBoundingClientRect();
    return [selector, r?.width && r.height ? [r.x, r.y, r.right, r.bottom].map(Math.round) : null];
  }));
  const pairs = [['.caption', '#flight-pad'], ['.caption', '#flight-lift'],
    ['.caption', '#native-rail'], ['.topbar', '#native-rail']];
  return {
    boxes, hOverflow: document.documentElement.scrollWidth > innerWidth,
    overlap: pairs.filter(([a, b]) => {
      const r = boxes[a], s = boxes[b];
      return r && s && r[2] > s[0] && s[2] > r[0] && r[3] > s[1] && s[3] > r[1];
    }),
  };
}

async function sampleFlight(page) {
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.waitForTimeout(1000);
  const startPosition = await page.evaluate(() => window.__dbgState().shipPosition);
  await page.keyboard.down('ArrowUp');
  try {
    const result = await page.evaluate(() => new Promise(resolve => {
      const gaps = [];
      let last, start;
      function tick(t) {
        start ??= t;
        if (last !== undefined) gaps.push(t - last);
        last = t;
        if (t - start < 30000) return requestAnimationFrame(tick);
        gaps.sort((a, b) => a - b);
        resolve({ frames: gaps.length, duration: t - start, median: gaps[Math.floor(gaps.length * .5)],
          p95: gaps[Math.floor(gaps.length * .95)] });
      }
      requestAnimationFrame(tick);
    }));
    const endPosition = await page.evaluate(() => window.__dbgState().shipPosition);
    assert.notDeepEqual(endPosition, startPosition);
    return result;
  } finally {
    await page.keyboard.up('ArrowUp');
  }
}

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const { mobile, sizes } of profiles) {
    const [[width, height]] = sizes;
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [], failures = [], requests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('requestfailed', request => failures.push([request.url(), request.failure()]));
    page.on('request', request => requests.push(request.url()));
    await page.goto(endpoint, { waitUntil: 'domcontentloaded' });
    await page.locator('#introGo.show:enabled').waitFor({ timeout: 120000 });
    const data = { introReadyMs: Math.round(await page.evaluate(() => performance.now())), sizes: [], errors, failures };
    for (const scene of ['intro', 'pilot']) {
      if (scene === 'pilot') {
        await page.locator('#introGo').click();
        await page.locator('#intro').waitFor({ state: 'detached', timeout: 120000 });
        await page.waitForTimeout(400);
      }
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(scene === 'intro' ? 120 : 200);
        if (scene === 'pilot') data.sizes.push({ width, height, ...await page.evaluate(layout) });
        await page.screenshot({ path: join(output, scene + '-' + width + '.jpg'), quality: scene === 'intro' ? 72 : 75 });
      }
    }
    data.viewSequence = [];
    for (const key of ['2', '3', '4', '1']) {
      await page.keyboard.press(key);
      data.viewSequence.push(await page.evaluate(() => window.__dbgState().viewMode));
    }
    data.requests = requests.length;
    data.initialNASA = requests.filter(url => url.includes('/remaster/') && url.endsWith('.glb')).length;
    if (!mobile) data.perf = await sampleFlight(page);
    const profile = mobile ? 'mobile' : 'desktop';
    await writeFile(join(output, profile + '.json'), JSON.stringify(data, null, 2));
    assert.deepEqual(data.viewSequence, [2, 3, 4, 1]);
    assert.equal(data.initialNASA, 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(failures, []);
    for (const size of data.sizes) {
      assert.equal(size.hOverflow, false, String(size.width));
      assert.deepEqual(size.overlap, [], String(size.width));
    }
    console.log(profile, data.sizes.length + ' viewport pairs passed', data.perf || '');
    await context.close();
  }
} finally {
  await browser.close();
}
