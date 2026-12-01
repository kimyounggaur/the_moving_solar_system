// Run with a stable Vite/preview server and external Playwright + Chromium paths.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.QA_URL || 'http://127.0.0.1:4780';
const baselineBase = process.env.QA_BASELINE_URL;
const output = process.env.QA_OUTPUT_DIR || '/tmp/wind-motion-v2-qa';
const baselineOnly = process.env.QA_BASELINE_CAPTURE_ONLY === '1';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--use-gl=angle',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'] });
const report = { date: new Date().toISOString(), browser: await browser.version(), base, baselineOnly,
  results: {}, errors: [], limitations: ['Chromium SwiftShader with emulated viewports and touch; no physical Android/iOS GPU measurements.',
    'Normal entry uses trusted input; existing app frame callbacks are controlled at 60Hz for deterministic checks.',
    'Diagnostic layer geometry and pixel tests are recorded separately from normal navigation.'] };
const state = page => page.evaluate(() => window.__dbgState());
async function fresh({ width = 1440, height = 900, dpr = 1, mobile = false, capture = false,
  reducedMotion = 'no-preference', address = base, atlas = 'normal' } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr,
    reducedMotion, hasTouch: mobile, isMobile: mobile });
  const page = await context.newPage();
  const atlasRequests = [];
  page.on('request', request => { if (request.url().includes('wind-masks-v2.png')) atlasRequests.push(request.url()); });
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !(atlas === 'fail' && /404|Failed to load resource/.test(message.text()))) report.errors.push(message.text());
  });
  if (atlas !== 'normal') await page.route('**/wind-masks-v2.png', async route => {
    if (atlas === 'fail') await route.fulfill({ status: 404, body: 'missing test atlas' });
    else { await new Promise(resolve => setTimeout(resolve, 1000)); await route.continue(); }
  });
  if (!capture) await page.addInitScript(() => {
    let renderer;
    Object.defineProperty(window, '__renderer', { configurable: true, get: () => renderer, set(value) {
      renderer = value;
      value.setAnimationLoop = callback => { if (callback) window.qaFrame = callback; };
    } });
  });
  await page.goto(address + (capture ? '/?capture&t=12' : '/'));
  if (capture) await page.waitForFunction(() => window.__SCENE_READY__, { timeout: 90000 });
  else {
    await page.locator('#introGo.show').waitFor({ timeout: 90000 });
    if (mobile) await page.locator('#introGo').tap(); else await page.locator('#introGo').click();
    await page.waitForFunction(() => !document.querySelector('#intro'));
    await page.evaluate(() => { window.qaTime = performance.now(); window.qaRender = window.__renderer.render;
      window.__renderer.render = () => {}; });
  }
  await page.waitForLoadState('networkidle');
  return { page, context, atlasRequests };
}
async function step(page, count = 1, seconds = 1 / 60) {
  return page.evaluate(({ count, seconds }) => {
    for (let index = 0; index < count; index++) {
      window.qaTime = Math.max(window.qaTime, performance.now()) + seconds * 1000;
      window.qaFrame(window.qaTime);
    }
    return window.__dbgState();
  }, { count, seconds });
}
async function render(page, name) {
  const result = await page.evaluate(() => {
    const renderer = window.__renderer, deferred = renderer.render;
    if (window.qaRender) renderer.render = window.qaRender;
    window.__render();
    const gl = renderer.getContext(); gl.finish();
    const result = { calls: renderer.info.render.calls, glError: gl.getError(), contextLost: gl.isContextLost() };
    renderer.render = deferred;
    return result;
  });
  assert.equal(result.glError, 0);
  assert.equal(result.contextLost, false);
  if (name) {
    await page.screenshot({ path: output + '/' + name + '.png', animations: 'disabled', timeout: 90000 });
    await writeFile(output + '/' + name + '.json', JSON.stringify(await state(page), null, 2));
  }
  return result;
}
async function key(page, value) { await page.locator('#viewport').focus(); await page.keyboard.press(value); }
async function toggle(page, mobile = false) {
  if (!(await page.locator('#wind-toggle').isVisible())) {
    if (mobile) await page.locator('#flight-tools-toggle').tap(); else await page.locator('#flight-tools-toggle').click();
  }
  if (mobile) await page.locator('#wind-toggle').tap(); else await page.locator('#wind-toggle').click();
  if (await page.locator('#flight-tools-toggle').isVisible() &&
      await page.locator('#flight-tools-toggle').getAttribute('aria-expanded') === 'true') {
    if (mobile) await page.locator('#flight-tools-toggle').tap(); else await page.locator('#flight-tools-toggle').click();
  }
}
async function setFrozen(page, scanTime = 2) {
  await page.evaluate(scanTime => { window.__windSet({ paused: true }); window.__windSeek(scanTime); window.__seek(12); }, scanTime);
  await step(page, 30);
}
async function headPositions(page) {
  return page.evaluate(() => {
    const overview = window.__dbgState().wind.overviewActive;
    const group = window.__scene.getObjectByName(overview ? 'solar-wind-overview-markers' : 'solar-wind-particles');
    if (!group) return null;
    const attr = group.geometry.getAttribute('windHead') || group.geometry.getAttribute('head') || group.geometry.getAttribute('position');
    const count = group.geometry.instanceCount ?? group.geometry.drawRange.count;
    return attr ? Array.from(attr.array.subarray(0, Math.min(count, attr.count) * attr.itemSize)) : null;
  });
}
async function canvasHash(page) {
  return page.evaluate(async () => {
    window.__render();
    const gl = window.__renderer.getContext();
    const bytes = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, '0')).join('');
  });
}
async function stableHash(page) {
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() => !document.querySelector('#load-status')?.textContent, { timeout: 30000 });
  let previous = await canvasHash(page);
  for (let index = 0; index < 15; index++) {
    await page.waitForTimeout(100); const next = await canvasHash(page);
    if (next === previous) return next;
    previous = next;
  }
  throw new Error('Unstable fixed canvas');
}
async function snapshots(page) {
  await setFrozen(page);
  await render(page, '02-cockpit-earth-sun-outside');
  // At the normal Earth spawn, a trusted half turn brings the Sun into view.
  await page.locator('#viewport').focus(); await page.keyboard.down('ArrowRight'); await step(page, 120);
  await page.keyboard.up('ArrowRight'); await step(page, 30);
  await render(page, '01-cockpit-earth-facing-sun');
  await key(page, '2'); await step(page, 70); await render(page, '03-chase-hull-depth-near');
  await key(page, '3'); await step(page, 70); await render(page, '03-chase-hull-depth-far');
  await page.locator('#navOverview').click(); await step(page, 70);
  await render(page, '04-overview-field-on');
  await page.locator('#wind-field').click(); await render(page, '04-overview-field-off');
  await page.locator('#wind-field').click();
}

