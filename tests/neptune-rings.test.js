import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createNeptuneRings, NEPTUNE_RING_CONFIG, ringRadius } from '../src/neptune-rings.js';

const close = (a, b, tolerance = 1e-10) => assert.ok(Math.abs(a - b) <= tolerance, `${a} differs from ${b}`);

function fixture() {
  const scene = new THREE.Scene();
  const orbit = new THREE.Group();
  const holder = new THREE.Group();
  holder.position.set(12, .4, -6);
  scene.add(orbit); orbit.add(holder);
  const body = new THREE.Mesh(new THREE.SphereGeometry(.3, 16, 12), new THREE.MeshStandardMaterial());
  body.rotation.z = THREE.MathUtils.degToRad(28);
  holder.add(body);
  const visuals = createNeptuneRings({ radius: .3, holder, body });
  const camera = new THREE.PerspectiveCamera(50, 1, .002, 3000);
  const expectedNormal = new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), THREE.MathUtils.degToRad(28));
  function atRadiusPx(pixels) {
    visuals.updateTransform();
    const center = visuals.frame.getWorldPosition(new THREE.Vector3());
    const distance = 800 * visuals.outerRadius * camera.projectionMatrix.elements[5] / (2 * pixels);
    camera.position.copy(center).addScaledVector(expectedNormal, distance);
    camera.lookAt(center); camera.updateMatrixWorld();
    visuals.update(camera, 800);
  }
  return { scene, orbit, holder, body, visuals, camera, expectedNormal, atRadiusPx };
}

test('PDS ring distances share one equatorial radius and Lassell meets Arago', () => {
  const config = NEPTUNE_RING_CONFIG;
  assert.equal(config.equatorRadiusKm, 24766);
  assert.deepEqual(config.rings.map(ring => ring.radiusKm), [42000, 53200, 55200, 57200, 62933]);
  close(ringRadius(62933, .3), .7623314221109586);
  const lassell = config.rings.find(ring => ring.id === 'lassell');
  const arago = config.rings.find(ring => ring.id === 'arago');
  close(lassell.outerR, arago.radiusR);
  close((lassell.outerR - lassell.innerR) * config.equatorRadiusKm, 4000);
  assert.deepEqual(config.arcs.map(arc => [arc.angleDeg, arc.widthDeg]), [[0, 9], [13, 6], [26, 4], [33, 4]]);
  assert.ok(config.arcs.every(arc => arc.alpha < config.arcs[0].alpha || arc.angleDeg === 0));
});

test('equatorial world direction and ring longitude remain fixed through orbit and surface spin', () => {
  const { orbit, holder, body, visuals, expectedNormal } = fixture();
  const direction = new THREE.Vector3(), longitude = new THREE.Vector3();
  const expectedLongitude = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), THREE.MathUtils.degToRad(28));
  let firstBodyQuaternion;
  for (const angle of [0, .3, Math.PI, Math.PI * 3.7]) {
    orbit.rotation.y = angle;
    body.rotation.y = angle * 2.3;
    visuals.updateTransform();
    const center = body.getWorldPosition(new THREE.Vector3());
    assert.ok(center.distanceTo(holder.getWorldPosition(new THREE.Vector3())) < 1e-12);
    direction.set(0, 1, 0).transformDirection(visuals.frame.matrixWorld);
    longitude.set(1, 0, 0).transformDirection(visuals.frame.matrixWorld);
    assert.ok(direction.distanceTo(expectedNormal) < 1e-12);
    assert.ok(longitude.distanceTo(expectedLongitude) < 1e-12);
    const surface = body.getWorldQuaternion(new THREE.Quaternion());
    if (!firstBodyQuaternion) firstBodyQuaternion = surface;
    else assert.ok(Math.abs(firstBodyQuaternion.dot(surface)) < .99999);
  }
  assert.equal(body.parent, visuals.frame);
  assert.equal(body.rotation.z, 0);
  visuals.dispose();
});

test('one annular mesh closes its angular seam and uses one transparent depth-tested pass', () => {
  const { visuals } = fixture();
  const { mesh } = visuals;
  assert.equal(mesh.material.side, THREE.DoubleSide);
  assert.equal(mesh.material.forceSinglePass, true);
  assert.equal(mesh.material.depthTest, true);
  assert.equal(mesh.material.depthWrite, false);
  assert.equal(mesh.material.blending, THREE.NormalBlending);
  const positions = mesh.geometry.attributes.position;
  const segments = NEPTUNE_RING_CONFIG.segments;
  assert.equal(positions.count, (segments + 1) * 2);
  assert.equal(mesh.geometry.index.count, segments * 6);
  const first = new THREE.Vector3().fromBufferAttribute(positions, 0);
  const last = new THREE.Vector3().fromBufferAttribute(positions, segments);
  assert.ok(first.distanceTo(last) < 1e-12);
  const p = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    p.fromBufferAttribute(positions, i);
    close(p.y, 0, 1e-12);
    assert.ok(p.length() >= .3 * NEPTUNE_RING_CONFIG.innerRadiusR - 1e-7);
    assert.ok(p.length() <= .3 * NEPTUNE_RING_CONFIG.outerRadiusR + 1e-7);
  }
  assert.equal(mesh.userData.bodyId, undefined);
  visuals.dispose();
});

test('distance coverage, back-face viewing and hidden states reuse the same resources', () => {
  const { visuals, camera, atRadiusPx, expectedNormal } = fixture();
  const geometry = visuals.mesh.geometry, material = visuals.mesh.material;
  atRadiusPx(9);
  assert.equal(visuals.mesh.visible, false);
  atRadiusPx(20);
  close(visuals.projectedOuterRadius, 20);
  close(visuals.visibility, .5);
  atRadiusPx(50);
  assert.equal(visuals.mesh.visible, true);
  close(visuals.visibility, 1);
  visuals.setEmphasis(true);
  close(material.uniforms.ringGain.value, 1.8);
  visuals.setEmphasis(false);
  close(material.uniforms.ringGain.value, 1);
  const center = visuals.frame.getWorldPosition(new THREE.Vector3());
  camera.position.copy(center).addScaledVector(expectedNormal, -5);
  camera.lookAt(center); camera.updateMatrixWorld(); visuals.update(camera, 800);
  assert.equal(visuals.mesh.visible, true);
  visuals.update(camera, 800, { visible: false });
  assert.equal(visuals.mesh.visible, false); close(visuals.visibility, 0);
  camera.lookAt(camera.position.clone().add(expectedNormal.clone().negate()));
  camera.updateMatrixWorld(); visuals.update(camera, 800);
  assert.equal(visuals.mesh.visible, false);
  assert.equal(visuals.mesh.geometry, geometry); assert.equal(visuals.mesh.material, material);
  visuals.dispose();
});

test('disposing the visual layer releases its resources once and restores the surface parent', () => {
  const { body, holder, visuals } = fixture();
  let geometries = 0, materials = 0;
  visuals.mesh.geometry.addEventListener('dispose', () => geometries++);
  visuals.mesh.material.addEventListener('dispose', () => materials++);
  body.rotation.y = 1.2;
  visuals.dispose(); visuals.dispose();
  assert.equal(geometries, 1); assert.equal(materials, 1);
  assert.equal(body.parent, holder); close(body.rotation.y, 1.2); close(body.rotation.z, THREE.MathUtils.degToRad(28));
  assert.equal(visuals.frame.parent, null);
  assert.equal(visuals.mesh.parent, null);
});
