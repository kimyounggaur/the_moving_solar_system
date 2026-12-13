import { it, expect } from 'vitest';
import { solarObservation, shiftQuarter } from './solarTimeEvidence';
import { missionEvidence, validateMission } from './missions';
import { saveObservation, listObservations, saveConclusion, isSessionObservation, isSessionConclusion } from './journal';
const time=Date.parse('2027-01-31T22:05:00+09:00');
const first={utcMs:time,version:'1',mode:'actual' as const,sun:'Cap',night:'Cnc',longitudeDeg:310};
const other={...first,utcMs:shiftQuarter(time),sun:'Ari',night:'Lib',longitudeDeg:40};
const id='seasonal-constellations';
const a=solarObservation(id,first),b=solarObservation(id,other);
it('compares 3 calendar months in KST with end-of-month clamping',()=>{
  expect(other.utcMs).toBe(Date.parse('2027-04-30T22:05:00+09:00'));
  expect(missionEvidence(id,[]).ok).toBe(false);
  expect(missionEvidence(id,[a]).ok).toBe(false);
  expect(missionEvidence(id,[a,{...a,id:'other-id'}]).ok).toBe(false);
  expect(missionEvidence(id,[a,solarObservation(id,{...other,utcMs:other.utcMs+86400000})]).ok).toBe(false);
  expect(missionEvidence(id,[a,solarObservation(id,{...other,mode:'model'})]).ok).toBe(false);
  expect(validateMission(id,[b,a],1).ok).toBe(true);
  expect(validateMission(id,[a,b],2).ok).toBe(false);
});
it('session-only evidence cannot turn into a persistent conclusion',async()=>{
  const pair=[a,b];
  for(const row of pair) {
    expect(await saveObservation(row)).toMatchObject({persistent:false});
    expect(isSessionObservation(row.id)).toBe(true);
  }
  expect((await listObservations()).filter(r=>r.id===a.id)).toHaveLength(1);
  expect(await saveConclusion({id,answer:1,recordIds:[a.id,b.id],explanation:'공전',completed:true,updatedAt:new Date().toISOString()})).toEqual({persistent:false});
  expect(isSessionConclusion(id)).toBe(true);
});
