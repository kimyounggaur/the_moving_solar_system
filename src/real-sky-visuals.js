import * as THREE from 'three';
import { applyNeptuneViewOffset } from './neptune-camera.js';
import { createMapModel, mapOverlay, viewport, planetStyle } from './real-sky-map.js';
import { createTails } from './real-sky-tails.js';

const ORIGIN = new THREE.Vector3();
const ANGLED = new THREE.Vector3(0, .82, .57).normalize();
const NORTH = new THREE.Vector3(0, 1, .00001).normalize();

// One transparent point batch for hundreds of objects. Do not let zoom turn
// these illustrative points into physical kilometre-sized objects.
function cometPoints(count) {
  const geometry = new THREE.BufferGeometry();
  const material = new THREE.ShaderMaterial({
    depthWrite: false, transparent: true, toneMapped: false,
    uniforms: { pixelRatio: { value: 1 } },
    vertexShader: `
      attribute vec4 tint;
      attribute float diameter;
      uniform float pixelRatio;
      varying vec4 base;
      varying float large;
      void main() {
        base = tint;
        large = step(10., diameter);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_PointSize = diameter * pixelRatio;
      }`,
    fragmentShader: `
      varying vec4 base;
      varying float large;
      void main() {
        float r = 2. * length(gl_PointCoord - 0.5);
        float core = 1. - smoothstep(.15, .38, r);
        float alpha = mix(1. - smoothstep(.47,.98,r), core + exp(-3.9*r*r)*.57,large);
        gl_FragColor = vec4(mix(base.rgb, vec3(1.), large*core*.93), base.a * min(1.,alpha));
        #include <colorspace_fragment>
      }`,
  });
  for (const [key,n] of [['position',3], ['tint',4], ['diameter',1]]) {
    geometry.setAttribute(key, new THREE.BufferAttribute(new Float32Array(count * n), n).setUsage(THREE.DynamicDrawUsage));
  }
  const object = new THREE.Points(geometry, material);
  object.frustumCulled = false;
  object.renderOrder = 10;
  const ink = new THREE.Color();
  function plot(model) {
    const {position, tint, diameter} = geometry.attributes;
    let n = 0;
    for (const list of [model.recent, model.featured]) for (const item of list) {
      const p = item.position;
      ink.set(item.tint);
      position.setXYZ(n, p.x, p.y, p.z);
      tint.setXYZW(n, ink.r, ink.g, ink.b, item.recent ? model.opacity * .86 : 1);
      diameter.setX(n++, item.size);
    }
    geometry.setDrawRange(0, n);
    position.needsUpdate = tint.needsUpdate = diameter.needsUpdate = true;
  }
  return { object, plot };
}

function pathLines() {
  const geometry = new THREE.BufferGeometry();
  const material = new THREE.LineBasicMaterial({ transparent:true, vertexColors:true, depthWrite:false, toneMapped:false });
  const object = new THREE.LineSegments(geometry, material);
  object.frustumCulled = false;
  let paths = [], active, source = [];
  function plot(model) {
    if (model.active === active && paths.length === model.paths.length &&
        model.paths.every((entry,i) => paths[i] === entry.path && source[i] === entry.tint)) return;
    paths = model.paths.map(item => item.path);
    source = model.paths.map(item => item.tint);
    active = model.active;
    const xyz = [], rgba = [];
    for (const item of model.paths) {
      const focus = item === active;
      const ink = new THREE.Color(focus ? '#ffdf97' : item.planet ? '#809cb5' : item.tint);
      const alpha = focus ? .92 : item.planet ? .37 : active ? .055 : item.body.head ? .23 : .08;
      for (let i = 1; i < item.path.length; i++) {
        const a = item.path[i-1], b = item.path[i];
        xyz.push(a.x, a.y, a.z, b.x, b.y, b.z);
        rgba.push(ink.r, ink.g, ink.b, alpha, ink.r, ink.g, ink.b, alpha);
      }
    }
    // Tell WebGL to release the old attributes before replacing them.
    geometry.dispose();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz,3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(rgba,4));
  }
  return {object, plot};
}

// Use the live planet materials and Saturn's textured annulus without reparenting,
// cloning their textures, or taking ownership of any resource owned by the app.
function planetMeshes(group, nodes, reduced) {
  const orb = new THREE.SphereGeometry(1, 20, 12);
  const bodies = new Map();
  const vec = new THREE.Vector3();
  for (const [id, [,radius]] of Object.entries(planetStyle)) {
    const original = nodes[id];
    const mesh = new THREE.Mesh(orb, original.body.material);
    mesh.scale.setScalar(radius);
    mesh.quaternion.copy(original.body.quaternion);
    const from = original.body.getWorldPosition(new THREE.Vector3());
    if (original.ring) {
      mesh.quaternion.copy(original.tiltG.quaternion);
      const ring = original.ring.clone(false);
      ring.scale.multiplyScalar(1/radius);
      mesh.add(ring);
    }
    group.add(mesh);
    bodies.set(id, {mesh, from});
  }
  let time = reduced ? 1.2 : 0;
  function update(model, dt) {
    time = Math.min(1.2, time + dt);
    const t = THREE.MathUtils.smoothstep(time, 0, 1.2);
    for (const item of model.planets) {
      const {mesh,from} = bodies.get(item.id);
      mesh.position.lerpVectors(from, vec.copy(item.position), t);
    }
  }
  return {update, dispose: () => orb.dispose()};
}

