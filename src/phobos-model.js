import {
  Color, Mesh, MeshStandardMaterial, Raycaster, Sphere, SphereGeometry, SRGBColorSpace,
  TextureLoader, Vector3,
} from 'three';
import grid from './phobos-shape-grid.json' with { type: 'json' };

export const PHOBOS_MAX_RADIUS_KM = grid.maxRadiusKm;
export const PHOBOS_MODEL_VERSION = 'thomas-pds-v2.1-shape-m1phobos-200202:mesh-1:stickney-1';
const RAD = Math.PI / 180;
const shape = grid.radiusDecimeter;
const poleRadius = [0, 90].map(row =>
  shape.slice(row * 180, (row + 1) * 180).reduce((sum, radius) => sum + radius, 0) / 180);

function direction(latitude, west) {
  const phi = latitude * RAD, w = west * RAD;
  return new Vector3(-Math.cos(phi) * Math.cos(w), Math.sin(phi), -Math.cos(phi) * Math.sin(w));
}

function rawRadius(row, col) {
  return row === 0 ? poleRadius[0] : row === 90 ? poleRadius[1] :
    shape[row * 180 + ((col % 180) + 180) % 180];
}

/** Body axes: +Y north, -X sub-Mars, -Z west at prime meridian.
 * NASA PDS shape longitudes are west-positive. The seam is at 180°W.
 */
export function phobosShapeDirection(unit, radius = PHOBOS_MAX_RADIUS_KM) {
  const lat = (Math.asin(Math.max(-1, Math.min(1, unit.y))) / RAD + 90) / 2;
  const lon = Math.atan2(-unit.z, -unit.x) / RAD / 2;
  const row = Math.min(89, Math.floor(lat)), col = Math.floor(lon);
  const ty = lat - row, tx = lon - col;
  const lower = rawRadius(row, col) * (1 - tx) + rawRadius(row, col + 1) * tx;
  const upper = rawRadius(row + 1, col) * (1 - tx) + rawRadius(row + 1, col + 1) * tx;
  return unit.clone().multiplyScalar(((1 - ty) * lower + ty * upper) * grid.unitKm / PHOBOS_MAX_RADIUS_KM * radius);
}

/** The same archived shape serves flight geometry and the classroom silhouette.
 * radius is the bounding sphere radius, not the mean radius.
 */
export function createPhobosGeometry(radius, longitudeSegments = 180, latitudeSegments = 90) {
  const geometry = new SphereGeometry(1, longitudeSegments, latitudeSegments);
  geometry.rotateY(Math.PI);
  const pos = geometry.getAttribute('position');
  const unit = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    unit.fromBufferAttribute(pos, i).normalize();
    const point = phobosShapeDirection(unit, radius);
    pos.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  // SphereGeometry duplicates the longitude seam and pole vertices for UVs.
  // Share normals there so those duplicates do not form a visible ridge.
  const normals = geometry.getAttribute('normal');
  for (let row = 0; row <= latitudeSegments; row++) {
    const start = row * (longitudeSegments + 1);
    if (row === 0 || row === latitudeSegments) {
      unit.set(0, 0, 0);
      for (let i = 0; i <= longitudeSegments; i++) {
        unit.x += normals.getX(start + i);
        unit.y += normals.getY(start + i);
        unit.z += normals.getZ(start + i);
      }
      unit.normalize();
      for (let i = 0; i <= longitudeSegments; i++) normals.setXYZ(start + i, unit.x, unit.y, unit.z);
    } else {
      const end = start + longitudeSegments;
      unit.set(normals.getX(start) + normals.getX(end), normals.getY(start) + normals.getY(end),
        normals.getZ(start) + normals.getZ(end)).normalize();
      normals.setXYZ(start, unit.x, unit.y, unit.z);
      normals.setXYZ(end, unit.x, unit.y, unit.z);
    }
  }
  normals.needsUpdate = true;
  geometry.boundingSphere = new Sphere(new Vector3(), radius);
  geometry.computeBoundingBox();
  return geometry;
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
