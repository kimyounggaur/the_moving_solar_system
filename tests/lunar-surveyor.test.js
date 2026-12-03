import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createLunarSurveyor } from '../src/lunar-surveyor.mjs';

const tick = () => new Promise(resolve => setImmediate(resolve));

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function model(name) {
  const scene = new THREE.Group();
  scene.name = name;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  scene.add(mesh);
  if (name === 'exterior-near') {
    const socket = new THREE.Object3D();
    socket.name = 'OpticalSocket';
    scene.add(socket);
  }
  const animations = [];
  if (name === 'optical-pod') {
    const hinge = new THREE.Object3D();
    hinge.name = 'CoverHinge';
    const shutter = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    shutter.name = 'Shutter';
    shutter.morphTargetInfluences = [0];
    scene.add(hinge, shutter);
    const angle = 74 * Math.PI / 180;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), angle).toArray();
    animations.push(
      new THREE.AnimationClip('OpticalOpen', .22, [new THREE.QuaternionKeyframeTrack('CoverHinge.quaternion', [0, .22], [0, 0, 0, 1, ...q])]),
      new THREE.AnimationClip('OpticalClose', .18, [new THREE.QuaternionKeyframeTrack('CoverHinge.quaternion', [0, .18], [...q, 0, 0, 0, 1])]),
      new THREE.AnimationClip('OpticalShutter', .09, [new THREE.NumberKeyframeTrack('Shutter.morphTargetInfluences', [0, .03, .045, .09], [0, 1, 1, 0])]),
    );
  }
  return { scene, animations, mesh };
}

function mount(options = {}) {
  const attitude = new THREE.Group();
  const legacy = new THREE.Group();
  attitude.add(legacy);
  let ports = true, changes = 0;
  const calls = [], models = new Map();
  const ship = createLunarSurveyor({
    attitude, legacyModel: [legacy],
    thrusters: { setPortsVisible(visible) { ports = visible; } },
    onChange() { changes++; },
    assetLoader(name) {
      calls.push(name);
      const asset = model(name);
      models.set(name, asset);
      return Promise.resolve(asset);
    },
    ...options,
  });
  return { ship, attitude, legacy, calls, models, get ports() { return ports; }, get changes() { return changes; } };
}

test('asset requests follow publication and mode; the loaded equivalent replaces hull and nozzles atomically', async () => {
  const h = mount({ deferAssets: true });
  h.ship.setMode(1);
  assert.equal(h.calls.length, 0);
  h.ship.startAssets();
  assert.deepEqual(h.calls, ['cockpit']);
  await tick();
  assert.equal(h.ship.cockpitReady, true);
  h.ship.setMode(2);
  assert.equal(h.legacy.visible, true);
  assert.equal(h.ports, true);
  await tick();
  assert.deepEqual(h.calls, ['cockpit', 'exterior-near', 'optical-pod']);
  assert.equal(h.legacy.visible, false);
  assert.equal(h.ports, false);
  const near = h.models.get('exterior-near').scene;
  assert.equal(near.getObjectByName('OpticalSocket').children[0].name, 'optical-pod');
  assert.equal(near.parent, h.attitude);
  h.ship.setMode(3);
  assert.equal(near.parent, null);
  assert.equal(h.legacy.visible, true);
  await tick();
  assert.equal(h.models.get('exterior-far').scene.parent, h.attitude);
  h.ship.setMode(4);
  assert.equal(h.attitude.children.length, 1);
  assert.equal(h.legacy.visible, true);
  h.ship.setMode(2);
  assert.equal(h.calls.length, 4);
  assert.equal(near.parent, h.attitude);
  h.ship.dispose();
});

test('late assets for another mode or disposed view never attach and late resources are released', async () => {
  const near = deferred(), optic = deferred();
  const h = mount({ assetLoader: name => name === 'exterior-near' ? near.promise : optic.promise });
  h.ship.setMode(2);
  h.ship.setMode(4);
  const exterior = model('exterior-near'), pod = model('optical-pod');
  let disposed = 0;
  exterior.mesh.geometry.addEventListener('dispose', () => disposed++);
  pod.mesh.geometry.addEventListener('dispose', () => disposed++);
  near.resolve(exterior);
  h.ship.dispose();
  optic.resolve(pod);
  await tick();
  assert.equal(disposed, 2);
  assert.equal(h.attitude.children.length, 1);
  assert.equal(h.changes, 0);
});

test('an old pending near model cannot replace a newer selected far model', async () => {
  const near = deferred(), optic = deferred();
  const far = model('exterior-far');
  const h = mount({
    assetLoader(name) {
      if (name === 'exterior-near') return near.promise;
      if (name === 'optical-pod') return optic.promise;
      return Promise.resolve(far);
    },
  });
  h.ship.setMode(2);
  h.ship.setMode(3);
  await tick();
  assert.equal(far.scene.parent, h.attitude);
  const exterior = model('exterior-near');
  near.resolve(exterior);
  optic.resolve(model('optical-pod'));
  await tick();
  assert.equal(exterior.scene.parent, null);
  assert.equal(far.scene.parent, h.attitude);
  h.ship.setMode(2);
  assert.equal(exterior.scene.parent, h.attitude);
  assert.equal(far.scene.parent, null);
  h.ship.dispose();
});

test('pod failure releases its completed exterior and preserves the old visual', async () => {
  const exterior = model('exterior-near');
  let disposed = false;
  exterior.mesh.geometry.addEventListener('dispose', () => disposed = true);
  const h = mount({ assetLoader: name => name === 'exterior-near' ? Promise.resolve(exterior) : Promise.reject(Error('404')) });
  h.ship.setMode(2);
  await tick();
  assert.equal(disposed, true);
  assert.equal(h.ports, true);
  assert.equal(h.legacy.visible, true);
  assert.equal(h.attitude.children.length, 1);
  h.ship.dispose();
});

