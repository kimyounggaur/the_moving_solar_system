// CHROMIUM_EXECUTABLE=/path/to/chromium node scripts/landing-browser-qa.mjs
// QA_PREVIEW=1 runs against an existing dist/. QA_URL selects an external server.
// QA_SURFACE_DEPLOY=1 verifies an additional touchdown, rover launch and return.
// QA_MEASURE=1 adds an unstepped descent. QA_GPU=1 leaves GPU selection to Chromium.
// Uses ordinary cockpit controls, with a clock for repeatable flight and descent.
// No application test flag, landing shortcut or initial ship pose is required.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer, preview } from 'vite';
import { qualityMonitor } from '../src/landing/landing-transition.js';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const output = process.env.QA_OUTPUT_DIR || '/tmp/landing-qa';
let server;
if (!process.env.QA_URL) {
  if (process.env.QA_PREVIEW) server = await preview({ preview: { host: '127.0.0.1' } });
  else {
    server = await createServer({ server: { host: '127.0.0.1', hmr: false, watch: null } });
    await server.listen();
  }
}
const url = process.env.QA_URL || server.resolvedUrls.local[0];
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--enable-webgl',
    ...(process.env.QA_GPU === '1' ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])],
});
await mkdir(output, { recursive: true });
const report = { browser: browser.version(), errors: [], contrast: {}, assets: [] };
const desktop = {width: 1280, height: 720};
const landscape = {width: 844, height: 390};
const phone = {width: 390, height: 844};

// Composite CSS panel backgrounds over both a white lunar surface and a black
// sky. Sample the computed colors of the actual text in each rendered state.
function measureContrast() {
  const rgba = css => css.match(/[.\d]+/g).map(Number);
  const over = ([r, g, b, alpha = 1], back) =>
    [r, g, b].map((channel, i) => channel * alpha + back[i] * (1 - alpha));
  const luminance = color => color.map(c => c / 255)
    .map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)
    .reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0);
  let worst;
  for (const el of document.querySelectorAll('#landing .ld-panel, #landing .ld-panel *, #landing button')) {
    if (!el.getClientRects().length || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    const layers = [];
    for (let node = el; node.id !== 'landing'; node = node.parentElement) {
      layers.unshift(rgba(getComputedStyle(node).backgroundColor));
    }
    const fg = rgba(getComputedStyle(el).color);
    for (const base of [[0, 0, 0], [255, 255, 255]]) {
      const bg = layers.reduce((back, front) => over(front, back), base);
      const a = luminance(over(fg, bg)), b = luminance(bg);
      const ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      if (!worst || ratio < worst.ratio) worst = { ratio, sample: el.textContent.trim().slice(0, 36) };
    }
  }
  return worst;
}

const shot = async (p, name) => {
  await p.evaluate(() => {
    for (const cover of document.querySelectorAll('canvas[aria-hidden="true"]')) {
      for (const animation of cover.getAnimations()) animation.finish();
    }
  });
  const contrast = await p.evaluate(measureContrast);
  if (contrast) report.contrast[name] = contrast;
  await p.screenshot({path: join(output, name + '.png'), timeout: 120000});
};
const click = (p, id) => p.locator('#' + id).click();
const visible = (p, id) => p.locator('#' + id).isVisible();
const pose = p => p.evaluate(() => {
  const { shipPosition, shipVelocity, anchorId, heading, viewMode, simOrbit, simSpin } = window.__dbgState();
  const renderer = window.__renderer;
  return { shipPosition, shipVelocity, anchorId, heading, viewMode, simOrbit, simSpin,
    ratio: renderer.getPixelRatio(), exposure: renderer.toneMappingExposure, toneMapping: renderer.toneMapping };
});

