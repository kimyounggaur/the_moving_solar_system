import { JOVIAN_JOURNAL as T, JOVIAN_MISSION_COPY } from './jupiter-system-texts';
import {
  JOVIAN_BACK_PHASE_MAX_DEG, JOVIAN_BODY_ID, JOVIAN_FAR_DAY_MIN, JOVIAN_FAST_HOURS_MAX, JOVIAN_FORWARD_PHASE_MIN_DEG, JOVIAN_NEAR_DAY_MAX,
  JOVIAN_OFF_GAP_MAX_DEG, JOVIAN_SCENARIO, JOVIAN_SLOW_RATIO_MIN, JOVIAN_TUNED_SPREAD_MAX_DEG, isJupiterSystemMeasurement,
  type JovianLesson, type JupiterSystemMeasurement,
} from './jupiterSystem';
import { JOURNAL_LABELS as J } from './journal-texts';
import type { JovianMissionId, Observation } from './types';

export const JOVIAN_MISSION_IDS = ['laplace-resonance', 'light-travel-time', 'jupiter-cloud-day', 'jupiter-oblate', 'jupiter-ring-glow'] as const;
export const JOVIAN_MISSION_LESSON: Record<JovianMissionId, JovianLesson> = {
  'laplace-resonance': 'resonance', 'light-travel-time': 'light', 'jupiter-cloud-day': 'winds', 'jupiter-oblate': 'shape', 'jupiter-ring-glow': 'ring',
};
export const isJovianMissionId = (id: string): id is JovianMissionId => (JOVIAN_MISSION_IDS as readonly string[]).includes(id);

type Of<L extends JovianLesson> = Extract<JupiterSystemMeasurement, { lesson: L }>;
/** 목성계 화면이 남긴, 모형에서 다시 만들 수 있는 기록만 돌려준다. */
export function jupiterSystemOf<L extends JovianLesson>(record: Observation, lesson: L): Of<L> | null {
  const measurement = record.measurement;
  const data = measurement?.jupiterSystem;
  return record.bodyId === JOVIAN_BODY_ID && measurement?.kind === 'education_model' && measurement.quality === 'valid'
    && measurement.scenario === JOVIAN_SCENARIO[lesson] && isJupiterSystemMeasurement(data) && data.lesson === lesson
    ? data as Of<L> : null;
}
export function anyJupiterSystemOf(record: Observation): JupiterSystemMeasurement | null {
  const lesson = record.measurement?.jupiterSystem?.lesson;
  return lesson ? jupiterSystemOf(record, lesson) : null;
}

export function laplaceResonanceEvidence(a: Observation, b: Observation): string | null {
  const x = jupiterSystemOf(a, 'resonance'), y = jupiterSystemOf(b, 'resonance');
  if (!x || !y || a.id === b.id) return T.resonanceConditions;
  const off = (data: Of<'resonance'>) => data.tempo === 'disturbed';
  if (off(x) && off(y)) return T.resonanceBothOff;
  if (!off(x) && !off(y)) return T.resonanceBothTuned;
  const tuned = off(x) ? y : x, loose = off(x) ? x : y;
  return tuned.spreadDeg <= JOVIAN_TUNED_SPREAD_MAX_DEG && loose.largestGapDeg <= JOVIAN_OFF_GAP_MAX_DEG ? null : T.resonanceConditions;
}

export function lightTravelEvidence(a: Observation, b: Observation): string | null {
  const x = jupiterSystemOf(a, 'light'), y = jupiterSystemOf(b, 'light');
  if (!x || !y || a.id === b.id) return T.lightConditions;
  const days = [x.day, y.day];
  if (!days.some(day => day <= JOVIAN_NEAR_DAY_MAX)) return T.lightNeedNear;
  return days.some(day => day >= JOVIAN_FAR_DAY_MIN) ? null : T.lightNeedFar;
}

export function cloudDayEvidence(a: Observation, b: Observation): string | null {
  const x = jupiterSystemOf(a, 'winds'), y = jupiterSystemOf(b, 'winds');
  if (!x || !y || a.id === b.id) return T.windsConditions;
  return x.marker === y.marker ? T.windsSame : null;
}

export function oblateEvidence(a: Observation, b: Observation): string | null {
  const x = jupiterSystemOf(a, 'shape'), y = jupiterSystemOf(b, 'shape');
  if (!x || !y || a.id === b.id) return T.shapeConditions;
  const fast = Math.min(x.dayHours, y.dayHours), slow = Math.max(x.dayHours, y.dayHours);
  if (fast > JOVIAN_FAST_HOURS_MAX) return T.shapeNeedFast;
  return slow >= JOVIAN_SLOW_RATIO_MIN * fast ? null : T.shapeTooClose;
}

export function ringGlowEvidence(a: Observation, b: Observation): string | null {
  const x = jupiterSystemOf(a, 'ring'), y = jupiterSystemOf(b, 'ring');
  if (!x || !y || a.id === b.id) return T.ringConditions;
  const angles = [x.phaseDeg, y.phaseDeg];
  if (!angles.some(angle => angle <= JOVIAN_BACK_PHASE_MAX_DEG)) return T.ringNeedBack;
  return angles.some(angle => angle >= JOVIAN_FORWARD_PHASE_MIN_DEG) ? null : T.ringNeedForward;
}

/** missions.ts의 conditions에 그대로 넣는 표. */
export const JOVIAN_EVIDENCE: Record<JovianMissionId, (a: Observation, b: Observation) => string | null> = {
  'laplace-resonance': laplaceResonanceEvidence, 'light-travel-time': lightTravelEvidence, 'jupiter-cloud-day': cloudDayEvidence,
  'jupiter-oblate': oblateEvidence, 'jupiter-ring-glow': ringGlowEvidence,
};

/** 미션에 쓸 수 있는 기록을 새것부터 돌려준다. */
export function jovianMissionRecords(id: JovianMissionId, records: readonly Observation[]): Observation[] {
  return records.filter(record => jupiterSystemOf(record, JOVIAN_MISSION_LESSON[id]))
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}
/** 조건을 채우는 가장 새 기록 두 개. 없으면 null. */
export function suggestedJovianRecords(id: JovianMissionId, records: readonly Observation[]): [string, string] | null {
  const candidates = jovianMissionRecords(id, records);
  for (let i = 0; i < candidates.length; i++) for (let j = i + 1; j < candidates.length; j++) {
    if (!JOVIAN_EVIDENCE[id](candidates[i], candidates[j])) return [candidates[j].id, candidates[i].id];
  }
  return null;
}

export type JovianVerdict = { ok: boolean; reason: string; recordIds: string[] };
/** 근거를 먼저 보고, 근거가 되면 해석을 본다. missions.ts의 validateMission이 이 함수를 그대로 부른다. */
export function jovianMissionVerdict(id: JovianMissionId, records: readonly Observation[], answer: number): JovianVerdict {
  const [a, b] = records;
  const problem = records.length !== 2 || !a?.id || !b?.id || a.id === b.id ? J.chooseTwo : JOVIAN_EVIDENCE[id](a, b);
  if (problem) return { ok: false, reason: problem, recordIds: [] };
  const recordIds = [a.id, b.id];
  const mission = JOVIAN_MISSION_COPY.find(item => item.id === id);
  if (mission?.answer === answer) return { ok: true, reason: `${J.submitted} ${T.explain[id]}`, recordIds };
  return { ok: false, reason: (T.review[id] as Record<number, string>)[answer] ?? J.review, recordIds };
}
