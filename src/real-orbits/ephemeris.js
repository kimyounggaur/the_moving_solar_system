import { heliocentric, prepare, setKinematics } from './orbit-core.js';
import { dateJD } from './calendar.js';

const cache = new WeakMap();

// The JSON is immutable for the lifetime of an observation. Prepare on first
// use, keeping no reference to a previously released data package.
function at(body, el) {
  let orbit = cache.get(el);
  if (!orbit || (body.mu && body.mu !== orbit.mu)) {
    orbit = prepare(el, body.mu);
    cache.set(el, orbit);
  }
  return orbit;
}

// Index of the first epoch strictly after the requested time.
function upperBound(sets, jd) {
  let lo = 0, hi = sets.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (sets[m][0] <= jd) lo = m + 1;
    else hi = m;
  }
  return lo;
}

export function nearestSet(body, jd) {
  if (body.el) return body.el;
  const sets = body.sets, i = upperBound(sets, jd);
  if (!i) return sets[0];
  if (i === sets.length || jd - sets[i-1][0] <= sets[i][0] - jd) return sets[i-1];
  return sets[i];
}

export function stateAt(body, jd, out = {}) {
  if (!Number.isFinite(jd)) throw new RangeError('Expected a finite Julian date');
  if (body.el) return heliocentric(at(body, body.el), jd, out);
  const sets = body.sets;
  const i = upperBound(sets, jd);
  const a = sets[Math.max(0, i - 1)];
  heliocentric(at(body, a), jd, out);
  if (i === 0 || i === sets.length || jd === a[0]) return out;
  // Interpolate the propagated states, never the elements. Angular wraparound
  // and perihelion time jumps at successive returns are harmless in this frame.
  const b = sets[i], w = (jd - a[0]) / (b[0] - a[0]);
  const next = heliocentric(at(body, b), jd);
  out.x += (next.x - out.x) * w;
  out.y += (next.y - out.y) * w;
  out.z += (next.z - out.z) * w;
  out.vx += (next.vx - out.vx) * w;
  out.vy += (next.vy - out.vy) * w;
  out.vz += (next.vz - out.vz) * w;
  return setKinematics(out);
}

const planets = ['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune'];

export function validateSky(data) {
  if (data?.version !== 1 || !Array.isArray(data.featured) || !data.featured.length ||
      !Array.isArray(data.recent) || !Array.isArray(data.planets) || data.planets.length !== 8 ||
      !planets.every(id => data.planets.some(p => p.id === id)) ||
      dateJD(data.dataDate) !== data.epochJD) {
    throw new TypeError('Invalid sky catalog or epoch');
  }
  const ids = new Set();
  for (const body of [...data.planets, ...data.featured, ...data.recent]) {
    const id = body.id || body.n;
    if (typeof id !== 'string' || !id || ids.has(id) || (body.gone && !Number.isFinite(body.gone.jd))) {
      throw new TypeError('Missing or repeated sky object, or invalid end date');
    }
    ids.add(id);
    const elements = body.el ? [body.el] : body.sets;
    if (!Array.isArray(elements) || !elements.length) throw new TypeError('Missing orbital elements');
    let previous = -Infinity;
    for (const el of elements) {
      prepare(el, body.mu);
      if (el[0] <= previous) throw new RangeError('Epochs must increase strictly');
      previous = el[0];
    }
  }
  return data;
}
