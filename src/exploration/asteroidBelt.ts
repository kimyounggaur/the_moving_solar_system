import type { InstrumentId, Measurement, Observation, WorldSample } from './types';
import {
  BELT_COUNT_MID, BELT_MODEL_VERSION, EARTH_MOON_KM, SPECTRUM_WAVELENGTHS, beltDistribution, crossingCount, deepBands, dotsOnPath,
  jupiterLongitudeDeg, largestGapDeg, meanSpacingKm, meetingLongitudes, meetingSites, nearestExpectedKm, periodYears,
  snapToResonance, spectrumValues, synodicYears, trojanCampOffsetDeg, trojanDistribution, wrapDeg,
} from '../asteroid-belt.js';
import type { ResonanceId, SpectrumId } from '../asteroid-belt.js';
import { DEFLECTION_MODEL_VERSION, dimorphosPeriodMin } from '../asteroid-deflection.js';
import { BELT_JOURNAL as T } from './asteroid-belt-texts';
import { DEFAULT_SETTINGS } from './catalog';

export const BELT_BODY_ID = 'asteroid-belt';
export const BELT_LESSONS = ['crossing', 'gaps', 'spectra', 'trojans', 'deflect'] as const;
export type BeltLesson = typeof BELT_LESSONS[number];
export const BELT_SCENARIO: Record<BeltLesson, string> = {
  crossing: 'belt-crossing-v1', gaps: 'belt-gaps-v1', spectra: 'belt-spectra-v1', trojans: 'belt-trojans-v1', deflect: 'belt-deflect-v1',
};
export const BELT_FEATURE: Record<BeltLesson, string> = {
  crossing: 'belt_crossing', gaps: 'belt_meeting', spectra: 'belt_spectrum', trojans: 'belt_trojans', deflect: 'belt_deflect',
};
export const BELT_INSTRUMENT: Record<BeltLesson, InstrumentId> = {
  crossing: 'radar', gaps: 'optical', spectra: 'spectrometer', trojans: 'optical', deflect: 'optical',
};
export const BELT_SOURCE_IDS: Record<BeltLesson, readonly string[]> = {
  crossing: ['belt-nasa-facts', 'belt-swri-density', 'belt-astronomy-spacing', 'nssdc-asteroids'],
  gaps: ['belt-jpl-distribution', 'nssdc-jupiter'],
  spectra: ['vesta-dawn', 'vesta-desanctis-2012', 'ceres-ammannito-2016'],
  trojans: ['trojans-lucy-2026', 'nssdc-jupiter', 'belt-nasa-facts'],
  deflect: ['dart-esa-hera-2026', 'dart-dlr-hera-2026'],
};

/** 지도의 축척(px/AU)과 길에 닿았다고 세는 반폭: 점의 반폭 1 px + 길의 반폭 1 px. */
export const BELT_MAP_SCALE = 46;
export const BELT_WIDE_SCALE = 30;
export const BELT_PATH_HALF_WIDTH_AU = 2 / BELT_MAP_SCALE;
export const BELT_POINT_COUNTS = [1440, 720] as const;
export const BELT_MAP_YEARS_MAX = 3.04;
export const BELT_SLIDER_MIN_AU = 2;
export const BELT_SLIDER_MAX_AU = 3.4;
export const BELT_MEETINGS = 10;
export const BELT_TROJAN_YEARS_MAX = 150;
export const BELT_GAP_SITES_MAX = 4;
export const BELT_SPREAD_GAP_MAX_DEG = 90;
export const BELT_TROJAN_APART_MIN_DEG = 150;

export type BeltCrossing = { version: 1; lesson: 'crossing'; modelVersion: 'belt-v1'; view: 'exaggerated' | 'true';
  assumedCount: number; pointCount: 1440 | 720; years: number; dotsOnPath: number; encounters: number; nearestKm: number; spacingKm: number };
export type BeltGaps = { version: 1; lesson: 'gaps'; modelVersion: 'belt-v1'; sliderAU: number; aAU: number; resonance: ResonanceId | null;
  meetings: 10; sites: number; largestGapDeg: number; periodYears: number; synodicYears: number };
export type BeltSpectra = { version: 1; lesson: 'spectra'; modelVersion: 'belt-v1'; target: SpectrumId; dipsMicrometers: readonly number[] };
export type BeltTrojans = { version: 1; lesson: 'trojans'; modelVersion: 'belt-v1'; frame: 'fixed' | 'rotating'; years: number;
  jupiterLonDeg: number; campLonDeg: number; offsetDeg: number };
