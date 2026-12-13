// Exercise the installed exploration feature via the production build's real UI.
// PLAYWRIGHT_MODULE may point to an external Playwright installation, as in the
// original flight project's browser QA scripts. No additional app dependency.
import assert from 'node:assert/strict';
import { selectExplorationTool, chooseNativeBody } from './panel-qa-controls.mjs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const address = process.env.QA_URL || 'http://127.0.0.1:4188';
const output = process.env.QA_OUTPUT_DIR || '/tmp/flight-exploration-qa';
const sections = (process.env.QA_SECTIONS || 'assets,mission,controls,hypothesis,mobile,webgl,storage').split(',');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'],
});
await mkdir(output, { recursive: true });
const report = { date: new Date().toISOString(), url: address, browser: await browser.version(), results: {}, failures: {}, errors: [], limitations: ['SwiftShader software WebGL. Mobile dimensions, touch and reduced motion are emulated.', 'Fallback is tested by simulating context creation failure only on the exploration canvas. Original app uses real WebGL.', 'Asset integrity is checked against the runtime manifest; physical-device GPU, Safari and screen reader not measured.'] };

const screen = page => page.getByTestId('exploration-screen');
const result = page => page.getByTestId('instrument-panel');
const tools = page => page.locator('.instrument-layer');
const entry = page => page.locator('#exploration-open');
const scanButton = page => page.getByTestId('instrument-scan');
const saveButton = page => page.getByTestId('instrument-save');
const feature = page => page.getByTestId('observation-feature');
const target = page => screen(page).getByRole('combobox', { name: '천체 선택' });
const live = page => result(page).locator('.inst-live');
const state = page => page.evaluate(() => window.__dbgState());

async function eventually(check, description, timeout = 12000) {
  const deadline = Date.now() + timeout;
  let value;
  do {
    value = await check();
    if (value) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  } while (Date.now() < deadline);
  assert.fail(description);
}
const hasText = (locator, value, timeout) => eventually(async () => (await locator.textContent()) === value, `Missing text ${value}`, timeout);
const contains = (locator, value, timeout) => eventually(async () => (await locator.textContent()).includes(value), `Missing text ${value}`, timeout);
const hasAttr = (locator, name, value, timeout) => eventually(async () => await locator.getAttribute(name) === value, `Missing ${name}=${value}`, timeout);
const enabled = locator => eventually(() => locator.isEnabled(), 'Expected an enabled control', 20000);
const visible = locator => locator.waitFor({ state: 'visible', timeout: 20000 });
const hidden = locator => locator.waitFor({ state: 'hidden', timeout: 20000 });
async function screenshot(page, name) { await page.screenshot({ path: `${output}/${name}.png`, animations: 'disabled' }); }

async function fresh({ width = 1280, height = 800, fallback = true, mobile = false, blocked = false, diagnostics = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: mobile, isMobile: mobile, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = [];
  const failedResponses = [];
  const models = new Set();
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.url().includes('/exploration/')) {
      if (!response.ok() && response.status() >= 400) failedResponses.push({ url: response.url(), status: response.status() });
      else if (response.ok() && response.url().endsWith('.glb')) models.add(response.url().split('/').pop());
    }
  });
  if (diagnostics) await page.addInitScript(() => {
    const counts = new WeakMap();
    for (const name of ['Buffer', 'Texture', 'Program', 'VertexArray', 'Framebuffer']) {
      const prototype = WebGL2RenderingContext.prototype;
      const create = prototype['create' + name], remove = prototype['delete' + name];
      if (!create || !remove) continue;
      prototype['create' + name] = function (...args) {
        const object = create.apply(this, args);
        if (object && this.canvas.classList.contains('exploration-canvas')) {
          const current = counts.get(this.canvas) ?? {};
          (current[name] ??= new Set()).add(object);
          counts.set(this.canvas, current);
        }
        return object;
      };
      prototype['delete' + name] = function (object) {
        counts.get(this.canvas)?.[name]?.delete(object);
        return remove.call(this, object);
      };
    }
    window.__earthQACounts = () => Object.fromEntries(Object.entries(counts.get(document.querySelector('.exploration-canvas')) ?? {}).map(([key, value])=>[key,value.size]));
  });
  if (fallback || blocked) await page.addInitScript(({ fallback, blocked }) => {
    if (fallback) {
      const originalGetContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        if (this.classList.contains('exploration-canvas') && /webgl/i.test(kind)) return null;
        return originalGetContext.call(this, kind, ...args);
      };
    }
    if (blocked) Object.defineProperty(IDBFactory.prototype, 'open', { configurable: true, value() {
      throw new DOMException('Blocked by browser settings', 'SecurityError');
    } });
  }, { fallback, blocked });
  try {
    await page.goto(address.replace(/\/$/, '') + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await startOriginal(page);
    return { page, context, errors, failedResponses, models };
  } catch (error) { await context.close(); throw error; }
}

