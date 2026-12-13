// Run against the production build (npm run build and npm run preview).
// QA_SECTIONS accepts comma-separated KW IDs; QA_DISABLED_URL selects an optional
// exploration-disabled production build. This harness never changes game poses.
// QA_LOGIC_ONLY=1 requires named, stepped cases. It omits WebGL draws and
// screenshots and cannot be used to pass timing or resource-count checks.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const base = process.env.QA_URL || 'http://127.0.0.1:4173/';
const out = process.env.QA_OUTPUT_DIR || '/tmp/kuiper-warp-browser-qa';
const dpr = Number(process.env.QA_DPR ?? 1);
const logicOnly = process.env.QA_LOGIC_ONLY === '1';
const introTimeout = Number(process.env.QA_INTRO_TIMEOUT_MS ?? 35000);
const captureTimeout = Number(process.env.QA_CAPTURE_TIMEOUT_MS ?? 30000);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--enable-webgl',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
await mkdir(out, { recursive: true });
const report = {
  url: base, build: process.env.QA_COMMIT || null, timestamp: new Date().toISOString(),
  browser: browser.version(),
  environment: {
    renderer: logicOnly ? 'State and DOM only, no rasterization or screenshots' : 'Chromium SwiftShader software WebGL',
    dpr, logicOnly, introTimeout,
    timing: 'KW02 uses the real browser animation loop; other cases drive the existing frame callback where stated',
  },
  results: {}, failures: {}, pending: {
    KW03: 'destination collision candidates: separate deterministic unit tests',
    KW04: 'invalid coordinates/all candidates blocked/final safety failure: separate deterministic unit tests',
    KW13: 'Neptune departure interrupted by warp: separate native flight run',
    KW14: 'post-warp physical approach, two optical captures, conclusion: separate native flight run',
    KW15: 'original direct flight scenario: separate native flight run',
    KW20: 'existing real photo and conclusion persistence: separate native flight run',
    KW25: '60 Hz luminance and flash analysis: separate WebGL frame capture',
  },
  limitations: [
    'Mobile is viewport/touch emulation; actual device performance, OS screen reader and classroom usability require physical checks.',
    'Visibility interruption dispatches the normal visibilitychange event with document.hidden overridden in the fixture; graphics-context interruption requests WEBGL_lose_context.',
  ],
};
const sel = {
  open: '#kuiper-warp-open', dialog: '#kuiper-warp-dialog',
  destination: '#kuiper-warp-destination', start: '#kuiper-warp-start',
  cancel: '#kuiper-warp-cancel', close: '#kuiper-warp-close',
  skip: '#kuiper-warp-skip', replay: '#kuiper-warp-replay',
  au: '#kuiper-warp-au', gate: '#kuiper-warp-gate', caption: '#kuiper-warp-caption',
  arrival: '#kuiper-warp-arrival', status: '#kuiper-warp-status',
  target: '#kuiper-warp-target', map: '#kuiper-warp-map', resume: '#kuiper-warp-resume',
  fullMap: '#kuiper-navigation-map', mapClose: '#kuiper-map-close',
};
const state = p => p.evaluate(() => window.__dbgState());
const shot = (p, name) => logicOnly ? Promise.resolve() : p.screenshot({ path: join(out, name + '.png'), scale: 'css', timeout: captureTimeout });
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const approx = (a, b, tolerance = 1e-8) => assert.ok(distance(a, b) <= tolerance, JSON.stringify({ a, b, tolerance }));
const closeValue = (a, b, tolerance) => assert.ok(Math.abs(a - b) <= tolerance, JSON.stringify({ a, b, tolerance }));
const body = (s, id) => s.targets.find(entry => entry.id === id);
const events = s => s.kuiper.events ?? [];
const warpCount = s => events(s).filter(e => e.kind === 'warp').length;
const physics = s => ({ position: s.shipPosition, velocity: s.shipVelocity, mode: s.viewMode,
  fov: s.cockpitFov, target: s.targetId, anchor: s.anchorId, profile: s.kuiper.speedProfile,
  nav: { sessionId: s.kuiper.sessionId, departure: s.kuiper.departure, outward: s.kuiper.outward, events: events(s) } });
const focus = p => p.locator('#viewport').focus();
const wait = (p, predicate, arg, timeout = 35000) => p.waitForFunction(predicate, arg, { timeout, polling: 50 });
const buildPaths = [];
let contexts = [];
let errors = [];

async function tab({ stepped = true, reduced = 'reduce', width = 840, height = 560, touch = false, url = base, route } = {}) {
  const ctx = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: dpr, reducedMotion: reduced,
    hasTouch: touch, isMobile: touch,
  });
  contexts.push(ctx);
  const p = await ctx.newPage();
  p.setDefaultTimeout(Number(process.env.QA_ACTION_TIMEOUT_MS ?? 15000));
  p.on('pageerror', error => errors.push(error.message));
  p.on('console', message => {
    if (message.type() === 'error' && /Shader Error|VALIDATE_STATUS|GL_INVALID/.test(message.text())) {
      errors.push(message.text());
    }
  });
  p.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.includes('/assets/app-')) buildPaths.push(path);
  });
  await p.addInitScript(({ stepped, logicOnly }) => {
    localStorage.setItem('movingSolarSystem.intro.v1', JSON.stringify({ seen: true }));
    localStorage.setItem('movingSolarSystem.audio.v1', JSON.stringify({ enabled: false, volume: 0 }));
    if (!stepped) return;
    const realRaf = window.requestAnimationFrame.bind(window);
    const realCancel = window.cancelAnimationFrame.bind(window);
    const pending = new Set();
    window.qaPendingRaf = pending;
    window.requestAnimationFrame = callback => {
      const id = realRaf(time => { pending.delete(id); callback(time); });
      pending.add(id);
      return id;
    };
    window.cancelAnimationFrame = id => { pending.delete(id); realCancel(id); };
    let renderer;
    Object.defineProperty(window, '__renderer', {
      configurable: true,
      get: () => renderer,
      set(value) {
        renderer = value;
        if (logicOnly) {
          value.render = value.compile = () => {};
          value.compileAsync = async () => {};
        }
        value.setAnimationLoop = callback => { window.qaFrame = callback; };
      },
    });
  }, { stepped, logicOnly });
  if (route) await route(p);
  assert.equal((await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 })).status(), 200);
  await wait(p, () => Boolean(window.__intro?.state().ready), undefined, introTimeout);
  if (touch) await p.locator('#introGo').tap();
  else await p.locator('#introGo').click();
  await p.locator('#intro').waitFor({ state: 'detached', timeout: introTimeout });
  await p.waitForLoadState('networkidle');
  if (stepped) {
    await p.evaluate(() => { window.qaTime = performance.now(); });
    await step(p, 2, true);
  }
  assert.equal((await state(p)).viewMode, 1);
  await p.locator(sel.open).waitFor({ state: 'visible' });
  return p;
}

