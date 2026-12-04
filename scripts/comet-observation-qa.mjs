// Browser QA for comet nucleus, two tails and independent observation time.
// Example: QA_URL=http://127.0.0.1:4188 QA_BASELINE_URL=http://127.0.0.1:4187
//   PLAYWRIGHT_MODULE=/path/to/playwright CHROMIUM_EXECUTABLE=/path/to/chromium
//   node scripts/enceladus-observation-qa.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const url = process.env.QA_URL || "http://127.0.0.1:4188";
const baseline = process.env.QA_BASELINE_URL;
const output = process.env.QA_OUTPUT_DIR || "/tmp/comet-qa";
const sections = (
  process.env.QA_SECTIONS || "desktop,mobile,lifecycle,regression"
).split(",");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || "/tmp/chromium",
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu-watchdog",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--num-raster-threads=2",
  ],
});
await mkdir(output, { recursive: true });

const ui = {
  body: '#planet-list [data-id="comet"]',
  panel: "#comet-observation",
  pause: "#comet-pause",
  exit: "#comet-exit",
  time: "#comet-time",
  wind: "#comet-wind",
  preset: (key) => `[data-comet-preset="${key}"]`,
  moon: '#planet-list [data-id="enceladus"]',
  group: '[aria-controls="moons-saturn"]',
};
const report = {
  date: new Date().toISOString(),
  url,
  baseline,
  browser: await browser.version(),
  results: {},
  failures: {},
  errors: [],
  limitations: [
    "SwiftShader WebGL in headless Chromium; mobile viewport, DPR and touch are emulated.",
    "The browser supplies trusted interactions. A controlled callback clock drives the existing animation loop.",
    "Orbit positions and hidden-tab state are fixtures. Graphics loss uses WEBGL_lose_context.",
    "No physical GPU completion time, Safari, or physical touch device benchmark.",
  ],
};
const state = (page) => page.evaluate(() => window.__dbgState());
const sectionState = async (page) => (await state(page)).comet?.observation;
function near(actual, target, tolerance = 0.001) {
  assert.ok(
    Math.abs(actual - target) <= tolerance,
    `${actual} not within ${tolerance} of ${target}`,
  );
}
async function fresh(options = {}) {
  const {
    width = 1100,
    height = 740,
    dpr = 1,
    mobile = false,
    reduced = false,
    address = url,
    prepare,
    contextErrors = report.errors,
  } = options;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    hasTouch: mobile,
    isMobile: mobile,
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  page.on("pageerror", (e) =>
    contextErrors.push({ type: "pageerror", message: e.message }),
  );
  page.on("console", (m) => {
    if (m.type() === "error")
      contextErrors.push({ type: "console", message: m.text() });
  });
  await page.addInitScript(() => {
    let renderer;
    Object.defineProperty(window, "__renderer", {
      configurable: true,
      get: () => renderer,
      set(value) {
        renderer = value;
        value.setAnimationLoop = (callback) => {
          if (callback) window.qaFrame = callback;
        };
      },
    });
  });
  if (prepare) await prepare(page);
  try {
    await page.goto(address.replace(/\/$/, "") + "/", {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await page.locator("#introGo.show").waitFor({ timeout: 60000 });
    await tap(page, "#introGo");
    await page.waitForFunction(
      () =>
        !document.querySelector("#intro") &&
        typeof window.qaFrame === "function",
      undefined,
      { timeout: 15000 },
    );
    await page.evaluate(() => {
      window.qaTime = performance.now();
      window.qaNativeRender = window.__renderer.render;
      window.__renderer.render = (_scene, camera) => {
        window.qaCamera = camera;
      };
    });
    await page.waitForLoadState("networkidle", { timeout: 30000 });
    return { page, context };
  } catch (error) {
    await context.close();
    throw error;
  }
}
async function tap(page, selector) {
  const locator = page.locator(selector);
  const mobile = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const press = loc => mobile ? loc.tap({ timeout: 60000 }) : loc.click({ timeout: 60000 });
  if (!(await locator.isVisible())) {
    // Native navigation now uses visible disclosures. Open them as a user would.
    if (['#flight-tools-toggle','#navSettings'].includes(selector)) await press(page.locator('#native-menu summary'));
    else if (selector.startsWith('#planet-list') || selector === ui.group) {
      if (!(await page.locator('#selector').isVisible()) || await page.locator('#navBodies').getAttribute('aria-expanded') === 'false') await press(page.locator('#navBodies'));
      if (!(await locator.isVisible()) && selector.startsWith('#planet-list')) {
        const parent = await locator.evaluate(element => element.closest('[id^="moons-"]')?.id);
        if (parent) await press(page.locator('[aria-controls="' + parent + '"]'));
      }
    }
  }
  await press(locator);
}
async function key(page, keyName) {
  await page.locator("#viewport").focus();
  await page.keyboard.press(keyName);
}
async function step(page, count = 1) {
  return page.evaluate((count) => {
    for (let i = 0; i < count; i++) {
      window.qaTime += 1000 / 60;
      window.qaFrame(window.qaTime);
    }
    return window.__dbgState();
  }, count);
}
async function resetClock(page) {
  await page.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange"));
    window.qaTime = performance.now();
  });
}
async function render(page, screenshot) {
  const stats = await page.evaluate(() => {
    const renderer = window.__renderer,
      saved = renderer.render;
    renderer.render = window.qaNativeRender;
    try {
      const camera = window.qaCamera;
      if (!camera)
        throw new Error("No active camera produced by the app animation loop");
      camera.updateMatrixWorld();
      renderer.render(window.__scene, camera);
      const gl = renderer.getContext();
      return {
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        memory: { ...renderer.info.memory },
        programs: renderer.info.programs?.length,
        pixelRatio: renderer.getPixelRatio(),
        glError: gl.getError(),
        lost: gl.isContextLost(),
      };
    } finally {
      renderer.render = saved;
    }
  });
  assert.equal(stats.glError, 0);
  assert.equal(stats.lost, false);
  if (screenshot)
    await page.screenshot({
      path: `${output}/${screenshot}.png`,
      animations: "disabled",
      timeout: 25000,
    });
  return stats;
}
async function pauseWorld(page) {
  const control = page.locator("#pp");
  if ((await control.getAttribute("aria-pressed")) === "false") return;
  if (!(await control.isVisible())) await tap(page, "#flight-tools-toggle");
  await tap(page, "#pp");
  if (
    (await page
      .locator("#flight-tools-toggle")
      .getAttribute("aria-expanded")) === "true"
  ) {
    await tap(page, "#native-time-close");
  }
  assert.equal(await control.getAttribute("aria-pressed"), "false");
}
async function seek(page, time) {
  await page.evaluate((t) => window.__seek(t), time);
  await step(page, 2);
}
async function chooseMoon(page) {
  if (!(await page.locator(ui.moon).isVisible())) await tap(page, ui.group);
  await tap(page, ui.moon);
  await step(page, 2);
  await page.waitForFunction(
    () => document.querySelector("#body-name")?.textContent === "엔셀라두스",
    undefined,
    { timeout: 3000 },
  );
}
async function openDetails(page) {
  if ((await page.locator("#native-activities").getAttribute("aria-expanded")) !== "true")
    await tap(page, "#native-activities");
  await page.locator("#panel.open").waitFor({ timeout: 5000 });
}
async function highlight(page, preset) {
  await openDetails(page);
  await tap(page, `[data-hl="${preset}"]`);
  await resetClock(page);
  await step(page, 70);
}
async function chooseComet(page) {
  await tap(page, ui.body);
  await step(page, 1);
  await page.waitForFunction(
    () => document.querySelector("#body-name")?.textContent === "혜성",
    undefined,
    { timeout: 4000 },
  );
}
async function enter(page) {
  await highlight(page, "comet-tails");
  assert.equal((await sectionState(page)).active, true);
}
async function preset(page, keyName) {
  await within(page, ui.preset(keyName), 2);
}
async function end(page) {
  await tap(page, ui.exit);
  await step(page, 1);
  assert.equal((await sectionState(page)).active, false);
}