async function startOriginal(page) {
  await page.locator('#introGo.show').waitFor({ timeout: 60000 });
  await page.locator('#introGo').click({ timeout: 60000 });
  await hidden(page.locator('#intro'));
  await visible(entry(page));
}

async function enter(page, fallback = true) {
  await entry(page).click({ timeout: 20000 });
  await visible(screen(page));
  await hasAttr(screen(page), 'data-ready', 'true', 30000);
  await hasAttr(screen(page), 'data-static', String(fallback), 30000);
}

async function openTools(page) {
  if (!await tools(page).isVisible()) await page.getByTestId('open-instruments').click();
  await visible(tools(page));
}
async function chooseTool(page, id) {
  await openTools(page);
  const button = page.getByTestId('instrument-tool-' + id);
  await selectExplorationTool(page, id);
  await hasAttr(button, 'aria-pressed', 'true');
}
async function aimAt(page, body, instrument, point, real = false) {
  await target(page).selectOption(body);
  await chooseTool(page, instrument);
  await feature(page).selectOption(point);
  if (real) await result(page).getByRole('button', { name: '관측 위치로 이동', exact: true }).click();
  if (!['gravity','magnetometer','particle'].includes(instrument)) {
    await result(page).getByRole('button', {name:/선택 지점 조준|표면을 정면으로 조준/}).click();
  }
  await enabled(scanButton(page));
}
async function acquire(page, save = true) {
  await scanButton(page).click();
  await hasText(live(page), '관측 완료', 25000);
  await visible(result(page).locator('.inst-result-head .inst-evidence'));
  if (save) {
    await saveButton(page).click();
    await hasText(live(page), '일지 저장 완료', 15000);
  }
}
async function rows(page, store = 'observations') {
  return page.evaluate(store => new Promise((resolve, reject) => {
    const open = indexedDB.open('solar-exploration');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const request = db.transaction(store, 'readonly').objectStore(store).getAll();
      request.onerror = () => { db.close(); reject(request.error); };
      request.onsuccess = () => {
        db.close(); resolve(request.result.map(({ photo, ...record }) => ({ ...record, photoSize: photo?.size ?? 0, photoType: photo?.type })));
      };
    };
  }), store);
}

async function assets({ page }) {
  const response = await page.request.get(new URL('/exploration/manifest.json', address).href);
  assert.equal(response.status(), 200);
  const manifest = await response.json();
  assert.equal(manifest.assets.length, 31);
  const files = [];
  for (const asset of manifest.assets) {
    const glb = await page.request.get(new URL(asset.model, address).href);
    assert.equal(glb.status(), 200, asset.id);
    const bytes = await glb.body();
    assert.equal(bytes.toString('ascii', 0, 4), 'glTF', asset.id);
    assert.equal(bytes.readUInt32LE(4), 2, asset.id);
    assert.equal(bytes.readUInt32LE(8), bytes.length, asset.id);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), asset.geometry.sha256, asset.id);
    const preview = await page.request.get(new URL(asset.preview, address).href);
    assert.equal(preview.status(), 200, asset.id);
    const png = await preview.body();
    assert.equal(png.toString('ascii', 0, 4), 'RIFF', asset.id);
    assert.equal(png.toString('ascii', 8, 12), 'WEBP', asset.id);
    files.push({ id: asset.id, bytes: bytes.length, previewBytes: png.length });
  }
  return { models: files.length, previews: files.length, files };
}

