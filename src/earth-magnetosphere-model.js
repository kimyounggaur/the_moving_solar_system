import { Matrix4, Quaternion, Vector3 } from 'three';

// Coordinates below are illustrative distances in rendered Earth radii.
export const MAGNETOSPHERE_CONFIG = Object.freeze({
  nose: -3.2, tail: 18, flowStart: -9, fadeStart: 12,
  centerX: 7, viewRadius: 12, minimumGap: .45, pathGap: .72,
  pathSamples: 320, laneCount: 8, seed: 20261202,
});
const profileX = [-3.2, -2.6, -1.3, 0, 3, 8, 13, 18];
const profileR = [0, 1.8, 2.8, 3.4, 3.6, 3.55, 3.25, 3];
const slopes = profileX.map((x, index) => {
  if (!index) return (profileR[1] - profileR[0]) / (profileX[1] - x);
  if (index === profileX.length - 1) return (profileR[index] - profileR[index - 1]) / (x - profileX[index - 1]);
  const left = (profileR[index] - profileR[index - 1]) / (x - profileX[index - 1]);
  const right = (profileR[index + 1] - profileR[index]) / (profileX[index + 1] - x);
  return left * right <= 0 ? 0 : 2 * left * right / (left + right);
});
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const smooth = (value, low, high) => {
  const t = clamp((value - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
};
const fract = value => value - Math.floor(value);

export function createMagnetosphereFrame() {
  return {
    position: new Vector3(), xAxis: new Vector3(1, 0, 0),
    yAxis: new Vector3(0, 1, 0), zAxis: new Vector3(0, 0, 1),
    quaternion: new Quaternion(), radius: 1, valid: false,
    scratchEarth: new Vector3(), scratchSun: new Vector3(),
    scratchX: new Vector3(), scratchY: new Vector3(), scratchZ: new Vector3(),
    scratchMatrix: new Matrix4(),
  };
}

function readVector(target, value) {
  if (Array.isArray(value) || ArrayBuffer.isView(value)) target.fromArray(value);
  else if (value) target.set(value.x, value.y, value.z);
  else return false;
  return Number.isFinite(target.x) && Number.isFinite(target.y) && Number.isFinite(target.z);
}

/** Updates the Earth-centered, anti-solar frame without following Earth's spin. */
export function updateMagnetosphereFrame(frame, earthPosition, sunPosition, earthRadius, up) {
  if (!Number.isFinite(earthRadius) || earthRadius <= 0 ||
      !readVector(frame.scratchEarth, earthPosition) || !readVector(frame.scratchSun, sunPosition)) return false;
  const x = frame.scratchX.copy(frame.scratchEarth).sub(frame.scratchSun);
  if (x.lengthSq() < 1e-18) return false;
  x.normalize();
  const y = frame.scratchY;
  if (!up || !readVector(y, up)) y.set(0, 1, 0);
  y.addScaledVector(x, -y.dot(x));
  if (y.lengthSq() < 1e-10 && frame.valid) y.copy(frame.yAxis).addScaledVector(x, -frame.yAxis.dot(x));
  if (y.lengthSq() < 1e-10) {
    const ax = Math.abs(x.x), ay = Math.abs(x.y), az = Math.abs(x.z);
    y.set(ax <= ay && ax <= az ? 1 : 0, ay < ax && ay <= az ? 1 : 0, az < ax && az < ay ? 1 : 0);
    y.addScaledVector(x, -y.dot(x));
  }
  y.normalize();
  if (frame.valid && y.dot(frame.yAxis) < 0) y.negate();
  const z = frame.scratchZ.crossVectors(x, y).normalize();
  y.crossVectors(z, x).normalize();
  frame.position.copy(frame.scratchEarth);
  frame.xAxis.copy(x); frame.yAxis.copy(y); frame.zAxis.copy(z);
  frame.quaternion.setFromRotationMatrix(frame.scratchMatrix.makeBasis(x, y, z));
  frame.radius = earthRadius;
  frame.valid = true;
  return true;
}

/** Radius of the illustrative magnetopause; the tail remains open after x=18. */
export function magnetopauseRadius(x) {
  if (!Number.isFinite(x) || x <= profileX[0]) return 0;
  if (x >= profileX[profileX.length - 1]) return profileR[profileR.length - 1];
  let index = 0;
  while (x > profileX[index + 1]) index++;
  const h = profileX[index + 1] - profileX[index];
  const t = (x - profileX[index]) / h;
  if (index === 0) {
    // A square-root nose closes smoothly when revolved around the x axis.
    const b = (slopes[1] * h - profileR[1] / 2) / profileR[1];
    return profileR[1] * Math.sqrt(t) * (1 - b + b * t);
  }
  const t2 = t * t, t3 = t2 * t;
  const radius = (2 * t3 - 3 * t2 + 1) * profileR[index]
    + (t3 - 2 * t2 + t) * h * slopes[index]
    + (-2 * t3 + 3 * t2) * profileR[index + 1]
    + (t3 - t2) * h * slopes[index + 1];
  return clamp(radius, Math.min(profileR[index], profileR[index + 1]), Math.max(profileR[index], profileR[index + 1]));
}

export function magnetosphereTailFade(x) {
  return 1 - smooth(x, MAGNETOSPHERE_CONFIG.fadeStart, MAGNETOSPHERE_CONFIG.tail);
}

function flowRadius(x, baselineRadius) {
  // Looking ahead bends the incoming path before the nose. The current radius
  // keeps the downstream branch outside the boundary as it narrows again.
  const obstacle = Math.max(magnetopauseRadius(x), magnetopauseRadius(x + 1.5)) + MAGNETOSPHERE_CONFIG.pathGap;
  const difference = baselineRadius - obstacle;
  return (baselineRadius + obstacle + Math.sqrt(difference * difference + .0256)) / 2;
}

export function createMagnetospherePaths() {
  const paths = [];
  const point = {};
  for (let lane = 0; lane < MAGNETOSPHERE_CONFIG.laneCount; lane++) {
    const angle = lane * Math.PI / 4;
    const path = { id: `magnetosphere-lane-${lane}`, lane, cosine: Math.cos(angle), sine: Math.sin(angle),
      baselineRadius: 1.25 + (lane % 3) * .6,
      positions: new Float64Array(MAGNETOSPHERE_CONFIG.pathSamples * 3),
      lengths: new Float64Array(MAGNETOSPHERE_CONFIG.pathSamples), length: 0 };
    let lastX = 0, lastY = 0, lastZ = 0;
    for (let index = 0; index < MAGNETOSPHERE_CONFIG.pathSamples; index++) {
      const x = MAGNETOSPHERE_CONFIG.flowStart + (MAGNETOSPHERE_CONFIG.tail - MAGNETOSPHERE_CONFIG.flowStart)
        * index / (MAGNETOSPHERE_CONFIG.pathSamples - 1);
      const radius = flowRadius(x, path.baselineRadius);
      point.x = x; point.y = radius * path.cosine; point.z = radius * path.sine;
      if (index) path.length += Math.hypot(x - lastX, point.y - lastY, point.z - lastZ);
      path.positions.set([x, point.y, point.z], index * 3);
      path.lengths[index] = path.length;
      lastX = x; lastY = point.y; lastZ = point.z;
    }
    paths.push(path);
  }
  return paths;
}

/** Equal-distance sampling on a fixed path, with an exact radial boundary guard. */
export function sampleMagnetospherePath(out, path, progress) {
  const distance = clamp(Number.isFinite(progress) ? progress : 0, 0, 1) * path.length;
  let low = 0, high = path.lengths.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (path.lengths[middle] > distance) high = middle;
    else low = middle;
  }
  const span = path.lengths[high] - path.lengths[low];
  const part = span > 0 ? (distance - path.lengths[low]) / span : 0;
  out.x = path.positions[low * 3] + (path.positions[high * 3] - path.positions[low * 3]) * part;
  const radius = flowRadius(out.x, path.baselineRadius);
  out.y = radius * path.cosine;
  out.z = radius * path.sine;
  return out;
}

export function createMagnetosphereParticles(paths, standard = false) {
  const particles = [];
  for (const path of paths) for (let slot = 0; slot < (standard ? 3 : 6); slot++) {
    particles.push({ id: `${path.id}-${slot}`, path, phase: slot / 6 + path.lane * .071,
      period: 10.5 + (path.lane % 3) * .6, history: .16 + ((path.lane + slot) % 4) * .025,
      palette: (path.lane + slot) % 4 === 0 ? 1 : 0, size: 1.3 + ((path.lane * 3 + slot) % 4) * .18 });
  }
  return particles;
}

export function sampleMagnetosphereParticle(out, descriptor, localTime, tail = {}) {
  const time = Number.isFinite(localTime) ? localTime : 0;
  const phase = fract(time / descriptor.period + descriptor.phase);
  sampleMagnetospherePath(out, descriptor.path, phase);
  const tailPhase = Math.max(0, phase - descriptor.history / descriptor.period);
  sampleMagnetospherePath(tail, descriptor.path, tailPhase);
  out.tailX = tail.x; out.tailY = tail.y; out.tailZ = tail.z;
  out.alpha = .65 * smooth(phase, 0, .08) * (1 - smooth(phase, .86, 1)) * magnetosphereTailFade(out.x);
  out.palette = descriptor.palette; out.size = descriptor.size;
  return out;
}
