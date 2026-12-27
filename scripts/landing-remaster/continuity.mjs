// R11-T07. Example: QA_BODIES=deimos,jupiter QA_VIEWPORT=390x844 QA_DEPLOY=1
// node scripts/landing-remaster/continuity.mjs
// Only the initial arrival uses the dev fixture. Never replace the RAF clock,
// skip a render, or use the game's skip buttons. CDP may coalesce images.
// Check the separate RAF timeline and inspect JPEGs before accepting a run.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer } from 'vite';
import { monitorResources, summarize } from './performance.mjs';

const env=process.env;
env.VITE_LANDING_REMASTER='1';
const {chromium}=createRequire(import.meta.url)(env.PLAYWRIGHT_MODULE||'playwright-core');
const all='moon,mercury,io,europa,ganymede,callisto,enceladus,pluto,charon,earth,mars,titan,phobos,deimos,venus,jupiter,saturn,uranus,neptune'.split(',');
const ids=env.QA_BODIES==='all'?all:(env.QA_BODIES||'moon').split(',');
const origins=(env.QA_ORIGINS||'observation').split(',');
const [width,height]=(env.QA_VIEWPORT||'390x844').split('x').map(Number);
const gpu=env.QA_GPU==='1',headed=env.QA_HEADED==='1';
const measure=env.QA_MEASURE==='1',deploy=env.QA_DEPLOY==='1', limit=Number(env.QA_LIMIT_SECONDS||0);
const out=env.QA_OUTPUT_DIR||'/tmp/landing-continuity-'+Date.now();
assert(ids.every(id=>all.includes(id)) && origins.every(o=>['flight','observation'].includes(o)));
assert([width,height].every(n=>Number.isInteger(n)&&n>0) && limit>=0);

// Executed in the app's realm. A second, independent RAF listener samples
// DOM telemetry, leaving the app's own callback order and dt unchanged.
function observeFrames() {
  const frames=[];
  let last, camera=null, request;
  const proto=window.__scene.constructor.prototype;
  const before=proto.onBeforeRender;
  proto.onBeforeRender=function(renderer,scene,lens,...rest) {
    if (lens?.isPerspectiveCamera) camera={
      fov:lens.fov,exposure:renderer.toneMappingExposure,
      eye:lens.position.toArray(),quaternion:lens.quaternion.toArray(),
    };
    return before?.call(this,renderer,scene,lens,...rest);
  };
  function sample(ms) {
    const flight=document.querySelector('#landing');
    const field=document.querySelector('[data-testid=expedition]');
    const venus=document.querySelector('[data-testid=venus-probe] iframe')?.contentDocument;
    const data=(flight??field??venus?.querySelector('#stage canvas'))?.dataset??{};
    frames.push({
      ms,dt:last==null?null:ms-last,epochMs:performance.timeOrigin+ms,
      phase:flight?.dataset.phase??(field?'expedition-'+field.dataset.phase:venus?'venus':'world'),
      motion:data.motion??'',shot:document.querySelector('#landing-camera')?.textContent,
      height:document.querySelector('#landing-alt')?.textContent,pressure:data.pressure,
      bodyId:data.body,siteId:data.site,assetTier:data.assetTier,terrainVersion:data.terrainVersion,
      evidence:data.evidence,fallbackReason:data.fallbackReason,flat:data.flat,
      drawn:data.drawn,model:data.landingHandoff,quality:document.querySelector('[data-testid=surface-canvas]')?.dataset.surfaceQuality,
      camera,
    });
    last=ms; camera=null;
    request=requestAnimationFrame(sample);
  }
  request=requestAnimationFrame(sample);
  window.finishContinuity=()=>{
    cancelAnimationFrame(request);
    proto.onBeforeRender=before;
    return frames;
  };
}

