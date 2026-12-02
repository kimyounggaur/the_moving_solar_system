// Browser acceptance checks for Titan's guided observation lesson. Playwright and
// pngjs are external QA tools, not application dependencies.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { PNG } = require(process.env.PNGJS_MODULE || 'pngjs');
const address = process.env.QA_URL || 'http://127.0.0.1:4197';
const output = process.env.QA_OUTPUT_DIR || '/tmp/titan-rain-qa';
let captureDirectory=output;
const sections = (process.env.QA_SECTIONS || 'native,webgl,fallback,text,mobile,mobile-webgl,keyboard,storage,context-loss,renderer-fallback,asset-fallback,lifecycle,playback,mobile-playback,no-evidence,concurrent,idle').split(',');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'],
});
await mkdir(output, { recursive: true });
const report = {
  date:new Date().toISOString(), url:address, browser:browser.version(), results:{}, failures:{},
  limitations:['Software WebGL via SwiftShader. Mobile screen and touch are emulated; physical device GPU and screen reader remain unmeasured.'],
};
const flight = page => page.getByTestId('exploration-screen');
const target = page => flight(page).getByRole('combobox',{name:'천체 선택'});
const toolPanel = page => page.getByTestId('instrument-panel');
const journal = page => page.getByTestId('journal-dialog');
const panel = page => page.getByTestId('titan-rain-panel');
const id = (page,name) => page.getByTestId('titan-'+name);
const canvas = page => panel(page).locator('canvas:visible');
const enterButton = page => page.getByTestId('titan-rain-enter');
const sceneSelectors = ['junction','mouth','lake','upland'];
const screenshot = (page,name) => page.screenshot({path:captureDirectory+'/'+name+'.png',animations:'disabled',timeout:30000});
const visible = loc => loc.waitFor({state:'visible',timeout:30000});
const hidden = loc => loc.waitFor({state:'hidden',timeout:30000});
async function eventually(check, description, timeout=20000) {
  const deadline=Date.now()+timeout;
  do {
    const value=await check();
    if(value) return value;
    await new Promise(resolve=>setTimeout(resolve,100));
  } while(Date.now()<deadline);
  assert.fail(description);
}
const hasAttr=(loc,name,value,timeout)=>eventually(async()=>{
  const actual=await loc.getAttribute(name);
  return actual!==null&&(typeof value==='number'?Number(actual)===value:actual===String(value));
},'Missing attribute '+name+'='+value,timeout);
const enabled=loc=>eventually(()=>loc.isEnabled(),'Control must be enabled: '+loc);
const textIncludes=(loc,value)=>eventually(async()=>(await loc.textContent())?.includes(value),'Missing text '+value);
async function rows(page, store='observations') {
  return page.evaluate(store=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('solar-exploration',2);
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      if(!db.objectStoreNames.contains(store)){db.close();resolve([]);return}
      const read=db.transaction(store,'readonly').objectStore(store).getAll();
      read.onerror=()=>{db.close();reject(read.error)};
      read.onsuccess=()=>{db.close();resolve(read.result.map(({photo,...record})=>({...record,photoSize:photo?.size??0})))};
    };
  }),store);
}
const titanRows=async page=>(await rows(page)).filter(r=>r.measurement?.titanRain);
async function newContext({width=1280,height=800,mobile=false,flightFallback=false,lessonFallback=false,textOnly=false,blocked=false,normal=false}={}) {
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,reducedMotion:normal?'no-preference':'reduce'});
  const page=await context.newPage();
  page.setDefaultTimeout(30000);
  const errors=[], failedResponses=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',r=>{if(r.status()>=400&&new URL(r.url()).origin===new URL(address).origin)failedResponses.push([r.status(),r.url()])});
  await context.addInitScript(({flightFallback,lessonFallback,textOnly,blocked})=>{
    const original=HTMLCanvasElement.prototype.getContext;
    const contexts=new Map();
    const resources=new WeakMap();
    const isFlightCanvas=canvas=>canvas.classList.contains('exploration-canvas');
    // The lesson initializes after the root is mounted; Three's detached canvas
    // is also detected during the lesson only, independent of CSS class.
    const inLesson=()=>Boolean(document.querySelector('[data-testid="titan-rain-panel"]'));
    HTMLCanvasElement.prototype.getContext=function(kind,...args) {
      const lesson=!isFlightCanvas(this)&&inLesson();
      if(flightFallback&&isFlightCanvas(this)&&/webgl/i.test(kind))return null;
      if(lesson&&(lessonFallback||textOnly)&&/webgl/i.test(kind))return null;
      if(lesson&&textOnly&&kind==='2d')return null;
      const context=original.call(this,kind,...args);
      if(context&&/webgl/i.test(kind)&&!contexts.has(this)){
        contexts.set(this,{context,lesson});
      }
      return context;
    };
    for(const type of ['Buffer','Texture','Program','VertexArray','Framebuffer','Renderbuffer']){
      const proto=window.WebGL2RenderingContext?.prototype;
      const create=proto?.['create'+type], remove=proto?.['delete'+type];
      if(!create||!remove)continue;
      proto['create'+type]=function(...args){
        const object=create.apply(this,args);
        const current=resources.get(this)??{};
        if(object)(current[type]??=new Set()).add(object);
        resources.set(this,current);return object;
      };
      proto['delete'+type]=function(object){resources.get(this)?.[type]?.delete(object);return remove.call(this,object)};
    }
    window.__titanQAGL=()=>[...contexts].map(([canvas,{context,lesson}])=>({
      className:canvas.className,lesson,connected:canvas.isConnected,lost:context.isContextLost(),
      resources:Object.fromEntries(Object.entries(resources.get(context)??{}).map(([name,set])=>[name,set.size]))
    }));
    window.__titanQALose=()=>{
      const entry=[...contexts].find(([canvas,{context,lesson}])=>lesson&&canvas.isConnected&&!context.isContextLost());
      const extension=entry?.[1].context.getExtension('WEBGL_lose_context');
      if(!extension)return false;
      extension.loseContext();return true;
    };
    if(blocked&&!sessionStorage.getItem('titan-qa-storage-restored')){
      const descriptor=Object.getOwnPropertyDescriptor(IDBFactory.prototype,'open');
      Object.defineProperty(IDBFactory.prototype,'open',{configurable:true,value(){throw new DOMException('Blocked in QA','SecurityError')}});
      window.__titanQARestoreIDB=()=>{
        Object.defineProperty(IDBFactory.prototype,'open',descriptor);
        sessionStorage.setItem('titan-qa-storage-restored','true');
      };
    }
  },{flightFallback,lessonFallback,textOnly,blocked});
  return {context,page,errors,failedResponses};
}
async function start(page,fallback=false,direct=true) {
  const response=await page.goto(address.replace(/\/$/,'')+'/',{waitUntil:'domcontentloaded',timeout:60000});
  assert.equal(response.status(),200);
  const button=page.locator(direct?'#intro-exploration':'#introGo');
  await page.locator(direct?'#intro-exploration.show':'#introGo.show').waitFor({timeout:60000});
  await button.click();
  await hidden(page.locator('#intro'));
  if(!direct)await page.locator('#exploration-open').click();
  await visible(flight(page));
  await hasAttr(flight(page),'data-ready','true',30000);
  await hasAttr(flight(page),'data-static',String(fallback),30000);
}
async function chooseTool(page,tool) {
  const tools=page.locator('.instrument-layer');
  if(!await tools.isVisible())await page.getByTestId('open-instruments').click();
  const button=page.getByTestId('instrument-tool-'+tool);
  if(!await button.isVisible())await tools.locator('.inst-mobile-tool-toggle').click();
  await button.click();
  await hasAttr(button,'aria-pressed','true');
}
async function enter(page,mode,discover=false) {
  if(discover){
    await target(page).selectOption('earth');await chooseTool(page,'optical');
    assert.equal(await enterButton(page).count(),0);
  }
  const bodies=await target(page).locator('option').evaluateAll(nodes=>nodes.map(node=>node.value));
  assert.equal(bodies.length,14);
  assert.equal(bodies.filter(body=>body==='titan').length,1);
  await target(page).selectOption('titan');
  await chooseTool(page,'optical');
  await visible(enterButton(page));
  const snapshot=await flightState(page);
  await enterButton(page).click();
  await visible(panel(page));
  await hasAttr(panel(page),'data-render-mode',mode);
  assert.notEqual(await flight(page).locator('.exploration-flight-content').getAttribute('inert'),null);
  return snapshot;
}
async function flightState(page) {
  return {
    body:await target(page).inputValue(),
    mode:await page.locator('[data-testid^="camera-"][aria-pressed=true]').getAttribute('data-testid'),
    tool:await page.locator('[data-testid^="instrument-tool-"][aria-pressed=true]').getAttribute('data-testid')
  };
}
async function exit(page,snapshot) {
  await id(page,'exit').click();
  await hidden(panel(page));
  assert.deepEqual(await flightState(page),snapshot);
  await eventually(()=>page.evaluate(()=>document.activeElement?.getAttribute('data-testid')==='titan-rain-enter'),'Entry focus restore');
}
async function state(page) {
  const loc=panel(page);
  return {
    view:await loc.getAttribute('data-view'),
    mode:await loc.getAttribute('data-render-mode'),
    descent:Number(await loc.getAttribute('data-descent-time')),
    event:Number(await loc.getAttribute('data-event-time')),
    channel:await loc.getAttribute('data-channel'),
    comparisonId:await loc.getAttribute('data-comparison-id'),
    playing:await loc.getAttribute('data-playing'),
  };
}
async function descent(page,stage,time){
  await id(page,'descent-'+stage).click();
  await hasAttr(panel(page),'data-descent-time',time);
}
async function rain(page,stage,time){
  await id(page,'rain-'+stage).click();
  await hasAttr(panel(page),'data-event-time',time);
}
async function channel(page,name){
  await id(page,'channel-'+name).click();
  await hasAttr(panel(page),'data-channel',name);
}
async function basin(page){
  await id(page,'basin').click();
  await hasAttr(panel(page),'data-view','basin');
  await hasAttr(panel(page),'data-event-time',12);
}
async function captureCanvas(page,name){
  await page.waitForTimeout(250);
  const bytes=await canvas(page).screenshot({path:captureDirectory+'/'+name+'.png',animations:'disabled',timeout:30000});
  return PNG.sync.read(bytes);
}
function sameImage(a,b){
  return a.width===b.width&&a.height===b.height&&a.data.equals(b.data);
}
async function markerPositions(page) {
  const base=await canvas(page).boundingBox();
  const positions={};
  for(const point of sceneSelectors){
    const location=await eventually(()=>id(page,'scene').getAttribute('data-point-'+point.toLowerCase()),'No projected location for '+point);
    positions[point]=location.split(',').map(Number);
    assert.ok(positions[point][0]>=0&&positions[point][0]<=base.width&&positions[point][1]>=0&&positions[point][1]<=base.height,'Marker outside view: '+point);
  }
  return positions;
}
function sameMarkers(a,b){
  for(const point of sceneSelectors)for(let i=0;i<2;i++)assert.ok(Math.abs(a[point][i]-b[point][i])<=1,point+' marker shifted >1 CSS pixel');
}
function radarPixels(image,positions,box) {
  const signals={};
  for(const point of ['lake','upland']){
    const x=Math.round(positions[point][0]*image.width/box.width),y=Math.round(positions[point][1]*image.height/box.height);
    const light=[];
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
      const offset=((y+dy)*image.width+x+dx)*4;
      light.push((image.data[offset]+image.data[offset+1]+image.data[offset+2])/3);
    }
    light.sort((a,b)=>a-b);
    signals[point]={xy:[x,y],medianGray:light[12]};
  }
  assert.ok(signals.upland.medianGray>signals.lake.medianGray,'Radar image lake must appear darker than upland');
  return signals;
}
async function trace(page) {
  await channel(page,'optical');
  // Pick an incorrect point first. Correct trace later remains possible.
  await id(page,'point-mouth').click();
  assert.equal(await id(page,'save-optical').isEnabled(),false);
  for(const point of ['headWest','junction','mouth','lake'])await id(page,'point-'+point).click();
  await enabled(id(page,'save-optical'));
}
async function sampleRadar(page){
  await channel(page,'radar');
  await id(page,'point-upland').click();
  assert.equal(await id(page,'save-radar').isEnabled(),false);
  await id(page,'point-lake').click();
  await enabled(id(page,'save-radar'));
}
async function save(page,name,total){
  await enabled(id(page,'save-'+name));
  await id(page,'save-'+name).evaluate(button=>{button.click();button.click()});
  await eventually(async()=>(await titanRows(page)).length===total,'Expected '+total+' durable Titan records');
  await hasAttr(id(page,'record-'+name),'data-state','saved');
  assert.equal((await titanRows(page)).length,total);
}
function verifyPair(records,mode) {
  assert.equal(records.length,2);
  assert.notEqual(records[0].id,records[1].id);
  const a=records.find(r=>r.instrument==='optical'),b=records.find(r=>r.instrument==='radar');
  assert.ok(a&&b);
  const ma=a.measurement.titanRain,mb=b.measurement.titanRain;
  for(const r of [a,b]){
    assert.equal(r.bodyId,'titan');assert.equal(r.featureId,'watershed');
    assert.equal(r.measurement.kind,'education_model');assert.equal(r.measurement.scenario,'titan-watershed-v1');
    assert.equal(r.measurement.quality,'valid');
    const m=r.measurement.titanRain;
    assert.equal(m.modelVersion,'titan-rain-v1');assert.equal(m.terrainId,'titan-basin-v1');
    assert.equal(m.cameraPreset,'basin-oblique-v1');assert.equal(m.eventTimeSec,12);
    assert.equal(r.id,'titan:'+m.comparisonId+':'+m.channel);
    if(mode)assert.equal(m.renderMode,mode);
  }
  assert.equal(ma.comparisonId,mb.comparisonId);
  assert.deepEqual(ma.tracedPath,['headWest','junction','mouth','lake']);
  const {lake,upland}=mb.samples;
  assert.ok(lake>=0&&upland<=1&&upland-lake>=.30);
  assert.equal(mb.scale,'relative-return-0-1');
  assert.deepEqual(b.measurement.values,[lake,upland]);
  assert.deepEqual(b.measurement.range,[0,1]);
  assert.equal(b.measurement.unit,'상대 반사 신호');
  assert.ok(b.sourcesAtCapture.some(s=>s.id==='titan-ontario-vims'&&s.kind==='public_observation'));
  return {comparisonId:ma.comparisonId,ids:[a.id,b.id],values:mb.samples,renderModes:[ma.renderMode,mb.renderMode]};
}
async function earth(page,link=true){
  await id(page,'earth').click();await hasAttr(panel(page),'data-view','earth');
  for(const step of ['evaporation','cloud','rain','lake']){
    await id(page,'cycle-'+step).click();
    const text=await panel(page).textContent();
    assert.ok(text.includes('지구')&&text.includes('타이탄'));
    if(step==='rain')assert.ok(text.includes('H₂O')&&text.includes('CH₄'));
    if(step==='lake')assert.ok(text.includes('C₂H₆'));
  }
  await id(page,'composition').click();
  await textIncludes(panel(page),'온타리오');
  if(link){
    await id(page,'link').click();
    await eventually(async()=>(await titanRows(page)).find(r=>r.instrument==='radar')?.evidenceIds.includes('titan-ontario-vims'),'VIMS evidence link missing');
  }
  await screenshot(page,'earth-composition');
}
async function mission(page,{linked=true}={}) {
  await id(page,'journal').click();
  await visible(journal(page));
  await visible(journal(page).getByTestId('mission-submit'));
  if(!linked){
    assert.equal(await journal(page).getByTestId('mission-submit').isEnabled(),false);
    assert.notEqual(await journal(page).locator('.journal-verdict').textContent(),'두 기록을 근거로 사용할 수 있어요.');
    return;
  }
  await textIncludes(journal(page).locator('.journal-verdict'),'두 기록을 근거로 사용할 수 있어요.');
  assert.equal(await journal(page).locator('[data-testid^="mission-pick-"]:checked').count(),2);
  assert.equal(await journal(page).getByTestId('mission-submit').isEnabled(),false);
  await journal(page).getByTestId('mission-answer-0').check();
  const explanation=journal(page).getByRole('textbox',{name:'관측한 근거로 설명하기'});
  await explanation.fill('   ');
  assert.equal(await journal(page).getByTestId('mission-submit').isEnabled(),false);
  await explanation.fill('강과 호수의 모양은 유역에서 확인하고, 에테인 성분은 카시니 분광 자료에서 찾았어요.');
  await journal(page).getByTestId('mission-submit').click();
  await eventually(async()=> (await rows(page,'conclusions')).some(r=>r.id==='titan-cycle'&&r.completed===false),'Incorrect answer must not complete');
  await journal(page).getByTestId('mission-answer-1').check();
  await journal(page).getByTestId('mission-submit').click();
  await eventually(async()=> (await rows(page,'conclusions')).some(r=>r.id==='titan-cycle'&&r.completed),'Correct conclusion not persisted');
  await screenshot(page,'mission-completed');
}
async function idle({page}){
  await start(page,true);await enter(page,'2d');await descent(page,'shore',24);
  const initial=await state(page);
  await page.waitForTimeout(60000);
  assert.deepEqual(await state(page),initial,'Rain began without user input');
  await rain(page,'after',16);const end=await state(page);
  await page.waitForTimeout(60000);
  assert.deepEqual(await state(page),end,'Storm restarted without user input');
  return {dryIdleSeconds:60,postRainIdleSeconds:60,nonLooping:true};
}
async function native({page}){
  await page.goto(address.replace(/\/$/,'')+'/',{waitUntil:'domcontentloaded',timeout:60000});
  await page.locator('#introGo.show').waitFor({timeout:60000});await page.locator('#introGo').click();await hidden(page.locator('#intro'));
  const moons=page.locator('[aria-controls="moons-saturn"]');
  assert.equal(await page.locator('#planet-list button[data-id="titan"]').count(),1);
  if(await moons.getAttribute('aria-expanded')!=='true')await moons.click();
  await page.locator('#planet-list button[data-id="titan"]').click();
  await hasAttr(page.locator('#planet-list button[data-id="titan"]'),'aria-pressed','true');
  await screenshot(page,'native-titan');
  await page.locator('#exploration-open').click();
  await visible(flight(page));await hasAttr(flight(page),'data-ready','true');
  const entry=await enter(page,'webgl');await exit(page,entry);
  return {nativeTitanCount:1,explorationTitanCount:1,sameTargetReturned:true};
}
async function functional({page},mode='webgl',fallback=false){
  await start(page,fallback);
  await page.getByTestId('camera-2').click();
  const entry=await enter(page,mode,true);
  await screenshot(page,'orbit');
  for(const [stage,time] of [['haze',8],['junction',16],['shore',24]]){
    await descent(page,stage,time);await screenshot(page,'descent-'+time);
  }
  assert.equal((await state(page)).event,0);
  await rain(page,'before',0);await screenshot(page,'rain-0');
  await rain(page,'peak',5);await screenshot(page,'rain-5');
  const first=mode==='text'?null:await captureCanvas(page,'peak-canvas');
  await rain(page,'arrival',12);await screenshot(page,'rain-12');
  await rain(page,'after',16);await screenshot(page,'rain-16');
  await rain(page,'peak',5);
  if(first)assert.ok(sameImage(first,await captureCanvas(page,'peak-repeat')),'5-second image differs after seek');
  await basin(page);
  await trace(page);await save(page,'optical',1);
  await screenshot(page,'basin-optical');
  let positions=null, pixelSamples=null;
  if(mode!=='text')positions=await markerPositions(page);
  await sampleRadar(page);
  if(positions){
    sameMarkers(positions,await markerPositions(page));
    const box=await canvas(page).boundingBox();
    await panel(page).locator('[data-testid^="titan-marker-"]').evaluateAll(nodes=>nodes.forEach(node=>node.style.visibility='hidden'));
    pixelSamples=radarPixels(await captureCanvas(page,'radar-unobstructed'),positions,box);
    await panel(page).locator('[data-testid^="titan-marker-"]').evaluateAll(nodes=>nodes.forEach(node=>node.style.removeProperty('visibility')));
    const toggles=mode==='webgl'?20:3;
    for(let i=0;i<toggles;i++){
      await channel(page,'optical');sameMarkers(positions,await markerPositions(page));
      await channel(page,'radar');sameMarkers(positions,await markerPositions(page));
    }
    assert.ok(await id(page,'save-radar').isEnabled(),'Radar selection did not survive channel changes');
  }
  await save(page,'radar',2);await screenshot(page,'basin-radar');
  const pair=verifyPair(await titanRows(page),mode);
  await earth(page);
  await mission(page);
  await start(page,fallback);
  assert.deepEqual((await titanRows(page)).map(r=>r.id).sort(),pair.ids.sort());
  assert.ok((await rows(page,'conclusions')).some(r=>r.id==='titan-cycle'&&r.completed));
  await flight(page).getByRole('button',{name:'관측일지 · 미션',exact:true}).click();
  await visible(journal(page));await journal(page).getByTestId('journal-record-'+pair.ids.find(id=>id.endsWith(':radar'))).click();
  await visible(journal(page).getByTestId('journal-titan-radar'));
  await visible(journal(page).getByTestId('journal-titan-source-linked'));
  await screenshot(page,'stored-radar-detail');
  await start(page,fallback);
  await page.getByTestId('camera-4').click();
  const returnEntry=await enter(page,mode);
  await exit(page,returnEntry);
  return {entry,mode,pair,positions,pixelSamples,seekPixelsIdentical:Boolean(first),persistent:true,returnStateRestored:true};
}
async function storage({page}) {
  await start(page,true);await enter(page,'2d');
  await basin(page);await trace(page);
  await id(page,'save-optical').click();
  await textIncludes(panel(page),'이번 수업 동안만 보관');
  await screenshot(page,'storage-pending');
  const comparisonId=(await state(page)).comparisonId;
  await page.evaluate(()=>window.__titanQARestoreIDB());
  await id(page,'retry-optical').click();
  await eventually(async()=>(await titanRows(page)).length===1,'Optical retry not persisted');
  const [a]=await titanRows(page);
  assert.equal(a.id,'titan:'+comparisonId+':optical');
  await id(page,'exit').click();await hidden(panel(page));
  await enter(page,'2d');
  await id(page,'resume').click();await hasAttr(panel(page),'data-comparison-id',comparisonId);
  await hasAttr(panel(page),'data-view','basin');
  await sampleRadar(page);await save(page,'radar',2);
  const pair=verifyPair(await titanRows(page),'2d');
  assert.equal(pair.comparisonId,comparisonId);
  await start(page,true);
  assert.equal((await titanRows(page)).length,2);
  return {sameIdRetry:true,partialResume:true,pair};
}
async function contextLoss({page}){
  await start(page);await enter(page,'webgl');await basin(page);await trace(page);await save(page,'optical',1);
  const before=await state(page);
  assert.ok(await page.evaluate(()=>window.__titanQALose()));
  await hasAttr(panel(page),'data-render-mode','2d');
  const after=await state(page);
  assert.equal(before.comparisonId,after.comparisonId);
  assert.equal(before.event,after.event);
  await sampleRadar(page);await save(page,'radar',2);
  const pair=verifyPair(await titanRows(page));
  assert.deepEqual(pair.renderModes,['webgl','2d']);
  await earth(page);await mission(page);
  return {before,after,pair,mixedRenderMissionCompleted:true};
}
async function keyboard({page}){
  await start(page,true);await enter(page,'2d');
  const perform=async name=>{
    for(let i=0;i<160;i++){
      if(await page.evaluate(name=>document.activeElement?.getAttribute('data-testid')===name,'titan-'+name)){
        await page.keyboard.press('Enter');return;
      }
      assert.ok(await panel(page).evaluate(node=>node.contains(document.activeElement)),'Focus escaped the lesson');
      await page.keyboard.press('Tab');
    }
    assert.fail('Keyboard could not reach '+name);
  };
  const focusTrail=[];
  for(let i=0;i<24;i++){
    await page.keyboard.press('Tab');
    focusTrail.push(await page.evaluate(()=>document.activeElement?.getAttribute('data-testid')||document.activeElement?.textContent?.trim().slice(0,40)));
    assert.ok(await panel(page).evaluate(node=>node.contains(document.activeElement)),'Focus escaped the lesson');
  }
  await perform('descent-shore');await perform('rain-arrival');await perform('basin');
  for(const point of ['headWest','junction','mouth','lake'])await perform('point-'+point);
  await perform('save-optical');
  await eventually(async()=>(await titanRows(page)).length===1,'Keyboard optical save');
  await hasAttr(id(page,'record-optical'),'data-state','saved');
  await perform('channel-radar');await perform('point-upland');await perform('point-lake');await perform('save-radar');
  await eventually(async()=>(await titanRows(page)).length===2,'Keyboard radar save');
  await hasAttr(id(page,'record-radar'),'data-state','saved');
  await perform('earth');await perform('cycle-rain');await perform('composition');await perform('link');
  await eventually(async()=>(await titanRows(page)).find(r=>r.instrument==='radar')?.evidenceIds.includes('titan-ontario-vims'),'Keyboard VIMS link');
  await page.keyboard.press('Escape');
  assert.equal(await panel(page).isVisible(),true,'Escape closed the full lesson with card open');
  await page.keyboard.press('Escape');
  if(await panel(page).isVisible()&&(await state(page)).view!=='descent')await page.keyboard.press('Escape');
  if(await panel(page).isVisible())await perform('exit');
  await hidden(panel(page));
  await eventually(()=>page.evaluate(()=>document.activeElement?.getAttribute('data-testid')==='titan-rain-enter'),'Entry focus restore');
  return {focusTrail,keyboardRecords:verifyPair(await titanRows(page),'2d'),focusRestored:true};
}
async function mobile(_test,real=false){
  const results=[];
  for(const [width,height] of [[320,568],[390,844],[844,390]]){
    const test=await newContext({width,height,mobile:true,flightFallback:!real});
    const {page}=test;
    try{
      await start(page,!real);await enter(page,real?'webgl':'2d');
      await descent(page,'shore',24);await rain(page,'arrival',12);await basin(page);
      const positions=await markerPositions(page);
      await screenshot(page,'mobile-'+width+'x'+height);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal page overflow');
      await trace(page);await save(page,'optical',1);
      if(width===390){
        const before=await state(page);
        await page.setViewportSize({width:844,height:390});await page.waitForTimeout(200);
        await markerPositions(page);assert.deepEqual(await state(page),before);
        await page.setViewportSize({width,height});await page.waitForTimeout(200);
        await markerPositions(page);assert.deepEqual(await state(page),before);
      }
      await sampleRadar(page);await save(page,'radar',2);
      await earth(page);await mission(page);
      assert.deepEqual(test.errors,[]);assert.deepEqual(test.failedResponses,[]);
      results.push({width,height,mode:real?'webgl':'2d',positions,pair:verifyPair(await titanRows(page),real?'webgl':'2d'),rotation:width===390,noHorizontalOverflow:true});
    }finally{await test.context.close()}
  }
  return results;
}
async function playback({page}) {
  await start(page);await enter(page,'webgl');await descent(page,'shore',24);
  await id(page,'rain-start').click();await eventually(async()=>(await state(page)).event>.3,'Rain did not start');
  const hiddenClock=await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
    document.dispatchEvent(new Event('visibilitychange'));
    return Number(document.querySelector('[data-testid="titan-rain-panel"]').dataset.eventTime);
  });
  await page.waitForTimeout(600);
  await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
  await page.waitForTimeout(300);
  assert.ok(Math.abs((await state(page)).event-hiddenClock)<.2,'Rain advanced while hidden');
  const trials=[];
  for(let i=0;i<3;i++){
    await rain(page,'before',0);await id(page,'rain-start').click();
    const stats=await page.evaluate(()=>new Promise(resolve=>{
      const samples=[];let previous;
      const frame=t=>{
        const p=document.querySelector('[data-testid="titan-rain-panel"]');
        if(!p){resolve({samples,expired:true});return}
        if(previous!==undefined)samples.push(t-previous);
        previous=t;
        if(Number(p.dataset.eventTime)>=16||samples.length>1800){resolve({samples});return}
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }));
    await hasAttr(panel(page),'data-event-time',16);
    await page.waitForTimeout(500);
    assert.equal((await state(page)).event,16);
    const sorted=stats.samples.sort((a,b)=>a-b);
    trials.push({frames:sorted.length,p50:sorted[Math.floor(sorted.length*.5)],p95:sorted[Math.floor(sorted.length*.95)]});
  }
  return {trials,renderer:'SwiftShader software WebGL',physicalTargetMeasured:false,visibilityPause:true,nonLooping:true};
}
async function lifecycle({page}){
  await start(page);
  for(let i=0;i<2;i++){const before=await enter(page,'webgl');await exit(page,before)}
  await page.waitForTimeout(500);
  const all=()=>page.evaluate(()=>window.__titanQAGL());
  const before=(await all()).filter(c=>c.connected&&!c.lost);
  for(let i=0;i<20;i++){
    const snapshot=await enter(page,'webgl');await descent(page,'shore',24);
    await basin(page);
    assert.equal(await canvas(page).count(),1);
    await exit(page,snapshot);
  }
  await page.waitForTimeout(500);
  const contexts=await all(), after=contexts.filter(c=>c.connected&&!c.lost), lessons=contexts.filter(c=>c.lesson);
  assert.deepEqual(after,before,'Flight resource counts changed');
  assert.ok(lessons.length>=22&&lessons.every(c=>c.lost&&!c.connected),'Lesson contexts leaked');
  return {cycles:20,before,after,lessonContexts:lessons.length,allLessonContextsLost:true};
}
async function assetFallback({page}){
  await start(page,true);
  let aborted=0;
  await page.route('**/*titan*.webp',route=>{aborted++;return route.abort('failed')});
  await target(page).selectOption('titan');
  await visible(page.getByRole('img',{name:'타이탄 원반 · 간소화 모형'}));
  await enter(page,'2d');
  await basin(page);await trace(page);await save(page,'optical',1);
  assert.ok(aborted>0);
  await screenshot(page,'asset-fallback');
  return {aborted,recordCount:(await titanRows(page)).length};
}
async function concurrent({page,context}){
  await start(page,true);await enter(page,'2d');await basin(page);await trace(page);await save(page,'optical',1);
  const original=(await titanRows(page))[0];
  const comparisonId=original.measurement.titanRain.comparisonId;
  const other=await context.newPage();
  try{
    await start(other,true);await enter(other,'2d');
    await id(other,'resume').click();
    await hasAttr(panel(other),'data-comparison-id',comparisonId);
    await sampleRadar(page);await sampleRadar(other);
    await Promise.all([id(page,'save-radar').click(),id(other,'save-radar').click()]);
    await eventually(async()=>(await titanRows(page)).length===2,'Concurrent radar save did not persist two channels');
    const pair=verifyPair(await titanRows(page),'2d');
    assert.equal(pair.comparisonId,comparisonId);
    assert.deepEqual((await titanRows(other)).map(r=>r.id).sort(),pair.ids.sort());
    return {pair,oneRecordPerChannel:true,originalUnchanged:(await titanRows(page)).some(r=>r.id===original.id&&r.createdAt===original.createdAt)};
  }finally{await other.close()}
}
async function noEvidence({page}){
  await start(page,true);await enter(page,'2d');await basin(page);
  await trace(page);await save(page,'optical',1);await sampleRadar(page);await save(page,'radar',2);
  await mission(page,{linked:false});
  await page.getByTestId('titan-mission-source').click();
  await visible(page.getByTestId('journal-titan-radar'));
  await page.getByTestId('journal-titan-source-link').click();
  await visible(page.getByTestId('journal-titan-source-linked'));
  await journal(page).getByRole('button',{name:'일지로',exact:true}).click();
  await textIncludes(journal(page).locator('.journal-verdict'),'두 기록을 근거로 사용할 수 있어요.');
  return {unlinkedVIMSDenied:true,sourceLinkFromJournal:true};
}
const checks={
  native,idle,webgl:test=>functional(test,'webgl',false),
  fallback:test=>functional(test,'2d',true),
  text:test=>functional(test,'text',false),
  mobile,'mobile-webgl':test=>mobile(test,true),keyboard,storage,'context-loss':contextLoss,
  'renderer-fallback':test=>functional(test,'2d',false),
  'asset-fallback':assetFallback,lifecycle,playback,'mobile-playback':playback,'no-evidence':noEvidence,concurrent,
  production:test=>functional(test,'webgl',false)
};
for(const section of sections){
  let test;
  try{
    assert.ok(checks[section],'Unknown QA section: '+section);
    const start=Date.now();
    captureDirectory=output+'/'+section;
    await mkdir(captureDirectory,{recursive:true});
    const mobilePerf=section==='mobile-playback';
    test=await newContext({
      flightFallback:['fallback','keyboard','storage','no-evidence','asset-fallback','concurrent','idle'].includes(section),
      lessonFallback:section==='renderer-fallback',textOnly:section==='text',blocked:section==='storage',
      normal:section.endsWith('playback'),mobile:mobilePerf,width:mobilePerf?390:1280,height:mobilePerf?844:800
    });
    const outcome=await checks[section](test);
    assert.deepEqual(test.errors,[],'Page errors');
    assert.deepEqual(test.failedResponses,[],'HTTP errors');
    report.results[section]={durationMs:Date.now()-start,outcome};
    console.log('PASS',section,Date.now()-start);
  }catch(error){
    report.failures[section]=String(error.stack||error);
    if(test){
      await screenshot(test.page,'failed-'+section).catch(()=>{});
      report.failures[section]+='\nPage errors: '+JSON.stringify(test.errors)+'\nHTTP errors: '+JSON.stringify(test.failedResponses);
      report.failures[section]+='\nState: '+JSON.stringify(await state(test.page).catch(()=>null));
    }
    console.error('FAIL',section,error.message);
  }finally{
    await test?.context.close();
    await writeFile(output+'/report.json',JSON.stringify(report,null,2));
  }
}
await browser.close();
if(Object.keys(report.failures).length)process.exitCode=1;
