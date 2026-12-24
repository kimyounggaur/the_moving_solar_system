import { forStorage, marsResult, readObservation } from '../surface/core/records';
import { cometEscortOf, COMET_ESCORT_FEATURE } from './cometEscort';
import { MODEL_VERSION as ESCORT_VERSION } from '../comet-escort/escort-core.js';
import {validProbe} from './venus-probe/measurement';
import { SOURCES } from './catalog';
import type { MissionId, Observation } from './types';
import { isTitanRainMeasurement, titanRecordId } from './titanRain';
import { validJupiterRecord } from './jupiterMagneticComparison';

export type MissionConclusion = {
  id: MissionId;
  recordIds: string[];
  answer: number;
  explanation: string;
  completed: boolean;
  updatedAt: string;
};
type SaveStatus = { persistent: boolean };
const recordsInSession = new Map<string, Observation>();
const pendingRecords = new Set<string>();
const conclusionsInSession = new Map<string, MissionConclusion>();
const pendingConclusions = new Set<string>();
const unavailableReads = new Set<string>();
const dbName = 'solar-exploration';

export function markJournalReadUnavailable(store: string, unavailable: boolean): void {
  if (unavailable) unavailableReads.add(store);
  else unavailableReads.delete(store);
}

export function journalReadUnavailable(): boolean {
  return unavailableReads.size > 0;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 3);
    let blocked = false;
    request.onupgradeneeded = () => {
      for (const name of ['observations', 'conclusions', 'surfaceRuns', 'surfaceDrafts']) {
        if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name, { keyPath: 'id' });
      }
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error('database upgrade blocked'));
    };
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else {
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      }
    };
  });
}

export async function transact<T>(stores: string[], mode: IDBTransactionMode, operation: (tx: IDBTransaction, result: (value: T) => void) => void): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      let value: T;
      tx.oncomplete = () => resolve(value);
      tx.onabort = () => reject(tx.error ?? new Error('transaction aborted'));
      operation(tx, (result) => { value = result; });
    });
  } finally {
    db.close();
  }
}

async function listRows<T extends { id: string }>(store: string, cache: Map<string, T>, pending: Set<string>): Promise<T[]> {
  try {
    const saved = await transact<T[]>([store], 'readonly', (tx, receive) => {
      const read = tx.objectStore(store).getAll();
      read.onsuccess = () => receive(read.result);
    });
    for (const row of saved) if (!pending.has(row.id)) cache.set(row.id, row);
    unavailableReads.delete(store);
  } catch {
    unavailableReads.add(store);
  }
  return Array.from(cache.values());
}

export async function listObservations(): Promise<Observation[]> {
  return (await listRows('observations', recordsInSession, pendingRecords))
    .filter(r=>!r.measurement?.venusProbe||validProbe(r))
    // Obsolete model records remain readable, but altered current-model records are rejected.
    .filter(r=>{
      const escort=r.measurement?.cometEscort;
      if (!escort && r.featureId!==COMET_ESCORT_FEATURE) return true;
      if (typeof escort?.modelVersion==='string' && escort.modelVersion!==ESCORT_VERSION) return true;
      return Boolean(cometEscortOf(r));
    })
    .map(readObservation)
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}

export function isSessionObservation(id: string): boolean {
  return pendingRecords.has(id);
}

/** The preview owns its unsaved photo until the user confirms or discards it. */
export function discardSessionObservation(id:string):void {
  if(pendingRecords.delete(id))recordsInSession.delete(id);
}

export async function listConclusions(): Promise<MissionConclusion[]> {
  return listRows('conclusions', conclusionsInSession, pendingConclusions);
}

export function isSessionConclusion(id: MissionId): boolean {
  return pendingConclusions.has(id);
}

// Read and write under the same lock so a metadata edit cannot replace another tab's photo.
async function storeObservation(id: string, change: (previous?: Observation) => Observation | undefined): Promise<SaveStatus> {
  let attempted: Observation | undefined;
  try {
    const row = await transact<Observation | undefined>(['observations'], 'readwrite', (tx, receive) => {
      const store = tx.objectStore('observations');
      const read = store.get(id);
      read.onsuccess = () => {
        const stored = read.result as Observation | undefined;
        const cached = recordsInSession.get(id);
        let previous = pendingRecords.has(id) ? cached ?? stored : stored ?? cached;
        // Titan and Jupiter lessons have one immutable record per comparison channel/phase.
        // If another tab persisted that ID during a temporary-storage failure,
        // retain the first stored measurement and merge pending evidence/notes.
        const titan = stored?.measurement?.titanRain;
        if (stored && cached && pendingRecords.has(id)
          && ((isTitanRainMeasurement(titan) && id === titanRecordId(titan.comparisonId,titan.channel)) || validJupiterRecord(stored) || Boolean(stored.measurement?.surface || stored.measurement?.marsSurface))) {
          previous = {
            ...stored,
            ...(cached.note !== undefined && {note:cached.note}),
            evidenceIds: [...new Set([...(stored.evidenceIds ?? []), ...(cached.evidenceIds ?? []).filter(source=>stored.measurement.sourceIds.includes(source))])],
          };
        }
        attempted = change(previous);
        if (attempted) store.put(forStorage({ ...attempted, schemaVersion: 2 }));
        receive(attempted);
      };
    });
    if (row) {
      recordsInSession.set(id, row);
      pendingRecords.delete(id);
    }
    return { persistent: Boolean(row) };
  } catch {
    const row = attempted ?? change(recordsInSession.get(id));
    if (row) {
      recordsInSession.set(id, row);
      pendingRecords.add(id);
    }
    return { persistent: false };
  }
}

