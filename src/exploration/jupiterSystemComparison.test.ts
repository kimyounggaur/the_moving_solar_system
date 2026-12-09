import { describe, expect, it } from 'vitest';
import {
  buildJovianLight, buildJovianResonance, buildJovianRing, buildJovianShape, buildJovianWinds, jovianObservation, type JupiterSystemMeasurement,
} from './jupiterSystem';
import {
  JOVIAN_EVIDENCE, JOVIAN_MISSION_IDS, anyJupiterSystemOf, cloudDayEvidence, isJovianMissionId, jovianMissionRecords, jovianMissionVerdict, jupiterSystemOf,
  laplaceResonanceEvidence, lightTravelEvidence, oblateEvidence, ringGlowEvidence, suggestedJovianRecords,
} from './jupiterSystemComparison';
import { JOVIAN_JOURNAL as T } from './jupiter-system-texts';
import { JOURNAL_LABELS as J } from './journal-texts';
import type { JovianMissionId, Observation } from './types';

let clock = 0;
function record(data: JupiterSystemMeasurement | null, id: string): Observation {
  const made = data && jovianObservation(data, id, new Date(Date.UTC(2026, 11, 9, 0, 0, clock++)).toISOString());
  if (!made) throw new Error('잘못된 기록: ' + id);
  return made;
}
const pairs: Record<JovianMissionId, [Observation, Observation]> = {
  'laplace-resonance': [record(buildJovianResonance('locked'), 'a1'), record(buildJovianResonance('disturbed'), 'a2')],
  'light-travel-time': [record(buildJovianLight(0), 'b1'), record(buildJovianLight(150), 'b2')],
  'jupiter-cloud-day': [record(buildJovianWinds('equator'), 'c1'), record(buildJovianWinds('midlat'), 'c2')],
  'jupiter-oblate': [record(buildJovianShape(9.925), 'd1'), record(buildJovianShape(50), 'd2')],
  'jupiter-ring-glow': [record(buildJovianRing(10), 'e1'), record(buildJovianRing(170), 'e2')],
};

