import * as THREE from 'three';

const EQUATOR_RADIUS_KM = 24766;
const ringRatio = radiusKm => radiusKm / EQUATOR_RADIUS_KM;

export const NEPTUNE_RING_CONFIG = Object.freeze({
  equatorRadiusKm: EQUATOR_RADIUS_KM,
  innerRadiusR: 1.55,
  outerRadiusR: 2.64,
  segments: 192,
  color: '#B6B2A9',
  rings: Object.freeze([
    Object.freeze({ id: 'galle', radiusKm: 42000, radiusR: ringRatio(42000), widthR: .080, alpha: .10 }),
    Object.freeze({ id: 'leverrier', radiusKm: 53200, radiusR: ringRatio(53200), widthR: .024, alpha: .27 }),
    Object.freeze({ id: 'lassell', radiusKm: 55200, radiusR: ringRatio(55200), innerR: ringRatio(53200), outerR: ringRatio(57200), alpha: .055 }),
    Object.freeze({ id: 'arago', radiusKm: 57200, radiusR: ringRatio(57200), widthR: .020, alpha: .16 }),
    Object.freeze({ id: 'adams', radiusKm: 62933, radiusR: ringRatio(62933), widthR: .024, alpha: .22 }),
  ]),
  arcs: Object.freeze([
    Object.freeze({ id: 'fraternite', angleDeg: 0, widthDeg: 9, alpha: .24 }),
    Object.freeze({ id: 'egalite', angleDeg: 13, widthDeg: 6, alpha: .17 }),
    Object.freeze({ id: 'liberte', angleDeg: 26, widthDeg: 4, alpha: .10 }),
    Object.freeze({ id: 'courage', angleDeg: 33, widthDeg: 4, alpha: .07 }),
  ]),
});

export function ringRadius(radiusKm, planetRadius) {
  return radiusKm / EQUATOR_RADIUS_KM * planetRadius;
}

const glslNumber = value => Number(value).toFixed(9);
const narrowRings = NEPTUNE_RING_CONFIG.rings.filter(ring => ring.widthR);
const radialTerms = narrowRings.map(ring =>
  `${glslNumber(ring.alpha)} * gaussianBand(radiusR, ${glslNumber(ring.radiusR)}, ${glslNumber(ring.widthR)}, radialPixel)`);
const arcTerms = NEPTUNE_RING_CONFIG.arcs.map(arc =>
  `${glslNumber(arc.alpha)} * angularBand(angle, ${glslNumber(THREE.MathUtils.degToRad(arc.angleDeg))}, ${glslNumber(THREE.MathUtils.degToRad(arc.widthDeg))}, angularPixel)`);
const lassell = NEPTUNE_RING_CONFIG.rings.find(ring => ring.id === 'lassell');
const adams = NEPTUNE_RING_CONFIG.rings.find(ring => ring.id === 'adams');

