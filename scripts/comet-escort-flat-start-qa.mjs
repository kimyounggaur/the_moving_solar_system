// Run against Vite preview with Chromium and WebGL disabled.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.QA_URL||'http://127.0.0.1:4180';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,
  args:['--no-sandbox','--disable-dev-shm-usage','--disable-webgl']});

async function act(page,id){
  await page.locator('#escort-action-'+id).click();
  await page.locator('#escort-depart').click();
  const skip=page.locator('#escort-skip');
  if(await skip.isVisible()) await skip.click().catch(()=>{});
  await page.waitForFunction(()=>document.querySelector('#comet-escort')?.dataset.phase!=='run');
}
async function finish(page){
  for(let i=0;i<8;i++){
    const phase=await page.locator('#comet-escort').getAttribute('data-phase');
    if(phase==='result')return;
    if(phase==='peri')await page.locator('#escort-continue').click();
    else if(phase==='choose')await act(page,'watch');
    else if(await page.locator('#escort-skip').isVisible())await page.locator('#escort-skip').click().catch(()=>{});
    await page.waitForTimeout(200);
  }
  assert.equal(await page.locator('#comet-escort').getAttribute('data-phase'),'result');
}
try {
  for(const lesson of ['comet-escort-3','comet-escort']){
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    const page=await context.newPage();
    page.setDefaultTimeout(30000);
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.goto(base+'/?lesson='+lesson,{waitUntil:'domcontentloaded'});
    await page.locator('#comet-escort[data-flat="true"]').waitFor({timeout:90000});
    assert.equal(await page.locator('#escort-round-4').count(),lesson.endsWith('-3')?0:1);
    await page.locator('#escort-start').click();
    await act(page,'weigh');await act(page,'watch');
    await page.locator('#escort-continue').click();await act(page,'back');await finish(page);
    await page.waitForFunction(()=>document.querySelector('#escort-record-status')?.textContent==='관측일지에 기록했어요.');
    const saved=await page.evaluate(()=>new Promise((resolve,reject)=>{
      const req=indexedDB.open('solar-exploration',3);
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{const db=req.result, rows=db.transaction('observations').objectStore('observations').getAll();
        rows.onerror=()=>reject(rows.error);rows.onsuccess=()=>{db.close();resolve(rows.result.filter(row=>row.measurement?.cometEscort).length);};};
    }));
    assert.equal(saved,1);
    await page.locator('#escort-exit').click();
    await page.locator('#comet-escort').waitFor({state:'detached'});
    await page.locator('#comet-escort-flat').waitFor({state:'visible'});
    assert.equal(await page.locator('#comet-escort-flat').evaluate(el=>el===document.activeElement),true);
    await page.locator('#comet-escort-flat').click();
    await page.locator('#comet-escort[data-flat="true"]').waitFor();
    assert.equal(await page.locator('#escort-round-4').count(),1);
    await page.keyboard.press('Escape');
    await page.locator('#comet-escort').waitFor({state:'detached'});
    assert.deepEqual(errors,[]);
    console.log('PASS',lesson,'flat fallback, record and manual reopen');
    await context.close();
  }
} finally {await browser.close();}
