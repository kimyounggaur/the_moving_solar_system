import {
  isJupiterMagneticMeasurement, jupiterRecordId, JUPITER_SCENARIO, JUPITER_HUBBLE_SOURCE_ID,
  type JupiterMagneticMeasurement,
} from './jupiterMagnetic';
import { SOURCES } from './catalog';
import { JOURNAL_LABELS as T } from './journal-texts';
import type { Observation } from './types';

type JupiterRecord = Observation & {measurement: Observation['measurement'] & {jupiterMagnetic: JupiterMagneticMeasurement}};

/** A comparison record must describe a student selection on the common map, not the background spacecraft. */
export function validJupiterRecord(record: Observation): record is JupiterRecord {
  const m = record.measurement;
  const data = m?.jupiterMagnetic;
  return record.bodyId === 'jupiter'
    && record.featureId === 'magnetic'
    && record.instrument === 'optical'
    && m?.scenario === JUPITER_SCENARIO
    && m.kind === 'education_model'
    && m.quality === 'valid'
    && isJupiterMagneticMeasurement(data)
    && record.id === jupiterRecordId(data.comparisonId, data.phaseId)
    && m.unit === '°'
    && Array.isArray(m.labels)
    && m.labels.length === 2 && m.labels[0] === '모형 경도' && m.labels[1] === '모형 위도'
    && Array.isArray(m.values)
    && m.values.length === 2 && m.values[0] === data.selectedLonLatDeg[0] && m.values[1] === data.selectedLonLatDeg[1];
}

export function jupiterMagneticOf(record: Observation): JupiterMagneticMeasurement | null {
  return validJupiterRecord(record) ? record.measurement.jupiterMagnetic : null;
}

export function jupiterComparisonEvidence(a: Observation, b: Observation): string | null {
  if (!validJupiterRecord(a) || !validJupiterRecord(b)) return T.jupiterConditions;
  const x = a.measurement.jupiterMagnetic, y = b.measurement.jupiterMagnetic;
  if (x.phaseId === y.phaseId) return T.jupiterPair;
  if (x.comparisonId !== y.comparisonId) return T.jupiterSession;
  return null;
}

export function jupiterHasHubbleSource(record: Observation): boolean {
  const id = JUPITER_HUBBLE_SOURCE_ID;
  const source = Array.isArray(record.sourcesAtCapture)
    ? record.sourcesAtCapture.find(card => card?.id === id) ?? SOURCES[id] : SOURCES[id];
  return validJupiterRecord(record)
    && source?.kind === 'public_observation'
    && Array.isArray(record.measurement.sourceIds) && record.measurement.sourceIds.includes(id)
    && Array.isArray(record.evidenceIds) && record.evidenceIds.includes(id);
}

/** Both journal cards share the map orientation and are displayed A then B. */
export function orderedJupiterRecords(records: readonly Observation[]) {
  return [...records].sort((a,b) => Number(jupiterMagneticOf(a)?.phaseId === 'B') - Number(jupiterMagneticOf(b)?.phaseId === 'B'));
}

export function suggestedJupiterRecords(records: readonly Observation[], comparisonId?: string): string[] {
  if (!comparisonId) return [];
  const candidates = records.filter(validJupiterRecord)
    .filter(record => record.measurement.jupiterMagnetic.comparisonId === comparisonId);
  return (['A','B'] as const).flatMap(phase => {
    const match = candidates.find(record => record.measurement.jupiterMagnetic.phaseId === phase);
    return match ? [match.id] : [];
  });
}

/** Pick the newest partial comparison. A completed pair is never joined to a new inquiry. */
export function latestIncompleteJupiterComparison(records: readonly Observation[]): string | undefined {
  const latest = records.filter(validJupiterRecord)
    .sort((a,b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  const phases = new Map<string, Set<string>>();
  for (const record of latest) {
    const {comparisonId, phaseId} = record.measurement.jupiterMagnetic;
    const pair = phases.get(comparisonId) ?? new Set<string>();
    pair.add(phaseId);
    phases.set(comparisonId,pair);
  }
  return [...phases].find(([,pair]) => pair.size === 1)?.[0];
}
