import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createIntroMotion, INTRO_CRATER, projectIntroMoon, sampleIntroCommon } from '../src/intro-motion.js';

const close = (a, b, epsilon = 0.001) => assert.ok(Math.abs(a - b) <= epsilon, `${a} differs from ${b}`);

test('image-space crater, independent clock and portrait anchors survive resizing and large type', () => {
  assert.deepEqual([INTRO_CRATER.u * 2048, INTRO_CRATER.row * 1024], [971, 219]);
  const first = sampleIntroCommon(-20, 1280, 720), last = sampleIntroCommon(3600, 1280, 720);
  close(first.anchor.x / 1280, .67); close(first.radius / 1280, .88);
  close(last.anchor.y / 720, .48); close(last.radius / 1280, .43);
  assert.deepEqual(sampleIntroCommon(20000, 1280, 720), last);
  const panel = { left: 0, right: 320, top: 140, bottom: 568 };
  assert.ok(sampleIntroCommon(3600, 320, 568, panel).anchor.y < panel.top);
  let prev = sampleIntroCommon(0, 320, 568, panel);
  for (let ms = 10; ms <= 3600; ms += 10) {
    const next = sampleIntroCommon(ms, 320, 568, panel);
    assert.ok(next.radius <= prev.radius);
    assert.ok(Math.hypot(next.anchor.x - prev.anchor.x, next.anchor.y - prev.anchor.y) < 1);
    prev = next;
  }
});

test('horizontal limb extent agrees with sampled tangents even with an off-axis center and shifted frustum', () => {
  const width = 390, height = 844, camera = new THREE.PerspectiveCamera(50, width / height, .01, 100);
  camera.position.set(1, 2, 8); camera.rotation.set(.02, -.11, .045);
  camera.setViewOffset(width * 2, height, width * .35, 0, width, height);
  camera.updateMatrixWorld();
  const world = new THREE.Vector3(.65, 1.4, .55), r = .83;
  const measured = projectIntroMoon(camera, world, r, width, height);
  const cameraCenter = world.clone().applyMatrix4(camera.matrixWorldInverse);
  let left = Infinity, right = -Infinity;
  for (let i = 0; i < 4096; i++) {
    const t = Math.PI * i / 2048;
    const point = cameraCenter.clone().add(new THREE.Vector3(r * Math.cos(t), 0, r * Math.sin(t)));
    point.applyMatrix4(camera.projectionMatrix);
    const x = width * (point.x + 1) / 2;
    left = Math.min(x, left); right = Math.max(x, right);
  }
  close(measured.diameter, right - left);
  close(measured.center.x, (world.clone().project(camera).x + 1) * width / 2);
  assert.equal(projectIntroMoon(camera, camera.position, r, width, height), null);
});

test('branch starts at the frozen pose, preserves shared texture and matches a live off-center lunar disc', () => {
  const texture = new THREE.Texture({ width: 2048, height: 1024 });
  const renderer = {
    domElement: { clientWidth: 1280, clientHeight: 720 }, debug: { onShaderError: null },
    getContext: () => ({ isContextLost: () => false }), getRenderTarget: () => null,
    getPixelRatio: () => 2, render: () => {},
  };
  let disposed = false;
  texture.addEventListener('dispose', () => { disposed = true; });
  const motion = createIntroMotion({ renderer, texture });
  const commonMs = 1750, common = motion.render({ commonMs });
  const landing = { center: { x: 615, y: 341 }, diameter: common.diameter / 3, fov: 50 };
  assert.deepEqual(motion.render({ commonMs, route: 'pilot', branchMs: 0, landing }), common);
  assert.deepEqual(motion.render({ commonMs, route: 'survey', branchMs: 100 }), common);
  const final = motion.render({ commonMs, route: 'pilot', branchMs: 600, landing });
  close(final.center.x, landing.center.x); close(final.center.y, landing.center.y);
  close(final.diameter, landing.diameter); close(final.fov, landing.fov);
  const reticle = motion.render({ commonMs, route: 'survey', branchMs: 600 });
  close(reticle.anchor.x / 1280, .52); close(reticle.anchor.y / 720, .48);
  motion.dispose();
  assert.equal(disposed, false);
});

test('slow-frame resolution and failed shaders restore the main render target and debug handler', () => {
  const sharedTarget = {}, originalError = () => {};
  let target = sharedTarget, throwShaderError = false;
  const renderer = {
    domElement: { clientWidth: 390, clientHeight: 844 },
    debug: { onShaderError: originalError }, getContext: () => ({ isContextLost: () => false }),
    getRenderTarget: () => target, setRenderTarget: next => { target = next; }, getPixelRatio: () => 2,
    render() { if (throwShaderError) this.debug.onShaderError(); },
  };
  const texture = new THREE.Texture({ width: 2048, height: 1024 });
  const motion = createIntroMotion({ renderer, texture });
  for (let at = 0; at <= 600; at += 60) motion.render({ commonMs: at });
  assert.equal(motion.render({ commonMs: 620 }).quality, 'economy');
  assert.equal(target, sharedTarget);
  assert.equal(renderer.debug.onShaderError, originalError);
  throwShaderError = true;
  assert.throws(() => motion.render({ commonMs: 645 }), /셰이더/);
  assert.equal(target, sharedTarget);
  assert.equal(renderer.debug.onShaderError, originalError);
  motion.dispose();
});
