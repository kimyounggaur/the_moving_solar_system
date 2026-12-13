// Run against a production build. QA_SECTIONS accepts comma-separated case IDs,
// QA_DISABLED_URL a build with VITE_EXPLORATION_ENABLED=0. No app dependencies.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { selectExplorationTool } from './panel-qa-controls.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.QA_URL || 'http://127.0.0.1:4197';
const out = process.env.QA_OUTPUT_DIR || '/tmp/intro-qa-final';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
await mkdir(out, { recursive: true });
const report = { url: base, browser: browser.version(), timestamp: new Date().toISOString(),
  results: {}, failures: {}, limitations: ['Browser emulation; requires separate physical GPU/device, OS screen-reader and classroom checks.'] };
const pilot = '#introGo', survey = '#intro-exploration';
const mountChunk = /\/(?:mount-[^/?]+\.js|src\/exploration\/mount\.tsx)(?:\?|$)/;
const COMMON_MS=8000, PILOT_MS=1200;
const introKey = 'movingSolarSystem.intro.v1';
const audioKey = 'movingSolarSystem.audio.v1';
const state = p => p.evaluate(() => window.__intro.state());
const game = p => p.evaluate(() => {
  const { targetId, viewMode, viewFov, input, shipPosition, audio, introLanding } = window.__dbgState();
  return { targetId, viewMode, viewFov, input, shipPosition, audio, introLanding };
});
const shot = (p, name) => p.screenshot({ path: join(out, name+'.png'), timeout: 30000, scale: 'css' });
const wait = (page, predicate, arg, timeout = 35000) => page.waitForFunction(predicate,arg,{polling:50,timeout});
const ready = page => wait(page, () => Boolean(window.__intro?.state?.().ready) &&
  document.querySelector('#introGo.show:enabled') !== null);
const settled = p => wait(p, () => ['idle','still'].includes(window.__intro?.state?.().phase));
const liveIdle = p => wait(p, () => window.__intro?.state?.().phase === 'idle' && window.__intro.state().drawCount>0);
const seek = async (p,ms) => {
  await p.evaluate(t => window.__dissolveTo(t/8000),ms);
  await wait(p,t=>Math.abs(window.__intro.state().commonMs-t)<1,ms);
  return state(p);
};
const introGone = p => p.locator('#intro').waitFor({state:'detached',timeout:35000});
const screenReady = p => p.locator('[data-testid="exploration-screen"][data-ready="true"]').waitFor({timeout:35000});
const cases = {};
let contexts = [];
let errors = [];
async function tab(options = {}) {
  const { width=660, height=440, dpr=1, reduced='no-preference', touch=false, init, initArg, url=base, route, startup=()=>{} } = options;
  const ctx = await browser.newContext({viewport:{width,height}, deviceScaleFactor:dpr, reducedMotion:reduced, hasTouch:touch, isMobile:touch});
  contexts.push(ctx);
  const p = await ctx.newPage();
  p.setDefaultTimeout(18000);
  p.on('pageerror', e => errors.push(e.message));
  if(init) await p.addInitScript(init, initArg);
  if(route) await route(p);
  await startup(p);
  assert.equal((await p.goto(url,{waitUntil:'domcontentloaded',timeout:90000})).status(),200);
  return p;
}
async function clickEntry(p, button) {
  await ready(p);
  await p.locator(button).click({timeout:20000});
  await introGone(p);
}
async function checkPilot(p) {
  const s=await game(p);
  assert.equal(s.targetId,'moon'); assert.equal(s.viewMode,1); assert.equal(s.viewFov,50);
  assert.deepEqual(s.input,{forward:0,turn:0,lift:0});
  return s;
}
function seed(value) {
  for(const [key,item] of Object.entries(value))localStorage.setItem(key,JSON.stringify(item));
}
async function recordIds(p) {
  return p.evaluate(async () => {
    if(!(await indexedDB.databases()).some(x=>x.name==='solar-exploration'))return [];
    return new Promise((resolve,reject)=>{
      const open=indexedDB.open('solar-exploration');open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{const db=open.result;
        if(!db.objectStoreNames.contains('observations')){db.close();return resolve([]);}
        const rows=db.transaction('observations').objectStore('observations').getAllKeys();
        rows.onerror=()=>{db.close();reject(rows.error);};rows.onsuccess=()=>{db.close();resolve(rows.result);};
      };
    });
  });
}
function releaseGate(){
  let proceed;
  const done = new Promise(resolve=>{proceed=resolve;});
  return {done,proceed};
}
function holdAsset(pattern, gate) {
  return async p=>{await p.route(pattern,async route=>{await gate.done;await route.continue().catch(()=>{});});};
}
cases.A01 = async () => {
  const p=await tab({width:480,height:320});
  await ready(p);await liveIdle(p);
  const atRest=await state(p);
  assert.equal(atRest.commonMs,COMMON_MS);
  assert.equal(atRest.rafPending,true);
  assert.equal((await game(p)).audio.contextCount,0);
  await p.waitForTimeout(1000);
  const moving=await state(p);
  assert.ok(moving.drawCount>atRest.drawCount,'Idle must continue painting while visible');
  assert.ok(moving.spinMs>atRest.spinMs,'Idle Moon clock must progress');
  await wait(p,()=>window.__intro.state().spinMs>=12000);
  await wait(p,()=>Array.from(document.querySelectorAll('#intro-labels span')).every(el=>Number(getComputedStyle(el).opacity)<=.01));
  const labelsFaded=true;
  const frames=[];
  for(const [name,at] of [['000',0],['060',600],['240',2400],['330',3300],['465',4650],['800',8000]]) {
    await seek(p,at);
    frames.push(await shot(p,'A01-'+name));
  }
  assert.ok(frames.some(b=>!b.equals(frames.at(-1))),'Common keyframes are identical');
  const frozen=await state(p);
  await p.waitForTimeout(1000);
  const final=await state(p);
  assert.equal(final.rafPending,false,'QA seek freezes only the sampled shot');
  assert.equal(final.drawCount,frozen.drawCount);
  assert.equal(await p.locator('#intro').count(),1);
  return {duration:atRest.commonMs,events:atRest.events,visibleIdleFrames:[atRest.drawCount,moving.drawCount],frameBytes:frames.map(x=>x.length),autoAudio:false,labelsFaded};
};
cases.A02 = async () => {
  const evidence=[];
  for(const duration of [800,5000]){
    const gate=releaseGate();const p=await tab({route:holdAsset('**/assets/tiers/sun.512.*.webp',gate)});
    await wait(p,()=>typeof window.__intro?.state==='function');
    await p.waitForTimeout(duration);
    assert.equal((await state(p)).ready,false);assert.equal(await p.locator(pilot).isEnabled(),false);
    const before=await state(p);gate.proceed();await ready(p);
    assert.equal(await p.locator(survey).isEnabled(),true);
    evidence.push({delay:duration,before:before.commonMs,atReady:(await state(p)).commonMs});
    await p.context().close();
  }
  // The decoration failure must not release a still-pending game boot.
  const gate=releaseGate();
  const broken=await tab({route:async p=>{
    await p.route('**/assets/system/tex/moon.webp',route=>route.abort());
    await holdAsset('**/assets/tiers/sun.512.*.webp',gate)(p);
  }});
  await wait(broken,()=>window.__intro?.state?.().decorationFailed===true);
  assert.equal((await state(broken)).ready,false);assert.equal(await broken.locator(pilot).isEnabled(),false);
  gate.proceed();await ready(broken);
  evidence.push({decorationFailureBeforeGameReady:true});
  assert.ok(evidence[0].atReady<COMMON_MS,'Fast gate should open during common motion');
  assert.ok(evidence[1].before>=0 && evidence[1].before<3300,'Slow texture gate must hold the pre-sunrise act: '+JSON.stringify(evidence[1]));
  return evidence;
};
cases.A03 = async () => {
  const evidence=[];
  for(const id of [pilot,survey]){
    const p=await tab();
    await ready(p);
    await wait(p,()=>window.__intro.state().commonMs>=900);
    await p.evaluate(selector=>{
      const button=document.querySelector(selector);
      button.addEventListener('click',()=>{window.__qaAtClick=window.__intro.state().commonMs;},{capture:true,once:true});
    },id);
    await p.locator(id).click();await introGone(p);
    if(id===pilot)await checkPilot(p);else await screenReady(p);
    const result=await state(p), clicked=await p.evaluate(()=>window.__qaAtClick);
    assert.ok(clicked<COMMON_MS,'Entry must be early: '+clicked);
    assert.ok(Math.abs(result.commonMs-clicked)<130,'Branch must not seek common to a different keyframe');
    evidence.push({route:result.route,clicked,held:result.commonMs,events:result.events});
    await p.context().close();
  }
  return evidence;
};
cases.A04 = async () => {
  const p=await tab();await ready(p);await settled(p);
  await p.evaluate(()=>{
    const samples=window.__qaTiming=[];
    function sample(t){samples.push(t);if(!window.__intro.state().publications)requestAnimationFrame(sample);}
    requestAnimationFrame(sample);
  });
  await p.locator(pilot).click();await introGone(p);
  const final=await state(p);await checkPilot(p);
  const t=final.events;assert.ok(t['interactive']>=t['entry-accepted']);
  assert.equal(final.branchMs,PILOT_MS);assert.equal(final.phase,'published');
  assert.equal(await p.locator('#cockpit-frame:not([hidden])').count(),1);
  const traces=await p.evaluate(()=>window.__qaTiming);const gaps=traces.slice(1).map((v,i)=>v-traces[i]);
  const elapsed=t.interactive-t['entry-accepted'];
  const targetMs=PILOT_MS+2*1000/60;
  return {branchMs:final.branchMs,clock:t,elapsed,frameGapsMs:gaps,targetAt60HzMs:targetMs,
    meets60HzWallClockTarget:elapsed<=targetMs,device:'Chromium with software WebGL'};
};