async function step(p, count = 1, render = false, fps = 60) {
  return p.evaluate(({ count, render, fps }) => {
    const renderer = window.__renderer;
    const original = renderer.render, clearDepth = renderer.clearDepth;
    const skip = () => {};
    try {
      for (let i = 0; i < count; i++) {
        // Skip the depth clears together with the corresponding GPU passes.
        const draw = render && i === count - 1;
        renderer.render = draw ? original : skip;
        renderer.clearDepth = draw ? clearDepth : skip;
        window.qaTime += 1000 / fps;
        window.qaFrame?.(window.qaTime);
      }
      return window.__dbgState();
    } finally {
      renderer.render = original;
      renderer.clearDepth = clearDepth;
    }
  }, { count, render, fps });
}
const click = async (p, selector, touch = false) => touch ? p.locator(selector).tap() : p.locator(selector).click();
async function preview(p, touch = false) {
  await click(p, sel.open, touch);
  await p.locator(sel.dialog).waitFor({ state: 'visible' });
  await click(p, sel.destination, touch);
  await p.locator(sel.start).waitFor({ state: 'visible' });
  return state(p);
}
async function finish(p, stepped = true) {
  if (!stepped) {
    await p.locator(sel.arrival).waitFor({ state: 'visible', timeout: 20000 });
  } else {
    // The preparation promise may settle after the button event task.
    for (let i = 0; i < 14; ++i) {
      await p.waitForTimeout(15);
      const s = await step(p, 40, true);
      if (s.warp?.atEntry && await p.locator(sel.arrival).isVisible()) break;
    }
    await p.locator(sel.arrival).waitFor({ state: 'visible' });
  }
  const arrived = await state(p);
  assert.equal(arrived.warp.atEntry, true);
  assert.equal(warpCount(arrived), 1);
  assert.equal(arrived.kuiper.travelMode, 'warp');
  assert.ok(arrived.warp.lastEntry);
  const sun = body(arrived, 'sun').center;
  closeValue(distance(arrived.shipPosition, sun), 21.75280899, .00001);
  approx(arrived.shipPosition, arrived.warp.lastEntry, .00001);
  return arrived;
}
async function closePreview(p, touch = false) {
  await click(p, sel.close, touch);
  await p.locator(sel.dialog).waitFor({ state: 'hidden' });
}
async function startTransit(p, touch = false) {
  await click(p, sel.start, touch);
  // The first frame after preparation defines t = 0, regardless of load time.
  for (let i = 0; i < 100; ++i) {
    const s = await step(p);
    if (s.warp.phase === 'transit') {
      assert.equal(s.warp.elapsedMs, 0);
      return s;
    }
    assert.equal(s.warp.phase, 'preparing');
    await p.waitForTimeout(20);
  }
  assert.fail('Warp failed to enter transit');
}
async function selectView(p, mode) {
  await focus(p);
  await p.keyboard.press(String(mode));
  // Mode blending starts at performance.now(), even with the stepped renderer.
  await p.evaluate(() => { window.qaTime = Math.max(window.qaTime, performance.now()); });
  assert.equal((await step(p, 24, true)).viewMode, mode);
}
async function measureButtonFeedback(p) {
  await p.evaluate(() => {
    const dialog = document.getElementById('kuiper-warp-dialog');
    const buttons = new Set(['kuiper-warp-open', 'kuiper-warp-destination', 'kuiper-warp-start']);
    let pending = null;
    window.qaWarpButtonFeedback = [];
    window.qaWarpPhases = {};
    window.qaTransitPositions = [];
    document.addEventListener('click', event => {
      const id = event.target.closest('button')?.id;
      if (event.isTrusted && buttons.has(id)) pending = { id, startedAt: performance.now() };
    }, true);
    new MutationObserver(() => {
      const snapshot = window.__dbgState();
      const phase = snapshot.warp?.phase;
      if (phase && !(phase in window.qaWarpPhases)) window.qaWarpPhases[phase] = performance.now();
      if (phase === 'transit') window.qaTransitPositions.push(snapshot.shipPosition);
      if (!pending) return;
      window.qaWarpButtonFeedback.push({ id: pending.id, elapsedMs: performance.now() - pending.startedAt,
        phase: dialog.dataset.phase, viewport: [innerWidth, innerHeight], dpr: devicePixelRatio });
      pending = null;
    }).observe(dialog, { attributes: true, attributeFilter: ['data-phase', 'open'] });
  });
}

async function pauseOrbit(p) {
  for (const id of ['#native-menu summary', '#flight-tools-toggle', '#pp', '#native-time-close']) {
    await click(p, id);
    await step(p);
  }
  await focus(p);
  const before = (await state(p)).simOrbit;
  await step(p, 20);
  assert.equal((await state(p)).simOrbit, before);
}
async function hold(p, key, frames) {
  await focus(p);
  await p.keyboard.down(key);
  const s = await step(p, frames, true);
  await p.keyboard.up(key);
  return s;
}
async function records(p) {
  return p.evaluate(async () => {
    if (!(await indexedDB.databases()).some(row => row.name === 'solar-exploration')) return [];
    return new Promise((resolve, reject) => {
      const open = indexedDB.open('solar-exploration');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        if (!db.objectStoreNames.contains('observations')) { db.close(); resolve([]); return; }
        const rows = db.transaction('observations').objectStore('observations').getAllKeys();
        rows.onerror = () => { db.close(); reject(rows.error); };
        rows.onsuccess = () => { db.close(); resolve(rows.result); };
      };
    });
  });
}