async function within(page, selector, count = 55) {
  await tap(page, selector);
  await resetClock(page);
  await step(page, count);
}
async function assertLayout(page) {
  const boxes = await page
    .locator(`${ui.panel} button:visible`)
    .evaluateAll((elements) =>
      elements.map((el) => {
        const rect = el.getBoundingClientRect();
        const hit = document.elementFromPoint(
          rect.x + rect.width / 2,
          rect.y + rect.height / 2,
        );
        return {
          label: el.textContent.trim(),
          x: rect.x,
          y: rect.y,
          w: rect.width,
          h: rect.height,
          visible: el === hit || el.contains(hit),
          window: [innerWidth, innerHeight],
        };
      }),
    );
  assert.ok(boxes.length >= 2, "The active observation has controls");
  for (const b of boxes) {
    assert.ok(
      b.w >= 43.9 && b.h >= 43.9,
      `Touchable area: ${JSON.stringify(b)}`,
    );
    assert.ok(
      b.x >= -0.1 &&
        b.x + b.w <= b.window[0] + 0.1 &&
        b.y >= -0.1 &&
        b.y + b.h <= b.window[1] + 0.1,
      `Viewport: ${JSON.stringify(b)}`,
    );
    assert.ok(b.visible, `Unreachable: ${JSON.stringify(b)}`);
  }
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  return boxes.map(({ label, w, h }) => ({ label, w, h }));
}
function assertReturn(before, after) {
  assert.equal(after.targetId, before.targetId, "Flight target returns");
  assert.equal(after.viewMode, before.viewMode, "View mode returns");
  assert.deepEqual(
    after.shipPosition,
    before.shipPosition,
    "Observation does not move the ship",
  );
  assert.equal(after.wind.enabled, before.wind.enabled, "Wind toggle returns");
  assert.equal(after.wind.paused, before.wind.paused, "Wind pause returns");
}

