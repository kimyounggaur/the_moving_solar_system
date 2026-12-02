import type { InstrumentId, WorldSample } from './types';

export const SCAN_MS: Record<InstrumentId, number> = {
  optical: 0, thermal: 800, radar: 1200, spectrometer: 1200, magnetometer: 1000, particle: 3000, gravity: 1200,
};
export const SITE_INSTRUMENTS: readonly InstrumentId[] = ['optical', 'thermal', 'radar', 'spectrometer'];
export const REGION_INSTRUMENTS: readonly InstrumentId[] = ['magnetometer', 'particle'];

export function sameAcquisition(id: InstrumentId, start: WorldSample, current: WorldSample) {
  if (start.bodyId !== current.bodyId || start.mode !== current.mode) return false;
  if (SITE_INSTRUMENTS.includes(id)) {
    return current.available && current.aimed && current.visible && start.featureId === current.featureId;
  }
  if (REGION_INSTRUMENTS.includes(id)) {
    return start.region === current.region;
  }
  return start.featureId === current.featureId;
}
