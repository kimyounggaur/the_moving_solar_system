import { Vector3 } from 'three';
import { auToU } from './kuiper-data.js';
import { isFlightWaypointSafe } from './flight.js';

export { KUIPER_ENTRY_ID } from './kuiper-warp.js';
export const KUIPER_ENTRY_AU = 35;
export const KUIPER_ENTRY_RADIUS = auToU(KUIPER_ENTRY_AU);
export const ENTRY_ENTER_U = auToU(35.05) - KUIPER_ENTRY_RADIUS;
export const ENTRY_EXIT_U = auToU(35.10) - KUIPER_ENTRY_RADIUS;
const CANDIDATE_ANGLES = [0, 2, -2, 5, -5, 10, -10];
const UP = new Vector3(0, 1, 0);
const NO_SPACE = '지금은 도착 공간을 확보할 수 없어요.';

function vector(point) {
  if (Array.isArray(point) && point.length !== 3) return null;
  const v = Array.isArray(point) ? { x: point[0], y: point[1], z: point[2] } : point;
  return Number.isFinite(v?.x) && Number.isFinite(v?.y) && Number.isFinite(v?.z)
    ? new Vector3(v.x, v.y, v.z) : null;
}

export function isKuiperEntrySafe({ position, bodies }) {
  return isFlightWaypointSafe(vector(position), bodies);
}

export function resolveKuiperEntry({ sun, target, bodies }) {
  const center = vector(sun), arrokoth = vector(target);
  if (!center || !arrokoth) return { ready: false, reason: NO_SPACE };
  const direction = arrokoth.clone().sub(center);
  const length = direction.length();
  if (!(length > 0) || !Number.isFinite(length)) return { ready: false, reason: NO_SPACE };
  direction.divideScalar(length);
  for (const [candidateIndex, degrees] of CANDIDATE_ANGLES.entries()) {
    const position = direction.clone().applyAxisAngle(UP, degrees * Math.PI / 180)
      .multiplyScalar(KUIPER_ENTRY_RADIUS).add(center);
    if (!isKuiperEntrySafe({ position, bodies })) continue;
    const forward = arrokoth.clone().sub(position);
    if (forward.lengthSq() <= 0) continue;
    forward.normalize();
    return { ready: true, position, forward, candidateIndex };
  }
  return { ready: false, reason: NO_SPACE };
}

export function isAtKuiperEntry(position, entryPosition, previouslyAtEntry = false) {
  const ship = vector(position), entry = vector(entryPosition);
  if (!ship || !entry) return false;
  const limit = previouslyAtEntry ? ENTRY_EXIT_U : ENTRY_ENTER_U;
  return ship.distanceTo(entry) <= limit;
}