const cases = {};
cases.KW01 = async () => {
  const p = await tab();
  const before = physics(await state(p));
  const pre = await preview(p);
  assert.deepEqual(physics(pre), before);
  assert.equal(pre.warp.paused, true);
  await step(p, 90);
  assert.deepEqual(physics(await state(p)), before);
  await shot(p, 'KW01-preview');
  await closePreview(p);
  assert.deepEqual(physics(await state(p)), before);
  assert.deepEqual(await records(p), []);
  return { previewPosition: pre.shipPosition, candidate: pre.warp.candidate.position, restored: true, records: 0 };
};
cases.KW02 = async () => {
  const p = await tab({ stepped: false, reduced: 'no-preference' });
  await measureButtonFeedback(p);
  const pre = await preview(p);
  const startTime = await p.evaluate(() => performance.now());
  await click(p, sel.start);
  // Sample in the page at each transit mutation. A separate host round trip
  // after seeing 'transit' can arrive after the final commit on a busy GPU.
  await wait(p, () => window.__dbgState().warp.phase === 'arrived');
  const { positions, durationMs } = await p.evaluate(() => ({
    positions: window.qaTransitPositions,
    durationMs: window.qaWarpPhases.arrived - window.qaWarpPhases.transit,
  }));
  assert.ok(positions.length > 0);
  for (const position of positions) approx(position, pre.shipPosition);
  assert.ok(durationMs >= 2600 && durationMs < 9000, String(durationMs));
  const arrived = await finish(p, false);
  assert.equal(arrived.warp.elapsedMs, 4000);
  assert.equal(arrived.targetId, pre.targetId);
  assert.equal(arrived.kuiper.outward, false);
  assert.equal(arrived.kuiper.approached, false);
  assert.equal(arrived.kuiper.completed, false);
  const result = { pre: pre.shipPosition, arrived: arrived.shipPosition, target: arrived.targetId,
    timing: arrived.warp.cinematic.timing, transitSamples: positions.length,
    durationMs, totalMs: await p.evaluate(() => performance.now()) - startTime, elapsedMs: arrived.warp.elapsedMs,
    events: events(arrived), records: (await records(p)).length,
    buttonFeedback: await p.evaluate(() => window.qaWarpButtonFeedback),
    note: 'Earth spawn; Neptune start is covered by separate actual native flight scenario.' };
  console.log('KW02 before capture', JSON.stringify(result));
  // Collect timing from the live loop. Once the controls are back and all
  // assertions have passed, hold that frame for the final screenshot.
  await p.evaluate(() => window.__renderer.setAnimationLoop(null));
  await shot(p, 'KW02-arrived');
  assert.equal(await p.locator('#ui > .caption').isVisible(), false);
  await p.locator('#kuiper-warp-dismiss').click();
  await p.locator('#ui > .caption').waitFor({ state: 'visible' });
  assert.equal((await state(p)).targetId, pre.targetId);
  return result;
};
cases.KW05 = async () => {
  const p = await tab({ reduced: 'no-preference' });
  const pre = await preview(p);
  await p.locator(sel.start).focus();
  await p.keyboard.down('Enter');
  await p.keyboard.down('Enter');
  await p.keyboard.down('Enter');
  const begun = await state(p);
  await p.keyboard.up('Enter');
  assert.ok(begun.warp.requestId);
  await step(p, 50);
  assert.equal((await state(p)).warp.requestId, begun.warp.requestId);
  const arrived = await finish(p);
  assert.equal(warpCount(arrived), 1);
  await step(p, 180);
  assert.equal(warpCount(await state(p)), 1);
  return { requestId: begun.warp.requestId, destination: pre.warp.candidate.position, warpEvents: warpCount(arrived) };
};
cases.KW06 = async () => {
  const p = await tab({ reduced: 'no-preference' });
  const results = [];
  for (const stage of ['preparing', 'transit']) {
    const pre = await preview(p);
    const before = physics(pre);
    if (stage === 'transit') {
      await startTransit(p);
      const during = await step(p, 230);
      assert.equal(during.warp.phase, 'transit');
      assert.ok(during.warp.elapsedMs > 3700 && during.warp.elapsedMs < 4000);
    } else {
      await click(p, sel.start);
      assert.equal((await state(p)).warp.phase, 'preparing');
    }
    await click(p, sel.cancel);
    await step(p, 200);
    const after = await state(p);
    assert.equal(after.warp.phase, 'preview');
    assert.deepEqual(physics(after), before);
    assert.equal(warpCount(after), 0);
    assert.equal(after.warp.result, 'cancelled');
    await closePreview(p);
    assert.deepEqual(physics(await state(p)), before);
    results.push({stage, before: before.position, after: after.shipPosition, events: warpCount(after)});
  }
  return results;
};
cases.KW07 = async () => {
  const p = await tab({ reduced: 'no-preference' });
  const before = physics(await preview(p));
  await click(p, sel.start);
  await step(p, 60);
  await p.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await step(p, 200);
  await p.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await step(p, 3);
  const hiddenThenReturned = await state(p);
  assert.deepEqual(physics(hiddenThenReturned), before);
  assert.equal(hiddenThenReturned.warp.result, 'interrupted');
  assert.equal(warpCount(hiddenThenReturned), 0);
  await closePreview(p);
  const beforeLoss = physics(await preview(p));
  await click(p, sel.start);
  await step(p, 50);
  const extension = await p.evaluate(() => {
    const ext = window.__renderer.getContext().getExtension('WEBGL_lose_context');
    if (!ext) return false;
    window.qaLostContext = ext;
    ext.loseContext();
    return true;
  });
  assert.ok(extension, 'WEBGL_lose_context should exist in the software-rendered QA environment');
  await wait(p, () => window.__dbgState().warp.result === 'interrupted');
  await p.evaluate(() => { window.qaLostContext.restoreContext(); delete window.qaLostContext; });
  await p.waitForTimeout(650);
  await step(p, 200);
  const afterLoss = await state(p);
  assert.deepEqual(physics(afterLoss), beforeLoss);
  assert.equal(warpCount(afterLoss), 0);
  await shot(p, 'KW07-interrupted');
  return { visibility: hiddenThenReturned.warp.result, contextLoss: afterLoss.warp.result, events: 0,
    note: 'Preparation timeout and stale asynchronous completion are independently covered by state-machine tests.' };
};
cases.KW08 = async () => {
  const found = [];
  for (const mode of [1, 2, 3]) {
    const p = await tab();
    await pauseOrbit(p);
    await focus(p);
    await p.keyboard.press(String(mode));
    await step(p, 20);
    if (mode === 1) {
      const scenePoint = await p.evaluate(() => {
        for (let y = innerHeight * .25; y < innerHeight * .75; y += 25) {
          for (let x = innerWidth * .25; x < innerWidth * .75; x += 25) {
            const node = document.elementFromPoint(x, y);
            if (node === window.__renderer.domElement || node?.matches('.lbl')) return { x, y };
          }
        }
        return null;
      });
      assert.ok(scenePoint, 'visible cockpit scene');
      await p.mouse.move(scenePoint.x, scenePoint.y);
      await p.mouse.wheel(0, -150);
      await p.waitForTimeout(60);
      await step(p);
      assert.ok((await state(p)).cockpitFov < 50);
    }
    await focus(p);
    await p.keyboard.down('ArrowUp');
    await step(p, 5);
    const pre = await preview(p);
    assert.equal(pre.viewMode, mode);
    await click(p, sel.start);
    const arrived = await finish(p);
    assert.equal(arrived.viewMode, mode);
    assert.equal(arrived.cockpitFov, pre.cockpitFov);
    assert.equal(arrived.targetId, pre.targetId);
    assert.equal(arrived.kuiper.speedProfile, pre.kuiper.speedProfile);
    assert.ok(Math.hypot(...arrived.shipVelocity) < 1e-7);
    // A held key generates a repeat event after the modal closes.
    await p.keyboard.down('ArrowUp'); await step(p, 15);
    const repeated = await state(p);
    assert.equal(repeated.input.forward, 0);
    approx(repeated.shipPosition, arrived.shipPosition, 1e-7);
    await p.keyboard.up('ArrowUp');
    const moved = await hold(p, 'ArrowUp', 40);
    assert.ok(distance(moved.shipPosition, arrived.shipPosition) > .0001);
    found.push({ mode, fov: arrived.cockpitFov, before: pre.shipPosition,
      arrival: arrived.shipPosition, speed: Math.hypot(...arrived.shipVelocity), resumed: moved.shipPosition });
    await p.context().close();
  }
  return found;
};
cases.KW09 = async () => {
  const p = await tab();
  await focus(p); await p.keyboard.press('3'); await step(p, 20);
  await p.keyboard.press('4'); await step(p, 20);
  const pre = await preview(p);
  assert.equal(pre.viewMode, 4);
  await click(p, sel.start);
  const arrived = await finish(p);
  assert.equal(arrived.viewMode, 4);
  assert.equal(arrived.parked, true);
  assert.equal(arrived.focused, null);
  approx(arrived.tgt, arrived.shipPosition, .002);
  await click(p, sel.resume);
  await step(p, 2, true);
  const resumed = await state(p);
  assert.equal(resumed.viewMode, 3);
  approx(resumed.shipPosition, arrived.shipPosition, .0001);
  return { mode: arrived.viewMode, parked: arrived.parked, center: arrived.tgt, resumedMode: resumed.viewMode };
};
cases.KW10 = async () => {
  const p = await tab();
  await pauseOrbit(p);
  await preview(p); await click(p, sel.start);
  const arrived = await finish(p);
  const data = () => p.locator(sel.fullMap + ' canvas').evaluate(el => ({
    entry: JSON.parse(el.dataset.entryPoint), ship: JSON.parse(el.dataset.shipPoint),
    target: JSON.parse(el.dataset.targetPoint), side: el.dataset.projectionSide ?? el.dataset.side,
  }));
  const positions = [];
  await click(p, sel.map);
  await p.locator(sel.fullMap).waitFor({ state: 'visible' });
  for (const side of [false, true]) {
    await click(p, sel.fullMap + ' button[data-side="' + side + '"]');
    await p.waitForTimeout(120);
    const points = await data();
    assert.ok(distance(points.entry, points.ship) <= 1);
    positions.push(points);
  }
  await step(p, 90);
  approx((await state(p)).shipPosition, arrived.shipPosition);
  await shot(p, 'KW10-side');
  await click(p, sel.mapClose);
  const returned = await state(p);
  approx(returned.shipPosition, arrived.shipPosition);
  assert.equal(returned.viewMode, arrived.viewMode);
  const moved = await hold(p, 'ArrowUp', 160);
  assert.ok(distance(arrived.shipPosition, moved.shipPosition) > .08);
  await click(p, sel.map);
  await click(p, sel.fullMap + ' button[data-side="true"]');
  await p.waitForTimeout(120);
  const after = await data();
  approx(after.entry, positions[1].entry, .001);
  assert.ok(distance(after.entry, after.ship) > .1);
  await click(p, sel.mapClose);
  return { positions, after, worldEntry: arrived.warp.lastEntry, moved: moved.shipPosition };
};
cases.KW11 = async () => {
  const p = await tab();
  await pauseOrbit(p);
  await preview(p); await click(p, sel.start); await finish(p);
  await click(p, sel.open);
  await click(p, sel.destination);
  assert.ok((await p.locator(sel.dialog).innerText()).includes('이미 카이퍼 벨트 입구'));
  assert.equal(await p.locator(sel.start).isVisible(), false);
  assert.ok(await p.locator('#kuiper-warp-entry-map').isVisible());
  assert.ok(await p.locator('#kuiper-warp-entry-target').isVisible());
  await closePreview(p);
  await hold(p, 'ArrowUp', 100);
  await step(p, 15);
  assert.equal((await state(p)).warp.atEntry, false);
  await preview(p);
  assert.equal(await p.locator(sel.start).isEnabled(), true);
  return { nearbyBlocked: true, movedAwayAllowed: true, note: 'Equal-radius opposite-side case is covered by coordinate unit tests.' };
};
cases.KW12 = async () => {
  const results = [];
  for (const fps of [30, 60, 120]) {
    const p = await tab({ reduced: 'no-preference' });
    await pauseOrbit(p);
    await preview(p); await click(p, sel.start);
    const commit = await p.evaluate(fps => {
      const r = window.__renderer;
      const realRender = r.render, clearDepth = r.clearDepth;
      try {
        r.render = r.clearDepth = () => {};
        for (let i = 0; i < fps * 6; ++i) {
          window.qaTime += 1000 / fps;
          window.qaFrame(window.qaTime);
          const s = window.__dbgState();
          if (s.warp.result === 'success') return s;
        }
        throw Error('warp did not commit under display frame fixture ' + fps);
      } finally { r.render = realRender; r.clearDepth = clearDepth; }
    }, fps);
    assert.equal(commit.warp.elapsedMs, 4000);
    assert.equal(warpCount(commit), 1);
    assert.ok(Math.hypot(...commit.shipVelocity) < 1e-7);
    const after = await step(p, 1, true, fps);
    approx(after.shipPosition, commit.shipPosition, 1e-7);
    assert.equal(warpCount(after), 1);
    assert.ok(after.clearance >= 0);
    results.push({ fps, committed: commit.shipPosition, nextFrame: after.shipPosition,
      nextSpeed: Math.hypot(...after.shipVelocity), clearance: after.clearance, events: warpCount(after) });
    await p.context().close();
  }
  for (const result of results) approx(result.committed, results[0].committed, 1e-7);
  return results;
};
cases.KW16 = async () => {
  const p = await tab();
  await p.evaluate(() => {
    window.qaArrivalAnnouncements = 0;
    const live = document.getElementById('kuiper-warp-announcement');
    new MutationObserver(() => {
      if (live.textContent.includes('카이퍼 벨트 입구 도착')) ++window.qaArrivalAnnouncements;
    }).observe(live, { childList: true, characterData: true, subtree: true });
  });
  assert.equal(await p.locator('#audio-toggle').getAttribute('aria-pressed'), 'false');
  await p.locator(sel.open).focus();
  await p.keyboard.press('Enter');
  await p.locator(sel.dialog).waitFor({ state: 'visible' });
  assert.equal(await p.evaluate(() => document.activeElement.id), 'kuiper-warp-destination');
  await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'kuiper-warp-start');
  await p.keyboard.press('Enter');
  await step(p, 4, true);
  const arrived = await finish(p);
  assert.equal(arrived.warp.elapsedMs, 0);
  assert.equal(await p.evaluate(() => document.activeElement.id), 'viewport');
  assert.equal(arrived.audio.enabled, false);
  const live = await p.locator('#kuiper-warp-announcement').evaluate(el => ({
    role: el.getAttribute('role'), live: el.getAttribute('aria-live'), text: el.textContent,
  }));
  assert.match(live.text, /카이퍼 벨트 입구 도착/);
  assert.equal(live.role, 'status');
  assert.equal(live.live, 'polite');
  await step(p, 10);
  const announcements = await p.evaluate(() => window.qaArrivalAnnouncements);
  assert.equal(announcements, 1);
  return { reducedMotion: true, soundEnabled: arrived.audio.enabled, focus: 'viewport', live, announcements };
};
cases.KW17 = async () => {
  const results = [];
  for (const [width, height] of [[320, 568], [390, 844], [844, 390]]) {
    const p = await tab({ width, height, touch: true });
    await measureButtonFeedback(p);
    const pre = await preview(p, true);
    const layout = () => p.locator(sel.dialog).evaluate(el => ({
      viewport: [innerWidth, innerHeight],
      overflow: el.scrollWidth > el.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth,
      controls: [...el.querySelectorAll('button')].filter(btn => btn.getClientRects().length &&
        !btn.closest('[hidden]') && getComputedStyle(btn).visibility !== 'hidden').map(btn => {
        const r = btn.getBoundingClientRect();
        return { id: btn.id, width: r.width, height: r.height };
      }),
    }));
    const normal = await layout();
    assert.equal(normal.overflow, false);
    assert.ok(normal.controls.every(b => b.width >= 43.9 && b.height >= 43.9), JSON.stringify(normal));
    await shot(p, 'KW17-' + width + '-' + height);
    await p.setViewportSize({ width: height, height: width });
    await p.waitForTimeout(100);
    const rotated = await layout();
    assert.equal(rotated.overflow, false);
    assert.deepEqual(physics(await state(p)), physics(pre));
    // Browser-level user font-size preference is approximated using a local root size.
    await p.addStyleTag({ content: 'html { font-size: 200% !important; }' });
    const large = await layout();
    assert.equal(large.overflow, false);
    await click(p, sel.start, true);
    await finish(p);
    const buttonFeedback = await p.evaluate(() => window.qaWarpButtonFeedback);
    assert.ok(buttonFeedback.some(button => button.id === 'kuiper-warp-start'));
    results.push({ normal, rotated, large, buttonFeedback });
    await p.context().close();
  }
  return results;
};
cases.KW18 = async () => {
  let blockedHighModelRequests = 0;
  const p = await tab({ route: async p => p.route('**/exploration/kuiper/models/arrokoth-high.glb', route => {
    ++blockedHighModelRequests; return route.abort();
  }) });
  await preview(p); await click(p, sel.start); await finish(p);
  await click(p, sel.map); await p.locator(sel.fullMap).waitFor({ state: 'visible' });
  await click(p, sel.mapClose);
  let disabled = 'not supplied';
  if (process.env.QA_DISABLED_URL) {
    const p2 = await tab({ url: process.env.QA_DISABLED_URL });
    await preview(p2); await click(p2, sel.start); await finish(p2);
    await click(p2, sel.target);
    await step(p2, 3);
    assert.equal((await state(p2)).targetId, 'arrokoth');
    assert.equal(await p2.locator('#kuiper-native-optical').isVisible(), false);
    disabled = 'arrival, map and manual target work; optical controls absent';
  }
  return { blockedHighModelRequests, mapWorks: true, disabled,
    note: blockedHighModelRequests ? 'high model request was actually blocked' : 'high model outside load range; no request occurred' };
};
// Compare the same post-flight state each time, after exercising every render
// pass once. A first use may legitimately compile a shader or upload a texture.
async function repeatedJourneys(skip) {
  const p = await tab({ reduced: 'no-preference' });
  await pauseOrbit(p);
  await selectView(p, 2);
  const count = () => p.evaluate(() => {
    const info = window.__renderer.info;
    let objects = 0;
    window.__scene.traverse(() => { ++objects; });
    return {
      objects, ...info.memory, programs: info.programs.length,
      visible: window.__dbgState().warp.cinematic.visible,
      canvases: document.querySelectorAll('canvas').length,
      elements: document.querySelectorAll('[id^=kuiper-warp-], #kuiper-warp-dialog *').length,
      pendingRaf: window.qaPendingRaf.size,
    };
  });
  const cdp = await p.context().newCDPSession(p);
  const listeners = async () => {
    const all = [];
    for (const expression of ['window', 'document', 'document.querySelector("#kuiper-warp-dialog")',
      'document.querySelector("#kuiper-warp-skip")', 'document.querySelector("#kuiper-warp-replay")']) {
      const { result } = await cdp.send('Runtime.evaluate', { expression });
      const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId });
      all.push(listeners.length);
      await cdp.send('Runtime.releaseObject', { objectId: result.objectId });
    }
    return all;
  };
  const cycle = async cancel => {
    await preview(p);
    await startTransit(p);
    const transit = await step(p, 128, true);
    assert.ok(transit.warp.cinematic.visible > 0 && transit.warp.cinematic.streaks > 0);
    if (cancel) {
      await click(p, sel.cancel);
      await step(p, 20, true);
      await closePreview(p);
      await step(p, 4, true);
    } else {
      if (skip) await click(p, sel.skip);
      else await step(p, 110, true);
      const completed = await step(p, skip ? 20 : 220, true);
      assert.equal(completed.warp.atEntry, true);
      assert.equal(completed.warp.cinematic.active, false);
      assert.equal(warpCount(completed), 1);
      await hold(p, 'ArrowUp', 100);
      await step(p, 2, true);
    }
  };
  await cycle(false);
  await cycle(true);
  await p.waitForTimeout(250);
  const first = { ...await count(), listeners: await listeners() };
  assert.equal(first.visible, 0);
  const samples = [];
  for (let n = 1; n <= 20; ++n) {
    await cycle(n % 2 === 1);
    if (n === 1 || n % 5 === 0) console.log(skip ? 'KW24' : 'KW19', n, '/ 20');
    if ([1, 10, 20].includes(n)) {
      await p.waitForTimeout(120);
      const snapshot = { ...await count(), listeners: await listeners() };
      samples.push({ cycle: n, ...snapshot });
      assert.deepEqual(snapshot, first);
    }
  }
  return { first, samples, cycles: 20, cancellations: 10, skips: skip ? 10 : 0 };
}
cases.KW19 = () => repeatedJourneys(false);
cases.KW24 = () => repeatedJourneys(true);

