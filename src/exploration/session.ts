import type { InstrumentId, WorldSample } from './types';

export const SCAN_MS: Record<InstrumentId, number> = {
  optical: 0, thermal: 800, radar: 1200, spectrometer: 1200, magnetometer: 1000, particle: 3000, gravity: 1200,
};
export const SITE_INSTRUMENTS: readonly InstrumentId[] = ['optical', 'thermal', 'radar', 'spectrometer'];
export const REGION_INSTRUMENTS: readonly InstrumentId[] = ['magnetometer', 'particle'];

export function sameAcquisition(id: InstrumentId, start: WorldSample, current: WorldSample) {
  if (start.bodyId !== current.bodyId || start.mode !== current.mode) return false;
  if (id === 'magnetometer' && (start.earthLesson || current.earthLesson)) {
    const a = start.earthLesson, b = current.earthLesson;
    if (!a || !b || a.experiment !== b.experiment || a.comparisonId !== b.comparisonId ||
        a.pressure !== b.pressure || a.trace !== b.trace || a.noseRE !== b.noseRE || a.transitioning || b.transitioning ||
        a.moving || b.moving || start.featureId !== current.featureId || !current.available ||
        !(start.radius > 0) || !(current.radius > 0)) return false;
    if (a.experiment === 'pressure' && (!a.sunDirection || !b.sunDirection ||
        Math.hypot(...a.sunDirection.map((value,index)=>value-b.sunDirection![index])) > 1e-6)) return false;
    const delta = current.ship.map((value, index) =>
      (value - current.center[index]) / current.radius -
      (start.ship[index] - start.center[index]) / start.radius);
    return Math.hypot(...delta) <= .01;
  }
  if (SITE_INSTRUMENTS.includes(id)) {
    return current.available && current.aimed && current.visible && start.featureId === current.featureId;
  }
  if (REGION_INSTRUMENTS.includes(id)) {
    return start.region === current.region;
  }
  return start.featureId === current.featureId;
}