async function open() {
  const context = await browser.newContext({ viewport: phone, reducedMotion: 'reduce' });
  const p = await context.newPage();
  p.setDefaultTimeout(90000);
  p.on('pageerror', e => report.errors.push(e.message));
  p.on('console', msg => { if (msg.type() === 'error') report.errors.push(msg.text()); });
  await p.addInitScript(() => {
    localStorage.setItem('movingSolarSystem.intro.v1', JSON.stringify({ seen: true }));
    localStorage.setItem('movingSolarSystem.audio.v1', JSON.stringify({ enabled: false, volume: 0 }));
    const qa = window.qa = {};
    let renderer;
    Object.defineProperty(window, '__renderer', {
      configurable: true,
      get: () => renderer,
      set(value) {
        renderer = value;
        renderer.setAnimationLoop = callback => { qa.flight = callback; };
      },
    });
    const raf = window.requestAnimationFrame.bind(window);
    qa.nativeRAF = raf;
    window.requestAnimationFrame = callback => {
      if (callback.name !== 'landingFrame' && !(document.getElementById('landing') &&
        /assets\/landing-ui-/.test(new Error().stack?.split('\n')[2]))) return raf(callback);
      qa.landing = callback;
      return -1;
    };
    // Exercise the real solvers and controls at 30 fps, rasterizing the last
    // requested frame in each batch. This does not measure hardware throughput.
    qa.step = (kind, count, approach = false, paint = true, interval = 1000 / 30) => {
      const render = renderer.render;
      try {
        for (let i = 0; i < count; i++) {
          renderer.render = paint && i === count - 1 ? render : () => {};
          qa.time += interval;
          const frame = qa[kind];
          if (kind === 'landing') qa.landing = null;
          if (!frame) break;
          frame(qa.time);
          if (approach && window.__dbgState().clearance <= .023) break;
        }
      } finally { renderer.render = render; }
    };
  });
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await p.waitForFunction(() => window.__intro?.state().ready, undefined, { timeout: 90000 });
  await click(p, 'introGo');
  await p.locator('#intro').waitFor({ state: 'detached', timeout: 90000 });
  await p.waitForLoadState('networkidle');
  await p.setViewportSize(desktop);
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await p.evaluate(() => { window.qa.time = performance.now(); });
  return p;
}

async function followMoon(p) {
  const step = (n, paint = false) => p.evaluate(([count, paint]) => window.qa.step('flight', count, false, paint), [n, paint]);
  // Hold the astronomical clock while approaching the Moon, then restart it
  // before entering landing so a broken pause would move the anchored ship.
  for (const control of ['native-menu summary', 'flight-tools-toggle', 'pp', 'native-time-close']) await click(p, control);
  await step(5);
  assert.equal(await visible(p, 'flight-land'), false);
  await p.locator('#viewport').focus();
  await p.keyboard.down('ArrowUp');
  await p.evaluate(() => window.qa.step('flight', 80, true));
  await p.keyboard.up('ArrowUp');
  await step(30);
  assert.ok(await visible(p, 'flight-observe'));
  assert.equal(await visible(p, 'flight-land'), false);
  await click(p, 'flight-observe');
  await step(4);
  assert.equal((await pose(p)).anchorId, 'moon');
  for (const control of ['native-menu summary', 'flight-tools-toggle', 'pp', 'native-time-close']) await click(p, control);
  await step(6, true);
  assert.equal((await pose(p)).anchorId, 'moon');
}

const phase = p => p.locator('#landing').getAttribute('data-phase');
const auto = p => p.locator('#landing').getAttribute('data-auto');
const step = (p, count = 1) => p.evaluate(n => window.qa.step('landing', n), count);
const rate = p => p.locator('#landing-rate').evaluate(el => parseFloat(el.textContent));

async function enter(p) {
  const state = await pose(p);
  assert.ok(await visible(p, 'flight-land'));
  await p.evaluate(() => { window.qa.landing = null; });
  await click(p, 'flight-land');
  await p.waitForFunction(() => window.qa.landing && document.getElementById('landing')?.dataset.phase);
  await step(p);
  return state;
}

