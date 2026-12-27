import { dropTime, gravitationalAcceleration } from '../exploration/gravity.js';
import { MOON, EARTH, MASS_KG, CHUTE_M2, HULL_M2 } from './landing-cards.js';

export { MOON, LANDING_CARDS } from './landing-cards.js';
export const STEP = 1 / 120;
const RAD = Math.PI / 180;
const clamp = (x, min, max) => Math.max(min, Math.min(x, max));
const RAMP_UP = .12, RAMP_DOWN = .08;
const RECOVERY_HEIGHT = 30;

export const gravity = (height = 0, card = MOON) =>
  gravitationalAcceleration(card.gm, card.radius, height);

// Mean Earth position without lunar libration. Other worlds use the
// educational viewing directions and apparent sizes supplied on their cards.
export function siteSky(card = MOON) {
  const { latitude, longitude, radius, skyBody } = card;
  const az = card.sunAzimuth * RAD, el = card.sunElevation * RAD;
  let azimuth = skyBody?.azimuth ?? 0, elevation = skyBody?.elevation ?? 0;
  let distance = skyBody?.distance ?? 0, diameter = skyBody?.diameter ?? 0;
  if (card.id === 'moon') {
    const lat = latitude * RAD, lon = longitude * RAD;
    const east = -skyBody.distance * Math.sin(lon);
    const north = -skyBody.distance * Math.sin(lat) * Math.cos(lon);
    const up = skyBody.distance * Math.cos(lat) * Math.cos(lon) - radius;
    distance = Math.hypot(east, north, up);
    diameter = 2 * Math.asin(skyBody.radius / distance) / RAD;
    azimuth = (Math.atan2(east, north) / RAD + 360) % 360;
    elevation = Math.asin(up / distance) / RAD;
  }
  const moonDiameter = 2 * Math.asin(MOON.radius / (EARTH.distance - EARTH.radius)) / RAD;
  const cosSeparation = Math.cos((azimuth * RAD) - az) * Math.cos(elevation * RAD) * Math.cos(el)
    + Math.sin(elevation * RAD) * Math.sin(el);
  const eyeHeight = 2;
  const localDrop = dropTime(card.gm, radius, eyeHeight);
  return {
    name: skyBody?.name ?? '', visible: !!skyBody, azimuth, elevation,
    distanceKm: distance / 1000, diameter, moonDiameter, ratio: diameter / moonDiameter,
    lit: skyBody?.id === 'sun' ? 1 : skyBody ? (1 - cosSeparation) / 2 : 0,
    shadowRatio: 1 / Math.tan(el), horizon: Math.sqrt(eyeHeight * (2 * radius + eyeHeight)) / 1000,
    dropTime: localDrop, moonDrop: localDrop, earthDrop: dropTime(EARTH.gm, EARTH.radius, eyeHeight),
    escapeSpeed: Math.sqrt(2 * card.gm / radius),
  };
}

export const sky = Object.freeze(siteSky());

export function approach(u, card = MOON) {
  const t = clamp(u, 0, 1);
  // Quintic smootherstep gives zero velocity and acceleration at both handoffs.
  const left = clamp(1 - t ** 3 * (10 + t * (6 * t - 15)), 0, 1);
  const altitude = .0015 + (1.25 - .0015) * left ** 1.5;
  return {
    latitude: card.latitude + (card.latitude < -50 ? 40 : -40) * left, longitude: card.longitude, altitude,
    heightKm: altitude * card.radius / 1000, distanceKm: 40 * left * RAD * card.radius / 1000,
  };
}

export const fov = aspect => clamp(2 * Math.atan(Math.tan(30 * RAD) / aspect) / RAD, 50, 72);

export function recommended(height, card = MOON) {
  if (card.mode === 'dock') return Math.min(1, .2 + .056 * height);
  if (card.atmosphere) {
    if (height > card.startHeight) return card.chuteSpeed;
    if (!card.thrust) return card.parachuteSpeed;
    if (card.id === 'earth') return Math.min(card.parachuteSpeed, 1.15 + .38 * height);
    return Math.min(card.parachuteSpeed, 1 + .12 * height);
  }
  return clamp(1 + .12 * height, 1, 12);
}

