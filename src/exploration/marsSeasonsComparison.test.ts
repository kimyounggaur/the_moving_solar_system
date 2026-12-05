import { describe, expect, it } from 'vitest';
import { BODY_BY_ID, DEFAULT_SETTINGS, SOURCES } from './catalog';
import { JOURNAL_LABELS as T } from './journal-texts';
import { buildMarsSeasonsMeasurement, measureMarsSeasons, MARS_SEASONS_SOURCE_IDS } from './marsSeasons';
import { marsSeasonsEvidence, marsSeasonsOf, orderedMarsSeasonRecords, suggestedMarsSeasonRecords } from './marsSeasonsComparison';
import { missionEvidence, validateMission } from './missions';
import { isSessionObservation, listConclusions, listObservations, retryObservation, saveConclusion, saveObservation } from './journal';
import { buildSunsetMeasurement, collectSample, isMarsSunsetMeasurement, SUNSET_REFERENCE_T } from './marsSunset';
import type { Observation } from './types';

function record(sol: number): Observation {
  const measurement = measureMarsSeasons(buildMarsSeasonsMeasurement(sol)!)!;
  const radius = BODY_BY_ID.mars.radius;
  return {
    id: 'mars-seasons-'+sol, createdAt:'2026-12-05T00:00:00Z', bodyId:'mars', featureId:'seasons',
    instrument:'optical', settings:DEFAULT_SETTINGS,
    world: {bodyId:'mars', featureId:'seasons', ship:[radius*1.5,0,0], camera:[radius*1.5,0,0],
      center:[0,0,0], sun:[10,0,0], radius, surfaceDistance:.5*radius, time:10, aimed:true,
      visible:true, available:true, mode:1, region:'spectral', viewKind:'fixed'},
    measurement, evidenceIds:measurement.sourceIds,
  };
}

