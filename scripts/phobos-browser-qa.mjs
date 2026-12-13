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
const url = process.env.QA_URL || 'http://127.0.0.1:4196/';
const output = process.env.QA_OUTPUT_DIR || '/tmp/phobos-qa';
const baseline = process.env.QA_MODE === 'baseline';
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
const shot=(p,name)=>p.screenshot({path:join(output,name+'.jpg'),type:'jpeg',quality:87,animations:'disabled',timeout:35000});
async function newPage(context, stepped=false) {
  const p=await context.newPage(); p.setDefaultTimeout(25000);
  p.on('pageerror',e=>report.errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&new URL(r.url()).origin===new URL(url).origin)report.errors.push(`${r.status()} ${r.url()}`);});
  await p.addInitScript(stepped=>{
    localStorage.setItem('movingSolarSystem.intro.v1',JSON.stringify({seen:true}));
    localStorage.setItem('movingSolarSystem.audio.v1',JSON.stringify({enabled:false,volume:0}));
    if(!stepped)return;
    let renderer;
    Object.defineProperty(window,'__renderer',{configurable:true,get:()=>renderer,set(value){renderer=value;value.setAnimationLoop=callback=>{window.qaPhobosFrame=callback;};}});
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
    try {let now=Math.max(performance.now(),window.qaPhobosTime||0);
      for(let i=0;i<n;i++){r.render=render&&i===n-1?draw:()=>{}; now+=1000/60;window.qaPhobosFrame?.(now);}
      window.qaPhobosTime=now;return window.__dbgState();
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
const cases={};
cases.baseline=async(context)=>{
  const p=await newPage(context);
  await start(p);await chooseNativeBody(p,'mars', 'navigate');assert.equal((await state(p)).targetId,'mars');
  for(const mode of [2,3,4,1])await setView(p,mode);
  await shot(p,'mars-native');
  const pre=await state(p);
  await click(p,'#navBodies');await p.keyboard.down('ArrowRight');
  try{await wait(p,()=>window.__dbgState().input.turn===1);await hidden(p.locator('#selector'));
    await wait(p,h=>Math.abs(window.__dbgState().heading-h)>1e-5,pre.heading);
  }finally{await p.keyboard.up('ArrowRight');}
  assert.equal((await state(p)).input.turn,0);
  await click(p,'#exploration-open');await wait(p,()=>document.querySelector('[data-testid="exploration-screen"]')?.dataset.ready==='true');
  await chooseMars(p);await by(p,'recommend-observation').click();await visible(by(p,'mars-sunset-panel'));
  await shot(p,'mars-sunset');await by(p,'mars-sunset-exit').click();
  await by(p,'lesson-mars-seasons').click();await visible(by(p,'mars-seasons-panel'));await shot(p,'mars-seasons');
  await by(p,'mars-seasons-exit').click();await by(p,'exploration-journal-open').click();await visible(by(p,'journal-dialog'));await shot(p,'journal');
  await by(p,'journal-back').click();await by(p,'exploration-screen').locator('.exploration-back').click();await hidden(by(p,'exploration-screen'));
  assert.equal((await state(p)).targetId,'mars');
  await openGuide(p);
  const search=[];for(const [query,chapter]of [['워프','kuiper-navigation'],['화성','mars-seasons'],['아로코스','kuiper-navigation']])search.push(await queryGuide(p,query,chapter));
  await by(p,'rulebook-close').click();await hidden(by(p,'rulebook-dialog'));
  return {target:'mars',views:[1,2,3,4],firstDirectionKey:'ArrowRight',classes:['mars-sunset','mars-seasons'],journal:true,search};
};
cases.search=async(context)=>{
  const p=await newPage(context,true);await start(p,true,true);
  await openGuide(p);const frozen=await state(p);const searches=[];
  for(const [query,heading]of [['포보스','포보스에 직접 접근하기'],['Phobos','포보스에 직접 접근하기'],['화성의 위성','포보스에 직접 접근하기'],['스틱니','스틱니 충돌구 촬영하기'],['Stickney','스틱니 충돌구 촬영하기'],['서쪽에서 뜨는 달','포보스는 왜 서쪽에서 뜰까?'],['데이모스','포보스는 왜 서쪽에서 뜰까?'],['태양면 통과','태양 앞을 지나는 포보스']])searches.push(await queryGuide(p,query,'phobos-exploration',heading));
  searches.push(await queryGuide(p,'워프','kuiper-navigation','카이퍼 벨트 입구까지 워프'));
  await p.keyboard.press('ArrowUp');assert.equal((await state(p)).input.forward,0);
  await by(p,'rulebook-close').click();await hidden(by(p,'rulebook-dialog'));
  const resumed=await state(p);assert.equal(resumed.targetId,frozen.targetId);assert.equal(resumed.viewMode,frozen.viewMode);
  assert.deepEqual(resumed.shipPosition,frozen.shipPosition);return searches;
};
// The new integration scenarios below use ordinary menus and controls. Test
// fixtures, when present, are explicitly limited to placing a starting pose.
async function targetPhobos(p) {
  const prior=await state(p);
  await chooseNativeBody(p,'phobos','observe');
  if (await p.locator('#body-travel-skip').isVisible()) {
    await click(p,'#body-travel-skip');
    await step(p,2);
  }
  const browsed=await state(p);
  assert.equal(browsed.currentId,'phobos');assert.equal(browsed.targetId,prior.targetId,'Reading the Phobos card changed the navigation target');
  await visible(p.locator('#phobos-flight-target'));
  await click(p,'#phobos-flight-target');
  const chosen=await state(p);
  assert.equal(chosen.targetId,'phobos');
  assert.deepEqual(chosen.shipPosition,prior.shipPosition,'Goal selection moved the ship');
  assert.deepEqual(chosen.shipVelocity,prior.shipVelocity,'Goal selection reset the velocity');
  return {before:prior.targetId,browsed:browsed.targetId,after:chosen.targetId};
}
cases.flight=async context=>{
  const p=await newPage(context,true);await start(p,true,true);
  const assigned=await targetPhobos(p);
  const samples=[];
  const initial=await step(p,2);
  const moon=initial.targets.find(t=>t.id==='phobos');
  assert.equal(moon.parentId,'mars');assert.equal(initial.targets.find(t=>t.id==='deimos')?.parentId,'mars','Integrated Deimos target missing');
  for(const t of [0,4,8,12]){
    await p.evaluate(t=>window.__seek(t),t);
    const s=await state(p),m=s.targets.find(t=>t.id==='mars'),b=s.targets.find(t=>t.id==='phobos');
    const offset=b.center.map((x,i)=>x-m.center[i]);
    const axis=s.mars.axisWorld;
    const dot=offset.reduce((sum,v,i)=>sum+v*axis[i],0);
    assert.ok(Math.abs(dot)<1e-7,'Phobos left its host equatorial plane');
    samples.push({t,distance:Math.hypot(...offset),equatorError:dot,speed:b.velocity});
  }
  assert.ok(samples.every(x=>Math.abs(x.distance-samples[0].distance)<1e-8));
  const keys=[];
  for(const [key,axis,expected]of [['ArrowUp','forward',1],['ArrowDown','forward',-1],['ArrowLeft','turn',-1],['ArrowRight','turn',1]]){
    if(!await p.locator('#selector').isVisible())await click(p,'#navBodies');
    const before=await state(p);
    await p.keyboard.down(key);
    try{const entered=await state(p);assert.equal(entered.input[axis],expected);assert.equal(entered.targetId,'phobos');await hidden(p.locator('#selector'));
      const after=await step(p,15);
      assert.ok(axis==='turn'?Math.abs(after.heading-before.heading)>1e-6:delta(after.shipPosition,before.shipPosition)>1e-6);
      keys.push({key,axis,first:entered.input[axis],target:after.targetId});
    }finally{await p.keyboard.up(key);assert.equal((await state(p)).input[axis],0);}
  }
  await shot(p,'phobos-flight-target');
  return {assigned,samples,keys};
};
function overlap(a,b){return Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));}
async function controlsLayout(p){
  const result={};for(const id of ['phobos-native-optical','phobos-native-shutter','flight-pad','phobos-native-brake','phobos-native-precision']){
    const box=await p.locator('#'+id).boundingBox();assert.ok(box,`Missing visible control ${id}`);
    assert.ok(box.x>=-1&&box.y>=-1&&box.x+box.width<=p.viewportSize().width+1&&box.y+box.height<=p.viewportSize().height+1,`Clipped ${id} ${JSON.stringify(box)}`);result[id]=box;
    if(id!=='flight-pad')assert.ok(box.width>=43&&box.height>=43,`Small touch target ${id} ${JSON.stringify(box)}`);
  }
  assert.equal(overlap(result['phobos-native-shutter'],result['flight-pad']),0,'Shutter overlaps steering control');
  const lift=await p.locator('#flight-lift').boundingBox();assert.ok(lift);
  for(const id of ['phobos-native-optical','phobos-native-shutter','phobos-native-brake','phobos-native-precision'])assert.equal(overlap(result[id],lift),0,`${id} overlaps lift.`);
  for(const id of ['phobos-native-journal','phobos-native-help']) {const loc=p.locator('#'+id);await loc.scrollIntoViewIfNeeded();const box=await loc.boundingBox();assert.ok(box&&box.height>=43&&box.y>=-1&&box.y+box.height<=p.viewportSize().height+1);result[id]=box;}
  await p.locator('#phobos-native-brake').scrollIntoViewIfNeeded();return result;
}
async function rows(p){
  return p.evaluate(()=>new Promise((resolve,reject)=>{
    const q=indexedDB.open('solar-exploration');q.onerror=()=>reject(q.error);q.onsuccess=()=>{
      const db=q.result;if(!db.objectStoreNames.contains('observations')){db.close();resolve([]);return;}
      const read=db.transaction('observations','readonly').objectStore('observations').getAll();
      read.onsuccess=()=>{db.close();resolve(read.result.map(({id,bodyId,featureId,measurement,photo})=>({id,bodyId,featureId,scenario:measurement?.scenario,phobos:measurement?.phobos,marsMoons:measurement?.marsMoons,photoBytes:photo?.size??0})));};
      read.onerror=()=>{db.close();reject(read.error);};
    };
  }));
}
cases.mobile=async context=>{
  const p=await newPage(context,true);await start(p,true,true);await targetPhobos(p);
  await ensureOptics(p);await click(p,'#phobos-native-optical');await step(p,2);
  const layouts=[];
  for(const [width,height] of [[320,568],[390,844],[844,390]]){
    await p.setViewportSize({width,height});await p.waitForTimeout(150);await step(p,2);
    layouts.push({width,height,controls:await controlsLayout(p)});await shot(p,`mobile-optics-${width}x${height}`);
  }
  await p.setViewportSize({width:390,height:844});await step(p,2);
  const pad=await p.locator('#flight-pad').boundingBox(),lift=await p.locator('#flight-controls [data-lift="1"]').boundingBox();
  assert.ok(pad&&lift);
  const cdp=await context.newCDPSession(p);
  const a={x:pad.x+pad.width*.85,y:pad.y+pad.height*.5,id:1};
  const b={x:lift.x+lift.width*.5,y:lift.y+lift.height*.5,id:2};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a,b]});
  const combined=await state(p);assert.equal(combined.input.turn,1);assert.equal(combined.input.lift,1);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[a]});
  const afterRelease=await state(p);assert.equal(afterRelease.input.turn,0);assert.equal(afterRelease.input.lift,1);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  const released=await state(p);assert.deepEqual(released.input,{forward:0,turn:0,lift:0});
  return {layouts,twoContacts:combined.input,partialRelease:afterRelease.input,cancelled:released.input};
};
cases.sky=async context=>{
  const p=await newPage(context);await start(p,true);await chooseNativeBody(p,'mars', 'navigate');
  const before=await state(p);await click(p,'#exploration-open');
  await wait(p,()=>document.querySelector('[data-testid="exploration-screen"]')?.dataset.ready==='true');
  await chooseMars(p);await by(p,'lesson-mars-moons').click();await visible(by(p,'mars-moons-panel'));
  const time=async()=>Number(await by(p,'mars-moons-time').inputValue());
  const alt=async()=>Number(await by(p,'mars-moons-sky').getAttribute('data-altitude'));
  const readout=async()=>await by(p,'mars-moons-readout').innerText();
  const snapshots=[];
  for(const [moon,direction,other,expected]of [['phobos','west','east',4.24],['deimos','east','west',59.64]]){
    const original=await time();await by(p,'mars-moons-select-'+moon).click();assert.ok(Math.abs(await time()-original)<.001,'Switching moon changed the shared clock');
    await by(p,'mars-moons-predict-'+direction).click();
    await by(p,'mars-moons-rise').click();const rise=await time();assert.ok(Math.abs(await alt())<.01);assert.match(await readout(),direction==='west'?/서쪽/:/동쪽/);
    await by(p,'mars-moons-zenith').click();const peak=await time();assert.ok(Math.abs(await alt()-90)<.01);assert.match(await readout(),/머리 위/);
    await by(p,'mars-moons-set').click();const set=await time();assert.ok(Math.abs(await alt())<.01);assert.match(await readout(),other==='west'?/서쪽/:/동쪽/);
    assert.ok(Math.abs(set-rise-expected)<.1,'Incorrect visibility duration '+(set-rise));
    await by(p,'mars-moons-zenith').click();assert.ok(Math.abs(await time()-peak)<.002);
    snapshots.push({moon,rise,peak,set,visibilityHours:set-rise,direction});
  }
  // Both view renders remain on one time when tabs switch. Replaying then pausing
  // exercises actual native keyboard/modal ownership and gives a hidden phase.
  await by(p,'mars-moons-answer-wrong').click();assert.ok(await by(p,'mars-moons-save').isDisabled());
  await by(p,'mars-moons-answer-correct').click();await by(p,'mars-moons-save').click();
  await wait(p,()=>document.querySelector('[data-testid="mars-moons-save"]')?.textContent.includes('저장 완료'));
  const saved=(await rows(p)).find(r=>r.scenario==='mars-moons-v1');assert.ok(saved&&saved.marsMoons?.reason==='relative-speed');
  await shot(p,'mars-moons-sky');
  await by(p,'mars-moons-guide').click();await visible(by(p,'rulebook-dialog'));
  await by(p,'rulebook-close').click();await hidden(by(p,'rulebook-dialog'));
  await by(p,'mars-moons-journal').click();await visible(by(p,'journal-dialog'));
  await by(p,'journal-back').click();await hidden(by(p,'journal-dialog'));
  for(const [w,h] of [[320,568],[390,844],[844,390]]){
    await p.setViewportSize({width:w,height:h});await p.waitForTimeout(100);
    await shot(p,`sky-${w}x${h}`);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'Horizontal overflow');
    assert.ok(await by(p,'mars-moons-close').isVisible());
  }
  await by(p,'mars-moons-close').click();await hidden(by(p,'mars-moons-panel'));
  await by(p,'exploration-screen').locator('.exploration-back').click();await hidden(by(p,'exploration-screen'));
  const after=await state(p);assert.equal(after.targetId,before.targetId);assert.equal(after.viewMode,before.viewMode);
  return {snapshots,observationId:saved.id,backTarget:after.targetId};
};
cases.transit=async context=>{
  const p=await newPage(context);await start(p,false);await chooseMars(p);
  await by(p,'lesson-phobos-transit').click();await visible(by(p,'phobos-transit-panel'));
  const times=[],fractions=[];
  for(const event of ['first','max','last']){
    await by(p,'phobos-transit-'+event).click();
    const t=Number(await by(p,'phobos-transit-time').inputValue()),status=await by(p,'phobos-transit-status').innerText();
    const fraction=Number(status.match(/가림\s*([\d.]+)%/)?.[1]);assert.ok(Number.isFinite(fraction));
    times.push(t);fractions.push(fraction);await shot(p,'transit-'+event);
  }
  assert.ok(times[2]-times[0]>=25&&times[2]-times[0]<=40,'Unexpected transit duration');
  assert.ok(fractions[0]<1&&fractions[1]>1&&fractions[1]<100&&fractions[2]<1,'Wrong partial transit geometry');
  await by(p,'phobos-transit-max').click();const reference=await by(p,'phobos-transit-shadow').getAttribute('transform');
  await by(p,'phobos-transit-slow').click();assert.equal(await by(p,'phobos-transit-slow').getAttribute('aria-pressed'),'true');
  await by(p,'phobos-transit-play').click();await p.waitForTimeout(250);await by(p,'phobos-transit-play').click();
  await by(p,'phobos-transit-max').click();assert.equal(await by(p,'phobos-transit-shadow').getAttribute('transform'),reference,'Rewind changed silhouette');
  for(const [w,h]of [[320,568],[390,844],[844,390]]){
    await p.setViewportSize({width:w,height:h});await p.waitForTimeout(100);
    assert.equal(await by(p,'phobos-transit-shadow').getAttribute('transform'),reference);await shot(p,`transit-${w}x${h}`);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'Horizontal overflow');
  }
  if(!await by(p,'phobos-transit-save').isEnabled())await by(p,'phobos-transit-compare').click();
  await visible(by(p,'phobos-transit-flight'));
  await by(p,'phobos-transit-save').click();await wait(p,()=>document.querySelector('[data-testid="phobos-transit-save"]')?.textContent.includes('저장 완료'));
  const saved=(await rows(p)).find(r=>r.scenario==='phobos-transit-v1');assert.ok(saved&&saved.marsMoons?.kind==='solar-transit');assert.equal(saved.marsMoons.photoId,undefined);
  await by(p,'mars-moons-close').click();await hidden(by(p,'phobos-transit-panel'));
  return {times,fractions,photoId:saved.marsMoons.photoId??null,observationId:saved.id};
};
async function ensureOptics(p){for(let i=0;i<30;i++){await step(p,2,false);if(await p.locator('#phobos-native-optical').isVisible())return;await p.waitForTimeout(120);}await visible(p.locator('#phobos-native-optical'));}
async function pose(p,fixture){assert.equal(await p.evaluate(f=>window.__phobosQA?.(f),fixture),true,'Requires local VITE_PHOBOS_QA=1 and a safe fixture');await step(p,6,false);}
async function findPose(p,stage='rim',first=null){
  const result=await p.evaluate(({stage,first})=>{
    const node=window.__scene.getObjectByName('phobos-pds-shape');
    const plusY=window.__camera.position.clone().set(0,1,0);
    const zero=plusY.clone().setScalar(0);
    const saved=window.__newPhotoState;
    const failures={};
    const n=window.__renderer;const render=n.render;
    n.render=()=>{};
    function tick(count){let now=Math.max(performance.now(),window.qaPhobosTime||0);for(let i=0;i<count;i++){now+=1000/60;window.qaPhobosFrame?.(now);}window.qaPhobosTime=now;return window.__dbgState();}
    try{
      const times=first?[first.time]:[0,4,8,12,16,20,24,28,32,36];
      for(const time of times){
        if(!window.__phobosQA({positionLocal:[.10,0,0],time}))continue;
        tick(1);
        const s=window.__dbgState(),crater=zero.clone().fromArray(s.phobos.landmarks.center);
        const q=node.getWorldQuaternion(node.quaternion.clone());
        const dir=crater.clone().normalize().applyQuaternion(q);dir.y=0;dir.normalize();
        const inverse=q.clone().invert();
        const offsets=first?[first.angle+30,first.angle-30,first.angle+45,first.angle-45,first.angle+60,first.angle-60,first.angle+90]:[0,15,-15,30,-30,45,-45,60,-60];
        for(const angle of offsets)for(const distance of [.07,.085,.055,.10,.12]){
          const look=crater.clone();const worldDir=dir.clone().applyAxisAngle(plusY,angle*Math.PI/180);
          const localDir=worldDir.clone().applyQuaternion(inverse);
          const local=look.clone().addScaledVector(localDir,distance);
          const fixture={positionLocal:local.toArray(),lookAtLocal:look.toArray(),time,angle,distance};
          if(!window.__phobosQA(fixture))continue;
          const state=tick(25),assessment=state.phobos.opticalAssessment;
          const reason=assessment?.reason||'not-sampled';failures[reason]=(failures[reason]||0)+1;
          if(assessment?.evidence?.stage===stage && document.querySelector('#phobos-native-shutter')?.disabled===false)return {fixture,assessment,failures,viewFov:state.viewFov};
        }
      }
      return {failures};
    }finally{n.render=render;}
  },{stage,first});
  assert.ok(result.fixture,'No valid fixture: '+JSON.stringify(result));return result;
}
cases.probe=async context=>{
  const p=await newPage(context,true);await start(p,true,true);await targetPhobos(p);await step(p,12);
  await ensureOptics(p);await click(p,'#phobos-native-optical');await step(p,5);
  await pose(p,{positionLocal:[.10,0,0],time:0});
  for(let i=0;i<10;i++){await p.waitForTimeout(100);if((await step(p,2)).phobos.ready)break;}
  assert.ok((await state(p)).phobos.ready);
  const first=await findPose(p,'rim');await step(p,2);await shot(p,'probe-first');return first;
};
const firstFixture={positionLocal:[-.06877435108543525,.02295153835555251,-.09030723203388523],lookAtLocal:[-.02073784975843524,.0005517499157996438,-.02385616719579975],time:0,angle:0,distance:.085};
async function advanceUntil(p,predicate,description){for(let i=0;i<24;i++){await step(p,12,false);if(await predicate())return;await p.waitForTimeout(75);}throw new Error(description+' / '+JSON.stringify((await state(p)).phobos));}
async function capturePreview(p,name){await advanceUntil(p,()=>p.locator('#phobos-native-shutter').isEnabled(),'Shutter should be eligible');await step(p,2);await shot(p,name+'-hud');await click(p,'#phobos-native-shutter');await visible(by(p,'phobos-preview'));const image=by(p,'phobos-preview').locator('img');await wait(p,()=>{const img=document.querySelector('[data-testid="phobos-preview"] img');return img?.complete&&img.naturalWidth>0;});
  const encoded=await image.evaluate(async el=>{const bytes=await (await fetch(el.src)).arrayBuffer();return Array.from(new Uint8Array(bytes));});assert.ok(encoded.length>5000,'Empty optical photo');await writeFile(join(output,name+'.png'),Buffer.from(encoded));await shot(p,name+'-preview');return encoded.length;}
