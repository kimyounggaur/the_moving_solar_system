// Run against the production build with QA_URL, PLAYWRIGHT_MODULE and CHROMIUM_EXECUTABLE.
import { parseClassroomLink } from '../src/classroom-links.js';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const url = process.env.QA_URL || 'http://127.0.0.1:4173/';
const out = process.env.QA_OUTPUT_DIR || '/tmp/solar-classroom-qa';
const checks = (process.env.QA_SECTIONS || 'showcase').split(',');
const logicOnly = process.env.QA_LOGIC_ONLY === '1';
const report = { errors: [], checks, logicOnly };
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--enable-webgl',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
async function tab(device = {width: 1280, height: 800}, reduced = true) {
  const p = await browser.newPage({ viewport: device, deviceScaleFactor: Number(process.env.QA_DPR || 1),
    reducedMotion: reduced ? 'reduce' : 'no-preference', hasTouch: device.width < 850 });
  p.setDefaultTimeout(Number(process.env.QA_ACTION_TIMEOUT_MS || 30000));
  p.on('pageerror', e => { report.errors.push(e.message); console.error(e.message); });
  await p.addInitScript(() => localStorage.setItem('movingSolarSystem.intro.v1', '{"seen":true}'));
  if (logicOnly) await p.addInitScript(() => {
    let renderer;
    Object.defineProperty(window, '__renderer', {
      configurable:true, get: () => renderer,
      set(r) {
        renderer = r;
        r.render = r.compile = r.initTexture = () => {};
        r.compileAsync = async () => {};
      },
    });
  });
  return p;
}
async function flight(p) {
  await p.goto(url);
  await p.locator('#introGo').click({ timeout: Number(process.env.QA_INTRO_TIMEOUT_MS || 80000) });
  await p.waitForFunction(() => !document.getElementById('intro') && !!window.__dbgState?.().viewMode);
}
const shot = (p,name) => logicOnly ? Promise.resolve() : p.screenshot({ path: out + '/' + name + '.png', scale: 'css' });
async function showcase() {
  const p = await tab();
  await flight(p);
  const open = async () => {
    await p.locator('#native-menu summary').click();
    await p.locator('#showcase-open').click();
    await p.locator('#showcase-exit').waitFor();
    assert.equal(await p.locator('#ui').getAttribute('inert'), '');
  };
  const close = async i => {
    if (i % 2) await p.keyboard.press('Escape');
    else await p.locator('#showcase-exit').click();
    await p.locator('#showcase-exit').waitFor({ state:'hidden' });
    await p.waitForFunction(() => !history.state?.solarShowcase && !document.fullscreenElement);
    assert.equal(await p.locator('#ui').getAttribute('inert'), null);
  };
  assert.ok(await p.locator('#showcase-open').isHidden());
  await p.keyboard.press('o');
  await p.waitForFunction(() => window.__dbgState().viewMode === 4);
  const times = Number(process.env.QA_REPEATS || 10);
  const stats = [];
  for (let i = 0; i < times; i++) {
    await open();
    if (!i) {
      await p.keyboard.press('ArrowLeft');
      assert.equal(await p.evaluate(() => window.__dbgState().viewMode), 4);
      await shot(p,'showcase');
      if (!logicOnly && process.env.QA_SHOWCASE_TEN_MIN === '1') {
        for (let m = 0; m <= 10; m++) {
          if (m) await p.waitForTimeout(60000);
          stats.push(await p.evaluate(() => ({ ...window.__renderer.info.memory })));
        }
      }
    }
    await close(i);
    assert.equal(await p.evaluate(() => document.activeElement === document.querySelector('#native-menu summary')), true);
  }
  await p.keyboard.press('h');
  await p.locator('#kbd-help').waitFor();
  report.showcase = { times, stats };
  console.log('showcase', report.showcase);
  await p.close();
}

