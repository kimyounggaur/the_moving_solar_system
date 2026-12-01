import * as THREE from 'three';
import { ENCELADUS_VENTS } from './enceladus-landmarks.js';
import { createWindMarkerBatch } from './solar-wind-materials.js';

export const ENCELADUS_PLUME_ENVELOPE = 3;
const POINT_LIMIT = 480;
const RIBBON_SEGMENTS = 20;
const VENT_HEIGHTS = [1.44, .91, 1.16, 1.82];
const VENT_STRENGTHS = [.91, .68, .8, .76];

/** Geometry UV, with v=1 at the north pole. Keep map rotation on the body. */
export function enceladusUvNormal(u, v, out = new THREE.Vector3()) {
  const longitude = Math.PI * 2 * u;
  const colatitude = Math.PI * (1 - v);
  const horizontal = Math.sin(colatitude);
  return out.set(-Math.cos(longitude) * horizontal, Math.cos(colatitude),
    Math.sin(longitude) * horizontal);
}

const vents = ENCELADUS_VENTS.map((source, index) => {
  const normal = enceladusUvNormal(source.u, source.v);
  const tangent = new THREE.Vector3(normal.z, 0, -normal.x);
  if (tangent.lengthSq() < 1e-10) tangent.set(1, 0, 0);
  tangent.normalize();
  const bitangent = new THREE.Vector3().crossVectors(normal, tangent).normalize();
  return {
    ...source, normal, tangent, bitangent, origin: normal.clone().multiplyScalar(1.005),
    height: VENT_HEIGHTS[index % VENT_HEIGHTS.length],
    strength: VENT_STRENGTHS[index % VENT_STRENGTHS.length],
  };
});

export function enceladusPlumeFocus(out = new THREE.Vector3()) {
  out.set(0, 0, 0);
  for (const vent of vents) out.add(vent.normal);
  return out.lengthSq() > 0 ? out.normalize() : out.set(0, -1, 0);
}

function noise(index, channel) {
  let value = Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(channel, 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b);
  return ((value ^ (value >>> 16)) >>> 0) / 0x100000000;
}

function createIceSamples() {
  return Array.from({ length: POINT_LIMIT }, (_, index) => {
    const vent = vents[index % vents.length];
    const azimuth = noise(index, 4) * Math.PI * 2;
    const spread = Math.sqrt(noise(index, 5)) * .155;
    return {
      vent, phase: noise(index, 1), life: .9 + 1.5 * noise(index, 2),
      length: vent.height * (.63 + .37 * noise(index, 3)),
      spreadA: spread * Math.cos(azimuth), spreadB: spread * Math.sin(azimuth),
      diameter: 1.15 + 1.3 * noise(index, 6), brightness: .29 + .53 * noise(index, 7),
      palette: noise(index, 8),
    };
  });
}

const ribbonVertex = `
  attribute vec3 ventOrigin;
  attribute vec3 ventAxis;
  attribute vec3 ventBend;
  attribute vec4 ventStyle;
  uniform float localTime;
  varying vec2 ribbonUV;
  varying float strength;

  void main() {
    float h = position.y;
    float wave = sin(localTime * ventStyle.w + ventStyle.z);
    float reach = ventStyle.x * (0.96 + 0.04 * wave);
    vec3 localCenter = ventOrigin + ventAxis * (h * reach) + ventBend * h * h;
    vec4 center = modelViewMatrix * vec4(localCenter, 1.0);
    vec3 viewAxis = mat3(modelViewMatrix) * (ventAxis * reach + 2.0 * ventBend * h);
    vec2 across = vec2(-viewAxis.y, viewAxis.x);
    float crossLength = length(across);
    across = crossLength > .0000001 ? across / crossLength : vec2(1.0, 0.0);
    float unitRadius = length(modelViewMatrix[0].xyz);
    float halfWidth = (0.014 + 0.066 * h + 0.059 * h * h) * unitRadius;
    center.xy += across * position.x * halfWidth;
    gl_Position = projectionMatrix * center;
    ribbonUV = position.xy;
    strength = ventStyle.y * (0.91 + 0.09 * wave);
  }
`;