describe('Mars seasons classroom evidence', ()=>{
  it('accepts the exact model payload and rejects incorrect body, instrument, quality, scenario, kind, version or values', ()=>{
    const a=record(193.4), b=record(514.7);
    expect(marsSeasonsOf(a)).toEqual(a.measurement.marsSeasons);
    expect(marsSeasonsEvidence(a,b)).toBeNull();
    const invalid: Observation[] = [
      {...a,bodyId:'earth'}, {...a,instrument:'thermal'},
      ...[
        {...a.measurement, scenario:'other'}, {...a.measurement, kind:'public_observation' as const},
        {...a.measurement, quality:'missing' as const},
        {...a.measurement, marsSeasons:undefined},
        {...a.measurement, marsSeasons:{...a.measurement.marsSeasons!,modelVersion:'old' as 'mars-v1'}},
        {...a.measurement, marsSeasons:{...a.measurement.marsSeasons!,northCapEdgeDeg:a.measurement.marsSeasons!.northCapEdgeDeg+1e-6}},
      ].map(measurement=>({...a,measurement})),
    ];
    for(const item of invalid) {
      expect(marsSeasonsOf(item)).toBeNull();
      expect(marsSeasonsEvidence(item,b)).toBe(T.marsSeasonsConditions);
    }
  });

  it('excludes valid Mars sunset records from seasons evidence', ()=>{
    const a=record(193.4);
    const t=SUNSET_REFERENCE_T;
    const marsSunset=buildSunsetMeasurement(t,{near:collectSample('near',t)!,far:collectSample('far',t)!});
    expect(isMarsSunsetMeasurement(marsSunset)).toBe(true);
    const sunset = {...a,featureId:'spectral',measurement:{...a.measurement,scenario:'mars_sunset_comparison',
      marsSeasons:undefined,marsSunset:marsSunset!}};
    expect(marsSeasonsOf(sunset)).toBeNull();
    expect(marsSeasonsEvidence(a,sunset)).toBe(T.marsSeasonsConditions);
  });

  it('requires different sols and IDs and the threshold of ten degrees at full precision', ()=>{
    for(const [x,y] of [[193.4,514.7],[151.1,485.4],[63.6,371.9]]) {
      expect(marsSeasonsEvidence(record(x),record(y))).toBeNull();
      expect(marsSeasonsEvidence(record(y),record(x))).toBeNull();
    }
    for(const [x,y] of [[63.6,0],[193.4,371.9],[0,514.7]]) {
      expect(marsSeasonsEvidence(record(x),record(y))).toBe(T.marsSeasonsContrast);
      expect(marsSeasonsEvidence(record(y),record(x))).toBe(T.marsSeasonsContrast);
    }
    const a=record(193.4),b=record(514.7);
    expect(marsSeasonsEvidence(a,{...a,id:'different'})).toBe(T.marsSeasonsPair);
    expect(marsSeasonsEvidence(a,{...b,id:a.id})).toBe(T.marsSeasonsPair);
    expect(missionEvidence('mars-seasons',[a,a]).ok).toBe(false);
    expect(missionEvidence('mars-seasons',[record(63.6),record(0)]).reason).toBe(T.marsSeasonsContrast);
  });

  it('suggests the largest contrast, excludes invalid or identical records, and orders by sol', ()=>{
    const a=record(193.4),b=record(371.9),c=record(514.7),d=record(63.6);
    const invalid={...record(0),instrument:'thermal' as const};
    expect(suggestedMarsSeasonRecords([c,b,a,d,invalid])).toEqual([a.id,c.id]);
    expect(suggestedMarsSeasonRecords([a,b])).toBeNull();
    expect(suggestedMarsSeasonRecords([a])).toBeNull();
    expect(suggestedMarsSeasonRecords([a,{...c,id:a.id}])).toBeNull();
    expect(suggestedMarsSeasonRecords([a,{...a,id:'same-sol'}])).toBeNull();
    const input=[c,b,a,d];
    expect(orderedMarsSeasonRecords(input).map(r=>r.id)).toEqual([d.id,a.id,b.id,c.id]);
    expect(input.map(r=>r.id)).toEqual([c.id,b.id,a.id,d.id]);
  });

  it('returns specific feedback for each answer only after valid evidence', ()=>{
    const pair=[record(193.4),record(514.7)];
    expect(validateMission('mars-seasons',pair,0)).toMatchObject({ok:false,reason:T.marsSeasonsReviewDistance});
    expect(validateMission('mars-seasons',pair,1)).toMatchObject({ok:true,reason:T.submitted+' '+T.marsSeasonsExplain});
    expect(validateMission('mars-seasons',pair,2)).toMatchObject({ok:false,reason:T.marsSeasonsReviewWater});
    expect(validateMission('mars-seasons',[record(0),record(514.7)],1)).toMatchObject({ok:false,reason:T.marsSeasonsContrast});
  });

  it('retains photo-free observations, source snapshots and a completed mission in a blocked-storage session', async()=>{
    const pair=[{...record(193.4),id:'mars-session-summer'},{...record(514.7),id:'mars-session-winter'}];
    for(const item of pair) {
      expect((await saveObservation(item)).persistent).toBe(false);
      expect(isSessionObservation(item.id)).toBe(true);
      expect((await retryObservation(item.id)).persistent).toBe(false);
    }
    const saved=(await listObservations()).filter(r=>pair.some(a=>a.id===r.id));
    expect(saved).toHaveLength(2);
    expect(saved.every(r=>r.photo===undefined)).toBe(true);
    expect(saved[0].sourcesAtCapture?.map(card=>card.id)).toEqual([...MARS_SEASONS_SOURCE_IDS]);
    expect(SOURCES['mars-north-cap-hubble'].observedAt).toBe('1996-10-08~1997-03-30');
    expect(missionEvidence('mars-seasons',saved).ok).toBe(true);
    const conclusion={id:'mars-seasons' as const,recordIds:saved.map(r=>r.id),answer:1,explanation:'북반구 겨울에 이산화탄소가 얼어 서리가 넓어졌어요.',completed:true,updatedAt:'2026-12-05T00:00:00Z'};
    expect((await saveConclusion(conclusion)).persistent).toBe(false);
    expect(await listConclusions()).toContainEqual(conclusion);
  });
});
