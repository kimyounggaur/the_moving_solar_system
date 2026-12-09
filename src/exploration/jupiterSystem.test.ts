import { describe, expect, it } from 'vitest';
import {
  JOVIAN_BODY_ID, JOVIAN_CLOCK, JOVIAN_FEATURE, JOVIAN_LESSONS, JOVIAN_LINED_ARC_MAX_DEG, JOVIAN_SCENARIO, JOVIAN_SOURCE_IDS, advanceClock, buildJovianLight, buildJovianResonance,
  buildJovianRing, buildJovianShape, buildJovianWinds, formatBrightness, formatDuration, formatKm, isJupiterSystemMeasurement, jovianObservation, jovianRecordName, measureJupiterSystem,
} from './jupiterSystem';
import { JOVIAN_CASE_CARDS, JOVIAN_JOURNAL, JOVIAN_MISSION_COPY, JOVIAN_SOURCE_ROWS, JOVIAN_TEXT } from './jupiter-system-texts';
import { JOVIAN_ALL_VIEWS, JOVIAN_LESSON_LABELS, JOVIAN_MISSION_VIEW } from './jupiter-system-routing';
import { SOURCES } from './catalog';

describe('목성계 기록의 계약', () => {
  it('세 위성의 박자: 박자에 따라 만나는 자리가 모이거나 흩어진다', () => {
    expect(buildJovianResonance('locked')).toEqual({ version: 1, lesson: 'resonance', modelVersion: 'jovian-moons-v1', tempo: 'locked', europaDays: 3.538276,
      meetings: 10, spanDays: 33.613622, shiftDeg: 0, spreadDeg: 0, largestGapDeg: 360, tightestArcDeg: 60 });
    expect(buildJovianResonance('real')).toMatchObject({ europaDays: 3.551181, shiftDeg: -2.607, spreadDeg: 23.464, tightestArcDeg: 60 });
    expect(buildJovianResonance('disturbed')).toMatchObject({ europaDays: 4.3, spanDays: 28.555207, shiftDeg: -108.3507, spreadDeg: 321.545, largestGapDeg: 38.455, tightestArcDeg: 6.71 });
    expect(buildJovianResonance('fast' as never)).toBeNull();
    // 박자가 맞으면 "거의 한 줄"의 기준(20°)에 들지 않고, 흐트러뜨리면 든다.
    expect(buildJovianResonance('locked')!.tightestArcDeg).toBeGreaterThan(JOVIAN_LINED_ARC_MAX_DEG);
    expect(buildJovianResonance('real')!.tightestArcDeg).toBeGreaterThan(JOVIAN_LINED_ARC_MAX_DEG);
    expect(buildJovianResonance('disturbed')!.tightestArcDeg).toBeLessThan(JOVIAN_LINED_ARC_MAX_DEG);
  });
  it('빛이 오는 시간: 충에서 0, 석 달 뒤 7분 51초, 다섯 달 뒤 14분 35초', () => {
    expect(buildJovianLight(0)).toEqual({ version: 1, lesson: 'light', modelVersion: 'jovian-moons-v1', day: 0, distanceAU: 4.2038, lightSeconds: 2097.7, delaySeconds: 0, eclipses: 0 });
    expect(buildJovianLight(90)).toMatchObject({ distanceAU: 5.1471, delaySeconds: 470.7, eclipses: 50 });
    expect(buildJovianLight(150)).toMatchObject({ distanceAU: 5.9571, lightSeconds: 2972.6, delaySeconds: 874.9, eclipses: 84 });
    expect(formatDuration(buildJovianLight(90)!.delaySeconds)).toBe('7분 51초');
    expect(formatDuration(buildJovianLight(150)!.delaySeconds)).toBe('14분 35초');
    for (const day of [-1, 0.5, 151, 199, NaN]) expect(buildJovianLight(day)).toBeNull();
  });
  it('목성의 하루: 두 표시의 시간과 5분 11초', () => {
    expect(buildJovianWinds('equator')).toEqual({ version: 1, lesson: 'winds', modelVersion: 'jupiter-v1', marker: 'equator', latDeg: 0, periodSeconds: 35430.003, leadSeconds: 310.629 });
    expect(buildJovianWinds('midlat')).toMatchObject({ latDeg: 25, periodSeconds: 35740.632, leadSeconds: 0 });
    expect(formatDuration(35430.003)).toBe('9시간 50분 30초'); expect(formatDuration(35740.632)).toBe('9시간 55분 41초'); expect(formatDuration(310.629)).toBe('5분 11초');
    expect(buildJovianWinds('pole' as never)).toBeNull();
  });
  it('납작한 목성: 9.9시간의 값은 실제 값이고 50시간이면 거의 공이다', () => {
    expect(buildJovianShape(9.925)).toEqual({ version: 1, lesson: 'shape', modelVersion: 'jupiter-v1', dayHours: 9.925, flattening: 0.064874, eqDiameterKm: 142984, polarDiameterKm: 133708 });
    expect(buildJovianShape(50)).toMatchObject({ flattening: 0.002556, eqDiameterKm: 139942, polarDiameterKm: 139584 });
    expect(buildJovianShape(20)).toMatchObject({ eqDiameterKm: 140575, polarDiameterKm: 138329 });
    for (const hours of [9.9, 6.5, 50.5, 20.3, NaN]) expect(buildJovianShape(hours)).toBeNull();
  });
  it('숨은 고리: 해를 마주 보면 131배, 토성식 고리는 어두워진다', () => {
    expect(buildJovianRing(10)).toEqual({ version: 1, lesson: 'ring', modelVersion: 'jupiter-rings-v1', phaseDeg: 10, scatterDeg: 170, dustBrightness: 1, iceBrightness: 1 });
    expect(buildJovianRing(90)).toMatchObject({ dustBrightness: 2.672, iceBrightness: 0.323 });
    expect(buildJovianRing(170)).toMatchObject({ scatterDeg: 10, dustBrightness: 130.91, iceBrightness: 0.0006 });
    for (const angle of [-5, 12, 180, 172.5, NaN]) expect(buildJovianRing(angle)).toBeNull();
  });
  it('손으로 고친 기록과 옛 모형의 기록을 걸러 낸다', () => {
    const records = [buildJovianResonance('real')!, buildJovianLight(150)!, buildJovianWinds('equator')!, buildJovianShape(50)!, buildJovianRing(170)!];
    for (const record of records) {
      expect(isJupiterSystemMeasurement(record)).toBe(true);
      expect(isJupiterSystemMeasurement(JSON.parse(JSON.stringify(record)))).toBe(true);
      expect(isJupiterSystemMeasurement({ ...record, extra: 1 })).toBe(false);
      expect(isJupiterSystemMeasurement({ ...record, version: 2 })).toBe(false);
    }
    expect(isJupiterSystemMeasurement({ ...records[0], spreadDeg: 0 })).toBe(false);
    expect(isJupiterSystemMeasurement({ ...records[1], delaySeconds: 998 })).toBe(false);
    expect(isJupiterSystemMeasurement({ ...records[2], periodSeconds: 35740.632 })).toBe(false);
    expect(isJupiterSystemMeasurement({ ...records[3], polarDiameterKm: 133708 })).toBe(false);
    expect(isJupiterSystemMeasurement({ ...records[4], dustBrightness: 1 })).toBe(false);
    for (const junk of [null, 1, 'x', {}, { version: 1 }, { version: 1, lesson: 'map' }, { version: 1, lesson: 'light', day: 'x' }]) expect(isJupiterSystemMeasurement(junk)).toBe(false);
  });
  it('일지에 올릴 관측 기록을 만든다', () => {
    const data = buildJovianLight(150)!;
    const record = jovianObservation(data, 'r1', '2026-12-09T00:00:00Z')!;
    expect(record).toMatchObject({ id: 'r1', bodyId: JOVIAN_BODY_ID, featureId: 'jovian_io_eclipse', instrument: 'optical' });
    expect(record.world).toMatchObject({ bodyId: JOVIAN_BODY_ID, viewKind: 'fixed', region: 'light' });
    expect(record.measurement).toMatchObject({ kind: 'education_model', scenario: 'jovian-light-v1', quality: 'valid', unit: '초', values: [874.9, 2972.6] });
    expect(record.measurement.jupiterSystem).toEqual(data); expect(record.measurement.jupiterSystem).not.toBe(data);
    expect(record.evidenceIds).toEqual(JOVIAN_SOURCE_IDS.light);
    expect(record.measurement.details.map(d => d.value)).toEqual(['충에서 150일 뒤', '5.96 AU', '49분 33초', '14분 35초', '84번', '교육용 모형']);
    expect(jovianObservation({ ...data, delaySeconds: 1 }, 'r2', '2026-12-09T00:00:00Z')).toBeNull();
    expect(measureJupiterSystem(buildJovianShape(9.925)!)!.details.map(d => d.value)).toEqual(['9.9시간 (실제)', '142,984 km', '133,708 km', '9,276 km (지구 지름의 73%)', '6.49%', '교육용 모형']);
    expect(measureJupiterSystem(buildJovianResonance('disturbed')!)!.details.slice(0, 7).map(d => d.value)).toEqual(['박자 흐트러뜨리기', '4.30일', '10번 · 28.6일 동안', '108.4°', '322°', '38°', '7°']);
    expect(measureJupiterSystem(buildJovianRing(170)!)!.details[0].value).toBe('170° (해를 마주 봄)');
    for (const lesson of JOVIAN_LESSONS) { expect(JOVIAN_SCENARIO[lesson]).toMatch(/^jovian-[a-z]+-v1$/); expect(JOVIAN_FEATURE[lesson]).toMatch(/^jovian_/); expect(JOVIAN_SOURCE_IDS[lesson].length).toBeGreaterThan(2); }
  });
  it('기록 이름과 표시 규칙', () => {
    expect(jovianRecordName(buildJovianResonance('locked')!)).toBe('만나는 자리 · 정확한 박자');
    expect(jovianRecordName(buildJovianLight(0)!)).toBe('이오가 나오는 순간 · 충');
    expect(jovianRecordName(buildJovianLight(90)!)).toBe('이오가 나오는 순간 · 충에서 90일 뒤');
    expect(jovianRecordName(buildJovianWinds('midlat')!)).toBe('목성의 하루 · 중위도의 표시');
    expect(jovianRecordName(buildJovianShape(9.925)!)).toBe('두 지름 · 하루 9.9시간');
    expect(jovianRecordName(buildJovianShape(20)!)).toBe('두 지름 · 하루 20시간');
    expect(jovianRecordName(buildJovianRing(170)!)).toBe('고리의 밝기 · 보는 각 170°');
    expect([0, 7.6, 59, 998].map(formatDuration)).toEqual(['0초', '8초', '59초', '16분 38초']);
    expect(formatKm(142984.4)).toBe('142,984 km');
    expect([130.91, 2.672, 1, 0.323, 0.0148, 0.0006, 0.00007].map(formatBrightness)).toEqual(['131', '2.7', '1.0', '0.3', '0.01', '0.001', '0.001 미만']);
  });
  it('화면의 시계는 다음 멈춤에서 선다', () => {
    expect(advanceClock(0, 1, 1, [1.769, 5.3])).toEqual({ value: 1, done: false });
    expect(advanceClock(1, 1, 1, [1.769, 5.3])).toEqual({ value: 1.769, done: true });
    expect(advanceClock(1.769, 0.5, 1, [1.769, 5.3])).toEqual({ value: 2.269, done: false });
    expect(advanceClock(5.3, 1, 1, [1.769, 5.3])).toEqual({ value: 5.3, done: true });
    expect(advanceClock(0, -1, 1, [3])).toEqual({ value: 0, done: false });
    // 이오가 나오는 순간 재기: 다섯 달 뒤에는 예보 2초 전부터 9.3초, 목성의 하루: 한 바퀴에 약 20초
    expect(JOVIAN_CLOCK.eclipseLeadSeconds + buildJovianLight(150)!.delaySeconds / JOVIAN_CLOCK.eclipseSecondsPerSecond).toBeCloseTo(9.29, 2);
    expect(35430.003 / JOVIAN_CLOCK.windsSecondsPerSecond).toBeCloseTo(19.68, 2);
    expect(310.629 / JOVIAN_CLOCK.windsSlowSecondsPerSecond).toBeCloseTo(5.18, 2);
    expect(buildJovianLight(150)!.lightSeconds / JOVIAN_CLOCK.lightSecondsPerSecond).toBeCloseTo(9.91, 2);
  });
});

