import { describe, expect, it } from 'vitest';
import { resonanceAU } from '../asteroid-belt.js';
import { BELT_CASE_CARDS } from './asteroid-belt-texts';
import { SOURCES } from './catalog';
import {
  BELT_BODY_ID, BELT_FEATURE, BELT_INSTRUMENT, BELT_LESSONS, BELT_SCENARIO, BELT_SOURCE_IDS, advanceYears, beltObservation, beltRecordName,
  buildBeltCrossing, buildBeltDeflect, buildBeltGaps, buildBeltSpectra, buildBeltTrojans, formatAhead, formatManKm, formatMinutes,
  isAsteroidBeltMeasurement, measureAsteroidBelt, resonanceCounts, resonanceSteps,
} from './asteroidBelt';

describe('소행성대 기록의 계약', () => {
  it('우주선 지나가기: 과장한 지도는 길에 닿은 점을 세고 실제 비율은 0개다', () => {
    const drawn = buildBeltCrossing('exaggerated', 0, 1440)!, real = buildBeltCrossing('true', 0, 1440)!;
    expect(drawn).toMatchObject({ version: 1, lesson: 'crossing', modelVersion: 'belt-v1', assumedCount: 1500000, pointCount: 1440, years: 0, dotsOnPath: 7 });
    expect(real.dotsOnPath).toBe(0);
    expect(buildBeltCrossing('exaggerated', 0, 720)!.dotsOnPath).toBe(3);
    expect(drawn.encounters).toBeCloseTo(3.114, 3);
    expect(Math.round(drawn.nearestKm)).toBe(217818);
    expect(drawn.spacingKm / 1e6).toBeCloseTo(2.905, 3);
    expect(real.encounters).toBe(drawn.encounters);
    expect(buildBeltCrossing('exaggerated', 3.04, 1440)).not.toBeNull();
    for (const bad of [-0.1, 3.05, 0.123, Number.NaN]) expect(buildBeltCrossing('exaggerated', bad, 1440)).toBeNull();
    expect(buildBeltCrossing('exaggerated', 0, 1000)).toBeNull();
  });

  it('만나는 자리: 손잡이 값은 공명 자리에 달라붙고 열 번의 만남을 적는다', () => {
    const resonant = buildBeltGaps(2.5)!, plain = buildBeltGaps(2.74)!;
    expect(resonant).toMatchObject({ lesson: 'gaps', sliderAU: 2.5, resonance: '3:1', meetings: 10, sites: 2 });
    expect(resonant.aAU).toBeCloseTo(resonanceAU(3, 1), 12);
    expect(resonant.largestGapDeg).toBeCloseTo(180, 1);
    expect(plain).toMatchObject({ sliderAU: 2.74, aAU: 2.74, resonance: null, sites: 10 });
    expect(plain.largestGapDeg).toBeCloseTo(52.2, 1);
    expect(plain.periodYears).toBeCloseTo(4.532, 3);
    expect(plain.synodicYears).toBeCloseTo(7.334, 3);
    expect([2.82, 2.96, 3.28, 2.07].map(a => buildBeltGaps(a)!.sites)).toEqual([3, 4, 1, 3]);
    for (const bad of [1.99, 3.41, 2.505, Number.NaN]) expect(buildBeltGaps(bad)).toBeNull();
  });

  it('스펙트럼, 트로이, 길 바꾸기', () => {
    expect(buildBeltSpectra('hed')!.dipsMicrometers).toEqual([0.9, 1.9]);
    expect(buildBeltSpectra('vesta')!.dipsMicrometers).toEqual([0.9, 1.9]);
    expect(buildBeltSpectra('ceres')!.dipsMicrometers).toEqual([]);
    const first = buildBeltTrojans('fixed', 0)!, later = buildBeltTrojans('fixed', 5.93)!;
    expect(first.jupiterLonDeg).toBe(0);
    expect(first.offsetDeg).toBeCloseTo(59.79, 2);
    expect(later.jupiterLonDeg).toBeCloseTo(179.97, 2);
    expect(later.offsetDeg).toBeCloseTo(59.66, 2);
    expect(later.campLonDeg).toBeCloseTo(239.63, 2);
    expect(buildBeltTrojans('fixed', 150.01)).toBeNull();
    expect(buildBeltDeflect(false, 1)).toMatchObject({ modelVersion: 'deflect-v1', periodMinutes: 715, timedLaps: 1 });
    expect(buildBeltDeflect(true, 2)!.periodMinutes).toBe(682);
    for (const bad of [0, 1.5, 100]) expect(buildBeltDeflect(true, bad)).toBeNull();
  });

  it('다시 만든 값과 다르면 받아들이지 않는다', () => {
    const samples = [buildBeltCrossing('exaggerated', 1, 1440)!, buildBeltGaps(2.5)!, buildBeltSpectra('vesta')!, buildBeltTrojans('rotating', 12.5)!, buildBeltDeflect(true, 1)!];
    for (const sample of samples) {
      expect(isAsteroidBeltMeasurement(sample)).toBe(true);
      expect(isAsteroidBeltMeasurement(JSON.parse(JSON.stringify(sample)))).toBe(true);
      expect(isAsteroidBeltMeasurement({ ...sample, version: 2 })).toBe(false);
      expect(isAsteroidBeltMeasurement({ ...sample, extra: 1 })).toBe(false);
    }
    expect(isAsteroidBeltMeasurement({ ...samples[0], dotsOnPath: 0 })).toBe(false);
    expect(isAsteroidBeltMeasurement({ ...samples[1], sites: 10 })).toBe(false);
    expect(isAsteroidBeltMeasurement({ ...samples[2], dipsMicrometers: [1.2] })).toBe(false);
    expect(isAsteroidBeltMeasurement({ ...samples[3], offsetDeg: 60 })).toBe(false);
    expect(isAsteroidBeltMeasurement({ ...samples[4], periodMinutes: 715 })).toBe(false);
    for (const junk of [null, undefined, 3, 'x', {}, { version: 1, lesson: 'moon' }]) expect(isAsteroidBeltMeasurement(junk)).toBe(false);
  });

  it('일지에 넘기는 측정값과 기록', () => {
    for (const lesson of BELT_LESSONS) expect(BELT_SOURCE_IDS[lesson].length).toBeGreaterThanOrEqual(2);
    const crossing = measureAsteroidBelt(buildBeltCrossing('exaggerated', 0, 1440)!)!;
    expect(crossing).toMatchObject({ title: '우주선 지나가기', kind: 'education_model', scenario: 'belt-crossing-v1', quality: 'valid', unit: '개', values: [7, 3.1] });
    expect(Object.fromEntries(crossing.details.map(d => [d.label, d.value]))).toMatchObject({
      '보기': '과장한 지도', '지도에서 길에 닿은 점': '7개', '지구–달 거리 안쪽을 지난 소행성': '약 3개',
      '가장 가까운 소행성까지': '약 22만 km', '이웃 소행성까지': '약 290만 km (지구–달 거리의 7.6배)', '소행성 수의 가정': '150만 개 (지름 1 km 이상)' });
    const spectrum = measureAsteroidBelt(buildBeltSpectra('vesta')!)!;
    expect(spectrum.labels).toHaveLength(41);
    expect(spectrum.values).toHaveLength(41);
    expect(spectrum.labels[10]).toBe('0.90 μm');
    expect(spectrum.values[10]).toBe(0.225);
    const gaps = measureAsteroidBelt(buildBeltGaps(2.5)!)!;
    expect(gaps.details[0].value).toBe('2.50 AU · 3:1 공명');
    expect(measureAsteroidBelt(buildBeltTrojans('fixed', 5.93)!)!.details[4].value).toBe('59.7° 앞');
    expect(measureAsteroidBelt(buildBeltDeflect(true, 1)!)!.details[1].value).toBe('11시간 22분 (682분)');
    expect(measureAsteroidBelt({ ...buildBeltDeflect(true, 1)!, periodMinutes: 700 })).toBeNull();
    const record = beltObservation(buildBeltGaps(2.74)!, 'belt-1', '2026-12-08T12:00:00.000Z')!;
    expect(record).toMatchObject({ id: 'belt-1', bodyId: BELT_BODY_ID, featureId: BELT_FEATURE.gaps, instrument: BELT_INSTRUMENT.gaps });
    expect(record.world).toMatchObject({ bodyId: 'asteroid-belt', featureId: 'belt_meeting', viewKind: 'fixed', mode: 4, region: 'gaps' });
    expect(record.measurement.scenario).toBe(BELT_SCENARIO.gaps);
    expect(record.evidenceIds).toEqual(BELT_SOURCE_IDS.gaps);
    expect(record.photo).toBeUndefined();
  });

  it('기록 이름과 표시 규칙', () => {
    expect(beltRecordName(buildBeltCrossing('true', 0, 1440)!)).toBe('우주선 지나가기 · 실제 비율');
    expect(beltRecordName(buildBeltGaps(2.5)!)).toBe('만나는 자리 · 2.50 AU (3:1 공명)');
    expect(beltRecordName(buildBeltGaps(2.74)!)).toBe('만나는 자리 · 2.74 AU');
    expect(beltRecordName(buildBeltSpectra('hed')!)).toBe('스펙트럼 · HED 운석');
    expect(beltRecordName(buildBeltTrojans('fixed', 5.93)!)).toBe('트로이 앞 무리 · 5.9년째');
    expect(beltRecordName(buildBeltDeflect(false, 1)!)).toBe('디모르포스 한 바퀴 · 충돌 전');
    expect([217818, 2905474, 522700, 384400].map(formatManKm)).toEqual(['약 22만 km', '약 290만 km', '약 52만 km', '약 38만 km']);
    expect([715, 682].map(formatMinutes)).toEqual(['11시간 55분', '11시간 22분']);
    expect([59.66, -58.5].map(formatAhead)).toEqual(['59.7° 앞', '58.5° 뒤']);
  });
});

