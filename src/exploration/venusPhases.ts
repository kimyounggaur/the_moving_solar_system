import type { Measurement, Observation } from './types';

export const VENUS_PHASE_MODEL = 'venus-phases-v1';
export const AU_KM = 149_597_870.7;
export const EARTH_YEAR = 365.26;
export type InnerPlanet = 'venus'|'mercury';
export type Point2 = readonly [number, number];
export const INNER_PLANETS = {
  venus:{name:'금성',radiusAU:.723,period:224.7,diameterKm:12104,days:584,presets:[0,221,256,292,328,363,584],color:'#ebc991',observed:'9.7~66.1″ · 최대 이각 45~47°'},
  mercury:{name:'수성',radiusAU:.387,period:87.969,diameterKm:4879.4,days:116,presets:[0,36,47,58,69,80,116],color:'#b4aea4',observed:'최대 이각 18~28°'},
} as const;
const clamp=(n:number,a:number,b:number)=>Number.isFinite(n)?Math.max(a,Math.min(b,n)):a;
export const synodicPeriod=(planet:InnerPlanet)=>1/(1/INNER_PLANETS[planet].period-1/EARTH_YEAR);
export const maxElongation=(planet:InnerPlanet)=>Math.asin(INNER_PLANETS[planet].radiusAU)*180/Math.PI;
export function sampleVenusPhases(day:number,planet:InnerPlanet='venus') {
  const p=INNER_PLANETS[planet];
  day=clamp(day,0,p.days);
  const earthAngle=2*Math.PI*day/EARTH_YEAR;
  const planetAngle=Math.PI+2*Math.PI*day/p.period;
  // Heliocentric positions use the actual orbital periods. Rotating with Earth
  // provides a stable view of elongation in the companion horizon diagram.
  const relativeAngle=planetAngle-earthAngle;
  const earth:Point2=[Math.cos(earthAngle),Math.sin(earthAngle)];
  const position:Point2=[p.radiusAU*Math.cos(planetAngle),p.radiusAU*Math.sin(planetAngle)];
  const x=p.radiusAU*Math.cos(relativeAngle),y=p.radiusAU*Math.sin(relativeAngle);
  const distanceAU=Math.hypot(1-x,y);
  const phaseCos=clamp((p.radiusAU*p.radiusAU-x)/(p.radiusAU*distanceAU),-1,1);
  const illuminated=(1+phaseCos)*.5;
  const angularDiameter=2*Math.atan(p.diameterKm/2/(distanceAU*AU_KM))*180/Math.PI*3600;
  const elongation=-Math.atan2(y,1-x)*180/Math.PI;
  return {day,planet,earth,position,relativeAngle,distanceAU,distanceKm:distanceAU*AU_KM,illuminated,angularDiameter,elongation,brightness:illuminated/(distanceAU*distanceAU),
    sky:Math.abs(elongation)<2?'태양 가까이 · 관측 불가':elongation>0?'저녁 · 서쪽 하늘':'새벽 · 동쪽 하늘'};
}

