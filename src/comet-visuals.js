import * as THREE from 'three';
import { createCometDustModel } from './comet-dust-model.js';
import { COMET_CONFIG } from './comet-system.js';

const PC_SEGMENTS = 32;
const DUST_SEGMENTS = 24;
const STRANDS = 6;
const BETAS = [.15, .45, .8];
const MAX_AGE = 4.5;
const MAX_POINTS = 192;
const COMA_COLOR = new THREE.Color('#c7e2eb');
const ION_CORE = new THREE.Color('#d6f5ff');
const ION_EDGE = new THREE.Color('#8ddbff');
const DUST_CORE = new THREE.Color('#e9dfbf');
const DUST_EDGE = new THREE.Color('#bf9b62');
const smooth = THREE.MathUtils.smoothstep;
const clamp = THREE.MathUtils.clamp;
const positivePhase = value => ((value % 1) + 1) % 1;

export function cometTailLength(sample) {
  const activity = clamp(sample?.activity ?? 0, 0, 1);
  return activity * Math.min(2.8, .8 + .42 * (sample?.distance ?? sample?.distanceToSun ?? 0));
}

/** Conservative world-space radius used before the first GPU update. */
export function cometVisualEnvelope(sample, radius = .0225) {
  const distance = sample.distance ?? sample.distanceToSun;
  const dustVisibility = 1 - smooth(distance, 2.9 * COMET_CONFIG.perihelion, 3.6 * COMET_CONFIG.perihelion);
  return Math.max(radius * (1 + 3 * sample.activity), cometTailLength(sample), 3.5 * dustVisibility);
}

function createRibbonGeometry(lanes, segments) {
  const geometry = new THREE.BufferGeometry();
  const vertices = lanes * (segments + 1) * 2;
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices * 3), 3)
    .setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vertices * 2), 2));
  geometry.setAttribute('strand', new THREE.BufferAttribute(new Float32Array(vertices), 1));
  geometry.setAttribute('sampleAlpha', new THREE.BufferAttribute(new Float32Array(vertices), 1)
    .setUsage(THREE.DynamicDrawUsage));
  const indices = [];
  for (let lane = 0; lane < lanes; lane++) {
    for (let step = 0; step <= segments; step++) {
      for (let edge = 0; edge < 2; edge++) {
        const index = lane * (segments + 1) * 2 + step * 2 + edge;
        geometry.attributes.uv.setXY(index, edge * 2 - 1, step / segments);
        geometry.attributes.strand.setX(index, lane);
      }
      if (step === segments) continue;
      const left = lane * (segments + 1) * 2 + step * 2;
      indices.push(left, left + 2, left + 1, left + 1, left + 2, left + 3);
    }
  }
  geometry.setIndex(indices);
  return geometry;
}

