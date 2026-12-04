import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { solarRotationMarkerLocal, solarRotationMarkerOpacity } from '../src/solar-rotation-visuals.js';
import { fitSolarRotationView, SOLAR_ROTATION_VIEW } from '../src/solar-rotation-observation.js';

const near = (actual, expected, tolerance = 1e-3) => assert.ok(Math.abs(actual - expected) < tolerance,
  `${actual} differs from ${expected}`);

test('three latitude markers start on one meridian then each lags by the observed rate', () => {
  const start = -.6, radius = 1.5;
  for (const latitude of [0, 30, 60]) {
    const marker = solarRotationMarkerLocal(latitude, 0, start, radius);
    near(Math.atan2(marker.x, marker.z), start);
    near(marker.length(), radius * 1.01);
  }
  for (const [latitude, lag] of [[30, 13.886], [60, 69.618]]) {
    const marker = solarRotationMarkerLocal(latitude, 24.936, start, radius);
    near(THREE.MathUtils.radToDeg(start - Math.atan2(marker.x, marker.z)), lag, .002);
  }
});

test('marker opacity never renders behind globe or near its limb', () => {
  assert.equal(solarRotationMarkerOpacity(2, 0), 0);
  assert.equal(solarRotationMarkerOpacity(2, -.2), 0);
  assert.equal(solarRotationMarkerOpacity(.6, 1), 0);
  assert.equal(solarRotationMarkerOpacity(1.6, 1), 1);
  assert.ok(solarRotationMarkerOpacity(1, 1) > 0 && solarRotationMarkerOpacity(1, 1) < 1);
});

for (const [width, height, safeRect] of [
  [360, 640, { left: 12, right: 348, top: 370, bottom: 628 }],
  [390, 844, { left: 12, right: 378, top: 370, bottom: 832 }],
  [844, 390, { left: 342, right: 832, top: 68, bottom: 378 }],
  [1440, 900, { left: 12, right: 1428, top: 360, bottom: 888 }],
]) test(`fit safe solar disk at ${width}x${height}, without moving supplied camera`, () => {
  const camera = new THREE.PerspectiveCamera(24, width / height, .01, 1000);
  camera.position.set(3, 3, 3);
  const center = new THREE.Vector3(0, 0, 0), radius = 1.5;
  const original = camera.position.clone();
  const pose = fitSolarRotationView({ camera, center, radius, safeRect, width, height });
  assert.deepEqual(camera.position.toArray(), original.toArray());
  near(pose.minDistance, SOLAR_ROTATION_VIEW.minDistanceRatio * radius);
  const angularRadius = radius / Math.sqrt(pose.position.lengthSq() - radius ** 2);
  const diameter = angularRadius / Math.tan(THREE.MathUtils.degToRad(12)) * height;
  near(diameter, .88 * Math.min(safeRect.right - safeRect.left, safeRect.bottom - safeRect.top), 1);
  camera.position.copy(pose.position); camera.lookAt(center); camera.updateMatrixWorld();
  const projected = center.clone().project(camera);
  const screenX = (projected.x + 1) * width / 2, screenY = (1 - projected.y) * height / 2;
  near(screenX, (safeRect.left + safeRect.right) / 2, .001);
  near(screenY, (safeRect.top + safeRect.bottom) / 2, .001);
  const preservePosition = new THREE.Vector3(3, 5, 8);
  const retained = fitSolarRotationView({ camera, center, radius, safeRect, width, height, preservePosition });
  near(retained.position.clone().normalize().dot(preservePosition.clone().normalize()), 1);
  assert.ok(retained.position.length() >= preservePosition.length());
});
