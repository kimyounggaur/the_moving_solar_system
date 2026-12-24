// The journal hands off only after its existing close callback runs. This avoids
// moving the native scene while a survey or a native photographic dialog owns it.
export const DASHBOARD_NAVIGATION_EVENT = 'solar:dashboard-navigate';

export type DashboardNavigationRequest = {
  bodyId: string;
  activityId?: string;
};

export function navigateFromDashboard(bodyId: string, close: () => void, activityId?: string): void {
  close();
  // In native photographic journals, close removes the dialog and releases its
  // flight pause. In the survey, leave unmounts the host and resumes the scene.
  requestAnimationFrame(() => document.dispatchEvent(new CustomEvent<DashboardNavigationRequest>(
    DASHBOARD_NAVIGATION_EVENT, { detail: { bodyId, activityId } },
  )));
}
