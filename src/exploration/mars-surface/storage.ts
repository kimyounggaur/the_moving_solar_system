import { cachePersistedObservation, isSessionObservation, markJournalReadUnavailable, observationAtCapture, transact } from '../journal';
import type { Observation, Settings, WorldSample } from '../types';
import { C_LINE, ROCK_SIGNALS, validSurfaceResult, type SurfaceResult } from './instruments';

import {
  MARS_CLASSROOM, marsObservation, marsResult, readMarsDraft, readMarsRun, sameRun, validRunBase,
  type MarsRun as SurfaceRun, type MarsDraft as SurfaceDraft, type SurfaceConclusionInput,
} from '../../surface/core/records';
export type { MarsRun as SurfaceRun, MarsDraft as SurfaceDraft, SurfaceConclusion, SurfaceConclusionInput } from '../../surface/core/records';

export type SurfaceWriteStatus = { persistent: boolean; conflict?: boolean; revision?: number; reason?: string };

const runsInSession = new Map<string, SurfaceRun>();
const draftsInSession = new Map<string, SurfaceDraft>();
const pendingRuns = new Set<string>();
const pendingDrafts = new Set<string>();

function uid(): string {
  return globalThis.crypto?.randomUUID?.() ?? 'surface-' + Date.now() + '-' + Math.random().toString(36).slice(2);
}

export function createSurfaceRun(input: Omit<SurfaceRun, 'id' | 'revision' | 'updatedAt' | keyof typeof MARS_CLASSROOM>): SurfaceRun {
  return { ...input, ...MARS_CLASSROOM, conclusion:undefined, id: uid(), revision: 0, updatedAt: new Date().toISOString() };
}
export function newSurfaceDraft(runId: string, kind: SurfaceDraft['kind']): SurfaceDraft {
  return { id: uid(), bodyId:'mars', runId, kind, revision: 0, updatedAt: new Date().toISOString() };
}

export function isSurfaceRunPending(id: string): boolean { return pendingRuns.has(id); }
export function isSurfaceDraftPending(id: string): boolean { return pendingDrafts.has(id); }

const conflict = (): SurfaceWriteStatus => ({ persistent: false, conflict: true, reason: '다른 탭에서 변경했어요. 다시 읽거나 새 회차에서 이어가세요.' });
const unavailable = (): SurfaceWriteStatus => ({ persistent: false, reason: '이번 탭에 임시 보관 중 · 다시 저장해 주세요.' });

function numberIn(value: unknown, min: number, max: number): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}
export function validSurfaceRun(run: SurfaceRun): boolean {
  return Boolean(validRunBase(run) && readMarsRun(run) && run.mapId === MARS_CLASSROOM.siteId
    && (run.mode === 'guided' || run.mode === 'free') && ['rear', 'mast', 'top'].includes(run.camera)
    && ['A', 'B', 'C', 'journal'].includes(run.goal) && Array.isArray(run.poseM) && run.poseM.length === 3
    && numberIn(run.poseM[0], 0, 120) && Number.isFinite(run.poseM[1]) && numberIn(run.poseM[2], 0, 100)
    && Number.isFinite(run.headingDeg) && typeof run.updatedAt==='string' && Number.isInteger(run.revision) && run.revision >= 0);
}
function validDraft(draft: SurfaceDraft): boolean {
  if(!draft?.id || draft.bodyId!=='mars' || !draft.runId || !['opticalPhoto','rockPair','radarLine'].includes(draft.kind)
    || !Number.isInteger(draft.revision) || draft.revision<0 || typeof draft.updatedAt!=='string')return false;
  const result=draft.result;
  if(!result)return true;
  if(result.kind!==draft.kind || result.runId!==draft.runId || result.schema!==1 || !result.mapId
    || !Number.isInteger(result.mapVersion) || !Array.isArray(result.poseM) || result.poseM.length!==3
    || !result.poseM.every(Number.isFinite) || !Number.isFinite(result.headingDeg)
    || !['simulation','lightweight'].includes(result.origin))return false;
  if(validSurfaceResult(result,draft.photo,false))return true;
  // Incomplete comparisons and an initial empty radar line are legitimate drafts.
  if(result.kind==='rockPair'){
    if(result.siteId!=='B'||result.signalVersion!==1||!Array.isArray(result.targets)||result.targets.length>1)return false;
    const target=result.targets[0];
    return !target||((target.id==='B-light'||target.id==='B-dark')&&Array.isArray(target.pointM)&&target.pointM.length===3
      && target.pointM.every(Number.isFinite)&&Array.isArray(target.channels)&&target.channels.length===4
      && target.channels.every((value:number,index:number)=>value===ROCK_SIGNALS[target.id as keyof typeof ROCK_SIGNALS][index]));
  }
  if(result.kind==='radarLine')return result.siteId==='C'&&result.lineId==='C'&&result.signalVersion===1
    && result.distanceM===0 && !result.complete && Array.isArray(result.track)
    && result.track.every(part=>Array.isArray(part)&&part.length>=2&&part.every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z)))
    && Array.isArray(result.intervals)&&result.intervals.length===C_LINE.count
    && result.intervals.every(cell=>Array.isArray(cell)&&cell.length===0)
    && Array.isArray(result.columns)&&result.columns.length===C_LINE.count&&result.columns.every(column=>column===null)
    && (result.selectedColumn===null||(Number.isInteger(result.selectedColumn)&&result.selectedColumn>=0&&result.selectedColumn<C_LINE.count));
  return false;
}