async function travel(page,id,origin) {
  const seed=origin==='flight'?id:id==='moon'?'mars':'moon';
  assert(await page.evaluate(id=>window.__probeLandingQA(id),seed));
  await page.waitForFunction(id=>window.__dbgState().currentId===id,seed);
  if(origin==='observation') {
    await page.locator('#viewport').focus();
    await page.keyboard.press('4');
    await page.evaluate(id=>window.__select(id,['phobos','deimos'].includes(id)?'near':undefined),id);
    await page.waitForFunction(id=>window.__dbgState().currentId===id,id);
    if(!await page.locator('#native-landing').isVisible() && await page.locator('#native-card-fold').isVisible())
      await page.locator('#native-card-fold').click();
  } else if(!await page.locator('#flight-land').isVisible()) await page.locator('#flight-observe').click();
  const launcher=page.locator(origin==='observation'?'#native-landing':'#flight-land');
  await launcher.waitFor();
  return launcher;
}

async function observeExpedition(page,gas) {
  const active=page.locator('[data-testid=expedition][data-phase=active]');
  const start=page.getByTestId('surface-start');
  await start.or(active).first().waitFor();
  if(await start.isVisible()) await start.click();
  await active.waitFor();
  if(gas) {
    assert.equal(await active.getAttribute('data-landing-handoff'),'gas-probe');
    await page.getByRole('button',{name:'대기 측정 시작'}).click();
    if(env.QA_20BAR==='1')
      await page.getByText('강하 기록 저장 완료',{exact:false}).waitFor({timeout:1800000});
  }
  await page.waitForTimeout(2500);
  await page.getByTestId('surface-return').click();
  const confirm=page.getByRole('button',{name:/저장하고 복귀|저장하고 돌아가기/});
  if(await confirm.count()) await confirm.first().click();
  await page.locator('#exploration-host').waitFor({state:'hidden'});
}

async function journey(page,id,origin) {
  const gas=['jupiter','saturn','uranus','neptune'].includes(id);
  if(id==='venus') {
    const frame=page.frameLocator('[data-testid=venus-probe] iframe');
    await frame.locator('body[data-mode=webgl]').waitFor();
    await frame.locator('#ov-auto').click();
    await frame.getByText(/제출했어요/).waitFor({timeout:600000});
    await page.getByRole('button',{name:origin==='observation'?/천체 관측으로 복귀/:/우주선으로 복귀/}).first().click();
    await page.locator('#exploration-host').waitFor({state:'hidden'});
  } else {
    const landing=page.locator('#landing');
    await page.locator('#landing[data-phase=approach]').waitFor();
    assert.equal(await landing.getAttribute('data-origin'),origin);
    assert.match(await landing.getAttribute('data-asset-tier'),/^(mobile|high)$/);
    await page.locator('#landing[data-phase=descent]').waitFor({timeout:180000});
    if(await landing.getAttribute('data-auto')!=='true') await page.locator('#landing-auto').click();
    if(gas) {
      await landing.waitFor({state:'detached',timeout:600000});
      await observeExpedition(page,true);
    } else {
      await page.locator('#landing[data-phase=result]').waitFor({timeout:600000});
      await page.waitForTimeout(1600);
      if(!deploy||origin==='flight') await page.locator('#landing-look').click();
      if(deploy) {
        await page.locator('#landing-deploy').click();
        await observeExpedition(page,false);
      } else await page.locator('#landing-takeoff').click();
      await landing.waitFor({state:'detached',timeout:180000});
    }
  }
  await page.waitForTimeout(1200);
  assert.equal(await page.evaluate(()=>window.__dbgState().currentId),id);
}

