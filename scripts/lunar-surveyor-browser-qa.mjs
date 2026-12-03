/** Browser acceptance of the lunar surveyor against the actual app. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { selectExplorationCamera, selectExplorationTool } from './panel-qa-controls.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.QA_URL || 'http://127.0.0.1:4198';
const baseline = process.env.QA_BASELINE_URL;
const out = process.env.QA_OUTPUT_DIR || '/tmp/lunar-surveyor-browser-qa';
const sections = (process.env.QA_SECTIONS || 'native,mobile,survey,failures,fallback,lifecycle,storage').split(',');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/usr/bin/chromium',
  args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2'],
});
await mkdir(out,{recursive:true});
const report = {url,baseline,browser:browser.version(),date:new Date().toISOString(),results:{},failures:{},limitations:[
  'Chromium with SwiftShader software WebGL. Physical GPUs, real mobile devices, Safari and OS screen readers are not measured.',
]};
const nozzleIds = ['main-left','main-right','reverse-left','reverse-right','lift-left','lift-right','descent-left','descent-right'];
const assetUrl = /\/assets\/ship\/lunar-surveyor\/([^/?]+\.glb)(?:\?|$)/;
const stable = (a,b)=>assert.deepEqual(a,b);
const dbg = p=>p.evaluate(()=>window.__dbgState());
const until = (p,fn,arg,timeout=30000)=>p.waitForFunction(fn,arg,{polling:50,timeout});
const shot = (p,name)=>p.screenshot({path:join(out,name+'.png'),timeout:30000,animations:'disabled',scale:'css'});
const nativeControls = p=>p.locator('#viewport');
const surveyScreen = p=>p.getByTestId('exploration-screen');
const scan = p=>p.getByTestId('instrument-scan');
const save = p=>p.getByTestId('instrument-save');
const canvas = p=>p.locator('.exploration-canvas');
const panel = p=>p.getByTestId('instrument-panel');
let allContexts = [];
async function tab({width=800,height=500,mobile=false, motion='reduce',address=url,init,route,traceIntro=false}={}){
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,
    isMobile:mobile,hasTouch:mobile,reducedMotion:motion});
  allContexts.push(context);
  const p=await context.newPage();p.setDefaultTimeout(24000);
  const assets=[],responses=[],errors=[],httpErrors=[];
  p.on('request',request=>{
    const m=request.url().match(assetUrl);
    if(m)assets.push(m[1]);
  });
  p.on('response',response=>{
    const m=response.url().match(assetUrl);
    if(m)responses.push([m[1],response.status()]);
    if(response.status()>=400)httpErrors.push([new URL(response.url()).pathname,response.status()]);
  });
  p.on('pageerror',e=>errors.push(e.message));
  if(init)await p.addInitScript(init);
  if(traceIntro)await p.addInitScript(()=>{
    window.__lunarIntroEvents={};
    for (const event of ['solar:intro-terminal-frame','solar:intro-first-native-frame']) document.addEventListener(event,()=>{
      window.__lunarIntroEvents[event]=window.__dbgState()?.introLanding;
    },{once:true});
  });
  if(route)await route(p);
  await p.goto(address,{waitUntil:'domcontentloaded',timeout:60000});
  await until(p,()=>Boolean(window.__intro?.state?.().ready));
  return {p,context,assets,responses,errors,httpErrors};
}
async function enterPilot(t){
  assert.equal(t.assets.length,0,'Decorative GLB requested on intro');
  await t.p.locator('#introGo').click();
  await t.p.locator('#intro').waitFor({state:'detached',timeout:40000});
  const s=await dbg(t.p);assert.equal(s.targetId,'moon');assert.equal(s.viewMode,1);
  stable(s.input,{forward:0,turn:0,lift:0});
  return s;
}
async function nativeMode(p,mode){
  await nativeControls(p).focus();await p.keyboard.press('Digit'+mode);
  await until(p,m=>window.__dbgState().viewMode===m,mode);
}
async function assertOutput(p,expected){
  await until(p,ids=>{
    const output=window.__dbgState().thrusterOutput??{};
    const actual=Object.entries(output).filter(([,n])=>n>0).map(([id])=>id).sort();
    return JSON.stringify(actual)===JSON.stringify(ids);
  },[...expected].sort(),5000);
}
async function pilotKey(p,key,expected){
  await nativeControls(p).focus();await p.keyboard.down(key);
  try{await assertOutput(p,expected);}finally{await p.keyboard.up(key);}
  await assertOutput(p,[]);
}
async function surveyEnter(p){
  await p.locator('#exploration-open').click();
  await surveyScreen(p).waitFor({state:'visible',timeout:40000});
  await until(p,()=>document.querySelector('[data-testid=exploration-screen]')?.dataset.ready==='true');
}
async function rows(p){
  return p.evaluate(async()=>{
    if(!(await indexedDB.databases()).some(x=>x.name==='solar-exploration'))return [];
    return new Promise((resolve,reject)=>{
      const open=indexedDB.open('solar-exploration',2);
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{
        const db=open.result;if(!db.objectStoreNames.contains('observations')){db.close();return resolve([]);}
        const read=db.transaction('observations').objectStore('observations').getAll();
        read.onerror=()=>{db.close();reject(read.error);};
        read.onsuccess=async()=>{db.close();resolve(await Promise.all(read.result.map(async r=>({id:r.id,bodyId:r.bodyId,featureId:r.featureId,instrument:r.instrument,
          photoSize:r.photo?.size??0,photoType:r.photo?.type??'',viewKind:r.world?.viewKind,mode:r.world?.mode,
          photo:r.photo?Array.from(new Uint8Array(await r.photo.arrayBuffer())):null}))));};
      };
    });
  });
}
async function waitText(p,sel,pattern,timeout=24000){
  await until(p,({sel,pattern})=>new RegExp(pattern).test(document.querySelector(sel)?.textContent??''),{sel,pattern},timeout);
}
async function aimMoon(p,mode=1,move=true){
  if(await canvas(p).getAttribute('data-ship-mode')!==String(mode)) await selectExplorationCamera(p,mode);
  await selectExplorationTool(p,'optical');
  await p.getByTestId('observation-feature').selectOption('crater');
  if(move)await panel(p).getByRole('button',{name:'관측 위치로 이동',exact:true}).click();
  await panel(p).getByRole('button',{name:/선택 지점 조준/}).click();
  await until(p,()=>{const el=document.querySelector('[data-testid=instrument-scan]');return !!el&&!el.disabled&&!el.hidden;});
}
async function acquireMoon(p,{index,key=false}){
  const previous=await rows(p);
  if(key) { await p.locator('.exploration-screen').evaluate(el=>{el.tabIndex=-1;el.focus();});await p.keyboard.press('r'); }
  else await scan(p).click();
  await waitText(p,'.inst-live','관측 완료');
  assert.equal((await rows(p)).length,previous.length);
  assert.equal(await save(p).isEnabled(),true);
  if(key) { await p.locator('.exploration-screen').focus();await p.keyboard.press('p'); }
  else await save(p).click();
  await waitText(p,'.inst-live','일지 저장 완료');
  const now=await rows(p), record=now.find(r=>!previous.some(pr=>pr.id===r.id));
  assert.equal(now.length,previous.length+1);
  assert.ok(record?.photoSize>0);
  stable([record.bodyId,record.featureId,record.instrument],['moon','crater','optical']);
  await writeFile(join(out,'moon-record-'+index+'.png'),Buffer.from(record.photo));
  return {...record,photo:undefined};
}
async function native(){
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  const t=await tab({motion:'no-preference',traceIntro:true,route:async p=>{
    await p.route('**/assets/ship/lunar-surveyor/cockpit.glb',async route=>{await gate;await route.continue().catch(()=>{});});
  }});
  const p=t.p;
  try{
    const first=await enterPilot(t);
    assert.equal(first.cockpit3D,false);
    assert.equal(await p.locator('#cockpit-frame').isVisible(),true);
    const intro=await p.evaluate(()=>({state:window.__intro.state(),events:window.__lunarIntroEvents}));
    assert.equal(intro.state.branchMs,750);
    release();
    await until(p,()=>window.__dbgState().cockpit3D===true);
    await shot(p,'Q01-native-cockpit');
    const frames=await p.evaluate(()=>document.querySelector('#cockpit-frame').dataset.model);
    assert.equal(frames,'3d'); assert.equal((await dbg(p)).cockpitReady,true);
    await pilotKey(p,'Space',['lift-left','lift-right']);
    await pilotKey(p,'ShiftLeft',['descent-left','descent-right']);
    await pilotKey(p,'ArrowDown',['reverse-left','reverse-right']);
    await pilotKey(p,'ArrowLeft',['main-right']);
    await pilotKey(p,'ArrowRight',['main-left']);
    await pilotKey(p,'ArrowUp',['main-left','main-right']);
    await nativeControls(p).focus();
    await p.keyboard.down('ArrowUp');await p.keyboard.down('ArrowLeft');
    await assertOutput(p,['main-left','main-right']);
    const pair=(await dbg(p)).thrusterOutput;
    assert.ok(Math.abs(pair['main-left']-.28)<1e-6&&Math.abs(pair['main-right']-1)<1e-6);
    await p.keyboard.up('ArrowLeft');await p.keyboard.up('ArrowUp');await assertOutput(p,[]);
    await nativeControls(p).focus();await p.keyboard.down('Space');await assertOutput(p,['lift-left','lift-right']);
    await p.keyboard.press('Digit2');await assertOutput(p,[]);await p.keyboard.up('Space');
    await until(p,()=>window.__dbgState().viewMode===2);
    await until(p,()=>window.__dbgState().shipVisible);
    await p.waitForTimeout(500);await shot(p,'Q02-native-near');
    await nativeControls(p).focus();await p.keyboard.down('Space');await assertOutput(p,['lift-left','lift-right']);await shot(p,'Q04-native-near-lift');await p.keyboard.up('Space');await assertOutput(p,[]);
    await nativeMode(p,3);await p.waitForTimeout(500);await shot(p,'Q02-native-far');
    await nativeMode(p,4);assert.equal((await dbg(p)).shipVisible,false);
    assert.equal(await p.locator('#cockpit-frame').isVisible(),false);
    assert.equal(await p.locator('.ship-thrust-instrument:visible').count(),0);
    const target=(await dbg(p)).targetId;
    for(let i=0;i<20;i++){await p.keyboard.press(String(1+i%4));}
    await nativeMode(p,1);
    stable((await dbg(p)).targetId,target);await assertOutput(p,[]);
    await until(p,()=>window.__dbgState().cockpit3D===true);
    await p.locator('#ship-view-toggle').click();
    await p.locator('#cockpit-zoom button[data-zoom=in]').focus();await p.keyboard.press('Space');await assertOutput(p,[]);
    await p.locator('#ship-view-toggle').click();
    await nativeControls(p).focus();await p.keyboard.down('Space');await assertOutput(p,['lift-left','lift-right']);
    await p.evaluate(()=>window.dispatchEvent(new Event('blur')));await assertOutput(p,[]);await p.keyboard.up('Space');
    return {Q01:{fallbackBeforeLoad:true,intro,frames},Q02:{rapidChanges:20,target,requests:t.assets,responses:t.responses},Q04:{allNozzles:nozzleIds,combined:[pair['main-left'],pair['main-right']],blurCleared:true,uiSpaceNoLift:true},errors:t.errors,httpErrors:t.httpErrors};
  }finally{release();}
}

