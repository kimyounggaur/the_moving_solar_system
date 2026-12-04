import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3, Sphere, Ray } from 'three';
import { VENUS_DAY, VENUS_DAY_TEXT, venusDayAngles, venusDayStatus, advanceVenusDay,
  fitVenusDayView, nextVenusDayClouds } from '../src/venus-day-observation.js';
import { planetDaySample, solarDayDays } from '../src/inner-planets.js';

const close = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, a + ' ≠ ' + b);
const toDeg = radians => radians * 180 / Math.PI;

test('Venus surface rotates backward and cloud laps share the same model', () => {
  close(venusDayAngles(0).surface, 0);
  close(venusDayAngles(0).clouds, 0);
  close(venusDayAngles(solarDayDays('venus')).surface, -2 * Math.PI);
  assert.equal(solarDayDays('venus').toFixed(3), '116.752');
  close(venusDayAngles(4).clouds - venusDayAngles(4).surface, -2 * Math.PI);
  const oneDayFlag = new Vector3(0, .5, Math.sqrt(3) / 2).applyAxisAngle(new Vector3(0, 1, 0), venusDayAngles(1).surface);
  assert.ok(oneDayFlag.x < 0, 'first day flag moves toward Sun at −X');
  close(venusDayStatus(117).cloudLaps, 29.25);
  assert.equal(Math.round(Math.abs(toDeg(venusDayAngles(4).surface)) * 10) / 10, 12.3);
  assert.equal(Math.round(Math.abs(toDeg(venusDayAngles(4).clouds))), 372);
  assert.equal(Math.round(Math.abs(toDeg(venusDayAngles(1).surface)) * 10) / 10, 3.1);
  assert.equal(Math.round(Math.abs(toDeg(venusDayAngles(1).clouds))), 93);
});

test('native day labels and spoken states match all specified checkpoints and the common model', () => {
  const expected = [
    [0, 'sunrise', '0일째 · 해돋이 · 해가 서쪽 지평선에 있습니다'],
    [12, 'day', '12일째 · 낮 · 해가 서쪽 하늘에서 올라갑니다'],
    [29, 'noon', '29일째 · 한낮 · 해가 가장 높이 떠 있습니다'],
    [45, 'day', '45일째 · 낮 · 해가 동쪽 하늘로 내려갑니다'],
    [58, 'sunset', '58일째 · 해넘이 · 해가 동쪽 지평선에 있습니다'],
    [88, 'midnight', '88일째 · 한밤 · 해는 땅 아래에 있습니다'],
    [117, 'sunrise', '117일째 · 다음 해돋이 · 구름은 그동안 29바퀴를 돌았습니다'],
  ];
  for (const [day, phase, text] of expected) {
    const actual = venusDayStatus(day);
    assert.equal(actual.localTime, phase);
    assert.equal(actual.localTime, planetDaySample('venus', day, 90).localTime);
    assert.equal(actual.text, text);
  }
  assert.equal(venusDayStatus(117).spoken, VENUS_DAY_TEXT.ended);
});

test('local playback is frame-independent and stops exactly at 117', () => {
  for (const speed of ['day', 'clouds']) {
    for (const hz of [30, 60, 120]) {
      let state = { day: 0, playing: true, speed, ended: false };
      for (let i = 0; i < hz * 3; i++) state = advanceVenusDay(state, 1 / hz);
      close(state.day, VENUS_DAY.speeds[speed] * 3);
      assert.ok(state.playing);
      state = { ...state, day: 116.99 };
      state = advanceVenusDay(state, .05);
      assert.equal(state.day, 117);
      assert.equal(state.playing, false);
      assert.equal(state.ended, true);
      assert.equal(advanceVenusDay(state, .05).day, 117);
    }
  }
  assert.deepEqual(advanceVenusDay({ day: 29, playing: false, speed: 'day' }, .2),
    { day: 29, playing: false, speed: 'day', ended: false });
});