async function checkDescent(p) {
  const before = await enter(p);
  assert.ok(before.shipVelocity.some(v => Math.abs(v) > .01), 'following a moving Moon');
  assert.ok(await p.locator('#ui').evaluate(ui => ui.inert));
  assert.equal(await phase(p), 'approach');
  await click(p, 'landing-sound');
  assert.equal(await p.locator('#landing-sound').getAttribute('aria-pressed'), 'true');
  // In the app the governor freezes the landing resolution on entry. The
  // independent frame monitor remains in use for standalone presentations.
  const level = await p.evaluate(()=>window.__dbgState().adaptive.appliedLevel);
  const expectedRatio = before.ratio * (level>=3 ? .66 : 1);
  assert.equal((await pose(p)).ratio, expectedRatio);
  for(const mobile of [false,true]){
    let ratio=before.ratio;
    const monitor=qualityMonitor({getPixelRatio:()=>ratio,setPixelRatio:value=>{ratio=value;}},mobile);
    for(let i=0;i<80;i++)monitor(42);
    assert.equal(ratio,before.ratio*.66,'slow frames lower standalone resolution exactly once');
  }
  await p.evaluate(() => window.qa.step('landing', 75, false, true, 42));
  await shot(p, 'approach');
  await step(p, 139);
  assert.equal(await phase(p), 'descent');
  assert.equal(await auto(p), 'false');
  const speed = await rate(p);
  await p.keyboard.down('Space');
  await step(p, 15);
  await p.keyboard.up('Space');
  assert.ok(await rate(p) < speed);
  const held = await rate(p);
  await p.locator('#landing-thrust').hover();
  await p.mouse.down();
  await step(p, 12);
  await p.mouse.up();
  assert.ok(await rate(p) < held);
  const altitude = await p.locator('#landing-alt').textContent();
  await p.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    window.qa.step('landing', 900);
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
    window.qa.step('landing', 1);
  });
  assert.equal(await p.locator('#landing-alt').textContent(), altitude);
  await p.keyboard.press('a');
  assert.equal(await auto(p), 'true');
  await step(p, 105);
  assert.equal((await pose(p)).ratio, expectedRatio, 'the flight governor retains its chosen landing resolution');
  await shot(p, 'descent');
  await p.setViewportSize(landscape);
  await step(p, 2);
  await shot(p, 'landscape');
  await p.setViewportSize({ width: 360, height: 640 });
  await step(p, 2);
  await shot(p, 'compact');
  await step(p, 860);
  assert.equal(await phase(p), 'result');
  assert.match(await p.locator('#landing').innerText(), /부드러운 착륙/);
  await shot(p, 'result');
  await click(p, 'landing-retry');
  await step(p, 235);
  assert.match(await p.locator('#landing-hint').innerText(), /안전 장치/);
  await step(p, 335);
  assert.equal(await p.locator('#landing-thrust').isEnabled(), true);
  await click(p, 'landing-auto');
  await step(p, 930);
  assert.match(await p.locator('#landing').innerText(), /안전 장치 도움/);
  await click(p, 'landing-look');
  await p.setViewportSize(phone);
  await step(p, 90);
  await shot(p, 'surface');
  await p.evaluate(() => window.qa.step('flight', 10));
  const frozen = await pose(p);
  assert.deepEqual(frozen, { ...before, ratio: frozen.ratio });
  return before;
}

async function activities(p) {
  // Buttons must remain accessible even at the narrowest tested width.
  await p.setViewportSize({width: 360, height: 640});
  await step(p);
  for (const name of ['sky', 'drop', 'photo', 'journal', 'takeoff']) {
    await p.locator('#landing-' + name).click({trial: true});
  }
  await shot(p, 'surface-compact');
  await click(p, 'landing-sky');
  await step(p, 55);
  assert.match(await p.locator('.ld-card').innerText(), /3\.6배/);
  assert.equal(await p.locator('#landing .ld-actions').isVisible(), false, 'hide toolbar under an open card');
  await shot(p, 'sky');
  await p.keyboard.press('Escape');
  assert.equal(await phase(p), 'surface');
  assert.ok(await visible(p, 'landing-takeoff'));

  await p.setViewportSize(landscape);
  await click(p, 'landing-drop');
  await step(p, 64);
  await click(p, 'landing-release');
  await step(p, 27);
  assert.equal(await p.locator('#landing-blue').textContent(), '0.64초');
  assert.notEqual(await p.locator('#landing-white').textContent(), '1.57초');
  await shot(p, 'drop');
  await step(p, 32);
  assert.equal(await p.locator('#landing-white').textContent(), '1.57초');
  await p.locator('#landing-observation').filter({ hasText: '관측일지' }).waitFor();
  await click(p, 'landing-close');

  await p.setViewportSize({width: 768, height: 1024});
  await step(p, 60);
  await p.keyboard.down('ArrowUp');
  await step(p, 10);
  await p.keyboard.up('ArrowUp');
  await p.mouse.move(390, 360);
  await p.mouse.down();
  await p.mouse.move(340, 340, {steps: 4});
  await p.mouse.up();
  await step(p);
  await click(p, 'landing-photo');
  await p.locator('.ld-card [role="status"]').filter({ hasText: '저장했어요' }).waitFor();
  const size = await p.locator('.ld-card img').evaluate(async img => {
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  });
  assert.equal(Math.max(...size), 480);
  report.photo = size;
  await shot(p, 'photo');
  await click(p, 'landing-close');
  await click(p, 'landing-journal');
  await p.locator('#landing-records article img').waitFor({ state: 'attached' });
  assert.equal(await p.locator('.ld-group span, .ld-group a').count(), 19);
  assert.equal(await p.locator('#landing-records article').count(), 2);
  await shot(p, 'journal');
  await click(p, 'landing-close');
  await click(p, 'landing-sound');
  assert.equal(await p.locator('#landing-sound').getAttribute('aria-pressed'), 'false');
}

