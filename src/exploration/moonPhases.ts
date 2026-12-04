import type { Measurement } from './types';
import { EARTH_MOON_MODEL_VERSION, dayOfElongation, elongationDeg, moonPhaseSample } from '../earth-moon.js';
import type { MoonPhaseId, MoonPhaseSample } from '../earth-moon.js';
import { MOON_PHASES_TEXT as T } from './moon-phases-texts';

export const MOON_PHASES_SCENARIO = 'moon-phases-v1';
export const MOON_PHASES_SOURCE_IDS = ['moon-phases-nasa', 'nssdc-moon', 'noaa-lunar-day'] as const;
export const MOON_DAY_MIN = 0;
export const MOON_DAY_MAX = 29.5;
export const MOON_DAY_STEP = 0.1;
export const MOON_PLAY_DAYS_PER_SECOND = 1;
export const MOON_START_DAY = 7.4;
export const MOON_CONTRAST_MIN = 0.4;

export type MoonPhaseView = 'shape' | 'sky' | 'face';
export type MoonPhasesMeasurement = {
  version: 1;
  modelVersion: 'earth-moon-v1';
  day: number;
  elongationDeg: number;
  litFraction: number;
  phase: MoonPhaseId;
  riseHour: number;
  transitHour: number;
  setHour: number;
  antiSolarDeg: number;
};

export const MOON_PHASE_NAMES: Record<MoonPhaseId, string> = {
  'new': '삭',
  'waxing-crescent': '초승달',
  'first-quarter': '상현달',
  'waxing-gibbous': '차오르는 볼록한 달',
  'full': '보름달',
  'waning-gibbous': '기우는 볼록한 달',
  'last-quarter': '하현달',
  'waning-crescent': '그믐달',
};

export function snapMoonDay(day: number): number {
  return Number.isFinite(day) ? Math.min(MOON_DAY_MAX, Math.max(MOON_DAY_MIN, Math.round(day * 10) / 10)) : MOON_DAY_MIN;
}

const sceneAngles: readonly [MoonPhaseId, number][] = [
  ['new', 0], ['waxing-crescent', 45], ['first-quarter', 90],
  ['full', 180], ['last-quarter', 270], ['waning-crescent', 315],
];
export const MOON_PHASE_STEPS = sceneAngles.map(([id, angle]) => ({ id, day: snapMoonDay(dayOfElongation(angle)) }));

export function nextMoonStepDay(day: number): number {
  return MOON_PHASE_STEPS.find(step => step.day > day)?.day ?? MOON_DAY_MAX;
}

export function advanceMoonDay(day: number, dtSeconds: number, stopDay: number): {day: number; done: boolean} {
  const dt = Number.isFinite(dtSeconds) ? Math.max(0, Math.min(dtSeconds, 0.1)) : 0;
  const next = day + dt * MOON_PLAY_DAYS_PER_SECOND;
  return next + 1e-9 >= stopDay ? {day: stopDay, done: true} : {day: next, done: false};
}

/** 밝은 쪽이 오른쪽이다. phaseAngleDeg가 0이면 가득 찬 원, 180이면 넓이 0. */
export function litPath(R: number, phaseAngleDeg: number): string {
  const rx = R * Math.abs(Math.cos(phaseAngleDeg * Math.PI / 180));
  const sweep = phaseAngleDeg < 90 ? 1 : 0;
  return `M 0 ${-R} A ${R} ${R} 0 0 1 0 ${R} A ${rx} ${R} 0 0 ${sweep} 0 ${-R} Z`;
}

/** 지구에서 본 달. 기울 때는 좌우를 뒤집는다. */
export function moonDisc(R: number, elongation: number) {
  const waxing = elongation < 180;
  return { d: litPath(R, waxing ? 180 - elongation : elongation - 180), flip: !waxing };
}

/** 달에서 본 지구. 달이 차오를 때 좌우를 뒤집는다. */
export function earthDisc(R: number, elongation: number) {
  const waxing = elongation < 180;
  return { d: litPath(R, waxing ? elongation : 360 - elongation), flip: waxing };
}

const rad = (deg: number) => deg * Math.PI / 180;
const wrap = (n: number, size: number) => ((n % size) + size) % size;

