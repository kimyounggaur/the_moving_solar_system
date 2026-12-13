// Seconds from the first transit frame. No integration of frame deltas: a
// dropped frame must not shift gates, camera motion or the arrival cue.
import { uToAU } from './kuiper-data.js';

export const WARP_TIMES = Object.freeze({
  align: 0.9, launch: 1.1, tunnel: 1.5, brake: 3.4, arrival: 4,
  freeLaunch: 0.6, freeArrival: 1.5,
});
export const GATE_HZ = Object.freeze([392, 440, 493.9, 587.3, 659.3]);
const ORBITS = [
  [0, 0], [3, 0.39], [4, 0.72], [5.25, 1],
  [6.75, 1.52, '화성'], [9.75, 5.2, '목성'], [13, 9.58, '토성'],
  [16.25, 19.2, '천왕성'], [19, 30.1, '해왕성'],
];

export function warpAU(radiusU) {
  if (radiusU <= 0) return 0;
  for (let i = 1; i < ORBITS.length; i++) {
    const [r, au] = ORBITS[i];
    if (radiusU < r) {
      const [prevR, prevAU] = ORBITS[i - 1];
      return prevAU + (au - prevAU) * (radiusU - prevR) / (r - prevR);
    }
  }
  return uToAU(radiusU);
}

export function warpGates(startAU) {
  const selected = ORBITS.filter(([, au, name]) => name && au >= startAU * 1.15 && au <= 34);
  return selected.map(([, au, name], index) => ({
    name, au, time: (1620 + 1800 * (index + 0.5) / selected.length) / 1000,
    hz: GATE_HZ[GATE_HZ.length - selected.length + index],
  }));
}

const fraction = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const smooth = u => u * u * (3 - 2 * u);
const ease = (t, a, b) => smooth(fraction(t, a, b));
const pulse = (t, a, peak, b) => ease(t, a, peak) * (1 - ease(t, peak, b));

// Cubic Hermite keys: [seconds, value, signed velocity per second].
// Using explicit tangents at joins keeps turns continuous without overshoot.
function curve(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [b, y, vy = 0] = keys[i];
    if (t >= b) continue;
    const [a, x, vx = 0] = keys[i - 1];
    const u = (t - a) / (b - a);
    return x + (y - x) * smooth(u) + (b - a) * u * (1 - u) * ((1 - u) * vx - u * vy);
  }
  return keys.at(-1)[1];
}

const FOV = [[0, 1], [1.1, 0.9], [1.2, 1.34, 2.86], [1.5, 1.72], [3.4, 1.52, -0.31], [4, 0.92], [5.6, 1]];
// Camera tracks share the same units for both rear views: degrees,
// multiples of normal height and multiples of normal trailing distance.
const WIDE = {
  angle: [[0, 0], [1.1, -24], [1.5, -19, 15], [3.4, 28, 71.5], [4, 110, 110], [4.5, 152], [6, 146, -12], [7.4, 0]],
  height: [[0, 1], [1.1, 0.67], [1.5, 0.72, 0.19], [3.4, 1.28], [4, 0.47], [6, 0.47], [7.4, 1]],
  distance: [[0, 1], [1.1, 0.76], [1.5, 0.88], [3.4, 0.6], [4, 1.18], [6, 1.18], [7.4, 1]],
};
const TALL = {
  angle: [[0, 0], [1.1, 7], [3.1, -4.3, -16.5], [3.4, -10, -24], [4, -95, -136], [4.6, -174, -56], [6.6, -222, -43.8], [8, -360]],
  height: [[0, 1], [1.1, 1.1, 0.11], [3.4, 1.45], [4, 1.05], [6.6, 1.05], [8, 1]],
  distance: [[0, 1], [1.1, 0.94, -0.06], [3.4, 0.78], [4, 1.3], [6.6, 1.3], [8, 1]],
};
const SIMPLE_ANGLE = [[3.4, 0], [3.46, 5.91, 197], [3.96, 103.91, 197],
  [4, 110, 110], [4.5, 152], [5, 146, -12], [6.2, 0]];
const SIMPLE_TALL_ANGLE = [[3.4, 0], [3.55, -15, -190], [4, -95, -138],
  [4.6, -174, -56], [5.4, -210, -45], [6.6, -360]];

// The slope here is the instantaneous speed in hull lengths per second.
// 18 during ignition, then 242 at launch, 1805 in the tunnel and 290 braking.
const TRAVEL = [[0, 0], [1.1, 18], [1.5, 260, 950], [3.4, 2065, 950], [4, 2355]];
const TAIL = [[1.1, 0.3], [1.5, 48], [3.4, 48], [4, 0.9]];
const MAIN = [[0, 0], [1, 0.8], [1.1, 0.8], [1.5, 1.25], [3.4, 1.25], [4, 0.25, -0.75], [4.5, 0]];
const GLOW = [[0, 0], [1.1, 0.1], [1.5, 0.6], [2.1, 0.42], [3.4, 0.42], [4, 0]];
const STREAKS = [[0.9, 0], [1.1, 0.12], [1.5, 1], [2.1, 0.85], [3.4, 0.85], [4, 0]];

function readAU(t, startAU, gates) {
  let time = WARP_TIMES.launch, au = startAU;
  for (const gate of gates) {
    if (t < gate.time) return au + (gate.au - au) * ease(t, time, gate.time);
    time = gate.time;
    au = gate.au;
  }
  return t >= 3.75 ? 35 : au + (35 - au) * ease(t, time, 3.75);
}

