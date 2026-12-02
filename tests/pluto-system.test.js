import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { BODIES, K, ORBIT_T } from '../src/data.js';
import { PLUTO_CONFIG, createPlutoSystem, plutoBinaryOrbitPoint, plutoOrbitPoint } from '../src/pluto-system.js';

const close = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) < tolerance, `${a} differs from ${b}`);
const vecClose = (a, b, tolerance = 1e-9) => assert.ok(a.distanceTo(b) < tolerance, `${a.toArray()} differs from ${b.toArray()}`);
const times = [0, 15, 30, 60, 180, 412.5, 825];
let seed = 20261201;
for (let i = 0; i < 40; i++) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  times.push(seed / 4294967296 * 825);
}

test('binary preserves separation, mass-weighted position and velocity at fixed and seeded times', () => {
  const model = createPlutoSystem();
  const q = PLUTO_CONFIG.massRatio;
  for (const time of times) {
    const state = model.sample(time, 4);
    close(state.pluto.center.distanceTo(state.charon.center), PLUTO_CONFIG.separation);
    vecClose(state.pluto.center.clone().addScaledVector(state.charon.center, q).divideScalar(1 + q), state.center);
    vecClose(state.pluto.velocity.clone().addScaledVector(state.charon.velocity, q).divideScalar(1 + q), state.velocity);
    close(state.pluto.center.distanceTo(state.center), PLUTO_CONFIG.separation * PLUTO_CONFIG.charonMassFraction);
    close(state.charon.center.distanceTo(state.center), PLUTO_CONFIG.separation * (1 - PLUTO_CONFIG.charonMassFraction));
    assert.ok(state.pluto.center.distanceTo(state.center) > PLUTO_CONFIG.plutoRadius);
  }
});

test('all three velocity axes are true derivatives and are scaled exactly once', () => {
  const model = createPlutoSystem(), before = createPlutoSystem(), after = createPlutoSystem();
  const h = .0001;
  for (const time of times) {
    const left = before.sample(time - h), right = after.sample(time + h);
    for (const rate of [0, 1, 4]) {
      const state = model.sample(time, rate);
      for (const key of ['center', 'pluto', 'charon']) {
        const a = key === 'center' ? left : left[key];
        const b = key === 'center' ? right : right[key];
        const c = key === 'center' ? state : state[key];
        const derivative = b.center.clone().sub(a.center).multiplyScalar(rate / (2 * h));
        vecClose(c.velocity, derivative, 1e-5);
        vecClose(c.velocity, c.baseVelocity.clone().multiplyScalar(rate), 1e-12);
        if (rate === 0) close(c.velocity.length(), 0);
      }
    }
  }
  assert.ok(Math.abs(model.sample(0).velocity.y) > .001);
});

test('tidally locked +Z faces the companion and +Y follows the shared orbit normal', () => {
  const model = createPlutoSystem();
  for (const time of times) {
    const state = model.sample(time);
    for (const [body, companion] of [[state.pluto, state.charon], [state.charon, state.pluto]]) {
      const facing = new Vector3(0, 0, 1).applyQuaternion(body.quaternion);
      const desired = companion.center.clone().sub(body.center).normalize();
      assert.ok(facing.dot(desired) > .99999);
      vecClose(new Vector3(0, 1, 0).applyQuaternion(body.quaternion), state.normal, 1e-12);
      close(body.quaternion.length(), 1, 1e-12);
    }
  }
});

test('absolute samples retain buffers, seek deterministically and ignore invalid inputs', () => {
  const model = createPlutoSystem();
  const initial = model.state;
  const refs = [initial.center, initial.velocity, initial.normal, initial.pluto, initial.charon,
    initial.pluto.center, initial.pluto.velocity, initial.pluto.quaternion, initial.charon.center, initial.charon.quaternion];
  const targetTime = 12;
  model.sample(targetTime, 4);
  const expected = JSON.stringify(model.state);
  model.sample(800); model.sample(2); model.sample(targetTime, 4);
  assert.equal(JSON.stringify(model.state), expected);
  for (const [time, rate] of [[NaN, 1], [Infinity, 1], [1, Infinity], [undefined, 1]]) {
    assert.equal(model.sample(time, rate), initial);
    assert.equal(JSON.stringify(model.state), expected);
  }
  assert.equal(model.diagnostics.rejectedSamples, 4);
  assert.equal(model.state, initial);
  const currentRefs = [initial.center, initial.velocity, initial.normal, initial.pluto, initial.charon,
    initial.pluto.center, initial.pluto.velocity, initial.pluto.quaternion, initial.charon.center, initial.charon.quaternion];
  for (let index = 0; index < refs.length; index++) assert.equal(currentRefs[index], refs[index]);
  for (const fps of [30, 60, 120]) {
    const stepped = createPlutoSystem();
    for (let frame = 0; frame <= fps * targetTime; frame++) stepped.sample(frame / fps, 4);
    assert.equal(JSON.stringify(stepped.state), expected);
  }
  const fresh = createPlutoSystem();
  assert.equal(fresh.sample(NaN).time, 0);
  assert.ok(fresh.state.center.length() > 0);
});

test('orbit helpers match sampled ellipses and accept reusable result vectors', () => {
  const model = createPlutoSystem();
  const target = new Vector3();
  assert.equal(plutoOrbitPoint(0, target), target);
  vecClose(plutoOrbitPoint(0), plutoOrbitPoint(1), 1e-12);
  close(plutoOrbitPoint(0).length(), PLUTO_CONFIG.semiMajorAxis * (1 - PLUTO_CONFIG.eccentricity));
  close(plutoOrbitPoint(.5).length(), PLUTO_CONFIG.semiMajorAxis * (1 + PLUTO_CONFIG.eccentricity));
  for (const time of times) {
    const state = model.sample(time);
    for (const bodyId of ['pluto', 'charon']) {
      assert.equal(plutoBinaryOrbitPoint(bodyId, time / PLUTO_CONFIG.binaryPeriod, target), target);
      vecClose(target, state[bodyId].center.clone().sub(state.center), 1e-12);
    }
  }
});

test('825-second sweep clears Neptune and every existing planet with physical protection margins', () => {
  const model = createPlutoSystem();
  const existingPlanets = BODIES.filter(body => body.id !== 'sun' && !body.of && body.id !== 'pluto' && body.type !== 'comet');
  const planetPosition = new Vector3();
  let neptuneGap = Infinity;
  for (let step = 0; step <= 33000; step++) {
    const time = step * .025;
    const state = model.sample(time);
    for (const planet of existingPlanets) {
      const angle = 2 * Math.PI * time / (ORBIT_T[planet.id] * 2.5);
      planetPosition.set(Math.cos(angle), 0, -Math.sin(angle)).multiplyScalar(planet.orbitD * K);
      for (const body of [state.pluto, state.charon]) {
        const protectedRadius = body.radius + .009 + Math.max(.004, body.radius * .06);
        const gap = body.center.distanceTo(planetPosition) - planet.R * K - protectedRadius;
        assert.ok(gap > 0, `${planet.id}/${body.id} overlap at ${time}`);
        if (planet.id === 'neptune') neptuneGap = Math.min(neptuneGap, gap);
      }
    }
  }
  assert.ok(neptuneGap > 1, `Neptune surface clearance is ${neptuneGap} U`);
});
