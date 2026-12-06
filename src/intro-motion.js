import * as THREE from 'three';

export const INTRO_COMMON_MS = 3600;
export const INTRO_BRANCH_MS = 750;

// Top-left origin in the original 2048 × 1024 map. SphereGeometry maps row zero to UV.y=1.
export const INTRO_CRATER = Object.freeze({ u: 971 / 2048, row: 219 / 1024 });
const tau = Math.PI * 2;
export const INTRO_ROTATION_MS = 60000; // Accelerated visual rotation; not real lunar time.
const origin = new THREE.Vector3();
const cameraPoint = new THREE.Vector3();
const pointNdc = new THREE.Vector3();
const mapAnchor = new THREE.Vector3(
  -Math.cos(tau * INTRO_CRATER.u) * Math.sin(Math.PI * INTRO_CRATER.row),
  Math.cos(Math.PI * INTRO_CRATER.row),
  Math.sin(tau * INTRO_CRATER.u) * Math.sin(Math.PI * INTRO_CRATER.row),
);
const litRim = new THREE.Vector3(-0.21, 0.24, 0.947).normalize();
const smooth = (t) => { t = THREE.MathUtils.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const mix = THREE.MathUtils.lerp;

function screenPoint(world, camera, width, height) {
  pointNdc.copy(world).project(camera);
  return { x: (1 + pointNdc.x) * width / 2, y: (1 - pointNdc.y) * height / 2 };
}

// Horizontal tangents to a sphere in camera space. An off-axis or asymmetric
// frustum still measures against the camera's actual projection, in CSS pixels.
export function projectIntroMoon(camera, worldCenter, radius, width, height) {
  camera.updateWorldMatrix(true, false);
  cameraPoint.copy(worldCenter).applyMatrix4(camera.matrixWorldInverse);
  const depth = -cameraPoint.z;
  if (!(depth > radius && radius > 0 && width > 0 && height > 0)) return null;
  const denominator = depth * depth - radius * radius;
  const focalX = width * camera.projectionMatrix.elements[0] / 2;
  const diameter = 2 * focalX * radius * Math.sqrt(denominator + cameraPoint.x ** 2) / denominator;
  return { center: screenPoint(worldCenter, camera, width, height), diameter, fov: camera.fov };
}

export function sampleIntroCommon(commonMs, width, height, panelRect = null) {
  const t = smooth(commonMs / INTRO_COMMON_MS);
  const portrait = width < height;
  function safeAnchor(x, y) {
    x *= width; y *= height;
    // Adjust the endpoints before interpolating so the Moon cannot jump when the
    // path crosses the edge of a large title card (e.g. at 200% text).
    if (panelRect && x > panelRect.left - 24 && x < panelRect.right + 24 &&
        y > panelRect.top - 24 && y < panelRect.bottom + 24) {
      if (portrait) y = Math.max(height * 0.10, panelRect.top - height * 0.08);
      else x = Math.min(width * 0.91, panelRect.right + width * 0.05);
    }
    return { x, y };
  }
  const first = safeAnchor(0.67, portrait ? 0.33 : 0.60);
  const last = safeAnchor(0.49, portrait ? 0.27 : 0.48);
  return {
    anchor: { x: mix(first.x, last.x, t), y: mix(first.y, last.y, t) },
    radius: Math.min(width, 2.25 * height) * mix(0.88, 0.43, t),
    dither: 0.50 * (1 - smooth(commonMs / 1100)),
  };
}

function positionForAnchor(camera, anchor, projectedAnchor, radius, width, height) {
  const focal = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  const depth = Math.hypot(1, focal / radius);
  camera.position.set(
    anchor.x - (projectedAnchor.x - width / 2) * (depth - anchor.z) / focal,
    anchor.y + (projectedAnchor.y - height / 2) * (depth - anchor.z) / focal,
    depth,
  );
  camera.updateMatrixWorld();
}

function positionForDisc(camera, center, diameter, width, height) {
  const focal = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  const xSlope = (center.x - width / 2) / focal;
  const ySlope = (height / 2 - center.y) / focal;
  const g = (2 * focal / diameter) ** 2;
  const a = (1 + xSlope ** 2) * g / 2;
  // Invert the same horizontal tangent projection used for the real Moon.
  const depth = Math.sqrt(1 + a + Math.sqrt(a * a + g * xSlope * xSlope));
  camera.position.set(-xSlope * depth, -ySlope * depth, depth);
  camera.updateMatrixWorld();
}

function makeSurface(texture) {
  return new THREE.ShaderMaterial({
    uniforms: { atlas: { value: texture }, grain: { value: 0 }, pixelsPerCell: { value: 1 }, sunHeight: { value: 0.27 } },
    toneMapped: false,
    vertexShader: `
      varying vec2 surfaceUV;
      varying vec3 surfaceNormal;
      void main() {
        surfaceUV = uv;
        surfaceNormal = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D atlas;
      uniform float grain;
      uniform float pixelsPerCell;
      uniform float sunHeight;
      varying vec2 surfaceUV;
      varying vec3 surfaceNormal;
      float bayer2(vec2 cell) {
        return 2.0 * mod(cell.x + cell.y, 2.0) + mod(cell.y, 2.0);
      }
      void main() {
        vec3 albedo = texture2D(atlas, surfaceUV).rgb;
        float sunlight = max(0.0, dot(normalize(surfaceNormal), normalize(vec3(-0.82, 0.48, sunHeight))));
        vec3 light = vec3(0.055, 0.064, 0.080) + sunlight * vec3(2.05, 1.97, 1.86);
        gl_FragColor = vec4(1.0 - exp(-albedo * light), 1.0);
        #include <colorspace_fragment>
        // Keep the grid attached to screen pixels, independent of texture coordinates.
        if (grain > 0.0) {
          vec2 cell = floor(gl_FragCoord.xy / pixelsPerCell);
          float threshold = (4.0 * bayer2(cell) + bayer2(floor(cell / 2.0)) + 0.5) / 16.0;
          float gray = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(floor(gray * 3.0 + threshold) / 3.0), grain);
        }
      }`,
  });
}

function makeStars() {
  const points = [], colors = [];
  let seed = 49019;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 670; i++) {
    points.push((random() - 0.5) * 188, (random() - 0.5) * 80, -75);
    const light = 0.11 + 0.52 * random() ** 3;
    colors.push(light * 0.91, light * 0.95, light);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({
    size: 1.05, sizeAttenuation: false, vertexColors: true, depthWrite: false, toneMapped: false,
  }));
}

