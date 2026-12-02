/** Directional educational sky model. All public angles are in degrees.
 * Colors are display sRGB; blending and twilight attenuation use linear light.
 * The GLSL variant below shares the same palette and model constants. */
export type SunsetPlanet = 'mars' | 'earth';
export type SunsetSlot = 'near' | 'far';
export type SunsetVec3 = [number, number, number];
export type SunsetView = { t: number; azimuthDeg: number; elevationDeg: number };
export type SunsetColor = { srgb8: SunsetVec3; colorName: string };
export type SunsetSample = {
  azimuthOffsetDeg: number;
  altitudeDeg: number;
  mars: SunsetColor;
  earth: SunsetColor;
};
export type MarsSunsetMeasurement = {
  version: 1;
  modelVersion: string;
  t: number;
  sunAltitudeDeg: number;
  samples: Record<SunsetSlot, SunsetSample>;
};

export const SUNSET_MODEL_VERSION = 'directional-sunset-v1';
export const SUNSET_DURATION = 36;
export const SUNSET_FOV_DEG = 64;
export const SUNSET_REFERENCE_T = 0.75;
export const SUNSET_CAPTURE_VIEW = { azimuthDeg: 10, elevationDeg: 2.5 } as const;
export const SUNSET_SAMPLE_AZIMUTH = { near: 3, far: 22 } as const;

