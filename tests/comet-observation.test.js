import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { COMET_PRESETS, cometObservationStage, fitCometObservationView } from '../src/comet-observation.js';
import { sampleCometAt, cometTimeForTrueAnomaly } from '../src/comet-system.js';

const layouts = [
  [1440, 900, { left: 180, top: 205, right: 1300, bottom: 800 }],
  [390, 844, { left: 12, top: 300, right: 378, bottom: 832 }],
  [320, 568, { left: 12, top: 300, right: 308, bottom: 556 }],
  [844, 390, { left: 140, top: 160, right: 740, bottom: 290 }],
];
const axes = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
function bounds(sample, sunPosition) {
  const points = [];
  for (const axis of axes) for (const sign of [-1, 1]) {
    points.push(sunPosition.clone().addScaledVector(axis, sign * 1.5));
    points.push(sample.center.clone().add(sunPosition).addScaledVector(axis, sign * 3.1 * sample.activity));
  }
  points.push(sample.center.clone().add(sunPosition).addScaledVector(sample.out, 2.3 * sample.activity));
  return points;
}
function projection(camera, point, width, height) {
  const p = point.clone().project(camera);
  return { x: (p.x + 1) * width / 2, y: (1 - p.y) * height / 2, z: p.z };
}

test('contextual comet camera contains sun, tail envelope and nucleus across all presets and mobile bounds', () => {
  const sunPosition = new Vector3(4, -.7, 2);
  for (const preset of Object.values(COMET_PRESETS)) {
    const sample = sampleCometAt(cometTimeForTrueAnomaly(preset.anomaly));
    const points = bounds(sample, sunPosition);
    const before = sample.center.clone();
    for (const [width, height, safeRect] of layouts) {
      const camera = new PerspectiveCamera(50, width / height, .002, 3000);
      camera.position.set(0, 6, 14);
      const position = camera.position.clone();
      const pose = fitCometObservationView({ camera, sample, sunPosition, points, safeRect, width, height });
      assert.deepEqual(camera.position, position, 'the app owns pose movement');
      camera.position.copy(pose.position);
      camera.lookAt(pose.target);
      camera.updateMatrixWorld(true);
      const center = projection(camera, pose.target, width, height);
      assert.ok(Math.abs(center.x - (safeRect.left + safeRect.right) / 2) < 1e-7);
      assert.ok(Math.abs(center.y - (safeRect.top + safeRect.bottom) / 2) < 1e-7);
      for (const point of points) {
        const pixel = projection(camera, point, width, height);
        assert.ok(pixel.x > safeRect.left && pixel.x < safeRect.right, JSON.stringify(pixel));
        assert.ok(pixel.y > safeRect.top && pixel.y < safeRect.bottom, JSON.stringify(pixel));
        assert.ok(pixel.z > -1 && pixel.z < 1, JSON.stringify(pixel));
      }
      assert.deepEqual(sample.center, before, 'camera fitting must not change the model');
    }
  }
});

test('default view preserves inbound, perihelion and outbound angle categories in projection', () => {
  for (const key of ['inbound', 'perihelion', 'outbound']) {
    const preset = COMET_PRESETS[key];
    const sample = sampleCometAt(cometTimeForTrueAnomaly(preset.anomaly));
    const camera = new PerspectiveCamera(50, 390 / 844, .002, 3000);
    const safeRect = layouts[1][2];
    const pose = fitCometObservationView({ camera, sample, sunPosition: new Vector3(),
      points: bounds(sample, new Vector3()), safeRect, width: 390, height: 844 });
    camera.position.copy(pose.position); camera.lookAt(pose.target); camera.updateMatrixWorld();
    const origin = sample.center.clone().project(camera);
    const heading = sample.center.clone().add(sample.heading).project(camera).sub(origin);
    const out = sample.center.clone().add(sample.out).project(camera).sub(origin);
    heading.z = out.z = 0;
    const cosine = heading.normalize().dot(out.normalize());
    if (key === 'inbound') assert.ok(cosine < -.4);
    else if (key === 'outbound') assert.ok(cosine > .4);
    else assert.ok(Math.abs(cosine) < .08);
  }
});

test('resize retains observer direction and distant zoom while reframing the bound', () => {
  const sample = sampleCometAt(cometTimeForTrueAnomaly(COMET_PRESETS.outbound.anomaly));
  const camera = new PerspectiveCamera(50, 320 / 568, .002, 3000);
  const previousTarget = new Vector3(-.4, .8, -1);
  const offset = new Vector3(.6, 1.3, 2).normalize().multiplyScalar(120);
  const preservePosition = previousTarget.clone().add(offset);
  const pose = fitCometObservationView({ camera, sample, points: bounds(sample, new Vector3()),
    sunPosition: new Vector3(), safeRect: layouts[2][2], width: 320, height: 568,
    previousTarget, preservePosition });
  const actual = pose.position.clone().sub(pose.target);
  assert.ok(actual.clone().normalize().dot(offset.clone().normalize()) > .99999999);
  assert.ok(actual.length() >= 120 - 1e-9);
});

test('named phases match the prescribed far, incoming, perihelion and outgoing positions', () => {
  for (const [key, preset] of Object.entries(COMET_PRESETS)) {
    assert.equal(cometObservationStage(cometTimeForTrueAnomaly(preset.anomaly)), key);
  }
  assert.equal(cometObservationStage(-.01), 'far');
  assert.equal(cometObservationStage(180), 'far');
});