async function markerDepth(page) {
  return page.evaluate(async () => {
    const THREE = await import('/node_modules/.vite/deps/three.js');
    const { createWindMarkerBatch } = await import('/src/solar-wind-materials.js');
    const renderer = window.__renderer;
    const savedRender = renderer.render;
    if (window.qaRender) renderer.render = window.qaRender;
    const savedSize = renderer.getSize(new THREE.Vector2());
    renderer.setSize(640, 400);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0);
    const camera = new THREE.PerspectiveCamera(50, 1.6, .01, 100);
    camera.position.set(0, 0, 2);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const marker = createWindMarkerBatch('qa-depth-marker', 1);
    marker.geometry.instanceCount = 1;
    const attributes = marker.geometry.attributes;
    attributes.windHead.setXYZ(0, .03, 0, 0);
    attributes.windTail.setXYZ(0, -.03, 0, -.015);
    attributes.windSize.setX(0, 3);
    attributes.windAlpha.setX(0, .95);
    attributes.windShape.setX(0, 0);
    attributes.windTrail.setX(0, .35);
    marker.material.uniforms.visibility.value = 1;
    marker.material.uniforms.viewport.value.set(640, 400);
    marker.material.uniforms.cameraNear.value = .01;
    scene.add(marker);
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32),
      new THREE.MeshBasicMaterial({ color: 0 }));
    scene.add(sphere);
    sphere.visible = false;
    const gl = renderer.getContext();
    let patchSize = 11;
    const readPatch = target => {
      const projected = target.clone().project(camera);
      const x = Math.round((projected.x + 1) * gl.drawingBufferWidth / 2);
      const y = Math.round((projected.y + 1) * gl.drawingBufferHeight / 2);
      const half = Math.floor(patchSize / 2);
      const bytes = new Uint8Array(patchSize * patchSize * 4);
      gl.readPixels(x - half, y - half, patchSize, patchSize, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      return bytes;
    };
    const capture = target => {
      renderer.render(scene, camera);
      gl.finish();
      return readPatch(target);
    };
    const difference = (a, b) => a.reduce((maximum, value, index) =>
      Math.max(maximum, Math.abs(value - b[index])), 0);
    const results = {};
    for (const name of ['core', 'trail', 'overview-arrow']) {
      patchSize = name === 'trail' ? 3 : 11;
      attributes.windShape.setX(0, name === 'overview-arrow' ? 1 : 0);
      attributes.windShape.needsUpdate = true;
      const target = name === 'core' ? new THREE.Vector3(.03, 0, 0)
        : new THREE.Vector3(0, 0, -.0075);
      const direction = target.clone().sub(camera.position).normalize();
      const distance = target.distanceTo(camera.position);
      sphere.visible = false;
      marker.visible = true;
      const clearShown = capture(target);
      marker.visible = false;
      const clearHidden = capture(target);
      sphere.visible = true;
      const placeSphere = factor => {
        const depth = distance * factor;
        sphere.position.copy(camera.position).addScaledVector(direction, depth);
        sphere.scale.setScalar(depth * Math.tan(Math.PI * 50 / 360) * 20 / 400);
      };
      placeSphere(1.25);
      marker.visible = true;
      const frontShown = capture(target);
      marker.visible = false;
      const frontHidden = capture(target);
      placeSphere(.5);
      marker.visible = true;
      const hiddenShown = capture(target);
      marker.visible = false;
      const hiddenHidden = capture(target);
      results[name] = {
        clearDifference: difference(clearShown, clearHidden),
        inFrontDifference: difference(frontShown, frontHidden),
        occludedDifference: difference(hiddenShown, hiddenHidden),
      };
    }
    sphere.visible = false;
    marker.visible = true;
    attributes.windShape.setX(0, 0);
    attributes.windShape.needsUpdate = true;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: 0 }));
    scene.add(plane);
    const contactTarget = new THREE.Vector3(.03, 0, 0);
    patchSize = 3;
    plane.position.z = -.0002;
    const contactBehind = capture(contactTarget);
    marker.visible = false;
    const contactBehindEmpty = capture(contactTarget);
    marker.visible = true;
    plane.position.z = .0002;
    const contactFront = capture(contactTarget);
    marker.visible = false;
    const contactFrontEmpty = capture(contactTarget);
    const contact = { gap: .0002,
      behindDifference: difference(contactBehind, contactBehindEmpty),
      frontDifference: difference(contactFront, contactFrontEmpty) };
    plane.visible = false;
    const nearCases = [];
    for (const [headZ, tailZ] of [[1.995, 0], [0, 1.995], [1.5, 1.5], [0, 0]]) {
      attributes.windHead.setXYZ(0, 0, 0, headZ);
      attributes.windTail.setXYZ(0, 0, 0, tailZ);
      attributes.windHead.needsUpdate = true;
      attributes.windTail.needsUpdate = true;
      marker.visible = true;
      sphere.visible = false;
      renderer.render(scene, camera);
      gl.finish();
      nearCases.push({ headZ, tailZ, error: gl.getError() });
    }
    marker.geometry.dispose();
    marker.material.dispose();
    sphere.geometry.dispose();
    sphere.material.dispose();
    plane.geometry.dispose();
    plane.material.dispose();
    renderer.setSize(savedSize.x, savedSize.y);
    renderer.render = savedRender;
    return { layers: results, contact, nearCases };
  });
}

