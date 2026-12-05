import type { Measurement } from './types';
import {
  CAP_RESIDUAL_EDGE_DEG, EARTH_ECCENTRICITY, EARTH_LS_PERIHELION_DEG,
  EARTH_SEASON_DAYS, EARTH_YEAR_DAYS, LS_APHELION_DEG, LS_PERIHELION_DEG,
  MARS_ECCENTRICITY, MARS_MODEL_VERSION, MARS_SEASON_SOLS, MARS_YEAR_SOLS,
  SEASON_IDS, fractionAtLs, marsSeasonSample, solAtLs,
} from '../mars.js';
import type { Hemisphere, MarsSeasonId, MarsSeasonSample } from '../mars.js';
import { MARS_SEASONS_TEXT as T } from './mars-seasons-texts';

export const MARS_SEASONS_SCENARIO = 'mars-seasons-v1';
export const MARS_SEASONS_SOURCE_IDS = ['nssdc-mars', 'mars-seasons-lmd', 'mars-co2-cycle', 'mars-north-cap-hubble', 'mars24-algorithm'] as const;
export const MARS_SOL_MIN = 0;
export const MARS_SOL_MAX = MARS_YEAR_SOLS;
export const MARS_SOL_STEP = 0.1;
export const MARS_PLAY_SOLS_PER_SECOND = 20;
export const MARS_CONTRAST_MIN = 10;

export type MarsSeasonsView = 'caps' | 'length' | 'earth';
export type MarsSeasonsMeasurement = {
  version: 1;
  modelVersion: 'mars-v1';
  sol: number;
  ls: number;
  season: MarsSeasonId;
  subsolarLatDeg: number;
  northCapEdgeDeg: number;
  southCapEdgeDeg: number;
  sunDistanceKm: number;
  orbitSpeedKmS: number;
};

export const SEASON_WORDS = ['봄','여름','가을','겨울'] as const;
export const MARS_SEASON_NAMES: Record<MarsSeasonId, string> = {
  'north-spring': '북반구 봄', 'north-summer': '북반구 여름',
  'north-autumn': '북반구 가을', 'north-winter': '북반구 겨울',
};

export function snapMarsSol(sol: number): number {
  return Number.isFinite(sol) ? Math.min(MARS_SOL_MAX, Math.max(MARS_SOL_MIN, Math.round(sol * 10) / 10)) : MARS_SOL_MIN;
}

const sceneAngles = [
  {id: 'spring-equinox', ls: 0, label: T.springEquinox},
  {id: 'aphelion', ls: LS_APHELION_DEG, label: T.aphelion},
  {id: 'summer-solstice', ls: 90, label: T.summerSolstice},
  {id: 'autumn-equinox', ls: 180, label: T.autumnEquinox},
  {id: 'perihelion', ls: LS_PERIHELION_DEG, label: T.perihelion},
  {id: 'winter-solstice', ls: 270, label: T.winterSolstice},
] as const;
export const MARS_SEASON_STEPS = sceneAngles.map(step => ({
  ...step, sol: step.ls === 0 ? 0 : Math.ceil(solAtLs(step.ls) * 10 - 1e-9) / 10,
}));

export function nextMarsStepSol(sol: number): number {
  return MARS_SEASON_STEPS.find(step => step.sol > sol)?.sol ?? MARS_SOL_MAX;
}

export function advanceMarsSol(sol: number, dtSeconds: number, stopSol: number): {sol: number; done: boolean} {
  const dt = Number.isFinite(dtSeconds) ? Math.max(0, Math.min(dtSeconds, 0.1)) : 0;
  const next = sol + dt * MARS_PLAY_SOLS_PER_SECOND;
  return next + 1e-9 >= stopSol ? {sol: stopSol, done: true} : {sol: next, done: false};
}

const rad = (deg: number) => deg * Math.PI / 180;
const point = (x: number, y: number) => ({x, y, cx: x, cy: y});
export const ORBIT_A = 112;
export function sunPoint() {
  return point(
    150 + ORBIT_A * MARS_ECCENTRICITY * Math.cos(rad(LS_PERIHELION_DEG)),
    150 - ORBIT_A * MARS_ECCENTRICITY * Math.sin(rad(LS_PERIHELION_DEG)),
  );
}
export function orbitPoint(ls: number) {
  const sun = sunPoint(), r = ORBIT_A * (1 - MARS_ECCENTRICITY ** 2) /
    (1 + MARS_ECCENTRICITY * Math.cos(rad(ls - LS_PERIHELION_DEG)));
  return point(sun.x + r * Math.cos(rad(ls)), sun.y - r * Math.sin(rad(ls)));
}
const ORBIT_PATH = Array.from({length: 180}, (_, i) => {
  const {x, y} = orbitPoint(i * 2);
  return `${i ? 'L' : 'M'} ${x} ${y}`;
}).join(' ') + ' Z';
export function orbitPath(): string {
  return ORBIT_PATH;
}

