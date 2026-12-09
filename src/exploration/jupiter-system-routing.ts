import type { JupiterSystemMeasurement } from './jupiterSystem';
import type { JovianMissionId } from './types';

/** 다섯 보기의 이름과 차례. 문구와 미션의 표가 이 차례를 따른다. */
export const JOVIAN_ALL_VIEWS = ['resonance', 'light', 'winds', 'shape', 'ring'] as const;
export type JovianLessonView = typeof JOVIAN_ALL_VIEWS[number];
export type JovianView = JovianLessonView | 'journal';
/** 만들어 둔 보기. 1단계에는 ['resonance']만 두고, 보기를 만들 때마다 JOVIAN_ALL_VIEWS의 차례에 맞춰 더한다. */
export const JOVIAN_LESSON_VIEWS: readonly JovianLessonView[] = JOVIAN_ALL_VIEWS;
export const JOVIAN_ACTIVITY_PREFIX = 'jovian-';
/** 일반 비행의 목성 정보 패널이 쓰는 수업 이름. 화면의 제목(JOVIAN_TEXT.frame.titles)과 같다. */
export const JOVIAN_LESSON_LABELS: Record<JovianLessonView, string> = {
  resonance: '세 위성의 박자', light: '빛이 오는 시간', winds: '목성의 하루 재기', shape: '납작한 목성', ring: '숨은 고리 찾기',
};
export const JOVIAN_MISSION_VIEW: Record<JovianMissionId, JovianLessonView> = {
  'laplace-resonance': 'resonance', 'light-travel-time': 'light', 'jupiter-cloud-day': 'winds',
  'jupiter-oblate': 'shape', 'jupiter-ring-glow': 'ring',
};
/** 'jovian-winds' 같은 활동 이름에서 보기를 고른다. 아직 만들지 않은 보기면 첫 보기로 간다. */
export function jovianViewOf(activityId?: string | null, views: readonly JovianLessonView[] = JOVIAN_LESSON_VIEWS): JovianView | null {
  if (!activityId?.startsWith(JOVIAN_ACTIVITY_PREFIX)) return null;
  const view = activityId.slice(JOVIAN_ACTIVITY_PREFIX.length);
  if (view === 'journal') return view;
  return views.find(candidate => candidate === view) ?? views[0] ?? 'resonance';
}
/** 만들어 둔 보기의 미션만 일지에 올린다. */
export function availableJovianMissions(views: readonly JovianLessonView[] = JOVIAN_LESSON_VIEWS): JovianMissionId[] {
  return (Object.keys(JOVIAN_MISSION_VIEW) as JovianMissionId[]).filter(id => views.includes(JOVIAN_MISSION_VIEW[id]));
}
/** 일반 비행이 어디까지 바뀌었는지(설계의 단계). 1단계에는 0, 2단계 뒤 2, 7단계 뒤 7로 둔다. */
export const JOVIAN_FLIGHT_STAGE: number = 7;
const FLIGHT_NOTE_STAGE: Record<JovianLessonView, number> = { resonance: 2, light: 7, winds: 7, shape: 2, ring: 7 };
/** 보기의 "일반 비행에서는" 카드를 보일지. 카드의 글이 비행 장면에서 사실이 된 뒤에만 보인다. */
export function showsFlightNote(view: JovianLessonView, stage: number = JOVIAN_FLIGHT_STAGE): boolean {
  return stage >= FLIGHT_NOTE_STAGE[view];
}
export type JovianLessonProps = {
  reduced: boolean;
  suspended: boolean;
  busy: boolean;
  onRecord: (data: JupiterSystemMeasurement) => Promise<boolean>;
  go: (view: JovianView) => void;
};
