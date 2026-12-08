// Run from a Vite preview (QA_URL). Exercise real lesson controls with a
// deliberate long frame, and toggle the OS motion preference mid-experiment.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.QA_URL || 'http://127.0.0.1:4198';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2'],
});
const page = await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'no-preference'});
const errors = [];
page.on('pageerror',error=>errors.push(error.message));
const by = id=>page.getByTestId(id);
const screen = by('belt-screen');
const button = (name,scope=screen)=>scope.getByRole('button',{name,exact:true});

async function attr(locator,name,value) {
  await page.waitForFunction(({testId,name,value})=>document.querySelector('[data-testid="'+testId+'"]')?.getAttribute(name)===value,
    {testId:await locator.getAttribute('data-testid'),name,value});
}
async function motion(mode) {
  await page.emulateMedia({reducedMotion:mode});
  // Wait for the media event to propagate into the mounted lesson.
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
}
async function stallAnimation(id,name,selector,property,startValue,endValue,stallMS) {
  // Start the real control and block the page after its first moving frame.
  // Read the rendered SVG before/after; wait two frames for React to commit.
  return page.evaluate(async ({id,name,selector,property,startValue,endValue,stallMS})=>{
    const scope=document.querySelector('[data-testid="'+id+'"]');
    const control=[...scope.querySelectorAll('button')].find(el=>el.textContent.trim()===name);
    const read=()=>Number(scope.querySelector(selector).getAttribute(property));
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    control.click();
    const deadline=performance.now()+2000;
    let before=read();
    while ((before<=startValue || before>=endValue)&&performance.now()<deadline) {
      await frame();
      before=read();
    }
    if (!(before>startValue&&before<endValue)) throw Error('Animation was not moving before stall: '+before);
    const end=performance.now()+stallMS;
    while(performance.now()<end) { /* emulate a long main-thread task */ }
    await frame();
    await frame();
    await new Promise(resolve=>setTimeout(resolve,0));
    return {before,after:read(),state:scope.dataset.state,measured:scope.dataset.measured};
  },{id,name,selector,property,startValue,endValue,stallMS});
}

try {
  await page.goto(base,{waitUntil:'domcontentloaded',timeout:90000});
  await page.locator('#intro-exploration').click({timeout:90000});
  await by('exploration-belt-open').click({timeout:90000});
  await screen.waitFor({timeout:90000});
  await by('belt-tab-worlds').click();
  const scan=await stallAnimation('belt-spectrum','베스타 재기','clipPath rect','width',0,120,1400);
  assert.equal(scan.measured,'hed','one long frame cannot complete a 1.2-second scan');
  assert.ok(scan.after>scan.before && scan.after-scan.before<100,JSON.stringify(scan));
  await attr(by('belt-spectrum'),'data-measured','hed,vesta');
  console.log('PASS W72 spectrum long-frame cap',scan);

  const drop=await stallAnimation('belt-drop','떨어뜨리기','circle','cy',30,45,1050);
  assert.equal(drop.state,'falling');
  assert.ok(drop.after>drop.before && drop.after<120,JSON.stringify(drop));
  console.log('PASS W72 drop long-frame cap',drop);
  await motion('reduce');
  await attr(by('belt-drop'),'data-state','done');

  await motion('no-preference');
  await by('belt-tab-deflect').click();
  const dimo=by('belt-dimorphos');
  await button('한 바퀴 재기',dimo).click();
  await page.waitForFunction(()=>Number(document.querySelector('[data-testid="belt-dimorphos"]').dataset.hours)>0);
  await motion('reduce');
  await attr(dimo,'data-laps','1');
  assert.match(await dimo.innerText(),/11시간 55분 \(715분\)/);
  assert.ok(await button('기록',dimo).isEnabled());
  console.log('PASS W50 reduced motion settles in-progress pre-impact lap');

  await motion('no-preference');
  await button('DART 충돌',dimo).click();
  assert.equal(await dimo.getAttribute('data-impacted'),'false');
  await motion('reduce');
  await attr(dimo,'data-impacted','true');
  await attr(dimo,'data-laps','0');
  assert.ok(await button('기록',dimo).isDisabled());
  console.log('PASS W50 reduced motion settles in-progress impact and clears measurement');

  await motion('no-preference');
  await button('한 바퀴 재기',dimo).click();
  await page.waitForFunction(()=>Number(document.querySelector('[data-testid="belt-dimorphos"]').dataset.hours)>0);
  await motion('reduce');
  await attr(dimo,'data-laps','1');
  assert.match(await dimo.innerText(),/11시간 22분 \(682분\)/);
  console.log('PASS W50 reduced motion settles in-progress post-impact lap');

  await motion('no-preference');
  await button('아포피스 2029').click();
  const apo=by('belt-apophis');
  await button('지나가기',apo).click();
  await page.waitForFunction(()=>Number(document.querySelector('[data-testid="belt-apophis"] circle[fill="#ff8fa3"]').getAttribute('cy'))<170);
  await motion('reduce');
  await page.waitForFunction(()=>Number(document.querySelector('[data-testid="belt-apophis"] circle[fill="#ff8fa3"]').getAttribute('cy'))===180);
  console.log('PASS W50 reduced motion settles at Apophis closest point');
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
