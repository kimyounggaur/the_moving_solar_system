import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createFlight, STEP } from '../src/flight.js';
import { createArrokothFlightBody } from '../src/kuiper-data.js';
import { resolveKuiperEntry } from '../src/kuiper-warp-destination.js';

const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
function setup() {
  const bodies = [
    { id: 'sun', center: v(), radius: .5, velocity: v() },
    { id: 'earth', center: v(5.25), radius: .125, velocity: v(), parentId: 'sun' },
    { id: 'moon', center: v(5.55), radius: .03375, velocity: v(), parentId: 'earth', orbitRadius: .3 },
    createArrokothFlightBody(),
  ];
  const flight = createFlight();
  flight.spawn(bodies);
  const entry = resolveKuiperEntry({ sun: bodies[0].center, target: bodies[3].center, bodies });
  assert.equal(entry.ready, true);
  return { flight, bodies, entry };
}

test('KW08/KW12: atomic waypoint arrival retains the same ship, target/profile, and resumes at the new pose', () => {
  for (const hz of [30, 60, 120]) {
    const { flight, bodies, entry } = setup();
    const { position, velocity, quaternion } = flight;
    bodies[1].velocity.set(0, 0, 1);
    flight.setSpeedProfile('precision');
    flight.update(STEP / 3, bodies, { forward: 1, turn: 1 });
    assert.notEqual(flight.yawRate, 0);
    assert.equal(flight.arriveAtWaypoint({ ...entry, bodies }), true);
    assert.equal(flight.targetId, 'moon');
    assert.equal(flight.speedProfile, 'precision');
    assert.equal(flight.position, position);
    assert.equal(flight.velocity, velocity);
    assert.equal(flight.quaternion, quaternion);
    assert.equal(position.distanceTo(entry.position), 0);
    assert.equal(velocity.length(), 0);
    assert.equal(flight.yawRate, 0);
    assert.ok(v(0, 0, -1).applyQuaternion(quaternion).distanceTo(entry.forward) < 1e-8);
    assert.equal(flight.canObserve, false);
    assert.ok(flight.clearance > 1);
    flight.update(1 / hz, bodies);
    assert.equal(position.distanceTo(entry.position), 0);
    assert.equal(velocity.length(), 0);
    flight.position.x = NaN;
    assert.equal(flight.update(1 / hz, bodies), 'recovered');
    assert.equal(position.distanceTo(entry.position), 0);
    const before = position.clone();
    flight.update(1 / hz, bodies, { forward: 1 });
    assert.ok(position.distanceTo(before) > 0);
  }
});

test('KW09: parked observation stays parked, with its exact arrival orientation and no old anchor', () => {
  const { flight, bodies, entry } = setup();
  flight.position.copy(bodies[2].center).add(v(0, .06));
  for (let i = 0; i < 60; i++) flight.update(STEP, bodies);
  assert.equal(flight.toggleObserve(), true);
  assert.equal(flight.anchorId, 'moon');
  flight.setParked(true);
  assert.equal(flight.arriveAtWaypoint({ ...entry, bodies }), true);
  assert.equal(flight.anchorId, null);
  assert.equal(flight.parked, true);
  const orientation = flight.quaternion.clone();
  flight.update(STEP, bodies, { forward: 1 });
  assert.equal(flight.position.distanceTo(entry.position), 0);
  assert.ok(flight.quaternion.angleTo(orientation) < 1e-7);
});

test('KW04/KW06: unsafe or invalid arrival does not alter the old ship or recovery pose', () => {
  const { flight, bodies, entry } = setup();
  flight.update(STEP, bodies, { forward: 1 });
  const position = flight.position.clone(), velocity = flight.velocity.clone(), orientation = flight.quaternion.clone();
  const blocked = [...bodies, { id: 'obstacle', center: entry.position, radius: .1, velocity: v() }];
  assert.equal(flight.arriveAtWaypoint({ ...entry, bodies: blocked }), false);
  assert.equal(flight.arriveAtWaypoint({ ...entry, forward: v(), bodies }), false);
  assert.equal(flight.arriveAtWaypoint({ ...entry, position: v(NaN), bodies }), false);
  assert.equal(flight.position.distanceTo(position), 0);
  assert.equal(flight.velocity.distanceTo(velocity), 0);
  assert.ok(flight.quaternion.angleTo(orientation) < 1e-7);
  flight.position.x = NaN;
  assert.equal(flight.update(STEP, bodies), 'recovered');
  assert.equal(flight.position.distanceTo(position), 0);
});
