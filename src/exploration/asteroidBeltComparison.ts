import { separationDeg } from '../asteroid-belt.js';
import { BELT_JOURNAL as T, BELT_MISSION_COPY } from './asteroid-belt-texts';
import {
  BELT_BODY_ID, BELT_GAP_SITES_MAX, BELT_SCENARIO, BELT_SPREAD_GAP_MAX_DEG, BELT_TROJAN_APART_MIN_DEG, isAsteroidBeltMeasurement,
  type AsteroidBeltMeasurement, type BeltLesson,
} from './asteroidBelt';
import { JOURNAL_LABELS as J } from './journal-texts';
import type { BeltMissionId, Observation } from './types';

export const BELT_MISSION_IDS = ['belt-crossing', 'kirkwood-gap', 'vesta-meteorite', 'jupiter-trojans', 'dimorphos-deflection'] as const;
export const BELT_MISSION_LESSON: Record<BeltMissionId, BeltLesson> = {
  'belt-crossing': 'crossing', 'kirkwood-gap': 'gaps', 'vesta-meteorite': 'spectra', 'jupiter-trojans': 'trojans', 'dimorphos-deflection': 'deflect',
};
export const isBeltMissionId = (id: string): id is BeltMissionId => (BELT_MISSION_IDS as readonly string[]).includes(id);

type Of<L extends BeltLesson> = Extract<AsteroidBeltMeasurement, { lesson: L }>;
/** 소행성대 화면이 남긴, 모형에서 다시 만들 수 있는 기록만 돌려준다. */
export function asteroidBeltOf<L extends BeltLesson>(record: Observation, lesson: L): Of<L> | null {
  const measurement = record.measurement;
  const data = measurement?.asteroidBelt;
  return record.bodyId === BELT_BODY_ID && measurement?.kind === 'education_model' && measurement.quality === 'valid'
    && measurement.scenario === BELT_SCENARIO[lesson] && isAsteroidBeltMeasurement(data) && data.lesson === lesson
    ? data as Of<L> : null;
}
export function anyAsteroidBeltOf(record: Observation): AsteroidBeltMeasurement | null {
  const lesson = record.measurement?.asteroidBelt?.lesson;
  return lesson ? asteroidBeltOf(record, lesson) : null;
}

export function beltCrossingEvidence(a: Observation, b: Observation): string | null {
  const x = asteroidBeltOf(a, 'crossing'), y = asteroidBeltOf(b, 'crossing');
  if (!x || !y || a.id === b.id) return T.crossingConditions;
  if (x.view === y.view) return x.view === 'true' ? T.crossingBothTrue : T.crossingBothExaggerated;
  return null;
}

export function kirkwoodGapEvidence(a: Observation, b: Observation): string | null {
  const x = asteroidBeltOf(a, 'gaps'), y = asteroidBeltOf(b, 'gaps');
  if (!x || !y || a.id === b.id) return T.gapsConditions;
  if (x.resonance && y.resonance) return T.gapsBothResonant;
  if (!x.resonance && !y.resonance) return T.gapsBothPlain;
  const resonant = x.resonance ? x : y, plain = resonant === x ? y : x;
  if (resonant.sites > BELT_GAP_SITES_MAX) return T.gapsConditions;
  return plain.largestGapDeg > BELT_SPREAD_GAP_MAX_DEG ? T.gapsNotSpread : null;
}

export function vestaMeteoriteEvidence(a: Observation, b: Observation): string | null {
  const x = asteroidBeltOf(a, 'spectra'), y = asteroidBeltOf(b, 'spectra');
  if (!x || !y || a.id === b.id) return T.spectraConditions;
  if (x.target === y.target) return T.spectraSame;
  const targets = [x.target, y.target];
  if (!targets.includes('hed')) return T.spectraNeedMeteorite;
  return targets.includes('vesta') ? null : T.spectraNeedVesta;
}

export function jupiterTrojansEvidence(a: Observation, b: Observation): string | null {
  const x = asteroidBeltOf(a, 'trojans'), y = asteroidBeltOf(b, 'trojans');
  if (!x || !y || a.id === b.id) return T.trojansConditions;
  if (x.frame !== 'fixed' || y.frame !== 'fixed') return T.trojansFrame;
  return separationDeg(x.jupiterLonDeg, y.jupiterLonDeg) < BELT_TROJAN_APART_MIN_DEG ? T.trojansApart : null;
}

export function dimorphosDeflectionEvidence(a: Observation, b: Observation): string | null {
  const x = asteroidBeltOf(a, 'deflect'), y = asteroidBeltOf(b, 'deflect');
  if (!x || !y || a.id === b.id) return T.deflectConditions;
  if (x.impacted === y.impacted) return x.impacted ? T.deflectBothAfter : T.deflectBothBefore;
  return null;
}

/** missions.ts의 conditions에 그대로 넣는 표. */
export const BELT_EVIDENCE: Record<BeltMissionId, (a: Observation, b: Observation) => string | null> = {
  'belt-crossing': beltCrossingEvidence, 'kirkwood-gap': kirkwoodGapEvidence, 'vesta-meteorite': vestaMeteoriteEvidence,
  'jupiter-trojans': jupiterTrojansEvidence, 'dimorphos-deflection': dimorphosDeflectionEvidence,
};

/** 미션에 쓸 수 있는 기록을 새것부터 돌려준다. */
export function beltMissionRecords(id: BeltMissionId, records: readonly Observation[]): Observation[] {
  return records.filter(record => asteroidBeltOf(record, BELT_MISSION_LESSON[id]))
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}
/** 조건을 채우는 가장 새 기록 두 개. 없으면 null. */
export function suggestedBeltRecords(id: BeltMissionId, records: readonly Observation[]): [string, string] | null {
  const candidates = beltMissionRecords(id, records);
  for (let i = 0; i < candidates.length; i++) for (let j = i + 1; j < candidates.length; j++) {
    if (!BELT_EVIDENCE[id](candidates[i], candidates[j])) return [candidates[j].id, candidates[i].id];
  }
  return null;
}

export type BeltVerdict = { ok: boolean; reason: string; recordIds: string[] };
/** 근거를 먼저 보고, 근거가 되면 해석을 본다. 7단계 뒤에는 missions.ts의 validateMission이 같은 일을 한다. */
export function beltMissionVerdict(id: BeltMissionId, records: readonly Observation[], answer: number): BeltVerdict {
  const [a, b] = records;
  const problem = records.length !== 2 || !a?.id || !b?.id || a.id === b.id ? J.chooseTwo : BELT_EVIDENCE[id](a, b);
  if (problem) return { ok: false, reason: problem, recordIds: [] };
  const recordIds = [a.id, b.id];
  const mission = BELT_MISSION_COPY.find(item => item.id === id);
  if (mission?.answer === answer) return { ok: true, reason: `${J.submitted} ${T.explain[id]}`, recordIds };
  return { ok: false, reason: (T.review[id] as Record<number, string>)[answer] ?? J.review, recordIds };
}
