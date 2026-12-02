import { isTitanRainMeasurement, TITAN_SCENARIO, type TitanRainMeasurement } from './titanRain';
import { SOURCES } from './catalog';
import { JOURNAL_LABELS as T } from './journal-texts';
import type { Observation } from './types';

type TitanRecord = Observation & { measurement: Observation['measurement'] & {titanRain:TitanRainMeasurement} };

/** The saved flight snapshot is context only; the classroom metadata identifies the actual view. */
export function titanRainOf(record: Observation): TitanRainMeasurement | null {
  const data = record.measurement?.titanRain;
  return record.bodyId === 'titan' && record.featureId === 'watershed' && isTitanRainMeasurement(data)
    && data.channel === record.instrument ? data : null;
}

export function validTitanRecord(record: Observation): record is TitanRecord {
  const data = titanRainOf(record);
  const m = record.measurement;
  if (!data || !record.id || m.scenario !== TITAN_SCENARIO || m.kind !== 'education_model' || m.quality !== 'valid') return false;
  if (!Array.isArray(m.labels) || !Array.isArray(m.values)) return false;
  if (data.channel === 'optical') return m.unit === '' && m.labels.length === 0 && m.values.length === 0;
  const { lake, upland } = data.samples;
  return Array.isArray(m.range) && m.range.length === 2 && m.range[0] === 0 && m.range[1] === 1 && m.unit === '상대 반사 신호'
    && m.labels?.length === 2 && m.labels[0] === '호수 안쪽' && m.labels[1] === '거친 고지'
    && m.values?.length === 2 && m.values[0] === lake && m.values[1] === upland && lake < upland;
}

export function titanComparisonEvidence(a: Observation, b: Observation): string | null {
  if (!validTitanRecord(a) || !validTitanRecord(b)) return T.titanConditions;
  const x = a.measurement.titanRain, y = b.measurement.titanRain;
  if (x.channel === y.channel) return T.titanPair;
  if (x.comparisonId !== y.comparisonId) return T.titanSession;
  return null;
}

export function titanHasCompositionSource(record: Observation): boolean {
  const id = 'titan-ontario-vims';
  const source = Array.isArray(record.sourcesAtCapture) ? record.sourcesAtCapture.find(card => card?.id === id) ?? SOURCES[id] : SOURCES[id];
  return titanRainOf(record)?.channel === 'radar' && source?.kind === 'public_observation'
    && Array.isArray(record.measurement.sourceIds) && record.measurement.sourceIds.includes(id)
    && Array.isArray(record.evidenceIds) && record.evidenceIds.includes(id);
}

export function orderedTitanRecords(records: readonly Observation[]) {
  return [...records].sort((a,b) => Number(a.instrument === 'radar') - Number(b.instrument === 'radar'));
}

/** Suggest at most one pair of the current session, even before its source is linked. */
export function suggestedTitanRecords(records: readonly Observation[], comparisonId?: string): string[] {
  if (!comparisonId) return [];
  const candidates = records.filter(validTitanRecord).filter(r => r.measurement.titanRain.comparisonId === comparisonId);
  const first = candidates.find(r => r.measurement.titanRain.channel === 'optical');
  const second = candidates.find(r => r.measurement.titanRain.channel === 'radar');
  return [first,second].filter((r):r is TitanRecord => Boolean(r)).map(r => r.id);
}
