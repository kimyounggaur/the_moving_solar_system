import { PLUTO_U } from './orbit-scale-data.js';
import { Matrix4, Quaternion, Vector3 } from 'three';

const TWO_PI = Math.PI * 2;
const radians = degrees => degrees * Math.PI / 180;

// Display-model distances use U and periods use the shared simOrbit clock.
// These compressed values do not represent an ephemeris or a gravity solver.
export const PLUTO_CONFIG = Object.freeze({
  plutoRadius: 0.023125,
  charonRadius: 0.01179375,
  separation: 0.38,
  massRatio: 0.1218,
  charonMassFraction: 0.1218 / 1.1218,
  semiMajorAxis: PLUTO_U,
  eccentricity: 0.2444,
  inclinationDeg: 17.16,
  argumentOfPeriapsisDeg: 90,
  initialMeanAnomaly: Math.PI / 2,
  heliocentricPeriod: 412.5,
  binaryInclinationDeg: 119.51,
  binaryPeriod: 60,
});

const X_AXIS = new Vector3(1, 0, 0);
const Y_AXIS = new Vector3(0, 1, 0);
const W = new Quaternion().setFromAxisAngle(X_AXIS, radians(PLUTO_CONFIG.inclinationDeg));
// Quaternion multiplication follows the design's column-vector O = W * Ry.
const ORBIT_ROTATION = W.clone().multiply(new Quaternion().setFromAxisAngle(Y_AXIS, radians(PLUTO_CONFIG.argumentOfPeriapsisDeg)));
const BINARY_ROTATION = W.clone().multiply(new Quaternion().setFromAxisAngle(X_AXIS, radians(PLUTO_CONFIG.binaryInclinationDeg)));
const NORMAL = Y_AXIS.clone().applyQuaternion(BINARY_ROTATION).normalize();
const ELLIPSE_MINOR = PLUTO_CONFIG.semiMajorAxis * Math.sqrt(1 - PLUTO_CONFIG.eccentricity ** 2);
const ORBIT_SPEED = TWO_PI / PLUTO_CONFIG.heliocentricPeriod;
const BINARY_SPEED = TWO_PI / PLUTO_CONFIG.binaryPeriod;

function wrap(angle) {
  return ((angle + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI;
}

function eccentricAnomaly(time) {
  // Reduce time first so very long runs do not construct enormous angles.
  const mean = wrap(PLUTO_CONFIG.initialMeanAnomaly + TWO_PI * ((time % PLUTO_CONFIG.heliocentricPeriod) / PLUTO_CONFIG.heliocentricPeriod));
  let eccentric = mean;
  for (let iteration = 0; iteration < 8; iteration++) {
    const correction = (eccentric - PLUTO_CONFIG.eccentricity * Math.sin(eccentric) - mean)
      / (1 - PLUTO_CONFIG.eccentricity * Math.cos(eccentric));
    eccentric -= correction;
    if (Math.abs(correction) <= 1e-12) break;
  }
  return eccentric;
}

function ellipsePoint(eccentric, target) {
  return target.set(
    PLUTO_CONFIG.semiMajorAxis * (Math.cos(eccentric) - PLUTO_CONFIG.eccentricity),
    0,
    -ELLIPSE_MINOR * Math.sin(eccentric),
  ).applyQuaternion(ORBIT_ROTATION);
}

// Uniform eccentric-anomaly samples for the static heliocentric orbit line.
export function plutoOrbitPoint(phase, target = new Vector3()) {
  return ellipsePoint(TWO_PI * (phase % 1), target);
}

// Barycenter-relative world-aligned paths. The system group adds B(t).
export function plutoBinaryOrbitPoint(bodyId, phase, target = new Vector3()) {
  const angle = TWO_PI * (phase % 1);
  const fraction = bodyId === 'pluto'
    ? -PLUTO_CONFIG.charonMassFraction : 1 - PLUTO_CONFIG.charonMassFraction;
  return target.set(Math.cos(angle), 0, -Math.sin(angle))
    .applyQuaternion(BINARY_ROTATION).multiplyScalar(PLUTO_CONFIG.separation * fraction);
}

function createBody(id, radius) {
  return { id, radius, center: new Vector3(), velocity: new Vector3(), baseVelocity: new Vector3(), quaternion: new Quaternion() };
}

export function createPlutoSystem() {
  // Every exported vector/object remains stable across samples and seeks.
  const state = {
    time: 0,
    orbitRate: 1,
    center: new Vector3(),
    velocity: new Vector3(),
    baseVelocity: new Vector3(),
    normal: NORMAL.clone(),
    pluto: createBody('pluto', PLUTO_CONFIG.plutoRadius),
    charon: createBody('charon', PLUTO_CONFIG.charonRadius),
  };
  const diagnostics = { rejectedSamples: 0, lastError: null };
  const relative = new Vector3(), relativeVelocity = new Vector3();
  const forward = new Vector3(), right = new Vector3(), up = new Vector3();
  const basis = new Matrix4();

  function faceCompanion(body, direction) {
    forward.copy(relative).multiplyScalar(direction).normalize();
    right.crossVectors(NORMAL, forward).normalize();
    up.crossVectors(forward, right).normalize();
    basis.makeBasis(right, up, forward);
    body.quaternion.setFromRotationMatrix(basis).normalize();
  }

  function sample(time, orbitRate = 1) {
    if (!Number.isFinite(time) || !Number.isFinite(orbitRate)) {
      diagnostics.rejectedSamples++;
      diagnostics.lastError = 'sample requires finite time and orbitRate';
      return state;
    }
    const eccentric = eccentricAnomaly(time);
    const cosine = Math.cos(eccentric), sine = Math.sin(eccentric);
    const eccentricSpeed = ORBIT_SPEED / (1 - PLUTO_CONFIG.eccentricity * cosine);
    const angle = TWO_PI * ((time % PLUTO_CONFIG.binaryPeriod) / PLUTO_CONFIG.binaryPeriod);
    const fraction = PLUTO_CONFIG.charonMassFraction;

    ellipsePoint(eccentric, state.center);
    state.baseVelocity.set(-PLUTO_CONFIG.semiMajorAxis * sine * eccentricSpeed, 0,
      -ELLIPSE_MINOR * cosine * eccentricSpeed).applyQuaternion(ORBIT_ROTATION);
    relative.set(Math.cos(angle), 0, -Math.sin(angle)).applyQuaternion(BINARY_ROTATION)
      .multiplyScalar(PLUTO_CONFIG.separation);
    relativeVelocity.set(-Math.sin(angle), 0, -Math.cos(angle)).applyQuaternion(BINARY_ROTATION)
      .multiplyScalar(PLUTO_CONFIG.separation * BINARY_SPEED);

    state.pluto.center.copy(state.center).addScaledVector(relative, -fraction);
    state.charon.center.copy(state.center).addScaledVector(relative, 1 - fraction);
    state.pluto.baseVelocity.copy(state.baseVelocity).addScaledVector(relativeVelocity, -fraction);
    state.charon.baseVelocity.copy(state.baseVelocity).addScaledVector(relativeVelocity, 1 - fraction);
    state.velocity.copy(state.baseVelocity).multiplyScalar(orbitRate);
    state.pluto.velocity.copy(state.pluto.baseVelocity).multiplyScalar(orbitRate);
    state.charon.velocity.copy(state.charon.baseVelocity).multiplyScalar(orbitRate);
    faceCompanion(state.pluto, 1);
    faceCompanion(state.charon, -1);
    state.time = time;
    state.orbitRate = orbitRate;
    return state;
  }

  sample(0);
  return { state, diagnostics, sample };
}