async function mission({ page }) {
  await enter(page);
  for (const point of ['ring_overview', 'ring_particle']) {
    await aimAt(page, 'saturn', 'optical', point); await acquire(page);
  }
  for (const point of ['day', 'night']) {
    await aimAt(page, 'earth', 'magnetometer', point);
    const global = result(page).getByRole('checkbox', { name: '전역 자기권 보기' });
    await global.check();
    await hasAttr(page.getByTestId('exploration-camera-toggle'), 'data-mode', '4');
    await acquire(page);
    await global.uncheck();
    await hasAttr(page.getByTestId('exploration-camera-toggle'), 'data-mode', '1');
  }
  for (const point of ['hotspot', 'control']) { await aimAt(page, 'io', 'thermal', point); await acquire(page); }
  await aimAt(page, 'enceladus', 'optical', 'plume'); await acquire(page);
  await aimAt(page, 'europa', 'optical', 'fissure'); await acquire(page);
  for (const body of ['earth', 'moon']) {
    await aimAt(page, body, 'gravity', 'gravity');
    await result(page).getByRole('button', { name: '2 m', exact: true }).click();
    await acquire(page);
    await hasAttr(result(page).locator('.inst-result-head .inst-evidence'), 'data-kind', 'physical_calculation');
  }
  await aimAt(page, 'venus', 'radar', 'radar'); await acquire(page);
  await aimAt(page, 'uranus', 'spectrometer', 'spectral'); await acquire(page, false);
  await result(page).getByTestId('spectrum-feature-0').selectOption('10');
  await result(page).getByTestId('spectrum-feature-1').selectOption('26');
  await result(page).getByRole('button', { name: '물얼음', exact: true }).click();
  await page.getByTestId('spectrum-check').click();
  await contains(page.getByTestId('spectrum-feedback'), '다시 골라');
  await result(page).getByRole('button', { name: '메탄', exact: true }).click();
  await page.getByTestId('spectrum-check').click();
  await contains(page.getByTestId('spectrum-feedback'), '맞는 후보');
  await saveButton(page).click(); await hasText(live(page), '일지 저장 완료');
  await aimAt(page, 'sun', 'particle', 'wind'); await acquire(page);
  const saved = await rows(page);
  assert.equal(saved.length, 13);
  assert.equal(new Set(saved.map(r => r.instrument)).size, 7);
  assert.ok(saved.every(r => r.measurement.sourceIds.length && r.evidenceIds.length && r.sourcesAtCapture?.length));
  assert.ok(saved.filter(r => r.instrument === 'optical').every(r => r.photoSize > 0 && r.photoType.startsWith('image/')));
  const particle = saved.find(r => r.instrument === 'particle');
  assert.equal(particle.measurement.labels.length, 30);

  await page.reload(); await startOriginal(page); await enter(page);
  await page.getByTestId('exploration-journal-open').click();
  const dialog = page.getByTestId('journal-dialog');
  await visible(dialog);
  assert.deepEqual((await rows(page)).map(r => r.id).sort(), saved.map(r => r.id).sort());
  const find = (body, point, instrument) => saved.find(r => r.bodyId === body && r.featureId === point && r.instrument === instrument);
  const ring = find('saturn', 'ring_overview', 'optical');
  await dialog.getByTestId('journal-record-' + ring.id).click();
  await visible(dialog.locator('.journal-photo'));
  await dialog.getByRole('textbox', { name: '내가 관측한 내용' }).fill('고리는 서로 다른 크기의 입자로 이루어져 있어요.');
  await dialog.getByRole('button', { name: '메모 저장' }).click();
  await hasText(dialog.locator('.journal-detail').getByRole('status'), '이 기기에 저장됨');
  await dialog.getByTestId('journal-back').click();
  await dialog.getByRole('button', { name: '관측 미션', exact: true }).click();
  const plans = [
    ['rings', [ring, find('saturn', 'ring_particle', 'optical')], 1, '물얼음 자료와 입자 근접 모형을 비교했어요.'],
    ['magnetosphere', [find('earth', 'day', 'magnetometer'), find('earth', 'night', 'magnetometer')], 0, '낮 쪽 경계가 눌리고 밤 쪽이 길게 이어져요.'],
    ['io', [find('io', 'hotspot', 'thermal'), find('io', 'control', 'thermal')], 2, '같은 범례에서 열점의 상대 신호가 더 커요.'],
    ['ice', [find('enceladus', 'plume', 'optical'), find('europa', 'fissure', 'optical')], 1, '엔셀라두스 분출은 관측됐고 유로파 수증기는 특정 위치 분출을 확정하지 않아요.'],
    ['gravity', [find('earth', 'gravity', 'gravity'), find('moon', 'gravity', 'gravity')], 0, '지구에서 물체가 먼저 바닥에 닿아요.'],
  ];
  for (const [id, pair, answer, explanation] of plans) {
    await dialog.getByTestId('mission-' + id).click();
    assert.equal(await dialog.getByTestId('mission-submit').isEnabled(), false);
    if (id === 'rings') {
      for (const unrelated of plans.at(-1)[1]) await dialog.getByTestId('mission-pick-' + unrelated.id).check();
      assert.equal(await dialog.getByTestId('mission-submit').isEnabled(), false);
      for (const unrelated of plans.at(-1)[1]) await dialog.getByTestId('mission-pick-' + unrelated.id).uncheck();
    }
    for (const r of pair) await dialog.getByTestId('mission-pick-' + r.id).check();
    await hasText(dialog.locator('.journal-verdict'), '두 기록을 근거로 사용할 수 있어요.');
    await dialog.getByTestId('mission-answer-' + answer).check();
    await dialog.getByRole('textbox', { name: '관측한 근거로 설명하기' }).fill(explanation);
    await dialog.getByTestId('mission-submit').click();
    await contains(dialog.locator('.journal-mission').getByRole('status'), '근거와 결론을 저장했어요.');
    await dialog.getByTestId('journal-back').click();
    await contains(dialog.getByTestId('mission-' + id), '완료');
  }
  await screenshot(page, 'missions-complete');
  await page.reload(); await startOriginal(page); await enter(page);
  const conclusions = await rows(page, 'conclusions');
  assert.equal(conclusions.filter(r => r.completed).length, 5);
  assert.equal((await rows(page)).find(r => r.id === ring.id).note, '고리는 서로 다른 크기의 입자로 이루어져 있어요.');
  return { instruments: 7, records: saved.length, conclusions: conclusions.map(r => r.id), sourcesAtCapture: true, spectrumInterpretation: true, particleSamples: 30, persistenceAfterReload: true };
}

