import {SOLAR_ROTATION,sampleSolarRotation,formatSolarRotationDay,formatSolarRotationSummary} from '../solar-rotation.js';
import type {Measurement} from './types';
export type SunRotationPhase = 'A'|'B';
export type SunRotationRenderMode='webgl'|'2d'|'text';
export type SunRotationInputMethod='pointer'|'keyboard';
export const SUN_ROTATION_SCENARIO='sun-rotation-v1' as const;
export const SUN_ROTATION_SOURCE_IDS=['nasa-solar-rotation','hathaway-rightmire-rotation'] as const;
export const SUN_ROTATION_LABELS=['적도','위도 30°','위도 60°'] as const;
export type SunRotationMeasurement={
  modelVersion:typeof SOLAR_ROTATION.version;
  comparisonId:string;
  phaseId:SunRotationPhase;
  day:number;
  inputMethod:SunRotationInputMethod;
  renderMode:SunRotationRenderMode;
};
export function sunRotationRecordId(comparisonId:string,phase:SunRotationPhase){return 'sun-rotation:'+comparisonId+':'+phase;}
export function sunRotationRecordPhase(day:number):SunRotationPhase|null{
  if(day===0)return 'A';
  if(Number.isFinite(day)&&day>=24.4&&day<=25.4)return 'B';
  return null;
}
export function isSunRotationMeasurement(value:unknown):value is SunRotationMeasurement {
  if(!value||typeof value!=='object')return false;
  const m=value as Partial<SunRotationMeasurement>;
  return m.modelVersion===SOLAR_ROTATION.version&&typeof m.comparisonId==='string'
    && /^[A-Za-z0-9_-]{1,128}$/.test(m.comparisonId)
    && typeof m.day==='number' && ((m.phaseId==='A'&&sunRotationRecordPhase(m.day)==='A')||(m.phaseId==='B'&&sunRotationRecordPhase(m.day)==='B'))
    && (m.inputMethod==='pointer'||m.inputMethod==='keyboard')&&(m.renderMode==='webgl'||m.renderMode==='2d'||m.renderMode==='text');
}
export function measureSunRotation(data:SunRotationMeasurement): (Measurement&{sunRotation:SunRotationMeasurement})|null {
  if(!isSunRotationMeasurement(data))return null;
  const points=sampleSolarRotation(data.day);
  return {title:'태양 자전 관측 · '+(data.phaseId==='A'?'처음':'적도 한 바퀴 뒤'),
    kind:'education_model',quality:'valid',scenario:SUN_ROTATION_SCENARIO,unit:'°',
    summary:formatSolarRotationSummary(data.day),labels:SUN_ROTATION_LABELS,
    values:points.map(p=>p.within),sourceIds:SUN_ROTATION_SOURCE_IDS,
    details:[{label:'관측 날짜',value:formatSolarRotationDay(data.day)},
      ...points.map((p,i)=>({label:SUN_ROTATION_LABELS[i],value:p.within+'° · '+Math.round(p.lag)+'° 뒤'}))],sunRotation:{...data}};
}
export function makeSunRotationMeasurement(comparisonId:string,day:number,inputMethod:SunRotationInputMethod,renderMode:SunRotationRenderMode){
  const phaseId=sunRotationRecordPhase(day);
  return phaseId?measureSunRotation({modelVersion:SOLAR_ROTATION.version,comparisonId,phaseId,day,inputMethod,renderMode}):null;
}
