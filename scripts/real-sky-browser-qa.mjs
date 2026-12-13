// CHROMIUM_EXECUTABLE=/path/to/chromium PLAYWRIGHT_MODULE=playwright node scripts/real-sky-browser-qa.mjs
// QA_PREVIEW=1 tests dist. QA_URL tests an already running app. QA_MAPS=flat,3d controls scope.
// QA_STAGE=2 checks core observation; 3 adds stories; 4 also exercises lessons.
// Three.js frames use a deterministic clock and render at checkpoints. This is a
// functional test, not a phone performance benchmark. Flat mode uses the real clock.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer, preview } from 'vite';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const output = process.env.QA_OUTPUT_DIR || '/tmp/real-sky-qa';
const desktop = { width: 1280, height: 720 };
const phone = { width: 390, height: 844 };
const maps = (process.env.QA_MAPS || 'flat,3d').split(',');
let server, browser;
const stage = Number(process.env.QA_STAGE || 4);
assert.ok([2,3,4].includes(stage));
const results = { stage, maps: {}, errors: [] };
const dataPath = '**/real-orbits/sky.json*';
const day = 86400000;
const shifted = (iso, n) => new Date(Date.parse(iso) + n * day).toISOString().slice(0, 10);
const click = (p, id) => p.locator('#' + id).click();
const state = p => p.evaluate(() => window.__realSky.state());
const setDate = (p, date) => p.evaluate(d => window.__realSky.setDate(d), date);
const loaded = p => p.waitForFunction(() => window.__realSky?.state()?.featured > 0 && document.querySelector('#real-sky'));
const unloaded = p => p.waitForFunction(() => !document.querySelector('#real-sky') && !document.body.classList.contains('real-sky-view'));
const frame = (p, n = 1, draw = false) => p.evaluate(([n, draw]) => window.skyQA?.step(n, draw), [n, draw]);

async function snapshot(p, name) {
  console.log(name);
  if (process.env.QA_PICTURES === '0') return;
  await frame(p, 2, true);
  await p.screenshot({ path: join(output, name + '.png'), timeout: 120000 });
}

async function setup(page, flat, summary) {
  const errors = results.errors;
  page.on('pageerror', e => { errors.push(e.message); console.error(e); });
  page.on('console', m => {
    if (m.type() !== 'error') return;
    if (flat && /WebGL|태양계 장면을 시작하지 못했/.test(m.text())) return;
    errors.push(m.text());
  });
  page.on('request', r => {
    if (new URL(r.url()).pathname.endsWith('/real-orbits/sky.json')) summary.requests++;
    if (/\.jpl\.nasa\.gov$/.test(new URL(r.url()).hostname)) errors.push('Unexpected live data request: ' + r.url());
  });
  await page.addInitScript(noGraphics => {
    localStorage.setItem('movingSolarSystem.intro.v1', JSON.stringify({ seen: true }));
    localStorage.setItem('movingSolarSystem.audio.v1', JSON.stringify({ enabled: false }));
    if (noGraphics) {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        return kind.includes('webgl') ? null : get.call(this, kind, ...args);
      };
      return;
    }
    // Time now derives from performance.now rather than accumulated frames.
    // Drive both clocks using the exact same synthetic frame instants.
    let renderer, callback, clock = performance.now();
    performance.now = () => clock;
    Object.defineProperty(window, '__renderer', {
      configurable: true, get: () => renderer,
      set(value) {
        renderer = value;
        renderer.setAnimationLoop = fn => { callback = fn; };
      },
    });
    window.skyQA = {
      step(count, draw) {
        clock = Math.max(clock || 0, performance.now());
        const render = renderer.render;
        try {
          for (let index = 0; index < count; index++) {
            renderer.render = draw && index === count - 1 ? render : () => {};
            callback(clock += 1000 / 30);
          }
        } finally {
          renderer.render = render;
        }
      },
    };
  }, flat);
  await page.goto(results.url, { waitUntil: 'domcontentloaded' });
  if (flat) {
    await page.locator('#real-sky-flat').waitFor();
  } else {
    await page.waitForFunction(() => window.__intro?.state().ready);
    await click(page, 'introGo');
    await page.locator('#intro').waitFor({ state: 'detached' });
    await page.waitForLoadState('networkidle');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await click(page, 'native-menu summary');
    await click(page, 'navOverview');
    await frame(page, 36);
    await page.locator('#real-sky-open').waitFor();
  }
  assert.equal(summary.requests, 0, 'the initial screen must not fetch the catalogue');
}

