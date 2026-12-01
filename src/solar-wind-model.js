// Distances and time here belong to the app's observation model, in U and scan seconds.
const TWO_PI = Math.PI * 2;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const fract = value => value - Math.floor(value);

export const WIND_CONFIG = Object.freeze({
  rMin: 1.68,
  rMax: 24 * (1 + 0.2444) + 0.5,
  cellSize: 0.8,
  cellRange: 3,
  period: 3.2,
  vDisplay: 0.16,
  fadeDuration: 0.35,
  seed: 20261201,
  winding: 0.8,
  theta0: Math.PI / 12,
});

export const WIND_TIERS = Object.freeze({
  high: Object.freeze({ slots: 2, arrows: 24, arms: 4, samplesPerArm: 128 }),
  standard: Object.freeze({ slots: 1, arrows: 12, arms: 3, samplesPerArm: 96 }),
});

export function windTier(tier) {
  return tier === 'standard' ? WIND_TIERS.standard : WIND_TIERS.high;
}

export function windSmoothstep(low, high, value) {
  const t = clamp((value - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
}

export function createWindState({ reduceMotion = false, captureMode = false } = {}) {
  return {
    enabled: false,
    paused: Boolean(reduceMotion),
    showField: true,
    overviewActive: false,
    scanTime: 0,
    fade: 0,
    reduceMotion: Boolean(reduceMotion),
    captureMode: Boolean(captureMode),
  };
}

export function setWindEnabled(state, enabled, { immediate = state.reduceMotion || state.captureMode } = {}) {
  state.enabled = Boolean(enabled);
  if (immediate) state.fade = state.enabled ? 1 : 0;
  return state;
}

export function setWindReducedMotion(state, reduceMotion) {
  state.reduceMotion = Boolean(reduceMotion);
  if (state.reduceMotion) {
    state.paused = true;
    state.fade = state.enabled ? 1 : 0;
  }
  return state;
}

export function advanceWind(state, dt, { active = true } = {}) {
  if (!active || !Number.isFinite(dt) || dt <= 0) return state;
  const elapsed = Math.min(dt, 0.05);
  if (state.enabled && !state.paused) state.scanTime += elapsed;
  const target = state.enabled ? 1 : 0;
  if (state.reduceMotion || state.captureMode) state.fade = target;
  else {
    const step = elapsed / WIND_CONFIG.fadeDuration;
    state.fade = target ? Math.min(1, state.fade + step) : Math.max(0, state.fade - step);
    if (Math.abs(state.fade - target) < 1e-12) state.fade = target;
  }
  return state;
}

// Each channel is independent, so adding another property preserves existing samples.
export function windHash(ix, iy, iz, slot = 0, seed = WIND_CONFIG.seed, channel = 0) {
  let value = seed >>> 0;
  value = Math.imul(value ^ (ix | 0), 0x9e3779b1);
  value = Math.imul(value ^ (iy | 0), 0x85ebca77);
  value = Math.imul(value ^ (iz | 0), 0xc2b2ae3d);
  value = Math.imul(value ^ (slot | 0), 0x27d4eb2f);
  value = Math.imul(value ^ (channel | 0), 0x165667b1);
  value ^= value >>> 16;
  value = Math.imul(value, 0x7feb352d);
  value ^= value >>> 15;
  value = Math.imul(value, 0x846ca68b);
  return (value ^ (value >>> 16)) >>> 0;
}

export function windCameraCell(x, y, z, out = {}, config = WIND_CONFIG) {
  out.x = Math.floor(x / config.cellSize);
  out.y = Math.floor(y / config.cellSize);
  out.z = Math.floor(z / config.cellSize);
  return out;
}

export function createWindCell(cell, slot = 0, config = WIND_CONFIG) {
  const random = channel => windHash(cell.x, cell.y, cell.z, slot, config.seed, channel) / 4294967296;
  const baseX = (cell.x + 0.5 + (random(1) - 0.5) * 0.7) * config.cellSize;
  const baseY = (cell.y + 0.5 + (random(2) - 0.5) * 0.7) * config.cellSize;
  const baseZ = (cell.z + 0.5 + (random(3) - 0.5) * 0.7) * config.cellSize;
  const rBase = Math.hypot(baseX, baseY, baseZ);
  const inverseRadius = rBase > 1e-12 ? 1 / rBase : 0;
  return {
    id: `${cell.x},${cell.y},${cell.z}:${slot}`,
    baseX, baseY, baseZ, rBase,
    dirX: baseX * inverseRadius,
    dirY: baseY * inverseRadius,
    dirZ: baseZ * inverseRadius,
    phase: random(4) * config.period,
    size: 1.2 + random(5) * 1.1,
    opacity: 0.8 + random(6) * 0.2,
  };
}

// A descriptor avoids hashing and allocations while the camera stays in its cell.
export function sampleWindCell(out, cell, slot, scanTime, config = WIND_CONFIG) {
  const sample = cell.rBase === undefined ? createWindCell(cell, slot, config) : cell;
  const time = Number.isFinite(scanTime) ? Math.max(0, scanTime) : 0;
  const q = fract((time + sample.phase) / config.period);
  const radius = sample.rBase + (q - 0.5) * config.vDisplay * config.period;
  const lifeAlpha = windSmoothstep(0, 0.1, q) * (1 - windSmoothstep(0.9, 1, q));
  const rangeAlpha = sample.rBase > 1e-12
    ? windSmoothstep(config.rMin, config.rMin + 0.12, radius)
      * (1 - windSmoothstep(config.rMax - 0.5, config.rMax, radius))
    : 0;
  out.id = sample.id;
  out.x = sample.dirX * radius;
  out.y = sample.dirY * radius;
  out.z = sample.dirZ * radius;
  out.radius = radius;
  out.q = q;
  out.lifeAlpha = lifeAlpha;
  out.rangeAlpha = rangeAlpha;
  out.alpha = lifeAlpha * rangeAlpha * sample.opacity;
  out.dirX = sample.dirX;
  out.dirY = sample.dirY;
  out.dirZ = sample.dirZ;
  out.size = sample.size;
  out.opacity = sample.opacity;
  return out;
}

export function sampleParkerPoint(out, u, arm, arms, config = WIND_CONFIG) {
  const progress = clamp(u, 0, 1);
  const radius = config.rMin + (config.rMax - config.rMin) * progress;
  const theta = config.theta0 + TWO_PI * arm / arms - TWO_PI * config.winding * progress;
  out.x = radius * Math.cos(theta);
  out.y = 0;
  out.z = -radius * Math.sin(theta);
  out.alpha = windSmoothstep(0, 0.06, progress) * (1 - windSmoothstep(0.92, 1, progress));
  out.radius = radius;
  out.theta = theta;
  return out;
}

export function fillParkerSegments(buffer, config = WIND_CONFIG, tier = 'high') {
  const { arms, samplesPerArm } = windTier(tier);
  const vertexCount = arms * (samplesPerArm - 1) * 2;
  if (buffer.positions.length < vertexCount * 3 || buffer.alphas.length < vertexCount) {
    throw new RangeError('Parker segment buffers are smaller than the selected quality tier');
  }
  const point = {};
  let vertex = 0;
  for (let arm = 0; arm < arms; arm++) {
    for (let index = 0; index < samplesPerArm - 1; index++) {
      for (let endpoint = 0; endpoint < 2; endpoint++) {
        sampleParkerPoint(point, (index + endpoint) / (samplesPerArm - 1), arm, arms, config);
        buffer.positions[vertex * 3] = point.x;
        buffer.positions[vertex * 3 + 1] = point.y;
        buffer.positions[vertex * 3 + 2] = point.z;
        buffer.alphas[vertex] = point.alpha;
        vertex++;
      }
    }
  }
  return vertexCount;
}

export function createOverviewArrows(config = WIND_CONFIG, tier = 'high') {
  const standard = tier === 'standard';
  const rings = standard ? [0.24, 0.52, 0.8] : [0.18, 0.42, 0.65, 0.86];
  const perRing = standard ? 4 : 6;
  const arrows = [];
  for (let ring = 0; ring < rings.length; ring++) {
    const radius = config.rMin + (config.rMax - config.rMin) * rings[ring];
    for (let index = 0; index < perRing; index++) {
      const theta = TWO_PI * index / perRing + ring * 0.37;
      const dirX = Math.cos(theta);
      const dirZ = -Math.sin(theta);
      arrows.push({
        id: `overview-${ring}-${index}`,
        x: radius * dirX, y: 0, z: radius * dirZ,
        dirX, dirY: 0, dirZ, radius,
      });
    }
  }
  return arrows;
}
