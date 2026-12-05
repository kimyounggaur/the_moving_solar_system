/** 화성의 계절 모형. 설계: docs/mars-seasons-design.ko.md */
export const MARS_MODEL_VERSION = 'mars-v1';
export const MARS_YEAR_SOLS = 668.6;
export const SOL_SECONDS = 88775.245;
export const MARS_SIDEREAL_YEAR_DAYS = 686.98;
export const MARS_ECCENTRICITY = 0.0935;
export const MARS_SEMI_MAJOR_KM = 227.956e6;
export const MARS_OBLIQUITY_DEG = 25.19;
export const MARS_IRRADIANCE_W_M2 = 586.2;
export const LS_PERIHELION_DEG = 251;
export const LS_APHELION_DEG = 71;
export const EARTH_ECCENTRICITY = 0.0167;
export const EARTH_LS_PERIHELION_DEG = 282.94;
export const EARTH_YEAR_DAYS = 365.242;
export const CAP_WINTER_EDGE_DEG = 55;
export const CAP_RESIDUAL_EDGE_DEG = Object.freeze({ north: 80, south: 85 });
export const SEASON_IDS = Object.freeze(['north-spring', 'north-summer', 'north-autumn', 'north-winter']);
export const TT_MINUS_UTC_SECONDS = 69.184;

const RAD = Math.PI / 180;
const TAU = 2 * Math.PI;
const DAY_MS = 86400000;
const wrap = (value, size) => ((value % size) + size) % size;

export function eccentricAnomaly(meanAnomaly, e) {
  let E = meanAnomaly + e * Math.sin(meanAnomaly);
  for (let i = 0; i < 30; i++) {
    const step = (E - e * Math.sin(E) - meanAnomaly) / (1 - e * Math.cos(E));
    E -= step;
    if (Math.abs(step) < 1e-14) break;
  }
  return E;
}
const trueFromMean = (M, e) => {
  const E = eccentricAnomaly(M, e);
  return 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
};
const meanFromTrue = (nu, e) => {
  const E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2));
  return E - e * Math.sin(E);
};

/** 북반구 춘분에서 한 해의 몇 분의 몇이 지났는지(0~1)를 받아 공전 각도 Ls(°)를 돌려준다. */
export function lsAtFraction(fraction, e = MARS_ECCENTRICITY, lsPerihelion = LS_PERIHELION_DEG) {
  const m0 = meanFromTrue(-lsPerihelion * RAD, e);
  return wrap(trueFromMean(m0 + TAU * fraction, e) / RAD + lsPerihelion, 360);
}
export function fractionAtLs(ls, e = MARS_ECCENTRICITY, lsPerihelion = LS_PERIHELION_DEG) {
  const m0 = meanFromTrue(-lsPerihelion * RAD, e);
  return wrap((meanFromTrue((ls - lsPerihelion) * RAD, e) - m0) / TAU, 1);
}
export const marsLs = sol => lsAtFraction(wrap(sol, MARS_YEAR_SOLS) / MARS_YEAR_SOLS);
export const solAtLs = ls => fractionAtLs(ls) * MARS_YEAR_SOLS;
export const seasonIndex = ls => Math.floor(wrap(ls, 360) / 90) % 4;

export function seasonLengths(e, lsPerihelion, yearLength) {
  const starts = [0, 90, 180, 270].map(ls => fractionAtLs(ls, e, lsPerihelion));
  return starts.map((start, i) => wrap(starts[(i + 1) % 4] - start, 1) * yearLength);
}
export const MARS_SEASON_SOLS = Object.freeze(seasonLengths(MARS_ECCENTRICITY, LS_PERIHELION_DEG, MARS_YEAR_SOLS));
export const EARTH_SEASON_DAYS = Object.freeze(seasonLengths(EARTH_ECCENTRICITY, EARTH_LS_PERIHELION_DEG, EARTH_YEAR_DAYS));
export const SEASON_START_SOLS = Object.freeze([0, 90, 180, 270].map(solAtLs));

export const sunDistanceKm = ls =>
  MARS_SEMI_MAJOR_KM * (1 - MARS_ECCENTRICITY ** 2) / (1 + MARS_ECCENTRICITY * Math.cos((ls - LS_PERIHELION_DEG) * RAD));
