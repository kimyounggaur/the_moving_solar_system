export type MarsSeasonId = 'north-spring' | 'north-summer' | 'north-autumn' | 'north-winter';
export type MarsSeasonIndex = 0 | 1 | 2 | 3;
export type Hemisphere = 'north' | 'south';
export interface Vec3Like { x: number; y: number; z: number }
export interface MarsSeasonSample {
  sol: number; ls: number; season: MarsSeasonIndex; seasonId: MarsSeasonId;
  seasonStartSol: number; seasonLengthSols: number; seasonElapsedSols: number;
  sunDistanceKm: number; sunlightRatio: number; orbitSpeedKmS: number;
  subsolarLatDeg: number; polarNightEdgeDeg: number; northCapEdgeDeg: number; southCapEdgeDeg: number;
}
export interface MarsSeasonChange { millis: number; season: MarsSeasonIndex }
export interface MarsToday { millis: number; ls: number; season: MarsSeasonIndex; sol: number; next: MarsSeasonChange }
export const MARS_MODEL_VERSION: 'mars-v1';
export const CAP_RESIDUAL_EDGE_DEG: Readonly<Record<Hemisphere, number>>;
export const SEASON_IDS: readonly MarsSeasonId[];
export const MARS_SEASON_SOLS: readonly number[];
export const EARTH_SEASON_DAYS: readonly number[];
export const SEASON_START_SOLS: readonly number[];
export function seasonIndex(ls: number): MarsSeasonIndex;
export function capEdgeDeg(ls: number, hemisphere: Hemisphere): number;
export function marsSeasonSample(sol: number): MarsSeasonSample;
export function marsToday(millis: number): MarsToday;
export function nextSeasonChange(millis: number): MarsSeasonChange;
export function lsFromGeometry(axis: Vec3Like, position: Vec3Like, normal?: Vec3Like): number;
export const MARS_YEAR_SOLS: number;
export const SOL_SECONDS: number;
export const MARS_SIDEREAL_YEAR_DAYS: number;
export const MARS_ECCENTRICITY: number;
export const MARS_SEMI_MAJOR_KM: number;
export const MARS_OBLIQUITY_DEG: number;
export const MARS_IRRADIANCE_W_M2: number;
export const LS_PERIHELION_DEG: number;
export const LS_APHELION_DEG: number;
export const EARTH_ECCENTRICITY: number;
export const EARTH_LS_PERIHELION_DEG: number;
export const EARTH_YEAR_DAYS: number;
export const CAP_WINTER_EDGE_DEG: number;
export const TT_MINUS_UTC_SECONDS: number;
export function eccentricAnomaly(meanAnomaly: number, e: number): number;
export function lsAtFraction(fraction: number, e?: number, lsPerihelion?: number): number;
export function fractionAtLs(ls: number, e?: number, lsPerihelion?: number): number;
export function marsLs(sol: number): number;
export function solAtLs(ls: number): number;
export function seasonLengths(e: number, lsPerihelion: number, yearLength: number): number[];
export function sunDistanceKm(ls: number): number;
export function sunlightRatio(ls: number): number;
export function orbitSpeedKmS(ls: number): number;
export function subsolarLatitudeDeg(ls: number): number;
export function polarNightEdgeDeg(ls: number): number;
export function marsLsAtTime(millis: number): number;
