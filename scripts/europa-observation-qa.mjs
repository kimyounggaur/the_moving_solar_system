// Exact-built application QA. Exercise real controls with trusted Playwright
// clicks/taps; drive the existing animation callback at a controlled 60 Hz so
// hidden-tab and 6/10-second timelines are deterministic.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const address=process.env.QA_URL||'http://127.0.0.1:4188';
const baseline=process.env.QA_BASELINE_URL;
const output=process.env.QA_OUTPUT_DIR||'/tmp/europa-observation-qa';
const sections=(process.env.QA_SECTIONS||'desktop,mobile,lifecycle,textures,regression,depth,performance').split(',');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/tmp/chromium',
 args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--use-gl=angle','--use-angle=swiftshader',
 '--enable-unsafe-swiftshader','--num-raster-threads=2']});
await mkdir(output,{recursive:true});
const report={date:new Date().toISOString(),url:address,baseline,browser:await browser.version(),results:{},failures:{},errors:[],
 limitations:['Chromium SwiftShader (software WebGL); mobile viewport/DPR/touch and reduced motion are emulated.',
 'Controlled callback clock; native render for screenshots and resource accounting.',
 'Frame timing measures JS and software draw submission, not physical device GPU completion.']};
const state=page=>page.evaluate(()=>window.__dbgState());
const eu=async page=>(await state(page)).europa;
const near=(a,b,t=.002)=>assert.ok(Math.abs(a-b)<=t,`${a} not within ${t} of ${b}`);
const tap=async(page,s)=>await page.evaluate(()=>navigator.maxTouchPoints>0)?page.locator(s).tap({timeout:8000}):page.locator(s).click({timeout:8000});
const key=async(page,k)=>{await page.locator('#viewport').focus();await page.keyboard.press(k);};
async function menuChoice(page,selector){
 if(!await page.locator('#native-menu').evaluate(el=>el.open))await tap(page,'#native-menu summary');
 await tap(page,selector);
}
async function toggleWorld(page){
 const opened=!await page.locator('#pp').isVisible();
 if(opened)await menuChoice(page,'#flight-tools-toggle');
 await tap(page,'#pp');
 if(opened)await tap(page,'#native-time-close');
}

