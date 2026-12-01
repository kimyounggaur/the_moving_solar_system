// Compare scan draw cost on one frozen app scene and camera per view.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output = process.env.QA_OUTPUT_DIR || '/tmp/wind-performance-qa';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'],
});
const report = { date: new Date().toISOString(), browser: await browser.version(),
  viewport: { width: 960, height: 600, dpr: 1 }, results: {}, errors: [], limitations: [
    'Chromium with SwiftShader; this does not measure physical desktop or mobile GPU performance.',
    'The hidden condition retains the scan update work. Only visibility is changed immediately before the native draw call.',
    'CPU measures the complete app __render() call; completion adds gl.finish(). World, scan time, camera and quality are frozen within each view.',
    'The additional CPU p95 target is a comparison of blocks, with scheduler noise visible in individual measurements.',
  ] };
const context = await browser.newContext({ viewport: { width: 1100, height: 760 }, deviceScaleFactor: 1 });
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
const step = count => page.evaluate(count => {
  for (let frame = 0; frame < count; frame++) {
    window.qaTime += 1000 / 60;
    window.qaFrame(window.qaTime);
  }
}, count);

try {
  await page.goto(process.env.QA_URL || 'http://127.0.0.1:4783');
  await page.locator('#introGo.show').waitFor({ timeout: 90000 });
  await page.locator('#introGo').click();
  await page.waitForFunction(() => !document.querySelector('#intro'));
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => {
    window.qaNativeRender = window.__renderer.render;
    window.__renderer.render = () => {};
    window.qaTime = performance.now();
  });
  await page.setViewportSize({ width: 960, height: 600 });
  await page.evaluate(() => {
    window.__windSet({ enabled: true, paused: true });
    window.__seek(12);
    document.dispatchEvent(new Event('visibilitychange'));
    window.qaTime = performance.now();
  });
  await step(30);
  await page.evaluate(() => window.__windSeek(2));

  for (const view of ['flight', 'overview']) {
    if (view === 'overview') {
      await page.locator('#navOverview').click();
      await step(90);
    }
    await page.waitForLoadState('networkidle');
    report.results[view] = await page.evaluate(view => {
      const renderer = window.__renderer, gl = renderer.getContext();
      const group = window.__scene.getObjectByName('solar-wind-scan');
      const deferred = renderer.render;
      let shown = true, camera, scene;
      renderer.render = function (nextScene, nextCamera) {
        scene = nextScene; camera = nextCamera;
        group.visible = shown;
        return window.qaNativeRender.call(this, nextScene, nextCamera);
      };
      const percentile = (values, quantile) => {
        const sorted = [...values].sort((a, b) => a - b);
        return sorted[Math.floor(sorted.length * quantile)];
      };
      const initial = window.__dbgState();
      const blocks = [];
      for (shown of [false, true, true, false]) {
        const cpu = [], complete = [], calls = new Set();
        for (let frame = 0; frame < 130; frame++) {
          const started = performance.now();
          window.__render();
          const submitted = performance.now();
          gl.finish();
          const completed = performance.now();
          if (frame >= 10) {
            cpu.push(submitted - started);
            complete.push(completed - started);
            calls.add(renderer.info.render.calls);
          }
        }
        blocks.push({ shown, samples: cpu.length, warmup: 10,
          calls: [...calls], cpuMedian: percentile(cpu, .5), cpuP95: percentile(cpu, .95),
          completionMedian: percentile(complete, .5), completionP95: percentile(complete, .95) });
      }
      shown = true;
      window.__render();
      const final = window.__dbgState();
      const renderState = { cameraWorld: camera.matrixWorld.toArray(),
        cameraProjection: camera.projectionMatrix.toArray(), sceneId: scene.id };
      renderer.render = deferred;
      return { view, blocks, initial: { mode: initial.viewMode, simOrbit: initial.simOrbit,
        scanTime: initial.wind.scanTime, position: initial.viewPosition,
        quaternion: initial.viewQuaternion, wind: initial.wind },
      final: { mode: final.viewMode, simOrbit: final.simOrbit, scanTime: final.wind.scanTime,
        position: final.viewPosition, quaternion: final.viewQuaternion }, renderState,
      pairComparisons: [
        { additionalCalls: blocks[1].calls[0] - blocks[0].calls[0],
          additionalCpuP95: blocks[1].cpuP95 - blocks[0].cpuP95,
          additionalCompletionP95: blocks[1].completionP95 - blocks[0].completionP95 },
        { additionalCalls: blocks[2].calls[0] - blocks[3].calls[0],
          additionalCpuP95: blocks[2].cpuP95 - blocks[3].cpuP95,
          additionalCompletionP95: blocks[2].completionP95 - blocks[3].completionP95 },
      ] };
    }, view);
    const measured = report.results[view];
    assert.equal(measured.initial.wind.drawCalls, 2, `${view}: both scan layers must be visible in the measurement fixture`);
    for (const key of ['simOrbit', 'scanTime', 'position', 'quaternion']) {
      assert.deepEqual(measured.initial[key], measured.final[key], `${view}: ${key} changed`);
    }
    for (const block of measured.blocks) assert.equal(block.calls.length, 1);
    for (const pair of measured.pairComparisons) {
      assert.equal(pair.additionalCalls, 2, `${view}: expected two overlay draw calls`);
    }
    measured.cpuP95TargetMet = measured.pairComparisons.every(pair => pair.additionalCpuP95 <= 2);
  }
  assert.deepEqual(report.errors, []);
  report.passed = true;
} catch (error) {
  report.passed = false;
  report.failure = { message: error.message, stack: error.stack };
  process.exitCode = 1;
} finally {
  await writeFile(output + '/report.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
}
