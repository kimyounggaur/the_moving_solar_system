// Run against an enabled game build. QA_LOGIC_ONLY=1 measures the real DOM
// with WebGL draws disabled, so it cannot validate the scene or GPU speed.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { openNativeBodies, chooseNativeBody } from './panel-qa-controls.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.QA_URL || 'http://127.0.0.1:4173';
const out = process.env.QA_OUTPUT_DIR || '/tmp/celestial-travel-layout';
const logicOnly = process.env.QA_LOGIC_ONLY === '1';
// Preserve the previously measured layouts and include the additional
// small-phone, tablet, laptop and classroom viewports in design §5.6.
const sizes = [[320,568],[360,800],[390,844],[568,320],[844,390],[768,1024],
  [1024,768],[1280,720],[1280,800],[1366,768],[1920,1080],[3840,2160]];
const report = { url, logicOnly, measurements: [], errors: [] };
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
const p = await browser.newPage({ viewport:{width:390,height:844}, hasTouch:true, isMobile:true });
p.setDefaultTimeout(90000);
p.on('pageerror', error => report.errors.push(error.message));
await p.addInitScript(logicOnly => {
  localStorage.setItem('movingSolarSystem.intro.v1', JSON.stringify({seen:true}));
  if (!logicOnly) return;
  let renderer;
  Object.defineProperty(window, '__renderer', {
    configurable:true, get:() => renderer, set(value) {
      renderer = value;
      value.render = value.compile = value.initTexture = () => {};
      value.compileAsync = async () => {};
    },
  });
}, logicOnly);

async function resize(width, height) {
  await p.setViewportSize({width,height});
  await p.waitForFunction(([w,h]) => innerWidth === w && innerHeight === h, [width,height]);
  await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function measure(stage) {
  const geometry = await p.evaluate(stage => {
    const rect = selector => {
      const el = document.querySelector(selector);
      const {left,top,right,bottom,width,height} = el.getBoundingClientRect();
      return {left,top,right,bottom,width,height,overflow:el.scrollWidth-el.clientWidth,
        visible:getComputedStyle(el).visibility === 'visible' && !!width && !!height};
    };
    const selectors = stage === 'tracking' ? ['#body-travel-bar','#body-travel-return','.caption','#native-rail']
      : ['#selector','#native-selector-close','#body-choice-intent label:first-of-type',
          '#body-choice-intent label:last-of-type','#body-search',stage === 'search' ? '#body-matches' : '#planet-list'];
    return {stage,width:innerWidth,height:innerHeight,boxes:Object.fromEntries(selectors.map(s => [s,rect(s)]))};
  }, stage);
  report.measurements.push(geometry);
  const { width, height, boxes } = geometry;
  for (const [selector,box] of Object.entries(boxes)) {
    const context = JSON.stringify({stage,width,height,selector,box});
    assert.ok(box.visible, context);
    assert.ok(box.left >= -1 && box.right <= width+1 && box.top >= -1 && box.bottom <= height+1, context);
    assert.ok(box.width >= 44 && box.height >= 44, context);
    assert.ok(box.overflow <= 1, context);
  }
  if (stage === 'tracking') {
    const bar = boxes['#body-travel-bar'];
    assert.ok(bar.bottom <= boxes['.caption'].top || bar.right <= boxes['.caption'].left, 'travel bar overlaps card');
    assert.ok(bar.right <= boxes['#native-rail'].left, 'travel bar overlaps camera controls');
  } else if (width <= 1023) {
    assert.ok(boxes['#selector'].height <= height * .7 + 1, 'selector exceeds 70% of viewport');
  }
  if (!logicOnly && stage !== 'search') await p.screenshot({path:join(out,stage+'-'+width+'.png')});
  console.log('PASS',stage,width,height);
}

try {
  await p.goto(url,{waitUntil:'domcontentloaded'});
  await p.locator('#introGo').click();
  await p.locator('#intro').waitFor({state:'detached'});
  await openNativeBodies(p);
  assert.ok(await p.locator('#body-choice-intent input[value="observe"]').isChecked());
  for (const [width,height] of sizes) {
    await resize(width,height);
    await measure('menu');
    await p.locator('#body-search').fill('토성');
    assert.equal(await p.locator('#body-matches [role="option"]').count(), 3);
    await measure('search');
    await p.locator('#body-search-clear').click();
  }
  await resize(390,844);
  await p.locator('#selector .native-sheet-sizes button').first().click();
  assert.equal(await p.locator('#body-choice-intent').isVisible(), false);
  assert.equal(await p.locator('#planet-list').isVisible(), false);
  await chooseNativeBody(p, 'uranus');
  await p.locator('#body-travel-bar[data-phase="tracking"]').waitFor();
  assert.match(await p.locator('#body-travel-note').innerText(), /대표 고리/);
  for (const [width,height] of sizes) {
    await resize(width,height);
    await measure('tracking');
  }
  await p.locator('#body-travel-return').tap();
  await p.locator('#body-travel-bar').waitFor({state:'hidden'});
  assert.deepEqual(report.errors, []);
} catch (error) {
  report.errors.push(error.message);
  throw error;
} finally {
  await writeFile(join(out,'layout.json'), JSON.stringify(report,null,2));
  await browser.close();
}