async function coach() {
  const p = await tab({ width: 390, height:844 });
  await flight(p);
  report.coaches = [];
  const tip = p.locator('#solar-coach');
  for (const id of (process.env.QA_COACHES || 'body,time,overview,camera,equipment,warp,archive,journal').split(',')) {
    if (id === 'archive') {
      await p.locator('#rulebook-open').click();
      await p.locator('dialog[open] .solar-coach-menu summary').click();
      await p.locator('dialog[open] [data-coach="archive"]').click();
    } else {
      await p.keyboard.press('h');
      await p.locator('#kbd-help .solar-coach-menu summary').click();
      await p.locator('#kbd-help [data-coach="' + id + '"]').click();
    }
    await tip.waitFor({ timeout:30000 }).catch(async error => {
      console.error(id, await p.evaluate(() => ({
        focus: document.activeElement?.outerHTML.slice(0,280),
        active: document.body.className, hint: document.querySelector('#load-status')?.textContent,
        camera: document.querySelector('#ship-view-toggle')?.getAttribute('aria-expanded'),
        vis: getComputedStyle(document.querySelector('#ship-view-toggle')).visibility,
        width: document.querySelector('#ship-view-toggle')?.getBoundingClientRect().width,
        helps: document.querySelector('#kbd-help').className,
        blocked: document.getElementById('ship-view-toggle')?.closest('[inert]')?.id,
        disabled: document.querySelector('#ship-view-toggle').disabled,
        warp: !!document.querySelector('#kuiper-warp-destination'),
      })));
      throw error;
    });
    const data = await p.evaluate(() => {
      const node = document.querySelector('.solar-coach-target');
      const t = node.getBoundingClientRect(), b = document.querySelector('#solar-coach').getBoundingClientRect();
      return { target: node.id || node.dataset.testid || node.dataset.mode,
        inView: b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth,
        overlap: Math.max(0,Math.min(t.right,b.right)-Math.max(t.left,b.left)) *
          Math.max(0,Math.min(t.bottom,b.bottom)-Math.max(t.top,b.top)),
        described: node.getAttribute('aria-describedby')?.includes('solar-coach'), focused: document.activeElement === node };
    });
    report.coaches.push({ id, ...data });
    console.log(id,data);
    assert.ok(data.inView && !data.overlap && data.described && data.focused);
    if (id === 'body' || id === 'warp') await shot(p, 'coach-' + id);
    await p.keyboard.press('Escape');
    await tip.waitFor({ state: 'detached' });
    if (['body','time','overview','camera','warp','archive'].includes(id)) await p.keyboard.press('Escape');
  }
  await p.close();
}

async function teacher() {
  const p = await tab({ width:390, height:844 });
  const scripts = [];
  p.on('request', req => { if (req.resourceType() === 'script') scripts.push(req.url()); });
  await p.goto(new URL('teacher.html', url).href);
  assert.deepEqual(scripts, []);
  const links = await p.locator('td a').evaluateAll(els => els.map(el => el.href));
  assert.equal(links.length,9);
  assert.equal(await p.locator('td button').count(),links.length);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.evaluate(() => {
    window.clicked = [];
    document.addEventListener('click', e => {
      if (e.target.matches('td a')) { window.clicked.push(e.target.href); e.preventDefault(); }
    });
  });
  for (const [i, href] of links.entries()) {
    const to = new URL(href);
    assert.equal(to.origin, new URL(url).origin);
    assert.ok(parseClassroomLink(to.search));
    await p.locator('td a').nth(i).click();
  }
  assert.deepEqual(await p.evaluate(() => window.clicked),links);
  await p.locator('td button').first().click();
  await p.waitForFunction(() => !document.querySelector('#manual-copy').hidden ||
    document.querySelector('#copy-status').textContent.includes('복사'));
  await shot(p,'teacher');
  await p.emulateMedia({ media:'print' });
  assert.equal(await p.locator('td button:visible').count(),0);
  report.teacher = links;
  await p.close();
}

async function names() {
  const p = await tab({ width:390, height:844 });
  await p.goto(new URL('?go=mars',url).href);
  await p.locator('#body-en:text-is("Mars")')
    .waitFor({ timeout: 90000 });
  assert.equal(await p.locator('#body-name').textContent(), '화성');
  await p.locator('#navBodies').click();
  await p.locator('#body-search').fill('ㅇㅅㄹㄷㅅ');
  const match = p.locator('#body-match-enceladus');
  assert.equal(await match.locator('small[lang="en"]').textContent(), 'Enceladus');
  await match.click();
  await p.locator('#body-en:text-is("Enceladus")').waitFor();
  assert.equal(await p.locator('#body-name').textContent(), '엔셀라두스');
  await shot(p,'bilingual');
  report.names = ['Mars','Enceladus'];
  await p.close();
}

try {
  if (checks.includes('teacher')) await teacher();
  if (checks.includes('names')) await names();
  if (checks.includes('coach')) await coach();
  if (checks.includes('showcase')) await showcase();
  assert.deepEqual(report.errors, []);
} finally {
  await writeFile(out + '/results.json', JSON.stringify(report, null, 2));
  await browser.close();
}
