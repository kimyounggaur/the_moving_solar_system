import * as THREE from 'three';

const PIT_CENTERS = Object.freeze([
  [.68, .35, -.64, .28, .15], [-.48, .76, .43, .22, .12],
  [-.81, -.15, -.56, .18, .11], [.25, -.89, .38, .24, .14],
  [.12, .42, .9, .13, .085], [.86, -.43, .28, .12, .075],
]);

// Direction-based terrain has identical values on the duplicated seam vertices.
function terrain(direction) {
  const { x, y, z } = direction;
  const broad = Math.sin(4.7 * x + 1.3) * Math.cos(3.3 * z - .4)
    + .55 * Math.cos(5.1 * y + 2.2 * x);
  const ridges = Math.sin(15 * x + 8 * y) * Math.cos(11 * z - 4 * y);
  let pit = 0;
  for (const [px, py, pz, width, depth] of PIT_CENTERS) {
    const dot = (x * px + y * py + z * pz) / Math.hypot(px, py, pz);
    const distance = Math.sqrt(Math.max(0, 2 - 2 * dot));
    const crater = Math.exp(-((distance / width) ** 2));
    const rim = Math.exp(-(((distance - width * 1.15) / (width * .23)) ** 2));
    pit += -.11 * depth / .15 * crater + .022 * rim;
  }
  return { height: 1 + .105 * broad + .027 * ridges + pit, broad, ridges, pit };
}

/** A deterministic educational nucleus whose full opaque surface fits radius. */
export function createCometNucleus({ radius = .0225 } = {}) {
  if (!(radius > 0) || !Number.isFinite(radius)) throw new Error('Comet nucleus needs a finite positive radius.');
  const geometry = new THREE.SphereGeometry(1, 64, 40);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const direction = new THREE.Vector3();
  const dark = new THREE.Color('#302e2b');
  const ridge = new THREE.Color('#655e53');
  const frost = new THREE.Color('#a3a7a5');
  const color = new THREE.Color();
  let greatestRadius = 0;
  for (let index = 0; index < positions.count; index++) {
    direction.fromBufferAttribute(positions, index).normalize();
    const field = terrain(direction);
    const surface = direction.clone().multiplyScalar(field.height);
    surface.y *= .72;
    surface.z *= .84;
    greatestRadius = Math.max(greatestRadius, surface.length());
    positions.setXYZ(index, surface.x, surface.y, surface.z);
    const grain = .5 + .5 * Math.sin(direction.x * 83 + direction.y * 57)
      * Math.cos(direction.z * 71 - direction.x * 14);
    const tone = THREE.MathUtils.clamp(.35 + .17 * field.broad + .22 * grain, .08, .88);
    color.copy(dark).lerp(ridge, tone);
    const ice = Math.max(0, Math.sin(9 * direction.x - 6 * direction.z + 1.1)
      * Math.cos(7 * direction.y + 3 * direction.z) - .86) / .14;
    color.lerp(frost, .75 * ice * Math.max(.2, grain));
    colors.set([color.r, color.g, color.b], index * 3);
  }
  geometry.scale(radius / greatestRadius, radius / greatestRadius, radius / greatestRadius);
  positions.needsUpdate = true;
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .96, metalness: 0,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'comet-nucleus';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.boundRadius = radius;
  mesh.userData.bodyId = 'comet';
  mesh.userData.surfaceModel = 'Fixed directional terrain, seed comet-v1';
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    mesh.removeFromParent();
    geometry.dispose();
    material.dispose();
  }
  return { mesh, dispose };
}
