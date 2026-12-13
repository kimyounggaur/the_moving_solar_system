import * as THREE from 'three';
import { HZ_RADII, HZ_FUZZ_RADII } from './habitable-zone.js';

const { optimisticInner: OI, conservativeInner: CI, conservativeOuter: CO, optimisticOuter: OO } = HZ_RADII;
const { inner: [FI0, FI1], outer: [FO0, FO1] } = HZ_FUZZ_RADII;
const INNER_COLOR = '#ffb38a', OUTER_COLOR = '#9cc8ff';
const Y = new THREE.Vector3(0, 1, 0);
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

function createWall(radius, side) {
  // The cap follows the nearest sector of the sphere, but the dotted pattern
  // is evaluated in Sun-relative world coordinates. Approaching it cannot
  // drag or re-seed the dots along the surface.
  const geometry = new THREE.SphereGeometry(radius, 48, 14, 0, Math.PI * 2, 0, Math.PI / 12);
  return mesh('habitable-zone-wall-' + side, geometry, {
    visibility: { value: 0 },
    fineVisibility: { value: 0 },
    sun: { value: new THREE.Vector3() },
    radial: { value: new THREE.Vector3(0, 1, 0) },
    wallColor: { value: new THREE.Color(side === 'inner' ? INNER_COLOR : OUTER_COLOR) },
    pixelRatio: { value: 1 },
  }, `
    uniform vec3 sun;
    varying vec3 spherePosition;
    void main() {
      spherePosition = (modelMatrix * vec4(position, 1.0)).xyz - sun;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`, `
    uniform float visibility, fineVisibility, pixelRatio;
    uniform vec3 wallColor, radial;
    varying vec3 spherePosition;
    float lattice(vec2 uv, float cell) {
      vec2 g = uv / cell;
      // Three dots along each cell edge. Width stays roughly 2 CSS px as
      // each cell grows on screen; subpixel patterns smoothly disappear.
      vec2 d = abs(fract(g) - .5);
      vec2 w = clamp(fwidth(g) * pixelRatio, vec2(.000001), vec2(.5));
      vec2 dots = abs(fract(g * 3.0) - .5);
      vec2 along = 1.0 - smoothstep(vec2(.15), vec2(.33), dots);
      vec2 lines = 1.0 - smoothstep(w * .65, w * 1.25, .5 - d);
      float pattern = max(lines.x * along.y, lines.y * along.x);
      return pattern * (1.0 - smoothstep(.15, .5, max(w.x, w.y)));
    }
    void main() {
      vec3 n = normalize(spherePosition);
      vec3 axis = abs(n);
      // Triplanar projection avoids longitude distortion at the poles.
      // Select by surface normal, never camera. Overlap between projections
      // is confined to their soft transition regions.
      vec3 weight = pow(axis, vec3(10.0));
      weight /= max(weight.x + weight.y + weight.z, .00001);
      vec2 xplane = spherePosition.zy;
      vec2 yplane = spherePosition.xz;
      vec2 zplane = spherePosition.xy;
      float coarse = dot(weight, vec3(lattice(xplane, .025), lattice(yplane, .025), lattice(zplane, .025)));
      float fine = dot(weight, vec3(lattice(xplane, .005), lattice(yplane, .005), lattice(zplane, .005)));
      float cap = smoothstep(.9659258, .9781476, dot(n, radial));
      float alpha = .72 * visibility * cap * max(coarse, fine * fineVisibility);
      if (alpha < .005) discard;
      gl_FragColor = vec4(wallColor, alpha);
      #include <colorspace_fragment>
    }`, 1);
}

const WALLS = [
  { side:'inner', radius: CI, text:'안쪽 끝 · 더 가면 너무 뜨거워요' },
  { side:'outer', radius: CO, text:'바깥 끝 · 더 가면 너무 추워요' },
];
function createShellHemisphere(name, radius, shellColor) {
  const geometry = new THREE.SphereGeometry(radius, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2);
  return mesh(name, geometry, { shellColor: { value: shellColor } }, `
    varying vec3 viewNormal, eyeVector;
    void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.0);
      viewNormal = normalMatrix * normal;
      eyeVector = -p.xyz;
      gl_Position = projectionMatrix * p;
    }`, `
    varying vec3 viewNormal, eyeVector;
    uniform vec3 shellColor;
    void main() {
      float rim = pow(1.0 - abs(dot(normalize(viewNormal), normalize(eyeVector))), 2.0);
      gl_FragColor = vec4(shellColor, mix(.03, .30, rim));
      #include <colorspace_fragment>
    }`, -8);
}

