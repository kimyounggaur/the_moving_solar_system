import test from 'node:test';
import assert from 'node:assert/strict';
import { SPIN_T, ORBIT_T } from '../src/data.js';
import { solarDayDays } from '../src/inner-planets.js';

const ratio = planet => Math.abs(SPIN_T[planet] * 3) / (ORBIT_T[planet] * 2.5);
const siderealRate = planet => 1 / (2.5 * ORBIT_T[planet]) + 1 / (3 * SPIN_T[planet]);

// The scene rotates the planet within its orbit frame. A year and a local
// surface turn both contribute to the inertial rotation.
test('수성의 해 기준 하루는 1년의 두 배다', () => {
  assert.ok(Math.abs(ratio('mercury') - 2) <= 1e-9);
});

test('금성의 해 기준 하루는 실제 금성의 하루와 1년의 비를 따른다', () => {
  assert.ok(Math.abs(ratio('venus') - solarDayDays('venus') / 224.701) <= 0.005);
});

test('금성은 별 기준으로 거꾸로 자전한다', () => {
  assert.ok(siderealRate('venus') < 0);
});

test('수성은 공전 한 바퀴 동안 별 기준으로 1.5바퀴 자전한다', () => {
  assert.ok(Math.abs(siderealRate('mercury') * 25 - 1.5) <= 1e-9);
});
