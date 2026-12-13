// Verify the real native flight controls and science scenes after the panel migration.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { chooseNativeBody } from './panel-qa-controls.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.QA_URL || 'http://127.0.0.1:4173';
const output = process.env.QA_OUTPUT_DIR || '/tmp/native-panel-qa';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({viewport:{width:1280,height:720}, reducedMotion:'reduce'});
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.setDefaultTimeout(10000);
const report = {};
const loc = selector => page.locator(selector);
const tap = selector => loc(selector).click();
const visible = selector => loc(selector).waitFor({state:'visible'});
const hidden = selector => loc(selector).waitFor({state:'hidden'});
const pressed = selector => loc(selector).getAttribute('aria-pressed');
async function menu(id) {
  if (!await loc('#native-menu').evaluate(el => el.open)) await tap('#native-menu summary');
  await tap(id);
}
async function closePanel() {
  if (await loc('#panel.open').isVisible()) { await tap('#close-panel'); await hidden('#panel'); }
}
async function activities(body) {
  await closePanel();
  await chooseNativeBody(page,body, 'navigate');
  await tap('#native-activities');
  await visible('#panel.open #iHl');
}
async function flag(name, action) {
  try {
    await action();
    report[name] = true;
  } catch (error) {
    report[name] = String(error.stack || error);
    process.exitCode = 1;
    await page.screenshot({path:join(output,name+'-failure.png')}).catch(()=>{});
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await tap('#introGo'); await hidden('#intro');
  }
  await writeFile(join(output,'report.json'),JSON.stringify({url,results:report,errors},null,2));
}
await mkdir(output,{recursive:true});
try {
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await tap('#introGo'); await hidden('#intro'); await visible('#ship-view-toggle');
  await flag('native-rail-and-view',async() => {
    for (const [width,height] of [[320,568],[390,844],[844,390],[1280,720]]) {
      await page.setViewportSize({width,height});
      await page.waitForFunction(w => innerWidth === w && (w > 390 || getComputedStyle(document.querySelector("#native-rail")).width === "76px"), width);
      const boxes = [];
      for (const selector of ['#ship-view-toggle','#wind-toggle','#exploration-open']) {
        const box = await loc(selector).boundingBox();
        assert.ok(box && box.width>=44 && box.height>=44 && box.x+box.width<=width-7);
        if(width<=390) assert.ok(box.width<=76.5,selector+' width '+box.width);
        boxes.push(box);
      }
      boxes.slice(1).forEach((b,i) => {
        assert.ok(Math.abs(b.x+b.width-boxes[i].x-boxes[i].width)<1);
        assert.ok(b.y>=boxes[i].y+boxes[i].height+3);
      });
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await tap('#ship-view-toggle'); await visible('[data-zoom="in"]');
      await tap('[data-zoom="in"]');
      assert.notEqual(await loc('[data-zoom="reset"]').innerText(),'1.0×');
      await tap('[data-zoom="reset"]'); await tap('[data-mode="4"]'); await hidden('#ship-view-choices');
      await tap('#ship-view-toggle'); assert.equal(await loc('[data-zoom="in"]').isVisible(),false);
      await tap('[data-mode="1"]');
      await page.screenshot({path:join(output,'flight-'+width+'.png'), animations:'disabled'});
    }
  });
  await flag('time-settings-help',async() => {
    await menu('#flight-tools-toggle');await visible('#time-toolbar');
    const before=await pressed('#spn'); await tap('#spn'); assert.notEqual(await pressed('#spn'),before);await tap('#spn');
    await loc('#spd').fill('1.7');assert.equal(await loc('#native-speed').innerText(),'1.7×');
    await tap('#native-time-close');await hidden('#time-toolbar');
    await menu('#navSettings');await visible('#panel.open #labelT');const labels=await pressed('#labelT');
    await tap('#labelT');assert.notEqual(await pressed('#labelT'),labels);await tap('#labelT');await closePanel();
    assert.equal(await page.evaluate(()=>document.activeElement?.tagName),'SUMMARY');
    await menu('#flight-help'); await visible('#kbd-help.show');
    await page.keyboard.press('Escape');await hidden('#kbd-help');
  });
  await flag('high-quality-recovery',async() => {
    await chooseNativeBody(page,'moon', 'navigate');
    await page.route('**/assets/hires/8k_moon.jpg',route=>route.abort());
    await menu('#navSettings');await loc('#qSel').selectOption('ultra');await visible('#load-error');
    await closePanel();await tap('#use-standard');await hidden('#load-error');
    await menu('#navSettings');assert.equal(await loc('#qSel').inputValue(),'standard');
    await closePanel();
  });
  await flag('solar-activity',async() => {
    await activities('sun');await tap('#solar-active');await tap('#solar-flare');await tap('#solar-stop');
    await tap('#solar-prominences');assert.equal(await loc('#solar-observe-prominence').isDisabled(),true);
    await visible('#solar-prominence-hint');await tap('#solar-prominences');await tap('#solar-cme');await tap('#solar-stop');
  });
  await flag('wind-and-earth',async() => {
    await activities('earth');await tap('#layClouds');await tap('#layClouds');
    await tap('#earth-magnetosphere-open');await visible('body.wind-magnetosphere');
    await tap('#wind-explanation-toggle');await visible('#wind-explanation');
    await page.keyboard.press('Escape');await hidden('#wind-explanation');
    await tap('#wind-magnetosphere');await hidden('body.wind-magnetosphere');
    await visible('#panel.open');await closePanel();if(await pressed('#wind-toggle')!=='true') await tap('#wind-toggle');await visible('#wind-controls');
    await menu('#navOverview');await visible('#wind-field');
    await tap('#wind-field');await tap('#wind-field');await tap('#wind-toggle');
  });
  await flag('rings-and-pluto',async() => {
    await activities('saturn');await tap('[data-hl="saturn-ring-close"]');await visible('body.saturn-ring-close-view');
    await activities('neptune');await tap('[data-hl="neptune-adams"]');await visible('body.neptune-ring-view');
    const emphasis=await pressed('#neptune-emphasis');await tap('#neptune-emphasis');assert.notEqual(await pressed('#neptune-emphasis'),emphasis);
    await activities('pluto');await tap('#pluto-observe-pair');await visible('body.pluto-pair-view');
    await tap('#pluto-barycenter');await tap('#pluto-haze');
    await activities('charon');assert.equal(await loc('#pluto-observe-heart').isVisible(),true);
  });
  await flag('comet',async() => {
    await activities('comet');await tap('[data-hl="comet-tails"]');await visible('body.comet-view');
    for(const stage of ['far','inbound','perihelion','outbound']) await tap('[data-comet-preset="'+stage+'"]');
    await tap('#comet-wind');await tap('#comet-pause');await tap('#comet-exit');await hidden('body.comet-view');
  });
  await flag('europa',async() => {
    await activities('europa');await tap('[data-hl="europa-fissures"]');await visible('body.europa-view');
    assert.equal(await pressed('#europa-hypothesis-toggle'),'false');
    await tap('#europa-hypothesis-toggle');await tap('#europa-replay');await tap('#europa-facts');
    await visible('#europa-facts-panel');await page.keyboard.press('Escape');await hidden('#europa-facts-panel');await visible('body.europa-view');
    await tap('#europa-exit');await hidden('body.europa-view');
  });
  await flag('enceladus',async() => {
    await activities('enceladus');await tap('[data-hl="enceladus-plume"]');await visible('body.enceladus-view');
    await tap('#enceladus-pause');await tap('#enceladus-show-e-ring');await tap('#enceladus-demo');
    await tap('#enceladus-show-interior');await visible('.enceladus-layers');await tap('#enceladus-exit');await hidden('body.enceladus-view');
  });
  await flag('minor-moon-and-sheet',async() => {
    await closePanel();await page.setViewportSize({width:320,height:568});
    await chooseNativeBody(page,'ganymede', 'navigate');assert.equal(await loc('#native-breadcrumb').innerText(),'가니메데');
    await tap('#details');await visible('#panel.open');
    const fold=loc('#panel .native-sheet-sizes button').first();
    const expand=loc('#panel .native-sheet-sizes button').last();
    await fold.click();await hidden('#panel-body');await fold.click();await visible('#panel-body');await expand.click();
    assert.equal(await loc('#panel').getAttribute('data-size'),'expanded');await closePanel();
  });
  assert.deepEqual(errors,[]);
} catch(error) {
  report.failure = String(error.stack || error);
  await page.screenshot({path:join(output,'failure.png')}).catch(()=>{});
  process.exitCode=1;
} finally {
  await writeFile(join(output,'report.json'),JSON.stringify({url,results:report,errors},null,2));
  console.log(JSON.stringify(report,null,2));await browser.close();
}
