import assert from 'node:assert/strict';
import test from 'node:test';
import {
  WIND_CONFIG, WIND_TIERS, createWindState, setWindEnabled, setWindReducedMotion,
  advanceWind, windCameraCell, createWindCell, sampleWindCell,
  sampleParkerPoint, fillParkerSegments, createOverviewArrows,
} from '../src/solar-wind-model.js';

const close = (a, b, epsilon = 1e-10) => assert.ok(Math.abs(a - b) < epsilon, `${a} differs from ${b}`);
const run = (state, count, dt = 1 / 60, flags) => {
  for (let frame = 0; frame < count; frame++) advanceWind(state, dt, flags);
};

test('scan starts disabled and its clock advances independently of application playback flags', () => {
  const state = createWindState();
  assert.equal(state.enabled, false);
  assert.equal(state.showField, true);
  run(state, 60);
  close(state.scanTime, 0); close(state.fade, 0);
  setWindEnabled(state, true);
  run(state, 60, 1 / 60, { playing: false, timeScale: 0 });
  close(state.scanTime, 1); close(state.fade, 1);
  state.paused = true;
  run(state, 60); close(state.scanTime, 1);
  state.paused = false;
  run(state, 60, 1 / 60, { active: false }); close(state.scanTime, 1);
  advanceWind(state, 9); close(state.scanTime, 1.05);
  advanceWind(state, NaN); advanceWind(state, Infinity); advanceWind(state, -1);
  close(state.scanTime, 1.05);
});

test('fade reverses continuously and disabled scans preserve phase', () => {
  const state = createWindState();
  setWindEnabled(state, true);
  run(state, 7, 0.025);
  close(state.fade, 0.5);
  const time = state.scanTime;
  setWindEnabled(state, false);
  run(state, 3, 0.025);
  close(state.fade, 2 / 7); close(state.scanTime, time);
  setWindEnabled(state, true);
  run(state, 10, 0.025);
  close(state.fade, 1); close(state.scanTime, time + 0.25);
  setWindEnabled(state, false);
  run(state, 21); close(state.fade, 0);
});

test('reduced motion and fixed captures complete transitions without starting motion automatically', () => {
  const state = createWindState({ reduceMotion: true });
  assert.equal(state.paused, true);
  setWindEnabled(state, true); close(state.fade, 1);
  run(state, 10); close(state.scanTime, 0);
  state.paused = false;
  run(state, 10); close(state.scanTime, 1 / 6);
  setWindReducedMotion(state, false);
  setWindReducedMotion(state, true);
  assert.equal(state.paused, true);
  setWindReducedMotion(state, false);
  assert.equal(state.paused, true);
  const capture = createWindState({ captureMode: true });
  setWindEnabled(capture, true); close(capture.fade, 1);
  setWindEnabled(capture, false); close(capture.fade, 0);
});

test('cell addressing uses floor and equal descriptors survive cell rebuilds and time seeks', () => {
  assert.deepEqual(windCameraCell(-0.01, 0.8, -0.81), { x: -1, y: 1, z: -2 });
  const cell = { x: 6, y: -1, z: 2 };
  const a = createWindCell(cell, 0);
  const b = createWindCell({ ...cell }, 0);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, createWindCell(cell, 1));
  const original = sampleWindCell({}, a, 0, 12.7);
  sampleWindCell({}, a, 0, 84);
  assert.deepEqual(original, sampleWindCell({}, b, 0, 12.7));
  assert.deepEqual(original, sampleWindCell({}, cell, 0, 12.7));
  const out = {};
  assert.equal(sampleWindCell(out, a, 0, 1), out);
});

