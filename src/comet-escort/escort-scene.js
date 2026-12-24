import * as THREE from 'three';
import { createCometSystem, COMET_CONFIG } from '../comet-system.js';
import { createCometNucleus } from '../comet-nucleus.js';
import { createCometVisuals } from '../comet-visuals.js';
import { createShipModel } from '../ship-model.js';
import { dustRadiusFactor } from './escort-core.js';

const R = COMET_CONFIG.radius;
const { clamp, smoothstep, lerp } = THREE.MathUtils;
const TAU = 2 * Math.PI;
const NOSE = new THREE.Vector3(0, 0, -1);

export function escortAction(value) {
  if (['weigh', 'measure'].includes(value)) return 'weigh';
  if (['front', 'heat-front', 'push-front'].includes(value)) return 'front';
  if (['back', 'rear', 'heat-back', 'push-back'].includes(value)) return 'back';
  return 'watch';
}

/** One independent comet clock; no state is taken from the flight world. */
export function escortVisualState(system, view = {}) {
  const time = clamp(Number.isFinite(view.time) ? view.time : 0, 0, 180);
  const action = escortAction(view.action);
  const sample = system.sample(time);
  const progress = clamp(Number.isFinite(view.progress) ? view.progress : 0, 0, 1);
  const dustRadius = dustRadiusFactor(sample.activity);
  const phase = view.phase ?? 'choose';
  const moving = phase === 'run';
  const burst = phase === 'burst';
  const shipRadius = burst ? lerp(dustRadius + 1, 22, smoothstep(progress, 0, .32))
    : action === 'weigh' && moving ? 3 : dustRadius + 1;
  return { time, action, sample, progress, dustRadius, shipRadius, phase, moving, burst,
    ships: view.ships === 2 ? 2 : 1, reduced: Boolean(view.reduced) };
}

function ring(color, opacity, dashSize = .18) {
  const points = Array.from({length: 129}, (_, index) => new THREE.Vector3(
    R * Math.cos(TAU * index / 128), R * Math.sin(TAU * index / 128), 0));
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineDashedMaterial({
    color, transparent: true, opacity, dashSize: R * dashSize, gapSize: R * .12,
    depthWrite: false, toneMapped: false,
  }));
  line.computeLineDistances();
  return line;
}

function starField() {
  const coords = [], colors = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let index = 0; index < 600; index++) {
    const y = 1 - 2 * ((index + .5) / 600), angle = golden * index;
    const radius = 55 * Math.sqrt(1 - y * y);
    coords.push(radius * Math.cos(angle), 55 * y, radius * Math.sin(angle));
    const shade = .3 + .55 * ((index * .61803398875) % 1);
    colors.push(shade * .83, shade * .92, shade);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const stars = new THREE.Points(geometry, new THREE.PointsMaterial({
    size: 1.5, sizeAttenuation: false, vertexColors: true, toneMapped: false, depthWrite: false,
  }));
  stars.frustumCulled = false;
  return stars;
}

function beam() {
  const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({
    color: 0xff9d54, transparent: true, opacity: .95, depthWrite: false, toneMapped: false,
  }));
  line.frustumCulled = false;
  return line;
}

function glow(color, radius) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 14, 10), new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0, toneMapped: false, depthWrite: false,
  }));
  mesh.visible = false;
  return mesh;
}

function vent() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(42 * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.PointsMaterial({color: 0xf4d7ad, size: R * .11,
    transparent: true, opacity: .65, depthWrite: false});
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.visible = false;
  return points;
}

