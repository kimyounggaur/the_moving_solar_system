// Smoke-test the built application through its public UI; no development imports.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE
  || '/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const output = process.env.QA_OUTPUT_DIR || '/tmp/wind-production-smoke';
await mkdir(output, { recursive: true });

const report = {
  date: new Date().toISOString(), results: {}, errors: [], requestFailures: [],
  atlasRequests: [], atlasResponses: [], bundles: [],
  limitations: ['Chromium with SwiftShader, desktop 1440×900 DPR1; no physical GPU measurement.',
    'All navigation uses trusted UI clicks and the application runs its normal animation loop.',
    'The global motion control is paused before comparison so orbital following cannot move the craft between clicks.'],
};
let browser, context, page;

function publicUrl(value) {
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`;
  } catch { return '[invalid URL]'; }
}

function proxyFor(target) {
  const hostname = target.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (hostname === 'localhost' || hostname === '::1' || /^127\./.test(hostname)) return undefined;
  const exclusions = (process.env.NO_PROXY || process.env.no_proxy || '').split(',');
  for (const item of exclusions) {
    const entry = item.trim().toLowerCase();
    if (!entry) continue;
    if (entry === '*') return undefined;
    const withoutPort = entry.replace(/:\d+$/, '').replace(/^\*?\./, '');
    if (hostname === withoutPort || hostname.endsWith(`.${withoutPort}`)) return undefined;
  }
  const value = target.protocol === 'https:'
    ? process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy
    : process.env.HTTP_PROXY || process.env.http_proxy;
  if (!value) return undefined;
  const url = new URL(value.includes('://') ? value : `http://${value}`);
  const proxy = { server: url.origin };
  if (url.username) proxy.username = decodeURIComponent(url.username);
  if (url.password) proxy.password = decodeURIComponent(url.password);
  return proxy;
}

async function state() { return page.evaluate(() => window.__dbgState()); }

async function renderedState() {
  return page.evaluate(() => {
    window.__render();
    const renderer = window.__renderer;
    const gl = renderer.getContext();
    gl.finish();
    const parameters = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      state: window.__dbgState(),
      rendering: { glError: gl.getError(), contextLost: gl.isContextLost(),
        calls: renderer.info.render.calls,
        renderer: parameters ? gl.getParameter(parameters.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        drawingBuffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        pixelRatio: renderer.getPixelRatio() },
    };
  });
}

async function record(name) {
  const result = await renderedState();
  assert.equal(result.rendering.glError, 0, `${name}: WebGL error`);
  assert.equal(result.rendering.contextLost, false, `${name}: lost WebGL context`);
  assert.equal(result.state.wind.version, 2, `${name}: production build is not solar-wind v2`);
  assert.equal(result.state.wind.error, null, `${name}: scan initialization failed`);
  assert.ok(result.state.wind.drawCalls <= 2, `${name}: scan draw budget exceeded`);
  report.results[name] = result;
  await page.screenshot({ path: join(output, `${name}.png`), animations: 'disabled', timeout: 90000 });
  return result.state;
}

function assertPreserved(before, after, label) {
  assert.equal(after.targetId, before.targetId, `${label}: selected target changed`);
  assert.equal(after.wind.scanTime, before.wind.scanTime, `${label}: paused scan time changed`);
  assert.equal(after.wind.paused, true, `${label}: scan resumed unexpectedly`);
  assert.equal(after.shipPosition?.length, 3, `${label}: missing craft position`);
  for (let axis = 0; axis < 3; axis++) {
    assert.ok(Math.abs(after.shipPosition[axis] - before.shipPosition[axis]) <= 1e-6,
      `${label}: craft moved on axis ${axis}`);
  }
}

async function switchView(mode) {
  await page.locator(`#ship-view-choices [data-mode="${mode}"]`).click();
  await page.waitForFunction(mode => {
    const value = window.__dbgState();
    return value.viewMode === mode && value.wind.mode === 'flight' && !value.wind.overviewActive;
  }, mode, { timeout: 30000 });
}