const pose = p => p.evaluate(() => {
  const s = window.__dbgState();
  const cam = window.__camera, controls = window.__controls;
  return {
    camera: s.cam, target: s.tgt, up: cam.up.toArray(), view: cam.view?.enabled ? { ...cam.view } : null,
    limits: [controls.minDistance, controls.maxDistance], viewMode: s.viewMode,
    current: s.currentId, highlight: s.currentHl, focus: s.focused, wind: s.wind.overviewActive,
    details: document.getElementById('details').getAttribute('aria-expanded'),
    activities: document.getElementById('native-activities').getAttribute('aria-expanded'),
  };
});
const positions = p => p.evaluate(() => {
  const { simOrbit, targets } = window.__dbgState();
  return { simOrbit, bodies: targets.filter(x => ['mercury', 'earth', 'jupiter', 'neptune'].includes(x.id)).map(x => x.center) };
});

async function recovery(p, summary) {
  const before = await pose(p);
  await p.route(dataPath, route => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }), { times: 1 });
  await click(p, 'real-sky-open');
  await p.waitForFunction(() => document.body.innerText.includes('다시 열어'));
  await unloaded(p);
  assert.deepEqual(await pose(p), before, 'bad data must restore the normal view');
  await frame(p, 2);
  const start = (await positions(p)).simOrbit;
  await frame(p, 10);
  assert.ok((await positions(p)).simOrbit > start, 'normal clock should continue after a failed start');
  summary.recovery = true;
}

async function calendar(p, flat, summary) {
  const first = await state(p);
  assert.equal(first.flat, flat);
  summary.today = first.date;
  assert.equal(first.date, await p.evaluate(() => new Intl.DateTimeFormat('sv-SE').format(new Date())));
  await p.locator('#rs-date').fill('2024-01-31');
  assert.equal((await state(p)).date, '2024-01-31');
  for (const [step, date] of [['+month','2024-02-29'], ['-year','2023-02-28'], ['+year','2024-02-28'],
    ['-month','2024-01-28'], ['+day','2024-01-29'], ['-day','2024-01-28']]) {
    await p.locator('[data-step="' + step + '"]').click();
    assert.equal((await state(p)).date, date, step);
  }
  await p.keyboard.press('ArrowRight');
  assert.equal((await state(p)).date, '2024-01-29');
  await p.keyboard.press('Shift+ArrowLeft');
  assert.equal((await state(p)).date, '2023-12-30');
  const slider = p.locator('#rs-range');
  await slider.press('Home');
  assert.equal((await state(p)).date, '1980-01-01');
  assert.equal((await state(p)).recent, 0);
  await slider.press('End');
  assert.equal((await state(p)).date, '2070-12-31');
  assert.ok((await slider.getAttribute('aria-valuetext')).includes('2070'));
  await click(p, 'rs-today');
  assert.equal((await state(p)).date, first.date);
  await setDate(p, first.dataDate);
  const base = await state(p);
  summary.catalogue = { date: base.dataDate, featured: base.featured, recent: base.recent };
  assert.ok(base.recent > 0);
  await setDate(p, shifted(base.dataDate, 330));
  const fading = await state(p);
  assert.ok(fading.opacity > 0 && fading.opacity < 1);
  await setDate(p, shifted(base.dataDate, 366));
  assert.equal((await state(p)).recent, 0);
  await setDate(p, base.dataDate);
  await p.selectOption('#rs-speed', '30');
  assert.equal((await state(p)).speed, 30);
  await p.selectOption('#rs-speed', '7');
  assert.equal(Number((await state(p)).speed), 7);
  if (flat) {
    // Simulate exactly one second. CPU contention must not extend the test
    // interval while an accelerated clock is advancing seven days per second.
    await p.evaluate(() => {
      const button = document.getElementById('rs-play');
      let instant = performance.now();
      performance.now = () => instant;
      try {
        button.click();
        instant += 1000;
        button.click();
      } finally { delete performance.now; }
    });
  } else {
    await click(p,'rs-play');
    await frame(p, 30);
    await click(p, 'rs-play');
  }
  const paused = await state(p);
  assert.equal(paused.playing, false);
  summary.playbackDays = paused.jd - base.jd;
  assert.ok(summary.playbackDays >= 5.9 && summary.playbackDays <= 9, 'one week per second');
  await setDate(p, base.dataDate);
}