try {
  if (process.env.QA_DEPTH_ONLY) {
    const fixture = await fresh({capture:true}); report.results.markerDepth=await markerDepth(fixture.page);
    for(const result of Object.values(report.results.markerDepth.layers)){assert.ok(result.clearDifference>0);assert.ok(result.inFrontDifference>0);assert.equal(result.occludedDifference,0)}
    for(const result of report.results.markerDepth.nearCases) assert.equal(result.error,0);
    assert.ok(report.results.markerDepth.contact.behindDifference>0);
    assert.equal(report.results.markerDepth.contact.frontDifference,0);
    await fixture.context.close();
  } else {
  const desktop = await fresh(); const { page } = desktop;
  let value = await state(page);
  assert.equal(value.viewMode, 1); assert.equal(value.wind.enabled, false);
  assert.equal(desktop.atlasRequests.length, 0);
  assert.ok(!value.wind.ready);
  await toggle(page); await step(page, 30); await render(page);
  value = await state(page);
  assert.equal(value.wind.enabled, true); assert.ok(value.wind.pointCount > 0); assert.ok(value.wind.arrowCount > 0);
  assert.ok(value.wind.drawCalls <= 2);
  if (!baselineOnly) {
    await page.waitForFunction(() => {
      const w = window.__dbgState().wind; return w.atlasStatus === 'ready' || w.atlas?.status === 'ready';
    }, { timeout: 15000 });
    assert.equal(desktop.atlasRequests.length, 1);
  }
  report.results.entry = { state: (await state(page)).wind, atlasRequests: desktop.atlasRequests.length };
  await snapshots(page);
  if (baselineOnly) {
    report.results.baselineSnapshots = true;
  } else {
    const original = await state(page);
    assert.equal(original.wind.mode, 'overview'); assert.ok(original.wind.pointCount > 0 || original.wind.overviewPointCount > 0);
    const frozenPoints = await headPositions(page);
    await step(page, 90); assert.equal((await state(page)).wind.scanTime, original.wind.scanTime);
    assert.deepEqual(await headPositions(page), frozenPoints);
    await page.locator('#wind-pause').click(); await step(page, 90); await render(page);
    const moving = await headPositions(page);
    assert.notDeepEqual(moving, frozenPoints);
    const movingState = await state(page);
    await page.locator('#wind-pause').click();
    await page.locator('#wind-field').click(); await render(page); value = await state(page);
    assert.equal(value.wind.fieldVertices, 0); assert.ok(value.wind.pointCount > 0 || value.wind.overviewPointCount > 0);
    assert.equal(value.wind.drawCalls, 1);
    const beforeReturn = await state(page); await key(page, '1'); value = await state(page);
    assert.equal(value.viewMode, 1); assert.deepEqual(value.shipPosition, beforeReturn.shipPosition);
    assert.equal(value.targetId, beforeReturn.targetId);
    assert.equal(value.wind.scanTime, beforeReturn.wind.scanTime);
    await step(page, 70); await render(page);
    report.results.overviewMotion = { frozenTime: original.wind.scanTime, movingTime: movingState.wind.scanTime,
      frozenPositions: frozenPoints, movingPositions: moving, targetAndShipPreserved: true };
    const batchIds = (await state(page)).wind.geometryIds;
    for (let index = 0; index < 20; index++) {
      await toggle(page); await step(page, 22); assert.equal((await state(page)).wind.drawCalls, 0);
      await toggle(page); await step(page, 22); await key(page, 'o'); await step(page, 3); await key(page, '1'); await step(page, 3);
    }
    assert.deepEqual((await state(page)).wind.geometryIds, batchIds); assert.equal(desktop.atlasRequests.length, 1);
    report.results.resourceLifetime = { cycles: 20, geometryIds: batchIds, atlasRequests: 1 };
  }
  await desktop.context.close();
  if (!baselineOnly) {
    for (const [width, height, dpr] of [[320,568,1],[390,844,2],[390,844,3],[844,390,2]]) {
      const mobile = await fresh({ width, height, dpr, mobile: true });
      await toggle(mobile.page, true); await step(mobile.page, 30); await render(mobile.page, `mobile-${width}x${height}-dpr${dpr}`);
      let current = await state(mobile.page);
      assert.ok(current.wind.pointCount <= 343 && current.wind.arrowCount <= 12);
      const buttons = await mobile.page.locator('#wind-controls button:visible').evaluateAll(elements => elements.map(el => {
        const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        return { x:r.x,y:r.y,width:r.width,height:r.height,reachable:el===hit || el.contains(hit) };
      }));
      for (const r of buttons) assert.ok(r.width>=44 && r.height>=44 && r.x>=0 && r.x+r.width<=width && r.y>=0 && r.y+r.height<=height && r.reachable);
      await mobile.page.locator('#wind-pause').tap(); await step(mobile.page, 15);
      await mobile.page.locator('#navOverview').tap(); await step(mobile.page, 70); await render(mobile.page, `mobile-overview-${width}x${height}-dpr${dpr}`);
      current=await state(mobile.page); assert.equal(current.wind.overviewActive,true); assert.ok(current.wind.pointCount<=24 || current.wind.overviewPointCount<=24);
      assert.ok(current.wind.drawCalls<=2); assert.ok(current.wind.pointCount>0 || current.wind.overviewPointCount>0);
      report.results[`mobile-${width}x${height}-dpr${dpr}`] = { buttons, state:current.wind };
      await mobile.context.close();
    }
    for (const atlas of ['fail','delayed']) {
      const fixture = await fresh({ atlas });
      await toggle(fixture.page); await step(fixture.page,30); await render(fixture.page);
      if (atlas === 'delayed') {
        const pending = await state(fixture.page);
        const positionsBeforeLoad = await headPositions(fixture.page);
        await fixture.page.waitForFunction(() => window.__dbgState().wind.atlas.status === 'ready', { timeout: 15000 });
        await render(fixture.page);
        assert.deepEqual(await headPositions(fixture.page), positionsBeforeLoad);
        report.results.atlasPending = { state: pending.wind.atlas, points: pending.wind.pointCount };
      } else {
        await fixture.page.waitForFunction(() => window.__dbgState().wind.atlas.status === 'failed', { timeout: 15000 });
      }
      const current = await state(fixture.page);
      assert.ok(current.wind.pointCount>0); assert.ok(current.wind.drawCalls<=2); assert.equal(current.wind.error,null);
      report.results[`atlas-${atlas}`] = current.wind;
      await fixture.context.close();
    }
    const reduced = await fresh({ reducedMotion:'reduce' });
    await toggle(reduced.page); await step(reduced.page,30);
    assert.equal((await state(reduced.page)).wind.scanTime,0); assert.equal((await state(reduced.page)).wind.paused,true);
    await reduced.context.close(); report.results.reducedMotion=true;
    const capture = await fresh({ capture:true,width:640,height:400,reducedMotion:'reduce' });
    if(baselineBase){
      const baseline = await fresh({ capture:true,width:640,height:400,reducedMotion:'reduce',address:baselineBase });
      const comparisons=[];
      for(const view of ['home','moon','saturnClose','neptuneRings','prominence','heart','pair']){
        for(const p of [baseline.page,capture.page]) { await p.evaluate(view=>{window.__views[view]();window.__seek(12)},view);await p.waitForLoadState('networkidle'); }
        const old=await stableHash(baseline.page), candidate=await stableHash(capture.page);assert.equal(candidate,old,view);comparisons.push({view,hash:candidate});
      }
      report.results.offPixels=comparisons;await baseline.context.close();
    }
    await capture.page.evaluate(()=>{window.__windSet({enabled:true,paused:true});window.__overview();window.__windSeek(2);window.__seek(12)});
    await capture.page.waitForLoadState('networkidle');
    const first=await stableHash(capture.page);const a=await state(capture.page);
    await capture.page.evaluate(()=>{window.__windSeek(4);window.__windSeek(2);window.__seek(12)});
    const second=await stableHash(capture.page);assert.equal(first,second);assert.equal((await state(capture.page)).wind.scanTime,2);
    assert.ok(Array.isArray(a.wind.positions) && a.wind.positions.length > 0);report.results.fixedCapture={hash:first,wind:a.wind};await capture.context.close();
  }
  }
  assert.deepEqual(report.errors,[]);report.passed=true;
} catch(error){report.passed=false;report.failure=error.stack;process.exitCode=1;}
finally{await writeFile(output+'/report.json',JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify(report,null,2));
