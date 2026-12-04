import {describe,expect,it} from 'vitest';
import {makeSunRotationMeasurement,sunRotationRecordId,sunRotationRecordPhase,measureSunRotation,type SunRotationMeasurement} from './sunRotation';
import {validSunRotationRecord,sunRotationComparisonEvidence,suggestedSunRotationRecords,latestIncompleteSunRotationComparison} from './sunRotationComparison';
import {missionEvidence,validateMission} from './missions';
import {JOURNAL_LABELS as T} from './journal-texts';
import {DEFAULT_SETTINGS} from './catalog';
import type {Observation} from './types';
function observation(day:number,comparisonId='same'):Observation{
 const measurement=makeSunRotationMeasurement(comparisonId,day,'keyboard','text')!;
 return {id:sunRotationRecordId(comparisonId,measurement.sunRotation.phaseId),createdAt:'2026-12-04T10:00:00Z',bodyId:'sun',featureId:'rotation',instrument:'optical',settings:DEFAULT_SETTINGS,world:{bodyId:'sun',featureId:'rotation',ship:[0,0,2],camera:[0,0,2],center:[0,0,0],sun:[0,0,0],surfaceDistance:.5,radius:1.5,time:0,aimed:true,visible:true,mode:1,region:'rotation',available:true,viewKind:'fixed'},measurement,evidenceIds:[]};
}
describe('SR-15 student-selected date bounds',()=>{
 it('only permits A=0 and B within inclusive 24.4 to 25.4',()=>{
  for (const day of [NaN,Infinity,-1,.001,6,24.3999,25.4001,36])expect(sunRotationRecordPhase(day)).toBeNull();
  expect(sunRotationRecordPhase(0)).toBe('A');
  for (const day of [24.4,24.9,25.4])expect(sunRotationRecordPhase(day)).toBe('B');
 });
 it('computes exact rounded within-lap angles and preserves input mode',()=>{
   const a=observation(0),b=observation(24.935928517);
   expect(a.measurement.values).toEqual([0,0,0]);expect(b.measurement.values).toEqual([0,346,290]);
   expect(b.measurement.sunRotation).toMatchObject({inputMethod:'keyboard',renderMode:'text',modelVersion:'solar-rotation-mdi9610-v1'});
 });
});
describe('SR-16 persisted evidence is recomputed from dates',()=>{
 it('rejects changed values, mismatched phases, wrong model and invalid ids',()=>{
  const r=observation(24.9);
  expect(validSunRotationRecord(r)).toBe(true);
  const data=r.measurement.sunRotation!;
  for(const changed of [{...data,day:18},{...data,phaseId:'A'},{...data,modelVersion:'old'}] as SunRotationMeasurement[])
    expect(measureSunRotation(changed)).toBeNull();
  expect(validSunRotationRecord({...r,id:'incorrect-id'})).toBe(false);
  expect(validSunRotationRecord({...r,measurement:{...r.measurement,values:[0,0,0]}})).toBe(false);
  expect(validSunRotationRecord({...r,measurement:{...r.measurement,labels:['X','Y','Z']}})).toBe(false);
 });
});
describe('SR-17 pair validation and evidence-based mission',()=>{
 it('accepts one valid A and B from same comparison and rejects all other pairs',()=>{
  const a=observation(0),b=observation(24.9),other=observation(24.9,'other');
  expect(sunRotationComparisonEvidence(a,b)).toBeNull();
  expect(missionEvidence('sun-rotation',[b,a]).ok).toBe(true);
  expect(missionEvidence('sun-rotation',[a,other]).ok).toBe(false);
  expect(sunRotationComparisonEvidence(b,other)).toBe(T.sunRotationPair);
  expect(validateMission('sun-rotation',[a,b],1).ok).toBe(true);
  expect(validateMission('sun-rotation',[a,b],0).reason).toBe(T.sunRotationReviewTogether);
  expect(validateMission('sun-rotation',[a,b],2).reason).toBe(T.sunRotationReviewAhead);
 });
 it('resumes an incomplete comparison and orders the journal A then B',()=>{
  const a=observation(0),b=observation(24.9),partial=observation(0,'partial');
  expect(latestIncompleteSunRotationComparison([a,b,partial])).toBe('partial');
  expect(suggestedSunRotationRecords([b,a],'same')).toEqual([a.id,b.id]);
 });
});