async function readRows<T extends { id: string }>(store: string, cache: Map<string, T>, pending: Set<string>): Promise<T[]> {
  try {
    const values = await transact<T[]>([store], 'readonly', (tx, receive) => {
      const request = tx.objectStore(store).getAll();
      request.onsuccess = () => receive(request.result);
    });
    const ids = new Set(values.map(row => row.id));
    for (const id of cache.keys()) if (!ids.has(id) && !pending.has(id)) cache.delete(id);
    for (const row of values) {
      const previous = cache.get(row.id) as (T & {revision?:number}) | undefined;
      const stored = row as T & {revision?:number};
      // A persisted newer revision supersedes an unsaved local snapshot.
      if (!pending.has(row.id) || (stored.revision??0) > (previous?.revision??0)) {
        cache.set(row.id, row);
        pending.delete(row.id);
      }
    }
    markJournalReadUnavailable(store, false);
  } catch { markJournalReadUnavailable(store, true); }
  return [...cache.values()];
}
function safeConclusion(row:SurfaceRun):SurfaceRun {
  const c=row.conclusion;
  if(c && (!Array.isArray(c.recordIds)||!c.recordIds.every(id=>typeof id==='string')||typeof c.citedRecordId!=='string'
    ||typeof c.observed!=='string'||typeof c.interpretation!=='string'||typeof c.completedAt!=='string'
    ||(c.question!==undefined&&typeof c.question!=='string')))return {...row,conclusion:undefined};
  return row;
}
export async function listSurfaceRuns(): Promise<SurfaceRun[]> {
  return (await readRows('surfaceRuns', runsInSession, pendingRuns)).map(readMarsRun).filter((run): run is SurfaceRun => !!run && validSurfaceRun(run)).map(safeConclusion)
    .sort((a,b) => b.updatedAt.localeCompare(a.updatedAt));
}
export async function listSurfaceDrafts(runId: string): Promise<SurfaceDraft[]> {
  return (await readRows('surfaceDrafts', draftsInSession, pendingDrafts)).map(readMarsDraft).filter((row): row is SurfaceDraft => !!row && validDraft(row) && row.runId === runId)
    .sort((a,b) => b.updatedAt.localeCompare(a.updatedAt));
}

function sameRunIdentity(a:SurfaceRun,b:SurfaceRun):boolean {
  const previous=readMarsRun(a);
  return !!previous && sameRun(previous,b) && previous.vehicle===b.vehicle;
}
function nextRevision<T extends { revision: number; updatedAt: string }>(row: T): T {
  return { ...row, revision: row.revision + 1, updatedAt: new Date().toISOString() };
}

