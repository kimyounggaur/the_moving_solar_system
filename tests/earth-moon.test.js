import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/earth-moon.js';

const near = (actual, expected, tolerance, label = '') =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label} ${actual} ≠ ${expected} (±${tolerance})`);
const S = M.SYNODIC_MONTH_DAYS;

test('1. 주기: 삭망월은 항성월과 항성년에서 나온다', () => {
  assert.equal(M.EARTH_MOON_MODEL_VERSION, 'earth-moon-v1');
  near(S, 29.5306, 5e-5, '삭망월');
  near(M.LUNAR_DAY_HOURS, 24.8412, 5e-5, '다시 뜰 때까지');
  near((M.LUNAR_DAY_HOURS - 24) * 60, 50.47, 0.005, '늦어지는 분');
  near(M.elongationDeg(M.SIDEREAL_MONTH_DAYS), 333.07, 0.005, '항성월 뒤의 벌어진 각');
  near(S - M.SIDEREAL_MONTH_DAYS, 2.209, 0.0005, '모자란 날수');
  near(360 * M.SIDEREAL_MONTH_DAYS / M.SIDEREAL_YEAR_DAYS, 26.93, 0.005, '그동안 지구가 간 각');
});

test('2. 벌어진 각: 네 위상과 접기', () => {
  near(M.elongationDeg(0), 0, 1e-12);
  near(M.elongationDeg(S / 4), 90, 1e-9);
  near(M.elongationDeg(S / 2), 180, 1e-9);
  near(M.elongationDeg(3 * S / 4), 270, 1e-9);
  near(M.elongationDeg(S + 1), M.elongationDeg(1), 1e-9);
  near(M.elongationDeg(-1), M.elongationDeg(S - 1), 1e-9);
  near(M.dayOfElongation(90), S / 4, 1e-12);
  for (let d = 0; d < S; d += 0.37) near(M.dayOfElongation(M.elongationDeg(d)), d, 1e-9);
});

test('3. 밝은 부분: 달과 지구의 값은 더해서 1', () => {
  near(M.litFraction(0), 0, 1e-12); near(M.litFraction(90), 0.5, 1e-12);
  near(M.litFraction(180), 1, 1e-12); near(M.litFraction(270), 0.5, 1e-12);
  near(M.litFraction(45), 0.146447, 1e-6); near(M.litFraction(135), 0.853553, 1e-6);
  for (let e = 0; e < 360; e += 7) near(M.litFraction(e) + M.earthLitFraction(e), 1, 1e-12);
  for (let e = 1; e < 180; e += 1) assert.ok(M.litFraction(e) > M.litFraction(e - 1), '차오를 때는 늘어난다');
  for (let e = 181; e < 360; e += 1) assert.ok(M.litFraction(e) < M.litFraction(e - 1), '기울 때는 줄어든다');
});

test('4. 뜨고 지는 시각: 표와 하루 차이', () => {
  const table = [[0, 6, 12, 18], [45, 9, 15, 21], [90, 12, 18, 0], [135, 15, 21, 3],
    [180, 18, 0, 6], [225, 21, 3, 9], [270, 0, 6, 12], [315, 3, 9, 15]];
  for (const [e, rise, transit, set] of table) {
    near(M.moonRiseHour(e), rise, 1e-9, `뜸 ${e}`);
    near(M.moonTransitHour(e), transit, 1e-9, `가장 높이 ${e}`);
    near(M.moonSetHour(e), set, 1e-9, `짐 ${e}`);
  }
  near((M.moonRiseHour(M.elongationDeg(8)) - M.moonRiseHour(M.elongationDeg(7))) * 60, 1440 / S, 1e-6, '하루 차이');
  near(1440 / S, 48.76, 0.005);
});

test('5. 밤에 볼 수 있는 시간: 식과 직접 센 값이 같다', () => {
  near(M.nightVisibleHours(0), 0, 1e-12); near(M.nightVisibleHours(90), 6, 1e-12);
  near(M.nightVisibleHours(180), 12, 1e-12); near(M.nightVisibleHours(270), 6, 1e-12);
  for (let e = 0; e < 360; e += 15) {
    let minutes = 0;
    for (let m = 0; m < 1440; m++) {
      const hour = m / 60 + 1 / 120;
      const night = hour < 6 || hour >= 18;
      const up = ((hour - M.moonRiseHour(e) + 24) % 24) < 12;
      if (night && up) minutes++;
    }
    near(minutes / 60, M.nightVisibleHours(e), 0.02, `벌어진 각 ${e}`);
  }
});

test('6. 모양 이름표: 경계와 장면 날짜', () => {
  const at = lit => Math.acos(1 - 2 * lit) * 180 / Math.PI;
  assert.equal(M.moonPhaseId(at(0.029)), 'new'); assert.equal(M.moonPhaseId(at(0.031)), 'waxing-crescent');
  assert.equal(M.moonPhaseId(at(0.449)), 'waxing-crescent'); assert.equal(M.moonPhaseId(at(0.451)), 'first-quarter');
  assert.equal(M.moonPhaseId(at(0.549)), 'first-quarter'); assert.equal(M.moonPhaseId(at(0.551)), 'waxing-gibbous');
  assert.equal(M.moonPhaseId(at(0.969)), 'waxing-gibbous'); assert.equal(M.moonPhaseId(at(0.971)), 'full');
  assert.equal(M.moonPhaseId(360 - at(0.969)), 'waning-gibbous'); assert.equal(M.moonPhaseId(360 - at(0.5)), 'last-quarter');
  assert.equal(M.moonPhaseId(360 - at(0.2)), 'waning-crescent'); assert.equal(M.moonPhaseId(359.9), 'new');
  const scenes = [[0, 'new'], [3.7, 'waxing-crescent'], [7.4, 'first-quarter'], [14.8, 'full'], [22.1, 'last-quarter'], [25.8, 'waning-crescent']];
  for (const [day, id] of scenes) assert.equal(M.moonPhaseSample(day).phase, id, `${day}일`);
  assert.equal(M.moonPhaseSample(11.1).phase, 'waxing-gibbous'); assert.equal(M.moonPhaseSample(18.5).phase, 'waning-gibbous');
});

test('7. 방향: 삭은 해 쪽, 상현은 아래, 시계 반대 방향', () => {
  const a = M.moonDirection(0), b = M.moonDirection(90), c = M.moonDirection(180), d = M.moonDirection(270);
  near(a.x, -1, 1e-12); near(a.y, 0, 1e-12); near(b.x, 0, 1e-12); near(b.y, -1, 1e-12);
  near(c.x, 1, 1e-12); near(c.y, 0, 1e-9); near(d.x, 0, 1e-9); near(d.y, 1, 1e-12);
  for (let e = 0; e < 360; e += 10) {
    const p = M.moonDirection(e), q = M.moonDirection(e + 1);
    near(Math.hypot(p.x, p.y), 1, 1e-12);
    assert.ok(p.x * q.y - p.y * q.x > 0, '시계 반대 방향');
  }
});

test('8. 그림자 방향과 앞면의 시각', () => {
  near(M.antiSolarSeparationDeg(0), 180, 1e-12); near(M.antiSolarSeparationDeg(90), 90, 1e-12);
  near(M.antiSolarSeparationDeg(180), 0, 1e-12); near(M.antiSolarSeparationDeg(270), 90, 1e-12);
  for (let e = 0; e < 360; e += 5) {
    near(M.litFraction(e), (1 + Math.cos(M.antiSolarSeparationDeg(e) * Math.PI / 180)) / 2, 1e-12);
  }
  near(M.nearSideLocalHour(0), 0, 1e-12); near(M.nearSideLocalHour(90), 6, 1e-12);
  near(M.nearSideLocalHour(180), 12, 1e-12); near(M.nearSideLocalHour(270), 18, 1e-12);
});

test('9. 겉보기 지름과 한 묶음 값', () => {
  const moon = M.apparentDiameterDeg(M.MOON_RADIUS_KM, M.MOON_DISTANCE_KM);
  const earth = M.apparentDiameterDeg(M.EARTH_RADIUS_KM, M.MOON_DISTANCE_KM);
  near(moon * 60, 31.08, 0.01, '달(분)'); near(earth, 1.899, 0.001, '지구(도)'); near(earth / moon, 3.667, 0.001, '비');
  near(M.MOON_DISTANCE_KM / (2 * M.EARTH_RADIUS_KM), 30.17, 0.005, '지구 지름 몇 개');
  assert.equal(M.MOON_NEAR_SIDE_YAW, Math.PI);
  const s = M.moonPhaseSample(7.4);
  near(s.elongationDeg, 90.211, 0.001); near(s.litFraction, 0.50184, 1e-5); near(s.earthLitFraction, 0.49816, 1e-5);
  near(s.riseHour, 12.014, 0.001); near(s.transitHour, 18.014, 0.001); near(s.setHour, 0.014, 0.001);
  near(s.nightVisibleHours, 6.014, 0.001); near(s.nearSideLocalHour, 6.014, 0.001); near(s.antiSolarDeg, 89.789, 0.001);
  assert.equal(s.waxing, true); assert.equal(s.phase, 'first-quarter');
  near(s.direction.x, 0.0037, 0.0001); near(s.direction.y, -1, 0.0001);
});