describe('목성계 화면의 문구', () => {
  it('미션 다섯 개: 정답은 가운데 보기이고 오답마다 안내가 있다', () => {
    expect(JOVIAN_MISSION_COPY.map(m => m.id)).toEqual(Object.keys(JOVIAN_MISSION_VIEW));
    for (const mission of JOVIAN_MISSION_COPY) {
      expect(mission.answer).toBe(1); expect(mission.options).toHaveLength(3);
      expect(JOVIAN_JOURNAL.review[mission.id][0]).toBeTruthy(); expect(JOVIAN_JOURNAL.review[mission.id][2]).toBeTruthy();
      expect(JOVIAN_JOURNAL.explain[mission.id]).toBeTruthy();
    }
    expect(new Set(JOVIAN_MISSION_COPY.map(m => m.title)).size).toBe(5);
  });
  it('화면 틀의 이름이 보기의 수와 맞고, 사례 카드와 자료 카드가 이어진다', () => {
    expect(JOVIAN_TEXT.frame.titles).toHaveLength(JOVIAN_ALL_VIEWS.length + 1); expect(JOVIAN_TEXT.frame.tabs).toHaveLength(JOVIAN_ALL_VIEWS.length);
    expect(JOVIAN_ALL_VIEWS.map(view => JOVIAN_LESSON_LABELS[view])).toEqual(JOVIAN_TEXT.frame.titles.slice(0, 5));
    expect(JOVIAN_SOURCE_ROWS).toHaveLength(21); expect(new Set(JOVIAN_SOURCE_ROWS.map(row => row[0])).size).toBe(21);
    for (const row of JOVIAN_SOURCE_ROWS) {
      expect(row[3]).toMatch(/^https:\/\//); expect(['physical_calculation', 'public_observation']).toContain(row[5]);
      expect(SOURCES[row[0]], row[0]).toMatchObject({ id: row[0], title: row[1], url: row[3], kind: row[5] });
    }
    for (const lesson of JOVIAN_LESSONS) for (const id of JOVIAN_SOURCE_IDS[lesson]) expect(SOURCES[id]?.id, id).toBe(id);
    for (const card of JOVIAN_CASE_CARDS) {
      expect(JOVIAN_ALL_VIEWS as readonly string[]).toContain(card.view); expect(card.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(SOURCES[card.sourceId]?.url, card.sourceId).toMatch(/^https:\/\//); expect(card.lines.length).toBeGreaterThan(0);
    }
    expect(JOVIAN_CASE_CARDS.map(card => card.view)).toEqual(['resonance', 'resonance', 'light', 'light', 'winds', 'winds', 'ring', 'ring', 'ring']);
    expect(new Set(JOVIAN_CASE_CARDS.map(card => card.id)).size).toBe(9);
    expect(JOVIAN_TEXT.frame.journalButton(2, 5)).toBe('일지 · 미션 2/5');
    expect(JOVIAN_TEXT.light.late('14분 35초')).toBe('예보보다 14분 35초 늦게 보였어요.');
    expect(JOVIAN_TEXT.winds.jumpRead(10, 32)).toBe('중위도의 표시가 10바퀴 돈 뒤 · 적도의 표시가 32° 앞서 있어요');
    expect(JOVIAN_TEXT.resonance.aria('12.4', 143, 180, 271, 4)).toBe('12.4일째. 이오 143°, 유로파 180°, 가니메데 271°. 이오와 유로파의 만남 4번.');
    expect(JOVIAN_TEXT.winds.aria('1시간', JOVIAN_TEXT.winds.ariaAt(37), JOVIAN_TEXT.winds.ariaBehind)).toBe('목성의 원반. 1시간째. 적도의 표시는 가운데에서 오른쪽으로 37°에 있어요, 중위도의 표시는 뒤쪽에 있어요.');
  });
});
