// Real journal, instrument route, persistent records and responsive temperature comparison.
// Force only the exploration canvas to fixed-view fallback; the native entry remains WebGL.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const output=process.env.QA_OUTPUT_DIR||'/tmp/inner-planet-thermal-qa';
const address=process.env.QA_URL||'http://127.0.0.1:4188';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/tmp/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2']});
await mkdir(output,{recursive:true});
const webgl=process.env.QA_EXPLORATION_WEBGL==='1';
const context=await browser.newContext({viewport:{width:360,height:640},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'});
const page=await context.newPage();
const errors=[];page.on('pageerror',e=>errors.push(e.message));
if(!webgl)await page.addInitScript(()=>{
  const original=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(kind,...args){if(this.classList.contains('exploration-canvas')&&/webgl/.test(kind))return null;return original.call(this,kind,...args);};
});
const visible=l=>l.waitFor({state:'visible',timeout:60000});
const hidden=l=>l.waitFor({state:'hidden',timeout:30000});
const journal=page.getByTestId('journal-dialog');
async function eventually(fn){const deadline=Date.now()+30000;while(Date.now()<deadline){if(await fn())return;await new Promise(r=>setTimeout(r,100));}throw new Error('condition timeout');}
async function enter(){await page.locator('#introGo.show').waitFor({timeout:60000});await page.locator('#introGo').click();await hidden(page.locator('#intro'));await page.locator('#exploration-open').click();await visible(page.getByTestId('exploration-screen'));await eventually(async()=>await page.getByTestId('exploration-screen').getAttribute('data-ready')==='true'&&await page.getByTestId('exploration-screen').getAttribute('data-static')===String(!webgl));}
async function openMission(){await page.getByTestId('exploration-journal-open').click();await visible(journal);await journal.getByRole('button',{name:'관측 미션',exact:true}).click();await journal.getByTestId('mission-inner-planet-thermal').click();await visible(journal.getByTestId('inner-thermal-card'));}
async function loadRows(store='observations'){return page.evaluate(store=>new Promise((resolve,reject)=>{const open=indexedDB.open('solar-exploration',2);open.onerror=()=>reject(open.error);open.onsuccess=()=>{const db=open.result;const read=db.transaction(store,'readonly').objectStore(store).getAll();read.onsuccess=()=>{db.close();resolve(read.result.map(({photo,...r})=>r));};read.onerror=()=>reject(read.error);};}),store);}
async function acquire(site){await journal.getByTestId('inner-thermal-observe-'+site).click();await hidden(journal);const scan=page.getByTestId('instrument-scan'),save=page.getByTestId('instrument-save');await visible(scan);await eventually(()=>scan.isEnabled());await scan.click();await eventually(()=>save.isEnabled());await save.click();await eventually(async()=>await page.getByTestId('instrument-panel').locator('.inst-live').textContent()==='일지 저장 완료');}
let report={success:false,errors};
try {
  await page.goto(address,{waitUntil:'domcontentloaded',timeout:60000});await enter();
  const sites=['mercury-day','mercury-night','venus-day','venus-night'];
  for(const site of sites){await openMission();await acquire(site);}
  const rows=await loadRows(), signals=sites.map(site=>rows.find(r=>r.bodyId+'-'+r.featureId===site)?.measurement.values[0]);
  assert.deepEqual(signals,[.92,.1,.95,.95]);
  await page.reload();await enter();await openMission();
  const card=journal.getByTestId('inner-thermal-card');
  for(const i of [0,1,2]){
    const button=card.getByTestId('inner-thermal-stage-'+i);await button.click();assert.equal(await button.getAttribute('aria-pressed'),'true');
    const box=await button.boundingBox();assert.ok(box.width>=44&&box.height>=44,`stage ${i} target`);
  }
  assert.ok((await card.getByTestId('inner-thermal-venus').textContent()).includes('464 °C'));
  assert.ok((await card.getByTestId('inner-thermal-mercury').textContent()).includes('밤 −180 °C / 낮 430 °C'));
  for(const viewport of [{width:360,height:640},{width:390,height:844},{width:844,height:390}]){
    await page.setViewportSize(viewport);await card.scrollIntoViewIfNeeded();
    assert.ok(await journal.evaluate(el=>el.scrollWidth<=el.clientWidth+1),`overflow ${viewport.width}`);
    await page.screenshot({path:`${output}/thermal-${viewport.width}x${viewport.height}.png`,animations:'disabled'});
  }
  const pair=[rows.find(r=>r.bodyId==='mercury'&&r.featureId==='day'),rows.find(r=>r.bodyId==='venus'&&r.featureId==='night')];
  for(const row of pair)await journal.getByTestId('mission-pick-'+row.id).check();
  await journal.getByTestId('mission-answer-0').check();await journal.getByRole('textbox',{name:'관측한 근거로 설명하기'}).fill('금성의 밤 열 신호가 수성의 낮보다 높다.');
  await journal.getByTestId('mission-submit').click();await eventually(async()=> (await journal.textContent()).includes('거리만 따지면 태양에 더 가까운 수성이 더 뜨겁습니다.'));
  await journal.getByTestId('mission-answer-1').check();await journal.getByTestId('mission-submit').click();
  await eventually(async()=>(await loadRows('conclusions')).some(r=>r.id==='inner-planet-thermal'&&r.completed));
  assert.deepEqual(errors,[]);
  report={success:true,renderMode:webgl?'webgl':'fixed',signals,viewportWidths:[360,390,844],persisted:true,errors};
} finally {await writeFile(`${output}/report.json`,JSON.stringify(report,null,2)); await browser.close();}
console.log(report);
