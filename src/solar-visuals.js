import * as THREE from 'three';
import { prominencePoint } from './solar-activity.js';

const SURFACE_DECLARATIONS = `
  uniform float solarTime;
  uniform float solarEnabled;
  uniform float solarSurface;
  uniform float solarDetail;
  uniform int solarRegionCount;
  uniform vec3 solarCenters[4];
  uniform float solarRadii[4];
  uniform float solarFlare;
  uniform int solarFlareIndex;
  varying vec3 solarPoint;
  varying vec3 solarNormal;
  varying vec3 solarEye;
`;

const SURFACE_COLOR = `
  if (solarEnabled > .5) {
    vec3 p = normalize(solarPoint);
    float visibleFacing = max(0.0, dot(normalize(solarNormal), normalize(solarEye)));
    if (solarSurface > .5) {
      float drift = solarTime * .06;
      vec3 warp = p * 55.0 + .38 * sin(p.yzx * 9.0 + drift);
      float cell = sin(warp.x + sin(warp.y)) * sin(warp.y + sin(warp.z)) * sin(warp.z + sin(warp.x));
      float broad = sin(dot(p, vec3(9.0, 13.0, 7.0)) + drift);
      float granules = smoothstep(-.45, .75, cell);
      float brightness = 1.0 + solarDetail * (.18 * (granules - .5) + .025 * broad);
      float limb = 1.0 - .32 * pow(1.0 - visibleFacing, 1.35);
      diffuseColor.rgb *= mix(1.0, brightness * limb, solarDetail);
    }
    for (int i = 0; i < 4; i++) {
      if (i >= solarRegionCount) break;
      float distanceAngle = acos(clamp(dot(p, solarCenters[i]), -.99999, .99999));
      float radius = solarRadii[i];
      float activePatch = 1.0 - smoothstep(radius * .8, radius * 1.8, distanceAngle);
      if (solarSurface > .5) {
        float umbra = 1.0 - smoothstep(radius * .25, radius * .62, distanceAngle);
        float penumbra = 1.0 - smoothstep(radius * .65, radius * 1.02, distanceAngle);
        diffuseColor.rgb *= 1.0 - solarDetail * (.48 * umbra + .20 * penumbra);
        diffuseColor.rgb += vec3(.035, .012, .003) * activePatch * solarDetail;
      }
      if (i == solarFlareIndex) {
        diffuseColor.rgb += vec3(.95, .75, .38) * activePatch * solarFlare;
      }
    }
  }
`;

class ProminenceCurve extends THREE.Curve {
  constructor(region, radius) {
    super();
    this.region = region;
    this.radius = radius;
  }
  getPoint(t, target = new THREE.Vector3()) {
    return target.copy(prominencePoint(this.region, t, this.radius));
  }
}

