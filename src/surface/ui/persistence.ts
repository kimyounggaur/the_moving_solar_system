import { DEFAULT_SETTINGS } from '../../exploration/catalog';
import {
  cachePersistedObservation, listObservations, markJournalReadUnavailable, observationAtCapture, transact,
} from '../../exploration/journal';
import type { InstrumentId, Observation } from '../../exploration/types';
import { findSurfaceSite, getSurfaceCard, type VehicleKind } from '../cards';
import { validSurfaceResult } from '../core/instruments/mars';
import { marsResult, sameRun, validRunBase, type ExpeditionRun, type Sample } from '../core/records';

export type { ExpeditionRun, Sample };
type SaveResult = { persistent:boolean; conflict?:boolean; reason?:string; run:ExpeditionRun };
type Pending = { run:ExpeditionRun; records:Observation[] };
const waiting = new Map<string, Pending>();
const cache = new Map<string, ExpeditionRun>();
const uid = () => globalThis.crypto?.randomUUID?.() ?? 'exp-' + Date.now() + '-' + Math.random().toString(36).slice(2);

function compatible(run: ExpeditionRun) {
  if (!validRunBase(run) || !Array.isArray(run.completed) || !Number.isFinite(run.elapsed) || run.elapsed < 0) return false;
  const site = findSurfaceSite(run.bodyId,run.siteId);
  const g=run.landingSurface?.ground;
  if(run.landingSurface && (!g || g.bodyId!==run.bodyId || g.siteId!==run.siteId ||
    g.mapId!==run.mapId || g.mapVersion!==run.mapVersion || !g.terrainVersion || !Number.isInteger(g.seed)))return false;
  return !!site && site.id === run.siteId && site.mapId === run.mapId && site.mapVersion+(g?1:0) === run.mapVersion
    && run.completed.every(id => site.tasks.some(task => task === id));
}

export function createExpedition(bodyId:string, siteId:string, vehicle:VehicleKind): ExpeditionRun {
  const site = findSurfaceSite(bodyId, siteId);
  if (!site || site.id !== siteId) throw Error('착륙지 정보를 확인해 주세요.');
  return {
    id:uid(), schema:2, bodyId, siteId, vehicle, mapId:site.mapId, mapVersion:site.mapVersion,
    mode:'guided', poseM:[site.spawn.x,0,site.spawn.z], headingDeg:site.spawn.headingDeg, camera:'chase',
    goal:site.tasks[0], revision:0, updatedAt:new Date().toISOString(), elapsed:0, completed:[],
  };
}

async function loadRuns() {
  try {
    const rows = await transact<ExpeditionRun[]>(['surfaceRuns'],'readonly',(tx, receive) => {
      const request = tx.objectStore('surfaceRuns').getAll();
      request.onsuccess = () => receive(request.result);
    });
    cache.clear();
    for (const row of rows) if (compatible(row)) cache.set(row.id,row);
    markJournalReadUnavailable('surfaceRuns',false);
  } catch {
    markJournalReadUnavailable('surfaceRuns',true);
  }
  const runs = new Map(cache);
  for (const [id, item] of waiting) {
    if ((runs.get(id)?.revision ?? 0) <= item.run.revision) runs.set(id,item.run);
  }
  return [...runs.values()].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
}

export async function loadExpedition(bodyId:string, siteId:string): Promise<ExpeditionRun | undefined> {
  return (await loadRuns()).find(row => row.bodyId === bodyId && row.siteId === siteId);
}

export async function loadProgress(): Promise<Record<string, number>> {
  const [runs, rows] = await Promise.all([loadRuns(),listObservations()]);
  const progress:Record<string,number> = {};
  for (const run of runs) {
    const key = run.bodyId === 'mars' ? 'mars-lab' : run.bodyId;
    progress[key] = Math.max(progress[key] ?? 0, new Set(run.completed).size);
  }
  const completed = new Map<string,Set<string>>();
  for (const row of rows) {
    const result = marsResult(row.measurement);
    if (!result || row.bodyId !== 'mars' || !validSurfaceResult(result,row.photo,true)) continue;
    const tasks = completed.get(result.runId) ?? new Set<string>();
    tasks.add(result.siteId);
    completed.set(result.runId,tasks);
    progress.mars = Math.max(progress.mars ?? 0,tasks.size);
  }
  return progress;
}

const instruments:Record<string,InstrumentId> = {
  photo:'optical', spectra:'spectrometer', radar:'radar', environment:'thermal', sample:'spectrometer',
  descent:'thermal', delay:'radar', dust:'particle',
};

