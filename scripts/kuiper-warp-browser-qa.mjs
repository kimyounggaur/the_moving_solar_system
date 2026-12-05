// Run against the production build (npm run build and npm run preview).
// QA_SECTIONS accepts comma-separated KW IDs; QA_DISABLED_URL selects an optional
// exploration-disabled production build. This harness never changes game poses.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const base = process.env.QA_URL || 'http://127.0.0.1:4173/';
const out = process.env.QA_OUTPUT_DIR || '/tmp/kuiper-warp-browser-qa';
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
    renderer: 'Chromium SwiftShader software WebGL', dpr: 1,
    timing: 'KW02 uses the real browser animation loop; other cases drive the existing frame callback where stated',
  },
  results: {}, failures: {}, pending: {
    KW03: 'destination collision candidates: separate deterministic unit tests',
    KW04: 'invalid coordinates/all candidates blocked/final safety failure: separate deterministic unit tests',
    KW13: 'Neptune departure interrupted by warp: separate native flight run',
    KW14: 'post-warp physical approach, two optical captures, conclusion: separate native flight run',
    KW15: 'original direct flight scenario: separate native flight run',
    KW20: 'existing real photo and conclusion persistence: separate native flight run',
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
  arrival: '#kuiper-warp-arrival', status: '#kuiper-warp-status',
  target: '#kuiper-warp-target', map: '#kuiper-warp-map', resume: '#kuiper-warp-resume',
  fullMap: '#kuiper-navigation-map', mapClose: '#kuiper-map-close',
};
const state = p => p.evaluate(() => window.__dbgState());
const shot = (p, name) => p.screenshot({ path: join(out, name + '.png'), scale: 'css', timeout: 30000 });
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
    viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: reduced,
    hasTouch: touch, isMobile: touch,
  });
  contexts.push(ctx);
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', error => errors.push(error.message));
  p.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.includes('/assets/app-')) buildPaths.push(path);
  });
  await p.addInitScript(stepped => {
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
        value.setAnimationLoop = callback => { window.qaFrame = callback; };
      },
    });
  }, stepped);
  if (route) await route(p);
  assert.equal((await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 })).status(), 200);
  await wait(p, () => Boolean(window.__intro?.state().ready));
  if (touch) await p.locator('#introGo').tap();
  else await p.locator('#introGo').click();
  await p.locator('#intro').waitFor({ state: 'detached', timeout: 35000 });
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
    const original = renderer.render;
    try {
      for (let i = 0; i < count; i++) {
        renderer.render = render && i === count - 1 ? original : () => {};
        window.qaTime += 1000 / fps;
        window.qaFrame?.(window.qaTime);
      }
      return window.__dbgState();
    } finally {
      renderer.render = original;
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
    for (let i = 0; i < 10; ++i) {
      await p.waitForTimeout(15);
      const s = await step(p, 40, true);
      if (s.warp?.atEntry && await p.locator(sel.dialog).isVisible() === false) break;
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
async function measureButtonFeedback(p) {
  await p.evaluate(() => {
    const dialog = document.getElementById('kuiper-warp-dialog');
    const buttons = new Set(['kuiper-warp-open', 'kuiper-warp-destination', 'kuiper-warp-start']);
    let pending = null;
    window.qaWarpButtonFeedback = [];
    document.addEventListener('click', event => {
      const id = event.target.closest('button')?.id;
      if (event.isTrusted && buttons.has(id)) pending = { id, startedAt: performance.now() };
    }, true);
    new MutationObserver(() => {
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
      const open = indexedDB.open('solar-exploration', 2);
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
  await wait(p, () => window.__dbgState().warp.phase === 'transit');
  const transitStart = await p.evaluate(() => performance.now());
  const during = await state(p);
  approx(during.shipPosition, pre.shipPosition);
  await shot(p, 'KW02-transit');
  const arrived = await finish(p, false);
  const durationMs = await p.evaluate(() => performance.now()) - transitStart;
  assert.ok(durationMs >= 2600 && durationMs < 9000, String(durationMs));
  assert.equal(arrived.targetId, pre.targetId);
  assert.equal(arrived.kuiper.outward, false);
  assert.equal(arrived.kuiper.approached, false);
  assert.equal(arrived.kuiper.completed, false);
  await shot(p, 'KW02-arrived');
  return { pre: pre.shipPosition, arrived: arrived.shipPosition, target: arrived.targetId,
    durationMs, totalMs: await p.evaluate(() => performance.now()) - startTime, elapsedMs: arrived.warp.elapsedMs,
    events: events(arrived), records: (await records(p)).length,
    buttonFeedback: await p.evaluate(() => window.qaWarpButtonFeedback),
    note: 'Earth spawn; Neptune start is covered by separate actual native flight scenario.' };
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
    await click(p, sel.start);
    if (stage === 'transit') {
      await step(p, 1);
      await step(p, 170);
      const during = await state(p);
      assert.equal(during.warp.phase, 'transit');
      assert.ok(during.warp.elapsedMs > 2700 && during.warp.elapsedMs < 3000);
    } else assert.equal((await state(p)).warp.phase, 'preparing');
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
      const realRender = r.render;
      try {
        r.render = () => {};
        for (let i = 0; i < fps * 6; ++i) {
          window.qaTime += 1000 / fps;
          window.qaFrame(window.qaTime);
          const s = window.__dbgState();
          if (s.warp.result === 'success') return s;
        }
        throw Error('warp did not commit under display frame fixture ' + fps);
      } finally { r.render = realRender; }
    }, fps);
    assert.equal(commit.warp.elapsedMs, 3000);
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
cases.KW19 = async () => {
  const p = await tab({ reduced: 'no-preference' });
  await pauseOrbit(p);
  const count = () => p.evaluate(() => ({
    canvases: document.querySelectorAll('canvas').length,
    dialogs: document.querySelectorAll('#kuiper-warp-dialog').length,
    overlays: document.querySelectorAll('#kuiper-warp-dialog .kuiper-warp-effects').length,
    pendingRaf: window.qaPendingRaf.size,
  }));
  const cdp = await p.context().newCDPSession(p);
  const listeners = async () => {
    const all = [];
    for (const expression of ['window', 'document', 'document.querySelector("#kuiper-warp-dialog")']) {
      const { result } = await cdp.send('Runtime.evaluate', { expression });
      const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId });
      all.push(listeners.length);
      await cdp.send('Runtime.releaseObject', { objectId: result.objectId });
    }
    return all;
  };
  await preview(p); await click(p, sel.start); await finish(p);
  await hold(p, 'ArrowUp', 100); await step(p);
  await p.waitForTimeout(250);
  const first = { ...await count(), listeners: await listeners() };
  const samples = [];
  let streakCycles = 0;
  for (let n = 1; n <= 20; ++n) {
    await preview(p); await click(p, sel.start);
    if (n % 4 === 0) {
      await finish(p); await hold(p, 'ArrowUp', 100); await step(p);
    } else {
      if (n % 2 === 0) {
        await step(p, 100);
        if (await p.locator(sel.dialog + ' .kuiper-warp-effects').isVisible()) ++streakCycles;
      }
      await click(p, sel.cancel); await closePreview(p); await step(p, 4);
    }
    if ([1, 10, 20].includes(n)) {
      await p.waitForTimeout(120);
      const snapshot = { cycle: n, ...await count(), listeners: await listeners() };
      samples.push(snapshot);
      assert.deepEqual(snapshot.listeners, first.listeners);
      assert.deepEqual([snapshot.canvases, snapshot.dialogs, snapshot.overlays],
        [first.canvases, first.dialogs, first.overlays]);
      assert.equal(snapshot.pendingRaf, first.pendingRaf);
    }
  }
  assert.ok(streakCycles > 0, 'normal movement streak layer exercised');
  return { first, samples, cycles: 20, streakCycles };
};

const selected = (process.env.QA_SECTIONS || Object.keys(cases).join(',')).split(',').map(s => s.trim()).filter(Boolean);
try {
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
