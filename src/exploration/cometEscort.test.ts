import { describe, expect, it } from 'vitest';
import { makeRecord, makeSetup, type EscortAction } from '../comet-escort/escort-core.js';
import { SOURCES } from './catalog';
import { makeCometEscortObservation, cometEscortOf, cometEscortRecordKind, cometEscortRecordName, saveCometEscort, suggestedCometEscortRecords } from './cometEscort';
import { COMET_ESCORT_JOURNAL as T, COMET_ESCORT_SOURCE_IDS } from './comet-escort-texts';
import { listObservations, isSessionObservation, observationAtCapture, saveObservation } from './journal';
import { MISSIONS, missionEvidence, validateMission } from './missions';
const informedActions: EscortAction[] = ['weigh','watch','back','back'];
const blindActions: EscortAction[] = ['back','watch','watch','watch'];
const run = (round=1, caseIndex=0, actions=informedActions, id='informed', createdAt='2026-12-24T01:00:00Z')=>makeCometEscortObservation(makeRecord(makeSetup(round,caseIndex),actions),id,createdAt)!;
const i = run();
const b = run(1,1,blindActions,'blind','2026-12-24T01:05:00Z');

describe('comet escort observation and mission 32',()=>{
  it('creates one replayable hypothetical observation with the correct three values',()=>{
    expect(i.bodyId).toBe('comet');
    expect(i.measurement.scenario).toBe('comet-escort-v1');
    expect(i.measurement.kind).toBe('hypothesis_reconstruction');
    expect(i.measurement.values[0]).toBe(0);
    expect(i.measurement.values[1]).toBeCloseTo(7.25,2);
    expect(i.measurement.values[2]).toBeCloseTo(8.25,2);
    expect(cometEscortOf(i)).toEqual(i.measurement.cometEscort);
    expect(i.measurement.title).toBe('판 1 · 혜성 가 · 재고 나서 밀기');
  });
  it('attaches five source cards, four public observations and one hypothetical research proposal',()=>{
    const record=observationAtCapture(i);
    expect(record.sourcesAtCapture?.map(s=>s.id)).toEqual([...COMET_ESCORT_SOURCE_IDS]);
    expect(record.sourcesAtCapture?.filter(s=>s.kind==='public_observation')).toHaveLength(4);
    expect(SOURCES['comet-escort-laser'].kind).toBe('hypothesis_reconstruction');
  });
  it('rejects hand-edited summaries, forged measurement values and obsolete versions',()=>{
    const tampered={...i.measurement.cometEscort!,finalOffsetMin:999};
    expect(makeCometEscortObservation(tampered)).toBeNull();
    expect(cometEscortOf({...i,measurement:{...i.measurement,cometEscort:tampered}})).toBeNull();
    expect(cometEscortOf({...i,measurement:{...i.measurement,values:[0,0,0]}})).toBeNull();
    expect(cometEscortOf({...i,measurement:{...i.measurement,cometEscort:{...i.measurement.cometEscort!,modelVersion:'comet-escort-v0' as 'comet-escort-v1'}}})).toBeNull();
    expect(()=>saveObservation({...i,measurement:{...i.measurement,cometEscort:tampered}})).toThrow();
  });
  it('classifies the four record kinds, including blind moves before perihelion',()=>{
    const only=run(1,0,['weigh','watch','watch','watch']);
    const last=makeCometEscortObservation(makeRecord(makeSetup(4,0),['weigh','watch','watch','watch'],{accord:'early',spot:'peri',side:'back',strengthCms:.2}))!;
    expect([only,i,b,last].map(r=>cometEscortRecordKind(cometEscortOf(r)!))).toEqual(['survey','informed','blind','card']);
    expect(cometEscortRecordName(cometEscortOf(b)!)).toBe('판 1 · 혜성 나 · 모르는 채 밀기');
  });
  it('appends mission 32 and preserves the correct second answer',()=>{
    expect(MISSIONS).toHaveLength(32);
    expect(MISSIONS.at(-1)).toMatchObject({id:'comet-measure-first',answer:1});
    expect(validateMission('comet-measure-first',[i,b],1)).toMatchObject({ok:true,recordIds:[i.id,b.id]});
  });
  it('requires complementary record kinds and the same round, regardless of the selected case',()=>{
    const another=run(2,0,informedActions,'other-round');
    const survey=run(1,0,['weigh','watch','watch','watch'],'survey');
    expect(missionEvidence('comet-measure-first',[b,i]).ok).toBe(true);
    expect(missionEvidence('comet-measure-first',[another,b]).reason).toBe(T.needRound);
    expect(missionEvidence('comet-measure-first',[i,survey]).reason).toBe(T.needBlind);
    expect(missionEvidence('comet-measure-first',[survey,b]).reason).toBe(T.needInformed);
    expect(missionEvidence('comet-measure-first',[i]).reason).toBe(T.needBlind);
    expect(missionEvidence('comet-measure-first',[b]).reason).toBe(T.needInformed);
  });
  it('gives useful review text rather than a generic wrong-answer message',()=>{
    expect(validateMission('comet-measure-first',[i,b],0).reason).toBe(T.reviewMass);
    expect(validateMission('comet-measure-first',[i,b],2).reason).toBe(T.reviewGravity);
  });
  it('suggests the most recent valid pair while ignoring newer incompatible records',()=>{
    const newest=run(2,0,informedActions,'other-round','2026-12-24T01:10:00Z');
    const recentI=run(1,0,informedActions,'informed-newer','2026-12-24T01:09:00Z');
    expect(suggestedCometEscortRecords([newest,i,b,recentI])).toEqual([b.id,recentI.id]);
    expect(suggestedCometEscortRecords([newest,b])).toBeNull();
  });
  it('keeps a valid in-session observation if IndexedDB is unavailable',async()=>{
    const result=await saveCometEscort(i.measurement.cometEscort);
    expect(result.persistent).toBe(false);
    expect(isSessionObservation(result.record.id)).toBe(true);
    expect((await listObservations()).find(r=>r.id===result.record.id)?.measurement.cometEscort).toEqual(i.measurement.cometEscort);
  });
});
