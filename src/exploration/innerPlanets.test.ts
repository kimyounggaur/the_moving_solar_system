import { describe, expect, it } from 'vitest';
import { INNER_PLANETS, sampleVenusPhases, maxElongation, synodicPeriod, makeVenusPhaseMeasurement, validVenusPhaseRecord, venusPhaseRecordId } from './venusPhases';
import { MERCURY_SPIN, MERCURY_YEAR, MERCURY_SOLAR_DAY, sampleMercuryDay, makeMercuryDayMeasurement, validMercuryDayRecord, mercuryDayRecordId } from './mercuryDay';
import { missionEvidence,validateMission } from './missions';
import { DEFAULT_SETTINGS } from './catalog';
import type { Observation,Measurement } from './types';
import { findInnerLessonActivity,innerLessonActivity,recommendedActivity } from './activity-routing';

describe('A: Venus phase and elongation circular orbit model',()=>{
  it('uses true AU ratio, actual periods and deterministic phase, distance and apparent diameter',()=>{
    expect(INNER_PLANETS.venus.radiusAU).toBe(.723);
    expect(synodicPeriod('venus')).toBeCloseTo(583.9,0);
    expect(maxElongation('venus')).toBeCloseTo(46.3,1);
    expect(maxElongation('mercury')).toBeCloseTo(22.8,1);
    const rows=[
      [0,257.8,9.7,100,0],
      [221,103.4,24.1,50,46.3],
      [256,64.1,39,26,39.6],
      [271,50.36,49.6,13,28.7],
      [292,41.4,60.3,0,0],
    ];
    for(const [day,dist,diameter,lit,elongation] of rows){
      const s=sampleVenusPhases(day);
      expect(Math.abs(s.distanceKm/1e6-dist)).toBeLessThan(.18);
      expect(Math.abs(s.angularDiameter-diameter)).toBeLessThan(.15);
      expect(Math.abs(s.illuminated*100-lit)).toBeLessThan(.7);
      expect(Math.abs(Math.abs(s.elongation)-elongation)).toBeLessThan(.15);
      expect(s).toEqual(sampleVenusPhases(day));
    }
    expect(sampleVenusPhases(221).sky).toBe('저녁 · 서쪽 하늘');
    expect(sampleVenusPhases(363).sky).toBe('새벽 · 동쪽 하늘');
    expect(sampleVenusPhases(0).sky).toContain('관측 불가');
  });
  it('reveals greater apparent size and narrower crescent, and model brightness peaks near 256 days',()=>{
    const a=sampleVenusPhases(221),b=sampleVenusPhases(271);
    expect(b.distanceKm).toBeLessThan(a.distanceKm); expect(b.angularDiameter).toBeGreaterThan(a.angularDiameter);expect(b.illuminated).toBeLessThan(a.illuminated);
    expect(sampleVenusPhases(256).brightness).toBeGreaterThan(sampleVenusPhases(221).brightness);
    expect(sampleVenusPhases(256).brightness).toBeGreaterThan(sampleVenusPhases(271).brightness);
  });
});
describe('B: Mercury eccentric orbit and 3:2 resonance',()=>{
  it('has an exact model resonance, alternating noon then midnight then noon',()=>{
    expect(MERCURY_SPIN).toBeCloseTo(58.65,2);expect(MERCURY_YEAR).toBeCloseTo(87.97,2);expect(MERCURY_SOLAR_DAY).toBeCloseTo(175.94,2);
    const first=sampleMercuryDay(0), second=sampleMercuryDay(MERCURY_YEAR), third=sampleMercuryDay(MERCURY_SOLAR_DAY);
    expect(first.altitude).toBeCloseTo(90,8);
    expect(second.altitude).toBeCloseTo(-90,8);
    expect(third.altitude).toBeCloseTo(90,8);
    expect(third.spins).toBeCloseTo(3,8);expect(third.orbits).toBeCloseTo(2,8);
    expect(sampleMercuryDay(0,90).altitude).toBeCloseTo(0,8);
  });
  it('has approximately eight days of reverse apparent solar motion near perihelion',()=>{
    const s=sampleMercuryDay(0),far=sampleMercuryDay(MERCURY_YEAR/2);
    expect(s.sunDiameter).toBeCloseTo(1.73,1);
    expect(far.sunDiameter).toBeCloseTo(1.14,1);
    expect(s.retrograde).toBe(true);expect(sampleMercuryDay(4.5).retrograde).toBe(false);expect(far.retrograde).toBe(false);
    const times=Array.from({length:880},(_,i)=>i/10).filter(d=>sampleMercuryDay(d).retrograde);
    expect(times.length/10).toBeGreaterThan(7);expect(times.length/10).toBeLessThan(9);
    expect(s.angularSpeed).toBeGreaterThan(360/MERCURY_SPIN);
  });
});

function record(body:'venus'|'mercury',phase:'A'|'B',group='lesson',day?:number) {
 const feature=body==='venus'?'phases':'solar-day';
 const measurement=(body==='venus'?makeVenusPhaseMeasurement(group,day??(phase==='A'?221:271),phase,'venus'):makeMercuryDayMeasurement(group,day??(phase==='A'?0:88),phase,0))!;
 return {id:body==='venus'?venusPhaseRecordId(group,phase):mercuryDayRecordId(group,phase),bodyId:body,featureId:feature,instrument:'optical',measurement,evidenceIds:measurement.sourceIds,createdAt:'2026-12-04T00:00:00.000Z',settings:DEFAULT_SETTINGS,world:{}} as Observation;
}
describe('independent classroom records, provenance, and routing',()=>{
 it('only saves the two mission dates in the specified model',()=>{
   expect(makeVenusPhaseMeasurement('x',0,'A','venus')).toBeNull();
   expect(makeVenusPhaseMeasurement('x',221,'A','mercury')).toBeNull();
   expect(makeMercuryDayMeasurement('x',88,'B',90)).toBeNull();
   expect(makeMercuryDayMeasurement('x',87,'B',0)).toBeNull();
 });
 it('recalculates saved observations and requires the same comparison group',()=>{
   for(const body of ['venus','mercury'] as const){
     const a=record(body,'A'),b=record(body,'B');
     const valid=body==='venus'?validVenusPhaseRecord:validMercuryDayRecord;
     const mission=body==='venus'?'venus-phases':'mercury-day';
     expect(valid(a)).toBe(true);expect(valid(b)).toBe(true);
     expect(valid({...a,measurement:{...a.measurement,values:[0,0,0]}})).toBe(false);
     expect(missionEvidence(mission,[a,b]).ok).toBe(true);
     expect(validateMission(mission,[a,b],1).ok).toBe(true);
     expect(validateMission(mission,[a,b],0).ok).toBe(false);
     expect(missionEvidence(mission,[a,record(body,'B','other')]).ok).toBe(false);
   }
 });
 it('retains existing heat/radar routes and supports dedicated new activities',()=>{
   expect(recommendedActivity('mercury')?.instrument).toBe('thermal');
   expect(recommendedActivity('venus')?.instrument).toBe('radar');
   expect(innerLessonActivity('venus')?.lesson).toBe('venusPhases');
   expect(findInnerLessonActivity('mercury','mercury-day')?.lesson).toBe('mercuryDay');
   expect(innerLessonActivity('sun')).toBeNull();
 });
});
