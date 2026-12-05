import * as THREE from 'three';
import { CAP_RESIDUAL_EDGE_DEG } from './mars.js';

/** 화성 자전축의 위도로 결정하는 학습용 계절 서리층. 기존 표면의 남는 극관과 겹치지 않는다. */
export function createMarsFrost({ radius, frame }) {
  const geometry = new THREE.SphereGeometry(radius * 1.004, 64, 48);
  const material = new THREE.MeshStandardMaterial({
    color: '#f4f7fb', roughness: 0.9, transparent: true, depthWrite: false,
  });
  const uNorth = { value: 90 };
  const uSouth = { value: 90 };
  material.onBeforeCompile = shader => {
    shader.uniforms.uNorth = uNorth;
    shader.uniforms.uSouth = uSouth;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMarsFrostNormal;')
      .replace('#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\n vMarsFrostNormal = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>',
        '#include <common>\nvarying vec3 vMarsFrostNormal;\nuniform float uNorth;\nuniform float uSouth;')
      .replace('#include <alphatest_fragment>', `
        float frostLatitude = degrees(asin(clamp(normalize(vMarsFrostNormal).y, -1.0, 1.0)));
        float northFrost = uNorth >= 90.0 ? 0.0 : smoothstep(uNorth - 1.5, uNorth + 1.5, frostLatitude);
        float southFrost = uSouth >= 90.0 ? 0.0 : smoothstep(uSouth - 1.5, uSouth + 1.5, -frostLatitude);
        diffuseColor.a *= clamp(northFrost + southFrost, 0.0, 1.0);
        #include <alphatest_fragment>`);
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'mars-frost';
  mesh.visible = false;
  frame.add(mesh);
  let disposed = false;
  function setEdges(north, south) {
    if (disposed) return;
    uNorth.value = Math.abs(north - CAP_RESIDUAL_EDGE_DEG.north) <= .05 ? 90 : north;
    uSouth.value = Math.abs(south - CAP_RESIDUAL_EDGE_DEG.south) <= .05 ? 90 : south;
    mesh.visible = uNorth.value < 90 || uSouth.value < 90;
  }
  function getState() {
    return { northEdgeDeg: uNorth.value, southEdgeDeg: uSouth.value, visible: mesh.visible };
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    mesh.visible = false;
    mesh.removeFromParent();
    geometry.dispose();
    material.dispose();
  }
  return { mesh, setEdges, getState, dispose };
}