cases.KW21 = async () => {
  const results = [];
  for (const mode of [1, 2, 3, 4]) {
    const p = await tab({ reduced: 'no-preference' });
    await selectView(p, mode);
    if (mode === 1) {
      await click(p, '#ship-view-toggle');
      await click(p, '#cockpit-zoom [data-zoom="in"]');
      await step(p, 2);
      assert.ok((await state(p)).cockpitFov < 50);
      if (await p.locator('#ship-view-choices').isVisible()) await click(p, '#ship-view-toggle');
    }
    const before = await preview(p);
    await startTransit(p);
    const peak = await step(p, mode === 4 ? 45 : 90, true);
    approx(peak.shipPosition, before.shipPosition);
    assert.equal(peak.simOrbit, before.simOrbit);
    assert.equal(peak.simSpin, before.simSpin);
    closeValue(peak.viewFov, mode === 4 ? before.viewFov : Math.min(86, before.viewFov * 1.72), 1e-4);
    const after = await finish(p);
    const idle = await step(p, 40, true);
    assert.equal(idle.warp.cinematic.active, false);
    assert.equal(idle.warp.cinematic.visible, 0);
    assert.equal(idle.viewMode, mode);
    assert.equal(idle.viewFov, before.viewFov);
    assert.equal(idle.cockpitFov, before.cockpitFov);
    assert.equal(after.warp.elapsedMs, mode === 4 ? 1500 : 4000);
    results.push({ mode, before: before.viewFov, peak: peak.viewFov, after: idle.viewFov });
    await p.context().close();
  }
  return results;
};

