import { dropTime, gravitationalAcceleration } from '../exploration/gravity.js';
import { MOON } from './landing-cards.js';

export { MOON };
export const STEP = 1 / 120;
const RAD = Math.PI / 180;
const clamp = (x, min, max) => Math.max(min, Math.min(x, max));
const RAMP_UP = .12, RAMP_DOWN = .08;
const RECOVERY_HEIGHT = 30;

export const gravity = (height = 0, card = MOON) =>
  gravitationalAcceleration(card.gm, card.radius, height);

// Mean Earth position (no libration). Project the primary onto east/north/up
// at the landing site, subtracting the observer's offset from the lunar centre.
export function siteSky(card = MOON) {
  const { latitude, longitude, radius, skyBody } = card;
  const lat = latitude * RAD, lon = longitude * RAD;
  const east = -skyBody.distance * Math.sin(lon);
  const north = -skyBody.distance * Math.sin(lat) * Math.cos(lon);
  const up = skyBody.distance * Math.cos(lat) * Math.cos(lon) - radius;
  const distance = Math.hypot(east, north, up);
  const diameter = 2 * Math.asin(skyBody.radius / distance) / RAD;
  const moonDiameter = 2 * Math.asin(radius / (skyBody.distance - skyBody.radius)) / RAD;
  const az = card.sunAzimuth * RAD, el = card.sunElevation * RAD;
  const cosSeparation = ((east * Math.sin(az) + north * Math.cos(az)) * Math.cos(el) + up * Math.sin(el)) / distance;
  const eyeHeight = 2;
  return {
    azimuth: (Math.atan2(east, north) / RAD + 360) % 360, elevation: Math.asin(up / distance) / RAD,
    distanceKm: distance / 1000, diameter, moonDiameter, ratio: diameter / moonDiameter,
    lit: (1 - cosSeparation) / 2, shadowRatio: 1 / Math.tan(el),
    horizon: Math.sqrt(eyeHeight * (2 * radius + eyeHeight)) / 1000,
    moonDrop: dropTime(card.gm, radius, eyeHeight),
    earthDrop: dropTime(skyBody.gm, skyBody.radius, eyeHeight),
  };
}

export const sky = Object.freeze(siteSky());

export function approach(u, card = MOON) {
  const t = clamp(u, 0, 1);
  // Quintic smootherstep gives zero velocity and acceleration at both handoffs.
  const left = clamp(1 - t ** 3 * (10 + t * (6 * t - 15)), 0, 1);
  const altitude = .0015 + (1.25 - .0015) * left ** 1.5;
  return {
    latitude: card.latitude - 40 * left, longitude: card.longitude, altitude,
    heightKm: altitude * card.radius / 1000, distanceKm: 40 * left * RAD * card.radius / 1000,
  };
}

export const fov = aspect => clamp(2 * Math.atan(Math.tan(30 * RAD) / aspect) / RAD, 50, 72);
export const recommended = height => clamp(1 + .12 * height, 1, 12);

export function speedBand({height, speed, card = MOON}) {
  const limit = Math.sqrt(card.soft ** 2 + 2 * (card.thrust - gravity(height, card)) * height);
  if (speed >= limit * .75 || (height < 12 && speed > 2.5)) return 'red';
  return speed <= recommended(height) + 1 ? 'green' : 'yellow';
}

// Downward speed is positive. Only the simulation clock advances during descent.
export function createDescent({auto = false, card = MOON} = {}) {
  return {
    card, height: card.startHeight, speed: card.startSpeed, power: 0, elapsed: 0,
    auto, usedAuto: auto, rescues: 0, safety: null, result: null,
    autoBurn: false, remainder: 0,
  };
}

function burnRequested(state, g, held) {
  const {height, speed, card} = state;
  const stoppingRoom = Math.max(0, height - .8 - .07 * speed);
  const critical = Math.max(2.85, Math.sqrt(2 * (card.thrust - g) * stoppingRoom));
  if (!state.safety && speed >= critical) {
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
    return held;
  }
  state.usedAuto = true;
  // A small deadband prevents chattering during the engine's ramp.
  const error = speed - recommended(height);
  if (Math.abs(error) > .12) state.autoBurn = error > 0;
  return state.autoBurn;
}

function tick(state, held) {
  const {card, height, speed} = state;
  const g = gravity(height, card);
  let burn = burnRequested(state, g, held);
  if (burn && speed <= 0) {
    // Bound the apex if we burn one more tick and then spool down completely.
    const ceiling = card.startHeight + 60;
    const nextPower = Math.min(1, state.power + STEP / RAMP_UP);
    const impulse = card.thrust * nextPower * (STEP + nextPower * RAMP_DOWN / 2);
    if (height + (impulse - speed) ** 2 / (2 * gravity(ceiling, card)) >= ceiling) burn = false;
  }
  state.power = clamp(state.power + (burn ? STEP / RAMP_UP : -STEP / RAMP_DOWN), 0, 1);
  state.speed += (g - state.power * card.thrust) * STEP;
  state.height = Math.max(0, height - state.speed * STEP);
  state.elapsed += STEP;
  if (state.height === 0) {
    state.result = state.speed <= card.soft ? 'soft' : 'rough';
    state.power = 0;
    state.safety = null;
  } else if (state.safety === 'brake' && state.speed <= 0) {
    state.safety = 'rise';
  } else if (state.safety === 'rise' && state.height >= RECOVERY_HEIGHT - .6) {
    state.safety = null;
  }
}

export function advance(state, dt, held = false) {
  if (state.result || !Number.isFinite(dt) || dt <= 0) return state;
  state.remainder += dt;
  while (state.remainder + 1e-12 >= STEP && !state.result) {
    state.remainder -= STEP;
    tick(state, held);
  }
  return state;
}
