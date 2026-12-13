// PA mode works even when the application has no WebGL. The regular guide QA
// separately exercises this same chapter and its searches during live flight.
// CHROMIUM_EXECUTABLE=/path/to/chromium PLAYWRIGHT_MODULE=playwright node scripts/habitable-zone-rulebook-qa.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
let server, browser;
try {
  let url = process.env.QA_URL;
  if (!url) {
    server = await createServer({ server: { host: '127.0.0.1', hmr: false, watch: null } });
    await server.listen();
    url = server.resolvedUrls.local[0];
  }
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'],
  });
  const page = await browser.newPage({ viewport: {width:390,height:844}, isMobile:true, hasTouch:true });
  const issues = [];
  page.on('pageerror', error => issues.push(error.message));
  page.on('response', response => { if (response.status() >= 400) issues.push(response.status() + ' ' + response.url()); });
  await page.addInitScript(()=>{
    const getter=HTMLCanvasElement.prototype.getContext;
    window.habitableZoneGLAttempts=0;
    HTMLCanvasElement.prototype.getContext=function(type,...args) {
      if(type.includes('webgl')) { window.habitableZoneGLAttempts++; return null; }
      return getter.call(this,type,...args);
    };
  });
  await page.goto(url,{waitUntil:'domcontentloaded'});
  const launcher=page.locator('#habitable-zone-flat-guide');
  await launcher.waitFor({timeout:90000});
  const before=await page.evaluate(()=>window.habitableZoneGLAttempts);
  assert.ok(before>0,'App attempted WebGL initialization.');
  await launcher.click();
  const modal=page.locator('#rulebook-dialog');
  await modal.waitFor();
  assert.equal(await modal.locator('[data-chapter="habitable-zone"]').getAttribute('aria-current'),'page');
  const images=modal.locator('#rulebook-content img');
  assert.equal(await images.count(),2);
  const decoded=await images.evaluateAll(async items=>{
    for(const item of items){item.loading='eager'; await item.decode();}
    return items.map(item=>[item.naturalWidth,item.naturalHeight]);
  });
  assert.deepEqual(decoded,[[1500,920],[1500,920]]);
  const sources=modal.locator('.rb-sources');
  await sources.locator('summary').click();
  const links=await sources.locator('a').evaluateAll(items=>items.map(item=>item.href));
  assert.equal(links.length,10);
  assert.ok(links.every(url=>url.startsWith('https://')));
  assert.ok(await sources.locator('small').filter({hasText:'교육용 모형'}).count());
  assert.ok(await sources.locator('small').filter({hasText:'공개 관측 자료'}).count());
  const search=modal.locator('#rulebook-search');
  for (const [query,heading] of [['생명가능지대','공간에서 골디락스 영역 보기'],['해비터블 존','공간에서 골디락스 영역 보기'],['자 보기','실제 비율과 햇빛 계기']]){
    await search.fill(query);
    const result=modal.locator('.rb-search-result').first();
    await result.waitFor();
    assert.ok((await result.innerText()).includes(heading));
    await result.focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(()=>document.activeElement?.textContent),heading);
  }
  await page.keyboard.press('Escape');
  await modal.waitFor({state:'detached'});
  await page.waitForFunction(()=>document.activeElement?.id==='habitable-zone-flat-guide');
  assert.equal(await page.evaluate(()=>window.habitableZoneGLAttempts),before,'Rulebook must not create a WebGL context.');
  assert.deepEqual(issues,[]);
  console.log('PASS Goldilocks rulebook with WebGL disabled: two illustrations, source cards, aliases, and keyboard focus return.');
} finally {
  await browser?.close();
  await server?.close();
}
