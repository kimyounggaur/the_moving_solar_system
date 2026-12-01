import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPlutoSystem, PLUTO_CONFIG, plutoOrbitPoint } from '../src/pluto-system.js';
import { createPlutoVisuals, PLUTO_LANDMARKS } from '../src/pluto-visuals.js';

function fixture() {
  const system = createPlutoSystem();
  const scene = new THREE.Scene();
  const meshes = ['pluto', 'charon'].map(id => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(PLUTO_CONFIG[`${id}Radius`], 16, 12), new THREE.MeshStandardMaterial());
    mesh.position.copy(system.state[id].center);
    mesh.quaternion.copy(system.state[id].quaternion);
    scene.add(mesh);
    return mesh;
  });
  const visuals = createPlutoVisuals({ plutoMesh: meshes[0], charonMesh: meshes[1], system });
  scene.add(visuals.root);
  const camera = new THREE.PerspectiveCamera(45, 1, .001, 1000);
  function atDiameter(diameter) {
    const distance = 800 * PLUTO_CONFIG.plutoRadius * camera.projectionMatrix.elements[5] / diameter;
    camera.position.copy(system.state.pluto.center).add(new THREE.Vector3(0, 0, distance));
    camera.lookAt(system.state.pluto.center);
    camera.updateMatrixWorld();
    scene.updateMatrixWorld(true);
  }
  return { system, meshes, visuals, camera, atDiameter };
}

test('Pluto haze LOD, visibility and guide toggles leave physical state intact', () => {
  const { system, meshes, visuals, camera, atDiameter } = fixture();
  const position = system.state.pluto.center.clone(), quaternion = system.state.pluto.quaternion.clone();
  atDiameter(20);
  visuals.update(camera, 800);
  assert.equal(visuals.haze.visible, false);
  assert.equal(visuals.barycenter.visible, false);
  atDiameter(44);
  visuals.update(camera, 800, { barycenter: true });
  assert.ok(Math.abs(visuals.haze.material.uniforms.hazeLod.value - .5) < 1e-10);
  assert.equal(visuals.barycenter.visible, true);
  assert.ok(visuals.barycenter.position.distanceTo(system.state.center) < 1e-12);
  atDiameter(100);
  visuals.update(camera, 800, { haze: false, orbits: false });
  assert.equal(visuals.haze.visible, false);
  assert.equal(visuals.orbit.visible, false);
  visuals.update(camera, 800, { visible: false });
  assert.equal(visuals.root.visible, false);
  assert.equal(visuals.haze.visible, false);
  visuals.update(camera, 800);
  assert.equal(visuals.haze.visible, true);
  assert.equal(visuals.haze.material.depthTest, true);
  assert.equal(visuals.haze.material.depthWrite, false);
  assert.equal(visuals.haze.parent, meshes[0]);
  assert.ok(system.state.pluto.center.equals(position));
  assert.ok(system.state.pluto.quaternion.equals(quaternion));
  visuals.dispose();
});

test('Pluto solar orbit reuses the analytic tilted ellipse without duplicating its endpoint', () => {
  const { visuals } = fixture();
  const positions = visuals.orbit.geometry.attributes.position;
  assert.equal(positions.count, 256);
  const expected = new THREE.Vector3(), actual = new THREE.Vector3();
  for (const index of [0, 64, 128, 255]) {
    plutoOrbitPoint(index / 256, expected);
    actual.fromBufferAttribute(positions, index);
    assert.ok(actual.distanceTo(expected) < 2e-6);
  }
  visuals.dispose();
});

test('New texture maps retain companion-facing orientation and material hooks restore on dispose', () => {
  const { meshes, visuals, camera, atDiameter } = fixture();
  const firstMap = new THREE.Texture(), secondMap = new THREE.Texture();
  const initialMap = new THREE.Texture();
  meshes[0].material.map = firstMap;
  meshes[1].material.map = initialMap;
  atDiameter(100);
  visuals.update(camera, 800);
  assert.equal(firstMap.offset.x, .75);
  assert.equal(initialMap.offset.x, .25);
  assert.equal(firstMap.wrapT, THREE.ClampToEdgeWrapping);
  meshes[0].material.map = secondMap;
  visuals.update(camera, 800);
  assert.equal(secondMap.offset.x, .75);
  assert.equal(secondMap.wrapS, THREE.RepeatWrapping);
  assert.equal(secondMap.flipY, true);
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} };
  meshes[0].material.onBeforeCompile(shader, {});
  assert.ok(Math.abs(shader.uniforms.plutoSunLocal.value.length() - 1) < 1e-12);
  const worldDirection = shader.uniforms.plutoSunLocal.value.clone().applyQuaternion(meshes[0].quaternion);
  assert.ok(worldDirection.distanceTo(meshes[0].position.clone().negate().normalize()) < 1e-12);
  assert.ok(Math.abs(PLUTO_LANDMARKS.heartLocal.length() - 1) < 1e-12);
  assert.ok(PLUTO_LANDMARKS.heartLocal.z < -.9);
  let disposed = 0;
  visuals.haze.geometry.addEventListener('dispose', () => disposed++);
  visuals.dispose();
  visuals.dispose();
  assert.equal(disposed, 1);
  assert.equal(visuals.haze.parent, null);
  const restored = { vertexShader: '', fragmentShader: '', uniforms: {} };
  meshes[0].material.onBeforeCompile(restored, {});
  assert.equal(restored.uniforms.plutoSunLocal, undefined);
  assert.equal(meshes[0].material.map, secondMap);
});
