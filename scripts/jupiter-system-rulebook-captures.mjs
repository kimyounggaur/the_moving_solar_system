// Reproduce the five guide illustrations from a built application, not a separate mockup.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const address = process.env.QA_URL || 'http://127.0.0.1:4196';
const output = process.env.QA_OUTPUT_DIR || '/tmp/jupiter-system-rulebook';
const assets = process.env.QA_RULEBOOK_ASSETS || 'public/rulebook';
const viewport = { width: 1440, height: 1000 };
await mkdir(output, { recursive: true });
await mkdir(assets, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'],
});
const report = { address, viewport, reducedMotion: 'reduce', captures: [], errors: [] };
const page = await browser.newPage({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce' });
page.setDefaultTimeout(30000);
page.on('pageerror', error => report.errors.push(error.message));
page.on('response', response => {
  if (response.status() >= 400 && new URL(response.url()).origin === new URL(address).origin)
    report.errors.push(response.status() + ' ' + response.url());
});
const by = id => page.getByTestId(id);
const screen = by('jovian-screen');
async function click(name, scope=screen) {
  await scope.getByRole('button', { name, exact: true }).click();
}
async function assertAttr(element, attr, expected) {
  const deadline = Date.now() + 20000;
  let actual;
  while (Date.now() < deadline) {
    actual = await element.getAttribute(attr);
    if (expected === actual) return;
    await page.waitForTimeout(80);
  }
  assert.equal(actual, expected, attr);
}
async function choose(view) {
  await by('jovian-tab-' + view).click();
  await assertAttr(screen, 'data-view', view);
}
async function capture(name, description, state) {
  await page.evaluate(async () => { await document.fonts.ready; });
  await screen.evaluate(el => { el.scrollTo(0, 0); el.querySelector('.jovian-content')?.scrollTo(0, 0); });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const filename = join(output, name + '.png');
  const asset = join(assets, 'jupiter-system-' + name + '.webp');
  await page.screenshot({ path: filename, animations: 'disabled' });
  execFileSync('python3', ['-c', 'from PIL import Image; import sys; Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2], "WEBP", quality=86, method=6)', filename, asset]);
  report.captures.push({ name, description, state, asset });
}
try {
  assert.equal((await page.goto(address, { waitUntil: 'domcontentloaded', timeout: 90000 })).status(), 200);
  await page.locator('#introGo').click({ timeout: 90000 });
  await page.locator('#intro').waitFor({ state: 'hidden' });
  await page.evaluate(() => window.__select('jupiter'));
  await page.locator('#jovian-open').click();
  await screen.waitFor({ state: 'visible', timeout: 90000 });
  await assertAttr(screen, 'data-view', 'resonance');

  await click('10번째');
  await assertAttr(by('jovian-resonance'), 'data-meetings', '10');
  await assertAttr(by('jovian-resonance'), 'data-spread', '0');
  await assertAttr(by('jovian-resonance'), 'data-tight', '60.0');
  await capture('resonance', '정확한 박자 · 열 번의 만남과 최소 벌어짐', { meetings: 10, spread: 0, tight: 60 });

  await choose('light');
  await click('다섯 달 뒤');
  await click('이오가 나오는 순간 재기');
  await assertAttr(by('jovian-light'), 'data-phase', 'done');
  await assertAttr(by('jovian-light'), 'data-day', '150');
  await assertAttr(by('jovian-light'), 'data-delay', '875');
  assert.match(await by('jovian-light').innerText(), /14분 35초/);
  await capture('light', '다섯 달 뒤 · 예보보다 14분 35초 늦게 관측', { day: 150, delaySeconds: 875 });

  await choose('winds');
  await click('한 바퀴 재기');
  await assertAttr(by('jovian-winds'), 'data-phase', 'done');
  await assertAttr(by('jovian-winds'), 'data-seconds', '35741');
  await assertAttr(by('jovian-winds'), 'data-map', 'ok');
  assert.match(await by('jovian-winds').innerText(), /5분 11초/);
  await capture('winds', '적도와 중위도의 구름 표시 한 바퀴 측정', { seconds: 35741, leadSeconds: 310.629 });

  await choose('shape');
  await click('9.9시간 (실제)');
  await click('원과 견주기');
  await assertAttr(by('jovian-shape'), 'data-compare', 'true');
  await assertAttr(by('jovian-shape'), 'data-hours', '9.925');
  await assertAttr(by('jovian-shape'), 'data-eq', '142984');
  await assertAttr(by('jovian-shape'), 'data-polar', '133708');
  assert.match(await by('jovian-shape').innerText(), /9,276/);
  await capture('shape', '실제 하루 길이 · 견줄 원과 두 지름', { hours: 9.925, eqKm: 142984, polarKm: 133708 });

  await choose('ring');
  await click('해를 마주 봄');
  await assertAttr(by('jovian-ring'), 'data-phase', '170');
  await assertAttr(by('jovian-ring'), 'data-dust', '130.910');
  await assertAttr(by('jovian-ring'), 'data-ice', '0.0006');
  await capture('ring', '170° · 먼지 밝기 131', { phaseDeg: 170, dust: 130.910, ice: 0.0006 });

  assert.equal(report.captures.length, 5);
  assert.deepEqual(report.errors, []);
} finally {
  await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  await browser.close();
}