export type BeltDeflect = { version: 1; lesson: 'deflect'; modelVersion: 'deflect-v1'; impacted: boolean; periodMinutes: number; timedLaps: number };
export type AsteroidBeltMeasurement = BeltCrossing | BeltGaps | BeltSpectra | BeltTrojans | BeltDeflect;

const hundredth = (value: number) => Math.round(value * 100) / 100;
const onGrid = (value: number) => Number.isFinite(value) && Math.abs(value - hundredth(value)) < 1e-9;
const sameNumber = (a: unknown, b: number) => typeof a === 'number' && Number.isFinite(a) && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));

export function buildBeltCrossing(view: 'exaggerated' | 'true', years: number, pointCount: number): BeltCrossing | null {
  if ((view !== 'exaggerated' && view !== 'true') || (pointCount !== 1440 && pointCount !== 720)) return null;
  if (!onGrid(years) || years < 0 || years > BELT_MAP_YEARS_MAX + 1e-9) return null;
  const time = hundredth(years);
  return { version: 1, lesson: 'crossing', modelVersion: BELT_MODEL_VERSION, view, assumedCount: BELT_COUNT_MID, pointCount, years: time,
    dotsOnPath: view === 'true' ? 0 : dotsOnPath(beltDistribution({ count: pointCount }), time, BELT_PATH_HALF_WIDTH_AU),
    encounters: crossingCount(BELT_COUNT_MID), nearestKm: nearestExpectedKm(BELT_COUNT_MID), spacingKm: meanSpacingKm(BELT_COUNT_MID) };
}

export function buildBeltGaps(sliderAU: number): BeltGaps | null {
  if (!onGrid(sliderAU) || sliderAU < BELT_SLIDER_MIN_AU - 1e-9 || sliderAU > BELT_SLIDER_MAX_AU + 1e-9) return null;
  const slider = hundredth(sliderAU);
  const { aAU, resonance } = snapToResonance(slider);
  const longitudes = meetingLongitudes(aAU, BELT_MEETINGS);
  return { version: 1, lesson: 'gaps', modelVersion: BELT_MODEL_VERSION, sliderAU: slider, aAU, resonance, meetings: BELT_MEETINGS,
    sites: meetingSites(longitudes), largestGapDeg: largestGapDeg(longitudes), periodYears: periodYears(aAU), synodicYears: synodicYears(aAU) };
}

export function buildBeltSpectra(target: SpectrumId): BeltSpectra | null {
  if (target !== 'hed' && target !== 'vesta' && target !== 'ceres') return null;
  return { version: 1, lesson: 'spectra', modelVersion: BELT_MODEL_VERSION, target, dipsMicrometers: deepBands(target) };
}

export function buildBeltTrojans(frame: 'fixed' | 'rotating', years: number): BeltTrojans | null {
  if ((frame !== 'fixed' && frame !== 'rotating') || !onGrid(years) || years < 0 || years > BELT_TROJAN_YEARS_MAX) return null;
  const time = hundredth(years);
  const jupiterLonDeg = wrapDeg(jupiterLongitudeDeg(time));
  const offsetDeg = trojanCampOffsetDeg(trojanDistribution(), time, 'l4');
  return { version: 1, lesson: 'trojans', modelVersion: BELT_MODEL_VERSION, frame, years: time, jupiterLonDeg,
    campLonDeg: wrapDeg(jupiterLonDeg + offsetDeg), offsetDeg };
}

export function buildBeltDeflect(impacted: boolean, timedLaps: number): BeltDeflect | null {
  if (typeof impacted !== 'boolean' || !Number.isInteger(timedLaps) || timedLaps < 1 || timedLaps > 99) return null;
  return { version: 1, lesson: 'deflect', modelVersion: DEFLECTION_MODEL_VERSION, impacted, periodMinutes: dimorphosPeriodMin(impacted), timedLaps };
}

function rebuilt(value: Partial<AsteroidBeltMeasurement> & { lesson?: unknown }): AsteroidBeltMeasurement | null {
  const v = value as Record<string, unknown>;
  switch (value.lesson) {
    case 'crossing': return buildBeltCrossing(v.view as BeltCrossing['view'], v.years as number, v.pointCount as number);
    case 'gaps': return buildBeltGaps(v.sliderAU as number);
    case 'spectra': return buildBeltSpectra(v.target as SpectrumId);
    case 'trojans': return buildBeltTrojans(v.frame as BeltTrojans['frame'], v.years as number);
    case 'deflect': return buildBeltDeflect(v.impacted as boolean, v.timedLaps as number);
    default: return null;
  }
}