async function capture(browser,url,id,origin) {
  const dir=join(out,origin+'-'+id);
  await mkdir(join(dir,'frames'),{recursive:true});
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'no-preference'});
  const reportResources=await monitorResources(page);
  page.setDefaultTimeout(60000);
  const report={id,origin,deploy,width,height,headed,gpuRequested:gpu,version:browser.version(),errors:[],images:[],
    status:'failed',method:measure?'Native RAF, no recording':'Native RAF and CDP JPEG screencast. Review required. Recording overhead included.'};
  page.on('pageerror',e=>report.errors.push(e.message));
  const cdp=await page.context().newCDPSession(page);
  const writes=new Set();
  function saveImage(data,epochMs) {
    const file='frames/'+String(report.images.length).padStart(7,'0')+'.jpg';
    report.images.push({file,epochMs});
    const write=writeFile(join(dir,file),Buffer.from(data,'base64'))
      .catch(e=>report.errors.push(e.message))
      .finally(()=>writes.delete(write));
    writes.add(write);
  }
  cdp.on('Page.screencastFrame',({data,metadata,sessionId})=>{
    saveImage(data,metadata.timestamp*1000);
    cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
  });
  let recording=false, snapshots;
  try {
    await page.addInitScript(()=>{
      localStorage.setItem('movingSolarSystem.intro.v1',JSON.stringify({seen:true}));
      localStorage.setItem('movingSolarSystem.audio.v1',JSON.stringify({enabled:false,volume:0}));
    });
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__intro?.state().ready,undefined,{timeout:120000});
    await page.locator('#introGo').click();
    await page.locator('#intro').waitFor({state:'detached',timeout:120000});
    const launcher=await travel(page,id,origin);
    if (!measure) {
      await cdp.send('Page.enable');
      await cdp.send('Page.startScreencast',{format:'jpeg',quality:82,everyNthFrame:1});
      recording=true;
      await page.waitForTimeout(600);
      // Some headless shells accept startScreencast but never emit frames.
      // Detect this before launch. Use sequential CDP snapshots in that case.
      if (!report.images.length) {
        await cdp.send('Page.stopScreencast');
        report.method='Native RAF with continuous CDP snapshots. Screencast unavailable. Review required.';
        snapshots=(async()=>{
          while (recording) {
            const {data}=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:82});
            saveImage(data,Date.now());
            await new Promise(resolve=>setTimeout(resolve,16));
          }
        })().catch(e=>report.errors.push(e.message));
      }
    }
    await page.evaluate(observeFrames);
    await page.evaluate(()=>window.__startLandingMonitor?.());
    await launcher.click();
    if(limit) {
      await page.locator(id==='venus'?'[data-testid=venus-probe]':'#landing[data-phase=approach]').waitFor();
      await page.waitForTimeout(limit*1000);
      report.status='partial-smoke';
    } else {
      await journey(page,id,origin);
      report.status='captured';
    }
  } catch(e) { report.errors.push(String(e)); }
  finally {
    if(recording && !snapshots) await cdp.send('Page.stopScreencast').catch(e=>report.errors.push(e.message));
    recording=false;
    await snapshots;
    const frames=await page.evaluate(()=>window.finishContinuity?.()??[]).catch(()=>[]);
    await Promise.all(writes);
    const gaps=frames.map(f=>f.dt).filter(n=>n>0).sort((a,b)=>a-b);
    Object.assign(report,summarize(gaps));
    report.sampleCount=frames.length;
    report.phases=[...new Set(frames.map(f=>f.phase))];
    if(!frames.length||(!measure&&!report.images.length))report.errors.push('No captured frames');
    if(frames.some(f=>f.flat==='true'||f.assetTier==='basic'||f.quality==='flat'||f.fallbackReason))report.errors.push('Fallback during recording');
    if(!limit&&id!=='venus'&&!frames.some(f=>f.drawn?.includes(['jupiter','saturn','uranus','neptune'].includes(id)?'probe-core':'surveyor-hull')))
      report.errors.push('Expected 3D model was not rendered');
    if(report.errors.length) {report.status='failed';process.exitCode=1;}
    await writeFile(join(dir,'raf.json'),JSON.stringify(frames));
    await writeFile(join(dir,'report.json'),JSON.stringify(report,null,2));
    console.log(dir,report.status,frames.length,'RAF samples,',report.images.length,'images',report.errors);
    await reportResources(dir);
    await page.close();
  }
}
const server=await createServer({cacheDir:'node_modules/.vite-remaster-continuity',server:{host:'127.0.0.1',hmr:false,watch:null},
  optimizeDeps:{include:['react','react/jsx-runtime','react/jsx-dev-runtime','react-dom/client','three','three/addons/utils/BufferGeometryUtils.js']}});
let browser;
try {
  await server.listen();
  const args=['--no-sandbox','--disable-dev-shm-usage'];
  if(!gpu)args.push('--use-angle=swiftshader','--enable-unsafe-swiftshader');
  browser=await chromium.launch({executablePath:env.CHROMIUM_EXECUTABLE||undefined,headless:!headed,args});
  for(const origin of origins)for(const id of ids)await capture(browser,server.resolvedUrls.local[0],id,origin);
} finally {
  await browser?.close();
  await server.close();
}
