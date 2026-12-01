import * as THREE from 'three';
import {
  MAGNETOSPHERE_CONFIG, createMagnetosphereFrame, updateMagnetosphereFrame,
  magnetopauseRadius, magnetosphereTailFade, createMagnetospherePaths,
  createMagnetosphereParticles, sampleMagnetosphereParticle, sampleMagnetospherePath,
} from './earth-magnetosphere-model.js';
import { createWindMarkerBatch } from './solar-wind-materials.js';

const MAX_MARKERS = 48 + 6;
const MAX_BOUNDARY_VERTICES = (4 * 127 + 6 * 64) * 2;
const ringLocations = [-2.6, -1.3, 0, 3, 8, 13];

function createBoundaryBatch() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_BOUNDARY_VERTICES * 3), 3)
    .setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('boundaryAlpha', new THREE.BufferAttribute(new Float32Array(MAX_BOUNDARY_VERTICES), 1)
    .setUsage(THREE.DynamicDrawUsage));
  geometry.setDrawRange(0, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: { visibility: { value: 0 }, boundaryColor: { value: new THREE.Color('#7caedb') } },
    vertexShader: `attribute float boundaryAlpha;
      varying float opacity;
      void main() {
        opacity = boundaryAlpha;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform float visibility;
      uniform vec3 boundaryColor;
      varying float opacity;
      void main() {
        float alpha = visibility * opacity;
        if (alpha < .001) discard;
        gl_FragColor = vec4(boundaryColor, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthTest: true, depthWrite: false, blending: THREE.NormalBlending,
  });
  const batch = new THREE.LineSegments(geometry, material);
  batch.name = 'earth-magnetosphere-boundary';
  batch.frustumCulled = false;
  return batch;
}

/** Two lazy batches in Earth-radius units, driven exclusively by the app's clock. */
export function createEarthMagnetosphereVisuals({ scene } = {}) {
  if (!scene) throw new Error('Earth magnetosphere requires the existing scene.');
  const group = new THREE.Group();
  group.name = 'earth-magnetosphere';
  group.visible = false;
  scene.add(group);
  const frame = createMagnetosphereFrame();
  const point = {}, tail = {}, arrowHead = {}, arrowTail = {};
  const projected = new THREE.Vector3(), secondProjection = new THREE.Vector3();
  let boundary, flow, paths, highParticles, standardParticles, flowAttributes;
  let ready = false, disposed = false, standard = false, previousStandard;
  let pointCount = 0, arrowCount = 0, boundaryVertices = 0, invalidFrames = 0, visiblePoints = 0;
  let needsAnimation = false, time = 0;
  const pointIds = new Array(48);

  function initialize() {
    if (ready) return;
    boundary = createBoundaryBatch();
    flow = createWindMarkerBatch('earth-magnetosphere-flow', MAX_MARKERS);
    flowAttributes = Object.entries(flow.geometry.attributes)
      .filter(([name]) => name !== 'position').map(([, attribute]) => attribute);
    paths = createMagnetospherePaths();
    highParticles = createMagnetosphereParticles(paths);
    standardParticles = createMagnetosphereParticles(paths, true);
    group.add(boundary, flow);
    ready = true;
  }

  function fillBoundary() {
    const position = boundary.geometry.attributes.position;
    const alpha = boundary.geometry.attributes.boundaryAlpha;
    let vertex = 0;
    const write = (x, radius, angle, opacity) => {
      position.setXYZ(vertex, x, radius * Math.cos(angle), radius * Math.sin(angle));
      alpha.setX(vertex, opacity * magnetosphereTailFade(x));
      vertex++;
    };
    for (let arm = 0; arm < 4; arm++) {
      const angle = arm * Math.PI / 2;
      for (let segment = 0; segment < 127; segment++) {
        for (let end = 0; end < 2; end++) {
          // Cosine spacing places extra samples around the curved nose.
          const phase = (segment + end) / 127;
          const x = MAGNETOSPHERE_CONFIG.nose + (MAGNETOSPHERE_CONFIG.tail - MAGNETOSPHERE_CONFIG.nose)
            * (1 - Math.cos(phase * Math.PI)) / 2;
          write(x, magnetopauseRadius(x), angle, .52);
        }
      }
    }
    const rings = standard ? [0, 8] : ringLocations;
    for (const x of rings) for (let segment = 0; segment < 64; segment++) {
      write(x, magnetopauseRadius(x), segment * Math.PI / 32, .17);
      write(x, magnetopauseRadius(x), (segment + 1) * Math.PI / 32, .17);
    }
    boundaryVertices = vertex;
    boundary.geometry.setDrawRange(0, vertex);
    position.needsUpdate = true;
    alpha.needsUpdate = true;
    previousStandard = standard;
  }

  function writeMarker(index, head, end, size, opacity, shape, trail, palette) {
    const attributes = flow.geometry.attributes;
    attributes.windHead.setXYZ(index, head.x, head.y, head.z);
    attributes.windTail.setXYZ(index, end.x, end.y, end.z);
    attributes.windSize.setX(index, size);
    attributes.windAlpha.setX(index, opacity);
    attributes.windShape.setX(index, shape);
    attributes.windTrail.setX(index, trail);
    attributes.windPalette?.setX(index, palette);
    attributes.windLimit?.setX(index, standard ? 10 : 14);
  }

  function projectLocal(out, x, y, z, camera) {
    return out.set(x, y, z).applyMatrix4(group.matrixWorld).project(camera);
  }

  function fillFlow(camera, width, height) {
    const descriptors = standard ? standardParticles : highParticles;
    pointCount = 0;
    visiblePoints = 0;
    for (const descriptor of descriptors) {
      sampleMagnetosphereParticle(point, descriptor, time, tail);
      if (point.alpha <= .001) continue;
      tail.x = point.tailX; tail.y = point.tailY; tail.z = point.tailZ;
      pointIds[pointCount] = descriptor.id;
      writeMarker(pointCount, point, tail, point.size, point.alpha, 0, .38, point.palette);
      projectLocal(projected, point.x, point.y, point.z, camera);
      if (Math.abs(projected.x) <= 1.04 && Math.abs(projected.y) <= 1.04 && projected.z >= -1 && projected.z <= 1) visiblePoints++;
      pointCount++;
    }
    arrowCount = 0;
    for (let index = 0; index < (standard ? 4 : 6); index++) {
      const path = paths[index * 2 % paths.length];
      const progress = .18 + index * .115;
      sampleMagnetospherePath(arrowHead, path, progress);
      sampleMagnetospherePath(arrowTail, path, progress - .02);
      projectLocal(projected, arrowHead.x, arrowHead.y, arrowHead.z, camera);
      projectLocal(secondProjection, arrowTail.x, arrowTail.y, arrowTail.z, camera);
      const length = Math.hypot((projected.x - secondProjection.x) * width / 2,
        (projected.y - secondProjection.y) * height / 2);
      if (projected.z < -1 || projected.z > 1 || length < .01) continue;
      const interval = Math.min(.085, .02 * (standard ? 10 : 12) / length);
      sampleMagnetospherePath(arrowTail, path, Math.max(0, progress - interval));
      writeMarker(pointCount + arrowCount, arrowHead, arrowTail, standard ? 4.2 : 5,
        .78 * magnetosphereTailFade(arrowHead.x), 1, 0, 0);
      arrowCount++;
    }
    flow.geometry.instanceCount = pointCount + arrowCount;
    for (const attribute of flowAttributes) attribute.needsUpdate = true;
    flow.visible = flow.geometry.instanceCount > 0;
  }

  function update(camera, snapshot = {}) {
    if (disposed) return;
    const fade = THREE.MathUtils.clamp(snapshot.fade ?? 1, 0, 1);
    time = Number.isFinite(snapshot.localTime) ? snapshot.localTime : 0;
    needsAnimation = false;
    pointCount = 0; arrowCount = 0; visiblePoints = 0;
    if (!snapshot.active || fade <= 0 || !camera) {
      group.visible = false;
      return;
    }
    const valid = updateMagnetosphereFrame(frame, snapshot.earthPosition, snapshot.sunPosition, snapshot.earthRadius);
    if (!valid) invalidFrames++;
    if (!frame.valid) {
      group.visible = false;
      return;
    }
    initialize();
    standard = !!snapshot.mobile || snapshot.quality === 'standard';
    if (previousStandard !== standard) fillBoundary();
    group.position.copy(frame.position);
    group.quaternion.copy(frame.quaternion);
    group.scale.setScalar(frame.radius);
    group.visible = true;
    group.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    const width = Math.max(1, snapshot.width ?? 800), height = Math.max(1, snapshot.height ?? 600);
    boundary.visible = true;
    boundary.material.uniforms.visibility.value = fade;
    flow.material.uniforms.visibility.value = fade;
    flow.material.uniforms.viewport.value.set(width, height);
    flow.material.uniforms.cameraNear.value = camera.near;
    flow.material.uniforms.maxTrailPx.value = standard ? 10 : 14;
    fillFlow(camera, width, height);
    needsAnimation = !snapshot.paused && visiblePoints > 0;
  }

  function getState({ samples = false } = {}) {
    const state = {
      ready, visible: group.visible, drawMode: 'magnetosphere', time, standard,
      pointCount, arrowCount, visiblePoints, boundaryVertices: ready && group.visible ? boundaryVertices : 0,
      drawCalls: ready && group.visible ? 1 + Number(flow.visible) : 0,
      geometryIds: ready ? [boundary.geometry.id, flow.geometry.id] : [],
      materialIds: ready ? [boundary.material.id, flow.material.id] : [],
      invalidFrames, needsAnimation,
      basis: { xAxis: frame.xAxis.toArray(), yAxis: frame.yAxis.toArray(), zAxis: frame.zAxis.toArray(),
        quaternion: frame.quaternion.toArray(), position: frame.position.toArray(), radius: frame.radius },
    };
    if (samples && ready) {
      state.pointIds = pointIds.slice(0, pointCount);
      state.positions = Array.from(flow.geometry.attributes.windHead.array.subarray(0, pointCount * 3));
      state.tailPositions = Array.from(flow.geometry.attributes.windTail.array.subarray(0, pointCount * 3));
    }
    return state;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    needsAnimation = false;
    pointCount = 0; arrowCount = 0;
    group.visible = false;
    group.removeFromParent();
    if (ready) for (const batch of [boundary, flow]) {
      batch.geometry.dispose(); batch.material.dispose();
    }
  }

  return { group, update, getState, dispose, get needsAnimation() { return needsAnimation; } };
}