const hull = p => p.evaluate(() => {
  const root = window.__scene.getObjectByName('Survey vessel');
  const layers = [];
  root.traverse(node => layers.push(node.layers.mask));
  return {
    position: root.position.toArray(), rotation: root.quaternion.toArray(),
    scale: root.scale.toArray(), layers, visible: root.visible,
    plumes: root.getObjectByName('Ship plasma thrusters').visible,
    ui: ['panel', 'native-rail', 'flight-controls', 'kuiper-warp-preview'].map(id =>
      document.getElementById(id).checkVisibility({ checkVisibilityCSS: true, checkOpacity: true })),
  };
});
cases.KW22 = async () => {
  const p = await tab({ reduced: 'no-preference' });
  await selectView(p, 2);
  const checks = [];
  const before = await preview(p);
  const original = await hull(p);
  for (const frames of [30, 78, 150, 228]) {
    await startTransit(p);
    const inFlight = await step(p, frames, true);
    closeValue(inFlight.warp.elapsedMs, frames * 1000 / 60, .01);
    assert.equal(inFlight.warp.cinematic.active, true);
    assert.ok(distance(inFlight.viewPosition, before.viewPosition) > 1e-5);
    if (frames === 78) await p.keyboard.press('Escape');
    else await click(p, sel.cancel);
    // Remain on the frozen preview to compare the exact departure pose.
    const restored = await step(p, 18, true);
    assert.equal(restored.warp.result, 'cancelled');
    assert.equal(restored.warp.cinematic.active, false);
    assert.equal(restored.warp.cinematic.visible, 0);
    assert.deepEqual(physics(restored), physics(before));
    assert.equal(restored.viewFov, before.viewFov);
    approx(restored.viewPosition, before.viewPosition);
    approx(restored.viewQuaternion, before.viewQuaternion);
    assert.deepEqual(restored.thrusterOutput, before.thrusterOutput);
    assert.deepEqual(await hull(p), original);
    assert.equal(await p.locator(sel.start).isVisible(), true);
    checks.push({ cancelledAtMs: Math.round(inFlight.warp.elapsedMs), restoredMs: 300 });
  }
  return checks;
};