async function fresh({width=1100,height=740,dpr=1,mobile=false,reduced=false,url=address,prepare,errors=report.errors}={}){
 const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:mobile,isMobile:mobile,
  reducedMotion:reduced?'reduce':'no-preference'});
 const page=await context.newPage();
 page.on('pageerror',e=>errors.push({type:'pageerror',message:e.message}));
 page.on('console',e=>{if(e.type()==='error')errors.push({type:'console',message:e.text()});});
 await page.addInitScript(()=>{
  let renderer;Object.defineProperty(window,'__renderer',{configurable:true,get:()=>renderer,set(v){renderer=v;
   v.setAnimationLoop=cb=>{if(cb)window.qaFrame=cb;};}});
 });
 try{
  if(prepare)await prepare(page);
  await page.goto(url.replace(/\/$/,'')+'/',{waitUntil:'domcontentloaded',timeout:30000});
  await page.locator('#introGo.show').waitFor({timeout:60000});await tap(page,'#introGo');
  await page.waitForFunction(()=>!document.querySelector('#intro')&&typeof window.qaFrame==='function',null,{timeout:25000});
  await page.evaluate(()=>{window.qaTime=performance.now();window.qaNativeRender=window.__renderer.render;
   window.__renderer.render=(_s,c)=>{window.qaCamera=c;};});
  await page.waitForLoadState('networkidle',{timeout:30000});
  return {page,context};
 }catch(error){await context.close();throw error;}
}
async function resetClock(page){await page.evaluate(()=>{document.dispatchEvent(new Event('visibilitychange'));window.qaTime=performance.now();});}
async function step(page,count=1){return page.evaluate(count=>{for(let i=0;i<count;i++){window.qaTime+=1000/60;window.qaFrame(window.qaTime);}return window.__dbgState();},count);}
async function pauseWorld(page){
 if(await page.locator('#pp').getAttribute('aria-pressed')==='true')await toggleWorld(page);
 await resetClock(page);
}
async function selectEuropa(page){
 if(!(await page.locator('#selector').isVisible()))await tap(page,'#navBodies');
 if(!(await page.locator('#planet-list [data-id="europa"]').isVisible()))await tap(page,'[aria-controls="moons-jupiter"]');
 await tap(page,'#planet-list [data-id="europa"]');
 await step(page,2);
}
async function enter(page,preset='europa-fissures'){
 if((await state(page)).currentId!=='europa')await selectEuropa(page);
 if(!await page.locator(`[data-hl="${preset}"]`).isVisible()){
  if(await page.locator('#native-data-activities').isVisible())await tap(page,'#native-data-activities');
  else await tap(page,'#native-activities');
 }
 await tap(page,`[data-hl="${preset}"]`);
 await resetClock(page);await step(page,50);
 assert.equal((await eu(page)).active,true);
}
async function closeInfo(page){
 if(await page.locator('#panel.open').isVisible()){await tap(page,'#close-panel');await page.waitForTimeout(270);}
}
async function exit(page){await tap(page,'#europa-exit');await resetClock(page);await step(page,1);assert.equal((await eu(page)).active,false);}
async function render(page,name){
 const stats=await page.evaluate(()=>{
  const r=window.__renderer,c=window.qaCamera??window.__camera;
  c.updateMatrixWorld(true);window.qaNativeRender.call(r,window.__scene,c);
  const gl=r.getContext();
  return {calls:r.info.render.calls,triangles:r.info.render.triangles,memory:{...r.info.memory},
   programs:r.info.programs?.length,pixelRatio:r.getPixelRatio(),glError:gl.getError(),lost:gl.isContextLost()};
 });
 assert.equal(stats.glError,0);assert.equal(stats.lost,false);
 if(name)await page.screenshot({path:`${output}/${name}.png`,animations:'disabled'});
 return stats;
}
async function layout(page){
 const data=await page.evaluate(()=>{
  const ids=['europa-route','europa-hypothesis-toggle','europa-replay','europa-facts','europa-exit','europa-hypothesis-caption','europa-copy','time-toolbar','ship-views'];
  const rect=id=>{const e=document.getElementById(id);
   if(!e||e.hidden||getComputedStyle(e).display==='none'||getComputedStyle(e).visibility==='hidden')return null;
   const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height};
  };
  return {width:innerWidth,height:innerHeight,rects:Object.fromEntries(ids.map(i=>[i,rect(i)]))};
 });
 const {width,height,rects:r}=data;
 for(const id of ['europa-route','europa-hypothesis-toggle','europa-replay','europa-facts','europa-exit']){
  const b=r[id];if(!b)continue;
  assert.ok(b.x>=-1&&b.y>=-1&&b.right<=width+1&&b.bottom<=height+1,`${id} outside ${JSON.stringify(data)}`);
  assert.ok(b.h>=44-1&&b.w>=44-1,`${id} too small`);
 }
 const b=r['europa-hypothesis-caption'];
 if((await eu(page)).hypothesisEnabled)assert.ok(b&&b.x>=0&&b.right<=width+1&&b.y>=0&&b.bottom<=height+1,'Hypothesis caption must be visible');
 function overlaps(a,b){return a&&b&&a.x<b.right-.5&&a.right>b.x+.5&&a.y<b.bottom-.5&&a.bottom>b.y+.5;}
 for(const id of ['europa-route','europa-hypothesis-toggle','europa-replay','europa-facts','europa-exit']){
  for(const j of ['europa-copy','time-toolbar','ship-views'])
   assert.ok(!overlaps(r[id],r[j]),`overlap ${id} ${j} ${JSON.stringify(data)}`);
 }
 return data;
}
async function actualPose(page){
 return page.evaluate(()=>{
  const e=window.__dbgState().europa,cam=window.__camera,scene=window.__scene;
  let moon,host;scene.traverse(o=>{
   if(o.isMesh&&o.geometry?.parameters?.radius===.0275&&o.userData.bodyId==='europa')moon=o;
   if(o.isMesh&&o.geometry?.parameters?.radius===.75&&o.userData.bodyId==='jupiter')host=o;
  });
  if(!moon||!host)throw Error('Missing real scene objects');
  moon.updateWorldMatrix(true,false);host.updateWorldMatrix(true,false);cam.updateMatrixWorld(true);
  const moonCenter=moon.getWorldPosition(cam.position.clone()),hostCenter=host.getWorldPosition(cam.position.clone());
  const origin=cam.position.clone(),local=moon.worldToLocal(origin.clone()),hostLocal=moon.worldToLocal(hostCenter.clone());
  const hit=(ray,center,radius)=>{const o=origin.clone().sub(center),b=o.dot(ray),disc=b*b-o.lengthSq()+radius*radius;
   if(disc<0)return Infinity;const v=-b-Math.sqrt(disc);return v>0?v:Infinity;};
  let moonHits=0,hostHits=0;const r=e.camera.safeRect;
  if(r)for(const py of [.12,.3,.5,.7,.88])for(const px of [.18,.5,.82]){
   const v=origin.clone().set(2*(r.left+px*(r.right-r.left))/innerWidth-1,1-2*(r.top+py*(r.bottom-r.top))/innerHeight,.5)
     .unproject(cam).sub(origin).normalize();
   const a=hit(v,moonCenter,.0275),b=hit(v,hostCenter,.75);
   if(a<b)moonHits++;else if(b<a)hostHits++;
  }
  return {eyeDistance:local.length(),near:cam.near,hostHits,moonHits,hostLocal:hostLocal.toArray(),
    hostVisible:host.visible,moonVisible:moon.visible,hostDistance:hostCenter.distanceTo(moonCenter),
    example:moon.localToWorld(origin.clone().fromArray(e.camera.examplePoint)).toArray()};
 });
}
async function safePose(page,framed=true){
 const p=await actualPose(page);assert.ok(p.eyeDistance>=.0275+2*p.near-1e-6);
 near(p.hostDistance,1.025,1e-6);near(p.hostLocal[0],-1.025,1e-6);
 assert.equal(p.hostVisible,true);assert.equal(p.moonVisible,true);
 if(framed){assert.ok(p.hostHits>0&&p.moonHits>0,JSON.stringify(p));}
 return p;
}
async function quality(page,value){
 if(await page.locator('#panel.open').isVisible())await closeInfo(page);
 await menuChoice(page,'#navSettings');await page.locator('#qSel').selectOption(value);
 await page.waitForLoadState('networkidle',{timeout:30000}).catch(()=>{});
 await closeInfo(page);await step(page,2);
}
async function readyMap(page,tier){
 await page.waitForFunction(t=>window.__dbgState().europa.surface.effectiveQuality===t&&!window.__dbgState().europa.surface.pending,tier,{timeout:20000});
}
async function desktop(){
 const {page,context}=await fresh({width:1440,height:900});
 try{
  await pauseWorld(page);await selectEuropa(page);await readyMap(page,'high');
  const before=await state(page);assert.equal(before.viewMode,1);assert.equal(before.targetId,'europa');
  assert.equal(before.europa.plume.drawBatches,0);await render(page,'01-normal-flight');
  await enter(page);assert.equal((await eu(page)).hypothesisEnabled,false);
  const off=await render(page,'02-ice-route-off');await safePose(page);await layout(page);
  await quality(page,'ultra');await readyMap(page,'ultra');
  await render(page,'02b-ice-4k');
  await tap(page,'#europa-route');await resetClock(page);await step(page,150);
  const quarter=await eu(page);assert.equal(quarter.route.state,'running');near(quarter.route.time,2.5);await safePose(page);
  await render(page,'03-route-quarter');
  // Real drag takes control and freezes the guided clock.
  const r=quarter.camera.safeRect;const x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+45,y+20,{steps:5});await page.mouse.up();await step(page,30);
  const manual=await eu(page);assert.equal(manual.route.state,'paused');near(manual.route.time,quarter.route.time);await safePose(page,false);
  await page.mouse.wheel(0,-850);await step(page,3);await safePose(page,false);
  await tap(page,'#europa-route');await resetClock(page);await step(page,150);await safePose(page);await render(page,'04-route-mid');
  await step(page,300);assert.equal((await eu(page)).route.state,'complete');near((await eu(page)).route.time,10);
  await safePose(page);await render(page,'05-route-end');
  await tap(page,'#europa-hypothesis-toggle');await step(page,120);
  let e=await eu(page);assert.equal(e.replay,'idle');assert.equal(e.localTime,0);assert.equal(e.plume.drawBatches,0);
  await layout(page);await render(page,'06-hypothesis-armed');
  await tap(page,'#europa-replay');await resetClock(page);await step(page,30);await render(page,'07-plume-start');
  await step(page,60);await safePose(page);await render(page,'08-plume-1_5');
  await tap(page,'#europa-replay');await step(page,80);near((await eu(page)).localTime,1.5);
  await render(page,'09-plume-paused');await tap(page,'#europa-replay');await resetClock(page);await step(page,90);
  e=await eu(page);near(e.localTime,3);assert.ok(e.plume.activeCount>0&&e.plume.activeCount<=240);
  const on=await render(page,'10-plume-3');await safePose(page);
  await step(page,90);await render(page,'11-plume-fade');await step(page,90);
  assert.equal((await eu(page)).replay,'complete');assert.equal((await eu(page)).plume.drawBatches,0);
  const end=await render(page,'12-plume-complete');
  assert.equal(on.calls-end.calls,2,'one ribbon and one points batch');
  await step(page,1800);assert.equal((await eu(page)).localTime,6);assert.equal((await eu(page)).replay,'complete');
  await tap(page,'#europa-replay');await resetClock(page);await step(page,120);near((await eu(page)).localTime,2);
  await tap(page,'#europa-hypothesis-toggle');await step(page,1);assert.equal((await eu(page)).plume.drawBatches,0);
  const parked=await state(page);
  assert.deepEqual(parked.shipPosition,before.shipPosition,'the observation camera must not relocate the parked ship');
  await tap(page,'#europa-exit');
  const restored=await state(page);
  assert.deepEqual(restored.shipPosition,before.shipPosition);
  await resetClock(page);await step(page,1);
  const after=await state(page);assert.equal(after.viewMode,before.viewMode);assert.equal(after.targetId,before.targetId);
  // Normal physical motion may resume on the next simulation callback.
  assert.equal(after.currentId,'europa');
  await closeInfo(page);await render(page,'13-return-cockpit');
  // Explicit selection/number keys should win over an older return snapshot.
  await enter(page,'europa-hypothesis');assert.equal((await eu(page)).hypothesisEnabled,false);
  await tap(page,'#europa-hypothesis-toggle');await tap(page,'#europa-replay');await step(page,3);
  await key(page,'2');await step(page,20);assert.equal((await eu(page)).active,false);assert.equal((await state(page)).viewMode,2);
  await closeInfo(page);await enter(page);await tap(page,'#navBodies');
  await tap(page,'#planet-list [data-id="earth"]');await step(page,1);
  assert.equal((await eu(page)).active,false);assert.equal((await state(page)).currentId,'earth');
  await enter(page);await tap(page,'#europa-hypothesis-toggle');await tap(page,'#europa-replay');
  await resetClock(page);await step(page,100);await tap(page,'#europa-replay');
  const fixedTime=(await eu(page)).localTime, oldPose=await safePose(page);
  const oldEye=(await eu(page)).camera.localEye;
  await toggleWorld(page);await resetClock(page);await step(page,120);
  near((await eu(page)).localTime,fixedTime,1e-8);
  const movingPose=await safePose(page);
  const newEye=(await eu(page)).camera.localEye;
  oldEye.forEach((value,i)=>near(value,newEye[i],1e-6));
  assert.ok(Math.hypot(...movingPose.example.map((v,i)=>v-oldPose.example[i]))>.01,'surface anchor must follow real orbit');
  await toggleWorld(page);await exit(page);
  report.results.desktop={off,on,end,routeDuration:10,replayDuration:6,manualPause:true,restored:true,onlyExplicitReplay:true,directSelection:true,liveOrbitWhileLocalPaused:true};
 }finally{await context.close();}
}

