// Browser acceptance checks for the Jupiter magnetometer and Io footprint lesson.
// Playwright and pngjs are external QA dependencies. Use QA_URL for a Vite preview
// server (or production alias) and QA_SECTIONS to rerun an isolated check.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { PNG } = require(process.env.PNGJS_MODULE || 'pngjs');
const url = (process.env.QA_URL || 'http://127.0.0.1:4197').replace(/\/$/, '');
const output = process.env.QA_OUTPUT_DIR || '/tmp/jupiter-magnetic-qa';
const sections = (process.env.QA_SECTIONS || 'webgl,2d,text,pointer,storage,context-loss,mobile,keyboard,lifecycle,photo-failure,playback,regression').split(',');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2'],
});
const report = { date:new Date().toISOString(),url,browser:browser.version(),results:{},failures:{},
  limitations:['Chromium software rendering (SwiftShader); mobile viewport and touch emulated. Physical GPU, screen reader, OS scaling and student comprehension need independent verification.'] };
let directory = output;
await mkdir(output,{recursive:true});

const flight=page=>page.getByTestId('exploration-screen');
const target=page=>flight(page).getByRole('combobox',{name:'천체 선택'});
const panel=page=>page.getByTestId('jupiter-magnetic-panel');
const id=(page,name)=>page.getByTestId('jupiter-'+name);
const entryButton=page=>id(page,'magnetic-enter');
const scene=page=>id(page,'scene');
const journal=page=>page.getByTestId('journal-dialog');
const census=page=>page.evaluate(()=>window.__jupiterQAGL());
const visual=page=>scene(page).locator('canvas:visible').first();
const exp={A:{uv:[.5878791580112471,.28584669950812286],lonLat:[25.930585803244913,57.315514382061174],io:35},
  B:{uv:[-.012220668398244929,.4381733694806194],lonLat:[91.59756686806243,68.08281231213165],io:115}};
const visible=loc=>loc.waitFor({state:'visible',timeout:30000});
const hidden=loc=>loc.waitFor({state:'hidden',timeout:30000});
const snapshot=(page,name)=>page.screenshot({path:directory+'/'+name+'.png',animations:'disabled',timeout:30000});

async function eventually(check,description,timeout=18000) {
  const deadline=Date.now()+timeout;
  do {
    const result=await check();
    if(result)return result;
    await new Promise(resolve=>setTimeout(resolve,100));
  } while(Date.now()<deadline);
  assert.fail(description);
}
const attr=(loc,key,value)=>eventually(async()=>{const actual=await loc.getAttribute(key);return actual!==null&&(typeof value==='number'?Number(actual)===value:actual===String(value));}, 'Missing '+key+'='+value);
const enabled=loc=>eventually(()=>loc.isEnabled(), 'Control disabled: '+loc);
const near=(a,b,tol=.0001)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,`${a} differs from ${b} by more than ${tol}`);
const textIncludes=(loc,txt)=>eventually(async()=>(await loc.textContent())?.includes(txt),'Missing text '+txt);
function approxPair(a,b,tol=.0001){assert.equal(a.length,b.length);a.forEach((x,i)=>near(x,b[i],tol));}

