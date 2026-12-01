import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createSolarActivity, prominencePoint } from '../src/solar-activity.js';

const close = (a, b, tolerance = 1e-10) => assert.ok(Math.abs(a - b) < tolerance, `${a} differs from ${b}`);
const advance = (model, seconds, rate = 1) => {
  for (let i = 0; i < Math.round(seconds / .01); i++) model.advance(.01, { playing: true, timeScale: rate });
};

test('seeded regions retain their local anchors and exact endpoints over time', () => {
  const model = createSolarActivity();
  const repeated = createSolarActivity();
  const changed = createSolarActivity({ seed: 42 });
  assert.deepEqual(model.regions, repeated.regions);
  assert.notDeepEqual(model.regions, changed.regions);
  const saved = model.regions.map(region => region.footpointDirs.map(point => point.toArray()));
  for (const region of model.regions) {
    close(region.centerDir.length(), 1);
    close(region.footpointDirs[0].length(), 1);
    const span = region.footpointDirs[0].angleTo(region.footpointDirs[1]);
    assert.ok(span >= 12 * Math.PI / 180 && span <= 28 * Math.PI / 180);
    for (const radius of [1.5, 3]) {
      assert.ok(prominencePoint(region, 0, radius).distanceTo(region.footpointDirs[0].clone().multiplyScalar(radius)) < 1e-12);
      assert.ok(prominencePoint(region, 1, radius).distanceTo(region.footpointDirs[1].clone().multiplyScalar(radius)) < 1e-12);
      close(prominencePoint(region, .5, radius).length(), radius * (1 + region.loopHeightR));
      assert.ok(prominencePoint(region, .25, radius).length() > radius);
    }
  }
  advance(model, 10);
  assert.deepEqual(model.regions.map(region => region.footpointDirs.map(point => point.toArray())), saved);
  const target = new Vector3();
  assert.equal(prominencePoint(model.regions[0], .2, 1.5, target), target);
});

test('solar time respects pause and animation while hidden effects keep their phase', () => {
  const model = createSolarActivity();
  const originalOptions = model.options;
  model.advance(.5, { timeScale: 4 });
  close(model.time, .2);
  model.advance(.05, { playing: false, timeScale: 4 });
  model.advance(.05, { timeScale: 0 });
  model.advance(NaN); model.advance(-.1); model.advance(.01, { timeScale: Infinity });
  close(model.time, .2);
  model.setOptions({ enabled: false });
  model.advance(.05);
  close(model.time, .25);
  model.setOptions({ animate: false });
  model.advance(.05);
  close(model.time, .25);
  assert.equal(model.options, originalOptions);
  model.setOptions({ intensity: 'active', quality: 'ultra' });
  assert.equal(model.sample().regionCount, 4);
  model.setOptions({ quality: 'standard' });
  assert.equal(model.sample().regionCount, 2);
  model.setOptions({ quality: 'invalid', intensity: 3, surface: null });
  assert.equal(model.options.quality, 'standard');
  assert.equal(model.options.intensity, 'active');
  assert.equal(model.options.surface, true);
});

test('flare runs a smooth four-second sequence and can restart, replace, stop and seek', () => {
  const model = createSolarActivity();
  model.startDemo('flare', 99);
  assert.equal(model.demo.regionIndex, 1);
  assert.equal(model.demo.phase, 'rise'); close(model.demo.intensity, 0);
  advance(model, .1);
  assert.ok(model.demo.intensity > 0 && model.demo.intensity < 1);
  advance(model, .25);
  close(model.demo.intensity, 1);
  advance(model, .2);
  assert.equal(model.demo.phase, 'peak');
  advance(model, .55);
  assert.equal(model.demo.phase, 'fade');
  advance(model, 2.9);
  assert.equal(model.demo.phase, 'ended'); close(model.demo.intensity, 0);
  model.startDemo('cme');
  assert.equal(model.demo.type, 'cme'); close(model.demo.progress, 0);
  advance(model, 2);
  assert.ok(model.demo.progress > .2);
  model.startDemo('cme'); close(model.demo.progress, 0);
  model.stopDemo(); assert.equal(model.demo, null);
  model.startDemo('flare'); model.seek(12);
  assert.equal(model.time, 12); assert.equal(model.demo, null);
  model.seek(3); model.seek(12);
  close(model.time, 12);
  model.seek(-5); close(model.time, 0);
  model.seek(NaN); close(model.time, 0);
});

test('equal simulated times produce the same demo state across frame rates', () => {
  function run(fps) {
    const model = createSolarActivity(); model.startDemo('flare');
    for (let i = 0; i < fps * 2; i++) model.advance(1 / fps);
    return { time: model.time, ...model.demo };
  }
  const expected = run(120);
  for (const fps of [30, 60]) {
    const state = run(fps);
    close(state.time, expected.time); close(state.intensity, expected.intensity);
    close(state.progress, expected.progress); assert.equal(state.phase, expected.phase);
  }
});

test('accepted demo restarts have distinct IDs even while scene time is paused', () => {
  const model = createSolarActivity();
  const first = model.startDemo('flare').runId;
  assert.equal(model.startDemo('flare').runId, first + 1);
  assert.equal(model.startDemo('cme').runId, first + 2);
  model.startDemo('unknown');
  assert.equal(model.demo.runId, first + 2);
  model.stopDemo(); model.seek(0);
  assert.equal(model.startDemo('flare').runId, first + 3);
});
