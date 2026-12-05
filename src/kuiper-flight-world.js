import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { arrokothPoint, auToU, distribution, ARROKOTH_WORLD_SCALE, ARROKOTH_WORLD_RADIUS } from './kuiper-data.js';

const ASSET = '/exploration/kuiper/models/';
const MARKERS = ['LargeLobeCenter', 'SmallLobeCenter', 'NeckCenter'];
const LOAD_DISTANCE = 2;
const UNLOAD_DISTANCE = 2.5;
const CELL = 1.2;
const MAX_ROCKS = 6;

// The model assets share an origin, scale and longest axis. Verify the actual
// transformed mesh vertices instead of relying on a bounding box's diagonal.
export function arrokothAssetRadius(model) {
  model.updateWorldMatrix(true, true);
  const inverse = model.parent ? new THREE.Matrix4().copy(model.parent.matrixWorld).invert() : new THREE.Matrix4();
  const transform = new THREE.Matrix4();
  const point = new THREE.Vector3();
  let radiusSq = 0;
  let vertices = 0;
  model.traverse(object => {
    if (!object.isMesh) return;
    const positions = object.geometry.getAttribute('position');
    if (!positions) return;
    transform.multiplyMatrices(inverse, object.matrixWorld);
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(transform);
      radiusSq = Math.max(radiusSq, point.lengthSq());
      vertices++;
    }
  });
  return vertices ? Math.sqrt(radiusSq) : NaN;
}

function disposeOwned(root) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  root.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    if (object.isInstancedMesh) object.dispose();
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!material) continue;
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  root.removeFromParent();
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  const images = new Set([...textures].map(texture => texture.source?.data));
  for (const texture of textures) texture.dispose();
  // GLTFLoader may create ImageBitmap-backed textures in browsers. Close the
  // bitmaps only after all of this owned model's textures have been disposed.
  for (const image of images) image?.close?.();
}

function validateAndLightModel(model) {
  const radius = arrokothAssetRadius(model);
  if (!Number.isFinite(radius) || radius * ARROKOTH_WORLD_SCALE > ARROKOTH_WORLD_RADIUS + 1e-7 ||
      !MARKERS.every(marker => model.getObjectByName(marker))) {
    throw new Error('아로코스의 모형 반경 또는 중심 표식을 확인할 수 없습니다.');
  }
  model.traverse(object => {
    if (!object.isMesh) return;
    object.userData.bodyId = 'arrokoth';
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      // Low reflected illumination in the outer-system scene can hide the
      // neck. Give the education model a gentle texture-based instrument fill,
      // without inserting a global light that changes other existing bodies.
      if (material?.map && material.emissive) {
        material.emissive.set(0xffdcc8);
        material.emissiveMap = material.map;
        material.emissiveIntensity = 0.20;
        material.needsUpdate = true;
      }
    }
  });
}

function makePoints() {
  const positions = new Float32Array(distribution(1200, 13891).flat());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({ color: 0x9bbad1, size: 1.1, sizeAttenuation: false,
    transparent: true, opacity: 0.32, depthWrite: false });
  const points = new THREE.Points(geometry, material);
  points.name = 'Kuiper Belt model distribution';
  return points;
}

// A stable position and shape per cell, with no gameplay object or collision
// record for these illustrative distant fragments.
function cellRandom(x, y, z) {
  let seed = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ 13891) >>> 0;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function makeRocks() {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const position = geometry.getAttribute('position');
  const seed = cellRandom(0, 0, 0);
  const factors = new Map();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const key = [x, y, z].map(v => v.toFixed(5)).join(',');
    if (!factors.has(key)) factors.set(key, 0.8 + 0.28 * seed());
    const k = factors.get(key);
    position.setXYZ(i, x * k, y * k, z * k);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const material = new THREE.MeshStandardMaterial({ color: 0x897b70, emissive: 0x35231a, emissiveIntensity: 0.16,
    roughness: 1, metalness: 0, flatShading: true });
  const rocks = new THREE.InstancedMesh(geometry, material, MAX_ROCKS);
  rocks.name = 'Sparse educational Kuiper fragments';
  rocks.count = 0;
  rocks.frustumCulled = false;
  return rocks;
}

export function chooseArrokothLOD({ current, width, lowQuality }) {
  if (lowQuality) return 'low';
  return width >= (current === 'high' ? 60 : 80) ? 'high' : 'low';
}

const finitePosition = v => v && [v.x, v.y, v.z].every(Number.isFinite);