async function existingScenes(address, prefix) {
  const { page, context } = await fresh({ address });
  const captures = {};
  try {
    await pauseWorld(page);
    await seek(page, 12);
    captures.cockpit = {
      ...(await render(page, prefix + "-cockpit")),
      mode: (await state(page)).viewMode,
    };
    for (const mode of ["2", "3", "4", "1"]) {
      await key(page, mode);
      await step(page, 55);
      assert.equal((await state(page)).viewMode, Number(mode));
    }
    await tap(page, '#planet-list [data-id="saturn"]');
    await step(page, 3);
    await highlight(page, "saturn-ring-close");
    await page.waitForLoadState("networkidle");
    const saturn = await state(page);
    assert.equal(saturn.viewMode, 4);
    assert.equal(saturn.focused, "saturn");
    assert.ok(
      saturn.saturnDetail.cameraLocal,
      "Saturn close view still owns camera",
    );
    captures.saturnClose = {
      ...(await render(page, prefix + "-saturn-close")),
      cameraLocal: saturn.saturnDetail.cameraLocal,
    };
    if (await page.locator("#close-panel").isVisible())
      await tap(page, "#close-panel");
    if (!(await page.locator('#planet-list [data-id="titan"]').isVisible()))
      await tap(page, ui.group);
    await tap(page, '#planet-list [data-id="titan"]');
    await step(page, 55);
    assert.equal((await state(page)).targetId, "titan");
    captures.titan = await render(page, prefix + "-titan");
    await chooseMoon(page);
    await highlight(page, "enceladus-plume");
    captures.enceladus = await render(page, prefix + "-enceladus");
    await within(page, "#enceladus-exit", 1);
    if (await page.locator("#close-panel").isVisible())
      await tap(page, "#close-panel");
    await key(page, "1");
    await step(page, 5);
    await tap(page, '#planet-list [data-id="earth"]');
    await step(page, 5);
    await openDetails(page);
    await tap(page, "#earth-magnetosphere-open");
    await step(page, 55);
    assert.equal((await state(page)).magnetosphere.active, true);
    captures.earth = await render(page, prefix + "-earth");
    await key(page, "1");
    await step(page, 10);
    assert.equal((await state(page)).magnetosphere.active, false);
    if (!(await page.locator("#wind-toggle").isVisible()))
      await tap(page, "#flight-tools-toggle");
    await tap(page, "#wind-toggle");
    await step(page, 55);
    const wind = await state(page);
    assert.equal(wind.wind.enabled, true);
    assert.ok(wind.wind.pointCount > 0);
    captures.wind = {
      ...(await render(page, prefix + "-wind")),
      drawCalls: wind.wind.drawCalls,
      pointCount: wind.wind.pointCount,
    };
    return captures;
  } finally {
    await context.close();
  }
}
async function baselineCapture() {
  assert.ok(baseline, "Set QA_BASELINE_URL to the unmodified app");
  report.results.baseline = await existingScenes(baseline, "baseline");
}
async function regression() {
  report.results.regression = await existingScenes(url, "candidate-legacy");
  if (!baseline) return;
  const old = await existingScenes(baseline, "baseline");
  const current = report.results.regression;
  assert.deepEqual(
    current.saturnClose.cameraLocal.map((x) => x.toFixed(5)),
    old.saturnClose.cameraLocal.map((x) => x.toFixed(5)),
  );
  assert.equal(current.wind.drawCalls, old.wind.drawCalls);
  report.results.baseline = old;
}