async function rows(page,store='observations') {
  return page.evaluate(store=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('solar-exploration',2);
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      if(!db.objectStoreNames.contains(store)){db.close();resolve([]);return;}
      const read=db.transaction(store,'readonly').objectStore(store).getAll();
      read.onerror=()=>{db.close();reject(read.error)};
      read.onsuccess=()=>{db.close();resolve(read.result.map(({photo,...r})=>({...r,photoSize:photo?.size??0})))};
    };
  }),store);
}
const records=async page=>(await rows(page)).filter(r=>r.measurement?.jupiterMagnetic);
async function contextFor({width=1280,height=800,mobile=false,flightFallback=false,lessonFallback=false,textOnly=false,blocked=false,normalMotion=false}={}){
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,reducedMotion:normalMotion?'no-preference':'reduce'});
  await context.addInitScript(({flightFallback,lessonFallback,textOnly,blocked})=>{
    const original=HTMLCanvasElement.prototype.getContext;
    const contexts=new Map(),resources=new WeakMap();
    HTMLCanvasElement.prototype.getContext=function(kind,...args){
      const flight=this.classList.contains('exploration-canvas');
      const lesson=!flight&&Boolean(document.querySelector('[data-testid="jupiter-magnetic-panel"]'));
      if(flight&&flightFallback&&/webgl/i.test(kind))return null;
      if(lesson&&(lessonFallback||textOnly)&&/webgl/i.test(kind))return null;
      if(lesson&&textOnly&&kind==='2d')return null;
      const gl=original.call(this,kind,...args);
      if(gl&&/webgl/i.test(kind)&&!contexts.has(this)) contexts.set(this,{gl,lesson});
      return gl;
    };
    for(const name of ['Buffer','Texture','Program','VertexArray','Framebuffer','Renderbuffer']){
      const proto=window.WebGL2RenderingContext?.prototype;
      const create=proto?.['create'+name],remove=proto?.['delete'+name];
      if(!create||!remove)continue;
      proto['create'+name]=function(...args){
        const object=create.apply(this,args);
        const own=resources.get(this)??{};
        if(object)(own[name]??=new Set()).add(object);
        resources.set(this,own);return object;
      };
      proto['delete'+name]=function(object){resources.get(this)?.[name]?.delete(object);return remove.call(this,object)};
    }
    window.__jupiterQAGL=()=>[...contexts].map(([canvas,{gl,lesson}])=>({
      lesson,className:canvas.className,connected:canvas.isConnected,lost:gl.isContextLost(),
      resources:Object.fromEntries(Object.entries(resources.get(gl)||{}).map(([name,set])=>[name,set.size]))
    }));
    window.__jupiterQALose=()=>{
      const item=[...contexts].find(([canvas,{gl,lesson}])=>lesson&&canvas.isConnected&&!gl.isContextLost());
      const ext=item?.[1].gl.getExtension('WEBGL_lose_context');
      if(!ext)return false;
      ext.loseContext();return true;
    };
    if(blocked&&!sessionStorage.getItem("jupiter-qa-restored")){
      const descriptor=Object.getOwnPropertyDescriptor(IDBFactory.prototype,'open');
      Object.defineProperty(IDBFactory.prototype,'open',{configurable:true,value(){throw new DOMException('Blocked for QA','SecurityError')}});
      window.__jupiterRestoreStorage=()=>{Object.defineProperty(IDBFactory.prototype,'open',descriptor);sessionStorage.setItem('jupiter-qa-restored','true');};
    }
  },{flightFallback,lessonFallback,textOnly,blocked});
  const page=await context.newPage();
  page.setDefaultTimeout(30000);
  const errors=[],failedResponses=[],requests=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>requests.push(request.url()));
  page.on('response',r=>{if(r.status()>=400&&new URL(r.url()).origin===new URL(url).origin)failedResponses.push([r.status(),r.url()])});
  return {context,page,errors,failedResponses,requests};
}
async function openFlight(page,fallback=false){
  const response=await page.goto(url+'/',{waitUntil:'domcontentloaded',timeout:60000});
  assert.equal(response.status(),200);
  await page.locator('#intro-exploration.show').waitFor({timeout:60000});
  await page.locator('#intro-exploration').click();
  await visible(flight(page));
  await attr(flight(page),'data-ready','true');
  await attr(flight(page),'data-static',String(fallback));
}
async function choose(page,body,tool){
  await target(page).selectOption(body);
  const tools=page.locator('.instrument-layer');
  if(!await tools.isVisible())await page.getByTestId('open-instruments').click();
  const button=page.getByTestId('instrument-tool-'+tool);
  if(!await button.isVisible())await tools.locator('.inst-mobile-tool-toggle').click();
  await button.click();
  await attr(button,'aria-pressed','true');
}
async function flightState(page){
  return {body:await target(page).inputValue(),camera:await page.locator('[data-testid^="camera-"][aria-pressed=true]').getAttribute('data-testid'),
    tool:await page.locator('[data-testid^="instrument-tool-"][aria-pressed=true]').getAttribute('data-testid')};
}
async function enter(page,mode){
  await choose(page,'jupiter','magnetometer');
  await visible(entryButton(page));
  const state=await flightState(page);
  await entryButton(page).click();
  await visible(panel(page));
  await attr(panel(page),'data-render-mode',mode);
  assert.notEqual(await flight(page).locator('.exploration-flight-content').getAttribute('inert'),null);
  return state;
}
async function exit(page,state){
  await id(page,'exit').click();
  await hidden(panel(page));
  assert.deepEqual(await flightState(page),state);
  await eventually(()=>page.evaluate(()=>document.activeElement?.getAttribute('data-testid')==='jupiter-magnetic-enter'),'No restored entry focus');
}
async function rotation(page,{pictures=false}={}){
  await visible(id(page,'half'));
  await id(page,'start').click();await attr(panel(page),'data-spin-angle',0);
  if(pictures)await snapshot(page,'01-rotation-start');
  await id(page,'half').click();await attr(panel(page),'data-spin-angle',180);
  near(Number.parseFloat(await id(page,'angle-difference').textContent()),38.85,.02);
  near(Number.parseFloat(await id(page,'magnitude').textContent()),.130531,.00001);
  near(Number.parseFloat(await id(page,'start-magnitude').textContent()),.130531,.00001);
  await id(page,'axes').click();
  if(pictures)await snapshot(page,'02-rotation-half');
  await id(page,'uv').click();await attr(panel(page),'data-view','uv');
}
async function phase(page,name){
  await id(page,'phase-'+name).click();await attr(panel(page),'data-phase',name);
}
async function geometry(page){
  const host=scene(page);
  const values=await eventually(async()=>{
    const values=await Promise.all(['cx','cy','radius','spot-x','spot-y'].map(key=>host.getAttribute('data-map-'+key)));
    return values.every(v=>v!==null&&v!=='')?values.map(Number):null;
  },'Missing map geometry');
  assert.ok(values.every(Number.isFinite)&&values[2]>0);
  const box=await host.boundingBox();assert.ok(box);
  return {cx:values[0],cy:values[1],radius:values[2],spot:[values[3],values[4]],box};
}
function point(g,uv){return {x:g.box.x+g.cx+g.radius*uv[0],y:g.box.y+g.cy-g.radius*uv[1]}}
async function pointerPick(page,uv){const g=await geometry(page);const p=point(g,uv);await page.mouse.click(p.x,p.y);}
async function candidateFor(page,p){
  const found=await eventually(async()=>{
    const items=await panel(page).locator('[data-candidate-uv]').evaluateAll(nodes=>nodes.map(n=>({id:n.getAttribute('data-testid'),uv:n.getAttribute('data-candidate-uv').split(',').map(Number)})));
    return items.find(c=>c.uv.length===2&&Math.hypot(c.uv[0]-exp[p].uv[0],c.uv[1]-exp[p].uv[1])<.001);
  },'Missing candidate for '+p);
  return page.getByTestId(found.id);
}
async function pick(page,p,{via='candidate',stored=true,keyboard=false}={}){
  await phase(page,p);
  if(via==='pointer')await pointerPick(page,exp[p].uv);
  else {
    const candidate=await candidateFor(page,p);
    if(keyboard){await candidate.focus();await page.keyboard.press('Enter');}
    else await candidate.click();
  }
  await attr(id(page,'record-'+p),'data-state',stored?'saved':'session');
}
function checkPair(pair,modes){
  assert.equal(pair.length,2);
  const a=pair.find(r=>r.measurement.jupiterMagnetic.phaseId==='A'),b=pair.find(r=>r.measurement.jupiterMagnetic.phaseId==='B');
  assert.ok(a&&b);
  const group=a.measurement.jupiterMagnetic.comparisonId;
  for(const r of [a,b]){
    const m=r.measurement.jupiterMagnetic,p=m.phaseId;
    assert.equal(r.id,'jupiter:'+group+':'+p);
    assert.equal(r.bodyId,'jupiter');assert.equal(r.featureId,'magnetic');assert.equal(r.instrument,'optical');
    assert.equal(r.measurement.kind,'education_model');assert.equal(r.measurement.quality,'valid');
    assert.equal(r.measurement.scenario,'jupiter-io-footprint-v1');
    assert.equal(m.modelVersion,'jupiter-tilted-dipole-v1');assert.equal(m.mapId,'jupiter-north-aeqd-40-v1');
    assert.equal(m.channel,'uv-reconstruction');assert.equal(m.comparisonId,group);
    near(m.ioLongitudeDeg,exp[p].io);approxPair(m.targetLonLatDeg,exp[p].lonLat);
    if(modes)assert.equal(m.renderMode,modes[p]);
  }
  return {comparisonId:group, ids:[a.id,b.id],data:[a,b].map(r=>r.measurement.jupiterMagnetic)};
}
async function connection(page,p='B'){
  await phase(page,p);await enabled(id(page,'connection'));await id(page,'connection').click();
  await attr(panel(page),'data-view','connection');await attr(panel(page),'data-transition',1);
}
async function photo(page,{link=true,broken=false}={}){
  await id(page,'source').click();
  await visible(id(page,'source-close'));
  const image=id(page,'source-photo');
  if(broken)await visible(id(page,'photo-error'));
  if(!broken){
    await visible(image);
    await eventually(()=>image.evaluate(img=>img.complete&&img.naturalWidth>0),'Hubble image not loaded');
  }
  const before=broken?[]:await records(page);
  if(!broken){
    assert.equal(before.flatMap(r=>r.evidenceIds).length,0);
    await id(page,'source-highlight').click();
    await snapshot(page,'06-actual-hubble');
  }
  if(link){
    await id(page,'link-A').click();
    await eventually(async()=>(await records(page)).find(r=>r.measurement.jupiterMagnetic.phaseId==='A')?.evidenceIds.includes('hubble-io-footprint-1998'),'No deliberate source link');
  }
  await id(page,'source-close').click();
  await hidden(id(page,'source-close'));
}
async function mission(page,{persist=true,wrongAnswer=true}={}){
  await id(page,'journal').click();await visible(journal(page));
  await visible(journal(page).getByTestId('mission-submit'));
  await textIncludes(journal(page).locator('.journal-verdict'),'두 기록을 근거로 사용할 수 있어요.');
  assert.equal(await journal(page).locator('[data-testid^="mission-pick-"]:checked').count(),2);
  const submit=journal(page).getByTestId('mission-submit');
  const explanation=journal(page).getByRole('textbox',{name:'관측한 근거로 설명하기'});
  await journal(page).getByTestId('mission-answer-0').check();
  await explanation.fill('   ');assert.equal(await submit.isEnabled(),false);
  await explanation.fill('같은 북극 지도에서 띠 곁의 발자국 위치가 달라졌어요.');
  if(wrongAnswer&&persist){
    await submit.click();
    await textIncludes(journal(page),'띠와 작은 빛점을 따로 보세요');
    assert.equal((await rows(page,'conclusions')).some(r=>r.id==='jupiter-io-footprint'&&r.completed),false);
  }
  await journal(page).getByTestId('mission-answer-1').check();
  await submit.click();
  if(persist)await eventually(async()=>(await rows(page,'conclusions')).some(r=>r.id==='jupiter-io-footprint'&&r.completed),'No persisted completion');
  await snapshot(page,'07-mission');
}
async function functional({page},mode,fallback){
  await openFlight(page,fallback);
  await choose(page,'earth','magnetometer');assert.equal(await entryButton(page).count(),0);
  await choose(page,'jupiter','optical');assert.equal(await entryButton(page).count(),0);
  await page.getByTestId('camera-2').click();
  const original=await enter(page,mode);
  await rotation(page,{pictures:true});
  assert.equal(await id(page,'connection').isEnabled(),false);
  const p=mode==='text'?null:await geometry(page);
  let mapStability=null;
  if(p){
    await phase(page,'A');
    const a=PNG.sync.read(await scene(page).screenshot({path:directory+'/map-A-unmarked.png'}));
    await phase(page,'B');
    const q=await geometry(page);near(q.cx,p.cx,1);near(q.cy,p.cy,1);near(q.radius,p.radius,1);
    const b=PNG.sync.read(await scene(page).screenshot({path:directory+'/map-B-unmarked.png'}));
    assert.equal(a.width,b.width);assert.equal(a.height,b.height);
    let unchanged=0,compared=0;
    for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++){
      const u=(x-p.cx)/p.radius,v=-(y-p.cy)/p.radius;
      if(Math.hypot(u,v)>.98 || ['A','B'].some(phase=>Math.hypot(u-exp[phase].uv[0],v-exp[phase].uv[1])<.13))continue;
      const i=(y*a.width+x)*4;compared++;
      if(a.data.slice(i,i+4).equals(b.data.slice(i,i+4)))unchanged++;
    }
    assert.ok(compared>1000&&unchanged/compared>=.995,'Fixed map background changed');
    mapStability={compared,unchanged,fraction:unchanged/compared};
  }
  await pick(page,'A');assert.equal(await id(page,'connection').isEnabled(),false);
  await snapshot(page,'03-polar-A');
  await pick(page,'B');await snapshot(page,'04-polar-B');
  if(p){const q=await geometry(page);near(q.cx,p.cx,1);near(q.cy,p.cy,1);near(q.radius,p.radius,1);}
  const pair=checkPair(await records(page),{A:mode,B:mode});
  await connection(page);await snapshot(page,'05-connection');
  if(mode==='webgl')await photo(page);
  await mission(page);
  await journal(page).getByTestId('jupiter-mission-observe').click();
  await visible(panel(page));
  await attr(panel(page),'data-comparison-id',pair.comparisonId);
  await attr(panel(page),'data-record-count',2);
  await attr(id(page,'record-A'),'data-state','saved');
  await attr(id(page,'record-B'),'data-state','saved');
  await openFlight(page,fallback);
  assert.deepEqual((await records(page)).map(r=>r.id).sort(),pair.ids.sort());
  assert.ok((await rows(page,'conclusions')).some(r=>r.id==='jupiter-io-footprint'&&r.completed));
  const next=await enter(page,mode);await exit(page,next);
  return {mode,pair,firstFlight:original,missionRestored:true,journalResumeSameGroup:true,focusRestored:true,geometry:p,mapStability};
}
async function pointer({page}){
  await openFlight(page,true);await enter(page,'2d');await rotation(page);
  const g=await geometry(page);
  // Dark point, oval centreline away from spot, outside circular boundary.
  for(const uv of [[-.6,-.6],[.15,0],[.95,.95]]){
    await pointerPick(page,uv);assert.equal((await records(page)).length,0,'Invalid pointer produced record');
  }
  await pick(page,'A',{via:'pointer'});
  await pointerPick(page,exp.A.uv);assert.equal((await records(page)).length,1,'Duplicate pointer changed count');
  await phase(page,'B');await pointerPick(page,exp.A.uv);assert.equal((await records(page)).length,1,'Prior mark saved as current');
  await pick(page,'B',{via:'pointer'});
  const pair=checkPair(await records(page),{A:'2d',B:'2d'});
  for(const d of pair.data){assert.equal(d.inputMethod,'pointer');approxPair(d.selectedLonLatDeg,exp[d.phaseId].lonLat,.4);}
  for(let i=0;i<20;i++){
    await connection(page,i%2?'A':'B');await id(page,'back').click();await attr(panel(page),'data-view','uv');
  }
  const now=await geometry(page);near(now.cx,g.cx,1);near(now.cy,g.cy,1);near(now.radius,g.radius,1);
  return {invalidPointersRejected:true,priorPinRejected:true,repeatConnections:20,pair};
}
async function storage({page}){
  await openFlight(page,true);await enter(page,'2d');await rotation(page);
  await pick(page,'A',{stored:false});
  const group=await panel(page).getAttribute('data-comparison-id');
  await page.evaluate(()=>window.__jupiterRestoreStorage());
  await id(page,'retry-A').click();await attr(id(page,'record-A'),'data-state','saved');
  await eventually(async()=>(await records(page)).length===1,'Retry did not persist');
  await openFlight(page,true);await enter(page,'2d');
  await attr(panel(page),'data-comparison-id',group);
  await attr(id(page,'record-A'),'data-state','saved');
  if(await panel(page).getAttribute('data-view')==='rotation')await rotation(page);
  await pick(page,'B');
  const pair=checkPair(await records(page),{A:'2d',B:'2d'});
  assert.equal(pair.comparisonId,group);await mission(page,{wrongAnswer:false});
  return {pair,recovery:true,partialReload:true};
}
async function contextLoss({page}){
  await openFlight(page);await enter(page,'webgl');await rotation(page);
  await pick(page,'A');
  assert.ok(await page.evaluate(()=>window.__jupiterQALose()),'No lesson WebGL context to lose');
  await attr(panel(page),'data-render-mode','2d');
  await pick(page,'B');
  const pair=checkPair(await records(page),{A:'webgl',B:'2d'});
  await connection(page);await mission(page,{wrongAnswer:false});return {pair,fallbackPreservesProgress:true};
}
async function mobile({page},mode){
  await openFlight(page,true);await enter(page,mode);await rotation(page);
  const group=await panel(page).getAttribute('data-comparison-id');
  for(const size of [[320,568],[390,844],[844,390],[390,844]]){
    await page.setViewportSize({width:size[0],height:size[1]});
    await page.waitForTimeout(250);
    assert.ok(await panel(page).evaluate(el=>el.scrollWidth<=el.clientWidth+2),'Horizontal overflow');
    await phase(page,'A');
    await snapshot(page,'mobile-'+size.join('x'));
    await scene(page).scrollIntoViewIfNeeded();
    if(mode!=='text'){const g=await geometry(page);assert.ok(g.radius>55,'Map area too small');}
    const sizes=await panel(page).locator('[data-candidate-uv]').evaluateAll(buttons=>buttons.map(button=>button.getBoundingClientRect().height));
    assert.ok(sizes.every(height=>height>=43.5),'Candidate touch target smaller than 44 CSS px');
    await snapshot(page,'mobile-map-'+size.join('x'));
    assert.equal(await panel(page).getAttribute('data-comparison-id'),group);
  }
  await pick(page,'B');await pick(page,'A');const pair=checkPair(await records(page));
  await connection(page,'A');await mission(page,{wrongAnswer:false});return {viewports:[[320,568],[390,844],[844,390]],pair};
}
async function keyboard({page}){
  await openFlight(page,true);const original=await enter(page,'2d');
  for(const name of ['half','axes','uv']){
    const button=id(page,name);await button.focus();await page.keyboard.press('Enter');
  }
  await attr(panel(page),'data-view','uv');
  await pick(page,'A',{keyboard:true});await pick(page,'B',{keyboard:true});
  await id(page,'connection').focus();await page.keyboard.press('Enter');
  await attr(panel(page),'data-view','connection');
  await id(page,'source').focus();await page.keyboard.press('Enter');
  await visible(id(page,'source-close'));await page.keyboard.press('Escape');
  await hidden(id(page,'source-close'));
  await page.keyboard.press('Escape');await hidden(panel(page));
  assert.deepEqual(await flightState(page),original);
  return {keyboardCandidates:true,modalEscape:true};
}
async function lifecycle({page}){
  await openFlight(page);
  const baseline=await census(page);
  for(let i=0;i<20;i++){
    const original=await enter(page,'webgl');
    await id(page,'half').click();await exit(page,original);
  }
  const after=await census(page);
  const lesson=after.filter(x=>x.lesson);
  assert.ok(lesson.length>=20);
  assert.ok(lesson.every(x=>!x.connected));
  await eventually(async()=>(await census(page)).filter(x=>x.lesson).every(x=>x.lost),'Lesson WebGL contexts not lost/disposed',5000);
  return {entries:20,contextsBefore:baseline,contextsAfter:await census(page)};
}
async function photoFailure({page}){
  await page.route('**/hubble-io-footprint-1998.*',route=>route.abort('failed'));
  await openFlight(page,true);await enter(page,'2d');await rotation(page);await pick(page,'A');await pick(page,'B');
  await connection(page);await photo(page,{link:false,broken:true});
  await mission(page,{wrongAnswer:false});return {completedWithoutPhoto:true};
}
async function playback({page}){
  await openFlight(page);await enter(page,'webgl');
  await id(page,'spin').click();await attr(panel(page),'data-playing','rotation');
  const timings=await page.evaluate(()=>new Promise(resolve=>{
    const frames=[];let last=performance.now(),started=last;
    const collect=now=>{frames.push(now-last);last=now;if(now-started<3900)requestAnimationFrame(collect);else resolve(frames);};
    requestAnimationFrame(collect);
  }));
  await attr(panel(page),'data-spin-angle',180);
  const sorted=timings.slice().sort((a,b)=>a-b);
  return {frames:timings.length,p50:sorted[Math.floor(sorted.length*.5)],p95:sorted[Math.floor(sorted.length*.95)],physicalTargetUnmeasured:true};
}
async function longPlayback({page},mobile=false){
  await openFlight(page);await enter(page,'webgl');
  await rotation(page);await pick(page,'A');await pick(page,'B');
  await id(page,'back').click();await attr(panel(page),'data-view','rotation');
  const samples=[];
  for(let n=0;n<3;n++){
    // Measure 30 seconds of repeated real rotation, map phase and zoom controls.
    // The scripted inputs use the app's normal button handlers and stop at each
    // stable state; both all-frame and animation-only timings are reported.
    await id(page,'spin').click();
    const result=await page.evaluate(async()=>{
      const root=document.querySelector('[data-testid="jupiter-magnetic-panel"]');
      const frames=[],activeFrames=[];let last=performance.now(),started=last;
      let loops=0,activeMs=0,stage='rotation',phase='A';
      const click=id=>root.querySelector('[data-testid="jupiter-'+id+'"]')?.click();
      const stats=series=>{const sorted=series.slice().sort((a,b)=>a-b);
        return {frames:series.length,p50:sorted[Math.floor(sorted.length*.5)],p95:sorted[Math.floor(sorted.length*.95)]};};
      return await new Promise(resolve=>{
        const collect=now=>{
          const interval=now-last;last=now;frames.push(interval);
          const mode=root.dataset.playing,view=root.dataset.view;
          if(mode!=='none'){activeFrames.push(interval);activeMs+=interval;}
          if(now-started>=30000){resolve({elapsedMs:now-started,activeMs,loops,...stats(frames),active:stats(activeFrames)});return;}
          if(mode==='none'){
            if(stage==='rotation'&&view==='rotation'&&Number(root.dataset.spinAngle)===180){click('uv');stage='phase';}
            else if(stage==='phase'&&view==='uv'){phase=phase==='A'?'B':'A';click('phase-'+phase);stage='reveal';}
            else if(stage==='reveal'&&view==='uv'){click('connection');stage='zoom';}
            else if(stage==='zoom'&&view==='connection'&&Number(root.dataset.transition)===1){click('back');stage='map-return';}
            else if(stage==='map-return'&&view==='uv'){click('back');stage='spin-return';}
            else if(stage==='spin-return'&&view==='rotation'){click('spin');stage='rotation';loops++;}
          }
          requestAnimationFrame(collect);
        };requestAnimationFrame(collect);
      });
    });
    assert.ok(result.frames>30&&Number.isFinite(result.p95)&&result.activeMs>15000&&result.loops>=2,'Benchmark did not exercise all stages');
    samples.push(result);
    // Stop and return through the same controls before the next trial.
    if(await panel(page).getAttribute('data-view')==='connection')await id(page,'back').click();
    if(await panel(page).getAttribute('data-view')==='uv')await id(page,'back').click();
    if(await panel(page).getAttribute('data-playing')==='rotation')await id(page,'spin').click();
    await id(page,'start').click();
  }
  await id(page,'half').click();await id(page,'uv').click();
  await id(page,'connection').click();await attr(panel(page),'data-transition',1);
  await snapshot(page,'performance-connection');
  return {mobileEmulation:mobile,renderer:'software WebGL',trials:samples,
    frameTargetMs:mobile?40:25,targetMet:samples.every(p=>p.p95<=(mobile?40:25)),physicalTargetUnmeasured:true};
}
async function regression({page,requests}){
  await openFlight(page,true);
  for(const n of [1,2,3,4]){await page.getByTestId('camera-'+n).click();await attr(page.getByTestId('camera-'+n),'aria-pressed','true')}
  for(const [body,tool] of [['jupiter','particle'],['earth','magnetometer'],['io','optical'],['mars','optical'],['titan','optical']]){
    await choose(page,body,tool);
    assert.equal(await entryButton(page).count(),0);
  }
  await page.getByTestId('instrument-panel').getByRole('button',{name:'관측일지',exact:true}).click();await visible(journal(page));
  await journal(page).getByRole('button',{name:'관측 미션',exact:true}).click();
  assert.equal(await journal(page).locator('button[data-testid^="mission-"]').count(),9);
  assert.ok(!requests.some(r=>r.includes('/hubble-io-footprint-1998.')),'Photo loaded before lesson');
  return {cameraModes:4,legacyTools:5,missions:9,noEarlyPhoto:true};
}
const runners={
  webgl:[{},env=>functional(env,'webgl',false)],
  '2d':[{flightFallback:true},env=>functional(env,'2d',true)],
  text:[{flightFallback:true,textOnly:true},env=>functional(env,'text',true)],
  pointer:[{flightFallback:true},pointer],storage:[{flightFallback:true,blocked:true},storage],
  'context-loss':[{},contextLoss],mobile:[{mobile:true,width:390,height:844,flightFallback:true},env=>mobile(env,'2d')],
  keyboard:[{flightFallback:true},keyboard],lifecycle:[{},lifecycle],
  'photo-failure':[{flightFallback:true},photoFailure],playback:[{normalMotion:true},playback],
  'long-playback':[{normalMotion:true},env=>longPlayback(env,false)],
  'mobile-playback':[{normalMotion:true,mobile:true,width:390,height:844},env=>longPlayback(env,true)],regression:[{flightFallback:true},regression]
};
try{
  for(const name of sections){
    const runner=runners[name];if(!runner)throw Error('Unknown QA section '+name);
    directory=output+'/'+name;await mkdir(directory,{recursive:true});
    const env=await contextFor(runner[0]);
    try{
      const detail=await runner[1](env);
      report.results[name]={...detail,pageErrors:env.errors,httpErrors:env.failedResponses};
      assert.deepEqual(env.errors,[]);
      assert.deepEqual(env.failedResponses,[]);
      console.log('PASS',name);
    }catch(error){
      report.failures[name]={error:String(error.stack||error),pageErrors:env.errors,httpErrors:env.failedResponses};
      await snapshot(env.page,'failure').catch(()=>{});
      console.log('FAIL',name,String(error));
      process.exitCode=1;
    }finally{
      await env.context.close();
      await writeFile(output+'/report.json',JSON.stringify(report,null,2)+'\n');
    }
  }
}finally{
  await browser.close();
  console.log(JSON.stringify(report,null,2));
}