async function controls({ page }) {
  await chooseNativeBody(page, 'earth', 'navigate');
  await page.locator('#viewport').focus(); await page.keyboard.press('2');
  await eventually(async () => (await state(page)).viewMode === 2, 'Original camera did not change');
  const before = await state(page);
  await enter(page);
  // Existing target is carried into the dedicated exploration scene.
  await hasText(page.getByTestId('flight-target'), '지구');
  for (const mode of [2, 3, 4, 1]) {
    await page.keyboard.press(String(mode));
    await hasAttr(page.getByTestId('exploration-camera-toggle'), 'data-mode', String(mode));
  }
  await target(page).selectOption('moon');
  await page.getByTestId('approach-target').click();
  await page.keyboard.press('i'); await visible(tools(page));
  await page.keyboard.press('r'); await hasText(live(page), '관측 완료');
  await page.keyboard.press('p'); await hasText(live(page), '일지 저장 완료');
  await page.keyboard.press('p'); assert.equal((await rows(page)).length, 1);
  await page.keyboard.press('Escape'); await hidden(tools(page));
  await page.keyboard.press('Shift+4'); await hasText(page.getByTestId('flight-target'), '지구');
  await target(page).selectOption('jupiter'); await chooseTool(page, 'radar');
  assert.equal(await scanButton(page).isEnabled(), false);
  await contains(result(page), '고체 표면이 없어요');
  await hasText(live(page), '천체 미지원');
  await contains(tools(page).locator('.inst-supported-targets'), '달');
  assert.equal(await tools(page).getByTestId('instrument-prepare').isVisible(), false);
  const reasonId = await scanButton(page).getAttribute('aria-describedby');
  assert.match(await page.evaluate(id => document.getElementById(id)?.textContent || '', reasonId), /고체 표면/);
  await aimAt(page, 'sun', 'particle', 'wind');
  await scanButton(page).click(); await hasText(live(page), '관측 진행 중');
  await target(page).selectOption('moon');
  // Optical camera uses its own ready status after switching body; a pending
  // particle scan must cancel, not leave the optical camera in a generic state.
  await eventually(async () => ['촬영 준비', '광학 장비 활성 · 관측 조건 확인'].includes(await live(page).textContent()), 'Optical inactive/ready text missing after cancellation');
  assert.equal(await saveButton(page).isEnabled(), false);
  await page.waitForTimeout(3200);
  assert.equal((await rows(page)).length, 1);
  await page.keyboard.press('Escape'); await hidden(tools(page));
  await page.keyboard.press('Escape'); await hidden(screen(page));
  await visible(entry(page));
  const after = await state(page);
  assert.equal(after.currentId, before.currentId);
  assert.equal(after.viewMode, before.viewMode);
  assert.equal(after.targetId, before.targetId);
  await page.locator('#viewport').focus(); await page.keyboard.press('1');
  await eventually(async () => (await state(page)).viewMode === 1, 'Original keyboard did not resume');
  await page.reload();
  await page.locator('#intro-exploration.show').waitFor({ timeout: 60000 });
  await page.locator('#intro-exploration').click();
  await hidden(page.locator('#intro')); await visible(screen(page));
  await hasAttr(screen(page), 'data-ready', 'true');
  await screen(page).locator('.exploration-back').click(); await hidden(screen(page)); await visible(entry(page));
  return { directIntroEntry: true, keyboard: '1–4 / I / R / P / Escape / Shift+4', cancellation: true, duplicateSavePrevented: true, gasGiantRadarRestricted: true, originalBefore: [before.currentId, before.viewMode], originalAfter: [after.currentId, after.viewMode], originalInputRestored: true };
}

// Read transitions in the browser so acquiring, saving and screenshots
// cannot inflate the measured duration of a visible replay.
async function observeHypothesisTiming(page, { selector, active, inactive, attribute }) {
  await screen(page).evaluate((root, { selector, active, inactive, attribute }) => {
    const timing = { start: null, end: null };
    window.__explorationQAHypothesisTiming = timing;
    const observer = new MutationObserver(() => {
      const element = root.querySelector(selector);
      const value = attribute ? element?.getAttribute(attribute) : element?.textContent;
      if (value == null) return;
      const playing = attribute ? value === active : value.includes(active);
      const stopped = inactive !== undefined ? value.includes(inactive) : !playing;
      if (timing.start === null && playing) timing.start = performance.now();
      if (timing.start !== null && timing.end === null && stopped) {
        timing.end = performance.now();
        observer.disconnect();
      }
    });
    observer.observe(root, {
      subtree: true, childList: true, characterData: true,
      ...(attribute && { attributes: true, attributeFilter: [attribute] }),
    });
  }, { selector, active, inactive, attribute });
}
async function hypothesisDuration(page) {
  const { start, end } = await page.evaluate(() => window.__explorationQAHypothesisTiming);
  assert.ok(Number.isFinite(start) && Number.isFinite(end), 'Missing replay transition timestamps');
  return end - start;
}

