import * as THREE from 'three';
import { SHIP_LENGTH } from './flight.js';
import { createShipModel } from './ship-model.js';
import { createShipThrusters } from './ship-thrusters.js';

import { createLunarSurveyor } from './lunar-surveyor.mjs';
import { graphicsEnabled } from './graphics/config.js';
import { createNozzleBounce } from './graphics/nozzle.js';
import { createFlightTrail } from './graphics/trail.js';

const DEFAULT_FOV = 50;
const TRANSITION_MS = 240;
const FORWARD_PITCH = THREE.MathUtils.degToRad(6);
const LIFT_PITCH = THREE.MathUtils.degToRad(18);
const MAX_PITCH = THREE.MathUtils.degToRad(20);
const TURN_BANK = THREE.MathUtils.degToRad(22);
const controlAxis = value => Number.isFinite(value) ? THREE.MathUtils.clamp(value, -1, 1) : 0;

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

export function createShipView({
  scene, camera, reduceMotion, cameraArmFraction = () => 1, onChange, deferAssets = false,
  enabled = typeof window !== 'undefined' && import.meta.env?.VITE_LUNAR_SURVEYOR_ENABLED !== '0',
}) {
  const observation = new THREE.PerspectiveCamera(DEFAULT_FOV, camera.aspect, camera.near, camera.far);
  const ship = new THREE.Group();
  ship.name = 'Survey vessel';
  const attitude = createShipModel();
  attitude.name = 'Spacecraft attitude';
  attitude.rotation.order = 'YXZ';
  ship.add(attitude);
  const legacyModel = [...attitude.children];
  let bounce=null;
  const thrusters = createShipThrusters({ ship: attitude, reduceMotion, onPower: power=>bounce?.update(power) });
  if(graphicsEnabled('nozzleBounce')) bounce=createNozzleBounce(attitude,attitude.children.filter(n=>n.name==='Ship plasma thrusters'||n.name==='Maneuvering thruster ports'));
  const trail=graphicsEnabled('flightTrail')?createFlightTrail(scene,{mobile:typeof window!=='undefined' && matchMedia('(pointer: coarse), (max-width: 768px)').matches}):null;
  const surveyor = enabled ? createLunarSurveyor({
    attitude, legacyModel, thrusters, reduceMotion, onChange, deferAssets,
  }) : null;
  ship.scale.setScalar(SHIP_LENGTH);
  ship.visible = false;
  scene.add(ship);

  // Blending relative to the moving hull keeps the camera with the pilot even
  // when the ship covers many hull lengths during the 240 ms transition.
  const localEye = new THREE.Vector3();
  const localRotation = new THREE.Quaternion();
  const cockpitRotation = new THREE.Quaternion();
  const cockpitEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  let mode = 4;
  let cockpitFov = DEFAULT_FOV;
  let maxFov = 65;
  let transition = null;
  let lastUpdate = null;
  let disposed = false;

  function renderPose(now) {
    if (mode === 4) return;
    const view = VIEWS[mode];
    // Chase cameras keep their horizon while the hull banks. The cockpit
    // shares a small part of the hull's attitude for a gentle steering cue.
    const targetRotation = mode === 1 ? cockpitRotation.setFromEuler(cockpitEuler.set(
      reduceMotion ? 0 : attitude.rotation.x * 0.35, 0,
      reduceMotion ? 0 : attitude.rotation.z * 0.25,
    )) : view.rotation;
    const targetFov = mode === 1 ? cockpitFov : view.fov;
    let fov = targetFov;
    if (transition) {
      const t = THREE.MathUtils.clamp((now - transition.start) / TRANSITION_MS, 0, 1);
      const k = t * t * (3 - 2 * t);
      localEye.lerpVectors(transition.eye, view.offset, k);
      localRotation.slerpQuaternions(transition.rotation, targetRotation, k);
      fov = THREE.MathUtils.lerp(transition.fov, targetFov, k);
      if (t === 1) transition = null;
    } else {
      localEye.copy(view.offset);
      localRotation.copy(targetRotation);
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
    if (disposed || ![1, 2, 3, 4].includes(next) || next === mode) return;
    const blend = !reduceMotion && !immediate && mode !== 4 && next !== 4;
    transition = blend ? {
      start: now, eye: localEye.clone(), rotation: localRotation.clone(), fov: observation.fov,
    } : null;
    mode = next;
    trail?.clear();
    clearThrust(now);
    ship.visible = mode === 2 || mode === 3;
    surveyor?.setMode(mode);
    bounce?.sync(mode===2||mode===3);
    renderPose(now);
  }

  function clearThrust(now = performance.now()) {
    if (!disposed) thrusters.update(now);
  }

  function update(now, pose, input = {}, visualEffects = true) {
    if (disposed) return;
    if (!Number.isFinite(pose.position.lengthSq() + pose.quaternion.lengthSq()) || pose.quaternion.lengthSq() < 1e-12) {
      throw new Error('우주선의 비행 자세를 계산할 수 없습니다.');
    }
    ship.position.copy(pose.position);
    ship.quaternion.copy(pose.quaternion);
    const instant = Number.isFinite(now) ? now : lastUpdate ?? 0;
    const dt = lastUpdate === null ? 0 : THREE.MathUtils.clamp((instant - lastUpdate) / 1000, 0, 0.05);
    lastUpdate = instant;
    const effectiveInput = mode === 4 || pose.parked || pose.anchorId ? {} : input;
    if (mode !== 4 && !pose.parked) {
      const forward = controlAxis(effectiveInput.forward);
      const lift = controlAxis(effectiveInput.lift);
      const turn = controlAxis(effectiveInput.turn);
      const pitch = THREE.MathUtils.clamp(lift * LIFT_PITCH - forward * FORWARD_PITCH, -MAX_PITCH, MAX_PITCH);
      const response = reduceMotion ? 6 : 10;
      attitude.rotation.x = THREE.MathUtils.damp(attitude.rotation.x, pitch, response, dt);
      attitude.rotation.z = THREE.MathUtils.damp(attitude.rotation.z, -turn * TURN_BANK, response, dt);
    }
    thrusters.update(instant, effectiveInput);
    surveyor?.update(instant);
    bounce?.sync(visualEffects&&(mode===2||mode===3));bounce?.update(thrusters.output);
    renderPose(instant);
  }

  // The warp camera is a disposable view of the normal pose. Its FOV and
  // local offsets never overwrite cockpit zoom, free controls or a view blend.
  const warpEye = new THREE.PerspectiveCamera();
  const offset = new THREE.Vector3(), yaw = new THREE.Quaternion();
  const pitch = new THREE.Quaternion(), xAxis = new THREE.Vector3(1, 0, 0);
  const yAxis = new THREE.Vector3(0, 1, 0);
  function warpCamera(q, sample, weight) {
    if (mode === 4) return camera;
    const { angle, distance, height, shake, fov } = sample;
    const preset = VIEWS[mode];
    warpEye.copy(observation, false);
    const azimuth = THREE.MathUtils.degToRad(mode === 1 ? sample.yaw : angle);
    yaw.setFromAxisAngle(yAxis, azimuth);
    offset.copy(preset.offset);
    offset.z *= distance;
    offset.y *= height;
    const tilt = mode === 1 ? 0 : -Math.atan2(offset.y,
      offset.z + (mode === 2 ? 3 : 9) * SHIP_LENGTH);
    offset.applyQuaternion(yaw).applyQuaternion(q);
    warpEye.position.copy(ship.position).add(offset).lerp(observation.position, 1 - weight);
    if (mode !== 1) {
      const arm = cameraArmFraction(ship.position, warpEye.position);
      if (!Number.isFinite(arm)) throw new Error('워프 시점의 안전 거리를 계산할 수 없습니다.');
      if (arm < 1) warpEye.position.lerp(ship.position, 1 - Math.max(0, arm));
    }
    // Lead the gaze slightly toward the Sun when rounding the nose.
    if (mode !== 1) yaw.setFromAxisAngle(yAxis, azimuth + .45 * Math.sin(azimuth) *
      Math.max(0, -Math.cos(azimuth)));
    warpEye.quaternion.copy(q).multiply(yaw).multiply(pitch.setFromAxisAngle(xAxis, tilt + shake))
      .slerp(observation.quaternion, 1 - weight);
    warpEye.fov = THREE.MathUtils.lerp(observation.fov, fov, weight);
    warpEye.updateProjectionMatrix();
    warpEye.updateMatrixWorld();
    return warpEye;
  }

  const originalPosition = new THREE.Vector3(), originalRotation = new THREE.Quaternion();
  const originalAttitude = new THREE.Quaternion();
  function drawWarpShip(now, q, sample, weight, draw) {
    const visible = ship.visible;
    originalPosition.copy(ship.position);
    originalRotation.copy(ship.quaternion);
    originalAttitude.copy(attitude.quaternion);
    const length = ship.scale.z;
    try {
      ship.visible = mode !== 1 && !sample.hideShip;
      ship.quaternion.copy(q);
      attitude.quaternion.slerp(identity, weight);
      ship.translateZ(-sample.jump * weight * SHIP_LENGTH);
      ship.scale.z = length * THREE.MathUtils.lerp(1, sample.stretch, weight);
      thrusters.drawWarp(now, sample.main * weight, sample.reverse * weight, draw);
    } finally {
      ship.position.copy(originalPosition);
      ship.quaternion.copy(originalRotation);
      attitude.quaternion.copy(originalAttitude);
      ship.scale.z = length;
      ship.visible = visible;
      ship.updateMatrixWorld();
      bounce?.update(thrusters.output);
    }
  }
  const identity = new THREE.Quaternion();

  return {
    ship, warpCamera, drawWarpShip,
    get mode() { return mode; },
    get transitioning() { return transition !== null; },
    get activeCamera() { return mode === 4 ? camera : observation; },
    get cockpitFov() { return cockpitFov; },
    get maxFov() { return maxFov; },
    setMaxFov(value) {
      maxFov = THREE.MathUtils.clamp(value, 65, 120);
      if (cockpitFov > maxFov) { cockpitFov = maxFov; renderPose(performance.now()); }
    },
    get cockpitReady() { return Boolean(surveyor?.cockpitReady); },
    get materialQuality() { return surveyor?.materialQuality ?? null; },
    get decorationAnimating() { return Boolean(surveyor?.decorationAnimating); },
    get thrusterOutput() { return thrusters.output; },
    setMode, update, clearThrust,
    updateTrail(input){trail?.update(input);},
    clearTrail(){trail?.clear();},
    get trailVisible(){return !!trail?.visible;},
    setSunLight(value,direction){surveyor?.setSunLight(value,direction);},
    snapPose(now, pose) {
      transition = null;
      lastUpdate = now;
      attitude.rotation.set(0, 0, 0);
      update(now, pose);
    },
    renderCockpit(renderer, shake = 0) {
      return !disposed && mode === 1 && Boolean(surveyor?.renderCockpit(renderer, shake));
    },
    startAssets() { if (!disposed) surveyor?.startAssets(); },
    requestExterior() { return surveyor?.requestExterior(); },
    setOptical(active) { if (!disposed) surveyor?.setOptical(active); },
    shutter(now) { if (!disposed) surveyor?.shutter(now); },
    dispose() {
      if (disposed) return;
      clearThrust();
      disposed = true;
      bounce?.dispose();trail?.dispose();
      surveyor?.dispose();
      thrusters.dispose();
      for (const part of legacyModel) {
        part.traverse(object => {
          if (!object.isMesh) return;
          object.geometry.dispose();
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
        });
      }
      ship.removeFromParent();
    },
    resize() {
      observation.aspect = camera.aspect;
      observation.updateProjectionMatrix();
    },
    setCockpitFov(value) {
      if (!Number.isFinite(value)) return;
      cockpitFov = THREE.MathUtils.clamp(value, 22, maxFov);
      renderPose(performance.now());
    },
    zoomBy(factor) {
      if (mode !== 1 || !Number.isFinite(factor) || factor <= 0) return;
      cockpitFov = THREE.MathUtils.clamp(cockpitFov * factor, 22, maxFov);
      renderPose(performance.now());
    },
    resetZoom() {
      cockpitFov = DEFAULT_FOV;
      renderPose(performance.now());
    },
  };
}
