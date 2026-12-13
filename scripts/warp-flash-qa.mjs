// KW25. Install playwright-core and pngjs outside the application, then run
// QA_URL=http://127.0.0.1:4173/ node scripts/warp-flash-qa.mjs
// Default: composited viewport (WebGL + HTML). Optional QA_WEBGL_SCALE=.25
// samples a smaller WebGL drawing buffer alone on slow software renderers.
// QA_TRANSIT_ONLY=1 selects 65–240 (one lead-in frame and 1.1–4.0s at 60Hz).
// QA_EFFECTS_ONLY=1 uses local source to isolate effects over #050505, 65–240.
// QA_CASES=rear,cockpit,rear-phone,cockpit-phone selects individual recordings.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const { PNG } = require(process.env.PNGJS_MODULE || 'pngjs');
const out = process.env.QA_OUTPUT_DIR || '/tmp/warp-flash';
const url = process.env.QA_URL || 'http://127.0.0.1:4173/';
const fps = 60;
const effectsOnly = process.env.QA_EFFECTS_ONLY === '1';
const transitOnly = effectsOnly || process.env.QA_TRANSIT_ONLY === '1';
const first = transitOnly ? 65 : 0;
const scale = Number(process.env.QA_WEBGL_SCALE || 0);
assert.ok(Number.isFinite(scale) && scale >= 0 && scale <= 2);

// Runs either in Node over screenshots or in the browser over the WebGL buffer.
function analyze({ width, height, dpr, block }) {
  const fps = 60;
  const linear = Float64Array.from({ length: 256 }, (_, i) => {
    const v = i / 255;
    return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  });

  // Sliding windows are measured in CSS pixels (341 × 256 at default zoom).
  // https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html
  function maxArea(mask, cols, rows, width, height) {
    let max = 0;
    const totals = new Int32Array(cols);
    for (let y = 0; y < rows; y++) {
      let sum = 0;
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        totals[x] += mask[i] - (y >= height ? mask[i - height * cols] : 0);
        sum += totals[x] - (x >= width ? totals[x - width] : 0);
        if (sum > max) max = sum;
      }
    }
    return max / (width * height);
  }

  const cols = Math.ceil(width / block), rows = Math.ceil(height / block);
  const area = mask => maxArea(mask, cols, rows, Math.round(341 * dpr / block), Math.round(256 * dpr / block));
  const cells = cols * rows;
  let initialized = false;
  const last = new Float64Array(cells), pending = new Int32Array(cells);
  const rise = new Uint8Array(cells), fall = new Uint8Array(cells), pair = new Uint8Array(cells);
  const peaks = { mean: 0, bright: 0, rise: 0, fall: 0, change: 0, opposite: 0 };
  const flashFrames = [];
  function frame(index, { data, width: w, height: h }) {
    if (w !== width || h !== height) throw Error('Unexpected screen dimensions');
    let sum = 0, bright = 0, count = 0;
    for (let y = 0; y < h; y += block) {
      for (let x = 0; x < w; x += block) {
        let value = 0;
        const endX = Math.min(x + block, w), endY = Math.min(y + block, h);
        for (let j = y; j < endY; j++) {
          for (let i = (j * w + x) * 4, end = (j * w + endX) * 4; i < end; i += 4) {
            value += .2126 * linear[data[i]] + .7152 * linear[data[i + 1]] + .0722 * linear[data[i + 2]];
          }
        }
        sum += value;
        const n = (endY - y) * (endX - x);
        value /= n;
        if (value > .5) bright += n;
        const delta = value - last[count];
        const direction = initialized && Math.min(value, last[count]) < .8 && Math.abs(delta) >= .1
          ? Math.sign(delta) : 0;
        rise[count] = +(direction > 0);
        fall[count] = +(direction < 0);
        // Each pair needs opposing transitions of the same cells, at most a second apart.
        const previous = pending[count];
        pair[count] = +(previous * direction < 0 && index - Math.abs(previous) <= fps);
        if (direction) pending[count] = pair[count] ? 0 : direction * index;
        last[count++] = value;
      }
    }
    initialized = true;
    const mean = sum / (w * h), opposite = area(pair);
    if (opposite >= .25) flashFrames.push(index);
    peaks.opposite = Math.max(opposite, peaks.opposite);
    if (index >= 66 && index <= 240) {
      peaks.mean = Math.max(mean, peaks.mean);
      peaks.rise = Math.max(area(rise), peaks.rise);
      peaks.fall = Math.max(area(fall), peaks.fall);
      peaks.bright = Math.max(bright / (w * h), peaks.bright);
    }
    return mean;
  }
  return { frame, peaks, flashFrames };
}

