import type { Measurement, Observation, Vec3 } from '../../exploration/types';
import type { SurfaceResult } from '../../exploration/mars-surface/instruments';
import type { VehicleKind } from '../cards/types';

export const MARS_CLASSROOM = {
  schema: 2, bodyId: 'mars', siteId: 'jezero-classroom', vehicle: 'wheeled',
} as const;

export type SurfaceConclusionInput = {
  recordIds: string[];
  citedRecordId: string;
  observed: string;
  interpretation: string;
  question?: string;
};
export type SurfaceConclusion = SurfaceConclusionInput & { completedAt: string };
export type SurfaceRunV2 = {
  id: string;
  schema: 2;
  bodyId: string;
  siteId: string;
  vehicle: VehicleKind;
  mapId: string;
  mapVersion: number;
  mode: 'guided' | 'free';
  poseM: Vec3;
  headingDeg: number;
  camera: string;
  goal: string;
  revision: number;
  updatedAt: string;
  conclusion?: SurfaceConclusion;
};

export type MarsRun = SurfaceRunV2 & typeof MARS_CLASSROOM & {
  camera: 'rear' | 'mast' | 'top';
  goal: 'A' | 'B' | 'C' | 'journal';
};
type MarsRunV1 = Omit<MarsRun, keyof typeof MARS_CLASSROOM> & { schema?: 1 };
export type MarsDraft = {
  id: string;
  bodyId: 'mars';
  runId: string;
  revision: number;
  updatedAt: string;
  kind: SurfaceResult['kind'];
  result?: SurfaceResult;
  photo?: Blob;
  payload?: unknown;
};
export type ExpeditionRun = SurfaceRunV2 & {
  landingSurface?: import('../../landing/remaster/contracts').SurfaceArrival;
  elapsed: number;
  completed: string[];
  state?: unknown;
};
export type Sample = {
  kind: string;
  title: string;
  summary: string;
  value?: number;
  unit?: string;
  condition?: number;
  vacuum?: boolean;
  photo?: Blob;
  taskId?: string;
  terrain?: {label:string; sourceIds:readonly string[]; kind:'education_model'|'public_observation'|'mixed'};
};
export type SurfaceObservation = {
  schema: 2;
  bodyId: string;
  siteId: string;
  vehicle: VehicleKind;
  runId: string;
  mapId: string;
  mapVersion: number;
} & (
  | { format: 'jezero'; result: SurfaceResult }
  | { format: 'experiment'; elapsed: number; poseM: Vec3; headingDeg: number; result: Omit<Sample, 'photo'> }
);

export function validRunBase(row: SurfaceRunV2): boolean {
  return Boolean(row?.id && row.schema === 2 && row.bodyId && row.siteId && row.mapId
    && Number.isInteger(row.mapVersion) && row.mapVersion > 0
    && ['wheeled','hopper','rotor','lander','probe'].includes(row.vehicle)
    && ['guided','free'].includes(row.mode) && typeof row.camera === 'string' && typeof row.goal === 'string'
    && Array.isArray(row.poseM) && row.poseM.length === 3 && row.poseM.every(Number.isFinite)
    && Number.isFinite(row.headingDeg) && typeof row.updatedAt === 'string'
    && Number.isInteger(row.revision) && row.revision >= 0);
}

// Only records without a schema (or with schema 1) belong to the original Mars screen.
// Never stamp a malformed record for another body as Mars.
export function readMarsRun(row: MarsRunV1 | MarsRun): MarsRun | undefined {
  if (!row) return;
  if (row.schema === 2) {
    if (row.bodyId !== 'mars' || row.siteId !== MARS_CLASSROOM.siteId || row.vehicle !== 'wheeled') return;
    return row;
  }
  if ((row.schema != null && row.schema !== 1) || 'bodyId' in row && row.bodyId !== 'mars') return;
  return { ...row, ...MARS_CLASSROOM };
}

export function readMarsDraft(row: MarsDraft | Omit<MarsDraft,'bodyId'>): MarsDraft | undefined {
  if (!row || 'bodyId' in row && row.bodyId !== 'mars') return;
  return { ...row, bodyId:'mars' };
}

export function sameRun(a: SurfaceRunV2, b: SurfaceRunV2): boolean {
  return a.id === b.id && a.bodyId === b.bodyId && a.siteId === b.siteId
    && a.mapId === b.mapId && a.mapVersion === b.mapVersion && a.mode === b.mode;
}

export function marsObservation(result: SurfaceResult): SurfaceObservation {
  return { ...MARS_CLASSROOM, format:'jezero', runId:result.runId, mapId:result.mapId, mapVersion:result.mapVersion, result };
}

export function marsResult(measurement: Measurement | undefined): SurfaceResult | undefined {
  if (measurement?.marsSurface) return measurement.marsSurface;
  const s = measurement?.surface;
  return s?.format === 'jezero' && s.bodyId === 'mars' && s.siteId === MARS_CLASSROOM.siteId
    && s.result?.runId === s.runId && s.result?.mapId === s.mapId && s.result?.mapVersion === s.mapVersion
    ? s.result : undefined;
}

