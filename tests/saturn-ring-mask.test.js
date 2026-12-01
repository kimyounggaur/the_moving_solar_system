import test from 'node:test';
import assert from 'node:assert/strict';
import { DataTexture, RGBAFormat, ShaderLib } from 'three';
import { makeSaturnRing } from '../src/materials.js';
import { attachSaturnRingMask, createSaturnRingDensity, saturnRingDetailMask } from '../src/saturn-ring-mask.js';

const close = (actual, expected, tolerance = 1e-7) => assert.ok(Math.abs(actual - expected) < tolerance,
  `${actual} should equal ${expected}`);

function alphaTexture() {
  const data = new Uint8Array(4 * 5 * 4);
  for (let row = 0; row < 5; row++) {
    for (let column = 0; column < 4; column++) {
      const offset = (row * 4 + column) * 4;
      data.set([255, 255, 255, [0, 10, 128, 255][column]], offset);
    }
  }
  return new DataTexture(data, 4, 5, RGBAFormat);
}

test('spatial coverage is continuous at the angular seam and zero outside its ring band', () => {
  const state = { radius: .625, angle: Math.PI - .01, halfWidth: .20, detail: 1 };
  const radius = 2.15 * state.radius;
  close(saturnRingDetailMask(radius, state.angle, state), 1);
  close(saturnRingDetailMask(radius, -Math.PI + .01, state), 1);
  close(saturnRingDetailMask(radius, state.angle + Math.PI * 6, state), 1);
  close(saturnRingDetailMask(2.10 * state.radius, state.angle, state), 0);
  close(saturnRingDetailMask(2.20 * state.radius, state.angle, state), 0);
  close(saturnRingDetailMask(2.15 * state.radius, state.angle + .20, state), 0);
  close(saturnRingDetailMask(radius, state.angle, { ...state, detail: .5 }), .5);
  close(saturnRingDetailMask(radius, state.angle, { ...state, detail: 0 }), 0);
  const inward = [0, .003, .006, .009, .012].map(delta =>
    saturnRingDetailMask(2.10 * state.radius + delta, state.angle, state));
  assert.ok(inward.every((value, index) => !index || value >= inward[index - 1]));
});

test('the actual alpha profile preserves empty texture bins and fails closed on unavailable pixels', () => {
  const texture = alphaTexture();
  const profile = createSaturnRingDensity(texture, { sampleCount: 4 });
  assert.ok(profile);
  assert.deepEqual(Array.from(profile.values.slice(0, 2)), [0, 0]);
  close(profile.sample(1.24), 0);
  close(profile.sample(1.24 + 1.03 / 3), 0);
  close(profile.sample(1.24 + 1.03 * 2 / 3), 128 / 255);
  close(profile.sample(2.27), 1);
  close(profile.sample(1), 0);
  close(profile.sample(3), 0);
  close(profile.sample(NaN), 0);
  assert.equal(createSaturnRingDensity(null), null);
  assert.equal(createSaturnRingDensity({ image: { width: 5, height: 5 } }, {
    canvasFactory() { throw new Error('Unavailable pixel access'); },
  }), null);
  texture.dispose();
});

test('ring shader keeps the original alpha cutoff before local attenuation and shares stable uniforms', () => {
  const texture = alphaTexture();
  const ring = makeSaturnRing(.625, texture);
  const control = ring.userData.detailMask;
  assert.equal(attachSaturnRingMask(ring, .625), control);
  assert.equal(control.uniforms.saturnDetailStrength.value, 0);
  const shader = {
    uniforms: {}, vertexShader: ShaderLib.standard.vertexShader,
    fragmentShader: ShaderLib.standard.fragmentShader,
  };
  ring.material.onBeforeCompile(shader, {});
  const cutoff = shader.fragmentShader.indexOf('#include <alphatest_fragment>');
  const attenuation = shader.fragmentShader.indexOf('diffuseColor.a *= 1.0 - 0.15 * detailMask');
  assert.ok(cutoff >= 0 && attenuation > cutoff);
  assert.ok(shader.fragmentShader.slice(cutoff, attenuation).includes('if (saturnDetailStrength > 0.0)'));
  assert.equal(shader.uniforms.saturnDetailStrength, control.uniforms.saturnDetailStrength);
  const uniform = shader.uniforms.saturnDetailStrength;
  control.set({ angle: Math.PI * 4 + .2, halfWidth: .4, detail: .6 });
  close(control.uniforms.saturnDetailAngle.value, .2);
  close(uniform.value, .6);
  control.set({ detail: 2 }); close(uniform.value, 1);
  control.set({ detail: NaN }); close(uniform.value, 0);
  assert.equal(ring.material.alphaTest, .04);
  assert.equal(ring.material.depthWrite, false);
  ring.geometry.dispose(); ring.material.dispose(); texture.dispose();
});
