import * as THREE from 'three';
import { SHIP_LENGTH } from './flight.js';
import { createShipModel } from './ship-model.js';
import { createShipThrusters } from './ship-thrusters.js';

const DEFAULT_FOV = 50;
const TRANSITION_MS = 240;

// Model length is one, with its nose along local −Z and canopy along +Y.
function viewpoint(behind, above, ahead, fov) {
  const pitch = behind ? -Math.atan2(above, behind + ahead) : 0;
  return {
    offset: new THREE.Vector3(0, above, behind).multiplyScalar(SHIP_LENGTH),
    rotation: new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, 0, 0)),
    fov,
  };
}

const VIEWS = [
  null, viewpoint(0, 0, 0, DEFAULT_FOV),
  viewpoint(3.2, 0.85, 3, DEFAULT_FOV), viewpoint(8, 2.2, 9, 58),
];

export function createShipView({ scene, camera, reduceMotion, cameraArmFraction = () => 1 }) {
  const observation = new THREE.PerspectiveCamera(DEFAULT_FOV, camera.aspect, camera.near, camera.far);
  const ship = createShipModel();
  const thrusters = createShipThrusters({ ship, reduceMotion });
  ship.scale.setScalar(SHIP_LENGTH);
  ship.visible = false;
  scene.add(ship);

  // Blending relative to the moving hull keeps the camera with the pilot even
  // when the ship covers many hull lengths during the 240 ms transition.
  const localEye = new THREE.Vector3();
  const localRotation = new THREE.Quaternion();
  let mode = 4;
  let cockpitFov = DEFAULT_FOV;
  let transition = null;

  function renderPose(now) {
    if (mode === 4) return;
    const view = VIEWS[mode];
    const targetFov = mode === 1 ? cockpitFov : view.fov;
    let fov = targetFov;
    if (transition) {
      const t = THREE.MathUtils.clamp((now - transition.start) / TRANSITION_MS, 0, 1);
      const k = t * t * (3 - 2 * t);
      localEye.lerpVectors(transition.eye, view.offset, k);
      localRotation.slerpQuaternions(transition.rotation, view.rotation, k);
      fov = THREE.MathUtils.lerp(transition.fov, targetFov, k);
      if (t === 1) transition = null;
    } else {
      localEye.copy(view.offset);
      localRotation.copy(view.rotation);
    }

    observation.position.copy(localEye).applyQuaternion(ship.quaternion).add(ship.position);
    if (localEye.lengthSq() > 0) {
      // Probe the arm after blending too, since an intermediate view may graze
      // a moving moon or the ring even when both preset cameras have clearance.
      const fraction = THREE.MathUtils.clamp(cameraArmFraction(ship.position, observation.position), 0, 1);
      if (!Number.isFinite(fraction)) throw new Error('후방 시점의 안전 거리를 계산할 수 없습니다.');
      if (fraction < 1) {
        localEye.multiplyScalar(fraction);
        observation.position.copy(localEye).applyQuaternion(ship.quaternion).add(ship.position);
      }
    }
    observation.quaternion.multiplyQuaternions(ship.quaternion, localRotation);
    if (fov !== observation.fov) {
      observation.fov = fov;
      observation.updateProjectionMatrix();
    }
    observation.updateMatrixWorld();
  }

  function setMode(next, now = performance.now(), immediate = false) {
    if (![1, 2, 3, 4].includes(next) || next === mode) return;
    const blend = !reduceMotion && !immediate && mode !== 4 && next !== 4;
    transition = blend ? {
      start: now, eye: localEye.clone(), rotation: localRotation.clone(), fov: observation.fov,
    } : null;
    mode = next;
    if (mode === 4) thrusters.update(now);
    ship.visible = mode === 2 || mode === 3;
    renderPose(now);
  }

  function update(now, pose, input = {}) {
    if (!Number.isFinite(pose.position.lengthSq() + pose.quaternion.lengthSq()) || pose.quaternion.lengthSq() < 1e-12) {
      throw new Error('우주선의 비행 자세를 계산할 수 없습니다.');
    }
    ship.position.copy(pose.position);
    ship.quaternion.copy(pose.quaternion);
    thrusters.update(now, mode === 4 || pose.parked ? {} : input);
    renderPose(now);
  }

  return {
    ship,
    get mode() { return mode; },
    get activeCamera() { return mode === 4 ? camera : observation; },
    get cockpitFov() { return cockpitFov; },
    setMode, update,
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
