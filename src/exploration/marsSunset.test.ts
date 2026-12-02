import { describe, expect, it } from 'vitest';
import {
  buildSunsetMeasurement,
  canSample,
  collectSample,
  directionAt,
  evaluateSky,
  horizonAltitudeDeg,
  isMarsSunsetMeasurement,
  projectDirection,
  rayDirection,
  sampleDirection,
  solarRadiusDeg,
  sunAltitudeDeg,
  sunDirection,
  sunVisibleFraction,
  SUNSET_CAPTURE_VIEW,
  SUNSET_MODEL_VERSION,
  SUNSET_REFERENCE_T,
  type SunsetPlanet,
} from './marsSunset';

describe('Mars sunset educational scene', () => {
  const reference = SUNSET_REFERENCE_T;
  const planets: SunsetPlanet[] = ['mars', 'earth'];

  it('maps all four prescribed timeline points exactly and clamps the slider', () => {
    expect([0, .75, .875, 1].map(sunAltitudeDeg)).toEqual([16, 2.5, .25, -2]);
    expect(sunAltitudeDeg(-1)).toBe(16);
    expect(sunAltitudeDeg(2)).toBe(-2);
    expect(sunAltitudeDeg(reference)).toBe(2.5);
  });

  it('uses a local horizon frame and a smaller Mars disc', () => {
    expect(directionAt(0, 0)).toEqual([0, 0, 1]);
    expect(directionAt(90, 0)[0]).toBeCloseTo(1);
    expect(directionAt(0, 90)[1]).toBeCloseTo(1);
    expect(Math.hypot(...sunDirection(reference))).toBeCloseTo(1);
    expect(solarRadiusDeg('mars')).toBe(.18);
    expect(solarRadiusDeg('earth')).toBe(.27);
    for (const planet of planets) {
      for (const azimuth of [-.4, -.27, 0, .27, .4]) {
        expect(horizonAltitudeDeg(planet, azimuth)).toBe(.25);
      }
      expect(sunVisibleFraction(planet, 0)).toBe(1);
      expect(sunVisibleFraction(planet, .875)).toBeCloseTo(.5);
      expect(sunVisibleFraction(planet, 1)).toBe(0);
      expect(horizonAltitudeDeg(planet, 3)).toBeLessThan(1);
      expect(horizonAltitudeDeg(planet, 22)).toBeLessThan(1);
    }
  });

  it('makes Mars blue-gray only around the Sun and keeps the Earth comparison warm', () => {
    const near = collectSample('near', reference)!;
    const far = collectSample('far', reference)!;
    expect(near.mars.srgb8[2]).toBeGreaterThan(near.mars.srgb8[0]);
    expect(far.mars.srgb8[0]).toBeGreaterThan(far.mars.srgb8[2]);
    expect(near.earth.srgb8[0]).toBeGreaterThan(near.earth.srgb8[2]);
    expect(near.mars.colorName).toBe('옅은 청회색');
    expect(far.mars.colorName).toBe('황갈색');
    expect(near.earth.colorName).toBe('주황색');
    const away = evaluateSky('mars', directionAt(55, 2.5), reference);
    expect(away[0]).toBeGreaterThan(away[2]);
  });

  it('changes daylight continuously, leaves residual twilight, and reverses exactly', () => {
    const before = evaluateSky('mars', sampleDirection('near', reference), reference);
    const afternoon = evaluateSky('mars', sampleDirection('near', 0), 0);
    const twilight = evaluateSky('mars', sampleDirection('near', 1), 1);
    expect(afternoon[0]).toBeGreaterThan(afternoon[2]);
    expect(twilight.every((channel, i) => channel > 0 && channel < before[i])).toBe(true);
    expect(evaluateSky('mars', sampleDirection('near', reference), reference)).toEqual(before);
  });

  it('keeps the sky on a shared ray when projection and viewport dimensions change', () => {
    const direction = sampleDirection('near', reference);
    const sky = evaluateSky('mars', direction, reference);
    for (const aspect of [1 / 2, 1, 16 / 9, 2.5]) {
      for (const az of [0, SUNSET_CAPTURE_VIEW.azimuthDeg, 20]) {
        const p = projectDirection(direction, az, SUNSET_CAPTURE_VIEW.elevationDeg, aspect);
        expect(p).not.toBeNull();
        const reconstructed = rayDirection(p!.x, p!.y, az, SUNSET_CAPTURE_VIEW.elevationDeg, aspect);
        evaluateSky('mars', reconstructed, reference).forEach((channel, i) =>
          expect(channel).toBeCloseTo(sky[i], 9));
      }
      expect(projectDirection(direction, 55, 2.5, aspect)).toBeNull();
    }
  });

  it('restricts both samples to the valid daylight interval and preserves equal altitude', () => {
    expect(canSample(NaN)).toBe(false);
    expect(canSample(0)).toBe(false);
    expect(canSample(.875)).toBe(false);
    expect(canSample(1)).toBe(false);
    for (const h of [1.5, 2.5, 4]) {
      const t = (16 - h) / 18;
      expect(canSample(t)).toBe(true);
      const n = collectSample('near', t)!;
      const f = collectSample('far', t)!;
      expect(n.altitudeDeg).toBeCloseTo(h);
      expect(f.altitudeDeg).toBeCloseTo(h);
      expect(n.azimuthOffsetDeg).toBe(3);
      expect(f.azimuthOffsetDeg).toBe(22);
      expect(n.mars.srgb8[2]).toBeGreaterThan(n.mars.srgb8[0]);
      expect(f.mars.srgb8[0]).toBeGreaterThan(f.mars.srgb8[2]);
    }
    expect(collectSample('near', 1)).toBeNull();
  });

  it('creates one complete immutable snapshot and rejects mixed observation times', () => {
    const near = collectSample('near', reference)!;
    const far = collectSample('far', reference)!;
    expect(buildSunsetMeasurement(reference, { near })).toBeNull();
    expect(buildSunsetMeasurement(reference, { near, far: collectSample('far', .77)! })).toBeNull();
    const data = buildSunsetMeasurement(reference, { near, far })!;
    expect(data.modelVersion).toBe(SUNSET_MODEL_VERSION);
    expect(isMarsSunsetMeasurement(data)).toBe(true);
    expect(data.samples.near).toEqual(near);
    const r = data.samples.near.mars.srgb8[0];
    near.mars.srgb8[0] = 0;
    expect(data.samples.near.mars.srgb8[0]).toBe(r);
    expect(isMarsSunsetMeasurement({ ...data, modelVersion: 'previous-palette' })).toBe(true);
    expect(isMarsSunsetMeasurement({ ...data, sunAltitudeDeg: 16 })).toBe(false);
    expect(isMarsSunsetMeasurement({ ...data, samples: { far } })).toBe(false);
    expect(isMarsSunsetMeasurement(undefined)).toBe(false);
  });

  it('rejects incomplete, invalid, or out-of-range RGB data in old journal rows', () => {
    const near = collectSample('near', reference)!;
    const far = collectSample('far', reference)!;
    const data = buildSunsetMeasurement(reference, { near, far })!;
    for (const bad of [[0, 0, -1], [100, 0, 256], [0, 3.5, 0], [0, 1], new Array(3)]) {
      expect(isMarsSunsetMeasurement({ ...data, samples: {
        near: { ...near, mars: { ...near.mars, srgb8: bad } },
        far,
      } })).toBe(false);
    }
  });
});