function createShell() {
  const group = new THREE.Group();
  group.name = 'habitable-zone-shell';
  group.visible = false;
  const inner = createShellHemisphere('habitable-zone-shell-inner', CI, color(1, .47, .30));
  const outer = createShellHemisphere('habitable-zone-shell-outer', CO, color(.4, .68, 1));
  const rimGeometry = new THREE.RingGeometry(CI, CO, 192);
  rimGeometry.rotateX(-Math.PI / 2);
  const rim = mesh('habitable-zone-shell-cut', rimGeometry, bandUniforms(1), `
    varying vec3 localPosition;
    void main() {
      localPosition = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`, `
    uniform vec4 limits, fuzzy;
    uniform vec3 green, hot, cold;
    varying vec3 localPosition;
    void main() {
      float r = length(localPosition.xz);
      vec3 rgb = mix(green, hot, .66 * (1.0 - smoothstep(limits.y, fuzzy.y, r)));
      rgb = mix(rgb, cold, .66 * smoothstep(fuzzy.z, limits.z, r));
      gl_FragColor = vec4(rgb, .20);
      #include <colorspace_fragment>
    }`, -7);
  inner.visible = outer.visible = rim.visible = true;
  group.add(outer, inner, rim);
  return { group, inner, outer, rim };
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
  const walls = WALLS.map(item => ({ ...item, object: createWall(item.radius, item.side) }));
  walls.forEach(item => group.add(item.object));
  const ship = new THREE.Vector3(), point = new THREE.Vector3();
  const toward = new THREE.Vector3(), forward = new THREE.Vector3();
  const shell = createShell();
  group.add(shell.group);
  const shellUp = new THREE.Vector3(), shellAxis = new THREE.Vector3();
  const cameraRotation = new THREE.Quaternion();
  function hide() {
    group.visible = false;
    band.visible = false;
    bandOpacity = 0;
    wallOpacities = [0, 0];
    wallLabels = [];
    shellVisible = false;
    walls.forEach(wall => { wall.object.visible = false; });
    shell.group.visible = false;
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
    shellVisible = overview && !!options.shell && length > 0;
    shell.group.visible = shellVisible;
    // The open face tracks the viewer, with a 35° tilt to reveal the depth
    // of the half-shells and the thickness of their elliptical cut rim.
    if (shellVisible) {
      radial.normalize();
      view.getWorldQuaternion(cameraRotation);
      shellUp.set(0, 1, 0).applyQuaternion(cameraRotation);
      shellUp.addScaledVector(radial, -shellUp.dot(radial));
      if (shellUp.lengthSq() < 1e-8) shellUp.set(1, 0, 0).addScaledVector(radial, -radial.x);
      shellUp.normalize();
      shellAxis.copy(radial).multiplyScalar(-Math.cos(Math.PI * 35 / 180));
      shellAxis.addScaledVector(shellUp, Math.sin(Math.PI * 35 / 180)).normalize();
      shell.group.quaternion.setFromUnitVectors(Y, shellAxis);
    }
    band.visible = bandOpacity > 0 && !shellVisible;
    band.material.uniforms.visibility.value = bandOpacity;
    wallOpacities = [0, 0];
    wallLabels = [];
    walls.forEach(wall => { wall.object.visible = false; });
    if (overview || options.nearPlanet || !options.shipPosition) return;
    ship.copy(options.shipPosition).sub(sun);
    const d = ship.length();
    if (!(d > 0)) return;
    const direction = ship.normalize();
    view.getWorldDirection(forward);
    walls.forEach((wall, index) => {
      const distanceToBoundary = Math.abs(d - wall.radius);
      const visibility = 1 - smooth(distanceToBoundary, .18, .70);
      if (visibility <= 0) return;
      wall.object.visible = true;
      wall.object.quaternion.setFromUnitVectors(Y, direction);
      const uniforms = wall.object.material.uniforms;
      uniforms.visibility.value = visibility;
      uniforms.fineVisibility.value = 1 - smooth(distanceToBoundary, .05, .18);
      uniforms.radial.value.copy(direction);
      uniforms.sun.value.copy(sun);
      uniforms.pixelRatio.value = Math.max(1, options.pixelRatio || 1);
      wallOpacities[index] = .72 * visibility;
      point.copy(direction).multiplyScalar(wall.radius).add(sun);
      toward.copy(point).sub(eye);
      if (distanceToBoundary <= .5 && toward.dot(forward) > 0) {
        wallLabels.push({ side:wall.side, text:wall.text, position:point.clone() });
      }
    });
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
    walls.forEach(wall => releaseMesh(wall.object));
    releaseMesh(shell.inner);
    releaseMesh(shell.outer);
    releaseMesh(shell.rim);
    group.clear();
  }
  return { update, hide, dispose, getState };
}
