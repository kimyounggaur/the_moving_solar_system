import * as THREE from 'three';
import {
  BELT_WORLDS, auToFlightU, beltDistribution, beltFlightPosition, flightPeriodSeconds, trojanDistribution, trojanFlightPosition,
} from './asteroid-belt.js';

const TAU = 2 * Math.PI;
const BELT_COLOR = 0xcdbb9d;
const WORLD_COLOR = 0xfff1cf;
/** 세레스와 베스타의 표식이 처음 놓이는 방향(도). 실제 날짜의 자리가 아니다. */
export const WORLD_MARK_START_DEG = Object.freeze({ ceres: 200, vesta: 320 });

function points(count, color, size, opacity) {
  const geometry = new THREE.BufferGeometry();
  const attribute = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  attribute.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', attribute);
  const material = new THREE.PointsMaterial({ color, size, sizeAttenuation: false, transparent: true, opacity, depthWrite: false });
  const mesh = new THREE.Points(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

/** 일반 비행 장면의 소행성대, 트로이 무리, 세레스와 베스타의 표식. 모두 점이고 고를 수 없다. */
export function createAsteroidBeltFlight({ parent, invalidate = () => {} }) {
  const beltPoints = beltDistribution().filter(point => !point.gap);
  const trojanPoints = trojanDistribution();
  const worlds = Object.values(BELT_WORLDS);
  const group = new THREE.Group();
  group.name = 'asteroid-belt';
  const belt = points(beltPoints.length, BELT_COLOR, 1.6, 0.7);
  belt.name = 'asteroid-belt-points';
  const trojans = points(trojanPoints.length, BELT_COLOR, 1.6, 0.7);
  trojans.name = 'jupiter-trojans';
  const marks = points(worlds.length, WORLD_COLOR, 4, 1);
  marks.name = 'ceres-vesta-marks';
  group.add(belt, trojans, marks);
  parent.add(group);
  let shown = Number.NaN;

  function write(mesh, index, at) {
    mesh.geometry.attributes.position.setXYZ(index, at.x, at.y, at.z);
  }
  /** 장면 시계(1배속의 초)에 맞춰 모든 점의 자리를 다시 셈한다. 같은 시각이면 아무 일도 하지 않는다. */
  function update(simSeconds) {
    if (simSeconds === shown) return;
    shown = simSeconds;
    beltPoints.forEach((point, index) => write(belt, index, beltFlightPosition(point, simSeconds)));
    trojanPoints.forEach((point, index) => write(trojans, index, trojanFlightPosition(point, simSeconds)));
    worlds.forEach((world, index) => {
      const theta = WORLD_MARK_START_DEG[world.id] * Math.PI / 180 + TAU * simSeconds / flightPeriodSeconds(world.aAU);
      const radius = auToFlightU(world.aAU);
      write(marks, index, { x: radius * Math.cos(theta), y: 0, z: -radius * Math.sin(theta) });
    });
    for (const mesh of [belt, trojans, marks]) mesh.geometry.attributes.position.needsUpdate = true;
  }
  function setVisible(visible) {
    if (group.visible === visible) return;
    group.visible = visible;
    invalidate();
  }
  function dispose() {
    parent.remove(group);
    for (const mesh of [belt, trojans, marks]) { mesh.geometry.dispose(); mesh.material.dispose(); }
  }
  update(0);
  return { group, belt, trojans, marks, update, setVisible, dispose,
    debug: () => ({ beltPoints: beltPoints.length, trojanPoints: trojanPoints.length, marks: worlds.length, visible: group.visible, simSeconds: shown }) };
}