try {
  if (!process.env.QA_URL) throw new Error('Set QA_URL to the deployed HTTPS URL or a local production preview.');
  const target = new URL(process.env.QA_URL);
  assert.ok(['https:', 'http:'].includes(target.protocol), 'QA_URL must use HTTP or HTTPS.');
  assert.ok(!target.username && !target.password, 'QA_URL must not contain credentials.');
  const proxy = proxyFor(target);
  const ignoreHTTPSErrors = process.env.QA_IGNORE_HTTPS_ERRORS === '1'
    || (process.env.QA_IGNORE_HTTPS_ERRORS !== '0' && target.protocol === 'https:' && Boolean(proxy));
  report.url = publicUrl(target.href);
  report.connection = { proxyEnabled: Boolean(proxy), ignoreHTTPSErrors };
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
    ...(proxy ? { proxy } : {}),
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog',
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'],
  });
  report.browser = await browser.version();
  context = await browser.newContext({ viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1, ignoreHTTPSErrors });
  page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror', error => report.errors.push({ type: 'pageerror', message: error.message }));
  page.on('console', message => {
    if (message.type() === 'error') report.errors.push({ type: 'console', message: message.text() });
  });
  const isAtlas = value => new URL(value).pathname.endsWith('/assets/solar-wind/wind-masks-v2.png');
  page.on('request', request => {
    if (isAtlas(request.url())) report.atlasRequests.push(publicUrl(request.url()));
  });
  page.on('response', response => {
    const url = response.url();
    if (isAtlas(url)) report.atlasResponses.push({ url: publicUrl(url), status: response.status() });
    if (new URL(url).origin === target.origin && /\.(?:js|css)$/.test(new URL(url).pathname)) {
      report.bundles.push({ url: publicUrl(url), status: response.status() });
    }
    if (response.status() >= 400) report.errors.push({ type: 'response', url: publicUrl(url), status: response.status() });
  });
  page.on('requestfailed', request => report.requestFailures.push({
    url: publicUrl(request.url()), message: request.failure()?.errorText,
  }));
  const response = await page.goto(target.href, { waitUntil: 'domcontentloaded', timeout: 90000 });
  assert.ok(response?.ok(), 'Production document did not return a successful response.');
  await page.locator('#introGo.show').waitFor({ timeout: 90000 });
  await page.locator('#introGo').click();
  await page.waitForFunction(() => !document.querySelector('#intro') && typeof window.__dbgState === 'function',
    null, { timeout: 90000 });
  let initial = await state();
  assert.equal(initial.viewMode, 1, 'Exploration did not enter the cockpit.');
  assert.equal(initial.wind.enabled, false, 'Fresh entry unexpectedly enabled the scan.');
  assert.equal(report.atlasRequests.length, 0, 'OFF requested the scan atlas.');
  if (await page.locator('#pp').getAttribute('aria-pressed') === 'true') await page.locator('#pp').click();
  await page.waitForFunction(() => document.querySelector('#pp')?.getAttribute('aria-pressed') === 'false');
  report.results.entry = await state();

  await page.locator('#wind-toggle').click();
  await page.waitForFunction(() => {
    const wind = window.__dbgState().wind;
    return wind.enabled && wind.version === 2 && wind.atlas?.status === 'ready' && wind.fade === 1;
  }, null, { timeout: 90000 });
  let current = await record('01-cockpit-scan-on');
  assert.equal(current.wind.atlas.requests, 1, 'The scan owner did not issue exactly one atlas request.');
  assert.equal(report.atlasRequests.length, 1, 'Production atlas HTTP request count differs from one.');
  assert.equal(report.atlasResponses.length, 1, 'Production atlas response is missing or duplicated.');
  assert.ok(report.atlasResponses[0].status >= 200 && report.atlasResponses[0].status < 400,
    'Production atlas request failed.');
  assert.ok(current.wind.pointCount > 0, 'Cockpit particles are missing.');
  await page.waitForFunction(time => window.__dbgState().wind.scanTime > time, current.wind.scanTime);
  await page.locator('#wind-pause').click();
  await page.waitForFunction(() => window.__dbgState().wind.paused);
  const frozen = await state();
  await page.waitForTimeout(300);
  assert.equal((await state()).wind.scanTime, frozen.wind.scanTime, 'Paused scan time advanced.');

  for (const mode of [1, 2, 3]) {
    await switchView(mode);
    current = await record(`0${mode + 1}-paused-view-${mode}`);
    assertPreserved(frozen, current, `View ${mode}`);
  }
  await page.locator('#navOverview').click();
  await page.waitForFunction(() => {
    const wind = window.__dbgState().wind;
    return wind.overviewActive && wind.mode === 'overview' && wind.showField;
  });
  const overview = await record('05-overview-field-on');
  assertPreserved(frozen, overview, 'Overview entry');
  assert.ok(overview.wind.overviewPointCount > 0, 'Overview moving point batch is missing.');
  assert.ok(overview.wind.fieldVertices > 0, 'Parker field is missing.');
  assert.equal(overview.wind.drawCalls, 2, 'Overview should use the marker and field batches.');
  await page.locator('#wind-field').click();
  await page.waitForFunction(() => !window.__dbgState().wind.showField);
  const noField = await record('06-overview-field-off');
  assertPreserved(frozen, noField, 'Field OFF');
  assert.equal(noField.wind.fieldVertices, 0, 'Field OFF left Parker vertices visible.');
  assert.equal(noField.wind.drawCalls, 1, 'Field OFF should leave one marker draw.');
  assert.equal(noField.wind.pointCount, overview.wind.pointCount, 'Field toggle changed overview points.');
  assert.equal(noField.wind.arrowCount, overview.wind.arrowCount, 'Field toggle changed overview arrows.');
  await page.locator('#wind-field').click();
  await page.waitForFunction(() => window.__dbgState().wind.showField && window.__dbgState().wind.fieldVertices > 0);
  await switchView(1);
  const returned = await record('07-returned-cockpit');
  assertPreserved(frozen, returned, 'Return to cockpit');
  assert.equal(returned.wind.enabled, true);
  assert.equal(returned.wind.atlas.status, 'ready');
  assert.equal(returned.wind.atlas.requests, 1);
  assert.equal(report.atlasRequests.length, 1);
  assert.deepEqual(returned.wind.geometryIds, overview.wind.geometryIds, 'Navigation recreated scan geometry.');
  assert.deepEqual(returned.wind.materialIds, overview.wind.materialIds, 'Navigation recreated scan materials.');
  assert.deepEqual(report.errors, [], 'Browser or HTTP errors were observed.');
  assert.deepEqual(report.requestFailures, [], 'Network requests failed.');
  report.finalUrl = publicUrl(page.url());
  report.passed = true;
} catch (error) {
  report.passed = false;
  report.failure = { message: error.message, stack: error.stack };
  process.exitCode = 1;
  if (page) {
    try { report.failureState = await state(); } catch { /* Initialization may not have completed. */ }
    try { await page.screenshot({ path: join(output, 'failure.png'), timeout: 15000 }); } catch { /* Preserve the report even if the browser failed. */ }
  }
} finally {
  await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2));
  await context?.close();
  await browser?.close();
}
console.log(JSON.stringify(report, null, 2));
