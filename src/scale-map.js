import { K, ORBIT_D, MEAN_AU, PLUTO_U } from './orbit-scale-data.js';

export const ANCHOR_AU = Object.freeze([.00465, ...Object.values(MEAN_AU), 39]);
export const ANCHOR_U = Object.freeze([1.5, ...Object.keys(MEAN_AU).map(id => ORBIT_D[id] * K), PLUTO_U]);

// The flight map needs extra knots for the Venus and Earth–Moon margins.
// These preserve the Goldilocks zone and don't affect the date viewer.
export const LINEAR_ANCHORS = Object.freeze([
  [0,0], ...ANCHOR_AU.map((a,i) => [a, ANCHOR_U[i]]),
  [.728, 4.119], [.9807, 4.916], [1.0193, 5.584],
].sort((a,b) => a[0] - b[0]).map(Object.freeze));

// Also used by the belt's intentional two-anchor extrapolation.
export function lineAt(value, x0, y0, x1, y1) {
  return y0 + (value - x0) * (y1 - y0) / (x1 - x0);
}

function linear(value, input) {
  const output = 1 - input;
  let i = 1;
  while (i < LINEAR_ANCHORS.length - 1 && value > LINEAR_ANCHORS[i][input]) i++;
  const a = LINEAR_ANCHORS[i-1], b = LINEAR_ANCHORS[i];
  if (value === b[input]) return b[output];
  return lineAt(value, a[input], a[output], b[input], b[output]);
}

// C¹ monotone cubic interpolation in log(AU), retained from the date viewer.
const outerSlope = 5 / 8.9;
const outer = r => 24 + (r - 39) * outerSlope;
const knots = [...ANCHOR_AU, 60, 200];
const u = [...ANCHOR_U, outer(60), outer(200)];
const x = knots.map(Math.log);
const widths = x.slice(1).map((value, i) => value - x[i]);
const slopes = widths.map((width, i) => (u[i+1] - u[i]) / width);

// Weighted harmonic means limit the derivatives on unequal intervals.
const tangents = x.map((_, i) => {
  if (i === 0) return slopes[0];
  if (i === x.length - 1) return knots[i] * outerSlope;
  const a = widths[i-1], b = widths[i];
  return 3 * (a + b) / ((a + 2*b) / slopes[i-1] + (2*a + b) / slopes[i]);
});

function smooth(r) {
  if (r <= knots[0]) return r / knots[0] * u[0];
  if (r >= 200) return outer(r);
  let i = 0;
  while (r >= knots[i+1]) i++;
  const h = widths[i], t = (Math.log(r) - x[i]) / h;
  return u[i] + (u[i+1] - u[i]) * t*t * (3 - 2*t)
    + h*t*(1-t) * ((1-t) * tangents[i] - t * tangents[i+1]);
}

function validate(value, mode) {
  if (!Number.isFinite(value) || value < 0) throw new RangeError('Distance must be finite and nonnegative');
  if (mode !== 'smooth' && mode !== 'linear') throw new RangeError('Unknown distance mode');
}

export function auToU(au, mode = 'smooth') {
  validate(au, mode);
  return mode === 'linear' ? linear(au, 0) : smooth(au);
}

export function uToAu(radius, mode = 'smooth') {
  validate(radius, mode);
  if (mode === 'linear') return linear(radius, 1);
  const anchor = u.indexOf(radius);
  if (anchor >= 0) return knots[anchor];
  if (radius < u[0]) return radius / u[0] * knots[0];
  if (radius > u.at(-1)) return 39 + (radius - 24) / outerSlope;
  const upper = u.findIndex(v => v > radius);
  let lo = knots[upper - 1], hi = knots[upper];
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (smooth(mid) < radius) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export function fromScene({x, y, z}, mode = 'smooth') {
  const r = Math.hypot(x, y, z);
  const au = uToAu(r, mode);
  if (r === 0) return {x:0, y:0, z:0};
  return {x:x/r*au, y:-z/r*au, z:y/r*au};
}
