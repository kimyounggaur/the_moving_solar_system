import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  ENCELADUS_E_RING_DEMO_SECONDS, ENCELADUS_E_RING_RETURN_SECONDS,
  createEnceladusERing, enceladusERingBounds,
} from '../src/enceladus-e-ring.js';
import { ENCELADUS_INTERIOR_RADIUS, createEnceladusInterior } from '../src/enceladus-interior.js';

const orbitRadius = 1.515;
const moonRadius = .015;
const moonAt = angle => new THREE.Vector3(
  orbitRadius * Math.cos(angle), 0, -orbitRadius * Math.sin(angle),
);
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

test('E ring is one depth-tested band, fixed to Saturn’s tilted frame outside the main rings', () => {
  const frame = new THREE.Group();
  frame.rotation.z = THREE.MathUtils.degToRad(27);
  frame.position.set(7, .25, -2);
  const eRing = createEnceladusERing({ frame, orbitRadius });
  assert.equal(eRing.group.parent, frame);
  assert.equal(eRing.getState().drawCalls, 0);
  const { innerRadius, centerRadius, outerRadius } = enceladusERingBounds(orbitRadius);
  assert.ok(innerRadius > .625 * 2.27);
  near(centerRadius, orbitRadius);
  near(outerRadius, 2.05);
  const mesh = eRing.group.getObjectByName('enceladus-e-ring-band');
  assert.equal(mesh.material.depthTest, true);
  assert.equal(mesh.material.depthWrite, false);
  assert.equal(mesh.material.forceSinglePass, true);
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3(0, 1, 0).applyQuaternion(frame.quaternion);
  const vertices = mesh.geometry.attributes.position;
  for (let index = 0; index < vertices.count; index++) {
    point.fromBufferAttribute(vertices, index);
    frame.localToWorld(point);
    near(point.sub(frame.position).dot(normal), 0);
  }
  eRing.update(null, { active: true });
  assert.equal(eRing.getState().drawCalls, 1);
  assert.equal(eRing.getState().demoActive, false);
  assert.equal(eRing.needsAnimation, false);
});

test('E ring demo keeps its paused sample and uses a stable mobile subset', () => {
  const eRing = createEnceladusERing({ frame: new THREE.Group(), orbitRadius });
  const moonPosition = moonAt(.8);
  const ventPosition = moonPosition.clone().add(new THREE.Vector3(0, -moonRadius, 0));
  const moonAngleAdvance = 3.6;
  const moonEndPosition = moonAt(.8 + moonAngleAdvance);
  assert.equal(eRing.startDemo({ localTime: 10, moonPosition, moonEndPosition, ventPosition, moonAngleAdvance }), true);
  eRing.update(null, { active: true, time: 10, playing: true });
  assert.equal(eRing.getState().drawCalls, 1, 'the existing ring is visible before any particle is launched');
  assert.equal(eRing.needsAnimation, true);

  eRing.update(null, { active: true, time: 13, playing: true });
  const high = eRing.getState({ samples: true });
  assert.equal(high.sampleCount, 96);
  assert.equal(high.drawCalls, 2);
  assert.ok(high.returnCount > 0 && high.disperseCount > 0);
  assert.ok(high.positions.every(Number.isFinite));
  for (let index = 0; index < high.positions.length; index += 3) {
    assert.ok(Math.hypot(high.positions[index], high.positions[index + 2]) > .625 * 2.27);
  }

  eRing.update(null, { active: true, time: 13, mobile: true });
  const mobile = eRing.getState({ samples: true });
  assert.equal(eRing.needsAnimation, false);
  assert.equal(mobile.demoPlaying, false);
  assert.equal(mobile.elapsed, 3);
  assert.equal(mobile.sampleCount, 48);
  assert.deepEqual(mobile.sampleIds, high.sampleIds.slice(0, 48));
  assert.deepEqual(mobile.positions, high.positions.slice(0, 48 * 3));
  eRing.update(null, { active: true, time: 13, mobile: true });
  assert.deepEqual(eRing.getState({ samples: true }), mobile);

  eRing.update(null, { active: true, time: 10 + ENCELADUS_E_RING_RETURN_SECONDS, playing: true });
  assert.equal(eRing.getState().returnCount, 0);
  assert.ok(eRing.getState().disperseCount > 0);
  eRing.update(null, { active: true, time: 10 + ENCELADUS_E_RING_DEMO_SECONDS, playing: true });
  assert.equal(eRing.getState().elapsed, ENCELADUS_E_RING_DEMO_SECONDS);
  assert.equal(eRing.getState().demoActive, false);
  assert.equal(eRing.getState().drawCalls, 1);
  assert.equal(eRing.needsAnimation, false);
});

