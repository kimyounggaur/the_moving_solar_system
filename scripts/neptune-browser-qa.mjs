// Run with a stable Vite development server and an optional baseline static server.
// PLAYWRIGHT_MODULE and CHROMIUM_MODULE/CHROMIUM_EXECUTABLE select installed tools.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium: driver } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const bundled = process.env.CHROMIUM_MODULE ? (await import(pathToFileURL(process.env.CHROMIUM_MODULE))).default : null;
const browser = await driver.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || await bundled?.executablePath(), args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'] });
const url = process.env.QA_URL || 'http://127.0.0.1:4770';
const baselineURL = process.env.QA_BASELINE_URL;
const output = process.env.QA_OUTPUT_DIR || '/tmp/neptune-qa';
await mkdir(output, { recursive: true });
const report = { date: new Date().toISOString(), browser: await browser.version(), results: {}, errors: [], limitations: ['Mobile browser checks use Chromium viewport and trusted touch emulation. Physical Android/iOS devices were not used.', 'The controlled animation callback advances existing scene logic at 60Hz. Shader images use the actual native WebGL renderer.'] };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const state = p => p.evaluate(() => window.__dbgState());
const sumCues = s => Object.values(s.audio.cueCounts).reduce((a, b) => a + b, 0);
async function fresh({ width = 1100, height = 760, mobile = false, capture = false, base = url } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: 'reduce', hasTouch: mobile, isMobile: mobile });
  const p = await context.newPage();
  p.on('pageerror', error => report.errors.push(error.message));
  p.on('console', message => { if (message.type() === 'error') report.errors.push(message.text()); });
  if (!capture) await p.addInitScript(() => {
    let renderer;
    Object.defineProperty(window, '__renderer', { configurable: true, get: () => renderer, set: value => {
      renderer = value;
      value.setAnimationLoop = callback => { if (callback) window.qaFrame = callback; };
    } });
  });
  await p.goto(base + '/' + (capture ? '?capture&t=12' : ''));
  if (capture) await p.waitForFunction(() => window.__SCENE_READY__, { timeout: 90000 });
  else {
    await p.locator('#introGo.show').waitFor({ timeout: 90000 });
    if (mobile) await p.locator('#introGo').tap(); else await p.locator('#introGo').click();
    await p.waitForFunction(() => !document.querySelector('#intro'));
    await p.evaluate(() => { window.qaTime = performance.now(); window.qaRender = window.__renderer.render; window.__renderer.render = () => {}; });
  }
  return p;
}
async function step(p, count = 1, dt = 1 / 60) {
  return p.evaluate(({ count, dt }) => { for (let i = 0; i < count; i++) { window.qaTime = Math.max(window.qaTime, performance.now()) + dt * 1000; window.qaFrame(window.qaTime); } return window.__dbgState(); }, { count, dt });
}
async function render(p, path) {
  await p.evaluate(() => { const deferred = window.__renderer.render; if (window.qaRender) window.__renderer.render = window.qaRender; window.__render(); window.__renderer.render = deferred; });
  if (path) await p.screenshot({ path: output + '/' + path });
}
async function pixels(p) {
  return p.evaluate(async () => {
    const renderer = window.__renderer;
    const deferred = renderer.render; if (window.qaRender) renderer.render = window.qaRender;
    window.__render(); renderer.render = deferred;
    const gl = renderer.getContext();
    const bytes = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return { hash: [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join(''), nonzero: bytes.some(value => value !== 0), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  });
}
async function stablePixels(p) {
  await p.waitForFunction(() => !document.getElementById('load-status')?.textContent, { timeout: 30000 });
  let previous = await pixels(p);
  for (let attempt=0;attempt<10;attempt++) {
    await pause(80); const next=await pixels(p);
    if(next.hash===previous.hash) return next;
    previous=next;
  }
  throw new Error('The selected texture did not settle for capture');
}
async function fitting(p, kind) {
  const result = await p.evaluate(kind => {
    const camera = window.__camera, n = window.__dbgState().neptune;
    const Matrix = camera.matrixWorld.constructor, Vector = camera.position.constructor;
    const frame = new Matrix().fromArray(n.frameMatrix), rect = n.safeRect;
    const points = [];
    const start = kind === 'arcs' ? -4.5 : 0, end = kind === 'arcs' ? 35 : 360;
    const radius = kind === 'arcs' ? .3 * 2.57 : .3 * 2.64;
    for (let i = 0; i <= 96; i++) {
      const angle = (start + (end - start) * i / 96) * Math.PI / 180;
      const v = new Vector(radius * Math.cos(angle), 0, radius * Math.sin(angle)).applyMatrix4(frame).project(camera);
      points.push({ x: (v.x + 1) * innerWidth / 2, y: (1 - v.y) * innerHeight / 2, z: v.z });
    }
    return { rect, bounds: { left: Math.min(...points.map(p => p.x)), right: Math.max(...points.map(p => p.x)), top: Math.min(...points.map(p => p.y)), bottom: Math.max(...points.map(p => p.y)) }, clipped: points.filter(p => p.x < rect.left + 11.5 || p.x > rect.right - 11.5 || p.y < rect.top + 11.5 || p.y > rect.bottom - 11.5 || p.z < -1 || p.z > 1).length };
  }, kind);
  assert.equal(result.clipped, 0, JSON.stringify(result));
  return result;
}
async function openDetails(p) {
  if (!(await p.locator('#panel').isVisible()) || await p.locator('#panel-title').textContent() !== '천체 자료') await p.locator('#details').click();
}
async function assertCue(p, action, cue) {
  await pause(100); const before = await state(p); await action(); await step(p); const after = await state(p);
  assert.equal(after.audio.cueCounts[cue] - before.audio.cueCounts[cue], 1, cue);
  assert.equal(sumCues(after) - sumCues(before), 1, 'one sound per action');
}
try {
  if (!process.env.QA_CAPTURE_ONLY && !process.env.QA_FOCUSED) {
    const p = await fresh();
    let s = await state(p); assert.equal(s.viewMode, 1); assert.equal(s.targetId, 'moon'); assert.equal(s.audio.contextCount, 0);
    report.results.N01 = 'Real intro opens the Moon cockpit muted with zero audio contexts.';
    await p.locator('#audio-toggle').click(); await p.waitForFunction(() => window.__dbgState().audio.active);
    await p.locator('#planet-list [data-id="neptune"]').click(); await step(p);
    const modes = [];
    for (const key of ['1', '2', '3', '4', '1']) {
      await p.locator('#viewport').focus(); const before = await state(p); await p.keyboard.press(key); const after = await state(p);
      assert.equal(after.targetId, 'neptune'); assert.deepEqual(after.shipPosition, before.shipPosition);
      await step(p, 3); modes.push(key);
    }
    s = await state(p); assert.ok(s.simOrbit > 0); assert.ok(s.simSpin > 0);
    report.results.N07 = { modes, targetRetained: true, immediateTeleport: false, clocksContinue: true };
    await openDetails(p);
    assert.ok(await p.getByText('푸른 대기', { exact: true }).count());
    const first = p.locator('[data-hl]').filter({ hasText: '고리 전체 보기' });
    await pause(100); await first.focus(); const before = await state(p); await p.keyboard.press('Enter'); await step(p); s = await state(p);
    assert.equal(s.targetId, 'neptune'); assert.equal(s.viewMode, 4); assert.deepEqual(s.shipPosition, before.shipPosition);
    assert.equal(s.audio.cueCounts.observation - before.audio.cueCounts.observation, 1);
    assert.equal(sumCues(s) - sumCues(before), 1);
    report.results.N02 = { keyboardPreset: true, targetRetained: true };
    report.results.desktopOverviewFit = await fitting(p, 'overview');
    await render(p, 'desktop-overview.png');
    const defaultImage = await pixels(p);
    await assertCue(p, () => p.getByRole('button', { name: /고리 강조/ }).click(), 'switch');
    await render(p, 'desktop-overview-emphasis.png'); const emphasizedImage = await pixels(p);
    assert.notEqual(defaultImage.hash, emphasizedImage.hash);
    await assertCue(p, () => p.locator('[data-hl]').filter({ hasText: '애덤스 고리의 호' }).click(), 'observation');
    report.results.desktopArcFit = await fitting(p, 'arcs');
    report.results.arcBrightness = await p.evaluate(() => {
      const renderer = window.__renderer, deferred = renderer.render; renderer.render = window.qaRender; window.__render(); renderer.render = deferred;
      const gl = renderer.getContext(), camera = window.__camera, Vector = camera.position.constructor, Matrix = camera.matrixWorld.constructor;
      const matrix = new Matrix().fromArray(window.__dbgState().neptune.frameMatrix);
      return [0, 7, 13, 20, 26, 29.5, 33, 39].map(angleDeg => {
        const angle = angleDeg * Math.PI / 180, radius = .3 * 62933 / 24766;
        const v = new Vector(radius * Math.cos(angle), 0, radius * Math.sin(angle)).applyMatrix4(matrix).project(camera);
        const x = Math.round((v.x + 1) * innerWidth / 2), y = Math.round((1 - v.y) * innerHeight / 2);
        const data = new Uint8Array(7 * 7 * 4); gl.readPixels(x - 3, gl.drawingBufferHeight - y - 3, 7, 7, gl.RGBA, gl.UNSIGNED_BYTE, data);
        const levels = []; for (let i = 0; i < data.length; i += 4) levels.push((data[i] + data[i + 1] + data[i + 2]) / 3);
        levels.sort((a,b) => b-a);
        return { angleDeg, x, y, peak: levels[0], brightestFiveMean: levels.slice(0,5).reduce((a,b)=>a+b,0)/5 };
      });
    });

    await render(p, 'desktop-arcs.png');
    report.results.N11 = { observationOnce: true, emphasisOnce: true };
    if (s.neptune) {
      const firstNormal = s.neptune.frameMatrix.slice(4, 7);
      await step(p, 120, .05); const moving = await state(p);
      const lastNormal = moving.neptune.frameMatrix.slice(4, 7);
      const normalError = Math.hypot(...lastNormal.map((value, index) => value - firstNormal[index]));
      const center = moving.targets.find(target => target.id === 'neptune').center;
      const centerError = Math.hypot(...center.map((value, index) => value - moving.neptune.frameMatrix[12 + index]));
      assert.ok(normalError < 1e-6); assert.ok(centerError < 1e-6);
      assert.notDeepEqual(moving.neptune.bodyQuaternion, s.neptune.bodyQuaternion);
      report.results.N03 = { normalError, centerError, atmosphereSpins: true, stableGeometry: moving.neptune.ringGeometryId === s.neptune.ringGeometryId, stableMaterial: moving.neptune.ringMaterialId === s.neptune.ringMaterialId };
    }
    await p.mouse.move(460, 420); await p.mouse.down(); await p.mouse.move(460, 160, { steps: 12 }); await p.mouse.up(); await step(p, 30);
    await render(p, 'desktop-arcs-below.png');
    report.results.N04 = { actualOrbitDrag: true, belowImage: 'desktop-arcs-below.png' };
    await p.evaluate(() => window.__views.neptuneAdams()); await step(p);
    report.results.N13 = await p.evaluate(() => {
      const renderer = window.__renderer, deferred = renderer.render; renderer.render = window.qaRender;
      const ring = window.__scene.getObjectByName('neptune-rings');
      window.__render(); const withRing = renderer.info.render.calls;
      ring.material.visible = false; window.__render(); const withoutRing = renderer.info.render.calls;
      ring.material.visible = true; window.__render(); renderer.render = deferred;
      return { withRing, withoutRing, delta: withRing - withoutRing };
    });
    assert.equal(report.results.N13.delta, 1);
    await p.locator('#pp').click(); await step(p); const frozen = await state(p);
    await step(p, 120); assert.equal((await state(p)).simOrbit, frozen.simOrbit);
    await p.getByRole('button', { name: /고리 강조/ }).click(); await step(p); await render(p);
    const offAtPause = await pixels(p);
    await p.getByRole('button', { name: /고리 강조/ }).click(); await step(p); await render(p);
    assert.notEqual((await pixels(p)).hash, offAtPause.hash);
    if (await p.locator('#panel').isVisible()) await p.locator('#close-panel').click();
    await p.locator('#spd').focus(); await p.keyboard.press('Home'); await p.locator('#pp').click(); await step(p);
    const zero = await state(p); await step(p, 60); assert.equal((await state(p)).simOrbit, zero.simOrbit);
    await p.locator('#spd').focus(); await p.keyboard.press('End'); const fourStart = await state(p); await step(p, 60);
    assert.ok((await state(p)).simOrbit > fourStart.simOrbit);
    report.results.N09 = { pauseFreeze: true, toggleRedraw: true, zeroSpeed: true, fourSpeed: true };
    for (const id of ['saturn', 'earth', 'neptune']) { await p.locator(`#planet-list [data-id="${id}"]`).click(); await step(p); }
    await openDetails(p); await p.locator('[data-hl]').filter({ hasText: '고리 전체 보기' }).click(); await step(p);
    const extension = await p.evaluate(() => { const e = window.__renderer.getContext().getExtension('WEBGL_lose_context'); if (!e) return false; window.qaLoss = e; e.loseContext(); return true; });
    if (extension) { await pause(120); await p.evaluate(() => window.qaLoss.restoreContext()); await pause(400); await step(p); await render(p); }
    report.results.N14 = { actualLossRestore: extension, target: (await state(p)).targetId };
    await p.close();

    for (const [width, height] of [[390, 844], [320, 568]]) {
      const mobile = await fresh({ width, height, mobile: true });
      await mobile.locator('#audio-toggle').tap(); await mobile.waitForFunction(() => window.__dbgState().audio.active);
      await mobile.locator('#planet-list [data-id="neptune"]').tap(); await step(mobile); await openDetails(mobile);
      await pause(100); let previous = await state(mobile);
      await mobile.locator('[data-hl]').filter({ hasText: '고리 전체 보기' }).tap(); await step(mobile); await pause(300);
      assert.equal(await mobile.locator('#panel').isVisible(), false);
      let current = await state(mobile); assert.equal(current.targetId, 'neptune'); assert.equal(current.audio.cueCounts.observation - previous.audio.cueCounts.observation, 1); assert.equal(sumCues(current) - sumCues(previous), 1);
      const overviewFit = await fitting(mobile, 'overview');
      await render(mobile, `mobile-${width}-overview.png`);
      await openDetails(mobile); await mobile.locator('[data-hl]').filter({ hasText: '애덤스 고리의 호' }).tap(); await step(mobile); await pause(300);
      const arcFit = await fitting(mobile, 'arcs');
      await render(mobile, `mobile-${width}-arcs.png`);
      const beforeZoom = (await state(mobile)).viewPosition;
      const cdp = await mobile.context().newCDPSession(mobile);
      const cx = width / 2, cy = Math.min(height * .4, 200);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx - 35, y: cy }, { x: cx + 35, y: cy }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx - 60, y: cy }, { x: cx + 60, y: cy }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await step(mobile, 20);
      const afterZoom = (await state(mobile)).viewPosition;
      assert.notDeepEqual(afterZoom, beforeZoom);
      await mobile.setViewportSize({ width: 844, height: 390 }); await step(mobile); await render(mobile, `mobile-${width}-landscape.png`);
      report.results['mobile' + width] = { overviewFit, arcFit, panelClosed: true, oneObservationCue: true, pinchChangedCamera: true, rotated: true, state: (await state(mobile)).neptune ?? null };
      await mobile.close();
    }
  }
  if (!process.env.QA_CAPTURE_ONLY) {
    const f = await fresh({ width: 390, height: 844, mobile: true });
    await f.locator('#planet-list [data-id="neptune"]').tap(); await step(f); await openDetails(f);
    await f.locator('[data-hl]').filter({ hasText: '고리 전체 보기' }).tap(); await step(f); await pause(300);
    await f.locator('#viewport').focus(); await f.keyboard.press('1'); await step(f);
    await f.setViewportSize({ width: 320, height: 568 }); await step(f);
    await f.locator('#viewport').focus(); await f.keyboard.press('4'); await step(f);
    report.results.returnAfterFlightResize = await fitting(f, 'overview');
    await openDetails(f); await f.locator('[data-hl]').filter({hasText:'애덤스 고리의 호'}).tap(); await step(f); await pause(300);
    await f.setViewportSize({width:844,height:390}); await step(f);
    report.results.focusedLandscapeFit = await fitting(f,'arcs'); await render(f,'latest-landscape-arcs.png');
    await f.evaluate(() => {
      window.__views.earth();
      const camera=window.__camera, Vector=camera.position.constructor, ringFrame=window.__scene.getObjectByName('neptune-equator');
      const center=ringFrame.getWorldPosition(new Vector());
      const eye=ringFrame.localToWorld(new Vector(1.4,1.4,1.4));
      camera.position.copy(eye);window.__controls.target.copy(center);camera.lookAt(center);camera.updateMatrixWorld();
    });
    await render(f);
    const nonselected = await f.evaluate(() => {
      const renderer=window.__renderer,deferred=renderer.render; renderer.render=window.qaRender;
      const ring=window.__scene.getObjectByName('neptune-rings');window.__render();const visible=ring.visible,calls=renderer.info.render.calls;
      ring.material.visible=false;window.__render();const hiddenCalls=renderer.info.render.calls;ring.material.visible=true;renderer.render=deferred;
      return {target:window.__dbgState().targetId,visible,calls,hiddenCalls,delta:calls-hiddenCalls};
    });
    assert.equal(nonselected.target,'earth'); assert.equal(nonselected.visible,false); assert.equal(nonselected.delta,0);
    report.results.nonselectedVisibility = nonselected;
    await f.close();
  }
  const current = await fresh({ width: 640, height: 400, capture: true });
  const captureResults = [];
  for (const view of ['neptune', 'neptuneRings', 'neptuneAdams']) {
    const record = await current.evaluate(view => { if (view === 'neptune') window.__select('neptune'); else { if (typeof window.__views[view] !== 'function') return null; window.__views[view](); } window.__seek(12); window.__render(); return window.__dbgState(); }, view);
    assert.ok(record, 'Missing capture preset ' + view);
    await current.waitForLoadState('networkidle');
    await current.evaluate(() => { window.__seek(12); window.__render(); });
    const firstState = await state(current);
    const one = await pixels(current);
    await current.evaluate(() => { window.__seek(12); window.__render(); }); const two = await pixels(current);
    assert.equal(one.hash, two.hash, JSON.stringify({view,first:firstState,second:await state(current)})); assert.ok(one.nonzero); assert.equal(record.audio.contextCount, 0);
    captureResults.push({ view, ...one }); report.results.N12 = captureResults;
  }
  if (baselineURL) {
    const baseline = await fresh({ width: 640, height: 400, capture: true, base: baselineURL });
    for (const view of ['moon', 'saturn']) {
      for (const p of [baseline, current]) { await p.evaluate(view => { window.__views[view](); window.__seek(12); window.__render(); }, view); await p.waitForLoadState('networkidle'); await p.evaluate(() => { window.__seek(12); window.__render(); }); }
      const a = await stablePixels(baseline), b = await stablePixels(current);
      if (a.hash !== b.hash) {
        async function read(p) { return p.evaluate(() => { window.__render(); const gl=window.__renderer.getContext(), bytes=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4); gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,bytes); return {pixels:Array.from(bytes),projection:window.__camera.projectionMatrix.toArray(),viewOffset:window.__camera.view}; }); }
        const ar=await read(baseline), br=await read(current); let count=0,maxDelta=0,left=640,right=0,top=400,bottom=0;
        for(let i=0;i<ar.pixels.length;i+=4) if(ar.pixels.slice(i,i+4).some((v,j)=>v!==br.pixels[i+j])) {count++;const x=i/4%640,y=399-Math.floor(i/4/640);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);for(let j=0;j<4;j++)maxDelta=Math.max(maxDelta,Math.abs(ar.pixels[i+j]-br.pixels[i+j]));}
        const difference={view,count,maxDelta,bounds:{left,right,top,bottom},baselineProjection:ar.projection,currentProjection:br.projection,baselineOffset:ar.viewOffset,currentOffset:br.viewOffset};
        await writeFile(output+'/capture-difference.json',JSON.stringify(difference,null,2));
        await baseline.screenshot({path:output+'/baseline-'+view+'.png'});await current.screenshot({path:output+'/current-'+view+'.png'});
        console.log('DIFFERENCE',JSON.stringify(difference));
      }
      assert.equal(a.hash, b.hash, JSON.stringify({view,baseline:a,current:b,baselineState:await state(baseline),currentState:await state(current)})); captureResults.push({ view, unchangedBaseline: true, ...b });
    }
    await baseline.close();
  }
  report.results.N12 = captureResults;
  await current.evaluate(() => window.__views.neptuneRings());
  report.results.depthOcclusion = await current.evaluate(() => {
    const camera=window.__camera, renderer=window.__renderer, gl=renderer.getContext(), frame=window.__scene.getObjectByName('neptune-equator'), ring=window.__scene.getObjectByName('neptune-rings');
    const Vector=camera.position.constructor, center=frame.getWorldPosition(new Vector()), radius=.3*53200/24766;
    camera.clearViewOffset(); camera.position.copy(frame.localToWorld(new Vector(0,Math.sin(Math.PI/18)*2.4,Math.cos(Math.PI/18)*2.4))); camera.lookAt(center);camera.updateMatrixWorld();
    const probes=[1,-1].map(sign => {const p=frame.localToWorld(new Vector(0,0,sign*radius)).project(camera);return {x:Math.round((p.x+1)*innerWidth/2),y:Math.round((1-p.y)*innerHeight/2)};});
    function read(){return probes.map(p=>{const a=new Uint8Array(5*5*4);gl.readPixels(p.x-2,gl.drawingBufferHeight-p.y-2,5,5,gl.RGBA,gl.UNSIGNED_BYTE,a);return Array.from(a);});}
    ring.material.visible=true;window.__render();gl.finish();const shown=read();ring.material.visible=false;window.__render();gl.finish();const hidden=read();ring.material.visible=true;
    return {probes,frontMaxDifference:Math.max(...shown[0].map((v,i)=>Math.abs(v-hidden[0][i]))),backMaxDifference:Math.max(...shown[1].map((v,i)=>Math.abs(v-hidden[1][i])))};
  });
  assert.ok(report.results.depthOcclusion.frontMaxDifference>0); assert.equal(report.results.depthOcclusion.backMaxDifference,0);
  report.results.renderTiming = await current.evaluate(() => {
    const camera=window.__camera, renderer=window.__renderer, gl=renderer.getContext(), frame=window.__scene.getObjectByName('neptune-equator'), ring=window.__scene.getObjectByName('neptune-rings');
    const Vector=camera.position.constructor, center=frame.getWorldPosition(new Vector()), path=[];
    camera.clearViewOffset();
    for(let i=0;i<60;i++){const angle=i/60*Math.PI*2;path.push(frame.localToWorld(new Vector(Math.cos(angle)*2.2,1.4,Math.sin(angle)*2.2)));}
    const observations=[];
    for(const shown of [false,true,true,false]){
      ring.material.visible=shown;
      for(let i=0;i<10;i++){camera.position.copy(path[i]);camera.lookAt(center);window.__render();gl.finish();}
      const cpu=[],completed=[];
      for(let i=0;i<120;i++){camera.position.copy(path[i%path.length]);camera.lookAt(center);const start=performance.now();window.__render();const dispatched=performance.now();gl.finish();cpu.push(dispatched-start);completed.push(performance.now()-start);}
      cpu.sort((a,b)=>a-b);completed.sort((a,b)=>a-b);
      observations.push({shown,cpuMedian:cpu[60],cpuP95:cpu[114],completedMedian:completed[60],completedP95:completed[114]});
    }
    ring.material.visible=true;
    return {pathFrames:60,rendersPerBlock:120,order:'off/on/on/off',observations};
  });
  await current.close();
  assert.deepEqual(report.errors, []);
} finally {
  await browser.close();
  await writeFile(output + '/results.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
