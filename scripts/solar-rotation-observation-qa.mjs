// Browser acceptance for differential solar rotation, SR-01 through SR-14.
// QA_URL=http://127.0.0.1:4188 QA_BASELINE_URL=http://127.0.0.1:4187 \
// PLAYWRIGHT_MODULE=/opt/codex/cua_node/lib/node_modules/playwright CHROMIUM_EXECUTABLE=/usr/bin/chromium \
// node scripts/solar-rotation-observation-qa.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { SOLAR_ROTATION_COPY, solarRotationPeriod } from '../src/solar-rotation.js';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.QA_URL || 'http://127.0.0.1:4188';
const baseline = process.env.QA_BASELINE_URL || 'http://127.0.0.1:4187';
const output = process.env.QA_OUTPUT_DIR || '/tmp/solar-rotation-qa';
const sections = (process.env.QA_SECTIONS || 'desktop,mobile,lifecycle,regression,performance').split(',');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2'],
});
await mkdir(output,{recursive:true});
const report = { date: new Date().toISOString(), url, baseline, browser: await browser.version(), results: {}, errors: [],
  limitations: ['Headless Chromium SwiftShader; mobile viewport, DPR and touch emulation, not physical device.',
    'Trusted clicks, taps and keyboard; frame callbacks supplied controlled timestamps for clock tests while normal scene state is unchanged.',
    'ARIA live text and focus order are observed, not a physical assistive-technology session.',
    'Performance compares real RAF intervals (software GPU); does not represent physical GPU timing.'] };