describe('목성계 미션의 근거 규칙', () => {
  it.each(JOVIAN_MISSION_IDS)('%s: 맞는 두 기록은 순서를 바꿔도 받고, 같은 기록과 다른 수업의 기록은 받지 않는다', id => {
    const [a, b] = pairs[id];
    expect(JOVIAN_EVIDENCE[id](a, b)).toBeNull(); expect(JOVIAN_EVIDENCE[id](b, a)).toBeNull();
    expect(JOVIAN_EVIDENCE[id](a, a)).toBeTruthy();
    const other = pairs[id === 'jupiter-oblate' ? 'jupiter-ring-glow' : 'jupiter-oblate'][0];
    expect(JOVIAN_EVIDENCE[id](a, other)).toBeTruthy();
    expect(jovianMissionVerdict(id, [a, b], 1)).toEqual({ ok: true, reason: `${J.submitted} ${T.explain[id]}`, recordIds: [a.id, b.id] });
    expect(jovianMissionVerdict(id, [a, b], 0)).toEqual({ ok: false, reason: T.review[id][0], recordIds: [a.id, b.id] });
    expect(jovianMissionVerdict(id, [a, b], 2).reason).toBe(T.review[id][2]);
    expect(jovianMissionVerdict(id, [a, b], 7).reason).toBe(J.review);
    expect(jovianMissionVerdict(id, [a], 1)).toEqual({ ok: false, reason: J.chooseTwo, recordIds: [] });
    expect(jovianMissionVerdict(id, [a, a], 1).reason).toBe(J.chooseTwo);
  });
  it('세 위성의 박자: 실제 값도 박자가 맞는 쪽으로 받는다', () => {
    const real = record(buildJovianResonance('real'), 'a3'), [locked, off] = pairs['laplace-resonance'];
    expect(laplaceResonanceEvidence(real, off)).toBeNull();
    expect(laplaceResonanceEvidence(locked, real)).toBe(T.resonanceBothTuned);
    expect(laplaceResonanceEvidence(off, record(buildJovianResonance('disturbed'), 'a4'))).toBe(T.resonanceBothOff);
    expect(laplaceResonanceEvidence(locked, pairs['light-travel-time'][0])).toBe(T.resonanceConditions);
  });
  it('빛이 오는 시간: 충 가까이와 넉 달 뒤가 하나씩 있어야 한다', () => {
    const at = (day: number, id: string) => record(buildJovianLight(day), id);
    expect(lightTravelEvidence(at(10, 'n1'), at(120, 'f1'))).toBeNull();
    expect(lightTravelEvidence(at(11, 'n2'), at(150, 'f2'))).toBe(T.lightNeedNear);
    expect(lightTravelEvidence(at(0, 'n3'), at(119, 'f3'))).toBe(T.lightNeedFar);
    expect(lightTravelEvidence(at(0, 'n4'), at(5, 'n5'))).toBe(T.lightNeedFar);
    expect(lightTravelEvidence(at(90, 'm1'), at(150, 'f4'))).toBe(T.lightNeedNear);
  });
  it('목성의 하루, 납작한 목성, 숨은 고리', () => {
    expect(cloudDayEvidence(pairs['jupiter-cloud-day'][0], record(buildJovianWinds('equator'), 'c3'))).toBe(T.windsSame);
    const shape = (hours: number, id: string) => record(buildJovianShape(hours), id);
    expect(oblateEvidence(shape(9.925, 's1'), shape(20, 's2'))).toBeNull();
    expect(oblateEvidence(shape(9.925, 's3'), shape(19.5, 's4'))).toBe(T.shapeTooClose);
    expect(oblateEvidence(shape(20, 's5'), shape(50, 's6'))).toBe(T.shapeNeedFast);
    expect(oblateEvidence(shape(7, 's7'), shape(14, 's8'))).toBeNull();
    const ring = (angle: number, id: string) => record(buildJovianRing(angle), id);
    expect(ringGlowEvidence(ring(30, 'g1'), ring(150, 'g2'))).toBeNull();
    expect(ringGlowEvidence(ring(35, 'g3'), ring(170, 'g4'))).toBe(T.ringNeedBack);
    expect(ringGlowEvidence(ring(10, 'g5'), ring(145, 'g6'))).toBe(T.ringNeedForward);
    expect(ringGlowEvidence(ring(10, 'g7'), ring(20, 'g8'))).toBe(T.ringNeedForward);
  });
  it('고친 기록, 다른 천체의 기록, 옛 방식의 기록은 근거가 되지 않는다', () => {
    const [a, b] = pairs['light-travel-time'];
    const forged: Observation = { ...b, measurement: { ...b.measurement, jupiterSystem: { ...b.measurement.jupiterSystem!, delaySeconds: 998 } as JupiterSystemMeasurement } };
    expect(lightTravelEvidence(a, forged)).toBe(T.lightConditions);
    expect(lightTravelEvidence(a, { ...b, bodyId: 'jupiter' })).toBe(T.lightConditions);
    expect(lightTravelEvidence(a, { ...b, measurement: { ...b.measurement, scenario: 'jovian-light-v0' } })).toBe(T.lightConditions);
    expect(lightTravelEvidence(a, { ...b, measurement: { ...b.measurement, kind: 'public_observation' } })).toBe(T.lightConditions);
    expect(lightTravelEvidence(a, { ...b, measurement: { ...b.measurement, quality: 'missing' } })).toBe(T.lightConditions);
    expect(jupiterSystemOf(b, 'light')?.day).toBe(150); expect(jupiterSystemOf(b, 'ring')).toBeNull();
    expect(anyJupiterSystemOf(b)?.lesson).toBe('light'); expect(anyJupiterSystemOf({ ...b, measurement: { ...b.measurement, jupiterSystem: undefined } })).toBeNull();
  });
  it('일지가 고를 기록: 새것부터, 조건을 채우는 가장 새 짝', () => {
    const all = Object.values(pairs).flat();
    const extra = record(buildJovianLight(120), 'b3'), near = record(buildJovianLight(5), 'b4');
    const list = jovianMissionRecords('light-travel-time', [...all, extra, near]);
    expect(list.map(r => r.id)).toEqual(['b4', 'b3', 'b2', 'b1']);
    expect(suggestedJovianRecords('light-travel-time', [...all, extra, near])).toEqual(['b3', 'b4']);
    expect(suggestedJovianRecords('light-travel-time', [pairs['light-travel-time'][0], near])).toBeNull();
    expect(suggestedJovianRecords('jupiter-cloud-day', all)).toEqual(['c1', 'c2']);
    expect(suggestedJovianRecords('jupiter-ring-glow', [])).toBeNull();
    expect(isJovianMissionId('jupiter-oblate')).toBe(true); expect(isJovianMissionId('jupiter-trojans')).toBe(false);
  });
});
