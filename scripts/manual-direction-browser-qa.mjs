// Exercise the actual keyboard event path and resulting flight motion, not
// just panel visibility. Native QA runs the existing renderer frame callback
// at fixed 60 Hz; the separate exploration screen uses its real animation loop.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chooseNativeBody, selectExplorationCamera } from './panel-qa-controls.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const url = process.env.QA_URL || 'http://127.0.0.1:4173/';
const out = process.env.QA_OUTPUT_DIR || '/tmp/manual-direction-qa';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--enable-webgl',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
await mkdir(out, { recursive: true });
const report = { url, browser: browser.version(), results: {}, failures: {}, errors: [] };
const state = p => p.evaluate(() => window.__dbgState());
const wait = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 20000, polling: 50 });
const click = (p, selector) => p.locator(selector).click();
const menu = async (p, selector) => {
  await click(p, '#native-menu summary');
  await click(p, selector);
};
const visible = (p, selector) => p.locator(selector).waitFor({ state: 'visible' });
const hidden = (p, selector) => p.locator(selector).waitFor({ state: 'hidden' });
const axisFor = {
  ArrowUp: ['forward', 1], ArrowDown: ['forward', -1],
  ArrowLeft: ['turn', -1], ArrowRight: ['turn', 1],
};
const displacement = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const warpCount = s => (s.kuiper.events ?? []).filter(event => event.kind === 'warp').length;

async function page(context, stepped = true) {
  const p = await context.newPage();
  p.setDefaultTimeout(20000);
  p.on('pageerror', error => report.errors.push(error.message));
  await p.addInitScript(stepped => {
    localStorage.setItem('movingSolarSystem.intro.v1', JSON.stringify({ seen: true }));
    localStorage.setItem('movingSolarSystem.audio.v1', JSON.stringify({ enabled: false, volume: 0 }));
    if (!stepped) return;
    let renderer;
    Object.defineProperty(window, '__renderer', {
      configurable: true, get: () => renderer,
      set(value) {
        renderer = value;
        value.setAnimationLoop = callback => { window.qaDirectionFrame = callback; };
      },
    });
  }, stepped);
  assert.equal((await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 })).status(), 200);
  await wait(p, () => Boolean(window.__intro?.state().ready));
  await click(p, '#introGo');
  await p.locator('#intro').waitFor({ state: 'detached', timeout: 35000 });
  await p.waitForLoadState('networkidle');
  if (stepped) {
    await p.evaluate(() => { window.qaDirectionTime = performance.now(); });
    await step(p, 2, true);
    // Freeze planetary motion so position changes prove actual ship input.
    for (const selector of ['#native-menu summary', '#flight-tools-toggle', '#pp', '#native-time-close']) {
      await click(p, selector);
      await step(p);
    }
  }
  return p;
}

async function step(p, count = 1, render = false) {
  return p.evaluate(({ count, render }) => {
    const renderer = window.__renderer, original = renderer.render;
    try {
      for (let i = 0; i < count; i++) {
        renderer.render = render && i === count - 1 ? original : () => {};
        window.qaDirectionTime += 1000 / 60;
        window.qaDirectionFrame?.(window.qaDirectionTime);
      }
      return window.__dbgState();
    } finally { renderer.render = original; }
  }, { count, render });
}

async function takeover(p, key, { mode, target, closed = [], checkTarget = true } = {}) {
  const before = await state(p);
  const [axis, sign] = axisFor[key];
  await p.keyboard.down(key);
  try {
    const pressed = await state(p);
    assert.equal(pressed.input[axis], sign, key + ' must register on the first keydown');
    assert.equal(pressed.viewMode, mode ?? before.viewMode);
    assert.equal(pressed.parked, false);
    if (checkTarget) assert.equal(pressed.targetId, target ?? before.targetId);
    assert.equal(await p.evaluate(() => document.activeElement?.id), 'viewport');
    for (const selector of closed) await hidden(p, selector);
    const after = await step(p, 15, true);
    if (axis === 'turn') assert.ok(Math.abs(angleDelta(after.heading, before.heading)) > .000001, key + ' must change the heading');
    else assert.ok(displacement(after.shipPosition, before.shipPosition) > .000001, key + ' must change ship position');
    return { key, fromMode: before.viewMode, mode: after.viewMode, target: after.targetId,
      firstAxis: pressed.input[axis], movedU: displacement(after.shipPosition, before.shipPosition),
      headingDelta: angleDelta(after.heading, before.heading) };
  } finally {
    await p.keyboard.up(key);
    assert.equal((await state(p)).input[axis], 0, key + ' must release');
  }
}