// The alias is exposed only to old UI consumers. New IndexedDB rows use a single field.
export function readObservation(record: Observation): Observation {
  if (record.bodyId !== 'mars') return record;
  const result = marsResult(record.measurement);
  if (!result) return record;
  return { ...record, measurement: { ...record.measurement, surface:record.measurement.surface ?? marsObservation(result), marsSurface:result } };
}

export function forStorage(record: Observation): Observation {
  if (record.bodyId !== 'mars' || !record.measurement?.marsSurface) return record;
  const {marsSurface, ...measurement} = record.measurement;
  return { ...record, measurement: { ...measurement, surface:measurement.surface ?? marsObservation(marsSurface) } };
}

export const SURFACE_MISSIONS = [
  {
    id:'surface-bump-compare', kind:'bump', title:'바퀴가 뜨는 순간',
    prompt:'두 천체에서 같은 속도로 둔덕을 넘었을 때 접지가 어떻게 달라졌나요?',
    options:['중력이 약할수록 낮은 속도에서도 바퀴가 떠요.','천체에 관계없이 항상 같은 속도에서 떠요.','중력이 강할수록 더 쉽게 떠요.'],answer:0,
  },
  {
    id:'surface-dust-compare', kind:'dust', title:'흙 알갱이의 비행',
    prompt:'두 천체에서 같은 속도로 흙을 던지세요. 중력과 공기 저항이 거리에 어떤 영향을 줄까요?',
    options:['공기가 짙을수록 멀리 날아가요.','중력이 약하고 공기 저항이 작을수록 멀리 날아가요.','같은 속도로 던지면 언제나 거리가 같아요.'],answer:1,
  },
  {
    id:'surface-hop-compare', kind:'hop', title:'얼마나 오래 떠 있을까?',
    prompt:'초기 속도를 맞춰 두 천체에서 제자리로 뛰세요. 비행 시간과 중력의 관계는 무엇인가요?',
    options:['중력이 강할수록 오래 떠 있어요.','초기 속도만 같으면 착지 시간도 같아요.','중력이 약할수록 오래 떠 있어요.'],answer:2,
  },
  {
    id:'surface-flight-compare', kind:'flight', title:'회전익을 띄우는 힘',
    prompt:'두 천체에서 같은 크기의 회전익을 시험하세요. 어느 조건에서 날기 더 쉬울까요?',
    options:['공기가 짙고 중력이 약한 곳이에요.','공기가 없는 진공에서 가장 잘 떠요.','중력이 강할수록 적은 힘으로 떠요.'],answer:0,
  },
  {
    id:'surface-delay-compare', kind:'delay', title:'명령은 언제 도착할까?',
    prompt:'두 천체에서 명령이 도착하기까지 걸리는 시간을 재세요. 왜 차이가 날까요?',
    options:['탐사선의 크기에 따라 전파 속력이 바뀌어요.','전파가 빛의 속력으로 이동해서 거리가 멀수록 오래 걸려요.','천체까지의 거리에 관계없이 즉시 도착해요.'],answer:1,
  },
] as const;

export type SurfaceMissionId = typeof SURFACE_MISSIONS[number]['id'];
export function surfaceMission(id:string) {
  return SURFACE_MISSIONS.find(m => m.id === id);
}
export function surfaceCandidate(record:Observation,kind:string) {
  const data = record.measurement?.surface;
  return data?.schema === 2 && data.format === 'experiment' && data.bodyId === record.bodyId
    && data.runId && data.siteId && data.result?.kind === kind && record.measurement.scenario === 'surface-v2'
    && (kind === 'flight' && data.result.vacuum === true ||
      typeof data.result.value === 'number' && Number.isFinite(data.result.value) && data.result.value >= 0)
    ? data.result : undefined;
}
function compare(kind:string) {
  return (a:Observation,b:Observation):string|null => {
    const x=surfaceCandidate(a,kind), y=surfaceCandidate(b,kind);
    if (!x || !y || a.bodyId === b.bodyId) return '서로 다른 천체에서 같은 실험을 한 기록 두 개를 고르세요.';
    if (x.unit !== y.unit) return '같은 단위로 잰 두 기록을 고르세요.';
    if (kind === 'flight' && x.vacuum && y.vacuum) return '공기가 있는 천체의 날개 시험도 하나 골라 주세요.';
    if (kind !== 'delay' && (typeof x.condition !== 'number' || x.condition <= 0 || !Number.isFinite(x.condition) || x.condition !== y.condition))
      return kind === 'flight' ? '날개 크기가 같은 두 기록을 고르세요.' : '시작 속도가 같은 두 기록을 고르세요.';
    return null;
  };
}
export const SURFACE_EVIDENCE = {
  'surface-bump-compare':compare('bump'),
  'surface-dust-compare':compare('dust'),
  'surface-hop-compare':compare('hop'),
  'surface-flight-compare':compare('flight'),
  'surface-delay-compare':compare('delay'),
};
