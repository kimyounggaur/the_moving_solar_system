/** 목성 본체 공통 모형: 구름으로 잰 하루, 대적점, 납작한 모양. 설계: docs/jupiter-system-remaining-design.ko.md */
export const JUPITER_MODEL_VERSION = 'jupiter-v1';

// ── 세 가지 하루 (NASA PDS 대기 노드) ────────────────────────────────
export const ROTATION_SYSTEMS = Object.freeze({
  I: Object.freeze({ id: 'I', seconds: 35430.003, degPerDay: 877.90 }),
  II: Object.freeze({ id: 'II', seconds: 35740.632, degPerDay: 870.27 }),
  III: Object.freeze({ id: 'III', seconds: 35729.711, degPerDay: 870.536 }),
});
import { JUPITER_EQ_RADIUS_KM, JUPITER_POLAR_RADIUS_KM } from './jupiter-moons.js';
export { JUPITER_EQ_RADIUS_KM, JUPITER_POLAR_RADIUS_KM };
export const EARTH_DIAMETER_KM = 2 * 6378.137;

const round = (value, digits) => { const k = 10 ** digits; return Math.round(value * k) / k; };
const finite = (value, name) => { if (!Number.isFinite(value)) throw new RangeError(`${name}: 유한한 수가 필요합니다.`); return value; };
const system = id => { if (!Object.hasOwn(ROTATION_SYSTEMS,id)) throw new RangeError(`모르는 자전 기준: ${id}`); return ROTATION_SYSTEMS[id]; };
const smoothstep = (edge0, edge1, x) => { const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0))); return t * t * (3 - 2 * t); };

export function rotationSeconds(id) { return system(id).seconds; }
/** 적도의 표시가 중위도의 표시보다 먼저 돌아오는 시간(초). */
export function returnLeadSeconds() { return ROTATION_SYSTEMS.II.seconds - ROTATION_SYSTEMS.I.seconds; }
/** 중위도 구름이 한 바퀴 도는 동안 적도 구름이 더 도는 각(°). */
export function leadDegPerRotation() { return 360 * (ROTATION_SYSTEMS.II.seconds / ROTATION_SYSTEMS.I.seconds - 1); }
/** 중위도 구름이 rotations바퀴 돈 뒤 적도 구름이 앞선 각(°, 감지 않은 값). */
export function leadDeg(rotations) { return finite(rotations, '바퀴 수') * leadDegPerRotation(); }
/** 적도 구름이 한 바퀴를 따라잡는 데 걸리는 바퀴 수와 날 수. */
export function lapRotations() { return 360 / leadDegPerRotation(); }
export function lapDays() { return lapRotations() * ROTATION_SYSTEMS.II.seconds / 86400; }
export function equatorCircumferenceKm() { return 2 * Math.PI * JUPITER_EQ_RADIUS_KM; }
/** 적도가 자전으로 움직이는 빠르기(km/s). */
export function equatorSpeedKmS(id = 'III') { return equatorCircumferenceKm() / system(id).seconds; }
/** 두 구름의 빠르기 차(m/s). 적도의 둘레에 견준 값이다. */
export function windDifferenceMS() { return 1000 * (equatorSpeedKmS('I') - equatorSpeedKmS('II')); }

// 적도의 띠: 저장소의 목성 지도에서 밝은 적도대는 남위 7°에서 북위 6°까지다.
export const EQUATOR_BAND = Object.freeze({ coreDeg: 6, edgeDeg: 10 });
/** 위도에 따라 적도 띠에 든 정도(0~1). 6° 안쪽은 1, 10° 바깥은 0이고 그 사이를 섞는다. */
export function bandWeight(latDeg) { return 1 - smoothstep(EQUATOR_BAND.coreDeg, EQUATOR_BAND.edgeDeg, Math.abs(finite(latDeg, '위도'))); }
/** 모형에서 그 위도의 구름이 한 바퀴 도는 시간(초). */
export function cloudRotationSeconds(latDeg) {
  const weight = bandWeight(latDeg);
  return 1 / (weight / ROTATION_SYSTEMS.I.seconds + (1 - weight) / ROTATION_SYSTEMS.II.seconds);
}
/** 저장소 목성 지도(public/assets/system/tex/jupiter.webp)의 대적점 자리. 그림에서 잰 값이다. */
export const MAP_GREAT_RED_SPOT = Object.freeze({ u: 0.366, latDeg: -20.4, widthDeg: 19, heightDeg: 9 });
/** 수업의 두 표시. 중위도 표시는 대적점을 피해 북쪽에 둔다. */
export const DAY_MARKERS = Object.freeze({
  equator: Object.freeze({ id: 'equator', latDeg: 0, system: 'I' }),
  midlat: Object.freeze({ id: 'midlat', latDeg: 25, system: 'II' }),
});
export const DAY_MARKER_IDS = Object.freeze(['equator', 'midlat']);

