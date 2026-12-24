// Usage: npm run build && npm run preview -- --port 4197
// CHROMIUM_EXECUTABLE=/usr/bin/chromium node scripts/exploration-dashboard-browser-qa.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const require=createRequire(import.meta.url);
const { chromium }=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.QA_URL||'http://127.0.0.1:4197';
const output=process.env.QA_OUTPUT_DIR||'/tmp/exploration-dashboard-qa';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2']});
await mkdir(output,{recursive:true});
const report={browser:browser.version(),cases:[],limitations:['Chromium, emulated mobile viewport/touch and software WebGL; not real phone, projector or hardware GPU.']};
const by=(p,id)=>p.getByTestId(id);
const wait=(loc)=>loc.waitFor({state:'visible',timeout:90000});
const shot=(p,name)=>p.screenshot({path:join(output,name+'.png'),animations:'disabled'});
const poll=async (fn,desc,ms=30000)=>{const end=Date.now()+ms;while(Date.now()<end){if(await fn())return;await new Promise(r=>setTimeout(r,100));}throw Error(desc);};
async function start(p) {
  assert.equal((await p.goto(base,{waitUntil:'domcontentloaded',timeout:90000})).status(),200);
  await wait(p.locator('#intro-exploration'));await p.locator('#intro-exploration').click();
  await wait(by(p,'exploration-screen'));
  await poll(async()=>await by(p,'exploration-screen').getAttribute('data-ready')==='true','survey not ready',90000);
}
async function openDashboard(p) {
  await by(p,'exploration-journal-open').click();await wait(by(p,'journal-dialog'));
  await by(p,'journal-dashboard-tab').click();await wait(by(p,'exploration-dashboard'));
}
async function storeCount(p,store){
  return p.evaluate(store=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('solar-exploration');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{const db=req.result;const read=db.transaction(store,'readonly').objectStore(store).count();
      read.onsuccess=()=>{db.close();resolve(read.result);};read.onerror=()=>{db.close();reject(read.error);};};
  }),store);
}
async function checkLayout(p,name) {
  const metrics=await by(p,'journal-dialog').evaluate(el=>{
    const b=el.getBoundingClientRect(),children=[...el.querySelectorAll('.exploration-dashboard button')].filter(n=>n.getClientRects().length);
    return {width:b.width,height:b.height,overflow:el.scrollWidth-el.clientWidth,pageOverflow:document.documentElement.scrollWidth-innerWidth,
      minButtonHeight:Math.min(...children.map(n=>n.getBoundingClientRect().height)),viewport:innerWidth};
  });
  assert.ok(metrics.width<=metrics.viewport+1&&metrics.overflow<=1&&metrics.pageOverflow<=1,JSON.stringify(metrics));
  assert.ok(metrics.minButtonHeight>=43.5,JSON.stringify(metrics));
  await shot(p,name);
  return metrics;
}
async function fresh(w,h,fn) {
  const context=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,isMobile:w<600,hasTouch:w<600,reducedMotion:'reduce'});
  const p=await context.newPage();p.setDefaultTimeout(90000);
  const errors=[];p.on('pageerror',err=>errors.push(err.message));
  p.on('response',res=>{if(res.status()>=400&&new URL(res.url()).origin===new URL(base).origin)errors.push(res.status()+' '+res.url());});
  // Retain the native 3D engine, use supported lightweight survey mode to
  // isolate dashboard behavior from the headless software-GPU workload.
  await p.addInitScript(()=>{const old=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){if(/webgl/i.test(kind)&&this.classList.contains('exploration-canvas'))return null;return old.call(this,kind,...args);};});
  try {const result=await fn(p);assert.deepEqual(errors,[]);report.cases.push({viewport:[w,h],status:'passed',...result});}
  catch(e){report.cases.push({viewport:[w,h],status:'failed',error:String(e),errors});await shot(p,'failure-'+w).catch(()=>{});}
  finally{await context.close();}
}
try{
  await fresh(1440,900,async p=>{
    await start(p);await openDashboard(p);
    assert.equal(await by(p,'dashboard-score').textContent(),'0');
    assert.match(await p.getByTestId('exploration-dashboard').textContent(),/424점/);
    assert.equal(await p.locator('[data-testid^="dashboard-body-"]:not([data-testid="dashboard-body-detail"])').count(),23);
    assert.equal(await p.locator('[data-testid^="dashboard-map-"]').count(),23);
    const before=await Promise.all(['observations','conclusions','surfaceRuns'].map(s=>storeCount(p,s)));
    const desktop=await checkLayout(p,'desktop-empty');
    await by(p,'dashboard-demo-toggle').click();assert.equal(await by(p,'dashboard-score').textContent(),'12');
    assert.match(await by(p,'dashboard-kind-watch').textContent(),/3\s*\/\s*37/);
    assert.match(await by(p,'dashboard-kind-measure').textContent(),/3\s*\/\s*63/);
    assert.match(await by(p,'dashboard-kind-compare').textContent(),/1\s*\/\s*32/);
    assert.match(await by(p,'dashboard-kind-explain').textContent(),/0\s*\/\s*33/);
    await shot(p,'desktop-demo');
    await p.locator('[data-testid^="dashboard-next-"]').first().click();
    assert.ok(Number(await by(p,'dashboard-score').textContent())>12);
    assert.deepEqual(await Promise.all(['observations','conclusions','surfaceRuns'].map(s=>storeCount(p,s))),before);
    await by(p,'dashboard-demo-toggle').click();assert.equal(await by(p,'dashboard-score').textContent(),'0');
    await by(p,'dashboard-body-mars').click();await wait(by(p,'dashboard-body-detail'));
    assert.match(await by(p,'dashboard-body-detail').textContent(),/퍼서비어런스/);
    await shot(p,'desktop-mars-detail');
    await by(p,'dashboard-missions').click();await wait(by(p,'mission-moon-phases'));
    assert.equal(await p.locator('.journal-records button[data-testid^="mission-"]').count(),32);
    await by(p,'journal-dashboard-tab').click();await wait(by(p,'exploration-dashboard'));
    await p.setViewportSize({width:1920,height:1080});
    const classroom=await checkLayout(p,'classroom');
    await by(p,'journal-back').click();await by(p,'journal-dialog').waitFor({state:'hidden'});
    const select=by(p,'exploration-screen').getByRole('combobox',{name:'천체 선택'});
    if(!await select.isVisible())await by(p,'exploration-target-toggle').click();
    await select.selectOption('moon');
    await by(p,'recommend-observation').click();await wait(by(p,'moon-phases-panel'));
    await by(p,'moon-phases-record').click();
    await poll(async()=>await storeCount(p,'observations')===1,'moon observation not saved');
    await by(p,'moon-phases-step-full').click();await by(p,'moon-phases-record').click();
    await poll(async()=>await storeCount(p,'observations')===2,'second moon observation not saved');
    await by(p,'moon-phases-mission').click();await wait(by(p,'journal-dialog'));
    await by(p,'mission-answer-1').check();await p.locator('.journal-mission textarea').fill('달의 밝은 절반 중 보이는 넓이가 바뀌어요.');
    await by(p,'mission-submit').click();await poll(async()=>await storeCount(p,'conclusions')===1,'conclusion not saved');
    await by(p,'journal-dashboard-tab').click();await wait(by(p,'exploration-dashboard'));
    assert.equal(await by(p,'dashboard-score').textContent(),'9'); // 1+3+5
    await shot(p,'classroom-real-records');
    await by(p,'dashboard-map-mars').click();await by(p,'journal-dialog').waitFor({state:'hidden'});
    await by(p,'exploration-screen').waitFor({state:'hidden'});
    await poll(async()=>await p.evaluate(()=>JSON.stringify(window.__dbgState?.()??{}).includes('mars')),'native destination not observed',30000);
    return {desktop,classroom,realRecords:2,realConclusion:1,realScore:9,nativeNavigation:'mars'};
  });
  await fresh(390,844,async p=>{
    await start(p);await openDashboard(p);
    const layout=await checkLayout(p,'mobile');
    await by(p,'dashboard-demo-toggle').click();assert.equal(await by(p,'dashboard-score').textContent(),'12');
    await by(p,'dashboard-map-phobos').click();await wait(by(p,'dashboard-body-detail'));
    assert.match(await by(p,'dashboard-body-detail').textContent(),/포보스 탐사 현황/);
    await shot(p,'mobile-phobos');
    await by(p,'dashboard-demo-toggle').click();
    assert.equal(await by(p,'dashboard-score').textContent(),'0');
    await p.getByRole('button',{name:/관측 기록/}).click();await wait(p.locator('.journal-empty'));
    await by(p,'journal-back').click();await by(p,'journal-dialog').waitFor({state:'hidden'});
    return {layout,demoIsolation:true,journalBack:true};
  });
}finally{
  await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
  await browser.close();
}
if(report.cases.some(c=>c.status!=='passed'))process.exitCode=1;
