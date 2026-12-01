// Frozen-world comparison of the complete update and render submission path.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const candidateUrl = process.env.QA_URL || 'http://127.0.0.1:4816';
const baselineUrl = process.env.QA_BASELINE_URL || 'http://127.0.0.1:4815';
const output = process.env.QA_OUTPUT_DIR || '/tmp/wind-flow-performance';
const selectedProfile = process.env.QA_PROFILE;
const sections = new Set((process.env.QA_SECTIONS || 'global,local').split(','));
const completionRequested = process.env.QA_COMPLETION === '1';
assert.ok([...sections].every(value => ['global', 'local'].includes(value)), 'Unsupported QA_SECTIONS');
assert.ok([undefined, 'desktop', 'mobile'].includes(selectedProfile), 'Unsupported QA_PROFILE');
const blockDeadline = 60000;
const profiles = [
  { name: 'desktop', width: 960, height: 600, dpr: 1, mobile: false, quality: 'high' },
  { name: 'mobile', width: 390, height: 844, dpr: 1, mobile: true, quality: 'standard' },
];
await mkdir(output, { recursive: true });
const report = {
  date: new Date().toISOString(), candidateUrl, baselineUrl, sections: [...sections], results: {}, errors: [],
  completedBlocks: 0, measuredInvariantsPassed: true, runnerCompleted: false,
  limitations: [
    'Chromium SwiftShader; physical desktop/mobile GPUs and Safari were not measured.',
    'CPU measures the complete app __render() call, including geometry updates and render submission.',
    'GPU completion is optional with QA_COMPLETION=1 on desktop. Mobile is CPU-only.',
    'World 12 seconds, scan 2 seconds, quality and full active camera matrices are frozen.',
    'Each block has 30 warmup and120 measured frames. A macrotask yield lies outside each timed sample.',
    'Blocks have a60-second deadline and each completed block is checkpointed before invariant checks.',
    'Magnetosphere comparison uses the candidate Earth observation camera for both OFF/ON. Nonlocal scene visibility is normalized immediately before native rendering in both conditions; its baseline is the local effect disabled.',
  ],
};
const checkpoint = () => writeFile(output + '/checkpoint.json', JSON.stringify(report, null, 2));
async function bounded(task, label, milliseconds = blockDeadline) {
  let timer;
  try {
    return await Promise.race([task, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} exceeded ${milliseconds / 1000}s`)), milliseconds);
    })]);
  } finally { clearTimeout(timer); }
}
async function step(page, count = 1) {
  return page.evaluate(count => {
    for (let index = 0; index < count; index++) {
      window.qaTime = Math.max(window.qaTime, performance.now()) + 1000 / 60;
      window.qaFrame(window.qaTime);
    }
    return window.__dbgState();
  }, count);
}
async function pauseWorld(page) {
  if (!(await page.locator('#pp').innerText()).includes('일시정지')) return;
  if (!(await page.locator('#pp').isVisible())) await page.locator('#flight-tools-toggle').click();
  await page.locator('#pp').click();
  const tools = page.locator('#flight-tools-toggle');
  if (await tools.isVisible() && await tools.getAttribute('aria-expanded') === 'true') await tools.click();
}
async function fresh(browser, address, profile) {
  const context = await browser.newContext({
    viewport: { width: 1100, height: 760 }, deviceScaleFactor: profile.dpr,
    hasTouch: profile.mobile, isMobile: profile.mobile,
  });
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
  await pauseWorld(page);
  await page.setViewportSize({ width: profile.width, height: profile.height });
  await page.locator('#navSettings').click();
  await page.locator('#qSel').selectOption(profile.quality);
  await page.locator('#close-panel').click();
  await page.evaluate(() => {
    window.__windSet({ enabled: true, paused: true });
    window.__seek(12);
  });
  await step(page, 40);
  await page.evaluate(() => window.__windSeek(2));
  await page.waitForFunction(() => window.__dbgState().wind.atlas?.status === 'ready');
  await page.waitForLoadState('networkidle');
  return { context, page };
}
async function cameraSnapshot(page, isolateScene = false) {
  return page.evaluate(isolateScene => {
    window.__render();
    const camera = window.qaActiveCamera;
    const sceneVisibility = [];
    if (isolateScene) window.__scene.traverse(object => {
      for (let parent = object; parent; parent = parent.parent) {
        if (parent.name === 'earth-magnetosphere') return;
      }
      sceneVisibility.push({ uuid: object.uuid, visible: object.visible });
    });
    return {
      sceneVisibility, position: camera.position.toArray(), quaternion: camera.quaternion.toArray(),
      projection: camera.projectionMatrix.toArray(), target: window.__controls.target.toArray(),
      fov: camera.fov, near: camera.near, far: camera.far, aspect: camera.aspect,
    };
  }, isolateScene);
}
async function measure(page, reference, completion) {
  await page.bringToFront();
  return page.evaluate(async ({ reference, completion }) => {
    const renderer = window.__renderer, gl = renderer.getContext();
    window.__render();
    const camera = window.qaActiveCamera;
    camera.position.fromArray(reference.position);
    camera.quaternion.fromArray(reference.quaternion);
    camera.projectionMatrix.fromArray(reference.projection);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.fov = reference.fov;
    camera.near = reference.near;
    camera.far = reference.far;
    camera.aspect = reference.aspect;
    window.__controls.target.fromArray(reference.target);
    camera.updateMatrixWorld();
    const deferred = renderer.render;
    const byId = new Map();
    window.__scene.traverse(object => byId.set(object.uuid, object));
    const visibility = (reference.sceneVisibility || []).map(item => ({
      object: byId.get(item.uuid), visible: item.visible, before: item.visible,
    })).filter(item => item.object);
    renderer.render = visibility.length ? function (scene, camera) {
      for (const item of visibility) {
        item.before = item.object.visible;
        item.object.visible = item.visible;
      }
      try { return window.qaNativeRender.call(this, scene, camera); }
      finally { for (const item of visibility) item.object.visible = item.before; }
    } : window.qaNativeRender;
    const compact = () => {
      const value = window.__dbgState();
      return {
        quality: value.quality, mode: value.viewMode, orbit: value.simOrbit,
        scan: value.wind.scanTime, localTime: value.magnetosphere?.localTime ?? null,
        position: value.viewPosition, quaternion: value.viewQuaternion,
        wind: value.wind, magnetosphere: value.magnetosphere ?? null,
      };
    };
    const initial = compact(), cpu = [], completed = [], calls = new Set();
    try {
      for (let index = 0; index < 150; index++) {
        const start = performance.now();
        window.__render();
        const submitted = performance.now();
        if (completion) gl.finish();
        const finished = performance.now();
        if (index >= 30) {
          cpu.push(submitted - start);
          if (completion) completed.push(finished - start);
          calls.add(renderer.info.render.calls);
        }
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      const percentile = (values, p) => {
        values.sort((a, b) => a - b);
        return values.length ? values[Math.floor(values.length * p)] : null;
      };
      return {
        samples: cpu.length, warmup: 30, calls: [...calls],
        cpuMedian: percentile(cpu, .5), cpuP95: percentile(cpu, .95),
        completionMedian: percentile(completed, .5), completionP95: percentile(completed, .95),
        isolation: { normalizedNonlocalObjects: visibility.length },
        initial, final: compact(), projection: camera.projectionMatrix.toArray(),
        glError: gl.getError(), contextLost: gl.isContextLost(),
      };
    } finally { renderer.render = deferred; }
  }, { reference, completion });
}
function verify(block, reference, profile, { local = false, enabled = false } = {}) {
  for (const key of ['quality', 'mode', 'orbit', 'scan', 'localTime', 'position', 'quaternion']) {
    assert.deepEqual(block.initial[key], block.final[key], `${key} changed during frozen block`);
  }
  assert.equal(block.initial.quality, profile.quality);
  assert.equal(block.initial.orbit, 12);
  assert.equal(block.initial.scan, 2);
  assert.deepEqual(block.projection, reference.projection);
  assert.equal(block.samples, 120);
  assert.equal(block.calls.length, 1);
  assert.equal(block.glError, 0);
  assert.equal(block.contextLost, false);
  assert.ok(block.initial.wind.drawCalls <= (local ? 0 : enabled ? 2 : 0));
  if (local) {
    assert.equal(block.initial.magnetosphere.active, enabled);
    assert.ok(block.initial.magnetosphere.drawCalls <= (enabled ? 2 : 0));
  }
}
function compare(blocks, indexes = [[0, 1], [3, 2]]) {
  return indexes.map(([baseline, candidate]) => ({
    cpuP95Delta: blocks[candidate].cpuP95 - blocks[baseline].cpuP95,
    completionP95Delta: blocks[candidate].completionP95 === null || blocks[baseline].completionP95 === null
      ? null : blocks[candidate].completionP95 - blocks[baseline].completionP95,
    callsDelta: blocks[candidate].calls[0] - blocks[baseline].calls[0],
  }));
}
for (const profile of profiles) {
  if (selectedProfile && profile.name !== selectedProfile) continue;
  let browser;
  const result = report.results[profile.name] = { profile, views: {} };
  const completion = completionRequested && profile.name === 'desktop';
  result.completionMeasured = completion;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog',
        '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2',
        '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'],
    });
    report.browser = await browser.version();
    console.log(`Preparing ${profile.name}`);
    const old = sections.has('global')
      ? await bounded(fresh(browser, baselineUrl, profile), `${profile.name} baseline entry`, 120000) : null;
    const current = await bounded(fresh(browser, candidateUrl, profile), `${profile.name} candidate entry`, 120000);
    for (const view of sections.has('global') ? ['flight', 'overview'] : []) {
      if (view === 'overview') for (const entry of [old, current]) {
        await entry.page.locator('#navOverview').click();
        await step(entry.page, 70);
      }
      const reference = await cameraSnapshot(old.page);
      const phases = result.views[view] = { reference, off: {}, on: {} };
      for (const enabled of [false, true]) {
        for (const entry of [old, current]) {
          await entry.page.evaluate(enabled => window.__windSet({ enabled, paused: true }), enabled);
          await step(entry.page, 30);
          await entry.page.evaluate(() => window.__windSeek(2));
        }
        const phase = phases[enabled ? 'on' : 'off'];
        phase.blocks = [];
        for (const [version, entry] of [['baseline', old], ['candidate', current], ['candidate', current], ['baseline', old]]) {
          const label = `${profile.name}/${view}/${enabled ? 'on' : 'off'}/${version}`;
          console.log(label);
          const block = await bounded(measure(entry.page, reference, completion), label);
          block.version = version;
          phase.blocks.push(block);
          report.completedBlocks++;
          await checkpoint();
          verify(block, reference, profile, { enabled });
        }
        phase.comparisons = compare(phase.blocks);
        phase.cpuP95TargetMet = phase.comparisons.every(value => value.cpuP95Delta <= 2);
        phase.targetApplies = enabled;
      }
    }
    if (sections.has('local')) {
      // Establish a free Earth camera before local entry so OFF and ON share its type.
      await current.page.evaluate(() => {
        window.__windSet({ enabled: false, paused: true });
        window.__select('earth', 'default');
      });
      await step(current.page, 70);
      await current.page.waitForLoadState('networkidle');
      await current.page.evaluate(() => window.__magnetosphereSet({ active: true, paused: true }));
      await step(current.page, 2);
      await current.page.evaluate(() => window.__magnetosphereSeek(2));
      const reference = await cameraSnapshot(current.page, true);
      const local = result.magnetosphere = { reference, blocks: [] };
      for (const enabled of [false, true, true, false]) {
        await current.page.evaluate(enabled => {
          window.__magnetosphereSet({ active: enabled, paused: true });
          window.__magnetosphereSeek(2);
        }, enabled);
        const label = `${profile.name}/magnetosphere/${enabled ? 'on' : 'off'}`;
        console.log(label);
        const block = await bounded(measure(current.page, reference, completion), label);
        block.enabled = enabled;
        local.blocks.push(block);
        report.completedBlocks++;
        await checkpoint();
        verify(block, reference, profile, { local: true, enabled });
      }
      local.comparisons = compare(local.blocks);
      local.cpuP95TargetMet = local.comparisons.every(value => value.cpuP95Delta <= 2);
      for (const value of local.comparisons) assert.ok(value.callsDelta >= 0 && value.callsDelta <= 2);
    }
    result.passed = true;
  } catch (error) {
    result.passed = false;
    result.failure = { message: error.message, stack: error.stack };
    if (error.code === 'ERR_ASSERTION') report.measuredInvariantsPassed = false;
  } finally {
    await checkpoint();
    if (browser) {
      try { await bounded(browser.close(), `${profile.name} browser shutdown`, 5000); }
      catch (error) { result.shutdownFailure = error.message; }
    }
    await checkpoint();
  }
}
report.runnerCompleted = Object.values(report.results).every(value => value.passed && !value.shutdownFailure);
report.passed = report.runnerCompleted && report.errors.length === 0;
report.onCpuP95TargetMet = Object.values(report.results).every(profile =>
  Object.values(profile.views).every(view => view.on.cpuP95TargetMet) &&
  (!sections.has('local') || profile.magnetosphere?.cpuP95TargetMet));
await writeFile(output + '/report.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify({ passed: report.passed, completedBlocks: report.completedBlocks,
  onCpuP95TargetMet: report.onCpuP95TargetMet, errors: report.errors }));
if (!report.passed) process.exitCode = 1;
