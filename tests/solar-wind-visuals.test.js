import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSolarWindVisuals } from '../src/solar-wind-visuals.js';

function fixture({ captureMode = true, mobile = false, aspect = 390 / 844 } = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, aspect, .001, 3000);
  camera.position.set(5.25, .07, .05);
  const visuals = createSolarWindVisuals({ scene, captureMode });
  const snapshot = { enabled: true, fade: 1, flightView: true, mobile, paused: true,
    scanTime: 1.3, height: 844, deltaTime: 1 / 60, sunPosition: [0, 0, 0] };
  function lookAt(target) {
    camera.lookAt(target);
    camera.updateMatrixWorld();
    visuals.update(camera, snapshot);
    return visuals.getState({ samples: true });
  }
  return { scene, camera, visuals, snapshot, lookAt };
}
function batch(visuals, name) { return visuals.group.getObjectByName(name); }
function samplesById(state) {
  return new Map(state.pointIds.map((id, index) => [id, state.positions.slice(index * 3, index * 3 + 3)]));
}
function assertRadialArrows(visuals, name) {
  const arrows = batch(visuals, name);
  const data = arrows.geometry.attributes.position;
  if (arrows.geometry.isInstancedBufferGeometry) {
    const { windHead, windTail, windShape } = arrows.geometry.attributes;
    for (let index = 0; index < arrows.geometry.instanceCount; index++) {
      if (windShape.getX(index) !== 1) continue;
      const tail = new THREE.Vector3().fromBufferAttribute(windTail, index);
      const direction = new THREE.Vector3().fromBufferAttribute(windHead, index).sub(tail).normalize();
      assert.ok(direction.dot(tail.normalize()) > .999999);
    }
    return;
  }
  const tail = new THREE.Vector3(), tip = new THREE.Vector3();
  for (let index = 0; index < arrows.geometry.drawRange.count; index += 6) {
    tail.fromBufferAttribute(data, index);
    tip.fromBufferAttribute(data, index + 1).sub(tail).normalize();
    assert.ok(tip.dot(tail.normalize()) > .999999);
  }
}

test('scan lazily allocates bounded depth-tested batches and disappears without draw calls', () => {
  const { scene, camera, visuals, snapshot } = fixture();
  visuals.update(camera, { ...snapshot, enabled: false, fade: 0 });
  assert.equal(visuals.getState().ready, false);
  assert.equal(visuals.group.children.length, 0);
  camera.lookAt(0, 0, 0);
  visuals.update(camera, snapshot);
  const state = visuals.getState();
  assert.equal(state.geometryIds.length, 4);
  assert.equal(state.drawCalls, 2);
  for (const child of visuals.group.children) {
    assert.equal(child.material.depthTest, true);
    assert.equal(child.material.depthWrite, false);
    assert.equal(child.material.blending, THREE.NormalBlending);
  }
  visuals.update(camera, { ...snapshot, enabled: false, fade: 0 });
  assert.equal(visuals.getState().drawCalls, 0);
  assert.equal(visuals.needsAnimation, false);
  assert.equal(scene.children.filter(child => child.name === 'solar-wind-scan').length, 1);
  visuals.dispose();
});

test('portrait view finds radial arrows toward and away from the Sun at both quality budgets', () => {
  for (const mobile of [false, true]) {
    const { visuals, lookAt } = fixture({ mobile });
    for (const target of [new THREE.Vector3(), new THREE.Vector3(10.25, .07, .05)]) {
      const state = lookAt(target);
      assert.ok(state.arrowCount >= 3, JSON.stringify(state));
      assert.ok(state.arrowCount <= (mobile ? 5 : 8));
      assert.equal(state.drawCalls, 2);
      assertRadialArrows(visuals, 'solar-wind-local-arrows');
    }
    visuals.dispose();
  }
});

test('fixed-phase particle identities stay in world coordinates across rotation, cells and tiers', () => {
  const { camera, visuals, snapshot, lookAt } = fixture();
  const first = lookAt(new THREE.Vector3());
  const initial = samplesById(first);
  camera.lookAt(10.25, .07, .05);
  visuals.update(camera, snapshot);
  assert.deepEqual(samplesById(visuals.getState({ samples: true })), initial);
  assert.equal(visuals.getState().cellRebuilds, first.cellRebuilds);
  camera.position.x += .8;
  visuals.update(camera, snapshot);
  const moved = samplesById(visuals.getState({ samples: true }));
  let common = 0;
  for (const [id, position] of moved) {
    if (!initial.has(id)) continue;
    common++;
    assert.deepEqual(position, initial.get(id));
  }
  assert.ok(common > 10);
  snapshot.mobile = true;
  visuals.update(camera, snapshot);
  const standard = samplesById(visuals.getState({ samples: true }));
  for (const [id, position] of standard) assert.deepEqual(position, moved.get(id));
  assert.ok(visuals.getState().pointCount <= 240);
  visuals.dispose();
});

