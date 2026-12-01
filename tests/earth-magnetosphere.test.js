import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  MAGNETOSPHERE_CONFIG, createMagnetosphereFrame, updateMagnetosphereFrame, magnetopauseRadius,
  magnetosphereTailFade, createMagnetospherePaths, createMagnetosphereParticles,
  sampleMagnetospherePath, sampleMagnetosphereParticle,
} from '../src/earth-magnetosphere-model.js';
import { createEarthMagnetosphereVisuals } from '../src/earth-magnetosphere-visuals.js';

function close(a, b, tolerance = 1e-9) { assert.ok(Math.abs(a - b) < tolerance, `${a} != ${b}`); }

function assertOutside(point) {
  assert.ok(Math.hypot(point.x, point.y, point.z) > 1, 'flow intersects Earth');
  if (point.x >= MAGNETOSPHERE_CONFIG.nose && point.x <= MAGNETOSPHERE_CONFIG.tail) {
    assert.ok(Math.hypot(point.y, point.z) - magnetopauseRadius(point.x) >= MAGNETOSPHERE_CONFIG.minimumGap,
      `flow intersects the boundary at x=${point.x}`);
  }
}

test('Earth frame follows the anti-solar direction at four orbital phases and keeps a continuous orthonormal basis', () => {
  const frame = createMagnetosphereFrame();
  const sun = new THREE.Vector3(1, .3, -.4);
  for (let index = 0; index < 4; index++) {
    const angle = index * Math.PI / 2;
    const earth = sun.clone().add(new THREE.Vector3(Math.cos(angle) * 5, 0, Math.sin(angle) * 5));
    assert.equal(updateMagnetosphereFrame(frame, earth, sun, .05), true);
    assert.ok(frame.xAxis.dot(earth.clone().sub(sun).normalize()) > .999999999);
    close(frame.xAxis.dot(frame.yAxis), 0);
    close(frame.xAxis.dot(frame.zAxis), 0);
    close(frame.yAxis.dot(frame.zAxis), 0);
    close(frame.xAxis.clone().cross(frame.yAxis).dot(frame.zAxis), 1);
    assert.ok(frame.yAxis.y > .999999);
    assert.ok(frame.position.distanceTo(earth) < 1e-12);
    assert.ok(new THREE.Vector3(1, 0, 0).applyQuaternion(frame.quaternion).distanceTo(frame.xAxis) < 1e-12);
  }
  for (const earth of [[0, 2, 0], [1e-10, 2, 0], [0, -2, 0]]) {
    assert.equal(updateMagnetosphereFrame(frame, earth, [0, 0, 0], .05), true);
    assert.ok(frame.quaternion.toArray().every(Number.isFinite));
    close(frame.yAxis.length(), 1);
  }
  const saved = [...frame.position.toArray(), ...frame.quaternion.toArray(), frame.radius];
  assert.equal(updateMagnetosphereFrame(frame, [NaN, 0, 0], sun, .05), false);
  assert.equal(updateMagnetosphereFrame(frame, sun, sun, .05), false);
  assert.equal(updateMagnetosphereFrame(frame, [0, 2, 0], sun, 0), false);
  assert.deepEqual([...frame.position.toArray(), ...frame.quaternion.toArray(), frame.radius], saved);
});

test('magnetopause profile remains bounded and fades into an open anti-solar tail', () => {
  const x = [-3.2, -2.6, -1.3, 0, 3, 8, 13, 18];
  const r = [0, 1.8, 2.8, 3.4, 3.6, 3.55, 3.25, 3];
  for (let index = 0; index < x.length; index++) close(magnetopauseRadius(x[index]), r[index]);
  for (let index = 0; index < 10000; index++) {
    const radius = magnetopauseRadius(-4 + index * .0023);
    assert.ok(radius >= 0 && radius <= 3.6);
  }
  close(magnetosphereTailFade(12), 1);
  close(magnetosphereTailFade(18), 0);
  close(magnetopauseRadius(20), 3);
});

test('fixed arc-length paths and the complete moving tail segments stay outside Earth and magnetopause', () => {
  const paths = createMagnetospherePaths();
  assert.equal(paths.length, 8);
  const point = {}, tail = {}, sample = {};
  for (const path of paths) {
    for (let index = 1; index < path.lengths.length; index++) assert.ok(path.lengths[index] > path.lengths[index - 1]);
    let previousX = -Infinity;
    for (let index = 0; index <= 1000; index++) {
      sampleMagnetospherePath(point, path, index / 1000);
      assert.ok(point.x > previousX);
      assertOutside(point);
      previousX = point.x;
    }
  }
  const particles = createMagnetosphereParticles(paths);
  for (const particle of particles) for (let time = 0; time < 12; time += .27) {
    sampleMagnetosphereParticle(sample, particle, time, tail);
    assert.ok(sample.tailX <= sample.x);
    assertOutside(sample);
    for (let part = 0; part <= 10; part++) {
      const t = part / 10;
      point.x = sample.tailX + (sample.x - sample.tailX) * t;
      point.y = sample.tailY + (sample.y - sample.tailY) * t;
      point.z = sample.tailZ + (sample.z - sample.tailZ) * t;
      assertOutside(point);
    }
    assert.ok(sample.alpha >= 0 && sample.alpha <= .65);
  }
});

