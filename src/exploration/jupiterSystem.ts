import type { InstrumentId, Measurement, Observation, WorldSample } from './types';
import {
  JOVIAN_MOONS_MODEL_VERSION, TEMPOS, earthJupiterAU, eclipsesSince, lightDelaySeconds, lightSeconds, largestGapDeg,
  meetingLongitudes, meetingShiftDeg, meetingSpreadDeg, meetings, tightestGathering,
} from '../jupiter-moons.js';
import type { TempoId } from '../jupiter-moons.js';
import { DAY_MARKERS, EARTH_DIAMETER_KM, JUPITER_MODEL_VERSION, isDayHours, returnLeadSeconds, rotationSeconds, shapeForDay } from '../jupiter.js';
import type { DayMarkerId } from '../jupiter.js';
import { JUPITER_RINGS_MODEL_VERSION, PHASE_MAX_DEG, PHASE_MIN_DEG, dustBrightness, iceBrightness, scatterDeg } from '../jupiter-rings.js';
import { JOVIAN_JOURNAL as T } from './jupiter-system-texts';
import { DEFAULT_SETTINGS } from './catalog';

export const JOVIAN_BODY_ID = 'jupiter-system';
export const JOVIAN_LESSONS = ['resonance', 'light', 'winds', 'shape', 'ring'] as const;
export type JovianLesson = typeof JOVIAN_LESSONS[number];
export const JOVIAN_SCENARIO: Record<JovianLesson, string> = {
  resonance: 'jovian-resonance-v1', light: 'jovian-light-v1', winds: 'jovian-winds-v1', shape: 'jovian-shape-v1', ring: 'jovian-ring-v1',
};
export const JOVIAN_FEATURE: Record<JovianLesson, string> = {
  resonance: 'jovian_meetings', light: 'jovian_io_eclipse', winds: 'jovian_cloud_day', shape: 'jovian_outline', ring: 'jovian_ring_glow',
};
export const JOVIAN_INSTRUMENT: Record<JovianLesson, InstrumentId> = {
  resonance: 'optical', light: 'optical', winds: 'optical', shape: 'optical', ring: 'optical',
};
export const JOVIAN_SOURCE_IDS: Record<JovianLesson, readonly string[]> = {
  resonance: ['nssdc-jovian-satellites', 'laplace-celletti-2021', 'laplace-peale-lee', 'io-tidal-facts'],
  light: ['nssdc-jupiter', 'nssdc-jovian-satellites', 'imcce-jovian-phenomena', 'roemer-light-speed'],
  winds: ['jupiter-rotation-pds', 'jupiter-rotation-britannica', 'nasa-jupiter-facts'],
  shape: ['nssdc-jupiter', 'nssdc-saturn', 'nssdc-earth'],
  ring: ['jupiter-rings-wikipedia', 'jupiter-rings-jpl-1998', 'nasa-jupiter-facts'],
};

// 화면과 근거 규칙이 함께 쓰는 값
export const JOVIAN_MEETINGS = 10;
export const JOVIAN_LIGHT_DAY_MAX = 199;
export const JOVIAN_LIGHT_RECORD_DAY_MAX = 150;
export const JOVIAN_LIGHT_PRESET_DAYS = [0, 90, 150] as const;
export const JOVIAN_PHASE_STEP_DEG = 5;
/** 세 위성이 이 각 안에 모이면 "거의 한 줄로 섰다"고 알린다. */
export const JOVIAN_LINED_ARC_MAX_DEG = 20;
export const JOVIAN_TUNED_SPREAD_MAX_DEG = 30;
export const JOVIAN_OFF_GAP_MAX_DEG = 90;
export const JOVIAN_NEAR_DAY_MAX = 10;
export const JOVIAN_FAR_DAY_MIN = 120;
export const JOVIAN_FAST_HOURS_MAX = 12;
export const JOVIAN_SLOW_RATIO_MIN = 2;
export const JOVIAN_BACK_PHASE_MAX_DEG = 30;
export const JOVIAN_FORWARD_PHASE_MIN_DEG = 150;

export type JovianResonance = { version: 1; lesson: 'resonance'; modelVersion: 'jovian-moons-v1'; tempo: TempoId; europaDays: number;
  meetings: 10; spanDays: number; shiftDeg: number; spreadDeg: number; largestGapDeg: number; tightestArcDeg: number };
export type JovianLight = { version: 1; lesson: 'light'; modelVersion: 'jovian-moons-v1'; day: number; distanceAU: number;
  lightSeconds: number; delaySeconds: number; eclipses: number };
export type JovianWinds = { version: 1; lesson: 'winds'; modelVersion: 'jupiter-v1'; marker: DayMarkerId; latDeg: number;
  periodSeconds: number; leadSeconds: number };
