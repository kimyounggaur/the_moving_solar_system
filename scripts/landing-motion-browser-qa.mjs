// Local Chromium integration test, using the existing development arrival
// fixture. Real WebGL is sampled at checkpoints; physics uses a fixed clock.
// QA_BODIES=moon,deimos,... QA_ORIGINS=observation,flight QA_VIEWPORT=1280x720
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
import { mkdir,writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const ids=['moon','mercury','io','europa','ganymede','callisto','enceladus','pluto','charon','earth','mars','titan','phobos','deimos','venus','jupiter','saturn','uranus','neptune'];
const bodies=process.env.QA_BODIES?.split(',')??ids;
const origins=process.env.QA_ORIGINS?.split(',')??['observation','flight'];
const [width,height]=(process.env.QA_VIEWPORT||'1280x720').split('x').map(Number);
const out=process.env.QA_OUTPUT_DIR||'/tmp/landing-motion-qa';
const productionTravel=process.env.QA_PRODUCTION_TRAVEL==='1';
if(productionTravel)process.env.VITE_CELESTIAL_TRAVEL_ENABLED='1';
const remaster=process.env.QA_REMASTER==='1';
const deploy=process.env.QA_DEPLOY==='1';
if(remaster)process.env.VITE_LANDING_REMASTER='1';
const report={deploy,remaster,metrics:{},productionTravel,venusMode:process.env.QA_VENUS_AUTO==='1'?'automatic':'skip-controls',viewport:[width,height],passed:[],failed:[],errors:[],screenshots:[],method:'Fixed-clock actual app routes with sampled WebGL, dev arrival fixture; no hardware benchmark'};
let browser,server;
await mkdir(out,{recursive:true});
try {
  server=await createServer({cacheDir:'node_modules/.vite-motion-qa-'+width+'-'+origins.length+'-'+(process.env.QA_SKY_VARIANT??'base').replace(/[^a-zA-Z0-9_-]/g,''),server:{host:'127.0.0.1',hmr:false,watch:null},optimizeDeps:{include:['react','react/jsx-runtime','react/jsx-dev-runtime','react-dom/client','three','three/addons/utils/BufferGeometryUtils.js']}});
  await server.listen();
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  report.browser=browser.version();
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  page.setDefaultTimeout(18000);
  const requests=[];
  page.on('request',r=>{if(r.url().includes('/remaster/landing/v1/'))requests.push(new URL(r.url()).pathname);});
  page.on('console',m=>{if(m.type()==='error'&&/Shader Error|VALIDATE_STATUS|GL_INVALID/.test(m.text()))report.errors.push(m.text());if(m.type()==='error'||(m.type()==='warning'&&m.text().includes('실패')))console.log(m.text().slice(0,320));});
  page.on('pageerror',error=>report.errors.push(error.message));
  await page.addInitScript(()=>{
    localStorage.setItem('movingSolarSystem.intro.v1',JSON.stringify({seen:true}));
    localStorage.setItem('movingSolarSystem.audio.v1',JSON.stringify({enabled:false,volume:0}));
    if(self!==top) { // Venus independent lesson: accelerated iframe clock.
      let now=performance.now();
      requestAnimationFrame=cb=>setTimeout(()=>cb(now+=100),5);
      cancelAnimationFrame=clearTimeout;
      return;
    }
    let renderer; const qa=window.motionQA={time:0};
    Object.defineProperty(window,'__renderer',{configurable:true,get:()=>renderer,set(value){renderer=value;value.setAnimationLoop=cb=>qa.flight=cb;}});
    const realRAF=requestAnimationFrame.bind(window);
    window.requestAnimationFrame=cb=>{
      if(cb.name==='landingFrame'){qa.landing=cb;return -1;}
      if(cb.name==='animate'&&/Expedition\.tsx/.test(new Error().stack||'')&&document.querySelector('[data-landing-handoff=gas-probe]')){qa.gas=cb;return -2;}
      return realRAF(cb);
    };
    // The independent pressure-stage renderer is not the main renderer.
    // Skip raster draw calls between pressure checkpoints, not solver ticks.
    qa.stepGas=(count,paint=true)=>{
      const names=['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced'];
      const proto=WebGL2RenderingContext.prototype;
      const originals=names.map(n=>proto[n]);
      qa.gasTime=Math.max(qa.gasTime||0,performance.now());
      try{
        for(let i=0;i<count&&qa.gas;i++){
          names.forEach((n,j)=>{proto[n]=paint&&i===count-1?originals[j]:()=>{};});
          const f=qa.gas;qa.gas=null;qa.gasTime+=120;f(qa.gasTime);
        }
      }finally{names.forEach((n,j)=>{proto[n]=originals[j];});}
    };
    qa.step=(name,count,paint=true)=>{
      const draw=renderer.render;
      try{
        qa.time=Math.max(qa.time,performance.now());
        for(let i=0;i<count;i++){
          const f=qa[name];if(!f)break;
          renderer.render=paint&&i===count-1?draw:()=>{};
          if(name==='landing')qa.landing=null;
          qa.time+=50;f(qa.time);
        }
      }finally{renderer.render=draw;}
    };
  });
  await page.goto(server.resolvedUrls.local[0],{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__intro?.state().ready,undefined,{timeout:90000});
  await page.locator('#introGo').click();
  await page.locator('#intro').waitFor({state:'detached',timeout:90000});
  await page.emulateMedia({reducedMotion:'no-preference'});
  const step=(kind,n,paint=true)=>page.evaluate(([kind,n,paint])=>window.motionQA.step(kind,n,paint),[kind,n,paint]);
  const phase=()=>page.locator('#landing').getAttribute('data-phase');
  const click=id=>page.locator('#'+id).click();
  const pose=()=>page.evaluate(()=>{
    const s=window.__dbgState();
    return Object.fromEntries(['currentId','targetId','anchorId','shipPosition','shipVelocity','heading','viewMode','simOrbit','simSpin'].map(k=>[k,s[k]]));
  });
  const visitRows=body=>page.evaluate(async id=>{
    const {readLandingVisits}=await import('/src/landing/landing-journal.ts');
    return (await readLandingVisits()).filter(row=>row.bodyId===id).map(row=>({id:row.id,scenario:row.measurement.scenario,stage:row.measurement.venusProbe?.stage,pressure:row.measurement.landingDescent?.pressureBar}));
  },body);
  const shot=async name=>{
    if(process.env.QA_SCREENSHOTS==='0')return;
    await page.evaluate(()=>{for(const canvas of document.querySelectorAll('canvas[aria-hidden=true]'))for(const animation of canvas.getAnimations())animation.finish();});
    await page.screenshot({path:join(out,name+'.png'),timeout:40000});
    report.screenshots.push(name);
  };
  async function gas(body,origin){
    const field=page.getByTestId('expedition');
    await field.waitFor({timeout:45000});
    assert.equal(await field.getAttribute('data-body'),body);
    await page.waitForFunction(()=>document.querySelector('[data-testid=expedition][data-phase=active]')||document.querySelector('[data-testid=surface-resume]:not(:disabled)'),undefined,{timeout:45000});
    if(await field.getAttribute('data-phase')==='brief')await page.getByTestId('surface-start').click({timeout:45000});
    await page.locator('[data-testid=expedition][data-phase=active]').waitFor({timeout:45000});
    assert.equal(await field.getAttribute('data-landing-handoff'),'gas-probe');
    await page.getByTestId('gas-handoff-model').waitFor();
    assert.match(await page.getByTestId('surface-return').textContent(),origin==='observation'?/관측/:/우주선/);
    for(let i=0;i<3;i++)await page.getByTestId('surface-time').click();
    await page.getByRole('button',{name:'대기 측정 시작'}).click();
    await page.waitForFunction(()=>!!window.motionQA.gas,undefined,{timeout:15000});
    for(let i=0;i<80;i++){
      if(Number(await field.getAttribute('data-pressure'))>=20-1e-6)break;
      await page.evaluate(()=>window.motionQA.stepGas(30));
    }
    await page.waitForFunction(()=>Number(document.querySelector('[data-testid=expedition]')?.dataset.pressure)>=20-1e-6,undefined,{timeout:15000});
    await page.getByText('강하 기록 저장 완료',{exact:false}).waitFor({timeout:30000});
    await shot(origin+'-'+body+'-20bar');
    await page.getByTestId('surface-return').click();
    const confirm=page.getByRole('button',{name:/저장하고 복귀|저장하고 돌아가기/});
    if(await confirm.count())await confirm.first().click();
    await page.locator('#exploration-host').waitFor({state:'hidden'});
  }
  async function venus(origin){
    const probe=page.getByTestId('venus-probe');
    await probe.waitFor({timeout:45000});
    const frame=page.frameLocator('[data-testid=venus-probe] iframe');
    await frame.locator('body[data-mode=webgl]').waitFor({timeout:45000});
    if(process.env.QA_VENUS_AUTO==='1'){
      await frame.locator('#ov-auto').evaluate(el=>el.click());
      await frame.getByText(/제출했어요/).waitFor({timeout:180000});
    }else{
      // The independent model's skip controls are intentional for this
      // integration check. Its unskipped timeline is covered by flow tests.
      for(const sel of ['#ov-start','.chips [data-site=maxwell]','[data-act=launch]','[data-act=skip-entry]','[data-act=lander]','[data-act=skip-descent]','[data-act=end-now]']){
        const button=frame.locator(sel);await button.waitFor({timeout:45000});await button.evaluate(el=>el.click());
      }
      await frame.getByText('마지막 신호를 받았어요',{exact:true}).waitFor({timeout:45000});
    }
    if(remaster){
      const stats=await frame.locator('#stage canvas').first().evaluate(el=>({...el.dataset}));
      console.log('ASSET',origin+'-venus',JSON.stringify(stats));
      assert.equal(stats.assetTier,width<=768?'mobile':'high');
      assert.ok(stats.drawn?.includes('venus-lander'));
      assert.equal(Number(stats.ringGap),0);
      report.metrics[origin+'-venus']=stats;
    }
    const exit=page.getByRole('button',{name:origin==='observation'?/천체 관측으로 복귀/:/우주선으로 복귀/}).first();
    await exit.and(page.locator('button:not([disabled])')).evaluate(el=>el.click());
    await page.locator('#exploration-host').waitFor({state:'hidden'});
  }
  for(const origin of origins)for(const id of bodies){
    const name=origin+'-'+id;
    try{
      console.log('START',name);
      const seed=origin==='observation'?(id==='moon'?'mars':'moon'):id;
      assert.equal(await page.evaluate(id=>window.__probeLandingQA(id),seed),true,'arrival fixture');
      await step('flight',25,false);
      if(origin==='observation'){
        if(productionTravel){
          if(await page.locator('#navBodies').getAttribute('aria-expanded')!=='true')await click('navBodies');
          await page.locator('#body-choice-intent input[value=observe]').check();
          const target=page.locator('#planet-list [data-id="'+id+'"]');
          if(!await target.isVisible()){
            const parent=await target.evaluate(el=>el.closest('[id^=moons-]')?.id);
            await page.locator('#planet-list button[aria-controls="'+parent+'"]').click();
          }
          await target.click();await step('flight',3,false);
          if(await page.locator('#body-travel-skip').isVisible())await click('body-travel-skip');
          await step('flight',20,false);
        }else{
          await page.locator('#viewport').focus();
          await page.keyboard.press('4');
          await page.evaluate(id=>window.__select(id, ['phobos','deimos'].includes(id)?'near':undefined),id);
          await step('flight',4,false);
        }
        if(!await page.locator('#native-landing').isVisible()){
          const unfold=page.locator('#native-card-fold');
          if(await unfold.isVisible())await unfold.click();
        }
      }else{
        if(!await page.locator('#flight-land').isVisible()){
          await click('flight-observe');await step('flight',5,false);
        }
      }
      const launcher=origin==='observation'?'native-landing':'flight-land';
      await page.locator('#'+launcher).waitFor();
      const before=await pose(), old=await visitRows(id);
      assert.equal(before.currentId,id);
      assert.equal(before.viewMode,origin==='observation'?4:1);
      if(origin==='observation'&&(productionTravel||id==='deimos'))assert.equal(before.targetId,seed);
      console.log('enter',name,JSON.stringify(before));
      if(remaster && !report.passed.length)assert.equal(requests.length,0,'no deployment assets at boot');
      requests.length=0;
      await click(launcher);
      if(id==='venus')await venus(origin);
      else {
        await page.locator('#landing[data-phase=approach]').waitFor({timeout:30000});
        console.log('approach',name);
        await page.waitForFunction(()=>!!window.motionQA.landing);
        assert.equal(await page.locator('#landing').getAttribute('data-origin'),origin);
        assert.notEqual(await page.locator('#landing').getAttribute('data-flat'),'true','real WebGL');
        await step('landing',15);await shot(name+'-approach');
        await step('landing',56);await step('landing',68);await step('landing',10);
        if(await phase()==='approach')await step('landing',15);
        assert.equal(await phase(),'descent',name+' approach');
        console.log('descent',name);
        assert.notEqual(await page.locator('#landing').getAttribute('data-flat'),'true');
        await page.keyboard.press('5');await step('landing',8);
        assert.match(await page.locator('#landing-camera').innerText(),/5/);
        if(remaster){
          const values=await page.locator('#landing').evaluate(el=>({...el.dataset}));
          report.metrics[name]=values;
          console.log('ASSET',name,JSON.stringify(values));
          assert.equal(values.assetTier,width<=768?'mobile':'high');
          assert.ok(values.drawn?.includes(['jupiter','saturn','uranus','neptune'].includes(id)?'probe-core':'surveyor-hull'),'GLB in renderer');
          assert.equal(values.fallbackReason,'');
          if(id==='mars')assert.equal(values.site,'jezero-real');
          if(values.evidence!=='atmosphere')assert.ok(values.terrainVersion);
          for(const path of requests.filter(p=>p.endsWith('.glb'))){
            assert.ok(path.includes('/v1/'+id+'/')||path.includes('/v1/common/'),path);
            assert.ok(path.endsWith('/'+values.assetTier+'.glb'),path);
          }
        }
        await page.keyboard.press('6');
        await click('landing-auto');
        // The long solver stays unchanged; sample real rendering every batch.
        for(let i=0;i<45;i++){
          if(!await page.locator('#landing').count())break;
          if(['result','recovery'].includes(await phase()))break;
          await step('landing',150,i%4===0);
        }
        if(['jupiter','saturn','uranus','neptune'].includes(id)){
          await page.locator('#landing').waitFor({state:'detached'});
          await gas(id,origin);
        }else{
          assert.equal(await phase(),'result',name+' touchdown');
          assert.notEqual(await page.locator('#landing').getAttribute('data-flat'),'true');
          await page.getByText('관측일지에 기록했어요.',{exact:true}).waitFor();
          if(remaster)report.metrics[name]=await page.locator('#landing').evaluate(el=>({...el.dataset}));
          await shot(name+'-touchdown');
          if(deploy){
            if(origin==='flight'){ await click('landing-look');await step('landing',3); }
            await click('landing-deploy');
            const start=page.getByTestId('surface-start');
            await start.waitFor({timeout:30000});
            assert.match(await start.textContent(),/이번 착륙지/);
            await start.click({timeout:30000});
            const field=page.locator('[data-testid=expedition][data-phase=active]');
            await field.waitFor({timeout:30000});
            const actual=await field.evaluate(el=>({...el.dataset}));
            assert.equal(actual.site,report.metrics[name].site);
            assert.equal(actual.terrainVersion,report.metrics[name].terrainVersion);
            assert.equal(actual.touchdownId,(await visitRows(id)).find(r=>!old.some(o=>o.id===r.id))?.id);
            assert.notEqual(await page.getByTestId('surface-canvas').getAttribute('data-surface-quality'),'flat');
            await shot(name+'-deploy');
            await page.getByTestId('surface-return').click();
            const confirm=page.getByRole('button',{name:/저장하고 복귀|저장하고 돌아가기/});
            if(await confirm.count())await confirm.first().click();
            await page.locator('#exploration-host').waitFor({state:'hidden'});
          }else{
          await click('landing-look');await step('landing',3);
          await click('landing-takeoff');
          await step('landing',300);
          if(await page.locator('#landing').count())await step('landing',200);
          }
          await page.locator('#landing').waitFor({state:'detached'});
        }
      }
      const after=await pose(), rows=await visitRows(id);
      for(const key of Object.keys(before)){
        if(Array.isArray(before[key]))before[key].forEach((x,i)=>assert.ok(Math.abs(x-after[key][i])<=1e-6,name+' '+key));
        else assert.deepEqual(after[key],before[key],name+' '+key);
      }
      assert.equal(rows.length,old.length+1,name+' completion record');
      report.passed.push({origin,id,record:rows.find(r=>!old.some(o=>o.id===r.id))});
      console.log('PASS',name);
    }catch(error){
      const diagnostics=await page.evaluate(()=>({pose:window.__dbgState?.(),landing:document.querySelector('#landing')?.innerText,host:document.querySelector('#exploration-host')?.innerText?.slice(0,500)})).catch(()=>null);
      report.failed.push({origin,id,error:String(error),diagnostics});console.error('FAIL',name,String(error));
      await shot(name+'-fail').catch(()=>{});
      break;
    }
    await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));
  }
  assert.deepEqual(report.failed,[]);
  assert.deepEqual(report.errors,[]);
}finally{
  await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));
  await browser?.close();await server?.close();
}
