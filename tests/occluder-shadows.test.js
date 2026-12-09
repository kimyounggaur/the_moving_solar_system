import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attachOccluderShadows, createOccluderUniforms, occludersLit, sphereLit, OCCLUDER_SHADOW_GLSL } from '../src/occluder-shadows.js';

const near = (actual, expected, tolerance, label = '') => assert.ok(Math.abs(actual - expected) <= tolerance, `${label} ${actual} ≠ ${expected} (±${tolerance})`);

test('공 하나의 그림자', () => {
  const io = [8.8375, 0, 0], r = 0.0325;
  assert.equal(sphereLit([9, 0, 0], io, r), 0);              // 태양–이오–점이 한 줄
  assert.equal(sphereLit([9, 0.1, 0], io, r), 1);            // 그림자 밖
  assert.equal(sphereLit([8, 0, 0], io, r), 1);              // 이오보다 태양 쪽
  assert.equal(sphereLit([-9, 0, 0], io, r), 1);             // 태양 건너편
  // 가장자리: 그림자 축에서 반지름만큼 벗어나면 절반이다.
  const at = miss => sphereLit([9, miss * 9 / 8.8375, 0], io, r, 0.17);
  near(at(r), 0.5, 0.01); assert.equal(at(r * 0.8), 0); assert.equal(at(r * 1.2), 1);
  assert.ok(at(r * 0.9) > 0 && at(r * 0.9) < 0.5 && at(r * 1.1) > 0.5 && at(r * 1.1) < 1);
  // 흐린 정도가 0이어도 가장자리가 끊기지 않게 최솟값을 쓴다.
  near(sphereLit([9, r * 9 / 8.8375, 0], io, r, 0), 0.5, 0.02);
  assert.equal(sphereLit([0, 0, 0], io, r), 1); assert.equal(sphereLit([9, 0, 0], io, 0), 1);
});

test('목성의 그림자에 든 위성과 여러 그림자', () => {
  const jupiter = [9.75, 0, 0], R = 0.75;
  for (const [dist, limitDeg] of [[0.9125, 59.7], [1.3375, 38.5]]) {   // flightEclipseLimitDeg()의 값
    const at = deg => sphereLit([9.75 + dist * Math.cos(deg * Math.PI / 180), 0, dist * Math.sin(deg * Math.PI / 180)], jupiter, R, 0.012);
    assert.equal(at(0), 0); assert.equal(at(limitDeg - 3), 0); assert.equal(at(limitDeg + 3), 1); assert.equal(at(180), 1);
  }
  const occluders = [{ center: [8.8375, 0, 0], radius: 0.0325, softness: 0.17 }, { center: [8.725, 0, 0.2], radius: 0.0275, softness: 0.34 }];
  assert.equal(occludersLit([9, 0, 0], occluders), 0); assert.equal(occludersLit([9, 0, 0], occluders, 0), 1);
  near(occludersLit([9, 0, 0], occluders, 0.5), 0.5, 1e-12); assert.equal(occludersLit([9, 0.3, 0], occluders), 1);
});

test('재질에 붙이기', () => {
  const calls = [];
  const material = { userData: {}, needsUpdate: false, onBeforeCompile(shader) { calls.push('original'); shader.fragmentShader += '\n// original'; }, customProgramCacheKey() { return 'base'; } };
  const controller = attachOccluderShadows(material, { max: 4 });
  assert.equal(attachOccluderShadows(material), controller);
  assert.equal(material.customProgramCacheKey(), 'base|occluder-shadows-v1:4'); assert.equal(material.needsUpdate, true);
  const shader = { uniforms: {}, vertexShader: 'void main() {\n#include <begin_vertex>\n}', fragmentShader: 'void main() {\n#include <lights_fragment_end>\n}' };
  material.onBeforeCompile(shader, null);
  assert.deepEqual(calls, ['original']);
  assert.ok(shader.vertexShader.startsWith('varying vec3 vJovWorld;') && shader.vertexShader.includes('vJovWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;'));
  assert.ok(shader.fragmentShader.includes('#define JOV_MAX 4') && shader.fragmentShader.includes('reflectedLight.directDiffuse *= jovShade;') && shader.fragmentShader.includes('// original'));
  assert.ok(shader.fragmentShader.indexOf('#include <lights_fragment_end>') < shader.fragmentShader.indexOf('jovShade = jovLit'));
  assert.equal(shader.uniforms.jovOccluders, controller.uniforms.jovOccluders);
  controller.set(1, [1, 2, 3], 0.5, 0.3); controller.setCount(9); controller.setStrength(2);
  assert.deepEqual(Array.from(controller.uniforms.jovOccluders.value.slice(4, 8)), [1, 2, 3, 0.5]);
  near(controller.uniforms.jovSoft.value[1], 0.3, 1e-6); assert.equal(controller.uniforms.jovCount.value, 4); assert.equal(controller.uniforms.jovStrength.value, 1);
  assert.throws(() => controller.set(4, [0, 0, 0], 1), RangeError); assert.throws(() => createOccluderUniforms(0), RangeError);
  assert.ok(OCCLUDER_SHADOW_GLSL.includes('uniform vec4 jovOccluders[JOV_MAX];'));
  controller.dispose();
  assert.equal(material.customProgramCacheKey(), 'base'); assert.equal(material.userData.occluderShadows, undefined);
});