async function mapPoint(p, kind) {
  const point = await p.evaluate(kind => {
    const { visible, featured } = window.__realSky.state();
    const projected = visible.map(id => ({ id, ...window.__realSky.project(id) }));
    const major = projected.slice(0, featured).filter(pt => pt.visible);
    const minor = projected.slice(featured).filter(pt => pt.visible);
    const map = document.querySelector('#real-sky .rs-map');
    const clear = ({x, y}) => {
      const target = document.elementFromPoint(x, y);
      return map.contains(target) && !target.closest('button');
    };
    const away = (point, list, distance) =>
      list.every(other => Math.hypot(point.x - other.x, point.y - other.y) > distance);
    if (kind === 'featured') return major.find(clear);
    if (kind === 'recent') return minor.find(pt => clear(pt) && away(pt, major, 32) &&
      away(pt, minor.filter(other => other !== pt), 2));
    for (let y = 30; y < innerHeight - 30; y += 20) {
      for (let x = 30; x < innerWidth - 30; x += 20) {
        if (clear({x, y}) && away({x, y}, major, 32) && away({x, y}, minor, 20)) return {x, y};
      }
    }
  }, kind);
  assert.ok(point, 'no unobstructed ' + kind + ' target');
  await p.mouse.click(point.x, point.y);
  assert.equal((await state(p)).selected ?? null, point.id ?? null, 'pointer picked ' + kind);
  return point.id;
}

async function layout(p) {
  const issues = await p.evaluate(() => {
    const root = document.querySelector('#real-sky');
    const list = [];
    if (root.scrollWidth > innerWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1) list.push('page overflow');
    for (const el of root.querySelectorAll('button, select, input')) {
      if (!el.getClientRects().length || el.closest('.rs-map') || el.disabled) continue;
      const b = el.getBoundingClientRect();
      const center = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      if (!el.contains(center) && !center?.labels?.[0]?.contains(el)) list.push(el.id || el.outerHTML.slice(0,80));
    }
    const central = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    if (!central?.closest('.rs-map')) list.push('covered map: ' + central?.outerHTML.slice(0,90));
    return list;
  });
  assert.deepEqual(issues, [], 'the map and all visible controls should be reachable');
}

async function selectFromList(p, id) {
  await click(p, 'rs-list');
  await p.locator('[data-comet="' + id + '"]').click();
  await frame(p, 2);
}

