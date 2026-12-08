export type ResonanceId = '4:1' | '3:1' | '5:2' | '7:3' | '2:1' | '3:2';
export type GapId = '3:1' | '5:2' | '7:3';
export type BeltWorldId = 'ceres' | 'vesta';
export type SpectrumId = 'hed' | 'vesta' | 'ceres';
export type TrojanCamp = 'l4' | 'l5';
export interface Resonance { readonly id: ResonanceId; readonly p: number; readonly q: number; readonly role: 'edge' | 'gap' | 'group' }
export interface ResonanceSite extends Resonance { readonly aAU: number; readonly periodYears: number }
export interface BeltPoint { readonly index: number; readonly aAU: number; readonly phaseRad: number; readonly incRad: number; readonly nodeRad: number; readonly gap: GapId | null }
export interface BeltPosition { x: number; y: number; h: number; thetaRad: number }
export interface HistogramBar { fromAU: number; toAU: number; count: number }
export interface BeltWorld { readonly id: BeltWorldId; readonly aAU: number; readonly eccentricity: number; readonly inclinationDeg: number; readonly rotationHours: number; readonly dimsKm: readonly [number, number, number]; readonly massKg: number }
export interface WorldFacts { readonly id: BeltWorldId; readonly meanRadiusKm: number; readonly densityKgM3: number; readonly gravityMS2: number; readonly gravityOverEarth: number; readonly escapeSpeedMS: number; readonly flattening: number; readonly dropSeconds2m: number; readonly periodYears: number; readonly flightU: number }
export interface SpectrumBand { readonly center: number; readonly width: number; readonly depth: number }
export interface SpectrumModel { readonly id: SpectrumId; readonly base: number; readonly slope: number; readonly bands: readonly SpectrumBand[] }
export interface MassShares { readonly beltOverMoon: number; readonly ceresOverMoon: number; readonly vestaOverMoon: number; readonly ceresOverBelt: number; readonly vestaOverBelt: number }
export interface TrojanPoint { readonly index: number; readonly camp: TrojanCamp; readonly swingDeg: number; readonly swingAU: number; readonly phaseRad: number; readonly incRad: number; readonly nodeRad: number }
export interface TrojanPosition { x: number; y: number; h: number; lonDeg: number; radiusAU: number; offsetDeg: number }
export interface FlightAnchor { readonly au: number; readonly u: number; readonly periodSeconds: number }
export interface FlightPosition { x: number; y: number; z: number }
export interface ResonanceSnap { readonly aAU: number; readonly resonance: ResonanceId | null }

export const BELT_MODEL_VERSION: 'belt-v1';
export const AU_KM: number;
export const YEAR_DAYS: number;
export const EARTH_SPEED_KM_S: number;
export const EARTH_MOON_KM: number;
export const EARTH_GRAVITY_M_S2: number;
export const MOON_GRAVITY_M_S2: number;
export const MOON_MASS_KG: number;
export const G_SI: number;
export const JUPITER_A_AU: number;
export const JUPITER_PERIOD_YEARS: number;
export const JUPITER_MASS_KG: number;
export const SUN_MASS_KG: number;
export const JUPITER_MASS_RATIO: number;
export const BELT_INNER_AU: number;
export const BELT_OUTER_AU: number;
export const BELT_THICKNESS_AU: number;
export const BELT_COUNT_RANGE: readonly [number, number];
export const BELT_COUNT_MID: number;
export const CERES_BELT_MASS_FRACTION: number;
export const BELT_DEFAULT_SEED: number;
export const TROJAN_DEFAULT_SEED: number;
export const TROJAN_OFFSET_DEG: number;
export const LINE_AU: readonly number[];
export const FLIGHT_ANCHORS: { readonly mars: FlightAnchor; readonly jupiter: FlightAnchor };
export const FLIGHT_U_PER_AU: number;
export const RESONANCES: readonly Resonance[];
export const GAP_HALF_WIDTH_AU: Readonly<Record<GapId, number>>;
export const BELT_WORLDS: Readonly<Record<BeltWorldId, BeltWorld>>;
export const SPECTRUM_WAVELENGTHS: readonly number[];
export const SPECTRA: Readonly<Record<SpectrumId, SpectrumModel>>;
export const DEEP_BAND_DEPTH: number;

export function wrapDeg(deg: number): number;
export function separationDeg(a: number, b: number): number;
export function periodYears(aAU: number): number;
export function meanMotionDegPerYear(aAU: number): number;
export function orbitSpeedKmS(aAU: number): number;
export function sweptDeg(aAU: number, years: number): number;
export function lineAngles(years: number): number[];
export function auToFlightU(aAU: number): number;
export function flightPeriodSeconds(aAU: number): number;
export function beltAreaAU2(): number;
export function beltVolumeAU3(): number;
export function meanSpacingKm(count: number, dims?: 2 | 3): number;
export function crossingCount(count: number, radiusKm?: number): number;
export function nearestExpectedKm(count: number, rank?: number): number;
export function trueScalePixels(diameterKm: number, pixelsPerAU: number): number;
export function beltMassKg(): number;
export function massShares(): MassShares;
export function resonanceAU(p: number, q: number): number;
export function resonancePeriodYears(p: number, q: number): number;
export function resonanceById(id: ResonanceId): ResonanceSite;
export function gapAt(aAU: number): GapId | null;
export function snapToResonance(aAU: number, toleranceAU?: number): ResonanceSnap;
export function synodicYears(aAU: number): number;
export function meetingStepDeg(aAU: number): number;
export function meetingLongitudes(aAU: number, n?: number): number[];
export function meetingSites(longitudes: readonly number[], toleranceDeg?: number): number;
export function largestGapDeg(longitudes: readonly number[]): number;
export function beltDistribution(options?: { count?: number; seed?: number }): readonly BeltPoint[];
export function beltPosition(point: BeltPoint, years: number): BeltPosition;
export function dotsOnPath(points: readonly BeltPoint[], years: number, halfWidthAU: number): number;
export function beltFlightPosition(point: BeltPoint, simSeconds: number): FlightPosition;
export function histogram(points: readonly BeltPoint[], options?: { min?: number; max?: number; binWidth?: number; withGaps?: boolean }): HistogramBar[];
export function meanRadiusKm(dimsKm: readonly [number, number, number]): number;
export function dropSeconds(gravityMS2: number, heightM?: number): number;
export function worldFacts(id: BeltWorldId): WorldFacts;
export function spectrumValues(id: SpectrumId): number[];
export function deepBands(id: SpectrumId): number[];
export function sharedBands(a: SpectrumId, b: SpectrumId, toleranceMicrometers?: number): number;
export function jupiterLongitudeDeg(years: number): number;
export function trojanLibrationYears(): number;
export function trojanCenterDeg(years: number, camp: TrojanCamp): number;
export function trojanDistribution(options?: { count?: number; seed?: number }): readonly TrojanPoint[];
export function trojanPosition(point: TrojanPoint, years: number): TrojanPosition;
export function trojanCampOffsetDeg(points: readonly TrojanPoint[], years: number, camp: TrojanCamp): number;
export function trojanFlightPosition(point: TrojanPoint, simSeconds: number): FlightPosition;
export function trojanTriangleAU(): { readonly sunJupiter: number; readonly sunCamp: number; readonly jupiterCamp: number };
