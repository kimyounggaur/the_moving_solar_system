import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { fitNeptuneView, neptuneViewSamples } from '../src/neptune-camera.js';

const radius = .30;
const layouts = [
  { width: 960, height: 600, rect: { left: 180, top: 100, right: 590, bottom: 420 } },
  { width: 390, height: 844, rect: { left: 16, top: 110, right: 374, bottom: 550 } },
  { width: 320, height: 568, rect: { left: 16, top: 110, right: 304, bottom: 270 } },
  { width: 844, height: 390, rect: { left: 16, top: 80, right: 620, bottom: 230 } },
];

function frame() {
  const result = new Group();
  result.position.set(15, .3, -9);
  result.rotation.z = MathUtils.degToRad(28);
  return result;
}

function project(camera, point, width, height) {
  const value = point.clone().project(camera);
  return { x: (value.x + 1) * width / 2, y: (1 - value.y) * height / 2, depth: value.z };
}

test('overview and Adams presets fit their samples inside asymmetric desktop and mobile bounds', () => {
  for (const layout of layouts) {
    for (const preset of ['neptune-rings', 'neptune-adams']) {
      const camera = new PerspectiveCamera(50, layout.width / layout.height, .002, 3000);
      camera.position.set(0, 6, 13);
      const originalPose = camera.position.clone();
      const model = frame();
      const pose = fitNeptuneView({ camera, frame: model, radius, preset, safeRect: layout.rect,
        viewportWidth: layout.width, viewportHeight: layout.height });
      assert.deepEqual(camera.position, originalPose, 'fitting leaves the live pose to the transition');
      camera.position.copy(pose.worldPosition); camera.lookAt(pose.worldTarget); camera.updateMatrixWorld(true);
      const center = project(camera, pose.worldTarget, layout.width, layout.height);
      assert.ok(Math.abs(center.x - (layout.rect.left + layout.rect.right) / 2) < 1e-8);
      assert.ok(Math.abs(center.y - (layout.rect.top + layout.rect.bottom) / 2) < 1e-8);
      for (const point of neptuneViewSamples(radius, preset)) {
        const sample = project(camera, model.localToWorld(point), layout.width, layout.height);
        assert.ok(sample.x >= layout.rect.left + 12 - 1e-8 && sample.x <= layout.rect.right - 12 + 1e-8);
        assert.ok(sample.y >= layout.rect.top + 12 - 1e-8 && sample.y <= layout.rect.bottom - 12 + 1e-8);
        assert.ok(sample.depth > -1 && sample.depth < 1);
      }
      assert.ok(model.worldToLocal(pose.worldPosition.clone()).distanceTo(pose.localTarget.clone().add(pose.localOffset)) < 1e-10);
    }
  }
});

test('layout changes retain the dragged orbit direction and a sufficiently distant user zoom', () => {
  const model = frame();
  const camera = new PerspectiveCamera(50, 390 / 844, .002, 3000);
  const offset = new Vector3(-.4, .7, .5).normalize().multiplyScalar(6);
  const pose = fitNeptuneView({ camera, frame: model, radius, preset: 'neptune-adams',
    safeRect: layouts[1].rect, viewportWidth: 390, viewportHeight: 844,
    localOffset: offset, preserveDistance: true });
  assert.ok(pose.localOffset.clone().normalize().distanceTo(offset.clone().normalize()) < 1e-12);
  assert.ok(pose.localOffset.length() >= offset.length() - 1e-12);
  camera.aspect = 844 / 390; camera.updateProjectionMatrix();
  const resized = fitNeptuneView({ camera, frame: model, radius, preset: 'neptune-adams',
    safeRect: layouts[3].rect, viewportWidth: 844, viewportHeight: 390,
    localOffset: pose.localOffset, preserveDistance: true });
  assert.ok(resized.localOffset.clone().normalize().distanceTo(offset.clone().normalize()) < 1e-12);
  assert.ok(resized.localOffset.length() >= pose.localOffset.length() - 1e-12);
});

test('a user overview zoom inside the conservative initial distance stays unchanged when its samples fit', () => {
  const model = frame();
  const camera = new PerspectiveCamera(50, 960 / 600, .002, 3000);
  const layout = { left: 12, top: 12, right: 948, bottom: 588 };
  const initial = fitNeptuneView({ camera, frame: model, radius, safeRect: layout,
    viewportWidth: 960, viewportHeight: 600 });
  const closeOffset = initial.localOffset.clone().multiplyScalar(.92);
  const retained = fitNeptuneView({ camera, frame: model, radius, safeRect: layout,
    viewportWidth: 960, viewportHeight: 600, localOffset: closeOffset, preserveDistance: true });
  assert.ok(closeOffset.length() < initial.distance);
  assert.ok(Math.abs(retained.distance - closeOffset.length()) < 1e-12);
});

test('the zoom bound keeps the eye outside Neptune throughout an orbit around an offset arc target', () => {
  const camera = new PerspectiveCamera(50, 960 / 600, .002, 3000);
  const pose = fitNeptuneView({ camera, frame: frame(), radius, preset: 'neptune-adams',
    safeRect: layouts[0].rect, viewportWidth: 960, viewportHeight: 600 });
  for (let index = 0; index < 100; index++) {
    const azimuth = index * Math.PI * 2 / 100;
    for (const elevation of [-Math.PI / 2, -.5, 0, .5, Math.PI / 2]) {
      const direction = new Vector3(Math.cos(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.sin(azimuth) * Math.cos(elevation));
      const eye = pose.localTarget.clone().addScaledVector(direction, pose.minDistance);
      assert.ok(eye.length() >= radius + 2 * camera.near - 1e-12);
    }
  }
});
