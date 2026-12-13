// C¹ monotone cubic interpolation in log(AU). The scene distances belong
// exclusively to today's sky. Never feed them back into the two-body solver.
export const ANCHOR_AU = Object.freeze([.00465, .39, .72, 1, 1.52, 5.2, 9.58, 19.2, 30.1, 39]);
export const ANCHOR_U = Object.freeze([1.5, 3, 4, 5.25, 6.75, 9.75, 13, 16.25, 19, 24]);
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

export function scaledDistance(r) {
  if (r <= knots[0]) return r / knots[0] * u[0];
  if (r >= 200) return outer(r);
  let i = 0;
  while (r >= knots[i+1]) i++;
  const h = widths[i], t = (Math.log(r) - x[i]) / h;
  return u[i] + (u[i+1] - u[i]) * t*t * (3 - 2*t)
    + h*t*(1-t) * ((1-t) * tangents[i] - t * tangents[i+1]);
}

export function toScene({x, y, z}, out = {}) {
  const r = Math.sqrt(x*x + y*y + z*z);
  const scale = r === 0 ? 0 : scaledDistance(r) / r;
  out.x = x * scale;
  out.y = z * scale;
  out.z = -y * scale;
  return out;
}
