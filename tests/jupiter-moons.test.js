import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as M from '../src/jupiter-moons.js';

const near = (actual, expected, tolerance, label = '') => assert.ok(Math.abs(actual - expected) <= tolerance, `${label} ${actual} ≠ ${expected} (±${tolerance})`);

test('네 위성의 값과 박자', () => {
  assert.deepEqual(M.MOON_IDS, ['io', 'europa', 'ganymede', 'callisto']);
  assert.deepEqual(M.MOON_IDS.map(id => Number(M.meanMotionDegPerDay(id).toFixed(2))), [203.49, 101.37, 50.32, 21.57]);
  assert.deepEqual(M.MOON_IDS.map(id => Number(M.periodRatio(id).toFixed(3))), [1, 2.007, 4.044, 9.433]);
  assert.deepEqual(M.MOON_IDS.map(id => Number(M.orbitRadii(id).toFixed(1))), [5.9, 9.4, 15, 26.3]);
  near(M.pairSynodicDays('io-europa', 'real'), 3.5255, 5e-5, '이오–유로파');
  near(M.pairSynodicDays('europa-ganymede', 'real'), 7.0509, 5e-5, '유로파–가니메데');
  near(M.pairSynodicDays('io-ganymede', 'real'), 2.3503, 5e-5, '이오–가니메데');
  near(M.meanMotionDegPerDay('io') - 2 * M.meanMotionDegPerDay('europa'), 0.7395, 5e-5);
  near(M.meanMotionDegPerDay('europa') - 2 * M.meanMotionDegPerDay('ganymede'), 0.7395, 5e-5);
  near(M.laplaceDriftDegPerDay('real'), 0, 1e-4);
  near(M.laplaceDriftDegPerDay('locked'), 0, 1e-9);
  near(M.laplaceDriftDegPerDay('disturbed'), 52.96, 0.01);
  near(M.periodRatio('callisto', 'ganymede'), 2.333, 0.001);
  assert.throws(() => M.synodicDays(3, 2), RangeError);
  assert.throws(() => M.meetings('io-callisto'), RangeError);
});

test('세 위성의 식: 처음 자리와 어느 때에도 180°', () => {
  const s = M.START_LONGITUDES_DEG;
  assert.equal(M.laplaceAngleDeg(s.io, s.europa, s.ganymede), 180);
  for (const tempo of ['locked', 'real']) for (const days of [0, 1.3, 7.05, 33.6, 100]) {
    const l = M.beatLongitudes(days, tempo);
    near(M.laplaceAngleDeg(l.io, l.europa, l.ganymede), 180, 0.01, `${tempo} ${days}일`);
  }
  const far = M.beatLongitudes(1, 'disturbed');
  near(M.laplaceAngleDeg(far.io, far.europa, far.ganymede), 232.96, 0.01);
});

test('정확한 박자에서 만나는 자리는 한곳이고, 나머지 위성의 자리가 정해져 있다', () => {
  const ie = M.meetings('io-europa', 'locked', 10);
  assert.ok(ie.every(m => m.lonDeg === 180 && m.thirdSeparationDeg === 90));
  near(ie[0].days, 1.769138, 1e-6); near(ie[9].days, 1.769138 + 9 * 3.538276, 1e-5);
  const eg = M.meetings('europa-ganymede', 'locked', 5);
  assert.ok(eg.every(m => m.lonDeg === 0 && m.thirdSeparationDeg === 180));
  assert.equal(eg[0].days, 0); near(eg[1].days, 7.076552, 1e-6);
  const ig = M.meetings('io-ganymede', 'locked', 6);
  assert.deepEqual(ig.map(m => m.lonDeg), [60, 180, 300, 60, 180, 300]);
  assert.deepEqual(ig.map(m => m.thirdSeparationDeg), [60, 180, 60, 60, 180, 60]);
  assert.equal(M.meetingShiftDeg('io-europa', 'locked'), 0);
  assert.equal(M.meetingSites(M.meetingLongitudes('io-europa', 'locked')), 1);
  assert.equal(M.meetingSpreadDeg(M.meetingLongitudes('io-europa', 'locked')), 0);
});

