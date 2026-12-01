import * as THREE from 'three';
import { PLUTO_CONFIG, plutoBinaryOrbitPoint, plutoOrbitPoint } from './pluto-system.js';

// Map x increases toward positive-east longitude. Body-local +Z faces the companion.
// Three SphereGeometry samples +Z at u=.25; these offsets retain that physical frame.
const radians = degrees => THREE.MathUtils.degToRad(degrees);
const heartLongitude = 190.8, heartLatitude = 12.6;
export const PLUTO_LANDMARKS = Object.freeze({
  heartLocal: new THREE.Vector3(
    Math.sin(radians(heartLongitude)) * Math.cos(radians(heartLatitude)),
    Math.sin(radians(heartLatitude)),
    Math.cos(radians(heartLongitude)) * Math.cos(radians(heartLatitude)),
  ),
  heartLongitude, heartLatitude,
  plutoMapOffset: 0.75,
  charonMapOffset: 0.25,
});

function orbitGeometry(sample, segments = 256) {
  const positions = new Float32Array(segments * 3);
  const point = new THREE.Vector3();
  for (let i = 0; i < segments; i++) {
    sample(i / segments, point);
    point.toArray(positions, i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

// The distant pair gets its own gentle daylight floor. Existing point lights and
// every existing body material remain untouched; map swaps keep normal Three hooks.
function addLocalDaylight(mesh) {
  const material = mesh.material;
  const originalCompile = material.onBeforeCompile;
  const originalKey = material.customProgramCacheKey;
  const sun = { value: new THREE.Vector3(0, 0, 1) };
  const compile = function (shader, renderer) {
    originalCompile.call(this, shader, renderer);
    shader.uniforms.plutoSunLocal = sun;
    shader.vertexShader = `varying vec3 plutoSurfaceNormal;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nplutoSurfaceNormal = normal;');
    shader.fragmentShader = `uniform vec3 plutoSunLocal;\nvarying vec3 plutoSurfaceNormal;\n${shader.fragmentShader}`
      .replace('#include <opaque_fragment>', `
        float plutoCosine = dot(normalize(plutoSurfaceNormal), normalize(plutoSunLocal));
        float plutoDay = sqrt(max(0.0, plutoCosine));
        outgoingLight = max(outgoingLight, diffuseColor.rgb * (.12 + .65 * plutoDay));
        #include <opaque_fragment>
      `);
  };
  material.onBeforeCompile = compile;
  material.customProgramCacheKey = () => `${originalKey.call(material)}|pluto-local-daylight-v1`;
  material.needsUpdate = true;
  return {
    sun,
    dispose() {
      if (material.onBeforeCompile === compile) {
        material.onBeforeCompile = originalCompile;
        material.customProgramCacheKey = originalKey;
        material.needsUpdate = true;
      }
    },
  };
}

function hazeMaterial(sun) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: { plutoSunLocal: sun, hazeLod: { value: 0 } },
    vertexShader: `
      varying vec3 hazeNormal;
      varying vec3 hazeEye;
      varying vec3 hazeSun;
      uniform vec3 plutoSunLocal;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        hazeNormal = normalize(mat3(modelMatrix) * normal);
        hazeEye = cameraPosition - world.xyz;
        hazeSun = normalize(mat3(modelMatrix) * plutoSunLocal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform float hazeLod;
      varying vec3 hazeNormal;
      varying vec3 hazeEye;
      varying vec3 hazeSun;
      void main() {
        vec3 n = normalize(hazeNormal), eye = normalize(hazeEye), sun = normalize(hazeSun);
        float rim = pow(1.0 - abs(dot(n, eye)), 3.5);
        float backlight = pow(max(0.0, -dot(eye, sun)), 2.0);
        float day = smoothstep(-.35, .25, dot(n, sun));
        float opacity = hazeLod * rim * (.035 + .21 * backlight) * (.45 + .55 * day);
        gl_FragColor = vec4(.40, .59, .86, opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

export function createPlutoVisuals({ plutoMesh, charonMesh, system }) {
  const root = new THREE.Group();
  root.name = 'Pluto system visual guides';
  const orbit = new THREE.LineLoop(orbitGeometry(plutoOrbitPoint), new THREE.LineBasicMaterial({
    color: 0x8094b3, transparent: true, opacity: .36, depthTest: true, depthWrite: false,
  }));
  orbit.name = 'Pluto heliocentric orbit';
  root.add(orbit);

  const barycenter = new THREE.Group();
  barycenter.name = 'Pluto barycenter guides';
  barycenter.visible = false;
  root.add(barycenter);
  const localMaterial = new THREE.LineBasicMaterial({
    color: 0x87b1c9, transparent: true, opacity: .52, depthTest: true, depthWrite: false,
  });
  for (const id of ['pluto', 'charon']) {
    const line = new THREE.LineLoop(orbitGeometry((phase, target) => plutoBinaryOrbitPoint(id, phase, target)), localMaterial);
    line.name = `${id} barycentric orbit`;
    barycenter.add(line);
  }
  const dot = new THREE.Mesh(new THREE.SphereGeometry(.004, 12, 8), new THREE.MeshBasicMaterial({
    color: 0xffda91, depthTest: true, depthWrite: false,
  }));
  dot.name = 'Pluto common barycenter';
  barycenter.add(dot);

  const plutoLight = addLocalDaylight(plutoMesh);
  const charonLight = addLocalDaylight(charonMesh);
  const haze = new THREE.Mesh(new THREE.SphereGeometry(PLUTO_CONFIG.plutoRadius * 1.04, 40, 24), hazeMaterial(plutoLight.sun));
  haze.name = 'Pluto blue haze';
  haze.visible = false;
  plutoMesh.add(haze);
  // Effects never enter the app's explicit hit-mesh registry, and cannot claim hits.
  root.traverse(object => { object.raycast = () => {}; });
  haze.raycast = () => {};

  const center = new THREE.Vector3(), eye = new THREE.Vector3();
  const quaternion = new THREE.Quaternion(), scale = new THREE.Vector3();
  let projectedDiameter = 0;
  let disposed = false;
  let plutoMap = null, charonMap = null;

  function orientMap(mesh, offset, previous) {
    const map = mesh.material.map;
    if (!map || map === previous) return map;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    map.flipY = true;
    map.offset.x = offset;
    map.offset.y = 0;
    map.needsUpdate = true;
    return map;
  }

  function updateSun(mesh, uniform) {
    mesh.getWorldPosition(center);
    mesh.getWorldQuaternion(quaternion).invert();
    uniform.value.copy(center).negate().normalize().applyQuaternion(quaternion);
  }

  function update(camera, viewportHeight, { haze: showHaze = true, barycenter: showBarycenter = false, orbits = true, visible = true } = {}) {
    if (disposed) return;
    root.visible = visible;
    // Fade the outer orbit when a close view can only show a small clipped arc.
    const orbitBounds = orbit.geometry.boundingSphere;
    const orbitDistance = Math.max(camera.near, camera.position.distanceTo(orbitBounds.center));
    const orbitDiameter = viewportHeight * orbitBounds.radius * camera.projectionMatrix.elements[5] / orbitDistance;
    const viewportExtent = viewportHeight * Math.max(1, camera.aspect);
    const orbitDetail = 1 - THREE.MathUtils.smoothstep(orbitDiameter, viewportExtent * 1.6, viewportExtent * 2);
    orbit.visible = visible && orbits && orbitDetail > 0;
    orbit.material.opacity = .36 * orbitDetail;
    barycenter.visible = visible && showBarycenter;
    barycenter.position.copy(system.state.center);
    plutoMap = orientMap(plutoMesh, PLUTO_LANDMARKS.plutoMapOffset, plutoMap);
    charonMap = orientMap(charonMesh, PLUTO_LANDMARKS.charonMapOffset, charonMap);
    updateSun(plutoMesh, plutoLight.sun);
    updateSun(charonMesh, charonLight.sun);
    plutoMesh.getWorldPosition(center);
    plutoMesh.getWorldScale(scale);
    const radius = PLUTO_CONFIG.plutoRadius * Math.max(Math.abs(scale.x), Math.abs(scale.y), Math.abs(scale.z));
    eye.copy(center).applyMatrix4(camera.matrixWorldInverse);
    projectedDiameter = eye.z < -camera.near
      ? viewportHeight * radius * camera.projectionMatrix.elements[5] / -eye.z : 0;
    const lod = THREE.MathUtils.smoothstep(projectedDiameter, 24, 64);
    haze.material.uniforms.hazeLod.value = lod;
    haze.visible = visible && showHaze && plutoMesh.visible && lod > 0;
  }

  return {
    root, haze, barycenter, orbit,
    get projectedDiameter() { return projectedDiameter; },
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      haze.removeFromParent();
      const geometries = new Set(), materials = new Set();
      root.traverse(object => { if (object.geometry) geometries.add(object.geometry); if (object.material) materials.add(object.material); });
      geometries.add(haze.geometry); materials.add(haze.material);
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      plutoLight.dispose(); charonLight.dispose();
    },
  };
}