export type JovianShape = { version: 1; lesson: 'shape'; modelVersion: 'jupiter-v1'; dayHours: number; flattening: number;
  eqDiameterKm: number; polarDiameterKm: number };
export type JovianRing = { version: 1; lesson: 'ring'; modelVersion: 'jupiter-rings-v1'; phaseDeg: number; scatterDeg: number;
  dustBrightness: number; iceBrightness: number };
export type JupiterSystemMeasurement = JovianResonance | JovianLight | JovianWinds | JovianShape | JovianRing;

const round = (value: number, digits: number) => { const k = 10 ** digits; return Math.round(value * k) / k; };


/** 열 번째 만남 뒤의 "만나는 자리" 기록. */
export function buildJovianResonance(tempo: TempoId): JovianResonance | null {
  if (tempo !== 'locked' && tempo !== 'real' && tempo !== 'disturbed') return null;
  const list = meetings('io-europa', tempo, JOVIAN_MEETINGS), longitudes = meetingLongitudes('io-europa', tempo, JOVIAN_MEETINGS);
  const spanDays = list[list.length - 1].days;
  return { version: 1, lesson: 'resonance', modelVersion: JOVIAN_MOONS_MODEL_VERSION, tempo, europaDays: TEMPOS[tempo].europa, meetings: JOVIAN_MEETINGS,
    spanDays, shiftDeg: meetingShiftDeg('io-europa', tempo), spreadDeg: meetingSpreadDeg(longitudes), largestGapDeg: largestGapDeg(longitudes),
    tightestArcDeg: round(tightestGathering(tempo, spanDays).arcDeg, 2) };
}
/** 충에서 day일 뒤, 이오가 그림자에서 나오는 모습이 예보보다 늦게 보인 시간. 다섯 달 뒤(150일)까지만 기록한다. */
export function buildJovianLight(day: number): JovianLight | null {
  if (!Number.isInteger(day) || day < 0 || day > JOVIAN_LIGHT_RECORD_DAY_MAX) return null;
  const distanceAU = earthJupiterAU(day);
  return { version: 1, lesson: 'light', modelVersion: JOVIAN_MOONS_MODEL_VERSION, day, distanceAU: round(distanceAU, 4),
    lightSeconds: round(lightSeconds(distanceAU), 1), delaySeconds: round(lightDelaySeconds(day), 1), eclipses: eclipsesSince(day) };
}
export function buildJovianWinds(marker: DayMarkerId): JovianWinds | null {
  if (marker !== 'equator' && marker !== 'midlat') return null;
  const spot = DAY_MARKERS[marker];
  return { version: 1, lesson: 'winds', modelVersion: JUPITER_MODEL_VERSION, marker, latDeg: spot.latDeg,
    periodSeconds: rotationSeconds(spot.system), leadSeconds: marker === 'equator' ? round(returnLeadSeconds(), 3) : 0 };
}
export function buildJovianShape(dayHours: number): JovianShape | null {
  if (!isDayHours(dayHours)) return null;
  const shape = shapeForDay(dayHours);
  return { version: 1, lesson: 'shape', modelVersion: JUPITER_MODEL_VERSION, dayHours, flattening: round(shape.flattening, 6),
    eqDiameterKm: Math.round(shape.eqDiameterKm), polarDiameterKm: Math.round(shape.polarDiameterKm) };
}
export function buildJovianRing(phaseDeg: number): JovianRing | null {
  if (!Number.isInteger(phaseDeg) || phaseDeg % JOVIAN_PHASE_STEP_DEG !== 0 || phaseDeg < PHASE_MIN_DEG || phaseDeg > PHASE_MAX_DEG) return null;
  return { version: 1, lesson: 'ring', modelVersion: JUPITER_RINGS_MODEL_VERSION, phaseDeg, scatterDeg: scatterDeg(phaseDeg),
    dustBrightness: round(dustBrightness(phaseDeg), 3), iceBrightness: round(iceBrightness(phaseDeg), 4) };
}