test('실제 값에서는 자리가 천천히 뒤로 옮겨 가고, 흐트러뜨리면 빙 둘러 흩어진다', () => {
  near(M.meetingShiftDeg('io-europa', 'real'), -2.607, 0.001);
  near(M.meetingShiftDeg('europa-ganymede', 'real'), -5.214, 0.001);
  const real = M.meetingLongitudes('io-europa', 'real');
  near(M.meetingSpreadDeg(real), 23.46, 0.01); near(M.meetings('io-europa', 'real', 10)[9].days, 33.49, 0.01);
  assert.ok(M.meetings('io-europa', 'real', 10).every(m => Math.abs(m.thirdSeparationDeg - 90) < 0.01));
  near(360 / 0.7395, 486.8, 0.1);
  near(M.pairSynodicDays('io-europa', 'disturbed'), 3.0058, 5e-5);
  near(M.meetingShiftDeg('io-europa', 'disturbed'), -108.35, 0.01);
  const off = M.meetingLongitudes('io-europa', 'disturbed');
  assert.equal(M.meetingSites(off), 10); near(M.largestGapDeg(off), 38.455, 0.001); near(M.meetingSpreadDeg(off), 321.545, 0.001);
  near(M.meetings('io-europa', 'disturbed', 10)[9].days, 28.56, 0.01);
});

test('셋이 가장 좁게 모인 때', () => {
  assert.equal(M.smallestArcDeg(10, 20, 350), 30);
  assert.equal(M.smallestArcDeg(0, 120, 240), 240);
  assert.deepEqual(M.tightestGathering('locked', 33.7), { arcDeg: 60, days: 1.179425, pair: 'io-ganymede' });
  near(M.tightestGathering('real', 33.6).arcDeg, 60, 0.01);
  const off = M.tightestGathering('disturbed', 28.6);
  near(off.arcDeg, 6.7, 0.05); near(off.days, 10.58, 0.01); assert.equal(off.pair, 'io-ganymede');
  near(M.tightestGathering('disturbed', 120).arcDeg, 1.1, 0.1);
  assert.deepEqual(M.tightestGathering('locked', 0), {arcDeg:180,days:0,pair:'europa-ganymede'});
  assert.ok(M.tightestGathering('locked',.1).arcDeg < 180);
  assert.throws(() => M.tightestGathering('locked', -1), RangeError);
});

test('바퀴 세기: 여덟 단계에 이오 4바퀴, 유로파 2바퀴, 가니메데 1바퀴', () => {
  assert.equal(M.BEAT_STEPS * M.BEAT_STEP_MS, 6000);
  assert.deepEqual(M.beatCounts(8).laps, { io: 4, europa: 2, ganymede: 1 });
  assert.deepEqual(M.beatCounts(4).beep, { io: true, europa: true, ganymede: false });
  assert.deepEqual(M.beatCounts(3).beep, { io: false, europa: false, ganymede: false });
  assert.deepEqual(M.beatCounts(0).deg, { io: 180, europa: 0, ganymede: 0 });
  assert.equal(M.beatCounts(99).done, true); assert.equal(M.beatCounts(-1).step, 0);
  assert.equal(M.BEAT_TONES_HZ.io / M.BEAT_TONES_HZ.europa, 2); assert.equal(M.BEAT_TONES_HZ.europa / M.BEAT_TONES_HZ.ganymede, 2);
  for (let step = 0; step <= 8; step++) {
    const d = M.beatCounts(step).deg;
    assert.equal(M.laplaceAngleDeg(d.io, d.europa, d.ganymede), 180);
  }
});

test('빛이 오는 시간', () => {
  near(M.LIGHT_SECONDS_PER_AU, 499.005, 0.001); near(M.MAX_LIGHT_DELAY_SECONDS, 998.01, 0.01);
  near(M.earthJupiterAU(0), 4.2038, 5e-5); near(M.earthJupiterAU(M.HALF_SYNODIC_DAYS), 6.2038, 5e-5);
  near(M.lightSeconds(M.earthJupiterAU(0)) / 60, 34.96, 0.005); near(M.lightSeconds(M.earthJupiterAU(199.44)) / 60, 51.6, 0.005);
  assert.deepEqual([0, 30, 60, 90, 120, 150, 180].map(day => Math.round(M.lightDelaySeconds(day))), [0, 67, 242, 471, 696, 875, 978]);
  near(M.earthJupiterAU(90), 5.1471, 5e-5); near(M.earthJupiterAU(150), 5.9571, 5e-5);
  near(M.earthJupiterAU(150) - M.earthJupiterAU(0), 1.7533, 5e-5);
  near(M.IO_ECLIPSE_CYCLE_DAYS, 1.769861, 1e-6); near(M.IO_ECLIPSE_CYCLE_DAYS * 86400, 42 * 3600 + 28 * 60 + 36, 0.5);
  near(M.HALF_SYNODIC_DAYS / M.IO_ECLIPSE_CYCLE_DAYS, 112.7, 0.05);
  assert.equal(M.eclipsesSince(150), 84); assert.equal(M.eclipsesSince(0), 0);
  near(M.lightSpeedFrom(M.lightDelaySeconds(150), M.earthJupiterAU(150) - M.earthJupiterAU(0)), 299792.458, 1e-6);
  assert.equal(M.lightSpeedFrom(0, 0), null);
  assert.equal(M.lightSpeedFrom(Infinity, 2), null);
  assert.throws(() => M.lightSeconds(-1), RangeError);
  assert.throws(() => M.meanMotionDegPerDay('constructor'), RangeError);
  near(2 * M.AU_KM / (22 * 60), 226663, 1);
});

