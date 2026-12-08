import { describe, expect, it } from 'vitest';
import { BELT_JOURNAL as T, BELT_MISSION_COPY } from './asteroid-belt-texts';
import { beltObservation, buildBeltCrossing, buildBeltDeflect, buildBeltGaps, buildBeltSpectra, buildBeltTrojans, type AsteroidBeltMeasurement } from './asteroidBelt';
import {
  BELT_EVIDENCE, BELT_MISSION_IDS, BELT_MISSION_LESSON, anyAsteroidBeltOf, asteroidBeltOf, beltMissionRecords, beltMissionVerdict,
  isBeltMissionId, suggestedBeltRecords,
} from './asteroidBeltComparison';
import { JOURNAL_LABELS as J } from './journal-texts';
import type { BeltMissionId, Observation } from './types';

let stamp = 0;
const record = (data: AsteroidBeltMeasurement | null, id?: string): Observation =>
  beltObservation(data!, id ?? `belt-${++stamp}`, new Date(Date.UTC(2026, 11, 8, 12, 0, stamp)).toISOString())!;

const pairs: Record<BeltMissionId, [Observation, Observation]> = {
  'belt-crossing': [record(buildBeltCrossing('exaggerated', 0, 1440)), record(buildBeltCrossing('true', 0, 1440))],
  'kirkwood-gap': [record(buildBeltGaps(2.5)), record(buildBeltGaps(2.74))],
  'vesta-meteorite': [record(buildBeltSpectra('hed')), record(buildBeltSpectra('vesta'))],
  'jupiter-trojans': [record(buildBeltTrojans('fixed', 0)), record(buildBeltTrojans('fixed', 5.93))],
  'dimorphos-deflection': [record(buildBeltDeflect(false, 1)), record(buildBeltDeflect(true, 1))],
};

