// Run against a local production build. All notes use an isolated browser profile.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 820 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(process.env.QA_URL || 'http://127.0.0.1:4197', { waitUntil: 'domcontentloaded' });
  await page.locator('#introGo.show:enabled').click({ timeout: 120000 });
  await page.locator('#intro').waitFor({ state: 'detached', timeout: 120000 });
  await page.keyboard.press('2');
  const cameraBefore = await page.evaluate(() => window.__dbgState().viewMode);
  assert.equal(cameraBefore, 2);
  const flightCanvas = await page.locator('#viewport canvas').first().elementHandle();
  await page.locator('#native-menu summary').click();
  const trigger = page.locator('#remaster-open');
  const dialog = page.locator('.remaster-dialog');
  // Delay one model and finish a new selection first. This also exercises Escape
  // during in-flight work. Release every request even when the browser aborted it.
  let release;
  const paused = new Promise(resolve => { release = resolve; });
  let requested;
  const started = new Promise(resolve => { requested = resolve; });
  await page.route('**/remaster/terra/web.glb', async route => {
    requested();
    await paused;
    await route.continue().catch(() => {});
  });
  await trigger.click();
  await dialog.locator('[data-id="terra"]').click();
  await Promise.race([started, page.waitForTimeout(15000).then(() => { throw Error('Model request never started'); })]);
  await dialog.locator('[data-id="moon-lunar-far-side"]').click();
  release();
  await page.waitForFunction(() => {
    const image = document.querySelector('.remaster-dialog [data-preview]');
    return image?.complete && image.naturalWidth === 3000;
  });
  assert.equal(await dialog.locator('[data-canvas] canvas').count(), 0);
  assert.equal(await dialog.locator('[data-id="moon-lunar-far-side"]').getAttribute('aria-pressed'), 'true');
  await page.unroute('**/remaster/terra/web.glb');
  await page.route('**/remaster/terra/web.glb', route => route.fulfill({ status: 503, body: '' }));
  await dialog.locator('[data-id="terra"]').click();
  await dialog.locator('[data-retry]').waitFor();
  assert.ok(await dialog.locator('[data-source]').getAttribute('href'));
  await page.unroute('**/remaster/terra/web.glb');
  await dialog.locator('[data-retry]').click();
  await page.waitForFunction(() => document.querySelector('.remaster-dialog [data-status]')?.textContent === '3D 자료 준비 완료');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  for (let i = 0; i < 10; i++) {
    await trigger.click();
    await dialog.waitFor();
    await dialog.locator('[data-close]').click();
    await dialog.waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'remaster-open');
    assert.equal(await page.evaluate(() => window.__dbgState().viewMode), cameraBefore);
  }
  // Close with an outstanding GLB fetch. Chromium reports the aborted request
  // even if route.continue() resolves after the dialog has been destroyed.
  let releaseClose;
  const closeBarrier = new Promise(resolve => { releaseClose = resolve; });
  await page.route('**/remaster/terra/web.glb', async route => {
    await closeBarrier;
    await route.continue().catch(() => {});
  });
  await trigger.click();
  const duringClose = page.waitForRequest('**/remaster/terra/web.glb');
  await dialog.locator('[data-id="terra"]').click();
  await duringClose;
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  releaseClose();
  await page.unroute('**/remaster/terra/web.glb');
  assert.equal(await page.locator('.remaster-dialog canvas').count(), 0);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Page.setWebLifecycleState', { state: 'frozen' });
  await cdp.send('Page.setWebLifecycleState', { state: 'active' });
  await page.bringToFront();
  await page.locator('#native-menu summary').click();
  await page.locator('#viewport').focus();
  await page.keyboard.press('3');
  await page.waitForFunction(() => window.__dbgState().viewMode === 3);
  await cdp.detach();
  assert.ok(await flightCanvas.evaluate(canvas => canvas.isConnected));
  assert.deepEqual(errors, []);
  console.log('PASS interrupted model, late response, failed model retry, ten dialog cycles, focus, flight camera, freeze/resume and canvas identity');
} finally {
  await browser.close();
}
