// Run the built preview in the same environment as Playwright. QA_MODE=baseline
// captures the existing Mars flow; QA_SECTIONS can select isolated integrated cases.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { chooseNativeBody } from './panel-qa-controls.mjs';

const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const url = process.env.QA_URL || 'http://127.0.0.1:4318/';
const output = process.env.QA_OUTPUT_DIR || '/tmp/deimos-captures';
const baseline = false;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2'] });
await mkdir(output,{recursive:true});
const report={commit:process.env.QA_COMMIT || execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  browser:browser.version(),url,baseline,results:{},failures:{},errors:[],startedAt:new Date().toISOString(),
  buildIndexSha256:await readFile(process.env.QA_BUILD_INDEX || new URL('../dist/index.html',import.meta.url)).then(data=>createHash('sha256').update(data).digest('hex'),()=>null),
  limitations:['Software WebGL Chromium / simulated mobile input. Physical Android GPU, Safari and real screen-reader speech remain unmeasured.']};
const by=(p,id)=>p.getByTestId(id);
const click=(p,s)=>p.locator(s).click();
const visible=l=>l.waitFor({state:'visible',timeout:30000});
const hidden=l=>l.waitFor({state:'hidden',timeout:30000});
const state=p=>p.evaluate(()=>window.__dbgState());
const wait=(p,fn,arg)=>p.waitForFunction(fn,arg,{timeout:30000});
const delta=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const shot=(p,name)=>p.screenshot({path:join(output,name+'.png'),type:'png',animations:'disabled',timeout:35000});
async function newPage(context, stepped=false) {
  const p=await context.newPage(); p.setDefaultTimeout(25000);
  p.on('pageerror',e=>report.errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&new URL(r.url()).origin===new URL(url).origin)report.errors.push(`${r.status()} ${r.url()}`);});
  await p.addInitScript(stepped=>{
    localStorage.setItem('movingSolarSystem.intro.v1',JSON.stringify({seen:true}));
    localStorage.setItem('movingSolarSystem.audio.v1',JSON.stringify({enabled:false,volume:0}));
    if(!stepped)return;
    let renderer;
    Object.defineProperty(window,'__renderer',{configurable:true,get:()=>renderer,set(value){renderer=value;value.setAnimationLoop=callback=>{window.qaDeimosFrame=callback;};}});
  },stepped);
  return p;
}
async function start(p, native=true, stepped=false) {
  assert.equal((await p.goto(url,{waitUntil:'domcontentloaded',timeout:90000})).status(),200);
  if(native) {
    await wait(p,()=>Boolean(window.__intro?.state().ready));
    await click(p,'#introGo'); await hidden(p.locator('#intro'));
    if(stepped)await step(p,3);
  } else {
    await click(p,'#intro-exploration');
    await wait(p,()=>document.querySelector('[data-testid="exploration-screen"]')?.dataset.ready==='true');
  }
  await p.waitForLoadState('networkidle',{timeout:90000});
}
async function step(p,n=1,render=true) {
  return p.evaluate(({n,render})=>{
    const r=window.__renderer; const draw=r.render;
    try {let now=Math.max(performance.now(),window.qaDeimosTime||0);
      for(let i=0;i<n;i++){r.render=render&&i===n-1?draw:()=>{}; now+=1000/60;window.qaDeimosFrame?.(now);}
      window.qaDeimosTime=now;return window.__dbgState();
    } finally{r.render=draw;}
  },{n,render});
}
async function chooseMars(p){
  const selector=by(p,'exploration-screen').getByRole('combobox',{name:'천체 선택'});
  if(!await selector.isVisible()) await by(p,'exploration-target-toggle').click();
  await selector.selectOption('mars');await visible(by(p,'lesson-mars-seasons'));
}
async function setView(p,mode){await p.locator('#viewport').focus();await p.keyboard.press(String(mode));await wait(p,x=>window.__dbgState().viewMode===x,mode);}
async function openGuide(p){
  if(!await p.locator('#rulebook-open').isVisible())await click(p,'#native-menu summary');
  await click(p,'#rulebook-open');await visible(by(p,'rulebook-dialog'));
}
async function queryGuide(p,query,expectedChapter,expectedHeading=null){
  const input=by(p,'rulebook-search');await input.fill(query);
  const chapter=by(p,'rulebook-chapter-'+expectedChapter);
  const name=await chapter.locator('.rb-chapter-name').textContent();
  const results=by(p,'rulebook-content').locator('.rb-search-result');
  const candidates=results.filter({has:p.locator('.rb-result-context').filter({hasText:name})});
  const hit=expectedHeading?candidates.filter({has:p.locator('strong').filter({hasText:expectedHeading})}):candidates;
  await visible(hit.first());const count=await results.count();await hit.first().click();
  await wait(p,id=>document.querySelector(`[data-testid="rulebook-chapter-${id}"]`)?.getAttribute('aria-current')==='page',expectedChapter);
  const heading=await p.evaluate(()=>document.activeElement?.textContent);
  if(expectedHeading)assert.equal(heading,expectedHeading);
  return {query,chapter:expectedChapter,heading,count};
}
async function rows(p){
  return p.evaluate(()=>new Promise((resolve,reject)=>{
    const q=indexedDB.open('solar-exploration');q.onerror=()=>reject(q.error);q.onsuccess=()=>{
      const db=q.result;if(!db.objectStoreNames.contains('observations')){db.close();resolve([]);return;}
      const read=db.transaction('observations','readonly').objectStore('observations').getAll();
      read.onsuccess=()=>{db.close();resolve(read.result.map(({id,bodyId,featureId,measurement,photo})=>({id,bodyId,featureId,scenario:measurement?.scenario,measurement,photoBytes:photo?.size??0})));};
      read.onerror=()=>{db.close();reject(read.error);};
    };
  }));
}
function overlap(a,b){return Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));}
async function controlsLayout(p){
  const result={};for(const id of ['deimos-native-optical','deimos-native-shutter','flight-pad','deimos-native-brake','deimos-native-precision']){
    const box=await p.locator('#'+id).boundingBox();assert.ok(box,`Missing visible control ${id}`);
    assert.ok(box.x>=-1&&box.y>=-1&&box.x+box.width<=p.viewportSize().width+1&&box.y+box.height<=p.viewportSize().height+1,`Clipped ${id} ${JSON.stringify(box)}`);result[id]=box;
    if(id!=='flight-pad')assert.ok(box.width>=43&&box.height>=43,`Small touch target ${id} ${JSON.stringify(box)}`);
  }
  assert.equal(overlap(result['deimos-native-shutter'],result['flight-pad']),0,'Shutter overlaps steering control');
  const lift=await p.locator('#flight-lift').boundingBox();assert.ok(lift);
  for(const id of ['deimos-native-optical','deimos-native-shutter','deimos-native-brake','deimos-native-precision'])assert.equal(overlap(result[id],lift),0,`${id} overlaps lift.`);
  for(const id of ['deimos-native-journal','deimos-native-help']) {const loc=p.locator('#'+id);await loc.scrollIntoViewIfNeeded();const box=await loc.boundingBox();assert.ok(box&&box.height>=43&&box.y>=-1&&box.y+box.height<=p.viewportSize().height+1);result[id]=box;}
  await p.locator('#deimos-native-brake').scrollIntoViewIfNeeded();return result;
}
async function targetDeimos(p) {
  const prior=await state(p);
  await chooseNativeBody(p,'deimos','observe');
  if (await p.locator('#body-travel-skip').isVisible()) {
    await click(p,'#body-travel-skip');
    await step(p,2);
  }
  const browsed=await state(p);
  assert.equal(browsed.currentId,'deimos');assert.equal(browsed.targetId,prior.targetId,'Reading the Deimos card changed the navigation target');
  await visible(p.locator('#deimos-flight-target'));
  await click(p,'#deimos-flight-target');
  const chosen=await state(p);
  assert.equal(chosen.targetId,'deimos');
  assert.deepEqual(chosen.shipPosition,prior.shipPosition,'Goal selection moved the ship');
  assert.deepEqual(chosen.shipVelocity,prior.shipVelocity,'Goal selection reset the velocity');
  return {before:prior.targetId,browsed:browsed.targetId,after:chosen.targetId};
}
const cases={};
const el=(p,suffix)=>p.locator('#deimos-native-'+suffix);
const visibleTarget=(p,id)=>visible(p.locator(id));
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const headingTo=(a,b)=>Math.atan2(a[0]-b[0],a[2]-b[2]);
const speed=v=>Math.hypot(...v);
const offset=(a,b)=>a.map((v,i)=>v-b[i]);
const plus=(a,b)=>a.map((v,i)=>v+b[i]);
const mul=(a,k)=>a.map(v=>v*k);
function body(s,id){const t=s.targets.find(x=>x.id===id);assert.ok(t,id+' missing');return t;}
async function ensureOptics(p){
  for(let i=0;i<50;i++){await step(p,2,false);if(await el(p,'optical').isVisible())return;await p.waitForTimeout(100);}
  await visible(el(p,'optical'));
}
async function enterOptics(p){await ensureOptics(p);await el(p,'optical').click();await step(p,3);}
async function pose(p,fixture){
  assert.equal(await p.evaluate(f=>window.__deimosQA?.(f),fixture),true,'Requires VITE_DEIMOS_QA=1 and a safe starting fixture: '+JSON.stringify(fixture));await step(p,6,false);
}
async function advanceUntil(p,predicate,desc,n=40){
  for(let i=0;i<n;i++){await step(p,12,false);if(await predicate())return;await p.waitForTimeout(70);}
  throw new Error(desc+': '+JSON.stringify((await state(p)).deimos));
}
async function capturePreview(p,name,touch=false){
  await advanceUntil(p,()=>el(p,'shutter').isEnabled(),'Shutter must become enabled');
  await step(p,2);await shot(p,name+'-hud');
  if(touch)await el(p,'shutter').tap();else await el(p,'shutter').click();await visible(by(p,'deimos-preview'));
  const img=by(p,'deimos-preview').locator('img');
  await wait(p,()=>{const img=document.querySelector('[data-testid="deimos-preview"] img');return img?.complete&&img.naturalWidth>0;});
  const encoded=await img.evaluate(async el=>Array.from(new Uint8Array(await (await fetch(el.src)).arrayBuffer())));
  assert.ok(encoded.length>5000);assert.deepEqual(encoded.slice(0,8),[137,80,78,71,13,10,26,10],'Not actual PNG');
  await writeFile(join(output,name+'-image.png'),Buffer.from(encoded));
  await shot(p,name+'-preview');return encoded.length;
}
function tangentFixtures(s,time,distance=.14){
  const m=body(s,'mars'), d=body(s,'deimos'), v=offset(d.center,m.center), D=speed(v);
  // Ship controls steer horizontally; use the exact tangent intersection
  // with the plane of the moon center. Directions are not camera-only shifts.
  const flat=Math.hypot(v[0],v[2]), alpha=Math.acos(Math.sqrt(D*D-m.radius*m.radius)/flat);
  if(!Number.isFinite(alpha))return [];
  const a=Math.atan2(v[0],v[2]);
  return [-1,1].map(side=>({time,distance,side,alpha,a,center:d.center,theta:a+side*alpha}));
}
function atAngle(f,angle,distance=f.distance,velocityLocal=[0,0,0]){
  const p=plus(f.center,[Math.sin(angle)*distance,0,Math.cos(angle)*distance]);
  return {time:f.time,positionWorld:p,lookAtWorld:f.center,velocityLocal};
}
function assess(s){return s.deimos.opticalAssessment;}
function tag(s){return assess(s)?.reason||'unknown';}
function fixtureState(s){return {simulation:s.simOrbit,viewMode:s.viewMode,position:s.shipPosition,velocity:s.shipVelocity,fov:s.viewFov,viewQuaternion:s.viewQuaternion,mars:body(s,'mars'),deimos:body(s,'deimos'),deimosQuaternion:s.deimos.quaternion,approach:s.deimos.approach,reading:s.deimos.reading,assessment:assess(s)};}
cases.flight=async context=>{
  const p=await newPage(context,true);await start(p,true,true);
  const assigned=await targetDeimos(p);const samples=[];
  for(const t of [0,4,8,12]){
    await p.evaluate(t=>window.__seek(t),t);const s=await state(p),m=body(s,'mars'),d=body(s,'deimos');
    const v=offset(d.center,m.center), dot=v.reduce((sum,x,i)=>sum+x*s.mars.axisWorld[i],0);
    assert.equal(d.parentId,'mars');assert.ok(Math.abs(dot)<1e-7);samples.push({t,distance:speed(v),equatorError:dot,velocity:d.velocity});
  }
  assert.ok(samples.every(x=>Math.abs(x.distance-samples[0].distance)<1e-7));
  const keys=[];
  for(const [key,axis,value] of [['ArrowUp','forward',1],['ArrowDown','forward',-1],['ArrowLeft','turn',-1],['ArrowRight','turn',1]]){
    if(!await p.locator('#selector').isVisible())await click(p,'#navBodies');const before=await state(p);
    await p.keyboard.down(key);try{const entered=await state(p);assert.equal(entered.input[axis],value);assert.equal(entered.targetId,'deimos');
      await hidden(p.locator('#selector'));const after=await step(p,15);
      assert.ok(axis==='turn'?Math.abs(after.heading-before.heading)>1e-6:delta(after.shipPosition,before.shipPosition)>1e-6);keys.push({key,value});
    }finally{await p.keyboard.up(key);assert.equal((await state(p)).input[axis],0);}
  }
  const views=[];for(const mode of [2,3,4,1]){await setView(p,mode);await step(p,2);const s=await state(p);assert.equal(s.targetId,'deimos');views.push(s.viewMode);}
  await shot(p,'flight');return {assigned,samples,keys,views};
};
// Probe only: choose a reproducible safe tangent pose. Real flight uses the
// written fixture and never calls the setter again; this search is not flight proof.
async function findFixture(p){
  const failures={};let tries=0;
  for(const time of [0,4,8,12,16,20,24,28,32,36,40,44,48,52,56,60,64,68,72]){
    await p.evaluate(t=>window.__seek(t),time);let s=await state(p);
    for(const d of [.13,.11,.16,.09,.20])for(const f of tangentFixtures(s,time,d)){
      for(const jitter of [0,.035,-.035,.07,-.07]){
        const fixture=atAngle(f,f.theta+jitter);
        if(!await p.evaluate(f=>window.__deimosQA?.(f),fixture))continue;
        ++tries;await step(p,35,false);
        if(tries===1)await advanceUntil(p,async()=>(await state(p)).deimos.ready,'Detail asset unavailable');
        const st=await state(p);const why=tag(st);failures[why]=(failures[why]||0)+1;
        if(await el(p,'shutter').isEnabled()){
          await step(p,1);return {fixture,tangent:f,jitter,tries,failures,snapshot:fixtureState(st)};
        }
      }
    }
  }
  throw new Error('No approved tangent fixture: '+JSON.stringify(failures));
}
const loadFixture=()=>readFile(process.env.QA_FIXTURE||join(output,'fixture.json'),'utf8').then(JSON.parse);
cases.probe=async context=>{
  const p=await newPage(context,true);await start(p,true,true);await targetDeimos(p);await enterOptics(p);
  const result=await findFixture(p);await writeFile(join(output,'fixture.json'),JSON.stringify(result,null,2)+'\n');await shot(p,'probe');
  return result;
};
cases.photo=async context=>{
  const p=await newPage(context,true);let requests=0;
  await p.route('**/assets/deimos/deimos-detail.webp',route=>{if(requests++===0)return route.abort();return route.continue();});
  await start(p,true,true);await targetDeimos(p);await enterOptics(p);
  const fx=await loadFixture(), f=fx.tangent, s=await state(p);const cases={};
  // Opposite side of Mars: choose a point outside its safety sphere.
  const m=fx.snapshot.mars,d=fx.snapshot.deimos;
  const outward=mul(offset(d.center,m.center),1/speed(offset(d.center,m.center)));
  const occluded={time:f.time,positionWorld:plus(m.center,mul(outward,-(m.radius+.35))),lookAtWorld:d.center};
  await pose(p,occluded);await step(p,5);await shot(p,'occluded');cases.occluded=fixtureState(await state(p));
  assert.ok(await el(p,'shutter').isDisabled(),'Occluded photograph allowed');assert.match(await p.locator('#deimos-navigation-hint').innerText(),/화성 뒤편/);
  const allMars=atAngle(f,f.a,.43),allSpace=atAngle(f,f.theta+f.side*.40,f.distance);
  await pose(p,allMars);
  await advanceUntil(p,async()=>(await state(p)).deimos.state==='failed','Forced detail request error');
  assert.ok(await el(p,'shutter').isDisabled());await visible(el(p,'retry'));await el(p,'retry').click();
  await advanceUntil(p,async()=>(await state(p)).deimos.ready,'Recovered detail asset');
  await p.mouse.move(540,280);await p.mouse.wheel(0,-200);await step(p,45);await shot(p,'mars-only');cases.marsOnly=fixtureState(await state(p));assert.ok(await el(p,'shutter').isDisabled());assert.equal(cases.marsOnly.assessment?.metrics?.marsBackground,32);
  await p.mouse.wheel(0,200);await pose(p,allSpace);await step(p,45);await shot(p,'space-only');cases.spaceOnly=fixtureState(await state(p));assert.ok(await el(p,'shutter').isDisabled());assert.equal(cases.spaceOnly.assessment?.metrics?.spaceBackground,32);
  await pose(p,{...fx.fixture,velocityLocal:[.15,.03,0]});await step(p,1);cases.fast=fixtureState(await state(p));assert.ok(await el(p,'shutter').isDisabled());
  await pose(p,fx.fixture);await step(p,45);assert.ok(await el(p,'shutter').isEnabled(),'Mixed approved fixture failed');
  // Former cockpit zoom changes projected size, not relative world positions.
  const pre=fixtureState(await state(p));await p.mouse.move(540,280);await p.mouse.wheel(0,-80);await step(p,35,false);
  cases.zoom=fixtureState(await state(p));assert.deepEqual(cases.zoom.position,pre.position);assert.ok(cases.zoom.fov!==pre.fov);
  await p.mouse.wheel(0,80);await pose(p,fx.fixture);await step(p,45);
  for(const mode of [2,3,4]){await setView(p,mode);await step(p,4);assert.ok(!await el(p,'shutter').isVisible()||await el(p,'shutter').isDisabled(),'External camera allowed shutter');}
  await setView(p,1);await pose(p,fx.fixture);
  await advanceUntil(p,()=>el(p,'shutter').isEnabled(),'Mixed shutter after restoring cockpit');await step(p,2);await shot(p,'mixed');cases.mixed=fixtureState(await state(p));
  const photoBytes=await capturePreview(p,'mixed');await shot(p,'mixed');
  const frozen=await state(p);await p.keyboard.press('ArrowUp');await p.keyboard.press('i');
  assert.ok(await by(p,'deimos-preview').isVisible());assert.equal((await state(p)).input.forward,0);assert.deepEqual((await state(p)).shipPosition,frozen.shipPosition);
  await p.setViewportSize({width:844,height:390});await p.setViewportSize({width:1280,height:720});assert.ok(await by(p,'deimos-preview').isVisible());
  await p.evaluate(()=>{const put=IDBObjectStore.prototype.put;let once=true;IDBObjectStore.prototype.put=function(value,...args){const request=put.call(this,value,...args);if(once&&value?.bodyId==='deimos'&&value?.photo){once=false;this.transaction.abort();}return request;};});
  await by(p,'deimos-preview').locator('[data-action="save"]').click();await wait(p,()=>document.querySelector('.preview-status')?.textContent.includes('다시 시도'));
  assert.equal((await rows(p)).filter(r=>r.bodyId==='deimos').length,0);await shot(p,'storage-retry');
  const save=by(p,'deimos-preview').locator('[data-action="save"]');
  await save.evaluate(e=>{e.click();e.click();});await hidden(by(p,'deimos-preview'));
  const stored=(await rows(p)).filter(r=>r.bodyId==='deimos');assert.equal(stored.length,1);assert.equal(stored[0].photoBytes,photoBytes);
  await el(p,'journal').click();await visible(by(p,'journal-dialog'));await visible(by(p,'journal-dialog').locator('.journal-detail'));await wait(p,()=>{const img=document.querySelector('.journal-detail img');return img?.complete&&img.naturalWidth>0;});await shot(p,'journal');await by(p,'journal-back').click();await by(p,'journal-back').click();await hidden(by(p,'journal-dialog'));
  await start(p,true,true);await targetDeimos(p);await enterOptics(p);
  const restored=(await rows(p)).filter(r=>r.bodyId==='deimos');assert.equal(restored.length,1);assert.deepEqual(restored[0],stored[0]);
  await el(p,'journal').click();await visible(by(p,'journal-dialog'));await visible(by(p,'journal-dialog').locator('.journal-detail'));await wait(p,()=>{const img=document.querySelector('.journal-detail img');return img?.complete&&img.naturalWidth>0;});await shot(p,'journal-restored');
  return {assetRequests:requests,storageFailureRecovered:true,reloaded:true,photoBytes,stored:stored[0],cases};
};
// The optical model is judged from a frozen simulation clock, but the actual
// flight physics, speed profiles, rotation, collision, and shutter run as usual.
// Steering sends the same keys/touch contacts as players; no position setters
// are called after each manual scenario's one starting fixture.
async function pilot(context,p,touch,log){
  const cdp=touch?await context.newCDPSession(p):null;
  return async(key,n)=>{
    const before=await state(p);
    const [axis,v]=({ArrowRight:['turn',1],ArrowLeft:['turn',-1],ArrowUp:['forward',1],ArrowDown:['forward',-1]})[key];
    if(touch){
      const b=await p.locator('#flight-pad').boundingBox();assert.ok(b);
      const pos={x:b.x+b.width*(axis==='turn'?.5+v*.35:.5),y:b.y+b.height*(axis==='forward'?.5-v*.35:.5),id:1};
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pos]});
    }else await p.keyboard.down(key);
    let after;
    try{assert.equal((await state(p)).input[axis],v);after=await step(p,n,false);}
    finally{if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await p.keyboard.up(key);}
    assert.equal((await state(p)).input[axis],0);
    const settled=await step(p,12,false);
    assert.ok(settled.clearance>=-.0001,'Flight breached actual safety boundary');
    log.push({key,n,before:before.shipPosition,after:after.shipPosition,settled: settled.shipPosition,headingBefore:before.heading,headingAfter:settled.heading,relativeSpeed:settled.relativeSpeed,clearance:settled.clearance});
    return settled;
  };
}
async function turnTo(p,pulse,target){
  for(let i=0;i<70;i++){
    const s=await state(p),err=wrap(target-s.heading);
    if(Math.abs(err)<.010)return;
    await pulse(err>0?'ArrowLeft':'ArrowRight',Math.max(1,Math.min(50,Math.round(Math.abs(err)*60/(Math.PI*.5)))));
  }
  throw new Error('Could not aim heading with ordinary controls: '+target+' / '+(await state(p)).heading);
}
async function moveTo(p,pulse,target){
  for(let i=0;i<100;i++){
    const s=await state(p),gap=delta(s.shipPosition,target);
    if(gap<.0045)return;
    await turnTo(p,pulse,headingTo(s.shipPosition,target));
    await pulse('ArrowUp',Math.max(1,Math.min(90,Math.round(gap/.06*60*.75))));
  }
  throw new Error('Could not reach tangent by actual manual steering; position: '+(await state(p)).shipPosition+' vs '+target);
}
async function manual(context,touch){
  const p=await newPage(context,true);await start(p,true,true);
  // Search as a new user before assigning the goal and approach.
  await openGuide(p);await queryGuide(p,'데이모스','deimos-exploration','데이모스에 직접 접근하기');await by(p,'rulebook-close').click();
  await targetDeimos(p);await enterOptics(p);
  const fx=await loadFixture(),f=fx.tangent;
  const initial=atAngle(f,touch?f.theta+f.side*.5:f.a,.37);
  await pose(p,initial);await advanceUntil(p,async()=>(await state(p)).deimos.ready,'Manual start detail ready');
  await step(p,35);const startState=fixtureState(await state(p));
  await shot(p,touch?'manual-mobile-start':'manual-desktop-start');
  assert.ok(await el(p,'shutter').isDisabled(),'Starting pose must not be already approved');
  const log=[],pulse=await pilot(context,p,touch,log);
  await moveTo(p,pulse,fx.fixture.positionWorld);
  // An actual hold-to-brake in the native rail after the approach.
  const brake=el(p,'brake'),box=await brake.boundingBox();assert.ok(box);
  if(touch){const cdp=await context.newCDPSession(p);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2,id:2}]});assert.equal(await brake.getAttribute('aria-pressed'),'true');await step(p,20,false);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  else{await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();assert.equal(await brake.getAttribute('aria-pressed'),'true');await step(p,20,false);await p.mouse.up();}
  assert.equal(await brake.getAttribute('aria-pressed'),'false');
  const s=await state(p);await turnTo(p,pulse,headingTo(s.shipPosition,f.center));
  await step(p,40);await shot(p,touch?'manual-mobile-approach':'manual-desktop-approach');
  await advanceUntil(p,()=>el(p,'shutter').isEnabled(),'Manual heading reached, but actual composition was not approved');
  const reached=fixtureState(await state(p));const bytes=await capturePreview(p,touch?'manual-mobile':'manual-desktop',touch);
  const save=by(p,'deimos-preview').locator('[data-action="save"]');if(touch)await save.tap();else await save.click();
  await hidden(by(p,'deimos-preview'));const stored=(await rows(p)).filter(r=>r.bodyId==='deimos');
  assert.equal(stored.length,1);assert.equal(stored[0].photoBytes,bytes);assert.ok(delta(startState.position,reached.position)>.03,'No meaningful flight displacement');
  return {fixtureCalls:1,input:touch?'emulated touchscreen':'keyboard',start:startState,reached,log,stored:stored[0]};
}
cases['manual-desktop']=context=>manual(context,false);
cases['manual-mobile']=context=>manual(context,true);
cases.mobile=async context=>{
  const p=await newPage(context,true);await start(p,true,true);await targetDeimos(p);await enterOptics(p);
  const layouts=[];
  for(const [width,height]of [[320,568],[390,844],[844,390]]){
    await p.setViewportSize({width,height});await p.waitForTimeout(150);await step(p,2);
    layouts.push({width,height,controls:await controlsLayout(p)});
    await shot(p,'mobile-'+width+'x'+height);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  }
  await p.setViewportSize({width:390,height:844});await step(p,2);
  const pad=await p.locator('#flight-pad').boundingBox(),lift=await p.locator('#flight-controls [data-lift="1"]').boundingBox();assert.ok(pad&&lift);
  const cdp=await context.newCDPSession(p),a={x:pad.x+pad.width*.85,y:pad.y+pad.height*.5,id:1},b={x:lift.x+lift.width*.5,y:lift.y+lift.height*.5,id:2};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a,b]});
  const combined=(await state(p)).input;assert.equal(combined.turn,1);assert.equal(combined.lift,1);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[a]});
  const partial=(await state(p)).input;assert.equal(partial.turn,0);assert.equal(partial.lift,1);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});assert.deepEqual((await state(p)).input,{forward:0,turn:0,lift:0});
  const brake=el(p,'brake'),bb=await brake.boundingBox();const brakeContact={x:bb.x+bb.width/2,y:bb.y+bb.height/2,id:3};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a,brakeContact]});
  assert.equal((await state(p)).input.turn,1);assert.equal(await brake.getAttribute('aria-pressed'),'true');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[a]});
  assert.equal((await state(p)).input.turn,0);assert.equal(await brake.getAttribute('aria-pressed'),'true');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});assert.equal(await brake.getAttribute('aria-pressed'),'false');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});assert.equal((await state(p)).input.turn,1);
  await p.setViewportSize({width:844,height:390});await step(p,2);assert.deepEqual((await state(p)).input,{forward:0,turn:0,lift:0});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  await p.keyboard.down('ArrowUp');assert.equal((await state(p)).input.forward,1);await p.evaluate(()=>window.dispatchEvent(new Event('blur')));
  await p.keyboard.up('ArrowUp');assert.deepEqual((await state(p)).input,{forward:0,turn:0,lift:0});
  return {layouts,combined,partial,simultaneousSteerAndBrake:true,rotationAndBlurCleared:true};
};
cases.search=async context=>{
  const p=await newPage(context,true);await start(p,true,true);await targetDeimos(p);const frozen=await state(p);
  await openGuide(p);const queries=[['데이모스','데이모스에 직접 접근하기'],['Deimos','데이모스에 직접 접근하기'],['화성의 바깥 위성','데이모스에 직접 접근하기'],['데이모스 목표 지정','데이모스에 직접 접근하기'],['데이모스 촬영','화성 가장자리에 걸쳐 찍기 · 저장한 사진 열기'],['화성 가장자리','화성 가장자리에 걸쳐 찍기 · 저장한 사진 열기'],['화성 배경 사진','화성 가장자리에 걸쳐 찍기 · 저장한 사진 열기'],['데이모스 일지','화성 가장자리에 걸쳐 찍기 · 저장한 사진 열기'],['같은 지형 다른 빛','조명 전환과 실제 관측 사진 비교'],['데이모스 그림자','조명 전환과 실제 관측 사진 비교'],['하이라이즈','조명 전환과 실제 관측 사진 비교'],['HiRISE','조명 전환과 실제 관측 사진 비교'],['한 솔 뒤','같은 시각의 하늘과 두 위성 비교'],['같은 현지 시각','같은 시각의 하늘과 두 위성 비교'],['데이모스 뜨는 방향','같은 시각의 하늘과 두 위성 비교'],['화성의 두 달','같은 시각의 하늘과 두 위성 비교']];
  const results=[];for(const [q,h]of queries)results.push(await queryGuide(p,q,'deimos-exploration',h));
  results.push(await queryGuide(p,'워프','kuiper-navigation','카이퍼 벨트 입구까지 워프'));
  await p.keyboard.press('ArrowUp');assert.equal((await state(p)).input.forward,0);
  await by(p,'rulebook-close').click();await hidden(by(p,'rulebook-dialog'));
  const resumed=await state(p);assert.deepEqual(resumed.shipPosition,frozen.shipPosition);assert.equal(resumed.targetId,frozen.targetId);assert.equal(resumed.viewMode,frozen.viewMode);
  await enterOptics(p);await el(p,'help').click();await visible(by(p,'rulebook-dialog'));
  assert.match(await by(p,'rulebook-content').innerText(),/화성 가장자리에 걸쳐 찍기/);
  await by(p,'rulebook-close').click();
  return results;
};
cases.lifecycle=async context=>{
  const p=await newPage(context,true);await start(p,true,true);await targetDeimos(p);await enterOptics(p);
  const fx=await loadFixture();await pose(p,fx.fixture);await advanceUntil(p,()=>el(p,'shutter').isEnabled(),'Initial shutter');
  const before=await state(p);await p.keyboard.down('ArrowLeft');assert.equal((await state(p)).input.turn,-1);
  await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});
  assert.deepEqual((await state(p)).input,{forward:0,turn:0,lift:0});assert.ok(await el(p,'shutter').isDisabled());
  await p.keyboard.up('ArrowLeft');await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
  await advanceUntil(p,()=>el(p,'shutter').isEnabled(),'Visibility recovery');
  const ok=await p.evaluate(()=>{const gl=window.__renderer.getContext(),ext=gl.getExtension('WEBGL_lose_context');if(!ext)return false;window.qaContext=ext;ext.loseContext();return true;});
  assert.ok(ok);await wait(p,()=>window.__renderer.getContext().isContextLost());await p.waitForTimeout(100);
  // A lost context cannot generate a pending record, even if the app has not
  // yet had an animation frame to refresh its shutter visuals.
  await el(p,'shutter').evaluate(e=>e.click());assert.ok(!await by(p,'deimos-preview').isVisible());assert.equal((await rows(p)).length,0);
  await p.evaluate(()=>{window.qaContext.restoreContext();delete window.qaContext;});await wait(p,()=>!window.__renderer.getContext().isContextLost());
  await p.waitForTimeout(650);await advanceUntil(p,()=>el(p,'shutter').isEnabled(),'Context recovery');assert.deepEqual((await state(p)).shipPosition,before.shipPosition);
  const photoBytes=await capturePreview(p,'context-restored');assert.ok(photoBytes>5000);
  await by(p,'deimos-preview').locator('[data-action="again"]').click();assert.ok(!await by(p,'deimos-preview').isVisible());assert.equal((await rows(p)).length,0);
  return {visibilityRestored:true,contextLostAndRestored:true,shipPositionPreserved:true,pngAfterRestore:photoBytes,unsavedDiscard:true};
};
const sections=(process.env.QA_SECTIONS||'flight,probe,photo,manual-desktop,mobile,manual-mobile,search,lifecycle').split(',');
try{
  for(const name of sections){
    assert.ok(cases[name],'Unknown case '+name);
    const mobile=name==='mobile'||name==='manual-mobile';
    const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:720},deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'});
    try{report.results[name]=await cases[name](context);console.log('PASS',name,JSON.stringify(report.results[name]));}
    catch(error){report.failures[name]=String(error.stack||error);console.error('FAIL',name,report.failures[name]);
      await shot(context.pages().at(-1),name+'-failure').catch(()=>{});}
    finally{await context.close();await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');}
  }
}finally{report.finishedAt=new Date().toISOString();await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');await browser.close();}
if(Object.keys(report.failures).length||report.errors.length)process.exitCode=1;