async function sampleCanvas(p, name, settings, frames, samples) {
  // Read synchronously before the drawing buffer is discarded by the compositor.
  const stats = await p.evaluateHandle(analyze, settings);
  let result;
  for (let start = first; start < frames; start += 6) {
    result = await p.evaluate(({ stats, start, end, samples }) => {
      const canvas = window.__renderer.domElement, gl = window.__renderer.getContext();
      const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
      const data = new Uint8Array(width * height * 4);
      const images = [];
      for (let i = start; i < end; i++) {
        window.qaFrame(window.qaStart + i * 1000 / 60);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
        const mean = stats.frame(i, { data, width, height });
        if (stats.previous !== undefined) stats.peaks.change = Math.max(Math.abs(stats.previous - mean), stats.peaks.change);
        stats.previous = mean;
        if (samples.includes(i)) images.push([i, canvas.toDataURL().split(',')[1]]);
      }
      const { cinematic, atEntry } = window.__dbgState().warp;
      return { peaks: stats.peaks, flashFrames: stats.flashFrames, cinematic, atEntry, images };
    }, { stats, start, end: Math.min(start + 6, frames), samples });
    for (const [i, data] of result.images) {
      await writeFile(join(out, name + '-' + i + '.png'), Buffer.from(data, 'base64'));
    }
    if (start + 5 < 240) assert.ok(result.cinematic.active && !result.cinematic.simple && !result.cinematic.lowStreaks);
    else assert.ok(result.atEntry);
    if ((start - first) % 30 === 0) console.log(name, start, result.peaks);
  }
  await stats.dispose();
  return result;
}

async function sampleScreen(p, session, name, settings, frames, samples) {
  const { frame, peaks, flashFrames } = analyze(settings);
  let previous = 0;
  for (let index = first; index < frames; index++) {
    const state = await p.evaluate(i => {
      if (i) window.qaFrame(window.qaStart + i * 1000 / 60);
      const { phase, elapsedMs, cinematic, atEntry } = window.__dbgState().warp;
      return { phase, elapsedMs, cinematic, atEntry };
    }, index);
    if (index < 240) {
      assert.equal(state.phase, 'transit');
      assert.ok(Math.abs(state.elapsedMs - index * 1000 / fps) < .001);
      assert.ok(state.cinematic.active && !state.cinematic.simple && !state.cinematic.lowStreaks);
    } else assert.ok(state.atEntry);
    const { data } = await session.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
    const image = Buffer.from(data, 'base64');
    const mean = frame(index, PNG.sync.read(image));
    if (index > first) peaks.change = Math.max(Math.abs(previous - mean), peaks.change);
    previous = mean;
    if (samples.includes(index) || flashFrames.at(-1) === index) {
      await writeFile(join(out, name + '-' + index + '.png'), image);
    }
    if (index % 60 === 0) console.log(name, index, peaks);
  }
  return { peaks, flashFrames };
}