test('hidden and reopened E ring reuses both batches and discards demo on explicit stop', () => {
  const frame = new THREE.Group();
  const eRing = createEnceladusERing({ frame, orbitRadius });
  const first = eRing.getState();
  const moonPosition = moonAt(2);
  for (let index = 0; index < 20; index++) {
    assert.equal(eRing.startDemo({ localTime: 0, moonPosition }), true);
    eRing.update(null, { active: true, time: 2 });
    assert.deepEqual(eRing.getState().geometryIds, first.geometryIds);
    assert.deepEqual(eRing.getState().materialIds, first.materialIds);
    eRing.stopDemo();
    eRing.update(null, { active: false });
    assert.equal(eRing.getState().elapsed, 0);
    assert.equal(eRing.getState().demoActive, false);
    assert.equal(eRing.getState().drawCalls, 0);
  }
  let disposed = 0;
  for (const part of eRing.group.children) {
    part.geometry.addEventListener('dispose', () => disposed++);
    part.material.addEventListener('dispose', () => disposed++);
  }
  eRing.dispose();
  eRing.dispose();
  assert.equal(disposed, 4);
  assert.equal(eRing.group.parent, null);
});

test('interior follows the globe as a sibling and defines ordered layer and south anchors', () => {
  const parent = new THREE.Group();
  parent.position.set(1, 2, 3);
  parent.rotation.set(.3, .7, .1);
  const globe = new THREE.Mesh(new THREE.SphereGeometry(moonRadius), new THREE.MeshStandardMaterial());
  globe.position.set(orbitRadius, .7, -.3);
  globe.rotation.set(.2, .4, -.9);
  parent.add(globe);

  const interior = createEnceladusInterior({ body: globe, radius: moonRadius });
  assert.equal(interior.group.parent, parent);
  assert.equal(interior.getState().drawCalls, 0);
  interior.update({ active: true });
  const first = interior.getState();
  assert.equal(first.drawCalls, 3);
  assert.equal(globe.visible, true, 'visibility of the real globe belongs to the app');
  assert.equal(first.layerRadii, ENCELADUS_INTERIOR_RADIUS);
  const radii = [...Object.values(first.layerRadii)].map(ratio => ratio * moonRadius);
  const xyz = anchor => Math.hypot(anchor.x, anchor.y);
  assert.ok(xyz(interior.anchors.core) < radii[0]);
  assert.ok(xyz(interior.anchors.ocean) > radii[0] && xyz(interior.anchors.ocean) < radii[1]);
  assert.ok(xyz(interior.anchors.ice) > radii[1] && xyz(interior.anchors.ice) < radii[2]);
  assert.ok(interior.anchors.south.y < -moonRadius);
  assert.ok(interior.group.matrixWorld.equals(globe.matrixWorld)
    || interior.group.getWorldPosition(new THREE.Vector3()).distanceTo(globe.getWorldPosition(new THREE.Vector3())) < 1e-12);

  const texture = new THREE.Texture();
  let textureDisposed = false;
  texture.addEventListener('dispose', () => { textureDisposed = true; });
  globe.material.map = texture;
  for (let index = 0; index < 20; index++) {
    interior.update({ active: false });
    assert.equal(interior.getState().drawCalls, 0);
    globe.rotation.y += .3;
    interior.update({ active: true });
    assert.deepEqual(interior.getState().geometryIds, first.geometryIds);
    assert.deepEqual(interior.getState().materialIds, first.materialIds);
    const south = interior.anchors.south;
    near(interior.group.localToWorld(south.clone()).distanceTo(globe.localToWorld(south.clone())), 0);
  }
  assert.equal(interior.group.getObjectByName('enceladus-interior-hemisphere').material.map, texture);
  interior.dispose();
  interior.dispose();
  assert.equal(interior.group.parent, null);
  assert.equal(textureDisposed, false, 'the cutaway does not own the shared surface texture');
  assert.equal(globe.material.map, texture);
});