async function activities(p, body) {
  await chooseNativeBody(p, body, 'navigate');
  await click(p, '#native-activities');
  await visible(p, '#panel.open #iHl');
}
async function preview(p) {
  await click(p, '#kuiper-warp-open');
  await click(p, '#kuiper-warp-destination');
  await visible(p, '#kuiper-warp-start');
}
const cases = {};
cases.nativeMenus = async context => {
  const p = await page(context);
  const result = {};
  await click(p, '#native-menu summary');
  result.menu = await takeover(p, 'ArrowDown', { closed: ['#native-menu[open]'] });
  await click(p, '#navBodies');
  result.selector = await takeover(p, 'ArrowLeft', { closed: ['#selector:not(.hidden)'] });
  await menu(p, '#navSettings');
  await visible(p, '#panel.open');
  result.settings = await takeover(p, 'ArrowRight', { closed: ['#panel.open'] });
  await menu(p, '#flight-tools-toggle');
  await visible(p, '#time-toolbar');
  const slider = p.locator('#spd');
  await slider.focus();
  const speed = Number(await slider.inputValue());
  await p.keyboard.press('ArrowRight');
  assert.ok(Number(await slider.inputValue()) > speed);
  assert.ok(await p.locator('#time-toolbar').isVisible(), 'range input retains native arrows');
  assert.equal((await state(p)).input.turn, 0);
  await p.locator('#native-time-close').focus();
  result.time = await takeover(p, 'ArrowDown', { closed: ['body.flight-tools-open'] });
  await click(p, '#ship-view-toggle');
  result.cameraChooser = await takeover(p, 'ArrowUp', { closed: ['#ship-view-choices'] });
  await menu(p, '#flight-help');
  result.help = await takeover(p, 'ArrowLeft', { closed: ['#kbd-help.show'] });
  await p.keyboard.down('ArrowDown');
  await step(p, 4);
  await click(p, '#navBodies');
  // The physical key stayed down when the selector opened, so the repeat
  // must neither dismiss the selector nor resume thrust.
  await p.keyboard.down('ArrowDown');
  assert.ok(await p.locator('#selector:not(.hidden)').isVisible());
  assert.equal((await step(p, 5)).input.forward, 0);
  await p.keyboard.up('ArrowDown');
  result.freshAfterRepeat = await takeover(p, 'ArrowDown', { closed: ['#selector:not(.hidden)'] });
  await menu(p, '#rulebook-open');
  const guide = p.locator('dialog[open]').first();
  await guide.waitFor({ state: 'visible' });
  await p.keyboard.press('ArrowRight');
  assert.ok(await guide.isVisible(), 'rulebook owns its arrow keys');
  assert.equal((await state(p)).input.turn, 0);
  return result;
};
cases.nativeObservations = async context => {
  const p = await page(context);
  const result = {};
  await p.locator('#viewport').focus();
  await p.keyboard.press('3');
  await p.keyboard.press('4');
  result.free = await takeover(p, 'ArrowDown', { mode: 3 });
  for (const [body, button, view] of [
    ['saturn', '[data-hl="saturn-ring-close"]', 'body.saturn-ring-close-view'],
    ['neptune', '[data-hl="neptune-adams"]', 'body.neptune-ring-view'],
    ['pluto', '#pluto-observe-pair', 'body.pluto-pair-view'],
    ['comet', '[data-hl="comet-tails"]', 'body.comet-view'],
    ['europa', '[data-hl="europa-fissures"]', 'body.europa-view'],
    ['enceladus', '[data-hl="enceladus-plume"]', 'body.enceladus-view'],
    ['earth', '#earth-magnetosphere-open', 'body.wind-magnetosphere'],
  ]) {
    await activities(p, body);
    await click(p, button);
    await visible(p, view);
    result[body] = await takeover(p, 'ArrowRight', { mode: 3, closed: [view, '#panel.open'] });
    const resumed = await state(p);
    assert.equal(resumed.focused, null);
    assert.equal(resumed.currentHl, null);
  }
  if (await p.locator('#wind-toggle').getAttribute('aria-pressed') !== 'true') await click(p, '#wind-toggle');
  await menu(p, '#navOverview');
  assert.equal((await state(p)).wind.overviewActive, true);
  result.wind = await takeover(p, 'ArrowDown', { mode: 3 });
  const wind = (await state(p)).wind;
  assert.equal(wind.overviewActive, false);
  assert.equal(wind.enabled, true, 'in-flight solar wind overlay remains available');
  return result;
};
cases.navigationDialogs = async context => {
  const p = await page(context);
  const result = {};
  await preview(p);
  result.preview = await takeover(p, 'ArrowDown', { closed: ['#kuiper-warp-dialog[open]'] });
  assert.equal(warpCount(await state(p)), 0);
  await preview(p);
  await click(p, '#kuiper-warp-start');
  await step(p, 5);
  assert.ok(['preparing', 'transit'].includes((await state(p)).warp.phase), 'warp has not yet committed');
  result.cancelWarp = await takeover(p, 'ArrowRight', { closed: ['#kuiper-warp-dialog[open]'] });
  assert.equal(warpCount(await step(p, 220)), 0, 'cancelled preparation cannot commit later');
  await preview(p);
  await click(p, '#kuiper-warp-start');
  // Arrival commits before the lookback finishes. Drive the presentation
  // clock until the panel is shown, without consuming the first flight input.
  for (let i = 0; i < 16; i++) {
    await p.waitForTimeout(30);
    const { warp } = await step(p, 40, true);
    if (warp.atEntry && !warp.cinematic.active) break;
  }
  await visible(p, '#kuiper-warp-arrival');
  await click(p, '#kuiper-warp-map');
  await visible(p, '#kuiper-navigation-map[open]');
  result.map = await takeover(p, 'ArrowDown', { closed: ['#kuiper-navigation-map[open]'] });
  assert.equal(warpCount(await state(p)), 1);
  return result;
};
cases.exploration = async context => {
  const p = await page(context, false);
  await click(p, '#exploration-open');
  const root = p.getByTestId('exploration-screen');
  await wait(p, () => document.querySelector('[data-testid="exploration-screen"][data-ready="true"][data-static="false"]'));
  const result = {};
  const canvas = p.locator('.exploration-canvas');
  const distance = () => p.getByTestId('flight-distance').innerText();
  const camera = p.getByTestId('exploration-camera-toggle');
  const mode = async expected => wait(p, m => document.querySelector('[data-testid="exploration-camera-toggle"]')?.dataset.mode === m, String(expected));
  async function fly(key, expectedMode, dismissed) {
    const before = await distance();
    await p.keyboard.down(key);
    try {
      await mode(expectedMode);
      if (dismissed) await hidden(p, dismissed);
      assert.equal(await canvas.evaluate(el => document.activeElement === el), true);
      await wait(p, prior => document.querySelector('[data-testid="flight-distance"]')?.textContent !== prior, before);
      return { key, mode: expectedMode, before, after: await distance() };
    } finally { await p.keyboard.up(key); }
  }
  await selectExplorationCamera(p, 3);
  await mode(3);
  await selectExplorationCamera(p, 4);
  await mode(4);
  result.free = await fly('ArrowDown', 3);
  await p.getByTestId('approach-target').click();
  await camera.click();
  result.chooser = await fly('ArrowDown', 3, '.exploration-camera-chooser');
  await p.getByTestId('approach-target').click();
  await p.getByTestId('open-instruments').click();
  await visible(p, '.instrument-layer');
  // A focused instrument control, rather than an editable slider, hands off
  // to the ship immediately and closes the instrument panel.
  result.tools = await fly('ArrowDown', 3, '.instrument-layer');
  await p.getByTestId('approach-target').click();
  await root.getByRole('button', { name: '공전 정지', exact: true }).click();
  result.paused = await fly('ArrowDown', 3);
  assert.ok(await root.getByRole('button', { name: '공전 정지', exact: true }).isVisible());
  return result;
};

const chosen = process.env.QA_SECTIONS?.split(',') || Object.keys(cases);
try {
  for (const name of chosen) {
    const context = await browser.newContext({ viewport: { width: 1100, height: 680 }, deviceScaleFactor: 1,
      reducedMotion: name === 'navigationDialogs' ? 'no-preference' : 'reduce' });
    try {
      report.results[name] = await cases[name](context);
      console.log('PASS', name, JSON.stringify(report.results[name]));
    } catch (error) {
      report.failures[name] = String(error.stack || error);
      console.error('FAIL', name, report.failures[name]);
      await context.pages().at(-1)?.screenshot({ path: join(out, name + '-failure.png'), timeout: 20000 }).catch(() => {});
    } finally {
      await context.close();
      await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2));
    }
  }
  if (Object.keys(report.failures).length || report.errors.length) process.exitCode = 1;
} finally { await browser.close(); }
