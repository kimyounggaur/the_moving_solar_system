import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STEP, MOON, advance, approach, createDescent, fov, gravity, recommended, sky, speedBand,
} from '../src/landing/landing-core.js';

function near(actual, expected, tolerance) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} should equal ${expected} ± ${tolerance}`);
}

test('L03–04 • fixed clock and autopilot reproduce the lunar descent across refresh rates', () => {
  const reference = advance(createDescent({auto: true}), 40);
  near(reference.elapsed, 26.22, .01);
  near(reference.speed, .80, .001);
  assert.equal(reference.result, 'soft');
  assert.equal(reference.rescues, 0);
  assert.equal(reference.usedAuto, true);
  for (const fps of [20, 24, 30, 60, 90, 120, 144]) {
    const s = createDescent({auto: true});
    for (let i = 0; i < 40 * fps; i++) advance(s, 1 / fps);
    assert.equal(s.elapsed, reference.elapsed);
    assert.equal(s.speed, reference.speed);
    assert.equal(s.height, 0);
    assert.equal(s.power, 0);
  }
});

test('L04 • the same controller follows the design’s alternate starting heights and thrust values', () => {
  for (const [startHeight, thrust, duration, speed] of [
    [100, 6, 22.0, .95], [200, 6, 30.4, 1.06], [150, 4, 25.9, .83], [150, 8, 26.5, 1.12],
  ]) {
    const s = createDescent({card: {...MOON, startHeight, thrust}, auto: true});
    advance(s, 45);
    assert.equal(s.result, 'soft');
    near(s.speed, speed, .01);
    near(s.elapsed, duration, .06);
  }
});

test('L05 • no input brakes before impact, climbs to retry and allows a switch to auto', () => {
  const s = createDescent();
  while (!s.safety && s.elapsed < 8) advance(s, STEP);
  assert.equal(s.safety, 'brake');
  near(s.height, 47.5, .25);
  near(s.speed, 19.9, .05);
  while (s.safety === 'brake' && s.elapsed < 13) advance(s, STEP);
  assert.equal(s.safety, 'rise');
  near(s.height, .66, .02);
  while (s.safety && s.elapsed < 20) advance(s, STEP);
  near(s.height, 29.4, .02);
  near(s.elapsed, 18.45, .02);
  assert.equal(s.rescues, 1);
  advance(s, 7);
  assert.equal(s.rescues, 2);
  s.auto = true;
  advance(s, 40);
  assert.equal(s.result, 'soft');
  assert.equal(s.usedAuto, true);
});

test('L05 • manually guided approaches can land gently or firmly, even during safety braking', () => {
  for (const [speed, result, rescues] of [[1.9, 'soft', 0], [2.1, 'rough', 0], [2.86, 'rough', 1]]) {
    const s = Object.assign(createDescent(), {height: .01, speed});
    advance(s, STEP);
    assert.equal(s.result, result);
    assert.equal(s.rescues, rescues);
    assert.equal(s.usedAuto, false);
    assert.ok(s.speed <= MOON.rough);
  }
});

// LANDING_STRESS=1 runs the full acceptance matrix (up to 192 million physics ticks).
const trials = process.env.LANDING_STRESS === '1' ? 4000 : 160;
test(`L05 • ${trials} seeded runs of held and pulsed manual thrust never hit above 3 m/s`, t => {
  let seed = 19690720, soft = 0, rough = 0, worst = 0, assisted = 0;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (let trial = 0; trial < trials; trial++) {
    const s = createDescent();
    const duty = .05 + random() * .55;
    while (!s.result && s.elapsed < 400) {
      advance(s, .05 + random() * .85, random() < duty);
    }
    if (!s.result) continue;
    if (s.result === 'rough') rough++;
    else soft++;
    if (s.rescues) assisted++;
    worst = Math.max(worst, s.speed);
    assert.ok(s.speed >= 0 && s.speed <= MOON.rough, `trial ${trial}: ${s.speed}`);
  }
  assert.ok(soft > 0 && rough > 0 && assisted > 0);
  t.diagnostic(JSON.stringify({soft, rough, assisted, worst}));
});

test('L06 • continuous thrust anticipates residual acceleration at the 210 m ceiling', () => {
  const s = createDescent();
  let peak = 0;
  for (let i = 0; i < 60 / STEP; i++) {
    advance(s, STEP, true);
    peak = Math.max(peak, s.height);
  }
  assert.ok(peak > 209 && peak <= 210);
  s.auto = true;
  advance(s, 45);
  assert.equal(s.result, 'soft');
});

test('L07 • mean local sky, lunar curvature and shared vacuum fall calculations', () => {
  near(gravity(), 1.6242, .00005);
  near(gravity(150), 1.6239, .00005);
  near(sky.azimuth, 268.45, .005);
  near(sky.elevation, 66.41, .005);
  near(sky.distanceKm, 382807, .5);
  near(sky.diameter, 1.907, .0005);
  near(sky.moonDiameter, .527, .0005);
  near(sky.ratio, 3.62, .005);
  near(sky.lit, .611, .0005);
  near(sky.horizon, 2.64, .005);
  near(sky.shadowRatio, 5.24, .005);
  near(sky.moonDrop, 1.569, .0005);
  near(sky.earthDrop, .638, .0005);
});

test('Approach follows the morning meridian and preserves portrait and landscape fields of view', () => {
  for (const [u, height, distance] of [[0, 2172, 1213], [.45, 993, 719], [.8, 33, 70], [1, 2.6, 0]]) {
    const position = approach(u);
    near(position.heightKm, height, .5);
    near(position.distanceKm, distance, .5);
    assert.equal(position.longitude, MOON.longitude);
  }
  assert.equal(approach(1).latitude, MOON.latitude);
  assert.equal(fov(390 / 844), 72);
  assert.equal(fov(844 / 390), 50);
});

test('Speed guidance distinguishes a normal descent from a late burn', () => {
  near(recommended(20), 3.4, 1e-6);
  assert.equal(recommended(150), 12);
  assert.equal(speedBand(createDescent()), 'green');
  assert.equal(speedBand({height: 50, speed: 10}), 'yellow');
  assert.equal(speedBand({height: 50, speed: 17}), 'red');
  assert.equal(speedBand({height: 10, speed: 2.6}), 'red');
});
