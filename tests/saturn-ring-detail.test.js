import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSaturnRingDetail, ringDetailDistance, ringAngularSpeed } from '../src/saturn-ring-detail.js';

function textureProfile(alpha = () => 255) {
  const width = 2048, height = 5, data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    data[(y * width + x) * 4 + 3] = alpha(1.24 + x / (width - 1) * 1.03);
  }
  return { image: { width, height, data } };
}
function fixture(options = {}) {
  const radius = .625, frame = new THREE.Group();
  frame.position.set(7, .4, -2); frame.rotation.z = .47;
  const ring = new THREE.Object3D();
  const masks = [];
  ring.userData.detailMask = { set(value) { masks.push({ ...value }); } };
  const detail = createSaturnRingDetail({ radius, frame, ring, texture: textureProfile(), ...options });
  const camera = new THREE.PerspectiveCamera(50, 1.5, .002, 3000);
  function look(angle = 0, height = .085, offset = .13) {
    frame.updateMatrixWorld(true);
    const localTarget = new THREE.Vector3(Math.cos(angle) * radius * 2.15, 0, Math.sin(angle) * radius * 2.15);
    const localEye = new THREE.Vector3(Math.cos(angle) * (radius * 2.15 + offset), height, Math.sin(angle) * (radius * 2.15 + offset));
    camera.position.copy(frame.localToWorld(localEye)); camera.lookAt(frame.localToWorld(localTarget)); camera.updateMatrixWorld(true);
  }
  function update(time = 0, extra = {}) { detail.update({ camera, time, height: 800, pixelRatio: 1, ...extra }); return detail.getState(); }
  look();
  return { radius, frame, detail, camera, masks, look, update };
}

function byId(state) {
  return new Map(state.solidIds.map((id, index) => [id, state.positions.slice(index * 3, index * 3 + 3)]));
}

test('distance follows the nearest ring band in three dimensions and orbit speed decreases outwards', () => {
  assert.equal(ringDetailDistance(new THREE.Vector3(2.15, .08, 0), 1), .08);
  assert.ok(Math.abs(ringDetailDistance(new THREE.Vector3(2.3, .2, 0), 1) - Math.hypot(.1, .2)) < 1e-12);
  assert.equal(ringAngularSpeed(2.15, 2.15), .09);
  assert.ok(ringAngularSpeed(2.1, 2.15) > ringAngularSpeed(2.2, 2.15));
});

test('nearby batches remain bounded, thin, opaque for solid depth and repeatable at a fixed scene time', () => {
  const f = fixture(); const first = f.update(12);
  assert.ok(first.solidCount > 20 && first.solidCount <= 256);
  assert.ok(first.dustCount > 100 && first.dustCount <= 1600);
  assert.ok(first.iceCount > first.rockCount && first.rockCount > 0);
  assert.equal(first.detail, 1);
  for (let i = 0; i < first.positions.length; i += 3) {
    const radial = Math.hypot(first.positions[i], first.positions[i + 2]);
    assert.ok(radial > 2.10 * f.radius && radial < 2.20 * f.radius);
    assert.ok(Math.abs(first.positions[i + 1]) <= .006);
  }
  assert.deepEqual(f.update(12), first);
  assert.equal(f.detail.ice.material.transparent, false);
  assert.equal(f.detail.ice.material.depthWrite, true);
  assert.equal(f.detail.dust.material.depthTest, true);
  assert.equal(f.detail.dust.material.depthWrite, false);
  f.detail.dispose();
});

test('camera moves and quality selection preserve shared particle identities and positions', () => {
  const f = fixture(); const before = f.update(8); const a = byId(before);
  f.look(.002); const moved = f.update(8); let shared = 0;
  for (const [id, pos] of byId(moved)) if (a.has(id)) { assert.deepEqual(pos, a.get(id)); shared++; }
  assert.ok(shared > 20);
  const mobile = f.update(8, { mobile: true });
  assert.ok(mobile.solidCount <= 128 && mobile.dustCount <= 700);
  for (const [id, pos] of byId(mobile)) assert.deepEqual(pos, byId(moved).get(id));
  const resources = mobile.geometryIds.concat(mobile.materialIds);
  for (let i = 0; i < 20; i++) { f.look(0, .7); assert.equal(f.update(8).visible, false); f.look(); f.update(8); }
  assert.deepEqual(f.detail.getState().geometryIds.concat(f.detail.getState().materialIds), resources);
  f.detail.dispose();
});

test('actual alpha gaps reject particles and texture failure removes the shared base-ring mask', () => {
  const f = fixture({ texture: textureProfile(r => r < 2.15 ? 0 : 255) });
  const state = f.update();
  assert.ok(state.solidCount > 0);
  for (let i = 0; i < state.positions.length; i += 3) assert.ok(Math.hypot(state.positions[i], state.positions[i + 2]) > 2.15 * f.radius);
  assert.equal(f.masks.at(-1).detail, 1);
  assert.equal(f.detail.setTexture({ image: {} }), false);
  assert.equal(f.update().ready, false); assert.equal(f.masks.at(-1).detail, 0);
  assert.equal(f.detail.getState().solidCount, 0);
  f.detail.dispose();
});

test('far zoom stays inactive, hidden views release mask, and reduced motion freezes own rotation', () => {
  const f = fixture({ reduceMotion: true });
  const first = f.update(2);
  const later = f.update(3), spins = new Map(first.solidIds.map((id, i) => [id, first.spins[i]]));
  let checked = 0;
  later.solidIds.forEach((id, i) => { if (spins.has(id)) { assert.equal(later.spins[i], spins.get(id)); checked++; } });
  assert.ok(checked > 0);
  f.look(0, .6); f.camera.fov = 5; f.camera.updateProjectionMatrix();
  assert.equal(f.update().detail, 0); assert.equal(f.detail.group.visible, false);
  f.look(); f.camera.fov = 50; f.camera.updateProjectionMatrix(); f.update();
  f.update(0, { visible: false }); assert.equal(f.masks.at(-1).detail, 0);
  f.detail.dispose(); f.detail.dispose(); assert.equal(f.frame.children.length, 0);
});
