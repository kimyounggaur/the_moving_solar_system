import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { createSaturnRingPose, constrainSaturnRingCamera, SATURN_RING_CAMERA_LIMITS } from '../src/saturn-ring-camera.js';

const radius = .625;
const near = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, `${a} differs from ${b}`);

function fixture() {
  const orbit = new Group(), frame = new Group();
  orbit.add(frame);
  orbit.rotation.y = .8;
  frame.position.set(13, 0, 0);
  frame.rotation.z = MathUtils.degToRad(27);
  frame.updateWorldMatrix(true, false);
  const camera = new PerspectiveCamera(50, 1, .002, 3000);
  return { orbit, frame, camera };
}

function guardLocal(camera, frame, target, eye, previousLocalEye) {
  camera.position.copy(frame.localToWorld(eye.clone()));
  return constrainSaturnRingCamera({ camera, frame, radius, localTarget: target, previousLocalEye });
}

test('entry chooses the sun-relative ring point and places it in each unobstructed viewport', () => {
  for (const [width, height, rect] of [
    [1100, 760, { left: 150, top: 150, right: 724, bottom: 460 }],
    [390, 844, { left: 16, top: 160, right: 374, bottom: 450 }],
    [320, 568, { left: 16, top: 160, right: 304, bottom: 310 }],
    [844, 390, { left: 240, top: 140, right: 828, bottom: 290 }],
  ]) {
    const { frame, camera } = fixture();
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const oldEye = camera.position.clone(), oldUp = camera.up.clone();
    const pose = createSaturnRingPose({ camera, frame, radius, safeRect: rect, viewportWidth: width, viewportHeight: height });
    assert.ok(camera.position.equals(oldEye));
    assert.ok(camera.up.equals(oldUp));
    near(pose.localTarget.length(), 2.15 * radius);
    near(pose.localTarget.y, 0);
    const sun = frame.worldToLocal(new Vector3());
    const expected = Math.atan2(sun.z, sun.x) + MathUtils.degToRad(35);
    near(pose.localTarget.x, Math.cos(expected) * 2.15 * radius);
    near(pose.localTarget.z, Math.sin(expected) * 2.15 * radius);
    near(pose.localEye.y, .085);
    near(pose.minDistance, .075); near(pose.maxDistance, .42);
    camera.position.copy(pose.worldPosition); camera.lookAt(pose.worldTarget); camera.updateMatrixWorld();
    const projected = pose.worldTarget.clone().project(camera);
    near((projected.x + 1) * width / 2, (rect.left + rect.right) / 2);
    near((1 - projected.y) * height / 2, (rect.top + rect.bottom) / 2);
  }
});

test('safe eye guard keeps dragging and zooming above the slab and outside the protected body', () => {
  const { camera, frame } = fixture();
  const pose = createSaturnRingPose({ camera, frame, radius, viewportWidth: 960, viewportHeight: 600 });
  const target = pose.localTarget;
  const before = pose.localEye;
  for (const offset of [new Vector3(0, -.5, 0), new Vector3(0, 0, 0), new Vector3(-2, .001, 3), new Vector3(0, 3, 0), new Vector3(.12, .09, .08)]) {
    const corrected = guardLocal(camera, frame, target, target.clone().add(offset), before);
    const eye = corrected.localEye, distance = eye.distanceTo(target);
    assert.ok(eye.y >= .065 - 1e-12);
    assert.ok(distance >= .075 - 1e-12 && distance <= .42 + 1e-12);
    assert.ok(Math.hypot(eye.x, eye.z) > radius + .009 + radius * .06);
    assert.equal(corrected.travelSafe, true);
    const looking = camera.getWorldDirection(new Vector3());
    const expected = corrected.worldTarget.clone().sub(camera.position).normalize();
    assert.ok(looking.distanceTo(expected) < 1e-10);
    const projected = corrected.worldTarget.clone().project(camera);
    near(projected.x, 0);
    near(projected.y, 0);
    for (let step = 0; step <= 20; step++) {
      const point = before.clone().lerp(eye, step / 20);
      assert.ok(point.y >= .065 - 1e-12);
      assert.ok(point.length() > radius + .009 + radius * .06);
    }
  }
  const unsafePrevious = target.clone();
  assert.equal(guardLocal(camera, frame, target, pose.localEye, unsafePrevious).travelSafe, false);
  assert.equal(SATURN_RING_CAMERA_LIMITS.minHeight, .065);
});

test('layout changes and orbital movement retain the chosen band angle and observer offset', () => {
  const { orbit, camera, frame } = fixture();
  const initial = createSaturnRingPose({ camera, frame, radius, viewportWidth: 390, viewportHeight: 844 });
  const customOffset = initial.localOffset.clone().multiplyScalar(1.5);
  const initialUp = camera.up.clone();
  orbit.rotation.y += 1.7;
  frame.updateWorldMatrix(true, false);
  const resized = createSaturnRingPose({ camera, frame, radius, viewportWidth: 844, viewportHeight: 390,
    safeRect: { left: 220, top: 130, right: 828, bottom: 290 },
    localTarget: initial.localTarget, localOffset: customOffset });
  assert.ok(resized.localTarget.equals(initial.localTarget));
  assert.ok(resized.localOffset.distanceTo(customOffset) < 1e-12);
  assert.ok(resized.worldPosition.distanceTo(initial.worldPosition) > 1);
  assert.ok(camera.up.equals(initialUp));
  camera.position.copy(resized.worldPosition);
  const corrected = constrainSaturnRingCamera({ camera, frame, radius,
    localTarget: resized.localTarget, previousLocalEye: resized.localEye });
  assert.equal(corrected.corrected, false);
  assert.ok(corrected.localOffset.distanceTo(customOffset) < 1e-12);
});
