// Reproducible lesson UI QA. Run against the built preview or local Vite server.
// PLAYWRIGHT_MODULE=/path/to/playwright CHROMIUM_EXECUTABLE=/path/to/chromium QA_URL=http://127.0.0.1:4179 node scripts/comet-escort-browser-qa.mjs
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const url=process.env.QA_URL||'http://127.0.0.1:4179';
const output=process.env.QA_OUTPUT_DIR||'/tmp/comet-escort-browser';
await mkdir(output,{recursive:true});
const launch=flat=>chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/tmp/chromium',args:['--no-sandbox','--disable-dev-shm-usage',...(flat?['--disable-webgl']:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2'])]});
const wait=async(p,phase)=>p.locator('#comet-escort[data-phase="'+phase+'"]').waitFor({timeout:90000});
const cmd=(p,name)=>p.locator('#comet-escort [data-do="'+name+'"]');
const click=async(p,name)=>cmd(p,name).click({timeout:30000});
const action=async(p,name,phase)=>{await wait(p,'choose');await click(p,'action:'+name);await click(p,'start');await wait(p,phase);};
const run=async(flat,lesson='comet-escort')=>{
  const browser=await launch(flat);
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url+'/?lesson='+lesson,{waitUntil:'domcontentloaded',timeout:90000});
    await wait(page,'brief');
    assert.equal(await cmd(page,'round:4').count(),lesson.endsWith('-3')?0:1);
    assert.equal(await page.locator('#comet-escort').getAttribute('data-flat'),flat?'true':null);
    await click(page,'begin');
    await action(page,'weigh','choose');
    await action(page,'watch','peri');
    assert.match(await page.locator('[data-ruler]').textContent(),/띠 2분/);
    await page.screenshot({path:output+'/'+(flat?'flat':'3d')+'-peri.png'});
    await click(page,'continue');
    await action(page,'back','choose');
    await action(page,'back','result');
    assert.match(await page.locator('#comet-escort h2').textContent(),/비켜 갔어요/);
    await page.locator('[data-save]').filter({hasText:/기록/}).waitFor();
    await page.waitForFunction(()=>document.querySelector('[data-save]')?.textContent!=='기록을 저장하는 중이에요.');
    await click(page,'next');
    await action(page,'back','choose');
    await action(page,'watch','peri');
    assert.match(await page.locator('#comet-escort .es-warning').textContent(),/모르고 민 탓/);
    await click(page,'continue');
    await action(page,'watch','choose');
    await action(page,'front','result');
    await page.waitForFunction(()=>document.querySelector('[data-save]')?.textContent!=='기록을 저장하는 중이에요.');
    const saved=await page.evaluate(()=>new Promise((resolve,reject)=>{
      const request=indexedDB.open('solar-exploration',3);
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>{const db=request.result;const read=db.transaction('observations').objectStore('observations').getAll();read.onsuccess=()=>{db.close();resolve(read.result.filter(r=>r.featureId==='comet-escort').map(r=>r.measurement.cometEscort));};read.onerror=()=>reject(read.error);};
    }));
    assert.equal(saved.length,2);assert.ok(saved.every(r=>r.round===1));assert.ok(saved.some(r=>r.blindMin!==0));assert.ok(saved.some(r=>r.informedMin!==0));
    await click(page,'other');
    if(!lesson.endsWith('-3')){
      await click(page,'round:4');await click(page,'begin');
      await action(page,'weigh','choose');await action(page,'watch','peri');
      assert.equal(await cmd(page,'last').isEnabled(),true);
      await click(page,'last');await click(page,'card:accord:late');await click(page,'required');
      assert.equal(await cmd(page,'confirm-card').isDisabled(),true);
      await click(page,'rewind-agree');await click(page,'required');await click(page,'confirm-card');await click(page,'apply-card');
      await wait(page,'result');
      assert.match(await page.locator('#comet-escort h2').textContent(),/비켜 갔어요/);
    }
    await page.keyboard.press('Escape');
    await page.locator('#comet-escort').waitFor({state:'detached'});
    assert.deepEqual(errors,[]);
    console.log('PASS', {flat,lesson});
  }finally{await browser.close();}
};
const modes=(process.env.QA_MODES||'flat,3d').split(',');
if(modes.includes('flat'))await run(true);
if(modes.includes('3d'))await run(false,'comet-escort-3');

if(modes.includes('flight')){
  const browser=await launch(false);
  try{
    const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.goto(url,{waitUntil:'domcontentloaded',timeout:90000});
    await p.waitForFunction(()=>window.__intro&&window.__hzQA&&!document.getElementById('introGo')?.disabled,null,{timeout:90000});
    await p.locator('#introGo').click({timeout:30000});
    await p.locator('#intro').waitFor({state:'detached',timeout:90000});
    await p.waitForFunction(()=>!!window.__dbgState()?.shipPosition,null,{timeout:90000});
    await p.evaluate(()=>{
      window.__seek(85.316);
      window.__select('comet');
      const c=window.__dbgState().targets.find(t=>t.id==='comet');
      window.__hzQA({position:[c.center[0]+c.radius+Math.max(.004,c.radius*.06)+.009+.005,c.center[1],c.center[2]],target:c.center});
    });
    await p.locator('#flight-observe').waitFor({timeout:90000});
    assert.equal(await p.locator('#flight-mission').isVisible(),false);
    await p.locator('#flight-observe').click();
    await p.locator('#flight-mission').waitFor({timeout:30000});
    const before=await p.evaluate(()=>window.__dbgState());
    const box=await p.locator('#flight-mission').boundingBox();assert.ok(box.height>=44&&box.x>=0&&box.x+box.width<=390.1);
    await p.locator('#flight-mission').click();await wait(p,'brief');
    await click(p,'begin');await action(p,'weigh','choose');await action(p,'watch','peri');await click(p,'continue');
    await action(p,'back','choose');await action(p,'back','result');
    await click(p,'exit');await p.locator('#comet-escort').waitFor({state:'detached'});
    const after=await p.evaluate(()=>window.__dbgState());
    assert.equal(after.anchorId,'comet');assert.deepEqual(after.shipPosition,before.shipPosition);assert.equal(after.simOrbit,before.simOrbit);
    await p.waitForFunction(()=>document.activeElement===document.getElementById('flight-mission'),null,{timeout:10000}).catch(async e=>{console.error('Focus diagnostics',await p.evaluate(()=>({active:document.activeElement?.id,hidden:document.getElementById('flight-mission')?.hidden,inert:document.getElementById('ui')?.inert,body:document.body.className,dialogs:[...document.querySelectorAll('dialog[open]')].map(x=>x.id),visibility:getComputedStyle(document.getElementById('flight-mission')).visibility})),errors);throw e;});
    await p.locator('#flight-observe').click();await p.locator('#flight-mission').waitFor({state:'hidden'});
    assert.deepEqual(errors,[]);console.log('PASS flight entry, return, focus and button visibility');
  }finally{await browser.close();}
}