function obsTime(value) {
  return value.localOrbitTime ?? value.time;
}
async function desktop() {
  const { page, context } = await fresh({ width: 1440, height: 900 });
  try {
    await pauseWorld(page);
    await seek(page, 12);
    await chooseComet(page);
    assert.equal(await page.locator(ui.body).count(), 1);
    assert.equal((await state(page)).targetId, "comet");
    await highlight(page, "comet-nucleus");
    const nucleus = await render(page, "nucleus-close");
    assert.equal((await state(page)).focused, "comet");
    if (await page.locator("#close-panel").isVisible())
      await tap(page, "#close-panel");
    await key(page, "1");
    await step(page, 1);
    await tap(page, "#wind-toggle");
    await step(page, 30);
    await openDetails(page);
    const before = await state(page);
    await enter(page);
    const layout = await assertLayout(page);
    const normalBefore = (await state(page)).comet.normal;
    const trials = [];
    for (const [name, angle, active] of [
      ["far", 90, false],
      ["inbound", 128.6598082540901, true],
      ["perihelion", 90, true],
      ["outbound", 57.373, true],
    ]) {
      await preset(page, name);
      const current = await sectionState(page);
      near(current.directionAngleDeg, angle, 0.1);
      if (!active) near(current.activity, 0, 1e-8);
      else assert.ok(current.activity > 0.5);
      assert.equal(
        (await state(page)).simOrbit,
        before.simOrbit,
        "Local preset must preserve normal world time",
      );
      assert.deepEqual(
        (await state(page)).comet.normal.center,
        normalBefore.center,
      );
      const stats = await render(page, "desktop-" + name);
      trials.push({ preset: name, ...current, stats });
    }
    await tap(page, ui.pause);
    await resetClock(page);
    const start = await sectionState(page);
    await step(page, 60);
    const resumed = await sectionState(page);
    near(obsTime(resumed) - obsTime(start), 1, 0.002);
    await tap(page, ui.pause);
    const held = await sectionState(page);
    await step(page, 60);
    near(obsTime(await sectionState(page)), obsTime(held), 1e-8);
    // Native range input keyboard seeks to the period boundary, then a preset restores the passage.
    await page.locator(ui.time).focus();
    await page.keyboard.press("Home");
    await step(page, 2);
    near(obsTime(await sectionState(page)), 0, 0.1);
    await page.keyboard.press("End");
    await step(page, 2);
    near(obsTime(await sectionState(page)), 180, 0.1);
    await preset(page, "outbound");
    const windStart = await sectionState(page);
    await tap(page, ui.wind);
    await step(page, 2);
    assert.notEqual((await sectionState(page)).showWind, windStart.showWind);
    await render(page, "desktop-outbound-wind");
    await end(page);
    assertReturn(before, await state(page));
    if (await page.locator("#close-panel").isVisible())
      await tap(page, "#close-panel");
    await enter(page);
    await key(page, "2");
    await step(page, 55);
    assert.equal((await sectionState(page)).active, false);
    assert.equal((await state(page)).viewMode, 2);
    await enter(page);
    await tap(page, '#planet-list [data-id="earth"]');
    await step(page, 1);
    assert.equal((await sectionState(page)).active, false);
    assert.equal((await state(page)).currentId, "earth");
    report.results.desktop = {
      nucleus,
      layout,
      presets: trials,
      localPause: true,
      worldPreserved: true,
      returnsPreserved: true,
      directViewAndBodySelection: true,
    };
  } finally {
    await context.close();
  }
}
async function mobile() {
  const trials = [];
  for (const [width, height, dpr, reduced] of [
    [320, 568, 1, false],
    [390, 844, 2, false],
    [390, 844, 3, true],
    [844, 390, 2, false],
  ]) {
    const { page, context } = await fresh({
      width,
      height,
      dpr,
      mobile: true,
      reduced,
    });
    try {
      await pauseWorld(page);
      await seek(page, 12);
      await chooseComet(page);
      await enter(page);
      const initial = await sectionState(page);
      assert.equal(initial.paused, true, "Preset initially pauses");
      const layouts = [];
      for (const name of ["far", "inbound", "perihelion", "outbound"]) {
        await preset(page, name);
        layouts.push({ preset: name, buttons: await assertLayout(page) });
        await render(page, `mobile-${width}-${height}-${dpr}-${name}`);
      }
      await tap(page, ui.pause);
      await resetClock(page);
      const t = obsTime(await sectionState(page));
      await step(page, 60);
      near(obsTime(await sectionState(page)) - t, 1, 0.002);
      if (width === 390 && dpr === 2) {
        await page.setViewportSize({ width: 844, height: 390 });
        await step(page, 2);
        await assertLayout(page);
        await render(page, "mobile-resized");
      }
      await end(page);
      trials.push({ viewport: [width, height], dpr, reduced, layouts });
    } finally {
      await context.close();
    }
  }
  report.results.mobile = trials;
}
async function lifecycle() {
  const { page, context } = await fresh();
  try {
    await pauseWorld(page);
    await seek(page, 12);
    await chooseComet(page);
    async function cycle() {
      await enter(page);
      await preset(page, "outbound");
      await render(page);
      await end(page);
      return render(page);
    }
    for (let i = 0; i < 3; i++) await cycle();
    const memoryBefore = await render(page);
    for (let i = 0; i < 20; i++) await cycle();
    const memoryAfter = await render(page);
    assert.deepEqual(memoryAfter.memory, memoryBefore.memory);
    assert.equal(memoryAfter.programs, memoryBefore.programs);
    await enter(page);
    await preset(page, "outbound");
    await tap(page, ui.pause);
    await resetClock(page);
    await step(page, 2);
    const start = obsTime(await sectionState(page));
    await page.evaluate(() => {
      window.qaHidden = Object.getOwnPropertyDescriptor(document, "hidden");
      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: () => true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await step(page, 120);
    near(obsTime(await sectionState(page)), start, 1e-8);
    await page.evaluate(() => {
      if (window.qaHidden)
        Object.defineProperty(document, "hidden", window.qaHidden);
      else delete document.hidden;
      document.dispatchEvent(new Event("visibilitychange"));
      window.qaLost = 0;
      window.qaRestored = 0;
      const r = window.__renderer;
      r.domElement.addEventListener("webglcontextlost", () => window.qaLost++);
      r.domElement.addEventListener(
        "webglcontextrestored",
        () => window.qaRestored++,
      );
      window.qaLoss = r.getContext().getExtension("WEBGL_lose_context");
      if (!window.qaLoss) throw new Error("Missing context loss fixture");
      window.qaLoss.loseContext();
    });
    await page.waitForFunction(() => window.qaLost === 1, undefined, {
      timeout: 10000,
    });
    await step(page, 120);
    near(obsTime(await sectionState(page)), start, 1e-8);
    await page.waitForTimeout(250);
    await page.evaluate(() => window.qaLoss.restoreContext());
    await page.waitForFunction(() => window.qaRestored === 1, undefined, {
      timeout: 15000,
    });
    await resetClock(page);
    await step(page, 1);
    near(obsTime(await sectionState(page)) - start, 1 / 60, 0.002);
    const restored = await render(page, "context-restored");
    await page.keyboard.press("Escape");
    await step(page, 1);
    assert.equal((await sectionState(page)).active, false);
    report.results.lifecycle = {
      cycles: 20,
      warmup: 3,
      memoryBefore,
      memoryAfter,
      restored,
      continuousLocalClock: true,
      escaped: true,
    };
  } finally {
    await context.close();
  }
}
async function encode(dir, path) {
  await new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", [
      "-y",
      "-loglevel",
      "error",
      "-framerate",
      "10",
      "-i",
      dir + "/%03d.png",
      "-c:v",
      "libx264",
      "-threads",
      "2",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      path,
    ]);
    let errors = "";
    child.stderr.on("data", (d) => (errors += d));
    child.on("error", reject);
    child.on("close", (c) => (c === 0 ? resolve() : reject(new Error(errors))));
  });
}
async function videos() {
  const { page, context } = await fresh({ width: 960, height: 640 });
  try {
    await pauseWorld(page);
    await seek(page, 12);
    await chooseComet(page);
    await enter(page);
    await preset(page, "inbound");
    const before = await sectionState(page);
    await tap(page, ui.pause);
    await resetClock(page);
    const dir = `${output}/comet-passage-frames`;
    await mkdir(dir, { recursive: true });
    for (let index = 0; index < 120; index++) {
      await step(page, 6);
      await render(page);
      await page.screenshot({
        path: `${dir}/${String(index).padStart(3, "0")}.png`,
        animations: "disabled",
      });
    }
    const after = await sectionState(page);
    near(obsTime(after) - obsTime(before), 12, 0.01);
    const path = `${output}/comet-passage-12s.mp4`;
    await encode(dir, path);
    await rm(dir, { recursive: true, force: true });
    report.results.video = {
      duration: 12,
      frames: 120,
      path,
      startTime: obsTime(before),
      endTime: obsTime(after),
      description:
        "Controlled scene 60Hz captured at10fps; not measured device FPS",
    };
  } finally {
    await context.close();
  }
}
async function interceptSource(page, path, transform) {
  await page.route(path, async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    const result = transform(source);
    assert.notEqual(result, source, "QA source seam must match");
    await route.fulfill({ response, body: result });
  });
}
async function performanceCheck() {
  const results = [];
  for (const [width, height, mobile] of [
    [960, 600, false],
    [390, 844, true],
  ]) {
    const { page, context } = await fresh({
      width,
      height,
      mobile,
      prepare: async (page) => {
        await interceptSource(
          page,
          /\/src\/comet-visuals\.js(?:\?|$)/,
          (source) =>
            source.replace(
              "function update(view, snapshot = {}) {",
              `function update(view, snapshot = {}) {
          if (window.qaWithoutCometEffects) { group.visible = false; return; }
          if (Number.isFinite(window.qaCometEffectTime) && snapshot.active !== false) {
            snapshot = { ...snapshot, time: window.qaCometEffectTime, sample: system.sampleAt(window.qaCometEffectTime) };
          }`,
            ),
        );
      },
    });
    try {
      await pauseWorld(page);
      await seek(page, 12);
      await chooseComet(page);
      await enter(page);
      await preset(page, "outbound");
      await render(page);
      const before = await sectionState(page);
      const blocks = await page.evaluate(async (initialTime) => {
        const renderer = window.__renderer,
          original = renderer.render;
        renderer.render = window.qaNativeRender;
        try {
          const result = [];
          for (const enabled of [false, true, true, false]) {
            window.qaWithoutCometEffects = !enabled;
            const times = [];
            for (let index = -30; index < 120; index++) {
              window.qaCometEffectTime = initialTime + index / 120;
              const started = performance.now();
              window.__render();
              const elapsed = performance.now() - started;
              if (index >= 0) times.push(elapsed);
              if (index % 10 === 9)
                await new Promise((resolve) => setTimeout(resolve, 0));
            }
            times.sort((a, b) => a - b);
            result.push({
              enabled,
              frames: times.length,
              p95Ms: times[Math.ceil(0.95 * times.length) - 1],
              calls: renderer.info.render.calls,
              glError: renderer.getContext().getError(),
            });
          }
          return result;
        } finally {
          delete window.qaWithoutCometEffects;
          delete window.qaCometEffectTime;
          renderer.render = original;
        }
      }, obsTime(before));
      const [off1, on1, on2, off2] = blocks;
      const addedCalls = Math.max(
        on1.calls - off1.calls,
        on2.calls - off2.calls,
      );
      const p95DeltaMs = Math.max(
        on1.p95Ms - off1.p95Ms,
        on2.p95Ms - off2.p95Ms,
      );
      assert.ok(
        addedCalls > 0 && addedCalls <= (mobile ? 3 : 4),
        JSON.stringify(blocks),
      );
      assert.ok(blocks.every((block) => block.glError === 0));
      assert.ok(
        p95DeltaMs <= 2,
        JSON.stringify({ mobile, p95DeltaMs, blocks }),
      );
      results.push({
        viewport: [width, height],
        mobile,
        addedCalls,
        p95DeltaMs,
        blocks,
      });
    } finally {
      await context.close();
    }
  }
  report.results.performance = {
    results,
    description:
      "Vite QA-only visual update seam suppresses comet effects in OFF and replays identical effect times. CPU __render includes complete scene/effect updates and WebGL submission, with fixed camera, world time and quality. 30 warmup +120 samples per ABBA block, GPU completion excluded.",
  };
}
async function depth() {
  const { page, context } = await fresh({ width: 720, height: 520 });
  try {
    await pauseWorld(page);
    await seek(page, 90);
    await chooseComet(page);
    await key(page, "4");
    await resetClock(page);
    await step(page, 70);
    const tests = [];
    for (const effectName of ["comet-ion-tail", "comet-dust-tail"]) {
      const sample = await page.evaluate((effectName) => {
        const scene = window.__scene,
          renderer = window.__renderer;
        let body;
        scene.traverse((node) => {
          if (node.userData.bodyId === "comet" && node.name === "comet-nucleus")
            body = node;
        });
        const effect = scene.getObjectByName(effectName);
        if (!body || !effect)
          throw new Error("Missing physical nucleus or effect");
        const out = body.position
          .clone()
          .fromArray(window.__dbgState().comet.normal.out);
        const center = body.getWorldPosition(body.position.clone());
        const camera = window.qaCamera.clone();
        camera.clearViewOffset();
        camera.fov = 50;
        camera.position
          .copy(center)
          .addScaledVector(out, -0.2)
          .addScaledVector(center.clone().set(0, 1, 0), 0.018);
        camera.lookAt(center);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        const changes = [];
        scene.traverse((node) => {
          if (
            node === body ||
            node === effect ||
            (!node.isMesh && !node.isPoints && !node.isLine && !node.isSprite)
          )
            return;
          changes.push([node, node.visible]);
          node.visible = false;
        });
        const originalMaterial = body.material;
        const diagnostic = originalMaterial.clone();
        diagnostic.emissive.setHex(0x445c81);
        diagnostic.emissiveIntensity = 1;
        diagnostic.map = null;
        const original = [
          body.visible,
          effect.visible,
          scene.background,
          effect.parent.visible,
        ];
        effect.parent.visible = true;
        const gl = renderer.getContext();
        function capture(withBody, withEffect) {
          diagnostic.visible = withBody;
          diagnostic.needsUpdate = true;
          effect.visible = withEffect;
          window.qaNativeRender.call(renderer, scene, camera);
          const bytes = new Uint8Array(
            gl.drawingBufferWidth * gl.drawingBufferHeight * 4,
          );
          gl.readPixels(
            0,
            0,
            gl.drawingBufferWidth,
            gl.drawingBufferHeight,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            bytes,
          );
          return bytes;
        }
        const delta = (a, b, i) =>
          Math.max(
            Math.abs(a[i] - b[i]),
            Math.abs(a[i + 1] - b[i + 1]),
            Math.abs(a[i + 2] - b[i + 2]),
          );
        try {
          body.visible = true;
          body.material = diagnostic;
          scene.background = null;
          const none = capture(false, false),
            shell = capture(true, false),
            flow = capture(false, true),
            combined = capture(true, true);
          let masked = 0,
            hidden = 0,
            outside = 0;
          for (let i = 0; i < none.length; i += 4) {
            if (delta(flow, none, i) < 2) continue;
            if (delta(shell, none, i) < 20) {
              outside++;
              continue;
            }
            masked++;
            if (delta(combined, shell, i) === 0) hidden++;
          }
          camera.position
            .copy(center)
            .addScaledVector(out, -(0.0225 + camera.near * 2));
          camera.lookAt(center);
          camera.updateMatrixWorld();
          capture(true, true);
          return {
            masked,
            hidden,
            outside,
            glError: gl.getError(),
            near: camera.near,
          };
        } finally {
          body.material = originalMaterial;
          [
            body.visible,
            effect.visible,
            scene.background,
            effect.parent.visible,
          ] = original;
          for (const [node, visible] of changes) node.visible = visible;
          diagnostic.dispose();
        }
      }, effectName);
      assert.equal(sample.glError, 0);
      assert.ok(sample.masked > 0 && sample.hidden > 0, JSON.stringify(sample));
      tests.push({ effectName, ...sample });
    }
    report.results.depth = {
      tests,
      description:
        "Actual normal-scene nucleus and real ion/dust meshes, rear axis, opaque pixel mask, near-plane GL checks",
    };
  } finally {
    await context.close();
  }
}
async function recovery() {
  const { page, context } = await fresh({
    prepare: async (page) => {
      await page.addInitScript(() => {
        window.qaConstructorFailures = 0;
      });
      await interceptSource(
        page,
        /\/src\/comet-observation\.js(?:\?|$)/,
        (source) =>
          source.replace(
            "function ensureResources() {",
            'function ensureResources() { if (!window.qaConstructorFailures++) throw new Error("QA one-time resource failure");',
          ),
      );
    },
  });
  try {
    await pauseWorld(page);
    await seek(page, 12);
    await chooseComet(page);
    await openDetails(page);
    const before = await state(page);
    await tap(page, '[data-hl="comet-tails"]');
    assert.equal(await page.evaluate(() => window.qaConstructorFailures), 1);
    assert.equal((await sectionState(page)).active, false);
    assertReturn(before, await state(page));
    assert.match(await page.locator("#load-status").innerText(), /다시 열어/);
    await enter(page);
    await render(page, "constructor-recovered");
    assert.equal(await page.evaluate(() => window.qaConstructorFailures), 2);
    report.results.recovery = {
      constructorFailures: 1,
      retries: 1,
      previousStateRestored: true,
      glError: 0,
    };
  } finally {
    await context.close();
  }
}
async function quality() {
  const { page, context } = await fresh();
  try {
    await pauseWorld(page);
    await seek(page, 12);
    await chooseComet(page);
    await enter(page);
    await preset(page, "outbound");
    const trials = [];
    for (const tier of ["standard", "high"]) {
      await tap(page, "#navSettings");
      await page.locator("#qSel").selectOption(tier);
      await tap(page, "#close-panel");
      await step(page, 2);
      const snapshot = await sectionState(page);
      assert.equal(snapshot.visuals.drawCalls, tier === "standard" ? 3 : 4);
      assert.equal(snapshot.visuals.pointCount, tier === "standard" ? 0 : 192);
      trials.push({
        tier,
        drawCalls: snapshot.visuals.drawCalls,
        pointCount: snapshot.visuals.pointCount,
        stats: await render(page, "quality-" + tier),
      });
    }
    report.results.quality = { trials };
  } finally {
    await context.close();
  }
}
const checks = {
  baseline: baselineCapture,
  regression,
  desktop,
  mobile,
  lifecycle,
  video: videos,
  performance: performanceCheck,
  depth,
  recovery,
  quality,
};
try {
  for (const section of sections) {
    if (!checks[section]) throw new Error(`Unknown section ${section}`);
    console.log(`Starting ${section}`);
    try {
      await checks[section]();
      console.log(`Passed ${section}`);
    } catch (error) {
      report.failures[section] = error.stack || String(error);
      console.error(report.failures[section]);
    } finally {
      await writeFile(
        `${output}/report.json`,
        JSON.stringify(report, null, 2) + "\n",
      );
    }
  }
  assert.deepEqual(report.failures, {});
  assert.deepEqual(report.errors, []);
} finally {
  await browser.close();
}
