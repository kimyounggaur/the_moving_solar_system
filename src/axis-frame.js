import * as THREE from 'three';

/** 몸체를 holder 안의 틀로 옮겨 자전축을 공간에 고정한다. 틀의 +y가 북극이다. */
export function createAxisFrame({ holder, body, tiltDeg, name = 'axis-frame' }) {
  if (!holder || !body || !Number.isFinite(tiltDeg)) throw new Error('holder, body, tiltDeg가 필요합니다.');
  const originalParent = body.parent, originalTiltX = body.rotation.x, originalTiltZ = body.rotation.z;
  const frame = new THREE.Group();
  frame.name = name;
  holder.add(frame);
  frame.add(body);
  body.rotation.set(0, body.rotation.y, 0);
  const worldTilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), THREE.MathUtils.degToRad(tiltDeg));
  const parentRotation = new THREE.Quaternion();
  let disposed = false;
  function updateTransform() {
    if (disposed) return;
    holder.updateWorldMatrix(true, false);
    holder.getWorldQuaternion(parentRotation);
    frame.quaternion.copy(parentRotation).invert().multiply(worldTilt);
    frame.updateWorldMatrix(false, true);
  }
  const axisWorld = (out = new THREE.Vector3()) => out.set(0, 1, 0).applyQuaternion(worldTilt);
  function dispose() {
    if (disposed) return;
    disposed = true;
    originalParent?.add(body);
    body.rotation.set(originalTiltX, body.rotation.y, originalTiltZ);
    frame.removeFromParent();
  }
  updateTransform();
  return { frame, updateTransform, axisWorld, dispose };
}
