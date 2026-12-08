// Exercise the rover entry from the Mars observation card in the real exploration view.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--use-gl=angle',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2']
});
const url = process.env.QA_URL || 'http://127.0.0.1:4198/';
const disabledUrl = process.env.QA_URL_DISABLED;
const output = process.env.QA_OUTPUT_DIR || '/tmp/mars-rover-entry-qa';
await mkdir(output, { recursive: true });
const report = { url, browser: browser.version(), renderer: 'SwiftShader software emulation', profiles: [], disabled: 'not run', errors: [] };

async function openExploration(page, targetUrl) {
  await page.addInitScript(() => {
    localStorage.setItem('movingSolarSystem.intro.v1', JSON.stringify({ seen: true }));
    localStorage.setItem('movingSolarSystem.audio.v1', JSON.stringify({ enabled: false, volume: 0 }));
  });
  const response = await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 90000 });
  assert.equal(response.status(), 200);
  await page.locator('#intro-exploration').click({ timeout: 90000 });
  const screen = page.getByTestId('exploration-screen');
  await screen.waitFor({ state: 'visible', timeout: 90000 });
  await page.waitForFunction(() => document.querySelector('[data-testid="exploration-screen"]')?.dataset.ready === 'true', null, { timeout: 90000 });
  const picker = screen.getByRole('combobox', { name: '천체 선택' });
  await picker.selectOption('mars');
  await page.getByTestId('lesson-mars-seasons').waitFor({ state: 'visible' });
  return { screen, picker, button: page.getByTestId('mars-rover-exhibit') };
}

try {
  for (const profile of [
    { name: 'desktop', width: 1280, height: 820 },
    { name: 'classroom', width: 1920, height: 1080 },
    { name: 'mobile', width: 390, height: 844 },
    { name: 'mobile-landscape', width: 844, height: 390 }
  ]) {
    const mobile = profile.width <= 700 || profile.height <= 500;
    const path = '/remaster/mars-2020-perseverance/' + (mobile ? 'mobile.glb' : 'web.glb');
    const context = await browser.newContext({
      viewport: { width: profile.width, height: profile.height },
      reducedMotion: 'reduce', hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1
    });
    const page = await context.newPage();
    page.setDefaultTimeout(40000);
    const result = { ...profile, requests: [], errors: [] };
    page.on('pageerror', error => result.errors.push(error.message));
    page.on('request', request => {
      const requestUrl = new URL(request.url());
      if (requestUrl.pathname.startsWith('/remaster/') && requestUrl.pathname.endsWith('.glb')) {
        result.requests.push(requestUrl.pathname);
      }
    });
    try {
      const { screen, picker, button } = await openExploration(page, url);
      assert.equal(await button.isVisible(), true);
      assert.equal(await page.getByTestId('lesson-mars-seasons').isVisible(), true);
      assert.equal(result.requests.length, 0, 'No GLB requested before explicit selection');
      const modeBefore = await page.getByTestId('exploration-camera-toggle').getAttribute('data-mode');
      await button.scrollIntoViewIfNeeded();
      await button.click();
      const dialog = page.locator('.remaster-dialog');
      await dialog.waitFor({ state: 'visible', timeout: 30000 });
      const q = selector => dialog.locator(selector);
      await q('[data-status][data-phase="ready"]').waitFor({ timeout: 90000 });
      assert.match(await q('[data-title]').textContent(), /퍼서비어런스/);
      assert.equal(await q('[data-canvas] canvas').isVisible(), true);
      assert.equal(result.requests.at(-1), path, 'Device quality model');
      assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true, 'No horizontal overflow in exhibit');
      await q('[data-motion]').selectOption('mast_scan');
      await q('[data-motion-play]').click();
      assert.equal(await q('[data-motion-play]').textContent(), '일시정지');
      await q('[data-motion-reset]').click();
      assert.equal(await q('[data-motion-play]').textContent(), '재생');
      await q('[data-rover-parts] summary').click();
      assert.equal(await q('[data-rover-parts] li').count(), 7);
      await page.screenshot({ path: join(output, profile.name + '-exhibit.png'), animations: 'disabled' });
      await q('[data-close]').click();
      await dialog.waitFor({ state: 'detached' });
      assert.equal(await picker.inputValue(), 'mars', 'Mars target preserved');
      assert.equal(await button.isVisible(), true);
      assert.equal(await page.getByTestId('exploration-camera-toggle').getAttribute('data-mode'), modeBefore);
      assert.equal(await button.evaluate(el => document.activeElement === el), true, 'Focus returns to entry');
      await page.screenshot({ path: join(output, profile.name + '-card.png'), animations: 'disabled' });

      if (profile.name === 'desktop') {
        await picker.selectOption('earth');
        assert.equal(await button.count(), 0, 'Rover entry shown only on Mars');
        await picker.selectOption('mars');
        await button.waitFor({ state: 'visible' });
        await page.route('**/remaster/mars-2020-perseverance/*.glb', route => route.fulfill({ status: 503, body: 'unavailable' }));
        await button.scrollIntoViewIfNeeded();
        await button.click();
        await dialog.waitFor({ state: 'visible' });
        await q('[data-status][data-phase="error"]').waitFor({ timeout: 40000 });
        await q('[data-preview]').waitFor({ state: 'visible' });
        await page.unroute('**/remaster/mars-2020-perseverance/*.glb');
        await q('[data-retry]').click();
        await q('[data-status][data-phase="ready"]').waitFor({ timeout: 90000 });
        await q('[data-close]').click();
        await dialog.waitFor({ state: 'detached' });
        await page.getByTestId('lesson-mars-seasons').click();
        await page.getByTestId('mars-seasons-panel').waitFor({ state: 'visible', timeout: 90000 });
      }
      assert.deepEqual(result.errors, []);
      result.status = 'pass';
      console.log('PASS', profile.name);
    } catch (error) {
      result.status = 'fail';
      result.failure = error.stack || String(error);
      report.errors.push(profile.name + ': ' + error.message);
      await page.screenshot({ path: join(output, profile.name + '-failure.png') }).catch(() => {});
      console.error('FAIL', profile.name, error.message);
    } finally {
      report.profiles.push(result);
      await context.close();
      await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    }
  }

  if (disabledUrl) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 820 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    try {
      const { button } = await openExploration(page, disabledUrl);
      assert.equal(await button.count(), 0);
      assert.equal(await page.getByTestId('lesson-mars-seasons').isVisible(), true);
      report.disabled = 'pass';
      console.log('PASS feature-disabled');
    } catch (error) {
      report.disabled = 'fail';
      report.errors.push('feature-disabled: ' + error.message);
    } finally {
      await context.close();
      await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    }
  }
} finally {
  await browser.close();
}
assert.deepEqual(report.errors, []);
