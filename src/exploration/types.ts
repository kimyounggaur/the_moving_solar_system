import type { SunRotationMeasurement } from './sunRotation';
import type { MarsSunsetMeasurement } from './marsSunset';
import type { IoVolcanoMeasurement } from './ioVolcano';
import type { TitanRainMeasurement } from './titanRain';
import type { JupiterMagneticMeasurement } from './jupiterMagnetic';
import type { VenusPhaseMeasurement, VenusPhasesMeasurement } from './venusPhases';
import type { PlanetDayMeasurement } from './planetDay';
import type { MercuryDayMeasurement } from './mercuryDay';
import type { VenusDayMeasurement } from './venusDay';
export type Vec3 = readonly [number, number, number];
export type PressureLevel = 'normal' | 'high';
export type BoundaryRegion = 'inside' | 'edge' | 'outside';
export type EarthLessonSettings = {
  experiment:'inclination'|'pressure'; trace:boolean; pressure:PressureLevel;
  comparisonId:string; sunDirection?:Vec3;
};
export type EarthLessonWorld = EarthLessonSettings & {
  noseRE:number; previousPressure?:PressureLevel; transitioning:boolean; moving?:boolean;
};
type EarthMagneticBase = {
  modelVersion:'earth-mag-lesson-v1'; siteId:string|null; shipRE:Vec3; radiusRE:number;
};
export type EarthMagneticMeasurement = EarthMagneticBase & (
  { experiment:'inclination'; magLatitudeDeg:number; magLongitudeDeg:number|null; inclinationDeg:number; fieldRelative:Vec3 } |
  { experiment:'pressure'; pressureLevel:PressureLevel; boundaryRE:number; boundaryRegion:BoundaryRegion; sunDirection:Vec3; comparisonId:string }
);
export type InstrumentId = 'optical' | 'thermal' | 'radar' | 'spectrometer' | 'magnetometer' | 'particle' | 'gravity';
export type CameraMode = 1 | 2 | 3 | 4;
export type EvidenceKind = 'education_model' | 'physical_calculation' | 'public_observation' | 'hypothesis_reconstruction';
export type SourceCard = { id: string; title: string; provider: string; url: string; description: string; kind: EvidenceKind; observedAt?: string };
export type Feature = { id: string; name: string; direction: Vec3; asset?: string; tags: readonly string[]; sourceIds: readonly string[] };
export type Body = { id: string; name: string; radius: number; orbit: number; period: number; parentId?: string; model?: string; texture?: string; color: number; instruments: readonly InstrumentId[]; features: readonly Feature[]; gm?: number; physicalRadius?: number; gaseous?: boolean };
export type Axes = { forward: number; turn: number; lift: number };
export type WorldSample = {
  bodyId: string; featureId: string | null; ship: Vec3; camera: Vec3; center: Vec3; sun: Vec3;
  surfaceDistance: number; radius: number; time: number; aimed: boolean; visible: boolean; mode: CameraMode;
  region: string; available: boolean;
  viewKind?: 'flight' | 'fixed';
  /** World-space outward normal of the selected physical surface point. */
  targetNormal?: Vec3;
  /** Authoritative runtime snapshot of the active Earth classroom experiment. */
  earthLesson?: EarthLessonWorld;
};
export type Settings = { zoom: number; exposure: number; focus: 'near' | 'auto' | 'far'; hypothesis: boolean; globalField: boolean; height: number; earthLesson?: EarthLessonSettings };
export type Measurement = { title: string; kind: EvidenceKind; summary: string; unit: string; labels: readonly string[]; values: readonly (number | null)[]; range?: readonly [number, number]; sourceIds: readonly string[]; details: readonly {label: string; value: string}[]; scenario: string;
  series?: readonly { name: string; unit: string; values: readonly (number | null)[] }[];
  quality?: 'valid' | 'missing' | 'saturated';
  experiment?: { initialSpeed: number; vacuum: boolean; dropTime: number; height: number };
  boundarySide?: 'day' | 'night';
  arrokoth?: {modelVersion:string;view:'end'|'side';captureMode:'webgl'|'preset-image';axisAlignment:number;centerSeparationOverWidth:number;frameValid:boolean;cameraPosition:number[];frameRatio:number;margins:number[];imageSha256?:string};
  earthMagnetic?: EarthMagneticMeasurement;
  marsSunset?: MarsSunsetMeasurement;
  ioVolcano?: IoVolcanoMeasurement;
  titanRain?: TitanRainMeasurement;
  jupiterMagnetic?: JupiterMagneticMeasurement;
  sunRotation?: SunRotationMeasurement;
  venusPhases?: VenusPhaseMeasurement | VenusPhasesMeasurement;
  planetDay?: PlanetDayMeasurement;
  mercuryDay?: MercuryDayMeasurement;
  venusDay?: VenusDayMeasurement;
};
export type Observation = {
  id: string; createdAt: string; bodyId: string; featureId: string | null; instrument: InstrumentId; world: WorldSample;
  settings: Settings; measurement: Measurement; photo?: Blob; note?: string; evidenceIds: readonly string[];
  schemaVersion?: number; sourceCatalogVersion?: string; sourcesAtCapture?: readonly SourceCard[];
};
export type MissionId = 'arrokoth-shape' | 'rings' | 'magnetosphere' | 'io' | 'ice' | 'gravity' | 'earth-inclination' | 'earth-pressure' | 'titan-cycle' | 'jupiter-io-footprint' | 'sun-rotation' | 'venus-phases' | 'mercury-day' | 'venus-day' | 'inner-planet-thermal' | 'venus-heat';
export type Mission = { id: MissionId; title: string; prompt: string; options: readonly string[]; answer: number };
export type FlightController = {
  dispose(): void; setTarget(id: string): void; setMode(mode: CameraMode): void; approach(featureId?: string): void;
  aim(featureId: string): void; setAxes(axes: Axes): void; setInstrument(id: InstrumentId | null, settings: Settings): void;
  replayHypothesis(): void; cancelHypothesis(): void; startGravityExperiment?(durationSeconds?: number): void; cancelGravityExperiment?(): void; sample(): WorldSample; capture(): Promise<Blob | undefined>; shutter?(): void; setPaused(paused: boolean): void; setSuspended?(suspended: boolean): void;
};
