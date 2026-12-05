const { chromium } = require(
  process.env.PLAYWRIGHT_MODULE || "playwright-core",
);
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
// Run with KUIPER_WARP_QA=1 to exercise the same real flight and photo
// workflow after interrupting a manual Neptune voyage with a warp.
const warpQA = process.env.KUIPER_WARP_QA === "1";
const out = process.env.QA_OUTPUT ||
  (warpQA ? "docs/qa/kuiper-warp-flight" : "docs/qa/kuiper-continuous-flight");
const url = process.env.QA_URL || "http://127.0.0.1:4173/";
const report = {
  environment: {
    node: process.version,
    viewport: [840, 560],
    dpr: 1,
    renderer: "SwiftShader",
    voyage: warpQA ? "warp" : "direct",
    clock:
      "60 Hz frame callback, intermediate GPU rendering suppressed; genuine Playwright keyboard and pointer events; final frames and optical capture use native GPU renderer",
  },
  checks: {},
  errors: [],
};
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const horiz = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const wrap = (v) => Math.atan2(Math.sin(v), Math.cos(v));
const body = (s, id) => s.targets.find((x) => x.id === id);
const write = () => {
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(
    path.join(out, "report.json"),
    JSON.stringify(report, null, 2),
  );
};
async function journalRecords(page) {
  return page.evaluate(async () => {
    const db = await new Promise((res, rej) => {
      const req = indexedDB.open("solar-exploration", 2);
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    try {
      const read = (store) =>
        new Promise((res, rej) => {
          const req = db.transaction(store).objectStore(store).getAll();
          req.onsuccess = () => res(req.result);
          req.onerror = () => rej(req.error);
        });
      const [records, conclusions] = await Promise.all([
        read("observations"),
        read("conclusions"),
      ]);
      return {
        records: records.map(({ photo, ...r }) => ({
          ...r,
          size: photo?.size,
          type: photo?.type,
        })),
        conclusions,
      };
    } finally {
      db.close();
    }
  });
}
async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: [
      "--no-sandbox",
      "--enable-webgl",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
  });
  report.environment.browser = await browser.version();
  fs.mkdirSync(out, { recursive: true });
  const page = await browser.newPage({
    viewport: { width: 840, height: 560 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
  });
  page.on("pageerror", (e) => report.errors.push(e.message));
  const assets = [];
  page.on("request", (r) => {
    if (r.url().includes("/exploration/kuiper/models/")) assets.push(r.url());
  });
  // The fixture controls the clock only. It never mutates scene, ship, camera or camera mode.
  await page.addInitScript(() => {
    let renderer;
    Object.defineProperty(window, "__renderer", {
      configurable: true,
      get: () => renderer,
      set(value) {
        renderer = value;
        value.setAnimationLoop = (cb) => {
          window.qaFrame = cb;
        };
      },
    });
  });
  let ticks = 0;
  const state = () => page.evaluate(() => window.__dbgState());
  const step = async (count = 1, render = false) => {
    ticks += count;
    return page.evaluate(
      ({ count, render }) => {
        const r = window.__renderer,
          original = r.render;
        try {
          for (let i = 0; i < count; i++) {
            r.render = render && i === count - 1 ? original : () => {};
            window.qaTime += 1000 / 60;
            window.qaFrame?.(window.qaTime);
          }
          return window.__dbgState();
        } finally {
          r.render = original;
        }
      },
      { count, render },
    );
  };
  const focus = () => page.locator("#viewport").focus();
  const hold = async (key, seconds) => {
    await focus();
    await page.keyboard.down(key);
    if (key === "Shift") await page.waitForTimeout(180);
    const s = await step(Math.max(1, Math.round(seconds * 60)));
    await page.keyboard.up(key);
    return s;
  };
  const settle = async (seconds = 0.3) => step(Math.round(seconds * 60));
  const aim = async (point, tol = 0.018) => {
    for (let i = 0; i < 60; i++) {
      const s = await state();
      const d = wrap(
        Math.atan2(s.shipPosition[0] - point[0], s.shipPosition[2] - point[2]) -
          s.heading,
      );
      if (Math.abs(d) < tol && Math.abs(s.yawRate) < 0.04) return s;
      await hold(
        d > 0 ? "ArrowLeft" : "ArrowRight",
        Math.max(1 / 60, Math.min(0.85, Math.abs(d) / 1.57)),
      );
      await settle(0.17);
    }
    throw Error(
      "Could not align manually: " +
        JSON.stringify({ point, state: await state() }),
    );
  };
  const flyXZ = async (point, tolerance = 0.02, max = 160) => {
    for (let i = 0; i < max; i++) {
      let s = await state();
      const d = horiz(s.shipPosition, point);
      if (d < tolerance) return s;
      s = await aim(point, d < 0.15 ? 0.025 : 0.065);
      const seconds =
        d > 3
          ? 1.5
          : d > 1
            ? 0.7
            : d > 0.2
              ? 0.35
              : Math.max(0.045, Math.min(0.18, (d - tolerance) * 6));
      await hold("ArrowUp", seconds);
      if (d < 1) await settle(0.23);
      if (i % 15 === 0)
        console.log(
          "FLY",
          Math.round(d * 1000) / 1000,
          s.shipPosition.map((v) => +v.toFixed(3)),
        );
    }
    throw Error(
      "XZ timeout " +
        JSON.stringify({
          point,
          tolerance,
          position: (await state()).shipPosition,
        }),
    );
  };
  const flyY = async (y, tolerance = 0.002, max = 150) => {
    for (let i = 0; i < max; i++) {
      const s = await state(),
        delta = y - s.shipPosition[1];
      if (Math.abs(delta) < tolerance) return s;
      const d = Math.abs(delta);
      await hold(
        delta > 0 ? "Space" : "Shift",
        d > 0.5
          ? Math.min(0.8, d)
          : d > 0.1
            ? 0.25
            : d > 0.02
              ? 0.13
              : Math.max(1 / 60, Math.min(0.07, d * 10)),
      );
      await settle(d > 0.15 ? 0.2 : 0.18);
    }
    throw Error(
      "Y timeout " +
        JSON.stringify({ target: y, position: (await state()).shipPosition }),
    );
  };
  const click = async (sel) => {
    await page.locator(sel).click();
    await step(1);
  };
  const closePanel = async () => {
    if (await page.locator("#close-panel").isVisible())
      await click("#close-panel");
    if (await page.locator("#native-selector-close").isVisible())
      await click("#native-selector-close");
    await focus();
  };
  const selectBody = async (id) => {
    await click("#navBodies");
    await click("button[data-id=" + id + "]");
    await closePanel();
  };
  const photo = async (view) => {
    await aim(body(await state(), "arrokoth").center, 0.008);
    await settle(0.6);
    let s = await step(1, true);
    if (!s.kuiper.optical.ready || !s.kuiper.optical.eligible) {
      if (
        s.canObserve &&
        !s.anchorId &&
        (await page.locator("#flight-observe").isVisible())
      ) {
        await click("#flight-observe");
        await settle(0.9);
      }
      for (let i = 0; i < 18; i++) {
        s = await step(2, true);
        if (
          s.kuiper.optical.ready &&
          s.kuiper.optical.eligible &&
          s.kuiper.optical.view === view
        )
          break;
        const reason = s.kuiper.optical.reason || "";
        console.log(
          "OPTICS",
          view,
          reason,
          "FOV",
          s.cockpitFov,
          "position",
          s.shipPosition,
          "eligible",
          s.kuiper.optical.eligible,
        );
        if (!s.kuiper.optical.eligible) {
          await settle(0.3);
          continue;
        }
        const at = await page.evaluate(() => {
          for (let y = innerHeight * 0.3; y < innerHeight * 0.7; y += 20)
            for (let x = innerWidth * 0.3; x < innerWidth * 0.7; x += 20) {
              const e = document.elementFromPoint(x, y);
              if (e === window.__renderer.domElement || e?.matches(".lbl"))
                return { x, y };
            }
          return null;
        });
        assert.ok(at, "visible optical viewport");
        await page.mouse.move(at.x, at.y);
        await page.mouse.wheel(0, /작|가까|확대/.test(reason) ? -90 : 90);
        await page.waitForTimeout(60);
        await settle(0.18);
      }
    }
    s = await step(2, true);
    assert.equal(s.kuiper.optical.view, view, JSON.stringify(s.kuiper.optical));
    assert.ok(s.kuiper.optical.eligible);
    assert.ok(s.kuiper.optical.ready);
    await page.screenshot({ path: path.join(out, view + "-cockpit.png") });
    await page.locator("#kuiper-native-shutter").click();
    await page
      .locator("dialog.kuiper-native-preview[open]")
      .waitFor({ timeout: 20000 });
    // A fresh direction key dismisses navigation dialogs, not the unsaved
    // photo. Preserve the preview, the actual pose, and the save action.
    const pendingPhoto = await state();
    await page.keyboard.down("ArrowUp");
    await step(8);
    assert.ok(await page.locator("dialog.kuiper-native-preview[open]").isVisible());
    assert.equal((await state()).input.forward, 0);
    assert.deepEqual((await state()).shipPosition, pendingPhoto.shipPosition);
    await page.keyboard.up("ArrowUp");
    await page
      .locator("dialog.kuiper-native-preview [data-action=save]")
      .click();
    await page
      .locator("dialog.kuiper-native-preview[open]")
      .waitFor({ state: "hidden" });
    await settle(0.3);
    return s;
  };
  const enterWarp = async (screenshotName) => {
    const before = await state();
    await click("#kuiper-warp-open");
    await click("#kuiper-warp-destination");
    const inPreview = await state();
    assert.deepEqual(inPreview.shipPosition, before.shipPosition);
    assert.equal(inPreview.kuiper.sessionId, before.kuiper.sessionId);
    assert.equal(inPreview.kuiper.outward, before.kuiper.outward);
    if (screenshotName) {
      await page.screenshot({ path: path.join(out, screenshotName) });
    }
    await page.locator("#kuiper-warp-start").click();
    let after;
    for (let i = 0; i < 100; i++) {
      await page.waitForTimeout(20);
      after = await step(2, true);
      if (after.kuiper.travelMode === "warp" &&
          after.kuiper.sessionId !== before.kuiper.sessionId) break;
    }
    assert.equal(after.kuiper.travelMode, "warp");
    assert.notEqual(after.kuiper.sessionId, before.kuiper.sessionId);
    await page.locator("#kuiper-warp-arrival").waitFor({ state: "visible" });
    assert.equal(after.kuiper.departure, null);
    assert.equal(after.kuiper.outward, false);
    assert.equal(after.kuiper.approached, false);
    assert.equal(after.kuiper.completed, false);
    assert.deepEqual(after.kuiper.voyageRecordIds, []);
    assert.equal(after.targetId, before.targetId);
    const solarRadius = distance(after.shipPosition, body(after, "sun").center);
    assert.ok(Math.abs(solarRadius - 21.75280899) < 0.0056, "arrival must be at 35 AU");
    // The first committed frame must read the new pose even though the
    // existing target is unchanged and its HUD normally throttles updates.
    const target = body(after, after.targetId);
    const remaining = Math.max(0, distance(after.shipPosition, target.center) - target.radius);
    const displayedDistance = await page.locator("#flight-distance").textContent();
    const displayedAU = await page.locator("#kuiper-flight-au").textContent();
    assert.equal(displayedDistance, remaining.toFixed(remaining < 0.1 ? 3 : 2) + " U");
    assert.match(displayedAU, /35\.0 AU/);
    report.checks.arrivalReadouts ??= [];
    report.checks.arrivalReadouts.push({ solarRadius, displayedDistance, displayedAU });
    assert.equal(after.kuiper.events.filter(e => e.kind === "warp").length, 1);
    assert.deepEqual(after.shipVelocity, [0, 0, 0]);
    return { before, after, solarRadius };
  };
  let warpSession;
  try {
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.locator("#introGo").click({ timeout: 60000 });
    await page.waitForFunction(
      () => !document.querySelector("#intro"),
      {},
      { timeout: 60000 },
    );
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => (window.qaTime = performance.now()));
    let s = await step(2, true);
    assert.equal(s.viewMode, 1);
    assert.equal(assets.length, 0);
    report.checks.initial = {
      position: s.shipPosition,
      target: s.targetId,
      outerAssets: assets.length,
    };
    console.log("START", report.checks.initial);
    // Explicitly pause the celestial clock through the existing UI, retaining manual flight.
    await click("#native-menu summary");
    await click("#flight-tools-toggle");
    await click("#pp");
    await click("#native-time-close");
    await closePanel();
    const time = (await state()).simOrbit;
    await settle(0.5);
    assert.equal((await state()).simOrbit, time);
    await selectBody("neptune");
    s = await state();
    const neptune = body(s, "neptune");
    console.log("NEPTUNE", neptune);
    await flyY(2.2, 0.025);
    const above = [
      neptune.center[0] + (neptune.center[0] > 0 ? 1 : -1) * 0.65,
      2.2,
      neptune.center[2],
    ];
    await flyXZ(above, 0.08);
    await flyY(neptune.center[1], 0.04);
    await settle(1);
    s = await step(1, true);
    assert.ok(
      s.surfaceDistance < 0.5,
      JSON.stringify({ position: s.shipPosition, distance: s.surfaceDistance }),
    );
    report.checks.neptune = {
      position: s.shipPosition,
      surfaceDistance: s.surfaceDistance,
      elapsedTicks: ticks,
    };
    console.log("NEPTUNE ARRIVED", report.checks.neptune);
    // Existing Neptune card is opened by selecting it again. Clicking the route changes only target.
    await click("#navBodies");
    await click("button[data-id=neptune]");
    if (
      (await page
        .locator("#native-card-fold")
        .getAttribute("aria-expanded")) === "false"
    )
      await click("#native-card-fold");
    await page
      .locator("#kuiper-flight-target")
      .waitFor({ state: "visible", timeout: 10000 });
    const pre = await state();
    await page.locator("#kuiper-flight-target").click();
    const post = await state();
    assert.equal(post.targetId, "arrokoth");
    assert.deepEqual(post.shipPosition, pre.shipPosition);
    assert.deepEqual(post.shipVelocity, pre.shipVelocity);
    await closePanel();
    await step(3);
    const departureTicks = ticks;
    console.log("ROUTE", post.kuiper);
    await page.locator("#kuiper-speed-profile").selectOption("rapid");
    await focus();
    s = await state();
    assert.equal(s.kuiper.speedProfile, "rapid");
    if (warpQA) {
      assert.ok(s.kuiper.departure, "manual Neptune departure must exist before warp");
      const originalSession = s.kuiper.sessionId;
      const originalShip = s.kuiper.departure.shipId;
      const sun = body(s, "sun");
      const radial = s.shipPosition.map((v, i) => v - sun.center[i]);
      const radius = Math.hypot(...radial);
      const outwardGoal = radial.map((v, i) => sun.center[i] + v * (radius + 0.45) / radius);
      await flyXZ(outwardGoal, 0.04);
      await settle(0.5);
      const outward = await state();
      assert.ok(outward.kuiper.outward, "real outward stage must exist before warp");
      assert.equal(outward.kuiper.departure.shipId, originalShip);
      assert.equal(outward.kuiper.sessionId, originalSession);
      const { before, after, solarRadius } = await enterWarp("warp-preview.png");
      assert.ok(after.kuiper.history.some(e => e.kind === "outward"));
      warpSession = after.kuiper.sessionId;
      report.checks.warpNeptune = {
        originalSession,
        beforeWarp: { position: before.shipPosition, nav: before.kuiper },
        afterWarp: { solarRadius, position: after.shipPosition, nav: after.kuiper },
      };
      await page.screenshot({ path: path.join(out, "warp-arrived.png") });
      await page.locator("#kuiper-warp-target").click();
      await step(2, true);
      await focus();
      await page.keyboard.down("ArrowUp");
      const frameAfterWarp = await step(1);
      await page.keyboard.up("ArrowUp");
      assert.equal(frameAfterWarp.kuiper.outward, false);
      assert.equal(frameAfterWarp.kuiper.approached, false);
      assert.equal(frameAfterWarp.kuiper.completed, false);
      report.checks.oneFrameAfterWarp = frameAfterWarp.kuiper;
    }
    await page.keyboard.down("ArrowUp");
    await step(3);
    await page.locator("#kuiper-flight-map").click();
    const paused = await state();
    assert.ok(paused.kuiper.paused);
    await step(120);
    assert.deepEqual((await state()).shipPosition, paused.shipPosition);
    await page.locator("#kuiper-navigation-map [data-side=true]").click();
    await page.locator("#kuiper-map-close").click();
    await page.keyboard.up("ArrowUp");
    await step(2);
    assert.equal((await state()).input.forward, 0);
    report.checks.mapPause = {
      position: paused.shipPosition,
      velocity: paused.shipVelocity,
    };
    for (const view of [2, 3, 1]) {
      await focus();
      const before = await state();
      await page.keyboard.press(String(view));
      const after = await state();
      assert.equal(after.viewMode, view);
      assert.deepEqual(after.shipPosition, before.shipPosition);
      assert.deepEqual(after.shipVelocity, before.shipVelocity);
      await settle(0.3);
    }
    // Follow external advisory waypoints. They guide the pilot; the only motion is real key holds.
    for (let i = 0; i < 200; i++) {
      s = await state();
      const wp = s.kuiper.waypoint;
      if (!wp) break;
      const d = horiz(s.shipPosition, wp);
      await aim(wp, 0.05);
      await hold("ArrowUp", Math.max(0.08, Math.min(1.2, d * 0.5)));
      await settle(0.18);
      if (i % 10 === 0) console.log("WAYPOINT", i, wp, s.shipPosition);
      if (i === 199) throw Error("Waypoints failed to clear");
    }
    const target = body(await state(), "arrokoth");
    await flyY(target.center[1], 0.004);
    await flyXZ(
      [target.center[0] + 0.5, target.center[1], target.center[2]],
      0.025,
    );
    await settle(0.6);
    await page.locator("#kuiper-speed-profile").selectOption("precision");
    await focus();
    s = await state();
    const R = target.radius;
    const radius = R + Math.max(0.004, 0.06 * R) + 0.009 + 0.019;
    const end = [target.center[0] + radius, target.center[1], target.center[2]],
      side = [target.center[0], target.center[1], target.center[2] + radius];
    // First move to the +X lobe axis, then physically move around the target toward +Z.
    await flyXZ(end, 0.002);
    await settle(1);
    await aim(target.center, 0.01);
    await settle(0.8);
    await click("#kuiper-native-optical");
    await settle(0.5);
    await page.waitForTimeout(1000);
    s = await step(1, true);
    report.checks.firstApproach = {
      timeTicks: ticks - departureTicks,
      simulatedSeconds: (ticks - departureTicks) / 60,
      position: s.shipPosition,
      clearance: s.clearance,
      lod: s.kuiper.lod,
      canObserve: s.canObserve,
    };
    console.log("APPROACH", report.checks.firstApproach, s.kuiper.optical);
    if (
      s.canObserve &&
      !s.anchorId &&
      (await page.locator("#flight-observe").isVisible())
    ) {
      await click("#flight-observe");
      await settle(0.8);
    }
    const first = await photo("end");
    if (
      (await state()).anchorId &&
      (await page.locator("#flight-observe").isVisible())
    )
      await click("#flight-observe");
    for (const angle of [
      Math.PI / 8,
      Math.PI / 4,
      (3 * Math.PI) / 8,
      Math.PI / 2,
    ])
      await flyXZ(
        [
          target.center[0] + radius * Math.cos(angle),
          target.center[1],
          target.center[2] + radius * Math.sin(angle),
        ],
        0.0025,
      );
    await settle(1);
    if (
      (await state()).canObserve &&
      !(await state()).anchorId &&
      (await page.locator("#flight-observe").isVisible())
    ) {
      await click("#flight-observe");
      await settle(0.8);
    }
    const second = await photo("side");
    const db = await journalRecords(page);
    assert.equal(db.records.length, 2);
    assert.deepEqual(
      new Set(db.records.map((r) => r.measurement.arrokoth.view)),
      new Set(["end", "side"]),
    );
    assert.ok(
      db.records.every(
        (r) =>
          r.size > 0 &&
          r.type === "image/png" &&
          r.measurement.arrokoth.navigationMode === "continuous-flight",
      ),
    );
    assert.ok(distance(first.shipPosition, second.shipPosition) > 0.04);
    if (warpQA) {
      for (const [view, frame] of [["end", first], ["side", second]]) {
        const photoRecord = db.records.find(r => r.measurement.arrokoth.view === view);
        assert.equal(photoRecord.measurement.arrokoth.travelMode, "warp");
        assert.equal(photoRecord.measurement.arrokoth.navigationSessionId, warpSession);
        assert.ok(distance(photoRecord.world.ship, frame.shipPosition) < 1e-6,
          "stored ship must be actual shutter pose");
        assert.ok(distance(photoRecord.world.camera, frame.viewPosition) < 1e-6,
          "stored camera must be actual shutter pose");
      }
      assert.deepEqual((await state()).kuiper.voyageRecordIds, []);
      assert.equal((await state()).kuiper.observationRecordIds.length, 2);
    }
    report.checks.photos = db.records;
    await page.locator("#kuiper-native-journal").click();
    if (warpQA) {
      const photoChoices = page.locator(".kuiper-gallery .kuiper-record > button[aria-pressed]");
      await photoChoices.first().waitFor({ state: "visible" });
      assert.equal(await photoChoices.count(), 2);
      for (const choice of await photoChoices.all()) {
        if ((await choice.getAttribute("aria-pressed")) !== "true") await choice.click();
      }
    }
    await page
      .getByRole("button", {
        name: "옆에서 찍은 사진. 두 불룩한 부분 사이가 잘록하게 이어져 있어요.",
        exact: true,
      })
      .click();
    await page.getByRole("button", { name: "결론 저장", exact: true }).click();
    await page
      .getByText("미션 완료 · 근거와 결론 저장됨", { exact: true })
      .waitFor();
    const stored = await journalRecords(page);
    assert.ok(stored.conclusions.some((r) => r.id === "arrokoth-shape"));
    await page.screenshot({ path: path.join(out, "mission.png") });
    await page
      .getByRole("button", { name: "비행으로 돌아가기", exact: true })
      .click();
    await settle(0.3);
    const resume = await state();
    assert.ok(distance(resume.shipPosition, second.shipPosition) < 0.002);
    if (warpQA) {
      assert.equal(resume.kuiper.completed, false);
      assert.equal(resume.kuiper.outward, false);
      assert.equal(resume.kuiper.departure, null);
      assert.deepEqual(resume.kuiper.voyageRecordIds, []);
      assert.equal(resume.kuiper.observationRecordIds.length, 2);
      assert.equal(resume.kuiper.travelMode, "warp");
    } else {
      assert.ok(resume.kuiper.completed);
    }
    await hold("ArrowDown", 0.4);
    await settle(0.3);
    const moved = await state();
    assert.ok(distance(moved.shipPosition, resume.shipPosition) > 0.001);
    report.checks.completion = {
      conclusion: stored.conclusions,
      resume: resume.shipPosition,
      redepart: moved.shipPosition,
      nav: moved.kuiper,
    };
    report.checks.mobile = [];
    for (const size of [
      [320, 568],
      [360, 640],
      [844, 390],
    ]) {
      await page.setViewportSize({ width: size[0], height: size[1] });
      await step(2, true);
      const layout = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > innerWidth,
        controls: [...document.querySelectorAll("#flight-controls button")].map(
          (b) => {
            const { width, height } = b.getBoundingClientRect();
            return { width, height };
          },
        ),
        viewport: [innerWidth, innerHeight],
      }));
      assert.equal(layout.overflow, false);
      assert.ok(
        layout.controls.every((b) => b.width >= 44 && b.height >= 44),
        JSON.stringify(layout),
      );
      report.checks.mobile.push(layout);
    }
    await page.setViewportSize({ width: 840, height: 560 });
    if (warpQA) {
      await step(2, true);
      const recordsBeforeRepeat = await journalRecords(page);
      const old = (await state()).kuiper;
      const oldRequests = [...old.history, ...old.events].filter(e => e.kind === "warp").map(e => e.requestId);
      assert.equal(oldRequests.length, 1);
      const { after: repeated } = await enterWarp();
      const newRequests = [...repeated.kuiper.history, ...repeated.kuiper.events]
        .filter(e => e.kind === "warp").map(e => e.requestId);
      assert.equal(new Set(newRequests).size, 2);
      assert.ok(newRequests.includes(oldRequests[0]));
      const recordsAfterRepeat = await journalRecords(page);
      assert.deepEqual(recordsAfterRepeat, recordsBeforeRepeat);
      report.checks.existingJournalPreserved = {
        oldWarpSession: old.sessionId, newWarpSession: repeated.kuiper.sessionId,
        warpRequestIds: newRequests,
        photoIds: recordsAfterRepeat.records.map(row => row.id),
        conclusions: recordsAfterRepeat.conclusions,
      };
    }
    await page.reload({ waitUntil: "domcontentloaded" });
    const reload = await journalRecords(page);
    assert.equal(reload.records.length, 2);
    assert.ok(
      reload.conclusions.some((r) => r.id === "arrokoth-shape" && r.completed),
    );
    report.checks.reload = "two photos and conclusion persisted";
    if (warpQA) {
      await page.locator("#introGo").click({ timeout: 60000 });
      await page.waitForFunction(() => !document.querySelector("#intro"), {}, { timeout: 60000 });
      await page.evaluate(() => { window.qaTime = performance.now(); });
      const reloaded = await step(2, true);
      assert.notEqual(reloaded.kuiper.travelMode, "warp");
      assert.equal(reloaded.kuiper.events.filter(e => e.kind === "warp").length, 0);
      assert.ok(distance(reloaded.shipPosition, body(reloaded, "sun").center) < 20);
      report.checks.reloadState = { position: reloaded.shipPosition, nav: reloaded.kuiper };
    }
    console.log(warpQA ? "WARP TO ARROKOTH FLIGHT PASS" : "CONTINUOUS FLIGHT PASS");
    assert.deepEqual(report.errors, []);
  } catch (error) {
    report.failure = String(error.stack || error);
    report.lastState = await state().catch(() => null);
    await page
      .screenshot({ path: path.join(out, "failure.png") })
      .catch(() => {});
    throw error;
  } finally {
    write();
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
