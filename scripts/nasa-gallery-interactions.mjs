import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  executablePath:process.env.CHROMIUM_EXECUTABLE || '/usr/bin/chromium',
  args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});

try {
  const page = await browser.newPage({viewport:{width:1280,height:820}, reducedMotion:'reduce'});
  const errors = [], models = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (/\/remaster\/[^/]+\/web\.glb/.test(request.url())) models.push(request.url());
  });
  await page.goto(process.env.QA_URL || 'http://127.0.0.1:4197', {waitUntil:'domcontentloaded'});
  await page.locator('#introGo').click({timeout:120000});
  await page.locator('#intro').waitFor({state:'detached', timeout:120000});
  await page.locator('#native-menu summary').click();
  await page.locator('#remaster-open').click();
  const dialog = page.locator('.remaster-dialog');
  const q = selector => dialog.locator(selector);
  await q('[data-list] button').first().waitFor();
  assert.equal(models.length, 0, 'no model requested on gallery entry');

  await q('#remaster-filter').selectOption('mission');
  assert.equal(models.length, 0, 'listing missions does not request a model');
  assert.equal(await q('[data-info]').isVisible(), false);
  await q('#remaster-search').fill('결과가없는문자열');
  assert.equal(await q('[data-count]').textContent(), '0개 자료');
  assert.equal(await q('[data-save]').isVisible(), false);
  await q('[data-clear]').click();
  assert.equal(await q('#remaster-filter').inputValue(), 'all');
  assert.equal(await q('#remaster-search').inputValue(), '');
  // Korean labels include newly catalogued moons, and multi-body references
  // belong to each existing body filter rather than an English composite option.
  await q('#remaster-search').fill('엔셀라두스');
  await q('[data-id="image-4e16d38b98b788"]').waitFor();
  assert.equal(await q('#remaster-body option[value=enceladus]').textContent(), '엔셀라두스');
  await q('[data-clear]').click();
  await q('#remaster-filter').selectOption('reference');
  for (const body of ['moon','mars']) {
    await q('#remaster-body').selectOption(body);
    await q('[data-id="treks-0511011e1236c108"]').waitFor();
  }
  await q('[data-clear]').click();
  await q('#remaster-filter').selectOption('image');
  const images = await q('[data-list] button').evaluateAll(buttons => buttons.map(button => button.dataset.id));
  assert.ok(images.length > 0);
  for (const id of images) {
    await q('[data-id="' + id + '"]').click();
    await q('[data-status][data-phase="ready"]').waitFor();
    assert.equal(await q('[data-preview]').evaluate(img => img.complete && img.naturalWidth > 0), true, id);
    assert.ok(await q('[data-source]').getAttribute('href'));
  }
  console.log('Verified photo selections:', images.length);

  await page.setViewportSize({width:360,height:800});
  await page.waitForFunction(() => !document.querySelector('[data-browser]').open);
  assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
  await q('[data-browser] summary').click();
  await q('#remaster-search').fill('moon-lunar-far-side');
  await q('[data-id="moon-lunar-far-side"]').click();
  assert.equal(await q('[data-browser]').evaluate(el => el.open), false);
  assert.equal(await q('[data-title]').evaluate(el => el === document.activeElement), true);
  await q('[data-status][data-phase="ready"]').waitFor();
  assert.equal(await q('[data-left]').isVisible(), false);
  await q('[data-zoom-in]').click();
  assert.ok((await q('[data-preview]').getAttribute('style')).includes('1.25'));

  await q('[data-memo]').fill('저장 실패에도 유지할 초안');
  await page.evaluate(() => {
    window.originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException('Quota exceeded', 'QuotaExceededError'); };
  });
  await q('[data-save]').click();
  assert.match(await q('[data-saved]').textContent(), /저장하지 못/);
  assert.equal(await q('[data-memo]').inputValue(), '저장 실패에도 유지할 초안');
  await page.evaluate(() => { Storage.prototype.setItem = window.originalSetItem; });
  await q('[data-save]').click();
  assert.match(await q('[data-save]').textContent(), /저장 완료/);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('movingSolarSystem.nasaObservation.v1')).at(-1).memo), '저장 실패에도 유지할 초안');

  await page.setViewportSize({width:1280,height:820});
  await page.waitForFunction(() => document.querySelector('[data-browser]').open);
  await q('[data-clear]').click();
  await q('#remaster-filter').selectOption('reference');
  assert.equal(await q('.remaster-controls').isVisible(), false);
  assert.ok((await q('[data-source]').getAttribute('href')).startsWith('https://'));
  await q('#remaster-filter').selectOption('mission');
  const first = q('[data-list] button').first();
  const id = await first.getAttribute('data-id');
  const remotePath = '**/remaster/' + id + '/web.glb';
  let started, resume;
  const intercepted = new Promise(resolve => { started = resolve; });
  const unblock = new Promise(resolve => { resume = resolve; });
  await page.route(remotePath, async route => {
    started(); await unblock; await route.fulfill({status:503,body:'unavailable'}).catch(() => {});
  });
  await first.click(); await intercepted;
  const oldCanvas = await q('[data-canvas] canvas').elementHandle();
  assert.equal(await q('[data-skeleton]').isVisible(), true);
  await q('#remaster-filter').selectOption('image');
  resume();
  await page.unroute(remotePath);
  await q('[data-status][data-phase="ready"]').waitFor();
  assert.match(await q('[data-status]').textContent(), /이미지/);
  assert.equal(await q('[data-skeleton]').isVisible(), false);
  await q('#remaster-filter').selectOption('mission');
  await page.route(remotePath, route => route.fulfill({status:503,body:'unavailable'}));
  await q('[data-id="' + id + '"]').click();
  await q('[data-retry]').waitFor();
  await page.unroute(remotePath);
  await q('[data-retry]').click();
  await q('[data-status][data-phase="ready"]').waitFor({timeout:90000});
  // A context-loss notification can reach an old canvas after its viewer was disposed.
  await oldCanvas.evaluate(canvas => canvas.dispatchEvent(new Event('webglcontextlost', {cancelable:true})));
  assert.equal(await q('[data-status]').textContent(), '3D 자료 준비 완료');
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  await page.waitForFunction(() => ['remaster-open', 'SUMMARY'].includes(document.activeElement.id || document.activeElement.tagName));
  assert.deepEqual(errors, []);
  console.log('PASS gallery entry, zero/clear, narrow disclosure, zoom, storage failure+retry, reference, stale load, model retry, close focus');
} finally {
  await browser.close();
}