function retainPending<T extends { id: string; revision: number }>(row: T, cache: Map<string,T>, pending:Set<string>): void {
  if ((cache.get(row.id)?.revision ?? -1) > row.revision) return;
  const previous=cache.get(row.id);
  cache.set(row.id, previous&&'conclusion' in previous ? {...row,conclusion:previous.conclusion} : row);
  pending.add(row.id);
}

export async function saveSurfaceRun(run:SurfaceRun):Promise<SurfaceWriteStatus> {
  if(!validSurfaceRun(run))return {persistent:false,reason:'주행 위치나 회차 정보를 확인해 주세요.'};
  try{
    const result=await transact<{status:SurfaceWriteStatus;row?:SurfaceRun}>(['surfaceRuns'],'readwrite',(tx,receive)=>{
      const store=tx.objectStore('surfaceRuns'),read=store.get(run.id);
      read.onsuccess=()=>{
        const previous=read.result as SurfaceRun|undefined;
        if((previous?.revision??0)!==run.revision || (previous&&!sameRunIdentity(previous,run))){
          receive({status:conflict(),row:previous});return;
        }
        const next=nextRevision({...run,conclusion:previous?.conclusion});
        store.put(next);
        receive({status:{persistent:true,revision:next.revision},row:next});
      };
    });
    if(result.row)runsInSession.set(run.id,result.row);
    else runsInSession.delete(run.id);
    pendingRuns.delete(run.id);
    return result.status;
  }catch{retainPending(run,runsInSession,pendingRuns);return unavailable();}
}
export function saveSurfaceDraft(draft: SurfaceDraft): Promise<SurfaceWriteStatus> {
  if (!validDraft(draft)) return Promise.resolve({persistent:false,reason:'관측 초안 정보를 확인해 주세요.'});
  // Observation and draft keys are identical. A late autosave cannot resurrect a committed draft.
  return (async () => {
    try {
      const result = await transact<{status:SurfaceWriteStatus;row?:SurfaceDraft}>(['surfaceDrafts','observations'],'readwrite',(tx,receive)=>{
        const store=tx.objectStore('surfaceDrafts'), observation=tx.objectStore('observations').getKey(draft.id);
        observation.onsuccess=()=>{
          if(observation.result!==undefined){receive({status:{persistent:false,conflict:true,reason:'이 초안은 이미 기록되었어요.'}});return;}
          const read=store.get(draft.id);
          read.onsuccess=()=>{
            const previous=read.result as SurfaceDraft|undefined;
            if((previous?.revision??0)!==draft.revision || (previous && (!readMarsDraft(previous) || previous.runId!==draft.runId || previous.kind!==draft.kind))){receive({status:conflict(),row:previous});return;}
            const next=nextRevision(draft);
            store.put(next);
            receive({status:{persistent:true,revision:next.revision},row:next});
          };
        };
      });
      if(result.row)draftsInSession.set(draft.id,result.row);else draftsInSession.delete(draft.id);
      pendingDrafts.delete(draft.id);
      return result.status;
    }catch{retainPending(draft,draftsInSession,pendingDrafts);return unavailable();}
  })();
}
export async function discardSurfaceDraft(draft: SurfaceDraft): Promise<SurfaceWriteStatus> {
  try {
    const status=await transact<SurfaceWriteStatus>(['surfaceDrafts'],'readwrite',(tx,receive)=>{
      const store=tx.objectStore('surfaceDrafts'),read=store.get(draft.id);
      read.onsuccess=()=>{
        const previous=read.result as SurfaceDraft|undefined;
        if(previous && (!readMarsDraft(previous) || previous.runId!==draft.runId || previous.revision!==draft.revision)){receive(conflict());return;}
        store.delete(draft.id);receive({persistent:true});
      };
    });
    if(status.conflict)return status;
    draftsInSession.delete(draft.id);pendingDrafts.delete(draft.id);
    return status;
  }catch{
    if(draft.revision===0&&pendingDrafts.has(draft.id)){draftsInSession.delete(draft.id);pendingDrafts.delete(draft.id);return {persistent:true};}
    return unavailable();
  }
}