function rebuilt(value: Partial<JupiterSystemMeasurement> & { lesson?: unknown }): JupiterSystemMeasurement | null {
  const v = value as Record<string, unknown>;
  switch (value.lesson) {
    case 'resonance': return buildJovianResonance(v.tempo as TempoId);
    case 'light': return buildJovianLight(v.day as number);
    case 'winds': return buildJovianWinds(v.marker as DayMarkerId);
    case 'shape': return buildJovianShape(v.dayHours as number);
    case 'ring': return buildJovianRing(v.phaseDeg as number);
    default: return null;
  }
}
/** 기록의 값이 모형에서 다시 만든 값과 같은지 본다. 손으로 고친 기록과 옛 모형의 기록을 걸러 낸다. */
export function isJupiterSystemMeasurement(value: unknown): value is JupiterSystemMeasurement {
  if (!value || typeof value !== 'object') return false;
  const given = value as Record<string, unknown>;
  if (given.version !== 1) return false;
  let expected: JupiterSystemMeasurement | null;
  try { expected = rebuilt(given as Partial<JupiterSystemMeasurement>); } catch { return false; }
  if (!expected || Object.keys(given).length !== Object.keys(expected).length) return false;
  return Object.entries(expected).every(([key, target]) => Object.hasOwn(given,key) && given[key] === target);
}

// 표시 규칙
/** 초를 "14분 35초"로, 한 시간이 넘으면 "9시간 50분 30초"로 적는다. */
export function formatDuration(seconds: number): string {
  const total = Math.round(seconds), h = Math.floor(total / 3600), m = Math.floor(total % 3600 / 60), s = total % 60;
  return h > 0 ? `${h}시간 ${m}분 ${s}초` : m > 0 ? `${m}분 ${String(s).padStart(2, '0')}초` : `${s}초`;
}
export const formatKm = (km: number) => `${Math.round(km).toLocaleString('ko-KR')} km`;
export const formatHours = (hours: number) => hours === 9.925 ? '9.9' : String(hours);
export const formatBrightness = (value: number) => value >= 10 ? value.toFixed(0) : value >= 0.1 ? value.toFixed(1) : value >= 0.01 ? value.toFixed(2) : value >= 0.0005 ? value.toFixed(3) : '0.001 미만';
const TEMPO_NAMES: Record<TempoId, string> = { locked: '정확한 박자', real: '실제 값', disturbed: '박자 흐트러뜨리기' };

export function jovianRecordName(data: JupiterSystemMeasurement): string {
  switch (data.lesson) {
    case 'resonance': return T.resonanceName(data.tempo);
    case 'light': return T.lightName(data.day);
    case 'winds': return T.windsName(data.marker);
    case 'shape': return T.shapeName(data.dayHours);
    case 'ring': return T.ringName(data.phaseDeg);
  }
}

export function measureJupiterSystem(data: JupiterSystemMeasurement): Measurement | null {
  if (!isJupiterSystemMeasurement(data)) return null;
  const base = { kind: 'education_model' as const, scenario: JOVIAN_SCENARIO[data.lesson], quality: 'valid' as const,
    summary: T.summary[data.lesson], sourceIds: JOVIAN_SOURCE_IDS[data.lesson], jupiterSystem: { ...data } };
  const type = { label: '자료 유형', value: T.dataType };
  switch (data.lesson) {
    case 'resonance': return { ...base, title: '이오와 유로파가 만나는 자리', unit: '°',
      labels: ['만나는 자리가 퍼진 정도', '가장 큰 빈틈', '셋이 가장 좁게 모였을 때'], values: [data.spreadDeg, data.largestGapDeg, data.tightestArcDeg].map(x => round(x, 1)),
      details: [
        { label: '박자', value: TEMPO_NAMES[data.tempo] },
        { label: '유로파의 한 바퀴', value: `${data.europaDays.toFixed(2)}일` },
        { label: '만난 횟수', value: `${data.meetings}번 · ${data.spanDays.toFixed(1)}일 동안` },
        { label: '만날 때마다 옮겨 간 각', value: `${Math.abs(data.shiftDeg).toFixed(1)}°` },
        { label: '만나는 자리가 퍼진 정도', value: `${data.spreadDeg.toFixed(0)}°` },
        { label: '가장 큰 빈틈', value: `${data.largestGapDeg.toFixed(0)}°` },
        { label: '셋이 가장 좁게 모였을 때', value: `${data.tightestArcDeg.toFixed(0)}°` }, type] };
    case 'light': return { ...base, title: '이오가 그림자에서 나오는 순간', unit: '초',
      labels: ['예보보다 늦은 시간', '빛이 오는 시간'], values: [data.delaySeconds, data.lightSeconds],
      details: [
        { label: '때', value: data.day === 0 ? '충' : `충에서 ${data.day}일 뒤` },
        { label: '지구에서 목성까지', value: `${data.distanceAU.toFixed(2)} AU` },
        { label: '빛이 오는 시간', value: formatDuration(data.lightSeconds) },
        { label: '예보보다 늦은 시간', value: formatDuration(data.delaySeconds) },
        { label: '충 뒤에 지난 식', value: `${data.eclipses}번` }, type] };
    case 'winds': return { ...base, title: '구름으로 잰 목성의 하루', unit: '초',
      labels: ['한 바퀴 시간'], values: [data.periodSeconds],
      details: [
        { label: '표시', value: data.marker === 'equator' ? '적도 (위도 0°)' : `중위도 (북위 ${data.latDeg}°)` },
        { label: '한 바퀴 시간', value: formatDuration(data.periodSeconds) },
        { label: '중위도보다 먼저 돌아온 시간', value: data.leadSeconds > 0 ? formatDuration(data.leadSeconds) : '기준' }, type] };
    case 'shape': return { ...base, title: '목성의 두 지름', unit: 'km',
      labels: ['적도 지름', '극 지름'], values: [data.eqDiameterKm, data.polarDiameterKm],
      details: [
        { label: '하루 길이', value: `${formatHours(data.dayHours)}시간${data.dayHours === 9.925 ? ' (실제)' : ' (생각 실험)'}` },
        { label: '적도 지름', value: formatKm(data.eqDiameterKm) },
        { label: '극 지름', value: formatKm(data.polarDiameterKm) },
        { label: '두 지름의 차이', value: `${formatKm(data.eqDiameterKm - data.polarDiameterKm)} (지구 지름의 ${Math.round(100 * (data.eqDiameterKm - data.polarDiameterKm) / EARTH_DIAMETER_KM)}%)` },
        { label: '납작한 정도', value: `${(100 * data.flattening).toFixed(2)}%` }, type] };
    case 'ring': return { ...base, title: '목성 고리의 밝기', unit: '배',
      labels: ['목성의 고리(먼지)', '토성의 고리(얼음 덩어리)'], values: [data.dustBrightness, data.iceBrightness],
      details: [
        { label: '보는 각', value: `${data.phaseDeg}° (${data.phaseDeg <= 30 ? '해를 등짐' : data.phaseDeg >= 150 ? '해를 마주 봄' : '옆에서 봄'})` },
        { label: '빛이 꺾인 각', value: `${data.scatterDeg}°` },
        { label: '목성 고리의 밝기', value: formatBrightness(data.dustBrightness) },
        { label: '토성 고리의 밝기', value: formatBrightness(data.iceBrightness) },
        { label: '기준', value: '보는 각 10°일 때를 1로 둠' }, type] };
  }
}