const ribbonFragment = `
  uniform float visibility;
  uniform float backlight;
  uniform vec3 haloColor;
  uniform vec3 coreColor;
  varying vec2 ribbonUV;
  varying float strength;

  void main() {
    float h = ribbonUV.y;
    float x = abs(ribbonUV.x);
    float core = 1.0 - smoothstep(.03, .34, x);
    float halo = 1.0 - smoothstep(.18, 1.0, x);
    float root = smoothstep(0.0, .025, h);
    float taper = 1.0 - smoothstep(.34, 1.0, h);
    float alpha = root * taper * ((core * (1.0 - .65 * h)) * .58 + halo * .27);
    alpha *= visibility * strength * (.76 + .24 * backlight);
    if (alpha < .001) discard;
    gl_FragColor = vec4(mix(haloColor, coreColor, core), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function createRibbons() {
  const geometry = new THREE.InstancedBufferGeometry();
  const positions = [];
  const indices = [];
  for (let i = 0; i <= RIBBON_SEGMENTS; i++) {
    const height = i / RIBBON_SEGMENTS;
    positions.push(-1, height, 0, 1, height, 0);
    if (i) {
      const k = 2 * (i - 1);
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  const origins = [];
  const axes = [];
  const bends = [];
  const styles = [];
  const axis = new THREE.Vector3(), bend = new THREE.Vector3();
  for (let layer = 0; layer < 2; layer++) {
    // Primary ribbons precede the shorter and dimmer branches at each vent.
    for (let index = 0; index < vents.length; index++) {
      const vent = vents[index];
      const sign = index % 2 ? -1 : 1;
      axis.copy(vent.normal).addScaledVector(vent.tangent, sign * (layer ? -.085 : .025)).normalize();
      bend.copy(vent.tangent).multiplyScalar(sign * (layer ? -.13 : .11));
      origins.push(...vent.origin.toArray());
      axes.push(...axis.toArray());
      bends.push(...bend.toArray());
      styles.push(vent.height * (layer ? .74 : 1), vent.strength * (layer ? .48 : 1),
        1.57 * index + .78 * layer, 1.25 + .19 * index);
    }
  }
  for (const [name, values, size] of [
    ['ventOrigin', origins, 3], ['ventAxis', axes, 3], ['ventBend', bends, 3], ['ventStyle', styles, 4],
  ]) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(values), size));
  geometry.instanceCount = 0;

  const material = new THREE.ShaderMaterial({
    vertexShader: ribbonVertex, fragmentShader: ribbonFragment,
    uniforms: {
      localTime: { value: 0 }, visibility: { value: 0 }, backlight: { value: 0 },
      haloColor: { value: new THREE.Color('#78b7dc') },
      coreColor: { value: new THREE.Color('#effbff') },
    },
    depthTest: true, depthWrite: false, transparent: true,
    side: THREE.DoubleSide, forceSinglePass: true,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'enceladus-plume-ribbons';
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  return mesh;
}

/** One anchored ribbon batch and one ice-point batch, sampled with scene-owned time. */
export function createEnceladusPlume({ body, radius }) {
  if (!body?.isObject3D || !Number.isFinite(radius) || radius <= 0 || !vents.length) {
    throw new Error('Enceladus plume needs a body, radius, and verified vent locations.');
  }
  const group = new THREE.Group();
  group.name = 'enceladus-plume';
  group.scale.setScalar(radius);
  group.visible = false;
  const ribbons = createRibbons();
  const points = createWindMarkerBatch('enceladus-plume-ice', POINT_LIMIT);
  points.material.forceSinglePass = true;
  points.material.uniforms.windColor.value.set('#f4fbff');
  points.material.uniforms.windGoldColor.value.set('#b4dcff');
  points.renderOrder = 9;
  const pointAttributes = points.geometry.attributes;
  const changedAttributes = ['windHead', 'windSize', 'windAlpha', 'windPalette']
    .map(name => pointAttributes[name]);
  group.add(ribbons, points);
  body.add(group);

  const samples = createIceSamples();
  const frustum = new THREE.Frustum();
  const viewProjection = new THREE.Matrix4();
  const bounds = new THREE.Sphere();
  const center = new THREE.Vector3();
  const point = new THREE.Vector3();
  const toSun = new THREE.Vector3(), toCamera = new THREE.Vector3();
  let previousSampleTime = NaN, previousSampleCount = 0;
  let active = false, disposed = false, needsAnimation = false;
  let pointCount = 0, ribbonCount = 0, time = 0, projectedRadius = 0, lod = 'hidden';

  function fillPoints(count) {
    if (count === previousSampleCount && time === previousSampleTime) return;
    for (let index = 0; index < count; index++) {
      const sample = samples[index];
      const phase = (time / sample.life + sample.phase) % 1;
      const distance = sample.length * phase * (.83 + .17 * phase);
      const width = distance * (.38 + .62 * phase);
      const side = sample.spreadA * width + .045 * distance * phase;
      const opacity = THREE.MathUtils.smoothstep(phase, 0, .06) *
        (1 - THREE.MathUtils.smoothstep(phase, .55, 1));
      point.copy(sample.vent.origin).addScaledVector(sample.vent.normal, distance)
        .addScaledVector(sample.vent.tangent, side)
        .addScaledVector(sample.vent.bitangent, sample.spreadB * width);
      pointAttributes.windHead.setXYZ(index, point.x, point.y, point.z);
      pointAttributes.windSize.setX(index, sample.diameter * (1 - .27 * phase));
      pointAttributes.windAlpha.setX(index, opacity * sample.brightness);
      pointAttributes.windPalette.setX(index, sample.palette);
    }
    for (const attribute of changedAttributes) attribute.needsUpdate = true;
    previousSampleTime = time;
    previousSampleCount = count;
  }

  function update(camera, snapshot = {}) {
    if (disposed) return;
    active = Boolean(snapshot.active);
    time = Number.isFinite(snapshot.time) ? Math.max(0, snapshot.time) : 0;
    group.visible = false;
    needsAnimation = false;
    projectedRadius = 0;
    pointCount = 0;
    ribbonCount = 0;
    lod = 'hidden';
    if (!active || !camera) return;

    group.updateWorldMatrix(true, false);
    camera.updateWorldMatrix(true, false);
    bounds.center.setFromMatrixPosition(group.matrixWorld);
    const worldRadius = group.matrixWorld.getMaxScaleOnAxis();
    bounds.radius = ENCELADUS_PLUME_ENVELOPE * worldRadius;
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(viewProjection, camera.coordinateSystem);
    if (!frustum.intersectsSphere(bounds)) return;

    const width = Math.max(1, snapshot.width ?? 800);
    const height = Math.max(1, snapshot.height ?? 600);
    center.copy(bounds.center).applyMatrix4(camera.matrixWorldInverse);
    const perspectiveDepth = camera.isPerspectiveCamera ? Math.max(camera.near, -center.z) : 1;
    projectedRadius = height * .5 * worldRadius * camera.projectionMatrix.elements[5] / perspectiveDepth;
    const visibility = THREE.MathUtils.smoothstep(projectedRadius, 7, 9.5);
    if (visibility <= .001) return;
    const detail = THREE.MathUtils.smoothstep(projectedRadius, 20, 25);

    let backlight = 0;
    const sun = snapshot.sunPosition;
    if (sun && Number.isFinite(sun.x) && Number.isFinite(sun.y) && Number.isFinite(sun.z)) {
      toSun.subVectors(sun, bounds.center).normalize();
      toCamera.setFromMatrixPosition(camera.matrixWorld).sub(bounds.center).normalize();
      backlight = THREE.MathUtils.smoothstep(-toSun.dot(toCamera), .12, .93);
    }
    const compact = snapshot.mobile || snapshot.quality === 'standard' || snapshot.reduceMotion;
    ribbonCount = (compact ? 1 : 2) * vents.length;
    ribbons.geometry.instanceCount = ribbonCount;
    const ribbonUniforms = ribbons.material.uniforms;
    ribbonUniforms.localTime.value = time;
    ribbonUniforms.visibility.value = visibility;
    ribbonUniforms.backlight.value = backlight;
    pointCount = detail > .001 ? (snapshot.reduceMotion ? 80 : compact ? 200 : POINT_LIMIT) : 0;
    points.geometry.instanceCount = pointCount;
    points.visible = pointCount > 0;
    if (pointCount) {
      fillPoints(pointCount);
      points.material.uniforms.viewport.value.set(width, height);
      points.material.uniforms.visibility.value = detail * visibility * (.8 + .2 * backlight);
      points.material.uniforms.cameraNear.value = camera.near;
    }
    lod = pointCount ? 'detail' : 'silhouette';
    group.visible = true;
    needsAnimation = !snapshot.paused;
  }

  function getState({ samples: includeSamples = false } = {}) {
    const state = {
      active, visible: group.visible, time, lod, projectedRadius, pointCount, ribbonCount, needsAnimation,
      drawCalls: group.visible ? 1 + Number(points.visible) : 0,
      geometryIds: [ribbons.geometry.id, points.geometry.id],
      materialIds: [ribbons.material.id, points.material.id],
      origins: vents.map(vent => ({
        id: vent.id, stripe: vent.stripe, u: vent.u, v: vent.v,
        normal: vent.normal.toArray(), local: vent.origin.clone().multiplyScalar(radius).toArray(),
        height: vent.height,
      })),
    };
    if (includeSamples) {
      state.positions = Array.from(pointAttributes.windHead.array.subarray(0, pointCount * 3));
    }
    return state;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    group.visible = false;
    group.removeFromParent();
    for (const mesh of [ribbons, points]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    active = false;
    needsAnimation = false;
    pointCount = 0;
    ribbonCount = 0;
    lod = 'hidden';
  }

  return { group, update, getState, dispose, get needsAnimation() { return needsAnimation; } };
}
