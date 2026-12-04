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
export function validVenusPhaseRecord(r:Observation):boolean {
  const d=r.measurement?.venusPhases;
  if(!d||r.bodyId!=='venus'||r.featureId!=='phases'||r.instrument!=='optical'||r.measurement.kind!=='education_model'||r.measurement.scenario!==VENUS_PHASE_MODEL||
    d.modelVersion!==VENUS_PHASE_MODEL||d.renderMode!=='svg'||d.planet!=='venus'||typeof d.comparisonId!=='string'||!['A','B'].includes(d.phaseId)||r.id!==venusPhaseRecordId(d.comparisonId,d.phaseId))return false;
  const expected=makeVenusPhaseMeasurement(d.comparisonId,d.day,d.phaseId,d.planet);
  return Boolean(expected&&Array.isArray(r.measurement.values)&&r.measurement.values.length===expected.values.length&&expected.values.every((v,i)=>typeof v==='number'&&typeof r.measurement.values[i]==='number'&&Math.abs(v-r.measurement.values[i]!)<=1e-6));
}
export function venusPhaseEvidence(a:Observation,b:Observation) {
  if(![a,b].every(validVenusPhaseRecord))return '동쪽 최대 이각(221일)과 내합 3주 전(271일)에 금성의 유효한 기록을 하나씩 남기세요.';
  const x=a.measurement.venusPhases!,y=b.measurement.venusPhases!;
  if(x.comparisonId!==y.comparisonId||x.phaseId===y.phaseId)return '같은 탐구 묶음의 두 날짜를 선택하세요.';
  return null;
}
