import { MathUtils, Quaternion, Vector3 } from 'three';

const TWO_PI = Math.PI * 2;

// Distances and periods belong to the app's compressed educational scene.
export const COMET_CONFIG = Object.freeze({
  radius: .0225,
  semiMajorAxis: 12.6,
  eccentricity: .8,
  period: 180,
  spinPeriod: 14,
  inclinationDeg: 42,
  argumentOfPeriapsisDeg: 90,
  initialMeanAnomaly: -Math.PI,
  perihelion: 2.52,
  aphelion: 22.68,
});

const { semiMajorAxis: A, eccentricity: E, period: PERIOD } = COMET_CONFIG;
const MEAN_SPEED = TWO_PI / PERIOD;
const MINOR_AXIS = A * Math.sqrt(1 - E * E);
const X_AXIS = new Vector3(1, 0, 0);
const Y_AXIS = new Vector3(0, 1, 0);
const ORBIT_ROTATION = new Quaternion().setFromAxisAngle(X_AXIS,
  MathUtils.degToRad(COMET_CONFIG.inclinationDeg))
  .multiply(new Quaternion().setFromAxisAngle(Y_AXIS,
    MathUtils.degToRad(COMET_CONFIG.argumentOfPeriapsisDeg)));
const ORBIT_NORMAL = Y_AXIS.clone().applyQuaternion(ORBIT_ROTATION).normalize();

function finiteTime(time) {
  if (!Number.isFinite(time)) throw new RangeError('Comet time must be finite');
}

function wrapAngle(angle) {
  return ((angle + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI;
}

function orbitTime(time) {
  // Reducing time before constructing an angle also handles negative history.
  return ((time % PERIOD) + PERIOD) % PERIOD;
}

export function cometActivity(distance) {
  if (!Number.isFinite(distance) || distance < 0) throw new RangeError('Comet distance must be finite and nonnegative');
  return 1 - MathUtils.smoothstep(distance, 1.1 * COMET_CONFIG.perihelion,
    3.2 * COMET_CONFIG.perihelion);
}

export function cometEccentricAnomaly(time) {
  finiteTime(time);
  const mean = wrapAngle(COMET_CONFIG.initialMeanAnomaly + MEAN_SPEED * orbitTime(time));
  if (Math.abs(mean) < 1e-14) return 0;
  let eccentric = Math.abs(mean) < .4 ? mean / (1 - E) : Math.sign(mean) * Math.PI;
  for (let iteration = 0; iteration < 12; iteration++) {
    const residual = eccentric - E * Math.sin(eccentric) - mean;
    if (Math.abs(residual) <= 1e-13) return eccentric;
    const derivative = 1 - E * Math.cos(eccentric);
    const next = eccentric - residual / derivative;
    if (!Number.isFinite(next) || next < -Math.PI || next > Math.PI) break;
    eccentric = next;
  }
  // Kepler's equation is strictly monotone for a bound orbit with e < 1.
  let low = -Math.PI;
  let high = Math.PI;
  for (let iteration = 0; iteration < 48; iteration++) {
    eccentric = (low + high) / 2;
    const residual = eccentric - E * Math.sin(eccentric) - mean;
    if (Math.abs(residual) <= 1e-13) break;
    if (residual > 0) high = eccentric;
    else low = eccentric;
  }
  return eccentric;
}

export function createCometSample() {
  return {
    time: 0,
    orbitTime: 0,
    orbitRate: 1,
    radius: COMET_CONFIG.radius,
    center: new Vector3(),
    baseVelocity: new Vector3(),
    velocity: new Vector3(),
    out: new Vector3(),
    heading: new Vector3(),
    normal: ORBIT_NORMAL.clone(),
    distance: 0,
    distanceToSun: 0,
    activity: 0,
    directionAngleDeg: 90,
    meanAnomaly: 0,
    eccentricAnomaly: 0,
    trueAnomaly: 0,
    residual: 0,
  };
}

export function sampleCometAt(time, output = createCometSample(), orbitRate = 1) {
  finiteTime(time);
  if (!Number.isFinite(orbitRate)) throw new RangeError('Comet orbit rate must be finite');
  const eccentric = cometEccentricAnomaly(time);
  const cosine = Math.cos(eccentric);
  const sine = Math.sin(eccentric);
  const speed = MEAN_SPEED / (1 - E * cosine);
  output.center.set(A * (cosine - E), 0, -MINOR_AXIS * sine).applyQuaternion(ORBIT_ROTATION);
  output.baseVelocity.set(-A * sine * speed, 0, -MINOR_AXIS * cosine * speed).applyQuaternion(ORBIT_ROTATION);
  output.velocity.copy(output.baseVelocity).multiplyScalar(orbitRate);
  output.out.copy(output.center).normalize();
  output.heading.copy(output.baseVelocity).normalize();
  output.normal.copy(ORBIT_NORMAL);
  output.time = time;
  output.orbitTime = orbitTime(time);
  output.orbitRate = orbitRate;
  output.distance = output.center.length();
  output.distanceToSun = output.distance;
  output.activity = cometActivity(output.distance);
  output.directionAngleDeg = MathUtils.radToDeg(Math.acos(MathUtils.clamp(output.heading.dot(output.out), -1, 1)));
  output.meanAnomaly = wrapAngle(COMET_CONFIG.initialMeanAnomaly + MEAN_SPEED * output.orbitTime);
  output.eccentricAnomaly = eccentric;
  output.trueAnomaly = Math.atan2(Math.sqrt(1 - E * E) * sine, cosine - E);
  output.residual = eccentric - E * sine - output.meanAnomaly;
  return output;
}

export function cometTimeForTrueAnomaly(angle) {
  if (!Number.isFinite(angle)) throw new RangeError('True anomaly must be finite');
  const eccentric = Math.atan2(Math.sqrt(1 - E * E) * Math.sin(angle), E + Math.cos(angle));
  const mean = eccentric - E * Math.sin(eccentric);
  // The two signed apoapsis endpoints remain 0 and T for the observation slider.
  return PERIOD / 2 + mean / MEAN_SPEED;
}

export function cometOrbitPoint(phase, target = new Vector3()) {
  if (!Number.isFinite(phase)) throw new RangeError('Comet orbit phase must be finite');
  const eccentric = TWO_PI * (phase % 1);
  return target.set(A * (Math.cos(eccentric) - E), 0, -MINOR_AXIS * Math.sin(eccentric))
    .applyQuaternion(ORBIT_ROTATION);
}

export function createCometSystem() {
  const state = createCometSample();
  const diagnostics = { rejectedSamples: 0, lastError: null };
  function sample(time, orbitRate = 1) {
    if (!Number.isFinite(time) || !Number.isFinite(orbitRate)) {
      diagnostics.rejectedSamples++;
      diagnostics.lastError = 'Comet sample requires finite time and orbit rate';
      return state;
    }
    diagnostics.lastError = null;
    return sampleCometAt(time, state, orbitRate);
  }
  sample(0);
  return {
    state, diagnostics, sample,
    sampleAt: sampleCometAt,
    createSample: createCometSample,
    timeForTrueAnomaly: cometTimeForTrueAnomaly,
    orbitPoint: cometOrbitPoint,
  };
}