describe('공명 세기와 시계', () => {
  it('카이퍼 벨트의 3:2 체험과 같은 규칙이다', () => {
    expect(resonanceSteps(3, 2)).toEqual({ total: 6, innerEvery: 2, outerEvery: 3 });
    expect(resonanceSteps(3, 1)).toEqual({ total: 6, innerEvery: 2, outerEvery: 6 });
    expect(resonanceSteps(2, 1)).toEqual({ total: 4, innerEvery: 2, outerEvery: 4 });
    expect(resonanceSteps(5, 2)).toEqual({ total: 10, innerEvery: 2, outerEvery: 5 });
    expect(resonanceSteps(7, 3)).toEqual({ total: 21, innerEvery: 3, outerEvery: 7 });
    expect(resonanceSteps(4, 1)).toEqual({ total: 8, innerEvery: 2, outerEvery: 8 });
    expect(() => resonanceSteps(2, 3)).toThrow(RangeError);
    const end = resonanceCounts(3, 1, 6);
    expect(end).toMatchObject({ done: true, innerLaps: 3, outerLaps: 1, innerBeep: true, outerBeep: true, innerDeg: 1080, outerDeg: 360 });
    expect(resonanceCounts(3, 1, 2)).toMatchObject({ done: false, innerLaps: 1, outerLaps: 0, innerBeep: true, outerBeep: false });
    expect(resonanceCounts(3, 1, 3)).toMatchObject({ innerBeep: false, outerBeep: false });
    expect(resonanceCounts(5, 2, 10)).toMatchObject({ innerLaps: 5, outerLaps: 2 });
    expect(resonanceCounts(7, 3, 21)).toMatchObject({ innerLaps: 7, outerLaps: 3 });
    expect(resonanceCounts(3, 1, 99).step).toBe(6);
    expect(resonanceCounts(3, 1, 0)).toMatchObject({ innerBeep: false, outerBeep: false });
  });

  it('시계는 다음 멈춤에서 선다', () => {
    const stops = [1, 3.04];
    expect(advanceYears(0, 5, 0.1, stops)).toEqual({ years: 0.5, done: false });
    expect(advanceYears(0.95, 1, 0.1, stops)).toEqual({ years: 1, done: true });
    expect(advanceYears(1, 1, 0.1, stops)).toEqual({ years: 1.1, done: false });
    expect(advanceYears(3, 9, 0.1, stops)).toEqual({ years: 3.04, done: true });
    expect(advanceYears(3.04, 1, 0.1, stops)).toEqual({ years: 3.04, done: true });
    expect(advanceYears(0.2, -3, 0.1, stops)).toEqual({ years: 0.2, done: false });
  });
});

describe('소행성대의 공개 자료', () => {
  it('사례 자료와 관측 근거가 고유한 자료 카드와 확인 날짜를 가리킨다', () => {
    expect(BELT_CASE_CARDS.map(card => card.id)).toEqual(['psyche', 'lucy', 'dart', 'hera', 'apophis']);
    for (const card of BELT_CASE_CARDS) {
      expect(card.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(SOURCES[card.sourceId]?.url).toMatch(/^https:\/\//);
    }
    for (const ids of Object.values(BELT_SOURCE_IDS)) {
      for (const id of ids) expect(SOURCES[id]?.id).toBe(id);
    }
  });
});