type CapGeometry = {cx: number; cy: number; r: number};
const capGeometry: CapGeometry = {cx: 75, cy: 75, r: 50};

/** Signed latitude endpoints perpendicular to the projected north axis. */
export function latitudeLine(phi: number, delta: number, {cx, cy, r}: CapGeometry = capGeometry) {
  const d = rad(delta), p = rad(phi);
  const ux = -Math.sin(d), uy = -Math.cos(d);
  const vx = Math.cos(d), vy = -Math.sin(d);
  const centerX = cx + r * Math.sin(p) * ux, centerY = cy + r * Math.sin(p) * uy;
  const halfX = r * Math.cos(p) * vx, halfY = r * Math.cos(p) * vy;
  return {x1: centerX + halfX, y1: centerY + halfY, x2: centerX - halfX, y2: centerY - halfY};
}

export function capPath(phi: number, hemisphere: Hemisphere, delta: number, geometry: CapGeometry = capGeometry): string {
  const {x1, y1, x2, y2} = latitudeLine(hemisphere === 'north' ? phi : -phi, delta, geometry);
  const r = geometry.r;
  return `M ${x1} ${y1} A ${r} ${r} 0 0 ${hemisphere === 'north' ? 0 : 1} ${x2} ${y2} Z`;
}
export function frostPath(phi: number, hemisphere: Hemisphere, delta: number, geometry?: CapGeometry): string | null {
  return Math.abs(phi - CAP_RESIDUAL_EDGE_DEG[hemisphere]) < 0.05 ? null : capPath(phi, hemisphere, delta, geometry);
}

const STRIP_START = 16, STRIP_WIDTH = 288;
export function marsStripX(sol: number) { return STRIP_START + STRIP_WIDTH * sol / MARS_YEAR_SOLS; }
export function earthStripX(ls: number) {
  return STRIP_START + STRIP_WIDTH * fractionAtLs(ls, EARTH_ECCENTRICITY, EARTH_LS_PERIHELION_DEG);
}
function seasonBands(lengths: readonly number[], year: number) {
  let x = STRIP_START;
  return lengths.map((length, i) => {
    const width = STRIP_WIDTH * length / year;
    const band = {x, width, length, season: SEASON_IDS[i]};
    x += width;
    return band;
  });
}
export const marsSeasonBands = () => seasonBands(MARS_SEASON_SOLS, MARS_YEAR_SOLS);
export const earthSeasonBands = () => seasonBands(EARTH_SEASON_DAYS, EARTH_YEAR_DAYS);

export function buildMarsSeasonsMeasurement(sol: number): MarsSeasonsMeasurement | null {
  if (!Number.isFinite(sol) || sol < MARS_SOL_MIN || sol > MARS_SOL_MAX || snapMarsSol(sol) !== sol) return null;
  const s = marsSeasonSample(sol);
  return {
    version: 1, modelVersion: MARS_MODEL_VERSION, sol,
    ls: s.ls, season: s.seasonId, subsolarLatDeg: s.subsolarLatDeg,
    northCapEdgeDeg: s.northCapEdgeDeg, southCapEdgeDeg: s.southCapEdgeDeg,
    sunDistanceKm: s.sunDistanceKm, orbitSpeedKmS: s.orbitSpeedKmS,
  };
}
const numericFields = ['ls', 'subsolarLatDeg', 'northCapEdgeDeg', 'southCapEdgeDeg', 'sunDistanceKm', 'orbitSpeedKmS'] as const;
export function isMarsSeasonsMeasurement(value: unknown): value is MarsSeasonsMeasurement {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<MarsSeasonsMeasurement>;
  if (v.version !== 1 || v.modelVersion !== MARS_MODEL_VERSION || typeof v.sol !== 'number') return false;
  const expected = buildMarsSeasonsMeasurement(v.sol);
  if (!expected || v.season !== expected.season) return false;
  return numericFields.every(key => {
    const actual = v[key], target = expected[key];
    return typeof actual === 'number' && Number.isFinite(actual) && Math.abs(actual - target) <= 1e-9 * Math.max(1, Math.abs(target));
  });
}

