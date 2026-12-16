// Run from the repo root. Point PLAYWRIGHT_MODULE and CHROMIUM_EXECUTABLE at
// playwright-core and Chromium, respectively. QA_URL selects an existing build.
// Example: QA_PROFILES=mobile QA_PLACES=moon node scripts/surface-browser-qa.mjs
import assert from 'node:assert/strict';
import regions from '../src/surface/cards/regional.json' with { type: 'json' };
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const out = process.env.QA_OUTPUT_DIR || '/tmp/surface-browser-qa';
const profiles = [
  ['mobile', 390, 844], ['mobile-landscape', 844, 390],
  ['desktop', 1280, 820], ['classroom', 1920, 1080],
].filter(([name]) => !process.env.QA_PROFILES || process.env.QA_PROFILES.split(',').includes(name));
const labs = ['moon', 'earth', 'mars-lab', 'phobos', 'titan'];
const places = [...labs, 'mars', 'mercury', 'venus', 'deimos', 'io', 'europa', 'ganymede', 'callisto',
  'enceladus', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'charon'];
const atmosphereOnly = ['jupiter', 'saturn', 'uranus', 'neptune'];
const visited = ['earth', 'venus', 'moon', 'mars', 'mars-lab', 'titan', 'jupiter'];
const selection = process.env.QA_PLACES?.split(',') ?? places;
assert.ok(profiles.length && selection.length && selection.every(id => places.includes(id)), 'Unknown QA filter');
const views = ['chase', 'side', 'sky', 'flat'];
const rigs = ['wheeled', 'hopper', 'rotor'];
const id = (page, testid) => page.getByTestId(testid);
const active = '[data-testid="expedition"][data-phase="active"]';

async function checkLayout(page, location, stats) {
  const spill = await page.evaluate(() => {
    const elements = document.querySelectorAll('html,body,dialog[open],.sx-brief,.sx-cockpit,.sx-content,.sx-places,.mars-surface-screen');
    return Array.from(elements).filter(el => el.clientWidth && (el.scrollWidth > el.clientWidth + 2 ||
      el.getBoundingClientRect().right > innerWidth + 2 || el.getBoundingClientRect().left < -2))
      .map(el => [el.className, el.scrollWidth, el.clientWidth]);
  });
  if (spill.length) stats.overflow.push({ location, spill });
}

async function checkBrief(page, place) {
  const jezero = place === 'mars';
  const brief = id(page, jezero ? 'surface-screen' : 'expedition');
  await brief.waitFor();
  await brief.locator('[data-testid="surface-start"]:enabled').waitFor();
  const text = await brief.innerText();
  if (jezero) {
    assert.match(text, /예제로를 참고한 교육용 지형/);
    return;
  }
  assert.equal(await brief.getAttribute('data-body'), place === 'mars-lab' ? 'mars' : place);
  assert.equal(await brief.locator('ol li').count(), 3);
  assert.match(text, /교육용 모형/);
  assert.match(text, /중력 · 계산값/);
  assert.match(text, /탈출 속도 · 계산값/);
  const terrain = place === 'moon' ? /LROC 실제 고도 · 2 m 격자/ :
    place === 'mars-lab' ? /HiRISE 실제 고도 · 1 m 격자/ :
      regions[place] ? /큰 굴곡은 실제 고도.*교육용 지형 모형/ :
        atmosphereOnly.includes(place) ? /대기 강하 모형/ : /교육용 지형/;
  assert.match(text, terrain);
  if (!visited.includes(place)) {
    assert.match(text, /가정한 탐사지/);
    assert.match(text, atmosphereOnly.includes(place) ? /고체 표면이 없어/ : /아직 아무도 내려앉지 않은 곳/);
  }
}

async function checkSkyLabel(page, place) {
  const label = place === 'moon' ? '계산한 하늘 위치 · 지구' : '가정한 하늘 위치 · 화성';
  await id(page, 'surface-views').click();
  await page.getByText(label, { exact: false }).waitFor();
  await id(page, 'surface-view-chase').click();
}