async function inspect(p, key, summary) {
  await frame(p, 5);
  const initial = await state(p);
  const labels = new Set([initial.names]);
  for (let n = 0; n < 3; n++) {
    await click(p, 'rs-names');
    labels.add((await state(p)).names);
  }
  assert.equal(labels.size, 3);
  assert.equal((await state(p)).names, initial.names);
  if (!initial.flat) {
    await click(p, 'rs-top');
    assert.equal((await state(p)).top, true);
    await click(p, 'rs-top');
    await frame(p, 10);
  }
  summary.featuredHit = await mapPoint(p, 'featured');
  await click(p, 'rs-close');
  await frame(p, 5);
  summary.recentHit = await mapPoint(p, 'recent');
  await mapPoint(p, 'blank');
  await selectFromList(p, '1P');
  assert.equal((await state(p)).selected, '1P');
  const details = p.locator('#rs-details');
  const expanded = await details.getAttribute('aria-expanded');
  assert.equal(expanded, String(p.viewportSize().width >= 700));
  if (expanded === 'false') await details.click();
  const text = await p.locator('#real-sky').innerText();
  assert.match(text, /핼리/);
  assert.match(text, /[0-9.]+\s*AU/);
  assert.match(text, /근일점/);
  assert.match(text, /들어오는 중|멀어지는 중/);
  await snapshot(p, key + '-halley');
  await details.click();
  if (stage >= 3) {
    await click(p, 'rs-orbit');
    await frame(p, 12);
    assert.ok(await p.evaluate(() => window.__realSky.project('1P')?.visible), 'selected comet visible in full orbit');
    const orbit = await p.evaluate(() => ({
      ...window.__realSky.orbitBounds('1P'),
      header: document.querySelector('.rs-head').getBoundingClientRect().bottom,
      card: document.querySelector('#rs-card').getBoundingClientRect().top,
      width: innerWidth,
    }));
    assert.ok(orbit.left >= 0 && orbit.right <= orbit.width && orbit.top >= orbit.header &&
      orbit.bottom <= orbit.card, 'orbit must be fully visible: ' + JSON.stringify(orbit));
    summary.orbit = orbit;
    await click(p, 'rs-follow');
    await frame(p, 12);
    assert.equal((await state(p)).follow, '1P');
  }
  await click(p, 'rs-close');
  await setDate(p, '2025-01-12');
  assert.ok((await state(p)).visible.includes('C/2024 G3'));
  await setDate(p, '2025-01-20');
  assert.ok(!(await state(p)).visible.includes('C/2024 G3'));
  await selectFromList(p, 'C/2024 G3');
  assert.match(await p.locator('#real-sky').innerText(), /부서|붕괴/);
  await click(p, 'rs-close');
  await click(p, 'rs-help');
  await click(p, 'rs-check');
  await p.locator('#rs-checks li').nth(6).waitFor();
  summary.selfCheck = await p.locator('#rs-checks li').allInnerTexts();
  assert.equal(summary.selfCheck.length, 7);
  for (const line of summary.selfCheck.slice(0, 3)) {
    assert.match(line, /\d+개 위치 · 최대 차이 [0-9.e+-]+ AU/);
  }
  assert.doesNotMatch(summary.selfCheck.join(' '), /NaN|Infinity|undefined/);
  await p.keyboard.press('Escape');
  assert.ok(await p.locator('#real-sky').isVisible());
}

async function scenes(p, flat, key, summary) {
  for (const [id, body] of [['atlas', '3I'], ['bopp', 'C/1995 O1'], ['encke', '2P'], ['halley', '1P'], ['today', null]]) {
    await click(p, 'rs-scenes');
    await p.locator('[data-scene="' + id + '"]').click();
    await frame(p, 1);
    const start = await state(p);
    if (id === 'today') {
      assert.equal(start.date, summary.today);
      assert.equal(start.playing, false);
      break;
    }
    assert.equal(start.selected, body);
    assert.equal(start.playing, !flat, 'motion preference in ' + id);
    if (id === 'encke') {
      if (!flat) await frame(p, 235);
      await snapshot(p, key + '-encke');
    }
    if (id === 'halley') {
      if (flat) {
        assert.equal(start.date, '1986-02-09');
        await click(p, 'rs-play');
        await p.waitForFunction(() => !window.__realSky.state().playing, undefined, { timeout: 90000 });
      } else await frame(p, 775);
      const end = await state(p);
      assert.equal(end.playing, false);
      assert.equal(end.date, '2061-07-28');
      summary.halleyEnd = end.date;
    }
  }
}

