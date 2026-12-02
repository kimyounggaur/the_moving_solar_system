import { MathUtils, Vector3 } from 'three';
import { COMET_CONFIG, createCometSample, sampleCometAt } from './comet-system.js';

export const COMET_DUST_CONFIG = Object.freeze({
  betas: Object.freeze([.15, .45, .8]),
  maxAge: COMET_CONFIG.period * .025,
  steps: 20,
  desktopAgeCount: 24,
  mobileAgeCount: 16,
  ejectionSpeed: .003,
});

const MEAN_SPEED = 2 * Math.PI / COMET_CONFIG.period;
const MU = MEAN_SPEED ** 2 * COMET_CONFIG.semiMajorAxis ** 3;
const MAX_AGE_COUNT = COMET_DUST_CONFIG.desktopAgeCount;
const MAX_COUNT = MAX_AGE_COUNT * COMET_DUST_CONFIG.betas.length;
const EJECTION_OPTIONS = COMET_DUST_CONFIG.betas.map((_beta, seed) => Object.freeze({ seed }));

function seedValue(seed, channel) {
  const value = Math.sin((seed + 1) * 12.9898 + channel * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function gravity(position, beta, output) {
  const radiusSq = position.lengthSq();
  if (radiusSq < 1e-12) return output.set(0, 0, 0);
  return output.copy(position).multiplyScalar(-MU * (1 - beta) / (radiusSq * Math.sqrt(radiusSq)));
}

export function createCometDustSample() {
  return {
    time: 0,
    activity: 0,
    count: 0,
    ageCount: MAX_AGE_COUNT,
    layerCount: COMET_DUST_CONFIG.betas.length,
    maxDistance: 0,
    positions: new Float32Array(MAX_COUNT * 3),
    alphas: new Float32Array(MAX_COUNT),
    ages: new Float32Array(MAX_COUNT),
    betas: new Float32Array(MAX_COUNT),
    sampleIds: new Uint16Array(MAX_COUNT),
  };
}

export function createCometDustModel({ system } = {}) {
  const sampleAt = system?.sampleAt ?? sampleCometAt;
  const release = createCometSample();
  const current = createCometSample();
  const position = new Vector3();
  const velocity = new Vector3();
  const acceleration = new Vector3();
  const nextAcceleration = new Vector3();
  const nextPosition = new Vector3();
  const point = new Vector3();
  const output = createCometDustSample();

  function samplePoint(time, age, beta, target = new Vector3(), options = {}) {
    if (!Number.isFinite(time) || !Number.isFinite(age) || age < 0
      || !Number.isFinite(beta) || beta < 0 || beta > 1) {
      throw new RangeError('Dust sampling needs finite time, nonnegative age and beta in [0, 1]');
    }
    const steps = options.steps ?? COMET_DUST_CONFIG.steps;
    const ejectionSpeed = options.ejectionSpeed ?? COMET_DUST_CONFIG.ejectionSpeed;
    const seed = options.seed ?? 0;
    if (!Number.isInteger(steps) || steps < 1 || steps > 512
      || !Number.isFinite(ejectionSpeed) || ejectionSpeed < 0 || !Number.isFinite(seed)) {
      throw new RangeError('Dust steps, ejection speed and seed must be valid');
    }
    sampleAt(time - age, release);
    position.copy(release.center);
    if (age === 0) return target.copy(position);
    velocity.copy(release.baseVelocity)
      .addScaledVector(release.out, ejectionSpeed * (.8 + .4 * seedValue(seed, 0)))
      .addScaledVector(release.normal, ejectionSpeed * (seedValue(seed, 1) - .5) * .4);
    const interval = age / steps;
    gravity(position, beta, acceleration);
    for (let step = 0; step < steps; step++) {
      nextPosition.copy(position).addScaledVector(velocity, interval)
        .addScaledVector(acceleration, .5 * interval * interval);
      gravity(nextPosition, beta, nextAcceleration);
      velocity.addScaledVector(acceleration, .5 * interval)
        .addScaledVector(nextAcceleration, .5 * interval);
      position.copy(nextPosition);
      acceleration.copy(nextAcceleration);
    }
    return target.copy(position);
  }

  function sample(time, { mobile = false } = {}, target = output) {
    if (!Number.isFinite(time)) throw new RangeError('Dust time must be finite');
    sampleAt(time, current);
    const ageCount = mobile ? COMET_DUST_CONFIG.mobileAgeCount : MAX_AGE_COUNT;
    const fade = 1 - MathUtils.smoothstep(current.distance, 3 * COMET_CONFIG.perihelion,
      3.5 * COMET_CONFIG.perihelion);
    let index = 0;
    let maxDistance = 0;
    for (let layer = 0; layer < COMET_DUST_CONFIG.betas.length; layer++) {
      const beta = COMET_DUST_CONFIG.betas[layer];
      for (let sampleIndex = 0; sampleIndex < ageCount; sampleIndex++) {
        const ageIndex = Math.round(sampleIndex * (MAX_AGE_COUNT - 1) / (ageCount - 1));
        const fraction = ageIndex / (MAX_AGE_COUNT - 1);
        const age = fraction * COMET_DUST_CONFIG.maxAge;
        const id = layer * MAX_AGE_COUNT + ageIndex;
        samplePoint(time, age, beta, point, EJECTION_OPTIONS[layer]);
        sampleAt(time - age, release);
        const ageFade = MathUtils.smoothstep(fraction, 0, .04)
          * (1 - MathUtils.smoothstep(fraction, .8, 1));
        const density = .75 + .25 * seedValue(id, 2);
        target.positions[index * 3] = point.x;
        target.positions[index * 3 + 1] = point.y;
        target.positions[index * 3 + 2] = point.z;
        target.alphas[index] = release.activity * fade * ageFade * density;
        target.ages[index] = age;
        target.betas[index] = beta;
        target.sampleIds[index] = id;
        maxDistance = Math.max(maxDistance, point.distanceTo(current.center));
        index++;
      }
    }
    target.time = time;
    target.activity = current.activity;
    target.count = index;
    target.ageCount = ageCount;
    target.layerCount = COMET_DUST_CONFIG.betas.length;
    target.maxDistance = maxDistance;
    return target;
  }

  return { samplePoint, sample, createSample: createCometDustSample };
}

const sharedModel = createCometDustModel();
export function sampleDustPoint(time, age, beta, target = new Vector3(), options) {
  return sharedModel.samplePoint(time, age, beta, target, options);
}
