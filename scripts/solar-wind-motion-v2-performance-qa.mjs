// Compare complete scan update/render paths on the same frozen world and camera.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.QA_URL || 'http://127.0.0.1:4786';
const baseline = process.env.QA_BASELINE_URL || 'http://127.0.0.1:4785';
const output = process.env.QA_OUTPUT_DIR || '/tmp/wind-v2-performance';
const selectedProfile = process.env.QA_PROFILE;
const cpuOnly = process.env.QA_CPU_ONLY === '1';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'] });
const report = { cpuOnly, date: new Date().toISOString(), browser: await browser.version(), results: {}, errors: [],
  limitations: ['Chromium SwiftShader; physical desktop and mobile GPUs were not measured.',
    cpuOnly ? 'Measured CPU is the entire app __render() call including scan geometry updates; gl.finish and GPU completion are not measured.' :
      'Measured CPU is the entire existing app __render() call, including scan geometry updates. Completion adds gl.finish().',
    'World and scan time are frozen; each candidate camera uses the reference active camera pose, projection and control target.',
    'Each block has 30 warmup and 120 measured frames. Baseline/candidate/candidate/baseline order exposes scheduling variation.',
    'The CPU p95 target is a block comparison and may be affected by other running browser work.',
    'A macrotask yield separates frames to keep the software GL command queue responsive. The yield is outside the measured interval.'] };
