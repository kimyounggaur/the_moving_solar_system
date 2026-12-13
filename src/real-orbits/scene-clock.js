// The persisted catalogue uses TDB, while browser clocks and events use UTC.
// KST here is a fixed classroom time zone, independent of browser settings.
import { julianDate } from './orbit-core.js';

export const MIN_MS = Date.parse('1980-01-01T00:00:00Z');
export const END_MS = Date.parse('2071-01-01T00:00:00Z');
export const DAY_MS = 86400000;
const KST_MS = 9 * 3600000;

export function kstParts(utcMs) {
  const iso = new Date(utcMs + KST_MS).toISOString();
  return { date: iso.slice(0,10), time: iso.slice(11,16), fullTime: iso.slice(11,23) };
}

export function parseKst(date, time = '00:00') {
  const ms = Date.parse(date + 'T' + time + '+09:00');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,3})?)?$/.test(time)
    || !Number.isFinite(ms) || kstParts(ms).date !== date) throw new RangeError('Invalid KST calendar instant');
  return ms;
}

export function moveCalendar(utcMs, unit, amount) {
  if (!Number.isInteger(amount)) throw new RangeError('Invalid date step');
  if (unit === 'day') return utcMs + amount * DAY_MS;
  if (unit !== 'month' && unit !== 'year') throw new RangeError('Unknown calendar unit');
  const d = new Date(utcMs + KST_MS);
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + amount * (unit === 'year' ? 12 : 1);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  d.setUTCFullYear(y, m, Math.min(last, d.getUTCDate()));
  return d.getTime() - KST_MS;
}

// IERS Bulletin C effective dates. Freeze TAI-UTC at 37 s after the last
// known leap second. TT = TAI + 32.184 s; the omitted TDB-TT is < 2 ms.
const leaps = [
  '1981-07','1982-07','1983-07','1985-07','1988-01','1990-01','1991-01',
  '1992-07','1993-07','1994-07','1996-01','1997-07','1999-01','2006-01',
  '2009-01','2012-07','2015-07','2017-01',
].map(month => Date.parse(month + '-01T00:00:00Z'));
function offset(ms) {
  let seconds = 19;
  for (const instant of leaps) {
    if (ms < instant) break;
    seconds++;
  }
  return 32184 + seconds * 1000;
}
export const jdTdb = ms => julianDate(ms + offset(ms));
export function tdbToUtcMs(jd) {
  const ms = (jd - 2440587.5) * DAY_MS;
  return ms - offset(ms - offset(ms));
}

export function createSceneClock({
  nowUtcMs = Date.now, monotonicMs = () => performance.now(),
  minMs = MIN_MS, maxExclusiveMs = END_MS,
} = {}) {
  const last = maxExclusiveMs - 1;
  let mode = 'live', rate = 1, base = nowUtcMs(), anchor = monotonicMs();
  function sample(mono) {
    const value = mode === 'live' ? nowUtcMs() : mode === 'paused' ? base
      : base + Math.max(0, mono - anchor) * rate;
    if (value >= last || value < minMs) {
      mode = 'paused';
      base = value >= last ? last : minMs;
      return base;
    }
    return value;
  }
  const read = () => sample(monotonicMs());
  function pause() {
    base = read();
    mode = 'paused';
  }
  function seek(ms) {
    if (!Number.isFinite(ms)) throw new RangeError('Invalid UTC instant');
    mode = 'paused';
    base = Math.max(minMs, Math.min(ms, last));
  }
  function changeRate(next, forcePlay) {
    if (!Number.isFinite(next) || next <= 0) throw new RangeError('Invalid clock rate');
    const mono = monotonicMs();
    base = sample(mono);
    anchor = mono;
    rate = next;
    if (base < last && (forcePlay || mode !== 'paused')) mode = 'travel';
  }
  function goLive() {
    mode = 'live';
    rate = 1;
  }
  function snapshot() {
    const utcMs = read();
    return {utcMs, rate, mode, atEnd:utcMs === last};
  }
  return {
    read, snapshot, pause, seek, goLive,
    setRate(next) { changeRate(next, false); },
    play(next = rate) { changeRate(next, true); },
    visibilityChanged(hidden) { if (hidden && mode === 'travel') pause(); },
  };
}
