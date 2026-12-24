// Shared depiction of the educational lesson in the 3D and flat renderers.
// All distances belong to this fictional model. This module contains no force model.
export const ESCORT_LASER_DISTANCE_KM = 10;
export const ESCORT_APPROACH_SECONDS = 2;
const clamp = value => Math.max(0, Math.min(1, value));
export const isEscortPush = action => action === 'front' || action === 'back';

function approachPortion(duration = 8) {
  // Shortened animations must still finish approaching before showing the beam.
  return Math.min(.4, ESCORT_APPROACH_SECONDS / Math.max(.01, duration));
}

export function escortApproachFraction({ action, running = false, progress = 0, duration, reduced = false } = {}) {
  if (!isEscortPush(action)) return 1;
  if (!running) return 0;
  if (reduced) return 1;
  return clamp(progress / approachPortion(duration));
}

export function escortPushProgress({ action, progress = 0, duration, reduced = false } = {}) {
  if (!isEscortPush(action) || reduced) return clamp(progress);
  const portion = approachPortion(duration);
  return clamp((progress - portion) / (1 - portion));
}

export function escortSceneLayout(view, activity) {
  const { action = 'watch', diameterM = 500, phase = 'brief', progress = 0, running = false } = view;
  const radiusKm = diameterM / 2000;
  const dust = 3 * (1 + 3 * clamp(activity));
  const push = isEscortPush(action);
  const approach = push ? escortApproachFraction(view) : 1;
  const eased = approach * approach * (3 - 2 * approach);
  const laserRange = ESCORT_LASER_DISTANCE_KM / radiusKm;
  const waitingRange = dust + 1;
  let distance = action === 'weigh' ? 3 : waitingRange;
  if (push) distance += (laserRange - distance) * eased;
  if (phase === 'burst') distance += Math.max(0, 22 - distance) * clamp(progress * 4);
  const fitDistance = Math.max(distance, push ? laserRange : 0, phase === 'burst' ? 22 : 0);
  const laserReady = push && running && approach >= 1;
  return { dust, distance, dustKm: dust * radiusKm, distanceKm: distance * radiusKm,
    laserRange, fitDistance, waitingRange, approach, eased, laserReady,
    approaching: push && running && !laserReady, push };
}
