import { MathUtils, Vector3 } from 'three';

export const NEPTUNE_RING_PRESETS = Object.freeze(['neptune-rings', 'neptune-adams']);
const OUTER_RADIUS = 2.64;
const ARC_START = -4.5;
const ARC_END = 35;

function viewDirection(azimuth, elevation) {
  const az = MathUtils.degToRad(azimuth);
  const el = MathUtils.degToRad(elevation);
  return new Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
}

function normalizeSafeRect(rect, width, height) {
  const bounds = rect ?? { left: 12, top: 12, right: width - 12, bottom: height - 12 };
  const left = MathUtils.clamp(bounds.left, 0, width - 1);
  const top = MathUtils.clamp(bounds.top, 0, height - 1);
  return {
    left, top,
    right: MathUtils.clamp(bounds.right, left + 1, width),
    bottom: MathUtils.clamp(bounds.bottom, top + 1, height),
  };
}

/** Keep the target at the center of the unobstructed CSS-pixel rectangle. */
export function applyNeptuneViewOffset(camera, safeRect, viewportWidth, viewportHeight) {
  const rect = normalizeSafeRect(safeRect, viewportWidth, viewportHeight);
  const centerX = (rect.left + rect.right) / 2;
  const centerY = (rect.top + rect.bottom) / 2;
  camera.setViewOffset(viewportWidth, viewportHeight,
    viewportWidth / 2 - centerX, viewportHeight / 2 - centerY,
    viewportWidth, viewportHeight);
  return rect;
}

function arcSamples(radius) {
  const samples = [];
  const segments = Math.ceil((ARC_END - ARC_START) / 5);
  for (let index = 0; index <= segments; index++) {
    const angle = MathUtils.degToRad(ARC_START + (ARC_END - ARC_START) * index / segments);
    for (const ringRadius of [2.51, 2.57]) {
      samples.push(new Vector3(Math.cos(angle) * radius * ringRadius, 0, Math.sin(angle) * radius * ringRadius));
    }
  }
  return samples;
}

/** Samples exposed for the same bounds checks used by browser acceptance. */
export function neptuneViewSamples(radius, preset) {
  if (preset === 'neptune-adams') return arcSamples(radius);
  const samples = [];
  for (let index = 0; index < 96; index++) {
    const angle = index * Math.PI * 2 / 96;
    samples.push(new Vector3(Math.cos(angle) * radius * OUTER_RADIUS, 0, Math.sin(angle) * radius * OUTER_RADIUS));
  }
  return samples;
}

function fitsSamples(camera, points, rect, width, height) {
  const padding = Math.min(12, (rect.right - rect.left) / 4, (rect.bottom - rect.top) / 4);
  for (const point of points) {
    const projected = point.clone().project(camera);
    const x = (projected.x + 1) * width / 2;
    const y = (1 - projected.y) * height / 2;
    if (projected.z <= -1 || projected.z >= 1 ||
        x < rect.left + padding || x > rect.right - padding ||
        y < rect.top + padding || y > rect.bottom - padding) return false;
  }
  return true;
}

/**
 * Calculate a ring-relative pose without moving the live camera. The caller can
 * feed the returned world vectors to its existing camera transition. On layout
 * changes, localOffset retains the observer's orbit direction and zoom distance.
 */
export function fitNeptuneView({ camera, frame, radius, preset = 'neptune-rings',
  safeRect, viewportWidth, viewportHeight, localOffset, preserveDistance = false }) {
  if (!NEPTUNE_RING_PRESETS.includes(preset)) throw new Error('Unknown Neptune ring view');
  if (!(radius > 0) || !(viewportWidth > 0) || !(viewportHeight > 0)) throw new Error('Invalid Neptune view dimensions');
  frame.updateWorldMatrix(true, false);
  const rect = applyNeptuneViewOffset(camera, safeRect, viewportWidth, viewportHeight);
  const arc = preset === 'neptune-adams';
  const localTarget = arc
    ? new Vector3(Math.cos(MathUtils.degToRad(16.5)), 0, Math.sin(MathUtils.degToRad(16.5))).multiplyScalar(2.18 * radius)
    : new Vector3();
  const direction = localOffset?.lengthSq() > 1e-12
    ? localOffset.clone().normalize() : viewDirection(arc ? 16.5 : 16, arc ? 55 : 42);
  // This bound keeps every direction of an OrbitControls orbit outside the body.
  const minDistance = localTarget.length() + radius + 2 * camera.near;
  const tangent = Math.tan(MathUtils.degToRad(camera.getEffectiveFOV() / 2));
  const screenAngle = Math.atan(tangent * Math.min((rect.bottom - rect.top) / viewportHeight,
    camera.aspect * (rect.right - rect.left) / viewportWidth));
  const initialDistance = arc ? 3 * radius : 1.10 * OUTER_RADIUS * radius / Math.sin(screenAngle);
  const retainedDistance = preserveDistance && localOffset?.lengthSq() > 1e-12
    ? localOffset.length() : initialDistance;
  let distance = Math.max(minDistance, retainedDistance);
  const worldTarget = frame.localToWorld(localTarget.clone());
  const worldSamples = neptuneViewSamples(radius, preset).map(point => frame.localToWorld(point));
  const probe = camera.clone();
  let worldPosition;
  let fitted = false;
  for (let attempt = 0; attempt < 64; attempt++) {
    worldPosition = frame.localToWorld(localTarget.clone().addScaledVector(direction, distance));
    probe.position.copy(worldPosition);
    probe.lookAt(worldTarget);
    probe.updateMatrixWorld(true);
    if (fitsSamples(probe, worldSamples, rect, viewportWidth, viewportHeight)) { fitted = true; break; }
    distance *= 1.12;
  }
  if (!fitted) throw new Error('Neptune ring view does not fit the available screen');
  return {
    localTarget, localOffset: direction.multiplyScalar(distance), worldTarget, worldPosition,
    minDistance, distance, safeRect: rect,
  };
}
