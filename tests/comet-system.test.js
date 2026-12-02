import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import {
  COMET_CONFIG, cometActivity, cometOrbitPoint, cometTimeForTrueAnomaly,
  createCometSample, createCometSystem, sampleCometAt,
} from '../src/comet-system.js';

const radians = degrees => degrees * Math.PI / 180;
function near(actual, expected, epsilon = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} differs from ${expected}`);
}
function vectorNear(actual, expected, epsilon = 1e-9) {
  assert.ok(actual.distanceTo(expected) <= epsilon, `${actual.toArray()} differs from ${expected.toArray()}`);
}

test('comet follows a Sun-focused tilted ellipse with exact distance and Kepler residual', () => {
  const { semiMajorAxis: a, eccentricity: e, period } = COMET_CONFIG;
  const rotation = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), radians(42))
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), radians(90)));
  const inverse = rotation.clone().invert();
  for (let index = 0; index <= 1000; index++) {
    const sample = sampleCometAt(period * index / 1000);
    const position = sample.center.clone().applyQuaternion(inverse);
    const b = a * Math.sqrt(1 - e * e);
    near((position.x + a * e) ** 2 / a ** 2 + position.z ** 2 / b ** 2, 1, 2e-12);
    near(position.y, 0, 2e-12);
    near(sample.eccentricAnomaly - e * Math.sin(sample.eccentricAnomaly), sample.meanAnomaly, 1e-10);
    near(sample.center.dot(sample.normal), 0, 2e-12);
    near(sample.normal.length(), 1);
    assert.ok(sample.distance >= COMET_CONFIG.perihelion - 1e-10);
    assert.ok(sample.distance <= COMET_CONFIG.aphelion + 1e-10);
  }
  near(sampleCometAt(0).distance, 22.68);
  near(sampleCometAt(period / 2).distance, 2.52);
  vectorNear(cometOrbitPoint(0), sampleCometAt(period / 2).center);
  vectorNear(cometOrbitPoint(.5), sampleCometAt(0).center);
});

test('comet analytic velocity agrees with independent time differences and display rate', () => {
  const system = createCometSystem();
  const h = .001;
  for (const time of [0, 1, 45, 85.316, 89.5, 90, 93.343, 135, 179.9]) {
    const sample = sampleCometAt(time);
    const derivative = sampleCometAt(time + h).center
      .sub(sampleCometAt(time - h).center).divideScalar(2 * h);
    vectorNear(sample.baseVelocity, derivative, .0001);
    for (const rate of [0, 1, 4]) {
      const displayed = system.sample(time, rate);
      vectorNear(displayed.center, sample.center);
      vectorNear(displayed.baseVelocity, sample.baseVelocity);
      vectorNear(displayed.velocity, sample.baseVelocity.clone().multiplyScalar(rate));
      vectorNear(displayed.heading, sample.heading);
    }
  }
  near(sampleCometAt(90).baseVelocity.length() / sampleCometAt(0).baseVelocity.length(), 9);
});

test('true-anomaly presets expose inbound, perpendicular perihelion and outbound directions', () => {
  const expected = [
    [-180, 0, 22.68, 90],
    [-90, 85.316, 4.536, 128.6598],
    [0, 90, 2.52, 90],
    [75, 93.343, 3.75789, 57.3726],
    [90, 94.684, 4.536, 51.3402],
    [180, 180, 22.68, 90],
  ];
  for (const [angle, time, distance, directionAngle] of expected) {
    const sampledTime = cometTimeForTrueAnomaly(radians(angle));
    const sample = sampleCometAt(sampledTime);
    near(sampledTime, time, .001);
    near(sample.distance, distance, .0001);
    near(sample.directionAngleDeg, directionAngle, .001);
    vectorNear(sample.out, sample.center.clone().normalize());
    vectorNear(sample.heading, sample.baseVelocity.clone().normalize());
  }
  assert.ok(sampleCometAt(cometTimeForTrueAnomaly(radians(-90))).out
    .dot(sampleCometAt(cometTimeForTrueAnomaly(radians(-90))).heading) < 0);
  assert.ok(sampleCometAt(cometTimeForTrueAnomaly(radians(75))).out
    .dot(sampleCometAt(cometTimeForTrueAnomaly(radians(75))).heading) > 0);
});

test('history samples, repeated seeks and long or negative time do not change live state', () => {
  const system = createCometSystem();
  const state = system.sample(93.343, 4);
  const references = Object.fromEntries(['center', 'baseVelocity', 'velocity', 'out', 'heading', 'normal']
    .map(key => [key, state[key]]));
  const saved = Object.fromEntries(Object.entries(references).map(([key, value]) => [key, value.clone()]));
  const output = createCometSample();
  assert.equal(system.sampleAt(-4.5, output), output);
  for (const key of Object.keys(references)) {
    assert.equal(state[key], references[key]);
    vectorNear(state[key], saved[key], 0);
  }
  for (const time of [-1e9, -180, -4.5, 0, 45, 90, 93.343, 180, 1e9]) {
    const first = sampleCometAt(time);
    const shifted = sampleCometAt(time + COMET_CONFIG.period);
    vectorNear(first.center, shifted.center, 2e-12);
    vectorNear(first.baseVelocity, shifted.baseVelocity, 2e-12);
    system.sample(time);
    system.sample(90);
    vectorNear(system.sample(time).center, first.center, 0);
  }
});

test('activity is bounded and continuous and invalid updates retain a usable live sample', () => {
  const q = COMET_CONFIG.perihelion;
  near(cometActivity(q), 1);
  near(cometActivity(3.2 * q), 0);
  near(cometActivity(COMET_CONFIG.aphelion), 0);
  near(cometActivity(4.536), .741, .001);
  for (let index = 1; index <= 100; index++) {
    assert.ok(cometActivity(q * index / 10) <= cometActivity(q * (index - 1) / 10));
  }
  const system = createCometSystem();
  const position = system.state.center.clone();
  assert.equal(system.sample(Number.NaN), system.state);
  assert.equal(system.sample(3, Infinity), system.state);
  vectorNear(system.state.center, position, 0);
  assert.equal(system.diagnostics.rejectedSamples, 2);
  assert.throws(() => sampleCometAt(Infinity), RangeError);
  assert.throws(() => cometTimeForTrueAnomaly(NaN), RangeError);
  assert.throws(() => cometOrbitPoint(NaN), RangeError);
  assert.throws(() => cometActivity(-1), RangeError);
});
