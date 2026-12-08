import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../src/asteroid-belt.js';

const near = (actual, expected, tolerance, label = '') =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label} ${actual} ≠ ${expected} (±${tolerance})`);

test('1. 기준 값: 목성의 궤도와 띠의 범위', () => {
  assert.equal(B.BELT_MODEL_VERSION, 'belt-v1');
  near(B.JUPITER_A_AU, 5.20381, 0.00001, '목성 긴반지름');
  near(B.JUPITER_PERIOD_YEARS, 11.86198, 0.00001, '목성 주기');
  near(B.JUPITER_MASS_RATIO, 0.000953691, 1e-9, '질량 비');
  assert.deepEqual([B.BELT_INNER_AU, B.BELT_OUTER_AU, B.BELT_THICKNESS_AU], [2.1, 3.2, 0.6]);
  assert.deepEqual([...B.LINE_AU], [2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 3, 3.1, 3.2]);
});

test('2. 안쪽이 빨리 돈다: 주기와 속도', () => {
  near(B.periodYears(B.JUPITER_A_AU), B.JUPITER_PERIOD_YEARS, 1e-12, '목성');
  near(B.periodYears(2.1), 3.0408, 0.0005, '안쪽 끝 주기');
  near(B.periodYears(3.2), 5.7201, 0.0005, '바깥 끝 주기');
  near(B.orbitSpeedKmS(2.1), 20.55, 0.005, '안쪽 끝 속도');
  near(B.orbitSpeedKmS(3.2), 16.65, 0.005, '바깥 끝 속도');
  assert.ok(B.periodYears(2.1) < B.periodYears(2.2));
  assert.throws(() => B.periodYears(0), RangeError);
  assert.throws(() => B.periodYears(Number.NaN), RangeError);
});

test('3. 줄 세우기: 1년 뒤 안쪽 끝이 바깥 끝보다 55° 더 돈다', () => {
  const after1 = B.lineAngles(1);
  assert.equal(after1.length, 12);
  near(after1[0], 118.39, 0.01, '안쪽 끝');
  near(after1[11], 62.94, 0.01, '바깥 끝');
  near(after1[0] - after1[11], 55.45, 0.01, '차이');
  for (let i = 1; i < 12; i++) assert.ok(after1[i] < after1[i - 1], '안쪽일수록 더 돈다');
  const lap = B.periodYears(2.1);
  near(B.sweptDeg(2.1, lap), 360, 1e-9, '안쪽 한 바퀴');
  near(B.sweptDeg(3.2, lap), 191.38, 0.01, '그동안 바깥 끝');
  assert.deepEqual(B.lineAngles(0), Array(12).fill(0));
});

test('4. 비행 장면: 화성과 목성 사이에 놓이고 안쪽이 빨리 돈다', () => {
  near(B.auToFlightU(1.52), 6.75, 1e-12);
  near(B.auToFlightU(5.2), 9.75, 1e-12);
  near(B.auToFlightU(2.1), 7.2228, 0.0001, '안쪽 끝');
  near(B.auToFlightU(3.2), 8.1196, 0.0001, '바깥 끝');
  near(B.flightPeriodSeconds(1.52), 62.5, 1e-9);
  near(B.flightPeriodSeconds(5.2), 150, 1e-9);
  near(B.flightPeriodSeconds(2.1), 78.67, 0.01, '안쪽 끝');
  near(B.flightPeriodSeconds(3.2), 106.17, 0.01, '바깥 끝');
});

test('5. 텅 빈 띠: 간격과 지나는 소행성의 수', () => {
  near(B.beltAreaAU2(), 18.3155, 0.0001, '넓이');
  near(B.beltVolumeAU3(), 10.9893, 0.0001, '부피');
  near(B.meanSpacingKm(1.1e6) / 1e6, 3.222, 0.001, '3차원, 110만 개');
  near(B.meanSpacingKm(1.9e6) / 1e6, 2.685, 0.001, '3차원, 190만 개');
  near(B.meanSpacingKm(1.5e6) / 1e6, 2.906, 0.001, '3차원, 150만 개');
  near(B.meanSpacingKm(1.1e6, 2) / 1e6, 0.6104, 0.0001, '2차원, 110만 개');
  near(B.meanSpacingKm(1.9e6, 2) / 1e6, 0.4645, 0.0001, '2차원, 190만 개');
  near(B.crossingCount(1.1e6), 2.284, 0.001, '110만 개');
  near(B.crossingCount(1.9e6), 3.945, 0.001, '190만 개');
  near(B.crossingCount(1.5e6), 3.114, 0.001, '150만 개');
  near(B.nearestExpectedKm(1.5e6), 217818, 5, '가장 가까운 소행성');
  near(B.nearestExpectedKm(1.5e6, 2), 308041, 5, '둘째로 가까운 소행성');
  near(B.nearestExpectedKm(1.5e6, 3), 377271, 5, '셋째로 가까운 소행성');
  near(B.crossingCount(1.5e6, B.nearestExpectedKm(1.5e6)), 1, 1e-9);
  near(B.crossingCount(1.5e6, 1e6), 21.08, 0.01, '100만 km 안쪽');
  near(B.trueScalePixels(940, 46) * 1e4, 2.890, 0.001, '세레스, 46 px/AU');
  assert.throws(() => B.meanSpacingKm(1e6, 4), RangeError);
});

test('6. 질량: 띠 전체가 달의 4%가 안 된다', () => {
  near(B.beltMassKg() / 1e21, 2.6837, 0.0001);
  const shares = B.massShares();
  near(shares.beltOverMoon, 0.03653, 0.00001);
  near(shares.ceresOverMoon, 0.012787, 0.000001);
  near(shares.vestaOverMoon, 0.003526, 0.000001);
  near(shares.vestaOverBelt, 0.09651, 0.00001);
  assert.equal(shares.ceresOverBelt, 0.35);
});

test('7. 공명 자리: 목성 주기의 q/p배가 되는 긴반지름', () => {
  const expected = { '4:1': [2.0651, 2.9655], '3:1': [2.5017, 3.954], '5:2': [2.8251, 4.7448], '7:3': [2.958, 5.0837], '2:1': [3.2782, 5.931], '3:2': [3.9713, 7.908] };
  for (const [id, [aAU, years]] of Object.entries(expected)) {
    const r = B.resonanceById(id);
    near(r.aAU, aAU, 0.0001, id + ' 자리');
    near(r.periodYears, years, 0.0001, id + ' 주기');
    near(B.periodYears(r.aAU), r.periodYears, 1e-9, id + ' 케플러');
  }
  assert.deepEqual(B.RESONANCES.map(r => r.role), ['edge', 'gap', 'gap', 'gap', 'edge', 'group']);
  assert.throws(() => B.resonanceById('9:8'), RangeError);
});

test('8. 만나는 자리: 공명이면 p−q곳, 아니면 고루 퍼진다', () => {
  for (const r of B.RESONANCES) {
    const longitudes = B.meetingLongitudes(B.resonanceAU(r.p, r.q), 12);
    assert.equal(B.meetingSites(longitudes), r.p - r.q, r.id);
  }
  near(B.synodicYears(B.resonanceAU(3, 1)), B.JUPITER_PERIOD_YEARS / 2, 1e-9, '3:1 만남 간격');
  near(B.meetingStepDeg(B.resonanceAU(3, 1)), 180, 1e-6);
  near(B.largestGapDeg(B.meetingLongitudes(B.resonanceAU(3, 1), 10)), 180, 0.001);
  near(B.periodYears(2.74), 4.5322, 0.0005, '2.74 AU 주기');
  near(B.synodicYears(2.74), 7.3345, 0.0005, '2.74 AU 만남 간격');
  near(B.meetingStepDeg(2.74), 222.59, 0.02, '옮겨 가는 각');
  const spread = B.meetingLongitudes(2.74, 10);
  assert.equal(B.meetingSites(spread), 10);
  near(B.largestGapDeg(spread), 52.2, 0.1, '가장 큰 빈틈');
  assert.equal(B.synodicYears(B.JUPITER_A_AU), Infinity);
  assert.throws(() => B.meetingLongitudes(2.5, 0), RangeError);
  assert.deepEqual(B.snapToResonance(2.5), { aAU: B.resonanceAU(3, 1), resonance: '3:1' });
  assert.deepEqual([2.82, 2.83, 2.96, 3.28, 2.07].map(a => B.snapToResonance(a).resonance), ['5:2', '5:2', '7:3', '2:1', '4:1']);
  assert.deepEqual(B.snapToResonance(2.74), { aAU: 2.74, resonance: null });
  assert.deepEqual([2.51, 2.95, 3.4].map(a => B.snapToResonance(a).resonance), [null, null, null]);
  assert.equal(B.meetingSites(B.meetingLongitudes(B.snapToResonance(2.5).aAU, 10)), 2);
});

test('9. 분포: 같은 씨앗이면 같은 점이고 틈의 점에는 표시가 붙는다', () => {
  const a = B.beltDistribution(), b = B.beltDistribution();
  assert.equal(a.length, 1440);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.slice(0, 5), B.beltDistribution({ seed: 7 }).slice(0, 5));
  assert.deepEqual(B.beltDistribution({ count: 720 }), a.slice(0, 720));
  for (const p of a) {
    assert.ok(p.aAU >= 2.1 && p.aAU < 3.2 && p.incRad >= 0 && p.incRad <= 20 * Math.PI / 180 + 1e-12);
    assert.equal(p.gap, B.gapAt(p.aAU));
  }
  const shown = a.filter(p => !p.gap).length;
  assert.equal(shown, 1200);
  assert.equal(B.beltDistribution({ count: 720 }).filter(p => !p.gap).length, 595);
  assert.deepEqual(['3:1', '5:2', '7:3'].map(id => a.filter(p => p.gap === id).length), [106, 75, 59]);
  assert.equal(B.gapAt(2.5017), '3:1');
  assert.equal(B.gapAt(2.74), null);
  assert.throws(() => B.beltDistribution({ count: 0 }), RangeError);
});

test('10. 자리: 반시계로 돌고 높이는 기울기를 넘지 않는다', () => {
  const p = B.beltDistribution({ count: 8 })[0];
  const start = B.beltPosition(p, 0), later = B.beltPosition(p, 0.25);
  near(Math.hypot(start.x, start.y), p.aAU, 1e-12);
  assert.ok(later.thetaRad > start.thetaRad);
  near(later.thetaRad - start.thetaRad, 2 * Math.PI * 0.25 / B.periodYears(p.aAU), 1e-12);
  assert.ok(Math.abs(start.h) <= p.aAU * Math.sin(p.incRad) + 1e-12);
  const back = B.beltPosition(p, B.periodYears(p.aAU));
  near(back.x, start.x, 1e-9); near(back.y, start.y, 1e-9); near(back.h, start.h, 1e-9);
  const all = B.beltDistribution(), low = B.beltDistribution({ count: 720 });
  assert.deepEqual([0, 1, 3].map(years => B.dotsOnPath(all, years, 2 / 46)), [7, 6, 10]);
  assert.deepEqual([0, 1, 3].map(years => B.dotsOnPath(low, years, 2 / 46)), [3, 3, 3]);
  assert.throws(() => B.dotsOnPath(all, 0, 0), RangeError);
});

test('10-1. 비행 장면의 자리: 행성과 같은 쪽으로 돌고 높이는 같은 비율로 줄인다', () => {
  near(B.FLIGHT_U_PER_AU, 3 / 3.68, 1e-12);
  const points = B.beltDistribution();
  for (const p of points.slice(0, 40)) {
    const a = B.beltFlightPosition(p, 0), b = B.beltFlightPosition(p, 1);
    near(Math.hypot(a.x, a.z), B.auToFlightU(p.aAU), 1e-9, '반지름');
    const turned = Math.atan2(-b.z, b.x) - Math.atan2(-a.z, a.x);
    near(((turned % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), 2 * Math.PI / B.flightPeriodSeconds(p.aAU), 1e-9, '각속도');
    assert.ok(Math.abs(a.y) <= B.FLIGHT_U_PER_AU * p.aAU * Math.sin(p.incRad) + 1e-12);
    const lap = B.beltFlightPosition(p, B.flightPeriodSeconds(p.aAU));
    near(lap.x, a.x, 1e-9); near(lap.y, a.y, 1e-9); near(lap.z, a.z, 1e-9);
  }
  let highest = 0;
  for (const p of points) for (const t of [0, 7, 31, 55]) highest = Math.max(highest, Math.abs(B.beltFlightPosition(p, t).y));
  assert.ok(highest < 0.9, '띠의 높이는 0.9 U를 넘지 않는다');
});

test('11. 긴반지름 그래프: 틈 세 곳이 비고 양 끝 밖도 비어 있다', () => {
  const points = B.beltDistribution();
  const bars = B.histogram(points);
  assert.equal(bars.length, 70);
  assert.equal(bars.reduce((sum, bar) => sum + bar.count, 0), 1200);
  assert.equal(B.histogram(points, { withGaps: false }).reduce((sum, bar) => sum + bar.count, 0), 1440);
  const at = aAU => bars.find(bar => aAU >= bar.fromAU && aAU < bar.toAU).count;
  assert.deepEqual([at(2.05), at(2.5), at(2.82), at(2.95), at(3.3)], [0, 0, 0, 0, 0]);
  assert.ok(at(2.3) > 0 && at(2.7) > 0 && at(3.1) > 0);
});

test('12. 세레스와 베스타: 밀도, 중력, 떨어지는 시간', () => {
  const ceres = B.worldFacts('ceres'), vesta = B.worldFacts('vesta');
  near(ceres.meanRadiusKm, 469.2, 0.05); near(vesta.meanRadiusKm, 261.5, 0.05);
  near(ceres.densityKgM3, 2171, 1); near(vesta.densityKgM3, 3458, 1);
  near(ceres.gravityMS2, 0.2848, 0.0001); near(vesta.gravityMS2, 0.2528, 0.0001);
  near(ceres.gravityOverEarth, 0.029, 0.0001); near(vesta.gravityOverEarth, 0.0257, 0.0001);
  near(ceres.escapeSpeedMS, 517, 0.5); near(vesta.escapeSpeedMS, 364, 0.5);
  near(ceres.flattening, 0.9233, 0.0001); near(vesta.flattening, 0.7961, 0.0001);
  near(ceres.dropSeconds2m, 3.748, 0.001); near(vesta.dropSeconds2m, 3.978, 0.001);
  near(B.dropSeconds(B.EARTH_GRAVITY_M_S2), 0.638, 0.001); near(B.dropSeconds(B.MOON_GRAVITY_M_S2), 1.571, 0.001);
  near(ceres.periodYears, 4.6018, 0.0005); near(vesta.periodYears, 3.6274, 0.0005);
  near(ceres.flightU, 7.7674, 0.0001); near(vesta.flightU, 7.4364, 0.0001);
  assert.throws(() => B.worldFacts('pallas'), RangeError);
});

test('13. 스펙트럼: 운석과 베스타는 골 둘이 겹치고 세레스는 겹치지 않는다', () => {
  assert.equal(B.SPECTRUM_WAVELENGTHS.length, 41);
  assert.deepEqual([B.SPECTRUM_WAVELENGTHS[0], B.SPECTRUM_WAVELENGTHS[40]], [0.4, 2.4]);
  for (const id of ['hed', 'vesta', 'ceres']) {
    const values = B.spectrumValues(id);
    assert.equal(values.length, 41);
    assert.ok(values.every(v => v >= 0 && v <= 1));
  }
  assert.deepEqual(B.deepBands('hed'), [0.9, 1.9]);
  assert.deepEqual(B.deepBands('vesta'), [0.9, 1.9]);
  assert.deepEqual(B.deepBands('ceres'), []);
  assert.equal(B.sharedBands('hed', 'vesta'), 2);
  assert.equal(B.sharedBands('hed', 'ceres'), 0);
  const index = x => B.SPECTRUM_WAVELENGTHS.indexOf(x);
  const vesta = B.spectrumValues('vesta'), ceres = B.spectrumValues('ceres');
  assert.ok(vesta[index(0.9)] < vesta[index(0.7)] && vesta[index(0.9)] < vesta[index(1.2)]);
  assert.ok(vesta[index(1.9)] < vesta[index(1.5)] && vesta[index(1.9)] < vesta[index(2.3)]);
  assert.ok(Math.max(...ceres) - Math.min(...ceres) < 0.02, '세레스는 밋밋하다');
  assert.ok(Math.max(...ceres) < Math.min(...vesta), '세레스가 더 어둡다');
});

test('14. 트로이 소행성: 목성 앞뒤 60°, 정삼각형, 흔들림 약 148년', () => {
  near(B.trojanLibrationYears(), 147.84, 0.01);
  near(B.jupiterLongitudeDeg(B.JUPITER_PERIOD_YEARS / 2), 180, 1e-9);
  near(B.trojanCenterDeg(0, 'l4'), 60, 1e-12); near(B.trojanCenterDeg(0, 'l5'), -60, 1e-12);
  near(B.trojanCenterDeg(5.931, 'l4') - B.jupiterLongitudeDeg(5.931), 60, 1e-9);
  const sides = B.trojanTriangleAU();
  near(sides.jupiterCamp, B.JUPITER_A_AU, 1e-12); near(sides.sunCamp, sides.sunJupiter, 1e-12);
  const points = B.trojanDistribution();
  assert.equal(points.length, 160);
  assert.deepEqual(points, B.trojanDistribution());
  assert.equal(points.filter(p => p.camp === 'l4').length, 80);
  for (const p of points) {
    for (const years of [0, 3, 40, 100]) {
      const at = B.trojanPosition(p, years);
      const center = p.camp === 'l4' ? 60 : -60;
      assert.ok(Math.abs(at.offsetDeg - center) <= 22 + 1e-9, '60° 둘레에 머문다');
      assert.ok(Math.abs(at.radiusAU - B.JUPITER_A_AU) <= 0.15 + 1e-9);
    }
    const back = B.trojanPosition(p, B.trojanLibrationYears());
    near(back.offsetDeg, B.trojanPosition(p, 0).offsetDeg, 1e-6, '흔들림 한 주기');
  }
  assert.throws(() => B.trojanCenterDeg(0, 'l3'), RangeError);
  for (const years of [0, 2.9655, 5.931, 8.8965]) {
    near(B.trojanCampOffsetDeg(points, years, 'l4'), 59.7, 0.2, '앞 무리의 평균');
    near(B.trojanCampOffsetDeg(points, years, 'l5'), -58.5, 0.2, '뒤 무리의 평균');
  }
  for (const p of points) {
    const a = B.trojanFlightPosition(p, 0), b = B.trojanFlightPosition(p, 150);
    near(b.x, a.x, 1e-9); near(b.z, a.z, 1e-9);
    const lead = Math.atan2(-a.z, a.x) * 180 / Math.PI;
    assert.ok(Math.abs(lead - (p.camp === 'l4' ? 60 : -60)) <= 22 + 1e-9, '장면에서도 앞뒤 60° 둘레');
    assert.ok(Math.abs(Math.hypot(a.x, a.z) - 9.75) <= B.FLIGHT_U_PER_AU * 0.15 + 1e-9);
  }
});
