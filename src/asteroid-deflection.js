/** 소행성의 길 바꾸기 모형(DART와 아포피스). 설계: docs/asteroid-belt-design.ko.md */
export const DEFLECTION_MODEL_VERSION = 'deflect-v1';

export const DIMORPHOS_PERIOD_BEFORE_MIN = 715;
export const DIMORPHOS_PERIOD_CHANGE_MIN = 33;
export const DIMORPHOS_PREDICTED_CHANGE_MIN = 10;
export const DIMORPHOS_PERIOD_AFTER_MIN = DIMORPHOS_PERIOD_BEFORE_MIN - DIMORPHOS_PERIOD_CHANGE_MIN;
export const DIDYMOS_DIAMETER_M = 730;
export const DIMORPHOS_DIAMETER_M = 151;
export const DART = Object.freeze({ date: '2022-09-26', massKg: 580, speedKmS: 6.1 });

export const EARTH_GM_KM3_S2 = 398600;
export const EARTH_EQUATORIAL_RADIUS_KM = 6378.137;
export const EARTH_MEAN_RADIUS_KM = 6371;
export const SIDEREAL_DAY_SECONDS = 23.9345 * 3600;
export const MOON_DISTANCE_KM = 384400;
export const APOPHIS = Object.freeze({ date: '2029-04-13', surfaceDistanceKm: 32000, meanDiameterM: 340, longAxisM: 450 });

const finite = (value, name) => {
  if (!Number.isFinite(value)) throw new RangeError(name + '은(는) 유한한 수여야 합니다.');
  return value;
};

export function dimorphosPeriodMin(impacted) { return impacted ? DIMORPHOS_PERIOD_AFTER_MIN : DIMORPHOS_PERIOD_BEFORE_MIN; }
/** hours 동안 디모르포스가 돈 각(도). 접지 않는다. */
export function dimorphosAngleDeg(hours, impacted) { return 360 * finite(hours, '시간') * 60 / dimorphosPeriodMin(impacted); }
export function lapsInDays(days, impacted) { return finite(days, '날수') * 1440 / dimorphosPeriodMin(impacted); }
/** days 뒤에 부딪힌 디모르포스가 부딪히지 않은 디모르포스보다 앞선 바퀴 수. */
export function lapsAhead(days) { return lapsInDays(days, true) - lapsInDays(days, false); }
/** days 뒤에 앞선 각(도). 접지 않는다. 하루 뒤 약 35°다. */
export function aheadDeg(days) { return 360 * lapsAhead(days); }
/** 한 바퀴를 앞서는 데 걸리는 날수. */
export function daysToLeadOneLap() { return 1 / lapsAhead(1); }
export function periodChangeFraction() { return DIMORPHOS_PERIOD_CHANGE_MIN / DIMORPHOS_PERIOD_BEFORE_MIN; }
/** 케플러 제3법칙으로 어림한 공전 반지름의 비(뒤 ÷ 앞). */
export function orbitRadiusRatio() { return (DIMORPHOS_PERIOD_AFTER_MIN / DIMORPHOS_PERIOD_BEFORE_MIN) ** (2 / 3); }
export function changeOverPrediction() { return DIMORPHOS_PERIOD_CHANGE_MIN / DIMORPHOS_PREDICTED_CHANGE_MIN; }

export function geostationaryRadiusKm() {
  return Math.cbrt(EARTH_GM_KM3_S2 * SIDEREAL_DAY_SECONDS ** 2 / (4 * Math.PI ** 2));
}
export function geostationaryAltitudeKm() { return geostationaryRadiusKm() - EARTH_EQUATORIAL_RADIUS_KM; }
export function apophisCenterDistanceKm() { return APOPHIS.surfaceDistanceKm + EARTH_MEAN_RADIUS_KM; }
export function apophisComparison() {
  const center = apophisCenterDistanceKm();
  return Object.freeze({ centerKm: center, overMoon: center / MOON_DISTANCE_KM, overGeostationary: center / geostationaryRadiusKm(),
    insideGeostationary: center < geostationaryRadiusKm(), missesEarth: center > EARTH_EQUATORIAL_RADIUS_KM });
}