export type VenusPhaseMeasurement={modelVersion:typeof VENUS_PHASE_MODEL;comparisonId:string;phaseId:'A'|'B';day:number;planet:'venus';renderMode:'svg'};
export const venusPhaseRecordId=(group:string,phase:'A'|'B')=>`venus-phases:${group}:${phase}`;
export const venusPhaseTarget=(phase:'A'|'B')=>phase==='A'?221:271;
export function makeVenusPhaseMeasurement(comparisonId:string,day:number,phaseId:'A'|'B',planet:InnerPlanet):Measurement|null {
  if(!comparisonId.trim()||planet!=='venus'||!Number.isFinite(day)||Math.abs(day-venusPhaseTarget(phaseId))>.5)return null;
  const s=sampleVenusPhases(day,planet);
  const data:VenusPhaseMeasurement={modelVersion:VENUS_PHASE_MODEL,comparisonId,phaseId,day,planet:'venus',renderMode:'svg'};
  return {kind:'education_model',scenario:VENUS_PHASE_MODEL,title:'지구에서 본 금성',summary:phaseId==='A'?'동쪽 최대 이각 · 첫 관측':'내합 약 3주 전 · 두 번째 관측',
    unit:'',labels:['지구까지 거리 (km)','겉보기 지름 (″)','밝은 부분 (%)','태양과 벌어진 각 (°)'],
    values:[s.distanceKm,s.angularDiameter,s.illuminated*100,s.elongation],sourceIds:['venus-phases-facts','venus-orbit-facts'],
    details:[{label:'날짜',value:day.toFixed(1)+'일째'},{label:'지구까지 거리',value:Math.round(s.distanceKm).toLocaleString('ko-KR')+' km'},{label:'겉보기 지름',value:s.angularDiameter.toFixed(1)+'″'},{label:'밝은 부분',value:(s.illuminated*100).toFixed(1)+'%'},{label:'이각',value:Math.abs(s.elongation).toFixed(1)+'°'},{label:'관측 구분',value:'원 궤도 교육용 모형'}],venusPhases:data};
}
export function validVenusPhaseRecord(r:Observation):r is Observation & {measurement:Measurement & {venusPhases:VenusPhaseMeasurement}} {
  const d=r.measurement?.venusPhases as VenusPhaseMeasurement | undefined;
  if(!d||r.bodyId!=='venus'||r.featureId!=='phases'||r.instrument!=='optical'||r.measurement.kind!=='education_model'||r.measurement.scenario!==VENUS_PHASE_MODEL||
    d.modelVersion!==VENUS_PHASE_MODEL||d.renderMode!=='svg'||d.planet!=='venus'||typeof d.comparisonId!=='string'||!['A','B'].includes(d.phaseId)||r.id!==venusPhaseRecordId(d.comparisonId,d.phaseId))return false;
  const expected=makeVenusPhaseMeasurement(d.comparisonId,d.day,d.phaseId,d.planet);
  return Boolean(expected&&Array.isArray(r.measurement.values)&&r.measurement.values.length===expected.values.length&&expected.values.every((v,i)=>typeof v==='number'&&typeof r.measurement.values[i]==='number'&&Math.abs(v-r.measurement.values[i]!)<=1e-6));
}
export function venusPhaseEvidence(a:Observation,b:Observation) {
  if(!validVenusPhaseRecord(a)||!validVenusPhaseRecord(b))return '동쪽 최대 이각(221일)과 내합 3주 전(271일)에 금성의 유효한 기록을 하나씩 남기세요.';
  const x=a.measurement.venusPhases!,y=b.measurement.venusPhases!;
  if(x.comparisonId!==y.comparisonId||x.phaseId===y.phaseId)return '같은 탐구 묶음의 두 날짜를 선택하세요.';
  return null;
}

/* Detailed lesson contract. The older comparison IDs above are retained solely
 * to validate and re-open records saved by the earlier implementation. */
import { AU_KM as COMMON_AU_KM, INNER_PLANETS_MODEL, earthViewSample, type EarthViewSample, type Apparition, type InnerPlanetId } from '../inner-planets.js';
import { VENUS_PHASES_TEXT as P } from './inner-lesson-texts';

export const VENUS_PHASES_SCENARIO = 'venus-phases-v1';
export const VENUS_PHASES_SOURCE_IDS = ['venus-facts', 'nssdc-venus'] as const;
export const PHASE_STEPS = {
  venus: [0, 221, 256, 292, 328, 363, 584], mercury: [0, 36, 58, 80, 116],
} as const;
export const PHASE_DAYS_PER_SECOND = { venus: 10, mercury: 2 } as const;

