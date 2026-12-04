import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createFlight, FLIGHT_SPEED_PROFILES, measureApproach, STEP } from '../src/flight.js';

const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const sample = () => [
  { id: 'earth', parentId: 'sun', center: v(5), radius: .125, velocity: v() },
  { id: 'moon', parentId: 'earth', center: v(5.3), orbitRadius: .3, radius: .03375, velocity: v() },
  { id: 'arrokoth', parentId: 'sun', center: v(27), radius: .04, velocity: v() },
];

function openFlight(profile) {
  const bodies = sample();
  const flight = createFlight();
  flight.spawn(bodies);
  // Isolate the deterministic outer physics trial from the ordinary Earth spawn.
  flight.position.set(20, 0, 0);
  flight.velocity.set(0, 0, 0);
  flight.setTarget('arrokoth');
  flight.setSpeedProfile(profile);
  return { flight, bodies };
}

function advance(f, bodies, seconds, axes, hz = 120) {
  for (let i = 0; i < Math.round(seconds * hz); i++) f.update(1 / hz, bodies, axes);
}

test('outer speed selection limits commanded velocity but does not mutate position or velocity', () => {
  const { flight, bodies } = openFlight('rapid');
  advance(flight, bodies, 1, { forward: 1 });
  const before = flight.position.clone(), speed = flight.velocity.clone(), rotation = flight.quaternion.clone();
  flight.setSpeedProfile('precision');
  assert.equal(flight.position.distanceTo(before), 0);
  assert.equal(flight.velocity.distanceTo(speed), 0);
  assert.ok(flight.quaternion.angleTo(rotation) < 1e-7);
  advance(flight, bodies, 2, { forward: 1 });
  assert.ok(flight.velocity.length() <= FLIGHT_SPEED_PROFILES.precision.forward + 1e-8);
  flight.setSpeedProfile(null);
  assert.equal(flight.speedProfile, null);
  advance(flight, bodies, 1, { forward: 1 });
  assert.ok(flight.velocity.length() > 0.5);
});

test('brake overrides held input via the same bounded step and releases back to manual control', () => {
  const { flight, bodies } = openFlight('explore');
  advance(flight, bodies, 1.5, { forward: 1 });
  const speed = flight.velocity.length();
  flight.update(STEP, bodies, { forward: 1, turn: 1, lift: 1, brake: true });
  assert.ok(flight.velocity.length() < speed && flight.velocity.length() > 0);
  advance(flight, bodies, 1, { forward: 1, turn: 1, lift: 1, brake: true });
  assert.ok(flight.velocity.length() < 1e-8);
  advance(flight, bodies, .5, { forward: 1 });
  assert.ok(flight.velocity.length() > 0);
});

test('outer speed profile is stable across 30, 60 and 120 Hz render loops', () => {
  function run(hz) {
    const { flight, bodies } = openFlight('explore');
    advance(flight, bodies, 3, { forward: 1, lift: .5, turn: .2 }, hz);
    advance(flight, bodies, 2, { forward: 1, brake: true }, hz);
    return flight;
  }
  const actual = run(120);
  for (const hz of [30, 60]) {
    const other = run(hz);
    assert.ok(other.position.distanceTo(actual.position) < 1e-5);
    assert.ok(other.velocity.distanceTo(actual.velocity) < 1e-5);
    assert.equal(other.canObserve, actual.canObserve);
  }
});

test('signed closing speed, target-frame speed, stopping distance and warnings are finite', () => {
  const target = { center: v(), speed: v(1), radius: .04 };
  const towards = measureApproach(v(.4), v(-1), target, 2);
  assert.equal(towards.signedClosing, 2);
  assert.equal(towards.relativeSpeed, 2);
  assert.equal(towards.brakeDistance, 1);
  assert.ok(Math.abs(towards.clearance - .347) < 1e-10);
  assert.equal(towards.warning, 'brake');
  const away = measureApproach(v(.4), v(2), target, 2);
  assert.equal(away.signedClosing, -1);
  assert.equal(away.brakeDistance, 0);
  assert.equal(away.warning, null);
  const lateral = measureApproach(v(.06), v(1, .2), target, .3);
  assert.equal(lateral.relativeSpeed, .2);
  assert.equal(lateral.warning, 'lateral');
  assert.equal(measureApproach(v(), v(), target, 2), null);
  assert.equal(measureApproach(v(.4), v(), target, 0), null);
  assert.equal(measureApproach(v(.4), v(NaN), target, 2), null);
});

test('the highest profile still uses the existing swept protection of the target', () => {
  const { flight, bodies } = openFlight('rapid');
  flight.position.set(26.5, 0, 0);
  flight.velocity.set(50, 0, 0);
  flight.update(.05, bodies, { forward: 1 });
  assert.ok(flight.position.distanceTo(bodies[2].center) >= .04 + .004 + .009 - 1e-8);
  assert.ok(Number.isFinite(flight.approachMetrics?.surfaceDistance));
});