const panel = '#solar-rotation-observation', play = '#solar-rotation-play', exit = '#solar-rotation-exit';
const preset = name => `[data-solar-rotation-preset="${name}"]`;
const state = p => p.evaluate(() => window.__dbgState());
const rotation = async p => (await state(p)).solar.rotation;
const near = (a,b,t=.001) => assert.ok(Math.abs(a-b)<=t, `${a} != ${b} ±${t}`);
const click = async (p,sel) => {
  const loc = p.locator(sel);
  await (await p.evaluate(() => navigator.maxTouchPoints > 0) ? loc.tap({timeout:6000}) : loc.click({timeout:6000}));
};
async function fresh({ width=1100,height=740,mobile=false,dpr=1,capture=false,controlled=true,reducedMotion='no-preference',base=url,solar='off' }={}) {
  const context = await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:mobile,isMobile:mobile,reducedMotion});
  const p = await context.newPage();
  p.on('pageerror', e => report.errors.push({type:'pageerror',message:e.message}));
  p.on('console', m => { if(m.type()==='error') report.errors.push({type:'console',message:m.text()}); });
  if(!capture && controlled) await p.addInitScript(() => {
    let renderer;
    Object.defineProperty(window,'__renderer',{configurable:true,get:() => renderer,set(value){
      renderer=value; value.setAnimationLoop=callback=>{ if(callback)window.qaFrame=callback; };
    }});
  });
  try {
    await p.goto(base.replace(/\/$/,'')+(capture?`/?capture&t=3&solar=${solar}`:'/'),{waitUntil:'domcontentloaded',timeout:60000});
    if(capture) await p.waitForFunction(()=>window.__SCENE_READY__,{},{timeout:90000});
    else {
      await p.locator('#introGo.show').waitFor({timeout:90000});
      await click(p,'#introGo');
      await p.waitForFunction(()=>!document.querySelector('#intro'),{},{timeout:30000});
      if(controlled) await p.evaluate(()=>{
        window.qaTime=performance.now(); window.qaRender=window.__renderer.render;
        window.__renderer.render=(scene,camera)=>{window.qaCamera=camera;};
      });
    }
    await p.waitForLoadState('networkidle',{timeout:30000});
    return {p,context};
  } catch(e){ await context.close(); throw e; }
}
async function withPage(opts,fn){let c;try{c=await fresh(opts);return await fn(c.p);}finally{await c?.context.close();}}
async function step(p,count=1,hz=60,yieldEvery=30){
  for(let i=0;i<count;i+=yieldEvery) await p.evaluate(({count,hz})=>{
    for(let n=0;n<count;n++){window.qaTime+=1000/hz;window.qaFrame(window.qaTime);}
  },{count:Math.min(count-i,yieldEvery),hz});
}
async function resetClock(p){
  await p.evaluate(()=>{document.dispatchEvent(new Event('visibilitychange'));window.qaTime=performance.now()});
}
async function render(p,file){
  const result=await p.evaluate(()=>{
    const r=window.__renderer,saved=r.render;
    if(window.qaRender)r.render=window.qaRender;
    try{
      window.__render();const gl=r.getContext();
      return {memory:{...r.info.memory},programs:r.info.programs?.length,calls:r.info.render.calls,triangles:r.info.render.triangles,error:gl.getError(),lost:gl.isContextLost()};
    }finally{r.render=saved;}
  });
  assert.equal(result.error,0);assert.equal(result.lost,false);
  if(file)await p.screenshot({path:output+'/'+file+'.png',animations:'disabled',timeout:30000});
  return result;
}
async function hash(p){
  return p.evaluate(async()=>{
    window.__render();
    const r=window.__renderer, gl=r.getContext(), bytes=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
    gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    if(gl.getError()!==gl.NO_ERROR)throw new Error('WebGL readPixels error');
    const digest=await crypto.subtle.digest('SHA-256',bytes);
    return {hash:[...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join(''),size:[gl.drawingBufferWidth,gl.drawingBufferHeight],calls:r.info.render.calls};
  });
}
async function stableHash(p){
  await p.waitForLoadState('networkidle');
  let previous=await hash(p);
  for(let i=0;i<12;i++){await p.waitForTimeout(100);const next=await hash(p);if(next.hash===previous.hash)return next;previous=next;}
  throw new Error('Native RGBA capture did not settle');
}
async function open(p,day=0) {
  await p.evaluate(day=>window.__views.solarRotation(day),day);
  if(await p.evaluate(()=>!!window.qaFrame))await step(p,2);
  const s=await rotation(p);assert.equal(s.active,true);near(s.day,day);assert.equal(s.paused,true);
  return s;
}
async function close(p){
  await click(p,exit);await step(p,1);assert.equal((await rotation(p)).active,false);
}
async function closeOtherPanel(p){
  // Closing panel remains visually mounted for 260ms with pointer events disabled.
  if(await p.locator('#panel.open').count())await click(p,'#close-panel');
  await p.locator('#panel').waitFor({state:'hidden',timeout:3000});
}
async function seekWorld(p,sec=3){await p.evaluate(t=>window.__seek(t),sec);await step(p,1);}
async function chooseSun(p){
  if(!(await p.locator('#planet-list [data-id="sun"]').isVisible()))await click(p,'#navBodies');
  await click(p,'#planet-list [data-id="sun"]');await step(p,2);
  assert.equal((await state(p)).currentId,'sun');
}
async function selectPreset(p,name){await click(p,preset(name));await step(p,1);}
const track = p => p.locator('#solar-rotation-tracks .solar-rotation-value').allTextContents();
const expected = {start:['0°','0° · 0° 뒤','0° · 0° 뒤'],
  equator:['1바퀴 +0°','346° · 14° 뒤','290° · 70° 뒤'],
  high:['1바퀴 +86°','1바퀴 +69° · 17° 뒤','1바퀴 +0° · 86° 뒤']};
async function sr(id,fn){
  try{report.results[id]={status:'passed',evidence:await fn()};}
  catch(e){report.results[id]={status:'failed',message:e.message,stack:e.stack};process.exitCode=1;}
  console.log(id,report.results[id].status,report.results[id].message??'');
  await writeFile(output+'/report.json',JSON.stringify(report,null,2));
}
async function desktop(){
  await withPage({},async p=>{
    await seekWorld(p);
    await sr('SR-01',async()=>{
      await chooseSun(p);await click(p,'#native-activities');
      await click(p,'[data-hl="solar-rotation"]');await step(p,2);
      const a=await rotation(p);assert.equal(a.active,true);assert.equal(a.day,0);assert.equal(a.paused,true);await close(p);
      // Exiting the card restores the activities panel and its solar controls.
      await p.locator('#solar-observe-rotation').waitFor({state:'visible'});
      await click(p,'#solar-observe-rotation');await step(p,2);
      const b=await rotation(p);assert.equal(b.active,true);assert.equal(b.day,0);assert.equal(b.paused,true);await close(p);
      const c=await open(p);assert.equal(c.paused,true);await close(p);
      return {routes:['card','chip','__views.solarRotation()'],day:[a.day,b.day,c.day],paused:[a.paused,b.paused,c.paused]};
    });
    if((await rotation(p)).active)await close(p);
    await closeOtherPanel(p);
    await sr('SR-02',async()=>{
      const before=await p.evaluate(()=>{const scene=window.__scene;window.qaVisibility=scene.children.map(o=>({object:o,visible:o.visible}));
        return window.qaVisibility.map(({object:o,visible})=>({id:o.id,name:o.name,type:o.type,visible}));});
      await open(p);
      const hidden=await p.evaluate(()=>{const scene=window.__scene, sphere=scene.getObjectByName('solar-rotation-sphere');
        const normalSun=scene.children.find(o=>o!==sphere&&o.geometry===sphere.geometry);
        return {sun:normalSun?.visible, sharedGeometry:normalSun?.geometry===sphere.geometry,
          camFov:window.__camera.fov, changed:window.qaVisibility.filter(({object,visible})=>visible&&!object.visible).map(({object:o})=>({id:o.id,name:o.name,type:o.type})),
          comet:scene.getObjectByName('comet-world-root')?.visible};});
      assert.equal(hidden.sun,false);assert.equal(hidden.sharedGeometry,true);assert.equal(hidden.comet,false);
      assert.ok(hidden.changed.length>=3);assert.equal(hidden.camFov,24);
      await render(p,'desktop-equator');await close(p);
      const after=await p.evaluate(()=>window.qaVisibility.map(({object:o})=>({id:o.id,name:o.name,type:o.type,visible:o.visible})));
      assert.deepEqual(after,before);
      return hidden;
    });
    if((await rotation(p)).active)await close(p);
    await sr('SR-03',async()=>{
      await open(p);const values={};
      for(const name of Object.keys(expected)){await selectPreset(p,name);values[name]=await track(p);assert.deepEqual(values[name],expected[name]);await render(p,'preset-'+name);}
      return values;
    });
    if(!(await rotation(p)).active)await open(p);
    await sr('SR-04',async()=>{
      await selectPreset(p,'start');await click(p,play);await resetClock(p);await step(p,530);
      const equator=await rotation(p);near(equator.day,solarRotationPeriod(0),1e-6);assert.equal(equator.paused,true);assert.equal(equator.autoPauseArmed,false);
      assert.deepEqual(await track(p),expected.equator);
      await click(p,play);await resetClock(p);await step(p,250);
      const end=await rotation(p);near(end.day,36);assert.equal(end.paused,true);
      await click(p,play);const again=await rotation(p);assert.equal(again.day,0);assert.equal(again.paused,false);assert.equal(again.autoPauseArmed,true);
      return {equator:equator.day,end:end.day,restarted:again.day};
    });
    await sr('SR-05',async()=>{
      const days={};
      for(const hz of [30,60,120]){await selectPreset(p,'start');await click(p,play);await resetClock(p);
        await step(p,hz*3,hz);days[hz]=(await rotation(p)).day;near(days[hz],9,.15);}
      near(days[30],days[60]);near(days[60],days[120]);
      return days;
    });
    await sr('SR-06',async()=>{
      const range=p.locator('#solar-rotation-day');
      await range.focus();await range.press('Home');await step(p);
      await click(p,'#solar-rotation-minus');assert.equal((await rotation(p)).day,0);
      await range.press('End');await click(p,'#solar-rotation-plus');assert.equal((await rotation(p)).day,36);
      assert.equal(await p.locator('#solar-rotation-laps').textContent(),'한 바퀴: 적도 24.9일 · 30° 25.9일 · 60° 30.9일');
      await range.press('Home');await step(p);
      assert.equal(await p.locator('#solar-rotation-laps').textContent(),'한 바퀴: 적도 — · 30° — · 60° —');
      assert.equal((await rotation(p)).autoPauseArmed,true);
      return {limits:[0,36],reversed:true};
    });
    if((await rotation(p)).active)await close(p);
    await sr('SR-12',async()=>{
      await open(p);await p.locator(exit).focus();
      const seen=new Set();
      for(let i=0;i<80;i++){await p.keyboard.press('Tab');const key=await p.evaluate(()=>{const a=document.activeElement; return a.closest('#solar-rotation-observation') ? a.id||a.dataset.solarRotationPreset||a.tagName : null;});if(key)seen.add(key);}
      const expectedControls=['start','equator','high','solar-rotation-play','solar-rotation-minus','solar-rotation-plus','solar-rotation-day','SUMMARY','solar-rotation-reset','solar-rotation-exit'];
      for(const name of expectedControls)assert.ok(seen.has(name),'Tab misses '+name);
      await close(p);await open(p);
      assert.equal(await p.locator('#solar-rotation-live').getAttribute('aria-live'),'polite');
      const observed=await p.evaluate(()=>{const live=document.getElementById('solar-rotation-live');window.qaAnnouncements=[live.textContent];new MutationObserver(()=>{const value=live.textContent;if(value)window.qaAnnouncements.push(value);}).observe(live,{subtree:true,childList:true,characterData:true});return window.qaAnnouncements;});
      assert.deepEqual(observed,[SOLAR_ROTATION_COPY.announce.enter]);
      await click(p,play);await resetClock(p);await step(p,540);
      await click(p,play);await resetClock(p);await step(p,250,60,5);
      const announcements=await p.evaluate(()=>window.qaAnnouncements);
      assert.deepEqual(announcements,['enter','equatorLap','midLap','highLap','end'].map(k=>SOLAR_ROTATION_COPY.announce[k]));
      return {tab:[...seen],announcements};
    });
    if((await rotation(p)).active)await close(p);
    await sr('SR-13',async()=>{
      await open(p);await click(p,play);await step(p,12);assert.equal((await rotation(p)).paused,false);
      await p.emulateMedia({reducedMotion:'reduce'});await p.waitForFunction(()=>window.__dbgState().solar.rotation.paused);
      const paused=(await rotation(p)).day;await step(p,60);near((await rotation(p)).day,paused,1e-8);
      await close(p);const next=await open(p);assert.equal(next.paused,true);
      await close(p);return {pausedAt:paused,newEntryPaused:next.paused};
    });
  });
}
function restoreInfo(s){return {currentId:s.currentId,currentHl:s.currentHl,viewMode:s.viewMode,viewFov:s.viewFov,cam:s.cam,tgt:s.tgt};}
async function lifecycle(){
  await withPage({},async p=>{
    await seekWorld(p);
    await sr('SR-07',async()=>{
      await chooseSun(p);await click(p,'#native-activities');const entry='[data-hl="solar-rotation"]';await p.locator(entry).focus();
      const before=restoreInfo(await state(p));
      const beforeFocus=await p.evaluate(()=>document.activeElement.dataset.hl);
      await click(p,entry);await step(p);await close(p);
      assert.deepEqual(restoreInfo(await state(p)),before);
      assert.equal(await p.evaluate(()=>document.activeElement.dataset.hl),beforeFocus);
      await click(p,entry);await step(p);
      await click(p,'#solar-rotation-legend summary');
      await p.keyboard.press('Escape');assert.equal((await rotation(p)).active,true);assert.equal(await p.locator('#solar-rotation-legend').getAttribute('open'),null);
      await p.keyboard.press('Escape');await step(p);assert.equal((await rotation(p)).active,false);
      assert.deepEqual(restoreInfo(await state(p)),before);
      assert.equal(await p.evaluate(()=>document.activeElement.dataset.hl),beforeFocus);
      await closeOtherPanel(p);
      for(const [name,action] of [
        ['body',async()=>{if(!(await p.locator('#planet-list [data-id="earth"]').isVisible()))await click(p,'#navBodies');await click(p,'#planet-list [data-id="earth"]');}],
        ['overview',async()=>{await click(p,'#native-menu summary');await click(p,'#navOverview');}],
        ['ship-view',async()=>{await p.locator('#viewport').focus();await p.keyboard.press('2');}],
        ['solar-wind',async()=>{const wind=p.locator('#wind-toggle'); if(await wind.isVisible())await click(p,'#wind-toggle');else await wind.evaluate(el=>el.click());}],
      ]){await open(p);await action();await step(p,2);assert.equal((await rotation(p)).active,false,name);}
      return {paths:['exit','escape','body','overview','ship-view','solar-wind'],windButton:'Programmatic DOM click when observation rail hidden by design',before,after:restoreInfo(await state(p))};
    });
    if((await rotation(p)).active)await close(p);
    await sr('SR-08',async()=>{
      const others=[['cometTails','comet'],['enceladusPlume','enceladus'],['europaHypothesis','europa']];
      const active=(s,name)=>name==='comet'?s.comet.observation.active:name==='enceladus'?s.enceladus.mode!=='off':s[name].active;
      const results=[];
      for(const [method,key] of others){
        await p.evaluate(method=>window.__views[method](),method);await step(p,70);
        assert.equal(active(await state(p),key),true,key);
        await open(p);assert.equal(active(await state(p),key),false,key);
        await p.evaluate(method=>window.__views[method](),method);await step(p,70);
        assert.equal((await rotation(p)).active,false,key);assert.equal(active(await state(p),key),true,key);
        results.push(key);
      }
      await open(p); // earth magnetosphere is settings chip
      await p.evaluate(()=>window.__views.earth());await step(p,55);
      await closeOtherPanel(p);
      await click(p,'#native-activities');await click(p,'#earth-magnetosphere-open');await step(p,55);
      assert.equal((await state(p)).magnetosphere.active,true);
      await open(p);assert.equal((await state(p)).magnetosphere.active,false);
      results.push('magnetosphere');
      await close(p);
      return results;
    });
    if((await rotation(p)).active)await close(p);
    await sr('SR-14-lifecycle',async()=>{
      const cycle=async()=>{await open(p,24.936);await render(p);await close(p);return render(p);};
      for(let i=0;i<3;i++)await cycle();
      const before=await render(p);
      for(let i=0;i<20;i++)await cycle();
      const after=await render(p);assert.deepEqual(after.memory,before.memory);
      await open(p,24.936);
      await click(p,'#native-menu summary');await click(p,'#navSettings');
      await p.locator('#qSel').selectOption('standard');await p.waitForLoadState('networkidle');await step(p,3);
      await p.locator('#qSel').selectOption('high');await p.waitForLoadState('networkidle');await step(p,3);
      await click(p,'#close-panel');await render(p,'quality-restored');
      assert.equal((await rotation(p)).active,true);
      await p.evaluate(()=>{
        const r=window.__renderer;window.qaLost=0;window.qaRestored=0;
        r.domElement.addEventListener('webglcontextlost',()=>window.qaLost++);
        r.domElement.addEventListener('webglcontextrestored',()=>window.qaRestored++);
        window.qaLoss=r.getContext().getExtension('WEBGL_lose_context');
        if(!window.qaLoss)throw new Error('WEBGL_lose_context unavailable');
        window.qaLoss.loseContext();
      });
      await p.waitForFunction(()=>window.qaLost===1,{},{timeout:10000});await p.waitForTimeout(250);
      await p.evaluate(()=>window.qaLoss.restoreContext());
      await p.waitForFunction(()=>window.qaRestored===1,{},{timeout:15000});await resetClock(p);await step(p,2);
      const restored=await render(p,'context-restored');assert.equal((await rotation(p)).active,true);
      await close(p);return {cycles:20,before,after,restored};
    });
  });
}
async function mobile(){
  await sr('SR-11',async()=>{
    const layouts=[];
    for(const [width,height] of [[360,640],[390,844],[844,390]]) await withPage({width,height,mobile:true,dpr:1},async p=>{
      await seekWorld(p);await open(p,24.936);
      const measure=()=>p.evaluate(()=>{
        const panel=document.getElementById('solar-rotation-observation'), box=panel.getBoundingClientRect();
        const stats=[...panel.querySelectorAll('button,input,summary')].map(e=>{const b=e.getBoundingClientRect();return {label:e.textContent?.trim()||e.getAttribute('aria-label'),width:b.width,height:b.height,x:b.x,y:b.y};});
        const r=window.__dbgState().solar.rotation, camera=window.__camera, sphere=window.__scene.getObjectByName('solar-rotation-sphere');
        const center=sphere.getWorldPosition(camera.position.clone().set(0,0,0)), distance=camera.position.distanceTo(center);
        const radius=sphere.geometry.boundingSphere.radius;center.project(camera);
        const cx=(center.x+1)*innerWidth/2,cy=(1-center.y)*innerHeight/2,rr=radius/Math.sqrt(distance**2-radius**2)/Math.tan(camera.fov*Math.PI/360)*innerHeight/2;
        return {controls:stats,panel:{x:box.x,y:box.y,w:box.width,h:box.height,scrollHeight:panel.scrollHeight,scrollWidth:panel.scrollWidth,clientWidth:panel.clientWidth},overflows:document.documentElement.scrollWidth>innerWidth,safeRect:r.safeRect,disc:{cx,cy,rr}};
      });
      const assertMeasure=(m)=>{
        assert.equal(m.overflows,false);assert.ok(m.panel.scrollWidth<=m.panel.clientWidth+1,'panel overflow');
        for(const c of m.controls)assert.ok(c.width>=43.9&&c.height>=43.9,JSON.stringify(c));
        const {cx,cy,rr}=m.disc,r=m.safeRect;assert.ok(rr*2>=119,'disc <120 CSSpx '+JSON.stringify(m.disc));
        assert.ok(cx-rr>=r.left-1&&cx+rr<=r.right+1&&cy-rr>=r.top-1&&cy+rr<=r.bottom+1,'disc unsafe '+JSON.stringify(m));
      };
      const compact=await measure();assertMeasure(compact);await render(p,`mobile-${width}x${height}`);
      await click(p,'#solar-rotation-legend summary');await p.waitForTimeout(100);await step(p,3);
      const legend=await measure();assertMeasure(legend);await render(p,`mobile-${width}x${height}-legend`);
      layouts.push({width,height,compact,legend});await close(p);
    });
    return layouts;
  });
}
async function regression(){
  await sr('SR-09',async()=>withPage({capture:true,width:480,height:300},async p=>{
    await open(p,24.936);const first=await stableHash(p);
    await p.evaluate(()=>{window.__views.solarRotation(0);window.__render();window.__views.solarRotation(24.936);});const second=await stableHash(p);
    assert.equal(second.hash,first.hash);return {first,second};
  }));
  await sr('SR-10',async()=>{
    const views=['home','moon','saturn','sun'];
    async function captures(base,withRoundTrip){
      return withPage({capture:true,base,width:480,height:300},async p=>{
        const out={};
        for(const v of views){
          await p.evaluate(v=>{window.__views[v]();window.__seek(3)},v);
          const before=await stableHash(p);let after;
          if(withRoundTrip){
            await open(p,24.936);await p.locator(exit).click();await p.evaluate(()=>window.__render());after=await stableHash(p);
          }
          out[v]={before,after};
        }
        return out;
      });
    }
    const old=await captures(baseline,false),current=await captures(url,true);
    const mismatches=[];
    for(const v of views){if(old[v].before.hash!==current[v].before.hash||current[v].before.hash!==current[v].after.hash)mismatches.push(v);}
    if(mismatches.length){report.regressionHashes={baseline:old,current};assert.fail('Hash mismatch: '+mismatches.join(', '));}
    return {baseline:old,current};
  });
}
async function performance(){
  await sr('SR-14-performance',async()=>{
    const duration=Number(process.env.QA_PERFORMANCE_SECONDS)||30;
    const measure=async mode=>withPage({width:720,height:480,controlled:false,solar:'on'},async p=>{
      await p.evaluate(mode=>{window.__seek(3);if(mode==='sun'){window.__views.sun();window.__play();}else{window.__views.solarRotation(0);document.querySelector('#solar-rotation-play').click();}},mode);
      await p.waitForLoadState('networkidle');await p.waitForTimeout(1000);
      const samples=await p.evaluate(({seconds,mode})=>new Promise(resolve=>{
        const intervals=[];const start=performance.now();let last=start;
        function tick(now){
          if(mode==='rotation'){
            const s=window.__dbgState().solar.rotation;
            if(s.paused)document.getElementById('solar-rotation-play').click();
          }
          intervals.push(now-last);last=now;
          if(now-start>=seconds*1000){intervals.shift();resolve(intervals);}else requestAnimationFrame(tick);
        }requestAnimationFrame(tick);
      }),{seconds:duration,mode});
      const sorted=samples.sort((a,b)=>a-b);return {frames:sorted.length,p50:sorted[Math.floor(sorted.length*.5)],p95:sorted[Math.floor(sorted.length*.95)],duration,stats:await state(p).then(s=>({calls:s.calls,triangles:s.triangles}))};
    });
    const before=await measure('sun'),after=await measure('rotation'),increase=(after.p95-before.p95)/before.p95*100;
    if(increase>20)report.performanceEvidence={before,after,increase};
    assert.ok(increase<=20,'p95 increase '+increase+'%');
    return {before,after,increase};
  });
}
try {
  // Failure of one whole section should not suppress the remaining requirements.
  for(const section of ['desktop','mobile','lifecycle','regression','performance']){
    if(!sections.includes(section))continue;
    try{await ({desktop,mobile,lifecycle,regression,performance})[section]();}
    catch(e){report.errors.push({type:'section',section,message:e.message,stack:e.stack});process.exitCode=1;}
  }
  if(report.results['SR-14-lifecycle']&&report.results['SR-14-performance'])report.results['SR-14']={status:
    report.results['SR-14-lifecycle'].status==='passed'&&report.results['SR-14-performance'].status==='passed'?'passed':'failed',parts:['SR-14-lifecycle','SR-14-performance']};
  for(let n=1;n<=14;n++){const id='SR-'+String(n).padStart(2,'0');report.results[id]??={status:'not-run',reason:'section not selected or terminated before this requirement'};}
  report.passed=[...Array(14)].every((_,i)=>report.results['SR-'+String(i+1).padStart(2,'0')].status==='passed')&&!report.errors.length;
  if(report.errors.length)process.exitCode=1;
} finally {
  await writeFile(output+'/report.json',JSON.stringify(report,null,2));await browser.close();
}