test('그림자와 식', () => {
  assert.deepEqual(M.MOON_IDS.map(id => Number(M.crossingHours(id).toFixed(2))), [2.3, 2.9, 3.64, 4.84]);
  assert.deepEqual(M.MOON_IDS.map(id => Number((100 * M.shadowDiameterRatio(id)).toFixed(2))), [2.55, 2.18, 3.68, 3.37]);
  assert.deepEqual(M.MOON_IDS.map(id => Math.round(M.shadowAxisOffsetKm(id, 3.13))), [23031, 36643, 58446, 102799]);
  assert.deepEqual(M.MOON_IDS.map(id => M.isEclipsed(id, 3.13)), [true, true, true, false]);
  assert.equal(M.isEclipsed('callisto', 2), true); assert.equal(M.isEclipsed('callisto', -2.1), false);
  near(M.eclipseLimitDeg('callisto'), 2.035, 0.001); near(M.eclipseSeasonFraction('callisto'), 0.4506, 1e-4);
  assert.equal(M.eclipseSeasonFraction('ganymede'), 1);
  near(M.eclipseSeasonFraction('callisto') * M.JUPITER_ORBIT_DAYS / 365.25 / 2, 2.67, 0.01);
  near(2 * M.SUN_ANGULAR_RADIUS_RAD * 180 / Math.PI, 0.1024, 0.0001);
  assert.deepEqual(M.MOON_IDS.map(id => Number(M.shadowSoftness(id).toFixed(2))), [0.17, 0.34, 0.34, 0.67]);
  assert.deepEqual(M.MOON_IDS.map(id => Number((100 * M.eclipseFraction(id)).toFixed(1))), [5.4, 3.4, 2.1, 1.2]);
});

test('일반 비행 장면의 값', () => {
  assert.deepEqual(M.MOON_IDS.map(id => Number(M.flightPeriodSeconds(id).toFixed(2))), [6, 12, 24, 56.61]);
  for (const seconds of [0, 1, 3, 7.5, 12, 24, 100.25, 3600]) near(M.flightLaplaceAngleDeg(seconds), 180, 1e-6, `${seconds}초`);
  near(M.flightPeriodSeconds("callisto") / M.flightPeriodSeconds("io"), M.periodRatio("callisto"), 0.002);
  assert.deepEqual(M.MOON_IDS.map(id => Number(M.flightEclipseLimitDeg(id).toFixed(1))), [59.7, 51.4, 44.6, 38.5]);
  assert.deepEqual(M.MOON_IDS.map(id => Number((100 * M.flightEclipseFraction(id)).toFixed(1))), [33.2, 28.6, 24.8, 21.4]);
  assert.deepEqual(M.MOON_IDS.map(id => Number((100 * M.flightTransitFraction(id)).toFixed(1))), [28.3, 23.7, 19.9, 16.5]);
  // 장면에서 이오와 유로파는 늘 태양 쪽(π)에서, 유로파와 가니메데는 늘 태양 반대쪽(0)에서 만난다.
  const turn = (id, t) => ((M.flightAngleRad(id, t) / (2 * Math.PI)) % 1 + 1) % 1;
  const same = (a, b) => { const d = Math.abs(a - b); assert.ok(Math.min(d, 1 - d) < 1e-9, `${a} ≠ ${b}`); };
  for (const k of [0, 1, 2, 3]) { same(turn('io', 6 + 12 * k), turn('europa', 6 + 12 * k)); same(turn('europa', 6 + 12 * k), 0.5); }
  for (const k of [0, 1, 2, 3]) { same(turn('europa', 24 * k), turn('ganymede', 24 * k)); same(turn('ganymede', 24 * k), 0); same(turn('io', 24 * k), 0.5); }
});
