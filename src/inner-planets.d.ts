export type InnerPlanetId = 'mercury' | 'venus';
export type PlanetId = InnerPlanetId | 'earth';
export type LocalTime = 'noon' | 'midnight' | 'sunrise' | 'sunset' | 'day' | 'night';
export type Apparition = 'evening' | 'morning' | 'hidden';

export interface InnerPlanet {
  readonly id: PlanetId;
  readonly name: string;
  readonly a: number;             // 궤도 긴반지름 (천문단위)
  readonly e: number;             // 실제 이심률
  readonly dayModelE: number;     // 하루 수업에서 쓰는 이심률
  readonly yearDays: number;
  readonly rotationDays: number;  // 별 기준 자전 주기. 음수면 거꾸로 돈다
  readonly radiusKm: number;
  readonly bondAlbedo: number;
  readonly irradiance: number;    // W/m²
  readonly blackBodyK: number;
  readonly meanK: number;
  readonly dayK?: number;
  readonly nightK?: number;
}

export const INNER_PLANETS_MODEL: 'inner-planets-v1';
export const AU_KM: number;
export const SUN_RADIUS_KM: number;
export const STEFAN_BOLTZMANN: number;
export const VENUS_CLOUD_LAP_DAYS: number;
export const HIDDEN_ELONGATION_DEG: number;
export const INNER_PLANETS: Readonly<Record<PlanetId, InnerPlanet>>;

export interface EarthViewSample {
  planetId: InnerPlanetId; day: number; cycleDay: number; periodDays: number; thetaDeg: number;
  x: number; y: number; distanceAU: number; distanceKm: number;
  elongationDeg: number; phaseAngleDeg: number; litFraction: number; diameterArcsec: number;
  brightness: number; apparition: Apparition;
}
export interface EarthViewKeyDays {
  periodDays: number; superior: number; greatestEast: number; brightestEast: number | null;
  inferior: number; brightestWest: number | null; greatestWest: number; greatestElongationDeg: number;
}
export interface OrbitState {
  day: number; orbits: number; meanAnomaly: number; trueAnomaly: number;
  r: number; x: number; y: number; rate: number;
}
export interface PlanetDaySample {
  planetId: PlanetId; day: number; flagLongitudeDeg: number;
  orbits: number; rotations: number; solarDays: number;
  r: number; x: number; y: number; trueAnomalyDeg: number; spinDeg: number;
  hourAngleDeg: number; altitudeDeg: number; isDay: boolean; rising: boolean; sunSide: 'east' | 'west';
  hourAngleRateDegPerDay: number; retrograde: boolean; localTime: LocalTime;
  sunDiameterDeg: number; cloudLaps: number;
}
export interface HeatSteps {
  planetId: PlanetId; distanceOnlyK: number; reflectedModelK: number; blackBodyK: number; meanK: number;
  greenhouseK: number; dayK: number | null; nightK: number | null;
}

export function synodicDays(planetId: InnerPlanetId): number;
export function solarDayDays(planetId: PlanetId): number;
export function earthViewSample(planetId: InnerPlanetId, day: number): EarthViewSample;
export function earthViewKeyDays(planetId: InnerPlanetId): EarthViewKeyDays;
export function solveKepler(meanAnomaly: number, e: number): number;
export function orbitState(planetId: PlanetId, day: number, e?: number): OrbitState;
export function planetDaySample(planetId: PlanetId, day: number, flagLongitudeDeg?: number): PlanetDaySample;
export function heatSteps(planetId: PlanetId): HeatSteps;