export function createIntroMotion({ renderer, texture }) {
  if (!texture?.image) throw new Error('달 표면 그림을 준비하지 못했어요.');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x08090b);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.02, 5000);
  const mobile = renderer.domElement.clientWidth <= 720;
  const material = makeSurface(texture);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(1, mobile ? 48 : 64, mobile ? 32 : 48), material);
  const initialRotation = new THREE.Quaternion().setFromUnitVectors(mapAnchor, litRim);
  const spinAxis = new THREE.Vector3(0, 1, 0);
  const spinRotation = new THREE.Quaternion();
  moon.quaternion.copy(initialRotation);
  const stars = makeStars();
  scene.add(stars, moon);

  let stage = 'full';
  let lastSample = null;
  let missedFrames = 0;
  let economy = null;
  function degrade() {
    stage = 'economy';
    const target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true });
    target.texture.colorSpace = THREE.SRGBColorSpace;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({
      map: target.texture, depthTest: false, depthWrite: false, toneMapped: false,
    }));
    const copy = new THREE.Scene();
    copy.add(plane);
    economy = { target, copy, plane, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
    stars.geometry.setDrawRange(0, 300);
  }

  function observeFrameSpacing(commonMs) {
    const interval = lastSample === null ? 0 : commonMs - lastSample;
    lastSample = commonMs;
    if (interval <= 0 || interval > 250) { missedFrames = 0; return; }
    const budget = mobile ? 34 : 22;
    if (interval > budget * (economy ? 1.85 : 1.15)) missedFrames++;
    else missedFrames = Math.max(0, missedFrames - 2);
    if (!economy && missedFrames >= 9) { degrade(); missedFrames = 0; }
    else if (economy && missedFrames >= 16) throw new Error('달의 정지 화면으로 전환합니다.');
  }

  function draw(width, height) {
    if (renderer.getContext().isContextLost()) throw new Error('달 화면의 그래픽 연결이 끊겼어요.');
    const previousTarget = renderer.getRenderTarget();
    const oldShaderError = renderer.debug.onShaderError;
    let failed = false;
    renderer.debug.onShaderError = (...args) => { failed = true; oldShaderError?.(...args); };
    try {
      if (economy) {
        const factor = Math.min(0.75, renderer.getPixelRatio() * 0.65);
        economy.target.setSize(Math.max(1, Math.round(width * factor)), Math.max(1, Math.round(height * factor)));
        renderer.setRenderTarget(economy.target);
      }
      renderer.render(scene, camera);
      if (economy) {
        renderer.setRenderTarget(previousTarget);
        renderer.render(economy.copy, economy.camera);
      }
      if (failed) throw new Error('달 장면의 셰이더를 준비하지 못했어요.');
    } finally {
      renderer.debug.onShaderError = oldShaderError;
      if (renderer.getRenderTarget() !== previousTarget) renderer.setRenderTarget(previousTarget);
    }
  }

  return {
    render({ commonMs, spinMs = 0, route = null, branchMs = 0, landing = null, panelRect = null }) {
      const width = renderer.domElement.clientWidth, height = renderer.domElement.clientHeight;
      if (!(width > 0 && height > 0)) return null;
      if (!route && commonMs < INTRO_COMMON_MS) observeFrameSpacing(commonMs);
      const pose = sampleIntroCommon(commonMs, width, height, panelRect);
      const spinAngle = (spinMs % INTRO_ROTATION_MS) / INTRO_ROTATION_MS * tau;
      moon.quaternion.copy(initialRotation).multiply(spinRotation.setFromAxisAngle(spinAxis, spinAngle));
      const mixIn = route ? smooth((branchMs - 150) / 450) : 0;
      camera.fov = 50;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      positionForAnchor(camera, litRim, pose.anchor, pose.radius, width, height);
      if (mixIn > 0 && route === 'pilot' && landing?.diameter > 0) {
        const from = projectIntroMoon(camera, origin, 1, width, height);
        const center = {
          x: mix(from.center.x, landing.center.x, mixIn), y: mix(from.center.y, landing.center.y, mixIn),
        };
        // For a very early launch, match the centers and let the real frame dissolve
        // in. Limit the optical zoom to keep a large crater from rushing past the eye.
        const endDiameter = Math.max(landing.diameter, from.diameter / 5);
        camera.fov = mix(50, landing.fov ?? 50, mixIn);
        camera.updateProjectionMatrix();
        positionForDisc(camera, center, Math.exp(mix(Math.log(from.diameter), Math.log(endDiameter), mixIn)), width, height);
      } else if (mixIn > 0 && route === 'survey') {
        const anchor = { x: mix(pose.anchor.x, 0.52 * width, mixIn), y: mix(pose.anchor.y, 0.48 * height, mixIn) };
        positionForAnchor(camera, litRim, anchor, mix(pose.radius, Math.min(width, 2.25 * height) * 0.34, mixIn), width, height);
      }
      material.uniforms.sunHeight.value = mix(-0.12, 0.27, Math.max(mixIn, smooth(commonMs / 2400)));
      material.uniforms.grain.value = economy ? 0 : pose.dither * (1 - mixIn);
      material.uniforms.pixelsPerCell.value = 2 * renderer.getPixelRatio();
      stars.position.copy(camera.position);
      draw(width, height);
      return { ...projectIntroMoon(camera, origin, 1, width, height),
        anchor: screenPoint(litRim, camera, width, height), quality: stage, spinAngle };
    },
    dispose() {
      stars.geometry.dispose(); stars.material.dispose();
      moon.geometry.dispose(); material.dispose();
      if (economy) {
        economy.target.dispose(); economy.plane.geometry.dispose(); economy.plane.material.dispose();
      }
      // The shared lunar texture remains owned by the normal game's texture store.
    },
  };
}
