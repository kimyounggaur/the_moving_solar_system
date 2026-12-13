import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Vector3 } from 'three';
import { BODIES, K } from '../src/data.js';
import { createFlight, STEP } from '../src/flight.js';
import { createFlightBodies, orbitAngularSpeed } from '../src/flight-bodies.js';
import { createCometSystem } from '../src/comet-system.js';
import { createPlutoSystem } from '../src/pluto-system.js';

const definition = BODIES.find(body => body.id === 'comet');
const radius = .0225;

function fixture() {
  const world = new Group();
  const sun = new Group(), comet = new Group();
  world.add(sun, comet);
  const nodes = {
    sun: { cfg: BODIES.find(body => body.id === 'sun'), body: sun },
    comet: { cfg: definition, body: comet },
  };
  const model = createCometSystem();
  const registry = createFlightBodies(nodes, null, model);
  function seek(time) {
    const state = model.sample(time);
    comet.position.copy(state.center);
    world.updateMatrixWorld(true);
    return state;
  }
  return { nodes, model, registry, seek };
}

test('comet is a procedural educational target with a nucleus-only physical radius', () => {
  assert.ok(definition);
  assert.equal(definition.R * K, radius);
  assert.equal(definition.procedural, true);
  assert.equal(definition.texStd, undefined);
  assert.deepEqual(definition.tiers, []);
  assert.deepEqual(definition.highlights.map(point => point.id), ['comet-nucleus', 'comet-tails', 'comet-today']);
  assert.equal(orbitAngularSpeed(definition), 0);
  const { registry, nodes, seek } = fixture();
  seek(90);
  const body = registry.sample(1).find(entry => entry.id === 'comet');
  assert.equal(body.mesh, nodes.comet.body);
  assert.equal(body.radius, radius);
  assert.equal(body.parentId, 'sun');
  assert.equal(body.system, null);
});

test('comet registry velocity matches actual Kepler center motion and orbit rate', () => {
  const { registry, seek } = fixture();
  const dt = 1e-4;
  for (const time of [0, 45, 90, 93.343, 135]) {
    for (const rate of [0, 1, 4]) {
      const before = seek(time - dt * rate).center.clone();
      const after = seek(time + dt * rate).center.clone();
      const state = seek(time);
      const body = registry.sample(rate).find(entry => entry.id === 'comet');
      const derivative = after.sub(before).divideScalar(2 * dt);
      assert.ok(body.center.distanceTo(state.center) < 1e-12);
      assert.ok(body.velocity.distanceTo(derivative) < 1e-6, `time ${time}, rate ${rate}`);
      assert.ok(body.velocity.distanceTo(state.baseVelocity.clone().multiplyScalar(rate)) < 1e-12);
    }
  }
});

test('older registry callers without a comet sampler receive a finite stationary comet', () => {
  const { nodes, seek } = fixture();
  seek(90);
  const registry = createFlightBodies(nodes);
  for (const rate of [0, 1, 4]) {
    registry.sample(rate);
    const body = registry.byId.get('comet');
    assert.deepEqual(body.velocity.toArray(), [0, 0, 0]);
    assert.ok(body.center.distanceTo(nodes.comet.body.position) < 1e-12);
  }
});

test('paused comet can be approached and observed near perihelion and in distant phases', () => {
  const { registry, seek } = fixture();
  const standby = [
    { id: 'earth', parentId: 'sun', radius: .125, center: new Vector3(5.25, 0, 0), velocity: new Vector3() },
    { id: 'moon', parentId: 'earth', radius: .03375, center: new Vector3(5.55, 0, 0), velocity: new Vector3() },
  ];
  for (const time of [0, 45, 90, 93.343, 135]) {
    const state = seek(time);
    const bodies = [...standby, ...registry.sample(0)];
    const flight = createFlight();
    flight.spawn(bodies);
    flight.setTarget('comet');
    const normal = state.normal.clone().normalize();
    const park = state.center.clone().addScaledVector(normal, radius + .013 + .022);
    flight.position.copy(park);
    flight.velocity.set(0, 0, 0);
    flight.resetSamples();
    for (let i = 0; i < 60; i++) flight.update(STEP, bodies);
    assert.ok(flight.canObserve, `arrival at ${time}`);
    assert.ok(flight.toggleObserve());
    assert.equal(flight.anchorId, 'comet');
    assert.ok(flight.position.distanceTo(park) < 1e-9);
  }
});


test('the real comet and Pluto/Charon paths retain protective clearance across ten comet periods', () => {
  const comet = createCometSystem();
  const binary = createPlutoSystem();
  const protection = body => body.radius + .009 + Math.max(.004, .06 * body.radius);
  const minimum = { pluto: Infinity, charon: Infinity };
  for (let step = 0; step <= 72000; step++) {
    const time = step * .025;
    const source = comet.sample(time);
    const destination = binary.sample(time);
    for (const body of [destination.pluto, destination.charon]) {
      const clearance = source.center.distanceTo(body.center) - protection(source) - protection(body);
      assert.ok(clearance > 0, `${body.id}/comet overlap at ${time}`);
      minimum[body.id] = Math.min(minimum[body.id], clearance);
    }
  }
  assert.ok(minimum.pluto > 14);
  assert.ok(minimum.charon > 13.5);
});
