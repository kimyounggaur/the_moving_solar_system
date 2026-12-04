// P08 / EM-F-02, EM-F-03: real native scene, not the independent lesson clock.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function runMoonNativeCase({ browser, url, id, out, errors = [] }) {
  const context = await browser.newContext({
    viewport: { width: 1100, height: 740 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  page.on('pageerror', error => errors.push(error.message));
  const states = [];
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.locator('#introGo.show:enabled').waitFor({ timeout: 90000 });
    await page.locator('#introGo').click({ timeout: 90000 });
    await page.locator('#intro').waitFor({ state: 'detached', timeout: 90000 });
    await page.evaluate(() => window.__ready);
    await page.waitForFunction(() => Number.isFinite(window.__dbgState?.().moonFacingDeg), undefined, { timeout: 90000 });

    const state = async (step) => {
      const sample = await page.evaluate(() => {
        const { moonFacingDeg, simOrbit, simSpin } = window.__dbgState();
        return {
          moonFacingDeg, simOrbit, simSpin,
          orbitButton: document.querySelector('#orb')?.getAttribute('aria-pressed'),
          spinButton: document.querySelector('#spn')?.getAttribute('aria-pressed'),
        };
      });
      assert.ok(Number.isFinite(sample.moonFacingDeg) && sample.moonFacingDeg < 0.01,
        step + ': moonFacingDeg=' + sample.moonFacingDeg);
      states.push({ step, ...sample });
      return sample;
    };

    if (id === 'EM-F-02') {
      for (const t of [0, 3, 10, 20]) {
        await page.evaluate(t => window.__seek(t), t);
        const sample = await state('seek ' + t + 's');
        assert.equal(sample.simOrbit, t);
        assert.equal(sample.simSpin, t);
      }
    } else if (id === 'EM-F-03') {
      await page.evaluate(() => window.__seek(0));
      await page.evaluate(() => window.__play());
      const toggle = async (name, expected) => {
        const button = page.locator('#' + name);
        if (await button.isVisible()) await button.click();
        else await button.evaluate(el => el.click());
        assert.equal(await button.getAttribute('aria-pressed'), String(expected));
      };
      // Independently stop the orbital clock while the spin clock runs.
      await toggle('orb', false);
      const orbitStopped = await state('orbit stopped, 0s');
      for (let step = 1; step <= 4; step++) {
        await page.waitForTimeout(500);
        const sample = await state('orbit stopped, ' + (step / 2) + 's');
        assert.equal(sample.simOrbit, orbitStopped.simOrbit);
        assert.equal(sample.orbitButton, 'false');
        assert.equal(sample.spinButton, 'true');
      }
      assert.ok(states.at(-1).simSpin > orbitStopped.simSpin, 'Spin clock did not advance');
      await toggle('orb', true);
      await toggle('spn', false);
      const spinStopped = await state('spin stopped, 0s');
      for (let step = 1; step <= 4; step++) {
        await page.waitForTimeout(500);
        const sample = await state('spin stopped, ' + (step / 2) + 's');
        assert.equal(sample.simSpin, spinStopped.simSpin);
        assert.equal(sample.orbitButton, 'true');
        assert.equal(sample.spinButton, 'false');
      }
      assert.ok(states.at(-1).simOrbit > spinStopped.simOrbit, 'Orbit clock did not advance');
      await toggle('spn', true);
    } else throw new Error('Unknown native Moon QA id: ' + id);

    if (out) {
      await mkdir(out, { recursive: true });
      await page.screenshot({ path: join(out, id + '.png'), timeout: 60000, scale: 'css' });
    }
    return { states, maxFacingDeg: Math.max(...states.map(sample => sample.moonFacingDeg)) };
  } finally {
    await context.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const require = createRequire(import.meta.url);
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const url = process.env.QA_URL || 'http://127.0.0.1:4196';
  const out = process.env.QA_OUTPUT_DIR || '/tmp/moon-phases-native-qa';
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog',
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  await mkdir(out, { recursive: true });
  const report = { url, browser: browser.version(), date: new Date().toISOString(),
    results: {}, failures: {}, errors: [],
    limitations: ['Real WebGL in Chromium using SwiftShader; physical device performance and human perception not measured.'] };
  try {
    for (const id of (process.env.QA_SECTIONS || 'EM-F-02,EM-F-03').split(',')) {
      try {
        console.log('Starting', id);
        report.results[id] = await runMoonNativeCase({ browser, url, id, out, errors: report.errors });
        console.log('PASS', id);
      } catch (error) {
        report.failures[id] = error.stack || String(error);
        console.error('FAIL', id, error.message);
      }
    }
  } finally {
    await browser.close();
    await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2));
  }
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.failures, {});
}
