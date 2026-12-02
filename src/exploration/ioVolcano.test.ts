import { describe, expect, it } from 'vitest';
import {
  clampIoTime, IO_CAMERA_PRESET, IO_GRAVITY, IO_MODEL_VERSION, IO_PLUME_KEY_FRAME, IO_PLUME_SECONDS,
  IO_TARGETS, ioBallisticPosition, ioParticleLight, ioParticlePosition, ioTargetAt, ioTerrainHeight, ioThermalMask,
  ioThermalSignal, ioTidalState, isIoVolcanoMeasurement, makeIoParticles,
} from './ioVolcano';
import { thermalSignal } from './instruments';

describe('Io educational volcano model', () => {
  it('clamps the lesson clock and exposes the fixed 6 second frame', () => {
    expect(IO_PLUME_SECONDS).toBe(12);
    expect(IO_PLUME_KEY_FRAME).toBe(6);
    expect([-1, 0, 6, 12, 13, NaN].map(clampIoTime)).toEqual([0, 0, 6, 12, 12, 0]);
  });

  it('evaluates the prescribed ballistic trajectory and hides particles on landing', () => {
    expect(ioBallisticPosition(1.1, .4, 0, 0)).toEqual([0, 0, 0]);
    expect(ioBallisticPosition(1.1, .4, 0, 1.25)[0]).toBeCloseTo(.5);
    expect(ioBallisticPosition(1.1, .4, 0, 1.25)[1]).toBeCloseTo(.6875);
    expect(ioBallisticPosition(1.1, .4, 0, 2.5)[1]).toBeCloseTo(0);
    const p = { b: 0, phi: 0, u: 1.1, w: .4, size: .01, brightness: 1, landAge: 2.5, originY: 0 };
    expect(ioParticlePosition(p, -1)).toBeNull();
    expect(ioParticlePosition(p, 1.25)).toEqual(ioBallisticPosition(1.1, .4, 0, 1.25));
    expect(ioParticlePosition(p, 2.5)).toBeNull();
    expect(ioParticleLight(p, 2.5)).toBe(0);
    expect(ioParticlePosition(p, NaN)).toBeNull();
  });

  it('produces a deterministic subset with rising and falling particles at the reference time', () => {
    const full = makeIoParticles();
    for (const count of [96, 256, 768]) {
      const subset = makeIoParticles(count);
      expect(subset).toEqual(full.slice(0, count));
      const active = subset.flatMap(p => {
        const position = ioParticlePosition(p, IO_PLUME_KEY_FRAME);
        return position ? [{ p, position }] : [];
      });
      const rising = active.filter(({ p }) => p.u - IO_GRAVITY * (6 - p.b) > 0);
      const falling = active.filter(({ p }) => p.u - IO_GRAVITY * (6 - p.b) < 0);
      expect(rising.some(({ p }) => p.w <= .11)).toBe(true);
      expect(falling.some(({ position }) => position[0] < -.35)).toBe(true);
      expect(falling.some(({ position }) => position[0] > .35)).toBe(true);
      expect(subset.every(p => p.b <= 8.5)).toBe(true);
      expect(subset.every(p => ioParticlePosition(p, 12) === null)).toBe(true);
    }
    expect(full[0].b).toBe(0);
    const before = full.map(p => ioParticlePosition(p, 6));
    full.map(p => ioParticlePosition(p, 3));
    expect(full.map(p => ioParticlePosition(p, 6))).toEqual(before);
  });

  it('lands each particle at the same terrain used to render it', () => {
    expect(ioTerrainHeight(0, 0)).toBeCloseTo(0);
    for (const p of makeIoParticles(256)) {
      const before = ioParticlePosition(p, p.b + p.landAge - .0001)!;
      expect(before[1] - ioTerrainHeight(before[0], before[2])).toBeGreaterThanOrEqual(-1e-6);
      const landing = ioBallisticPosition(p.u, p.w, p.phi, p.landAge);
      expect(landing[1] + p.originY - ioTerrainHeight(landing[0], landing[2])).toBeCloseTo(0, 5);
      expect(ioParticlePosition(p, p.b + p.landAge + .0001)).toBeNull();
    }
  });

  it('matches the already established thermal fixtures, with a narrow ring and a cool center', () => {
    for (const target of IO_TARGETS) {
      expect(target.signal).toBe(thermalSignal('io', target.id, -1));
      expect(ioThermalSignal(target.x, target.z)).toBeCloseTo(target.signal);
      expect(ioTargetAt(target.x, target.z)).toBe(target.id);
    }
    expect(ioThermalSignal(.2, .14)).toBeCloseTo(.78);
    expect(ioThermalSignal(.65, .45)).toBeCloseTo(.22);
    expect(ioThermalSignal(.02, .14)).toBeCloseTo(.22);
    expect(ioThermalMask(.2, .14)).toBe(1);
    expect(ioThermalMask(.02, .14)).toBe(0);
    expect(ioTargetAt(.02, .14)).toBeNull();
    expect(ioTargetAt(5, 5)).toBeNull();
    expect(ioTargetAt(NaN, 0)).toBeNull();
  });

  it('computes Kepler positions, approximate distance labels and enhanced tidal ellipses', () => {
    const phases = [0, .25, .5, .75, 1].map(ioTidalState);
    expect(phases.map(item => Math.round(item.distanceKm / 100) * 100)).toEqual([420100, 421800, 423500, 421800, 420100]);
    expect(phases.map(item => Number(item.elongation.toFixed(2)))).toEqual([1.1, 1.06, 1.02, 1.06, 1.1]);
    expect(phases[0]).toEqual(phases[4]);
    expect(phases[1].distanceKm).toBeCloseTo(phases[3].distanceKm);
    let previous = ioTidalState(0);
    for (let k = 1; k <= 50; k += 1) {
      const current = ioTidalState(k / 100);
      expect(current.distanceKm).toBeGreaterThan(previous.distanceKm);
      expect(current.elongation).toBeLessThan(previous.elongation);
      expect(current.elongation * current.transverseScale ** 2).toBeCloseTo(1);
      expect(Math.hypot(current.facingX, current.facingY)).toBeCloseTo(1);
      expect(current.facingX * current.orbitX + current.facingY * current.orbitY).toBeCloseTo(-Math.hypot(current.orbitX, current.orbitY));
      previous = current;
    }
  });

  it('rejects malformed and unsupported optional observation metadata', () => {
    const valid = {
      modelVersion: IO_MODEL_VERSION, comparisonId: 'lesson-1', featureId: 'hotspot',
      plumeTimeSec: 6, cameraPreset: IO_CAMERA_PRESET, renderMode: 'webgl',
    };
    expect(isIoVolcanoMeasurement(valid)).toBe(true);
    expect(isIoVolcanoMeasurement({ ...valid, featureId: 'control', renderMode: '2d', plumeTimeSec: 12 })).toBe(true);
    for (const invalid of [
      null, { ...valid, modelVersion: 'other' }, { ...valid, comparisonId: '' }, { ...valid, featureId: 'unknown' },
      { ...valid, plumeTimeSec: -1 }, { ...valid, plumeTimeSec: 13 }, { ...valid, plumeTimeSec: Infinity },
      { ...valid, plumeTimeSec: '6' }, { ...valid, cameraPreset: 'other' }, { ...valid, renderMode: 'unknown' },
    ]) expect(isIoVolcanoMeasurement(invalid)).toBe(false);
  });
});
