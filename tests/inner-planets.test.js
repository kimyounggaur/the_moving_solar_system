import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INNER_PLANETS, earthViewKeyDays, earthViewSample, heatSteps, orbitState, planetDaySample,
  solarDayDays, solveKepler, synodicDays,
} from '../src/inner-planets.js';

const near = (actual, expected, tolerance, label) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} ≠ ${expected} (±${tolerance})`);

test('1. 주기', () => {
  near(synodicDays('venus'), 583.924, 0.005, '금성 회합 주기');
  near(synodicDays('mercury'), 115.877, 0.005, '수성 회합 주기');
  near(solarDayDays('mercury'), 175.938, 0.005, '수성의 하루');
  near(solarDayDays('venus'), 116.752, 0.005, '금성의 하루');
});

test('2. 지구에서 본 금성 (부록 A.1)', () => {
  const rows = [ // day, distanceAU, elongationDeg, phaseAngleDeg, litFraction, diameterArcsec, apparition
    [0, 1.7233, 0.00, 0.00, 1.0000, 9.68, 'hidden'], [100, 1.4866, 25.35, 36.30, 0.9030, 11.23, 'evening'],
    [221, 0.6915, 46.33, 89.92, 0.5007, 24.13, 'evening'], [256, 0.4284, 39.58, 118.25, 0.2634, 38.96, 'evening'],
    [271, 0.3364, 28.74, 138.34, 0.1265, 49.60, 'evening'], [292, 0.2767, -0.06, 179.91, 0.0000, 60.32, 'hidden'],
    [328, 0.4289, -39.62, 118.16, 0.2640, 38.91, 'morning'], [363, 0.6921, -46.33, 89.87, 0.5011, 24.11, 'morning'],
    [450, 1.3078, -33.26, 49.31, 0.8260, 12.76, 'morning'], [584, 1.7233, 0.02, 0.03, 1.0000, 9.68, 'hidden'],
  ];
  for (const [day, d, elongation, phase, lit, size, apparition] of rows) {
    const s = earthViewSample('venus', day);
    near(s.distanceAU, d, 6e-5, `${day}일 거리`);
    near(s.litFraction, lit, 6e-5, `${day}일 밝은 부분`);
    near(s.elongationDeg, elongation, 6e-3, `${day}일 벌어진 각`);
    near(s.phaseAngleDeg, phase, 6e-3, `${day}일 위상각`);
    near(s.diameterArcsec, size, 6e-3, `${day}일 크기`);
    assert.equal(s.apparition, apparition, `${day}일 보이는 때`);
  }
  const venus = earthViewKeyDays('venus'), mercury = earthViewKeyDays('mercury');
  near(venus.greatestEast, 221.129, 0.005, '금성 최대 이각 날'); near(venus.greatestElongationDeg, 46.330, 0.005, '금성 최대 이각');
  near(venus.brightestEast, 255.712, 0.01, '금성 가장 밝은 날'); near(venus.brightestWest, 328.211, 0.01, '금성 가장 밝은 날(새벽)');
  near(venus.inferior, 291.962, 0.005, '금성 내합');
  near(mercury.greatestEast, 36.300, 0.005, '수성 최대 이각 날'); near(mercury.greatestElongationDeg, 22.774, 0.005, '수성 최대 이각');
  assert.equal(mercury.brightestEast, null); assert.equal(mercury.brightestWest, null);
});

test('3. 외합에서 내합까지 한 방향으로 변한다', () => {
  const end = earthViewKeyDays('venus').inferior;
  let before = earthViewSample('venus', 0);
  for (let day = 0.5; day <= end; day += 0.5) {
    const now = earthViewSample('venus', day);
    assert.ok(now.distanceAU < before.distanceAU, `${day}일 거리`);
    assert.ok(now.diameterArcsec > before.diameterArcsec, `${day}일 크기`);
    assert.ok(now.litFraction <= before.litFraction + 1e-12, `${day}일 밝은 부분`);
    before = now;
  }
});

test('4. 저녁과 새벽은 대칭이다', () => {
  for (const planet of ['venus', 'mercury']) {
    const period = synodicDays(planet);
    for (const day of [10, 36.3, 100, 221.129, 271].filter(value => value < period / 2)) {
      const a = earthViewSample(planet, day), b = earthViewSample(planet, period - day);
      near(a.distanceAU, b.distanceAU, 1e-9, '거리'); near(a.diameterArcsec, b.diameterArcsec, 1e-7, '크기');
      near(a.litFraction, b.litFraction, 1e-9, '밝은 부분'); near(a.elongationDeg, -b.elongationDeg, 1e-7, '벌어진 각');
    }
  }
});

test('5. 케플러 방정식', () => {
  for (const e of [0, 0.2056, 0.9]) for (let M = -7; M <= 7; M += 0.01) {
    const E = solveKepler(M, e), folded = Math.atan2(Math.sin(M), Math.cos(M));
    assert.ok(Math.abs(E - e * Math.sin(E) - folded) < 1e-12, `e=${e}, M=${M.toFixed(2)}`);
  }
});

test('6. 수성의 하루 (부록 A.2)', () => {
  const names = { 0: ['noon', 'sunset', 'midnight', 'sunrise', 'noon'], 90: ['sunset', 'midnight', 'sunrise', 'noon', 'sunset'], [-90]: ['sunrise', 'noon', 'sunset', 'midnight', 'sunrise'] };
  for (const [longitude, expected] of Object.entries(names)) [0, 44, 88, 132, 176].forEach((day, i) =>
    assert.equal(planetDaySample('mercury', day, Number(longitude)).localTime, expected[i], `경도 ${longitude}, ${day}일`));
  near(planetDaySample('mercury', 22, 0).hourAngleDeg, 22.09, 0.006, '22일 시간각');
  near(planetDaySample('mercury', 44, 0).hourAngleDeg, 90.05, 0.006, '44일 시간각');
  near(planetDaySample('mercury', solarDayDays('mercury'), 0).hourAngleDeg, planetDaySample('mercury', 0, 0).hourAngleDeg, 1e-9, '3:2');
  near(planetDaySample('mercury', 0, 0).sunDiameterDeg, 1.733, 0.001, '근일점 해 지름');
  near(planetDaySample('mercury', 44, 0).sunDiameterDeg, 1.142, 0.001, '원일점 해 지름');
  // 근일점 통과
  near(planetDaySample('mercury', 0, 0).hourAngleRateDegPerDay, -0.208, 0.001, '근일점 해 빠르기');
  for (const tau of [-4.049, 4.049]) assert.ok(Math.abs(planetDaySample('mercury', tau, 0).hourAngleRateDegPerDay) < 0.001, `τ=${tau} 멈춤`);
  for (const tau of [-7.147, 7.147]) assert.ok(Math.abs(planetDaySample('mercury', tau, 0).hourAngleDeg) < 0.001, `τ=${tau} 머리 위`);
  near(planetDaySample('mercury', -4.049, 0).hourAngleDeg, 0.555, 0.001, '뒤로 간 폭');
  near(planetDaySample('mercury', 4.049, 0).hourAngleDeg, -0.555, 0.001, '뒤로 간 폭');
  assert.equal(planetDaySample('mercury', -2, 0).retrograde, true); assert.equal(planetDaySample('mercury', 2, 0).retrograde, true);
  assert.equal(planetDaySample('mercury', -6, 0).retrograde, false); assert.equal(planetDaySample('mercury', 6, 0).retrograde, false);
  // 깃발 B는 근일점에서도 이름이 해넘이로 남는다
  for (const tau of [-2, 0, 2]) assert.equal(planetDaySample('mercury', tau, 90).localTime, 'sunset');
  // 해 중심이 지평선 위에 있는 날
  const step = 0.001, total = solarDayDays('mercury');
  let daylight = 0;
  for (let day = step / 2; day < total; day += step) if (planetDaySample('mercury', day, 0).isDay) daylight += step;
  near(daylight, 87.97, 0.01, '낮의 길이');
});

test('7. 금성의 하루 (부록 A.3)', () => {
  const rows = [[0, 90.00, 'sunrise', 'west'], [10, 59.17, 'day', 'west'], [29, 0.58, 'noon', 'west'], [58, -88.84, 'sunset', 'east'],
    [88, 178.66, 'midnight', 'west'], [100, 141.65, 'night', 'west'], [117, 89.24, 'sunrise', 'west']];
  for (const [day, hourAngle, localTime, sunSide] of rows) {
    const s = planetDaySample('venus', day, 90);
    near(s.hourAngleDeg, hourAngle, 0.006, `${day}일 시간각`);
    assert.equal(s.localTime, localTime, `${day}일 이름`);
    if (localTime !== 'midnight' && localTime !== 'noon') assert.equal(s.sunSide, sunSide, `${day}일 해가 있는 쪽`);
    assert.equal(s.retrograde, false);
  }
  assert.equal(planetDaySample('venus', 0, 90).rising, true); assert.equal(planetDaySample('venus', 58, 90).rising, false);
  const end = planetDaySample('venus', solarDayDays('venus'), 90);
  near(end.orbits + end.rotations, 1, 1e-9, '공전 + 자전'); near(end.orbits, 0.5196, 0.0001, '공전'); near(end.rotations, 0.4804, 0.0001, '자전');
  near(end.hourAngleDeg, 90, 1e-9, '다음 해돋이'); near(planetDaySample('venus', 117, 90).cloudLaps, 29.25, 1e-12, '구름');
  near(planetDaySample('venus', 0, 90).sunDiameterDeg, 0.737, 0.001, '금성에서 본 해 지름');
});

test('8. 온도', () => {
  const expected = { mercury: 447.3, venus: 327.3, earth: 278.3 };
  for (const [planet, kelvin] of Object.entries(expected)) near(heatSteps(planet).distanceOnlyK, kelvin, 0.1, `${planet} 거리만`);
  for (const planet of ['mercury', 'venus']) near(heatSteps(planet).reflectedModelK, INNER_PLANETS[planet].blackBodyK, 0.2, `${planet} 흑체 온도`);
  near(heatSteps('venus').greenhouseK, 510.4, 0.05, '금성 온실 효과'); near(heatSteps('earth').greenhouseK, 34, 0.05, '지구 온실 효과');
  assert.equal(heatSteps('mercury').dayK, 703); assert.equal(heatSteps('mercury').nightK, 93); assert.equal(heatSteps('venus').dayK, null);
});

test('9. 잘못된 입력', () => {
  assert.throws(() => earthViewSample('mars', 0), RangeError); assert.throws(() => earthViewSample('earth', 0), RangeError);
  assert.throws(() => earthViewSample('venus', NaN), RangeError); assert.throws(() => planetDaySample('venus', Infinity, 90), RangeError);
  assert.throws(() => planetDaySample('mercury', 0, NaN), RangeError); assert.throws(() => heatSteps('pluto'), RangeError);
  assert.throws(() => synodicDays('moon'), RangeError); assert.throws(() => orbitState('sun', 0), RangeError);
});