export function marsEvidenceCount(recorded: readonly MarsSeasonsMeasurement[]): 0 | 1 | 2 {
  const valid = recorded.filter(isMarsSeasonsMeasurement);
  if (!valid.length) return 0;
  for (let i = 0; i < valid.length; i++) {
    for (let j = i + 1; j < valid.length; j++) {
      if (valid[i].sol !== valid[j].sol && Math.abs(valid[i].northCapEdgeDeg - valid[j].northCapEdgeDeg) >= MARS_CONTRAST_MIN) return 2;
    }
  }
  return 1;
}

function formatDistance(km: number): string {
  const man = Math.round(km / 10000), eok = Math.floor(man / 10000);
  const rest = man % 10000;
  return [eok ? `${eok.toLocaleString('ko-KR')}억` : '', rest || !eok ? `${rest.toLocaleString('ko-KR')}만` : ''].filter(Boolean).join(' ');
}
export const formatKm = (km: number) => `${formatDistance(km)} km`;
export function formatLat(lat: number): string {
  if (Math.abs(lat) < 0.05) return '적도';
  return `${lat > 0 ? '북위' : '남위'} ${Math.abs(lat).toFixed(1)}°`;
}
export function formatCapEdge(edge: number, hemisphere: Hemisphere): string {
  const prefix = hemisphere === 'north' ? '북위' : '남위';
  const residual = Math.abs(edge - CAP_RESIDUAL_EDGE_DEG[hemisphere]) < 0.05;
  return `${prefix} ${edge.toFixed(1)}°${residual ? ' · 남는 극관' : ''}`;
}
export const formatSpeed = (kmS: number) => `초속 ${kmS.toFixed(1)} km`;
export function seasonPair(season: MarsSeasonId): string {
  const i = SEASON_IDS.indexOf(season);
  return `${MARS_SEASON_NAMES[season]} · 남반구 ${SEASON_WORDS[(i + 2) % 4]}`;
}
export function measureMarsSeasons(data: MarsSeasonsMeasurement): Measurement | null {
  if (!isMarsSeasonsMeasurement(data)) return null;
  return {
    title: '화성의 계절', kind: 'education_model', scenario: MARS_SEASONS_SCENARIO, quality: 'valid',
    summary: T.summary, unit: '°',
    labels: ['북극관 끝(북위)', '남극관 끝(남위)'],
    values: [Number(data.northCapEdgeDeg.toFixed(1)), Number(data.southCapEdgeDeg.toFixed(1))],
    sourceIds: MARS_SEASONS_SOURCE_IDS,
    details: [
      {label: '솔', value: `북반구 춘분에서 ${T.sol(data.sol)}`},
      {label: T.rowSeason, value: seasonPair(data.season)},
      {label: '공전 각도', value: `${data.ls.toFixed(1)}°`},
      {label: T.rowSubsolar, value: formatLat(data.subsolarLatDeg)},
      {label: T.rowNorthCap, value: formatCapEdge(data.northCapEdgeDeg, 'north')},
      {label: T.rowSouthCap, value: formatCapEdge(data.southCapEdgeDeg, 'south')},
      {label: T.rowDistance, value: formatKm(data.sunDistanceKm)},
      {label: T.rowSpeed, value: formatSpeed(data.orbitSpeedKmS)},
      {label: '자료 유형', value: T.dataType},
    ],
    marsSeasons: {...data},
  };
}