/** A full-screen renderer is borrowed but its pixel ratio, textures and flight ship stay owned by flight. */
export function createEscortScene({renderer, ship, mobile = false} = {}) {
  if (!renderer || renderer.getContext().isContextLost()) throw new Error('혜성 곁 장면의 3D를 사용할 수 없어요.');
  const scene = new THREE.Scene();
  scene.name = 'comet-escort-scene';
  scene.background = new THREE.Color(0x050b13);
  const camera = new THREE.PerspectiveCamera(43, 1, R * .03, 130);
  const sun = new THREE.DirectionalLight(0xffefd7, 3.1);
  const fill = new THREE.HemisphereLight(0xcde4f8, 0x51453c, 1.1);
  scene.add(sun, sun.target, fill);
  const system = createCometSystem();
  const nucleus = createCometNucleus({radius:R});
  scene.add(nucleus.mesh);
  const visuals = createCometVisuals({parent:scene, radius:R, system});
  const stars = starField();
  scene.add(stars);
  const dustRing = ring(0xb5d6dc, .58), measureRing = ring(0x8fd4f8, .92);
  scene.add(dustRing, measureRing);
  const source = ship || createShipModel();
  // The flight exterior is already in the −Z nose convention. A new wrapper
  // owns the pose and size; do not edit the shared asset even if cloned.
  const models = [source.clone(true), source.clone(true)];
  const vessels = models.map((model, index) => {
    const vessel = new THREE.Group();
    vessel.name = `escort-vessel-${index + 1}`;
    model.visible = true;
    const box = new THREE.Box3().setFromObject(model);
    const extent = box.getSize(new THREE.Vector3());
    const largest = Math.max(extent.x, extent.y, extent.z);
    if (Number.isFinite(largest) && largest > 0) vessel.scale.setScalar(R * 1.15 / largest);
    vessel.add(model); scene.add(vessel); return vessel;
  });
  const beams = [beam(), beam()];
  const warm = [glow(0xffb86b, R * .23), glow(0xffb86b, R * .23)];
  const flash = glow(0xffecc3, R * .94), vapor = vent();
  scene.add(...beams, ...warm, flash, vapor);
  const normal = new THREE.Vector3(), along = new THREE.Vector3(), side = new THREE.Vector3();
  const vector = new THREE.Vector3(), outward = new THREE.Vector3(), contact = new THREE.Vector3();
  const viewDirection = new THREE.Vector3(), center = new THREE.Vector3();
  const size = new THREE.Vector2(), scratch = new THREE.Vector3();
  let disposed = false;

  function render(view = {}) {
    if (disposed) return null;
    if (renderer.getContext().isContextLost()) throw new Error('혜성 곁 장면의 3D 연결을 잃었어요.');
    const state = escortVisualState(system, view);
    const { sample, time, phase, moving, burst, progress, action, dustRadius, shipRadius, reduced } = state;
    const canvas = renderer.domElement;
    const bounds = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(bounds.width || canvas.clientWidth || canvas.width / renderer.getPixelRatio()));
    const height = Math.max(1, Math.round(bounds.height || canvas.clientHeight || canvas.height / renderer.getPixelRatio()));
    renderer.getSize(size);
    if (Math.round(size.x) !== width || Math.round(size.y) !== height) renderer.setSize(width, height, false);
    const rect = view.safeRect;
    const left = clamp((rect?.left ?? bounds.left) - bounds.left, 0, width - 1);
    const top = clamp((rect?.top ?? bounds.top) - bounds.top, 0, height - 1);
    const right = clamp((rect?.right ?? bounds.right) - bounds.left, left + 1, width);
    const bottom = clamp((rect?.bottom ?? bounds.bottom) - bounds.top, top + 1, height);
    const safeW = right - left, safeH = bottom - top;
    center.copy(sample.center);
    normal.copy(sample.normal);
    along.copy(sample.heading);
    side.crossVectors(normal, along).normalize();
    nucleus.mesh.position.copy(center);
    nucleus.mesh.rotation.set(.25, time * TAU / COMET_CONFIG.spinPeriod, -.2);
    stars.position.copy(center);
    sun.position.copy(center).addScaledVector(sample.out, -5);
    sun.target.position.copy(center);
    dustRing.position.copy(center); measureRing.position.copy(center);
    dustRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    measureRing.quaternion.copy(dustRing.quaternion);
    dustRing.scale.setScalar(dustRadius);
    measureRing.scale.setScalar(3);
    dustRing.material.scale = dustRadius;
    measureRing.material.scale = 3;
    measureRing.visible = moving && action === 'weigh';
    if (burst) {
      vector.copy(along).multiplyScalar(view.side === 'front' || action === 'front' ? 1 : -1);
    } else if (action === 'front' || action === 'back') {
      vector.copy(along).multiplyScalar(action === 'front' ? 1 : -1);
    } else if (measureRing.visible) {
      const angle = (reduced ? .4 : progress) * TAU;
      vector.copy(along).multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle));
    } else vector.copy(sample.out).negate();
    const heating = moving && (action === 'front' || action === 'back');
    for (let i = 0; i < vessels.length; i++) {
      const vessel = vessels[i];
      vessel.visible = i < state.ships;
      outward.copy(vector);
      if (i === 1) {
        scratch.crossVectors(outward, normal).normalize();
        outward.addScaledVector(scratch, .33).addScaledVector(normal, .04).normalize();
      }
      vessel.position.copy(center).addScaledVector(outward, R * shipRadius);
      // Nose facing nucleus, never moving the original ship transform.
      vessel.quaternion.setFromUnitVectors(NOSE, scratch.copy(outward).negate());
      contact.copy(center).addScaledVector(outward, R * .9);
      const b = beams[i], w = warm[i];
      b.visible = heating && vessel.visible;
      w.visible = b.visible;
      if (b.visible) {
        const a = b.geometry.attributes.position;
        scratch.copy(vessel.position).addScaledVector(outward, -R * .45);
        a.setXYZ(0, scratch.x, scratch.y, scratch.z);
        a.setXYZ(1, contact.x, contact.y, contact.z);
        a.needsUpdate = true;
        w.position.copy(contact); w.material.opacity = .9;
      }
    }
    const flashAlpha = burst && progress >= .35 ? Math.max(0, 1 - Math.abs(progress - .43) / .1) : 0;
    flash.visible = flashAlpha > 0;
    flash.material.opacity = flashAlpha * .68;
    flash.position.copy(center).addScaledVector(vector, .8 * R);
    vapor.visible = heating || (burst && progress >= .45 && progress < .98);
    if (vapor.visible) {
      const points = vapor.geometry.attributes.position;
      const cycle = reduced ? .5 : progress;
      for (let i = 0; i < points.count; i++) {
        const p = ((i * .61803398875 + cycle * (burst ? 1.5 : 2.3)) % 1);
        const angle = i * 2.399963;
        scratch.copy(center).addScaledVector(vector, R * (.95 + 3.1 * p))
          .addScaledVector(normal, R * Math.cos(angle) * p * .55)
          .addScaledVector(side, R * Math.sin(angle) * p * .55);
        points.setXYZ(i, scratch.x, scratch.y, scratch.z);
      }
      points.needsUpdate = true;
      vapor.material.opacity = burst ? .65 * (1 - smoothstep(progress, .78, .98)) : .64;
    }
    // Fit the nucleus, dust safety circle and vessel(s) into the part of
    // the viewport left visible by the measurement/choice panel.
    const fitRadius = R * (Math.max(dustRadius, shipRadius + 1.45) + .7);
    viewDirection.copy(normal).addScaledVector(sample.out, .18).normalize();
    camera.up.copy(along).cross(viewDirection).normalize();
    if (camera.up.lengthSq() < .1) camera.up.copy(side);
    camera.aspect = width / height;
    const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const fit = Math.min(tangent * safeH / height, tangent * camera.aspect * safeW / width);
    const distance = fitRadius / Math.max(.015, fit) + R * 2;
    camera.position.copy(center).addScaledVector(viewDirection, distance);
    camera.lookAt(center); camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] = 1 - (left + right) / width;
    camera.projectionMatrix.elements[9] = (top + bottom) / height - 1;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
    visuals.update(camera, {sample, time, active:true, quality:mobile ? 'standard' : 'high',
      mobile, reduceMotion:reduced, pixelRatio:renderer.getPixelRatio(), height,
      paused:phase !== 'run' && phase !== 'burst'});
    renderer.render(scene, camera);
    return {dustRadius, shipRadius, activity:sample.activity, time, phase};
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    nucleus.dispose(); visuals.dispose();
    if (ship) for (const vessel of vessels) vessel.removeFromParent();
    const geometries = new Set(), materials = new Set();
    scene.traverse(object => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    scene.clear();
  }
  return {render, dispose};
}