export function orbitPoint(elongation: number) {
  const E = rad(elongation);
  return {cx: 158 - 100 * Math.cos(E), cy: 150 + 100 * Math.sin(E)};
}
export function earthward(elongation: number) {
  const E = rad(elongation);
  return {x: Math.cos(E), y: -Math.sin(E)};
}
export function seenArc(elongation: number): string {
  const {x, y} = earthward(elongation);
  const r = 14.5;
  return `M ${r * y} ${-r * x} A ${r} ${r} 0 0 1 ${-r * y} ${r * x}`;
}
export function flagPath(elongation: number): string {
  const {x, y} = earthward(elongation);
  return `M ${19*x} ${19*y} L ${10*x + 5*y} ${10*y - 5*x} L ${10*x - 5*y} ${10*y + 5*x} Z`;
}
export function sightLine(elongation: number) {
  const {cx,cy} = orbitPoint(elongation);
  const {x,y} = earthward(elongation);
  return {x1:158-15*x,y1:150-15*y,x2:cx+11*x,y2:cy+11*y};
}
export function observerPoint(elongation: number) {
  const {x,y} = earthward(elongation);
  return {cx:158-15*x,cy:150-15*y};
}
export function moonLabelPoint(elongation: number) {
  const {cx,cy} = orbitPoint(elongation);
  const E = rad(elongation);
  return {x:cx-23*Math.sin(E),y:cy-23*Math.cos(E)};
}
export function ghostMoonSteps(elongation: number) {
  return MOON_PHASE_STEPS.map(step=>{
    const E = elongationDeg(step.day);
    return {...step,elongation:E,...orbitPoint(E)};
  }).filter(step=>Math.abs(wrap(step.elongation-elongation+180,360)-180)>=14);
}
export function stripX(hour: number): number {
  return 10 + wrap(hour - 12,24)/24*300;
}
export function moonBand(riseHour: number): [number,number][] {
  const x = stripX(riseHour);
  return x + 150 <= 310 ? [[x,x+150]] : [[x,310],[10,10+x+150-310]];
}

export function buildMoonPhasesMeasurement(day: number): MoonPhasesMeasurement | null {
  if (!Number.isFinite(day) || day < MOON_DAY_MIN || day > MOON_DAY_MAX || snapMoonDay(day) !== day) return null;
  const s = moonPhaseSample(day);
  return {
    version: 1, modelVersion: EARTH_MOON_MODEL_VERSION, day,
    elongationDeg:s.elongationDeg,litFraction:s.litFraction,phase:s.phase,
    riseHour:s.riseHour,transitHour:s.transitHour,setHour:s.setHour,antiSolarDeg:s.antiSolarDeg,
  };
}
const numericRanges = {
  elongationDeg:[0,360], litFraction:[0,1], riseHour:[0,24],
  transitHour:[0,24], setHour:[0,24], antiSolarDeg:[0,180],
} as const;

export function isMoonPhasesMeasurement(value: unknown): value is MoonPhasesMeasurement {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<MoonPhasesMeasurement>;
  if (v.version !== 1 || v.modelVersion !== EARTH_MOON_MODEL_VERSION || typeof v.day !== 'number') return false;
  const expected = buildMoonPhasesMeasurement(v.day);
  if (!expected || v.phase !== expected.phase) return false;
  return (Object.keys(numericRanges) as (keyof typeof numericRanges)[]).every(key => {
    const actual = v[key], [lo,hi] = numericRanges[key];
    return typeof actual === 'number' && Number.isFinite(actual) &&
      actual >= lo && (hi === 1 || hi === 180 ? actual <= hi : actual < hi) &&
      Math.abs(actual-expected[key]) <= 1e-9;
  });
}

export function formatHour(hour: number): string {
  const minutes = wrap(Math.round(hour*6)*10,1440);
  const h = Math.floor(minutes/60), m = minutes%60;
  return m ? `${h}시 ${m}분` : `${h}시`;
}
const percent = (fraction: number) => Math.round(fraction*100);
export function formatPercent(fraction: number): string {
  return `${percent(fraction)}%`;
}

export function measureMoonPhases(data: MoonPhasesMeasurement): Measurement | null {
  if (!isMoonPhasesMeasurement(data)) return null;
  return {
    title:'달의 모양',kind:'education_model',scenario:MOON_PHASES_SCENARIO,quality:'valid',
    summary:T.summary,unit:'%',labels:[T.rowLit],values:[percent(data.litFraction)],
    sourceIds:MOON_PHASES_SOURCE_IDS,
    details:[
      {label:'날짜',value:`삭에서 ${T.date(data.day)}`},
      {label:T.rowShape,value:MOON_PHASE_NAMES[data.phase]},
      {label:T.rowLit,value:formatPercent(data.litFraction)},
      {label:T.rowSunlit,value:T.alwaysHalf},
      {label:T.rowElongation,value:`${Math.round(data.elongationDeg)}°`},
      {label:'지구 그림자 방향과 벌어진 각',value:`${Math.round(data.antiSolarDeg)}°`},
      {label:'뜨고 지는 때',value:`${formatHour(data.riseHour)}에 떠서 ${formatHour(data.setHour)}에 짐`},
      {label:'자료 유형',value:'교육용 원 궤도 모형'},
    ],
    moonPhases:{...data},
  };
}

