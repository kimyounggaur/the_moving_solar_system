// J2000 heliocentric ecliptic coordinates, AU and TDB days.
export const MU = 2.9591220828411956e-4; // solar GM (AU³/day²)
export const AU_KM = 149597870.7;
const RAD = Math.PI / 180;
export const julianDate = ms => ms / 86400000 + 2440587.5;

export function prepare(el, mu = MU) {
  if (!Array.isArray(el) || el.length !== 7 || !el.every(Number.isFinite) ||
      el[1] <= 0 || el[2] < 0 || !Number.isFinite(mu) || mu <= 0) {
    throw new RangeError('Invalid heliocentric elements');
  }
  const [epoch, q, e, i, node, arg, tp] = el;
  const co = Math.cos(node * RAD), so = Math.sin(node * RAD);
  const cw = Math.cos(arg * RAD), sw = Math.sin(arg * RAD);
  const ci = Math.cos(i * RAD), si = Math.sin(i * RAD);
  const alpha = (1 - e) / q;
  return {
    epoch, q, e, tp, mu, alpha,
    period: alpha > 0 ? 2 * Math.PI / Math.sqrt(mu * alpha ** 3) : Infinity,
    perihelionSpeed: Math.sqrt(mu * (1 + e) / q),
    // Orthogonal basis in the orbital plane. P points towards perihelion.
    px: co * cw - so * sw * ci, py: so * cw + co * sw * ci, pz: sw * si,
    qx: -co * sw - so * cw * ci, qy: -so * sw + co * cw * ci, qz: cw * si,
  };
}

// U_n = chi^n C_n(alpha * chi²). Series near a parabola avoid cancellation
// when subtracting sine from its argument. U_1 = dU_2/dchi, U_2 = dU_3/dchi.
function universal(chi, alpha, u) {
  const square = chi * chi, z = alpha * square;
  if (Math.abs(z) < .01) {
    u.u2 = square * (.5 - z * (1/24 - z * (1/720 - z * (1/40320 - z/3628800))));
    u.u3 = chi * square * (1/6 - z * (1/120 - z * (1/5040 - z * (1/362880 - z/39916800))));
    u.u1 = chi - alpha * u.u3;
  } else {
    const k = Math.sqrt(Math.abs(alpha)), a = k * chi;
    const halfSin = alpha > 0 ? Math.sin(a / 2) : Math.sinh(a / 2);
    u.u2 = 2 * halfSin * halfSin / (k * k);
    u.u1 = (alpha > 0 ? Math.sin(a) : Math.sinh(a)) / k;
    u.u3 = (chi - u.u1) / alpha;
  }
}

// Time of flight from perihelion is monotone, with derivative proportional to
// the radius. Safeguard Halley steps with a shrinking bracket for every conic.
export function solveChi(q, e, dtAbs, mu = MU) {
  const t = Math.sqrt(mu) * dtAbs;
  if (t === 0 || e === 0) return t / q;
  const alpha = (1 - e) / q;
  let lo = 0, hi = t / q;
  const cubic = Math.cbrt(6 * t / e);
  if (alpha <= 0) hi = Math.min(hi, cubic);
  let x = Math.min(cubic, hi);
  if (alpha < 0 && -alpha * x * x > 1) {
    const k = Math.sqrt(-alpha);
    // sinh(H) = (k³ t + H) / e. A first estimate keeps cosh finite even for
    // distant interstellar objects with very small perihelion distance.
    x = Math.asinh(k ** 3 * t / e) / k;
  }
  const u = {};
  for (let n = 0; n < 64; n++) {
    universal(x, alpha, u);
    const f = q * x + e * u.u3 - t;
    if (Math.abs(f) <= t * 3e-15) break;
    if (f > 0) hi = x;
    else lo = x;
    const r = q + e * u.u2;
    const next = x - f / (r - .5 * f * e * u.u1 / r);
    if (Math.abs(next - x) <= x * 5e-16) break;
    x = next > lo && next < hi ? next : (lo + hi) / 2;
  }
  return x;
}

export function setKinematics(out) {
  const {x, y, z, vx, vy, vz} = out;
  out.r = Math.sqrt(x*x + y*y + z*z);
  out.speed = Math.sqrt(vx*vx + vy*vy + vz*vz) * AU_KM / 86400;
  out.inbound = x*vx + y*vy + z*vz < 0;
  return out;
}

export function heliocentric(orbit, jd, out = {}) {
  const {q, e, tp, period, mu, alpha, px, py, pz, qx, qy, qz} = orbit;
  let dt = jd - tp;
  // Do not add or subtract an enormous period for nearly parabolic ellipses.
  if (Math.abs(dt) > period / 2) dt -= Math.round(dt / period) * period;
  const chi = solveChi(q, e, Math.abs(dt), mu) * Math.sign(dt);
  const u = {};
  universal(chi, alpha, u);
  const p = Math.sqrt(q * (1 + e)), rate = Math.sqrt(mu) / (q + e * u.u2);
  const x = q - u.u2, y = p * u.u1;
  const vx = -u.u1 * rate, vy = p * (1 - alpha * u.u2) * rate;
  out.x = px * x + qx * y;
  out.y = py * x + qy * y;
  out.z = pz * x + qz * y;
  out.vx = px * vx + qx * vy;
  out.vy = py * vx + qy * vy;
  out.vz = pz * vx + qz * vy;
  return setKinematics(out);
}
