// Run against the integrated preview with the existing QA browser environment.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';

const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const url = process.env.QA_URL || 'http://127.0.0.1:4173/';
const out = process.env.QA_OUTPUT_DIR || '/tmp/solar-light';
await mkdir(out,{recursive:true});
const errors = [];
const browser = await chromium.launch({
  executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try {
  for (const [width,height] of [[390,844],[1280,800]]) {
    const page = await browser.newPage({viewport:{width,height},hasTouch:width<500,
      reducedMotion:'reduce',deviceScaleFactor:Number(process.env.QA_DPR || 1)});
    page.setDefaultTimeout(Number(process.env.QA_INTRO_TIMEOUT_MS || 120000));
    page.on('pageerror', error=>errors.push(error.message));
    await page.addInitScript(()=>localStorage.setItem('movingSolarSystem.intro.v1','{"seen":true}'));
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__intro?.state().ready);
    const click = selector=>page.locator(selector).click();
    const shot = label=>page.screenshot({path:out+'/'+label+'-'+width+'.png'});
    await click('#introGo');
    await page.locator('#intro').waitFor({state:'detached'});
    await page.evaluate(()=>window.__overview());
    async function exercise(label) {
      const block = page.locator('.st-light-panel');
      await block.waitFor();
      assert.match(await block.innerText(), label==='model' ? /평균 거리 기준/ : /실제 날짜/);
      await block.locator('select').selectOption('1000');
      await page.waitForFunction(()=>document.querySelectorAll('.st-light-list span').length>=3);
      assert.match(await block.locator('.st-light-list span').nth(2).textContent(),/지구/);
      if (label === 'date') {
        await page.waitForFunction(() => {
          const light = document.querySelector('.st-light-panel').getBoundingClientRect();
          const earth = window.__realSky.project('earth');
          return earth && (earth.x < light.left || earth.y < light.top);
        });
      }
      await shot(label);
      await click('.st-light-panel [data-replay]');
      await page.waitForFunction(()=>document.querySelectorAll('.st-light-list span').length===8);
      await click('.st-light-panel [data-end]');
      assert.equal(await page.locator('.st-light-wave').count(),0);
    }
    await click('#flight-light-open');
    await exercise('model');
    await page.evaluate(()=>window.__select('mars'));
    async function units(selector) {
      const button=page.locator(selector+' .st-next-unit');
      await button.waitFor();
      assert.match(await button.innerText(),/화성.*AU/);
      await button.click();
      assert.match(await button.innerText(),/ km/);
      await button.click();
      assert.match(await button.innerText(),/빛으로/);
      await click(selector+' .st-scale');
      assert.match(await page.locator(selector+' .st-compare').innerText(),/24시간 37분/);
      await shot(selector==='.caption'?'flight-card':'date-card');
    }
    await units('.caption');
    await page.evaluate(()=>window.__overview());
    await click('#real-sky-open');
    await click('#rs-list');
    await click('[data-planet="mars"]');
    await units('#rs-card');
    await click('#rs-close');
    await click('#rs-experiments');
    await page.locator('[data-experiment]').filter({hasText:'햇빛 보내기'}).click();
    await exercise('date');
    await page.evaluate(()=>window.__realSky.seek(Date.parse('2070-12-31T23:59:59+09:00')));
    await page.evaluate(()=>window.__realSky.openAt({view:'light'}));
    assert.match(await page.locator('.st-light-status').innerText(),/자료의 끝/);
    await click('.st-light-panel [data-end]');
    await click('#rs-exit');
    await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Flight and date light experiment passed', out);
} finally {
  await browser.close();
}