cases.KW23 = async () => {
  const p = await tab({ reduced: 'no-preference' });
  const before = await preview(p);
  await startTransit(p);
  const during = await step(p, 90, true);
  assert.equal(warpCount(during), 0);
  await click(p, sel.skip);
  const committed = await step(p, 1, true);
  assert.equal(committed.warp.phase, 'arrived');
  assert.equal(committed.warp.cinematic.lookback, false);
  approx(committed.shipPosition, before.warp.candidate.position);
  const settled = await step(p, 20, true);
  assert.equal(settled.warp.cinematic.active, false);
  assert.equal(await p.locator(sel.arrival).isVisible(), true);
  const after = await step(p, 300);
  const all = [...after.kuiper.history, ...events(after)].filter(e => e.kind === 'warp');
  assert.equal(all.length, 1);
  assert.equal(all[0].requestId, during.warp.requestId);
  assert.equal(after.kuiper.completed, false);
  return { fromMs: during.warp.elapsedMs, committed: committed.shipPosition, events: all };
};

cases.KW26 = async () => {
  const p = await tab({ reduced: 'no-preference' });
  await selectView(p, 2);
  const before = await preview(p);
  await startTransit(p);
  const looking = await step(p, 300, true);
  assert.equal(looking.warp.phase, 'arrived');
  assert.equal(looking.warp.paused, false);
  assert.equal(looking.warp.cinematic.lookback, true);
  assert.equal(await p.locator(sel.arrival).isVisible(), false);
  assert.match(await p.locator(sel.caption).innerText(), /떠나온 태양계.*35 AU/);
  await shot(p, 'KW26-lookback');
  await p.keyboard.down('ArrowUp');
  const first = await step(p);
  assert.equal(first.input.forward, 1);
  const after = await step(p, 17, true);
  await p.keyboard.up('ArrowUp');
  assert.equal(after.warp.cinematic.active, false);
  assert.equal(after.viewFov, before.viewFov);
  assert.ok(distance(after.shipPosition, looking.shipPosition) > .00001);
  assert.equal(await p.locator(sel.arrival).isVisible(), true);
  const text = await p.locator(sel.arrival).innerText();
  assert.match(text, /4시간 51분/);
  assert.match(text, /35분의 1.*1,225분의 1/);
  await click(p, sel.replay);
  const replay = await step(p, 90, true);
  assert.equal(replay.warp.cinematic.lookback, true);
  assert.equal(warpCount(replay), 1);
  await p.mouse.click(420, 280);
  const exited = await step(p, 18);
  assert.equal(exited.warp.cinematic.active, false);
  assert.equal(warpCount(exited), 1);
  return { firstInput: first.input, moved: distance(after.shipPosition, looking.shipPosition),
    restoredWithinMs: 300, replayInterrupted: true };
};

