import type { Measurement, Observation } from './types';
import type { Point2 } from './venusPhases';
import { AU_KM } from './venusPhases';
import { solarDayPeriod } from '../planetary-day.js';

export const MERCURY_DAY_MODEL='mercury-day-v1';
export const MERCURY_YEAR=87.97;
export const MERCURY_SPIN=MERCURY_YEAR*2/3;
export const MERCURY_SOLAR_DAY=solarDayPeriod(MERCURY_SPIN,MERCURY_YEAR);
export const MERCURY_ECCENTRICITY=.2056;
export const MERCURY_A=.3871;
export const MERCURY_PRESETS=[0,44,88,132,176] as const;
export type MercuryLongitude=0|90|180|270;
export const wrapDeg=(deg:number)=>((deg+180)%360+360)%360-180;
const toDeg=180/Math.PI;
const tau=2*Math.PI;
const clamp=(n:number,a:number,b:number)=>Number.isFinite(n)?Math.max(a,Math.min(b,n)):a;

/** Kepler equation M=E-e sin E, with a continuous true anomaly. */
export function mercuryOrbit(day:number) {
  const mean=day/MERCURY_YEAR*tau;
  const e=MERCURY_ECCENTRICITY;
  let eccentric=mean;
  for(let n=0;n<10;n++)eccentric-=(eccentric-e*Math.sin(eccentric)-mean)/(1-e*Math.cos(eccentric));
  const wrapped=Math.atan2(Math.sqrt(1-e*e)*Math.sin(eccentric),Math.cos(eccentric)-e);
  const anomaly=wrapped+tau*Math.round((mean-wrapped)/tau);
  const radius=MERCURY_A*(1-e*Math.cos(eccentric));
  const position:Point2=[radius*Math.cos(anomaly),radius*Math.sin(anomaly)];
  const angularSpeed=(tau/MERCURY_YEAR)*Math.sqrt(1-e*e)/(1-e*Math.cos(eccentric))**2*toDeg;
  return {position,anomaly,radius,angularSpeed};
}
export function sampleMercuryDay(day:number,longitude:MercuryLongitude=0) {
  day=clamp(day,0,176);
  const orbit=mercuryOrbit(day);
  const spins=day/MERCURY_SPIN,orbits=day/MERCURY_YEAR;
  const flagAngle=Math.PI+tau*spins+longitude/toDeg;
  const solarHourAngle=wrapDeg((flagAngle-Math.PI-orbit.anomaly)*toDeg);
  const altitude=90-Math.abs(solarHourAngle);
  const sunDiameter=2*Math.atan(695700/(orbit.radius*AU_KM))*toDeg;
  const retrograde=orbit.angularSpeed>360/MERCURY_SPIN;
  return {day,longitude,...orbit,spins,orbits,flagAngle,solarHourAngle,altitude,sunDiameter,retrograde,reverseRate:orbit.angularSpeed-360/MERCURY_SPIN};
}
export type MercuryDayMeasurement={modelVersion:typeof MERCURY_DAY_MODEL;comparisonId:string;phaseId:'A'|'B';day:number;longitude:0;renderMode:'svg'};
export const mercuryDayRecordId=(group:string,phase:'A'|'B')=>`mercury-day:${group}:${phase}`;
export const mercuryDayTarget=(phase:'A'|'B')=>phase==='A'?0:88;
export function makeMercuryDayMeasurement(comparisonId:string,day:number,phaseId:'A'|'B',longitude:MercuryLongitude):Measurement|null {
  if(!comparisonId.trim()||longitude!==0||!Number.isFinite(day)||day<0||Math.abs(day-mercuryDayTarget(phaseId))>.5)return null;
  const s=sampleMercuryDay(day,longitude);
  const data:MercuryDayMeasurement={modelVersion:MERCURY_DAY_MODEL,comparisonId,phaseId,day,longitude:0,renderMode:'svg'};
  return {kind:'education_model',scenario:MERCURY_DAY_MODEL,title:'수성의 3:2 하루',summary:phaseId==='A'?'근일점 · 첫 번째 한낮':'공전 한 바퀴 뒤 · 한밤',
    unit:'',labels:['자전 (바퀴)','공전 (바퀴)','태양 고도 (°)'],values:[s.spins,s.orbits,s.altitude],sourceIds:['mercury-day-facts','mercury-resonance'],
    details:[{label:'날짜',value:day.toFixed(1)+'일째'},{label:'깃발 경도',value:'0°'},{label:'자전',value:s.spins.toFixed(2)+'바퀴'},{label:'공전',value:s.orbits.toFixed(2)+'바퀴'},{label:'태양 고도',value:s.altitude.toFixed(1)+'°'},{label:'관측 구분',value:'타원 궤도 교육용 계산'}],mercuryDay:data};
}
export function validMercuryDayRecord(r:Observation):boolean {
  const d=r.measurement?.mercuryDay;
  if(!d||r.bodyId!=='mercury'||r.featureId!=='solar-day'||r.instrument!=='optical'||r.measurement.kind!=='education_model'||r.measurement.scenario!==MERCURY_DAY_MODEL||
    d.modelVersion!==MERCURY_DAY_MODEL||d.renderMode!=='svg'||d.longitude!==0||typeof d.comparisonId!=='string'||!['A','B'].includes(d.phaseId)||r.id!==mercuryDayRecordId(d.comparisonId,d.phaseId))return false;
  const expected=makeMercuryDayMeasurement(d.comparisonId,d.day,d.phaseId,d.longitude);
  return Boolean(expected&&Array.isArray(r.measurement.values)&&r.measurement.values.length===expected.values.length&&expected.values.every((v,i)=>typeof v==='number'&&typeof r.measurement.values[i]==='number'&&Math.abs(v-r.measurement.values[i]!)<=1e-6));
}
export function mercuryDayEvidence(a:Observation,b:Observation) {
  if(![a,b].every(validMercuryDayRecord))return '경도 0° 깃발의 0일째 한낮과 88일째 유효한 기록을 하나씩 남기세요.';
  const x=a.measurement.mercuryDay!,y=b.measurement.mercuryDay!;
  if(x.comparisonId!==y.comparisonId||x.phaseId===y.phaseId)return '같은 탐구 묶음의 두 날짜를 선택하세요.';
  return null;
}
