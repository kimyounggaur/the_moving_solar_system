import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../src/asteroid-deflection.js';

const near = (actual, expected, tolerance, label = '') =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label} ${actual} ≠ ${expected} (±${tolerance})`);

test('1. DART: 한 바퀴 시간이 715분에서 682분으로 줄었다', () => {
  assert.equal(D.DEFLECTION_MODEL_VERSION, 'deflect-v1');
  assert.equal(D.dimorphosPeriodMin(false), 715);
  assert.equal(D.dimorphosPeriodMin(true), 682);
  near(D.periodChangeFraction(), 0.04615, 0.00001);
  near(D.changeOverPrediction(), 3.3, 1e-12);
  near(D.orbitRadiusRatio(), 0.96899, 0.00001);
});

test('2. 작은 변화가 쌓인다: 한 달 뒤 2.9바퀴 앞선다', () => {
  near(D.lapsInDays(30, false), 60.42, 0.001);
  near(D.lapsInDays(30, true), 63.343, 0.001);
  near(D.lapsAhead(30), 2.923, 0.001);
  near(D.lapsAhead(1), 0.0974, 0.0001);
  near(D.dimorphosAngleDeg(11 + 55 / 60, false), 360, 1e-9, '부딪히기 전 한 바퀴');
  near(D.dimorphosAngleDeg(11 + 22 / 60, true), 360, 1e-9, '부딪힌 뒤 한 바퀴');
  near(D.aheadDeg(1), 35.08, 0.01, '하루 뒤 앞선 각');
  near(D.daysToLeadOneLap(), 10.26, 0.01, '한 바퀴를 앞서는 날수');
  assert.equal(D.lapsAhead(0), 0);
  assert.throws(() => D.lapsAhead(Number.NaN), RangeError);
});

test('3. 아포피스: 정지 궤도보다 안쪽을 지나지만 지구에는 닿지 않는다', () => {
  near(D.geostationaryRadiusKm(), 42164, 1);
  near(D.geostationaryAltitudeKm(), 35786, 1);
  assert.equal(D.apophisCenterDistanceKm(), 38371);
  const c = D.apophisComparison();
  near(c.overMoon, 0.0998, 0.0001);
  near(c.overGeostationary, 0.91, 0.001);
  assert.equal(c.insideGeostationary, true);
  assert.equal(c.missesEarth, true);
});
