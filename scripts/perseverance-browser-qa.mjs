import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
});
const url = process.env.QA_URL || 'http://127.0.0.1:4198/';
const output = process.env.QA_OUTPUT_DIR || 'docs/qa/perseverance-integration';
const webModelPath = '/remaster/mars-2020-perseverance/web.glb';
const mobileModelPath = '/remaster/mars-2020-perseverance/mobile.glb';
const id = 'mars-2020-perseverance';
const report = {url, browser: browser.version(), renderer:'SwiftShader (software)', profiles:[], errors:[]};
await mkdir(output, {recursive:true});

async function openGallery(page, mobile) {
  if (!await page.locator('#remaster-open').isVisible()) await page.locator('#native-menu summary').click();
  await page.locator('#remaster-open').click();
  const dialog = page.locator('.remaster-dialog');
  await dialog.waitFor();
  if (mobile) await dialog.locator('[data-browser] summary').click();
  return dialog;
}

try {
  for (const profile of [
    {name:'desktop',width:1280,height:820},
    {name:'classroom',width:1920,height:1080},
    {name:'mobile',width:390,height:844},
    {name:'mobile-landscape',width:844,height:390}
  ]) {
    const mobile = profile.width <= 700 || profile.height <= 500;
    const modelPath=mobile ? mobileModelPath : webModelPath;
    const context = await browser.newContext({viewport:{width:profile.width,height:profile.height}, reducedMotion:'reduce', hasTouch:mobile, isMobile:mobile, deviceScaleFactor:1});
    const page = await context.newPage();
    page.setDefaultTimeout(40000);
    const requests = [], errors = [];
    page.on('request', r => { if (r.url().endsWith('.glb') && r.url().includes('/remaster/')) requests.push(new URL(r.url()).pathname); });
    page.on('pageerror', error => errors.push(error.message));
    const result = { ...profile };
    try {
      await page.goto(url, {waitUntil:'domcontentloaded'});
      await page.locator('#introGo').click({timeout:120000});
      await page.locator('#intro').waitFor({state:'detached',timeout:120000});
      assert.equal(requests.length,0);
      const before = await page.evaluate(() => window.__dbgState().viewMode);
      let dialog = await openGallery(page,mobile);
      let q = selector => dialog.locator(selector);
      await q('#remaster-body').selectOption('mars');
      await q('#remaster-filter').selectOption('mission');
      await q('#remaster-search').fill('퍼서비어런스');
      assert.equal(await q('[data-count]').textContent(),'1개 자료');
      await q('#remaster-search').fill('Perseverance');
      assert.equal(await q('[data-count]').textContent(),'1개 자료');
      assert.equal(requests.length,0,'Filtering must not request a model');
      const selected = q('[data-id="'+id+'"]');
      const start = Date.now();
      await selected.click();
      await q('[data-status][data-phase="ready"]').waitFor({timeout:90000});
      result.loadMs = Date.now() - start;
      assert.equal(requests.length,1);
      assert.equal(requests[0],modelPath);
      assert.match(await q('[data-badge]').textContent(), /교육용/);
      assert.equal(await q('[data-canvas] canvas').isVisible(),true);
      assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1),true,'No horizontal overflow');
      const canvas = q('[data-canvas] canvas');
      await canvas.screenshot({path:join(output, profile.name+'-model.png')});
      if (mobile) {
        assert.equal(await q('[data-browser]').evaluate(el => el.open),false);
        assert.equal(await q('[data-title]').evaluate(el => el === document.activeElement),true);
      }
      await q('[data-left]').click();
      await q('[data-zoom-in]').click();
      await q('[data-reset]').click();
      if (profile.name==='desktop') {
        await q('[data-quality]').selectOption('mobile');
        await q('[data-status][data-phase="ready"]').waitFor({timeout:90000});
        assert.equal(requests.at(-1),mobileModelPath);
        await q('[data-quality]').selectOption('web');
        await q('[data-status][data-phase="ready"]').waitFor({timeout:90000});
        assert.equal(requests.at(-1),webModelPath);
      }
      await q('[data-motion-play]').click();
      assert.equal(await q('[data-motion-play]').textContent(),'일시정지');
      await page.waitForTimeout(300);
      await q('[data-motion-play]').click();
      assert.equal(await q('[data-motion-play]').textContent(),'재생');
      await q('[data-motion-reset]').click();
      if (profile.name==='desktop') {
        for(const name of ['mast_scan','arm_inspect','suspension_demo']) {
          await q('[data-motion]').selectOption(name);
          await q('[data-motion-play]').click();
          assert.equal(await q('[data-motion-play]').textContent(),'일시정지');
          await q('[data-motion-reset]').click();
          assert.equal(await q('[data-motion-play]').textContent(),'재생');
        }
      }
      await q('[data-rover-parts] summary').click();
      assert.equal(await q('[data-rover-parts] li').count(),7);
      await q('[data-rover-parts] summary').click();
      await page.screenshot({path:join(output,profile.name+'-gallery.png')});
      await q('[data-memo]').fill('퍼서비어런스 바퀴와 마스트 관측');
      await q('[data-save]').click();
      assert.match(await q('[data-save]').textContent(),/저장 완료/);
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('movingSolarSystem.nasaObservation.v1')).at(-1).id),id);
      await q('[data-close]').click();
      await dialog.waitFor({state:'detached'});
      assert.equal(await page.evaluate(() => window.__dbgState().viewMode),before);
      dialog = await openGallery(page,mobile);
      q = selector => dialog.locator(selector);
      await q('.remaster-records summary').click();
      assert.match(await q('[data-records]').textContent(),/퍼서비어런스 바퀴와 마스트 관측/);
      await q('#remaster-search').fill('Perseverance');

      await page.route('**'+modelPath, route => route.fulfill({status:503,body:'Unreachable'}));
      await q('[data-id="'+id+'"]').click();
      await q('[data-status][data-phase="error"]').waitFor({timeout:40000});
      await q('[data-preview]').waitFor();
      await page.waitForFunction(() => {
        const img = document.querySelector('.remaster-dialog [data-preview]');
        return img?.complete && img.naturalWidth > 0;
      });
      await q('[data-preview]').screenshot({path:join(output,profile.name+'-fallback.png')});
      await page.unroute('**'+modelPath);
      await q('[data-retry]').click();
      await q('[data-status][data-phase="ready"]').waitFor({timeout:90000});
      await q('[data-close]').click();
      await dialog.waitFor({state:'detached'});
      assert.equal(await page.evaluate(() => window.__dbgState().viewMode),before);
      if (!mobile) {
        await page.locator('#viewport').focus();
        for (const mode of ['1','2','3','4','1']) {
          await page.keyboard.press(mode);
          assert.equal(await page.evaluate(() => window.__dbgState().viewMode),Number(mode));
        }
        try {
          await page.keyboard.down('ArrowUp');
          assert.equal(await page.evaluate(() => window.__dbgState().input.forward),1);
        } finally {
          await page.keyboard.up('ArrowUp');
        }
        assert.equal(await page.evaluate(() => window.__dbgState().input.forward),0);
      }
      assert.deepEqual(errors,[]);
      result.status = 'pass';
      result.requests = requests;
      console.log('PASS',profile.name,result.loadMs+'ms');
    } catch(error) {
      result.status = 'fail';
      result.error = error.stack || String(error);
      report.errors.push(profile.name+': '+error.message);
      await page.screenshot({path:join(output,profile.name+'-failure.png')}).catch(()=>{});
      console.error('FAIL',profile.name,error.message);
    } finally {
      result.pageErrors = errors;
      report.profiles.push(result);
      await context.close();
      await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
    }
  }
} finally {
  await browser.close();
}
assert.deepEqual(report.errors,[]);