export function dangerSpeed({height, card = MOON, stage}) {
  if (stage === 'chute') return card.chuteSpeed;
  if (!card.thrust) return Math.max(card.rough, card.parachuteSpeed * 1.2);
  const decel = card.thrust - gravity(height, card);
  if (card.mode === 'dock') return Math.sqrt(card.rough ** 2 + 2 * decel * height);
  if (card.atmosphere) {
    // Solve v dv/dh = (thrust - g) + k v² backwards from the contact limit.
    const k = card.atmosphere.densityKgM3 * CHUTE_M2 / (2 * MASS_KG);
    const limit = Math.sqrt(card.rough ** 2 + (card.rough ** 2 + decel / k) * Math.expm1(2 * k * height));
    return Math.min(card.parachuteSpeed * 1.2, .75 * limit);
  }
  return Math.min(height < 12 ? 2.5 : Infinity, .75 * Math.sqrt(card.soft ** 2 + 2 * decel * height));
}

export function speedBand(state) {
  const {height, speed, card = MOON, stage} = state;
  if (stage === 'chute') return canDeploy(state) ? 'green' : 'red';
  if (speed >= dangerSpeed(state)) return 'red';
  return speed <= recommended(height, card) + (card.mode === 'dock' ? .1 : 1) ? 'green' : 'yellow';
}

// Downward (or inward, when docking) speed is positive. Only the simulation
// clock advances during descent. Gas probes measure height above the 1 bar level.
export function createDescent({auto = false, card = MOON} = {}) {
  return {
    card, height: card.entryHeight ?? card.startHeight, speed: card.entrySpeed ?? card.startSpeed,
    stage: card.atmosphere ? 'chute' : card.mode === 'dock' ? 'dock' : 'burn',
    parachute: false, locked: false, bounceTime: 0, power: 0, elapsed: 0,
    dockCommand: 0, impactMps: null, motionSeq: 0, motionEvent: null,
    auto, usedAuto: auto, rescues: 0, safety: null, result: null,
    autoBurn: false, remainder: 0,
  };
}

export function canDeploy(state) {
  return state.stage === 'chute' && state.speed <= state.card.chuteSpeed;
}

// Rendering may hold an event at the exact fixed step where it occurs. The
// calculation itself is unchanged and the unused step time stays in remainder.
function motionEvent(state, kind, fromHeight, fromSpeed) {
  state.motionEvent = Object.freeze({
    seq: ++state.motionSeq, kind, fromHeight, fromSpeed,
    toHeight: state.height, toSpeed: state.speed,
  });
}

export function sampleMotion(event, seconds) {
  const duration = event.kind === 'chute' ? 1.2 : .4;
  const t = clamp(seconds / duration, 0, 1);
  const ease = t * t * (3 - 2 * t);
  return {
    duration, done: t >= 1,
    visualHeight: t === 1 ? event.toHeight : event.fromHeight + (event.toHeight - event.fromHeight) * ease,
    canopy01: event.kind === 'chute' ? clamp((seconds - .18) / .77, 0, 1) : 0,
  };
}

export function deployParachute(state) {
  if (!canDeploy(state)) return false;
  // As in the lesson, skip the long, uncontrolled canopy inflation and
  // settling interval. Resume at the stated final height and terminal speed.
  const fromHeight = state.height, fromSpeed = state.speed;
  state.parachute = true;
  state.stage = state.card.thrust ? 'burn' : 'coast';
  state.height = state.card.startHeight;
  state.speed = state.card.parachuteSpeed;
  motionEvent(state, 'chute', fromHeight, fromSpeed);
  return true;
}

function burnRequested(state, g, held) {
  const {height, speed, card} = state;
  const stoppingRoom = Math.max(0, height - .8 - .07 * speed);
  const critical = Math.max(2.85, Math.sqrt(2 * (card.thrust - g) * stoppingRoom));
  if (!state.safety && speed >= critical && !card.atmosphere) {
    state.safety = 'brake';
    state.rescues++;
  }
  if (state.safety === 'brake') return true;
  if (state.safety === 'rise') {
    // Coast to 30 m, limiting upward speed for a gentle handover.
    return -speed < Math.min(6, Math.sqrt(2 * g * Math.max(0, RECOVERY_HEIGHT - height)));
  }
  if (!state.auto) {
    state.autoBurn = false;
    if (card.atmosphere && speed > card.soft && speed >= dangerSpeed(state)) {
      state.safety = 'brake';
      state.rescues++;
      return true;
    }
    return held;
  }
  // A small deadband prevents chattering during the engine's ramp.
  const error = speed - recommended(height, card);
  if (Math.abs(error) > .12) state.autoBurn = error > 0;
  return state.autoBurn;
}