async function mobile(){
 const trials=[];
 for(const config of [{width:320,height:568,dpr:1,mobile:true},{width:390,height:844,dpr:2,mobile:true},
  {width:844,height:390,dpr:2,mobile:true},{width:390,height:844,dpr:3,mobile:true,reduced:true}]){
  const {page,context}=await fresh(config);
  try{
   await pauseWorld(page);await selectEuropa(page);await readyMap(page,'high');await enter(page);
   const label=`${config.width}x${config.height}-dpr${config.dpr}`;
   const initial=await eu(page);assert.equal(initial.route.state,'idle');assert.equal(initial.hypothesisEnabled,false);
   await safePose(page);await layout(page);await render(page,`mobile-${label}-off`);
   await tap(page,'#europa-hypothesis-toggle');await step(page,2);assert.equal((await eu(page)).replay,'idle');
   await tap(page,'#europa-replay');await resetClock(page);await step(page,180);
   const active=await eu(page);assert.equal(active.replay,'running');near(active.localTime,3);
   assert.ok(active.plume.activeCount>0&&active.plume.activeCount<=120);const frame=await safePose(page);
   const rects=await layout(page);await render(page,`mobile-${label}-plume`);
   if(config.width===390&&config.dpr===2){
    // Two independent touch contacts exercise real OrbitControls pinch.
    const s=await context.newCDPSession(page),r=active.camera.safeRect;
    const cx=Math.round((r.left+r.right)/2),cy=Math.round((r.top+r.bottom)/2);
    await s.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx-18,y:cy,id:1},{x:cx+18,y:cy,id:2}]});
    await s.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx-35,y:cy,id:1},{x:cx+35,y:cy,id:2}]});
    await s.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await s.detach();await step(page,2);
    assert.equal((await eu(page)).camera.manual,true);await safePose(page,false);
    await tap(page,'#europa-replay');await tap(page,'#europa-replay');await step(page,2);
    await page.setViewportSize({width:844,height:390});await step(page,2);await safePose(page);await layout(page);
    await render(page,'mobile-resized-landscape');assert.ok((await eu(page)).localTime>=3);
    await page.setViewportSize({width:390,height:844});await step(page,2);await safePose(page);await layout(page);
   }
   await tap(page,'#europa-replay');const paused=await eu(page);await step(page,60);near((await eu(page)).localTime,paused.localTime);
   await tap(page,'#europa-hypothesis-toggle');assert.equal((await eu(page)).replay,'idle');
   await exit(page);trials.push({config,layout:rects,frame,activeParticles:active.plume.activeCount});
  }finally{await context.close();}
 }
 report.results.mobile=trials;
}

