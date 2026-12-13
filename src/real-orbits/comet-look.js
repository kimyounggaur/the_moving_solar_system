import { MU, prepare } from './orbit-core.js';
import { nearestSet, stateAt } from './ephemeris.js';

export const DUST_AGES = Object.freeze([0, 3, 7, 12, 19, 28, 40, 55]);
export const DUST_BETAS = Object.freeze([.15, .45, .8]);

export function activity(r) {
  const t = Math.max(0, Math.min(1, (r - 1) / 2));
  return 1 - t*t*(3 - 2*t);
}

// Convert the head and this endpoint separately with the distance ruler.
export function ionEnd({x, y, z, r}, length = .5) {
  const scale = 1 + length * activity(r) / r;
  return { x: x * scale, y: y * scale, z: z * scale };
}

// Velocity Verlet. A grain starts with its parent's velocity. Radiation
// pressure reduces the effective solar attraction by the fraction beta.
export function dustParticle(release, age, beta, steps = 80) {
  let {x, y, z, vx, vy, vz} = release;
  const dt = age / steps;
  const halfImpulse = -.5 * dt * (1 - beta) * MU;
  let r2 = x*x + y*y + z*z;
  let kick = halfImpulse / (r2 * Math.sqrt(r2));
  for (let n = 0; n < steps; n++) {
    vx += kick * x;
    vy += kick * y;
    vz += kick * z;
    x += dt * vx;
    y += dt * vy;
    z += dt * vz;
    r2 = x*x + y*y + z*z;
    kick = halfImpulse / (r2 * Math.sqrt(r2));
    vx += kick * x;
    vy += kick * y;
    vz += kick * z;
  }
  return { x, y, z, age, alpha: activity(release.r) * (1 - age / 55) };
}

export function dustTail(body, jd) {
  const releases = DUST_AGES.map(age => stateAt(body, jd - age));
  return DUST_BETAS.map(beta => releases.map((release, i) =>
    dustParticle(release, DUST_AGES[i], beta)));
}

// The instantaneous orbit is a conic in true anomaly. Denser sampling near
// the endpoints resolves the sharp change in radius of very long orbits.
export function orbitPoints(body, jd, count = 192, maxAU = 60) {
  const {q, e, px, py, pz, qx, qy, qz} = prepare(nearestSet(body, jd), body.mu);
  const p = q * (1 + e);
  const limit = Math.max(maxAU, q * 1.01);
  const closed = e < 1 && q * (1 + e) <= limit * (1 - e);
  const end = closed ? Math.PI : Math.acos((p / limit - 1) / e);
  const points = [];
  for (let i = 0; i <= count; i++) {
    const t = 2 * i / count - 1;
    const theta = end * (e > .7 ? Math.sin(Math.PI / 2 * t) : t);
    const c = Math.cos(theta);
    const r = p / (1 + e * c);
    const x = r * c, y = r * Math.sin(theta);
    points.push({ x: px*x + qx*y, y: py*x + qy*y, z: pz*x + qz*y });
  }
  if (closed) points[count] = points[0];
  return points;
}