test('lower quality applies its arrow limit immediately and reuses resources through repeated modes', () => {
  const { camera, visuals, snapshot, lookAt } = fixture({ captureMode: false, aspect: 1.6 });
  lookAt(new THREE.Vector3());
  const original = visuals.getState();
  assert.ok(original.arrowCount > 5);
  snapshot.mobile = true;
  snapshot.deltaTime = 0;
  visuals.update(camera, snapshot);
  assert.ok(visuals.getState().arrowCount <= 5);
  for (let iteration = 0; iteration < 20; iteration++) {
    snapshot.overviewActive = true;
    camera.position.set(0, 80, 32);
    camera.lookAt(0, 0, 0);
    visuals.update(camera, snapshot);
    assert.ok(visuals.getState().drawCalls <= 2);
    assert.equal(visuals.getState().fieldVertices, 3 * 95 * 2);
    assertRadialArrows(visuals, 'solar-wind-overview-markers');
    snapshot.showField = false;
    visuals.update(camera, snapshot);
    assert.equal(visuals.getState().fieldVertices, 0);
    assert.equal(visuals.getState().drawCalls, 1);
    snapshot.overviewActive = false;
    snapshot.showField = true;
    camera.position.set(5.25, .07, .05);
    camera.lookAt(0, 0, 0);
    visuals.update(camera, snapshot);
    const state = visuals.getState();
    assert.deepEqual(state.geometryIds, original.geometryIds);
    assert.deepEqual(state.materialIds, original.materialIds);
  }
  visuals.dispose();
});

test('reduced motion updates visible slots immediately and disposal releases each resource once', () => {
  const { visuals, camera, snapshot, lookAt } = fixture({ captureMode: false });
  lookAt(new THREE.Vector3());
  camera.lookAt(10.25, .07, .05);
  snapshot.reduceMotion = true;
  snapshot.deltaTime = 0;
  visuals.update(camera, snapshot);
  assert.ok(visuals.getState().arrowCount > 0);
  assert.equal(visuals.needsAnimation, false);
  let geometryDisposals = 0, materialDisposals = 0;
  for (const child of visuals.group.children) {
    child.geometry.addEventListener('dispose', () => geometryDisposals++);
    child.material.addEventListener('dispose', () => materialDisposals++);
  }
  visuals.dispose(); visuals.dispose();
  visuals.update(camera, snapshot);
  assert.equal(geometryDisposals, 4);
  assert.equal(materialDisposals, 4);
  assert.equal(visuals.group.parent, null);
  assert.equal(visuals.getState().visible, false);
  assert.equal(visuals.getState().drawCalls, 0);
});


test('standard-quality moving-camera fades never borrow inactive desktop arrow slots', () => {
  const { camera, visuals, snapshot } = fixture({ captureMode: false, mobile: true, aspect: 844 / 390 });
  snapshot.height = 390;
  for (let frame = 0; frame < 120; frame++) {
    camera.position.set(5.25 + Math.sin(frame / 6) * .6, .07, .05);
    camera.lookAt(5.25 + Math.cos(frame / 8) * 5, .07, Math.sin(frame / 8) * 5);
    camera.updateMatrixWorld();
    visuals.update(camera, snapshot);
    assert.ok(visuals.getState().arrowCount <= 5, `frame ${frame}: ${visuals.getState().arrowCount}`);
  }
  visuals.dispose();
});

test('overview particles move radially with the shared clock and keep phase through field toggles', () => {
  const { camera, visuals, snapshot } = fixture();
  camera.position.set(0, 80, 32); camera.lookAt(0, 0, 0);
  snapshot.overviewActive = true;
  snapshot.paused = false;
  visuals.update(camera, snapshot);
  const before = visuals.getState({ samples: true });
  const first = samplesById(before);
  assert.ok(before.overviewPointCount > 20 && before.overviewPointCount <= 48);
  assert.equal(visuals.needsAnimation, true);
  snapshot.showField = false;
  visuals.update(camera, snapshot);
  assert.equal(visuals.getState().drawCalls, 1);
  assert.deepEqual(samplesById(visuals.getState({ samples: true })), first);
  snapshot.scanTime += .02;
  visuals.update(camera, snapshot);
  let moved = 0;
  for (const [id, position] of samplesById(visuals.getState({ samples: true }))) {
    if (!first.has(id)) continue;
    const initial = first.get(id);
    const initialRadius = Math.hypot(...initial), nextRadius = Math.hypot(...position);
    if (nextRadius < initialRadius) continue; // Period reset can occur in this fixed time window.
    assert.ok(nextRadius - initialRadius > .009);
    moved++;
  }
  assert.ok(moved > 16);
  snapshot.paused = true;
  visuals.update(camera, snapshot);
  assert.equal(visuals.needsAnimation, false);
  const paused = samplesById(visuals.getState({ samples: true }));
  camera.position.x += 3; camera.lookAt(0, 0, 0);
  visuals.update(camera, snapshot);
  assert.deepEqual(samplesById(visuals.getState({ samples: true })), paused);
  visuals.dispose();
});

