import {measureSunRotation,sunRotationRecordId,SUN_ROTATION_SCENARIO,type SunRotationMeasurement} from './sunRotation';
import {JOURNAL_LABELS as T} from './journal-texts';
import type {Observation} from './types';
type SunRecord=Observation&{measurement:Observation['measurement']&{sunRotation:SunRotationMeasurement}};
export function validSunRotationRecord(record:Observation):record is SunRecord{
  const m=record.measurement, data=m?.sunRotation;
  if(!data||record.bodyId!=='sun'||record.featureId!=='rotation'||record.instrument!=='optical'
    ||m.kind!=='education_model'||m.quality!=='valid'||m.scenario!==SUN_ROTATION_SCENARIO||m.unit!=='°'
    ||record.id!==sunRotationRecordId(data.comparisonId,data.phaseId))return false;
  const calculated=measureSunRotation(data);
  return !!calculated&&Array.isArray(m.labels)&&m.labels.length===3&&m.labels.every((label,i)=>label===calculated.labels[i])
    &&Array.isArray(m.values)&&m.values.length===3&&m.values.every((value,i)=>value===calculated.values[i]);
}
export function sunRotationOf(record:Observation){
  return validSunRotationRecord(record)?record.measurement.sunRotation:null;
}
export function sunRotationComparisonEvidence(a:Observation,b:Observation):string|null {
  if(!validSunRotationRecord(a)||!validSunRotationRecord(b))return T.sunRotationConditions;
  const x=a.measurement.sunRotation,y=b.measurement.sunRotation;
  if(x.phaseId===y.phaseId)return T.sunRotationPair;
  return x.comparisonId!==y.comparisonId?T.sunRotationSession:null;
}
export function orderedSunRotationRecords(records:readonly Observation[]){
  return [...records].sort((a,b)=>Number(sunRotationOf(a)?.phaseId==='B')-Number(sunRotationOf(b)?.phaseId==='B'));
}
export function suggestedSunRotationRecords(records:readonly Observation[],comparisonId?:string){
  return comparisonId?orderedSunRotationRecords(records.filter(validSunRotationRecord).filter(r=>r.measurement.sunRotation.comparisonId===comparisonId)).map(r=>r.id):[];
}
export function latestIncompleteSunRotationComparison(records:readonly Observation[]){
  const groups=new Map<string,Set<string>>();
  for(const r of records.filter(validSunRotationRecord).sort((a,b)=>(b.createdAt??'').localeCompare(a.createdAt??''))){
    const data=r.measurement.sunRotation, phases=groups.get(data.comparisonId)??new Set<string>();
    phases.add(data.phaseId);groups.set(data.comparisonId,phases);
  }
  return [...groups].find(([,phases])=>phases.has('A')&&!phases.has('B'))?.[0];
}