const RIDGE_DEG = 0.25;
const SCATTER_WIDTH_DEG = 9;
const GRID_OFFSET_DEG = 0.12;
const radians = (deg: number) => deg * Math.PI / 180;
const degrees = (rad: number) => rad * 180 / Math.PI;
const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n));
const smoothstep = (edge0: number, edge1: number, x: number) => {
  const p = clamp((x - edge0) / (edge1 - edge0));
  return p * p * (3 - 2 * p);
};
const dot = (a: SunsetVec3, b: SunsetVec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: SunsetVec3): SunsetVec3 => {
  const n = Math.hypot(...a);
  return n > 0 ? [a[0] / n, a[1] / n, a[2] / n] : [0, 0, 1];
};
const mix = (a: SunsetVec3, b: SunsetVec3, f: number): SunsetVec3 =>
  [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const srgbToLinear = (x: number) => x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
const linearToSrgb = (x: number) => {
  const c = clamp(x);
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
};
const linearPalette = (r: number, g: number, b: number): SunsetVec3 =>
  [srgbToLinear(r / 255), srgbToLinear(g / 255), srgbToLinear(b / 255)];

const SKY = {
  mars: {
    horizon: linearPalette(190, 154, 116),
    zenith: linearPalette(147, 124, 106),
    scatter: linearPalette(146, 179, 201),
  },
  earth: {
    horizon: linearPalette(196, 162, 130),
    zenith: linearPalette(120, 154, 188),
    scatter: linearPalette(235, 162, 91),
  },
};

export function sunAltitudeDeg(t: number): number {
  return 16 - 18 * clamp(t);
}

export function directionAt(azimuthDeg: number, elevationDeg: number): SunsetVec3 {
  const a = radians(azimuthDeg);
  const e = radians(elevationDeg);
  return [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];
}

export function sunDirection(t: number): SunsetVec3 {
  return directionAt(0, sunAltitudeDeg(t));
}

export function sampleDirection(slot: SunsetSlot, t: number): SunsetVec3 {
  return directionAt(SUNSET_SAMPLE_AZIMUTH[slot], sunAltitudeDeg(t));
}

export function solarRadiusDeg(planet: SunsetPlanet): number {
  return planet === 'mars' ? 0.18 : 0.27;
}

export function horizonAltitudeDeg(planet: SunsetPlanet, azimuthDeg: number): number {
  const a = ((azimuthDeg + 180) % 360 + 360) % 360 - 180;
  const far = smoothstep(35, 90, Math.abs(a));
  const plateau = smoothstep(0.4, 1.6, Math.abs(a));
  const ridge = planet === 'mars'
    ? 0.32 + 0.13 * Math.sin(radians(a * 9 + 24)) + 0.11 * Math.sin(radians(a * 19 - 37))
    : 0.26 + 0.10 * Math.sin(radians(a * 7 - 40)) + 0.08 * Math.sin(radians(a * 13 + 16));
  return RIDGE_DEG + plateau * (ridge + far * 1.8);
}

/** Analytic circular-segment fraction above the flat central pass.
 * The renderer performs actual per-ray ridge masking. */
export function sunVisibleFraction(planet: SunsetPlanet, t: number): number {
  const h = clamp((sunAltitudeDeg(t) - RIDGE_DEG) / solarRadiusDeg(planet), -1, 1);
  return (Math.acos(-h) + h * Math.sqrt(Math.max(0, 1 - h * h))) / Math.PI;
}

export function evaluateSkyLinear(planet: SunsetPlanet, direction: SunsetVec3, t: number): SunsetVec3 {
  const v = unit(direction);
  const h = sunAltitudeDeg(t);
  const altitude = degrees(Math.asin(clamp(v[1], -1, 1)));
  const gamma = degrees(Math.acos(clamp(dot(v, sunDirection(t)), -1, 1)));
  const palette = SKY[planet];
  const heightMix = smoothstep(0, 45, altitude);
  const base = mix(palette.horizon, palette.zenith, heightMix);
  const lowSun = 0.08 + 0.92 * (1 - smoothstep(3, 16, h));
  const spread = gamma / SCATTER_WIDTH_DEG;
  const color = mix(base, palette.scatter, Math.exp(-spread * spread) * lowSun);
  const twilight = 0.30 + 0.70 * smoothstep(-3, 2.5, h);
  return [color[0] * twilight, color[1] * twilight, color[2] * twilight];
}

/** Normalized sRGB, as it appears before any UI, disc or ground overlay. */
export function evaluateSky(planet: SunsetPlanet, direction: SunsetVec3, t: number): SunsetVec3 {
  const [r, g, b] = evaluateSkyLinear(planet, direction, t);
  return [linearToSrgb(r), linearToSrgb(g), linearToSrgb(b)];
}

const glslVec = (rgb: SunsetVec3) => `vec3(${rgb.map(c => c.toFixed(9)).join(',')})`;

/** Use in a ShaderMaterial with toneMapped:false. The caller writes sRGB once
 * with sunsetLinearToSRGB; do not append another color conversion chunk. */
export const SKY_SHADER_GLSL = /* glsl */ `
float sunAltitudeDeg(float t) {
  return 16.0 - 18.0 * clamp(t, 0.0, 1.0);
}
float solarRadiusDeg(float isMars) {
  return mix(0.27, 0.18, isMars);
}
float horizonAltitudeDeg(float isMars, float azimuthDeg) {
  float a = mod(azimuthDeg + 180.0, 360.0) - 180.0;
  float farRidge = smoothstep(35.0, 90.0, abs(a));
  float plateau = smoothstep(0.4, 1.6, abs(a));
  float marsRidge = 0.32 + 0.13 * sin(radians(a * 9.0 + 24.0)) + 0.11 * sin(radians(a * 19.0 - 37.0));
  float earthRidge = 0.26 + 0.10 * sin(radians(a * 7.0 - 40.0)) + 0.08 * sin(radians(a * 13.0 + 16.0));
  return ${RIDGE_DEG.toFixed(2)} + plateau * (mix(earthRidge, marsRidge, isMars) + farRidge * 1.8);
}
vec3 evaluateSkyLinear(float isMars, vec3 direction, float t) {
  vec3 v = normalize(direction);
  float h = sunAltitudeDeg(t);
  float angle = radians(h);
  vec3 s = vec3(0.0, sin(angle), cos(angle));
  float altitude = degrees(asin(clamp(v.y, -1.0, 1.0)));
  float gamma = degrees(acos(clamp(dot(v, s), -1.0, 1.0)));
  vec3 horizon = mix(${glslVec(SKY.earth.horizon)}, ${glslVec(SKY.mars.horizon)}, isMars);
  vec3 zenith = mix(${glslVec(SKY.earth.zenith)}, ${glslVec(SKY.mars.zenith)}, isMars);
  vec3 scatter = mix(${glslVec(SKY.earth.scatter)}, ${glslVec(SKY.mars.scatter)}, isMars);
  vec3 base = mix(horizon, zenith, smoothstep(0.0, 45.0, altitude));
  float lowSun = 0.08 + 0.92 * (1.0 - smoothstep(3.0, 16.0, h));
  float spread = gamma / ${SCATTER_WIDTH_DEG.toFixed(1)};
  vec3 color = mix(base, scatter, exp(-spread * spread) * lowSun);
  return color * (0.30 + 0.70 * smoothstep(-3.0, 2.5, h));
}
vec3 sunsetLinearToSRGB(vec3 source) {
  vec3 c = clamp(source, 0.0, 1.0);
  vec3 low = 12.92 * c;
  vec3 high = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  return mix(low, high, step(vec3(0.0031308), c));
}
`;

export function viewBasis(azimuthDeg: number, elevationDeg: number) {
  const a = radians(azimuthDeg);
  const e = radians(elevationDeg);
  return {
    right: [Math.cos(a), 0, -Math.sin(a)] as SunsetVec3,
    up: [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)] as SunsetVec3,
    forward: directionAt(azimuthDeg, elevationDeg),
  };
}