function dockTick(state, brake, approachHeld, g) {
  const {card} = state;
  if (state.safety === 'bounce') {
    state.dockCommand = 0;
    state.height -= state.speed * STEP;
    state.bounceTime += STEP;
    if (state.bounceTime >= 1.5) {
      const fromHeight = state.height, fromSpeed = state.speed;
      state.height = card.startHeight;
      state.speed = card.startSpeed;
      state.safety = null;
      state.bounceTime = 0;
      motionEvent(state, 'bounce-reset', fromHeight, fromSpeed);
    }
    return;
  }
  const error = state.speed - recommended(state.height, card);
  const direction = state.auto ? (Math.abs(error) > .002 ? -Math.sign(error) : 0)
    : Number(approachHeld) - Number(brake);
  state.dockCommand = direction;
  state.power = Math.abs(direction);
  state.speed += (g + direction * card.thrust) * STEP;
  state.height = Math.max(0, state.height - state.speed * STEP);
  if (state.height >= card.startHeight && state.speed < 0) {
    state.height = card.startHeight;
    state.speed = 0;
  }
  if (state.height > 0) return;
  state.power = 0;
  state.dockCommand = 0;
  state.impactMps = state.speed;
  if (state.speed > card.rough) {
    state.speed = -.45 * state.speed;
    state.safety = 'bounce';
    state.rescues++;
    return;
  }
  state.locked = true;
  state.result = state.speed <= card.soft ? 'soft' : 'rough';
}

function tick(state, held, approachHeld) {
  const {card, height, speed} = state;
  const g = gravity(height, card);
  state.elapsed += STEP;
  if (state.auto) state.usedAuto = true;
  if (state.stage === 'dock') return dockTick(state, held, approachHeld, g);
  if (state.stage === 'chute') {
    const k = card.atmosphere.densityKgM3 * HULL_M2 / (2 * MASS_KG);
    state.speed += (g - k * speed * Math.abs(speed)) * STEP;
    state.height -= state.speed * STEP;
    if (state.auto || state.height <= card.startHeight + 2 * card.terminalSpeed) {
      if (deployParachute(state) && !state.auto) state.rescues++;
    }
    return;
  }
  let burn = card.thrust > 0 && burnRequested(state, g, held);
  if (burn && speed <= 0) {
    // Bound the apex if we burn one more tick and then spool down completely.
    const ceiling = card.startHeight + 60;
    const nextPower = Math.min(1, state.power + STEP / RAMP_UP);
    const impulse = card.thrust * nextPower * (STEP + nextPower * RAMP_DOWN / 2);
    if (height + (impulse - speed) ** 2 / (2 * gravity(ceiling, card)) >= ceiling) burn = false;
  }
  state.power = clamp(state.power + (burn ? STEP / RAMP_UP : -STEP / RAMP_DOWN), 0, 1);
  const drag = state.parachute ? card.atmosphere.densityKgM3 * CHUTE_M2 * speed * Math.abs(speed) / (2 * MASS_KG) : 0;
  state.speed += (g - state.power * card.thrust - drag) * STEP;
  state.height = Math.max(0, height - state.speed * STEP);
  if (state.height === 0) {
    if (card.mode !== 'probe') state.impactMps = state.speed;
    state.result = card.mode === 'probe' ? 'released' : state.speed <= card.soft ? 'soft' : 'rough';
    state.power = 0;
    state.safety = null;
  } else if (state.safety === 'brake' && state.speed <= 0) {
    state.safety = 'rise';
  } else if (state.safety === 'rise' && state.height >= RECOVERY_HEIGHT - .6) {
    state.safety = null;
  }
}

export function advance(state, dt, input = false, { stopOnEvent = false } = {}) {
  if (state.result || !Number.isFinite(dt) || dt <= 0) return state;
  const held = input === true || !!input?.burn;
  const approachHeld = !!input?.approach;
  const elapsed = state.remainder + dt;
  const steps = Math.floor((elapsed + 1e-12) / STEP);
  state.remainder = elapsed - steps * STEP;
  for (let i = 0; i < steps && !state.result; i++) {
    const seq = state.motionSeq;
    tick(state, held, approachHeld);
    if (stopOnEvent && seq !== state.motionSeq) {
      state.remainder += (steps - i - 1) * STEP;
      break;
    }
  }
  return state;
}
