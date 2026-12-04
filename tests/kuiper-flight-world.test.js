import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { arrokothPoint, ARROKOTH_WORLD_RADIUS, ARROKOTH_WORLD_SCALE, distribution } from '../src/kuiper-data.js';
import { arrokothAssetRadius, chooseArrokothLOD, createKuiperFlightWorld } from '../src/kuiper-flight-world.js';

const center = new THREE.Vector3(...arrokothPoint);
const flush = () => new Promise(resolve => setImmediate(resolve));

// Parse only the geometry included in the actual GLB assets. This avoids
// allocating a browser image decoder solely to check vertex bounds in Node.
function geometryFromAsset(level) {
  const asset = readFileSync(new URL(`../public/exploration/kuiper/models/arrokoth-${level}.glb`, import.meta.url));
  const jsonLength = asset.readUInt32LE(12);
  const data = JSON.parse(asset.subarray(20, 20 + jsonLength));
  const binaryBase = 28 + jsonLength;
  const positionAccessor = data.accessors[data.meshes[0].primitives[0].attributes.POSITION];
  const view = data.bufferViews[positionAccessor.bufferView];
  const offset = binaryBase + (view.byteOffset ?? 0) + (positionAccessor.byteOffset ?? 0);
  const positions = new Float32Array(positionAccessor.count * 3);
  for (let i = 0; i < positionAccessor.count; i++) {
    for (let axis = 0; axis < 3; axis++) positions[i * 3 + axis] = asset.readFloatLE(offset + i * (view.byteStride ?? 12) + axis * 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()));
  for (const node of data.nodes) {
    if (!['LargeLobeCenter', 'SmallLobeCenter', 'NeckCenter'].includes(node.name)) continue;
    const marker = new THREE.Object3D();
    marker.name = node.name;
    marker.position.fromArray(node.translation);
    group.add(marker);
  }
  return group;
}

function frame(position = center.clone().add(new THREE.Vector3(0.07, 0, 0)), options = {}) {
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.002, 3000);
  camera.position.copy(position);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  return { active: true, targetId: 'arrokoth', quality: 'high', mobile: false,
    position, camera, viewportWidth: 1280, viewportHeight: 720, ...options };
}

test('Actual GLB mesh extents and markers match the stable educational world radius', () => {
  const anchors = [];
  for (const level of ['low', 'high']) {
    const model = geometryFromAsset(level);
    assert.ok(Math.abs(arrokothAssetRadius(model) * ARROKOTH_WORLD_SCALE - ARROKOTH_WORLD_RADIUS) < 1e-7);
    anchors.push(['LargeLobeCenter', 'SmallLobeCenter', 'NeckCenter'].map(name => model.getObjectByName(name).position.toArray()));
  }
  assert.deepEqual(anchors[0], anchors[1]);
});

test('Normal and capture paths stay asset-free and inactive world allocates no points', async () => {
  for (const captureMode of [false, true]) {
    const scene = new THREE.Scene();
    const requests = [];
    const world = createKuiperFlightWorld({ scene, captureMode, loadModel: async level => {
      requests.push(level); return geometryFromAsset(level);
    } });
    world.update(frame(undefined, { active: captureMode }));
    await flush();
    assert.deepEqual(requests, []);
    assert.equal(world.status.points, 0);
    assert.equal(world.status.rocks, 0);
    assert.equal(world.model, null);
    if (captureMode) assert.equal(scene.children.length, 0);
    world.dispose();
    assert.equal(scene.children.length, 0);
  }
});

