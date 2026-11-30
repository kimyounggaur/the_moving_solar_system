import * as THREE from 'three';
import { createShipModel } from './ship-model.js';

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const DEFAULT_FOV = 50;
const TRANSITION_MS = 240;
const EASE_OUT = (t) => 1 - (1 - t) ** 3;

export function createShipView({ scene, camera, controls, reduceMotion }) {
  const observation = new THREE.PerspectiveCamera(DEFAULT_FOV, camera.aspect, camera.near, camera.far);
  const ship = createShipModel();
  scene.add(ship);
  ship.visible = false;
  ship.position.copy(camera.position);

  const aim = controls.target.clone();
  const direction = new THREE.Vector3(0, 0, -1);
  const basis = new THREE.Matrix4();
  const shipUp = new THREE.Vector3();
  const lastCenter = new THREE.Vector3();
  const desiredPosition = new THREE.Vector3();
  const desiredRotation = new THREE.Quaternion();
  const offset = new THREE.Vector3();
  const relative = new THREE.Vector3();

  let mode = 4;
  let cockpitFov = DEFAULT_FOV;
  let flight = null;
  let transition = null;
  let hasCenter = false;
  let bodyRadius = 0;

  // A free-camera drag is deliberately absent here. Only an authored observation
  // (select, preset, overview, reset) sets a destination for the ship.
  function flyTo(position, target, duration, now = performance.now()) {
    lastCenter.copy(target);
    hasCenter = true;
    if (duration <= 0 || reduceMotion) {
      flight = null;
      ship.position.copy(position);
      aim.copy(target);
      return;
    }
    flight = {
      start: now, duration,
      from: ship.position.clone(), fromAim: aim.clone(),
      toAim: target.clone(), offset: position.clone().sub(target),
    };
  }

  function orientShip() {
    relative.subVectors(aim, ship.position);
    if (relative.lengthSq() > 1e-12) {
      direction.copy(relative).normalize();
      // Keep a valid horizon even when looking straight down at a pole.
      const up = Math.abs(direction.y) < 0.999
        ? WORLD_UP : shipUp.set(0, 1, 0).applyQuaternion(ship.quaternion);
      basis.lookAt(ship.position, aim, up);
      ship.quaternion.setFromRotationMatrix(basis);
    }
    shipUp.set(0, 1, 0).applyQuaternion(ship.quaternion);
    // Close-up views of the Moon use very small world units. Keep the craft and
    // both chase distances in the same local scale so it cannot dwarf the Moon.
    const clearance = hasCenter ? ship.position.distanceTo(lastCenter) - bodyRadius : Infinity;
    ship.scale.setScalar(THREE.MathUtils.clamp(clearance * 0.19, 0.012, 0.68));
  }

  function keepChaseOutsideBody() {
    if (!hasCenter || bodyRadius <= 0) return;
    const safeRadius = bodyRadius + observation.near * 3;
    relative.subVectors(ship.position, lastCenter);
    // Test the segment from ship to camera. A grazing chase arm gets shorter
    // before it crosses a planet or the outer radius of Saturn's rings.
    const span = offset.length();
    if (span > 0 && relative.lengthSq() > safeRadius * safeRadius) {
      offset.normalize();
      const along = -relative.dot(offset);
      const disc = safeRadius * safeRadius - (relative.lengthSq() - along * along);
      if (along > 0 && disc > 0) {
        const firstHit = along - Math.sqrt(disc);
        if (firstHit >= 0 && firstHit < span)
          desiredPosition.copy(ship.position).addScaledVector(offset, firstHit * 0.95);
      }
    }
  }

  function renderPose(now) {
    orientShip();
    if (mode === 4) return;
    const length = ship.scale.x;
    desiredPosition.copy(ship.position);
    desiredRotation.copy(ship.quaternion);
    let fov = cockpitFov;
    if (mode === 2 || mode === 3) {
      const close = mode === 2;
      offset.copy(direction).multiplyScalar(-(close ? 3.2 : 8) * length);
      offset.addScaledVector(shipUp, (close ? 0.85 : 2.2) * length);
      desiredPosition.add(offset);
      keepChaseOutsideBody();
      // Look a little ahead of the craft to keep it below the horizon.
      relative.copy(ship.position).addScaledVector(direction, (close ? 3 : 9) * length);
      basis.lookAt(desiredPosition, relative, shipUp);
      desiredRotation.setFromRotationMatrix(basis);
      fov = close ? DEFAULT_FOV : 58;
    }

    if (transition) {
      const t = THREE.MathUtils.clamp((now - transition.start) / TRANSITION_MS, 0, 1);
      const k = t * t * (3 - 2 * t);
      observation.position.lerpVectors(transition.position, desiredPosition, k);
      observation.quaternion.slerpQuaternions(transition.rotation, desiredRotation, k);
      fov = THREE.MathUtils.lerp(transition.fov, fov, k);
      if (t === 1) transition = null;
    } else {
      observation.position.copy(desiredPosition);
      observation.quaternion.copy(desiredRotation);
    }
    if (hasCenter && bodyRadius > 0) {
      // A fly-in or a short transition can temporarily pass through the target.
      // Correct only the rendered eye, without touching ship or free-camera pose.
      relative.subVectors(observation.position, lastCenter);
      const min = bodyRadius + observation.near * 3;
      if (relative.lengthSq() < min * min) {
        if (relative.lengthSq() < 1e-12) relative.copy(direction).negate();
        observation.position.copy(lastCenter).addScaledVector(relative.normalize(), min);
      }
    }
    if (fov !== observation.fov) {
      observation.fov = fov;
      observation.updateProjectionMatrix();
    }
    if (!Number.isFinite(observation.position.lengthSq() + observation.quaternion.lengthSq() + fov)) {
      throw new Error('우주선 관측 위치를 계산할 수 없습니다.');
    }
    observation.updateMatrixWorld();
  }

  function setMode(next, now = performance.now(), immediate = false) {
    if (![1, 2, 3, 4].includes(next) || next === mode) return;
    const blend = !reduceMotion && !immediate && mode !== 4 && next !== 4;
    transition = blend ? {
      start: now,
      position: observation.position.clone(),
      rotation: observation.quaternion.clone(),
      fov: observation.fov,
    } : null;
    mode = next;
    ship.visible = mode === 2 || mode === 3;
    renderPose(now);
  }

  function update(now, center, radius = 0) {
    if (flight) {
      const t = THREE.MathUtils.clamp((now - flight.start) / flight.duration, 0, 1);
      const target = center || flight.toAim;
      const k = EASE_OUT(t);
      relative.copy(target).add(flight.offset);
      ship.position.lerpVectors(flight.from, relative, k);
      aim.lerpVectors(flight.fromAim, target, k);
      if (t === 1) flight = null;
    } else if (center && hasCenter) {
      relative.subVectors(center, lastCenter);
      ship.position.add(relative);
      aim.add(relative);
    }
    hasCenter = Boolean(center);
    if (center) lastCenter.copy(center);
    bodyRadius = radius;
    renderPose(now);
  }

  return {
    ship,
    get mode() { return mode; },
    get activeCamera() { return mode === 4 ? camera : observation; },
    get cockpitFov() { return cockpitFov; },
    setMode, update, flyTo,
    cancelFlight() { flight = null; },
    resize() {
      observation.aspect = camera.aspect;
      observation.updateProjectionMatrix();
    },
    zoomBy(factor) {
      if (mode !== 1 || !Number.isFinite(factor) || factor <= 0) return;
      cockpitFov = THREE.MathUtils.clamp(cockpitFov * factor, 22, 65);
      renderPose(performance.now());
    },
    resetZoom() {
      cockpitFov = DEFAULT_FOV;
      renderPose(performance.now());
    },
  };
}
