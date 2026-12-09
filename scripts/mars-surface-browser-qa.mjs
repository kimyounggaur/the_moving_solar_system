// Browser acceptance for the Mars classroom. No injected pose or instrument data.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const requestedProfiles = (process.env.QA_PROFILES || 'desktop,classroom,mobile,mobile-landscape').split(',');
const profiles = [
  { name: 'desktop', width: 1280, height: 820, touch: false },
  { name: 'classroom', width: 1920, height: 1080, touch: false },
  { name: 'mobile', width: 390, height: 844, touch: true },
  { name: 'mobile-landscape', width: 844, height: 390, touch: true }
].filter(p=>requestedProfiles.includes(p.name));
const out = process.env.QA_OUTPUT_DIR || '/tmp/mars-surface-browser-qa';
const url = process.env.QA_URL || 'http://127.0.0.1:4198/';
const disabledUrl = process.env.QA_URL_DISABLED;
const authUrl=process.env.QA_AUTH_URL;const authorizedContexts=new WeakSet();
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/tmp/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2']});
await mkdir(out,{recursive:true});
const report={url:new URL(url).origin+new URL(url).pathname,browser:browser.version(),renderer:'SwiftShader software emulation',profiles:[],errors:[],disabled:'not run'};
const saveReport=()=>writeFile(join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
const elapsed=()=>performance.now();
const sleep=(page,ms)=>page.waitForTimeout(ms);
const norm=(angle)=>((angle+180)%360+360)%360-180;
function selector(page, id){return page.getByTestId(id);}
const snap=async(page,id)=>page.screenshot({path:join(out,id+'.png'),animations:'disabled'});
async function openFlight(page,target=url){
  const context=page.context();
  if(authUrl&&!authorizedContexts.has(context)&&new URL(authUrl).origin===new URL(target).origin){
    try{const authorization=await page.goto(authUrl,{waitUntil:'domcontentloaded',timeout:90000});if(!authorization?.ok())throw Error('preview authorization failed');authorizedContexts.add(context);}
    catch{throw Error('preview authorization failed');}
  }
  await page.addInitScript(()=>{
    localStorage.setItem('movingSolarSystem.intro.v1',JSON.stringify({seen:true}));
    localStorage.setItem('movingSolarSystem.audio.v1',JSON.stringify({enabled:false,volume:0}));
  });
  const response=await page.goto(target,{waitUntil:'domcontentloaded',timeout:90000});assert.equal(response.status(),200);
  await page.locator('#intro-exploration').click({timeout:90000});
  await selector(page,'exploration-screen').waitFor({timeout:90000});
  await page.waitForFunction(()=>document.querySelector('[data-testid="exploration-screen"]')?.dataset.ready==='true',null,{timeout:90000});
  await selector(page,'exploration-screen').getByRole('combobox',{name:'천체 선택'}).selectOption('mars');
  await selector(page,'mars-rover-exhibit').waitFor();
}
async function openSurface(page){
  const entry=selector(page,'mars-surface-entry');await entry.click();
  const start=selector(page,'surface-screen');
  const approach=selector(page,'mars-surface-approach');
  await Promise.race([start.waitFor({timeout:30000}),approach.waitFor({timeout:30000})]);
  if(await approach.isVisible())await approach.click();
  await start.waitFor({timeout:90000});
  return start;
}
async function probeEntry(page,result){
  const root=selector(page,'exploration-screen'),picker=root.getByRole('combobox',{name:'천체 선택'});
  const trigger=selector(page,'mars-surface-entry'),approach=selector(page,'mars-surface-approach');
  await trigger.click();
  await Promise.race([selector(page,'surface-screen').waitFor({timeout:30000}),approach.waitFor({timeout:30000})]);
  if(await approach.isVisible()){
    const cancel=page.getByRole('group',{name:'화성으로 접근'}).getByRole('button',{name:'취소'});
    await cancel.click();await approach.waitFor({state:'detached'});
    result.approachCancel=true;
    await trigger.click();await approach.waitFor();
    await picker.selectOption('earth');await trigger.waitFor({state:'detached'});await approach.waitFor({state:'detached'});
    await picker.selectOption('mars');await trigger.waitFor();result.targetCancel=true;
  }else{await finishReturn(page);result.approachCancel='initially in range';}
  await openSurface(page);await finishReturn(page);result.briefCancel=true;
  assert.equal(result.requests.length,0,'cancelling briefing does not request model');
}
async function probeModuleFailure(page,result){
  const route='**/assets/SurfaceScreen-*.js*';
  let firstFailure=null;
  await page.route(route,r=>{
    const path=new URL(r.request().url()).pathname;
    if(!firstFailure){firstFailure=path;return r.fulfill({status:503,body:'QA unavailable module'});}
    return r.continue();
  });
  await selector(page,'mars-surface-entry').click();const approach=selector(page,'mars-surface-approach');
  const fallback=page.getByRole('dialog',{name:'화성 표면 주행'});
  await Promise.race([approach.waitFor({timeout:30000}),fallback.waitFor({timeout:30000})]);
  if(await approach.isVisible())await approach.click();
  await fallback.getByText('화성 표면 화면을 열지 못했어요.').waitFor({timeout:30000});
  await page.unroute(route);await fallback.getByRole('button',{name:'다시 시도'}).click();
  await selector(page,'surface-screen').waitFor({timeout:30000});
  await finishReturn(page);result.moduleRetry=true;result.moduleFailedPath=firstFailure;
}
async function readPose(page){return selector(page,'surface-screen').evaluate(el=>({x:Number(el.dataset.poseX),z:Number(el.dataset.poseZ),heading:Number(el.dataset.headingDeg),speed:Number(el.dataset.speed),mode:el.dataset.mode,ready:el.dataset.ready}));}
async function ready(page){ await selector(page,'surface-drive-forward').waitFor({timeout:90000});await page.waitForFunction(()=>{
  const node=document.querySelector('[data-testid="surface-screen"]');return node&&Number.isFinite(Number(node.dataset.poseX))&&Number.isFinite(Number(node.dataset.poseZ));
},null,{timeout:90000}); }
async function verifyNoOverflow(page){const dimensions=await selector(page,'surface-screen').evaluate(el=>({w:el.clientWidth,scroll:el.scrollWidth,viewport:window.innerWidth}));assert.ok(dimensions.scroll<=Math.max(dimensions.w,dimensions.viewport)+2,JSON.stringify(dimensions));}
async function tool(page,id){ const button=selector(page,'surface-tool-'+id); if(!await button.isVisible()){const drawer=page.getByRole('button',{name:'탐사 도구',exact:false}).first();await drawer.click();}await button.click(); }
async function closeTool(page){const button=selector(page,'surface-instrument-close');if(await button.isVisible())await button.click();}
async function releaseMotion(page){for(const k of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'])await page.keyboard.up(k);await page.keyboard.down('Space');await sleep(page,350);await page.keyboard.up('Space');}
async function waitStopped(page){await page.waitForFunction(()=>{const n=document.querySelector('[data-testid="surface-screen"]');return n&&Math.abs(Number(n.dataset.speed))<.02;},null,{timeout:15000});await sleep(page,500);}
async function begin(page){await selector(page,'surface-start').click();await ready(page);}
async function smokeDrive(page,profile){
  const start=await readPose(page);
  const forward=selector(page,'surface-drive-forward');await forward.scrollIntoViewIfNeeded();
  const box=await forward.boundingBox();assert.ok(box,'visible forward control');
  let cdp=null;
  if(profile.touch){cdp=await page.context().newCDPSession(page);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});}
  else{await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();}
  try {
    await page.waitForFunction(()=>document.querySelector('[data-testid="surface-drive-forward"]')?.getAttribute('aria-pressed')==='true',null,{timeout:12000});
    await page.waitForFunction(({x,z})=>{const n=document.querySelector('[data-testid="surface-screen"]');return n&&Math.hypot(Number(n.dataset.poseX)-x,Number(n.dataset.poseZ)-z)>.12;},start,{timeout:70000});
  } finally {if(cdp){await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}else await page.mouse.up();}
  await waitStopped(page);
  const end=await readPose(page);assert.ok(Math.hypot(end.x-start.x,end.z-start.z)>.1,JSON.stringify({start,end,error:'actual rover motion is visible'}));
  await selector(page,'surface-view-mast').click();await selector(page,'surface-view-top').click();await selector(page,'surface-view-rear').click();
  return {start,end,travelM:Math.hypot(end.x-start.x,end.z-start.z)};
}
async function measureFrames(page,durationMs){
  return page.evaluate(duration=>new Promise(resolve=>{
    const deltas=[];let started,last;
    function frame(now){if(started===undefined){started=now;last=now;}else{deltas.push(now-last);last=now;}
      if(now-started<duration){requestAnimationFrame(frame);return;}
      const sorted=[...deltas].sort((a,b)=>a-b),mean=deltas.reduce((sum,dt)=>sum+dt,0)/Math.max(1,deltas.length);
      resolve({sampleCount:deltas.length,durationMs:now-started,meanFps:1000/mean,p95Ms:sorted[Math.min(sorted.length-1,Math.floor(sorted.length*.95))],longestMs:Math.max(...deltas)});
    }requestAnimationFrame(frame);
  }),durationMs);
}
async function driveTo(page,x,z,tolerance=1.1,reverse=false){
  // Steering uses the real held keyboard controls. Pose comes only from a read-only HUD.
  await selector(page,'surface-screen').evaluate(el=>{el.tabIndex=-1;el.focus();});
  const started=elapsed();let steering='';
  await page.keyboard.down(reverse?'ArrowDown':'ArrowUp');
  try{
    while(elapsed()-started<180000){
      const p=await readPose(page);const d=Math.hypot(x-p.x,z-p.z);
      if(d<tolerance)break;
      const targetHeading=Math.atan2(x-p.x,p.z-z)*180/Math.PI+(reverse?180:0);
      const difference=norm(targetHeading-p.heading)*(reverse?-1:1);
      const next=Math.abs(difference)<2?'':difference>0?'ArrowRight':'ArrowLeft';
      if(steering!==next){if(steering)await page.keyboard.up(steering);steering=next;if(steering)await page.keyboard.down(steering);}
      await sleep(page,110);
    }
  }finally{if(steering)await page.keyboard.up(steering);await releaseMotion(page);await waitStopped(page);}
  const current=await readPose(page);assert.ok(Math.hypot(x-current.x,z-current.z)<=tolerance+1.0,JSON.stringify({goal:{x,z},current}));return current;
}
async function recordOptical(page){
  await tool(page,'optical');await selector(page,'surface-aim-A').click();
  await selector(page,'surface-capture').click();await selector(page,'surface-photo').waitFor();
  await selector(page,'surface-annotation-keyboard').click();
  await selector(page,'surface-instrument-save').click();
  await selector(page,'surface-instrument-close').waitFor({state:'detached'});
}
async function recordRock(page){
  await tool(page,'spectrometer');
  await selector(page,'surface-aim-B-light').click();await selector(page,'surface-rock-measure').click();
  await selector(page,'surface-aim-B-dark').click();await selector(page,'surface-rock-measure').click();
  await selector(page,'surface-instrument-save').click();
  await selector(page,'surface-instrument-close').waitFor({state:'detached'});
}
async function recordRadar(page){
  await tool(page,'radar');await selector(page,'surface-radar-start').click();
  await driveTo(page,93.4,42,.5);
  assert.match(await selector(page,'surface-radar-progress').textContent(),/100\s*%/);
  await selector(page,'surface-radar-start').click();
  await selector(page,'surface-instrument-save').click();
  await selector(page,'surface-instrument-close').waitFor({state:'detached'});
}
async function actualJourney(page,result){
  result.realJourney={waypoints:[]};
  const record=result.realJourney;
  const waypoint=async(x,z,tolerance,reverse=false)=>{record.waypoints.push(await driveTo(page,x,z,tolerance,reverse));};
  await waypoint(29,64,.8);await recordOptical(page);record.optical=true;await snap(page,'desktop-real-A');
  for(const [x,z] of [[38,64],[45,56],[50,47]])await waypoint(x,z,.9);
  await recordRock(page);record.rockPair=true;await snap(page,'desktop-real-B');
  await waypoint(46.6,53.1,.6,true);
  for(const [x,z] of [[49.3,51.6],[62,51],[66,45.5],[70,42]])await waypoint(x,z,.8);
  await recordRadar(page);record.radar=true;await snap(page,'desktop-real-C');
  await tool(page,'journal');const journal=selector(page,'surface-journal');
  assert.equal(await journal.getByRole('checkbox',{name:'근거 선택'}).count(),3);
  await journal.getByRole('checkbox',{name:'근거 선택'}).first().check();await journal.getByRole('checkbox',{name:'근거 선택'}).nth(1).check();
  await selector(page,'surface-observed').fill('A의 층과 B의 두 표적을 기록했습니다.');
  await selector(page,'surface-interpretation').fill('관측 단서로 지표 물질의 형성을 비교할 수 있습니다.');
  await selector(page,'surface-submit').click();await journal.getByText('탐구 설명이 관측일지에 저장되었습니다.',{exact:true}).waitFor();
  record.complete=true;await snap(page,'desktop-real-journal');await journal.getByRole('button',{name:'닫기',exact:true}).click();
}
async function finishReturn(page){
  await selector(page,'surface-return').click();
  const surface=selector(page,'surface-screen');
  if(await surface.isVisible()){
    const keep=surface.getByRole('button',{name:'기록하고 복귀',exact:false});
    if(await keep.isVisible())await keep.click();
  }
  await surface.waitFor({state:'detached',timeout:40000});
  await selector(page,'mars-surface-entry').waitFor();
  assert.ok(await selector(page,'mars-rover-exhibit').isVisible(),'old rover exhibit remains visible');
  assert.equal(await selector(page,'exploration-screen').getByRole('combobox',{name:'천체 선택'}).inputValue(),'mars');
}
async function lightJourney(page,result){
  // The lightweight mode must still exercise authentic user actions and persisted evidence.
  await openSurface(page);await selector(page,'surface-lightweight').click();await ready(page);console.log(result.name,'lightweight ready');
  await lightweightSite(page,'A');await tool(page,'optical');console.log(result.name,'lightweight optical opened');await selector(page,'surface-aim-A').click();
  await selector(page,'surface-capture').click();await selector(page,'surface-photo').waitFor();
  if(await selector(page,'surface-annotation-keyboard').isVisible())await selector(page,'surface-annotation-keyboard').click();
  else {const annotation=selector(page,'surface-annotation');const box=await annotation.boundingBox();assert.ok(box);await annotation.click({position:{x:box.width*.3,y:box.height*.4}});await annotation.click({position:{x:box.width*.6,y:box.height*.6}});}
  await snap(page,result.name+'-optical');await selector(page,'surface-instrument-save').click();await selector(page,'surface-instrument-close').waitFor({state:'detached'});console.log(result.name,'lightweight optical saved');
  await lightweightSite(page,'B');await tool(page,'spectrometer');
  await selector(page,'surface-aim-B-light').click();await selector(page,'surface-rock-measure').click();
  await selector(page,'surface-rock-measure').click();assert.equal(await selector(page,'surface-instrument-save').isEnabled(),false,'duplicate light target does not complete B');
  await selector(page,'surface-aim-B-dark').click();await selector(page,'surface-rock-measure').click();
  await snap(page,result.name+'-rock');await selector(page,'surface-instrument-save').click();await selector(page,'surface-instrument-close').waitFor({state:'detached'});console.log(result.name,'lightweight rock pair saved');
  await lightweightSite(page,'C');await tool(page,'radar');
  await selector(page,'surface-radar-start').click();
  // Completion of the actual lightweight route is checked by its visible progress.
  await lightweightRadar(page);
  const progress=await selector(page,'surface-radar-progress').textContent();
  assert.match(progress||'',/100\s*%/);result.radarProgress=progress;
  await selector(page,'surface-radar-start').click();
  await snap(page,result.name+'-radar');await selector(page,'surface-instrument-save').click();await selector(page,'surface-instrument-close').waitFor({state:'detached'});console.log(result.name,'lightweight radar saved');
  await tool(page,'journal');const journal=selector(page,'surface-journal');
  await journal.waitFor();await journal.getByRole('checkbox',{name:'근거 선택'}).first().check();
  await journal.getByRole('checkbox',{name:'근거 선택'}).nth(1).check();
  await selector(page,'surface-observed').fill('A 사진에서 암석 표면의 층을 보았습니다.');
  await selector(page,'surface-interpretation').fill('관측 단서로 여러 시기에 물질이 쌓였을 가능성을 생각합니다.');
  await selector(page,'surface-submit').click();
  await journal.getByText('탐구 설명이 관측일지에 저장되었습니다.',{exact:true}).waitFor({timeout:20000});
  await snap(page,result.name+'-journal');result.complete=true;
  await journal.getByRole('button',{name:'닫기',exact:true}).click();await finishReturn(page);
  // Re-open stored run, then verify that records and conclusion survived a page reload.
  await openFlight(page);await openSurface(page);await selector(page,'surface-resume').click();await ready(page);
  await tool(page,'journal');await selector(page,'surface-journal').getByText('탐구 완료',{exact:false}).waitFor({timeout:20000});
  assert.equal(await selector(page,'surface-journal').getByRole('checkbox',{name:'근거 선택'}).count(),3);
  result.persisted=true;
  await selector(page,'surface-journal').getByRole('button',{name:'닫기',exact:true}).click();await finishReturn(page);
  await selector(page,'exploration-journal-open').click();const global=selector(page,'journal-dialog');await global.waitFor();
  await selector(page,'journal-surface-filter').click();await global.getByText('탐구 결과',{exact:false}).first().waitFor();
  assert.ok(await global.locator('[data-testid^="journal-record-"]').count()>=3);
  const conclusions=global.locator('[data-testid^="journal-surface-conclusion-"]');
  const found=conclusions.filter({hasText:'A 사진에서 암석 표면의 층을 보았습니다.'});await found.locator('summary').click();
  assert.ok(await found.getByText('A 사진에서 암석 표면의 층을 보았습니다.',{exact:true}).isVisible());
  await snap(page,result.name+'-global-journal');result.globalJournal=true;
}
async function lightweightSite(page,site){const label=site==='C'?'C0':site;const id=selector(page,'surface-light-site-'+label);if(await id.isVisible())await id.click();else await page.getByRole('button',{name:new RegExp('^'+site+'(?:0|\\s|$)')}).last().click();}
async function lightweightRadar(page){
  // Route jump is deliberately unavailable while measuring: use the real driving control.
  const forward=selector(page,'surface-drive-forward');await forward.scrollIntoViewIfNeeded();
  const box=await forward.boundingBox();assert.ok(box,'radar drive control remains visible');
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();
  try{await page.waitForFunction(()=>{const el=document.querySelector('[data-testid="surface-radar-progress"]');return !!el&&/100\s*%/.test(el.textContent||'');},null,{timeout:120000});}
  finally{await page.mouse.up();}await waitStopped(page);
}
async function runProfile(profile){
  const context=await browser.newContext({viewport:{width:profile.width,height:profile.height},isMobile:profile.touch,hasTouch:profile.touch,deviceScaleFactor:1,reducedMotion:'reduce'});
  const page=await context.newPage();page.setDefaultTimeout(30000);
  const result={...profile,requests:[],errors:[],status:'running'};report.profiles.push(result);
  page.on('pageerror',error=>result.errors.push(error.message));
  page.on('request',request=>{const path=new URL(request.url()).pathname;if(path.includes('/mars-2020-perseverance/')&&path.endsWith('.glb'))result.requests.push(path);});
  try{
    await openFlight(page);await snap(page,profile.name+'-card');
    assert.equal(result.requests.length,0,'initial game does not load rover models');
    if(process.env.QA_ENTRY_ONLY==='1'){await probeEntry(page,result);assert.deepEqual(result.errors,[]);result.status='pass';return;}
    if(process.env.QA_LIGHT_ONLY==='1'){await lightJourney(page,result);assert.deepEqual(result.errors,[]);result.status='pass';return;}
    const modeBefore=await selector(page,'exploration-camera-toggle').getAttribute('data-mode');
    if(profile.name==='desktop'){if(process.env.QA_MODULE_RETRY==='1')await probeModuleFailure(page,result);await probeEntry(page,result);}
    await openSurface(page);await snap(page,profile.name+'-brief');
    assert.equal(await selector(page,'exploration-screen').getAttribute('inert'),'');
    assert.equal(result.requests.length,0,'briefing does not load models');
    let t=elapsed();await begin(page);result.loadMs=Math.round(elapsed()-t);
    const quality=await selector(page,'surface-canvas').getAttribute('data-surface-quality');result.quality=quality;const expected=profile.touch||quality==='software-low'?'mobile.glb':'web.glb';assert.ok(result.requests.some(p=>p.endsWith(expected)),`expected model ${expected}`);assert.equal(new Set(result.requests).size,1,'only one initial quality grade acquired');
    await verifyNoOverflow(page);await snap(page,profile.name+'-3d');
    if(process.env.QA_PERF_SECONDS){
      await sleep(page,5000);
      const duration=Number(process.env.QA_PERF_SECONDS)*1000;
      await selector(page,'surface-screen').evaluate(el=>{el.tabIndex=-1;el.focus();});
      result.performance=[];
      const rounds=Math.max(1,Number(process.env.QA_PERF_REPEATS||'1'));
      for(let round=0;round<rounds;round++){
        const frames=measureFrames(page,duration);
        await page.keyboard.down('ArrowUp');
        try{await sleep(page,duration*.4);await page.keyboard.down('ArrowRight');await sleep(page,duration*.25);await page.keyboard.up('ArrowRight');await sleep(page,duration*.35);}
        finally{await releaseMotion(page);}
        result.performance.push(await frames);await waitStopped(page);
      }
      // The software-rendered browser estimates animation-loop intervals, not live GPU FPS.
      result.performanceNote='Headless Chromium/SwiftShader; held keyboard driving, no real-device frame certification';
      await page.getByRole('button',{name:'안전 위치 복구'}).click();
    }
    result.drive=await smokeDrive(page,profile);
    if(process.env.QA_REAL_JOURNEY==='1'&&profile.name==='desktop'){await actualJourney(page,result);}
    else if(process.env.QA_REAL_A==='1'&&profile.name==='desktop'){
      result.realA=await driveTo(page,29,64);await tool(page,'optical');await selector(page,'surface-aim-A').click();await selector(page,'surface-capture').click();await selector(page,'surface-photo').waitFor();await snap(page,'desktop-real-A');await closeTool(page);
    }
    await finishReturn(page);
    assert.equal(await selector(page,'exploration-camera-toggle').getAttribute('data-mode'),modeBefore);
    assert.equal(await selector(page,'mars-surface-entry').evaluate(el=>document.activeElement===el),true,'surface entry receives focus after return');
    // A real 503 must expose recovery and lightweight entry. Keep the route active throughout the fallback journey.
    await page.route('**/remaster/mars-2020-perseverance/*.glb',route=>route.fulfill({status:503,body:'QA unavailable model'}));
    await openSurface(page);await selector(page,'surface-start').click();await selector(page,'surface-lightweight').waitFor({timeout:40000});await snap(page,profile.name+'-load-error');
    await selector(page,'surface-lightweight').click();await ready(page);result.loadFailureRecovery=true;
    await finishReturn(page);await page.unroute('**/remaster/mars-2020-perseverance/*.glb');
    await lightJourney(page,result);
    assert.deepEqual(result.errors,[]);result.status='pass';
  }catch(error){result.status='fail';result.failure=error.stack||String(error);report.errors.push(profile.name+': '+error.message);await snap(page,profile.name+'-failure').catch(()=>{});console.error('FAIL',profile.name,error.message);}
  finally{await context.close();await saveReport();console.log(result.status.toUpperCase(),profile.name);}
}
try {
  for(const profile of profiles)await runProfile(profile);
  if(disabledUrl){const context=await browser.newContext({viewport:{width:1280,height:820},reducedMotion:'reduce'});try{const page=await context.newPage();await openFlight(page,disabledUrl);assert.equal(await selector(page,'mars-surface-entry').count(),0);assert.ok(await selector(page,'mars-rover-exhibit').isVisible());assert.ok(await selector(page,'lesson-mars-seasons').isVisible());report.disabled='pass';}catch(error){report.disabled='fail';report.errors.push('disabled '+error.message);}finally{await context.close();await saveReport();}}
}finally{await browser.close();await saveReport();}
assert.deepEqual(report.errors,[]);
