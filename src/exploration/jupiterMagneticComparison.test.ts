import {describe, expect, it} from 'vitest';
import {BODY_BY_ID,DEFAULT_SETTINGS,SOURCES} from './catalog';
import {
  JUPITER_HUBBLE_SOURCE_ID,jupiterFootprint,jupiterRecordId,makeJupiterMeasurement,
  type JupiterPhase,type JupiterRenderMode,type JupiterUV,
} from './jupiterMagnetic';
import {
  jupiterMagneticOf,jupiterComparisonEvidence,jupiterHasHubbleSource,latestIncompleteJupiterComparison,
  orderedJupiterRecords,suggestedJupiterRecords,validJupiterRecord,
} from './jupiterMagneticComparison';
import {isSessionConclusion,isSessionObservation,linkObservationSource,listConclusions,listObservations,retryObservation,
  saveConclusion,saveObservation,updateObservationNote} from './journal';
import {missionEvidence,validateMission} from './missions';
import {JOURNAL_LABELS as T} from './journal-texts';
import type {Observation} from './types';

function observation(phase:JupiterPhase,comparisonId='jupiter-resume',renderMode:JupiterRenderMode='webgl',
  uv:JupiterUV=jupiterFootprint(phase).uv):Observation {
  const radius=BODY_BY_ID.jupiter.radius;
  return {
    id:jupiterRecordId(comparisonId,phase), createdAt:'2026-12-02T12:00:00Z',
    bodyId:'jupiter',featureId:'magnetic',instrument:'optical',
    world:{bodyId:'jupiter',featureId:'magnetic',ship:[5,0,0],camera:[7,0,0],center:[4,0,0],sun:[0,0,0],
      surfaceDistance:1-radius,radius,time:10,aimed:true,visible:true,mode:1,region:'near',available:true},
    settings:DEFAULT_SETTINGS,
    measurement:makeJupiterMeasurement(comparisonId,phase,uv,'pointer',renderMode)!,
    evidenceIds:[],
  };
}

