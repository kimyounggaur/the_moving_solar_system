export type Action = 'weigh' | 'front' | 'back' | 'watch';
export type Round = 1 | 2 | 3 | 4;
export type Side = 'front' | 'back';
export type Spot = 'peri' | 'departure' | 'far';
export type Outcome = 'clear' | 'observed' | 'insufficient';
export type CaseId = '가' | '나' | '다' | '라';
export interface Preparation { round: Round; caseIndex: number; early: boolean; ships: 1 | 2 }
export interface Card { accord: 'early' | 'late'; spot: Spot; side: Side; strengthCms: number }
export interface EscortRecord {
  version: 1; modelVersion: 'comet-escort-v1'; round: Round; caseId: CaseId; caseIndex: number;
  early: boolean; ships: 1 | 2; actions: Action[]; card: Card | null; diameterM: number;
  weighed: boolean; bandBeforeMin: 2 | 28; bandAfterMin: 2; blindMin: number; informedMin: number;
  cardMin: number; finalOffsetMin: number; startClear: boolean; outcome: Outcome;
}
export interface Segment {
  readonly id: number; readonly label: string; readonly startTime: number; readonly endTime: number;
  readonly durationSeconds: number; readonly allowedSides: readonly Side[];
  readonly startYears: number; readonly endYears: number; readonly lengthYears: number;
  readonly speedKmS: number; readonly accelerationCoefficient: number;
}
export interface RoundDefinition { readonly id: Round; readonly diameterM: number; readonly cases: readonly { readonly id: CaseId; readonly offsetMin: number }[] }
export interface Capacity { early: boolean; ships: 1 | 2; frontMin: number; backMin: number; needFrontMin: number; needBackMin: number; possible: boolean }
export interface CardGate { allowed: boolean; reason: string }
export interface CardPreview extends CardGate {
  limitCms: number; maxCms: number; requiredCms: number; coefficientMin: number; expectedMin: number;
  minMin: number; maxMin: number; actualMin: number; percent: number; projectedOffsetMin: number; clear: boolean;
}
export interface WeighOrbit { distanceM: number; speedCms: number; periodHours: number }
export interface EscortState {
  prep: Preparation; round: Round; caseIndex: number; caseId: CaseId; diameterM: number; massKg: number;
  weighed: boolean; informed: boolean; bandBeforeMin: 2 | 28; bandAfterMin: 2 | 28;
  blindMin: number; informedMin: number; cardMin: number; finalOffsetMin: number; startClear: boolean;
  outcome: Outcome | null; phase: 'result' | 'peri' | 'choose'; nextIndex: number; actions: Action[]; card: Card | null;
  centerMin: number; widthMin: 2 | 28; probability: number; clear: boolean; classification: 'clear' | 'hit' | 'possible';
  lowerMin: number; upperMin: number; riskBefore: number; weighOrbit: WeighOrbit;
  options: { current: Capacity; rewinds: (Capacity & {id: 'early' | 'two' | 'both'})[] };
  needsMore: boolean; autoWatch: boolean;
  allowedActions: {id: Action; enabled: boolean; reason: string; deltaMin: number; known: boolean; blind: boolean}[];
}
export const MODEL_VERSION: 'comet-escort-v1';
export const RULER: Readonly<{earthMin: 7; blindWidthMin: 28; informedWidthMin: 2; knownRequiredMin: 4.5; blindRequiredMin: 17.5; extentMin: 26}>;
export const COMET: Readonly<{eccentricity: number; perihelionAU: number; semimajorAU: number; aphelionAU: number; densityKgM3: number; periodYears: number; periodSeconds: number; modelPeriodSeconds: number}>;
export const LASER: Readonly<{thrustN: number; powerKW: number}>;
export const MASS_GUESS: Readonly<{min: number; max: number}>;
export const DUST_ZONE: Readonly<{minFactor: number; maxFactor: number}>;
export const IMPULSE: Readonly<{escapeFraction: number; lower: number; upper: number; actualFactor: number}>;
export const SEGMENTS: readonly Segment[];
export const ROUNDS: readonly RoundDefinition[];
export function dustRadiusFactor(activity: number): number;
export function massFor(diameterM: number): number;
export function weighOrbit(diameterM: number): WeighOrbit;
export function limitCmsFor(diameterM: number): number;
export function laserShiftMin(diameterM: number, index: number, ships?: 1 | 2): number;
export function impulseCoefficientMin(spot: Spot): number;
export function initialize(round?: Round, caseIndex?: number, early?: boolean, ships?: 1 | 2): Preparation;
export function laserCapacity(diameterM: number, ships: 1 | 2, fromIndex: number, centerMin: number, early?: boolean): Capacity;
export function derive(prep: Preparation, actions?: readonly Action[], card?: Card | null): EscortState;
export function cardGate(prep: Preparation, actions: readonly Action[]): CardGate;
export function cardPreview(prep: Preparation, actions: readonly Action[], input: Card): CardPreview;
export function makeRecord(prep: Preparation, actions: readonly Action[], card?: Card | null): EscortRecord;
export function replay(record: unknown): EscortRecord | null;
