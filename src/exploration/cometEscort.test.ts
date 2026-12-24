import { describe,expect,it } from 'vitest';
import { initialize,makeRecord,cardPreview } from '../comet-escort/escort-core.js';
import { cometEscortOf,cometEscortObservation,escortRecordName,escortRecordKind,saveCometEscort,suggestedEscortRecords } from './cometEscort';
import { COMET_ESCORT_SOURCE_IDS,COMET_ESCORT_JOURNAL } from './comet-escort-texts';
import { SOURCES } from './catalog';
import { listObservations,isSessionObservation,saveObservation } from './journal';
import { missionEvidence, MISSIONS,validateMission } from './missions';

const first=initialize(1,0);
const informed=makeRecord(first,['weigh','watch','back','back']);
const blind=makeRecord(first,['back','watch','watch','watch']);
const measure=makeRecord(initialize(1,1),['weigh','watch','watch','watch']);
const row=(data:unknown,id:string,date='2026-12-23T00:00:00.000Z')=>cometEscortObservation(data,id,date);
const mission='comet-measure-first';

describe('comet escort journal and mission',()=>{
  it('uses the shared observation journal with in-session fallback and source snapshots',async()=>{
    const result=await saveCometEscort(informed);
    expect(isSessionObservation(result.id)).toBe(true); // no IndexedDB in the test runtime
    expect(result.persistent).toBe(false);
    const record=(await listObservations()).find(r=>r.id===result.id)!;
    expect(record.bodyId).toBe('comet');
    expect(cometEscortOf(record)).toEqual(informed);
    expect(record.measurement.values).toEqual([informed.blindMin,informed.informedMin,informed.finalOffsetMin]);
    expect(record.sourcesAtCapture?.map(card=>card.id)).toEqual(COMET_ESCORT_SOURCE_IDS);
  });
  it('keeps observed source references and speculative lesson data distinct',()=>{
    const record=row(informed,'informed');
    expect(record.measurement.kind).toBe('hypothesis_reconstruction');
    expect(record.measurement.details).toContainEqual({label:'밀 때 띠',value:'2분'});
    expect(row(blind,'blind').measurement.details).toContainEqual({label:'밀 때 띠',value:'28분'});
    expect(record.measurement.sourceIds).toEqual(COMET_ESCORT_SOURCE_IDS);
    expect(COMET_ESCORT_SOURCE_IDS.map(id=>SOURCES[id].kind)).toEqual(['public_observation','public_observation','public_observation','hypothesis_reconstruction','public_observation']);
    expect(COMET_ESCORT_SOURCE_IDS.every(id=>new URL(SOURCES[id].url).protocol==='https:')).toBe(true);
  });
  it('rejects edited values, malformed records, and unsupported model versions',()=>{
    const record=row(informed,'informed');
    const changed={...record,measurement:{...record.measurement,cometEscort:{...informed,finalOffsetMin:999}}};
    expect(cometEscortOf(changed)).toBe(null);
    expect(()=>saveObservation(changed)).toThrow();
    expect(()=>saveObservation({...record,measurement:{...record.measurement,cometEscort:undefined}})).toThrow();
    expect(cometEscortOf({...record,measurement:{...record.measurement,values:[5,6,7]}})).toBe(null);
    expect(cometEscortOf({...record,measurement:{...record.measurement,scenario:'old'}})).toBe(null);
  });
  it('gives each of the four record types a distinct readable label',()=>{
    const prep=initialize(4,0), actions=['weigh','watch'] as const;
    const card={accord:'early',spot:'peri',side:'back',strengthCms:0.2} as const;
    expect(cardPreview(prep,actions,card).allowed).toBe(true);
    const cardRecord=makeRecord(prep,[...actions,'watch','watch'],card);
    expect([measure,informed,blind,cardRecord].map(escortRecordKind)).toEqual(['measure','informed','blind','card']);
    expect(escortRecordName(informed)).toBe('판 1 · 혜성 가 · 재고 나서 밀기');
  });
  it('appends the new mission without moving existing numbers',()=>{
    expect(MISSIONS.at(-1)).toMatchObject({id:mission,answer:1});
    expect(MISSIONS).toHaveLength(32);
  });
  it('requires one informed and one uninformed record from the same round',()=>{
    const a=row(informed,'a'),b=row(blind,'b'),c=row(measure,'c');
    expect(missionEvidence(mission,[a,b]).ok).toBe(true);
    expect(missionEvidence(mission,[b,a]).ok).toBe(true);
    expect(missionEvidence(mission,[a,c]).reason).toBe(COMET_ESCORT_JOURNAL.missingBlind);
    expect(missionEvidence(mission,[b,c]).reason).toBe(COMET_ESCORT_JOURNAL.missingInformed);
    const other=makeRecord(initialize(2,0),['back','watch','watch','watch']);
    expect(missionEvidence(mission,[a,row(other,'other')]).reason).toBe(COMET_ESCORT_JOURNAL.sameRound);
  });
  it('returns a lesson-specific hint until a pair and correct answer are provided',()=>{
    const a=row(informed,'a'),b=row(blind,'b');
    expect(missionEvidence(mission,[a]).reason).toBe(COMET_ESCORT_JOURNAL.missingBlind);
    expect(validateMission(mission,[a,b],0).reason).toBe(COMET_ESCORT_JOURNAL.review);
    expect(validateMission(mission,[a,b],1).ok).toBe(true);
    expect(validateMission(mission,[a,b],2).ok).toBe(false);
  });
  it('selects the newest valid same-round comparison, excluding invalid and mere observation rows',()=>{
    const previous=row(informed,'older','2026-12-21T00:00:00.000Z');
    const latest=row(informed,'newer','2026-12-22T00:00:00.000Z');
    const bad={...row(blind,'edited','2026-12-24T00:00:00.000Z'),bodyId:'earth'};
    expect(suggestedEscortRecords([previous,row(blind,'blind'),latest,row(measure,'watch'),bad])).toEqual(['blind','newer']);
  });
});
