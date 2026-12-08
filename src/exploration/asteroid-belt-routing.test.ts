import { expect, it } from 'vitest';
import { availableBeltMissions, BELT_LESSON_VIEWS, beltViewOf } from './asteroid-belt-routing';

it('소행성대 보기와 등록된 미션만 선택한다', () => {
  for (const view of [...BELT_LESSON_VIEWS, 'journal']) expect(beltViewOf('belt-' + view)).toBe(view);
  expect(beltViewOf('belt-unknown')).toBe('map');
  expect(beltViewOf('belt-trojans', ['map'])).toBe('map');
  expect(beltViewOf('kuiper-map')).toBeNull();
  expect(beltViewOf()).toBeNull();
  expect(availableBeltMissions(['map'])).toEqual(['belt-crossing']);
  expect(availableBeltMissions()).toHaveLength(5);
});
