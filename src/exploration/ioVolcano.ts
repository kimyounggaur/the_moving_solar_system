export type IoFeatureId = 'hotspot' | 'control';
export type IoView = 'optical' | 'thermal';
export type IoRenderMode = 'webgl' | '2d';
export type IoPosition = [number, number, number];

export const IO_MODEL_VERSION = 'io-volcano-v1';
export const IO_CAMERA_PRESET = 'terminator-side-v1';
export const IO_PLUME_SECONDS = 12;
export const IO_PLUME_KEY_FRAME = 6;
export const IO_GRAVITY = .88;
export const IO_TERRAIN_BOUNDS = { minX: -2.4, maxX: 2.4, minZ: -1.25, maxZ: 2.65 } as const;

export type IoVolcanoMeasurement = {
  modelVersion: typeof IO_MODEL_VERSION;
  comparisonId: string;
  featureId: IoFeatureId;
  plumeTimeSec: number;
  cameraPreset: typeof IO_CAMERA_PRESET;
  renderMode: IoRenderMode;
};

export function isIoVolcanoMeasurement(value: unknown): value is IoVolcanoMeasurement {
  if (!value || typeof value !== 'object') return false;
  const data = value as Partial<IoVolcanoMeasurement>;
  return data.modelVersion === IO_MODEL_VERSION && data.cameraPreset === IO_CAMERA_PRESET
    && typeof data.comparisonId === 'string' && data.comparisonId.trim().length > 0
    && (data.featureId === 'hotspot' || data.featureId === 'control')
    && (data.renderMode === 'webgl' || data.renderMode === '2d')
    && typeof data.plumeTimeSec === 'number' && Number.isFinite(data.plumeTimeSec)
    && data.plumeTimeSec >= 0 && data.plumeTimeSec <= IO_PLUME_SECONDS;
}

const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));

