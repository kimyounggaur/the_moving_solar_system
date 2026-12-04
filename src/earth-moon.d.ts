export type MoonPhaseId =
  | 'new' | 'waxing-crescent' | 'first-quarter' | 'waxing-gibbous'
  | 'full' | 'waning-gibbous' | 'last-quarter' | 'waning-crescent';

export interface MoonPhaseSample {
  day: number;
  cycleDay: number;
  elongationDeg: number;
  litFraction: number;
  earthLitFraction: number;
  waxing: boolean;
  phase: MoonPhaseId;
  riseHour: number;
  transitHour: number;
  setHour: number;
  nightVisibleHours: number;
  nearSideLocalHour: number;
  antiSolarDeg: number;
  direction: { x: number; y: number };
}

export const EARTH_MOON_MODEL_VERSION: 'earth-moon-v1';
export const SIDEREAL_MONTH_DAYS: number;
export const SIDEREAL_YEAR_DAYS: number;
export const SYNODIC_MONTH_DAYS: number;
export const LUNAR_DAY_HOURS: number;
export const MOON_DISTANCE_KM: number;
export const MOON_RADIUS_KM: number;
export const EARTH_RADIUS_KM: number;
export const MOON_NEAR_SIDE_YAW: number;

export function cycleDay(day: number): number;
export function elongationDeg(day: number): number;
export function dayOfElongation(elongation: number): number;
export function litFraction(elongation: number): number;
export function earthLitFraction(elongation: number): number;
export function moonRiseHour(elongation: number): number;
export function moonTransitHour(elongation: number): number;
export function moonSetHour(elongation: number): number;
export function nightVisibleHours(elongation: number): number;
export function nearSideLocalHour(elongation: number): number;
export function antiSolarSeparationDeg(elongation: number): number;
export function apparentDiameterDeg(radiusKm: number, distanceKm: number): number;
export function moonDirection(elongation: number): { x: number; y: number };
export function moonPhaseId(elongation: number): MoonPhaseId;
export function moonPhaseSample(day: number): MoonPhaseSample;