export const sunlightRatio = ls => (MARS_SEMI_MAJOR_KM / sunDistanceKm(ls)) ** 2;
const GM_SUN = 4 * Math.PI ** 2 * MARS_SEMI_MAJOR_KM ** 3 / (MARS_SIDEREAL_YEAR_DAYS * 86400) ** 2;
export const orbitSpeedKmS = ls => Math.sqrt(GM_SUN * (2 / sunDistanceKm(ls) - 1 / MARS_SEMI_MAJOR_KM));
export const subsolarLatitudeDeg = ls => Math.asin(Math.sin(MARS_OBLIQUITY_DEG * RAD) * Math.sin(ls * RAD)) / RAD;
export const polarNightEdgeDeg = ls => 90 - Math.abs(subsolarLatitudeDeg(ls));

/** 학습용 극관 모형: 봄에 줄고, 여름에는 남는 극관만, 가을에 자라고, 겨울에 가장 크다. */
export function capEdgeDeg(ls, hemisphere) {
  const local = wrap(hemisphere === 'south' ? ls + 180 : ls, 360);
  const winter = CAP_WINTER_EDGE_DEG, residual = CAP_RESIDUAL_EDGE_DEG[hemisphere === 'south' ? 'south' : 'north'];
  if (local < 90) return winter + (residual - winter) * local / 90;
  if (local < 180) return residual;
  if (local < 270) return residual - (residual - winter) * (local - 180) / 90;
  return winter;
}

export function marsSeasonSample(sol) {
  const ls = marsLs(sol), season = seasonIndex(ls);
  return {
    sol, ls, season, seasonId: SEASON_IDS[season],
    seasonStartSol: SEASON_START_SOLS[season], seasonLengthSols: MARS_SEASON_SOLS[season],
    seasonElapsedSols: Math.max(0, wrap(sol, MARS_YEAR_SOLS) - SEASON_START_SOLS[season]),
    sunDistanceKm: sunDistanceKm(ls), sunlightRatio: sunlightRatio(ls), orbitSpeedKmS: orbitSpeedKmS(ls),
    subsolarLatDeg: subsolarLatitudeDeg(ls), polarNightEdgeDeg: polarNightEdgeDeg(ls),
    northCapEdgeDeg: capEdgeDeg(ls, 'north'), southCapEdgeDeg: capEdgeDeg(ls, 'south'),
  };
}

/** NASA GISS Mars24 알고리즘(B-1~B-5)으로 실제 날짜의 Ls를 셈한다. millis는 1970년부터의 UTC 밀리초. */
const PERTURBERS = [
  [0.0071, 2.2353, 49.409], [0.0057, 2.7543, 168.173], [0.0039, 1.1177, 191.837], [0.0037, 15.7866, 21.736],
  [0.0021, 2.1354, 15.704], [0.0020, 2.4694, 95.528], [0.0018, 32.8493, 49.095],
];
export function marsLsAtTime(millis) {
  const dt = 2440587.5 + millis / DAY_MS + TT_MINUS_UTC_SECONDS / 86400 - 2451545.0;
  const M = (19.3871 + 0.52402073 * dt) * RAD;
  const alpha = 270.3871 + 0.524038496 * dt;
  const pbs = PERTURBERS.reduce((sum, [a, tau, phi]) => sum + a * Math.cos((0.985626 * dt / tau + phi) * RAD), 0);
  const center = (10.691 + 3.0e-7 * dt) * Math.sin(M) + 0.623 * Math.sin(2 * M) + 0.050 * Math.sin(3 * M)
    + 0.005 * Math.sin(4 * M) + 0.0005 * Math.sin(5 * M) + pbs;
  return wrap(alpha + center, 360);
}
export function nextSeasonChange(millis) {
  const start = seasonIndex(marsLsAtTime(millis));
  let lo = millis, hi = millis + DAY_MS;
  for (let i = 0; i < 400 && seasonIndex(marsLsAtTime(hi)) === start; i++) { lo = hi; hi += DAY_MS; }
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (seasonIndex(marsLsAtTime(mid)) === start) lo = mid; else hi = mid;
  }
  return { millis: Math.round(hi), season: (start + 1) % 4 };
}
export function marsToday(millis) {
  const ls = marsLsAtTime(millis);
  return { millis, ls, season: seasonIndex(ls), sol: solAtLs(ls), next: nextSeasonChange(millis) };
}

/** 비행 장면용: 북극 방향, 태양에서 본 화성의 방향, 공전의 각운동량 방향(모두 {x,y,z})으로 Ls를 셈한다. */
export function lsFromGeometry(axis, position, normal = { x: 0, y: 1, z: 0 }) {
  const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
  const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const s0 = cross(axis, normal);
  const m0 = { x: -s0.x, y: -s0.y, z: -s0.z }, m90 = cross(normal, m0);
  return wrap(Math.atan2(dot(position, m90), dot(position, m0)) / RAD, 360);
}