/** 기록의 값이 모형에서 다시 만든 값과 같은지 본다. 손으로 고친 기록과 옛 모형의 기록을 걸러 낸다. */
export function isAsteroidBeltMeasurement(value: unknown): value is AsteroidBeltMeasurement {
  if (!value || typeof value !== 'object') return false;
  const given = value as Record<string, unknown>;
  if (given.version !== 1) return false;
  let expected: AsteroidBeltMeasurement | null;
  try { expected = rebuilt(given as Partial<AsteroidBeltMeasurement>); } catch { return false; }
  if (!expected || Object.keys(given).length !== Object.keys(expected).length) return false;
  return Object.entries(expected).every(([key, target]) => {
    const actual = given[key];
    if (typeof target === 'number') return sameNumber(actual, target);
    if (Array.isArray(target)) return Array.isArray(actual) && actual.length === target.length && target.every((x, i) => sameNumber(actual[i], x));
    return actual === target;
  });
}

// 표시 규칙
const SPECTRUM_NAMES: Record<SpectrumId, string> = { hed: 'HED 운석', vesta: '베스타', ceres: '세레스' };
/** 100만 km 이상은 10만 km, 그 아래는 1만 km 단위로 반올림해 "약 290만 km"처럼 적는다. */
export function formatManKm(km: number): string {
  const step = km >= 1e6 ? 1e5 : 1e4;
  return `약 ${(Math.round(km / step) * step / 1e4).toLocaleString('ko-KR')}만 km`;
}
export const formatMinutes = (minutes: number) => `${Math.floor(minutes / 60)}시간 ${minutes % 60}분`;
export const formatAhead = (offsetDeg: number) => `${Math.abs(offsetDeg).toFixed(1)}° ${offsetDeg >= 0 ? '앞' : '뒤'}`;

export function beltRecordName(data: AsteroidBeltMeasurement): string {
  switch (data.lesson) {
    case 'crossing': return T.crossingName(data.view);
    case 'gaps': return T.gapsName(data.aAU, data.resonance);
    case 'spectra': return T.spectraName(data.target);
    case 'trojans': return T.trojansName(data.years);
    case 'deflect': return T.deflectName(data.impacted);
  }
}

export function measureAsteroidBelt(data: AsteroidBeltMeasurement): Measurement | null {
  if (!isAsteroidBeltMeasurement(data)) return null;
  const base = { kind: 'education_model' as const, scenario: BELT_SCENARIO[data.lesson], quality: 'valid' as const,
    summary: T.summary[data.lesson], sourceIds: BELT_SOURCE_IDS[data.lesson], asteroidBelt: { ...data } };
  const type = { label: '자료 유형', value: T.dataType };
  switch (data.lesson) {
    case 'crossing': return { ...base, title: '우주선 지나가기', unit: '개',
      labels: ['지도에서 길에 닿은 점', '지구–달 거리 안쪽을 지난 소행성(어림)'], values: [data.dotsOnPath, Number(data.encounters.toFixed(1))],
      details: [
        { label: '보기', value: data.view === 'true' ? '실제 비율' : '과장한 지도' },
        { label: '지도에서 길에 닿은 점', value: `${data.dotsOnPath}개` },
        { label: '지구–달 거리 안쪽을 지난 소행성', value: `약 ${Math.round(data.encounters)}개` },
        { label: '가장 가까운 소행성까지', value: formatManKm(data.nearestKm) },
        { label: '이웃 소행성까지', value: `${formatManKm(data.spacingKm)} (지구–달 거리의 ${(data.spacingKm / EARTH_MOON_KM).toFixed(1)}배)` },
        { label: '소행성 수의 가정', value: `${(data.assumedCount / 1e4).toLocaleString('ko-KR')}만 개 (지름 1 km 이상)` }, type] };
    case 'gaps': return { ...base, title: '목성과 만나는 자리', unit: '곳',
      labels: ['만나는 자리', '가장 큰 빈틈(°)'], values: [data.sites, Number(data.largestGapDeg.toFixed(1))],
      details: [
        { label: '소행성의 자리', value: `${data.aAU.toFixed(2)} AU${data.resonance ? ` · ${data.resonance} 공명` : ' · 공명 아님'}` },
        { label: '한 바퀴 도는 시간', value: `${data.periodYears.toFixed(2)}년` },
        { label: '목성과 다시 만나기까지', value: `${data.synodicYears.toFixed(2)}년` },
        { label: '만난 횟수', value: `${data.meetings}번` },
        { label: '만나는 자리', value: `${data.sites}곳` },
        { label: '가장 큰 빈틈', value: `${data.largestGapDeg.toFixed(0)}°` }, type] };
    case 'spectra': return { ...base, title: `스펙트럼 · ${SPECTRUM_NAMES[data.target]}`, unit: '',
      labels: SPECTRUM_WAVELENGTHS.map(x => `${x.toFixed(2)} μm`), values: spectrumValues(data.target), range: [0, 0.5],
      details: [
        { label: '대상', value: SPECTRUM_NAMES[data.target] },
        { label: '깊은 골', value: data.dipsMicrometers.length ? data.dipsMicrometers.map(x => `${x.toFixed(1)} μm`).join(', ') : '없음' },
        { label: '파장 범위', value: '0.40~2.40 μm' }, type] };
    case 'trojans': return { ...base, title: '트로이 앞 무리의 자리', unit: '°',
      labels: ['목성의 방향', '앞 무리의 방향', '목성보다 앞선 각'], values: [data.jupiterLonDeg, data.campLonDeg, data.offsetDeg].map(x => Number(x.toFixed(1))),
      details: [
        { label: '시간', value: `${data.years.toFixed(1)}년째` },
        { label: '화면', value: data.frame === 'fixed' ? '별에 고정' : '목성과 함께 돌기' },
        { label: '목성의 방향', value: `${data.jupiterLonDeg.toFixed(1)}°` },
        { label: '앞 무리의 방향', value: `${data.campLonDeg.toFixed(1)}°` },
        { label: '목성보다 앞선 각', value: formatAhead(data.offsetDeg) }, type] };
    case 'deflect': return { ...base, title: '디모르포스의 한 바퀴', unit: '분',
      labels: ['한 바퀴 시간'], values: [data.periodMinutes],
      details: [
        { label: '때', value: data.impacted ? 'DART 충돌 뒤' : 'DART 충돌 전' },
        { label: '한 바퀴 시간', value: `${formatMinutes(data.periodMinutes)} (${data.periodMinutes}분)` },
        { label: '잰 바퀴 수', value: `${data.timedLaps}바퀴` }, type] };
  }
}

