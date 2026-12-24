// Node + Playwright, with the Vite dev server. QA pose fixture uses the existing
// dev-only __hzQA hook; it is not a production teleport or a gameplay shortcut.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.QA_URL || 'http://127.0.0.1:4191/';
const output = process.env.QA_OUTPUT_DIR || '/tmp/comet-escort-browser-qa';
await mkdir(output, {recursive:true});
const browser = await chromium.launch({
  executablePath:process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
const sections = new Set((process.env.QA_SECTIONS || 'desktop,mobile,flight').split(','));
const results = {checks:[], errors:[], limitations:['Emulated mobile; Chromium SwiftShader, not physical device.', 'Flight approach uses an existing development pose fixture.']};
const check = (name, condition) => { assert.ok(condition,name); results.checks.push(name); console.log('PASS',name); };
const phase = p => p.locator('#comet-escort').getAttribute('data-phase');
const state = p => p.evaluate(()=>window.__dbgState());
async function page(width,height,reduced) {
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,
    hasTouch:width<500,isMobile:width<500,reducedMotion:reduced?'reduce':'no-preference'});
  const p=await context.newPage(); p.setDefaultTimeout(45000);
  p.on('pageerror',e=>{results.errors.push(e.message);console.error('PAGE ERROR',e.message)});
  await p.addInitScript(()=>localStorage.setItem('movingSolarSystem.intro.v1','{"seen":true}'));
  return p;
}
async function begin(p, round=1){
  await p.locator('#escort-round-'+round).click();
  await p.locator('#escort-start').click();
  await p.waitForFunction(()=>document.querySelector('#comet-escort')?.dataset.phase==='choose');
}
async function act(p,id) {
  await p.locator('#escort-action-'+id).click();
  await p.locator('#escort-depart').click();
  const skip=p.locator('#escort-skip');
  if(await skip.isVisible()) await skip.click().catch(()=>{});
  await p.waitForFunction(()=>document.querySelector('#comet-escort')?.dataset.phase!=='run');
}
async function continuePeri(p) {
  await p.locator('#escort-continue').click();
  await p.waitForFunction(()=>!['peri','run'].includes(document.querySelector('#comet-escort')?.dataset.phase));
}
async function finishAuto(p){
  for(let i=0;i<8;i++){
    const current=await phase(p);
    if(current==='result')return;
    if(current==='peri') { await continuePeri(p); continue; }
    if(current==='choose'){await act(p,'watch');continue;}
    if(await p.locator('#escort-skip').isVisible())await p.locator('#escort-skip').click().catch(()=>{});
    await p.waitForTimeout(400);
  }
  assert.equal(await phase(p),'result');
}
try {
  // Use the classroom routes to test registration, desktop presentation,
  // restricted round selection, and two evidence classes on the very same round.
  if(sections.has('desktop')) {
  const p=await page(1280,800,true);
  await p.goto(base+'?lesson=comet-escort');
  await p.locator('#comet-escort').waitFor({timeout:120000});
  check('full classroom link opens lesson',await p.locator('#escort-round-4').isVisible());
  check('native flight controls inert',await p.locator('#ui').evaluate(el=>el.inert));
  const before=await state(p);
  await begin(p);
  await act(p,'weigh'); await act(p,'watch');
  check('perihelion phase after exactly two segments',await phase(p)==='peri');
  await p.screenshot({path:output+'/peri.png'});
  await continuePeri(p); await act(p,'back');
  if(await phase(p)==='choose')await act(p,'back');
  await finishAuto(p);
  check('measured route reaches result',await phase(p)==='result');
  await p.waitForFunction(()=>document.querySelector('#escort-record-status')?.textContent==='관측일지에 기록했어요.');
  await p.screenshot({path:output+'/result.png'});
  await p.locator('#escort-rerun').click();
  if(await phase(p)==='brief')await p.locator('#escort-start').click();
  await act(p,'back'); await act(p,'watch');
  await finishAuto(p);
  check('blind route reaches result',await phase(p)==='result');
  await p.waitForFunction(()=>document.querySelector('#escort-record-status')?.textContent==='관측일지에 기록했어요.');
  const records=await p.evaluate(()=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('solar-exploration',3);
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{const db=request.result;const rows=db.transaction('observations').objectStore('observations').getAll();
      rows.onsuccess=()=>{db.close();resolve(rows.result.filter(r=>r.measurement?.cometEscort).map(r=>r.measurement.cometEscort));};
      rows.onerror=()=>{db.close();reject(rows.error);};};
  }));
  check('two persistent same-round records',records.length===2 && records.every(r=>r.round===1) && records.some(r=>r.blindMin!==0) && records.some(r=>r.informedMin!==0));
  const after=await state(p);
  check('flight and comet frozen during lesson',JSON.stringify(before.shipPosition)===JSON.stringify(after.shipPosition)&&before.simOrbit===after.simOrbit);
  await p.locator('#escort-exit').click();
  await p.locator('#comet-escort').waitFor({state:'detached'});
  check('exit restores native controls',!await p.locator('#ui').evaluate(el=>el.inert));
  await p.context().close();
  }

  if(sections.has('mobile')) {
  const mobile=await page(390,844,false);
  await mobile.goto(base+'?lesson=comet-escort-3');
  await mobile.locator('#comet-escort').waitFor({timeout:120000});
  check('restricted classroom link hides round 4',await mobile.locator('#escort-round-4').count()===0 || await mobile.locator('#escort-round-4').isHidden());
  await begin(mobile,1);
  const width=await mobile.locator('#comet-escort').evaluate(el=>({w:el.clientWidth,scroll:el.scrollWidth}));
  check('mobile dialog has no horizontal overflow',width.scroll<=width.w+2);
  await mobile.setViewportSize({width:360,height:740});
  await mobile.waitForTimeout(850);
  await mobile.screenshot({path:output+'/mobile.png'});
  await act(mobile,'weigh');
  await mobile.keyboard.press('Escape');
  await mobile.locator('#comet-escort').waitFor({state:'detached'});
  check('Escape leaves the lesson',!await mobile.locator('#ui').evaluate(el=>el.inert));
  await mobile.context().close();
  }

  // Ordinary flight entry: select comet, position close via an existing QA
  // fixture, then use the actual observe and mission buttons.
  if(sections.has('flight')) {
  const f=await page(1100,740,true);
  await f.goto(base);
  await f.locator('#introGo').click({timeout:120000});
  await f.waitForFunction(()=>!document.querySelector('#intro') && !!window.__dbgState?.().viewMode);
  await f.evaluate(()=>{
    window.__select('comet');
    const d=window.__dbgState();
    const target=d.targets.find(t=>t.id==='comet');
    if(document.querySelector('#pp')?.getAttribute('aria-pressed')==='true')document.querySelector('#pp').click();
    const position=target.center.slice(); position[1]+=target.radius+Math.max(.004,.06*target.radius)+.009+.012;
    window.__hzQA({position,target:target.center});
  });
  await f.locator('#flight-observe').waitFor({timeout:60000});
  check('mission hidden before follow',await f.locator('#flight-mission').isHidden());
  await f.locator('#flight-observe').click();
  await f.locator('#flight-mission').waitFor();
  const bounds=await f.locator('#flight-mission').boundingBox();
  check('flight action target at least 44px high',bounds.height>=44);
  await f.locator('#flight-mission').click();
  await f.locator('#comet-escort').waitFor();
  check('native mission entered',true);
  await f.locator('#escort-exit').click();
  await f.locator('#comet-escort').waitFor({state:'detached'});
  await f.waitForFunction(()=>document.activeElement?.id==='flight-mission');
  check('focus restored and comet still followed',(await state(f)).anchorId==='comet');
  await f.locator('#flight-observe').click();
  await f.locator('#flight-mission').waitFor({state:'hidden'});
  check('unfollowing hides mission',true);
  await f.context().close();
  }
  check('no page errors',results.errors.length===0);
} finally {
  await writeFile(output+'/report.json',JSON.stringify(results,null,2));
  await browser.close();
}
