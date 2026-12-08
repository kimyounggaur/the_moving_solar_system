import {
  Color, Mesh, MeshStandardMaterial, Raycaster, SRGBColorSpace,
  TextureLoader, Vector3,
} from 'three';
import grid from './phobos-shape-grid.json' with { type: 'json' };
import { createPdsGeometry, createPdsShape, pdsDirection } from './pds-moon-shape.js';

export const PHOBOS_MAX_RADIUS_KM = grid.maxRadiusKm;
export const PHOBOS_MODEL_VERSION = 'thomas-pds-v2.1-shape-m1phobos-200202:mesh-1:stickney-1';
const RAD = Math.PI / 180;
const direction = pdsDirection;
export const phobosShapeDirection = createPdsShape(grid, grid.radiusDecimeter);
export function createPhobosGeometry(radius, longitudeSegments = 180, latitudeSegments = 90) {
  return createPdsGeometry(phobosShapeDirection, radius, longitudeSegments, latitudeSegments);
}

const craterAxis = direction(1, 49);
const craterNorth = new Vector3(0, 1, 0).addScaledVector(craterAxis, -craterAxis.y).normalize();
const craterWest = craterAxis.clone().cross(craterNorth).normalize();
function aroundCrater(bearing, degrees) {
  return craterAxis.clone().multiplyScalar(Math.cos(degrees * RAD))
    .addScaledVector(craterNorth, Math.sin(degrees * RAD) * Math.cos(bearing))
    .addScaledVector(craterWest, Math.sin(degrees * RAD) * Math.sin(bearing));
}
function relief(unit) {
  // The published approximate ellipsoid separates regional slope from rim relief.
  const ellipsoid = 1 / Math.hypot(unit.x / 13, unit.y / 9.1, unit.z / 11.4);
  return phobosShapeDirection(unit).length() - ellipsoid;
}

/** Samples obtained by radial ray/triangle intersection on the actual W02 mesh.
 * Rim directions use local relief crest within the named Stickney extent;
 * floor points are sampled inside that rim, including the named center.
 */
export function createStickneyLandmarks(radius, geometry) {
  // Raycast against a dedicated local mesh (no world transform and no texture).
  const probe = new Mesh(geometry);
  probe.updateMatrixWorld(true);
  const ray = new Raycaster();
  const intersect = unit => {
    ray.set(unit.clone().multiplyScalar(2 * radius), unit.clone().negate());
    const hit = ray.intersectObject(probe, false)[0];
    if (!hit) throw new Error('스틱니 표면 표식이 형상에서 벗어났어요.');
    return hit.point;
  };
  const rim = Array.from({ length: 16 }, (_, index) => {
    const bearing = index * Math.PI / 8;
    let best = aroundCrater(bearing, 18), value = -Infinity;
    for (let angle = 15; angle <= 26; angle += .5) {
      const point = aroundCrater(bearing, angle);
      const score = relief(point);
      if (score > value) { best = point; value = score; }
    }
    return intersect(best);
  });
  const center = intersect(craterAxis);
  const floor = [center.clone(), ...Array.from({ length: 4 }, (_, index) =>
    intersect(aroundCrater(index * Math.PI / 2, 5)))];
  probe.material.dispose();
  return { rim, floor, center };
}

export function createPhobosModel(radius, {
  load = (url) => new TextureLoader().loadAsync(url),
  onChange = () => {},
  textureUrl = './assets/phobos/phobos-detail.webp',
} = {}) {
  const low = createPhobosGeometry(radius, 60, 30);
  let high = null, landmarks = null;
  function highGeometry() {
    if (!high) {
      high = createPhobosGeometry(radius);
      landmarks = createStickneyLandmarks(radius, high);
    }
    return high;
  }
  const material = new MeshStandardMaterial({ color: new Color(0xaaa39d), roughness: .98, metalness: 0 });
  const mesh = new Mesh(low, material);
  mesh.name = 'phobos-pds-shape';
  let state = 'idle';
  let near = false;
  let texture = null;
  let disposed = false;
  function loadTexture() {
    if (disposed || state === 'loading' || state === 'ready') return;
    state = 'loading'; onChange();
    Promise.resolve().then(() => load(textureUrl)).then(map => {
      if (disposed) { map.dispose(); return; }
      texture = map;
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = 4;
      state = 'ready';
      material.map = near ? texture : null;
      material.needsUpdate = true;
      onChange();
    }).catch(() => {
      if (!disposed) { state = 'failed'; onChange(); }
    });
  }
  const position = new Vector3(), cameraPos = new Vector3();
  return {
    mesh, version: PHOBOS_MODEL_VERSION, radius,
    get landmarks() { highGeometry(); return landmarks; },
    get ready() { return near && state === 'ready'; },
    get state() { return state; },
    get lod() { return near ? 'high' : 'low'; },
    update(camera, height) {
      mesh.getWorldPosition(position);
      camera.getWorldPosition(cameraPos);
      const distance = Math.max(radius, cameraPos.distanceTo(position));
      const diameter = height * radius * Math.abs(camera.projectionMatrix.elements[5]) / distance;
      const nextNear = near ? diameter >= 22 : diameter >= 42;
      if (nextNear !== near) {
        near = nextNear;
        mesh.geometry = near ? highGeometry() : low;
        material.map = near ? texture : null;
        material.needsUpdate = true;
        onChange();
      }
      if (near && state === 'idle') loadTexture();
    },
    retry: loadTexture,
    dispose() {
      disposed = true;
      low.dispose(); high?.dispose(); material.dispose(); texture?.dispose();
    },
  };
}

/** True when a line from the viewer to the moon center is interrupted by Mars.
 * Segment excludes the target endpoint and is stable across camera/zoom changes.
 */
export function phobosOccludedByMars(viewer, target, mars, marsRadius) {
  const segment = target.clone().sub(viewer);
  const len2 = segment.lengthSq();
  if (!len2) return false;
  const along = mars.clone().sub(viewer).dot(segment) / len2;
  return along > 0 && along < 1 &&
    viewer.clone().addScaledVector(segment, along).distanceToSquared(mars) < marsRadius * marsRadius;
}
