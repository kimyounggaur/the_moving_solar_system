import assert from 'node:assert/strict';
import test from 'node:test';
import { Euler, PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three';
import { BODIES, K } from '../src/data.js';
import { SHIP_LENGTH } from '../src/flight.js';
import { createShipView } from '../src/ship-view.js';

const saturn = BODIES.find(body => body.id === 'saturn');
const ringRadius = saturn.R * K * 2.4;

function observeSaturn(options) {
  const free = new PerspectiveCamera(50, 390 / 844, 0.002, 3000);
  free.position.set(0, 6.5, 13.5);
  const scene = new Scene();
  const rig = createShipView({ scene, camera: free, ...options });
  const center = new Vector3(saturn.orbitD * K, 0, 0);
  const pose = { position: center.clone().add(new Vector3(0, 0, 4 * ringRadius)), quaternion: new Quaternion() };
  rig.update(0, pose);
  rig.setMode(1, 0);
  return { rig, scene, free, center, pose };
}

test('manual and parked views never drag the hull along a moving target or free camera', () => {
  const { rig, free, center, pose } = observeSaturn();
  const original = pose.position.clone();
  let now = 0;
  for (const mode of [2, 3, 4, 1]) {
    rig.setMode(mode, now);
    assert.deepEqual(rig.ship.position, original);
    if (mode === 4) {
      assert.equal(rig.activeCamera, free);
      free.position.set(-40, 7, 16);
    }
    center.applyAxisAngle(new Vector3(0, 1, 0), 0.01);
    rig.update(now += 300, pose);
    assert.deepEqual(pose.position, original);
    assert.deepEqual(rig.ship.position, original);
    assert.equal(rig.ship.visible, mode === 2 || mode === 3);
  }
  assert.deepEqual(rig.activeCamera.position, original);
  assert.deepEqual(free.position.toArray(), [-40, 7, 16]);
});

test('explicit accompaniment is reflected once, including a pitched observation attitude', () => {
  const { rig, center, pose } = observeSaturn();
  const offset = pose.position.clone().sub(center);
  pose.quaternion.setFromEuler(new Euler(Math.PI / 2, 0.7, 0, 'YXZ'));
  for (const mode of [1, 2, 3, 4, 1]) {
    center.applyAxisAngle(new Vector3(0, 1, 0), 0.02);
    pose.position.copy(center).add(offset);
    rig.update(0, pose);
    rig.setMode(mode, 0, true);
    assert.deepEqual(rig.ship.position, pose.position);
    assert.ok(rig.ship.quaternion.equals(pose.quaternion));
  }
  assert.ok(rig.activeCamera.getWorldDirection(new Vector3()).distanceTo(new Vector3(0, 1, 0)) < 1e-10);
});

test('portrait chase views frame the craft and Saturn at distinct scales', () => {
  const { rig, center } = observeSaturn();
  function projectedHalfWidth(mode) {
    rig.setMode(mode, 1000, true);
    const camera = rig.activeCamera;
    for (const point of [rig.ship.position, center]) {
      const p = point.clone().project(camera);
      assert.ok([p.x, p.y, p.z].every(value => Math.abs(value) < 1));
    }
    const wing = new Vector3(0.46 * SHIP_LENGTH, 0, 0).applyQuaternion(rig.ship.quaternion).add(rig.ship.position);
    return Math.abs(wing.project(camera).x - rig.ship.position.clone().project(camera).x);
  }
  const near = projectedHalfWidth(2);
  const nearFov = rig.activeCamera.fov;
  const far = projectedHalfWidth(3);
  assert.ok(near > 2 * far && far > 0);
  assert.ok(rig.activeCamera.fov >= nearFov);
  assert.equal(rig.ship.scale.x, 0.012);
});

test('cockpit zoom clamps field of view without translating eye, hull, or model', () => {
  const { rig, pose } = observeSaturn();
  const eye = rig.activeCamera.position.clone();
  for (const [factor, expected] of [[0.001, 22], [1000, 65]]) {
    rig.zoomBy(factor);
    assert.equal(rig.activeCamera.fov, expected);
    assert.deepEqual(rig.activeCamera.position, eye);
    assert.deepEqual(rig.ship.position, eye);
    assert.deepEqual(pose.position, eye);
  }
  rig.resetZoom();
  assert.equal(rig.activeCamera.fov, 50);
});

test('rapid view changes blend from the rendered hull-relative pose while cruising', () => {
  const { rig, pose } = observeSaturn();
  rig.setMode(3, 0);
  pose.position.x += 0.25;
  rig.update(120, pose);
  const halfArm = Math.hypot(8, 2.2) * SHIP_LENGTH / 2;
  assert.ok(Math.abs(rig.activeCamera.position.distanceTo(pose.position) - halfArm) < 1e-10);
  const visibleEye = rig.activeCamera.position.clone();
  rig.setMode(2, 120);
  assert.deepEqual(rig.activeCamera.position, visibleEye);
  pose.position.z -= 0.5;
  pose.quaternion.setFromEuler(new Euler(0, Math.PI / 2, 0));
  rig.update(360, pose);
  const desired = new Vector3(0, 0.85, 3.2).multiplyScalar(SHIP_LENGTH)
    .applyQuaternion(pose.quaternion).add(pose.position);
  assert.ok(rig.activeCamera.position.distanceTo(desired) < 1e-10);
});

test('an obstruction trims the camera arm without moving the ship', () => {
  const { rig, pose } = observeSaturn({ reduceMotion: true, cameraArmFraction: () => 0.3 });
  const entry = pose.position.clone();
  rig.setMode(3, 0);
  const actual = rig.activeCamera.position.distanceTo(pose.position);
  assert.ok(Math.abs(actual - Math.hypot(8, 2.2) * SHIP_LENGTH * 0.3) < 1e-10);
  assert.deepEqual(rig.ship.position, entry);
  assert.deepEqual(pose.position, entry);
  rig.setMode(1, 0);
  assert.deepEqual(rig.activeCamera.position, entry);
});

test('plasma follows effective control input and extinguishes on release and parking', () => {
  const { rig, pose } = observeSaturn({ reduceMotion: true });
  const root = rig.ship.getObjectByName('Ship plasma thrusters');
  const active = () => root.children.filter(jet => jet.visible).map(jet => jet.name);
  const initialPosition = pose.position.clone();
  const initialQuaternion = pose.quaternion.clone();
  rig.setMode(2, 0, true);
  const cases = [
    [{ forward: 1 }, ['main-left', 'main-right']],
    [{ forward: -1 }, ['reverse-left', 'reverse-right']],
    [{ turn: 1 }, ['main-left']],
    [{ turn: -1 }, ['main-right']],
    [{ lift: 1 }, ['lift-left', 'lift-right']],
    [{ lift: -1 }, ['descent-left', 'descent-right']],
  ];
  for (const [input, jets] of cases) {
    rig.update(100, pose, input);
    assert.equal(root.visible, true);
    assert.deepEqual(active(), jets);
    rig.update(101, pose);
    assert.equal(root.visible, false);
    assert.deepEqual(active(), []);
  }
  rig.update(200, pose, { forward: 1, lift: 1 });
  rig.setMode(3, 200, true);
  // A persisted input must be deliberately re-applied after a view change.
  assert.deepEqual(active(), []);
  rig.update(205, pose, { forward: 1, lift: 1 });
  assert.deepEqual(active(), ['main-left', 'main-right', 'lift-left', 'lift-right']);
  rig.setMode(4, 210, true);
  assert.equal(root.visible, false);
  pose.parked = true;
  rig.update(220, pose, { forward: 1 });
  assert.deepEqual(active(), []);
  assert.deepEqual(pose.position, initialPosition);
  assert.deepEqual(pose.quaternion, initialQuaternion);
});

test('sustained plasma reuses its meshes and reduced motion keeps the glow steady', () => {
  const { rig, pose } = observeSaturn({ reduceMotion: true });
  const root = rig.ship.getObjectByName('Ship plasma thrusters');
  rig.setMode(2, 0, true);
  rig.update(0, pose, { forward: 1 });
  const scale = root.children[0].scale.clone();
  const meshes = [];
  rig.ship.traverse(object => { if (object.isMesh) meshes.push(object); });
  for (let i = 1; i <= 300; i++) rig.update(i * 16, pose, { forward: 1 });
  assert.deepEqual(root.children[0].scale, scale);
  assert.equal(root.children[0].children[0].material.uniforms.time.value, 0);
  const after = [];
  rig.ship.traverse(object => { if (object.isMesh) after.push(object); });
  assert.deepEqual(after, meshes);
});