export function marsStatus(s: MarsSeasonSample, view: MarsSeasonsView): string {
  const start = `${T.sol(s.sol)} · ${MARS_SEASON_NAMES[s.seasonId]}`;
  if (view === 'caps') return `${start} · 북극관 북위 ${s.northCapEdgeDeg.toFixed(1)}°까지`;
  if (view === 'length') return `${start} ${s.seasonElapsedSols.toFixed(1)}/${s.seasonLengthSols.toFixed(1)}솔 · ${formatSpeed(s.orbitSpeedKmS)}`;
  return `${start} · 화성 ${s.seasonLengthSols.toFixed(1)}솔, 지구 ${EARTH_SEASON_DAYS[s.season].toFixed(1)}일`;
}
function spokenCap(edge: number, hemisphere: Hemisphere): string {
  const prefix = hemisphere === 'north' ? '북' : '남';
  if (Math.abs(edge - CAP_RESIDUAL_EDGE_DEG[hemisphere]) < 0.05) {
    return `${prefix}극관은 남는 극관만 ${prefix}위 ${CAP_RESIDUAL_EDGE_DEG[hemisphere]}도까지 있습니다.`;
  }
  return `${prefix}극관은 ${prefix}위 ${edge.toFixed(1)}도까지 덮여 있습니다.`;
}
export function marsSpoken(s: MarsSeasonSample, view: MarsSeasonsView): string {
  const start = `${T.sol(s.sol)}, ${MARS_SEASON_NAMES[s.seasonId]}`;
  if (view === 'caps') {
    const lat = Math.abs(s.subsolarLatDeg) < 0.05 ? '적도' : formatLat(s.subsolarLatDeg).replace('°', '도');
    const northResidual = Math.abs(s.northCapEdgeDeg - CAP_RESIDUAL_EDGE_DEG.north) < 0.05;
    const southResidual = Math.abs(s.southCapEdgeDeg - CAP_RESIDUAL_EDGE_DEG.south) < 0.05;
    const polar = northResidual || southResidual
      ? `${spokenCap(s.northCapEdgeDeg, 'north')} ${spokenCap(s.southCapEdgeDeg, 'south')}`
      : `북극관은 북위 ${s.northCapEdgeDeg.toFixed(1)}도까지, 남극관은 남위 ${s.southCapEdgeDeg.toFixed(1)}도까지 덮여 있습니다.`;
    return `${start}. 해가 ${lat}를 수직으로 비춥니다. ${polar}`;
  }
  if (view === 'length') return `${start}이 시작된 지 ${s.seasonElapsedSols.toFixed(1)}솔 지났습니다. 이 계절은 ${s.seasonLengthSols.toFixed(1)}솔 동안 이어집니다. 화성은 태양에서 ${formatDistance(s.sunDistanceKm)} 킬로미터 떨어져 초속 ${s.orbitSpeedKmS.toFixed(1)}킬로미터로 움직입니다.`;
  return `${start}. 화성의 이 계절은 ${s.seasonLengthSols.toFixed(1)}솔, 지구의 같은 계절은 ${EARTH_SEASON_DAYS[s.season].toFixed(1)}일입니다.`;
}
export function marsGuide(s: MarsSeasonSample, view: MarsSeasonsView): string {
  return view === 'caps' ? T.guideCaps[s.season] : view === 'length' ? T.guideLength : T.guideEarth;
}
export function marsTip(view: MarsSeasonsView): string {
  return view === 'caps' ? T.tipCaps : view === 'length' ? T.tipLength : T.tipEarth;
}
export function marsValueRows(s: MarsSeasonSample, view: MarsSeasonsView): [string, string][] {
  if (view === 'caps') return [
    [T.rowSeason, seasonPair(s.seasonId)],
    [T.rowSubsolar, formatLat(s.subsolarLatDeg)],
    [T.rowNorthCap, formatCapEdge(s.northCapEdgeDeg, 'north')],
    [T.rowSouthCap, formatCapEdge(s.southCapEdgeDeg, 'south')],
  ];
  if (view === 'length') return [
    [T.rowSeason, MARS_SEASON_NAMES[s.seasonId]],
    [T.rowElapsed, `${s.seasonElapsedSols.toFixed(1)} / ${s.seasonLengthSols.toFixed(1)}솔`],
    [T.rowDistance, formatKm(s.sunDistanceKm)],
    [T.rowSpeed, formatSpeed(s.orbitSpeedKmS)],
  ];
  return [
    [T.rowMarsLongest, `북반구 봄 ${MARS_SEASON_SOLS[0].toFixed(1)}솔`],
    [T.rowMarsShortest, `북반구 가을 ${MARS_SEASON_SOLS[2].toFixed(1)}솔`],
    [T.rowEarthLongest, `북반구 여름 ${EARTH_SEASON_DAYS[1].toFixed(1)}일`],
    [T.rowEarthShortest, `북반구 겨울 ${EARTH_SEASON_DAYS[3].toFixed(1)}일`],
  ];
}