async function hypothesis({ page }) {
  await enter(page);
  await aimAt(page, 'europa', 'optical', 'hypothesis');
  const image = page.getByTestId('static-observation').locator('img');
  const plume = '/exploration/previews/europa_hypothesis_plume.webp';
  const replay = result(page).getByRole('button', { name: '가능한 분출 재현', exact: true });
  const toggle = result(page).getByRole('checkbox', { name: '유로파 분출 가설 보기' });
  assert.equal(await toggle.isChecked(), false); assert.equal(await replay.isEnabled(), false);
  assert.notEqual(await image.getAttribute('src'), plume);
  await toggle.check(); await enabled(replay);
  assert.notEqual(await image.getAttribute('src'), plume);
  await observeHypothesisTiming(page, { selector: '[data-testid="static-observation"] img', attribute: 'src', active: plume });
  await replay.click(); await hasAttr(image, 'src', plume);
  await acquire(page);
  await hasAttr(result(page).locator('.inst-result-head .inst-evidence'), 'data-kind', 'hypothesis_reconstruction');
  const [record] = await rows(page);
  assert.ok(record.settings.hypothesis && record.photoSize > 0);
  const matches = await page.evaluate(async plume => {
    const photo = await new Promise((resolve, reject) => {
      const open = indexedDB.open('solar-exploration');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result, read = db.transaction('observations', 'readonly').objectStore('observations').getAll();
        read.onerror = () => { db.close(); reject(read.error); };
        read.onsuccess = () => { db.close(); resolve(read.result[0].photo); };
      };
    });
    const reference = await (await fetch(plume)).arrayBuffer();
    const a = new Uint8Array(await photo.arrayBuffer()), b = new Uint8Array(reference);
    return a.length === b.length && a.every((v, i) => v === b[i]);
  }, plume);
  assert.equal(matches, true);
  await screenshot(page, 'europa-hypothesis');
  await eventually(async () => await image.getAttribute('src') !== plume, 'Hypothesis did not stop', 8000);
  const duration = await hypothesisDuration(page);
  assert.ok(duration >= 5800 && duration <= 7200, `Replay duration ${duration}`);
  assert.equal(await toggle.isChecked(), true);
  await replay.click(); await hasAttr(image, 'src', plume);
  await toggle.uncheck(); await eventually(async () => await image.getAttribute('src') !== plume, 'Disabled hypothesis remains');
  return { durationMs: duration, recordedPhotoMatchesHypothesis: true, noAutomaticRepeat: true, toggleOffCancels: true };
}

