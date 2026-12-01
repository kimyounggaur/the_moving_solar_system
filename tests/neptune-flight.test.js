import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BODIES, K } from '../src/data.js';
import { createFlightBodies } from '../src/flight-bodies.js';
import { createFlight, STEP } from '../src/flight.js';
import { createNeptuneRings, ringRadius } from '../src/neptune-rings.js';

function fixture(withRings) {
  const scene = new THREE.Group();
  const nodes = {};
  for (const id of ['earth', 'moon', 'saturn', 'neptune']) {
    const cfg = BODIES.find(body => body.id === id);
    const holder = new THREE.Group();
    holder.position.x = { earth: 5.25, moon: 5.55, saturn: 13, neptune: 19 }[id];
    scene.add(holder);
    const body = new THREE.Mesh(new THREE.SphereGeometry(cfg.R * K, 12, 8), new THREE.MeshStandardMaterial());
    holder.add(body);
    nodes[id] = { cfg, holder, body };
    if (id === 'saturn') {
      const tiltG = new THREE.Group();
      tiltG.rotation.z = THREE.MathUtils.degToRad(27);
      holder.add(tiltG);
      nodes.saturn.tiltG = tiltG;
    }
  }
  const neptune = nodes.neptune;
  const visuals = withRings ? createNeptuneRings({ radius: neptune.cfg.R * K, holder: neptune.holder, body: neptune.body }) : null;
  const registry = createFlightBodies(nodes);
  const bodies = registry.sample(0);
  const flight = createFlight();
  flight.spawn(bodies);
  flight.setTarget('neptune');
  const normal = new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), THREE.MathUtils.degToRad(28));
  return { registry, bodies, flight, visuals, normal };
}

test('Neptune visual bands leave registry radii and sphere-only collision trajectories unchanged', () => {
  const plain = fixture(false), visual = fixture(true);
  const plainNeptune = plain.registry.byId.get('neptune');
  const neptune = visual.registry.byId.get('neptune');
  assert.equal(neptune.radius, .3);
  assert.equal(neptune.ringNormal, null);
  assert.equal(neptune.cfg.ring, undefined);
  assert.ok(visual.registry.byId.get('saturn').ringNormal?.length() > .9999);
  assert.ok(neptune.center.equals(plainNeptune.center));

  const bandRadius = ringRadius(53200, neptune.radius);
  for (const fixture of [plain, visual]) {
    fixture.flight.position.copy(neptune.center).add(new THREE.Vector3(0, 0, bandRadius)).addScaledVector(fixture.normal, -.06);
    fixture.flight.velocity.set(0, 0, 0);
    fixture.flight.resetSamples();
  }
  const initialHeight = visual.flight.position.clone().sub(neptune.center).dot(visual.normal);
  assert.ok(initialHeight < 0);
  let crossedRadius = null;
  let minimumBodyDistance = Infinity;
  // Lift is the existing world-up control. Its positive projection on the
  // tilted ring normal carries the hull from below the band to above it.
  for (let i = 0; i < 240; i++) {
    const oldHeight = visual.flight.position.clone().sub(neptune.center).dot(visual.normal);
    plain.flight.update(STEP, plain.bodies, { lift: 1 });
    visual.flight.update(STEP, visual.bodies, { lift: 1 });
    assert.ok(visual.flight.position.distanceTo(plain.flight.position) < 1e-12);
    assert.ok(visual.flight.velocity.distanceTo(plain.flight.velocity) < 1e-12);
    const relative = visual.flight.position.clone().sub(neptune.center);
    const height = relative.dot(visual.normal);
    if (oldHeight < 0 && height >= 0) crossedRadius = relative.addScaledVector(visual.normal, -height).length();
    minimumBodyDistance = Math.min(minimumBodyDistance, visual.flight.position.distanceTo(neptune.center));
  }
  assert.ok(crossedRadius !== null, 'held lift crosses the equatorial plane');
  assert.ok(Math.abs(crossedRadius - bandRadius) < neptune.radius * .012, 'crossing lies within the displayed Le Verrier band');
  assert.ok(visual.flight.position.clone().sub(neptune.center).dot(visual.normal) > .05);
  assert.ok(minimumBodyDistance > neptune.radius * 1.5);

  const eye = neptune.center.clone().add(new THREE.Vector3(0, 0, bandRadius)).addScaledVector(visual.normal, .1);
  const behind = eye.clone().addScaledVector(visual.normal, -.2);
  assert.equal(visual.flight.cameraArmFraction(eye, behind), 1, 'camera arm can cross the visual dust band');
  const saturn = visual.registry.byId.get('saturn');
  const saturnEye = saturn.center.clone().add(new THREE.Vector3(0, 0, saturn.radius * 1.8)).addScaledVector(saturn.ringNormal, .1);
  assert.ok(visual.flight.cameraArmFraction(saturnEye, saturnEye.clone().addScaledVector(saturn.ringNormal, -.2)) < 1, 'Saturn retains its existing annular protection');
  visual.visuals.dispose();
});

test('Neptune body protection still stops sustained inward lift with its visual rings attached', () => {
  const { registry, bodies, flight, visuals } = fixture(true);
  const neptune = registry.byId.get('neptune');
  const protectedRadius = neptune.radius + Math.max(.004, neptune.radius * .06) + .009;
  flight.position.copy(neptune.center).add(new THREE.Vector3(0, .5, 0));
  flight.velocity.set(0, 0, 0);
  flight.resetSamples();
  let minimumDistance = Infinity;
  for (let i = 0; i < 1000; i++) {
    flight.update(STEP, bodies, { lift: -1 });
    minimumDistance = Math.min(minimumDistance, flight.position.distanceTo(neptune.center));
  }
  assert.ok(minimumDistance >= protectedRadius - 1e-8);
  assert.ok(flight.position.distanceTo(neptune.center) <= protectedRadius + .001, `final ${flight.position.distanceTo(neptune.center)} minimum ${minimumDistance} protection ${protectedRadius}`);
  assert.ok(Number.isFinite(flight.position.length()));
  visuals.dispose();
});
