export type EscortAction = 'weigh' | 'front' | 'back' | 'watch';
export type EscortSide = 'front' | 'back';
export type EscortOutcome = 'deflected' | 'survey' | 'insufficient';
export type EscortCardSpot = 'peri' | 'outbound' | 'far';
export interface EscortCard { accord: 'early' | 'late'; spot: EscortCardSpot; side: EscortSide; strengthCms: number }
export interface EscortSetup { round: number; caseIndex: number; early: boolean; ships: 1 | 2; number: number | null }
export interface EscortCase { readonly id: string; readonly label: string; readonly offsetMin: number }
export interface EscortRound { readonly round: number; readonly diameterM: number; readonly cases: readonly EscortCase[] }
export interface EscortSegment {
  readonly id: number; readonly label: string;
  readonly days: number; readonly years: number;
  readonly remainingYears: number; readonly endRemainingYears: number;
  readonly startTime: number; readonly endTime: number; readonly durationSec: number;
  readonly startDistanceAU: number; readonly endDistanceAU: number;
  readonly sides: readonly EscortSide[]; readonly sensitivityMinPerMS2: number;
}
export interface EscortBand {
  center: number; low: number; high: number; overlapMin: number;
  probability: number; clear: boolean; status: 'clear' | 'impact' | 'possible';
  geometricProbability: number; geometricClear: boolean; estimated: boolean
}
export interface EscortRemaining {
  lateMin: number; earlyMin: number; lateNeedMin: number; earlyNeedMin: number; canClear: boolean
}
export interface EscortState {
  setup: EscortSetup; round: number; roundData: EscortRound; case: EscortCase;
  diameterM: number; massKg: number; actions: EscortAction[]; card: EscortCard | null;
  segmentIndex: number; complete: boolean; known: boolean; weighed: boolean; bandMin: number;
  band: EscortBand; blindMin: number; informedMin: number; cardMin: number;
  finalOffsetMin: number; startClear: boolean; outcome: EscortOutcome | null; canAutoPass: boolean;
  remaining: EscortRemaining;
}
export interface EscortActionChoice {
  id: EscortAction; enabled: boolean; reason: string; shiftMin: number; rangeMin: [number, number];
}
export interface EscortRewindChoice {
  id: 'early' | 'ships' | 'both'; setup: EscortSetup; earlyMin: number; lateMin: number;
  canClear: boolean; enabled: boolean
}
export interface EscortCardGate { allowed: boolean; reason: string }
export interface EscortCardPreview extends EscortCardGate {
  capCms: number; requiredCms: number; expectedMin: number; minShiftMin: number;
  maxShiftMin: number; actualMin: number; percent: number; minPerCms: number
}
export interface CometEscortRecord extends EscortSetup {
  version: 1; modelVersion: 'comet-escort-v1.1'; caseId: string; actions: EscortAction[];
  card: EscortCard | null; diameterM: number; weighed: boolean;
  bandBeforeMin: number; bandAfterMin: number; blindMin: number; informedMin: number;
  cardMin: number; finalOffsetMin: number; startClear: boolean; outcome: EscortOutcome;
}
export const MODEL_VERSION: 'comet-escort-v1.1';
export const RULER: Readonly<{ earthMin: number; beforeMin: number; afterMin: number; extentMin: number; measuredNeedMin: number; unmeasuredNeedMin: number }>;
export const COMET: Readonly<{ eccentricity: number; perihelionAU: number; aphelionAU: number; semiMajorAU: number; densityKgM3: number; periodYears: number; periodSec: number; modelPeriodSec: number; perihelionSpeedKms: number; aphelionSpeedKms: number; quadratureSpeedKms: number }>;
export const LASER: Readonly<{ thrustN: number; powerKw: number }>;
export const MASS_GUESS: Readonly<{ min: number; max: number }>;
export const IMPULSE: Readonly<{ cap: number; minFactor: number; maxFactor: number; actualFactor: number }>;
export const DUST_ZONE: Readonly<{ minRadius: number; maxRadius: number }>;
export const SEGMENTS: readonly EscortSegment[];
export const ROUNDS: readonly EscortRound[];
export const ACTIONS: readonly EscortAction[];
export const CARD_SPOTS: readonly Readonly<{ id: EscortCardSpot; label: string; minPerCms: number; sides: readonly EscortSide[] }>[];
export function massKg(diameterM: number): number;
export function escapeSpeedCms(diameterM: number): number;
export function dustRadius(activity: number): number;
export function activityAt(distanceAU: number): number;
export function weighingOrbit(diameterM: number): {radiusM: number; speedCms: number; periodHours: number};
export const NUMBERED: Readonly<{min: number; max: number; seed: number; cells: number}>;
export function numberedCase(round: number, number: number): EscortCase;
export function makeSetup(round?: number, caseIndex?: number, early?: boolean, ships?: 1|2, number?: number|null): EscortSetup;
export function segmentShiftMin(diameterM: number, segmentIndex: number, ships?: 1|2): number;
export function bandAt(center: number, width?: number): EscortBand;
export function derive(setup: EscortSetup, actions?: readonly EscortAction[], card?: EscortCard|null): EscortState;
export function actionChoices(setup: EscortSetup, actions?: readonly EscortAction[], card?: EscortCard|null): EscortActionChoice[];
export function rewindChoices(setup: EscortSetup): EscortRewindChoice[];
export function cardGate(setup: EscortSetup, actions: readonly EscortAction[], card?: EscortCard|null): EscortCardGate;
export function cardPreview(setup: EscortSetup, actions: readonly EscortAction[], card: EscortCard): EscortCardPreview;
export function periGate(setup: EscortSetup, actions: readonly EscortAction[]): { atPeri: boolean; narrowed: boolean; canClear: boolean; canAutoPass: boolean; rewinds: EscortRewindChoice[] };
export function makeRecord(setup: EscortSetup, actions: readonly EscortAction[], card?: EscortCard|null): CometEscortRecord;
export function replay(record: unknown): CometEscortRecord|null;

export type EscortRecordKind = 'survey'|'informed'|'blind'|'card';
export type EscortEvidenceProblem = 'invalid'|'needRound'|'needBlind'|'needInformed';
export interface EscortLegSide {
  needMin: number; allMin: number; skipMin: number; allCanClear: boolean; skipCanClear: boolean;
  legs: Array<{ index: number; amount: number }>;
}
export interface EscortLegOutlook {
  weighed: boolean; canClear: boolean; late: EscortLegSide; early: EscortLegSide;
  choices: Array<{ id: EscortAction; fatal: boolean; after: EscortRemaining }>;
}
export function legOutlook(setup: EscortSetup, actions?: readonly EscortAction[], card?: EscortCard|null): EscortLegOutlook|null;
export function lastOpenLeg(setup: EscortSetup, actions: readonly EscortAction[], card?: EscortCard|null): number|null;
export interface EscortEnsemble {
  points: Array<{ originalMin: number; currentMin: number; originalHit: boolean; hit: boolean }>;
  count: number; escaped: number; entered: number; overlapMin: number; probability: number;
}
export function ensemble(shift?: number): EscortEnsemble;
export function recordKind(record: CometEscortRecord): EscortRecordKind;
export function evidenceProblem(first: unknown, second: unknown): EscortEvidenceProblem|null;
