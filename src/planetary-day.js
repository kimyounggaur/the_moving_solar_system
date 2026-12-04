/** Sidereal rotation may be signed (negative for retrograde). */
export function solarDayPeriod(rotationDays, orbitalDays) {
  return Math.abs(1 / (1 / rotationDays - 1 / orbitalDays));
}

const TAU = Math.PI * 2;
export const VENUS_DAY = Object.freeze({
  modelVersion: 'venus-day-v1',
  rotationDays: -243,
  orbitalDays: 224.7,
  solarDays: 116.75,
  cloudDays: 4,
  daysPerSecond: 4,
  cloudDaysPerSecond: 1,
});

export const VENUS_DAY_PRESETS = Object.freeze([
  Object.freeze({ id: 'sunrise', label: '해돋이', day: 0 }),
  Object.freeze({ id: 'noon', label: '한낮', day: VENUS_DAY.solarDays / 4 }),
  Object.freeze({ id: 'sunset', label: '해넘이', day: VENUS_DAY.solarDays / 2 }),
  Object.freeze({ id: 'midnight', label: '한밤', day: VENUS_DAY.solarDays * .75 }),
  Object.freeze({ id: 'next-sunrise', label: '다음 해돋이', day: VENUS_DAY.solarDays }),
]);

export function clampVenusDay(day) {
  return Number.isFinite(day) ? Math.max(0, Math.min(VENUS_DAY.solarDays, day)) : 0;
}

export function sampleVenusDay(day) {
  day = clampVenusDay(day);
  const fraction = day / VENUS_DAY.solarDays;
  const phase = TAU * fraction;
  const sunElevation = Math.asin(Math.sin(phase)) * 180 / Math.PI;
  return {
    day, fraction, phase,
    surfaceRotation: -phase,
    cloudRotation: -phase - TAU * day / VENUS_DAY.cloudDays,
    cloudLaps: day / VENUS_DAY.cloudDays,
    sunElevation: Math.abs(sunElevation) < 1e-9 ? 0 : sunElevation,
    sunlight: fraction <= .5,
    sunOnWest: fraction <= .25 || fraction >= .75,
  };
}

export function advanceVenusDay(day, deltaSeconds, cloudMode = false) {
  return clampVenusDay(clampVenusDay(day) +
    Math.max(0, Number.isFinite(deltaSeconds) ? deltaSeconds : 0)
    * (cloudMode ? VENUS_DAY.cloudDaysPerSecond : VENUS_DAY.daysPerSecond));
}
