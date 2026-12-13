import { julianDate } from './orbit-core.js';

export function dateJD(iso) {
  const ms = Date.parse(iso + 'T00:00:00Z');
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== iso) {
    throw new RangeError('Expected a calendar date YYYY-MM-DD');
  }
  return julianDate(ms);
}
export const MIN_JD = dateJD('1980-01-01');
export const MAX_JD = dateJD('2070-12-31');
export const clampJD = jd => Math.max(MIN_JD, Math.min(MAX_JD, jd));
const utcDate = jd => new Date(Math.round((jd - 2440587.5) * 86400000));
export const isoDate = jd => utcDate(jd).toISOString().slice(0, 10);

// Use the local calendar day, then do all arithmetic at UTC midnight, so
// daylight saving transitions never insert or remove a step on the slider.
export function todayJD(date = new Date()) {
  return clampJD(julianDate(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())));
}

export function shiftDate(jd, unit, n) {
  if (unit === 'day') return clampJD(jd + n);
  if (unit !== 'month' && unit !== 'year') throw new RangeError('Unknown calendar unit');
  const date = utcDate(jd);
  const year = date.getUTCFullYear(), month = date.getUTCMonth() + (unit === 'year' ? 12 : 1) * n;
  const end = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return clampJD(julianDate(Date.UTC(year, month, Math.min(end, date.getUTCDate()))));
}

export function recentOpacity(jd, epochJD) {
  return Math.min(1, Math.max(0, (365 - Math.abs(jd - epochJD)) / 65));
}

export function isVisible(body, jd) {
  return !body.gone || jd < Math.floor(body.gone.jd + .5) + .5;
}