function cameraTrack(t, view, portrait, simple, replay) {
  const cockpit = view === 1;
  const track = portrait ? TALL : WIDE;
  if (view === 4) return { angle: 0, yaw: 0, height: 1, distance: 1, end: 2.1 };
  if (replay) {
    const end = portrait ? 5.2 : 4.6;
    const amount = ease(t, 0, 1.2) * (1 - ease(t, end - 1.4, end));
    return {
      end, angle: cockpit || amount === 0 ? 0 : (portrait ? -174 : 152) * amount,
      yaw: cockpit ? 180 * amount : 0,
      height: 1 + (portrait ? 0.05 : -0.53) * amount,
      distance: 1 + (portrait ? 0.3 : 0.18) * amount,
    };
  }
  if (cockpit) {
    const end = simple ? (portrait ? 7.4 : 7) : (portrait ? 8 : 7.4);
    const pan = portrait ? 32 * ease(t, 4, end - 2.4) : 0;
    // Turn under the fully opaque veil, after streaks have disappeared.
    const yaw = (180 - pan) * ease(t, 3.9, 4) * (1 - ease(t, end - 2.4, end));
    return { end, yaw, angle: 0, height: 1, distance: 1 };
  }
  const angleKeys = simple ? (portrait ? SIMPLE_TALL_ANGLE : SIMPLE_ANGLE) : track.angle;
  const end = angleKeys.at(-1)[0];
  // In simple mode the hold and return are shorter; the original height
  // and distance curves still reach their exact resting values.
  const sampleAt = simple && t >= 4
    ? (portrait ? 6.6 : 6) + 1.4 * fraction(t, end - 1.2, end) : t;
  return {
    end, yaw: 0, angle: curve(t, angleKeys),
    height: curve(sampleAt, track.height), distance: curve(sampleAt, track.distance),
  };
}

function status(t, free) {
  const times = WARP_TIMES;
  if (free) return t < times.freeLaunch ? '방향 정렬' : t < times.freeArrival ? '워프 중' : '도착';
  if (t < times.align) return '방향 정렬';
  if (t < times.launch) return '도약 준비';
  if (t < times.brake) return '워프 중';
  return t < times.arrival ? '감속 중' : '도착';
}

export function sampleWarp(t, {
  view = 2, portrait = false, simple = false, baseFov = view === 3 ? 58 : 50,
  startAU = 1, gates = warpGates(startAU), replay = false,
} = {}) {
  const free = view === 4;
  const cockpit = view === 1;
  const tunnel = !free && !replay;
  const launchAt = free ? 0.6 : 1.12;
  const rippleAt = free ? 1.5 : 3.85;
  const launchProgress = fraction(t, launchAt, launchAt + 0.5);
  const rippleProgress = fraction(t, rippleAt, free ? 2.05 : 4.55);
  const darkness = cockpit ? 1 - ease(t, 3.65, 3.9) : 1;
  const freeJump = free && !replay && t < WARP_TIMES.freeArrival;
  return {
    ...cameraTrack(t, view, portrait, simple, replay),
    label: replay ? '도착' : status(t, free),
    fov: tunnel ? Math.min(Math.max(86, baseFov), baseFov * curve(t, FOV)) : baseFov,
    alignment: replay ? 1 : ease(t, 0.05, free ? 0.6 : 0.9),
    jump: freeJump ? 420 * ease(t, 0.6, 0.95) : tunnel ? 5 * pulse(t, 1.1, 1.4, 1.7) : 0,
    stretch: 1 + 0.9 * (freeJump ? ease(t, 0.6, 0.95) : tunnel ? pulse(t, 1.1, 1.3, 1.5) : 0),
    main: freeJump ? 1.25 * pulse(t, 0, 0.6, 0.95) : tunnel ? curve(t, MAIN) : 0,
    reverse: tunnel ? pulse(t, 3.4, 3.75, 4.1) : 0,
    hideShip: freeJump && t >= 0.95,
    shake: tunnel && !simple && t > 1.1 && t < 1.55
      ? 0.004 * pulse(t, 1.1, 1.2, 1.55) * Math.sin((t - 1.1) * 90) : 0,
    veil: replay ? 0 : free ? pulse(t, 1.2, 1.5, 1.95) : ease(t, 1.1, 1.38) * (1 - ease(t, 4, 4.45)),
    travel: tunnel ? curve(t, TRAVEL) : 0,
    tail: tunnel ? curve(t, TAIL) : 0,
    streaks: tunnel ? darkness * curve(t, STREAKS) : 0,
    glow: tunnel ? darkness * curve(t, GLOW) : 0,
    trail: freeJump ? ease(t, 0.6, 0.75) * (1 - ease(t, 0.95, 1.35)) : 0,
    launchProgress, rippleProgress,
    launchRing: !replay && t >= launchAt ? 0.6 * (1 - smooth(launchProgress)) : 0,
    ripple: !replay && !cockpit && t >= rippleAt ? 0.55 * (1 - smooth(rippleProgress)) : 0,
    au: tunnel ? readAU(t, startAU, gates) : null,
    gate: tunnel ? gates.findLast(g => t >= g.time - 0.04 && t < g.time + 0.34) ?? null : null,
  };
}
