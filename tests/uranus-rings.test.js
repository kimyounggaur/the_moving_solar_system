import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { URANUS_RING_CONFIG, URANUS_RING_NOTE, createUranusRings } from '../src/uranus-rings.js';
import { TILTS, SPIN_T, BODIES, K } from '../src/data.js';

const radius = BODIES.find(cfg => cfg.id === 'uranus').R * K;
const near = (a, b, eps = 1e-7) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

test('the seven representative ring center ratios use the source distances and Uranus equatorial radius', () => {
  assert.equal(radius, .3125);
  assert.equal(URANUS_RING_CONFIG.equatorRadiusKm, 25559);
  assert.deepEqual(URANUS_RING_CONFIG.rings.map(r => r.radiusKm),
    [44718, 45661, 47176, 47627, 48300, 50024, 51149]);
  for (const r of URANUS_RING_CONFIG.rings) {
    near(r.radiusR, r.radiusKm / 25559);
    assert.ok(r.radiusR - r.displayHalfWidthR > URANUS_RING_CONFIG.innerRadiusR);
    assert.ok(r.radiusR + r.displayHalfWidthR < URANUS_RING_CONFIG.outerRadiusR);
  }
  near(URANUS_RING_CONFIG.rings.at(-1).radiusR * radius, .6253790250009782);
  assert.equal(URANUS_RING_NOTE, '대표 고리 · 폭과 밝기를 보기 쉽게 조정');
});

test('rings align with existing local spin/tilt at every orbit phase and keep the body unchanged', () => {
  const holder = new THREE.Group();
  holder.position.set(1, 2, 3);
  const core = new THREE.Mesh(new THREE.SphereGeometry(radius));
  core.rotation.z = THREE.MathUtils.degToRad(TILTS.uranus);
  holder.add(core);
  const originalQuaternion = core.quaternion.clone();
  const originalGeometry = core.geometry;
  const rings = createUranusRings({ radius, body: core });
  try {
    assert.equal(rings.frame, core);
    assert.equal(rings.mesh.parent, core);
    assert.equal(core.parent, holder);
    assert.equal(core.geometry, originalGeometry);
    assert.ok(core.quaternion.equals(originalQuaternion));
    assert.equal(TILTS.uranus, 82);
    assert.equal(SPIN_T.uranus, -6);
    assert.equal(rings.mesh.visible, false);
    const p = rings.mesh.geometry.attributes.position;
    for (const time of [0, 1, 2, 3, 30]) {
      holder.rotation.y = time * .17;
      core.rotation.y = time * Math.PI * 2 / (3 * SPIN_T.uranus);
      holder.updateMatrixWorld(true);
      const axis = new THREE.Vector3(0, 1, 0).transformDirection(core.matrixWorld);
      const center = core.getWorldPosition(new THREE.Vector3());
      for (let i = 0; i < p.count; i += 11) {
        const point = rings.mesh.localToWorld(new THREE.Vector3().fromBufferAttribute(p, i));
        const radial = point.sub(center);
        near(radial.dot(axis), 0);
        assert.ok(radial.length() >= rings.innerRadius - 1e-7);
        assert.ok(radial.length() <= rings.outerRadius + 1e-7);
      }
    }
  } finally { rings.dispose(); core.geometry.dispose(); core.material.dispose(); }
});

test('repeated selection toggles reuse a single geometry and material, do not pick, and dispose once', () => {
  const body = new THREE.Group();
  const rings = createUranusRings({ radius, body });
  const { mesh } = rings;
  const { geometry, material } = mesh;
  assert.ok(material.transparent && material.depthTest && material.forceSinglePass);
  assert.equal(material.depthWrite, false);
  assert.equal(material.side, THREE.DoubleSide);
  assert.equal(body.children.length, 1);
  for (let i = 0; i < 50; i++) {
    rings.setVisible(i % 2 === 0);
    assert.equal(mesh.visible, i % 2 === 0);
    assert.equal(mesh.geometry, geometry);
    assert.equal(mesh.material, material);
    assert.equal(body.children.length, 1);
  }
  rings.setVisible(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(.56, 1, 0), new THREE.Vector3(0, -1, 0));
  assert.equal(ray.intersectObject(mesh).length, 0);
  const disposed = { geometry: 0, material: 0 };
  geometry.addEventListener('dispose', () => disposed.geometry++);
  material.addEventListener('dispose', () => disposed.material++);
  rings.dispose();
  rings.dispose();
  rings.setVisible(true);
  assert.deepEqual(disposed, { geometry: 1, material: 1 });
  assert.equal(body.children.length, 0);
  assert.equal(mesh.visible, false);
});

test('invalid ring inputs fail without mutating the body', () => {
  const body = new THREE.Group();
  for (const value of [0, -1, Infinity, NaN]) {
    assert.throws(() => createUranusRings({ radius: value, body }), TypeError);
  }
  assert.throws(() => createUranusRings({ radius }), TypeError);
  assert.equal(body.children.length, 0);
});
