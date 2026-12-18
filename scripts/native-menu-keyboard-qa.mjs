// Run against a local build with a fresh browser profile. Renderer draws are
// suppressed only in this input/focus test; visual/performance QA uses other scripts.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-webgl',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    let renderer;
    Object.defineProperty(window, '__renderer', {
      configurable: true, get: () => renderer, set: value => {
        renderer = value;
        renderer.compile = renderer.render = renderer.initTexture = () => {};
        renderer.compileAsync = async () => {};
        renderer.setAnimationLoop = fn => { window.stepScene = fn; };
      },
    });
  });
  await page.goto(process.env.QA_URL || 'http://127.0.0.1:4197', { waitUntil: 'domcontentloaded' });
  await page.locator('#introGo.show:enabled').waitFor({ timeout: 120000 });
  await page.evaluate(() => document.querySelector('#introGo').click());
  await page.locator('#intro').waitFor({ state: 'detached', timeout: 120000 });
  await page.evaluate(() => window.stepScene(performance.now()));

  const menu = page.locator('#native-menu');
  const summary = menu.locator('summary');
  const panel = page.locator('#panel');
  const focused = () => page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
  const open = async () => {
    await summary.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('native-menu').open);
  };
  const closed = () => page.waitForFunction(() => !document.getElementById('native-menu').open);

  await open();
  await menu.locator('#resetV').focus();
  await page.keyboard.press('Enter');
  await closed();
  assert.equal(await focused(), 'SUMMARY', 'An in-place menu command must retain keyboard focus');
  await open();
  await menu.locator('#flight-help').focus();
  await page.keyboard.press('Tab');
  await closed();
  assert.equal(await focused(), 'rulebook-open', 'Tab may move past the last menu entry without leaving an overlay active');

  await open();
  await menu.locator('#navSettings').focus();
  await page.keyboard.press('Enter');
  await closed();
  assert.equal(await focused(), 'close-panel', 'Opening settings must place focus inside it');
  assert.equal(await panel.evaluate(el => el.inert), false);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.getElementById('panel').inert);
  assert.equal(await focused(), 'SUMMARY', 'Closing settings must restore menu trigger focus');
  await panel.waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
  console.log('PASS: native menu action focus, Tab exit, panel focus handoff and fade-out inertness');
} finally {
  await browser.close();
}
