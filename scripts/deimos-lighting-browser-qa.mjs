// Run against built preview/dev app. A fresh browser context isolates test records.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import scene from '../src/exploration/deimos-lighting-scene.json' with {type:'json'};
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2']});
const URL=process.env.QA_URL||'http://127.0.0.1:4331/';
const output=process.env.QA_OUTPUT_DIR||'/tmp/deimos-captures';
await mkdir(output,{recursive:true});
const target=scene.candidates.find(p=>p.reference);
const report={url:URL,browser:browser.version(),results:{},errors:[]};
const by=(p,name)=>p.getByTestId(name);
const visible=l=>l.waitFor({state:'visible',timeout:30000});
const hidden=l=>l.waitFor({state:'hidden',timeout:30000});
const shot=(p,name)=>p.screenshot({path:join(output,name+'.png'),animations:'disabled',timeout:30000});
async function start(context){
  const p=await context.newPage();p.setDefaultTimeout(25000);
  p.on('pageerror',error=>report.errors.push(error.message));
  await p.addInitScript(()=>{
    localStorage.setItem('movingSolarSystem.intro.v1',JSON.stringify({seen:true}));
    localStorage.setItem('movingSolarSystem.audio.v1',JSON.stringify({enabled:false,volume:0}));
  });
  await p.goto(URL,{waitUntil:'domcontentloaded',timeout:90000});
  await p.locator('#intro-exploration').click();
  await p.waitForFunction(()=>document.querySelector('[data-testid="exploration-screen"]')?.dataset.ready==='true',null,{timeout:90000});
  const selector=by(p,'exploration-screen').getByRole('combobox',{name:'천체 선택'});
  if(!await selector.isVisible())await by(p,'exploration-target-toggle').click();
  await selector.selectOption('mars');await visible(by(p,'lesson-deimos-lighting'));
  await by(p,'lesson-deimos-lighting').click();await visible(by(p,'deimos-lighting-panel'));
  await p.waitForFunction(()=>document.querySelector('[data-testid="deimos-light-terrain"] img:not([hidden])')?.complete===true);
  return p;
}
async function clickPoint(p,uv){
  const terrain=by(p,'deimos-light-terrain');
  const size=await terrain.boundingBox();
  await terrain.click({position:{x:size.width*uv[0],y:size.height*uv[1]}});
}
async function markerCenter(p){
  return by(p,'deimos-light-position').evaluate(el=>{
    const r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];
  });
}
async function stored(p){
  return p.evaluate(()=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('solar-exploration',2);
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result,query=db.transaction('observations').objectStore('observations').getAll();
      query.onsuccess=()=>{const records=query.result;db.close();resolve(records.map(r=>({id:r.id,bodyId:r.bodyId,featureId:r.featureId,hasPhoto:!!r.photo?.size,measurement:r.measurement})));};
      query.onerror=()=>{db.close();reject(query.error);};
    };
  }));
}
try {
  const desktop=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce'});
  const p=await start(desktop);
  await visible(by(p,'deimos-light-no-photo'));await shot(p,'light-a');
  const a=await markerCenter(p);
  await clickPoint(p,target.screenUV);
  await by(p,'deimos-light-b').click();
  assert.equal(await by(p,'deimos-light-position').getAttribute('data-revealed'),'false');
  await shot(p,'light-b');
  const b=await markerCenter(p);
  assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<=1);
  for(let i=0;i<10;i++){
    await by(p,'deimos-light-a').click(); await by(p,'deimos-light-b').click();
    const q=await markerCenter(p);assert.ok(Math.hypot(q[0]-a[0],q[1]-a[1])<=1,JSON.stringify({a,q}));
  }
  const wrong=scene.candidates.find(c=>c.id==='southwest-basin');
  await clickPoint(p,wrong.screenUV);
  assert.match(await by(p,'deimos-light-feedback').textContent(),/테두리는 같은 자리에/);
  await clickPoint(p,target.screenUV);
  assert.match(await by(p,'deimos-light-feedback').textContent(),/성공/);
  await by(p,'deimos-light-compare-real').click();
  const hirise=by(p,'deimos-light-hirise');await visible(hirise);
  await hirise.locator('img').first().scrollIntoViewIfNeeded();
  await p.waitForFunction(()=>[...document.querySelectorAll('[data-testid^=deimos-hirise-] img')].every(i=>i.complete&&i.naturalWidth>0));
  await shot(p,'light-hirise');
  await by(p,'deimos-light-reason-outline').check();
  await by(p,'deimos-light-save').click();
  await p.waitForFunction(()=>document.querySelector('[data-testid="deimos-light-save-status"]')?.textContent.includes('관측일지에 저장했어요.'));
  const records=await stored(p);
  const record=records.find(r=>r.measurement.scenario==='deimos-lighting');
  assert.ok(record); assert.equal(record.hasPhoto,false);assert.equal(record.measurement.deimosLighting.attemptsB,2);
  assert.equal(record.measurement.deimosLighting.selectionB.terrainId,target.id);
  await by(p,'deimos-light-open-saved').click();await visible(p.getByText('같은 지형, 다른 빛',{exact:true}).last());
  await by(p,'journal-return-activity').click();await hidden(by(p,'journal-dialog'));await visible(by(p,'deimos-lighting-panel'));
  await by(p,'deimos-light-exit').click();await hidden(by(p,'deimos-lighting-panel'));
  await p.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='lesson-deimos-lighting');
  report.results.desktop={passed:true,projectionDeltaPx:Math.hypot(a[0]-b[0],a[1]-b[1]),switches:20,attemptsB:2,storedRecordId:record.id};
  await desktop.close();
  const portrait=await browser.newContext({viewport:{width:360,height:740},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await portrait.route('**/exploration/deimos-lighting/hirise-a.webp*',route=>route.abort('failed'));
  const mobile=await start(portrait);
  // Named terrain choices can be activated entirely with keyboard.
  async function press(id){const item=by(mobile,id);await item.focus();await mobile.keyboard.press('Enter');}
  await press('deimos-light-candidate-voltaire-region');
  await press('deimos-light-b');
  await press('deimos-light-candidate-southwest-basin');
  assert.match(await by(mobile,'deimos-light-feedback').textContent(),/테두리는 같은 자리에/);
  await press('deimos-light-candidate-voltaire-region');
  await press('deimos-light-compare-real');
  await by(mobile,'deimos-hirise-1').scrollIntoViewIfNeeded();
  const failure=by(mobile,'deimos-hirise-1').getByText('사진을 불러오지 못했어요.',{exact:false});
  await visible(failure);
  const reason=by(mobile,'deimos-light-reason-outline');await reason.focus();await mobile.keyboard.press('Space');
  await press('deimos-light-save');
  await mobile.waitForFunction(()=>document.querySelector('[data-testid="deimos-light-save-status"]')?.textContent.includes('관측일지에 저장했어요.'));
  const overflow=await mobile.locator('.deimos-light-scroll').evaluate(el=>el.scrollWidth-el.clientWidth);
  assert.ok(overflow<=1,'portrait horizontal overflow '+overflow);
  assert.ok((await stored(mobile)).some(r=>r.measurement.deimosLighting?.matched));
  await mobile.setViewportSize({width:740,height:360});
  assert.equal(await by(mobile,'deimos-light-position').getAttribute('data-revealed'),'true');
  await shot(mobile,'light-mobile-failure');
  report.results.mobile={passed:true,horizontalOverflow:overflow,keyboard:true,externalImageFailure:true,landscape:true};
  await portrait.close();
}catch(error){report.errors.push(error.stack??String(error));throw error;}
finally{await writeFile(join(output,'deimos-lighting-report.json'),JSON.stringify(report,null,2));await browser.close();}