async function lifecycle(){
 const {page,context}=await fresh();
 try{
  await pauseWorld(page);await selectEuropa(page);await readyMap(page,'high');
  async function cycle(){
   await closeInfo(page);await enter(page);await tap(page,'#europa-hypothesis-toggle');await tap(page,'#europa-replay');
   await resetClock(page);await step(page,100);assert.ok((await eu(page)).plume.drawBatches>0);
   await render(page);await exit(page);await closeInfo(page);return render(page);
  }
  for(let i=0;i<3;i++)await cycle();const before=await render(page);
  for(let i=0;i<20;i++)await cycle();const after=await render(page);
  assert.deepEqual(after.memory,before.memory);assert.equal(after.programs,before.programs);
  await enter(page);await tap(page,'#europa-hypothesis-toggle');await tap(page,'#europa-replay');await resetClock(page);await step(page,120);
  const t=(await eu(page)).localTime;
  await page.evaluate(()=>{window.qaHidden=Object.getOwnPropertyDescriptor(document,'hidden');Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});
  await step(page,120);near((await eu(page)).localTime,t,1e-8);
  await page.evaluate(()=>{if(window.qaHidden)Object.defineProperty(document,'hidden',window.qaHidden);else delete document.hidden;
   document.dispatchEvent(new Event('visibilitychange'));
   const r=window.__renderer;window.qaLost=window.qaRestored=0;
   r.domElement.addEventListener('webglcontextlost',()=>window.qaLost++);
   r.domElement.addEventListener('webglcontextrestored',()=>window.qaRestored++);
   window.qaLoss=r.getContext().getExtension('WEBGL_lose_context');window.qaLoss.loseContext();});
  await page.waitForFunction(()=>window.qaLost===1,null,{timeout:12000});await step(page,120);near((await eu(page)).localTime,t,1e-8);
  await page.waitForTimeout(300);await page.evaluate(()=>window.qaLoss.restoreContext());
  await page.waitForFunction(()=>window.qaRestored===1,null,{timeout:15000});await resetClock(page);await step(page,1);
  near((await eu(page)).localTime,t+1/60,.003);
  const restored=await render(page,'14-context-restored');
  await key(page,'Escape');assert.equal((await eu(page)).active,false);
  report.results.lifecycle={cycles:20,before,after,restored,continuousLocalClock:true};
 }finally{await context.close();}
}
async function textures(){
 const possibleErrors=[];
 let fail=true;
 const {page,context}=await fresh({width:1440,height:900,errors:possibleErrors,prepare:async page=>{
  await page.route('**/assets/europa/2k_europa.webp',async route=>{
   if(fail)await route.fulfill({status:404,body:'fixture'});else await route.continue();
  });
 }});
 try{
  await pauseWorld(page);await selectEuropa(page);
  await page.waitForFunction(()=>window.__dbgState().europa.surface.error==='detail',null,{timeout:20000});
  assert.equal((await eu(page)).surface.effectiveQuality,'standard');
  await enter(page);await step(page,2);await render(page,'15-detail-fallback');
  fail=false;await tap(page,'#europa-texture-retry-observation');await readyMap(page,'high');await step(page,1);
  await render(page,'16-detail-retry');
  // Delayed 4K followed by standard: a superseded asset must not overwrite the active map.
  let unblock,seen=false;const gate=new Promise(resolve=>unblock=resolve);
  await page.route('**/assets/europa/4k_europa.webp',async route=>{seen=true;await gate;await route.continue();});
  if(await page.locator('#panel.open').isVisible())await closeInfo(page);
  await menuChoice(page,'#navSettings');await page.locator('#qSel').selectOption('ultra');
  for(let i=0;i<100&&!seen;i++)await page.waitForTimeout(50);
  assert.equal(seen,true);await page.locator('#qSel').selectOption('standard');unblock();
  await page.waitForLoadState('networkidle');await closeInfo(page);await step(page,2);
  assert.equal((await eu(page)).surface.effectiveQuality,'standard');
  assert.deepEqual((await eu(page)).surface.retained,['standard']);
  await tap(page,'#navBodies');await tap(page,'#planet-list [data-id="earth"]');await step(page,1);
  assert.equal((await eu(page)).active,false);assert.equal((await state(page)).currentId,'earth');
  assert.ok(!possibleErrors.some(e=>e.type==='pageerror'),JSON.stringify(possibleErrors));
  report.results.textures={fallback:true,retry:true,late4kDiscarded:true,expected404:possibleErrors};
 }finally{await context.close();}
 const expected=[];let unavailable=true;
 const second=await fresh({errors:expected,prepare:async page=>{
  await page.route(/\/assets\/(system\/tex\/europa|tiers\/europa\.(512|256)\.[a-f0-9]{16}|europa\/(2k|4k)_europa)\.webp$/,async route=>{
   if(unavailable)await route.fulfill({status:404,body:'fixture'});else await route.continue();
  });
 }});
 try{
  const page=second.page;await pauseWorld(page);await selectEuropa(page);
  await page.waitForFunction(()=>window.__dbgState().europa.surface.error==='standard');
  await enter(page);await step(page,2);
  await page.waitForFunction(()=>window.__dbgState().europa.surface.error==='standard');
  assert.equal((await eu(page)).surface.ready,false);
  assert.equal(await page.locator('#europa-hypothesis-toggle').isDisabled(),true);
  assert.equal(await page.locator('#europa-route').isDisabled(),true);
  assert.equal((await eu(page)).plume.drawBatches,0);
  await render(page,'16b-base-map-failure');
  unavailable=false;await tap(page,'#europa-texture-retry-observation');await readyMap(page,'high');await step(page,2);
  assert.equal(await page.locator('#europa-hypothesis-toggle').isEnabled(),true);
  assert.ok(!expected.some(e=>e.type==='pageerror'),JSON.stringify(expected));
  report.results.textures.baseFailureAndRecovery=true;
  report.results.textures.baseExpected404=expected;
 }finally{await second.context.close();}
}
async function regression(){
 const {page,context}=await fresh();
 try{
  await pauseWorld(page);await selectEuropa(page);await enter(page);
  await tap(page,'#europa-hypothesis-toggle');await tap(page,'#europa-replay');await step(page,90);
  // Existing exhibit entry points. These are the same runtime adapters used by
  // their public detail buttons; verify the old Europa session is gone.
  const keys=['cometTails','enceladusPlume','enceladusERing','enceladusInterior','saturnClose','neptuneRings','pair'];
  const results={};
  for(const name of keys){
   await page.evaluate(name=>window.__views[name](),name);await step(page,70);
   const s=await state(page);assert.equal(s.europa.active,false);assert.equal(s.europa.plume.drawBatches,0);
   results[name]={currentId:s.currentId,stats:await render(page,`regression-${name}`)};
  }
  await page.evaluate(()=>window.__windSet({enabled:true}));await page.evaluate(()=>window.__select('europa'));await step(page,40);
  const windBefore=(await state(page)).wind;await enter(page);assert.equal((await state(page)).wind.enabled,true);
  await exit(page);assert.equal((await state(page)).wind.enabled,windBefore.enabled);
  await page.evaluate(()=>window.__magnetosphereSet({active:true}));await step(page,60);
  assert.equal((await state(page)).magnetosphere.active,true);
  results.magnetosphere=await render(page,'regression-magnetosphere');
  await page.evaluate(()=>window.__magnetosphereSet({active:false}));await page.evaluate(()=>window.__windSet({enabled:false}));
  await closeInfo(page);await page.evaluate(()=>window.__select('jupiter'));await step(page,10);
  for(const mode of [1,2,3,4]){await key(page,String(mode));await step(page,25);assert.equal((await state(page)).viewMode,mode);}
  results.cameraModes=true;report.results.regression=results;
 }finally{await context.close();}
}
async function depth(){
 const {page,context}=await fresh();
 try{
  await pauseWorld(page);await selectEuropa(page);await enter(page);
  await tap(page,'#europa-hypothesis-toggle');await tap(page,'#europa-replay');await resetClock(page);await step(page,180);
  await tap(page,'#europa-replay');await step(page,1);
  await render(page,'17-depth-near');
  const samples=await page.evaluate(()=>{
   const scene=window.__scene,c=window.__camera,controls=window.__controls,r=window.__renderer;
   let moon,group;scene.traverse(o=>{
    if(o.userData.bodyId==='europa'&&o.isMesh)moon=o;
    if(o.name==='europa-hypothesis-plume')group=o;
   });
   if(!moon||!group)throw Error('plume not present');
   const root=c.position.clone().fromArray(window.__dbgState().europa.camera.examplePoint);
   const n=root.clone().normalize();
   function measure(side){
    controls.dispatchEvent({type:'start'});
    c.position.copy(moon.localToWorld(n.clone().multiplyScalar(.105*side)));
    controls.target.copy(moon.getWorldPosition(c.position.clone()));
    c.up.set(0,1,0);c.lookAt(controls.target);c.updateMatrixWorld(true);
    controls.dispatchEvent({type:'change'});controls.update();c.updateMatrixWorld(true);
    const gl=r.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
    const a=new Uint8Array(w*h*4),b=new Uint8Array(w*h*4);
    group.visible=true;window.qaNativeRender.call(r,scene,c);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a);
    group.visible=false;window.qaNativeRender.call(r,scene,c);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,b);
    group.visible=true;let changed=0,maxDelta=0;
    for(let k=0;k<a.length;k+=4){let d=Math.max(Math.abs(a[k]-b[k]),Math.abs(a[k+1]-b[k+1]),Math.abs(a[k+2]-b[k+2]));
     if(d>2)changed++;maxDelta=Math.max(d,maxDelta);}
    return {changed,maxDelta,pixels:w*h,glError:gl.getError()};
   }
   return {near:measure(1),far:measure(-1)};
  });
  assert.ok(samples.near.changed>0,JSON.stringify(samples));
  assert.ok(samples.far.changed<=2,JSON.stringify(samples));
  assert.equal(samples.far.glError,0);
  await step(page,1);assert.equal(await page.locator('#europa-pin').isVisible(),false);
  await render(page,'18-depth-far');report.results.depth=samples;
 }finally{await context.close();}
}
function quantile(a,q){const values=[...a].sort((x,y)=>x-y);return values[Math.floor((values.length-1)*q)];}
async function performanceCheck(){
 const results=[];
 for(const config of [{width:1100,height:740,dpr:1},{width:390,height:844,dpr:2,mobile:true}]){
  const {page,context}=await fresh(config);
  try{
   await pauseWorld(page);await selectEuropa(page);await enter(page);await tap(page,'#europa-hypothesis-toggle');await tap(page,'#europa-replay');
   await resetClock(page);await step(page,90);
   const active=await render(page);
   async function block(){
    return page.evaluate(()=>{
     const r=window.__renderer,c=window.qaCamera;const times=[];
     for(let i=0;i<36;i++){
      const start=performance.now();window.qaTime+=1000/60;window.qaFrame(window.qaTime);
      window.qaNativeRender.call(r,window.__scene,c);
      times.push(performance.now()-start);
     }
     return times.slice(6);
    });
   }
   const on=[];
   for(let i=0;i<3;i++)on.push(...await block());
   await tap(page,'#europa-hypothesis-toggle');await step(page,2);
   const off=await render(page);
   const inactive=[];
   for(let i=0;i<3;i++)inactive.push(...await block());
   assert.equal(active.calls-off.calls,2);
   results.push({config,active,off,activeMedian:quantile(on,.5),activeP95:quantile(on,.95),
    offMedian:quantile(inactive,.5),offP95:quantile(inactive,.95),samplesPerState:on.length});
  }finally{await context.close();}
 }
 report.results.performance={results,description:'3×30 measured samples after 6 warmups per block; frame callback plus actual software WebGL draw submission (no GPU completion barrier).'};
}
const jobs={desktop,mobile,lifecycle,textures,regression,depth,performance:performanceCheck};
try{
 for(const name of sections){
  try{await jobs[name]();console.log('PASS',name);}
  catch(error){report.failures[name]=error.stack||String(error);console.error('FAIL',name,report.failures[name]);}
  await writeFile(output+'/results.json',JSON.stringify(report,null,2));
 }
 assert.deepEqual(report.failures,{});
 assert.deepEqual(report.errors,[]);
} finally {await writeFile(output+'/results.json',JSON.stringify(report,null,2));await browser.close();}