// ── 대적점 (JPL 2014, ESA/Hubble 2021) ──────────────────────────────────
export const GREAT_RED_SPOT_SIZES = Object.freeze([
  Object.freeze({ id: '1800s', label: '1800년대 말', widthKm: 41000 }),
  Object.freeze({ id: '1979', label: '1979년', widthKm: 23300 }),
  Object.freeze({ id: '1995', label: '1995년', widthKm: 20950 }),
  Object.freeze({ id: '2009', label: '2009년', widthKm: 17910 }),
  Object.freeze({ id: '2014', label: '2014년', widthKm: 16500 }),
]);
export const GREAT_RED_SPOT_WIND_KMH = 640;
export function earthDiameters(km) { return finite(km, '길이') / EARTH_DIAMETER_KM; }
/** 학습용 어림: 지름 widthKm의 원 둘레를 windKmH로 한 바퀴 도는 시간(시간). */
export function spotLapHours(widthKm = 16500, windKmH = GREAT_RED_SPOT_WIND_KMH) { return Math.PI * widthKm / windKmH; }

// ── 납작한 모양 (NASA NSSDC 자료표) ───────────────────────────────────
export const SHAPE_IDS = Object.freeze(['earth', 'jupiter', 'saturn']);
export const SHAPES = Object.freeze({
  earth: Object.freeze({ id: 'earth', name: '지구', eqKm: 6378.137, polarKm: 6356.752, dayHours: 23.9345, gmKm3S2: 398600.44, gravityEq: 9.780, gravityPole: 9.832 }),
  jupiter: Object.freeze({ id: 'jupiter', name: '목성', eqKm: JUPITER_EQ_RADIUS_KM, polarKm: JUPITER_POLAR_RADIUS_KM, dayHours: 9.925, gmKm3S2: 126.687e6, gravityEq: 23.12, gravityPole: 27.01 }),
  saturn: Object.freeze({ id: 'saturn', name: '토성', eqKm: 60268, polarKm: 54364, dayHours: 10.656, gmKm3S2: 37.931e6, gravityEq: 8.96, gravityPole: 12.14 }),
});
const shape = id => { if (!Object.hasOwn(SHAPES,id)) throw new RangeError(`모르는 행성: ${id}`); return SHAPES[id]; };
/** 편평도 = (적도 반지름 − 극 반지름) ÷ 적도 반지름. */
export function flattening(id = 'jupiter') { const s = shape(id); return (s.eqKm - s.polarKm) / s.eqKm; }
export function equatorSpeedKmH(id = 'jupiter') { const s = shape(id); return 2 * Math.PI * s.eqKm / s.dayHours; }
/** 적도에서 바깥으로 밀리는 효과 ÷ 중력 = 자전 각속도² × 적도 반지름³ ÷ GM. */
export function spinRatio(id = 'jupiter') {
  const s = shape(id), omega = 2 * Math.PI / (s.dayHours * 3600);
  return omega ** 2 * s.eqKm ** 3 / s.gmKm3S2;
}
/** 극에서 100을 가리키는 저울이 적도에서 가리키는 값. */
export function scaleReading(id = 'jupiter') { const s = shape(id); return 100 * s.gravityEq / s.gravityPole; }
/** 같은 부피의 공의 반지름(km). */
export function meanRadiusKm(id = 'jupiter') { const s = shape(id); return Math.cbrt(s.eqKm ** 2 * s.polarKm); }