const smoothstep = (lo: number, hi: number, x: number) => {
  const t = clamp((x - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
};

export function clampIoTime(time: number): number {
  return Number.isFinite(time) ? clamp(time, 0, IO_PLUME_SECONDS) : 0;
}

type IoTarget = {
  id: IoFeatureId;
  name: string;
  x: number;
  z: number;
  signal: number;
  hitRadius: number;
};

// The existing Io fixture is shared with the generic thermal instrument.
export function ioFeatureSignal(feature: IoFeatureId): number;
export function ioFeatureSignal(feature: string | null): number | null;
export function ioFeatureSignal(feature: string | null): number | null {
  return feature === 'hotspot' ? .78 : feature === 'control' ? .22 : null;
}

export const IO_TARGETS: readonly IoTarget[] = [
  {
    id: 'hotspot', name: '화산 열점', x: .20, z: .14, hitRadius: .016,
    signal: ioFeatureSignal('hotspot'),
  },
  {
    id: 'control', name: '주변 대조 지형', x: .65, z: .45, hitRadius: .055,
    signal: ioFeatureSignal('control'),
  },
];

export function ioTarget(feature: IoFeatureId): IoTarget {
  return feature === 'hotspot' ? IO_TARGETS[0] : IO_TARGETS[1];
}

// A low, curved local ground plane. The vent is at zero elevation and
// the background slopes away below the aperture of the plume.
export function ioTerrainHeight(x: number, z: number): number {
  const radiusSquared = x * x + z * z;
  const relief = .014 * (1 - Math.exp(-4 * radiusSquared)) * Math.sin(7 * x + 3 * z) * Math.sin(5 * z - 1.6 * x);
  return -.044 * radiusSquared + relief;
}

export function ioThermalMask(x: number, z: number): number {
  const radius = Math.hypot((x - .02) / .18, (z - .14) / .12);
  return 1 - smoothstep(.012, .035, Math.abs(radius - 1) * .12);
}

export function ioThermalSignal(x: number, z: number): number {
  const cold = ioFeatureSignal('control');
  return cold + (ioFeatureSignal('hotspot') - cold) * ioThermalMask(x, z);
}

/** Call only with an actual terrain intersection. Empty sky is not a sample. */
export function ioTargetAt(x: number, z: number): IoFeatureId | null {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  let closest: IoTarget | undefined;
  let closestDistance = Infinity;
  for (const target of IO_TARGETS) {
    const distance = Math.hypot(x - target.x, z - target.z);
    if (distance <= target.hitRadius && distance < closestDistance) {
      closest = target;
      closestDistance = distance;
    }
  }
  return closest?.id ?? null;
}

export type IoParticle = {
  b: number;
  phi: number;
  u: number;
  w: number;
  size: number;
  brightness: number;
  originY: number;
  landAge: number;
};

export function ioBallisticPosition(u: number, w: number, phi: number, age: number): IoPosition {
  return [w * age * Math.cos(phi), u * age - IO_GRAVITY * age * age / 2, w * age * Math.sin(phi)];
}

/** Find first intersection on the descending side of the idealized trajectory. */
function ioLandAge(u: number, w: number, phi: number, terrainHeight: (x: number, z: number) => number): number {
  const originY = terrainHeight(0, 0);
  const above = (age: number) => {
    const [x, y, z] = ioBallisticPosition(u, w, phi, age);
    return y + originY - terrainHeight(x, z);
  };
  let previous = u / IO_GRAVITY;
  if (above(previous) <= 0) return previous;
  const end = 4.5;
  const steps = 96;
  const step = (end - previous) / steps;
  for (let i = 1; i <= steps; i += 1) {
    const current = u / IO_GRAVITY + step * i;
    if (above(current) <= 1e-12) {
      let lo = previous;
      let hi = current;
      for (let j = 0; j < 24; j += 1) {
        const mid = (lo + hi) / 2;
        if (above(mid) > 1e-12) lo = mid;
        else hi = mid;
      }
      return hi;
    }
    previous = current;
  }
  return end;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

/** A low discrepancy time sequence keeps every prefix spread across 0–8.5s. */
function emissionTime(index: number): number {
  let n = index;
  let value = 0;
  let factor = .5;
  while (n > 0) {
    value += (n % 2) * factor;
    n = Math.floor(n / 2);
    factor *= .5;
  }
  return 8.5 * value;
}

/** Generate once, and use the first 256 or 96 of the same sequence on
 * lower quality devices. Every range preserves all three velocity bands. */
export function makeIoParticles(count = 768, terrainHeight = ioTerrainHeight): IoParticle[] {
  const random = seededRandom(0x50a7eb5b);
  const particles: IoParticle[] = [];
  const originY = terrainHeight(0, 0);
  const n = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  for (let index = 0; index < n; index += 1) {
    const band = index % 7;
    const u = .95 + .23 * random();
    const w = band < 2 ? .03 + .08 * random() : band === 2 ? .12 + .18 * random() : .32 + .28 * random();
    const phi = 2 * Math.PI * random();
    particles.push({
      b: emissionTime(index),
      phi,
      u,
      w,
      size: .008 + .011 * random(),
      brightness: .62 + .38 * random(),
      originY,
      landAge: ioLandAge(u, w, phi, terrainHeight),
    });
  }
  return particles;
}

export function ioParticlePosition(particle: IoParticle, time: number): IoPosition | null {
  if (!Number.isFinite(time)) return null;
  const age = time - particle.b;
  if (age < 0 || age >= particle.landAge) return null;
  const [x, y, z] = ioBallisticPosition(particle.u, particle.w, particle.phi, age);
  return [x, y + particle.originY, z];
}

/** Opacity in the visible channel, independent of the terrain's thermal signal. */
export function ioParticleLight(particle: IoParticle, time: number): number {
  const position = ioParticlePosition(particle, time);
  if (!position) return 0;
  const [x, y] = position;
  const age = time - particle.b;
  const sun = .10 + .90 * smoothstep(-.20, .14, -x + .60 * y);
  const fade = smoothstep(0, .07, age) * smoothstep(0, .22, particle.landAge - age);
  return particle.brightness * sun * fade;
}

export const IO_ORBIT_A_KM = 421800;
export const IO_ORBIT_ECCENTRICITY = .004;
export const IO_DRAW_ECCENTRICITY = .12;

export type IoTidalState = {
  distanceKm: number;
  relativeTide: number;
  elongation: number;
  transverseScale: number;
  orbitX: number;
  orbitY: number;
  facingX: number;
  facingY: number;
};

/** Model distance and relative tide use the actual small mean eccentricity.
 * Only the orbital illustration and surface deformation have enhanced scales. */
export function ioTidalState(phase: number): IoTidalState {
  const p = Number.isFinite(phase) ? clamp(phase) : 0;
  const mean = p === 1 ? 0 : 2 * Math.PI * p;
  const e = IO_ORBIT_ECCENTRICITY;
  let anomaly = mean;
  for (let i = 0; i < 3; i += 1) {
    anomaly -= (anomaly - e * Math.sin(anomaly) - mean) / (1 - e * Math.cos(anomaly));
  }
  const distanceKm = IO_ORBIT_A_KM * (1 - e * Math.cos(anomaly));
  const relativeTide = (IO_ORBIT_A_KM / distanceKm) ** 3;
  const far = (1 / (1 + e)) ** 3;
  const near = (1 / (1 - e)) ** 3;
  const s = clamp((relativeTide - far) / (near - far));
  const elongation = 1.02 + .08 * s;
  const orbitX = Math.cos(anomaly) - IO_DRAW_ECCENTRICITY;
  const orbitY = Math.sqrt(1 - IO_DRAW_ECCENTRICITY ** 2) * Math.sin(anomaly);
  const orbitLength = Math.hypot(orbitX, orbitY);
  return {
    distanceKm, relativeTide, elongation, transverseScale: 1 / Math.sqrt(elongation),
    orbitX, orbitY, facingX: -orbitX / orbitLength, facingY: -orbitY / orbitLength,
  };
}