/** 소행성대 화면은 비행 장면 없이 열리므로, 기록의 world는 고정 값으로 채운다. */
export function beltWorld(lesson: BeltLesson): WorldSample {
  return { bodyId: BELT_BODY_ID, featureId: BELT_FEATURE[lesson], ship: [0, 10, 0], camera: [0, 10, 0], center: [0, 0, 0], sun: [0, 0, 0],
    surfaceDistance: 10, radius: 1, time: 0, aimed: true, visible: true, mode: 4, region: lesson, available: true, viewKind: 'fixed' };
}
export function beltObservation(data: AsteroidBeltMeasurement, id: string, createdAt: string): Observation | null {
  const measurement = measureAsteroidBelt(data);
  if (!measurement) return null;
  return { id, createdAt, bodyId: BELT_BODY_ID, featureId: BELT_FEATURE[data.lesson], instrument: BELT_INSTRUMENT[data.lesson],
    world: beltWorld(data.lesson), settings: { ...DEFAULT_SETTINGS }, measurement, evidenceIds: [...measurement.sourceIds] };
}

// 공명 세기(카이퍼 벨트의 3:2 체험과 같은 규칙)
export const RESONANCE_STEP_MS = 750;
export const RESONANCE_TONES_HZ = { outer: 440, inner: 660 } as const;
/** p:q 공명에서 안쪽 천체가 p바퀴, 바깥 천체가 q바퀴 돌 때까지의 단계. q가 1이면 한 바퀴를 두 단계로 나눈다. */
export function resonanceSteps(p: number, q: number) {
  if (!Number.isInteger(p) || !Number.isInteger(q) || q < 1 || p <= q) throw new RangeError('p와 q는 p > q ≥ 1인 정수여야 합니다.');
  const split = q === 1 ? 2 : 1;
  return { total: p * q * split, innerEvery: q * split, outerEvery: p * split };
}
export function resonanceCounts(p: number, q: number, steps: number) {
  const { total, innerEvery, outerEvery } = resonanceSteps(p, q);
  const step = Math.max(0, Math.min(total, Math.floor(steps)));
  return { step, total, done: step === total, innerLaps: Math.floor(step / innerEvery), outerLaps: Math.floor(step / outerEvery),
    innerDeg: step * 360 / innerEvery, outerDeg: step * 360 / outerEvery,
    innerBeep: step > 0 && step % innerEvery === 0, outerBeep: step > 0 && step % outerEvery === 0 };
}

// 지도의 시계: 1초에 rate년씩 가다가 다음 멈춤에서 선다.
export function advanceYears(years: number, dtSeconds: number, rate: number, stops: readonly number[]): { years: number; done: boolean } {
  const next = stops.find(stop => stop > years + 1e-9);
  if (next === undefined) return { years, done: true };
  const moved = years + Math.max(0, dtSeconds) * rate;
  return moved >= next ? { years: next, done: true } : { years: moved, done: false };
}
