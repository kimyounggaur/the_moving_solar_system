// Distances and time here belong to the app's observation model, in U and scan seconds.
const TWO_PI = Math.PI * 2;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const fract = value => value - Math.floor(value);
const HISTORY_RANGES = [[.08, .16], [.16, .28], [.26, .42]];
const STYLE_PROFILES = {
  high: { minimumWidths: [1.3, 1.6, 1.8], maximumWidths: [2.1, 2.4, 2.7], limits: [9, 16, 26] },
  standard: { minimumWidths: [1.1, 1.3, 1.4], maximumWidths: [1.8, 2, 2.1], limits: [7, 11, 15] },
};
const DEFAULT_VIEW = Object.freeze({});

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
  high: Object.freeze({ slots: 2, arrows: 16, arms: 4, samplesPerArm: 128 }),
  standard: Object.freeze({ slots: 1, arrows: 10, arms: 3, samplesPerArm: 96 }),
});

export const WIND_FLOW_TIERS = Object.freeze({
  high: Object.freeze({ points: 480, trails: 160, longTrails: 12, arrows: 8, overviewArrows: 16 }),
  standard: Object.freeze({ points: 240, trails: 80, longTrails: 4, arrows: 5, overviewArrows: 10 }),
});

export const WIND_MOTION_CONFIG = Object.freeze({
  densitySpeed: 0.14,
  densitySpacing: 0.9,
  minimumDensity: 0.78,
  trailHistoryMin: 0.08,
  trailHistoryMax: 0.15,
  trailAlpha: 0.35,
  maxTrailPixels: 12,
  standardMaxTrailPixels: 8,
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
    slot,
    baseX, baseY, baseZ, rBase,
    dirX: baseX * inverseRadius,
    dirY: baseY * inverseRadius,
    dirZ: baseZ * inverseRadius,
    phase: random(4) * config.period,
    size: 1.2 + random(5) * 1.1,
    opacity: 0.8 + random(6) * 0.2,
    trailSeed: random(7),
    tailHistory: WIND_MOTION_CONFIG.trailHistoryMin
      + random(8) * (WIND_MOTION_CONFIG.trailHistoryMax - WIND_MOTION_CONFIG.trailHistoryMin),
    palette: random(9) < .25 ? 1 : 0,
    styleSeed: random(10),
    selectionRank: random(11),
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
  const perRing = standard ? [4, 3, 3] : [4, 4, 4, 4];
  const arrows = [];
  for (let ring = 0; ring < rings.length; ring++) {
    const radius = config.rMin + (config.rMax - config.rMin) * rings[ring];
    for (let index = 0; index < perRing[ring]; index++) {
      const theta = TWO_PI * index / perRing[ring] + ring * 0.37;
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

const densitySectors = new WeakMap();

function getDensitySectors(config) {
  let sectors = densitySectors.get(config);
  if (sectors) return sectors;
  sectors = [];
  for (let index = 0; index < 3; index++) {
    const angle = TWO_PI * index / 3
      + windHash(index, 0, 0, 0, config.seed, 40) / 4294967296 * 0.65;
    const elevation = (windHash(index, 0, 0, 0, config.seed, 41) / 4294967296 - 0.5) * 0.55;
    sectors.push({
      x: Math.cos(angle) * Math.cos(elevation),
      y: Math.sin(elevation),
      z: Math.sin(angle) * Math.cos(elevation),
      phase: windHash(index, 0, 0, 0, config.seed, 42) / 4294967296,
    });
  }
  densitySectors.set(config, sectors);
  return sectors;
}

/** Smooth, Sun-relative density bands travel outwards through fixed angular sectors. */
export function windDensity(sample, scanTime, config = WIND_CONFIG) {
  const radius = Number.isFinite(sample.radius) ? sample.radius
    : Math.hypot(sample.x ?? 0, sample.y ?? 0, sample.z ?? 0);
  const x = sample.dirX ?? sample.x;
  const y = sample.dirY ?? sample.y;
  const z = sample.dirZ ?? sample.z;
  const length = Math.hypot(x, y, z);
  if (!(length > 1e-12) || !Number.isFinite(radius)) return WIND_MOTION_CONFIG.minimumDensity;
  const time = Number.isFinite(scanTime) ? Math.max(0, scanTime) : 0;
  let strength = 0;
  for (const sector of getDensitySectors(config)) {
    const dot = (x * sector.x + y * sector.y + z * sector.z) / length;
    const weight = windSmoothstep(0.1, 0.8, dot);
    const phase = fract((radius - WIND_MOTION_CONFIG.densitySpeed * time)
      / WIND_MOTION_CONFIG.densitySpacing + sector.phase);
    const band = windSmoothstep(0.08, 0.32, phase)
      * (1 - windSmoothstep(0.48, 0.78, phase));
    strength = Math.max(strength, weight * band);
  }
  return WIND_MOTION_CONFIG.minimumDensity + (1 - WIND_MOTION_CONFIG.minimumDensity) * strength;
}

/** Appearance changes with viewing distance; the sample's position stays untouched. */
export function windParticleStyle(out, sample, descriptor, cameraDistance, scanTime,
  mobile = false, config = WIND_CONFIG, view = DEFAULT_VIEW) {
  const distance = Number.isFinite(cameraDistance) ? Math.max(0, cameraDistance) : 2;
  const variation = clamp(((descriptor.size ?? 1.75) - 1.2) / 1.1, 0, 1);
  const styleSeed = Number.isFinite(descriptor.styleSeed) ? descriptor.styleSeed : .5;
  const shortThreshold = mobile ? .82 : .72;
  const longThreshold = mobile ? .98 : .96;
  const selectedClass = styleSeed < shortThreshold ? 0 : styleSeed < longThreshold ? 1 : 2;
  const classIndex = Math.min(selectedClass, view.maxClass ?? 2);
  const historyVariation = clamp(((descriptor.tailHistory ?? .1) - .08) / .07, 0, 1);
  const historyRange = HISTORY_RANGES[classIndex];
  const history = historyRange[0] + (historyRange[1] - historyRange[0]) * historyVariation;
  const { minimumWidths, maximumWidths, limits } = STYLE_PROFILES[mobile ? 'standard' : 'high'];
  const nearSize = minimumWidths[classIndex]
    + variation * (maximumWidths[classIndex] - minimumWidths[classIndex]);
  const size = nearSize + (1 + variation * .3 - nearSize) * windSmoothstep(.35, 1.65, distance);
  const probability = .88 - .28 * windSmoothstep(.75, 1.1, distance);
  const trailSeed = Number.isFinite(descriptor.trailSeed) ? descriptor.trailSeed : 0.5;
  const selection = (1 - windSmoothstep(probability - 0.05, probability + 0.05, trailSeed))
    * (1 - windSmoothstep(1.05, 1.65, distance));
  const zoom = windSmoothstep(50, 65, Number.isFinite(view.fov) ? view.fov : 50);
  const limit = classIndex === 2 ? limits[2] + (limits[1] - limits[2]) * zoom : limits[classIndex];
  const longFade = classIndex === 2 ? (1 - .65 * zoom) * (view.viewMode === 3 ? .35 : 1) : 1;
  const age = clamp(Number.isFinite(sample.q) ? sample.q : 0, 0, 1) * config.period;
  const radius = Number.isFinite(sample.radius) ? sample.radius : 0;
  const velocity = Math.max(0, config.vDisplay);
  out.coreSize = size;
  out.tailLength = Math.max(0, Math.min(velocity * history, age * velocity, radius - config.rMin));
  out.trailAlpha = WIND_MOTION_CONFIG.trailAlpha * selection * longFade;
  out.density = windDensity(sample, scanTime, config);
  out.palette = descriptor.palette === 1 ? 1 : 0;
  out.classIndex = classIndex;
  out.maxTrailPixels = limit;
  return out;
}

/** Prefixes share descriptors across quality tiers, including each group's first three points. */
export function createOverviewWindParticles(config = WIND_CONFIG, tier = 'high') {
  const standard = tier === 'standard';
  const groupCount = standard ? 8 : 12;
  const membersPerGroup = standard ? 3 : 4;
  const particles = [];
  const span = config.rMax - config.rMin;
  for (let group = 0; group < groupCount; group++) {
    const random = channel => windHash(group, 0, 0, 20, config.seed, channel) / 4294967296;
    const angle = group * Math.PI * (3 - Math.sqrt(5)) + random(50) * 0.4;
    const elevation = (random(51) - 0.5) * 0.36;
    const rAnchor = config.rMin + span * (0.1 + 0.78 * fract((group + 0.5) * 0.6180339887498949));
    const period = 8 + random(52) * 4;
    const velocity = 0.55 + random(53) * 0.3;
    const phase = random(54) * period;
    for (let member = 0; member < membersPerGroup; member++) {
      const pointRandom = channel => windHash(group, member, 0, 21, config.seed, channel) / 4294967296;
      const pointAngle = angle + (pointRandom(55) - 0.5) * 0.056;
      const pointElevation = elevation + (pointRandom(56) - 0.5) * 0.048;
      particles.push({
        id: `overview-wind-${group}-${member}`, group, member,
        rAnchor: rAnchor + (pointRandom(57) - 0.5) * 0.64,
        period, velocity, phase: phase + (pointRandom(58) - 0.5) * 0.24,
        dirX: Math.cos(pointAngle) * Math.cos(pointElevation),
        dirY: Math.sin(pointElevation),
        dirZ: -Math.sin(pointAngle) * Math.cos(pointElevation),
        size: 1 + pointRandom(59) * 1.2,
        opacity: 0.15 + pointRandom(60) * 0.25,
      });
    }
  }
  return particles;
}

export function sampleOverviewWindParticle(out, descriptor, scanTime, config = WIND_CONFIG) {
  const time = Number.isFinite(scanTime) ? Math.max(0, scanTime) : 0;
  const q = fract((time + descriptor.phase) / descriptor.period);
  const radius = Math.max(0, descriptor.rAnchor + (q - 0.5) * descriptor.velocity * descriptor.period);
  const lifeAlpha = windSmoothstep(0, 0.1, q) * (1 - windSmoothstep(0.9, 1, q));
  const rangeAlpha = windSmoothstep(config.rMin, config.rMin + 0.12, radius)
    * (1 - windSmoothstep(config.rMax - 0.5, config.rMax, radius));
  out.id = descriptor.id;
  out.x = descriptor.dirX * radius;
  out.y = descriptor.dirY * radius;
  out.z = descriptor.dirZ * radius;
  out.dirX = descriptor.dirX;
  out.dirY = descriptor.dirY;
  out.dirZ = descriptor.dirZ;
  out.radius = radius;
  out.q = q;
  out.lifeAlpha = lifeAlpha;
  out.rangeAlpha = rangeAlpha;
  out.size = descriptor.size;
  out.density = windDensity(out, time, config);
  out.alpha = lifeAlpha * rangeAlpha * descriptor.opacity * out.density;
  return out;
}
