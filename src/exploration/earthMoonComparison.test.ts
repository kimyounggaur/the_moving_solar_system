import { describe, expect, it } from 'vitest';
import { BODY_BY_ID, DEFAULT_SETTINGS, SOURCES } from './catalog';
import { buildMoonPhasesMeasurement, measureMoonPhases, MOON_PHASES_SOURCE_IDS } from './moonPhases';
import { moonPhasesEvidence, moonPhasesOf, orderedMoonRecords, suggestedMoonRecords } from './earthMoonComparison';
import { JOURNAL_LABELS as T } from './journal-texts';
import { missionEvidence, validateMission } from './missions';
import { isSessionObservation, listConclusions, listObservations, retryObservation, saveConclusion, saveObservation } from './journal';
import type { Observation } from './types';

function record(day:number):Observation {
  const measurement = measureMoonPhases(buildMoonPhasesMeasurement(day)!)!;
  const radius=BODY_BY_ID.moon.radius;
  return {
    id:`moon-phases-${day}`,createdAt:'2026-12-05T00:00:00Z',bodyId:'moon',featureId:'day',instrument:'optical',settings:DEFAULT_SETTINGS,
    world:{bodyId:'moon',featureId:'day',ship:[radius*1.5,0,0],camera:[radius*1.5,0,0],center:[0,0,0],sun:[10,0,0],radius,surfaceDistance:.5*radius,time:10,aimed:true,visible:true,available:true,mode:1,region:'day',viewKind:'fixed'},
    measurement,evidenceIds:measurement.sourceIds,
  };
}

describe('Moon phases classroom evidence',()=>{
  it('accepts the exact model payload, rejecting another body, instrument, kind, condition, model or forged value',()=>{
    const a=record(7.4);
    expect(moonPhasesOf(a)).toEqual(a.measurement.moonPhases);
    expect(moonPhasesOf({...a,bodyId:'earth'})).toBeNull();
    expect(moonPhasesOf({...a,instrument:'thermal'})).toBeNull();
    for(const m of [
      {...a.measurement, scenario:'other'},
      {...a.measurement, kind:'public_observation' as const},
      {...a.measurement, quality:'missing' as const},
      {...a.measurement,moonPhases:{...a.measurement.moonPhases!,litFraction:a.measurement.moonPhases!.litFraction+1e-6}},
      {...a.measurement,moonPhases:undefined},
    ]) expect(moonPhasesOf({...a,measurement:m})).toBeNull();
  });

  it('requires two distinct days with lit-area contrast at least 0.4, regardless of selection order',()=>{
    for(const [a,b] of [[7.4,14.8],[0,7.4],[3.7,14.8],[14.8,22.1]]){
      expect(moonPhasesEvidence(record(a),record(b))).toBeNull();
      expect(moonPhasesEvidence(record(b),record(a))).toBeNull();
    }
    for(const [a,b] of [[3.7,7.4],[7.4,22.1]]){
      expect(moonPhasesEvidence(record(a),record(b))).toBe(T.moonPhasesContrast);
      expect(moonPhasesEvidence(record(b),record(a))).toBe(T.moonPhasesContrast);
    }
    const a=record(7.4),b=record(14.8);
    expect(moonPhasesEvidence(a,{...a,id:'different'})).toBe(T.moonPhasesPair);
    expect(moonPhasesEvidence(a,{...b,measurement:{...b.measurement,moonPhases:undefined}})).toBe(T.moonPhasesConditions);
    expect(missionEvidence('moon-phases',[record(3.7),a]).reason).toBe(T.moonPhasesContrast);
  });

  it('suggests the largest distinct contrast, ordering by date and ignoring unusable records',()=>{
    const a=record(3.7),b=record(7.4),c=record(14.8),invalid={...record(0),instrument:'thermal' as const};
    expect(suggestedMoonRecords([b,a,c,invalid])).toEqual([a.id,c.id]);
    expect(suggestedMoonRecords([a,b])).toBeNull();
    expect(suggestedMoonRecords([b])).toBeNull();
    expect(suggestedMoonRecords([b,{...b,id:'same-day'}])).toBeNull();
    expect(orderedMoonRecords([c,b,a]).map(r=>r.id)).toEqual([a.id,b.id,c.id]);
  });

  it('provides specific review for each misconception and an explanation for the correct option',()=>{
    const pair=[record(7.4),record(14.8)];
    expect(validateMission('moon-phases',pair,1)).toMatchObject({ok:true,reason:T.submitted+' '+T.moonPhasesExplain});
    expect(validateMission('moon-phases',pair,0)).toMatchObject({ok:false,reason:T.moonPhasesReviewShadow});
    expect(validateMission('moon-phases',pair,2)).toMatchObject({ok:false,reason:T.moonPhasesReviewGlow});
  });

  it('preserves the journal detail contract and source catalog',()=>{
    expect(record(7.4).measurement.details?.map(d=>d.label)).toEqual([
      '날짜','모양','밝게 보이는 부분','햇빛을 받는 부분','해와 벌어진 각','지구 그림자 방향과 벌어진 각','뜨고 지는 때','자료 유형',
    ]);
    expect(record(14.8).measurement.details?.find(d=>d.label==='뜨고 지는 때')?.value).toBe('18시에 떠서 6시에 짐');
    expect(MOON_PHASES_SOURCE_IDS.map(id=>SOURCES[id]?.kind)).toEqual(['public_observation','physical_calculation','public_observation']);
  });

  it('retains photo-free records, linked source snapshots and conclusions while storage is unavailable',async()=>{
    const pair=[{...record(0),id:'moon-session-0'},{...record(14.8),id:'moon-session-14.8'}];
    for(const item of pair) {
      expect((await saveObservation(item)).persistent).toBe(false);
      expect(isSessionObservation(item.id)).toBe(true);
      expect((await retryObservation(item.id)).persistent).toBe(false);
    }
    const saved=(await listObservations()).filter(r=>pair.some(x=>r.id===x.id));
    expect(saved).toHaveLength(2);
    expect(saved[0].photo).toBeUndefined();
    expect(saved[0].sourceCatalogVersion).toBe('2026-12-09.v7');
    expect(saved[0].sourcesAtCapture?.map(card=>card.id)).toEqual([...MOON_PHASES_SOURCE_IDS]);
    expect(missionEvidence('moon-phases',saved).ok).toBe(true);
    const conclusion={id:'moon-phases' as const,recordIds:saved.map(r=>r.id),answer:1,explanation:'달은 언제나 해 쪽 절반이 밝다.',completed:true,updatedAt:'2026-12-05T00:00:00Z'};
    expect((await saveConclusion(conclusion)).persistent).toBe(false);
    expect(await listConclusions()).toContainEqual(conclusion);
  });
});