async function takeoff(p, before) {
  await p.setViewportSize(desktop);
  await click(p, 'landing-takeoff');
  await step(p, 88);
  assert.equal(await phase(p), 'takeoff');
  await shot(p, 'takeoff');
  await step(p, 123);
  assert.equal(await phase(p), 'departure');
  await shot(p, 'departure');
  await step(p, 120);
  await p.locator('#landing').waitFor({state:'detached'});
  assert.deepEqual(await pose(p), before);
  report.restored = before;
  await shot(p, 'restored');
}

async function measureLiveDescent(p) {
  await p.evaluate(() => {
    window.qa.steppedRAF = window.requestAnimationFrame;
    window.requestAnimationFrame = window.qa.nativeRAF;
  });
  try {
    await click(p, 'flight-land');
    await click(p, 'landing-skip');
    await click(p, 'landing-auto');
    report.timing = await p.evaluate(async () => {
      const renderer = window.__renderer;
      const gl = renderer.getContext();
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      const device = info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
      const gaps = [];
      let last;
      for (let frame = 0; frame <= 110; frame++) {
        const now = await new Promise(requestAnimationFrame);
        if (document.hidden || document.getElementById('landing')?.dataset.phase !== 'descent') {
          throw new Error('Live descent was interrupted');
        }
        if (frame > 10) gaps.push(now - last);
        last = now;
      }
      gaps.sort((a, b) => a - b);
      return {
        device, width: innerWidth, height: innerHeight, pixelRatio: renderer.getPixelRatio(),
        count: gaps.length, p95Ms: gaps[Math.ceil(gaps.length * .95) - 1],
        fractionUnder33ms: gaps.filter(gap => gap <= 33.33).length / gaps.length,
      };
    });
    await click(p, 'landing-exit');
    await p.locator('#landing').waitFor({ state: 'detached' });
  } finally {
    await p.evaluate(() => { window.requestAnimationFrame = window.qa.steppedRAF; });
  }
}

async function poster(p, suffix) {
  await p.waitForFunction(() => {
    const img = document.querySelector('#landing[data-flat="true"] picture img');
    const expected = matchMedia('(orientation:portrait)').matches ? 'poster-p.jpg' : 'poster-l.jpg';
    return img?.currentSrc.endsWith(expected) && img.complete && img.naturalWidth > 0;
  });
  assert.match(await p.locator('#landing').innerText(), /1\.62/);
  await shot(p, 'flat-' + suffix);
}

async function reducedAndLoss(p) {
  await p.setViewportSize(phone);
  await enter(p);
  await click(p, 'landing-skip');
  assert.equal(await phase(p), 'descent');
  await click(p, 'landing-exit');
  await p.locator('#landing').waitFor({state:'detached'});
  await p.emulateMedia({ reducedMotion: 'reduce' });
  const before = await enter(p);
  assert.equal(await phase(p), 'descent');
  assert.equal(await auto(p), 'true');
  await step(p, 880);
  assert.match(await p.locator('#landing').innerText(), /부드러운 착륙/);
  report.automatic = await p.locator('.ld-result dl').innerText();
  assert.match(report.automatic, /0\.80 m\/s/);
  assert.match(report.automatic, /26\.2초/);
  await click(p, 'landing-look');
  await click(p, 'landing-takeoff');
  await p.locator('#landing').waitFor({state:'detached'});
  assert.deepEqual(await pose(p), before);
  await enter(p);
  const lossAlt = await p.locator('#landing-alt').textContent();
  await p.evaluate(() => window.__renderer.getContext().getExtension('WEBGL_lose_context').loseContext());
  await p.locator('#landing[data-flat="true"]').waitFor();
  assert.equal(await phase(p), 'descent');
  assert.equal(await p.locator('#landing-alt').textContent(), lossAlt);
  await step(p, 880);
  assert.equal(await phase(p), 'result');
  await click(p, 'landing-look');
  await poster(p, 'loss');
}

