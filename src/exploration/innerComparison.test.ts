import { describe, expect, it } from 'vitest';
import { buildVenusPhasesMeasurement, measureVenusPhases } from './venusPhases';
import { buildPlanetDayMeasurement, measurePlanetDay, type PlanetDayFlag } from './planetDay';
import { venusPhasesEvidence, venusPhasesBestPair, mercuryDayEvidence, venusDayEvidence, planetDayBestPair } from './innerComparison';
import { JOURNAL_LABELS as T } from './journal-texts';
import { DEFAULT_SETTINGS } from './catalog';
import type { Measurement, Observation, WorldSample } from './types';
const base={createdAt:'2026-12-04T00:00:00.000Z',featureId:'day',instrument:'optical' as const,world:{} as WorldSample,settings:DEFAULT_SETTINGS,evidenceIds:[]};
function phase(day:number,id='phase-'+day):Observation {
  return {...base, id,bodyId:'venus',measurement:measureVenusPhases(buildVenusPhasesMeasurement(day)!)!};
}
function day(planet:'mercury'|'venus',d:number,flag:PlanetDayFlag='A',id=planet+'-'+flag+'-'+d):Observation {
  return {...base,id,bodyId:planet,measurement:measurePlanetDay(buildPlanetDayMeasurement(planet,d,flag)!)!};
}
const changed=(record:Observation,measurement:Partial<Measurement>):Observation=>({...record,measurement:{...record.measurement,...measurement}});
describe('independent inner planet lesson evidence',()=>{
  it('requires modern optical model measurements, distinct visible days, and 1.5 diameter contrast',()=>{
    expect(venusPhasesEvidence(phase(221),phase(271))).toBeNull();
    expect(venusPhasesEvidence(phase(221),phase(256))).toBeNull();
    expect(venusPhasesEvidence(phase(221),phase(221,'copy'))).toBe(T.venusPhasesPair);
    expect(venusPhasesEvidence(phase(221),phase(222))).toBe(T.venusPhasesRatio);
    expect(venusPhasesEvidence(phase(221),{...phase(271),instrument:'radar'})).toBe(T.venusPhasesConditions);
    expect(venusPhasesEvidence(phase(221),changed(phase(271),{quality:'missing'}))).toBe(T.venusPhasesConditions);
    expect(venusPhasesBestPair([phase(271),phase(256),phase(221)])).toEqual(['phase-221','phase-271']);
  });
  it('accepts different same-flag Mercury noon and midnight evidence',()=>{
    expect(mercuryDayEvidence(day('mercury',0),day('mercury',88))).toBeNull();
    expect(mercuryDayEvidence(day('mercury',88),day('mercury',176))).toBeNull();
    expect(mercuryDayEvidence(day('mercury',132,'B'),day('mercury',44,'B'))).toBeNull();
    expect(mercuryDayEvidence(day('mercury',0),day('mercury',44))).toBe(T.mercuryDayPair);
    expect(mercuryDayEvidence(day('mercury',0),day('mercury',88,'B'))).toBe(T.planetDayFlag);
    expect(mercuryDayEvidence(day('mercury',0),day('venus',117))).toBe(T.planetDayConditions);
    expect(planetDayBestPair([day('mercury',176),day('mercury',88),day('mercury',0)],'mercury')).toEqual(['mercury-A-0','mercury-A-88']);
  });
  it('accepts only successive west sunrise observations for Venus',()=>{
    expect(venusDayEvidence(day('venus',0),day('venus',117))).toBeNull();
    expect(venusDayEvidence(day('venus',0),day('venus',58))).toBe(T.venusDayPair);
    expect(venusDayEvidence(day('venus',0),day('venus',0,'A','copy'))).toBe(T.venusDayPair);
    expect(venusDayEvidence(day('venus',0),day('mercury',88))).toBe(T.planetDayConditions);
    expect(planetDayBestPair([day('venus',58),day('venus',117),day('venus',0)],'venus')).toEqual(['venus-A-0','venus-A-117']);
  });
});
