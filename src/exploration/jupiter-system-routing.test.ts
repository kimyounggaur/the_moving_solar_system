import { expect, it } from 'vitest';
import {
  JOVIAN_ALL_VIEWS, JOVIAN_FLIGHT_STAGE, JOVIAN_LESSON_LABELS, JOVIAN_LESSON_VIEWS, JOVIAN_MISSION_VIEW, availableJovianMissions, jovianViewOf, showsFlightNote,
} from './jupiter-system-routing';

// 이 시험은 만들어 둔 보기의 수(JOVIAN_LESSON_VIEWS)와 상관없이 통과한다. 단계마다 고치지 않는다.
it('목성계 보기와 등록된 미션만 선택한다', () => {
  expect(JOVIAN_ALL_VIEWS.filter(view => JOVIAN_LESSON_VIEWS.includes(view))).toEqual([...JOVIAN_LESSON_VIEWS]);   // 차례가 같고 겹치지 않는다
  expect(JOVIAN_LESSON_VIEWS[0]).toBe('resonance');
  for (const view of [...JOVIAN_LESSON_VIEWS, 'journal']) expect(jovianViewOf('jovian-' + view)).toBe(view);
  for (const view of JOVIAN_ALL_VIEWS) expect(jovianViewOf('jovian-' + view, JOVIAN_ALL_VIEWS)).toBe(view);
  expect(jovianViewOf('jovian-unknown')).toBe('resonance');
  expect(jovianViewOf('jovian-ring', ['resonance', 'light'])).toBe('resonance');
  expect(jovianViewOf('belt-map')).toBeNull(); expect(jovianViewOf()).toBeNull(); expect(jovianViewOf(null)).toBeNull();
  expect(availableJovianMissions(['resonance'])).toEqual(['laplace-resonance']);
  expect(availableJovianMissions(JOVIAN_ALL_VIEWS)).toEqual(['laplace-resonance', 'light-travel-time', 'jupiter-cloud-day', 'jupiter-oblate', 'jupiter-ring-glow']);
  expect(availableJovianMissions()).toHaveLength(JOVIAN_LESSON_VIEWS.length);
  expect(Object.values(JOVIAN_MISSION_VIEW)).toEqual([...JOVIAN_ALL_VIEWS]);
  expect(Object.keys(JOVIAN_LESSON_LABELS)).toEqual([...JOVIAN_ALL_VIEWS]);
});

it('"일반 비행에서는" 카드는 비행 장면이 바뀐 단계부터 보인다', () => {
  expect(JOVIAN_ALL_VIEWS.filter(view => showsFlightNote(view, 0))).toEqual([]);
  expect(JOVIAN_ALL_VIEWS.filter(view => showsFlightNote(view, 2))).toEqual(['resonance', 'shape']);
  expect(JOVIAN_ALL_VIEWS.filter(view => showsFlightNote(view, 7))).toEqual([...JOVIAN_ALL_VIEWS]);
  expect([0, 2, 7]).toContain(JOVIAN_FLIGHT_STAGE);
});