async function deployAndReturn(p) {
  await p.setViewportSize(phone);
  await p.emulateMedia({reducedMotion: 'reduce'});
  const before = await enter(p);
  await step(p, 880);
  await click(p, 'landing-deploy');
  await p.locator('#landing').waitFor({state:'detached'});
  const brief = p.getByTestId('expedition');
  await brief.waitFor();
  assert.equal(await brief.getAttribute('data-body'), 'moon');
  await p.getByTestId('surface-start').click();
  await p.locator('[data-testid="expedition"][data-phase="active"]').waitFor();
  await shot(p,'moon-rover');
  await p.getByTestId('surface-return').click();
  await p.waitForFunction(()=>!document.body.classList.contains('survey-active'));
  assert.deepEqual(await pose(p),before);
  assert.ok(await p.locator('#flight-land').evaluate(el=>el===document.activeElement));
  report.deploy = 'moon';
}

async function noGraphics(context) {
  const p = await context.newPage();
  await p.setViewportSize(desktop);
  p.on('pageerror', e => report.errors.push(e.message));
  await p.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      return type.includes('webgl') ? null : get.call(this, type, ...args);
    };
  });
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await click(p, 'landing-flat');
  assert.equal(await phase(p), 'poster');
  assert.equal(await p.locator('#landing-deploy').count(), 0);
  await poster(p, 'landscape');
  await p.setViewportSize(phone);
  await poster(p, 'portrait');
  // New tab, same origin but no in-memory observation cache. The flat reader
  // must show the original records (including the saved photograph).
  await click(p, 'landing-journal');
  await p.locator('#landing-records article img').waitFor({state:'attached'});
  report.reopened = await p.locator('#landing-records article').count();
  // Two baseline touchdowns, one reduced-motion touchdown, and one
  // deliberately completed numeric descent after context loss. The
  // boot poster itself must not create a fifth record.
  assert.equal(report.reopened, 4);
  await p.keyboard.press('Escape');
  await click(p, 'landing-drop');
  await click(p, 'landing-release');
  await p.locator('#landing-white').filter({ hasText: '1.57초' }).waitFor();
  assert.equal(await p.locator('#landing-blue').textContent(), '0.64초');
  await shot(p, 'flat-drop');
  await click(p, 'landing-close');
  await click(p, 'landing-exit');
  await p.locator('#landing').waitFor({state:'detached'});
}

try {
  if (process.env.QA_SURFACE_DEPLOY === '1') {
    const pilot = await open();
    await followMoon(pilot);
    await deployAndReturn(pilot);
    await pilot.context().close();
  }
  const page = await open();
  await followMoon(page);
  await shot(page, 'follow');
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (/\.(webp|glb|jpg|png|mp3)$/.test(path)) report.assets.push(path);
  });
  const before = await checkDescent(page);
  await activities(page);
  await takeoff(page, before);
  if (process.env.QA_MEASURE === '1') await measureLiveDescent(page);
  await reducedAndLoss(page);
  await noGraphics(page.context());
  for (const [name, measured] of Object.entries(report.contrast)) {
    assert.ok(measured.ratio >= 4.5, name + ': ' + JSON.stringify(measured));
  }
  assert.ok(report.assets.filter(path => path.endsWith('/landing-gear.glb')).length === 1);
  for (const path of report.assets) {
    assert.match(path, /\/(?:ship\/lunar-surveyor\/(?:exterior-near|optical-pod|landing-gear)\.glb|landing\/poster-[lp]\.jpg)$/);
  }
  assert.deepEqual(report.errors, []);
} finally {
  console.log(report);
  await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2));
  await browser.close();
  if (server) await server.close();
}