test('quality tiers share deterministic path IDs, phases and positions with bounded cardinality', () => {
  const paths = createMagnetospherePaths();
  const high = createMagnetosphereParticles(paths), standard = createMagnetosphereParticles(paths, true);
  assert.equal(high.length, 48);
  assert.equal(standard.length, 24);
  for (const particle of standard) {
    const same = high.find(item => item.id === particle.id);
    assert.deepEqual(sampleMagnetosphereParticle({}, particle, 4.25), sampleMagnetosphereParticle({}, same, 4.25));
  }
  assert.equal(high.filter(item => item.palette === 1).length, 12);
});

function fixture() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1.6, .001, 100);
  camera.position.set(5.35, .25, .9);
  camera.lookAt(5.35, 0, 0);
  const visuals = createEarthMagnetosphereVisuals({ scene });
  const snapshot = { active: true, localTime: 2, paused: false, mobile: false,
    quality: 'high', width: 960, height: 600, earthPosition: [5, 0, 0], sunPosition: [0, 0, 0], earthRadius: .05 };
  return { scene, camera, visuals, snapshot };
}

test('magnetosphere resources are lazy, bounded to two draws, shared across repeated toggles and disposed once', () => {
  const { scene, camera, visuals, snapshot } = fixture();
  visuals.update(camera, { ...snapshot, active: false });
  assert.equal(visuals.getState().ready, false);
  assert.equal(visuals.getState().drawCalls, 0);
  assert.equal(visuals.group.children.length, 0);
  visuals.update(camera, snapshot);
  const first = visuals.getState({ samples: true });
  assert.equal(first.drawCalls, 2);
  assert.ok(first.pointCount <= 48 && first.pointCount >= 40);
  assert.ok(first.arrowCount <= 6);
  assert.equal(first.geometryIds.length, 2);
  for (const child of visuals.group.children) {
    assert.equal(child.material.depthTest, true);
    assert.equal(child.material.depthWrite, false);
  }
  for (let index = 0; index < 20; index++) {
    visuals.update(camera, { ...snapshot, active: false });
    assert.equal(visuals.needsAnimation, false);
    assert.equal(visuals.getState().drawCalls, 0);
    visuals.update(camera, { ...snapshot, mobile: index % 2 === 0, quality: index % 2 === 0 ? 'standard' : 'high' });
    const state = visuals.getState();
    assert.deepEqual(state.geometryIds, first.geometryIds);
    assert.deepEqual(state.materialIds, first.materialIds);
    assert.ok(state.pointCount <= (index % 2 === 0 ? 24 : 48));
    assert.ok(state.arrowCount <= (index % 2 === 0 ? 4 : 6));
    assert.equal(state.drawCalls, 2);
  }
  visuals.update(camera, { ...snapshot, paused: true });
  const paused = visuals.getState({ samples: true });
  assert.equal(visuals.needsAnimation, false);
  visuals.update(camera, { ...snapshot, paused: true });
  assert.deepEqual(visuals.getState({ samples: true }).positions, paused.positions);
  visuals.update(camera, { ...snapshot, localTime: 2.5 });
  assert.notDeepEqual(visuals.getState({ samples: true }).positions, paused.positions);
  let disposed = 0;
  for (const child of visuals.group.children) for (const resource of [child.geometry, child.material]) {
    resource.addEventListener('dispose', () => disposed++);
  }
  visuals.dispose(); visuals.dispose();
  assert.equal(disposed, 4);
  assert.equal(scene.children.includes(visuals.group), false);
  assert.equal(visuals.getState().drawCalls, 0);
});

test('invalid frames retain the last good Earth transform and the first invalid update allocates no batches', () => {
  const { camera, visuals, snapshot } = fixture();
  visuals.update(camera, { ...snapshot, earthPosition: [NaN, 0, 0] });
  assert.equal(visuals.getState().ready, false);
  assert.equal(visuals.getState().drawCalls, 0);
  visuals.update(camera, snapshot);
  const position = visuals.group.position.toArray();
  visuals.update(camera, { ...snapshot, sunPosition: snapshot.earthPosition });
  assert.deepEqual(visuals.group.position.toArray(), position);
  assert.equal(visuals.getState().invalidFrames, 2);
});