export function makeExperimentObservation(run: ExpeditionRun, sample: Sample): Observation {
  const card = getSurfaceCard(run.bodyId);
  const site = findSurfaceSite(run.bodyId,run.siteId);
  if (!card || !site || !compatible(run)) throw Error('탐사 회차를 불러올 수 없어요.');
  const { photo,...result } = sample;
  if (sample.kind==='flight') result.vacuum=!card.atmosphere;
  const featureId = 'surface-' + run.siteId;
  // A failed DEM load or an artificial bump experiment must not imply that
  // an orbital survey supplied this particular observation's terrain.
  const sourceIds = card.sourceIds.filter(id => !id.startsWith('surface-') ||
    (sample.terrain?.kind!=='education_model' && !!sample.terrain?.sourceIds.includes(id)));
  return observationAtCapture({
    id:uid(), bodyId:run.bodyId, featureId, createdAt:new Date().toISOString(), instrument:instruments[sample.kind] ?? 'gravity',
    world:{ bodyId:run.bodyId, featureId, ship:run.poseM, camera:run.poseM, center:[0,0,0], sun:[0,0,0],
      surfaceDistance:0, radius:card.radiusM, time:run.elapsed, aimed:true, visible:true, mode:1, region:'surface',
      available:true, viewKind:'fixed' },
    settings:{...DEFAULT_SETTINGS}, photo, evidenceIds:[],
    measurement:{
      title:card.shortName+' · '+sample.title, summary:sample.summary,
      kind:['fall','hop','dust','flight','bump','delay'].includes(sample.kind) ? 'physical_calculation' : 'education_model',
      unit:sample.unit ?? '', labels:sample.value === undefined ? [] : [sample.title],
      values:sample.value === undefined ? [] : [sample.value], sourceIds, scenario:'surface-v2',
      details:[{label:'탐사지',value:site.name},{label:'경과 시간',value:run.elapsed.toFixed(1)+'초'},
        ...(sample.terrain?[{label:'탐사 환경',value:sample.terrain.label}]:[])],
      surface:{ schema:2, format:'experiment', bodyId:run.bodyId, siteId:run.siteId, runId:run.id, vehicle:run.vehicle,
        mapId:run.mapId, mapVersion:run.mapVersion, poseM:[...run.poseM], headingDeg:run.headingDeg, elapsed:run.elapsed, result },
    },
  });
}

// The run revision and all observations from a failed checkpoint advance in the same transaction.
export async function saveExpedition(run: ExpeditionRun, sample?: Sample): Promise<SaveResult> {
  if (!compatible(run) || sample && (!sample.kind || !sample.title ||
    sample.value !== undefined && !Number.isFinite(sample.value) ||
    sample.condition !== undefined && !Number.isFinite(sample.condition))) {
    return {persistent:false, reason:'회차나 관측값을 확인해 주세요.',run};
  }
  const site = findSurfaceSite(run.bodyId,run.siteId)!;
  const pending = waiting.get(run.id);
  const completed = new Set([...run.completed,...(pending?.run.completed ?? [])]);
  if (sample?.taskId && sample.kind === sample.taskId && site.tasks.some(task => task === sample.taskId)) completed.add(sample.taskId);
  const checkpoint:ExpeditionRun = {...run, updatedAt:new Date().toISOString(), completed:[...completed],
    goal:site.tasks.find(id => !completed.has(id)) ?? 'journal'};
  const records = [...(pending?.records ?? [])];
  if (sample) records.push(makeExperimentObservation(checkpoint,sample));
  try {
    const result = await transact<SaveResult>(['surfaceRuns','observations'],'readwrite',(tx,receive)=>{
      const runs = tx.objectStore('surfaceRuns');
      const read = runs.get(run.id);
      read.onsuccess = () => {
        const previous = read.result as ExpeditionRun | undefined;
        if ((previous?.revision ?? 0) !== run.revision || previous && !sameRun(previous,run)) {
          receive({persistent:false,conflict:true,reason:'다른 탭에서 바뀌었어요. 최신 회차를 다시 열어 주세요.',run});
          return;
        }
        const next = {...checkpoint, revision:run.revision+1};
        for (const record of records) tx.objectStore('observations').add(record);
        runs.put(next);
        receive({persistent:true,run:next});
      };
    });
    if (result.persistent) {
      waiting.delete(run.id);
      cache.set(run.id,result.run);
      records.forEach(cachePersistedObservation);
    }
    return result;
  } catch {
    waiting.set(run.id,{run:checkpoint,records});
    return {persistent:false, reason:'이 탭에 임시 보관 중이에요. 다음 저장 때 다시 시도해요.',run:checkpoint};
  }
}
