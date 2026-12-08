import type { AsteroidBeltMeasurement } from './asteroidBelt';
import type { BeltMissionId } from './types';

export const BELT_LESSON_VIEWS = ['map', 'gaps', 'worlds', 'trojans', 'deflect'] as const;
export type BeltLessonView = typeof BELT_LESSON_VIEWS[number];
export type BeltView = BeltLessonView | 'journal';
export const BELT_MISSION_VIEW: Record<BeltMissionId, BeltLessonView> = {
  'belt-crossing': 'map', 'kirkwood-gap': 'gaps', 'vesta-meteorite': 'worlds',
  'jupiter-trojans': 'trojans', 'dimorphos-deflection': 'deflect',
};
export function beltViewOf(activityId?: string | null, views: readonly BeltLessonView[] = BELT_LESSON_VIEWS): BeltView | null {
  if (!activityId?.startsWith('belt-')) return null;
  const view = activityId.slice(5);
  if (view === 'journal') return view;
  return views.find(candidate => candidate === view) ?? 'map';
}
export function availableBeltMissions(views: readonly BeltLessonView[] = BELT_LESSON_VIEWS): BeltMissionId[] {
  return (Object.keys(BELT_MISSION_VIEW) as BeltMissionId[]).filter(id => views.includes(BELT_MISSION_VIEW[id]));
}
export type BeltLessonProps = {
  reduced: boolean;
  suspended: boolean;
  busy: boolean;
  onRecord: (data: AsteroidBeltMeasurement) => Promise<boolean>;
  go: (view: BeltView) => void;
  onOpenArchive?: (bodyId: 'vesta') => void;
};