cases.photo=async context=>{
  const p=await newPage(context,true);let failedAsset=0;
  await p.route('**/assets/phobos/phobos-detail.webp',route=>{if(failedAsset++===0)return route.abort();return route.continue();});
  await start(p,true,true);await targetPhobos(p);await ensureOptics(p);await click(p,'#phobos-native-optical');await step(p,5);
  await pose(p,{positionLocal:[-.40,0,0],lookAtLocal:[0,0,0],time:0});await step(p,10);await shot(p,'behind-mars');
  assert.match(await p.locator('#phobos-navigation-hint').innerText(),/화성 뒤편/);
  await pose(p,firstFixture);
  await advanceUntil(p,async()=>(await state(p)).phobos.state==='failed','Expected forced asset failure');
  assert.ok(await p.locator('#phobos-native-shutter').isDisabled());await visible(p.locator('#phobos-native-retry'));await click(p,'#phobos-native-retry');
  await advanceUntil(p,async()=>(await state(p)).phobos.ready,'Expected recovered detail asset');
  const firstBytes=await capturePreview(p,'stickney-rim');
  // While the actual modal owns input, no flight shortcut can steal focus or
  // open a survey. Test keys against that app-state freeze without changing storage.
  const frozen=await state(p);await p.keyboard.press('ArrowUp');await p.keyboard.press('i');
  assert.ok(await by(p,'phobos-preview').isVisible());assert.equal((await state(p)).input.forward,0);assert.deepEqual((await state(p)).shipPosition,frozen.shipPosition);assert.ok(!await by(p,'exploration-screen').isVisible());
  // Fail one genuine write transaction, preserve the pending PNG, then retry.
  await p.evaluate(()=>{const put=IDBObjectStore.prototype.put;let once=true;IDBObjectStore.prototype.put=function(value,...args){const request=put.call(this,value,...args);if(once&&value?.bodyId==='phobos'&&value?.measurement?.scenario==='phobos-stickney-v1'){once=false;this.transaction.abort();}return request;};});
  await by(p,'phobos-preview').locator('[data-action="save"]').click();await wait(p,()=>document.querySelector('.preview-status')?.textContent.includes('다시 시도'));
  assert.equal((await rows(p)).filter(r=>r.bodyId==='phobos').length,0);
  await shot(p,'storage-retry');const retry=by(p,'phobos-preview').locator('[data-action="save"]');await retry.click();await hidden(by(p,'phobos-preview'));
  const first=(await rows(p)).find(r=>r.phobos?.stage==='rim');assert.ok(first&&first.photoBytes===firstBytes&&first.phobos.visibleRim>=14);
  await visible(p.locator('#phobos-native-first'));
  // The same location with an altered zoom must not satisfy the optional viewpoint.
  const beforeZoom=await state(p);await p.mouse.move(540,280);await p.mouse.wheel(0,-140);await step(p,36,false);
  assert.ok((await state(p)).viewFov<beforeZoom.viewFov,'Physical cockpit zoom did not change FOV');
  assert.ok(await p.locator('#phobos-native-shutter').isDisabled());assert.match((await state(p)).phobos.opticalAssessment?.reason||'',/옆으로|줌/);
  await p.mouse.wheel(0,140);await step(p,2);
  const secondPose=await findPose(p,'floor',firstFixture);await step(p,2);const secondBytes=await capturePreview(p,'stickney-floor');
  await by(p,'phobos-preview').locator('[data-action="save"]').click();await hidden(by(p,'phobos-preview'));
  const all=(await rows(p)).filter(r=>r.bodyId==='phobos');assert.equal(all.length,2);const second=all.find(r=>r.phobos?.stage==='floor');
  assert.equal(second.phobos.baselineId,first.id);assert.ok(second.phobos.shipAngle>=20&&second.phobos.directionAngle>=20&&second.phobos.visibleFloor>=3);assert.equal(second.photoBytes,secondBytes);
  await click(p,'#phobos-native-journal');await visible(by(p,'journal-dialog'));await shot(p,'phobos-journal');await by(p,'journal-back').click();await hidden(by(p,'journal-dialog'));
  // Full reload in the same user's isolated browser context (persistent IDB).
  await start(p,true,true);await targetPhobos(p);await ensureOptics(p);await click(p,'#phobos-native-optical');await step(p,2);await visible(p.locator('#phobos-native-first'));
  const restored=(await rows(p)).filter(r=>r.bodyId==='phobos');assert.equal(restored.length,2);assert.equal(restored.find(r=>r.id===first.id).photoBytes,firstBytes);assert.equal(restored.find(r=>r.id===second.id).photoBytes,secondBytes);
  await click(p,'#phobos-native-journal');await visible(by(p,'journal-dialog'));await shot(p,'phobos-journal-restored');await by(p,'journal-back').click();await hidden(by(p,'journal-dialog'));
  return {assetRequests:failedAsset,storageFailureRecovered:true,reloaded:true,first,second,secondFixture:secondPose.fixture};
};
const sections=(process.env.QA_SECTIONS||(baseline?'baseline':'flight,mobile,search,sky,transit,photo')).split(',');
try{
  for(const name of sections){
    assert.ok(cases[name],'Unknown case '+name);
    const mobile=name==='mobile';
    const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:720},deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'});
    try{report.results[name]=await cases[name](context);console.log('PASS',name,JSON.stringify(report.results[name]));}
    catch(error){report.failures[name]=String(error.stack||error);console.error('FAIL',name,report.failures[name]);
      await shot(context.pages().at(-1),name+'-failure').catch(()=>{});}
    finally{await context.close();await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');}
  }
}finally{report.finishedAt=new Date().toISOString();await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');await browser.close();}
if(Object.keys(report.failures).length||report.errors.length)process.exitCode=1;
