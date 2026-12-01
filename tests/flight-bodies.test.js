import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Vector3 } from 'three';
import { BODIES, K, MOONS_MINOR, ORBIT_T } from '../src/data.js';
import { createFlightBodies, minorMoonConfig } from '../src/flight-bodies.js';

function sceneFixture() {
  const nodes = {};
  const scene = new Group();
  const frames = new Map();
  const pivots = new Map();
  for (const raw of [...BODIES, ...MOONS_MINOR]) {
    const cfg = raw.D ? minorMoonConfig(raw) : raw;
    const pivot = new Group();
    const holder = new Group();
    const body = new Group();
    const parent = frames.get(cfg.of) ?? scene;
    parent.add(pivot);
    pivot.add(holder);
    holder.position.x = (cfg.orbitD ?? 0) * K;
    holder.add(body);
    frames.set(cfg.id, holder);
    pivots.set(cfg.id, pivot);
    nodes[cfg.id] = { cfg, body };
    if (cfg.ring) {
      const ringPlane = new Group();
      ringPlane.rotation.z = 27 * Math.PI / 180;
      holder.add(ringPlane);
      nodes[cfg.id].tiltG = ringPlane;
    }
  }

  function time(t) {
    for (const [id, { cfg, body }] of Object.entries(nodes)) {
      if (id === 'sun') continue;
      const period = cfg.of ? (cfg.T ?? ORBIT_T[id]) * 3 : ORBIT_T[id] * 2.5;
      pivots.get(id).rotation.y = t * 2 * Math.PI / period;
      // Spin about the body's own center is excluded from orbital velocity.
      body.rotation.y = t * 0.8;
    }
  }
  return { nodes, time };
}

test('registry shares exactly 15 scene objects and exposes physical dimensions', () => {
  const { nodes } = sceneFixture();
  const reg = createFlightBodies(nodes);
  assert.equal(reg.byId.size, 15);
  assert.deepEqual(reg.list.slice(0, 10).map(body => body.id), BODIES.map(body => body.id));
  assert.equal(reg.byId.get('sun').parentId, null);
  for (const moon of MOONS_MINOR) {
    const entry = reg.byId.get(moon.id);
    assert.equal(entry.mesh, nodes[moon.id].body);
    assert.equal(entry.parentId, moon.of);
    assert.equal(entry.radius, moon.R * K);
    assert.equal(entry.orbitRadius, moon.D * K);
  }

  reg.sample(1);
  const saturn = reg.byId.get('saturn');
  assert.equal(saturn.radius, nodes.saturn.cfg.R * K);
  assert.ok(Math.abs(saturn.ringNormal.y - Math.cos(27 * Math.PI / 180)) < 1e-12);
  assert.deepEqual(reg.byId.get('sun').velocity.toArray(), [0, 0, 0]);
  const earth = reg.byId.get('earth');
  assert.ok(Math.abs(earth.velocity.length() - 5.25 * 2 * Math.PI / 50) < 1e-12);
});

test('nested world velocities match observed mesh motion at spawn, pause and 4× speed', () => {
  const { nodes, time } = sceneFixture();
  const reg = createFlightBodies(nodes);
  const t = 13.703;
  const dt = 1e-5;
  for (const speed of [1, 0, 4]) {
    time(t - dt * speed);
    const prev = reg.sample(speed).map(body => body.center.clone());
    time(t + dt * speed);
    const next = reg.sample(speed).map(body => body.center.clone());
    time(t);
    for (const [i, body] of reg.sample(speed).entries()) {
      const reference = next[i].sub(prev[i]).divideScalar(2 * dt);
      assert.ok(reference.distanceTo(body.velocity) < 1e-8, body.id);
    }
    const plane = nodes.saturn.tiltG;
    const worldUp = plane.localToWorld(new Vector3(0, 1, 0)).sub(plane.getWorldPosition(new Vector3())).normalize();
    assert.ok(worldUp.distanceTo(reg.byId.get('saturn').ringNormal) < 1e-12);
  }
});