describe('소행성대 미션의 근거', () => {
  it('미션 다섯 개의 문구와 표가 서로 맞는다', () => {
    expect(BELT_MISSION_COPY.map(mission => mission.id)).toEqual([...BELT_MISSION_IDS]);
    for (const mission of BELT_MISSION_COPY) {
      expect(mission.options).toHaveLength(3);
      expect(mission.answer).toBe(1);
      expect(Object.keys(T.review[mission.id])).toEqual(['0', '2']);
      expect(T.explain[mission.id]).toBeTruthy();
      expect(BELT_EVIDENCE[mission.id]).toBeTypeOf('function');
      expect(BELT_MISSION_LESSON[mission.id]).toBeTruthy();
    }
    expect(isBeltMissionId('kirkwood-gap')).toBe(true);
    expect(isBeltMissionId('mars-seasons')).toBe(false);
  });

  for (const id of BELT_MISSION_IDS) {
    it(`${id}: 맞는 두 기록은 어느 차례로 골라도 근거가 되고 같은 기록 둘은 안 된다`, () => {
      const [a, b] = pairs[id];
      expect(BELT_EVIDENCE[id](a, b)).toBeNull();
      expect(BELT_EVIDENCE[id](b, a)).toBeNull();
      expect(BELT_EVIDENCE[id](a, a)).not.toBeNull();
      expect(beltMissionVerdict(id, [a, b], 1)).toEqual({ ok: true, reason: `${J.submitted} ${T.explain[id]}`, recordIds: [a.id, b.id] });
      expect(beltMissionVerdict(id, [a, b], 0)).toEqual({ ok: false, reason: T.review[id][0], recordIds: [a.id, b.id] });
      expect(beltMissionVerdict(id, [a, b], 2)).toEqual({ ok: false, reason: T.review[id][2], recordIds: [a.id, b.id] });
      expect(beltMissionVerdict(id, [a, a], 1)).toEqual({ ok: false, reason: J.chooseTwo, recordIds: [] });
      expect(beltMissionVerdict(id, [a], 1).ok).toBe(false);
      const other = BELT_MISSION_IDS.find(x => x !== id)!;
      expect(BELT_EVIDENCE[id](pairs[other][0], pairs[other][1])).not.toBeNull();
    });
  }

  it('우주선 지나가기: 같은 보기 둘이면 다른 보기를 권한다', () => {
    const [drawn, real] = pairs['belt-crossing'];
    expect(BELT_EVIDENCE['belt-crossing'](drawn, record(buildBeltCrossing('exaggerated', 1, 1440)))).toBe(T.crossingBothExaggerated);
    expect(BELT_EVIDENCE['belt-crossing'](real, record(buildBeltCrossing('true', 1, 720)))).toBe(T.crossingBothTrue);
    expect(BELT_EVIDENCE['belt-crossing'](drawn, record(buildBeltCrossing('true', 2, 720)))).toBeNull();
  });

  it('빈 줄: 공명 자리 하나와 고루 퍼진 자리 하나가 있어야 한다', () => {
    const [resonant, plain] = pairs['kirkwood-gap'];
    expect(BELT_EVIDENCE['kirkwood-gap'](resonant, record(buildBeltGaps(2.82)))).toBe(T.gapsBothResonant);
    expect(BELT_EVIDENCE['kirkwood-gap'](plain, record(buildBeltGaps(2.3)))).toBe(T.gapsBothPlain);
    expect(BELT_EVIDENCE['kirkwood-gap'](resonant, record(buildBeltGaps(2.51)))).toBe(T.gapsNotSpread);
    for (const a of [2.96, 3.28, 2.07]) expect(BELT_EVIDENCE['kirkwood-gap'](record(buildBeltGaps(a)), plain)).toBeNull();
    for (const a of [2.2, 2.3, 3.0]) expect(BELT_EVIDENCE['kirkwood-gap'](resonant, record(buildBeltGaps(a)))).toBeNull();
  });

  it('운석의 고향: 운석과 베스타여야 한다', () => {
    const [meteorite, vesta] = pairs['vesta-meteorite'];
    const ceres = record(buildBeltSpectra('ceres'));
    expect(BELT_EVIDENCE['vesta-meteorite'](meteorite, ceres)).toBe(T.spectraNeedVesta);
    expect(BELT_EVIDENCE['vesta-meteorite'](vesta, ceres)).toBe(T.spectraNeedMeteorite);
    expect(BELT_EVIDENCE['vesta-meteorite'](vesta, record(buildBeltSpectra('vesta')))).toBe(T.spectraSame);
  });

  it('트로이: 별에 고정한 화면에서 목성이 150° 넘게 움직인 두 때여야 한다', () => {
    const [first] = pairs['jupiter-trojans'];
    expect(BELT_EVIDENCE['jupiter-trojans'](first, record(buildBeltTrojans('rotating', 5.93)))).toBe(T.trojansFrame);
    expect(BELT_EVIDENCE['jupiter-trojans'](first, record(buildBeltTrojans('fixed', 2.97)))).toBe(T.trojansApart);
    expect(BELT_EVIDENCE['jupiter-trojans'](first, record(buildBeltTrojans('fixed', 4.94)))).toBe(T.trojansApart);
    expect(BELT_EVIDENCE['jupiter-trojans'](first, record(buildBeltTrojans('fixed', 4.95)))).toBeNull();
    expect(BELT_EVIDENCE['jupiter-trojans'](first, record(buildBeltTrojans('fixed', 11.86)))).toBe(T.trojansApart);
    expect(BELT_EVIDENCE['jupiter-trojans'](record(buildBeltTrojans('fixed', 2.97)), record(buildBeltTrojans('fixed', 8.9)))).toBeNull();
  });

  it('길 바꾸기: 충돌 전과 뒤가 하나씩 있어야 한다', () => {
    const [before, after] = pairs['dimorphos-deflection'];
    expect(BELT_EVIDENCE['dimorphos-deflection'](before, record(buildBeltDeflect(false, 2)))).toBe(T.deflectBothBefore);
    expect(BELT_EVIDENCE['dimorphos-deflection'](after, record(buildBeltDeflect(true, 3)))).toBe(T.deflectBothAfter);
  });

  it('손댄 기록과 다른 수업의 기록은 걸러 낸다', () => {
    const [a] = pairs['kirkwood-gap'];
    expect(asteroidBeltOf(a, 'gaps')).not.toBeNull();
    expect(asteroidBeltOf(a, 'crossing')).toBeNull();
    expect(anyAsteroidBeltOf(a)?.lesson).toBe('gaps');
    const edited = { ...a, measurement: { ...a.measurement, asteroidBelt: { ...a.measurement.asteroidBelt!, sites: 9 } as AsteroidBeltMeasurement } };
    expect(asteroidBeltOf(edited, 'gaps')).toBeNull();
    expect(asteroidBeltOf({ ...a, bodyId: 'mars' }, 'gaps')).toBeNull();
    expect(asteroidBeltOf({ ...a, measurement: { ...a.measurement, scenario: 'belt-gaps-v0' } }, 'gaps')).toBeNull();
    expect(asteroidBeltOf({ ...a, measurement: { ...a.measurement, quality: 'missing' } }, 'gaps')).toBeNull();
    expect(asteroidBeltOf({ ...a, measurement: { ...a.measurement, asteroidBelt: undefined } }, 'gaps')).toBeNull();
  });

  it('근거가 되는 가장 새 두 기록을 미리 골라 준다', () => {
    const all = Object.values(pairs).flat();
    for (const id of BELT_MISSION_IDS) {
      expect(beltMissionRecords(id, all).map(r => r.id).sort()).toEqual(pairs[id].map(r => r.id).sort());
      expect(suggestedBeltRecords(id, all)).toEqual(pairs[id].map(r => r.id));
    }
    expect(suggestedBeltRecords('kirkwood-gap', [pairs['kirkwood-gap'][0]])).toBeNull();
    const newer = record(buildBeltGaps(3.0));
    expect(suggestedBeltRecords('kirkwood-gap', [...all, newer])).toEqual([pairs['kirkwood-gap'][0].id, newer.id]);
  });
});
