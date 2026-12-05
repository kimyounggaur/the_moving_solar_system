import { JOURNAL_LABELS as T } from './journal-texts';
import { isMarsSeasonsMeasurement, MARS_CONTRAST_MIN, MARS_SEASONS_SCENARIO, type MarsSeasonsMeasurement } from './marsSeasons';
import type { Observation } from './types';

/** The independent classroom model supplies evidence, regardless of the flight clock. */
export function marsSeasonsOf(record: Observation): MarsSeasonsMeasurement | null {
  const measurement = record.measurement;
  return record.bodyId === 'mars' && record.instrument === 'optical'
    && measurement?.kind === 'education_model' && measurement.quality === 'valid'
    && measurement.scenario === MARS_SEASONS_SCENARIO && isMarsSeasonsMeasurement(measurement.marsSeasons)
    ? measurement.marsSeasons : null;
}

export function marsSeasonsEvidence(a: Observation, b: Observation): string | null {
  const x = marsSeasonsOf(a), y = marsSeasonsOf(b);
  if (!x || !y) return T.marsSeasonsConditions;
  if (a.id === b.id || x.sol === y.sol) return T.marsSeasonsPair;
  if (Math.abs(x.northCapEdgeDeg - y.northCapEdgeDeg) < MARS_CONTRAST_MIN) return T.marsSeasonsContrast;
  return null;
}

export function orderedMarsSeasonRecords(records: readonly Observation[]): Observation[] {
  return [...records].sort((a, b) => (marsSeasonsOf(a)?.sol ?? Infinity) - (marsSeasonsOf(b)?.sol ?? Infinity));
}

/** Select the largest north polar-cap contrast, ordered by sol. */
export function suggestedMarsSeasonRecords(records: readonly Observation[]): string[] | null {
  const candidates = orderedMarsSeasonRecords(records.filter(record => marsSeasonsOf(record)))
    .map(record => ({ id: record.id, data: marsSeasonsOf(record)! }));
  let pair: string[] | null = null;
  let maximum = -1;
  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const a = candidates[i], b = candidates[j];
      if (a.id === b.id || a.data.sol === b.data.sol) continue;
      const contrast = Math.abs(a.data.northCapEdgeDeg - b.data.northCapEdgeDeg);
      if (contrast > maximum) {
        maximum = contrast;
        pair = [a.id, b.id];
      }
    }
  }
  return maximum >= MARS_CONTRAST_MIN ? pair : null;
}