export function observationAtCapture(record: Observation): Observation {
  record = forStorage(record);
  return { ...record, schemaVersion: 2, evidenceIds: [...(record.evidenceIds ?? [])],
    sourceCatalogVersion: record.measurement?.solarTime?.version ?? (record.measurement?.cometEscort ? '2026-12-23.comet-escort-v1' : record.measurement?.landing ? '2026-12-13.landing-v1'
      : record.measurement?.surface ? '2026-12-16.surface-v2' : '2026-12-09.v7'),
    sourcesAtCapture: (record.measurement?.sourceIds ?? []).map(id => SOURCES[id]).filter(Boolean).map(card => ({ ...card })),
  };
}

// Surface transactions persist records before updating the shared journal cache.
export function cachePersistedObservation(record: Observation): void {
  recordsInSession.set(record.id, record);
  pendingRecords.delete(record.id);
}

export function saveObservation(record: Observation): Promise<SaveStatus> {
  if((record.featureId===COMET_ESCORT_FEATURE||record.measurement?.cometEscort)&&!cometEscortOf(record))throw Error('올바르지 않은 혜성 길동무 기록');
  if(record.measurement?.venusProbe&&!validProbe(record))throw Error('올바르지 않은 샛별호 기록');
  return storeObservation(record.id, (previous) => previous
    ? { ...previous, ...(record.note !== undefined && { note: record.note }) }
    : observationAtCapture(record));
}

export function updateObservationNote(id: string, note: string): Promise<SaveStatus> {
  return storeObservation(id, (record) => record && { ...record, note });
}

// The photo is taken after touchdown. Keep the same row, notes and source links.
export function attachLandingPhoto(id: string, photo: Blob): Promise<SaveStatus> {
  return storeObservation(id, (row) => row?.measurement?.landing ? { ...row, photo } : undefined);
}

export function linkObservationSource(id: string, sourceId: string): Promise<SaveStatus> {
  return storeObservation(id, (r) => r && {
    ...r, evidenceIds: (r.measurement?.sourceIds ?? []).includes(sourceId)
      ? [...new Set([...(r.evidenceIds ?? []), sourceId])] : r.evidenceIds ?? [],
  });
}

export async function retryObservation(id: string, withoutPhoto = false): Promise<SaveStatus> {
  if (!pendingRecords.has(id)) return { persistent: recordsInSession.has(id) };
  // Retain the in-session photo until the metadata-only transaction actually succeeds.
  const original = recordsInSession.get(id);
  // An Arrokoth direction record is photographic evidence. Keep its only
  // in-session PNG intact even if a generic caller asks for metadata alone.
  if (withoutPhoto && original?.instrument === 'optical' && (original.bodyId === 'arrokoth'||original.bodyId==='phobos'||original.bodyId==='deimos'||marsResult(original.measurement)?.kind==='opticalPhoto'||original.measurement?.surface?.format==='experiment'&&original.measurement.surface.result.kind==='photo')) return { persistent: false };
  const status = await storeObservation(id, (r) => r && (withoutPhoto ? { ...r, photo: undefined } : r));
  if (!status.persistent && original) recordsInSession.set(id, original);
  return status;
}

export async function saveConclusion(row: MissionConclusion): Promise<SaveStatus> {
  try {
    if (row.recordIds.some((id) => pendingRecords.has(id))) throw new Error('temporary evidence');
    await transact<void>(['observations', 'conclusions'], 'readwrite', (tx) => {
      const store = tx.objectStore('observations');
      const uniqueIds = [...new Set(row.recordIds)];
      let remaining = uniqueIds.length;
      if (!remaining) { tx.abort(); return; }
      for (const id of uniqueIds) {
        const request = store.getKey(id);
        request.onsuccess = () => {
          if (request.result === undefined) { tx.abort(); return; }
          if (--remaining === 0) tx.objectStore('conclusions').put(row);
        };
      }
    });
    conclusionsInSession.set(row.id, row);
    pendingConclusions.delete(row.id);
    return { persistent: true };
  } catch {
    conclusionsInSession.set(row.id, row);
    pendingConclusions.add(row.id);
    return { persistent: false };
  }
}
