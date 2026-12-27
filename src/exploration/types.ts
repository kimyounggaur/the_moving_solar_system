import type { CometEscortRecord } from '../comet-escort/escort-core.js';
import type { JupiterSystemMeasurement } from './jupiterSystem';
import type { SurfaceResult } from './mars-surface/instruments';
import type { AsteroidBeltMeasurement } from './asteroidBelt';
import type { DeimosLightingMeasurement } from './deimosLighting';
import type { MarsMoonsMeasurement } from './marsMoons';
import type { MoonPhasesMeasurement } from './moonPhases';
import type { MarsSeasonsMeasurement } from './marsSeasons';
import type { MarsSunsetMeasurement } from './marsSunset';
import type { IoVolcanoMeasurement } from './ioVolcano';
import type { TitanRainMeasurement } from './titanRain';
import type { JupiterMagneticMeasurement } from './jupiterMagnetic';
import type { PhobosPhotoEvidence } from './phobos-native-capture';
import type { DeimosPhotoEvidence } from './deimos-native-capture';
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
export type LandingMeasurement = {
  terrain?: Pick<import('../landing/remaster/contracts').GroundSnapshot,
    'siteId'|'mapId'|'mapVersion'|'terrainVersion'|'seed'|'evidence'|'sourceIds'> & {label:string};
  site: string; latitude: number; longitude: number;
  bodyId?: string; siteId?: string; method?: '역추진' | '대기 제동' | '접안';
  speed: number; elapsed: number; result: 'soft' | 'rough'; usedAuto: boolean; rescues: number;
  gravity: number; dropTime: number; earthDiameter?: number; earthElevation?: number;
};
export type Measurement = { title: string; kind: EvidenceKind; summary: string; unit: string; labels: readonly string[]; values: readonly (number | null)[]; range?: readonly [number, number]; sourceIds: readonly string[]; details: readonly {label: string; value: string}[]; scenario: string;
  series?: readonly { name: string; unit: string; values: readonly (number | null)[] }[];
  quality?: 'valid' | 'missing' | 'saturated';
  experiment?: { initialSpeed: number; vacuum: boolean; dropTime: number; height: number };
  boundarySide?: 'day' | 'night';
  arrokoth?: {modelVersion:string;view:'end'|'side';captureMode:'webgl'|'preset-image';axisAlignment:number;centerSeparationOverWidth:number;frameValid:boolean;cameraPosition:number[];frameRatio:number;margins:number[];imageSha256?:string;
    navigationMode?:'continuous-flight'; navigationSessionId?:string; travelMode?:'direct'|'warp'; lod?:'low'|'high';
    cameraQuaternion?:readonly number[]; projectionMatrix?:readonly number[];
    modelMatrix?:readonly number[]; captureSize?:readonly [number,number];
  };
  phobos?: PhobosPhotoEvidence;
  deimos?: DeimosPhotoEvidence;
  earthMagnetic?: EarthMagneticMeasurement;
  marsSunset?: MarsSunsetMeasurement;
  marsSeasons?: MarsSeasonsMeasurement;
  moonPhases?: MoonPhasesMeasurement;
  marsMoons?: MarsMoonsMeasurement;
  deimosLighting?: DeimosLightingMeasurement;
  ioVolcano?: IoVolcanoMeasurement;
  titanRain?: TitanRainMeasurement;
  venusProbe?: import('./venus-probe/measurement').VenusProbeMeasurement;
  jupiterMagnetic?: JupiterMagneticMeasurement;
  asteroidBelt?: AsteroidBeltMeasurement;
  jupiterSystem?: JupiterSystemMeasurement;
  surface?: import('../surface/core/records').SurfaceObservation;
  /** Read-only compatibility field for Jezero observations saved before surface v2. */
  marsSurface?: SurfaceResult;
  solarTime?: import('./solarTimeEvidence').SolarTimeMeasurement;
  landing?: LandingMeasurement;
  probeLanding?: import('../surface/ui/landing-journal').ProbeLandingMeasurement;
  cometEscort?: CometEscortRecord;
  landingDescent?: { pressureBar:number; elapsed:number; site:string };
};
export type Observation = {
  id: string; createdAt: string; bodyId: string; featureId: string | null; instrument: InstrumentId; world: WorldSample;
  settings: Settings; measurement: Measurement; photo?: Blob; note?: string; evidenceIds: readonly string[];
  schemaVersion?: number; sourceCatalogVersion?: string; sourcesAtCapture?: readonly SourceCard[];
};
export type BeltMissionId = 'belt-crossing' | 'kirkwood-gap' | 'vesta-meteorite' | 'jupiter-trojans' | 'dimorphos-deflection';
export type JovianMissionId = 'laplace-resonance' | 'light-travel-time' | 'jupiter-cloud-day' | 'jupiter-oblate' | 'jupiter-ring-glow';
export type MissionId = 'comet-measure-first' | import('./probe-landing-mission-copy').ProbeLandingMissionId | import('../surface/core/records').SurfaceMissionId | 'venus-three-layers' | import('./solarTimeEvidence').SolarTimeId | JovianMissionId | BeltMissionId | 'arrokoth-shape' | 'rings' | 'magnetosphere' | 'io' | 'ice' | 'gravity' | 'earth-inclination' | 'earth-pressure' | 'titan-cycle' | 'jupiter-io-footprint' | 'moon-phases' | 'mars-seasons';
export type Mission = { id: MissionId; title: string; prompt: string; options: readonly string[]; answer: number; bigQuestion?: string };
export type FlightController = {
  dispose(): void; setTarget(id: string): void; setMode(mode: CameraMode): void; approach(featureId?: string): void;
  aim(featureId: string): void; setAxes(axes: Axes): void; setInstrument(id: InstrumentId | null, settings: Settings): void;
  replayHypothesis(): void; cancelHypothesis(): void; startGravityExperiment?(durationSeconds?: number): void; cancelGravityExperiment?(): void; sample(): WorldSample; capture(): Promise<Blob | undefined>; shutter?(): void; setPaused(paused: boolean): void; setSuspended?(suspended: boolean): void;
};
