import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createAxisFrame } from '../src/axis-frame.js';
import { lsFromGeometry } from '../src/mars.js';

const tilt = THREE.MathUtils.degToRad(25);
const up = new THREE.Vector3(0, 1, 0);
const expectedAxis = new THREE.Vector3(-Math.sin(tilt), Math.cos(tilt), 0);
const near = (actual, expected, tolerance = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected}`);

function fixture() {
  const scene = new THREE.Scene();
  const orbit = new THREE.Group();
  const holder = new THREE.Group();
  const body = new THREE.Object3D();
  scene.add(orbit);
  orbit.add(holder);
  holder.position.x = 10;
  holder.add(body);
  body.rotation.z = tilt;
  return { orbit, holder, body };
}

test('Mars axis stays fixed through combinations of orbit and spin', () => {
  const { orbit, holder, body } = fixture();
  const axis = createAxisFrame({ holder, body, tiltDeg: 25, name: 'mars-axis' });
  assert.equal(axis.frame.name, 'mars-axis');
  assert.equal(body.parent, axis.frame);
  for (const angle of [0, 1, 2.5, 4]) {
    orbit.rotation.y = angle;
    for (const spin of [0, 1, 2, 3, 4, 5, 6]) {
      body.rotation.y = spin;
      axis.updateTransform();
      const actualAxis = up.clone().transformDirection(body.matrixWorld);
      assert.ok(actualAxis.distanceTo(axis.axisWorld()) <= 1e-9);
      assert.ok(actualAxis.distanceTo(expectedAxis) <= 1e-9);
      assert.ok(body.getWorldPosition(new THREE.Vector3()).distanceTo(holder.getWorldPosition(new THREE.Vector3())) <= 1e-9);
    }
  }
});

test('world tilt measures 25 degrees while the body spins', () => {
  const { orbit, holder, body } = fixture();
  const axis = createAxisFrame({ holder, body, tiltDeg: 25 });
  orbit.rotation.y = 3;
  body.rotation.y = 4;
  axis.updateTransform();
  near(THREE.MathUtils.radToDeg(up.angleTo(axis.axisWorld())), 25);
  // Compare against the scene graph as well as the pure world-axis accessor.
  near(THREE.MathUtils.radToDeg(up.angleTo(up.clone().transformDirection(body.matrixWorld))), 25);
});

test('Ls increases from 90 degrees with the scene orbit angle', () => {
  const { orbit, holder, body } = fixture();
  const axis = createAxisFrame({ holder, body, tiltDeg: 25 });
  for (const angle of [0, 1, 2.5, 4]) {
    orbit.rotation.y = angle;
    axis.updateTransform();
    near(lsFromGeometry(axis.axisWorld(), holder.getWorldPosition(new THREE.Vector3())),
      (90 + THREE.MathUtils.radToDeg(angle)) % 360);
  }
});

test('former direct body tilt produces subsolar latitude dependent on spin', () => {
  const { orbit, holder, body } = fixture();
  for (const angle of [0, 1, 2.5, 4]) {
    orbit.rotation.y = angle;
    [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2].forEach((spin, index) => {
      body.rotation.y = spin;
      body.updateWorldMatrix(true, false);
      const oldAxis = up.clone().transformDirection(body.matrixWorld);
      const toSun = holder.getWorldPosition(new THREE.Vector3()).negate().normalize();
      const subsolar = THREE.MathUtils.radToDeg(Math.asin(oldAxis.dot(toSun)));
      near(subsolar, THREE.MathUtils.radToDeg(Math.asin(Math.sin(tilt) * Math.cos(spin))));
      near(subsolar, [25, 0, -25, 0][index]);
    });
  }
});

test('disposing restores parent, original tilt and current spin', () => {
  const { holder, body } = fixture();
  body.rotation.x = 0.1;
  body.rotation.y = 2;
  const axis = createAxisFrame({ holder, body, tiltDeg: 25 });
  assert.equal(body.rotation.x, 0);
  assert.equal(body.rotation.z, 0);
  assert.equal(body.rotation.y, 2);
  body.rotation.y = 3.1;
  axis.dispose();
  axis.dispose();
  axis.updateTransform();
  assert.equal(body.parent, holder);
  assert.equal(body.rotation.x, 0.1);
  assert.equal(body.rotation.z, tilt);
  assert.equal(body.rotation.y, 3.1);
  assert.equal(axis.frame.parent, null);
});
