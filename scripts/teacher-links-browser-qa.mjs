// Start a preview or dev server first. QA_URL defaults to the Vite preview port.
// QA_MODE=3d exercises WebGL. QA_LOGIC_ONLY=1 stubs drawing in that mode.
// QA_INDEXES=4,5 runs only zero-based rows in the list of teacher page links.
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const url = process.env.QA_URL || 'http://127.0.0.1:4173/';
const teacher = new URL('teacher.html', url).href;
const flat = process.env.QA_MODE !== '3d';
const logicOnly = !flat && process.env.QA_LOGIC_ONLY === '1';
const out = process.env.QA_OUTPUT_DIR || '/tmp/solar-classroom-qa';
const file = join(out, flat ? 'teacher-links-2d.json' : 'teacher-links-3d.json');
const report = { flat, logicOnly, pages: [], scriptErrors: [] };
const expected = [
  ['earth-moon', '2026-12-22T12:00', '지구에서 본 달'],
  ['earth-moon', '2027-06-21T12:00', '지구에서 본 달'],
  ['seasonal-constellations', '2026-12-10T12:00', '계절 별자리'],
  ['moon-phases', null, '달의 모양이 바뀌는 까닭'],
  ['eclipse', '2027-01-08T05:25', '왜 매달 일식이 없을까'],
  ['earth-moon', '2029-01-01T01:51', '개기월식'],
  ['light', '2026-12-10T17:48', '햇빛 보내기'],
  ['jupiter-moons', '2027-01-01T12:00', '갈릴레이 위성'],
  ['mars', null, '화성'],
];
const indexes = process.env.QA_INDEXES?.split(',').map(Number) || expected.map((_, i) => i);
assert.ok(indexes.every(i => Number.isInteger(i) && expected[i]), 'Unknown teacher link index');
await mkdir(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog',
    ...(flat ? ['--disable-webgl', '--disable-gpu']
      : ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])],
});
const p = await browser.newPage({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: Number(process.env.QA_DPR || 1), reducedMotion: 'reduce',
});
p.on('pageerror', e => report.scriptErrors.push(e.message));
p.setDefaultTimeout(Number(process.env.QA_ACTION_TIMEOUT_MS || 90000));
if (logicOnly) await p.addInitScript(() => {
  let renderer;
  Object.defineProperty(window, '__renderer', {
    configurable: true, get: () => renderer,
    set(r) {
      renderer = r;
      r.render = r.compile = r.initTexture = () => {};
      r.compileAsync = async () => {};
    },
  });
});

const getClock = () => p.evaluate(() => {
  const { utcMs, mode, selected, flat } = window.__realSky.state();
  return {
    utcMs, mode, selected, flat, date: document.querySelector('#rs-date').value,
    time: document.querySelector('#rs-time').value, text: document.querySelector('#rs-status').textContent,
  };
});
const el = selector => p.locator(selector).first();
const text = async selector => (await el(selector).innerText()).replace(/\s+/g, ' ').trim().slice(0, 190);
const wait = selector => el(selector).waitFor({ state: 'visible' });
const persist = () => writeFile(file, JSON.stringify(report, null, 2));

async function inspectSky(r, scene, date) {
  await p.waitForFunction(() => !!window.__realSky?.state);
  if (scene === 'mars') {
    await wait('#rs-card');
    r.heading = await text('#rs-card');
    r.clock = await getClock();
    if (r.clock.selected !== 'mars') r.issues.push('wrong planet');
  } else {
    let close;
    if (scene === 'seasonal-constellations') {
      await wait('#season-title');
      r.heading = await text('#season-title');
      close = '#real-sky [data-close]';
    } else if (scene === 'light') {
      await wait('.st-light-panel');
      r.heading = await text('.st-light-panel');
      close = '.st-light-panel [data-end]';
    } else {
      const world = scene === 'jupiter-moons' ? 'jupiter' : scene;
      await wait('.st-world [data-world="' + world + '"][aria-pressed="true"]');
      await p.waitForFunction(() => !!document.querySelector('.st-detail-body')?.querySelector('h2, h3, svg, canvas, [role="alert"]'));
      r.heading = await text('.st-detail-body');
      close = '.st-world [data-dismiss]';
    }
    r.clock = await getClock();
    r.requested = Date.parse(date + '+09:00');
    await el(close).click();
    await el(close).waitFor({ state: 'hidden' });
    // The light experiment starts at 100x. Its close action restores the original instant.
    if (scene === 'light') {
      await p.waitForFunction(ms => window.__realSky.state().utcMs === ms, r.requested);
      r.restored = await getClock();
    }
    const clock = r.restored || r.clock;
    // The new-moon selector resolves the input minute to the exact phase in that minute.
    const utc = scene === 'eclipse' ? Math.floor(clock.utcMs / 60000) * 60000 : clock.utcMs;
    if (utc !== r.requested) r.issues.push('time differs');
    if (clock.mode !== 'paused') r.issues.push('clock not paused');
    if (clock.date + 'T' + clock.time !== date) r.issues.push('date/time input mismatch');
  }
  if (flat && !r.clock.flat) r.issues.push('expected a 2D map');
  await el('#rs-exit').click();
  await el('#real-sky').waitFor({ state: 'hidden' });
}

async function visit(r) {
  const [scene, date, title] = expected[r.index];
  await p.goto(teacher, { waitUntil: 'domcontentloaded' });
  const links = p.locator('td a');
  assert.equal(await links.count(), expected.length);
  const link = links.nth(r.index);
  r.label = await link.innerText();
  const target = new URL(await link.getAttribute('href'), teacher);
  r.href = target.search;
  assert.equal(target.origin, new URL(teacher).origin);
  assert.equal(target.searchParams.get(date ? 'view' : scene === 'mars' ? 'go' : 'lesson'), scene);
  assert.equal(target.searchParams.get('date'), date);
  console.log('Opening', r.label, r.href);
  await link.click();
  await p.waitForURL(target.href, { waitUntil: 'domcontentloaded' });
  if (scene === 'moon-phases') {
    const panel = '[data-testid="moon-phases-panel"]';
    await wait(panel);
    r.heading = await text(panel);
    await el('[data-testid="moon-phases-close"]').click();
    await el(panel).waitFor({ state: 'hidden' });
    if (await el('.exploration-back').isVisible()) await el('.exploration-back').click();
  } else if (scene === 'mars' && !flat) {
    await wait('#body-en:text-is("Mars")');
    r.heading = await text('#body-name');
    assert.equal(r.heading, '화성');
  } else {
    await inspectSky(r, scene, date);
  }
  if (!r.heading.includes(title)) r.issues.push('unexpected lesson heading');
  if (flat) await wait('#intro-retry');
  else await wait('#navBodies');
  r.returned = true;
}

try {
  for (const index of indexes) {
    const r = { index, issues: [] };
    report.pages.push(r);
    try {
      await visit(r);
    } catch (e) {
      r.issues.push(String(e).slice(0, 360));
      r.body = await p.locator('body').innerText({ timeout: 2500 }).then(s => s.trim().slice(0, 520)).catch(() => null);
    }
    console.log(JSON.stringify(r));
    await persist();
  }
} finally {
  await persist();
  await browser.close();
}
if (report.scriptErrors.length || report.pages.some(r => r.issues.length)) process.exitCode = 1;