test('motion transitions keep flight and overview mutually exclusive within the two-draw budget', () => {
  const { camera, visuals, snapshot } = fixture({ captureMode: false });
  camera.lookAt(0, 0, 0); snapshot.paused = false;
  visuals.update(camera, snapshot);
  const ids = visuals.getState().geometryIds;
  for (let cycle = 0; cycle < 5; cycle++) {
    snapshot.overviewActive = !snapshot.overviewActive;
    for (let frame = 0; frame < 18; frame++) {
      visuals.update(camera, snapshot);
      assert.ok(visuals.getState().drawCalls <= 2);
      assert.deepEqual(visuals.getState().geometryIds, ids);
    }
    assert.equal(visuals.getState().mode, snapshot.overviewActive ? 'overview' : 'flight');
  }
  visuals.dispose();
});

test('flight streak cohorts stay inside instance budgets and retain seeded palettes across zoom', () => {
  for (const mobile of [false, true]) {
    const { camera, visuals, snapshot, lookAt } = fixture({ mobile, aspect: 1.6 });
    const first = lookAt(new THREE.Vector3());
    assert.ok(first.pointCount <= (mobile ? 240 : 480));
    assert.ok(first.trailCount <= (mobile ? 80 : 160));
    assert.ok(first.longTrailCount <= (mobile ? 4 : 12));
    const particles = batch(visuals, 'solar-wind-particles');
    const palettes = Array.from(particles.geometry.attributes.windPalette.array.slice(0, first.pointCount));
    assert.ok(palettes.includes(0) && palettes.includes(1));
    camera.fov = 65;
    camera.updateProjectionMatrix();
    visuals.update(camera, snapshot);
    const after = visuals.getState({ samples: true });
    assert.deepEqual(after.pointIds, first.pointIds);
    assert.deepEqual(after.positions, first.positions);
    assert.deepEqual(Array.from(particles.geometry.attributes.windPalette.array.slice(0, after.pointCount)), palettes);
    visuals.dispose();
  }
});

test('filled flight arrows honor CSS spacing, projected size and blocked HUD regions', () => {
  const { camera, visuals, snapshot, lookAt } = fixture({ aspect: 1.6 });
  snapshot.width = 1350.4;
  lookAt(new THREE.Vector3());
  const arrows = batch(visuals, 'solar-wind-local-arrows');
  assert.equal(arrows.geometry.isInstancedBufferGeometry, true);
  const readCenters = () => {
    const result = [];
    const { windHead, windTail } = arrows.geometry.attributes;
    for (let index = 0; index < arrows.geometry.instanceCount; index++) {
      const head = new THREE.Vector3().fromBufferAttribute(windHead, index).project(camera);
      const tail = new THREE.Vector3().fromBufferAttribute(windTail, index).project(camera);
      const length = Math.hypot((head.x - tail.x) * snapshot.width / 2,
        (head.y - tail.y) * snapshot.height / 2);
      assert.ok(length <= 12.1 && length >= 5.9, `length=${length}`);
      result.push({ x: ((head.x + tail.x) * .25 + .5) * snapshot.width,
        y: (.5 - (head.y + tail.y) * .25) * snapshot.height });
    }
    return result;
  };
  const centers = readCenters();
  assert.ok(centers.length >= 3);
  for (let a = 0; a < centers.length; a++) for (let b = a + 1; b < centers.length; b++) {
    assert.ok(Math.hypot(centers[a].x - centers[b].x, centers[a].y - centers[b].y) >= 63.9);
  }
  const blocked = { left: centers[0].x - 24, top: centers[0].y - 24,
    right: centers[0].x + 24, bottom: centers[0].y + 24 };
  snapshot.blockedRects = [blocked];
  visuals.update(camera, snapshot);
  for (const center of readCenters()) {
    assert.ok(center.x < blocked.left - 9.9 || center.x > blocked.right + 9.9 ||
      center.y < blocked.top - 9.9 || center.y > blocked.bottom + 9.9);
  }
  visuals.dispose();
});
