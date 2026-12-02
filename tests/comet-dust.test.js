import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import {
  COMET_CONFIG, cometTimeForTrueAnomaly, createCometSystem, sampleCometAt,
} from '../src/comet-system.js';
import {
  COMET_DUST_CONFIG, createCometDustModel, createCometDustSample, sampleDustPoint,
} from '../src/comet-dust-model.js';

const radians = degrees => degrees * Math.PI / 180;
function vectorNear(actual, expected, epsilon = 1e-9) {
  assert.ok(actual.distanceTo(expected) <= epsilon, `${actual.toArray()} differs from ${expected.toArray()}`);
}

test('dust starts at the sampled nucleus and uses its historical velocity with radiation pressure', () => {
  for (const time of [-2, 0, 85.316, 90, 93.343, 180]) {
    for (const beta of COMET_DUST_CONFIG.betas) {
      vectorNear(sampleDustPoint(time, 0, beta), sampleCometAt(time).center, 0);
      const age = .001;
      const noPressure = sampleDustPoint(time, age, 0, new Vector3(), { steps: 64, ejectionSpeed: 0 });
      vectorNear(noPressure, sampleCometAt(time).center, 1e-9);
    }
  }
  const time = cometTimeForTrueAnomaly(radians(75));
  const small = sampleDustPoint(time, 4.5, .8, new Vector3(), { ejectionSpeed: 0 });
  const large = sampleDustPoint(time, 4.5, .15, new Vector3(), { ejectionSpeed: 0 });
  assert.ok(small.distanceTo(sampleCometAt(time).center) > large.distanceTo(sampleCometAt(time).center));
  assert.ok(small.length() > large.length());
});

test('twenty-step dust integration converges against the higher resolution model', () => {
  const coarse = new Vector3();
  const fine = new Vector3();
  let maximum = 0;
  for (const angle of [-90, 0, 75, 90]) {
    const time = cometTimeForTrueAnomaly(radians(angle));
    for (const beta of COMET_DUST_CONFIG.betas) {
      for (let index = 0; index <= 24; index++) {
        const age = COMET_DUST_CONFIG.maxAge * index / 24;
        sampleDustPoint(time, age, beta, coarse, { steps: 20, seed: 19 });
        sampleDustPoint(time, age, beta, fine, { steps: 64, seed: 19 });
        maximum = Math.max(maximum, coarse.distanceTo(fine));
      }
    }
  }
  assert.ok(maximum < .01, `Dust integration deviation ${maximum} U`);
});

test('dust is periodic across history boundaries and independent of live display rate', () => {
  const system = createCometSystem();
  const dust = createCometDustModel({ system });
  const current = system.sample(93.343, 4);
  const position = current.center.clone();
  const originalVelocity = current.velocity.clone();
  for (const time of [-181, -1, 0, 90, 93.343, 180]) {
    const first = dust.samplePoint(time, 4.5, .45, new Vector3(), { seed: 12 });
    const second = dust.samplePoint(time + COMET_CONFIG.period, 4.5, .45, new Vector3(), { seed: 12 });
    vectorNear(first, second, 1e-12);
    assert.ok(first.toArray().every(Number.isFinite));
  }
  vectorNear(current.center, position, 0);
  vectorNear(current.velocity, originalVelocity, 0);
  const moving = dust.samplePoint(93.343, 4.5, .45);
  system.sample(93.343, 0);
  vectorNear(dust.samplePoint(93.343, 4.5, .45), moving, 0);
});

test('dust grid reuses arrays, retains shared mobile IDs and fades to zero in the far orbit', () => {
  const model = createCometDustModel();
  const desktop = model.sample(93.343);
  assert.equal(desktop.count, 72);
  assert.equal(desktop.ageCount, 24);
  const references = Object.fromEntries(['positions', 'alphas', 'ages', 'betas', 'sampleIds']
    .map(key => [key, desktop[key]]));
  const byId = new Map();
  for (let index = 0; index < desktop.count; index++) {
    byId.set(desktop.sampleIds[index], Array.from(desktop.positions.slice(index * 3, index * 3 + 3)));
  }
  const mobile = model.sample(93.343, { mobile: true });
  assert.equal(mobile.count, 48);
  for (const [key, array] of Object.entries(references)) assert.equal(mobile[key], array);
  for (let index = 0; index < mobile.count; index++) {
    assert.deepEqual(Array.from(mobile.positions.slice(index * 3, index * 3 + 3)), byId.get(mobile.sampleIds[index]));
    assert.ok(mobile.alphas[index] >= 0 && mobile.alphas[index] <= 1);
  }
  const output = createCometDustSample();
  assert.equal(model.sample(0, {}, output), output);
  assert.ok(output.alphas.every(alpha => alpha === 0));
  const first = model.sample(93.343, {}, output).positions.slice();
  model.sample(90);
  assert.deepEqual(model.sample(93.343, {}, output).positions, first);
  assert.throws(() => model.samplePoint(0, -1, .45), RangeError);
  assert.throws(() => model.samplePoint(0, 1, 2), RangeError);
  assert.throws(() => model.samplePoint(0, 1, .45, new Vector3(), { steps: 0 }), RangeError);
});
