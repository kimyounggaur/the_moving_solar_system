import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BODIES, K } from '../src/data.js';
import { createFlightBodies } from '../src/flight-bodies.js';
import { createFlight, STEP } from '../src/flight.js';
import { makeSaturnRing } from '../src/materials.js';
import { createSaturnRingDetail } from '../src/saturn-ring-detail.js';

function fixture(withDetail) {
  const nodes = {}, scene = new THREE.Group();
  for (const id of ['earth', 'moon', 'saturn']) {
    const cfg = BODIES.find(body => body.id === id);
    const holder = new THREE.Group();
    holder.position.x = { earth: 5.25, moon: 5.55, saturn: 13 }[id];
    scene.add(holder);
    const body = new THREE.Group(); holder.add(body);
    nodes[id] = { cfg, holder, body };
  }
  const radius = nodes.saturn.cfg.R * K;
  const frame = new THREE.Group(); frame.rotation.z = THREE.MathUtils.degToRad(27);
  nodes.saturn.holder.add(frame); frame.add(nodes.saturn.body);
  nodes.saturn.tiltG = frame;
  const width = 2048, height = 5, data = new Uint8Array(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set([200, 200, 200, 255], i);
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  const ring = makeSaturnRing(radius, texture); frame.add(ring);
  const detail = withDetail ? createSaturnRingDetail({ radius, frame, ring, texture }) : null;
  frame.updateWorldMatrix(true, true);
  const registry = createFlightBodies(nodes), bodies = registry.sample(0);
  const saturn = registry.byId.get('saturn');
  const flight = createFlight(); flight.spawn(bodies); flight.setTarget('saturn');
  const camera = new THREE.PerspectiveCamera(50, 1.5, .002, 3000);
  camera.position.copy(frame.localToWorld(new THREE.Vector3(0, .085, radius * 2.15 + .13)));
  camera.lookAt(frame.localToWorld(new THREE.Vector3(0, 0, radius * 2.15)));
  camera.updateMatrixWorld(true);
  function updateDetail(time) {
    detail?.update({ camera, shipPosition: flight.position, time, height: 800, pixelRatio: 1 });
  }
  function dispose() {
    detail?.dispose(); ring.geometry.dispose(); ring.material.dispose(); texture.dispose();
  }
  return { radius, registry, bodies, saturn, frame, ring, detail, flight, updateDetail, dispose };
}

function assertMatchingPose(a, b) {
  assert.ok(a.flight.position.distanceTo(b.flight.position) < 1e-12);
  assert.ok(a.flight.velocity.distanceTo(b.flight.velocity) < 1e-12);
}

test('visible ring particles leave Saturn registry, hull protection and chase-camera contacts unchanged', () => {
  const plain = fixture(false), visible = fixture(true);
  try {
    assert.equal(visible.registry.byId.size, 3);
    assert.deepEqual(visible.registry.list.map(body => body.id), plain.registry.list.map(body => body.id));
    assert.equal(visible.saturn.radius, .625);
    assert.ok(visible.saturn.ringNormal.distanceTo(plain.saturn.ringNormal) < 1e-12);
    const margin = .009 + Math.max(.004, visible.radius * .06);
    for (const f of [plain, visible]) {
      f.flight.position.copy(f.frame.localToWorld(new THREE.Vector3(0, .06, f.radius * 2.15)));
      f.flight.velocity.set(0, 0, 0);
      f.flight.resetSamples();
    }
    visible.updateDetail(12);
    assert.equal(visible.detail.getState().visible, true);
    assert.ok(visible.detail.getState().solidCount > 0);
    let minimumHeight = Infinity;
    for (let i = 0; i < 240; i++) {
      plain.flight.update(STEP, plain.bodies, { lift: -1 });
      visible.flight.update(STEP, visible.bodies, { lift: -1 });
      visible.updateDetail(12 + i * STEP);
      assertMatchingPose(plain, visible);
      const relative = visible.flight.position.clone().sub(visible.saturn.center);
      minimumHeight = Math.min(minimumHeight, relative.dot(visible.saturn.ringNormal));
    }
    assert.ok(minimumHeight >= margin - 1e-8, 'hull stays above the existing annular safety slab');
    assert.ok(minimumHeight < margin + .001, `held descent reaches the protection boundary: ${minimumHeight} vs ${margin}`);
    const ringEye = visible.frame.localToWorld(new THREE.Vector3(0, .10, visible.radius * 2.15));
    const ringEnd = visible.frame.localToWorld(new THREE.Vector3(0, -.10, visible.radius * 2.15));
    const blocked = visible.flight.cameraArmFraction(ringEye, ringEnd);
    assert.ok(blocked > 0 && blocked < 1);
    assert.equal(blocked, plain.flight.cameraArmFraction(ringEye, ringEnd));
    const poleEye = visible.saturn.center.clone().addScaledVector(visible.saturn.ringNormal, visible.radius * 2);
    assert.ok(visible.flight.cameraArmFraction(poleEye, visible.saturn.center) < 1,
      'the body still clips the chase-camera arm through the ring hole');
    assert.equal(visible.registry.byId.size, 3, 'particle meshes never become flight targets');
  } finally { plain.dispose(); visible.dispose(); }
});

test('the original Saturn body shell stops inward flight with the close-up layer attached', () => {
  const plain = fixture(false), visible = fixture(true);
  try {
    const shell = visible.radius + Math.max(.004, visible.radius * .06) + .009;
    for (const f of [plain, visible]) {
      f.flight.position.copy(f.saturn.center).addScaledVector(f.saturn.ringNormal, .9);
      f.flight.velocity.set(0, 0, 0); f.flight.resetSamples();
    }
    let minimumDistance = Infinity;
    for (let i = 0; i < 480; i++) {
      plain.flight.update(STEP, plain.bodies, { lift: -1 });
      visible.flight.update(STEP, visible.bodies, { lift: -1 });
      visible.updateDetail(20 + i * STEP);
      assertMatchingPose(plain, visible);
      minimumDistance = Math.min(minimumDistance, visible.flight.position.distanceTo(visible.saturn.center));
    }
    assert.ok(minimumDistance >= shell - 1e-8);
    assert.ok(minimumDistance < shell + .001, 'the trajectory reaches the body protection shell');
  } finally { plain.dispose(); visible.dispose(); }
});
