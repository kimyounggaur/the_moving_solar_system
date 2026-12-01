import assert from 'node:assert/strict';
import test from 'node:test';
import {
  WIND_CONFIG, WIND_TIERS, createWindState, setWindEnabled, setWindReducedMotion,
  advanceWind, windCameraCell, createWindCell, sampleWindCell,
  sampleParkerPoint, fillParkerSegments, createOverviewArrows,
  WIND_MOTION_CONFIG, windDensity, windParticleStyle,
  createOverviewWindParticles, sampleOverviewWindParticle,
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

test('density remains bounded and carries the same angular pattern outwards through time', () => {
  let changed = false;
  for (let index = 0; index < 100; index++) {
    const angle = index * 0.37;
    const sample = { dirX: Math.cos(angle), dirY: 0, dirZ: Math.sin(angle), radius: 5 + index * 0.03 };
    const before = windDensity(sample, 3);
    const transported = windDensity({ ...sample, radius: sample.radius + WIND_MOTION_CONFIG.densitySpeed * 2 }, 5);
    close(before, transported);
    assert.ok(before >= 0.78 && before <= 1);
    if (Math.abs(windDensity(sample, 4) - before) > 1e-5) changed = true;
    close(windDensity({ x: sample.dirX * sample.radius, y: 0, z: sample.dirZ * sample.radius }, 3), before);
    close(windDensity(sample, 3), before);
  }
  assert.ok(changed, 'a fixed observer sees density variations over scan time');
  close(windDensity({ x: 0, y: 0, z: 0 }, 2), 0.78);
  close(windDensity({ dirX: NaN, dirY: 0, dirZ: 0, radius: 5 }, 2), 0.78);
});

test('tail style clips history at the current lifetime and the inner Sun boundary', () => {
  const descriptor = { ...createWindCell({ x: 7, y: 0, z: 1 }), trailSeed: 0, styleSeed: .1, tailHistory: 0.15 };
  const sample = sampleWindCell({}, descriptor, 0, 1);
  sample.radius = WIND_CONFIG.rMin + 0.002;
  sample.q = 0.5;
  const original = structuredClone(sample);
  const out = {};
  assert.equal(windParticleStyle(out, sample, descriptor, 0.3, 1), out);
  close(out.tailLength, 0.002);
  assert.ok(out.trailAlpha > 0 && out.trailAlpha <= 0.35);
  assert.deepEqual(sample, original);
  sample.radius = 5;
  sample.q = 0.001;
  close(windParticleStyle(out, sample, descriptor, 0.3, 1).tailLength, 0.001 * WIND_CONFIG.period * WIND_CONFIG.vDisplay);
  sample.q = 0;
  close(windParticleStyle(out, sample, descriptor, 0.3, 1).tailLength, 0);
  sample.q = 0.5;
  sample.radius = WIND_CONFIG.rMin - 0.001;
  close(windParticleStyle(out, sample, descriptor, 0.3, 1).tailLength, 0);
  sample.radius = 5;
  close(windParticleStyle(out, sample, descriptor, 0.3, 1).tailLength, 0.16 * WIND_CONFIG.vDisplay);
});

test('distance and fixed seeds control tail visibility continuously inside the mobile size budget', () => {
  const descriptor = { ...createWindCell({ x: 7, y: 0, z: 1 }), trailSeed: 0 };
  const sample = sampleWindCell({}, descriptor, 0, 1);
  let previous;
  for (let index = 0; index <= 200; index++) {
    const distance = 0.12 + index / 100;
    const style = windParticleStyle({}, sample, descriptor, distance, 1, true);
    assert.ok(style.coreSize >= 1 && style.coreSize <= 2.5);
    assert.ok(style.trailAlpha >= 0 && style.trailAlpha <= 0.35);
    if (previous) assert.ok(Math.abs(style.coreSize - previous.coreSize) < 0.05);
    if (distance >= 1.65) close(style.trailAlpha, 0);
    previous = style;
  }
  const far = windParticleStyle({}, sample, descriptor, Infinity, 1);
  assert.ok(Object.values(far).every(Number.isFinite));
});

test('overview particle descriptors share stable IDs, coordinates and groups between quality tiers', () => {
  const standard = createOverviewWindParticles(WIND_CONFIG, 'standard');
  const high = createOverviewWindParticles(WIND_CONFIG, 'high');
  assert.equal(standard.length, 24);
  assert.equal(high.length, 48);
  assert.equal(new Set(standard.map(point => point.group)).size, 8);
  assert.equal(new Set(high.map(point => point.group)).size, 12);
  assert.equal(new Set(high.map(point => point.id)).size, 48);
  const highById = new Map(high.map(point => [point.id, point]));
  assert.ok(standard.some(point => point.dirY > 0.02));
  assert.ok(standard.some(point => point.dirY < -0.02));
  for (const descriptor of standard) {
    assert.deepEqual(descriptor, highById.get(descriptor.id));
    assert.ok(descriptor.period >= 8 && descriptor.period <= 12);
    assert.ok(descriptor.velocity >= 0.55 && descriptor.velocity <= 0.85);
    close(Math.hypot(descriptor.dirX, descriptor.dirY, descriptor.dirZ), 1);
    assert.deepEqual(sampleOverviewWindParticle({}, descriptor, 2),
      sampleOverviewWindParticle({}, highById.get(descriptor.id), 2));
  }
});

test('overview samples seek deterministically, move outward within a lifetime and hide at wrap boundaries', () => {
  const descriptors = createOverviewWindParticles();
  let visible = 0;
  for (const descriptor of descriptors) {
    const startTime = descriptor.period * 2 - descriptor.phase;
    const a = sampleOverviewWindParticle({}, descriptor, startTime + descriptor.period * 0.35);
    const b = sampleOverviewWindParticle({}, descriptor, startTime + descriptor.period * 0.45);
    close(b.radius - a.radius, descriptor.period * 0.1 * descriptor.velocity);
    close((a.x * a.dirX + a.y * a.dirY + a.z * a.dirZ), a.radius);
    assert.ok(a.alpha >= 0 && a.alpha <= 0.4);
    if (a.alpha > 0) visible++;
    const start = sampleOverviewWindParticle({}, descriptor, startTime);
    const end = sampleOverviewWindParticle({}, descriptor, startTime + descriptor.period - 1e-8);
    close(start.alpha, 0);
    assert.ok(end.alpha < 1e-10);
    const repeated = sampleOverviewWindParticle({}, descriptor, 12);
    sampleOverviewWindParticle({}, descriptor, 90);
    assert.deepEqual(repeated, sampleOverviewWindParticle({}, descriptor, 12));
  }
  assert.ok(visible > 24);
  const zero = sampleOverviewWindParticle({}, descriptors[0], NaN);
  assert.ok(Object.values(zero).filter(value => typeof value === 'number').every(Number.isFinite));
});

test('new appearance channels preserve the existing golden world sample and choose stable colors', () => {
  const descriptor = createWindCell({ x: 7, y: 0, z: 1 });
  const sample = sampleWindCell({}, descriptor, 0, 2);
  close(sample.x, 6.424235636512474);
  close(sample.y, .5285748267145131);
  close(sample.z, 1.0536068576355628);
  close(sample.alpha, .7070027546598171);
  const first = windParticleStyle({}, sample, descriptor, .4, 2);
  const later = windParticleStyle({}, sample, descriptor, 1.2, 12);
  assert.equal(first.palette, later.palette);
  assert.equal(first.palette, descriptor.palette);
  let gold = 0;
  for (let index = 0; index < 1024; index++) gold += createWindCell({ x: index, y: 1, z: 2 }).palette;
  assert.ok(gold > 180 && gold < 330, `gold=${gold}`);
});

test('rare long streaks retain world history while wide zoom and distant chase reduce their appearance', () => {
  const descriptor = { ...createWindCell({ x: 7, y: 0, z: 1 }),
    styleSeed: .99, trailSeed: 0, tailHistory: .15 };
  const sample = sampleWindCell({}, descriptor, 0, 2);
  sample.q = .5;
  const closeView = windParticleStyle({}, sample, descriptor, .3, 2, false, WIND_CONFIG,
    { fov: 50, viewMode: 1 });
  const wideView = windParticleStyle({}, sample, descriptor, .3, 2, false, WIND_CONFIG,
    { fov: 65, viewMode: 1 });
  const chaseView = windParticleStyle({}, sample, descriptor, .3, 2, false, WIND_CONFIG,
    { fov: 50, viewMode: 3 });
  assert.equal(closeView.classIndex, 2);
  assert.equal(closeView.maxTrailPixels, 26);
  assert.equal(wideView.maxTrailPixels, 16);
  close(closeView.tailLength, .42 * WIND_CONFIG.vDisplay);
  close(closeView.tailLength, wideView.tailLength);
  assert.ok(wideView.trailAlpha < closeView.trailAlpha);
  close(chaseView.trailAlpha, closeView.trailAlpha * .35);
  const downgraded = windParticleStyle({}, sample, descriptor, .3, 2, false, WIND_CONFIG,
    { maxClass: 1 });
  assert.equal(downgraded.classIndex, 1);
  close(downgraded.tailLength, .28 * WIND_CONFIG.vDisplay);
  const mobile = windParticleStyle({}, sample, descriptor, .3, 2, true);
  assert.equal(mobile.maxTrailPixels, 15);
  assert.ok(mobile.coreSize <= 2.1);
});