cases.KW27 = async () => {
  const p = await tab({ reduced: 'no-preference' });
  await preview(p);
  await startTransit(p);
  const muted = (await step(p, 130)).audio;
  assert.equal(muted.contextCount, 0);
  assert.deepEqual(muted.warp, { active: false, sources: 0, starts: 0 });
  await click(p, sel.cancel);
  await step(p, 20);
  await closePreview(p);
  await click(p, '#audio-toggle');
  await wait(p, () => window.__dbgState().audio.active);
  await preview(p);
  await startTransit(p);
  await wait(p, () => window.__dbgState().audio.warp.active, null, 2000);
  const playing = (await step(p, 130)).audio;
  assert.equal(playing.contextState, 'running');
  assert.equal(playing.warp.starts, 1);
  assert.ok(playing.warp.sources > 0);
  await click(p, sel.cancel);
  await step(p, 20);
  await wait(p, () => {
    const audio = window.__dbgState().audio;
    return audio.contextState === 'suspended' && !audio.warp.active && !audio.warp.sources;
  }, null, 2000);
  const silenced = (await state(p)).audio;
  await startTransit(p);
  await click(p, sel.skip);
  await step(p, 20);
  await wait(p, () => window.__dbgState().audio.cueCounts['arrival-ready'] === 1, null, 2000);
  assert.equal((await state(p)).audio.contextCount, 1);
  return { muted: muted.warp, playing: playing.warp, cancelled: silenced.contextState, arrivalCues: 1 };
};

cases.KW28 = async () => {
  const results = [];
  for (const [width, height] of [[320, 568], [390, 844], [844, 390]]) {
    const p = await tab({ reduced: 'no-preference', touch: true, width, height });
    await preview(p, true);
    await startTransit(p, true);
    const during = await step(p, 130, true);
    assert.equal(during.warp.cinematic.portrait, width / height < .8);
    assert.equal(during.warp.cinematic.streaks, 1960);
    assert.equal(await p.evaluate(() => document.activeElement.id), 'kuiper-warp-cancel');
    assert.match(await p.locator(sel.au).innerText(), /태양 거리.*AU/);
    assert.match(await p.locator(sel.gate).innerText(), /목성 궤도 통과.*5\.2 AU/);
    const layout = await p.evaluate(() => {
      const visible = node => node.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true });
      const box = selector => document.querySelector(selector).getBoundingClientRect();
      const area = selector => { const r = box(selector); return r.width * r.height; };
      return {
        labels: [...document.querySelectorAll('.lbl')].filter(visible).length,
        hud: [...document.querySelectorAll('#panel,#native-rail,#flight-controls')].filter(visible).length,
        cardFraction: (area('.kuiper-warp-card') + area('#kuiper-warp-hud')) / (innerWidth * innerHeight),
        buttons: ['#kuiper-warp-cancel', '#kuiper-warp-skip'].map(sel => {
          const { left, top, right, bottom, width, height } = box(sel);
          return { width, height, inside: left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight };
        }),
      };
    });
    assert.equal(layout.labels, 0);
    assert.equal(layout.hud, 0);
    assert.ok(layout.cardFraction > 0 && layout.cardFraction <= .265, JSON.stringify(layout));
    assert.ok(layout.buttons.every(b => b.inside && b.width >= 44 && b.height >= 44), JSON.stringify(layout));
    await shot(p, 'KW28-' + width + '-' + height);
    await p.setViewportSize({ width: height, height: width });
    const rotated = await step(p, 5, true);
    assert.equal(rotated.warp.cinematic.portrait, during.warp.cinematic.portrait);
    await click(p, sel.skip, true);
    await step(p, 20, true);
    assert.equal(await p.locator(sel.arrival).isVisible(), true);
    results.push({ width, height, ...layout });
    await p.context().close();
  }
  return results;
};

