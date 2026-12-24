// Local Vite only: use the dev fixture to place the ship outside the solver's
// safety margin. All arrival checks, clicks, saving and return use real UI.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'vite';
import {writeFile,mkdir} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const bodies=['mercury','venus','earth','mars','phobos','deimos','jupiter','io','europa','ganymede','callisto','saturn','titan','enceladus','uranus','neptune','pluto','charon'];
const selected=process.env.QA_BODIES?.split(',')??bodies;
const output=process.env.QA_OUTPUT_DIR||'/tmp/probe-landing-qa';
const server=await createServer({cacheDir:'node_modules/.vite-probe-landing-qa',server:{host:'127.0.0.1',hmr:false,watch:null},optimizeDeps:{include:['react','react/jsx-runtime','react/jsx-dev-runtime','react-dom/client','three','three/addons/utils/BufferGeometryUtils.js']}});
const report={passed:[],failures:[],errors:[]};
let browser;
try{
  await server.listen();
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const [width,height]=(process.env.QA_VIEWPORT||'1280x720').split('x').map(Number);
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});
  const page=await ctx.newPage();page.setDefaultTimeout(45000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)console.warn('HTTP',r.status(),r.url());});
  await page.addInitScript(()=>{
    localStorage.setItem('movingSolarSystem.intro.v1',JSON.stringify({seen:true}));
    localStorage.setItem('movingSolarSystem.audio.v1',JSON.stringify({enabled:false,volume:0}));
    let renderer;Object.defineProperty(window,'__renderer',{configurable:true,get:()=>renderer,set(v){renderer=v;v.setAnimationLoop=cb=>{window.qaFlight=cb;};}});
    window.qaStep=(count,paint=false)=>{
      const r=renderer,draw=r.render;window.qaTime??=performance.now();
      try{for(let i=0;i<count;i++){r.render=paint&&i===count-1?draw:()=>{};window.qaTime+=1000/30;window.qaFlight?.(window.qaTime);}}finally{r.render=draw;}
    };
  });
  await page.goto(server.resolvedUrls.local[0],{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__intro?.state().ready,null,{timeout:90000});
  await page.locator('#introGo').click();await page.locator('#intro').waitFor({state:'detached',timeout:90000});
  await page.evaluate(()=>window.qaStep(3,true));
  const landing=page.getByTestId('probe-landing');
  for(const body of selected){
    console.log('checking',body);
    try{
      assert.equal(await page.evaluate(id=>window.__probeLandingQA(id),body),true,'fixture');
      await page.evaluate(()=>window.qaStep(25,true));
      const button=page.locator('#flight-probe');await button.waitFor({state:'visible'});
      const launcherBounds=await button.boundingBox();assert.ok(launcherBounds&&launcherBounds.width>0&&launcherBounds.height>=43&&launcherBounds.x>=-1&&launcherBounds.x+launcherBounds.width<=width+1);
      assert.match(await button.textContent(),body==='venus'?/샛별호/:['jupiter','saturn','uranus','neptune'].includes(body)?/탐사정/:/탐사선/);
      await button.click();
      if(body==='venus'){
        await page.getByTestId('venus-probe').waitFor({state:'visible'});
        await page.getByRole('button',{name:/우주선으로 복귀/}).first().click();
      }else{
        await landing.waitFor({state:'visible'});assert.equal(await landing.getAttribute('data-body'),body);
        const anchored=await page.evaluate(()=>window.__dbgState());assert.equal(anchored.anchorId,body);
        if(body==='mars'){
          await page.getByTestId('landing-build').click();
          await page.getByTestId('landing-tool-chute').click();
          assert.equal(await page.getByTestId('landing-send').isDisabled(),true);
          await page.getByTestId('landing-remove-chute').click();
          for(const tool of ['shield','chute','retro'])await page.getByTestId('landing-tool-'+tool).click();
          await page.getByTestId('landing-send').click();
        }else await page.getByTestId('landing-auto').click();
        await page.getByTestId('landing-result').waitFor({state:'visible'});
        await page.waitForFunction(()=>document.querySelector('[data-testid="landing-save-status"]')?.textContent.includes('저장했어요'));
        const rows=await page.evaluate(async()=>{const {listObservations}=await import('/src/exploration/journal.ts');return (await listObservations()).filter(row=>row.measurement?.probeLanding);});
        const record=rows.find(row=>row.bodyId===body);assert.ok(record);assert.equal(record.sourceCatalogVersion,'2026-12-22.probe-landing-v1');assert.equal(record.measurement.probeLanding.watched,false);
        await page.getByTestId('landing-start').click();await page.locator('[data-testid="expedition"][data-phase="active"]').waitFor({state:'visible'});
        await page.getByTestId('surface-return').click();
        // Existing expedition's return can ask to save the run.
        const confirm=page.getByRole('button',{name:/저장하고 복귀|저장하고 돌아가기/});if(await confirm.count())await confirm.first().click();
        await page.locator('#exploration-host').waitFor({state:'hidden'});
        const restored=await page.evaluate(()=>window.__dbgState());
        assert.deepEqual(restored.shipPosition,anchored.shipPosition);assert.deepEqual(restored.shipVelocity,anchored.shipVelocity);assert.equal(restored.anchorId,body);
        await page.evaluate(()=>window.qaStep(2,true));await button.click();
        await page.getByTestId('landing-reconnect').waitFor({state:'visible'});
        await page.getByTestId('surface-return').click();
      }
      await page.locator('#exploration-host').waitFor({state:'hidden'});
      report.passed.push(body);
      console.log('passed',body);
    }catch(error){report.failures.push({body,error:String(error)});console.error(body,error);console.error(await page.evaluate(()=>({host:document.getElementById('exploration-host')?.innerText?.slice(0,1000),hidden:document.getElementById('exploration-host')?.hidden,anchor:window.__dbgState()?.anchorId,target:window.__dbgState()?.targetId,active:document.body.className})).catch(()=>null));break;}
  }
  assert.equal(report.failures.length,0);assert.equal(report.errors.length,0);
}finally{await mkdir(output,{recursive:true});await writeFile(output+'/report.json',JSON.stringify(report,null,2));await browser?.close();await server.close();}