export function nextPhaseStep(planet: InnerPlanetId, day: number): number {
  return PHASE_STEPS[planet].find(value => value > day) ?? 0;
}
export function advancePhaseDay(planet: InnerPlanetId, day: number, dtSeconds: number): {day: number; stopped: boolean} {
  const steps = PHASE_STEPS[planet], last = steps[steps.length - 1];
  if (day >= last) return {day: last, stopped: true};
  const next = day + Math.min(.1, Math.max(0, dtSeconds)) * PHASE_DAYS_PER_SECOND[planet];
  const target = nextPhaseStep(planet, day);
  return next >= target - 1e-10 ? {day: target, stopped: true} : {day: next, stopped: false};
}
export function litPath(R: number, phaseAngleDeg: number): string {
  const rx = R * Math.abs(Math.cos(phaseAngleDeg * Math.PI / 180));
  const sweep = phaseAngleDeg < 90 ? 1 : 0;
  return `M 0 ${-R} A ${R} ${R} 0 0 1 0 ${R} A ${rx} ${R} 0 0 ${sweep} 0 ${-R} Z`;
}
export function orbitPoint(planet: InnerPlanetId, day: number) {
  const sample = earthViewSample(planet, day);
  return {cx: 150 + 132 * sample.x, cy: 150 - 132 * sample.y};
}
export function telescopeDisc(planet: InnerPlanetId, sample: EarthViewSample) {
  const r = sample.diameterArcsec * (planet === 'venus' ? 2 : 8) / 2;
  return {r, d: litPath(r, sample.phaseAngleDeg), flip: sample.elongationDeg < 0};
}
export function horizonPoint(sample: EarthViewSample) {
  return {cx: 75, cy: 128 - 2.4 * Math.abs(sample.elongationDeg), dim: Math.abs(sample.elongationDeg) < 10};
}
export function formatKm(km: number) {
  const man = Math.round(km / 100_000) * 10;
  const eok = Math.floor(man / 10_000), rest = man % 10_000;
  return [eok ? `${eok.toLocaleString('ko-KR')}억` : '', rest ? `${rest.toLocaleString('ko-KR')}만` : ''].filter(Boolean).join(' ') + (man ? ' km' : '0 km');
}
export function phaseShapeName(litFraction: number) {
  return P.shapes[litFraction >= .97 ? 0 : litFraction >= .55 ? 1 : litFraction >= .45 ? 2 : litFraction >= .03 ? 3 : 4];
}
export function skyText(apparition: Apparition) {
  return apparition === 'evening' ? P.skyEvening : apparition === 'morning' ? P.skyMorning : P.skyHidden;
}
export function phaseSceneName(planet: InnerPlanetId, day: number): string | null {
  const steps = PHASE_STEPS[planet] as readonly number[];
  const index = steps.indexOf(day);
  if (index < 0) return null;
  const names = planet === 'venus' ? ['해 뒤쪽','해에서 가장 멀리 벌어짐','가장 밝음','해 앞쪽','가장 밝음','해에서 가장 멀리 벌어짐','해 뒤쪽'] : ['해 뒤쪽','해에서 가장 멀리 벌어짐','해 앞쪽','해에서 가장 멀리 벌어짐','해 뒤쪽'];
  return names[index];
}
export function phaseStatus(sample: EarthViewSample) {
  return `${Math.round(sample.day)}일째 · ${phaseSceneName(sample.planetId, sample.day) ?? phaseShapeName(sample.litFraction)} · ${skyText(sample.apparition)}`;
}
export function phaseSpoken(sample: EarthViewSample) {
  const planet = sample.planetId === 'venus' ? '금성' : '수성';
  const scene = phaseSceneName(sample.planetId, sample.day);
  const phrase = scene === '해 뒤쪽' ? `${planet}이 해 뒤쪽에 있어요.` : scene === '해에서 가장 멀리 벌어짐' ? `${planet}이 해에서 가장 멀리 벌어졌어요.`
    : scene === '가장 밝음' ? `${planet}이 가장 밝게 보이는 때예요.` : scene === '해 앞쪽' ? `${planet}이 해 앞쪽을 지나고 있어요.` : '';
  const details = sample.apparition === 'hidden' ? `${P.skyHidden}.` : `${phaseShapeName(sample.litFraction)}이고 보이는 크기는 ${sample.diameterArcsec.toFixed(1)}각초, 밝은 부분은 ${Math.round(sample.litFraction * 100)}퍼센트예요.`;
  return [`${Math.round(sample.day)}일째.`, phrase, details].filter(Boolean).join(' ');
}
export type VenusPhasesMeasurement = {
  version: 1;
  modelVersion: typeof INNER_PLANETS_MODEL;
  planet: 'venus'; day: number; distanceAU: number; elongationDeg: number;
  litFraction: number; diameterArcsec: number; apparition: 'evening' | 'morning';
};
export function buildVenusPhasesMeasurement(day: number): VenusPhasesMeasurement | null {
  if (!Number.isInteger(day) || day < 0 || day > 584) return null;
  const s = earthViewSample('venus', day);
  if (s.apparition === 'hidden') return null;
  return {version: 1, modelVersion: INNER_PLANETS_MODEL, planet: 'venus', day, distanceAU: s.distanceAU, elongationDeg: s.elongationDeg,
    litFraction: s.litFraction, diameterArcsec: s.diameterArcsec, apparition: s.apparition};
}
export function isVenusPhasesMeasurement(value: unknown): value is VenusPhasesMeasurement {
  if (!value || typeof value !== 'object') return false;
  const d = value as Partial<VenusPhasesMeasurement>;
  const expected = typeof d.day === 'number' ? buildVenusPhasesMeasurement(d.day) : null;
  if (!expected || d.version !== 1 || d.modelVersion !== INNER_PLANETS_MODEL || d.planet !== 'venus' || d.apparition !== expected.apparition) return false;
  return (['distanceAU','elongationDeg','litFraction','diameterArcsec'] as const).every(key => {
    const v = d[key]; return typeof v === 'number' && Number.isFinite(v) && Math.abs(v - expected[key]) <= 1e-9;
  });
}
export function formatPhaseElongation(angle: number) {
  return `${angle >= 0 ? '동쪽' : '서쪽'} ${Math.abs(angle).toFixed(1)}°`;
}
export function measureVenusPhases(data: VenusPhasesMeasurement): Measurement | null {
  if (!isVenusPhasesMeasurement(data)) return null;
  return {title: P.title, kind: 'education_model', scenario: VENUS_PHASES_SCENARIO, quality: 'valid', summary: P.measurementSummary,
    unit: '″', labels: ['보이는 크기'], values: [Number(data.diameterArcsec.toFixed(1))], sourceIds: [...VENUS_PHASES_SOURCE_IDS],
    details: [
      {label:'날짜',value:`해 뒤쪽을 지난 뒤 ${data.day}일`}, {label:'지구까지',value:formatKm(data.distanceAU * COMMON_AU_KM)},
      {label:'보이는 크기',value:`${data.diameterArcsec.toFixed(1)}″`}, {label:'밝은 부분',value:`${Math.round(data.litFraction * 100)}%`},
      {label:'해와 벌어진 각',value:formatPhaseElongation(data.elongationDeg)}, {label:'보이는 때',value:skyText(data.apparition)},
      {label:'자료 유형',value:P.modelKind},
    ], venusPhases: {...data}};
}
const maxRecordDiameter = Math.max(...Array.from({length:585}, (_, day) => buildVenusPhasesMeasurement(day)?.diameterArcsec ?? 0));
export function phasePairReady(recorded: readonly VenusPhasesMeasurement[]): boolean {
  const valid = recorded.filter(isVenusPhasesMeasurement);
  if (valid.length < 2) return false;
  const sorted = [...valid].sort((a,b) => a.diameterArcsec - b.diameterArcsec);
  return sorted[0].day !== sorted[sorted.length - 1].day && sorted[sorted.length - 1].diameterArcsec / sorted[0].diameterArcsec >= 1.5;
}
export type PhaseGuideKey = 'guideMercury'|'guideCompare'|'guideSecond'|'guideSecondFar'|'guideFirst'|'guideHidden'|'guideStart';
export function phaseGuideKey({planet, day, recorded}: {planet: InnerPlanetId; day: number; recorded: readonly VenusPhasesMeasurement[]}): PhaseGuideKey {
  if (planet === 'mercury') return 'guideMercury';
  if (phasePairReady(recorded)) return 'guideCompare';
  if (recorded.length) return Math.min(...recorded.map(record => record.diameterArcsec)) > maxRecordDiameter / 1.5 ? 'guideSecondFar' : 'guideSecond';
  if (day === 221 || day === 363) return 'guideFirst';
  if (day !== 0 && earthViewSample('venus', day).apparition === 'hidden') return 'guideHidden';
  return 'guideStart';
}
export function phaseStepText(planet: InnerPlanetId, day: number) {
  const scene = phaseSceneName(planet, day) ?? '';
  const label = scene === '해에서 가장 멀리 벌어짐' ? '가장 멀리 벌어짐' : scene;
  const side = day < PHASE_STEPS[planet][Math.floor(PHASE_STEPS[planet].length / 2)] ? '저녁' : '새벽';
  const terminology = scene === '해 뒤쪽' ? '외합' : scene === '해 앞쪽' ? '내합' : label === '가장 멀리 벌어짐' ? '최대 이각' : '';
  const sided = label === '가장 멀리 벌어짐' || label === '가장 밝음';
  return {label, subtitle: `${day}일${sided ? ` · ${side}` : ''}${terminology ? ` (${terminology})` : ''}`,
    aria: `${day}일째, ${sided ? `${side} 하늘에서 ` : ''}${label}${terminology ? `, ${terminology}` : ''}`};
}
export function venusPhasesOf(record: Observation): VenusPhasesMeasurement | null {
  const d = record.measurement?.venusPhases;
  if (record.bodyId !== 'venus' || record.instrument !== 'optical' || record.measurement?.kind !== 'education_model' || record.measurement.scenario !== VENUS_PHASES_SCENARIO) return null;
  if (record.measurement.quality === 'valid' && isVenusPhasesMeasurement(d)) return d;
  return null;
}
export const VENUS_PHASE_CONDITIONS = '지구에서 본 금성 수업의 기록이 필요해요. 수업에서 금성을 기록해 주세요.';
export const VENUS_PHASE_PAIR = '서로 다른 날의 기록 두 개를 고르세요.';
export const VENUS_PHASE_RATIO = '크기 차이가 잘 보이도록, 금성이 지구에 훨씬 가깝거나 먼 날을 하나 더 기록하세요.';
export function venusPhasesEvidence(a: Observation, b: Observation): string | null {
  const x = venusPhasesOf(a), y = venusPhasesOf(b);
  if (!x || !y) return VENUS_PHASE_CONDITIONS;
  if (a.id === b.id || x.day === y.day) return VENUS_PHASE_PAIR;
  if (!phasePairReady([x,y])) return VENUS_PHASE_RATIO;
  return null;
}
export function venusPhasesBestPair(records: readonly Observation[]): [string,string] | null {
  const valid = records.flatMap(record => { const d = venusPhasesOf(record); return d ? [{record,d}] : []; }).sort((a,b) => a.d.diameterArcsec - b.d.diameterArcsec);
  if (valid.length < 2) return null;
  const first = valid[0], last = valid[valid.length - 1];
  return venusPhasesEvidence(first.record,last.record) === null ? [first.record.id,last.record.id] : null;
}
