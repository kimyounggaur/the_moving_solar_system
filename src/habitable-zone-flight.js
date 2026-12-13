import * as THREE from 'three';
import { HZ_RADII, HZ_FUZZ_RADII } from './habitable-zone.js';

const { optimisticInner: OI, conservativeInner: CI, conservativeOuter: CO, optimisticOuter: OO } = HZ_RADII;
const { inner: [FI0, FI1], outer: [FO0, FO1] } = HZ_FUZZ_RADII;
const smooth = THREE.MathUtils.smoothstep;

function color(r, g, b) {
  return new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
}

function mesh(name, geometry, uniforms, vertexShader, fragmentShader, renderOrder = -10) {
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, transparent: true, depthTest: true,
    depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false,
  });
  const result = new THREE.Mesh(geometry, material);
  result.name = name;
  result.renderOrder = renderOrder;
  result.visible = false;
  return result;
}

function bandUniforms(fade = 0) {
  return {
    visibility: { value: fade },
    limits: { value: new THREE.Vector4(OI, CI, CO, OO) },
    fuzzy: { value: new THREE.Vector4(FI0, FI1, FO0, FO1) },
    green: { value: color(.36, .86, .50) },
    hot: { value: color(1, .47, .30) },
    cold: { value: color(.4, .68, 1) },
  };
}

function createBand() {
  // One plane under the orbits. Interpolated radial distance must come from
  // the fragment position, so the visible radius and the gauge agree.
  const geometry = new THREE.RingGeometry(3.4, 7.6, 192, 1);
  geometry.rotateX(-Math.PI / 2);
  return mesh('habitable-zone-band', geometry, bandUniforms(), `
    varying vec3 localPosition;
    void main() {
      localPosition = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`, `
    uniform vec4 limits, fuzzy;
    uniform float visibility;
    uniform vec3 green, hot, cold;
    varying vec3 localPosition;
    void main() {
      float r = length(localPosition.xz);
      float outerMask = smoothstep(limits.x, limits.x + .045, r)
        * (1.0 - smoothstep(limits.w - .018, limits.w, r));
      float conservative = smoothstep(fuzzy.x, fuzzy.y, r)
        * (1.0 - smoothstep(fuzzy.z, fuzzy.w, r));
      float alpha = mix(.16, .27, conservative) * outerMask * visibility;
      vec3 rgb = mix(green, hot, .72 * (1.0 - smoothstep(limits.x, fuzzy.y, r)));
      rgb = mix(rgb, cold, .72 * smoothstep(fuzzy.z, limits.w, r));
      if (alpha < .001) discard;
      gl_FragColor = vec4(rgb, alpha);
      #include <colorspace_fragment>
    }`);
}

function releaseMesh(target) {
  target.geometry.dispose();
  target.material.dispose();
}

/** Scene overlay; no assets, simulation clock or physics mutations.
 * The host owns its lifetime and decides which existing mode may show it.
 */
export function createHabitableZoneVisuals({ scene } = {}) {
  if (!scene) throw new Error('Habitable zone requires the existing scene.');
  const group = new THREE.Group();
  group.name = 'habitable-zone';
  group.visible = false;
  scene.add(group);
  const band = createBand();
  group.add(band);
  const eye = new THREE.Vector3(), radial = new THREE.Vector3(), sun = new THREE.Vector3();
  let disposed = false, bandOpacity = 0, shellVisible = false;
  let wallOpacities = [0, 0], wallLabels = [];


  function hide() {
    group.visible = false;
    band.visible = false;
    bandOpacity = 0;
    wallOpacities = [0, 0];
    wallLabels = [];
    shellVisible = false;


  }

  function update(view, options = {}) {
    if (disposed || !options.enabled || !view) { hide(); return; }
    group.visible = true;
    sun.copy(options.sunPosition || { x: 0, y: 0, z: 0 });
    group.position.copy(sun);
    view.getWorldPosition(eye);
    radial.copy(eye).sub(sun);
    const length = radial.length();
    const overview = !!options.overview;
    bandOpacity = overview && length > 0 ? smooth(Math.abs(radial.y) / length, .03, .16) : 0;
    shellVisible = false;

    band.visible = bandOpacity > 0 && !shellVisible;
    band.material.uniforms.visibility.value = bandOpacity;
    wallOpacities = [0, 0];
    wallLabels = [];

  }

  function getState() {
    const visible = group.visible;
    return {
      visible, bandOpacity: band.visible && visible ? bandOpacity : 0,
      wallOpacities: [...wallOpacities],
      wallLabels: wallLabels.map(label => ({ ...label, position: label.position.clone() })),
      shell: visible && shellVisible,
      drawCalls: visible ? Number(band.visible) + wallOpacities.filter(v => v > 0).length + (shellVisible ? 3 : 0) : 0,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    hide();
    group.removeFromParent();
    releaseMesh(band);


    group.clear();
  }
  return { update, hide, dispose, getState };
}
