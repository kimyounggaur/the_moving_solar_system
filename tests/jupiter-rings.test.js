import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as G from '../src/jupiter-rings.js';

const near = (actual, expected, tolerance, label = '') => assert.ok(Math.abs(actual - expected) <= tolerance, `${label} ${actual} ≠ ${expected} (±${tolerance})`);
const cosd = deg => Math.cos(deg * Math.PI / 180);

test('고리의 네 부분과 먼지를 대는 위성', () => {
  assert.deepEqual(G.RING_PARTS.map(p => [Number(G.inJupiterRadii(p.innerKm).toFixed(2)), Number(G.inJupiterRadii(p.outerKm).toFixed(2))]),
    [[1.29, 1.71], [1.71, 1.8], [1.8, 2.55], [1.8, 3.16]]);
  assert.equal(G.ringWidthKm('main'), 6500);
  assert.deepEqual(Object.values(G.RING_MOONS).map(m => Number(G.inJupiterRadii(m.aKm).toFixed(2))), [1.79, 1.8, 2.54, 3.1]);
  assert.deepEqual(Object.values(G.RING_MOONS).map(m => Number((m.periodDays * 24).toFixed(2))), [7.07, 7.16, 11.96, 16.19]);
  // 위성의 자리가 고리의 바깥 끝과 맞는다.
  for (const part of G.RING_PARTS.filter(p => p.id !== 'halo')) assert.ok(part.sources.some(id => Math.abs(G.RING_MOONS[id].aKm - part.outerKm) <= 4100), part.id);
  near(G.inJupiterRadii(G.IO_ORBIT_KM), 5.9, 0.005); near(G.blockedOneIn(), 169492, 1);
  near(G.synchronousOrbitKm(), 160010, 5); near(G.maxEarthPhaseDeg(), 11.08, 0.005);
  assert.throws(() => G.ringPart('e'), RangeError);
});

test('밝기의 학습용 모형', () => {
  assert.equal(G.dustBrightness(10), 1); assert.equal(G.iceBrightness(10), 1);
  near(G.dustBrightness(90), 2.67, 0.005); near(G.dustBrightness(170), 130.9, 0.05); near(G.dustBrightness(150), 33.2, 0.05);
  near(G.dustBrightness(170, 0.6), 53.9, 0.05); near(G.dustBrightness(170, 0.8), 353.6, 0.05);
  near(G.iceBrightness(90), 0.323, 0.001); near(G.iceBrightness(170), 0.001, 0.0005);
  assert.equal(G.scatterDeg(170), 10);
  // 위상 함수는 모든 방향으로 더하면 1이다.
  let sum = 0; const n = 20000;
  for (let i = 0; i < n; i++) { const c = -1 + (i + 0.5) * 2 / n; sum += G.henyeyGreenstein(c) * 2 * Math.PI * 2 / n; }
  near(sum, 1, 1e-4);
  for (let a = 0; a < 175; a += 5) assert.ok(G.dustBrightness(a + 5) > G.dustBrightness(a) && G.iceBrightness(a + 5) < G.iceBrightness(a), `${a}`);
});

test('일반 비행 장면의 고리', () => {
  near(0.75 * G.FLIGHT_RING.innerR, 0.81, 1e-12); near(0.75 * G.FLIGHT_RING.outerR, 0.85275, 1e-12);
  assert.ok(0.75 * G.FLIGHT_RING.outerR < 0.9125 - 0.0325, '이오 궤도의 안쪽');
  near(G.flightRingAlpha(cosd(29)), G.FLIGHT_RING_BASE_ALPHA, 1e-12);
  // 해를 등진 시점(낮쪽 158°, 기본 130°)에서는 보이지 않고, 밤쪽 시점(29°)에서만 보인다.
  assert.equal(G.flightRingAlpha(cosd(158)), 0); assert.equal(G.flightRingAlpha(cosd(130)), 0);
  assert.ok(G.flightRingAlpha(cosd(60)) > 0.05 && G.flightRingAlpha(cosd(10)) === 0.8);
  assert.equal(G.flightRingAlpha(cosd(158), { emphasized: true }), G.FLIGHT_RING_EMPHASIS.floor);
  near(G.flightRingAlpha(cosd(29), { emphasized: true }), 0.748, 0.0005);
  assert.deepEqual([0, 0.55, 0.8, 0.96, 1, 1.2, -0.1].map(t => Number(G.flightRingProfile(t).toFixed(3))), [0, 1, 1, 0.5, 0, 0, 0]);
});