export function makeSurfaceObservation({id,world,settings,result,photo}: {
  id:string; world:WorldSample; settings:Settings; result:SurfaceResult; photo?:Blob;
}): Observation {
  const instrument = result.kind === 'opticalPhoto' ? 'optical' : result.kind === 'rockPair' ? 'spectrometer' : 'radar';
  const title = result.kind === 'opticalPhoto' ? 'Mastcam-Z 광학 관측' : result.kind === 'rockPair' ? 'SuperCam 암석 비교' : 'RIMFAX 지하 탐사';
  const reference = result.kind === 'opticalPhoto' ? 'mars-surface-kodiak' : result.kind === 'radarLine' ? 'mars-surface-rimfax' : null;
  const sourceIds = ['mars-surface-instruments', ...(reference ? [reference] : []), 'mars-surface-terrain'];
  const summary = result.kind === 'opticalPhoto' ? '교육용 시뮬레이션 촬영 · 관찰 표시와 프레임 보관'
    : result.kind === 'rockPair' ? '두 암석 표적의 교육용 모의 신호 비교'
      : `교육용 레이더 단면 · ${result.distanceM.toFixed(2)}m 측정`;
  return { id, createdAt:new Date().toISOString(), bodyId:'mars', featureId:'surface-'+result.siteId,
    instrument, world:{...world}, settings:{...settings}, photo, evidenceIds:[],
    measurement:{title,kind:'education_model',summary,unit:'',labels:[],values:[],sourceIds,
      details:[],scenario:'jezero-surface-v1',surface:marsObservation(result)} };
}

export async function commitSurfaceObservation(draft: SurfaceDraft, observation: Observation, run: SurfaceRun): Promise<SurfaceWriteStatus> {
  const result=marsResult(observation.measurement);
  if(!validDraft(draft)||!validSurfaceRun(run)||draft.id!==observation.id||!result
    ||observation.bodyId!=='mars'||observation.measurement.kind!=='education_model'||draft.runId!==run.id||result.runId!==run.id||result.kind!==draft.kind
    ||result.mapId!==run.mapId||result.mapVersion!==run.mapVersion||!validSurfaceResult(result,observation.photo,false))
    return {persistent:false,reason:'완성 자료와 회차를 확인해 주세요.'};
  try {
    const output=await transact<{status:SurfaceWriteStatus;record?:Observation;run?:SurfaceRun}>(
      ['observations','surfaceDrafts','surfaceRuns'],'readwrite',(tx,receive)=>{
        const observations=tx.objectStore('observations'),drafts=tx.objectStore('surfaceDrafts'),runs=tx.objectStore('surfaceRuns');
        const current=observations.get(observation.id);
        current.onsuccess=()=>{
          const stored=current.result as Observation|undefined;
          const runRead=runs.get(run.id);
          runRead.onsuccess=()=>{
            const storedRun=runRead.result as SurfaceRun|undefined;
            // A repeated commit must retain the first successfully stored image/measurement.
            if(stored){
              if(marsResult(stored.measurement)?.runId!==run.id || !storedRun || !sameRunIdentity(storedRun,run)){receive({status:conflict()});return;}
              receive({status:{persistent:true,revision:storedRun.revision},record:stored,run:storedRun});
              return;
            }
            if((storedRun?.revision??0)!==run.revision || (storedRun&&!sameRunIdentity(storedRun,run))){receive({status:conflict(),run:storedRun});return;}
            const draftRead=drafts.get(draft.id);
            draftRead.onsuccess=()=>{
              const storedDraft=draftRead.result as SurfaceDraft|undefined;
              if((storedDraft?.revision??0)!==draft.revision || (storedDraft && (!readMarsDraft(storedDraft) || storedDraft.runId!==run.id || storedDraft.kind!==draft.kind))){
                receive({status:conflict(),run:storedRun});return;
              }
              const record=observationAtCapture(observation), next=nextRevision({...run,conclusion:storedRun?.conclusion});
              observations.put(record);drafts.delete(draft.id);runs.put(next);
              receive({status:{persistent:true,revision:next.revision},record,run:next});
            };
          };
        };
      });
    if(output.run){runsInSession.set(run.id,output.run);pendingRuns.delete(run.id);}
    if(output.record){cachePersistedObservation(output.record);draftsInSession.delete(draft.id);pendingDrafts.delete(draft.id);}
    return output.status;
  }catch{
    retainPending({...draft,result,photo:observation.photo},draftsInSession,pendingDrafts);
    retainPending(run,runsInSession,pendingRuns);
    return unavailable();
  }
}