// Isolate the production effects and camera curves so a failed brightness
// measurement can be narrowed to the rays/gates or the rest of the scene.
async function sampleEffects(browser, name, view, portrait) {
  const dpr = portrait ? 1 : .5;
  const width = portrait ? 390 : 640, height = portrait ? 844 : 360;
  const p = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.route('http://qa.local/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: `
      <script type="importmap">{"imports":{
        "three":"/node_modules/three/build/three.module.js",
        "three/":"/node_modules/three/",
        "three/addons/":"/node_modules/three/examples/jsm/"
      }}</script>` });
    if (!/^\/(src|node_modules\/three)\/[\w./-]+\.(m?js|json)$/.test(path)) return route.abort();
    return route.fulfill({ path: process.cwd() + path,
      contentType: path.endsWith('.json') ? 'application/json' : 'application/javascript' });
  });
  await p.goto('http://qa.local/');
  const stats = await p.evaluateHandle(analyze, { width, height, dpr, block: 2 });
  await p.evaluate(async ({ width, height, view, portrait }) => {
    const THREE = await import('three');
    const { createShipView } = await import('/src/ship-view.js');
    const { sampleWarp, warpGates } = await import('/src/warp-timeline.js');
    const { createWarpVisuals } = await import('/src/warp-visuals.js');
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050505);
    const eye = createShipView({ scene: new THREE.Scene(), enabled: false,
      camera: new THREE.PerspectiveCamera(50, width / height, .002, 3000) });
    eye.setMode(view, 0, true);
    const fx = createWarpVisuals();
    scene.add(fx.root);
    fx.root.scale.setScalar(.012);
    const options = { view, portrait, simple: false, startAU: 1.063, gates: warpGates(1.063),
      baseFov: 50, viewportWidth: width, viewportHeight: height, opacity: 1 };
    const gl = renderer.getContext();
    const data = new Uint8Array(width * height * 4), q = new THREE.Quaternion();
    window.qaEffect = (i, stats) => {
      const t = i / 60, s = sampleWarp(t, options);
      const camera = eye.warpCamera(q, s, 1);
      camera.layers.set(1);
      fx.update(t, s, options);
      renderer.render(scene, camera);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
      if (gl.isContextLost()) throw Error('Graphics context lost');
      const mean = stats.frame(i, { data, width, height });
      if (i > 65) stats.peaks.change = Math.max(stats.peaks.change, Math.abs(stats.previous - mean));
      stats.previous = mean;
      if ([90, 150, 210].includes(i)) return renderer.domElement.toDataURL().split(',')[1];
    };
  }, { width, height, view, portrait });
  let result;
  for (let i = 65; i <= 240; i += 8) {
    result = await p.evaluate(({ i, stats }) => {
      const shots = [];
      for (let j = i; j < Math.min(i + 8, 241); j++) {
        const image = window.qaEffect(j, stats);
        if (image) shots.push([j, image]);
      }
      return { peaks: stats.peaks, flashFrames: stats.flashFrames, shots };
    }, { i, stats });
    for (const [j, image] of result.shots) {
      await writeFile(join(out, name + '-' + j + '.png'), Buffer.from(image, 'base64'));
    }
  }
  await p.close();
  return { effectsOnly: true, width, height, dpr, view, firstFrame: 65, frames: 176, fps,
    errors, peaks: result.peaks, flashFrames: result.flashFrames,
    pass: !errors.length && !result.flashFrames.length && result.peaks.mean > 0 && result.peaks.mean <= .10 };
}

async function capture(browser, name, view, portrait) {
  const viewport = portrait ? { width: 390, height: 844 } : { width: 1280, height: 720 };
  const dpr = portrait ? 2 : 1;
  const p = await browser.newPage({ viewport, deviceScaleFactor: dpr,
    isMobile: portrait, hasTouch: portrait, reducedMotion: 'no-preference' });
  p.setDefaultTimeout(120000);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  const session = await p.context().newCDPSession(p);
  await p.addInitScript(() => {
    localStorage.setItem('movingSolarSystem.intro.v1', JSON.stringify({ seen: true }));
    localStorage.setItem('movingSolarSystem.audio.v1', JSON.stringify({ enabled: false, volume: 0 }));
    let renderer;
    Object.defineProperty(window, '__renderer', {
      configurable: true, get: () => renderer,
      set(value) {
        renderer = value;
        value.setAnimationLoop = callback => { window.qaFrame = callback; };
      },
    });
  });
  try {
    await p.goto(url, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.__intro?.state().ready, null, { timeout: 120000 });
    await p.locator('#introGo').click();
    await p.locator('#intro').waitFor({ state: 'detached' });
    await p.waitForLoadState('networkidle');
    await p.locator('#viewport').focus();
    await p.keyboard.press(String(view));
    const mode = await p.evaluate(() => {
      const time = performance.now();
      window.qaFrame(time);
      window.qaFrame(time + 50);
      return window.__dbgState().viewMode;
    });
    assert.equal(mode, view);
    await p.waitForLoadState('networkidle');
    if (scale) await p.evaluate(s => window.__renderer.setPixelRatio(s), scale);
    await p.evaluate(() => {
      for (const id of ['open', 'destination', 'start']) document.getElementById('kuiper-warp-' + id).click();
    });
    await p.evaluate(async () => {
      for (let attempt = 0; attempt < 40; attempt++) {
        const now = Math.ceil(performance.now());
        window.qaFrame(now);
        const state = window.__dbgState().warp;
        if (state.phase === 'transit') {
          window.qaStart = now;
          return;
        }
        if (state.phase !== 'preparing') throw Error('Warp not started: ' + state.phase);
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      throw Error('Warp preparation timeout');
    });
    const frames = transitOnly ? 241 : (portrait ? 481 : 445);
    const samples = [0, 66, 85, 90, 150, 210, 225, 240, 300, 375, frames - 1];
    const settings = scale ? await p.evaluate(() => {
      const gl = window.__renderer.getContext();
      return { width: gl.drawingBufferWidth, height: gl.drawingBufferHeight,
        block: 1, dpr: gl.drawingBufferWidth / innerWidth };
    }) : { width: viewport.width * dpr, height: viewport.height * dpr, block: 4, dpr };
    const result = scale ? await sampleCanvas(p, name, settings, frames, samples)
      : await sampleScreen(p, session, name, settings, frames, samples);
    const { peaks, flashFrames } = result;
    return { viewport, dpr, view, settings, frames: frames - first, firstFrame: first, fps, peaks, flashFrames, errors,
      pass: !errors.length && !flashFrames.length && peaks.mean > 0 && peaks.mean <= .10 };
  } finally { await p.close(); }
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--enable-webgl',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
await mkdir(out, { recursive: true });
try {
  const cases = [['rear', 2, false], ['cockpit', 1, false], ['rear-phone', 2, true], ['cockpit-phone', 1, true]];
  const report = { url: effectsOnly ? null : url, transitOnly, effectsOnly, browser: browser.version(), id: 'KW25', created: new Date().toISOString(),
    method: (effectsOnly ? 'Effects on #050505 only, no world, ship or HUD. 2×2 blocks.' : scale ? 'WebGL buffer only, HUD excluded. Single pixels.' : 'Composited viewport, 4×4 blocks.') +
      ' Fixed animation callback timestamps, sRGB relative luminance. Peaks for mean, rise, fall and bright over 1.1–4s. Opposing adjacent-frame transitions in a 341×256 CSS px window over sampled frames. General flash check only. No physical display or red-flash certification.',
    results: {} };
  for (const [name, view, portrait] of cases) {
    if (process.env.QA_CASES && !process.env.QA_CASES.split(',').includes(name)) continue;
    const result = await (effectsOnly ? sampleEffects : capture)(browser, name, view, portrait);
    report.results[name] = result;
    console.log(name, result);
    await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2));
    if (!result.pass) process.exitCode = 1;
  }
  assert.ok(Object.keys(report.results).length, 'No matching views');
} finally { await browser.close(); }
