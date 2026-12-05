import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createMarsFrost } from '../src/mars-frost.js';

test('frost is a lit transparent layer whose residual caps are omitted', () => {
  const frame = new THREE.Group();
  const radius = 1.5;
  const frost = createMarsFrost({ radius, frame });
  assert.equal(frost.mesh.parent, frame);
  assert.equal(frost.mesh.geometry.parameters.radius, radius * 1.004);
  assert.equal(frost.mesh.geometry.parameters.widthSegments, 64);
  assert.equal(frost.mesh.geometry.parameters.heightSegments, 48);
  assert.ok(frost.mesh.material.isMeshStandardMaterial);
  assert.equal(frost.mesh.material.roughness, .9);
  assert.equal(frost.mesh.material.color.getHexString(), 'f4f7fb');
  assert.equal(frost.mesh.material.transparent, true);
  assert.equal(frost.mesh.material.depthWrite, false);
  assert.deepEqual(frost.getState(), { northEdgeDeg: 90, southEdgeDeg: 90, visible: false });

  frost.setEdges(80, 70);
  assert.deepEqual(frost.getState(), { northEdgeDeg: 90, southEdgeDeg: 70, visible: true });
  frost.setEdges(55, 85);
  assert.deepEqual(frost.getState(), { northEdgeDeg: 55, southEdgeDeg: 90, visible: true });
  frost.setEdges(79.97, 84.97);
  assert.deepEqual(frost.getState(), { northEdgeDeg: 90, southEdgeDeg: 90, visible: false });
  frost.setEdges(79.94, 84.94);
  assert.deepEqual(frost.getState(), { northEdgeDeg: 79.94, southEdgeDeg: 84.94, visible: true });

  const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <beginnormal_vertex>',
    fragmentShader: '#include <common>\n#include <alphatest_fragment>' };
  frost.mesh.material.onBeforeCompile(shader);
  const geometry = frost.mesh.geometry;
  const material = frost.mesh.material;
  frost.setEdges(80, 70);
  assert.equal(shader.uniforms.uNorth.value, 90);
  assert.equal(shader.uniforms.uSouth.value, 70);
  frost.setEdges(55, 85);
  assert.equal(shader.uniforms.uNorth.value, 55);
  assert.equal(shader.uniforms.uSouth.value, 90);
  assert.match(shader.fragmentShader, /uNorth >= 90\.0 \? 0\.0 : smoothstep/);
  assert.match(shader.fragmentShader, /uSouth >= 90\.0 \? 0\.0 : smoothstep/);
  assert.equal(frost.mesh.geometry, geometry);
  assert.equal(frost.mesh.material, material);

  let disposedGeometry = 0, disposedMaterial = 0;
  geometry.addEventListener('dispose', () => { disposedGeometry++; });
  material.addEventListener('dispose', () => { disposedMaterial++; });
  frost.dispose();
  frost.dispose();
  frost.setEdges(60, 50);
  assert.equal(disposedGeometry, 1);
  assert.equal(disposedMaterial, 1);
  assert.equal(frost.mesh.parent, null);
  assert.equal(frost.mesh.visible, false);
});
