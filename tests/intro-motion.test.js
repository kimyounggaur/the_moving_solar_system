import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createIntroMotion, INTRO_CRATER, projectIntroMoon, sampleIntroCommon } from '../src/intro-motion.js';

const close = (a, b, epsilon = 0.001) => assert.ok(Math.abs(a - b) <= epsilon, `${a} differs from ${b}`);

test('original image-space crater first frame and B vista stay deterministic', () => {
  assert.deepEqual([INTRO_CRATER.u * 2048, INTRO_CRATER.row * 1024], [971, 219]);
  const first = sampleIntroCommon(-20, 1280, 720), last = sampleIntroCommon(8000, 1280, 720);
  close(first.anchor.x / 1280, .67); close(first.anchor.y / 720, .60);
  assert.equal(first.dither, .5);
  close(last.center.x / 1280, .865); close(last.center.y / 720, .845);
  assert.equal(last.dither, 0);
  assert.deepEqual(sampleIntroCommon(20000, 1280, 720), last);
  const panel = { left: 0, right: 320, top: 140, bottom: 568 };
  assert.ok(sampleIntroCommon(0, 320, 568, panel).anchor.y < panel.top);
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
  const final = motion.render({ commonMs, route: 'pilot', branchMs: 700, landing });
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


test('close phone horizon stays live even when the complete disc straddles the camera plane', () => {
  const renderer = { domElement: { clientWidth:390, clientHeight:844 },
    debug: { onShaderError:null }, getContext:()=>({isContextLost:()=>false}), getRenderTarget:()=>null,
    getPixelRatio:()=>1, render:()=>{} };
  const motion = createIntroMotion({renderer, texture:new THREE.Texture({width:2048,height:1024})});
  const panelRect = {left:24,right:366,top:436,bottom:820};
  for (const ms of [2050,2100,2300,2500,2750,3000,3300,4900,8000]) {
    const at = motion.render({commonMs:ms,spinMs:ms,panelRect,allowDegrade:false});
    assert.ok(at && Number.isFinite(at.center.x)&&Number.isFinite(at.center.y)&&Number.isFinite(at.diameter));
    if (ms===2300) assert.ok(at.clipped&&Number.isFinite(at.horizonY));
  }
  motion.dispose();
});
