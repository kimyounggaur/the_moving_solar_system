import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const variant=process.env.BUILD_CASE??'S2';
Object.assign(process.env,{VITE_SOLAR_SKY_S:['S0','S4'].includes(variant)?'0':'1',VITE_SOLAR_SKY_MAIN_EARTH:variant==='S1'?'0':'1',
 VITE_SOLAR_SKY_VOLUME:['S3','S5'].includes(variant)?'1':'0',VITE_SOLAR_GRAPHICS_G:['S3','S4'].includes(variant)?'1':'0',VITE_CELESTIAL_TRAVEL_ENABLED:'1',VITE_LANDING_REMASTER:'1'});
const out=process.env.QA_OUTPUT_DIR||'/tmp/sky-lesson-'+variant;
await mkdir(out,{recursive:true});
const server=await createServer({cacheDir:'node_modules/.vite-sky-lesson-'+variant,server:{host:'127.0.0.1',hmr:false,watch:null}});
await server.listen();
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const report={variant,method:'Chromium SwiftShader, fixed main clock and actual modal UI. Not hardware performance.',cases:[]};
try{
 for(const viewport of [{width:1280,height:720},{width:390,height:844}]){
  const page=await browser.newPage({viewport,reducedMotion:'reduce'});
  const run={viewport,passed:[],errors:[],captures:[]};report.cases.push(run);
  page.on('pageerror',e=>run.errors.push(e.message));
  page.on('console',msg=>{if(/Shader Error|VALIDATE_STATUS|GL_INVALID|지구 상승 수업 준비 실패/.test(msg.text()))run.errors.push(msg.text().slice(0,800));});
  page.setDefaultTimeout(25000);
  await page.addInitScript(()=>{
    localStorage.setItem('movingSolarSystem.intro.v1',JSON.stringify({seen:true}));
    localStorage.setItem('movingSolarSystem.audio.v1',JSON.stringify({enabled:false,volume:0}));
    let rr;Object.defineProperty(window,'__renderer',{configurable:true,get:()=>rr,set(v){rr=v;v.setAnimationLoop=cb=>window.qaFlight=cb;}});
    window.qaStep=()=>{const r=window.__renderer,old=r.render;window.qaTime=Math.max(window.qaTime||0,performance.now());try{for(let i=0;i<24;i++){r.render=i===23?old:()=>{};window.qaTime+=33;if(window.qaFlight)window.qaFlight(window.qaTime);}}finally{r.render=old;}};
  });
  try{
    await page.goto(server.resolvedUrls.local[0],{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__intro?.state().ready,undefined,{timeout:90000});
    await page.locator('#introGo').click();await page.locator('#intro').waitFor({state:'detached',timeout:90000});
    await page.evaluate(()=>{window.__probeLandingQA('moon');window.qaStep();});await page.locator('#viewport').focus();await page.keyboard.press('4');
    await page.evaluate(()=>{window.__select('earth');window.qaStep();});
    const trigger=page.locator('#earth-ascent-open');
    if(process.env.VITE_SOLAR_SKY_S==='0'){assert.equal(await trigger.isVisible(),false);run.passed.push('flag off');continue;}
    if(!await trigger.isVisible())await page.locator('#native-card-fold').click();
    await trigger.waitFor();
    const pose=()=>page.evaluate(()=>{const s=window.__dbgState();return Object.fromEntries(['currentId','targetId','anchorId','shipPosition','shipVelocity','heading','viewMode','simOrbit','simSpin'].map(k=>[k,s[k]]));});
    const before=await pose();
    await page.emulateMedia({reducedMotion:'no-preference'});
    await trigger.click();const dialog=page.locator('#earth-ascent');await dialog.waitFor();
    await page.locator('#ascent-height-lab').click();await page.locator('#ascent-panel').waitFor();
    run.passed.push('entry, preview');
    const seek=async h=>{await page.locator('#ascent-slider').evaluate((e,h)=>{e.value=String(h);e.dispatchEvent(new Event('input',{bubbles:true}));},h);await page.waitForFunction(h=>Math.abs(+document.querySelector('#earth-ascent').dataset.heightM-h*1000)<12,h);await page.waitForTimeout(150);};
    for(const h of [0,3,6,9,19.7,24,100,400]){
      await seek(h);const frac=Number(await dialog.getAttribute('data-sun-visible'));
      if(h===0||h===9)assert.ok(frac<.002);if(h===19.7)assert.ok(Math.abs(frac-.5)<.003);if(h===400)assert.ok(frac>.999);
      if(process.env.QA_SCREENSHOTS!=='0'){const name=viewport.width+'-height'+h+'.png';await page.screenshot({path:out+'/'+name});run.captures.push(name);}
    }
    run.passed.push('fixed sun at eight heights');
    for(let i=1;i<=12;i++){
      const id='E'+String(i).padStart(2,'0'),b=page.locator('[data-act=term][data-term='+id+']'),t=page.locator('#ascent-detail-toggle');
      await b.click();await page.locator('#ascent-preset').click();
      if(await t.isEnabled()){
        if(process.env.QA_SCREENSHOTS!=='0'){const name=viewport.width+'-'+id+'-on.png';await page.screenshot({path:out+'/'+name});run.captures.push(name);}
        await t.click();
        if(process.env.QA_SCREENSHOTS!=='0'){const off=viewport.width+'-'+id+'-off.png';await page.screenshot({path:out+'/'+off});run.captures.push(off);}
        await t.click();
      }
    }
    run.passed.push('12 term comparisons');
    await page.locator('#ascent-exit').click();await dialog.waitFor({state:'detached'});assert.deepEqual(await pose(),before);
    run.passed.push('return state unchanged');
    await trigger.click();await dialog.waitFor();await page.locator('#ascent-manual').click();await page.keyboard.down('ArrowRight');await page.waitForTimeout(250);await page.keyboard.up('ArrowRight');await page.locator('#ascent-pause').click();
    assert.equal(await dialog.getAttribute('data-phase'),'paused');await page.locator('#ascent-exit').click();await dialog.waitFor({state:'detached'});run.passed.push('manual pause and exit');
    assert.deepEqual(run.errors,[]);
  }catch(error){run.errors.push(error.stack??String(error));console.log('FAIL',viewport, String(error));}
  finally{await page.close();await writeFile(out+'/report.json',JSON.stringify(report,null,2));}
 }
}finally{await browser.close();await server.close();}
if(report.cases.some(c=>c.errors.length))process.exitCode=1;