async function move(p) {
  const sample = () => p.evaluate(() => window.__realSky.project('earth'));
  const first = await sample();
  const x = p.viewportSize().width / 2, y = p.viewportSize().height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + 64, y + 27, { steps: 5 });
  await p.mouse.up();
  await frame(p, 10);
  const second = await sample();
  assert.notDeepEqual(second, first, 'drag updates the projected map');
  await p.mouse.wheel(0, -260);
  await frame(p, 10);
  await p.waitForFunction(before => {
    const { x, y } = window.__realSky.project('earth');
    return x !== before.x || y !== before.y;
  }, second, { timeout: 5000 });
}


async function mission(p, key) {
  await click(p, 'rs-lessons');
  const dialog = p.locator('#rs-mission-dialog');
  assert.equal(await dialog.locator('nav button').count(), 5);
  await dialog.getByRole('button', {name:'두 꼬리', exact:true}).click();
  await dialog.getByRole('button', {name:'태양의 반대쪽'}).click();
  assert.match(await dialog.getByRole('status').innerText(), /정답/);
  await snapshot(p, key + '-mission');
  await p.keyboard.press('Escape');
  assert.ok(!(await dialog.isVisible()));
  assert.ok(await p.locator('#real-sky').isVisible());
}

async function restoration(p, before, summary) {
  console.log('3d checking model restoration');
  await unloaded(p);
  assert.deepEqual(await pose(p), before, 'restore camera, selection, view and panel');
  const after = await positions(p);
  assert.ok(after.simOrbit > 0 && after.bodies.length === 4);
  await p.evaluate(t => window.__seek(t), after.simOrbit);
  assert.deepEqual((await positions(p)).bodies, after.bodies, 'model planets still match model time');
  if (!(await p.locator('#planet-list [data-id="comet"]').isVisible())) await click(p,'navBodies');
  await p.locator('#planet-list [data-id="comet"]').click();
  await frame(p, 36);
  await click(p, 'native-activities');
  const button = p.locator('#panel [data-hl="comet-today"]');
  await button.waitFor();
  const saved = await pose(p);
  const frozen = await positions(p);
  await button.click();
  await loaded(p);
  await frame(p, 48);
  assert.deepEqual(await positions(p), frozen);
  await p.keyboard.press('Escape');
  await unloaded(p);
  await p.locator('#panel.open').waitFor();
  assert.deepEqual(await pose(p), saved, 'comet details and previous selection return');
  assert.ok(await button.evaluate(b => b === document.activeElement), 'focus returned to comet activity');
  summary.restoration = true;
  console.log('3d checking view switching');
  await p.locator('#panel [data-hl="comet-tails"]').click();
  await frame(p, 2);
  assert.ok(await p.evaluate(() => window.__dbgState().comet.observation.active));
  await p.evaluate(() => window.__views.realSky());
  await loaded(p);
  await frame(p, 2);
  assert.equal(await p.evaluate(() => window.__dbgState().comet.observation.active), false);
  await p.evaluate(() => window.__views.enceladusPlume());
  await unloaded(p);
  await frame(p, 2);
  assert.equal(await p.evaluate(() => window.__dbgState().enceladus.mode), 'plume');
  await p.evaluate(() => window.__views.home());
  await frame(p, 36);
  assert.equal(await p.evaluate(() => window.__dbgState().enceladus.mode), 'off');
  assert.equal(await p.locator('#real-sky, .rs-map, .rs-labels').count(), 0);
  summary.switching = true;
  console.log('3d checking context loss');
  // End the run with an actual WebGL context loss. Date and selection must
  // survive, and the same calendar controls must work without another fetch.
  await click(p, 'real-sky-open');
  await loaded(p);
  await setDate(p, '1997-04-01');
  await selectFromList(p, 'C/1995 O1');
  await p.evaluate(() => window.__renderer.getContext().getExtension('WEBGL_lose_context').loseContext());
  await p.locator('#real-sky .rs-map canvas').waitFor();
  const flat = await state(p);
  assert.equal(flat.flat, true);
  assert.equal(flat.date, '1997-04-01');
  assert.equal(flat.selected, 'C/1995 O1');
  await p.locator('[data-step="+day"]').click();
  assert.equal((await state(p)).date, '1997-04-02');
  await click(p, 'rs-exit');
  await unloaded(p);
  summary.contextLoss = true;
}