async function fresh(address, profile) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 760 }, deviceScaleFactor: profile.dpr,
    hasTouch: profile.mobile, isMobile: profile.mobile });
  const page = await context.newPage();
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') report.errors.push(message.text()); });
  await page.addInitScript(() => {
    let renderer;
    Object.defineProperty(window, '__renderer', { configurable: true, get: () => renderer, set(value) {
      renderer = value;
      value.setAnimationLoop = callback => { if (callback) window.qaFrame = callback; };
    } });
  });
  await page.goto(address);
  await page.locator('#introGo.show').waitFor({ timeout: 90000 });
  await page.locator('#introGo').click();
  await page.waitForFunction(() => !document.querySelector('#intro'));
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => {
    window.qaNativeRender = window.__renderer.render;
    window.__renderer.render = function (scene, camera) { window.qaActiveCamera = camera; };
    window.qaTime = performance.now();
  });
  await page.setViewportSize({ width: profile.width, height: profile.height });
  await page.locator('#navSettings').click();
  await page.locator('#qSel').selectOption(profile.quality);
  await page.locator('#close-panel').click();
  await page.evaluate(() => {
    window.__windSet({ enabled: true, paused: true });
    window.__seek(12);
    document.dispatchEvent(new Event('visibilitychange'));
    window.qaTime = performance.now();
  });
  await step(page, 30);
  await page.evaluate(() => window.__windSeek(2));
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() => {
    const wind = window.__dbgState().wind;
    return !wind.version || wind.atlas?.status === 'ready';
  });
  return { page, context };
}
async function step(page, count) {
  await page.evaluate(count => {
    for (let index = 0; index < count; index++) {
      window.qaTime += 1000 / 60;
      window.qaFrame(window.qaTime);
    }
  }, count);
}
async function cameraSnapshot(page) {
  return page.evaluate(() => {
    window.__render();
    const camera = window.qaActiveCamera;
    return { position: camera.position.toArray(), quaternion: camera.quaternion.toArray(),
      projection: camera.projectionMatrix.toArray(), target: window.__controls.target.toArray(),
      fov: camera.fov, near: camera.near, far: camera.far, aspect: camera.aspect };
  });
}
async function measure(page, reference) {
  await page.bringToFront();
  return page.evaluate(async ({ reference, cpuOnly }) => {
    const renderer = window.__renderer, gl = renderer.getContext();
    window.__render();
    const camera = window.qaActiveCamera;
    camera.position.fromArray(reference.position); camera.quaternion.fromArray(reference.quaternion);
    camera.projectionMatrix.fromArray(reference.projection);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.fov = reference.fov; camera.near = reference.near; camera.far = reference.far; camera.aspect = reference.aspect;
    window.__controls.target.fromArray(reference.target);
    camera.updateMatrixWorld();
    const deferred = renderer.render;
    renderer.render = window.qaNativeRender;
    const initial = window.__dbgState(), cpu = [], complete = [], calls = new Set();
    for (let frame = 0; frame < 150; frame++) {
      const started = performance.now();
      window.__render();
      const submitted = performance.now();
      if (!cpuOnly) gl.finish();
      const completed = performance.now();
      if (frame >= 30) { cpu.push(submitted-started); complete.push(completed-started); calls.add(renderer.info.render.calls); }
      await new Promise(resolve => setTimeout(resolve,0));
    }
    const final = window.__dbgState();
    renderer.render = deferred;
    const percentile = (values, quantile) => { values.sort((a,b) => a-b); return values[Math.floor(values.length * quantile)]; };
    return { samples: cpu.length, warmup: 30, calls: [...calls],
      cpuMedian: percentile(cpu,.5), cpuP95: percentile(cpu,.95),
      completionMedian: cpuOnly ? null : percentile(complete,.5), completionP95: cpuOnly ? null : percentile(complete,.95),
      initial: { quality: initial.quality, mode: initial.viewMode, orbit: initial.simOrbit, scan: initial.wind.scanTime,
        position: initial.viewPosition, quaternion: initial.viewQuaternion, wind: initial.wind },
      final: { quality: final.quality, mode: final.viewMode, orbit: final.simOrbit, scan: final.wind.scanTime,
        position: final.viewPosition, quaternion: final.viewQuaternion },
      projection: camera.projectionMatrix.toArray(), glError: gl.getError(), contextLost: gl.isContextLost() };
  }, { reference, cpuOnly });
}
async function bounded(task, label, timeoutMs = 120000) {
  let timeout;
  try { return await Promise.race([task,new Promise((_,reject)=>{ timeout=setTimeout(()=>reject(new Error(`${label} exceeded ${timeoutMs / 1000} seconds`)),timeoutMs); })]); }
  finally { clearTimeout(timeout); }
}
try {
  for (const profile of [{ name:'desktop',width:960,height:600,dpr:1,mobile:false,quality:'high' },
    { name:'mobile',width:390,height:844,dpr:1,mobile:true,quality:'standard' }]) {
    if (selectedProfile && profile.name !== selectedProfile) continue;
    console.log(`Measuring ${profile.name}`);
    const old = await fresh(baseline,profile), current = await fresh(base,profile);
    report.results[profile.name] = { profile, views:{} };
    for (const view of ['flight','overview']) {
      if (view === 'overview') for (const entry of [old,current]) {
        await entry.page.locator('#navOverview').click(); await step(entry.page,90);
      }
      await old.page.waitForLoadState('networkidle'); await current.page.waitForLoadState('networkidle');
      const reference = await cameraSnapshot(old.page);
      const phases = {};
      report.results[profile.name].views[view] = { reference, phases };
      for (const enabled of [false,true]) {
        for (const entry of [old,current]) {
          await entry.page.evaluate(enabled => window.__windSet({ enabled, paused:true }),enabled);
          await step(entry.page,30);
          await entry.page.evaluate(() => window.__windSeek(2));
        }
        const blocks = [];
        phases[enabled?'on':'off'] = { blocks };
        for (const [version,entry] of [['v1',old],['v2',current],['v2',current],['v1',old]]) {
          console.log(`  ${view} ${enabled?'ON':'OFF'} ${version}`);
          const block = await bounded(measure(entry.page,reference),`${profile.name}/${view}/${enabled?'on':'off'}/${version}`);
          block.version = version; blocks.push(block);
          await writeFile(output+'/checkpoint.json',JSON.stringify(report,null,2));
          for (const key of ['quality','mode','orbit','scan','position','quaternion']) assert.deepEqual(block.initial[key],block.final[key],`${profile.name}/${view}: ${key} moved`);
          assert.equal(block.initial.quality,profile.quality);
          assert.deepEqual(block.projection,reference.projection);
          assert.equal(block.calls.length,1); assert.equal(block.glError,0); assert.equal(block.contextLost,false);
          assert.ok(block.initial.wind.drawCalls <= (enabled?2:0));
        }
        const comparisons = [[0,1],[3,2]].map(([b,c])=>({ cpuP95Delta:blocks[c].cpuP95-blocks[b].cpuP95,
          completionP95Delta:cpuOnly ? null : blocks[c].completionP95-blocks[b].completionP95,
          callsDelta:blocks[c].calls[0]-blocks[b].calls[0] }));
        phases[enabled?'on':'off'] = { blocks,comparisons,cpuP95TargetMet:comparisons.every(x=>x.cpuP95Delta<=2),acceptanceTarget:enabled?'ON CPU p95 delta <= 2 ms':'OFF diagnostic only' };
      }
      report.results[profile.name].views[view] = { reference, phases };
    }
    if (profile.name === 'mobile' && process.env.QA_SKIP_CONTEXT_RESTORE !== '1') {
      console.log('  actual context loss/restore');
      await bounded((async () => {
      await current.page.bringToFront();
      await current.page.evaluate(() => {
        window.__windSet({ enabled:true,paused:false }); window.__windSeek(2);
        document.dispatchEvent(new Event('visibilitychange')); window.qaTime=performance.now();
      });
      await step(current.page,2);
      const before=await current.page.evaluate(()=>({wind:window.__dbgState().wind}));
      await current.page.evaluate(()=> {
        window.qaRestoreExtension=window.__renderer.getContext().getExtension('WEBGL_lose_context');
        if(!window.qaRestoreExtension) throw new Error('WEBGL_lose_context unavailable');
        window.qaRestoreExtension.loseContext();
      });
      await current.page.waitForFunction(()=>window.__renderer.getContext().isContextLost());
      await step(current.page,120);
      const lost=await current.page.evaluate(()=>window.__dbgState().wind);
      assert.equal(lost.scanTime,before.wind.scanTime);
      await current.page.waitForTimeout(200);
      await current.page.evaluate(()=>window.qaRestoreExtension.restoreContext());
      await current.page.waitForFunction(()=>!window.__renderer.getContext().isContextLost());
      await current.page.evaluate(()=>{window.qaTime=performance.now();});
      await step(current.page,1);
      const after=await current.page.evaluate(()=>{
        const renderer=window.__renderer, saved=renderer.render;
        renderer.render=window.qaNativeRender;window.__render();renderer.getContext().finish();renderer.render=saved;
        return {wind:window.__dbgState().wind,error:renderer.getContext().getError()};
      });
      assert.deepEqual(after.wind.geometryIds,before.wind.geometryIds);
      assert.deepEqual(after.wind.materialIds,before.wind.materialIds);
      assert.equal(after.wind.atlas.status,'ready');
      assert.ok(after.wind.scanTime-lost.scanTime>0 && after.wind.scanTime-lost.scanTime<.051);
      assert.equal(after.error,0);
      report.results.contextRestore={lostFrames:120,scanDeltaWhileLost:lost.scanTime-before.wind.scanTime,
        firstRestoredDelta:after.wind.scanTime-lost.scanTime,resourceIdsPreserved:true,atlasStatus:after.wind.atlas.status,glError:after.error};
      })(), 'actual context loss/restore');
    }
    await writeFile(output+'/checkpoint.json',JSON.stringify(report,null,2));
    console.log(`Finished ${profile.name}`);
    if (profile.name === 'desktop' && !selectedProfile) {
      await bounded(Promise.all([old.context.close(),current.context.close()]),'desktop context shutdown',30000);
    }
  }
  assert.deepEqual(report.errors,[]);
  report.passed = true;
} catch (error) { report.passed=false; report.failure={message:error.message,stack:error.stack}; process.exitCode=1; }
finally { await writeFile(output+'/report.json',JSON.stringify(report,null,2)); await browser.close(); }
console.log(JSON.stringify(report,null,2));