async function rendered(page, vehicle, view) {
  await page.waitForFunction(([selector, vehicle, view]) => {
    const root = document.querySelector(selector);
    if (!root || root.dataset.vehicle !== vehicle || root.dataset.view !== view) return false;
    const visible = Array.from(root.querySelectorAll('canvas')).filter(c => c.clientWidth && c.clientHeight);
    return visible.length === 1 && visible[0].width > 1 && visible[0].height > 1 &&
      (view === 'flat' ? visible[0].dataset.surfaceQuality === 'flat' :
        ['standard', 'software-low'].includes(visible[0].dataset.surfaceQuality));
  }, [active, vehicle, view]);
  // Allow the newly selected camera to render. Never set game state from QA.
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
}

async function exercise(page, place, stats) {
  const field = page.locator(active);
  const initial = await field.getAttribute('data-vehicle');
  assert.ok(rigs.includes(initial));
  const order = [initial, ...rigs.filter(rig => rig !== initial)];
  for (const vehicle of order) {
    if (vehicle !== initial) {
      await id(page, 'surface-settings').click();
      await checkLayout(page, place + '/settings', stats);
      await id(page, 'surface-vehicle-' + vehicle).click();
      await page.locator(active + '[data-vehicle="' + vehicle + '"]').waitFor();
    }
    for (const view of views) {
      if (await field.getAttribute('data-view') !== view) {
        await id(page, 'surface-views').click();
        await id(page, 'surface-view-' + view).click();
      }
      await rendered(page, vehicle, view);
      const key = [place, vehicle, view].join('/');
      await checkLayout(page, key, stats);
      stats.cases.push(key);
      if (place === 'moon' && vehicle === 'wheeled' && view === 'chase') {
        await page.screenshot({ path: join(out, stats.profile + '-moon.png') });
      }
    }
    if (vehicle === 'wheeled') {
      const start = await field.getAttribute('data-z');
      await page.keyboard.down('ArrowUp');
      try {
        await page.waitForFunction(([selector,z]) => {
          const el = document.querySelector(selector);
          return Number(el.dataset.speed) > 0 && el.dataset.z !== z;
        }, [active, start]);
      } finally { await page.keyboard.up('ArrowUp'); }
    } else if (vehicle === 'hopper') {
      await id(page, 'surface-hop').click();
      await field.getByRole('status').filter({hasText:/도약|체공/}).waitFor();
    } else {
      const vacuum = ['moon', 'phobos'].includes(place);
      const wing = field.getByRole('button', {name:'큰 날개'});
      assert.equal(await wing.isDisabled(), vacuum);
      if (place === 'mars-lab') await wing.click();
      await page.keyboard.down('r');
      try {
        const hint = vacuum ? '공기가 없어' : '비행 중';
        await field.getByText(hint, {exact:false}).first().waitFor();
      } finally { await page.keyboard.up('r'); }
    }
  }
}