export function createSkyView({scene, nodes, sunGlow, renderer, camera, controls, root, data, reduced, onSelect}) {
  const map = root.querySelector('.rs-map');
  const group = new THREE.Group();
  group.name = 'real-sky';
  const model = createMapModel();
  const overlay = mapOverlay(map, model, onSelect);
  const spheres = planetMeshes(group, nodes, reduced);
  const heads = cometPoints(data.featured.length + data.recent.length);
  const paths = pathLines();
  const tails = createTails(group, THREE, data);
  group.add(heads.object, paths.object);
  scene.add(group);

  const prior = {
    minDistance: controls.minDistance, maxDistance: controls.maxDistance,
    enableDamping: controls.enableDamping, enablePan: controls.enablePan, enabled: controls.enabled,
  };
  const controlCanvas = controls.domElement;
  controls.connect(map);
  Object.assign(controls, {enabled:true, enablePan:false, enableDamping:false, minDistance:.15, maxDistance:2100});
  controls.update();
  camera.up.set(0,1,0);
  const v = new THREE.Vector3(), axis = new THREE.Vector3(), delta = new THREE.Vector3();
  const right = new THREE.Vector3(), up = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const last = new THREE.Matrix4();
  let rect, frame, previousTop, mode = 'home', focus = null, disposed = false;
  const onDrag = () => { mode = 'manual'; };
  controls.addEventListener('start', onDrag);

  function transform(point, screen) {
    v.copy(point).applyMatrix4(matrix);
    screen.x = (1 + v.x) * rect.width / 2;
    screen.y = (1 - v.y) * rect.height / 2;
    screen.visible = v.z >= -1 && v.z <= 1;
    return screen;
  }

  function project(force) {
    camera.updateMatrixWorld();
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (force || !matrix.equals(last)) {
      last.copy(matrix);
      overlay.layout(rect, transform);
      tails.view(camera);
    }
  }

  function place(target, direction, distance) {
    controls.target.copy(target);
    camera.position.copy(direction).multiplyScalar(distance).add(target);
    controls.update();
  }

  function reframe(resetAngle = false) {
    const direction = resetAngle ? (frame?.top ? NORTH : ANGLED) :
      axis.subVectors(camera.position, controls.target).normalize();
    const tangent = Math.tan(camera.getEffectiveFOV() * Math.PI/360);
    const tx = .90 * tangent * rect.w / rect.height, ty = .90 * tangent * rect.h / rect.height;
    const sample = model.visible.get(focus);
    if (mode === 'full' && sample) {
      const points = model.route(focus);
      const target = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
      const basis = new THREE.Matrix4().lookAt(direction, ORIGIN, camera.up);
      right.setFromMatrixColumn(basis, 0);
      up.setFromMatrixColumn(basis, 1);
      let distance = 1;
      for (const point of points) {
        delta.copy(point).sub(target);
        distance = Math.max(distance, delta.dot(direction) +
          Math.max(Math.abs(delta.dot(right)) / tx, Math.abs(delta.dot(up)) / ty, 1));
      }
      place(target, direction, distance);
    } else if ((mode === 'follow' || mode === 'close') && sample) {
      place(sample.position, direction, mode === 'close' ? 2.8 / Math.min(tx, ty) : camera.position.distanceTo(controls.target));
    } else if (mode === 'manual') {
      place(controls.target, direction, camera.position.distanceTo(controls.target));
    } else {
      const extent = mode === 'wide' ? 34 : 23;
      place(ORIGIN, direction, Math.max(extent / tx, extent * (frame?.top ? 1 : .85) / ty) + 5);
    }
    project(true);
  }

  function fit(padding = {}) {
    rect = viewport(map, padding);
    applyNeptuneViewOffset(camera, rect, rect.width, rect.height);
    reframe(previousTop == null);
  }

  function center(id, next) {
    focus = id;
    mode = next;
    if (!rect) fit();
    else reframe(next === 'home' || next === 'wide' || next === 'close');
  }

  function update(next) {
    frame = next;
    const changed = model.refresh(frame);
    if (changed) {
      heads.plot(model);
      paths.plot(model);
      tails.plot(model, frame.jd);
    }
    heads.object.material.uniforms.pixelRatio.value = renderer.getPixelRatio();
    spheres.update(model, frame.dt || 0);
    if (!rect) fit();
    if (previousTop !== frame.top) {
      previousTop = frame.top;
      reframe(true);
    }
    const target = model.visible.get(frame.follow)?.position;
    if (target) {
      camera.position.add(delta.copy(target).sub(controls.target));
      controls.target.copy(target);
    }
    controls.update();
    project(changed);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    controls.removeEventListener('start', onDrag);
    controls.connect(controlCanvas);
    Object.assign(controls, prior);
    group.removeFromParent();
    for (const {object} of [paths,heads]) {
      object.geometry.dispose();
      object.material.dispose();
    }
    overlay.dispose();
    spheres.dispose();
    tails.dispose();
    group.clear();
  }

  function stats() {
    let calls = 0, triangles = 0;
    function count(object) {
      if (!object.geometry) return;
      calls++;
      if (object.isMesh) triangles += Math.min(object.geometry.drawRange.count,
        object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3;
      if (object.isSprite) triangles += 2;
    }
    group.traverseVisible(count);
    nodes.sun?.body.traverseVisible(count);
    sunGlow?.traverseVisible(count);
    return { calls, triangles, mode:'3D' };
  }
  return { update, fit, center, position:point => transform(point,{}), project:overlay.project, orbitBounds:id => model.orbitBounds(id,transform), dispose, stats };
}
