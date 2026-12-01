import * as THREE from 'three';

export const ENCELADUS_E_RING_DEMO_SECONDS = 8;
export const ENCELADUS_E_RING_RETURN_SECONDS = 6;
const MAX_SAMPLES = 96;
const MOBILE_SAMPLES = 48;
const START_FADE = .06;
const RETURN_COLOR = new THREE.Color('#ffe7b2');
const DISPERSE_COLOR = new THREE.Color('#b5e7ff');

const polarAngle = ({ x, z }) => Math.atan2(-z, x);
const polarRadius = ({ x, z }) => Math.hypot(x, z);
const finiteVector = (position) => position?.isVector3
  && Number.isFinite(position.x) && Number.isFinite(position.y) && Number.isFinite(position.z);
const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;

// Model units. The radius of maximum density comes from the shared moon orbit.
export function enceladusERingBounds(orbitRadius) {
  return {
    innerRadius: orbitRadius - .075,
    centerRadius: orbitRadius,
    outerRadius: orbitRadius + .535,
  };
}

function createRingMesh({ innerRadius, centerRadius, outerRadius }) {
  const geometry = new THREE.RingGeometry(innerRadius, outerRadius, 256, 10);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      innerRadius: { value: innerRadius },
      centerRadius: { value: centerRadius },
      outerRadius: { value: outerRadius },
      ringColor: { value: new THREE.Color('#a7bed1') },
    },
    vertexShader: `
      varying vec2 ringXZ;
      void main() {
        ringXZ = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float innerRadius;
      uniform float centerRadius;
      uniform float outerRadius;
      uniform vec3 ringColor;
      varying vec2 ringXZ;
      void main() {
        float radialDistance = length(ringXZ);
        float radialPixel = fwidth(radialDistance);
        float sigma = mix(.039, .157, smoothstep(-.009, .009, radialDistance - centerRadius));
        float delta = (radialDistance - centerRadius) / sqrt(sigma * sigma + radialPixel * radialPixel);
        float innerMask = smoothstep(innerRadius, innerRadius + max(.034, radialPixel), radialDistance);
        float outerMask = 1.0 - smoothstep(outerRadius - max(.13, radialPixel), outerRadius, radialDistance);
        float alpha = .38 * exp(-.5 * delta * delta) * innerMask * outerMask;
        if (alpha < .001) discard;
        gl_FragColor = vec4(ringColor, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    side: THREE.DoubleSide,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  material.forceSinglePass = true;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'enceladus-e-ring-band';
  return mesh;
}

function createDemoPoints() {
  const geometry = new THREE.BufferGeometry();
  for (const [attribute, size] of [['position', 3], ['sampleColor', 3], ['sampleAlpha', 1], ['sampleSize', 1]]) {
    geometry.setAttribute(attribute, new THREE.BufferAttribute(new Float32Array(MAX_SAMPLES * size), size)
      .setUsage(THREE.DynamicDrawUsage));
  }
  geometry.setDrawRange(0, 0);

  const material = new THREE.ShaderMaterial({
    uniforms: { dpr: { value: 1 } },
    vertexShader: `
      uniform float dpr;
      attribute vec3 sampleColor;
      attribute float sampleAlpha;
      attribute float sampleSize;
      varying vec3 particleColor;
      varying float particleAlpha;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = sampleSize * dpr;
        particleColor = sampleColor;
        particleAlpha = sampleAlpha;
      }
    `,
    fragmentShader: `
      varying vec3 particleColor;
      varying float particleAlpha;
      void main() {
        float radius = length(gl_PointCoord - vec2(.5)) * 2.0;
        float core = 1.0 - smoothstep(.21, .61, radius);
        float fringe = (1.0 - smoothstep(.37, .98, radius)) * .44;
        float alpha = particleAlpha * max(core, fringe);
        if (alpha < .005) discard;
        gl_FragColor = vec4(particleColor, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'enceladus-e-ring-paths';
  points.renderOrder = 2;
  points.frustumCulled = false;
  points.visible = false;
  return points;
}

function createSamples() {
  const phase = index => (index * .61803398875) % 1;
  // Interleave branches and bands so mobile keeps the same first 48 IDs.
  return Array.from({ length: MAX_SAMPLES }, (_, index) => {
    const seed = phase(index + 1);
    return {
      id: index,
      returns: index % 3 === 0,
      seed,
      launchDelay: phase(index + 12) * 1.75,
      size: 2.1 + seed * 1.8,
    };
  });
}

function samplePath(target, demo, descriptor, elapsed) {
  const { returns, seed, launchDelay } = descriptor;
  const duration = returns ? ENCELADUS_E_RING_RETURN_SECONDS : ENCELADUS_E_RING_DEMO_SECONDS;
  const phase = (elapsed - launchDelay) / (duration - launchDelay);
  const opacity = smooth(phase, 0, START_FADE) * (1 - smooth(phase, returns ? .86 : .72, 1));
  if (opacity <= .001) return 0;
  const bulge = Math.sin(Math.PI * phase);
  const exit = phase ** 1.08;
  const angle = returns
    ? demo.startAngle + demo.returnAngleDelta * phase + (seed - .5) * .093 * bulge
    : demo.startAngle + (1.69 + seed * .89) * exit;
  const radius = returns
    ? mix(demo.startRadius, demo.returnRadius, phase) + (.025 + seed * .074) * bulge
    : mix(demo.startRadius, demo.centerRadius + .1 + seed * .26, exit);
  const height = returns
    ? mix(demo.startY, demo.returnY, phase) - (.145 + seed * .105) * bulge
    : demo.startY * (1 - exit) - (.022 + seed * .077) * bulge;
  target.set(Math.cos(angle) * radius, height, -Math.sin(angle) * radius);
  return opacity * (returns ? .92 : .78);
}

/**
 * The annulus and its educational paths share Saturn's equatorial frame.
 */
export function createEnceladusERing({ frame, orbitRadius } = {}) {
  if (!frame?.isObject3D || !Number.isFinite(orbitRadius) || orbitRadius <= .075) {
    throw new Error('Enceladus E ring requires Saturn’s ring frame and a valid orbit radius.');
  }
  const bounds = enceladusERingBounds(orbitRadius);
  const group = new THREE.Group();
  group.name = 'enceladus-e-ring';
  group.visible = false;
  const ring = createRingMesh(bounds);
  const points = createDemoPoints();
  group.add(ring, points);
  frame.add(group);

  const descriptors = createSamples();
  const currentPoint = new THREE.Vector3();
  const visibleIds = new Uint8Array(MAX_SAMPLES);
  let demo = null;
  let elapsed = 0;
  let sampleCount = 0;
  let returnCount = 0;
  let needsAnimation = false;
  let playing = false;
  let disposed = false;
  let sampledTime = -1;
  let sampledMobile;

  function hidePoints() {
    points.visible = false;
    points.geometry.setDrawRange(0, 0);
    sampleCount = 0;
    returnCount = 0;
    sampledTime = -1;
  }

  function startDemo({ localTime = 0, moonPosition, moonEndPosition = moonPosition,
    ventPosition = moonPosition, moonAngleAdvance } = {}) {
    if (disposed || !Number.isFinite(localTime) || !finiteVector(moonPosition)
      || !finiteVector(moonEndPosition) || !finiteVector(ventPosition)) return false;
    const moonAngle = polarAngle(moonPosition);
    const startAngle = polarAngle(ventPosition);
    const endAngle = polarAngle(moonEndPosition);
    const delta = endAngle - startAngle;
    const offset = moonAngle - startAngle;
    demo = {
      localTime,
      startAngle,
      startRadius: polarRadius(ventPosition),
      startY: ventPosition.y,
      returnAngleDelta: Number.isFinite(moonAngleAdvance)
        ? moonAngleAdvance + Math.atan2(Math.sin(offset), Math.cos(offset))
        : Math.atan2(Math.sin(delta), Math.cos(delta)),
      returnRadius: polarRadius(moonEndPosition),
      returnY: moonEndPosition.y,
      centerRadius: orbitRadius,
    };
    elapsed = 0;
    playing = false;
    hidePoints();
    return true;
  }

  function stopDemo() {
    demo = null;
    elapsed = 0;
    needsAnimation = false;
    playing = false;
    hidePoints();
  }

  function update(_camera, { active = false, time = 0, playing: advance = false,
    mobile = false, pixelRatio = 1 } = {}) {
    if (disposed) return;
    group.visible = !!active;
    needsAnimation = false;
    playing = false;
    if (!active || !demo) {
      hidePoints();
      return;
    }

    elapsed = Math.max(0, Number.isFinite(time) ? time - demo.localTime : 0);
    if (elapsed >= ENCELADUS_E_RING_DEMO_SECONDS) {
      elapsed = ENCELADUS_E_RING_DEMO_SECONDS;
      demo = null;
      hidePoints();
      return;
    }

    playing = !!advance;
    needsAnimation = playing;
    points.material.uniforms.dpr.value = Number.isFinite(pixelRatio) ? Math.max(1, pixelRatio) : 1;
    if (sampledTime === elapsed && sampledMobile === mobile) return;
    sampledTime = elapsed;
    sampledMobile = mobile;
    sampleCount = 0;
    returnCount = 0;
    const { position, sampleColor, sampleAlpha, sampleSize } = points.geometry.attributes;
    const capacity = mobile ? MOBILE_SAMPLES : MAX_SAMPLES;
    for (let index = 0; index < capacity; index++) {
      const descriptor = descriptors[index];
      const opacity = samplePath(currentPoint, demo, descriptor, elapsed);
      if (!opacity) continue;
      const color = descriptor.returns ? RETURN_COLOR : DISPERSE_COLOR;
      position.setXYZ(sampleCount, currentPoint.x, currentPoint.y, currentPoint.z);
      sampleColor.setXYZ(sampleCount, color.r, color.g, color.b);
      sampleAlpha.setX(sampleCount, opacity);
      sampleSize.setX(sampleCount, descriptor.size);
      visibleIds[sampleCount] = descriptor.id;
      if (descriptor.returns) returnCount++;
      sampleCount++;
    }
    points.geometry.setDrawRange(0, sampleCount);
    points.visible = sampleCount > 0;
    for (const attribute of [position, sampleColor, sampleAlpha, sampleSize]) attribute.needsUpdate = true;
  }

  function getState({ samples = false } = {}) {
    const state = {
      visible: group.visible,
      ...bounds,
      demoActive: demo !== null,
      demoPlaying: playing,
      elapsed,
      sampleCount,
      returnCount,
      disperseCount: sampleCount - returnCount,
      drawCalls: group.visible ? 1 + Number(points.visible) : 0,
      geometryIds: [ring.geometry.id, points.geometry.id],
      materialIds: [ring.material.id, points.material.id],
    };
    if (samples) {
      state.sampleIds = Array.from(visibleIds.subarray(0, sampleCount));
      state.positions = Array.from(points.geometry.attributes.position.array.subarray(0, sampleCount * 3));
    }
    return state;
  }

  function dispose() {
    if (disposed) return;
    stopDemo();
    disposed = true;
    group.visible = false;
    group.removeFromParent();
    for (const mesh of [ring, points]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }

  return { group, update, startDemo, stopDemo, getState, dispose, get needsAnimation() { return needsAnimation; } };
}
