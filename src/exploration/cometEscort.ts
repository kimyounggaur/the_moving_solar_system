import { MODEL_VERSION, ROUNDS, replay, recordKind, evidenceProblem, type CometEscortRecord } from '../comet-escort/escort-core.js';
import { signedText } from '../time-ruler/time-ruler.js';
import { MISSION_COPY } from './journal-texts';
import { DEFAULT_SETTINGS } from './catalog';
import { COMET_ESCORT_JOURNAL as T, COMET_ESCORT_SOURCE_IDS, COMET_ESCORT_MISSION } from './comet-escort-texts';
import type { Observation } from './types';

export const COMET_ESCORT_MODEL_VERSION = MODEL_VERSION;
export const COMET_ESCORT_FEATURE_ID = 'comet-escort';
export type CometEscortRecordKind = 'survey' | 'informed' | 'blind' | 'card';

export function cometEscortRecordKind(data: CometEscortRecord): CometEscortRecordKind {
  return recordKind(data);
}
export function cometEscortRecordName(data: CometEscortRecord): string {
  const name = data.number != null ? `${data.number}번` : ROUNDS[data.round - 1]?.cases[data.caseIndex]?.label ?? '?';
  return `판 ${data.round} · 혜성 ${name} · ${T[cometEscortRecordKind(data)]}`;
}
export function escortMissionName(): string {
  const index = MISSION_COPY.findIndex(m => m.id === COMET_ESCORT_MISSION.id);
  return index < 0 ? COMET_ESCORT_MISSION.title : `미션 ${index + 1}`;
}
// Old captures stay visible, but the changed lesson model must supply any new evidence.
export function isLegacyCometEscortObservation(record: Observation): boolean {
  const oldData: { modelVersion?: string } | undefined = record.measurement?.cometEscort;
  return record.bodyId === 'comet' && record.featureId === COMET_ESCORT_FEATURE_ID &&
    record.measurement?.scenario === 'comet-escort-v1' && oldData?.modelVersion === 'comet-escort-v1';
}
function valueMinutes(n: number): string { return signedText(n); }
function numericValues(data: CometEscortRecord) {
  return [data.blindMin, data.informedMin, data.finalOffsetMin];
}
function uniqueRecordId(): string {
  return 'comet-escort-' + (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);
}

/** Validate the replay first, and only store its canonical values (not UI-derived numbers). */
export function makeCometEscortObservation(value: unknown, id = uniqueRecordId(), createdAt = new Date().toISOString()): Observation | null {
  const data = replay(value);
  if (!data || !id || !Number.isFinite(Date.parse(createdAt))) return null;
  const featureId = COMET_ESCORT_FEATURE_ID;
  const outcome = data.outcome === 'deflected' ? T.deflected : data.outcome === 'insufficient' ? T.insufficient : T.measured;
  const name = cometEscortRecordName(data);
  // The world is a stand-alone hypothetical activity; no live flight position is claimed.
  return {
    id, createdAt, bodyId: 'comet', featureId, instrument: 'optical',
    settings: { ...DEFAULT_SETTINGS, hypothesis: true },
    world: {
      bodyId: 'comet', featureId, ship: [0,0,0], camera: [0,0,0], center: [0,0,0], sun: [1,0,0],
      surfaceDistance: 0, radius: data.diameterM / 2, time: 0, aimed: false, visible: true,
      mode: 1, region: 'comet-escort', available: true, viewKind: 'fixed',
    },
    evidenceIds: [],
    measurement: {
      title: name, kind: 'hypothesis_reconstruction', scenario: COMET_ESCORT_MODEL_VERSION, quality: 'valid',
      summary: `${outcome} · 지어낸 혜성은 지구보다 ${valueMinutes(data.finalOffsetMin)} 지나가요. 실제 위험도나 궤도 예측이 아니에요.`,
      unit: '분', labels: ['모르는 채 민 양','재고 나서 민 양','지나는 때'], values: numericValues(data),
      sourceIds: [...COMET_ESCORT_SOURCE_IDS],
      details: [
        {label:'혜성 지름',value:`${data.diameterM} m`},
        {label:'무게',value:data.weighed?'잼':'모름'},
        {label:'지나는 때의 띠',value:`${data.bandBeforeMin}분 → ${data.bandAfterMin}분`},
        {label:'모르는 채 민 양',value:valueMinutes(data.blindMin)},
        {label:'재고 나서 민 양',value:valueMinutes(data.informedMin)},
        ...(data.card ? [{label:'마지막 수단',value:valueMinutes(data.cardMin)}] : []),
        {label:'준비',value:`${data.early?'한 바퀴 일찍 · ':''}우주선 ${data.ships}대`},
        {label:'처음부터 비켜 감',value:data.startClear?'예':'아니요'},
        {label:'지나는 때',value:valueMinutes(data.finalOffsetMin)},
      ],
      cometEscort: data,
    },
  };
}

/** Only a matching model version and fully replayable payload is eligible as new mission evidence.
 * Old rows remain in the journal, but cannot be submitted as current evidence. */
export function cometEscortOf(record: Observation): CometEscortRecord | null {
  const m = record.measurement;
  if (record.bodyId !== 'comet' || record.featureId !== COMET_ESCORT_FEATURE_ID ||
      m?.kind !== 'hypothesis_reconstruction' || m.scenario !== COMET_ESCORT_MODEL_VERSION || m.quality !== 'valid' ||
      m.unit !== '분') return null;
  const data = replay(m.cometEscort);
  const expected = data && numericValues(data);
  return expected && Array.isArray(m.values) && m.values.length === expected.length && expected.every((v,i)=>m.values[i]===v) ? data : null;
}

export async function saveCometEscort(value: unknown): Promise<{ record: Observation; persistent: boolean }> {
  const record = makeCometEscortObservation(value);
  if (!record) throw new Error(T.invalid);
  // Lazy dependency keeps the same write path, source snapshots and session-only
  // fallback as all other observations, and avoids a journal import cycle.
  const { saveObservation } = await import('./journal');
  return { record, ...(await saveObservation(record)) };
}

export function cometEscortEvidence(a: Observation, b: Observation): string | null {
  const x = cometEscortOf(a), y = cometEscortOf(b);
  const problem = evidenceProblem(x, y);
  return problem ? T[problem] : null;
}
export function cometEscortMissionRecords(records: readonly Observation[]): Observation[] {
  return records.filter(r=>cometEscortOf(r)).sort((a,b)=>(b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}
export function suggestedCometEscortRecords(records: readonly Observation[]): [string,string] | null {
  const candidates = cometEscortMissionRecords(records);
  for (let i=0; i<candidates.length; i++) {
    for (let j=i+1; j<candidates.length; j++) {
      if (candidates[i].id!==candidates[j].id && !cometEscortEvidence(candidates[i],candidates[j])) {
        return cometEscortRecordKind(cometEscortOf(candidates[i])!) === 'blind' ? [candidates[i].id,candidates[j].id] : [candidates[j].id,candidates[i].id];
      }
    }
  }
  return null;
}
