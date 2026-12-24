import { describe, expect, it } from 'vitest';
import { SURFACE_CARDS } from '../surface/cards';
import { BODIES } from './catalog';
import { recommendedActivity, otherLessons } from './activity-routing';
import { DASHBOARD_TASKS } from './dashboard-progress';
import { dashboardSurfaceDestination, dashboardObservationActivity, resolveDashboardRoute } from './dashboard-route';

describe('dashboard destination and activity handoff', () => {
  it('routes all 19 worlds to their existing native observation and surface entries', () => {
    expect(SURFACE_CARDS).toHaveLength(19);
    for(const {bodyId} of SURFACE_CARDS) {
      expect(resolveDashboardRoute(bodyId)).toEqual({ kind: 'body', intent: 'observe', bodyId });
      expect(resolveDashboardRoute(bodyId, 'surface-' + bodyId)).toEqual({
        kind: 'activity', bodyId, activityId: 'surface-' + bodyId,
      });
      expect(dashboardSurfaceDestination('surface-' + bodyId)).toBe(bodyId);
    }
    expect(dashboardSurfaceDestination('surface-mars-lab')).toBe('mars-lab');
    expect(dashboardSurfaceDestination('surface-list')).toBe('list');
    expect(dashboardSurfaceDestination('surface-sun')).toBeNull();
    expect(resolveDashboardRoute('moon','surface-mars')).toEqual({kind:'body',bodyId:'moon',intent:'observe'});
  });

  it('routes places without surface entries and special lesson groups', () => {
    for(const bodyId of ['sun','comet','arrokoth']) {
      expect(resolveDashboardRoute(bodyId)).toEqual({kind:'body',bodyId,intent:'observe'});
    }
    expect(resolveDashboardRoute('asteroid-belt')).toEqual({kind:'activity',bodyId:'mars',activityId:'belt-map'});
    expect(resolveDashboardRoute('asteroid-belt','belt-gaps')).toEqual({kind:'activity',bodyId:'mars',activityId:'belt-gaps'});
    expect(resolveDashboardRoute('jupiter-system','jovian-light')).toEqual({kind:'activity',bodyId:'jupiter',activityId:'jovian-light'});
    expect(resolveDashboardRoute('arrokoth','kuiper-side')).toEqual({kind:'activity',bodyId:'arrokoth',activityId:'kuiper-side'});
  });

  it('preserves existing recommended and other lesson IDs for the survey entry', () => {
    for(const body of BODIES) {
      for(const activity of [recommendedActivity(body.id), ...otherLessons(body.id)]) {
        if (activity) {
          expect(dashboardObservationActivity(body.id,activity.id)).toEqual(activity);
          expect(resolveDashboardRoute(body.id,activity.id)).toEqual({kind:'activity',bodyId:body.id,activityId:activity.id});
        }
      }
    }
  });

  it('resolves a precise instrument and feature only if the current catalog supports them', () => {
    const activityId='dashboard-observe:thermal:night';
    expect(dashboardObservationActivity('mercury',activityId)).toMatchObject({bodyId:'mercury',instrument:'thermal',featureId:'night'});
    expect(resolveDashboardRoute('mercury',activityId)).toEqual({kind:'activity',bodyId:'mercury',activityId});
    expect(dashboardObservationActivity('mercury','dashboard-observe:radar:day')).toBeNull();
    expect(dashboardObservationActivity('mercury','dashboard-observe:thermal:missing')).toBeNull();
    expect(dashboardObservationActivity('earth','dashboard-observe:optical:mag_equator')).toBeNull();
    expect(resolveDashboardRoute('mercury','dashboard-observe:thermal:missing')).toEqual({kind:'body',bodyId:'mercury',intent:'observe'});
  });

  it('uses manual flight for actual landing, comet escort or dedicated native optical controls', () => {
    for(const [bodyId, activityId] of [['moon','moon-landing'],['phobos','phobos-optical'],['deimos','deimos-optical'],['comet','comet-escort']]) {
      expect(resolveDashboardRoute(bodyId,activityId)).toEqual({kind:'body',bodyId,intent:'navigate'});
    }
    expect(resolveDashboardRoute('moon','comet-escort')).toEqual({kind:'body',bodyId:'moon',intent:'observe'});
  });

  it('all suggested acquisition tasks have existing reachable routes', () => {
    for(const task of DASHBOARD_TASKS.filter(task => !task.missionId)) {
      const route = resolveDashboardRoute(task.bodyId, task.activityId);
      expect(route, task.id).not.toBeNull();
      if (task.activityId && route?.kind==='body') {
        // Only real landing / precision photography should request navigation
        // rather than switch the user straight into an actual activity.
        expect(['moon-landing','phobos-optical','deimos-optical'], task.id).toContain(task.activityId);
        expect(route.intent, task.id).toBe('navigate');
      }
    }
  });

  it('uses the existing actual-date lesson views and ignores unknown destinations', () => {
    expect(resolveDashboardRoute('earth','solar-time:seasonal-constellations')).toEqual({kind:'sky',view:'seasonal-constellations'});
    expect(resolveDashboardRoute('moon','solar-time:eclipse-comparison')).toEqual({kind:'sky',view:'eclipse'});
    expect(resolveDashboardRoute('jupiter','solar-time:galilean-positions')).toEqual({kind:'sky',view:'jupiter-moons'});
    expect(resolveDashboardRoute('earth','solar-time:galilean-positions')).toEqual({kind:'body',bodyId:'earth',intent:'observe'});
    expect(resolveDashboardRoute('toString')).toBeNull();
    expect(resolveDashboardRoute('unknown')).toBeNull();
  });
});

describe('dashboard host handoff', () => {
  it('releases the current host first and sends exactly one request on the following frame', async () => {
    const { vi } = await import('vitest');
    const { DASHBOARD_NAVIGATION_EVENT, navigateFromDashboard } = await import('./dashboard-navigation');
    let frame:FrameRequestCallback | undefined;
    const calls:string[] = [];
    vi.stubGlobal('requestAnimationFrame', (callback:FrameRequestCallback) => {
      frame = callback;
      return 1;
    });
    vi.stubGlobal('document', {
      dispatchEvent(event:CustomEvent) {
        calls.push('navigate');
        expect(event.type).toBe(DASHBOARD_NAVIGATION_EVENT);
        expect(event.detail).toEqual({bodyId:'mars',activityId:'surface-mars'});
      },
    });
    try {
      navigateFromDashboard('mars',()=>calls.push('close'),'surface-mars');
      expect(calls).toEqual(['close']);
      expect(frame).toBeTypeOf('function');
      frame?.(0);
      expect(calls).toEqual(['close','navigate']);
    } finally { vi.unstubAllGlobals(); }
  });
});