/** Converts a ray to normalized top-left screen coordinates, or null offscreen.
 * FOV is horizontal (64 degrees), independent of the comparison layout. */
export function projectDirection(dir: SunsetVec3, azimuthDeg: number, elevationDeg: number, aspect: number): { x: number; y: number } | null {
  if (!Number.isFinite(aspect) || aspect <= 0 || !dir.every(Number.isFinite)) return null;
  const { forward, right, up } = viewBasis(azimuthDeg, elevationDeg);
  const depth = dot(dir, forward);
  if (!(depth > 0)) return null;
  const half = Math.tan(radians(SUNSET_FOV_DEG / 2));
  const x = 0.5 + 0.5 * dot(dir, right) / (depth * half);
  const y = 0.5 - 0.5 * dot(dir, up) / (depth * half / aspect);
  return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { x, y } : null;
}

export function rayDirection(x: number, y: number, azimuthDeg: number, elevationDeg: number, aspect: number): SunsetVec3 {
  const { forward, right, up } = viewBasis(azimuthDeg, elevationDeg);
  const half = Math.tan(radians(SUNSET_FOV_DEG / 2));
  const xx = (x * 2 - 1) * half;
  const yy = (1 - y * 2) * half / aspect;
  return unit([forward[0] + right[0] * xx + up[0] * yy,
    forward[1] + right[1] * xx + up[1] * yy,
    forward[2] + right[2] * xx + up[2] * yy]);
}

export function canSample(t: number): boolean {
  if (!Number.isFinite(t) || t < 0 || t > 1) return false;
  const h = sunAltitudeDeg(t);
  return h >= 1.5 - 1e-9 && h <= 4 + 1e-9;
}

const COLOR_NAMES: Record<SunsetPlanet, readonly { name: string; rgb: SunsetVec3 }[]> = {
  mars: [
    { name: '옅은 청회색', rgb: [151, 175, 192] },
    { name: '황갈색', rgb: [190, 154, 116] },
    { name: '회갈색', rgb: [147, 124, 106] },
  ],
  earth: [
    { name: '주황색', rgb: [233, 162, 96] },
    { name: '황갈색', rgb: [196, 162, 130] },
    { name: '청회색', rgb: [120, 154, 188] },
  ],
};

function nameColor(planet: SunsetPlanet, rgb: SunsetVec3): string {
  const distance = (reference: SunsetVec3) => (rgb[0] - reference[0]) ** 2 +
    (rgb[1] - reference[1]) ** 2 + (rgb[2] - reference[2]) ** 2;
  const candidates = COLOR_NAMES[planet];
  return candidates.reduce((best, next) => distance(next.rgb) < distance(best.rgb) ? next : best).name;
}

