import { sampleVenusDay, VENUS_DAY } from '../planetary-day.js';
import type { Measurement, Observation } from './types';

export type VenusDayMeasurement = {
  modelVersion: typeof VENUS_DAY.modelVersion;
  comparisonId: string;
  phaseId: 'A' | 'B';
  day: number;
  renderMode: '2d';
};
export const VENUS_DAY_FEATURE='venus_day';
export const VENUS_DAY_MISSION='venus-day';
export const VENUS_DAY_SOURCES=['venus-day-facts','venus-day-nssdc','venus-day-clouds'] as const;
const MAX_DAY=VENUS_DAY.solarDays;
export const venusDayRecordId=(data: VenusDayMeasurement)=>`venus-day:${data.comparisonId}:${data.phaseId}`;
export function makeVenusDayMeasurement(comparisonId:string, day:number): VenusDayMeasurement|null {
  if(typeof comparisonId!=='string'||!comparisonId.trim()||!Number.isFinite(day)||day<0||day>MAX_DAY)return null;
  const phaseId=day===0?'A':Math.abs(day-MAX_DAY)<=1e-7?'B':undefined;
  return phaseId?{modelVersion:VENUS_DAY.modelVersion,comparisonId,phaseId,day,renderMode:'2d'}:null;
}
export function measureVenusDay(data:VenusDayMeasurement):Measurement|null {
  if(!data||data.modelVersion!==VENUS_DAY.modelVersion||data.renderMode!=='2d')return null;
  const validated=makeVenusDayMeasurement(data.comparisonId,data.day);
  if(!validated||validated.phaseId!==data.phaseId)return null;
  const sample=sampleVenusDay(data.day);
  const phase=data.phaseId==='A'?'해돋이':'다음 해돋이';
  return {kind:'education_model', title:'금성의 하루', summary:`${phase}: 서쪽에서 뜨는 해`, unit:'일', labels:['지난 날수'],
    values:[data.day], quality:'valid', sourceIds:VENUS_DAY_SOURCES, scenario:'venus-day-v1',
    details:[{label:'관측 시점',value:phase},{label:'해가 뜨는 방향',value:'서쪽'},{label:'지난 날수',value:data.day.toFixed(2)+'일'},
      {label:'구름 회전 수',value:sample.cloudLaps.toFixed(2)+'바퀴'},{label:'탐구 묶음',value:data.comparisonId}],
    venusDay:data};
}
export function validVenusDayRecord(record:Observation):boolean {
  const data=record.measurement?.venusDay;
  if(!data||record.bodyId!=='venus'||record.instrument!=='optical'||record.featureId!==VENUS_DAY_FEATURE)return false;
  const m=measureVenusDay(data);
  return !!m&&record.id===venusDayRecordId(data)&&record.measurement.scenario===m.scenario&&record.measurement.kind===m.kind&&
    record.measurement.quality==='valid'&&record.measurement.unit===m.unit&&
    record.measurement.labels?.length===1&&record.measurement.labels[0]===m.labels[0]&&record.measurement.values?.length===1&&record.measurement.values[0]===m.values[0];
}
export function venusDayComparisonEvidence(a:Observation,b:Observation):string|null {
  if(!validVenusDayRecord(a)||!validVenusDayRecord(b))return '금성의 해돋이와 다음 해돋이 기록을 선택하세요.';
  const x=a.measurement.venusDay!,y=b.measurement.venusDay!;
  return x.comparisonId===y.comparisonId&&x.phaseId!==y.phaseId?null:'같은 탐구 묶음의 해돋이와 다음 해돋이 두 기록을 선택하세요.';
}
export function venusDayRecordPair(records:readonly Observation[], comparisonId?:string) {
  if(!comparisonId)return [];
  return records.filter(r=>validVenusDayRecord(r)&&r.measurement.venusDay?.comparisonId===comparisonId)
    .sort((a,b)=>a.measurement.venusDay!.phaseId.localeCompare(b.measurement.venusDay!.phaseId));
}
export function incompleteVenusDayComparison(records:readonly Observation[]) {
  return records.filter(validVenusDayRecord).map(r=>r.measurement.venusDay!.comparisonId).find(id=>venusDayRecordPair(records,id).length===1);
}