test('One world transform and radius throughout low/high loading, hysteresis and optical lock', async () => {
  let finishHigh;
  const requests = [];
  const scene = new THREE.Scene();
  const world = createKuiperFlightWorld({ scene, loadModel: level => {
    requests.push(level);
    return level === 'high' ? new Promise(resolve => { finishHigh = resolve; }) : Promise.resolve(geometryFromAsset(level));
  } });
  const initial = frame();
  world.update(initial);
  await flush();
  assert.deepEqual(requests, ['low', 'high']);
  assert.equal(world.status.lod, 'low');
  const low = world.model;
  const rootPosition = world.root.position.toArray();
  const rootScale = world.root.scale.toArray();
  world.update({ ...initial, captureLocked: true });
  finishHigh(geometryFromAsset('high'));
  await flush();
  assert.equal(world.model, low, 'same model until capture releases');
  world.update(initial);
  assert.equal(world.status.lod, 'high');
  assert.notEqual(world.model, low);
  assert.deepEqual(world.root.position.toArray(), rootPosition);
  assert.deepEqual(world.root.scale.toArray(), rootScale);
  assert.equal(chooseArrokothLOD({ current: 'high', width: 70 }), 'high');
  assert.equal(chooseArrokothLOD({ current: 'low', width: 70 }), 'low');
  const points = world.decorations.children.find(child => child.isPoints);
  assert.equal(points.geometry.drawRange.count, 1200);
  const prefix = Array.from(points.geometry.attributes.position.array.subarray(0, 1200));
  assert.deepEqual(prefix, Array.from(new Float32Array(distribution(400, 13891).flat())));
  world.update({ ...initial, mobile: true });
  assert.equal(world.status.lod, 'low');
  assert.equal(world.status.points, 400);
  world.update(frame(center.clone().add(new THREE.Vector3(3, 0, 0))));
  assert.equal(world.model, null);
  assert.equal(world.status.active, true);
  world.dispose();
  assert.equal(scene.children.length, 0);
});

test('Low asset failure activates high fallback and late obsolete results are disposed', async () => {
  let lateLow;
  let attempts = 0;
  const scene = new THREE.Scene();
  const world = createKuiperFlightWorld({ scene, loadModel: level => {
    if (level === 'high') return Promise.resolve(geometryFromAsset('high'));
    attempts++;
    if (attempts === 1) return new Promise(resolve => { lateLow = resolve; });
    return Promise.reject(new Error('low unavailable'));
  } });
  world.update(frame());
  await flush();
  world.update(frame(undefined, { active: false }));
  const obsolete = geometryFromAsset('low');
  let disposed = 0;
  obsolete.children[0].geometry.addEventListener('dispose', () => disposed++);
  lateLow(obsolete);
  await flush();
  assert.equal(disposed, 1);
  assert.equal(world.model, null);
  world.update(frame());
  await flush();
  assert.equal(world.status.lod, 'high');
  assert.deepEqual(world.status.failedLevels, ['low']);
  assert.equal(world.model.parent, world.root);
  world.dispose();
});

test('First low-detail failure and high failure can be retried without duplicate requests', async () => {
  let failing = true;
  const requests = [];
  const world = createKuiperFlightWorld({ scene: new THREE.Scene(), loadModel: level => {
    requests.push(level);
    return failing ? Promise.reject(new Error('offline')) : Promise.resolve(geometryFromAsset(level));
  } });
  const options = frame();
  world.update(options);
  await flush();
  assert.equal(world.model, null);
  assert.deepEqual(world.status.failedLevels.sort(), ['high', 'low']);
  world.update(options);
  await flush();
  assert.deepEqual(requests, ['low', 'high']);
  failing = false;
  world.retry();
  await flush();
  assert.equal(world.status.ready, true);
  assert.equal(world.status.failed, false);
  assert.deepEqual(requests, ['low', 'high', 'low', 'high']);
  world.dispose();
});

test('Repeated belt activation releases owned geometry, points and pooled instance buffers', async () => {
  const scene = new THREE.Scene();
  let requests = 0;
  const world = createKuiperFlightWorld({ scene, loadModel: async level => {
    requests++; return geometryFromAsset(level);
  } });
  const position = new THREE.Vector3(-24, 0, 0);
  const far = frame(position, { targetId: 'neptune' });
  let geometryDisposals = 0;
  let instanceDisposals = 0;
  for (let i = 0; i < 20; i++) {
    world.update(far);
    assert.equal(world.status.points, 1200);
    const points = world.decorations.children.find(child => child.isPoints);
    const rocks = world.decorations.children.find(child => child.isInstancedMesh);
    assert.ok(rocks.count <= 6);
    points.geometry.addEventListener('dispose', () => geometryDisposals++);
    rocks.geometry.addEventListener('dispose', () => geometryDisposals++);
    rocks.addEventListener('dispose', () => instanceDisposals++);
    world.update({ ...far, active: false });
    assert.equal(world.decorations.children.length, 0);
    assert.equal(world.root.children.length, 0);
    assert.equal(world.status.points, 0);
  }
  await flush();
  assert.equal(requests, 0);
  assert.equal(geometryDisposals, 40);
  assert.equal(instanceDisposals, 20);
  world.dispose();
});
