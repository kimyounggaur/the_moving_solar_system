export const EARTH_MOON_MODEL_VERSION = 'earth-moon-v1';
export const SIDEREAL_MONTH_DAYS = 27.3217;
export const SIDEREAL_YEAR_DAYS = 365.256;
export const SYNODIC_MONTH_DAYS = 1 / (1 / SIDEREAL_MONTH_DAYS - 1 / SIDEREAL_YEAR_DAYS);
export const LUNAR_DAY_HOURS = 24 * SYNODIC_MONTH_DAYS / (SYNODIC_MONTH_DAYS - 1);
export const MOON_DISTANCE_KM = 384400;
export const MOON_RADIUS_KM = 1737.4;
export const EARTH_RADIUS_KM = 6371;
export const MOON_NEAR_SIDE_YAW = Math.PI;

const RAD = Math.PI / 180;
const wrap = (value, size) => ((value % size) + size) % size;

export const cycleDay = day => wrap(day, SYNODIC_MONTH_DAYS);
export const elongationDeg = day => 360 * cycleDay(day) / SYNODIC_MONTH_DAYS;
export const dayOfElongation = elongation => wrap(elongation, 360) / 360 * SYNODIC_MONTH_DAYS;
export const litFraction = elongation => (1 - Math.cos(elongation * RAD)) / 2;
export const earthLitFraction = elongation => (1 + Math.cos(elongation * RAD)) / 2;
export const moonRiseHour = elongation => wrap(6 + elongation / 15, 24);
export const moonTransitHour = elongation => wrap(12 + elongation / 15, 24);
export const moonSetHour = elongation => wrap(18 + elongation / 15, 24);
export const nightVisibleHours = elongation => 12 - Math.abs(wrap(elongation, 360) - 180) / 15;
export const nearSideLocalHour = elongation => wrap(elongation / 15, 24);
export const antiSolarSeparationDeg = elongation => Math.abs(180 - wrap(elongation, 360));
export const apparentDiameterDeg = (radiusKm, distanceKm) => 2 * Math.asin(radiusKm / distanceKm) / RAD;

export function moonDirection(elongation) {
  const angle = elongation * RAD;
  return { x: -Math.cos(angle), y: -Math.sin(angle) };
}

export function moonPhaseId(elongation) {
  const angle = wrap(elongation, 360), lit = litFraction(angle), waxing = angle < 180;
  if (lit < 0.03) return 'new';
  if (lit >= 0.97) return 'full';
  if (lit < 0.45) return waxing ? 'waxing-crescent' : 'waning-crescent';
  if (lit <= 0.55) return waxing ? 'first-quarter' : 'last-quarter';
  return waxing ? 'waxing-gibbous' : 'waning-gibbous';
}

export function moonPhaseSample(day) {
  const elongation = elongationDeg(day);
  return {
    day, cycleDay: cycleDay(day), elongationDeg: elongation,
    litFraction: litFraction(elongation), earthLitFraction: earthLitFraction(elongation),
    waxing: elongation < 180, phase: moonPhaseId(elongation),
    riseHour: moonRiseHour(elongation), transitHour: moonTransitHour(elongation), setHour: moonSetHour(elongation),
    nightVisibleHours: nightVisibleHours(elongation), nearSideLocalHour: nearSideLocalHour(elongation),
    antiSolarDeg: antiSolarSeparationDeg(elongation), direction: moonDirection(elongation),
  };
}
