import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { BODIES, K } from '../src/data.js';
import { createShipView } from '../src/ship-view.js';

const saturn = BODIES.find(body => body.id === 'saturn');
const ringRadius = saturn.R * K * 2.4;

function observeSaturn() {
  const free = new PerspectiveCamera(50, 390 / 844, 0.002, 3000);
  free.position.set(0, 6.5, 13.5);
  const rig = createShipView({ scene: new Scene(), camera: free, controls: { target: new Vector3() } });
  const center = new Vector3(saturn.orbitD * K, 0, 0);
  const offset = new Vector3(0, 0, 4 * ringRadius);
  rig.setMode(1, 0);
  rig.flyTo(center.clone().add(offset), center, 850, 0);
  rig.update(850, center, ringRadius);
  return { rig, free, center, offset };
}

test('orbit tracking keeps the same ship offset through all four views and free-camera input', () => {
  const { rig, free, center, offset } = observeSaturn();
  let now = 850;
  for (const mode of [2, 3, 4, 1]) {
    const before = rig.ship.position.clone();
    rig.setMode(mode, now);
    assert.deepEqual(rig.ship.position.toArray(), before.toArray());
    if (mode === 4) {
      assert.equal(rig.activeCamera, free);
      free.position.set(-40, 7, 16);
      rig.cancelFlight();
    }
    center.applyAxisAngle(new Vector3(0, 1, 0), 0.01);
    now += 300;
    rig.update(now, center, ringRadius);
    assert.ok(rig.ship.position.clone().sub(center).distanceTo(offset) < 1e-10);
  }
  assert.ok(rig.activeCamera.position.distanceTo(rig.ship.position) < 1e-10);
  assert.deepEqual(free.position.toArray(), [-40, 7, 16]);
});

test('portrait chase views frame the ship and Saturn at distinct scales', () => {
  const { rig, center } = observeSaturn();
  function projectedHalfWidth(mode) {
    rig.setMode(mode, 1000, true);
    const camera = rig.activeCamera;
    assert.equal(rig.ship.visible, true);
    for (const point of [rig.ship.position, center]) {
      const projected = point.clone().project(camera);
      assert.ok([projected.x, projected.y, projected.z].every(value => Math.abs(value) < 1));
    }
    const wing = new Vector3(0.46 * rig.ship.scale.x, 0, 0)
      .applyQuaternion(rig.ship.quaternion).add(rig.ship.position);
    return Math.abs(wing.project(camera).x - rig.ship.position.clone().project(camera).x);
  }
  const near = projectedHalfWidth(2);
  const nearFov = rig.activeCamera.fov;
  const far = projectedHalfWidth(3);
  assert.ok(near > 2 * far && far > 0);
  assert.ok(rig.activeCamera.fov >= nearFov);
});

test('cockpit zoom clamps the field of view without translating the eye or hull', () => {
  const { rig } = observeSaturn();
  const eye = rig.activeCamera.position.clone();
  const hull = rig.ship.position.clone();
  for (const [factor, expected] of [[0.001, 22], [1000, 65]]) {
    rig.zoomBy(factor);
    assert.equal(rig.activeCamera.fov, expected);
    assert.deepEqual(rig.activeCamera.position.toArray(), eye.toArray());
    assert.deepEqual(rig.ship.position.toArray(), hull.toArray());
  }
  rig.resetZoom();
  assert.equal(rig.activeCamera.fov, 50);
});