export function createKuiperFlightWorld({ scene, invalidate = () => {}, captureMode = false,
  loadModel = async level => (await new GLTFLoader().loadAsync(`${ASSET}arrokoth-${level}.glb`)).scene }) {
  const root = new THREE.Group();
  root.name = 'Arrokoth continuous flight world';
  root.userData.bodyId = 'arrokoth';
  root.position.fromArray(arrokothPoint);
  root.scale.setScalar(ARROKOTH_WORLD_SCALE);
  root.visible = false;
  const decorations = new THREE.Group();
  decorations.name = 'Kuiper Belt illustrative points and fragments';
  decorations.visible = false;
  // Preserve the capture scene, including its original child list.
  if (!captureMode) scene.add(root, decorations);

  let points = null, rocks = null, visibleLevel = null;
  let active = false, near = false, dead = false, generation = 0, locked = false;
  const models = new Map(), pending = new Map(), failures = new Set();
  let lastUpdate = null, lastCell = null;
  const candidates = [];
  const cameraSpace = new THREE.Vector3(), cameraPosition = new THREE.Vector3(), cameraDirection = new THREE.Vector3();
  const offset = new THREE.Vector3(), targetDirection = new THREE.Vector3(), transform = new THREE.Object3D();
  const color = new THREE.Color();

  function release() {
    generation++;
    near = false;
    visibleLevel = null;
    root.visible = false;
    decorations.visible = false;
    for (const model of models.values()) disposeOwned(model);
    models.clear(); pending.clear(); failures.clear();
    if (points) disposeOwned(points);
    if (rocks) disposeOwned(rocks);
    points = rocks = null;
    candidates.length = 0;
    lastCell = null;
  }

  function request(level) {
    if (models.has(level) || pending.has(level) || failures.has(level)) return;
    const epoch = generation;
    const task = Promise.resolve().then(() => loadModel(level));
    pending.set(level, task);
    task.then(model => {
      if (dead || epoch !== generation) { disposeOwned(model); return; }
      try {
        validateAndLightModel(model);
        model.visible = false;
        models.set(level, model);
        root.add(model);
      } catch {
        disposeOwned(model);
        failures.add(level);
      }
    }, () => {
      if (!dead && epoch === generation) failures.add(level);
    }).finally(() => {
      if (!dead && epoch === generation) {
        pending.delete(level);
        // Resolve visibility and re-render even if the main free camera was paused.
        if (lastUpdate && !locked) update(lastUpdate);
        invalidate();
      }
    });
  }

  function show(level) {
    const candidate = models.get(level);
    if (visibleLevel === level) return;
    for (const [name, model] of models) model.visible = name === level;
    visibleLevel = candidate ? level : null;
    root.visible = !!candidate;
    invalidate();
  }

  function widthFor(camera, width, height) {
    if (!camera || width <= 0 || height <= 0) return 0;
    camera.updateWorldMatrix(true, false);
    cameraSpace.copy(root.position).applyMatrix4(camera.matrixWorldInverse);
    if (cameraSpace.z >= -camera.near) return 0;
    const worldWidth = width * ARROKOTH_WORLD_RADIUS * Math.abs(camera.projectionMatrix.elements[0]);
    return camera.isOrthographicCamera ? worldWidth : worldWidth / -cameraSpace.z;
  }

  function prepareCandidates(position) {
    const cx = Math.floor(position.x / CELL), cy = Math.floor(position.y / CELL), cz = Math.floor(position.z / CELL);
    const key = `${cx},${cy},${cz}`;
    if (lastCell === key) return;
    lastCell = key;
    candidates.length = 0;
    for (let x = cx - 1; x <= cx + 1; x++) {
      for (let y = cy - 1; y <= cy + 1; y++) {
        for (let z = cz - 1; z <= cz + 1; z++) {
          const random = cellRandom(x, y, z);
          const point = new THREE.Vector3((x + random()) * CELL, (y + random()) * CELL, (z + random()) * CELL);
          const radius = point.length();
          if (radius < auToU(30) || radius > auToU(50)) continue;
          candidates.push({ point, rotation: [random() * Math.PI, random() * Math.PI, random() * Math.PI],
            size: 0.006 + random() * 0.008, tint: random() });
        }
      }
    }
  }

  function updateRocks(position, camera, nearTarget, lowQuality) {
    // Clear the close observation region, forward flight corridor, and target
    // sight line. Decorative geometry never acts as a collision obstacle.
    if (nearTarget || !camera || position.length() < auToU(30) || position.length() > auToU(50)) {
      if (rocks) rocks.count = 0;
      return;
    }
    if (!rocks) { rocks = makeRocks(); decorations.add(rocks); }
    prepareCandidates(position);
    camera.getWorldPosition(cameraPosition);
    camera.getWorldDirection(cameraDirection);
    targetDirection.subVectors(root.position, cameraPosition).normalize();
    let count = 0;
    const limit = lowQuality ? 2 : MAX_ROCKS;
    for (const candidate of candidates) {
      if (count === limit) break;
      offset.subVectors(candidate.point, position);
      const distance = offset.length();
      if (distance < 0.18 || distance > 1.7) continue;
      offset.normalize();
      if (Math.abs(offset.dot(cameraDirection)) > 0.95) continue;
      offset.subVectors(candidate.point, cameraPosition).normalize();
      if (offset.dot(targetDirection) > 0.99) continue;
      transform.position.copy(candidate.point);
      transform.rotation.set(...candidate.rotation);
      transform.scale.set(candidate.size, candidate.size * 0.75, candidate.size * 0.88);
      transform.updateMatrix();
      rocks.setMatrixAt(count, transform.matrix);
      rocks.setColorAt(count, color.setRGB(0.7 + candidate.tint * 0.3, 0.77, 0.8 - candidate.tint * 0.2));
      count++;
    }
    rocks.count = count;
    rocks.instanceMatrix.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  }

  function update(options) {
    if (captureMode || dead) return;
    lastUpdate = options;
    locked = options.captureLocked === true;
    if (locked) return;
    const { position, camera, targetId, quality, mobile, active: enabled, viewportWidth = 1280, viewportHeight = 720 } = options;
    if (!enabled || !finitePosition(position)) {
      if (active) { active = false; release(); invalidate(); }
      return;
    }
    active = true;
    const lowQuality = mobile || quality === 'standard';
    if (!points) { points = makePoints(); decorations.add(points); }
    decorations.visible = true;
    points.geometry.setDrawRange(0, lowQuality ? 400 : 1200);
    let distance = position.distanceTo(root.position) - ARROKOTH_WORLD_RADIUS;
    // A free observation camera may be viewing the actual target during a
    // parked flight. Load its same world model without relocating the ship.
    if (camera && targetId === 'arrokoth') {
      camera.getWorldPosition(cameraPosition);
      distance = Math.min(distance, cameraPosition.distanceTo(root.position) - ARROKOTH_WORLD_RADIUS);
    }
    const wasNear = near;
    near = distance <= (near ? UNLOAD_DISTANCE : LOAD_DISTANCE);
    if (near) {
      request('low');
      const wanted = chooseArrokothLOD({ current: visibleLevel, width: widthFor(camera, viewportWidth, viewportHeight), lowQuality });
      // Establish low detail first. A failed low asset can also be recovered by
      // a high model if its underlying marker/geometry contract passes.
      if ((models.has('low') || failures.has('low')) && (wanted === 'high' || failures.has('low'))) request('high');
      if (wanted === 'high' && models.has('high')) show('high');
      else if (models.has('low')) show('low');
      else if (models.has('high')) show('high');
      else show(null);
    } else {
      show(null);
      if (wasNear) failures.clear();
    }
    updateRocks(position, camera, near, lowQuality);
  }

  return {
    root, decorations,
    get model() { return root.visible && visibleLevel ? models.get(visibleLevel) ?? null : null; },
    get status() { return { lod: visibleLevel, ready: !!visibleLevel, loading: pending.size > 0,
      failed: failures.size > 0, failedLevels: [...failures], active, near, points: points?.geometry.drawRange.count ?? 0,
      rocks: rocks?.count ?? 0 }; },
    update,
    prepareForWarp(position) {
      if (dead || captureMode || !finitePosition(position)) return false;
      // Allocate only the existing low-cost, hidden belt geometry. No asset
      // download or world relocation is needed to reach the entry.
      if (!points) { points = makePoints(); decorations.add(points); }
      if (!rocks) { rocks = makeRocks(); rocks.count = 0; decorations.add(rocks); }
      return true;
    },
    retry() { if (dead) return; failures.clear(); if (lastUpdate) update(lastUpdate); invalidate(); },
    dispose() {
      if (dead) return;
      dead = true; active = false; release(); root.removeFromParent(); decorations.removeFromParent(); lastUpdate = null;
    },
  };
}