function collectColor(planet: SunsetPlanet, slot: SunsetSlot, t: number): SunsetColor | null {
  const azimuth = SUNSET_SAMPLE_AZIMUTH[slot], altitude = sunAltitudeDeg(t);
  const channels: [number[], number[], number[]] = [[], [], []];
  for (const da of [-GRID_OFFSET_DEG, 0, GRID_OFFSET_DEG]) {
    for (const dh of [-GRID_OFFSET_DEG, 0, GRID_OFFSET_DEG]) {
      const direction = directionAt(azimuth + da, altitude + dh);
      if (altitude + dh <= horizonAltitudeDeg(planet, azimuth + da)) return null;
      const gamma = degrees(Math.acos(clamp(dot(direction, sunDirection(t)), -1, 1)));
      if (gamma <= solarRadiusDeg(planet)) return null;
      const color = evaluateSky(planet, direction, t);
      channels.forEach((channel, index) => channel.push(Math.round(color[index] * 255)));
    }
  }
  const srgb8 = channels.map(channel => channel.sort((a, b) => a - b)[4]) as SunsetVec3;
  return { srgb8, colorName: nameColor(planet, srgb8) };
}

/** Reads the same fixed set of nine rays on both planets. */
export function collectSample(slot: SunsetSlot, t: number): SunsetSample | null {
  if (!canSample(t)) return null;
  const mars = collectColor('mars', slot, t);
  const earth = collectColor('earth', slot, t);
  if (!mars || !earth) return null;
  return { azimuthOffsetDeg: SUNSET_SAMPLE_AZIMUTH[slot], altitudeDeg: sunAltitudeDeg(t), mars, earth };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const nearNumber = (value: unknown, expected: number) =>
  typeof value === 'number' && Number.isFinite(value) && Math.abs(value - expected) < 1e-6;

function isColor(value: unknown): value is SunsetColor {
  return isObject(value) && Array.isArray(value.srgb8) && value.srgb8.length === 3 &&
    [...value.srgb8].every(channel => Number.isInteger(channel) && channel >= 0 && channel <= 255) &&
    typeof value.colorName === 'string' && value.colorName.length > 0;
}

/** Structural validation only: a previously recorded model version keeps its
 * stored swatches when the lesson palette changes later. */
export function isMarsSunsetMeasurement(value: unknown): value is MarsSunsetMeasurement {
  if (!isObject(value) || value.version !== 1 || typeof value.modelVersion !== 'string' ||
      !value.modelVersion.length || typeof value.t !== 'number' || !canSample(value.t) ||
      !nearNumber(value.sunAltitudeDeg, sunAltitudeDeg(value.t)) || !isObject(value.samples)) return false;
  const altitude = sunAltitudeDeg(value.t);
  return (['near', 'far'] as const).every(slot => {
    const sample = (value.samples as Record<string, unknown>)[slot];
    return isObject(sample) && nearNumber(sample.azimuthOffsetDeg, SUNSET_SAMPLE_AZIMUTH[slot]) &&
      nearNumber(sample.altitudeDeg, altitude) && isColor(sample.mars) && isColor(sample.earth);
  });
}

export function buildSunsetMeasurement(t: number, samples: Partial<Record<SunsetSlot, SunsetSample>>): MarsSunsetMeasurement | null {
  const value = { version: 1, modelVersion: SUNSET_MODEL_VERSION, t, sunAltitudeDeg: sunAltitudeDeg(t), samples } as const;
  if (!isMarsSunsetMeasurement(value)) return null;
  // Protect the saved record from a later reset or further sampling of the draft.
  return {
    ...value,
    samples: {
      near: { ...value.samples.near, mars: { ...value.samples.near.mars, srgb8: [...value.samples.near.mars.srgb8] },
        earth: { ...value.samples.near.earth, srgb8: [...value.samples.near.earth.srgb8] } },
      far: { ...value.samples.far, mars: { ...value.samples.far.mars, srgb8: [...value.samples.far.mars.srgb8] },
        earth: { ...value.samples.far.earth, srgb8: [...value.samples.far.earth.srgb8] } },
    },
  };
}
