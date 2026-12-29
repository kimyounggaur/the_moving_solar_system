// Focused browser QA: set PLAYWRIGHT_MODULE and CHROMIUM_EXECUTABLE as needed.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'vite';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
process.env.NODE_ENV='test';
process.env.VITE_SOLAR_GRAPHICS_G='1';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const output=process.env.QA_OUTPUT_DIR||'/tmp/light-lab-qa';await mkdir(output,{recursive:true});
const server=process.env.QA_URL?null:await createServer({cacheDir:'/tmp/light-lab-vite-cache',server:{host:'127.0.0.1',port:4391,hmr:false,watch:null},logLevel:'warn'});
if(server)await server.listen();
const url=process.env.QA_URL||`http://127.0.0.1:${server.httpServer.address().port}/`;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const lab=p=>p.getByTestId('light-lab-active');const summary=p=>p.getByTestId('light-lab-summary');
const visible=async loc=>loc.waitFor({state:'visible',timeout:25000});
async function open(page,fixture=false){
  await page.goto(fixture?new URL('/scripts/light-lab-dialog-fixture.html',url).href:url,{waitUntil:'domcontentloaded',timeout:60000});
  if(fixture)await page.locator('[data-testid=rulebook-open][data-ready=true]').waitFor();
  else {await page.locator('#introGo').click({timeout:30000});
  await page.locator('#intro').waitFor({state:'hidden',timeout:30000});}
  await page.getByTestId('rulebook-open').click({timeout:30000});
  await visible(page.getByTestId('rulebook-dialog'));
}
const openByQuery=async(page,id,query)=>{
  await page.getByTestId('rulebook-search').fill(query);
  const result=page.locator('.rb-search-result[data-chapter="light-lab"]').first();
  await visible(result);await result.click();
  const start=page.getByTestId('light-lab-start-'+id);assert.equal(await start.evaluate(n=>n===document.activeElement),true);
  await start.click();await visible(lab(page));assert.equal(await lab(page).getAttribute('data-lab-id'),id);
  return start;
};
const state=p=>p.evaluate(()=>{
  const s=window.__dbgState?.();return {time:s?.solar?.time,mode:s?.viewMode,target:s?.targetId,ship:s?.shipPosition,view:s?.viewPosition,input:s?.input};
});
const choose=(page,value)=>lab(page).locator(`button[data-lab-option="${value}"]:visible`);
const waitPicture=p=>p.waitForFunction(()=>document.querySelector('[data-testid="light-lab-active"]')?.getAttribute('data-kind')==='game-scene');
async function checkLayout(p){
  return lab(p).evaluate(el=>({overflow:el.scrollWidth-el.clientWidth,controls:[...el.querySelectorAll('button,input')].filter(n=>n.getClientRects().length).map(n=>[n.getBoundingClientRect().width,n.getBoundingClientRect().height]),columns:getComputedStyle(el.querySelector('.light-lab-layout')).gridTemplateColumns}));
}
try{
 const errors=[];
 if(!process.env.QA_MOBILE_ONLY){
 const desktop=await browser.newPage({viewport:{width:1440,height:900}});
 desktop.on('pageerror',err=>errors.push(String(err)));
 await open(desktop);const frozen=await state(desktop);assert.ok(frozen.time!==undefined);
 let start=await openByQuery(desktop,'L01','대기 산란');await waitPicture(desktop);
 await choose(desktop,'titan').click();
 const effect=desktop.getByTestId('light-lab-effect'),hold=desktop.getByTestId('light-lab-hold');
 await waitPicture(desktop);
 const before=await summary(desktop).textContent();
 await hold.scrollIntoViewIfNeeded();const pos=await hold.boundingBox();await desktop.mouse.move(pos.x+pos.width/2,pos.y+pos.height/2);await desktop.mouse.down();
 assert.match(await summary(desktop).textContent(),/대기 효과 끔/);
 await hold.dispatchEvent('pointercancel');assert.equal(await summary(desktop).textContent(),before);await desktop.mouse.up();
 await effect.focus();await desktop.keyboard.press('Space');assert.equal(await effect.getAttribute('aria-pressed'),'false');
 await desktop.keyboard.press('Space');assert.equal(await effect.getAttribute('aria-pressed'),'true');
 await desktop.screenshot({path:join(output,'desktop-l01.png')});
 await desktop.keyboard.press('Escape');assert.equal(await start.evaluate(n=>n===document.activeElement),true);
 start=await openByQuery(desktop,'L02','발판');
 const input=desktop.getByTestId('light-lab-range');await input.focus();await desktop.keyboard.press('Home');await desktop.keyboard.press('ArrowRight');assert.match(await summary(desktop).textContent(),/3\.73 m/);
 await desktop.keyboard.press('Escape');assert.equal(await start.evaluate(n=>n===document.activeElement),true);
 await openByQuery(desktop,'L03','구름층');await choose(desktop,'jupiter').click();await choose(desktop,'4').click();assert.match(await summary(desktop).textContent(),/20 bar/);
 await openByQuery(desktop,'L04','궤적');await choose(desktop,'3').click();assert.match(await summary(desktop).textContent(),/0%/);
 await openByQuery(desktop,'L05','지형 질감');await waitPicture(desktop);
 const h=(await summary(desktop).textContent()).match(/-?\d+\.\d+ m/)[0];
 await choose(desktop,'height').click();await waitPicture(desktop);assert.match(await summary(desktop).textContent(),/높이선/);assert.ok((await summary(desktop).textContent()).includes(h));
 await choose(desktop,'base').click();await waitPicture(desktop);assert.ok((await summary(desktop).textContent()).includes(h));
 await desktop.screenshot({path:join(output,'desktop-l05.png')});
 await openByQuery(desktop,'L06','일식');await choose(desktop,'0').click();assert.match(await summary(desktop).textContent(),/0%/);await choose(desktop,'2.4').click();assert.match(await summary(desktop).textContent(),/100%/);
 assert.deepEqual(await state(desktop),frozen,'Lab changed paused flight state');
 await desktop.keyboard.press('Escape');assert.ok(await desktop.getByTestId('rulebook-dialog').isVisible());
 await desktop.keyboard.press('Escape');await desktop.getByTestId('rulebook-dialog').waitFor({state:'hidden'});assert.equal(await desktop.getByTestId('rulebook-open').evaluate(n=>n===document.activeElement),true);
 await desktop.close();
 }
 const layouts=[];
 for(const [width,height] of [[360,780],[844,390]]){
   const mobile=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:1});
   await open(mobile,!process.env.QA_URL);await openByQuery(mobile,'L01','대기 산란');await waitPicture(mobile);await choose(mobile,'titan').tap();
   const layout=await checkLayout(mobile);assert.ok(layout.overflow<=1,'overflow: '+JSON.stringify(layout));assert.ok(layout.controls.every(([w,h])=>w>=43&&h>=43),'touch target '+JSON.stringify(layout));
   await lab(mobile).scrollIntoViewIfNeeded();await mobile.screenshot({path:join(output,`mobile-${width}.png`)});
   await mobile.getByTestId('light-lab-reset').tap();assert.match(await summary(mobile).textContent(),/달/);
   await mobile.getByTestId('light-lab-close').tap();assert.equal(await lab(mobile).count(),0);layouts.push({width,height,...layout});
   await mobile.close();
 }
 // The fixture uses the real dialog and lab module without any live GL scene.
 // Abort capture downloads, verify the SVG fallback, then leave while a
 // delayed download is in flight and ensure it cannot replace the new chapter.
 const fault=await browser.newPage({viewport:{width:360,height:780},isMobile:true,hasTouch:true});
 await fault.route('**/rulebook/light-lab/l01-*.webp',route=>route.abort());
 await open(fault,!process.env.QA_URL);await openByQuery(fault,'L01','대기 산란');
 await fault.waitForFunction(()=>document.querySelector('.light-lab-caption')?.textContent?.includes('지금은 그림과 설명으로 비교'));
 assert.equal(await lab(fault).getAttribute('data-kind'),'principle-model');
 await fault.getByTestId('rulebook-search').fill('일식');
 await fault.locator('.rb-search-result[data-chapter=light-lab]').first().click();
 assert.equal(await lab(fault).count(),0);
 await fault.unrouteAll({behavior:'ignoreErrors'});
 await fault.route('**/rulebook/light-lab/l05-mars-*.webp',async route=>{await new Promise(r=>setTimeout(r,600));await route.continue().catch(()=>{});});
 await openByQuery(fault,'L05','지형 질감');await fault.getByTestId('rulebook-search').fill('분사와 이동');
 await fault.locator('.rb-search-result[data-chapter=light-lab]').first().click();await fault.waitForTimeout(800);
 assert.equal(await lab(fault).count(),0);assert.equal(await fault.getByTestId('light-lab-start-L04').isVisible(),true);
 await fault.close();
 assert.deepEqual(errors,[]);await writeFile(join(output,'result.json'),JSON.stringify({faultFallback:true,staleCaptureBlocked:true,mode:process.env.QA_MOBILE_ONLY?'mobile-only':'desktop-and-mobile',desktop:process.env.QA_MOBILE_ONLY?null:{searchAliases:6,shadowLength:true,visibleSun:true,pointerCancellation:true,gameFrozen:true,focusRestored:true},mobileContext:process.env.QA_URL?'game':'dialog-fixture',layouts},null,2));
 console.log('G10 browser QA passed',layouts);
}finally{await browser.close();await server?.close();}