function plasmaMaterial(time, phase) {
  return new THREE.ShaderMaterial({
    uniforms: { solarTime: time, phase: { value: phase }, opacity: { value: 1 } },
    vertexShader: `
      varying vec2 solarUv;
      varying vec3 solarNormal;
      varying vec3 solarEye;
      void main() {
        solarUv = uv;
        solarNormal = normalize(normalMatrix * normal);
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        solarEye = -p.xyz;
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: `
      uniform float solarTime;
      uniform float phase;
      uniform float opacity;
      varying vec2 solarUv;
      varying vec3 solarNormal;
      varying vec3 solarEye;
      void main() {
        float across = abs(dot(normalize(solarNormal), normalize(solarEye)));
        float flow = pow(.5 + .5 * sin(solarUv.x * 38.0 - solarTime * 2.0 + phase), 4.0);
        float endFade = smoothstep(0.0, .025, solarUv.x) * (1.0 - smoothstep(.975, 1.0, solarUv.x));
        vec3 color = mix(vec3(.75, .035, .006), vec3(1.7, .52, .09), flow * .75 + across * .25);
        gl_FragColor = vec4(color, (.45 + .45 * across) * endFade * opacity);
      }
    `,
    transparent: true, blending: THREE.AdditiveBlending,
    depthTest: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
}

function coronaMaterial(time, cameraLocal, radius) {
  return new THREE.ShaderMaterial({
    uniforms: { solarTime: time, cameraLocal: { value: cameraLocal }, radius: { value: radius }, opacity: { value: 0 }, strength: { value: 1 }, strandDetail: { value: 1 } },
    vertexShader: `
      varying vec3 solarLocal;
      void main() {
        solarLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float solarTime;
      uniform vec3 cameraLocal;
      uniform float radius;
      uniform float opacity;
      uniform float strength;
      uniform float strandDetail;
      varying vec3 solarLocal;
      void main() {
        vec3 ray = normalize(solarLocal - cameraLocal);
        vec3 nearest = cameraLocal - ray * dot(cameraLocal, ray);
        float height = length(nearest) / radius;
        if (height < .995) discard;
        vec3 direction = normalize(nearest);
        float frequency = mix(.45, 1.0, strandDetail);
        float strands = pow(.5 + .5 * sin(dot(direction, vec3(38.0, 25.0, 17.0)) * frequency + .5 * sin(direction.z * 13.0) + solarTime * .08), 4.0);
        float broad = .5 + .5 * sin(dot(direction, vec3(7.0, 3.0, 11.0)) - solarTime * .025);
        float radial = exp(-max(0.0, height - 1.0) * (7.0 - broad * 2.0));
        float edge = smoothstep(.995, 1.015, height) * (1.0 - smoothstep(1.40, 1.55, height));
        float alpha = radial * edge * (.08 + mix(.14, .30, strandDetail) * strands) * opacity * strength;
        gl_FragColor = vec4(1.0, .53 + broad * .12, .22, alpha);
      }
    `,
    transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, depthTest: true, side: THREE.BackSide, toneMapped: false,
  });
}

function cmeMaterial(time) {
  return new THREE.ShaderMaterial({
    uniforms: { solarTime: time, progress: { value: 0 }, opacity: { value: 0 } },
    vertexShader: `
      varying vec2 solarUv;
      varying vec3 solarNormal;
      varying vec3 solarEye;
      void main() {
        solarUv = uv;
        solarNormal = normalize(normalMatrix * normal);
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        solarEye = -p.xyz;
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: `
      uniform float solarTime;
      uniform float progress;
      uniform float opacity;
      varying vec2 solarUv;
      varying vec3 solarNormal;
      varying vec3 solarEye;
      void main() {
        float strands = .5 + .5 * sin(solarUv.x * 97.0 + sin(solarUv.y * 17.0) * 3.0 + solarTime * .15);
        float edge = pow(1.0 - abs(dot(normalize(solarNormal), normalize(solarEye))), .65);
        float latitude = smoothstep(0.0, .12, solarUv.y) * (1.0 - smoothstep(.92, 1.0, solarUv.y));
        float alpha = (.12 + .36 * strands + .30 * edge) * latitude * opacity;
        gl_FragColor = vec4(1.0, .27 + .16 * strands, .055, alpha);
      }
    `,
    transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, depthTest: true, side: THREE.DoubleSide, toneMapped: false,
  });
}

export function createSolarVisuals({ sunMesh, sunGlow, activity, reduceMotion = false }) {
  sunMesh.geometry.computeBoundingSphere();
  const radius = sunMesh.geometry.boundingSphere.radius;
  const root = new THREE.Group();
  root.name = 'Solar activity effects';
  sunMesh.add(root);
  const surface = sunMesh.material;
  const originalCompile = surface.onBeforeCompile;
  const originalKey = surface.customProgramCacheKey;
  const glowOpacity = sunGlow.material.opacity;
  const cameraLocal = new THREE.Vector3();
  const sunCenter = new THREE.Vector3();
  const worldSphere = new THREE.Sphere();
  const projection = new THREE.Matrix4();
  const frustum = new THREE.Frustum();
  const time = { value: 0 };
  const uniforms = {
    solarTime: time,
    solarEnabled: { value: 0 }, solarSurface: { value: 0 }, solarDetail: { value: 0 },
    solarRegionCount: { value: 2 }, solarCenters: { value: activity.regions.map(region => region.centerDir) },
    solarRadii: { value: activity.regions.map(region => region.angularRadius) },
    solarFlare: { value: 0 }, solarFlareIndex: { value: 0 },
  };
  surface.onBeforeCompile = function (shader, renderer) {
    originalCompile.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `varying vec3 solarPoint; varying vec3 solarNormal; varying vec3 solarEye;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      solarPoint = position;
      solarNormal = normalize(normalMatrix * normal);
      solarEye = -(modelViewMatrix * vec4(position, 1.0)).xyz;
    `);
    shader.fragmentShader = SURFACE_DECLARATIONS + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + SURFACE_COLOR);
  };
  surface.customProgramCacheKey = () => 'solar-activity-v1';
  surface.needsUpdate = true;

  const corona = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.55, 48, 32), coronaMaterial(time, cameraLocal, radius));
  corona.name = 'Solar corona';
  corona.visible = false;
  root.add(corona);
  const prominences = activity.regions.map(region => {
    const geometry = new THREE.TubeGeometry(new ProminenceCurve(region, radius), 24, radius * .006, 5, false);
    const mesh = new THREE.Mesh(geometry, plasmaMaterial(time, region.flowPhase));
    mesh.name = 'Solar prominence ' + region.id;
    mesh.visible = false;
    root.add(mesh);
    return mesh;
  });
  const cme = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, .64), cmeMaterial(time));
  cme.name = 'Solar coronal mass ejection';
  cme.visible = false;
  root.add(cme);
  const up = new THREE.Vector3(0, 1, 0);
  let projectedDiameter = 0;
  let needsAnimation = false;

  function update(camera, viewportHeight, opticalVisibility = 1) {
    const state = activity.sample();
    const { options, demo } = state;
    sunMesh.updateWorldMatrix(true, false);
    sunMesh.getWorldPosition(sunCenter);
    const d = camera.position.distanceTo(sunCenter);
    const fov = THREE.MathUtils.degToRad(camera.getEffectiveFOV());
    const height = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 1;
    const valid = Number.isFinite(d + fov) && fov > 0 && fov < Math.PI;
    projectedDiameter = valid ? Math.min(height * 8, height * radius / (Math.tan(fov / 2) * Math.sqrt(Math.max(1e-8, d * d - radius * radius)))) : 0;
    cameraLocal.copy(camera.position);
    sunMesh.worldToLocal(cameraLocal);
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection);
    worldSphere.center.copy(sunCenter);
    worldSphere.radius = radius * (demo?.type === 'cme' ? 2.8 : 1.55);
    let visible = frustum.intersectsSphere(worldSphere);
    for (let parent = sunMesh; parent; parent = parent.parent) visible = visible && parent.visible;
    const enabled = options.enabled && visible;
    const mid = THREE.MathUtils.smoothstep(projectedDiameter, 57.6, 70.4);
    const detail = THREE.MathUtils.smoothstep(projectedDiameter, 129.6, 158.4);
    time.value = reduceMotion ? 0 : state.time;
    uniforms.solarEnabled.value = enabled ? 1 : 0;
    uniforms.solarSurface.value = options.surface ? 1 : 0;
    uniforms.solarDetail.value = mid * (.6 + .4 * detail);
    uniforms.solarRegionCount.value = state.regionCount;
    uniforms.solarFlare.value = demo?.type === 'flare' ? demo.intensity * (reduceMotion ? .4 : 1) : 0;
    uniforms.solarFlareIndex.value = demo?.regionIndex ?? 0;
    sunGlow.material.opacity = (options.enabled ? glowOpacity * (1 - .4 * mid) : glowOpacity) * THREE.MathUtils.clamp(opticalVisibility,0,1);
    root.visible = enabled;
    corona.visible = enabled && options.corona && mid > 0;
    corona.material.uniforms.opacity.value = mid;
    corona.material.uniforms.strength.value = options.intensity === 'active' ? 1.3 : 1;
    const standard = options.quality === 'standard';
    corona.material.uniforms.strandDetail.value = standard ? 0 : detail;
    for (let i = 0; i < prominences.length; i++) {
      const plume = prominences[i];
      plume.visible = enabled && options.prominences && i < state.regionCount && (!standard || i < 2) && mid > 0;
      plume.material.uniforms.opacity.value = mid * (.7 + .3 * detail);
    }
    cme.visible = enabled && demo?.type === 'cme' && demo.progress < 1;
    if (cme.visible) {
      const region = activity.regions[demo.regionIndex];
      cme.quaternion.setFromUnitVectors(up, region.centerDir);
      cme.scale.setScalar(radius * (1.10 + 1.4 * demo.progress));
      cme.material.uniforms.progress.value = demo.progress;
      cme.material.uniforms.opacity.value = Math.sin(Math.PI * demo.progress) * .75;
    }
    needsAnimation = enabled && options.animate && (!reduceMotion && mid > 0 &&
      (options.surface || options.corona || options.prominences) || Boolean(demo && demo.phase !== 'ended'));
  }

  function dispose() {
    surface.onBeforeCompile = originalCompile;
    surface.customProgramCacheKey = originalKey;
    surface.needsUpdate = true;
    sunGlow.material.opacity = glowOpacity;
    root.traverse(object => {
      if (object.isMesh) { object.geometry.dispose(); object.material.dispose(); }
    });
    root.removeFromParent();
  }

  return { root, update, dispose,
    get needsAnimation() { return needsAnimation; },
    get projectedDiameter() { return projectedDiameter; },
  };
}
