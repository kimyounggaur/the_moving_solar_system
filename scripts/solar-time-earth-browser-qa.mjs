// Focused Vite integration test: real clock, generated events, IndexedDB,
// astronomy chunk and lessons. No WebGL requirement and no production writes.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'vite';
const require = createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const out = process.env.QA_OUTPUT_DIR || '/tmp/solar-time-earth-qa';
await mkdir(out,{recursive:true});
const server = await createServer({server:{host:'127.0.0.1',port:4276}});
await server.listen();
let browser;
try {
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  const page = await browser.newPage({viewport:{width:1280,height:800},timezoneId:'America/New_York'});
  page.setDefaultTimeout(90000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  await page.route('**/stage-six.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="ko"><meta charset="utf-8"><body><dialog id="real-sky"></dialog></body></html>'}));
  await page.goto(new URL('stage-six.html',server.resolvedUrls.local[0]).href);
  await page.evaluate(async()=>{
    await import('/src/real-sky-observation.css');
    const {createSceneClock} = await import('/src/real-orbits/scene-clock.js');
    const {getEvents} = await import('/src/real-orbits/events.js');
    const {createEarthMoonPanel} = await import('/src/real-orbits/earth-moon-panel.js');
    const clock = createSceneClock();
    const root = document.querySelector('#real-sky');
    root.showModal();
    const api = {
      ...clock,root,getEvents,flat:true,
      closeDetail:()=>window.panel.close(),
      seek:ms=>{clock.seek(ms);window.panel.update();},
    };
    window.panel=createEarthMoonPanel(api);
    window.go=ms=>api.seek(Date.parse(ms));
  });
  const el=s=>page.locator('.st-world '+s);
  const chunkCount=()=>page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>/astronomy-runtime\.js/.test(e.name)).length);
  assert.equal(await chunkCount(),0);
  await page.evaluate(async()=>{window.go('2026-12-10T08:48Z');await window.panel.open('earth-moon');});
  assert.equal(await el('[data-distance]').textContent(),'406,102 km');
  assert.match(await el('[data-day]').textContent(),/9시간 38분/);
  await page.screenshot({path:out+'/earth.png'});
  await page.evaluate(()=>window.go('2029-01-01T01:51:00+09:00'));
  assert.match(await el('[data-phase]').textContent(),/개기월식.*72분/);
  await page.evaluate(()=>window.go('2035-09-02T00:45:53Z'));
  assert.match(await el('[data-phase]').textContent(),/부분일식.*96.5%/);
  await page.setViewportSize({width:390,height:844});
  await el('[data-world=eclipse]').click();
  await page.waitForSelector('[data-capture]:enabled');
  assert.equal(await el('[data-sel] option').count(),13);
  assert.match(await el('[data-result]').first().textContent(),/일식 없음/);
  await page.screenshot({path:out+'/eclipse.png'});
  async function compare(next,answer) {
    await el('[data-capture]').click();
    await page.waitForSelector('[data-records] input:checked');
    await el(next).click();
    await el('[data-capture]').click();
    await page.waitForSelector('[data-answer] input:enabled');
    await el('[data-answer] input[value="'+answer+'"]').check();
    await el('[data-complete]').click();
    await page.waitForFunction(()=>document.querySelector('.stellar-mission [data-result]')?.textContent.includes('저장한 결론'));
    assert.equal(await el('[data-records] input:checked').count(),2);
  }
  await compare('[data-next]',0);
  assert.match(await el('[data-result]').first().textContent(),/금환일식/);
  await el('[data-world=jupiter]').click();
  await page.waitForSelector('[data-jnext]');
  await page.waitForSelector('[data-capture]:enabled');
  assert.equal(await el('[data-place]').count(),4);
  await page.screenshot({path:out+'/jupiter.png'});
  await compare('[data-jnext]',2);
  await el('[data-world=eclipse]').click();
  await page.waitForSelector('[data-capture]:enabled');
  assert.match(await el('.stellar-mission [data-result]').textContent(),/저장한 결론/);
  for (const [width,height] of [[320,568],[844,390],[1920,1080]]) {
    await page.setViewportSize({width,height});
    assert.ok(await page.locator('.st-world').evaluate(w=>w.scrollWidth<=w.clientWidth+1));
  }
  await page.evaluate(()=>window.panel.dispose());
  assert.equal(await page.locator('.st-world').count(),0);
  assert.equal(await chunkCount(),1);
  assert.deepEqual(errors,[]);
  console.log('PASS stage 6 isolated UI, 13 moons, two persisted conclusions, timeline, Seoul and 5 viewport widths');
} finally {
  await browser?.close();
  await server.close();
}