function createTailMaterial(ion) {
  return new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 }, visibility: { value: 1 },
      coreColor: { value: (ion ? ION_CORE : DUST_CORE).clone() },
      edgeColor: { value: (ion ? ION_EDGE : DUST_EDGE).clone() },
    },
    vertexShader: `
      attribute float strand;
      attribute float sampleAlpha;
      varying vec2 tailUV;
      varying float tailStrand;
      varying float tailAlpha;
      void main() {
        tailUV = uv;
        tailStrand = strand;
        tailAlpha = sampleAlpha;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform float visibility;
      uniform vec3 coreColor;
      uniform vec3 edgeColor;
      varying vec2 tailUV;
      varying float tailStrand;
      varying float tailAlpha;
      void main() {
        float crossSection = 1.0 - smoothstep(.08, 1.0, abs(tailUV.x));
        float core = exp(-tailUV.x * tailUV.x * ${ion ? '19.0' : '3.5'});
        float ripples = .84 + .16 * sin(tailUV.y * ${ion ? '49.0' : '15.0'} - time * ${ion ? '3.0' : '.6'} + tailStrand * 1.47);
        float along = smoothstep(.0, .04, tailUV.y) * (1.0 - smoothstep(${ion ? '.60' : '.68'}, 1.0, tailUV.y));
        float alpha = crossSection * along * tailAlpha * visibility * ripples;
        if (alpha < .001) discard;
        gl_FragColor = vec4(mix(edgeColor, coreColor, core), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true, depthTest: true, depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true,
  });
}

function createComa() {
  const geometry = new THREE.PlaneGeometry(2, 2);
  const material = new THREE.ShaderMaterial({
    uniforms: { radius: { value: 0 }, opacity: { value: 0 }, time: { value: 0 }, color: { value: COMA_COLOR.clone() } },
    vertexShader: `
      uniform float radius;
      varying vec2 cloudUV;
      void main() {
        cloudUV = uv * 2.0 - 1.0;
        vec4 center = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        center.xy += position.xy * radius;
        gl_Position = projectionMatrix * center;
      }
    `,
    fragmentShader: `
      uniform float opacity;
      uniform float time;
      uniform vec3 color;
      varying vec2 cloudUV;
      void main() {
        float r2 = dot(cloudUV, cloudUV);
        if (r2 > 1.0) discard;
        float grain = .91 + .09 * sin(cloudUV.x * 17.0 + time * .12) * sin(cloudUV.y * 19.0 - time * .08);
        float alpha = (exp(-r2 * 3.8) - exp(-3.8)) * (1.0 - smoothstep(.65, 1.0, r2)) * opacity * grain;
        if (alpha < .001) discard;
        gl_FragColor = vec4(color, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true, depthTest: true, depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'comet-coma';
  mesh.renderOrder = 10;
  mesh.frustumCulled = false;
  return mesh;
}

function createDustPoints() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 3), 3)
    .setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('pointAlpha', new THREE.BufferAttribute(new Float32Array(MAX_POINTS), 1)
    .setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('pointSize', new THREE.BufferAttribute(new Float32Array(MAX_POINTS), 1));
  for (let index = 0; index < MAX_POINTS; index++) geometry.attributes.pointSize.setX(index, .8 + 1.1 * positivePhase(index * .754877666));
  geometry.setDrawRange(0, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: { pixelRatio: { value: 1 }, visibility: { value: 1 }, color: { value: DUST_CORE.clone() } },
    vertexShader: `
      attribute float pointAlpha;
      attribute float pointSize;
      uniform float pixelRatio;
      varying float grainAlpha;
      void main() {
        grainAlpha = pointAlpha;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = pointSize * pixelRatio;
      }
    `,
    fragmentShader: `
      uniform float visibility;
      uniform vec3 color;
      varying float grainAlpha;
      void main() {
        float radial = length(gl_PointCoord - .5) * 2.0;
        float alpha = (1.0 - smoothstep(.15, 1.0, radial)) * grainAlpha * visibility;
        if (alpha < .001) discard;
        gl_FragColor = vec4(color, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true, depthTest: true, depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'comet-dust-grains';
  points.renderOrder = 9;
  points.frustumCulled = false;
  return points;
}

/** A center-only effects transform, independently sampled from nucleus spin. */
export function createCometVisuals({ parent, radius = .0225, system } = {}) {
  if (!parent?.isObject3D || !(radius > 0) || !system?.sampleAt) {
    throw new Error('Comet effects need a scene parent, nucleus radius and orbit model.');
  }
  const group = new THREE.Group();
  group.name = 'comet-visuals';
  group.matrixAutoUpdate = false;
  group.visible = false;
  parent.add(group);
  const coma = createComa();
  const ion = new THREE.Mesh(createRibbonGeometry(STRANDS, PC_SEGMENTS), createTailMaterial(true));
  ion.name = 'comet-ion-tail';
  ion.frustumCulled = false;
  ion.renderOrder = 8;
  const dust = new THREE.Mesh(createRibbonGeometry(BETAS.length, DUST_SEGMENTS), createTailMaterial(false));
  dust.name = 'comet-dust-tail';
  dust.frustumCulled = false;
  dust.renderOrder = 7;
  const grains = createDustPoints();
  group.add(dust, ion, grains, coma);
  const dustModel = createCometDustModel({ system });
  const releaseSample = system.createSample();
  const centerlines = BETAS.map(() => Array.from({ length: DUST_SEGMENTS + 1 }, () => new THREE.Vector3()));
  const releaseActivity = BETAS.map(() => new Float32Array(DUST_SEGMENTS + 1));
  const dustOptions = BETAS.map((_, lane) => ({ steps: 20, seed: lane + 1 }));
  const side = new THREE.Vector3(), point = new THREE.Vector3(), tangent = new THREE.Vector3();
  const viewDirection = new THREE.Vector3(), cameraPosition = new THREE.Vector3();
  const cross = new THREE.Vector3(), laneOffset = new THREE.Vector3();
  const previousCamera = new THREE.Vector3(NaN, NaN, NaN);
  const center = new THREE.Vector3(), normal = new THREE.Vector3(), out = new THREE.Vector3();
  const previousCenter = new THREE.Vector3(NaN, NaN, NaN), previousOut = new THREE.Vector3(NaN, NaN, NaN);
  const worldMatrix = new THREE.Matrix4(), inverseParent = new THREE.Matrix4();
  const viewProjection = new THREE.Matrix4(), frustum = new THREE.Frustum();
  const sphere = new THREE.Sphere();
  let active = false, disposed = false, needsAnimation = false;
  let time = 0, visualTime = 0, previousTime = NaN, previousCompact = null;
  let ionLength = 0, comaRadius = 0, dustFade = 0, pointCount = 0;
  let ionSegments = PC_SEGMENTS, ribbonCount = STRANDS, activity = 0;
  let envelopeRadius = radius, projectedEnvelope = 0, lod = 'hidden';

  function updateTransform() {
    parent.updateWorldMatrix(true, false);
    inverseParent.copy(parent.matrixWorld).invert();
    worldMatrix.makeTranslation(center.x, center.y, center.z);
    group.matrix.multiplyMatrices(inverseParent, worldMatrix);
    group.matrix.decompose(group.position, group.quaternion, group.scale);
    group.updateWorldMatrix(false, false);
  }

  function billboardWidth(pathTangent) {
    side.crossVectors(viewDirection, pathTangent);
    if (side.lengthSq() < 1e-12) side.crossVectors(normal, pathTangent);
    if (side.lengthSq() < 1e-12) side.setFromMatrixColumn(camera.matrixWorld, 0);
    return side.normalize();
  }
  let camera;
  function writePair(geometry, index, origin, widthVector, width, opacity) {
    const { position, sampleAlpha } = geometry.attributes;
    point.copy(origin).addScaledVector(widthVector, -width);
    position.setXYZ(index, point.x, point.y, point.z);
    point.copy(origin).addScaledVector(widthVector, width);
    position.setXYZ(index + 1, point.x, point.y, point.z);
    sampleAlpha.setX(index, opacity);
    sampleAlpha.setX(index + 1, opacity);
  }

  function fillIon(compact) {
    ionSegments = compact ? 16 : PC_SEGMENTS;
    ribbonCount = compact ? 3 : STRANDS;
    const position = ion.geometry.attributes.position;
    const alpha = ion.geometry.attributes.sampleAlpha;
    const uv = ion.geometry.attributes.uv;
    cross.crossVectors(normal, out).normalize();
    for (let lane = 0; lane < STRANDS; lane++) {
      for (let step = 0; step <= PC_SEGMENTS; step++) {
        const s = Math.min(step, ionSegments) / ionSegments;
        const row = lane * (PC_SEGMENTS + 1) * 2 + step * 2;
        const wave = Math.sin(s * 12 + lane * 2.2) * Math.sin(Math.PI * s);
        const spread = (lane - (ribbonCount - 1) * .5) * radius * .30 * Math.sin(Math.PI * s);
        laneOffset.copy(out).multiplyScalar(s * ionLength)
          .addScaledVector(cross, spread + wave * .004 * ionLength);
        tangent.copy(out);
        const widthVector = billboardWidth(tangent);
        const primary = lane === 0;
        const width = radius * (primary ? .95 : .28) * (.30 + 1.5 * Math.sin(Math.PI * s)) * (1 - .72 * s);
        const opacity = lane < ribbonCount ? (primary ? .72 : .37) * activity : 0;
        writePair(ion.geometry, row, laneOffset, widthVector, width, opacity);
        uv.setXY(row, -1, s); uv.setXY(row + 1, 1, s);
      }
    }
    position.needsUpdate = alpha.needsUpdate = uv.needsUpdate = true;
    ion.geometry.setDrawRange(0, ((ribbonCount - 1) * PC_SEGMENTS + ionSegments) * 6);
  }

  function fillDust(compact) {
    const segments = compact ? 16 : DUST_SEGMENTS;
    let maxDistance = 0;
    for (let lane = 0; lane < BETAS.length; lane++) {
      for (let step = 0; step <= DUST_SEGMENTS; step++) {
        const s = Math.min(step, segments) / segments;
        const age = MAX_AGE * s;
        const entry = centerlines[lane][step];
        dustModel.samplePoint(time, age, BETAS[lane], entry, dustOptions[lane]);
        entry.sub(center);
        maxDistance = Math.max(maxDistance, entry.length());
        system.sampleAt(time - age, releaseSample);
        releaseActivity[lane][step] = releaseSample.activity;
      }
      for (let step = 0; step <= DUST_SEGMENTS; step++) {
        const s = Math.min(step, segments) / segments;
        const row = lane * (DUST_SEGMENTS + 1) * 2 + step * 2;
        const entry = centerlines[lane][step];
        const earlier = centerlines[lane][Math.max(0, step - 1)];
        const later = centerlines[lane][Math.min(segments, step + 1)];
        tangent.subVectors(later, earlier);
        if (tangent.lengthSq() < 1e-12) tangent.copy(out);
        const widthVector = billboardWidth(tangent.normalize());
        const width = s * (.025 + .16 * s) * dustFade;
        const opacity = .24 * releaseActivity[lane][step] * dustFade;
        writePair(dust.geometry, row, entry, widthVector, width, opacity);
        dust.geometry.attributes.uv.setXY(row, -1, s);
        dust.geometry.attributes.uv.setXY(row + 1, 1, s);
      }
    }
    for (const attribute of ['position', 'uv', 'sampleAlpha']) dust.geometry.attributes[attribute].needsUpdate = true;
    return maxDistance + .2;
  }

  function fillGrains() {
    const { position, pointAlpha } = grains.geometry.attributes;
    for (let index = 0; index < pointCount; index++) {
      const lane = index % BETAS.length;
      const s = positivePhase(index * .61803398875 + visualTime * .018);
      const coord = s * DUST_SEGMENTS;
      const first = Math.min(DUST_SEGMENTS - 1, Math.floor(coord));
      point.lerpVectors(centerlines[lane][first], centerlines[lane][first + 1], coord - first);
      const scatter = (.008 + .085 * s) * Math.sin(index * 9.173);
      point.addScaledVector(normal, scatter).addScaledVector(cross, .4 * scatter);
      position.setXYZ(index, point.x, point.y, point.z);
      const alpha = releaseActivity[lane][first] * dustFade * smooth(s, 0, .07) * (1 - smooth(s, .65, 1));
      pointAlpha.setX(index, .52 * alpha);
    }
    grains.geometry.setDrawRange(0, pointCount);
    position.needsUpdate = pointAlpha.needsUpdate = true;
  }

  function update(view, snapshot = {}) {
    if (disposed) return;
    camera = view;
    active = snapshot.active !== false;
    group.visible = false;
    needsAnimation = false;
    pointCount = 0;
    lod = 'hidden';
    const sample = snapshot.sample;
    if (!active || !camera || !sample?.center || !Number.isFinite(sample.activity)) return;
    time = Number.isFinite(snapshot.time) ? snapshot.time : Number.isFinite(sample.time) ? sample.time : 0;
    visualTime = positivePhase(time / COMET_CONFIG.period) * COMET_CONFIG.period;
    activity = clamp(sample.activity, 0, 1);
    center.copy(sample.center);
    out.copy(sample.out).normalize();
    normal.copy(sample.normal).normalize();
    ionLength = cometTailLength(sample);
    comaRadius = radius * (1 + 3 * activity);
    const distance = sample.distance ?? sample.distanceToSun;
    const q = COMET_CONFIG.perihelion;
    dustFade = 1 - smooth(distance, 2.9 * q, 3.6 * q);
    if (activity < .0005 && dustFade < .0005) return;
    updateTransform();
    camera.updateWorldMatrix(true, false);
    cameraPosition.setFromMatrixPosition(camera.matrixWorld);
    viewDirection.subVectors(cameraPosition, center).normalize();
    envelopeRadius = cometVisualEnvelope(sample, radius);
    sphere.center.copy(center); sphere.radius = envelopeRadius;
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(viewProjection, camera.coordinateSystem);
    if (!frustum.intersectsSphere(sphere)) return;
    const depth = Math.max(camera.near, cameraPosition.distanceTo(center));
    const height = Math.max(1, snapshot.height ?? 600);
    projectedEnvelope = height * .5 * envelopeRadius * camera.projectionMatrix.elements[5] / depth;
    if (projectedEnvelope < .6) return;
    const visibility = smooth(projectedEnvelope, .6, 2);
    const compact = !!(snapshot.mobile || snapshot.reduceMotion || snapshot.quality === 'standard');
    const changed = time !== previousTime || compact !== previousCompact || !previousCamera.equals(cameraPosition)
      || !previousCenter.equals(center) || !previousOut.equals(out);
    if (changed) {
      fillIon(compact);
      const dustRadius = fillDust(compact);
      envelopeRadius = Math.max(envelopeRadius, dustRadius);
      pointCount = compact ? 0 : MAX_POINTS;
      if (pointCount) fillGrains();
      previousTime = time;
      previousCompact = compact;
      previousCamera.copy(cameraPosition);
      previousCenter.copy(center);
      previousOut.copy(out);
    } else pointCount = compact ? 0 : MAX_POINTS;
    coma.visible = activity > .001;
    coma.material.uniforms.radius.value = comaRadius;
    coma.material.uniforms.opacity.value = .19 * activity * visibility;
    coma.material.uniforms.time.value = visualTime;
    ion.visible = activity > .001;
    ion.material.uniforms.time.value = visualTime;
    ion.material.uniforms.visibility.value = visibility;
    dust.visible = dustFade > .001;
    dust.material.uniforms.time.value = visualTime;
    dust.material.uniforms.visibility.value = visibility;
    grains.visible = pointCount > 0 && dustFade > .001;
    grains.material.uniforms.pixelRatio.value = snapshot.pixelRatio ?? 1;
    grains.material.uniforms.visibility.value = visibility;
    group.visible = true;
    lod = compact ? 'silhouette' : 'detail';
    needsAnimation = !snapshot.paused;
  }

  function getState({ samples = false } = {}) {
    const state = {
      active, visible: group.visible, time, activity, lod, needsAnimation,
      ionLength, comaRadius, envelopeRadius, projectedEnvelope, pointCount,
      ionSegments, ribbonCount,
      drawCalls: group.visible ? group.children.filter(child => child.visible).length : 0,
      geometryIds: group.children.map(mesh => mesh.geometry.id),
      materialIds: group.children.map(mesh => mesh.material.id),
      ionStart: center.toArray(), ionEnd: center.clone().addScaledVector(out, ionLength).toArray(),
    };
    if (samples) {
      state.dustCenterlines = centerlines.map(path => path.map(entry => entry.clone().add(center).toArray()));
      state.positions = Array.from(grains.geometry.attributes.position.array.subarray(0, pointCount * 3));
    }
    return state;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    group.visible = false;
    group.removeFromParent();
    for (const mesh of group.children) { mesh.geometry.dispose(); mesh.material.dispose(); }
    active = false; needsAnimation = false;
  }
  return { group, update, getState, dispose, get needsAnimation() { return needsAnimation; } };
}