// 하루 길이 손잡이: 7~50시간을 0.5시간 간격으로 고르거나 실제 값(9.925시간)을 고른다.
export const DAY_HOURS_MIN = 7;
export const DAY_HOURS_MAX = 50;
export const DAY_HOURS_STEP = 0.5;
export const DAY_HOURS_REAL = SHAPES.jupiter.dayHours;
export const DAY_HOURS_PRESETS = Object.freeze([DAY_HOURS_REAL, 20, 50]);
export function isDayHours(hours) {
  if (!Number.isFinite(hours)) return false;
  if (hours === DAY_HOURS_REAL) return true;
  return hours >= DAY_HOURS_MIN && hours <= DAY_HOURS_MAX && Number.isInteger(hours / DAY_HOURS_STEP);
}
/** 학습용 어림: 속이 그대로라면 편평도는 하루 길이의 제곱에 반비례한다. */
export function flatteningForDay(hours) {
  if (!(finite(hours, '하루 길이') > 0) || flattening('jupiter') * (DAY_HOURS_REAL / hours) ** 2 >= 1) throw new RangeError('물리 모형의 범위를 벗어난 하루 길이입니다.');
  return flattening('jupiter') * (DAY_HOURS_REAL / hours) ** 2;
}
/** 부피를 그대로 두고 편평도만 바꾼 목성의 두 반지름과 두 지름(km). */
export function shapeForDay(hours) {
  const f = flatteningForDay(hours), mean = meanRadiusKm('jupiter');
  const eqKm = mean / Math.cbrt(1 - f), polarKm = eqKm * (1 - f);
  return { dayHours: hours, flattening: f, eqKm, polarKm, eqDiameterKm: 2 * eqKm, polarDiameterKm: 2 * polarKm, differenceKm: 2 * (eqKm - polarKm) };
}

// ── 일반 비행 장면 ─────────────────────────────────────────────────────
/** 목성 몸체의 세로 축척. 적도 반지름 0.75 U에 극 반지름 0.701 U다. */
export const FLIGHT_POLAR_SCALE = round(1 - flattening('jupiter'), 4);
export const FLIGHT_SPIN_SECONDS = 12;
/** 장면에서는 적도 띠가 앞서는 정도를 열 배 키운다. */
export const FLIGHT_BAND_GAIN = 10;
/** 장면의 적도 띠가 몸체보다 앞선 양(바퀴). simSpinSeconds는 자전에 쓰는 시계다. */
export function flightBandLeadTurns(simSpinSeconds, gain = FLIGHT_BAND_GAIN) {
  return gain * finite(simSpinSeconds, '시간') / FLIGHT_SPIN_SECONDS * leadDegPerRotation() / 360;
}
export function flightBandLapSeconds(gain = FLIGHT_BAND_GAIN) { return FLIGHT_SPIN_SECONDS * lapRotations() / gain; }

// ── 수업의 원반 그림 ───────────────────────────────────────────────────
/**
 * 원반의 한 점(x는 오른쪽, y는 위쪽, 적도 반지름 = 1)이 가리키는 위도와 가운데 세로선에서 잰 경도(°).
 * 원반 밖이면 null. polarScale은 원반의 세로 축척(납작한 정도)이다.
 */
export function discToLatLon(x, y, polarScale = 1) {
  const sy = y / polarScale;
  const rr = x * x + sy * sy;
  if (!(rr <= 1)) return null;
  const latDeg = Math.asin(Math.max(-1, Math.min(1, sy))) * 180 / Math.PI;
  const cosLat = Math.sqrt(Math.max(0, 1 - sy * sy));
  const lonDeg = cosLat < 1e-9 ? 0 : Math.asin(Math.max(-1, Math.min(1, x / cosLat))) * 180 / Math.PI;
  return { latDeg, lonDeg };
}
/** 가운데 세로선에서 lonDeg 떨어진 위도 latDeg의 점이 원반에서 놓이는 자리. 뒤쪽이면 visible이 false다. */
export function latLonToDisc(latDeg, lonDeg, polarScale = 1) {
  const lat = finite(latDeg, '위도') * Math.PI / 180, lon = finite(lonDeg, '경도') * Math.PI / 180;
  return { x: Math.cos(lat) * Math.sin(lon), y: Math.sin(lat) * polarScale, visible: Math.cos(lon) > 0 };
}
/**
 * 지도 그림에서 읽을 가로 자리(0~1). centralU는 가운데 세로선에 온 지도 자리,
 * leadTurns는 적도 띠가 앞선 양(바퀴)이다. 띠의 가장자리에서는 두 자리를 섞어 그린다(weight).
 */
export function mapSample(latDeg, lonDeg, centralU, leadTurns) {
  const wrap = u => ((u % 1) + 1) % 1;
  const base = wrap(centralU + lonDeg / 360);
  return { v: 0.5 - latDeg / 180, uBody: base, uBand: wrap(base - leadTurns), weight: bandWeight(latDeg) };
}