const R = .11875, center = new Vector3(4, 0, 0);
const layouts = [
  [1440, 900, { left: 12, top: 68, right: 1000, bottom: 888 }],
  [390, 844, { left: 12, top: 58, right: 378, bottom: 460 }],
  [320, 568, { left: 12, top: 58, right: 308, bottom: 300 }],
  [844, 390, { left: 12, top: 58, right: 502, bottom: 378 }],
];
function setupCamera(width, height, safeRect) {
  const camera = new PerspectiveCamera(24, width / height, .002, 3000);
  const previous = camera.position.clone();
  const pose = fitVenusDayView({ camera, center, radius: R, safeRect, width, height });
  assert.deepEqual(camera.position, previous);
  camera.position.copy(pose.position); camera.lookAt(pose.target); camera.updateMatrixWorld(true);
  return { camera, pose };
}

test('native camera fits the projected cloud sphere at 60–64% of the safe rectangle on all four screens', () => {
  for (const [width, height, rect] of layouts) {
    const { camera, pose } = setupCamera(width, height, rect);
    const worldRadius = R * VENUS_DAY.cloudScale;
    const direction = camera.position.clone().sub(center).normalize();
    const up = new Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const right = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const distance = center.distanceTo(camera.position);
    const tangentRadius = worldRadius * Math.sqrt(1 - (worldRadius / distance) ** 2);
    const tangentCenter = center.clone().addScaledVector(direction, worldRadius ** 2 / distance);
    const pixels = Array.from({ length: 360 }, (_, i) => {
      const angle = i * Math.PI / 180;
      const p = tangentCenter.clone().addScaledVector(up, Math.cos(angle) * tangentRadius)
        .addScaledVector(right, Math.sin(angle) * tangentRadius).project(camera);
      return [(1 + p.x) * width / 2, (1 - p.y) * height / 2];
    });
    assert.ok(pixels.every(([x, y]) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom));
    const xs = pixels.map(p => p[0]), ys = pixels.map(p => p[1]);
    const ratio = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
      / Math.min(rect.right - rect.left, rect.bottom - rect.top);
    assert.ok(ratio >= .60 && ratio <= .64, String(ratio));
    close(pose.minDistance, R * 1.6); close(pose.maxDistance, R * 40);
  }
});

test('default Venus camera sees raised flag head through a full day without a sphere collision', () => {
  const { camera } = setupCamera(...layouts[0]);
  const sphere = new Sphere(center, R * VENUS_DAY.cloudScale);
  const initial = new Vector3(0, .5, Math.sqrt(3) / 2).multiplyScalar(R * 1.2);
  for (let i = 0; i <= 360; i++) {
    const day = solarDayDays('venus') * i / 360;
    const head = initial.clone().applyAxisAngle(new Vector3(0, 1, 0), venusDayAngles(day).surface).add(center);
    const ray = new Ray(camera.position, head.clone().sub(camera.position).normalize());
    const intersection = ray.intersectSphere(sphere, new Vector3());
    assert.ok(!intersection || intersection.distanceTo(camera.position) >= head.distanceTo(camera.position),
      'flag occluded on day ' + day);
  }
});

test('cloud button cycles its three prescribed opacities and explanatory copy is stable', () => {
  assert.ok(Object.isFrozen(VENUS_DAY));
  assert.ok(Object.isFrozen(VENUS_DAY_TEXT));
  assert.equal(VENUS_DAY_TEXT.legendLines.length, 7);
  assert.deepEqual(VENUS_DAY.cloudOpacity, { translucent: .55, clear: 0, real: 1 });
  assert.deepEqual([nextVenusDayClouds('translucent'), nextVenusDayClouds('clear'), nextVenusDayClouds('real')],
    ['clear', 'real', 'translucent']);
  assert.deepEqual(Object.values(VENUS_DAY_TEXT.clouds), ['구름: 반투명', '구름: 걷기', '구름: 실제처럼']);
});
