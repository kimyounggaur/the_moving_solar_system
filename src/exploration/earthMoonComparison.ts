import { JOURNAL_LABELS as T } from './journal-texts';
import { isMoonPhasesMeasurement, MOON_CONTRAST_MIN, MOON_PHASES_SCENARIO, type MoonPhasesMeasurement } from './moonPhases';
import type { Observation } from './types';

/** The independent classroom measurement, not the saved flight snapshot, supplies evidence. */
export function moonPhasesOf(record: Observation): MoonPhasesMeasurement | null {
  const m = record.measurement;
  return record.bodyId === 'moon' && record.instrument === 'optical' && m?.kind === 'education_model'
    && m.quality === 'valid' && m.scenario === MOON_PHASES_SCENARIO && isMoonPhasesMeasurement(m.moonPhases)
    ? m.moonPhases : null;
}

export function moonPhasesEvidence(a: Observation, b: Observation): string | null {
  const x = moonPhasesOf(a), y = moonPhasesOf(b);
  if (!x || !y) return T.moonPhasesConditions;
  if (x.day === y.day) return T.moonPhasesPair;
  if (Math.abs(x.litFraction - y.litFraction) < MOON_CONTRAST_MIN) return T.moonPhasesContrast;
  return null;
}

export function orderedMoonRecords(records: readonly Observation[]): Observation[] {
  return [...records].sort((a,b) => (moonPhasesOf(a)?.day ?? Infinity) - (moonPhasesOf(b)?.day ?? Infinity));
}

/** Select the largest illuminated-area contrast, ordered by study date. */
export function suggestedMoonRecords(records: readonly Observation[]): string[] | null {
  const candidates = orderedMoonRecords(records.filter(r => moonPhasesOf(r))).map(r => ({ id: r.id, data: moonPhasesOf(r)! }));
  let pair: string[] | null = null;
  let maximum = -1;
  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const a = candidates[i], b = candidates[j];
      if (a.id === b.id || a.data.day === b.data.day) continue;
      const contrast = Math.abs(a.data.litFraction - b.data.litFraction);
      if (contrast > maximum) {
        maximum = contrast;
        pair = [a.id,b.id];
      }
    }
  }
  return maximum >= MOON_CONTRAST_MIN ? pair : null;
}
