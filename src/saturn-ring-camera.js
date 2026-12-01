import { MathUtils, Vector3 } from 'three';
import { applyNeptuneViewOffset } from './neptune-camera.js';

export const SATURN_RING_CAMERA_LIMITS = Object.freeze({
  minDistance: .075,
  maxDistance: .42,
  minHeight: .065,
});

const finiteVector = value => value && [value.x, value.y, value.z].every(Number.isFinite);

function checkedTarget(target, radius) {
  if (!(radius > 0) || !Number.isFinite(radius) || !finiteVector(target)) {
    throw new Error('A finite Saturn ring target and positive radius are required.');
  }
  const radial = Math.hypot(target.x, target.z);
  if (Math.abs(target.y) > 1e-9 || Math.abs(radial - 2.15 * radius) > 1e-8) {
    throw new Error('The Saturn close-up target must stay on the selected ring band.');
  }
  const bodySafety = radius + Math.max(.004, radius * .06) + .009;
  if (radial - SATURN_RING_CAMERA_LIMITS.maxDistance <= bodySafety) {
    throw new Error('The Saturn close-up orbit must remain outside the protected body.');
  }
}

/** Clamp the eye in the ring frame, keeping its whole allowed orbit above the slab. */
function safeLocalEye(eye, target) {
  const { minDistance, maxDistance, minHeight } = SATURN_RING_CAMERA_LIMITS;
  const offset = eye.clone().sub(target);
  if (!finiteVector(offset)) offset.set(.13, .085, .07);
  offset.y = MathUtils.clamp(offset.y, minHeight, maxDistance);
  const horizontal = Math.hypot(offset.x, offset.z);
  const maxHorizontal = Math.sqrt(Math.max(0, maxDistance * maxDistance - offset.y * offset.y));
  const minHorizontal = Math.sqrt(Math.max(0, minDistance * minDistance - offset.y * offset.y));
  const boundedHorizontal = MathUtils.clamp(horizontal, minHorizontal, maxHorizontal);
  if (horizontal > 1e-12) {
    const factor = boundedHorizontal / horizontal;
    offset.x *= factor;
    offset.z *= factor;
  } else if (boundedHorizontal > 0) {
    const radial = Math.hypot(target.x, target.z);
    offset.x = target.x / radial * boundedHorizontal;
    offset.z = target.z / radial * boundedHorizontal;
  }
  return target.clone().add(offset);
}

function safeEye(eye, target, radius) {
  if (!finiteVector(eye) || eye.y < SATURN_RING_CAMERA_LIMITS.minHeight - 1e-9) return false;
  const distance = eye.distanceTo(target);
  const bodySafety = radius + Math.max(.004, radius * .06) + .009;
  return distance <= SATURN_RING_CAMERA_LIMITS.maxDistance + 1e-9 &&
    Math.hypot(eye.x, eye.z) > bodySafety;
}

/**
 * Return a safe ring-relative entry pose. Layout updates supply the original
 * localTarget and localOffset, preserving the entry angle and current zoom.
 * The caller applies this entry immediately, avoiding a flight through the ring.
 */
export function createSaturnRingPose({ camera, frame, radius, safeRect,
  viewportWidth, viewportHeight, sunPosition = new Vector3(), localTarget, localOffset }) {
  if (!camera || !frame || !(viewportWidth > 0) || !(viewportHeight > 0)) {
    throw new Error('A camera, ring frame and viewport dimensions are required.');
  }
  frame.updateWorldMatrix(true, false);
  let target;
  if (localTarget) target = localTarget.clone();
  else {
    const sunlight = frame.worldToLocal(sunPosition.clone());
    const angle = Math.hypot(sunlight.x, sunlight.z) > 1e-9
      ? Math.atan2(sunlight.z, sunlight.x) + MathUtils.degToRad(35) : 0;
    target = new Vector3(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(2.15 * radius);
  }
  checkedTarget(target, radius);
  const radial = target.clone().normalize();
  const tangent = new Vector3(-radial.z, 0, radial.x);
  const initialOffset = radial.multiplyScalar(.13).addScaledVector(tangent, .07);
  initialOffset.y = .085;
  const eye = safeLocalEye(target.clone().add(finiteVector(localOffset) ? localOffset : initialOffset), target);
  const rect = applyNeptuneViewOffset(camera, safeRect, viewportWidth, viewportHeight);
  return {
    localTarget: target,
    localEye: eye,
    localOffset: eye.clone().sub(target),
    worldTarget: frame.localToWorld(target.clone()),
    worldPosition: frame.localToWorld(eye.clone()),
    ...SATURN_RING_CAMERA_LIMITS,
    safeRect: rect,
  };
}

/**
 * Correct an OrbitControls candidate after controls.update(). Both safe endpoint
 * eyes lie in a convex ball above the plane, so their connecting segment stays
 * outside the ring slab and Saturn. An unsafe previous eye requires immediate entry.
 */
export function constrainSaturnRingCamera({ camera, frame, radius, localTarget, previousLocalEye }) {
  checkedTarget(localTarget, radius);
  frame.updateWorldMatrix(true, false);
  const candidate = frame.worldToLocal(camera.position.clone());
  const eye = safeLocalEye(candidate, localTarget);
  const corrected = !finiteVector(candidate) || eye.distanceToSquared(candidate) > 1e-20;
  const worldPosition = frame.localToWorld(eye.clone());
  const worldTarget = frame.localToWorld(localTarget.clone());
  camera.position.copy(worldPosition);
  camera.lookAt(worldTarget);
  camera.updateMatrixWorld();
  return {
    localEye: eye,
    localOffset: eye.clone().sub(localTarget),
    worldPosition,
    worldTarget,
    corrected,
    travelSafe: !previousLocalEye || safeEye(previousLocalEye, localTarget, radius),
  };
}