async function exercise(key) {
  const flat = key === 'flat';
  const summary = results.maps[key] = { requests: 0 };
  const context = await browser.newContext({
    viewport: flat ? phone : desktop, reducedMotion: 'reduce', timezoneId: 'Asia/Seoul',
    hasTouch: flat, isMobile: flat,
  });
  const p = await context.newPage();
  p.setDefaultTimeout(90000);
  try {
    console.log(key, 'starting');
    await setup(p, flat, summary);
    console.log(key, 'entered app');
    if (!flat) await recovery(p, summary);
    const before = flat ? null : await pose(p);
    const time = flat ? null : (await positions(p)).simOrbit;
    await click(p, flat ? 'real-sky-flat' : 'real-sky-open');
    await loaded(p);
    console.log(key, 'entered observation');
    await frame(p, 45);
    if (!flat) {
      const delta = (await positions(p)).simOrbit - time;
      assert.ok(Math.abs(delta - 1.5) < .06, 'normal simulation time progresses while observing');
    }
    await snapshot(p, key + '-start');
    await layout(p);
    await calendar(p, flat, summary);
    await inspect(p, key, summary);
    await move(p);
    if (stage >= 3) await scenes(p, flat, key, summary);
    if (stage >= 4) await mission(p, key);
    await p.setViewportSize(flat ? desktop : phone);
    await frame(p, 6);
    await p.waitForFunction(() => document.querySelector('#real-sky').clientWidth === innerWidth);
    await snapshot(p, key + '-resized');
    await layout(p);
    await p.setViewportSize(flat ? phone : desktop);
    await frame(p, 6);
    await click(p, 'rs-exit');
    await unloaded(p);
    if (!flat) await restoration(p, before, summary);
    assert.equal(summary.requests, flat ? 1 : 2, 'one successful catalogue request per tab, plus one deliberate failure in 3D');
    summary.passed = true;
  } catch (error) {
    summary.failure = error.stack;
    console.error(key, error);
    await p.screenshot({ path: join(output, key + '-failure.png'), timeout: 60000 }).catch(() => {});
    summary.last = await state(p).then(s => ({ ...s, visible: undefined })).catch(() => null);
  } finally {
    await context.close();
  }
}

try {
  await mkdir(output, { recursive: true });
  if (!process.env.QA_URL) {
    if (process.env.QA_PREVIEW) server = await preview({ preview: { host: '127.0.0.1' } });
    else {
      server = await createServer({ server: { host: '127.0.0.1', hmr: false, watch: null } });
      await server.listen();
    }
  }
  results.url = process.env.QA_URL || server.resolvedUrls.local[0];
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--num-raster-threads=2',
      ...(maps.includes('3d') ? ['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
        : ['--disable-gpu'])],
  });
  results.browser = browser.version();
  for (const map of maps) {
    assert.ok(['3d', 'flat'].includes(map));
    await exercise(map);
    await writeFile(join(output, 'report.json'), JSON.stringify(results,null,2));
  }
  assert.deepEqual(results.errors, []);
  assert.ok(Object.values(results.maps).every(s => s.passed));
} finally {
  console.log(JSON.stringify(results,null,2));
  await browser?.close();
  await server?.close();
}
