import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createFlight, STEP } from '../src/flight.js';
import { createPlutoSystem } from '../src/pluto-system.js';

function fixture() {
  const model = createPlutoSystem();
  const shared = { id: 'pluto-charon', center: model.state.center, velocity: model.state.velocity,
    innerRadius: .50, outerRadius: .65 };
  const bodies = [
    { id: 'earth', parentId: 'sun', radius: .125, center: new Vector3(5.25, 0, 0), velocity: new Vector3() },
    { id: 'moon', parentId: 'earth', radius: .03375, orbitRadius: .3,
      center: new Vector3(5.55, 0, 0), velocity: new Vector3() },
    ...['pluto', 'charon'].map(id => ({ id, parentId: id === 'pluto' ? 'sun' : 'pluto',
      radius: model.state[id].radius, center: model.state[id].center, velocity: model.state[id].velocity,
      orbitRadius: id === 'charon' ? .38 : 24, system: shared })),
  ];
  const flight = createFlight();
  flight.spawn(bodies);
  return { model, shared, bodies, flight };
}

test('shared-system reference stays independent of selecting Pluto or Charon at 1× and 4×', () => {
  function run(rate, switchTarget) {
    const { model, bodies, flight } = fixture();
    model.sample(17, rate);
    flight.position.copy(model.state.center).add(new Vector3(0, .22, 0));
    flight.velocity.copy(model.state.velocity);
    flight.resetSamples();
    flight.setTarget('pluto');
    for (let frame = 1; frame <= 120; frame++) {
      model.sample(17 + frame * STEP * rate, rate);
      if (switchTarget && frame === 60) flight.setTarget('charon');
      flight.update(STEP, bodies);
    }
    return { position: flight.position.clone(), velocity: flight.velocity.clone() };
  }
  for (const rate of [1, 4]) {
    const constant = run(rate, false), switched = run(rate, true);
    assert.equal(constant.position.distanceTo(switched.position), 0);
    assert.equal(constant.velocity.distanceTo(switched.velocity), 0);
    assert.ok(Number.isFinite(switched.velocity.length()));
  }
});

test('Charon observation follows tilted barycentric motion through pause, 4× and short frames', () => {
  const { model, bodies, flight } = fixture();
  model.sample(0, 0);
  flight.position.copy(model.state.charon.center).add(new Vector3(0, .032, 0));
  flight.velocity.set(0, 0, 0);
  flight.setTarget('charon');
  flight.resetSamples();
  for (let frame = 0; frame < 60; frame++) flight.update(STEP, bodies);
  assert.equal(flight.canObserve, true);
  assert.equal(flight.toggleObserve(), true);
  const offset = flight.position.clone().sub(model.state.charon.center);
  let simulationTime = 0;
  for (const rate of [1, 0, 4, 1]) {
    for (let frame = 0; frame < 150; frame++) {
      const dt = [1 / 240, 1 / 144, 1 / 60, .031][frame % 4];
      simulationTime += dt * rate;
      model.sample(simulationTime, rate);
      flight.update(dt, bodies, {}, frame === 0);
      assert.ok(flight.position.clone().sub(model.state.charon.center).distanceTo(offset) < 1e-8);
      assert.ok(flight.velocity.distanceTo(model.state.charon.velocity) < 1e-8);
    }
  }
  const beforeRelease = flight.position.clone();
  flight.update(0, bodies, { turn: 1 });
  assert.equal(flight.anchorId, null);
  assert.equal(flight.position.distanceTo(beforeRelease), 0);
});

test('shared-center influence eases at its outer boundary and leaves the gap between bodies flyable', () => {
  const speeds = [];
  for (const distance of [.49, .50, .525, .575, .625, .65, .66]) {
    const { model, shared, bodies, flight } = fixture();
    model.sample(0, 0);
    shared.velocity.set(0, 0, -.2);
    for (const body of bodies.slice(2)) body.velocity.copy(shared.velocity);
    flight.position.copy(shared.center).y += distance;
    flight.velocity.set(0, 0, 0);
    flight.resetSamples();
    flight.update(STEP, bodies);
    speeds.push(-flight.velocity.z);
  }
  assert.equal(speeds[0], speeds[1]);
  for (let i = 1; i < speeds.length; i++) assert.ok(speeds[i] <= speeds[i - 1]);
  assert.ok(Math.abs(speeds.at(-1)) < 1e-12);
  assert.ok(Math.abs(speeds.at(-2)) < 1e-12);

  const { model, bodies, flight } = fixture();
  model.sample(0, 0);
  const midpoint = model.state.pluto.center.clone().add(model.state.charon.center).multiplyScalar(.5);
  flight.position.copy(midpoint).z += .2;
  flight.velocity.set(0, 0, 0);
  flight.resetSamples();
  const destination = midpoint.clone().add(new Vector3(0, 0, -.3));
  for (let frame = 0; frame < 2400 && flight.position.z >= midpoint.z - .2; frame++) {
    const toGoal = destination.clone().sub(flight.position);
    const error = Math.atan2(-toGoal.x, -toGoal.z) - flight.heading;
    const angle = Math.atan2(Math.sin(error), Math.cos(error));
    flight.update(STEP, bodies, { turn: Math.abs(angle) > .015 ? -Math.sign(angle) : 0,
      forward: Math.abs(angle) < .05 ? 1 : 0 });
    for (const body of bodies.slice(2)) {
      assert.ok(flight.position.distanceTo(body.center) >= body.radius + .013);
    }
  }
  assert.ok(flight.position.z < midpoint.z - .2);
  assert.equal(flight.cameraArmFraction(midpoint.clone().add(new Vector3(0, 0, .2)),
    midpoint.clone().add(new Vector3(0, 0, -.2))), 1);
});