async function run(browser, url, [profile,width,height]) {
  const stats = { profile, width, height, places: [], cases: [], errors: [], overflow: [] };
  const page = await browser.newPage({viewport:{width,height},hasTouch:width<900,locale:'ko-KR'});
  page.setDefaultTimeout(20000);
  page.on('pageerror', e => stats.errors.push(e.message));
  page.on('console', m => { if (m.type()==='error') stats.errors.push(m.text().slice(0,300)); });
  page.on('response', r => { if (r.status()>=400) stats.errors.push(r.status()+' '+new URL(r.url()).pathname); });
  const save = () => writeFile(join(out,profile+'.json'),JSON.stringify(stats,null,2)+'\n');
  try {
    await page.addInitScript(() => {
      localStorage.setItem('movingSolarSystem.intro.v1',JSON.stringify({seen:true}));
      localStorage.setItem('movingSolarSystem.audio.v1',JSON.stringify({enabled:false,volume:0}));
    });
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.locator('#intro-exploration').click({timeout:60000});
    const flight = page.locator('[data-testid="exploration-screen"][data-ready="true"]');
    await flight.waitFor({timeout:60000});
    assert.equal(await flight.getAttribute('data-static'), 'false', '3D flight must be available');
    const target = await id(page,'flight-target').textContent();
    await id(page,'surface-list-open').click();
    const list = id(page,'surface-list');
    await list.waitFor();
    const entries = await list.locator('[data-testid^="surface-place-"]').evaluateAll(rows =>
      rows.map(row=>row.dataset.testid.slice('surface-place-'.length)));
    assert.deepEqual(entries.sort(),[...places].sort());
    await checkLayout(page,'list',stats);
    await page.screenshot({path:join(out,profile+'-list.png')});
    for (const place of selection) {
      stats.checking = place;
      if(place==='moon'){
        await list.getByRole('searchbox').fill('달');
        await list.getByRole('combobox').selectOption('wheeled');
        assert.equal(await list.locator('[data-testid^="surface-place-"]').count(),1);
      }
      await id(page,'surface-place-'+place).click();
      await checkBrief(page, place);
      await checkLayout(page,place+'/brief',stats);
      await id(page,'surface-start').click();
      if (place === 'mars') {
        await page.locator('[data-testid="surface-screen"][data-ready="true"][data-mode="3d"]').waitFor();
      } else {
        await page.locator(active).waitFor();
        if (['moon', 'phobos', 'deimos'].includes(place)) await checkSkyLabel(page, place);
        if (labs.includes(place)) await exercise(page,place,stats);
        else await rendered(page,await page.locator(active).getAttribute('data-vehicle'),'chase');
      }
      await checkLayout(page,place+'/field',stats);
      await id(page,'surface-return').click();
      await list.waitFor();
      await page.waitForFunction(name=>document.activeElement?.dataset?.testid===name,'surface-place-'+place);
      if(place==='moon'){
        assert.equal(await list.getByRole('searchbox').inputValue(),'달');
        assert.equal(await list.getByRole('combobox').inputValue(),'wheeled');
        await list.getByRole('searchbox').fill('');
        await list.getByRole('combobox').selectOption('');
      }
      stats.places.push(place);
      await save();
      console.log(profile,place,stats.cases.length,'cases',stats.errors.length,'errors',stats.overflow.length,'overflow');
    }
    await page.keyboard.press('Escape');
    await list.waitFor({state:'detached'});
    await page.waitForFunction(()=>document.activeElement?.dataset?.testid==='surface-list-open');
    assert.equal(await id(page,'flight-target').textContent(),target);
    assert.equal(await flight.getAttribute('inert'),null);
    delete stats.checking;
    assert.equal(stats.cases.length,selection.filter(id=>labs.includes(id)).length*12);
    assert.deepEqual(stats.errors,[]);
    assert.deepEqual(stats.overflow,[]);
    stats.passed = true;
  } catch (e) {
    stats.failure = e.message.slice(0,900);
    await page.screenshot({path:join(out,profile+'-failure.png')}).catch(()=>{});
    console.error(profile,stats.checking,stats.failure,stats.errors.slice(0,4),stats.overflow.slice(0,3));
    process.exitCode=1;
  } finally {
    await save();
    await page.close();
  }
  return stats;
}

await mkdir(out,{recursive:true});
const server = process.env.QA_URL ? null : await createServer({
  server:{port:4378,host:'127.0.0.1',hmr:false,watch:null},
  cacheDir:'node_modules/.vite-surface-qa',
  optimizeDeps:{include:['react','react/jsx-runtime','react/jsx-dev-runtime','react-dom/client','three','three/addons/utils/BufferGeometryUtils.js']},
});
let browser;
try {
  await server?.listen();
  const url = process.env.QA_URL ?? server.resolvedUrls.local[0];
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/tmp/chromium',
    args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const reports = [];
  for (const profile of profiles) reports.push(await run(browser,url,profile));
  await writeFile(join(out,'report.json'),JSON.stringify({browser:browser.version(),reports},null,2)+'\n');
} finally {
  await browser?.close();
  await server?.close();
}
