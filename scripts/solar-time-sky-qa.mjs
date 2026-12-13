// Deterministic, graphics-disabled school computer fallback. Exercises the
// actual Vite page and same-origin static event catalogue in a foreign zone.
import {createRequire} from 'node:module';
import {mkdir, writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,
  args:['--no-sandbox','--disable-dev-shm-usage']});
const out=process.env.QA_OUTPUT_DIR || '/tmp/solar-time-sky';
await mkdir(out,{recursive:true});
const results={screens:[],errors:[],astronomy:[]};
try {
  const page=await browser.newPage({timezoneId:'America/Los_Angeles',reducedMotion:'reduce',
    viewport:{width:390,height:844},deviceScaleFactor:Number(process.env.QA_DPR || 1)});
  page.setDefaultTimeout(90000);
  page.on('pageerror',e=>results.errors.push(e.message));
  page.on('request',r=>{
    if (r.url().includes('astronomy')) results.astronomy.push(r.url());
    if (/jpl\.nasa\.gov/.test(r.url())) results.errors.push(r.url());
  });
  await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return type.includes('webgl') ? null : get.call(this,type,...args);
    };
  });
  await page.goto(process.env.QA_URL || 'http://127.0.0.1:4173/',{waitUntil:'domcontentloaded'});
  await page.locator('#real-sky-flat').click();
  await page.waitForFunction(()=>window.__realSky?.state()?.featured>0);
  const state=()=>page.evaluate(()=>window.__realSky.state());
  const click=id=>page.locator('#rs-'+id).click();
  const snap=async name=>{
    const size=page.viewportSize();
    await page.screenshot({path:out+'/'+name+'.png',timeout:90000});
    results.screens.push({name,...size});
  };
  await page.waitForFunction(()=>document.querySelector('#rs-next')?.textContent.includes('·'));
  assert.equal((await state()).mode,'live');
  await snap('live');
  await page.locator('#rs-date').fill('2028-12-20');
  await page.locator('#rs-time').fill('18:30');
  assert.equal((await state()).utcMs,Date.parse('2028-12-20T18:30:00+09:00'));
  await click('events');
  await page.selectOption('#rs-filter','lunar');
  await page.check('#rs-local');
  await snap('events');
  assert.equal(results.astronomy.length,0);
  await click('next-event');
  const lunar=await state();
  assert.equal(lunar.date,'2029-01-01');
  assert.equal(lunar.mode,'paused');
  assert.ok(Math.abs(lunar.utcMs-Date.parse('2029-01-01T01:51+09:00'))<60000);
  results.lunarUtc=new Date(lunar.utcMs).toISOString();
  // The integrated Earth–Moon lesson opens on the same event without a second seek.
  await page.locator('.st-world').getByText(/개기월식/).first().waitFor();
  await snap('lunar-detail');
  await page.locator('.st-world [data-dismiss]').click();
  assert.equal((await state()).utcMs,lunar.utcMs);
  await click('event-title');
  assert.match(await page.locator('#rs-event-summary').innerText(),/개기 약 72분/);
  await click('dismiss');
  await click('today');
  assert.equal((await state()).mode,'live');
  await click('list');
  await page.locator('[data-planet=mars]').click();
  assert.equal((await state()).selected,'mars');
  await snap('planet');
  await click('close');
  for (const [width,height] of [[320,568],[390,844],[844,390],[1280,800],[1920,1080]]) {
    await page.setViewportSize({width,height});
    await page.waitForFunction(()=>document.querySelector('#real-sky').clientWidth===innerWidth);
    const issues=await page.evaluate(()=>{
      const root=document.querySelector('#real-sky');
      const problems=[];
      if (root.scrollWidth>innerWidth+1) problems.push('dialog overflow');
      for (const item of root.querySelectorAll('button,select,input')) {
        if (!item.getClientRects().length || item.closest('.rs-map') || item.disabled) continue;
        const r=item.getBoundingClientRect();
        const center=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        if (!item.contains(center) && !center?.labels?.[0]?.contains(item)) problems.push(item.id);
      }
      return problems;
    });
    if (issues.length) results.errors.push({width,height,issues});
    await snap('controls-'+width);
  }
  await click('exit');
  await page.waitForFunction(()=>!document.querySelector('#real-sky'));
  assert.deepEqual(results.errors,[]);
  results.pass=true;
} finally {
  await writeFile(out+'/results.json',JSON.stringify(results,null,2));
  await browser.close();
}