const vertexShader = `
  uniform float planetRadius;
  varying vec2 ringXZ;
  void main() {
    ringXZ = position.xz / planetRadius;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const fragmentShader = `
  uniform vec3 ringColor;
  uniform float ringGain;
  uniform float ringVisibility;
  varying vec2 ringXZ;

  float gaussianBand(float radiusR, float center, float fullWidth, float pixelWidth) {
    float sigma = fullWidth / 2.355;
    float sigmaEff = sqrt(sigma * sigma + 0.25 * pixelWidth * pixelWidth);
    float delta = (radiusR - center) / sigmaEff;
    return exp(-0.5 * delta * delta) * sigma / sigmaEff;
  }

  float angularBand(float angle, float center, float fullWidth, float pixelWidth) {
    float delta = abs(atan(sin(angle - center), cos(angle - center)));
    float halfWidth = 0.5 * fullWidth;
    float edge = max(0.18 * fullWidth, 0.5 * pixelWidth);
    float mask = 1.0 - smoothstep(max(0.0, halfWidth - edge), halfWidth + edge, delta);
    return mask * min(1.0, fullWidth / (2.0 * edge));
  }

  void main() {
    float radiusR = length(ringXZ);
    float radialPixel = max(fwidth(radiusR), 0.000001);
    float angle = atan(ringXZ.y, ringXZ.x);
    // Differentiate continuous Cartesian coordinates, avoiding atan's wrap seam.
    vec2 angleGradient = vec2(-ringXZ.y, ringXZ.x) / max(dot(ringXZ, ringXZ), 0.000001);
    float angularPixel = abs(dot(angleGradient, dFdx(ringXZ))) + abs(dot(angleGradient, dFdy(ringXZ)));
    float edgeWidth = max(0.015, radialPixel);
    float diffuse = smoothstep(${glslNumber(lassell.innerR)}, ${glslNumber(lassell.innerR)} + edgeWidth, radiusR)
      * (1.0 - smoothstep(${glslNumber(lassell.outerR)} - edgeWidth, ${glslNumber(lassell.outerR)}, radiusR));
    float density = ${radialTerms.join('\n      + ')} + ${glslNumber(lassell.alpha)} * diffuse;
    float arcs = ${arcTerms.join('\n      + ')};
    density += gaussianBand(radiusR, ${glslNumber(adams.radiusR)}, ${glslNumber(adams.widthR)}, radialPixel) * arcs;
    float alpha = min(0.65, density * ringGain * ringVisibility);
    if (alpha < 0.001) discard;
    gl_FragColor = vec4(ringColor, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Attach one visual ring mesh to an equatorial frame independent of cloud spin. */
export function createNeptuneRings({ radius, holder, body, tilt = 28 }) {
  if (!(radius > 0) || !Number.isFinite(radius) || !holder || !body) {
    throw new Error('A positive Neptune radius, holder and body are required.');
  }
  const originalParent = body.parent;
  const originalTiltX = body.rotation.x;
  const originalTiltZ = body.rotation.z;
  const frame = new THREE.Group();
  frame.name = 'neptune-equator';
  holder.add(frame);
  frame.add(body);
  body.rotation.set(0, body.rotation.y, 0);

  const outerRadius = radius * NEPTUNE_RING_CONFIG.outerRadiusR;
  const geometry = new THREE.RingGeometry(radius * NEPTUNE_RING_CONFIG.innerRadiusR, outerRadius, NEPTUNE_RING_CONFIG.segments, 1);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      planetRadius: { value: radius },
      ringColor: { value: new THREE.Color(NEPTUNE_RING_CONFIG.color) },
      ringGain: { value: 1 },
      ringVisibility: { value: 0 },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    forceSinglePass: true,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'neptune-rings';
  mesh.visible = false;
  frame.add(mesh);

  const worldTilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), THREE.MathUtils.degToRad(tilt));
  const parentRotation = new THREE.Quaternion();
  const center = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const viewCenter = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const lineOfSight = new THREE.Vector3();
  const clipMatrix = new THREE.Matrix4();
  const frustum = new THREE.Frustum();
  const bounds = new THREE.Sphere();
  let disposed = false;
  let emphasized = false;
  let projectedOuterRadius = 0;

  function updateTransform() {
    if (disposed) return;
    holder.updateWorldMatrix(true, false);
    holder.getWorldQuaternion(parentRotation);
    frame.quaternion.copy(parentRotation).invert().multiply(worldTilt);
    frame.updateWorldMatrix(false, true);
  }

  function update(camera, height, { visible = true } = {}) {
    if (disposed) return;
    frame.updateWorldMatrix(true, false);
    camera.updateWorldMatrix(true, false);
    frame.getWorldPosition(center);
    frame.getWorldScale(scale);
    bounds.center.copy(center);
    bounds.radius = outerRadius * Math.max(Math.abs(scale.x), Math.abs(scale.y), Math.abs(scale.z));
    viewCenter.copy(center).applyMatrix4(camera.matrixWorldInverse);
    const depth = -viewCenter.z;
    projectedOuterRadius = Math.max(0, height) * bounds.radius * camera.projectionMatrix.elements[5]
      / (2 * Math.max(camera.near, depth));
    clipMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(clipMatrix);
    camera.getWorldPosition(eye);
    lineOfSight.subVectors(eye, center).normalize();
    normal.set(0, 1, 0).transformDirection(frame.matrixWorld);
    const facing = Math.abs(normal.dot(lineOfSight));
    const distanceFade = THREE.MathUtils.smoothstep(projectedOuterRadius, 10, 30);
    const edgeFade = THREE.MathUtils.smoothstep(facing, .02, .08);
    const visibility = visible && depth + bounds.radius > camera.near && frustum.intersectsSphere(bounds)
      ? distanceFade * edgeFade : 0;
    material.uniforms.ringVisibility.value = visibility;
    mesh.visible = visibility > 0;
  }

  function setEmphasis(on) {
    emphasized = Boolean(on);
    material.uniforms.ringGain.value = emphasized ? 1.8 : 1;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    originalParent?.add(body);
    body.rotation.set(originalTiltX, body.rotation.y, originalTiltZ);
    frame.remove(mesh);
    frame.removeFromParent();
    geometry.dispose();
    material.dispose();
  }

  updateTransform();
  return {
    frame, mesh, outerRadius, updateTransform, update, setEmphasis, dispose,
    get emphasized() { return emphasized; },
    get projectedOuterRadius() { return projectedOuterRadius; },
    get visibility() { return material.uniforms.ringVisibility.value; },
  };
}