describe('Jupiter Io footprint journal and evidence',()=>{
  const a=observation('A'), b=observation('B','jupiter-resume','2d');
  it('accepts an A/B pair without a source or photograph regardless of rendering mode and record order',()=>{
    expect(a.photo).toBeUndefined();
    expect(a.evidenceIds).toEqual([]);
    for(const mode of ['webgl','2d','text'] as const) {
      expect(jupiterComparisonEvidence(a,observation('B','jupiter-resume',mode))).toBeNull();
    }
    expect(validateMission('jupiter-io-footprint',[a,b],1).ok).toBe(true);
    expect(validateMission('jupiter-io-footprint',[b,a],0).reason).toBe(T.jupiterReviewOval);
    expect(validateMission('jupiter-io-footprint',[b,a],2).reason).toBe(T.jupiterReviewConnection);
    expect(orderedJupiterRecords([b,a])).toEqual([a,b]);
  });
  it('keeps ordinary Jupiter records and old versions readable but excludes them from the new mission',()=>{
    for(const invalid of [
      {...b,bodyId:'earth'},
      {...b,featureId:'radiation'},
      {...b,instrument:'magnetometer'} as const,
      {...b,id:'arbitrary'},
      {...b,measurement:{...b.measurement,jupiterMagnetic:undefined}},
      {...b,measurement:{...b.measurement,jupiterMagnetic:{...b.measurement.jupiterMagnetic!,modelVersion:'older'}}} as unknown as Observation,
      {...b,measurement:{...b.measurement,scenario:'local-field'}},
    ]) {
      expect(jupiterMagneticOf(invalid)).toBeNull();
      expect(missionEvidence('jupiter-io-footprint',[a,invalid]).ok).toBe(false);
    }
  });
  it('rejects unrelated sessions, duplicated phases, and a phase inconsistent with the evidence ID',()=>{
    expect(jupiterComparisonEvidence(a,observation('A','different'))).toBe(T.jupiterPair);
    expect(jupiterComparisonEvidence(a,observation('B','different'))).toBe(T.jupiterSession);
    expect(jupiterComparisonEvidence(a,{...b,id:jupiterRecordId('jupiter-resume','A')})).toBe(T.jupiterConditions);
    expect(missionEvidence('jupiter-io-footprint',[a,a]).ok).toBe(false);
  });
  it('recomputes a valid pick and rejects altered target, map, longitude, and display value fields',()=>{
    const data=b.measurement.jupiterMagnetic!;
    for(const metadata of [
      {...data,mapId:'map-v0'},
      {...data,ioLongitudeDeg:35},
      {...data,targetLonLatDeg:a.measurement.jupiterMagnetic!.targetLonLatDeg},
      {...data,selectedLonLatDeg:[0,40]},
      {...data,selectedLonLatDeg:[NaN,70]},
      {...data,renderMode:'unknown'},
    ]) expect(validJupiterRecord({...b,measurement:{...b.measurement,jupiterMagnetic:metadata} as Observation['measurement']})).toBe(false);
    for(const measurement of [
      {...b.measurement,values:[100,55]}, {...b.measurement,unit:'nT'}, {...b.measurement,labels:['경도','값']},
      {...b.measurement,quality:'missing'} as const,{...b.measurement,kind:'public_observation'} as const,
    ]) expect(validJupiterRecord({...b,measurement})).toBe(false);
  });
  it('suggests only the requested group, and resumes a partial group instead of mixing two groups',()=>{
    const partial=observation('B','jupiter-partial','text');
    const completedElsewhere=observation('A','jupiter-other');
    const invalid={...b,id:'invalid'};
    const records=[b,invalid,a,partial,{...completedElsewhere,createdAt:'2026-12-01T12:00:00Z'}];
    expect(suggestedJupiterRecords(records,'jupiter-resume')).toEqual([a.id,b.id]);
    expect(suggestedJupiterRecords(records,'jupiter-partial')).toEqual([partial.id]);
    expect(suggestedJupiterRecords(records)).toEqual([]);
    expect(latestIncompleteJupiterComparison(records)).toBe('jupiter-partial');
    expect(latestIncompleteJupiterComparison([b,a,invalid])).toBeUndefined();
  });
  it('only shows the optional Hubble link badge for an explicitly linked public observation',()=>{
    const source=JUPITER_HUBBLE_SOURCE_ID;
    expect(jupiterHasHubbleSource(a)).toBe(false);
    expect(jupiterHasHubbleSource({...a,evidenceIds:[source]})).toBe(true);
    expect(jupiterHasHubbleSource({...a,evidenceIds:[source],measurement:{...a.measurement,sourceIds:[]}})).toBe(false);
    const card={...SOURCES[source],kind:'education_model' as const};
    expect(jupiterHasHubbleSource({...a,evidenceIds:[source],sourcesAtCapture:[card]})).toBe(false);
    expect(SOURCES[source].observedAt).toBe('1998-11-26');
    expect(SOURCES[source].description).toContain('2000년 12월 14일 공개');
  });
  it('retains the first measurement, explicit note and linked source when browser storage is blocked',async()=>{
    const temporaryA=observation('A','jupiter-memory-test');
    const temporaryB=observation('B','jupiter-memory-test','text');
    const secondA=observation('A','jupiter-memory-test','2d',[
      jupiterFootprint('A').uv[0]+.01,jupiterFootprint('A').uv[1],
    ]);
    expect((await saveObservation(temporaryA)).persistent).toBe(false);
    await saveObservation(temporaryB);
    await saveObservation(secondA);
    await updateObservationNote(temporaryA.id,'같은 지도에서 A를 표시했어요.');
    await linkObservationSource(temporaryA.id,'saturn-rings');
    await linkObservationSource(temporaryA.id,JUPITER_HUBBLE_SOURCE_ID);
    await retryObservation(temporaryA.id);
    const records=(await listObservations()).filter(record=>[temporaryA.id,temporaryB.id].includes(record.id));
    const saved=records.find(record=>record.id===temporaryA.id)!;
    expect(records).toHaveLength(2);
    expect(saved.measurement).toEqual(temporaryA.measurement);
    expect(saved.note).toContain('A를 표시');
    expect(saved.evidenceIds).toEqual([JUPITER_HUBBLE_SOURCE_ID]);
    expect(saved.sourcesAtCapture?.map(card=>card.id)).toContain(JUPITER_HUBBLE_SOURCE_ID);
    expect(isSessionObservation(saved.id)).toBe(true);
    expect(missionEvidence('jupiter-io-footprint',records).ok).toBe(true);
    const conclusion={id:'jupiter-io-footprint' as const,recordIds:records.map(record=>record.id),
      answer:1,explanation:'띠는 같고 작은 발자국이 이동했다.',completed:true,updatedAt:new Date().toISOString()};
    expect((await saveConclusion(conclusion)).persistent).toBe(false);
    expect(isSessionConclusion(conclusion.id)).toBe(true);
    expect(await listConclusions()).toContainEqual(conclusion);
  });
});