async function mobile({ page }, real = false) {
  const summaries = [];
  for (const [width, height] of [[320,568],[390,844],[844,390]]) {
    await page.setViewportSize({ width, height });
    await enter(page, !real);
    const cameras = [1, 2, 3, 4].map(mode => page.getByTestId('camera-' + mode));
    const cameraToggle = page.getByTestId('exploration-camera-toggle');
    await onscreen(cameraToggle, page);
    await cameraToggle.click();
    for (const button of cameras) {
      await button.scrollIntoViewIfNeeded();
      await onscreen(button, page);
    }
    await cameraToggle.click();
    await onscreen(page.getByTestId('open-instruments'),page);
    await aimAt(page, 'moon', 'optical', 'crater', real);
    for (const l of [scanButton(page),saveButton(page)]) await onscreen(l,page);
    const actions = await result(page).locator('.inst-actions').boundingBox();
    const rail = await cameraToggle.boundingBox();
    assert.ok(actions && rail && !rectanglesOverlap(actions,rail), `Panel and camera toggle overlap ${width}x${height}`);
    await acquire(page);
    if (real) {
      const controls = screen(page).locator('.exploration-pilot button');
      for (const button of await controls.all()) {
        if (await button.isVisible()) {
          await onscreen(button,page);
          assert.equal(rectanglesOverlap(await button.boundingBox(),actions),false,'Instrument actions overlap pilot controls');
        }
      }
    }
    await screenshot(page, `${real ? 'webgl-' : ''}mobile-${width}x${height}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await result(page).getByRole('button', { name: '장비 닫기', exact: true }).click(); await hidden(tools(page));
    // Click the dedicated close control so Escape cannot accidentally affect the original view.
    await screen(page).locator('.exploration-back').click(); await hidden(screen(page));
    summaries.push({ width, height, actionsVisible: true, cameraButtonsVisible: true, noHorizontalOverflow: true });
  }
  return summaries;
}
function rectanglesOverlap(a,b) {
  return a.x < b.x+b.width-1 && a.x+a.width > b.x+1 && a.y < b.y+b.height-1 && a.y+a.height > b.y+1;
}
async function onscreen(locator, page) {
  await visible(locator);
  const b = await locator.boundingBox(), v = page.viewportSize();
  assert.ok(b && b.x >= -1 && b.y >= -1 && b.x + b.width <= v.width + 1 && b.y + b.height <= v.height + 1, `Off-screen control ${JSON.stringify(b)} in ${JSON.stringify(v)}`);
}

async function webgl({ page, models }) {
  await enter(page, false);
  await aimAt(page, 'saturn', 'optical', 'ring_overview', true);
  await eventually(() => models.has('saturn_ring_scene.glb'), 'Missing Saturn GLB', 30000);
  await acquire(page);
  await hasAttr(screen(page), 'data-static', 'false');
  const [record] = await rows(page);
  assert.equal(record.bodyId, 'saturn'); assert.ok(record.photoSize > 1000); assert.equal(record.world.viewKind, 'flight');
  await screenshot(page, 'webgl-saturn');
  // Real equipment previews use the same renderer and the supplied GLB files.
  const files = { optical: 'optical_camera', thermal: 'thermal_imager', radar: 'radar_altimeter', spectrometer: 'spectrometer', magnetometer: 'magnetometer', particle: 'particle_detector', gravity: 'gravity_explorer' };
  for (const [id, asset] of Object.entries(files)) {
    await chooseTool(page, id);
    const detail = result(page).locator('details').filter({ hasText: '장비 외형 살펴보기' });
    await detail.locator('summary').click();
    await eventually(() => models.has(asset + '.glb'), `Missing instrument GLB ${asset}`, 30000);
    const preview = result(page).locator(`canvas[data-instrument-preview="${asset}"]`);
    await visible(preview);
    const first = await preview.getAttribute('data-angle');
    await result(page).getByRole('slider', { name: '모형 회전', exact: true }).fill('90');
    await eventually(async () => await preview.getAttribute('data-angle') !== first, `No preview rotation ${asset}`);
  }
  await aimAt(page, 'earth', 'magnetometer', 'day', true);
  await visible(result(page).getByRole('region', { name: '현재 위치 자기장 방향' }));
  const field = result(page).getByRole('checkbox', { name: '전역 자기권 보기' });
  await field.check();
  await eventually(() => models.has('earth_magnetosphere.glb'), 'Missing Earth field GLB', 30000);
  await acquire(page);
  await visible(result(page).getByRole('region', { name: '현재 위치 자기장 방향' }));
  await screenshot(page, 'webgl-earth-field');
  await field.uncheck();
  await aimAt(page, 'europa', 'optical', 'hypothesis', true);
  await result(page).getByRole('checkbox', { name: '유로파 분출 가설 보기' }).check();
  const status = screen(page).locator('.exploration-hypothesis');
  const activeStatus = status.filter({ hasText: '가설 재현' });
  const inactiveStatus = status.filter({ hasText: '가설 보기 켜짐' });
  await visible(inactiveStatus);
  await observeHypothesisTiming(page, { selector: '.exploration-hypothesis', active: '가설 재현', inactive: '가설 보기 켜짐' });
  await result(page).getByRole('button', { name: '가능한 분출 재현', exact: true }).click();
  await visible(activeStatus);
  await acquire(page);
  await hasAttr(result(page).locator('.inst-result-head .inst-evidence'), 'data-kind', 'hypothesis_reconstruction');
  await screenshot(page, 'webgl-europa-hypothesis');
  await hidden(activeStatus);
  await visible(inactiveStatus);
  const realDuration = await hypothesisDuration(page);
  assert.ok(realDuration >= 5000 && realDuration <= 8000, `Real hypothesis duration ${realDuration}`);
  const europaRecord = (await rows(page)).find(r => r.bodyId === 'europa');
  assert.ok(europaRecord.photoSize > 1000 && europaRecord.settings.hypothesis);
  await screen(page).locator('.exploration-back').click(); await hidden(screen(page)); await visible(entry(page));
  return { photoSize: record.photoSize, realWebGL: true, instrumentModels: 7, globalAndLocalField: true, realHypothesisDurationMs: realDuration, realHypothesisPhotoSize: europaRecord.photoSize, fetchedModels: [...models] };
}

async function webglInstruments({ page }) {
  await enter(page, false);
  const trials = [
    ['moon', 'optical', 'crater'], ['io', 'thermal', 'hotspot'],
    ['venus', 'radar', 'radar'], ['uranus', 'spectrometer', 'spectral'],
    ['earth', 'magnetometer', 'day'], ['sun', 'particle', 'wind'], ['earth', 'gravity', 'gravity'],
  ];
  for (const [body, instrument, point] of trials) {
    await aimAt(page, body, instrument, point, true);
    await acquire(page);
    await screenshot(page, `webgl-${instrument}`);
  }
  const records = await rows(page);
  assert.equal(records.length, trials.length);
  assert.ok(records.every(row => row.world.viewKind === 'flight' && row.photoSize > 0));
  return { instruments: records.map(row => ({ name: row.instrument, kind: row.measurement.kind, values: row.measurement.values.length, photoBytes: row.photoSize })) };
}

async function storage({ page }) {
  await enter(page);
  await aimAt(page, 'moon', 'optical', 'crater'); await acquire(page, false); await saveButton(page).click();
  await contains(page.getByTestId('exploration-notice'), '이번 수업 동안만 보관');
  await page.getByTestId('exploration-journal-open').click();
  const dialog = page.getByTestId('journal-dialog'); await visible(dialog);
  const record = dialog.locator('.journal-records button');
  assert.equal(await record.count(), 1);
  await contains(record, '이 탭에만 보관됨');
  await record.click();
  await visible(dialog.getByRole('button', { name: '저장 다시 시도' }));
  await visible(dialog.getByRole('button', { name: '사진 없이 측정값·메모 저장' }));
  return { sessionFallback: true, retryAction: true, metadataOnlyAction: true };
}

async function earthLesson({page}, fallback = true) {
  await enter(page, fallback);
  await target(page).selectOption('earth');
  await chooseTool(page, 'magnetometer');
  const byId = id => page.getByTestId(id);
  await byId('earth-lesson-enter').click();
  await byId('earth-lesson-equator').click();
  await enabled(scanButton(page));
  await byId('earth-lesson-trace').click();
  await enabled(scanButton(page));
  await screenshot(page, 'earth-equator');
  const global = byId('earth-lesson-global');
  if(await global.getAttribute('aria-pressed')!=='true') await global.click();
  await hasAttr(page.getByTestId('exploration-camera-toggle'), 'data-mode', '4');
  await screenshot(page, 'earth-trace-global');
  await global.click();
  await enabled(scanButton(page));
  await acquire(page);
  await byId('earth-lesson-north').click();
  await enabled(scanButton(page));
  await acquire(page);
  await screenshot(page, 'earth-north');
  await byId('earth-lesson-pressure').click();
  await byId('earth-pressure-normal').click();
  await enabled(scanButton(page));
  await acquire(page);
  await screenshot(page, 'earth-pressure-normal');
  const canvas=page.locator('.exploration-canvas');
  const projection=async()=>fallback?null:Promise.all(['data-magnetic-earth-px','data-magnetic-ship-px'].map(async attr=>(await canvas.getAttribute(attr))?.split(',').map(Number)));
  const beforeProjection=await projection();
  await byId('earth-pressure-high').click();
  await enabled(scanButton(page));
  await acquire(page);
  await screenshot(page, 'earth-pressure-high');
  const afterProjection=await projection();
  if(!fallback) {
    for(let i=0;i<2;i++) {
      assert.equal(beforeProjection[i]?.length,2);
      assert.equal(afterProjection[i]?.length,2);
      assert.ok(Math.hypot(...afterProjection[i].map((v,j)=>v-beforeProjection[i][j]))<=1,'Pressure comparison camera moved');
    }
  }
  const saved = (await rows(page)).filter(r=>r.measurement.earthMagnetic);
  assert.equal(saved.length,4);
  const equator=saved.find(r=>r.measurement.earthMagnetic.siteId==='mag_equator');
  const north=saved.find(r=>r.measurement.earthMagnetic.siteId==='mag_north');
  const normal=saved.find(r=>r.measurement.earthMagnetic.pressureLevel==='normal');
  const high=saved.find(r=>r.measurement.earthMagnetic.pressureLevel==='high');
  assert.ok(equator&&north&&normal&&high);
  const e=equator.measurement.earthMagnetic, n=north.measurement.earthMagnetic, a=normal.measurement.earthMagnetic, b=high.measurement.earthMagnetic;
  assert.ok(Math.abs(e.inclinationDeg)<.2 && Math.abs(n.inclinationDeg-67.2395)<.2);
  for(const record of [e,n]) assert.ok(Math.abs(record.radiusRE-1.4)<.01);
  for(const record of [a,b]) assert.ok(Math.abs(record.radiusRE-6.5)<.01);
  assert.equal(a.boundaryRegion,'inside'); assert.equal(b.boundaryRegion,'outside');
  assert.ok(Math.abs(a.boundaryRE-7)<.001 && Math.abs(b.boundaryRE-6)<.001);
  assert.equal(a.comparisonId,b.comparisonId);
  assert.ok(saved.every(r=>r.measurement.kind==='education_model' && r.world.viewKind===(fallback?'fixed':'flight')));
  if(!fallback) assert.ok(saved.every(r=>r.photoSize>0));
  await byId('earth-lesson-exit').click();
  await page.getByTestId('exploration-journal-open').click();
  const dialog=byId('journal-dialog');
  await dialog.getByRole('button',{name:'관측 미션',exact:true}).click();
  for(const [id, pair, cards] of [
    ['earth-inclination',[equator,north],['mag_equator','mag_north']],
    ['earth-pressure',[normal,high],['normal','high']],
  ]) {
    await dialog.getByTestId('mission-'+id).click();
    for (const row of pair) if(!await dialog.getByTestId('mission-pick-'+row.id).isChecked()) await dialog.getByTestId('mission-pick-'+row.id).check();
    await hasText(dialog.locator('.journal-verdict'),'두 기록을 근거로 사용할 수 있어요.');
    for (const card of cards) await visible(byId('magnetic-card-'+card));
    await screenshot(page,id+'-compare');
    await dialog.getByTestId('mission-answer-'+(id==='earth-pressure'?1:0)).check();
    await dialog.getByRole('textbox',{name:'관측한 근거로 설명하기'}).fill('동일한 거리에서 측정값을 비교했어요.');
    await dialog.getByTestId('mission-submit').click();
    await contains(dialog.locator('.journal-mission').getByRole('status'),'근거와 결론을 저장했어요.');
    await dialog.getByTestId('journal-back').click();
  }
  await page.reload(); await startOriginal(page); await enter(page,fallback);
  const reloaded=await rows(page);
  assert.deepEqual(reloaded.map(r=>r.id).sort(),saved.map(r=>r.id).sort());
  assert.equal((await rows(page,'conclusions')).filter(r=>r.completed).length,2);
  await screen(page).getByRole('button',{name:'일반 비행으로 돌아가기',exact:true}).click();
  await visible(entry(page));
  return {records:saved.map(r=>({id:r.id,viewKind:r.world.viewKind,photoBytes:r.photoSize,measurement:r.measurement.earthMagnetic})),comparisons:2,beforeProjection,afterProjection,persistenceAfterReload:true,returned:true};
}

async function earthPerformance({page}) {
  await enter(page,false);
  await target(page).selectOption('earth');
  await chooseTool(page,'magnetometer');
  const id=name=>page.getByTestId(name);
  await id('earth-lesson-enter').click();
  await id('earth-lesson-equator').click();
  await enabled(scanButton(page));
  const trace=id('earth-lesson-trace');
  const global=id('earth-lesson-global');
  if(await global.getAttribute('aria-pressed')!=='true') await global.click();
  const toggle=async on=>{
    if ((await trace.getAttribute('aria-pressed')==='true')!==on) await trace.click();
    await page.waitForTimeout(350);
  };
  await toggle(true); await toggle(false);
  const before=await page.evaluate(()=>window.__earthQACounts());
  for(let i=0;i<20;i++){await toggle(true);await toggle(false);}
  const after=await page.evaluate(()=>window.__earthQACounts());
  assert.deepEqual(after,before,'Repeated trace toggle leaked WebGL resources');
  async function leaveAndEnter(){
    await id('earth-lesson-exit').click();
    await id('earth-lesson-enter').click();
    await id('earth-lesson-equator').click();
    await enabled(scanButton(page));
    if(await global.getAttribute('aria-pressed')!=='true') await global.click();
    await toggle(true);
    await toggle(false);
  }
  await leaveAndEnter();
  const entryBefore=await page.evaluate(()=>window.__earthQACounts());
  for(let i=0;i<20;i++)await leaveAndEnter();
  const entryAfter=await page.evaluate(()=>window.__earthQACounts());
  assert.deepEqual(entryAfter,entryBefore,'Repeated lesson entry leaked WebGL resources');
  const block=()=>page.evaluate(()=>new Promise(resolve=>{
    let start,last,values=[];
    const sample=time=>{
      start??=time;
      if(last!==undefined)values.push(time-last);
      last=time;
      if(time-start<30000)requestAnimationFrame(sample);
      else {
        values.sort((a,b)=>a-b);
        resolve({frames:values.length,p95:values[Math.floor(values.length*.95)],median:values[Math.floor(values.length*.5)]});
      }
    };requestAnimationFrame(sample);
  }));
  const trials=[];
  for(let i=0;i<3;i++){
    await toggle(false);const baseline=await block();
    await toggle(true);const active=await block();
    trials.push({baseline,active,p95Delta:active.p95-baseline.p95});
  }
  const goal=trials.every(t=>t.p95Delta<=3);
  return {repeatedToggles:20,before,after,repeatedEntries:20,entryBefore,entryAfter,trials,goal,measurement:'browser RAF interval; software renderer and desktop emulation'};
}
const checks = { assets, mission, controls, hypothesis, mobile, webgl, storage, 'webgl-mobile': test => mobile(test, true), 'webgl-instruments': webglInstruments, 'earth-lesson': earthLesson, 'webgl-earth-lesson': test=>earthLesson(test,false),'webgl-earth-perf':earthPerformance };
for (const name of sections) {
  let test;
  try {
    const started = Date.now();
    test = await fresh({ fallback: !name.startsWith('webgl'), mobile: name.endsWith('mobile'), blocked: name === 'storage',diagnostics:name==='webgl-earth-perf' });
    const outcome = await checks[name](test);
    assert.deepEqual(test.errors, [], 'Page errors');
    assert.deepEqual(test.failedResponses, [], 'Failed exploration assets');
    report.results[name] = { durationMs: Date.now() - started, outcome };
    console.log('PASS', name, Date.now() - started);
  } catch (error) {
    report.failures[name] = String(error.stack || error);
    if (test) {
      report.errors.push({ section: name, pageErrors: test.errors, failedResponses: test.failedResponses });
      await screenshot(test.page, `failed-${name}`).catch(() => {});
    }
    console.error('FAIL', name, error.message);
  } finally {
    await test?.context.close();
    await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2));
  }
}
await browser.close();
if (Object.keys(report.failures).length > 0) process.exitCode = 1;