// Freeze only scheduled requestAnimationFrame work after each observability
// event. It lets Playwright capture two real composited frames at the SAME
// simulation instant even when the CI GPU is slow.
function freezePresentation(){
  let blocked=false;const waiting=[];
  const native=requestAnimationFrame.bind(window);
  window.requestAnimationFrame=fn=>native(time=>{if(blocked)waiting.push(fn);else fn(time);});
  window.__qaFrames={};window.__qaThaw=()=>{blocked=false;waiting.splice(0).forEach(fn=>window.requestAnimationFrame(fn));};
  for(const event of ['solar:intro-terminal-frame','solar:intro-first-native-frame']){
    document.addEventListener(event,()=>{
      const s=window.__dbgState();
      window.__qaFrames[event]={t:performance.now(),position:s.shipPosition,fov:s.viewFov,
        landing:s.introLanding,mode:s.viewMode,input:s.input,time:s.solar.time,phase:window.__intro.state().phase};
      blocked=true;
    },{once:true});
  }
}
async function comparePixels(p,first,second,center,diameter) {
  return p.evaluate(async ({a,b,center,diameter})=>{
    const bitmap=async bytes=>{
      const data=Uint8Array.from(atob(bytes),s=>s.charCodeAt(0));
      return createImageBitmap(new Blob([data],{type:'image/png'}));
    };
    const read=async bytes=>{
      const image=await bitmap(bytes),canvas=new OffscreenCanvas(image.width,image.height);
      const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);image.close();
      return {data:ctx.getImageData(0,0,canvas.width,canvas.height).data,width:canvas.width,height:canvas.height};
    };
    const left=await read(a),right=await read(b);let diff=0, count=0,lit=0, bright=0;
    const radius=Math.max(8,diameter*.54);
    for (let y=Math.max(0,Math.floor(center.y-radius));y<Math.min(left.height,Math.ceil(center.y+radius));y++){
      for(let x=Math.max(0,Math.floor(center.x-radius));x<Math.min(left.width,Math.ceil(center.x+radius));x++){
        if(Math.hypot(x-center.x,y-center.y)>radius)continue;
        const i=(y*left.width+x)*4;const color=left.data[i]+left.data[i+1]+left.data[i+2];
        if(color>72)lit++; if(right.data[i]+right.data[i+1]+right.data[i+2]>72)bright++;
        for(let c=0;c<3;c++)diff+=Math.abs(left.data[i+c]-right.data[i+c]);
        count++;
      }
    }
    return {pixels:count,meanAbsoluteChannelDelta:diff/(count*3),illuminated:[lit,bright],radius};
  },{a:first.toString('base64'),b:second.toString('base64'),center,diameter});
}
cases.A05 = async () => {
  const evidence=[];
  for(const [width,height,dpr] of [[640,360,1],[320,568,2]]){
    const p=await tab({width,height,dpr,init:freezePresentation});
    await ready(p);await settled(p);await p.locator(pilot).click();
    await wait(p,()=>Boolean(window.__qaFrames['solar:intro-terminal-frame']));
    const before=await shot(p,'A05-'+width+'-composite');await p.evaluate(()=>window.__qaThaw());
    await wait(p,()=>Boolean(window.__qaFrames['solar:intro-first-native-frame']));
    await shot(p,'A05-'+width+'-destination');
    // Native controls appear at publication and can legitimately cover the disk.
    // Keep the actual destination screenshot, then isolate the SAME visible scene
    // without the newly displayed HUD for a quantitative pixel comparison.
    const hide=await p.addStyleTag({content:'#ui > :not(#cockpit-frame),.lbl {visibility:hidden !important}'});
    const after=await shot(p,'A05-'+width+'-native-scene');await hide.evaluate(el=>el.remove());
    const readings=await p.evaluate(()=>({frames:window.__qaFrames,
      handoff:window.__intro.state().handoff,drawn:window.__intro.state().lastMotion}));
    const a=readings.frames['solar:intro-terminal-frame'],b=readings.frames['solar:intro-first-native-frame'];
    const h=readings.drawn,actual=b.landing;
    assert.equal(a.time,b.time);assert.deepEqual(a.position,b.position);assert.equal(b.mode,1);
    assert.ok(h&&actual&&readings.handoff,'Both projected ornament and frozen native samples are required');
    const error={center:Math.hypot(h.center.x-actual.center.x,h.center.y-actual.center.y),
      diameter:Math.abs(h.diameter-actual.diameter),fov:Math.abs(h.fov-actual.fov)};
    assert.ok(error.center<=2&&error.diameter<=Math.max(1,actual.diameter*.02)&&error.fov<=.1,JSON.stringify(error));
    const pixel=await comparePixels(p,before,after,actual.center,actual.diameter);
    assert.ok(pixel.illuminated.every(n=>n>4),'Blank moon ROI '+JSON.stringify(pixel));
    assert.ok(pixel.meanAbsoluteChannelDelta<=3,'Visible moon jumped '+JSON.stringify(pixel));
    evidence.push({width,height,dpr,position:a.position,native:actual,composite:h,error,pixel});
    await p.evaluate(()=>window.__qaThaw());await p.context().close();
  }
  return evidence;
};
cases.A06 = async () => {
  const p=await tab();await clickEntry(p,survey);await screenReady(p);
  assert.equal(await p.getByTestId('flight-target').textContent(),'달');
  assert.equal(await p.getByTestId('exploration-target-toggle').getAttribute('aria-expanded'),'true');
  assert.deepEqual(await recordIds(p),[]);
  await shot(p,'A06-survey');await p.locator('.exploration-back').click();
  await p.locator('[data-testid="exploration-screen"]').waitFor({state:'detached'});
  await checkPilot(p);
  const focus=await p.evaluate(()=>document.activeElement.id);assert.ok(['exploration-open','viewport'].includes(focus));
  assert.equal(await p.locator('#intro').count(),0);
  return {target:'달',records:0,focus};
};
cases.A07 = async () => {
  const results=[];
  for(const cancel of [false,true]){
    const gate=releaseGate();const p=await tab({route:holdAsset(mountChunk,gate)});
    await ready(p);await p.locator(survey).click();
    await wait(p,()=>window.__intro.state().phase==='waiting');
    assert.ok((await p.locator('#introStatus').textContent()).includes('관측'));
    await shot(p,cancel?'A07-cancel-pending':'A07-waiting');
    if(cancel){
      const back=p.getByRole('button',{name:'조종석으로 가기'});
      await back.click({timeout:17000});await introGone(p);
      gate.proceed();await p.waitForTimeout(900);
      await checkPilot(p);assert.equal(await p.getByTestId('exploration-screen').count(),0);
    }else{
      await p.waitForTimeout(2200);gate.proceed();await introGone(p);await screenReady(p);
      assert.equal(await p.getByTestId('exploration-screen').count(),1);
    }
    results.push({cancel,events:(await state(p)).events});await p.context().close();
  }
  return results;
};
cases.A08 = async () => {
  const results=[];
  for(const problem of ['import','mount','static']){
    let attempts=0, allowRetry=false;
    const requests = [];
    const history = [];
    const p=await tab({
      init: kind => {
        if(kind!=='static')return;
        const get=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(type,...args){
          if(type==='webgl2'&&this.classList.contains('exploration-canvas'))return null;
          return get.call(this,type,...args);
        };
      },initArg:problem,
      route: async p => {if(problem==='static')return;
        await p.route(mountChunk,async route=>{
          attempts++;
          requests.push(route.request().url());
          history.push({url:route.request().url(), allowed:allowRetry});
          if(problem==='import'&&!allowRetry)return route.abort();
          if(problem==='mount') {
            const original=await route.fetch();
            const code=await original.text();
            const match=code.match(/mountExploration:([a-zA-Z_$][\w$]*)/);
            const exported=code.match(/([a-zA-Z_$][\w$]*)\s+as\s+mountExploration\b/);
            const name=match?.[1] ?? exported?.[1] ?? 'mountExploration';
            const at=code.indexOf('function '+name+'(');
            const argsEnd=code.indexOf('){',at);
            assert.ok(at>=0&&argsEnd>=0,'Cannot locate the actual mount factory in this build');
            const body=code.slice(0,argsEnd+2)+'if(!window.__qaMountRejected){window.__qaMountRejected=true;throw Error("QA simulated mount failure");}'+code.slice(argsEnd+2);
            return route.fulfill({response:original,body});
          }
          return route.continue();
        });
      }
    });
    const documentStart = await p.evaluate(() => performance.timeOrigin);
    await clickEntry(p,survey);
    if(problem==='static'){
      await screenReady(p);
      assert.equal(await p.getByTestId('exploration-screen').getAttribute('data-static'),'true');
      assert.equal(await p.getByTestId('flight-target').textContent(),'달');
    }else{
      await checkPilot(p);assert.equal((await state(p)).failedSurvey,true);
      assert.match(await p.locator('#load-status').textContent(),/관측 화면을 열지 못했어요/);
      await shot(p,'A08-'+problem);allowRetry=true;
      await p.locator('#exploration-open').click();
      await screenReady(p);
      assert.equal(await p.getByTestId('flight-target').textContent(),'달');
      assert.equal(await p.evaluate(() => performance.timeOrigin), documentStart);
      assert.equal(await p.getByTestId('exploration-screen').count(), 1);
      if (problem === 'import') {
        // Vite can first issue a modulepreload request, then the native ESM
        // request for the same denied URL. Chromium 158 produces two fetches
        // before its first failed import. Count logical attempts by URL/phase,
        // not a browser-dependent total network request count.
        const denied=history.filter(x=>!x.allowed), recovered=history.filter(x=>x.allowed);
        assert.ok(denied.length>=1&&denied.length<=2,JSON.stringify(history));
        assert.equal(new Set(denied.map(x=>x.url)).size,1);
        assert.equal(new URL(denied[0].url).searchParams.has('retry'),false);
        assert.equal(recovered.length,1,JSON.stringify(history));
        const original=new URL(denied[0].url), retry=new URL(recovered[0].url);
        assert.equal(retry.pathname,original.pathname);
        assert.equal(retry.searchParams.get('retry'),'1');
        await p.getByTestId('recommend-observation').click();
        await p.getByTestId('moon-phases-panel').waitFor({state:'visible',timeout:35000});
      } else {
        assert.equal(attempts, 1);
      }
    }
    assert.deepEqual(await recordIds(p),[]);results.push({problem,attempts,history,records:0});
    await p.context().close();
  }
  return results;
};
cases.A09 = async () => {
  const p=await tab();await ready(p);
  await p.keyboard.down('Space');await p.locator(pilot).click();
  await p.evaluate(()=>{document.getElementById('intro-exploration')?.click();window.__intro.finish();});
  await p.keyboard.down('Enter');await p.keyboard.down('Digit3');
  await introGone(p);const native=await checkPilot(p);
  await p.keyboard.up('Space');await p.keyboard.up('Enter');await p.keyboard.up('Digit3');
  const s=await state(p);assert.equal(s.selections,1);assert.equal(s.publications,1);assert.equal(s.route,'pilot');
  assert.equal(await p.getByTestId('exploration-screen').count(),0);
  return {selections:s.selections,publications:s.publications,input:native.input};
};
cases.A10 = async () => {
  const p=await tab();await ready(p);
  assert.equal(await p.evaluate(key=>localStorage.getItem(key),introKey),null);
  await p.reload({waitUntil:'domcontentloaded'});await ready(p);assert.equal((await state(p)).revisiting,false);
  await clickEntry(p,pilot);assert.deepEqual(await p.evaluate(key=>JSON.parse(localStorage.getItem(key)),introKey),{seen:true});
  await p.reload({waitUntil:'domcontentloaded'});await ready(p);const repeat=await state(p);
  assert.equal(repeat.revisiting,true);assert.equal(repeat.staticMode,false);assert.equal(repeat.commonMs,COMMON_MS);assert.ok(['idle','still'].includes(repeat.phase));
  await wait(p,previous=>window.__intro.state().spinMs>previous && window.__intro.state().drawCount>0,repeat.spinMs);
  await shot(p,'A10-return');await clickEntry(p,pilot);await checkPilot(p);
  const broken=await tab({init: key=>localStorage.setItem(key,'{broken'),initArg:introKey});
  await ready(broken);assert.equal((await state(broken)).revisiting,false);await clickEntry(broken,pilot);
  const denied=await tab({init:()=>{
    for(const k of ['getItem','setItem'])Storage.prototype[k]=function(){throw new DOMException('unavailable','SecurityError');};
  }});
  await clickEntry(denied,pilot);await checkPilot(denied);
  return {abandonRetainsFirstVisit:true,seenAfterEntry:true,returnMoonRotates:true,corruptAndDenied:true};
};
cases.A11 = async () => {
  const p=await tab({reduced:'reduce'});await ready(p);assert.equal((await state(p)).staticMode,true);
  await shot(p,'A11-reduced');await clickEntry(p,pilot);const end=await state(p);assert.ok(end.drawCount<=1);assert.equal(end.branchMs,PILOT_MS);
  const midway=await tab();await ready(midway);await midway.emulateMedia({reducedMotion:'reduce'});
  await wait(midway,()=>window.__intro.state().staticMode&&window.__intro.state().phase==='still');
  const stopped=await state(midway);await midway.waitForTimeout(750);assert.equal((await state(midway)).drawCount,stopped.drawCount);
  await midway.emulateMedia({reducedMotion:'no-preference'});
  await clickEntry(midway,survey);await screenReady(midway);
  return {modeBefore:true,draws:end.drawCount,midplay:true,surveyFirstView:true};
};
cases.A12 = async () => {
  const results=[];
  for(const [enabled,volume,synthetic,dest] of [[false,30,false,pilot],[true,0,false,pilot],[true,28,false,pilot],[true,28,false,survey],[true,28,true,pilot]]){
    const p=await tab({init:seed,initArg:{[audioKey]:{enabled,volume},[introKey]:{seen:true}}});await ready(p);
    assert.equal((await game(p)).audio.contextCount,0);
    if(synthetic){await p.evaluate(()=>window.__intro.finish());await introGone(p);}else await clickEntry(p,dest);
    const audio=(await game(p)).audio;const expected=enabled&&volume>0&&!synthetic?1:0;
    assert.equal(audio.contextCount,expected);assert.equal(audio.cueCounts.startup||0,expected);
    results.push({enabled,volume,synthetic,dest,cues:audio.cueCounts.startup||0});await p.context().close();
  }
  const sound=await tab();await ready(sound);
  const toggle=sound.locator('#intro-sound');
  assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  assert.equal((await game(sound)).audio.contextCount,0);
  await toggle.click();
  await wait(sound,()=>document.querySelector('#intro-sound')?.getAttribute('aria-pressed')==='true');
  assert.equal(await sound.evaluate(key=>JSON.parse(localStorage.getItem(key)).enabled,audioKey),true);
  await clickEntry(sound,pilot);
  let clickedAudio=(await game(sound)).audio;
  assert.equal(clickedAudio.contextCount,1);
  assert.equal(clickedAudio.cueCounts.startup||0,1);
  results.push({introToggle:true,contextCount:clickedAudio.contextCount,startup:clickedAudio.cueCounts.startup});
  return results;
};
cases.A13 = async () => {
  const evidence=[];
  for(const [width,height] of [[320,568],[390,844],[844,390],[1280,720]]){
    const p=await tab({width,height,init:seed,initArg:{[introKey]:{seen:true}}});await ready(p);
    for(const scale of [1,2]){
      await p.evaluate(n=>document.documentElement.style.fontSize=n*100+'%',scale);
      const metrics=await p.evaluate(()=>{
        const box=el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.right,r.bottom];};
        const ids=['introGo','intro-exploration','introStatus'];
        return {widths:[innerWidth,document.documentElement.scrollWidth,document.querySelector('.intro-scroll').scrollWidth],
          boxes:ids.map(id=>box(document.getElementById(id))),font:getComputedStyle(document.querySelector('#introGo strong')).fontSize,
          live:document.getElementById('introStatus').closest('[aria-live]')?.getAttribute('aria-live')};
      });
      assert.ok(metrics.widths.slice(1).every(w=>w<=width+1),JSON.stringify(metrics));
      assert.equal(metrics.live,'polite');
      const [a,b]=metrics.boxes;
      assert.ok(a[2]-a[0]>=43&&a[3]-a[1]>=43&&b[2]-b[0]>=43&&b[3]-b[1]>=43);
      assert.ok(a[2]<=b[0]+1||a[3]<=b[1]+1||b[2]<=a[0]+1||b[3]<=a[1]+1,'buttons overlap');
      for(const selector of [pilot,survey]){
        await p.locator(selector).focus();await p.locator(selector).scrollIntoViewIfNeeded();
        assert.equal(await p.locator(selector).evaluate(el=>document.activeElement===el),true);
        const rect=await p.locator(selector).boundingBox();
        assert.ok(rect.x>=-1&&rect.y>=-1&&rect.x+rect.width<=width+1&&rect.y+rect.height<=height+1,JSON.stringify({width,height,scale,selector,rect,metrics}));
      }
      if(scale===1||width===320)await shot(p,'A13-'+width+'-'+scale+'x');
      evidence.push({width,height,scale,...metrics});
    }
    await p.context().close();
  }
  return evidence;
};
cases.A14 = async () => {
  const p=await tab({width:640,height:360});await ready(p);await settled(p);
  await p.locator(pilot).click();await wait(p,()=>window.__intro.state().branchMs>200);
  await p.setViewportSize({width:360,height:640});await introGone(p);await checkPilot(p);
  const rotated=await state(p);assert.equal(rotated.publications,1);
  const h=await tab();await ready(h);
  await h.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});
  const held=(await state(h)).commonMs;await h.waitForTimeout(10000);
  const hidden=await state(h);assert.equal(hidden.commonMs,held);assert.equal(hidden.rafPending,false);
  const after=await h.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));return window.__intro.state().commonMs;});
  assert.equal(after,held);await clickEntry(h,pilot);await checkPilot(h);
  return {rotation:[640,360,360,640],publication:rotated.publications,emulatedHiddenMs:10000,commonBefore:held,after};
};
cases.A15 = async () => {
  const captures=[];
  for(const query of ['?capture','?t=12']){
    const p=await tab({url:base+query});
    await wait(p,()=>window.__SCENE_READY__===true);
    assert.equal(await p.locator('#intro').count(),0);assert.equal((await game(p)).audio.contextCount,0);
    assert.equal(await p.evaluate(key=>localStorage.getItem(key),introKey),null);
    captures.push(query);await p.context().close();
  }
  let disabled='not run; set QA_DISABLED_URL to a separately built disabled-feature app';
  if(process.env.QA_DISABLED_URL){
    const p=await tab({url:process.env.QA_DISABLED_URL});await ready(p);assert.equal(await p.locator(survey).isVisible(),false);
    await clickEntry(p,pilot);await checkPilot(p);disabled=true;
  }
  return {captures,disabled};
};
cases.A16 = async () => {
  const evidence=[];
  for(const failure of ['texture+poster','shader','renderer']){
    const p=await tab({route:async p=>{
      if(failure==='texture+poster')await p.route(/\/(?:system\/tex\/moon\.webp|intro\/(?:lunar-horizon\.webp|poster-[lp]\.jpg))(?:$|\?)/,r=>r.abort());
    },init:kind=>{
      if(kind==='renderer'){
        const get=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(name,...args){return /webgl/i.test(name)?null:get.call(this,name,...args);};
      }
      if(kind==='shader'){
        const source=WebGL2RenderingContext.prototype.shaderSource;
        WebGL2RenderingContext.prototype.shaderSource=function(shader,code){
          return source.call(this,shader,code.includes('pixelsPerCell')&&code.includes('bayer2')?'broken QA fragment':code);
        };
      }
    },initArg:failure});
    if(failure==='renderer'){
      await p.getByRole('button',{name:'다시 시도',exact:true}).waitFor();
      assert.equal(await p.locator(pilot).isEnabled(),false);
      assert.match(await p.locator('#introStatus').textContent(),/3D 화면을 시작하지 못했어요/);
      await shot(p,'A16-main-renderer');
    }else{
      await ready(p);await wait(p,()=>window.__intro.state().decorationFailed===true);
      assert.equal(await p.locator(pilot).isEnabled(),true);await clickEntry(p,pilot);await checkPilot(p);
    }
    evidence.push(failure);await p.context().close();
  }
  return evidence;
};
cases.A17 = async () => {
  const p=await tab();await clickEntry(p,pilot);await checkPilot(p);
  for(const n of [2,3,4,1]){await p.keyboard.press(String(n));await wait(p,n=>window.__dbgState().viewMode===n,n);}
  await p.locator('#rulebook-open').click();await p.getByTestId('rulebook-dialog').waitFor();await p.keyboard.press('Escape');
  assert.equal(await p.getByTestId('rulebook-dialog').isVisible(),false);
  await p.locator('#exploration-open').click();await screenReady(p);
  assert.deepEqual(await recordIds(p),[]);
  await p.getByTestId('open-instruments').click();await selectExplorationTool(p,'optical');
  await p.getByTestId('observation-feature').selectOption('crater');
  const panel=p.getByTestId('instrument-panel');
  const approach=panel.getByRole('button',{name:'관측 위치로 이동',exact:true});
  if(await approach.isVisible())await approach.click();
  const aim=panel.getByRole('button',{name:/선택 지점 조준|표면을 정면으로 조준/});
  if(await aim.isVisible())await aim.click();
  await p.getByTestId('instrument-scan').click();await p.getByTestId('instrument-save').click();
  await wait(p,()=>document.querySelector('[data-testid="instrument-save"]')?.textContent.includes('저장 완료'));
  const saved=await recordIds(p);assert.equal(saved.length,1);
  await panel.locator('.inst-close').click();
  await p.getByTestId('exploration-journal-open').click();
  await p.getByTestId('journal-record-'+saved[0]).click();
  await p.getByRole('textbox').first().fill('달 크레이터 관측 검수');
  await p.getByRole('button',{name:'메모 저장',exact:true}).click();
  const stored=async()=>p.evaluate(id=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('solar-exploration');
    open.onerror=()=>reject(open.error);open.onsuccess=()=>{const db=open.result;
      const q=db.transaction('observations').objectStore('observations').get(id);
      q.onerror=()=>{db.close();reject(q.error);};
      q.onsuccess=()=>{db.close();resolve({note:q.result.note,photo:q.result.photo?.size??0});};
    };
  }),saved[0]);
  let baseline=await stored();
  for(let i=0;i<30&&baseline.note!=='달 크레이터 관측 검수';i++){
    await p.waitForTimeout(50);baseline=await stored();
  }
  assert.equal(baseline.note,'달 크레이터 관측 검수');assert.ok(baseline.photo>0,'Photo blob missing');
  await p.reload({waitUntil:'domcontentloaded'});await clickEntry(p,survey);await screenReady(p);
  assert.deepEqual(await recordIds(p),saved);assert.deepEqual(await stored(),baseline);
  await p.locator('.exploration-back').click();await checkPilot(p);
  return {modes:[1,2,3,4],rulebook:true,explicitPhotoCount:1,revisitCount:1,preservedPhotoBytes:baseline.photo,notePreserved:true};
};
cases.A18 = async () => {
  const p=await tab({width:480,height:320});await ready(p);await liveIdle(p);
  const a=await state(p);await p.waitForTimeout(1000);const b=await state(p);
  assert.equal(a.rafPending,true);assert.equal(b.rafPending,true);assert.ok(b.drawCount>a.drawCount);
  await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});
  const hidden=await state(p);await p.waitForTimeout(1000);const stillHidden=await state(p);
  assert.equal(stillHidden.drawCount,hidden.drawCount);assert.equal(stillHidden.rafPending,false);
  assert.equal(stillHidden.spinMs,hidden.spinMs);
  await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
  await wait(p,n=>window.__intro.state().drawCount>n,hidden.drawCount);
  const resumed=await state(p);
  const assets=await p.evaluate(()=>performance.getEntriesByType('resource')
    .filter(x=>/\/assets\/(?:system\/tex\/|tiers\/|intro\/)/.test(x.name))
    .map(x=>({file:new URL(x.name).pathname,transfer:x.transferSize,body:x.encodedBodySize})));
  assert.equal(assets.filter(x=>x.file.endsWith('/moon.webp')).length,1);
  assert.ok(assets.filter(x=>x.file.includes('/intro/')).every(x=>/poster-[lp]\.jpg$/.test(x.file)),'Unexpected new decoration assets: '+JSON.stringify(assets));
  assert.ok(!assets.some(x=>x.file.includes('/intro/tex/')),'Scene must borrow existing texture objects');
  return {visibleSamples:[a.drawCount,b.drawCount],hiddenSamples:[hidden.drawCount,stillHidden.drawCount],resumed:resumed.drawCount,assets};
};
cases.B01 = async () => {
  const results=[];
  for(const [width,height,portrait] of [[1280,720,false],[390,664,true],[390,844,true]]){
    const p=await tab({width,height});await ready(p);
    await wait(p,()=>Boolean(window.__intro.state().lastMotion));
    const readings=[];
    const sunrise=portrait?3550:3300, earthrise=portrait?4800:4650;
    for(const ms of [0,2300,3100,sunrise,earthrise,4900,8000]){
      const s=await seek(p,ms), m=s.lastMotion;
      assert.ok(m&&Number.isFinite(m.sunHidden)&&Number.isFinite(m.earthHidden),'Missing keyframe analytics '+JSON.stringify(m));
      if(ms===0||ms===2300||ms===3100)assert.ok(m.sunHidden>.95||!m.sunOnScreen,'Sun exposed before signal at '+ms+': '+JSON.stringify(m));
      if(ms===sunrise){assert.ok(m.sunOnScreen&&m.sunHidden<1,'Sun not emerging at '+ms+': '+JSON.stringify(m));assert.ok(m.earthHidden>=.5||!m.earthOnScreen,'Earth appeared before Sun');}
      if(ms===4900)assert.ok(m.earthOnScreen&&m.earthHidden<.5,'Earth not emerged after 4.9s');
      if(ms===8000){
        assert.equal(m.stack,portrait);
        if(portrait){const top=await p.locator('.intro-center').evaluate(el=>el.getBoundingClientRect().top);
          assert.ok(m.horizonY<top,'Horizon must lie above title '+JSON.stringify({horizon:m.horizonY,title:top}));
          assert.ok(m.sunCenter.y<m.horizonY,'Sun above horizon');
        }
      }
      const labels=await p.evaluate(()=>Array.from(document.querySelectorAll('#intro-labels span')).filter(el=>Number(getComputedStyle(el).opacity)>.1).map(el=>({name:el.textContent,rect:el.getBoundingClientRect().toJSON()})));
      for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){
        const a=labels[i].rect,b=labels[j].rect;
        assert.ok(a.right<=b.left+1||b.right<=a.left+1||a.bottom<=b.top+1||b.bottom<=a.top+1,'Visible labels overlap '+JSON.stringify({a:labels[i],b:labels[j]}));
      }
      if(ms===8000&&!portrait)assert.ok(labels.length>0,'Desktop idle labels should appear until 12s');
      readings.push({ms,labels:labels.map(x=>x.name),stack:m.stack,sunHidden:m.sunHidden,sunOnScreen:m.sunOnScreen,earthHidden:m.earthHidden,earthOnScreen:m.earthOnScreen,horizonY:m.horizonY,sunCenter:m.sunCenter,earthCenter:m.earthCenter});
      if([0,sunrise,earthrise,8000].includes(ms))await shot(p,'B01-'+width+'x'+height+'-'+ms);
    }
    results.push({width,height,readings});await p.context().close();
  }
  return results;
};
// Sample the bright 5% of actual pixels beneath each text line, as in the
// design acceptance. Text is temporarily hidden without changing its layout.
// CSS uses an animated gradient for the sunrise title; #ffd9a0 is its darkest
// declared fill so it is a conservative substitute when color is transparent.
async function contrast(p,name){
  const selectors=['.intro-brand-en','.intro-title','.intro-purpose','#introStatus'];
  const metrics=await p.evaluate(list=>list.map(selector=>{
    const el=document.querySelector(selector),style=getComputedStyle(el);
    const rects=[];
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){
      if(!walker.currentNode.textContent.trim())continue;
      const range=document.createRange();range.selectNodeContents(walker.currentNode);
      for(const r of range.getClientRects())rects.push({x:r.x,y:r.y,w:r.width,h:r.height});
    }
    return {selector,rects,rgb:style.color.match(/[\d.]+/g)?.map(Number)??[]};
  }),selectors);
  const hidden=await p.addStyleTag({content:selectors.map(x=>'#intro '+x).join(',')+'{visibility:hidden!important}'});
  const bytes=await shot(p,name+'-background');await hidden.evaluate(el=>el.remove());
  return p.evaluate(async({bytes,metrics})=>{
    const image=await createImageBitmap(new Blob([Uint8Array.from(atob(bytes),x=>x.charCodeAt(0))],{type:'image/png'}));
    const canvas=new OffscreenCanvas(image.width,image.height);const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);image.close();
    const {data,width,height}=ctx.getImageData(0,0,canvas.width,canvas.height);
    const linear=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;};
    const lum=(r,g,b)=>.2126*linear(r)+.7152*linear(g)+.0722*linear(b);
    return metrics.map(m=>{
      const values=[];
      for(const r of m.rects)for(let y=Math.max(0,Math.floor(r.y));y<Math.min(height,Math.ceil(r.y+r.h));y++)for(let x=Math.max(0,Math.floor(r.x));x<Math.min(width,Math.ceil(r.x+r.w));x++){
        const i=(y*width+x)*4;values.push(lum(data[i],data[i+1],data[i+2]));
      }
      values.sort((a,b)=>a-b);
      const bg=values[Math.min(values.length-1,Math.ceil(values.length*.95)-1)];
      const fg=lum(...(m.rgb[3]===0&&m.selector==='.intro-title'?[255,217,160]:m.rgb.slice(0,3)));
      return {selector:m.selector,pixels:values.length,backgroundP95:bg,foreground:fg,ratio:(Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05)};
    });
  },{bytes:bytes.toString('base64'),metrics});
}
cases.B02 = async () => {
  const results=[];
  for(const [width,height] of [[1280,720],[390,664],[390,844],[360,640],[320,568]]){
    const p=await tab({width,height});await ready(p);await wait(p,()=>Boolean(window.__intro.state().lastMotion));
    for(const ms of [0,width>height?3300:3550,width>height?4650:4800,8000]){
      await seek(p,ms);await p.waitForTimeout(200); // Allow the designed scrim fade to settle at this shot.
      const lines=await contrast(p,`B02-${width}x${height}-${ms}`);
      for(const line of lines){assert.ok(line.pixels>0,'Empty text bounding rectangle '+JSON.stringify(line));assert.ok(line.ratio>=4.5,'Text contrast below 4.5:1 '+JSON.stringify({width,height,ms,...line}));}
      results.push({width,height,ms,lines});
    }
    await p.context().close();
  }
  return results;
};
cases.B03 = async () => {
  const reference=process.env.QA_REFERENCE_URL;
  if(!reference)return {skipped:'Set QA_REFERENCE_URL to the previous deployed build for matching first shots'};
  const results=[];
  for(const [width,height] of [[1280,720],[390,844]]){
    const images=[], assets=[];
    for(const [name,url] of [['reference',reference],['candidate',base]]){
      const p=await tab({width,height,url});await ready(p);await wait(p,()=>Boolean(window.__intro.state().lastMotion));
      await p.evaluate(()=>window.__dissolveTo(0));
      const s=await state(p);assert.equal(s.commonMs,0);
      await p.addStyleTag({content:'#intro .intro-scroll,#intro-sound,#intro-labels{visibility:hidden!important}'});
      await p.waitForTimeout(250);
      images.push(await shot(p,`B03-${width}x${height}-${name}`));
      assets.push(await p.evaluate(()=>performance.getEntriesByType('resource').map(x=>new URL(x.name).pathname).filter(x=>/\/assets\/(system\/tex|tiers|intro)\//.test(x)).sort()));
      await p.context().close();
    }
    // The older and newer star fields differ by design; compare the entire
    // scene without labels/controls. Mean channel delta is 0..255.
    const p=await tab({width:320,height:568,reduced:'reduce'});
    const metric=await p.evaluate(async images=>{
      const decode=async str=>{
        const image=await createImageBitmap(new Blob([Uint8Array.from(atob(str),x=>x.charCodeAt(0))],{type:'image/png'}));
        const canvas=new OffscreenCanvas(image.width,image.height),ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);image.close();
        return ctx.getImageData(0,0,canvas.width,canvas.height).data;
      };
      const [a,b]=await Promise.all(images.map(decode));let delta=0;
      for(let i=0;i<a.length;i+=4)for(let c=0;c<3;c++)delta+=Math.abs(a[i+c]-b[i+c]);
      return delta/(a.length*.75);
    },images.map(b=>b.toString('base64')));
    await p.context().close();
    // The design measured 1.4–5.7 in its prototype; use a small tolerance
    // for the exact integrated textures and short-screen contrast shade.
    assert.ok(metric<=10,'First scene departed from the previous lunar shot: '+JSON.stringify({width,height,meanAbsoluteChannelDelta:metric}));
    // Derivatives retain the same picture IDs as the original scene.
    // A background original may also arrive after the scene is usable.
    const ids = list => [...new Set(list.filter(x => !x.includes('/intro/'))
      .map(x => x.split('/').at(-1).split('.')[0]))].sort();
    const oldTextures = ids(assets[0]), newTextures = ids(assets[1]);
    assert.deepEqual(newTextures,oldTextures,'Initial shared solar texture IDs changed');
    const extra=assets[1].filter(x=>!assets[0].includes(x));
    assert.ok(extra.every(x=>/\/intro\/poster-[lp]\.jpg$|\/tiers\/\w+\.(512|1024)\.[a-f0-9]{16}\.webp$/.test(x)),
      'Unexpected new artwork requests: '+JSON.stringify(extra));
    results.push({width,height,meanAbsoluteChannelDelta:metric,reusedTextureRequests:newTextures.length,newArtworkRequests:extra});
  }
  return results;
};
cases.B04 = async () => {
  // Real uninterrupted first-visit on a touch viewport: no QA seek, verifies
  // crossing the close horizon as well as the complete eight-second timeline.
  const p=await tab({width:390,height:844,touch:true});await ready(p);
  const evidence=[];
  for(const t of [2300,3300,4900,8000]){
    await wait(p,t=>window.__intro?.state().commonMs>=t,t,45000);
    const s=await state(p);
    assert.equal(s.decorationFailed,false,'Portrait live scene failed before '+t);
    assert.ok(s.lastMotion&&s.lastMotion.stack,'Expected living portrait horizon');
    evidence.push({targetMs:t,commonMs:s.commonMs,quality:s.lastMotion.quality,sunHidden:s.lastMotion.sunHidden,earthHidden:s.lastMotion.earthHidden,frames:s.drawCount});
  }
  await liveIdle(p);
  const idle=await state(p);
  await p.waitForTimeout(1200);
  const moving=await state(p);assert.ok(moving.drawCount>idle.drawCount);
  await shot(p,'B04-phone-idle');
  await clickEntry(p,pilot);await checkPilot(p);
  return {evidence,idle:[idle.drawCount,moving.drawCount],pilotMs:(await state(p)).branchMs,touch:true};
};
cases.B05 = async () => {
  // The Moon's optical center may be outside the near-plane tangent solution
  // while its horizon is visible. Both entry paths must still work at 2.3s.
  const evidence=[];
  for(const [route,button,duration] of [['pilot',pilot,PILOT_MS],['survey',survey,750]]){
    const p=await tab({width:390,height:844,touch:true});await ready(p);
    await wait(p,()=>Boolean(window.__intro.state().lastMotion));
    const before=await seek(p,2300);
    assert.equal(before.lastMotion.clipped,true);
    await clickEntry(p,button);
    if(route==='pilot')await checkPilot(p);else await screenReady(p);
    const after=await state(p);
    assert.equal(after.route,route);assert.equal(after.commonMs,2300);
    assert.equal(after.branchMs,duration);assert.equal(after.publications,1);
    assert.equal(after.decorationFailed,false);
    evidence.push({route,commonMs:after.commonMs,clipped:before.lastMotion.clipped,branchMs:after.branchMs,publications:after.publications,decorationFailed:after.decorationFailed});
    await p.context().close();
  }
  return evidence;
};
const selection=(process.env.QA_SECTIONS||Object.keys(cases).join(',')).split(',');
try{
  for(const id of selection){
    if(!cases[id])throw Error('Unknown case '+id);
    contexts=[];errors=[];
    try{
      const result=await cases[id]();assert.deepEqual(errors,[],'Uncaught page error');
      report.results[id]=result;console.log(id,'pass');
    }catch(e){
      report.failures[id]=e.stack || String(e);console.error(id,'FAIL',e.message);
      for(const ctx of contexts){
        for(const p of ctx.pages()){
          await shot(p,id+'-failure').catch(()=>{});
          console.error(await p.evaluate(()=>({intro:window.__intro?.state?.(),status:document.querySelector('#introStatus')?.textContent})).catch(()=>{}));
        }
      }
    }finally{
      await Promise.allSettled(contexts.map(ctx=>ctx.close()));
      await writeFile(join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
    }
  }
}finally{await browser.close();}
if(Object.keys(report.failures).length)process.exitCode=1;