async function mobile(){
  const result=[];
  for(const [width,height] of [[390,844],[360,640],[844,390],[1280,720]]){
    const t=await tab({width,height,mobile:width!==1280});
    const p=t.p; await enterPilot(t);
    await until(p,()=>window.__dbgState().cockpit3D===true);
    // The design deliberately puts zoom buttons inside the view disclosure.
    // Exercise the actual canvas gestures with the disclosure closed.
    const zoomToggle=p.locator('#ship-view-toggle');
    if(await zoomToggle.getAttribute('aria-expanded')==='true')await zoomToggle.click();
    const hit=await p.evaluate(()=>{
      const clear=(x,y)=>{const e=document.elementFromPoint(x,y);return e?.matches('#viewport canvas,.lbl');};
      for(const yr of [.32,.40,.46,.28,.52,.22]){
        for(const xr of [.5,.43,.58,.35,.65]){
          const x=Math.round(innerWidth*xr),y=Math.round(innerHeight*yr),halfGap=Math.round(Math.min(innerWidth*.18,95));
          if(clear(x,y)&&clear(x-halfGap,y)&&clear(x+halfGap,y))return {x,y,halfGap};
        }
      }
      return null;
    });
    assert.ok(hit,'No unobstructed gesture area');
    if(width!==1280){
      const cdp=await t.context.newCDPSession(p);
      const pinch=async (from,to)=>{
        const points=gap=>[{x:hit.x-gap,y:hit.y,id:1},{x:hit.x+gap,y:hit.y,id:2}];
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points(from)});
        for(let step=1;step<=4;step++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points(Math.round(from+(to-from)*step/4))});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      };
      const inner=Math.max(12,Math.round(hit.halfGap/3));
      for(let n=0;n<4&&(await dbg(p)).viewFov>22;n++)await pinch(inner,hit.halfGap);
      await until(p,()=>window.__dbgState().viewFov===22);
      await shot(p,'Q03-'+width+'x'+height+'-22');
      for(let n=0;n<4&&(await dbg(p)).viewFov<65;n++)await pinch(hit.halfGap,inner);
    }else{
      await p.mouse.move(hit.x,hit.y);
      for(let n=0;n<12&&(await dbg(p)).viewFov>22;n++)await p.mouse.wheel(0,-240);
      await until(p,()=>window.__dbgState().viewFov===22);
      await shot(p,'Q03-'+width+'x'+height+'-22');
      for(let n=0;n<12&&(await dbg(p)).viewFov<65;n++)await p.mouse.wheel(0,240);
    }
    await until(p,()=>window.__dbgState().viewFov===65);
    await shot(p,'Q03-'+width+'x'+height+'-65');
    const sizes=await p.evaluate(()=>{
      const bounds=el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height];};
      const targets=[...document.querySelectorAll('#cockpit-zoom button,#flight-controls button,#ship-view-toggle,#ship-view-choices button')]
        .filter(el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');
      return targets.map(el=>({label:el.getAttribute('aria-label')||el.textContent.trim(),bounds:bounds(el)}));
    });
    assert.ok(sizes.every(x=>x.bounds[0]>=0&&x.bounds[1]>=0&&x.bounds[0]+x.bounds[2]<=width+1&&x.bounds[1]+x.bounds[3]<=height+1),'A flight control clipped');
    if(width!==1280){
      const lift=p.locator('#flight-lift button[data-lift="1"]');
      const box=await lift.boundingBox();assert.ok(box);
      // Touch emulation through CDP exercises the actual pointer-capture path.
      const cdp=await t.context.newCDPSession(p);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
      await assertOutput(p,['lift-left','lift-right']);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await assertOutput(p,[]);
    }
    const small=sizes.filter(x=>x.bounds[2]<44||x.bounds[3]<44);
    result.push({width,height,zoom:[22,65],controls:sizes,under44px:small,errors:t.errors,httpErrors:t.httpErrors});
    await t.context.close();
  }
  return {Q03:result,Q10:{touch:true,reducedMotion:true,physicalDevice:false,screenReader:false}};
}
async function survey(){
  const t=await tab({width:1280,height:720});const p=t.p;await enterPilot(t);await surveyEnter(p);
  await until(p,()=>document.querySelector('.exploration-canvas')?.dataset.shipCockpit==='3d');
  assert.equal(await canvas(p).getAttribute('data-optical-active'),'false');
  await shot(p,'Q06-survey-card');
  await selectExplorationCamera(p,2);
  await selectExplorationTool(p,'optical');
  await until(p,()=>document.querySelector('.exploration-canvas')?.dataset.opticalActive==='true');
  await shot(p,'Q06-survey-optical-active');
  assert.equal((await rows(p)).length,0);
  await selectExplorationTool(p,'radar');
  await until(p,()=>document.querySelector('.exploration-canvas')?.dataset.opticalActive==='false');
  await selectExplorationTool(p,'optical');
  await aimMoon(p,1);
  await waitText(p,'[data-testid=optical-status]','촬영 준비');
  const first=await acquireMoon(p,{index:1,key:true});
  await p.keyboard.press('p');assert.equal((await rows(p)).length,1);
  await shot(p,'Q07-survey-saved');
  await aimMoon(p,2);
  const second=await acquireMoon(p,{index:2});
  assert.equal(await canvas(p).getAttribute('data-ship-mode'),'2');
  await shot(p,'Q09-survey-near-pan');
  await p.keyboard.press('Escape');
  await until(p,()=>document.querySelector('.exploration-canvas')?.dataset.opticalActive==='false');
  await p.getByTestId('exploration-journal-open').click();
  await p.getByTestId('journal-dialog').waitFor({state:'visible'});
  await p.getByTestId('journal-record-'+first.id).click();
  await p.locator('.journal-photo').waitFor({state:'visible'});
  await shot(p,'Q07-survey-journal');
  return {Q06:{activeOnlyWithPanel:true,noAutomaticRecords:true},Q07:{before:0,after:2,records:[first,second],journalOpened:true},Q09:{photos:['moon-record-1.png','moon-record-2.png'],surveyorMode2Restored:true},assets:t.assets,responses:t.responses,errors:t.errors,httpErrors:t.httpErrors};
}
async function failures(){
  const t=await tab({route:async p=>p.route(assetUrl,route=>route.fulfill({status:404,body:'QA decorative model unavailable'}))});
  const p=t.p;await enterPilot(t);await p.waitForTimeout(400);
  assert.equal((await dbg(p)).cockpit3D,false);
  assert.equal(await p.locator('#cockpit-frame').isVisible(),true);
  await pilotKey(p,'Space',['lift-left','lift-right']);
  await nativeMode(p,2);assert.equal((await dbg(p)).shipVisible,true);
  await surveyEnter(p);await aimMoon(p,1);
  await p.evaluate(()=>{
    const real=HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob=function(cb,...args){
      HTMLCanvasElement.prototype.toBlob=real;cb(null);
    };
  });
  await scan(p).click();await waitText(p,'[data-testid=exploration-notice]','사진을 생성할 수 없어요');
  assert.equal((await rows(p)).length,0);
  const record=await acquireMoon(p,{index:'retry'});
  await shot(p,'Q08-recovered-photo');
  return {Q08:{missingGLBFallback:true,failedPhotoNoRecord:true,retry:record},errors:t.errors,httpErrors:t.httpErrors};
}
async function fallback(){
  const t=await tab({init:()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args){if(this.classList.contains('exploration-canvas')&&/webgl/i.test(kind))return null;return get.call(this,kind,...args);}
  }});const p=t.p;await enterPilot(t);await surveyEnter(p);
  assert.equal(await surveyScreen(p).getAttribute('data-static'),'true');
  await p.getByTestId('static-observation').waitFor({state:'visible'});
  await selectExplorationTool(p,'optical');
  await p.getByTestId('observation-feature').selectOption('crater');
  await panel(p).getByRole('button',{name:/선택 지점 조준/}).click();
  const record=await acquireMoon(p,{index:'static'});
  assert.equal(record.viewKind,'fixed');
  await shot(p,'Q10-static-view');
  return {Q10:{staticFallback:true,record},errors:t.errors,httpErrors:t.httpErrors};
}
async function storage(){
  const t=await tab();const p=t.p;await enterPilot(t);await surveyEnter(p);await aimMoon(p,1);
  await scan(p).click();await waitText(p,'.inst-live','관측 완료');
  assert.equal((await rows(p)).length,0);
  await p.evaluate(()=>{
    window.__qaIdbOpen=IDBFactory.prototype.open;
    IDBFactory.prototype.open=function(){throw new DOMException('QA temporary storage unavailable','SecurityError');};
  });
  await save(p).click();await waitText(p,'[data-testid=exploration-notice]','이번 수업 동안만 보관');
  await p.getByTestId('exploration-journal-open').click();await p.getByTestId('journal-dialog').waitFor({state:'visible'});
  const records=p.locator('.journal-records button');assert.equal(await records.count(),1);
  await records.click();await p.getByRole('button',{name:'저장 다시 시도',exact:true}).waitFor({state:'visible'});
  await p.evaluate(()=>{IDBFactory.prototype.open=window.__qaIdbOpen;delete window.__qaIdbOpen;});
  await p.getByRole('button',{name:'저장 다시 시도',exact:true}).click();
  await until(p,()=>!Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim()==='저장 다시 시도'));
  const saved=await rows(p);assert.equal(saved.length,1);assert.ok(saved[0].photoSize>0);
  return {Q08:{temporarySave:true,retryWithOriginalPhoto:true,recordId:saved[0].id,photoSize:saved[0].photoSize},errors:t.errors,httpErrors:t.httpErrors};
}
async function lifecycle(){
  let count=0;
  const t=await tab({route:async p=>p.route(assetUrl,async route=>{
    count++;await new Promise(resolve=>setTimeout(resolve,350));await route.continue().catch(()=>{});
  })});
  const p=t.p;await enterPilot(t);await nativeMode(p,2);
  for(let i=0;i<10;i++){
    await surveyEnter(p);
    await p.locator('.exploration-back').click();
    await surveyScreen(p).waitFor({state:'detached',timeout:30000});
    assert.equal((await dbg(p)).viewMode,2);
    assert.equal(await canvas(p).count(),0);
  }
  await nativeMode(p,1);await until(p,()=>window.__dbgState().cockpit3D===true);
  assert.equal(await p.locator('.ship-thrust-instrument:visible').count(),1);
  return {Q11:{roundTrips:10,requests:count,activeInstrument:1,routeDelayMs:350},errors:t.errors,httpErrors:t.httpErrors};
}
async function profile(){
  assert.ok(baseline,'QA_BASELINE_URL is required');
  const duration=Number(process.env.QA_PROFILE_MS||30000),runs=Number(process.env.QA_PROFILE_RUNS||5);
  const result=[];
  for(const [kind,address] of [['asset-off',baseline],['asset-on',url]]){
    const t=await tab({motion:'no-preference',address,width:800,height:500});const p=t.p;
    await enterPilot(t);await nativeMode(p,2);await p.waitForTimeout(1500);
    for(const wind of [false,true]){
      if(wind) {
        await p.locator('#wind-toggle').click();await nativeMode(p,2);
        await until(p,()=>window.__dbgState().wind.enabled===true);
        await pilotKey(p,'ArrowUp',['main-left','main-right']);
        assert.equal((await dbg(p)).wind.enabled,true);
        await shot(p,'Q05-'+kind+'-wind');
        await p.waitForTimeout(1000);
      }
      const samples=[];
      for(let i=0;i<runs;i++){
        const gaps=await p.evaluate(ms=>new Promise(resolve=>{
          const start=performance.now(),gaps=[];let last;
          function frame(at){if(last!==undefined)gaps.push(at-last);last=at;if(at-start<ms)requestAnimationFrame(frame);else resolve(gaps);}
          requestAnimationFrame(frame);
        }),duration);
        const sorted=gaps.slice().sort((a,b)=>a-b);samples.push({frames:gaps.length,p95:sorted[Math.floor(.95*sorted.length)]??null,median:sorted[Math.floor(sorted.length/2)]??null});
      }
      const sorted=samples.map(s=>s.p95).filter(Number.isFinite).sort((a,b)=>a-b);
      assert.ok(sorted.length===runs);
      result.push({kind,wind,duration,runs,samples,p95Median:sorted[Math.floor(sorted.length/2)],mode:(await dbg(p)).viewMode,windEnabled:(await dbg(p)).wind.enabled,requests:t.assets});
    }
    if(kind==='asset-off')assert.equal(t.assets.length,0,'Feature-off requested decorative assets');
    else assert.ok(t.assets.includes('exterior-near.glb'),'Feature-on did not load near asset');
    await t.context.close();
  }
  const comparison=[false,true].map(wind=>{const off=result.find(r=>r.kind==='asset-off'&&r.wind===wind).p95Median,on=result.find(r=>r.kind==='asset-on'&&r.wind===wind).p95Median;return {wind,off,on,deltaPercent:100*(on/off-1),meetsTenPercentGoal:on<=off*1.1};});
  return {Q05:{profile:result},Q12:{comparison,profile:result}};
}
async function profileFixed(){
  assert.ok(baseline,'QA_BASELINE_URL is required');
  const duration=Number(process.env.QA_PROFILE_MS||10000),runs=Number(process.env.QA_PROFILE_RUNS||3),warmupMs=Number(process.env.QA_WARMUP_MS||3000);
  const results=[];
  let reference=null;
  const pose=state=>({targetId:state.targetId,viewMode:state.viewMode,simOrbit:state.simOrbit,simSpin:state.simSpin,shipPosition:state.shipPosition,viewPosition:state.viewPosition,viewQuaternion:state.viewQuaternion});
  const delta=(a,b)=>Math.hypot(...a.map((n,i)=>n-b[i]));
  for(let pair=0;pair<runs;pair++){
    const order=pair%2?['asset-on','asset-off']:['asset-off','asset-on'];
    for(const kind of order){
      const t=await tab({motion:'no-preference',address:kind==='asset-on'?url:baseline,width:800,height:500});
      const p=t.p;
      // Freeze the model before the initial spawn, so the vessel inherits
      // zero Earth velocity and has a deterministic position and heading.
      await p.evaluate(()=>window.__seek(0));
      await enterPilot(t);await nativeMode(p,2);
      await p.evaluate(()=>window.__windSet({enabled:true,paused:false}));
      await p.waitForTimeout(warmupMs);
      await p.evaluate(()=>window.__windSeek(0));
      const before=pose(await dbg(p));
      if(!reference)reference=before;
      assert.equal(before.simOrbit,0);assert.equal(before.simSpin,0);assert.equal(before.viewMode,2);
      assert.ok(delta(before.shipPosition,reference.shipPosition)<1e-8,'Initial ship pose differs');
      assert.ok(delta(before.viewPosition,reference.viewPosition)<1e-8,'Initial view pose differs');
      assert.ok(delta(before.viewQuaternion,reference.viewQuaternion)<1e-8,'Initial view heading differs');
      const gaps=await p.evaluate(ms=>new Promise(resolve=>{
        const start=performance.now(),gaps=[];let last;
        function sample(t){if(last!==undefined)gaps.push(t-last);last=t;if(t-start<ms)requestAnimationFrame(sample);else resolve(gaps);}
        requestAnimationFrame(sample);
      }),duration);
      const after=pose(await dbg(p));assert.equal(after.simOrbit,0);assert.equal(after.simSpin,0);
      const shipDrift=delta(before.shipPosition,after.shipPosition),viewDrift=delta(before.viewPosition,after.viewPosition);
      assert.ok(shipDrift<1e-8&&viewDrift<1e-8,'View drift prevents controlled comparison');
      const sorted=gaps.slice().sort((a,b)=>a-b);
      const asset=await p.evaluate(()=>{
        const socket=window.__scene.getObjectByName('OpticalSocket');
        if(!socket)return null;
        const types=new Set();let triangles=0;
        socket.parent.traverse(o=>{
          if(!o.isMesh)return;
          for(const m of Array.isArray(o.material)?o.material:[o.material])types.add(m.type);
          triangles+=(o.geometry.index?.count??o.geometry.attributes.position?.count??0)/3;
        });
        return {materialQuality:window.__dbgState().shipMaterialQuality??null,materials:[...types].sort(),triangles,
          namedParts:['Hull','CanopyHoop','EngineL','EngineR','PodMount','LensBarrel','CoverHinge','Shutter'].filter(name=>socket.parent.getObjectByName(name))};
      });
      const record={pair,kind,frames:gaps.length,p95:sorted[Math.floor(.95*sorted.length)],median:sorted[Math.floor(sorted.length/2)],
        poseBefore:before,shipDrift,viewDrift,asset,requests:t.assets,errors:t.errors,httpErrors:t.httpErrors};
      if(kind==='asset-on'){
        assert.ok(asset&&asset.triangles>=19151&&asset.namedParts.length===8,'Near exterior or optical pod geometry missing');
        await shot(p,'fixed-'+pair+'-'+kind);
      }
      if(kind==='asset-off')assert.equal(t.assets.length,0);
      else assert.ok(t.assets.includes('exterior-near.glb'));
      results.push(record);console.log('PROFILE',pair,kind,record.p95,record.frames);
      await t.context.close();
    }
  }
  const med=kind=>{const a=results.filter(r=>r.kind===kind).map(r=>r.p95).sort((a,b)=>a-b);const m=(a.length-1)/2;return (a[Math.floor(m)]+a[Math.ceil(m)])/2;};
  const off=med('asset-off'),on=med('asset-on');
  return {windEnabled:true,duration,runs,alternateOrder:true,warmupMs,reference,
    off,on,deltaPercent:100*(on/off-1),meetsTenPercentGoal:on<=off*1.1,results};
}
const cases={native,mobile,survey,failures,fallback,lifecycle,storage,profile,profileFixed};
try {
  for(const name of sections){
    allContexts=[];
    try{report.results[name]=await cases[name]();console.log('PASS',name);}
    catch(error){report.failures[name]=error.stack||String(error);console.error('FAIL',name,error.message);}
    finally{await Promise.allSettled(allContexts.map(context=>context.close()));await writeFile(join(out,'results.json'),JSON.stringify(report,null,2));}
  }
} finally{await browser.close();}
if(Object.keys(report.failures).length)process.exitCode=1;
