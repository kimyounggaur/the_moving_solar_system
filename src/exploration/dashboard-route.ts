import { recommendedActivity, otherLessons, type ObservationActivity } from './activity-routing';
import { BELT_LESSON_VIEWS } from './asteroid-belt-routing';
import { JOVIAN_LESSON_VIEWS } from './jupiter-system-routing';
import { BODY_BY_ID, getFeature, INSTRUMENTS } from './catalog';
import { supportsSite } from './instruments';
import type { InstrumentId } from './types';
import { getSurfaceCard } from '../surface/cards';

type SkyView = 'seasonal-constellations' | 'eclipse' | 'jupiter-moons';
export type DashboardRoute =
  | { kind: 'body'; bodyId: string; intent: 'observe' | 'navigate' }
  | { kind: 'activity'; bodyId: string; activityId: string }
  | { kind: 'sky'; view: SkyView };

const skyRoutes: Record<string, { bodyId: string; view: SkyView }> = {
  'solar-time:seasonal-constellations': { bodyId: 'earth', view: 'seasonal-constellations' },
  'solar-time:eclipse-comparison': { bodyId: 'moon', view: 'eclipse' },
  'solar-time:galilean-positions': { bodyId: 'jupiter', view: 'jupiter-moons' },
};

const beltRoutes = new Set(BELT_LESSON_VIEWS.map(view => 'belt-' + view));
const jovianRoutes = new Set(JOVIAN_LESSON_VIEWS.map(view => 'jovian-' + view));
const kuiperRoutes = new Set(['kuiper-map', 'kuiper-end', 'kuiper-side']);
const offSurface = new Set(['sun', 'comet', 'arrokoth']);

export function dashboardSurfaceDestination(activityId?: string): string | null {
  if (activityId === 'surface-list') return 'list';
  if (activityId === 'surface-mars-lab') return 'mars-lab';
  if (!activityId?.startsWith('surface-')) return null;
  const id = activityId.slice('surface-'.length);
  return getSurfaceCard(id) ? id : null;
}

/** A recommendation may name an exact instrument and site. Resolve the ID against
 * the live observation catalog rather than create another acquisition algorithm. */
export function dashboardObservationActivity(bodyId: string, activityId?: string): ObservationActivity | null {
  if (!activityId) return null;
  const lesson = otherLessons(bodyId).find(item => item.id === activityId);
  if (lesson) return lesson;
  const recommended = recommendedActivity(bodyId);
  if (recommended?.id === activityId && BODY_BY_ID[bodyId]) return recommended;
  const parts = /^dashboard-observe:([a-z]+):([a-z0-9_-]+)$/.exec(activityId);
  if (!parts) return null;
  const instrument = parts[1] as InstrumentId;
  const body = Object.hasOwn(BODY_BY_ID, bodyId) ? BODY_BY_ID[bodyId] : null;
  if (!body) return null;
  const feature = getFeature(bodyId, parts[2]);
  if (!feature || !body.instruments.includes(instrument) || !supportsSite(instrument, bodyId, feature)) return null;
  const name = INSTRUMENTS.find(item => item.id === instrument)?.name;
  return { id: activityId, bodyId, instrument, featureId: feature.id, label: feature.name + ' · ' + (name ?? instrument) };
}

/** Unknown tasks fall back to the named body, never a different site's records. */
export function resolveDashboardRoute(bodyId: string, activityId?: string): DashboardRoute | null {
  if (bodyId === 'asteroid-belt') {
    return { kind: 'activity', bodyId: 'mars', activityId: activityId && beltRoutes.has(activityId) ? activityId : 'belt-map' };
  }
  if (bodyId === 'jupiter-system' || bodyId === 'jovian-system') {
    return { kind: 'activity', bodyId: 'jupiter', activityId: activityId && jovianRoutes.has(activityId) ? activityId : 'jovian-resonance' };
  }
  if (!getSurfaceCard(bodyId) && !offSurface.has(bodyId)) return null;
  if (activityId) {
    const sky = Object.hasOwn(skyRoutes, activityId) ? skyRoutes[activityId] : undefined;
    if (sky?.bodyId === bodyId) return { kind: 'sky', view: sky.view };
    const destination = dashboardSurfaceDestination(activityId);
    if (destination && (destination === 'list' || destination === bodyId || (bodyId === 'mars' && destination === 'mars-lab'))) {
      return { kind: 'activity', bodyId, activityId };
    }
    if (kuiperRoutes.has(activityId) && (bodyId === 'arrokoth' || bodyId === 'neptune')) return { kind: 'activity', bodyId, activityId };
    if (bodyId === 'arrokoth' && activityId === 'arrokoth-recommended') return { kind: 'activity', bodyId, activityId: 'kuiper-end' };
    if (jovianRoutes.has(activityId) && bodyId === 'jupiter') return { kind: 'activity', bodyId, activityId };
    if (beltRoutes.has(activityId) && (bodyId === 'mars' || bodyId === 'jupiter')) return { kind: 'activity', bodyId, activityId };
    if ((bodyId === 'comet' && activityId === 'comet-escort') ||
        (bodyId === 'moon' && activityId === 'moon-landing') ||
        (bodyId === 'phobos' && activityId === 'phobos-optical') ||
        (bodyId === 'deimos' && activityId === 'deimos-optical')) {
      return { kind: 'body', bodyId, intent: 'navigate' };
    }
    if (dashboardObservationActivity(bodyId, activityId)) return { kind: 'activity', bodyId, activityId };
  }
  return { kind: 'body', bodyId, intent: 'observe' };
}