test('visible samples move only outward between resets and fade at both reset endpoints', () => {
  const sample = createWindCell({ x: 7, y: 0, z: 1 });
  const a = sampleWindCell({}, sample, 0, WIND_CONFIG.period * 2 + 0.3 - sample.phase);
  const b = sampleWindCell({}, sample, 0, WIND_CONFIG.period * 2 + 0.5 - sample.phase);
  close(b.radius - a.radius, 0.2 * WIND_CONFIG.vDisplay);
  close((a.x * b.x + a.y * b.y + a.z * b.z) / a.radius / b.radius, 1);
  close(Math.hypot(a.dirX, a.dirY, a.dirZ), 1);
  assert.ok(a.alpha > 0 && b.alpha > 0);
  const start = sampleWindCell({}, sample, 0, WIND_CONFIG.period * 2 - sample.phase);
  const end = sampleWindCell({}, sample, 0, WIND_CONFIG.period * 3 - sample.phase - 1e-8);
  close(start.lifeAlpha, 0);
  assert.ok(end.lifeAlpha < 1e-10);
  const inner = sampleWindCell({}, { ...sample, rBase: 0, dirX: 0, dirY: 0, dirZ: 0 }, 0, 1);
  close(inner.alpha, 0);
});

test('same total scan time produces matching samples at supported frame rates', () => {
  let reference;
  for (const fps of [30, 60, 120]) {
    const state = createWindState(); setWindEnabled(state, true);
    run(state, fps * 2, 1 / fps);
    const point = sampleWindCell({}, { x: 4, y: 2, z: -3 }, 0, state.scanTime);
    if (!reference) reference = point;
    close(point.x, reference.x); close(point.y, reference.y); close(point.z, reference.z);
    close(point.alpha, reference.alpha);
  }
});

test('Parker model has fixed planar radius, trailing handedness and increasing tangent angle', () => {
  const near = sampleParkerPoint({}, 0, 0, 4);
  const middle = sampleParkerPoint({}, 0.5, 0, 4);
  const far = sampleParkerPoint({}, 1, 0, 4);
  close(near.radius, WIND_CONFIG.rMin);
  close(far.radius, WIND_CONFIG.rMax);
  close(far.theta - near.theta, -Math.PI * 2 * WIND_CONFIG.winding);
  close(middle.theta, (near.theta + far.theta) / 2);
  for (const point of [near, middle, far]) {
    close(point.y, 0); close(Math.hypot(point.x, point.z), point.radius);
  }
  close(near.alpha, 0); close(far.alpha, 0); close(middle.alpha, 1);
  const slope = Math.PI * 2 * WIND_CONFIG.winding / (WIND_CONFIG.rMax - WIND_CONFIG.rMin);
  assert.ok(Math.atan(near.radius * slope) < Math.atan(far.radius * slope));
});

test('batched Parker segments are reproducible and respect both quality budgets', () => {
  for (const tier of ['standard', 'high']) {
    const settings = WIND_TIERS[tier];
    const count = settings.arms * (settings.samplesPerArm - 1) * 2;
    const buffer = { positions: new Float32Array(count * 3), alphas: new Float32Array(count) };
    assert.equal(fillParkerSegments(buffer, WIND_CONFIG, tier), count);
    const saved = structuredClone(buffer);
    fillParkerSegments(buffer, WIND_CONFIG, tier);
    assert.deepEqual(buffer, saved);
    assert.ok(buffer.positions.every(Number.isFinite));
  }
  assert.throws(() => fillParkerSegments({ positions: [], alphas: [] }), RangeError);
});

test('overview arrows are radial at staggered radii with no link to field-line tangents', () => {
  for (const tier of ['high', 'standard']) {
    const arrows = createOverviewArrows(WIND_CONFIG, tier);
    assert.equal(arrows.length, WIND_TIERS[tier].arrows);
    assert.equal(new Set(arrows.map(arrow => arrow.id)).size, arrows.length);
    for (const arrow of arrows) {
      close(arrow.dirY, 0);
      close(Math.hypot(arrow.dirX, arrow.dirZ), 1);
      close((arrow.x * arrow.dirX + arrow.z * arrow.dirZ) / arrow.radius, 1);
      assert.ok(arrow.radius > WIND_CONFIG.rMin && arrow.radius < WIND_CONFIG.rMax);
    }
  }
});