export function nearSideWord(hour: number): string {
  const h = wrap(hour,24);
  if (h >= 22.5 || h < 1.5) return '한밤';
  if (h < 4.5) return '밤';
  if (h < 7.5) return '해 뜰 무렵';
  if (h < 10.5) return '오전';
  if (h < 13.5) return '한낮';
  if (h < 16.5) return '오후';
  if (h < 19.5) return '해 질 무렵';
  return '밤';
}

export function moonStatus(sample: MoonPhaseSample, view: MoonPhaseView): string {
  const day = sample.day.toFixed(1), phase = MOON_PHASE_NAMES[sample.phase];
  if (view === 'shape') return T.statusShape(day,phase,formatPercent(sample.litFraction));
  if (view === 'sky') return T.statusSky(day,phase,formatHour(sample.riseHour),formatHour(sample.setHour));
  return T.statusFace(day,phase,nearSideWord(sample.nearSideLocalHour));
}
export function moonSpoken(sample: MoonPhaseSample, view: MoonPhaseView): string {
  const day = sample.day.toFixed(1), phase = MOON_PHASE_NAMES[sample.phase];
  if (view === 'shape') return T.spokenShape(day,phase,percent(sample.litFraction),Math.round(sample.elongationDeg));
  if (view === 'sky') return T.spokenSky(day,phase,formatHour(sample.riseHour),formatHour(sample.transitHour),formatHour(sample.setHour),sample.nightVisibleHours.toFixed(1));
  return T.spokenFace(day,phase,nearSideWord(sample.nearSideLocalHour),percent(sample.earthLitFraction));
}

type GuideKey = 'guideShadowFull' | 'guideShadow' | 'guideNew' | 'guideFull' | 'guideShape' | 'guideSkyNew' | 'guideSky' | 'guideFace';
export function moonGuideKey({ view, phase, shadow }: {view: MoonPhaseView; phase: MoonPhaseId; shadow: boolean}): GuideKey {
  if (view === 'shape') {
    if (shadow) return phase === 'full' ? 'guideShadowFull' : 'guideShadow';
    if (phase === 'new') return 'guideNew';
    if (phase === 'full') return 'guideFull';
    return 'guideShape';
  }
  if (view === 'sky') return phase === 'new' ? 'guideSkyNew' : 'guideSky';
  return 'guideFace';
}

export function nightSpanText(sample: MoonPhaseSample): string {
  return sample.waxing ? `18시부터 ${formatHour(sample.setHour)}까지` : `${formatHour(sample.riseHour)}부터 6시까지`;
}
export function evidenceCount(recorded: readonly MoonPhasesMeasurement[]): 0 | 1 | 2 {
  const valid = recorded.filter(isMoonPhasesMeasurement);
  if (!valid.length) return 0;
  for (let i=0;i<valid.length;i++) for (let j=i+1;j<valid.length;j++) {
    if (valid[i].day !== valid[j].day && Math.abs(valid[i].litFraction-valid[j].litFraction)>=MOON_CONTRAST_MIN) return 2;
  }
  return 1;
}

export function moonValueRows(sample: MoonPhaseSample, view: MoonPhaseView, _shadow?: boolean): [string,string][] {
  if (view === 'shape') return [
    [T.rowShape,sample.phase === 'new' ? T.newInvisible : MOON_PHASE_NAMES[sample.phase]],
    [T.rowLit,formatPercent(sample.litFraction)],
    [T.rowSunlit,T.alwaysHalf],
    [T.rowElongation,`${Math.round(sample.elongationDeg)}°`],
  ];
  if (view === 'sky') return [
    [T.rowRise,formatHour(sample.riseHour)],
    [T.rowTransit,formatHour(sample.transitHour)],
    [T.rowSet,formatHour(sample.setHour)],
    [T.rowNight,`${sample.nightVisibleHours.toFixed(1)}시간`],
  ];
  return [
    [T.rowFlag,T.alwaysEarth],
    [T.rowNearSide,`${nearSideWord(sample.nearSideLocalHour)} (${formatHour(sample.nearSideLocalHour)})`],
    [T.rowEarth,T.litPart(formatPercent(sample.earthLitFraction))],
    [T.rowLunarDay,T.lunarDay],
  ];
}
export function moonTipText(sample: MoonPhaseSample, view: MoonPhaseView, shadow = false): string {
  if (view === 'shape') return shadow ? T.tipShadow(sample.antiSolarDeg) : '';
  if (view === 'sky') return sample.phase === 'new' ? T.tipSkyNew : T.tipSky(nightSpanText(sample));
  return T.tipFace;
}
