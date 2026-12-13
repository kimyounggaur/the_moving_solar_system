// Production-build acceptance of the Moon phases lesson, EM-A-01 through EM-A-16.
// npm run build && npm run preview -- --port 4196 --strictPort
// QA_URL=http://127.0.0.1:4196 QA_OUTPUT_DIR=/tmp/moon-phases-qa \
// PLAYWRIGHT_MODULE=/path/to/playwright CHROMIUM_EXECUTABLE=/path/to/chromium \
// node scripts/moon-phases-browser-qa.mjs
// Optional QA_SECTIONS=EM-A-04,EM-F-02,EM-F-03 runs selected lesson/native cases. Each case has private storage.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chooseNativeBody, selectExplorationTool } from './panel-qa-controls.mjs';
import { runMoonNativeCase } from './moon-phases-native-qa.mjs';

const require=createRequire(import.meta.url);
const { chromium }=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const url=process.env.QA_URL||'http://127.0.0.1:4196';
const output=process.env.QA_OUTPUT_DIR||'/tmp/moon-phases-qa';
const sizes=[[390,844],[320,568],[844,390],[1440,900]];
const stages=[['new',0,0,6,0],['waxing-crescent',3.7,.1471,9,3],['first-quarter',7.4,.5018,12,6],['full',14.8,1,18,12],['last-quarter',22.1,.5051,0,6],['waning-crescent',25.8,.1494,3,3]];
const defaultIds=Array.from({length:16},(_,i)=>'EM-A-'+String(i+1).padStart(2,'0'));
const ids=(process.env.QA_SECTIONS||defaultIds.join(',')).split(',').map(s=>s.trim()).filter(Boolean);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/tmp/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2']});
await mkdir(output,{recursive:true});
const report={commit:process.env.QA_COMMIT||execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),date:new Date().toISOString(),browser:browser.version(),url,results:{},failures:{},limitations:['SwiftShader software WebGL; viewport and touch input emulated. Actual phones, Safari, hardware GPU, screen reader and students are not measured.','Replay is measured using performance.now() in page on the real click and passive transition observer, not accelerated clocks.','IndexedDB reads are private test-context read-only; all writes go through actual UI.']};
const by=(p,id)=>p.getByTestId(id);
const moon=(p,id)=>by(p,'moon-phases-'+id);
const panel=p=>moon(p,'panel');
const screen=p=>by(p,'exploration-screen');
const journal=p=>by(p,'journal-dialog');
const visible=loc=>loc.waitFor({state:'visible',timeout:60000});
const hidden=loc=>loc.waitFor({state:'hidden',timeout:60000});
async function eventually(check,description,timeout=20000){const until=Date.now()+timeout;while(Date.now()<until){const result=await check();if(result)return result;await new Promise(r=>setTimeout(r,80));}assert.fail(description);}
async function attr(loc,key,expected,timeout=20000){let actual;await eventually(async()=>{actual=await loc.getAttribute(key,{timeout:60000});return actual===String(expected);},`Missing ${key}=${expected} (actual ${actual})`,timeout);}
async function textMatch(loc,re){let result='';await eventually(async()=>{result=(await loc.textContent({timeout:60000}))||'';return re.test(result);},'Missing text '+re);return result;}
const near=(a,b,tol=.0001,msg='numeric mismatch')=>assert.ok(Math.abs(a-b)<=tol+1e-10,`${msg}: ${a} != ${b} within ${tol}`);
async function focusIs(loc){await eventually(()=>loc.evaluate(el=>document.activeElement===el),'Focus did not return to entry control');}
async function rows(p,store='observations'){
  return p.evaluate(store=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('solar-exploration');
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{const db=request.result;if(!db.objectStoreNames.contains(store)){db.close();resolve([]);return;}
      const read=db.transaction(store,'readonly').objectStore(store).getAll();
      read.onerror=()=>{db.close();reject(read.error);};read.onsuccess=()=>{db.close();resolve(read.result.map(({photo,...record})=>({...record,photoBytes:photo?.size||0})));};};
  }),store);
}
async function fresh(size=[1440,900],{fallback=false,reduced=false}={}){
  const [width,height]=size,mobile=width!==1440;
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,reducedMotion:reduced?'reduce':'no-preference'});
  const p=await context.newPage();p.setDefaultTimeout(60000);const errors=[];
  p.on('pageerror',error=>errors.push(error.message));p.on('response',res=>{if(res.status()>=400&&new URL(res.url()).origin===new URL(url).origin)errors.push(`${res.status()} ${res.url()}`);});
  await p.addInitScript(({fallback})=>{
    if(fallback){const old=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){if(/webgl/i.test(kind)&&this.classList.contains('exploration-canvas'))return null;return old.call(this,kind,...args);};}
    // Read actual draw activity to verify flight resumes after modal close.
    window.__moonQADraws=0;
    for(const Proto of [window.WebGLRenderingContext?.prototype,window.WebGL2RenderingContext?.prototype])if(Proto)for(const key of ['drawElements','drawArrays']){
      const old=Proto[key];if(typeof old!=='function')continue;Proto[key]=function(...args){if(this.canvas?.classList?.contains('exploration-canvas'))window.__moonQADraws++;return old.apply(this,args);};
    }
  },{fallback});return {p,context,errors,size};
}
async function start(p,native=false){assert.equal((await p.goto(url,{waitUntil:'domcontentloaded',timeout:90000})).status(),200);const entry=p.locator(native?'#introGo':'#intro-exploration');await visible(entry);await entry.click();if(native)await hidden(p.locator('#intro'));else{await visible(screen(p));await attr(screen(p),'data-ready','true',60000);}}
async function chooseMoon(p){const select=screen(p).getByRole('combobox',{name:'천체 선택'});if(!await select.isVisible())await by(p,'exploration-target-toggle').click();await select.selectOption('moon');await visible(by(p,'recommend-observation'));await textMatch(by(p,'flight-target'),/달/);}
async function nativeLesson(p){await start(p,true);await chooseNativeBody(p,'moon', 'navigate');const primary=p.locator('#native-primary-activity');if(!await primary.isVisible()&&await p.locator('#native-activities').isVisible())await p.locator('#native-activities').click();await visible(primary);await textMatch(primary,/달의 모양이 바뀌는 까닭 보기/);await primary.click();await visible(panel(p));}
async function lesson(p){await start(p);await chooseMoon(p);await by(p,'recommend-observation').click();await visible(panel(p));}
async function step(p,name){await moon(p,'step-'+name).click();const s=stages.find(x=>x[0]===name);await attr(panel(p),'data-day',s[1].toFixed(1));await attr(panel(p),'data-phase',name);}
async function view(p,name){await moon(p,'view-'+name).click();await attr(panel(p),'data-view',name);}
async function data(p){return panel(p).evaluate(el=>Object.fromEntries(Object.entries(el.dataset)));}
async function screenshot(p,name){await p.screenshot({path:join(output,name+'.png'),animations:'disabled',timeout:60000});}
async function save(p){const before=(await rows(p)).length;await moon(p,'record').click();await eventually(async()=> (await rows(p)).length===before+1,'Observation was not saved',30000);await textMatch(moon(p,'save-status'),/기록했어요/);return (await rows(p));}
async function showMissionFromJournal(p){await visible(journal(p));const mission=by(p,'mission-moon-phases');if(!await mission.isVisible())await journal(p).getByRole('button',{name:'관측 미션',exact:true}).click();await visible(mission);await mission.click();await textMatch(journal(p),/달의 모양은 왜 날마다 달라질까/);}
async function setupMission(p){await lesson(p);await save(p);await step(p,'waxing-crescent');await save(p);await step(p,'full');await save(p);await moon(p,'mission').click();await visible(journal(p));await textMatch(journal(p),/달의 모양은 왜 날마다 달라질까/);}
async function replay(p,expected){
  await panel(p).evaluate(el=>{
    window.__moonReplay={start:null,end:null};
    const observer=new MutationObserver(()=>{
      if(el.dataset.playing==='true'&&window.__moonReplay.start===null)window.__moonReplay.start=performance.now();
      if(el.dataset.playing==='false'&&window.__moonReplay.start!==null){window.__moonReplay.end=performance.now();observer.disconnect();}
    });observer.observe(el,{attributes:true,attributeFilter:['data-playing']});
  });
  await moon(p,'play').click();await attr(panel(p),'data-playing','true');await attr(moon(p,'status'),'aria-live','off');
  await attr(panel(p),'data-playing','false',30000);await attr(panel(p),'data-day',expected.toFixed(1));
  const elapsed=await p.evaluate(()=>window.__moonReplay.end-window.__moonReplay.start);
  assert.ok(Number.isFinite(elapsed)&&elapsed>0,'Replay clock was not observed');return elapsed;
}
function angleBetween(x,y,a,b){const v=Math.hypot(x,y)*Math.hypot(a,b);assert.ok(v>0);return Math.acos(Math.max(-1,Math.min(1,(x*a+y*b)/v)))*180/Math.PI;}
async function measuredValue(p,label){return panel(p).evaluate((el,label)=>{
  const nodes=Array.from(el.querySelectorAll('*')).filter(n=>n.children.length===0&&(n.textContent||'').trim()===label);
  for(const node of nodes){const parent=node.parentElement,sibling=node.nextElementSibling;if(sibling)return sibling.textContent.trim();if(parent&&parent.children.length===2){const other=[...parent.children].find(c=>c!==node);if(other)return other.textContent.trim();}if(parent?.nextElementSibling&&parent.tagName==='DT')return parent.nextElementSibling.textContent.trim();}
  return null;
},label);}
const cases={
  'EM-A-01':async({p})=>{await nativeLesson(p);const d=await data(p);assert.equal(d.view,'shape');assert.equal(d.day,'7.4');assert.equal(d.playing,'false');return {nativeRecommendation:'달의 모양이 바뀌는 까닭 보기',...d};},
  'EM-A-02':async({p})=>{await nativeLesson(p);await p.keyboard.press('Escape');await hidden(panel(p));const target=by(p,'recommend-observation');await visible(target);await focusIs(target);const draws=await p.evaluate(()=>window.__moonQADraws);if(await screen(p).getAttribute('data-static')==='false'){await eventually(async()=>await p.evaluate(()=>window.__moonQADraws)>draws,'Exploration WebGL drawing did not resume',20000);return {focus:'recommend-observation',drawsBefore:draws,drawsAfter:await p.evaluate(()=>window.__moonQADraws)};}report.limitations.push('EM-A-02 static fallback did not expose a live WebGL draw counter. Focus verified.');return {focus:'recommend-observation',drawsBefore:draws,static:true};},
  'EM-A-03':async({p})=>{await start(p);await chooseMoon(p);await selectExplorationTool(p,'optical');const entry=moon(p,'enter');await visible(entry);await entry.click();await visible(panel(p));await moon(p,'exit').click();await hidden(panel(p));await focusIs(entry);return {focus:'moon-phases-enter'};},
  'EM-A-04':async({p})=>{await lesson(p);const result=[];for(const [phase,day,lit] of stages){await step(p,phase);const d=await data(p);near(Number(d.lit),lit);assert.equal(await moon(p,'step-'+phase).getAttribute('aria-pressed'),'true');result.push({phase,day:Number(d.day),lit:Number(d.lit),expectedDay:day});}return result;},
  'EM-A-05':async({p})=>{await lesson(p);await step(p,'new');const first=await replay(p,3.7);assert.ok(first>=3200&&first<=4400,`0 → 3.7 actual ${first} ms (expected 3200–4400)`);const second=await replay(p,7.4);assert.ok(second>=3200&&second<=4400,`3.7 → 7.4 actual ${second} ms (expected 3200–4400)`);return {firstMs:first,secondMs:second,ariaLive:'off'};},
  'EM-A-06':async({p})=>{await lesson(p);await step(p,'new');await moon(p,'play').click();await attr(panel(p),'data-playing','true');await p.waitForTimeout(500);await moon(p,'play').click();await attr(panel(p),'data-playing','false');const day=Number((await data(p)).day);assert.ok(day>0&&day<3.7);near(day*10,Math.round(day*10),1e-8);return {pausedDay:day};},
  'EM-A-07':async({p})=>{await lesson(p);await step(p,'waning-crescent');const toEnd=await replay(p,29.5);await textMatch(moon(p,'play'),/처음부터/);const restart=await replay(p,3.7);return {end:29.5,firstAction:'처음부터',restartAt:3.7,toEndMs:toEnd,restartMs:restart};},
  'EM-A-08':async({p})=>{await lesson(p);const slider=moon(p,'day');await slider.focus();await p.keyboard.press('ArrowRight');await attr(panel(p),'data-day','7.5');await p.keyboard.press('PageUp');await attr(panel(p),'data-day','8.5');const status=(await moon(p,'status').textContent()).trim();assert.equal(await slider.getAttribute('aria-valuetext'),status);return {arrow:7.5,pageUp:8.5,valueText:status};},
  'EM-A-09':async({p})=>{await lesson(p);await moon(p,'shadow').click();await attr(panel(p),'data-shadow','true');await visible(moon(p,'shadow-band'));await textMatch(panel(p),/90°/);await step(p,'full');await textMatch(panel(p),/월식/);for(const x of ['sky','face']){await view(p,x);assert.equal(await moon(p,'shadow').count(),0);assert.equal(await moon(p,'shadow-band').count(),0);}return {quarter:'90°',full:'월식',otherViewsHidden:true};},
  'EM-A-10':async({p})=>{await lesson(p);await view(p,'sky');const result=[];for(const [phase,, ,rise,night] of stages){await step(p,phase);const riseText=await measuredValue(p,'뜨는 시각');assert.equal(riseText,`${rise}시`,`${phase} rise text`);const nightText=await measuredValue(p,'밤에 볼 수 있는 시간');assert.equal(nightText,`${night.toFixed(1)}시간`,`${phase} night text`);if(phase==='new'){const bands=moon(p,'aux').locator('[stroke-dasharray]');assert.ok(await bands.count()>0,'Missing dotted new moon band');assert.ok(await bands.evaluateAll(nodes=>nodes.some(el=>(el.getAttribute('fill')||'none')==='none')),'Dotted band should not be filled');}result.push({phase,rise:riseText,night:nightText});}return result;},
  'EM-A-11':async({p})=>{await lesson(p);await view(p,'face');const result=[];for(const [phase] of stages){await step(p,phase);const transform=await moon(p,'moon').getAttribute('transform');const coords=transform?.match(/translate\(\s*(-?[\d.]+)[,\s]+(-?[\d.]+)/);assert.ok(coords,'Moon center transform missing: '+transform);const [mx,my]=coords.slice(1).map(Number);const path=await moon(p,'flag').getAttribute('d');assert.ok(path,'Flag path missing');const nums=path.match(/-?(?:\d*\.)?\d+(?:e[-+]?\d+)?/gi).map(Number);const vertices=[];for(let i=0;i+1<nums.length;i+=2)vertices.push([nums[i],nums[i+1]]);assert.ok(vertices.length>=3,'Flag vertices missing');const tip=vertices.reduce((a,b)=>Math.hypot(...a)>Math.hypot(...b)?a:b);const deviation=angleBetween(158-mx,150-my,tip[0],tip[1]);assert.ok(deviation<.5,`${phase} flag angle deviation ${deviation}`);const earth=await measuredValue(p,'달에서 본 지구');const percent=Number(earth?.match(/([\d.]+)%/)?.[1]);near(percent,100-(Number((await data(p)).lit)*100),1,phase+' earth brightness');result.push({phase,deviation,earth});}return result;},
  'EM-A-12':async({p})=>{await lesson(p);const stored=await save(p);assert.equal(stored.length,1);assert.equal(stored[0].measurement?.moonPhases?.day,7.4);await moon(p,'record').click();await textMatch(moon(p,'save-status'),/이미 기록한 날이에요/);assert.equal((await rows(p)).length,1);await moon(p,'open-journal').click();await visible(journal(p));await textMatch(journal(p),/달의 모양 · 7\.4일째 상현달/);return {recordCount:1,title:'달의 모양 · 7.4일째 상현달',duplicateRejected:true};},
  'EM-A-13':async({p})=>{await lesson(p);await save(p);await step(p,'waxing-crescent');await save(p);await moon(p,'mission').click();assert.equal(await journal(p).isVisible(),false);await textMatch(moon(p,'save-status'),/모양 차이가 잘 보이도록/);await step(p,'full');await save(p);await moon(p,'mission').click();await visible(journal(p));await textMatch(journal(p),/달의 모양은 왜 날마다 달라질까/);const picked=await journal(p).locator('input[data-testid^="mission-pick-"]:checked').evaluateAll(els=>els.map(el=>el.closest('label').textContent.trim()));assert.equal(picked.length,2);assert.ok(picked.some(t=>t.includes('3.7일째'))&&picked.some(t=>t.includes('14.8일째')),JSON.stringify(picked));return {insufficientRejected:true,recordCount:(await rows(p)).length,picked};},
  'EM-A-14':async({p})=>{await setupMission(p);await journal(p).locator('.journal-mission textarea').fill('밝은 절반 가운데 지구 쪽으로 보이는 넓이가 달라져요.');for(const [answer,re] of [[0,/그림자 쪽에 더 가까운 날/],[2,/밝은 절반의 크기는 두 날이 같았어요/],[1,/우리가 보는 방향이 달라졌어요/]]){await by(p,'mission-answer-'+answer).check();await by(p,'mission-submit').click();await textMatch(journal(p),re);}const conclusions=await rows(p,'conclusions');assert.ok(conclusions.some(c=>c.id==='moon-phases'&&c.completed===true&&c.answer===1));await start(p);await by(p,'exploration-journal-open').click();await visible(journal(p));await journal(p).getByRole('button',{name:'관측 미션',exact:true}).click();await textMatch(by(p,'mission-moon-phases'),/완료/);return {wrongAnswers:[0,2],rightAnswer:1,completedAfterReload:true};},
  'EM-A-15':async({p})=>{await start(p);await by(p,'exploration-journal-open').click();await showMissionFromJournal(p);await by(p,'journal-mission-observe').click();await hidden(journal(p));await visible(panel(p));await step(p,'full');await view(p,'face');const before=await data(p);await moon(p,'open-journal').click();await showMissionFromJournal(p);await by(p,'journal-mission-observe').click();await hidden(journal(p));await visible(panel(p));const after=await data(p);assert.equal(after.day,before.day);assert.equal(after.view,before.view);return {fromOutside:true,fromInside:{beforeDay:before.day,afterDay:after.day,beforeView:before.view,afterView:after.view}};},
  'EM-A-16':async({p,size})=>{await lesson(p);const layout=await panel(p).evaluate(el=>{
    const rect=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom,right:r.right};};
    return {viewport:[innerWidth,innerHeight],pageWidth:document.documentElement.scrollWidth,controls:[...el.querySelectorAll('button,input')].filter(n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden').map(n=>({id:n.dataset.testid||n.textContent.trim(),...rect(n)})),orbit:rect(el.querySelector('[data-testid="moon-phases-orbit"]')),slider:rect(el.querySelector('[data-testid="moon-phases-day"]'))};
  });assert.ok(layout.pageWidth<=layout.viewport[0],`Horizontal overflow ${layout.pageWidth}`);for(const c of layout.controls)assert.ok(c.width>=43.5&&c.height>=43.5,`${c.id}: ${c.width}×${c.height}`);if(size[0]<size[1])for(const [key,r] of [['orbit',layout.orbit],['slider',layout.slider]])assert.ok(r.y>=0&&r.bottom<=layout.viewport[1]+1,`${key} clipped: ${JSON.stringify(r)}`);const [width,height]=size;for(const v of ['shape','sky','face']){await view(p,v);await screenshot(p,`${width}x${height}-${v}`);}await view(p,'shape');const lit=(await data(p)).lit;const disc=await moon(p,'disc').getAttribute('d');return {layout,lit,disc};},
};
async function runOne(id,size,fn=cases[id],options={}){
  const session=await fresh(size,options);
  try{const detail=await fn(session);assert.deepEqual(session.errors,[],'Browser page/asset errors');return detail;}
  finally{await session.context.close();}
}
try{
  for(const id of ids){
    try{
      let detail,viewport;
      if(id==='EM-F-02'||id==='EM-F-03'){
        const errors=[];
        viewport=[1100,740];
        detail=await runMoonNativeCase({browser,url,id,out:output,errors});
        assert.deepEqual(errors,[],'Browser page errors');
      }else if(id==='EM-A-04'||id==='EM-A-16'){
        detail=[];viewport=sizes;
        for(const size of sizes)detail.push({viewport:size,result:await runOne(id,size)});
        if(id==='EM-A-16'){
          const reduced=await runOne(id,[390,844],async({p})=>{await lesson(p);await visible(moon(p,'next'));assert.equal(await moon(p,'play').count(),0);await moon(p,'next').click();await attr(panel(p),'data-day','14.8');return {nextVisible:true,day:14.8};},{reduced:true});
          const fallback=await runOne(id,[390,844],async({p})=>{await lesson(p);await attr(screen(p),'data-static','true');return {lit:(await data(p)).lit,disc:await moon(p,'disc').getAttribute('d')};},{fallback:true});
          assert.equal(fallback.lit,detail[0].result.lit);assert.equal(fallback.disc,detail[0].result.disc);detail.push({reduced,fallback});
        }
      }else{assert.ok(cases[id],'Unknown QA case '+id);viewport=[1440,900];detail=await runOne(id,viewport);}
      report.results[id]={pass:true,viewport,detail};console.log('PASS',id,JSON.stringify(detail).slice(0,160));
    }catch(err){report.results[id]={pass:false,detail:err.message};report.failures[id]={message:err.message,stack:err.stack};console.log('FAIL',id,err.message);process.exitCode=1;}
    await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
  }
}finally{await browser.close();}