cases.KW29 = async () => {
  const p = await tab({ reduced: 'no-preference' });
  const settings = async (quality, style) => {
    await click(p, '#native-menu summary');
    await click(p, '#navSettings');
    await p.locator('#qSel').selectOption(quality);
    await p.locator('#warp-style').selectOption(style);
    await click(p, '#close-panel');
    await step(p, 2);
  };
  const cancel = async () => {
    await click(p, sel.cancel);
    await step(p, 20);
    await closePreview(p);
  };
  const results = [];
  for (const [quality, style] of [['standard', 'full'], ['high', 'simple']]) {
    await settings(quality, style);
    await preview(p);
    await startTransit(p);
    const s = await step(p, 130, true);
    assert.equal(s.quality, quality);
    assert.equal(s.warp.cinematic.simple, true);
    assert.equal(s.warp.cinematic.streaks, 650);
    assert.equal(s.warp.cinematic.gates, 0);
    assert.equal(await p.locator(sel.gate).isVisible(), true);
    results.push({ quality, style, streaks: s.warp.cinematic.streaks });
    await cancel();
  }
  await settings('high', 'full');
  // Feed 12 slow intervals using the same callback as the 30/60/120 Hz checks.
  for (const simple of [false, true]) {
    await preview(p);
    await startTransit(p);
    const s = await step(p, 24, true, 12);
    assert.equal(s.warp.cinematic.simple, simple, 'keep current camera path after a downgrade');
    assert.equal(s.warp.cinematic.lowStreaks, true);
    assert.equal(s.warp.cinematic.streaks, 650);
    results.push({ simulatedHz: 12, simple, streaks: s.warp.cinematic.streaks });
    await cancel();
  }
  await preview(p);
  await click(p, sel.start);
  const instant = await step(p, 3);
  assert.equal(instant.warp.elapsedMs, 0);
  assert.equal(instant.warp.phase, 'arrived');
  assert.equal(instant.warp.cinematic.active, false);
  await p.context().close();
  const reduced = await tab();
  await preview(reduced);
  await click(reduced, sel.start);
  const accessible = await step(reduced, 3);
  assert.equal(accessible.warp.phase, 'arrived');
  assert.equal(accessible.warp.elapsedMs, 0);
  assert.equal(accessible.warp.cinematic.active, false);
  assert.equal(await reduced.locator(sel.replay).isVisible(), false);
  return { results, adaptiveMs: instant.warp.elapsedMs, reducedMotionMs: accessible.warp.elapsedMs };
};

cases.KW30 = async () => {
  const p = await tab({ reduced: 'no-preference' });
  await selectView(p, 4);
  const before = await preview(p);
  await startTransit(p);
  const leap = await step(p, 47, true);
  assert.ok(leap.warp.cinematic.visible > 0);
  assert.equal(leap.warp.cinematic.streaks, 0);
  assert.equal(await p.locator(sel.au).isVisible(), false);
  assert.equal(await p.locator(sel.gate).isVisible(), false);
  await shot(p, 'KW30-launch');
  const almost = await step(p, 42);
  assert.equal(almost.warp.phase, 'transit');
  approx(almost.shipPosition, before.shipPosition);
  const arrived = await step(p, 2, true);
  assert.equal(arrived.warp.phase, 'arrived');
  assert.equal(arrived.warp.elapsedMs, 1500);
  assert.equal(arrived.viewMode, 4);
  assert.equal(arrived.warp.cinematic.lookback, false);
  assert.equal(warpCount(arrived), 1);
  approx(arrived.tgt, arrived.shipPosition, .002);
  assert.equal(await p.locator(sel.replay).isVisible(), false);
  const after = await step(p, 40, true);
  assert.equal(after.warp.cinematic.active, false);
  assert.equal(after.warp.cinematic.visible, 0);
  return { preArrivalMs: almost.warp.elapsedMs, elapsedMs: arrived.warp.elapsedMs, center: arrived.tgt };
};

const selected = (process.env.QA_SECTIONS || Object.keys(cases).join(',')).split(',').map(s => s.trim()).filter(Boolean);
try {
  if (logicOnly && selected.some(id => ['KW02', 'KW19', 'KW24'].includes(id))) {
    throw Error('Select stepped functional cases only. KW02, KW19 and KW24 require WebGL rendering.');
  }
  for (const id of selected) {
    if (!cases[id]) throw new Error('Unknown browser acceptance case ' + id);
    errors = [];
    try {
      const result = await cases[id]();
      assert.deepEqual(errors, []);
      report.results[id] = result;
      console.log(id, 'PASS', JSON.stringify(result).slice(0, 260));
    } catch (error) {
      report.failures[id] = { message: String(error.stack || error), browserErrors: errors };
      console.error(id, 'FAIL', error.message);
      const ctx = contexts.at(-1), p = ctx?.pages().at(-1);
      if (p) {
        report.failures[id].lastState = await state(p).catch(() => null);
        await shot(p, id + '-failure').catch(() => {});
      }
      process.exitCode = 1;
    } finally {
      await Promise.allSettled(contexts.map(ctx => ctx.close()));
      contexts = [];
      report.assets = [...new Set(buildPaths)];
      await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    }
  }
} finally {
  await browser.close();
}