export function validateSurfaceConclusion(input:SurfaceConclusionInput,records:readonly Observation[],run:SurfaceRun): {ok:boolean;reason:string} {
  if(run.mode!=='guided')return {ok:false,reason:'안내 수업 회차에서 결론을 제출해 주세요.'};
  const chosen=[...new Set(input.recordIds)];
  if(chosen.length!==input.recordIds.length||chosen.length<2||!chosen.includes(input.citedRecordId))
    return {ok:false,reason:'서로 다른 증거 2건 이상을 고르고 근거 하나를 지목해 주세요.'};
  const selected=chosen.map(id=>records.find(r=>r.id===id));
  if(selected.some(r=>!r||isSessionObservation(r.id)||r.bodyId!=='mars'||r.measurement?.kind!=='education_model'||!marsResult(r.measurement)||
    !validSurfaceResult(marsResult(r.measurement)!,r.photo,true)))return {ok:false,reason:'영구 저장된 완성 관측만 선택해 주세요.'};
  const measures=selected.map(r=>marsResult(r!.measurement)!);
  if(measures.some(r=>r.runId!==run.id||r.mapId!==run.mapId||r.mapVersion!==run.mapVersion))
    return {ok:false,reason:'같은 회차와 지도에서 관측한 증거를 골라 주세요.'};
  if(!measures.some((a)=>measures.some(b=>a.siteId!==b.siteId&&a.kind!==b.kind)))
    return {ok:false,reason:'관측 지점과 장비 종류가 서로 다른 자료를 골라 주세요.'};
  if(!input.observed.trim()||!input.interpretation.trim())return {ok:false,reason:'내가 본 것과 내 해석을 각각 작성해 주세요.'};
  return {ok:true,reason:'근거와 두 문장을 확인했어요.'};
}

export async function submitSurfaceConclusion(run:SurfaceRun,input:SurfaceConclusionInput):Promise<SurfaceWriteStatus>{
  if(!validSurfaceRun(run)||!input.recordIds.length)return {persistent:false,reason:'회차와 근거를 확인해 주세요.'};
  try{
    const result=await transact<{status:SurfaceWriteStatus;row?:SurfaceRun}>(['observations','surfaceRuns'],'readwrite',(tx,receive)=>{
      const store=tx.objectStore('surfaceRuns'),observations=tx.objectStore('observations'),read=store.get(run.id);
      read.onsuccess=()=>{
        const current=read.result as SurfaceRun|undefined;
        if(!current||current.revision!==run.revision||!sameRunIdentity(current,run)){receive({status:conflict(),row:current});return;}
        const records:Observation[]=[];
        let remaining=input.recordIds.length;
        for(const id of input.recordIds){
          const get=observations.get(id);
          get.onsuccess=()=>{
            if(get.result)records.push(get.result);
            if(--remaining)return;
            const verdict=validateSurfaceConclusion(input,records,current);
            if(!verdict.ok){receive({status:{persistent:false,reason:verdict.reason},row:current});return;}
            const next=nextRevision({...run,conclusion:{...input,recordIds:[...input.recordIds],completedAt:new Date().toISOString()}});
            store.put(next);receive({status:{persistent:true,revision:next.revision},row:next});
          };
        }
      };
    });
    if(result.row){runsInSession.set(run.id,result.row);pendingRuns.delete(run.id);}
    return result.status;
  }catch{return unavailable();}
}