test('optical animation follows successful shutter events, interruption and reduced motion', async () => {
  const h = mount();
  h.ship.setMode(2);
  await tick();
  const scene = h.models.get('optical-pod').scene;
  const hinge = scene.getObjectByName('CoverHinge');
  const blades = scene.getObjectByName('Shutter');
  const start = performance.now();
  h.ship.shutter(start);
  h.ship.update(start + 30);
  assert.equal(blades.morphTargetInfluences[0], 0);
  h.ship.setOptical(true);
  h.ship.update(performance.now() + 250);
  assert.ok(Math.abs(hinge.rotation.x - 74 * Math.PI / 180) < .001);
  const captured = performance.now();
  h.ship.shutter(captured);
  h.ship.update(captured + 35);
  assert.equal(blades.morphTargetInfluences[0], 1);
  h.ship.update(captured + 100);
  assert.equal(blades.morphTargetInfluences[0], 0);
  h.ship.setOptical(false);
  h.ship.update(performance.now() + 200);
  assert.ok(Math.abs(hinge.rotation.x) < .001);
  h.ship.dispose();

  const reduced = mount({ reduceMotion: true });
  reduced.ship.setMode(2);
  await tick();
  reduced.ship.setOptical(true);
  const reducedHinge = reduced.models.get('optical-pod').scene.getObjectByName('CoverHinge');
  assert.ok(Math.abs(reducedHinge.rotation.x - 74 * Math.PI / 180) < .001);
  assert.equal(reduced.ship.decorationAnimating, false);
  reduced.ship.dispose();
});

test('foreground has a fixed safe window and restores render settings on success and failure', async () => {
  const h = mount();
  h.ship.setMode(1);
  await tick();
  let draws = 0;
  const renderer = {
    autoClear: true, info: { autoReset: true }, toneMappingExposure: .8,
    getContext() { return { isContextLost: () => false }; },
    clearDepth() { assert.equal(this.autoClear, false); },
    render(scene, camera) {
      assert.equal(this.info.autoReset, false);
      assert.equal(camera.aspect, 16 / 9);
      assert.equal(camera.fov, 50);
      assert.ok(scene.getObjectByName('cockpit'));
      draws++;
    },
  };
  assert.equal(h.ship.renderCockpit(renderer), true);
  assert.equal(draws, 1);
  assert.deepEqual([renderer.autoClear, renderer.info.autoReset, renderer.toneMappingExposure], [true, true, .8]);
  renderer.render = () => { throw Error('lost'); };
  assert.equal(h.ship.renderCockpit(renderer), false);
  assert.equal(h.ship.cockpitReady, false);
  assert.deepEqual([renderer.autoClear, renderer.info.autoReset, renderer.toneMappingExposure], [true, true, .8]);
  h.ship.setMode(4);
  assert.equal(h.ship.renderCockpit(renderer), false);
  h.ship.dispose();
});


test('sustained frame pressure downgrades near and pod materials once and disposes only obsolete data', async () => {
  const near = model('exterior-near'), pod = model('optical-pod'), far = model('exterior-far');
  const standard = near.mesh.material;
  const geometry = near.mesh.geometry;
  const duplicate = new THREE.Mesh(geometry, standard);
  near.scene.add(duplicate);
  let oldMaterialDisposals = 0, mapDisposals = 0, normalDisposals = 0;
  const albedo = new THREE.Texture();
  const normal = new THREE.Texture();
  standard.map = albedo;
  standard.normalMap = normal;
  standard.addEventListener('dispose', () => oldMaterialDisposals++);
  albedo.addEventListener('dispose', () => mapDisposals++);
  normal.addEventListener('dispose', () => normalDisposals++);
  const h = mount({ assetLoader: name => Promise.resolve({
    'exterior-near': near, 'optical-pod': pod, 'exterior-far': far,
  }[name]) });
  h.ship.setMode(2);
  await tick();
  let now = performance.now();
  const frames = gaps => { for (const gap of gaps) h.ship.update(now += gap); };
  frames(Array(20).fill(16.7));
  frames([90, 16.7, 85, ...Array(15).fill(16.7)]);
  assert.equal(h.ship.materialQuality, 'full');
  frames([500, ...Array(8).fill(80), ...Array(11).fill(80)]);
  assert.equal(h.ship.materialQuality, 'full', 'startup and windows must complete');
  frames([80]);
  assert.equal(h.ship.materialQuality, 'economy');
  const economy = near.mesh.material;
  assert.equal(economy.isMeshLambertMaterial, true);
  assert.equal(economy.map, albedo);
  assert.equal(economy.normalMap, null);
  assert.equal(duplicate.material, economy);
  assert.equal(near.mesh.geometry, geometry);
  assert.equal(pod.mesh.material.isMeshLambertMaterial, true);
  assert.equal(near.scene.getObjectByName('OpticalSocket').children[0], pod.scene);
  assert.deepEqual([oldMaterialDisposals, mapDisposals, normalDisposals], [1, 0, 1]);

  frames(Array(60).fill(16.7));
  h.ship.setMode(3);
  await tick();
  assert.equal(far.mesh.material.isMeshStandardMaterial, true);
  h.ship.setMode(2);
  assert.equal(near.mesh.material, economy);
  h.ship.dispose();
  assert.deepEqual([oldMaterialDisposals, mapDisposals, normalDisposals], [1, 1, 1]);
});
