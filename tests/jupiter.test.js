import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as J from '../src/jupiter.js';

const near = (actual, expected, tolerance, label = '') => assert.ok(Math.abs(actual - expected) <= tolerance, `${label} ${actual} ≠ ${expected} (±${tolerance})`);

test('세 가지 하루와 벌어지는 각', () => {
  const hms = s => [Math.floor(s / 3600), Math.floor(s % 3600 / 60), Number((s % 60).toFixed(3))];
  assert.deepEqual(hms(J.rotationSeconds('I')), [9, 50, 30.003]);
  assert.deepEqual(hms(J.rotationSeconds('II')), [9, 55, 40.632]);
  assert.deepEqual(hms(J.rotationSeconds('III')), [9, 55, 29.711]);
  for (const id of ['I', 'II', 'III']) near(360 * 86400 / J.rotationSeconds(id), J.ROTATION_SYSTEMS[id].degPerDay, 0.006, id);
  near(J.returnLeadSeconds(), 310.629, 1e-9); near(J.leadDegPerRotation(), 3.1563, 5e-5);
  near(J.leadDeg(10), 31.56, 0.005); near(J.leadDeg(100), 315.63, 0.005);
  near(J.lapRotations(), 114.06, 0.005); near(J.lapDays(), 47.18, 0.005);
  near(J.equatorCircumferenceKm(), 449197, 1); near(J.equatorSpeedKmS('III'), 12.57, 0.005);
  near(J.windDifferenceMS(), 110.2, 0.05); near(J.windDifferenceMS() * 3.6, 397, 0.5);
  assert.throws(() => J.rotationSeconds('IV'), RangeError);
});

test('적도의 띠', () => {
  assert.deepEqual([0, 6, 8, 10, 25, -8].map(lat => Number(J.bandWeight(lat).toFixed(3))), [1, 1, 0.5, 0, 0, 0.5]);
  assert.equal(J.cloudRotationSeconds(0), J.rotationSeconds('I'));
  assert.equal(J.cloudRotationSeconds(J.DAY_MARKERS.midlat.latDeg), J.rotationSeconds('II'));
  assert.ok(J.cloudRotationSeconds(8) > J.rotationSeconds('I') && J.cloudRotationSeconds(8) < J.rotationSeconds('II'));
  assert.equal(J.bandWeight(J.MAP_GREAT_RED_SPOT.latDeg), 0);
});

test('대적점의 크기', () => {
  assert.deepEqual(J.GREAT_RED_SPOT_SIZES.map(s => Number(J.earthDiameters(s.widthKm).toFixed(2))), [3.21, 1.83, 1.64, 1.4, 1.29]);
  near(J.spotLapHours(), 81, 0.05); near(J.spotLapHours() / 9.925, 8.2, 0.05);
});

test('납작한 모양', () => {
  assert.deepEqual(J.SHAPE_IDS.map(id => Number((100 * J.flattening(id)).toFixed(2))), [0.34, 6.49, 9.8]);
  assert.deepEqual(J.SHAPE_IDS.map(id => Math.round(J.equatorSpeedKmH(id))), [1674, 45259, 35536]);
  assert.deepEqual(J.SHAPE_IDS.map(id => Number((100 * J.spinRatio(id)).toFixed(2))), [0.35, 8.92, 15.48]);
  assert.deepEqual(J.SHAPE_IDS.map(id => Number((J.flattening(id) / J.spinRatio(id)).toFixed(2))), [0.97, 0.73, 0.63]);
  assert.deepEqual(J.SHAPE_IDS.map(id => Number(J.scaleReading(id).toFixed(1))), [99.5, 85.6, 73.8]);
  near(J.meanRadiusKm('jupiter'), 69911, 0.5);
  const real = J.shapeForDay(J.DAY_HOURS_REAL);
  near(real.eqDiameterKm, 142984, 1e-6); near(real.polarDiameterKm, 133708, 1e-6); near(real.differenceKm, 9276, 1e-6);
  near(real.differenceKm / J.EARTH_DIAMETER_KM, 0.727, 0.0005);
  const slow = J.shapeForDay(50);
  near(100 * slow.flattening, 0.26, 0.005); near(slow.eqDiameterKm, 139942, 0.5); near(slow.polarDiameterKm, 139584, 0.5);
  assert.deepEqual([7, 8, 12, 20, 24].map(h => Number((100 * J.flatteningForDay(h)).toFixed(2))), [13.04, 9.99, 4.44, 1.6, 1.11]);
  for (const hours of [7, 9.925, 20, 50]) { const s = J.shapeForDay(hours); near(s.eqKm ** 2 * s.polarKm, J.meanRadiusKm('jupiter') ** 3, 1); }
  assert.ok(J.isDayHours(9.925) && J.isDayHours(7) && J.isDayHours(49.5) && J.isDayHours(50));
  assert.ok(!J.isDayHours(9.9) && !J.isDayHours(6.5) && !J.isDayHours(50.5) && !J.isDayHours(NaN) && !J.isDayHours(20.25));
  assert.throws(() => J.flatteningForDay(0), RangeError);
});

test('일반 비행 장면의 값', () => {
  assert.equal(J.FLIGHT_POLAR_SCALE, 0.9351); near(0.75 * J.FLIGHT_POLAR_SCALE, 0.7013, 5e-5);
  near(360 * J.flightBandLeadTurns(12), 31.56, 0.005); near(J.flightBandLapSeconds(), 136.9, 0.05);
  near(J.flightBandLapSeconds(1) / 60, 22.8, 0.05); assert.equal(J.flightBandLeadTurns(0), 0);
});

test('수업의 원반 그림', () => {
  assert.deepEqual(J.discToLatLon(0, 0), { latDeg: 0, lonDeg: 0 });
  assert.equal(J.discToLatLon(0.9, 0.9), null);
  const p = J.discToLatLon(0.5, 0.5); near(p.latDeg, 30, 1e-9); near(p.lonDeg, 35.264, 0.001);
  assert.equal(J.discToLatLon(0, 0.93, 0.9351) === null, false); assert.equal(J.discToLatLon(0, 0.95, 0.9351), null);
  for (const [lat, lon] of [[0, 0], [25, 30], [-20.4, -70], [60, 10]]) {
    const d = J.latLonToDisc(lat, lon, 0.9351), back = J.discToLatLon(d.x, d.y, 0.9351);
    near(back.latDeg, lat, 1e-9); near(back.lonDeg, lon, 1e-9); assert.equal(d.visible, true);
  }
  assert.equal(J.latLonToDisc(0, 120).visible, false);
  const s = J.mapSample(0, 10, 0.3, 0.05);
  near(s.uBody, 0.3 + 10 / 360, 1e-12); near(s.uBand, s.uBody - 0.05, 1e-12); assert.equal(s.v, 0.5); assert.equal(s.weight, 1);
  near(J.mapSample(25, -20, 0.02, 0.4).uBody, 0.02 - 20 / 360 + 1, 1e-12); assert.equal(J.mapSample(25, 0, 0, 0.4).weight, 0);
  near(J.mapSample(45, 0, 0, 0).v, 0.25, 1e-12);
});