/** 목성계 화면은 비행 장면 없이 열리므로, 기록의 world는 고정 값으로 채운다. */
export function jovianWorld(lesson: JovianLesson): WorldSample {
  return { bodyId: JOVIAN_BODY_ID, featureId: JOVIAN_FEATURE[lesson], ship: [0, 10, 0], camera: [0, 10, 0], center: [0, 0, 0], sun: [0, 0, 0],
    surfaceDistance: 10, radius: 1, time: 0, aimed: true, visible: true, mode: 4, region: lesson, available: true, viewKind: 'fixed' };
}
export function jovianObservation(data: JupiterSystemMeasurement, id: string, createdAt: string): Observation | null {
  const measurement = measureJupiterSystem(data);
  if (!measurement) return null;
  return { id, createdAt, bodyId: JOVIAN_BODY_ID, featureId: JOVIAN_FEATURE[data.lesson], instrument: JOVIAN_INSTRUMENT[data.lesson],
    world: jovianWorld(data.lesson), settings: { ...DEFAULT_SETTINGS }, measurement, evidenceIds: [...measurement.sourceIds] };
}

// 화면의 시계: 1초에 rate만큼 가다가 다음 멈춤에서 선다(소행성대 화면의 advanceYears와 같은 규칙).
export function advanceClock(value: number, dtSeconds: number, rate: number, stops: readonly number[]): { value: number; done: boolean } {
  const next = stops.find(stop => stop > value + 1e-9);
  if (next === undefined) return { value, done: true };
  const moved = value + Math.max(0, dtSeconds) * rate;
  return moved >= next ? { value: next, done: true } : { value: moved, done: false };
}
export const JOVIAN_CLOCK = {
  /** 세 위성의 박자: 1초 = 1일 */ resonanceDaysPerSecond: 1,
  /** 이오가 나오는 순간 재기: 1초 = 2분. 예보 시각 2초 전에 시작한다. */ eclipseSecondsPerSecond: 120, eclipseLeadSeconds: 2,
  /** 빛의 길: 1초 = 5분 */ lightSecondsPerSecond: 300,
  /** 목성의 하루: 1초 = 30분. 적도의 표시가 돌아온 뒤에는 1.2초 쉬고 1초 = 1분으로 천천히 간다. */ windsSecondsPerSecond: 1800, windsSlowSecondsPerSecond: 60, windsPauseSeconds: 1.2,
} as const;
