import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/mars.js';

const near = (actual, expected, tolerance, label = '') =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label} ${actual} ≠ ${expected} (±${tolerance})`);
const at = iso => Date.parse(iso);

test('1. 계절의 길이: 화성은 봄이 가장 길고 가을이 가장 짧다', () => {
  assert.equal(M.MARS_MODEL_VERSION, 'mars-v1');
  [193.312, 178.586, 142.709, 153.994].forEach((v, i) => near(M.MARS_SEASON_SOLS[i], v, 0.0005, '화성 계절 ' + i));
  near(M.MARS_SEASON_SOLS.reduce((a, b) => a + b), M.MARS_YEAR_SOLS, 1e-9, '합');
  [0, 193.312, 371.898, 514.606].forEach((v, i) => near(M.SEASON_START_SOLS[i], v, 0.0005, '시작 ' + i));
  [92.757, 93.648, 89.843, 88.994].forEach((v, i) => near(M.EARTH_SEASON_DAYS[i], v, 0.0005, '지구 계절 ' + i));
});

test('2. LMD 표의 열두 구간과 0.1솔 안에서 같다', () => {
  const lmd = [61.2, 65.4, 66.7, 64.5, 59.7, 54.4, 49.7, 46.9, 46.1, 47.4, 50.9, 55.7];
  let start = 0;
  lmd.forEach((v, i) => {
    const end = i === 11 ? M.MARS_YEAR_SOLS : M.solAtLs(30 * (i + 1));
    near(end - start, v, 0.1, `${30 * i}~${30 * (i + 1)}°`);
    start = end;
  });
});

test('3. 솔과 공전 각도는 서로 되돌아간다', () => {
  near(M.marsLs(0), 0, 1e-9);
  near(M.marsLs(M.MARS_YEAR_SOLS), 0, 1e-9);
  near(M.marsLs(-10), M.marsLs(M.MARS_YEAR_SOLS - 10), 1e-9, '음수 솔');
  for (let s = 0; s < M.MARS_YEAR_SOLS; s += 7.3) near(M.solAtLs(M.marsLs(s)), s, 1e-8, 'sol ' + s);
  near(M.solAtLs(M.LS_PERIHELION_DEG), 485.39, 0.005, '근일점');
  near(M.solAtLs(M.LS_APHELION_DEG), 151.09, 0.005, '원일점');
  assert.deepEqual([0, 89.999, 90, 179.999, 180, 270, 359.999, 360, -1].map(M.seasonIndex), [0, 0, 1, 1, 2, 3, 3, 0, 3]);
});

test('4. 거리, 햇빛, 빠르기: NSSDC 값과 맞는다', () => {
  near(M.sunDistanceKm(251) / 1e6, 206.642, 0.001, '근일점 거리');
  near(M.sunDistanceKm(71) / 1e6, 249.270, 0.001, '원일점 거리');
  near(M.sunlightRatio(251) / M.sunlightRatio(71), 1.4551, 0.0001, '햇빛 비');
  near(M.sunlightRatio(251) * M.MARS_IRRADIANCE_W_M2, 713, 0.5, '근일점 W/m²');
  near(M.sunlightRatio(71) * M.MARS_IRRADIANCE_W_M2, 490, 0.5, '원일점 W/m²');
  near(M.orbitSpeedKmS(251), 26.50, 0.005, '근일점 빠르기');
  near(M.orbitSpeedKmS(71), 21.97, 0.005, '원일점 빠르기');
});

test('5. 해가 수직으로 비추는 위도와 극야', () => {
  near(M.subsolarLatitudeDeg(0), 0, 1e-12);
  near(M.subsolarLatitudeDeg(90), 25.19, 1e-9);
  near(M.subsolarLatitudeDeg(270), -25.19, 1e-9);
  near(M.subsolarLatitudeDeg(71), 23.73, 0.005);
  near(M.polarNightEdgeDeg(90), 64.81, 1e-9);
  near(M.polarNightEdgeDeg(180), 90, 1e-9);
});

test('6. 극관 모형: 늦겨울 55°, 여름에는 남는 극관', () => {
  const north = [55, 63.333, 71.667, 80, 80, 80, 80, 71.667, 63.333, 55, 55, 55];
  const south = [85, 75, 65, 55, 55, 55, 55, 65, 75, 85, 85, 85];
  for (let i = 0; i < 12; i++) {
    near(M.capEdgeDeg(30 * i, 'north'), north[i], 0.001, 'N ' + 30 * i);
    near(M.capEdgeDeg(30 * i, 'south'), south[i], 0.001, 'S ' + 30 * i);
  }
  near(M.capEdgeDeg(360, 'north'), 55, 1e-12);
  near(M.capEdgeDeg(-90, 'south'), 85, 1e-12);
});

test('7. 극관 모형은 관측 사진의 가장자리와 2° 안에서 맞는다', () => {
  near(M.capEdgeDeg(M.marsLsAtTime(at('1996-10-11T12:00:00Z')), 'north'), 60, 2, 'HST 1996년 10월');
  near(M.capEdgeDeg(M.marsLsAtTime(at('1997-01-01T12:00:00Z')), 'north'), 70, 2, 'HST 1997년 1월');
  near(M.capEdgeDeg(M.marsLsAtTime(at('1997-03-30T00:00:00Z')), 'north'), 80, 0, 'HST 1997년 3월');
  near(M.capEdgeDeg(M.marsLsAtTime(at('1999-07-15T00:00:00Z')), 'south'), 57, 2, 'MGS 1999년 7월');
});

test('8. Mars24 알고리즘: 계산 예와 ALPO 표', () => {
  near(M.marsLsAtTime(947116800000), 277.18758, 0.0002, '2000-01-06 예');
  near(M.marsLsAtTime(at('2027-02-19T15:45:00Z')), 65.4, 0.05, '2027년 충');
  near(M.marsLsAtTime(at('2027-03-02T00:00:00Z')), 70, 0.2, '원일점');
  near(M.marsLsAtTime(at('2027-04-17T00:00:00Z')), 90, 0.1, '북반구 하지');
  near(M.marsLsAtTime(at('2027-06-29T00:00:00Z')), 123.2, 0.1);
  near(M.marsLsAtTime(at('1999-08-02T00:00:00Z')), 180, 1, '남반구 춘분(1999)');
});

test('9. 오늘의 화성: 2026년 12월 5일 0시(한국 시각)', () => {
  const today = M.marsToday(at('2026-12-04T15:00:00Z'));
  near(today.ls, 31.12, 0.01);
  assert.equal(today.season, 0);
  near(today.sol, 63.56, 0.01);
  assert.equal(today.next.season, 1);
  assert.equal(new Date(today.next.millis + 9 * 3600e3).toISOString().slice(0, 10), '2027-04-17');
  const changes = [];
  let t = today.next.millis + 60000;
  for (let i = 0; i < 3; i++) { const n = M.nextSeasonChange(t); changes.push(new Date(n.millis + 9 * 3600e3).toISOString().slice(0, 10)); t = n.millis + 60000; }
  assert.deepEqual(changes, ['2027-10-17', '2028-03-12', '2028-08-17']);
});

test('10. 비행 장면의 기하: 북극이 −X로 기울면 +X에서 북반구 하지', () => {
  const e = 25 * Math.PI / 180, axis = { x: -Math.sin(e), y: Math.cos(e), z: 0 };
  near(M.lsFromGeometry(axis, { x: 0, y: 0, z: 1 }), 0, 1e-9);
  near(M.lsFromGeometry(axis, { x: 2, y: 0, z: 0 }), 90, 1e-9);
  near(M.lsFromGeometry(axis, { x: 0, y: 0, z: -3 }), 180, 1e-9);
  near(M.lsFromGeometry(axis, { x: -1, y: 0, z: 0 }), 270, 1e-9);
});

test('11. 표본은 솔 하나로 정해지고 JSON을 거쳐도 같다', () => {
  assert.equal(M.marsSeasonSample(514.6).seasonId, 'north-autumn');
  const s = M.marsSeasonSample(520);
  assert.equal(s.seasonId, 'north-winter');
  near(s.northCapEdgeDeg, 55, 1e-12);
  near(s.southCapEdgeDeg, 85, 1e-12);
  near(s.seasonElapsedSols, 520 - 514.606, 0.001);
  near(M.marsSeasonSample(M.MARS_YEAR_SOLS).seasonElapsedSols, 0, 1e-9);
  assert.deepEqual(JSON.parse(JSON.stringify(M.marsSeasonSample(123.4))), M.marsSeasonSample(123.4));
});
