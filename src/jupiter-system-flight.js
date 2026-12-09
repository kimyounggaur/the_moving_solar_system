/**
 * 일반 비행 장면의 목성계 층: 납작한 모양, 원과 견주기, 목성 쪽 표시(1차),
 * 위성의 그림자와 식, 흐르는 적도 띠, 희미한 고리(2차). 설계: docs/jupiter-system-remaining-design.ko.md
 */
import * as THREE from 'three';
import { EQUATOR_BAND, FLIGHT_POLAR_SCALE, flightBandLeadTurns } from './jupiter.js';
import { MOON_IDS, shadowSoftness } from './jupiter-moons.js';
import {
  DUST_FORWARD_G, FLIGHT_RING, FLIGHT_RING_BASE_ALPHA, FLIGHT_RING_EMPHASIS, FLIGHT_RING_MIN_ALPHA, FLIGHT_RING_REFERENCE_SCATTER_DEG,
} from './jupiter-rings.js';
import { attachOccluderShadows, sphereLit } from './occluder-shadows.js';

export const JUPITER_SYSTEM_FLIGHT_VERSION = 'jupiter-system-flight-v1';
/** 목성의 그림자가 위성에 드리울 때 가장자리의 흐린 정도(목성 반지름에 견준 반폭). 실제는 이오 자리 0.5%, 칼리스토 자리 2.4%다. */
export const PLANET_SHADOW_SOFTNESS = 0.02;
const glsl = value => Number(value).toFixed(6);
const BAND_VERSION = 'jupiter-band-flow-v1';

/** 지도 그림을 읽을 때 적도의 띠만 jovBandLead바퀴 앞선 자리에서 읽고, 띠의 가장자리에서는 두 그림을 섞는다. */
export const BAND_FLOW_GLSL = `
uniform float jovBandLead;
vec4 jovBandColor(sampler2D tex, vec2 uv) {
  vec4 base = texture2D(tex, uv);
  float lat = abs(uv.y - 0.5) * 180.0;
  float weight = 1.0 - smoothstep(${glsl(EQUATOR_BAND.coreDeg)}, ${glsl(EQUATOR_BAND.edgeDeg)}, lat);
  if (weight <= 0.0 || jovBandLead == 0.0) return base;
  vec2 shifted = vec2(fract(uv.x - jovBandLead), uv.y);
  return mix(base, textureGrad(tex, shifted, dFdx(uv), dFdy(uv)), weight);
}
`;

function attachBandFlow(material) {
  if (material.userData.bandFlow) return material.userData.bandFlow;
  const lead = { value: 0 };
  const originalCompile = material.onBeforeCompile;
  const originalKey = material.customProgramCacheKey;
  const compile = function (shader, renderer) {
    originalCompile.call(this, shader, renderer);
    shader.uniforms.jovBandLead = lead;
    shader.fragmentShader = `${BAND_FLOW_GLSL}\n${shader.fragmentShader}`
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
          diffuseColor *= jovBandColor(map, vMapUv);
        #endif`);
  };
  material.onBeforeCompile = compile;
  material.customProgramCacheKey = () => `${originalKey.call(material)}|${BAND_VERSION}`;
  material.needsUpdate = true;
  const controller = {
    lead,
    dispose() {
      if (material.onBeforeCompile === compile) {
        material.onBeforeCompile = originalCompile;
        material.customProgramCacheKey = originalKey;
        material.needsUpdate = true;
      }
      delete material.userData.bandFlow;
    },
  };
  material.userData.bandFlow = controller;
  return controller;
}

const ringVertexShader = `
  uniform float planetRadius;
  varying vec3 ringWorld;
  varying vec2 ringXZ;
  void main() {
    ringXZ = position.xz / planetRadius;
    vec4 world = modelMatrix * vec4(position, 1.0);
    ringWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const ringFragmentShader = `
  uniform vec3 ringColor;
  uniform float ringGain;
  uniform float ringFloor;
  uniform vec4 ringPlanet;
  varying vec3 ringWorld;
  varying vec2 ringXZ;
  float ringPhase(float cosScatter) {
    float g = ${glsl(DUST_FORWARD_G)};
    return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * clamp(cosScatter, -1.0, 1.0), 1.5);
  }
  void main() {
    float t = (length(ringXZ) - ${glsl(FLIGHT_RING.innerR)}) / ${glsl(FLIGHT_RING.outerR - FLIGHT_RING.innerR)};
    if (t < 0.0 || t > 1.0) discard;
    vec3 incoming = normalize(ringWorld);
    vec3 outgoing = normalize(cameraPosition - ringWorld);
    float alpha = ${glsl(FLIGHT_RING_BASE_ALPHA)} * ringPhase(dot(incoming, outgoing)) / ringPhase(${glsl(Math.cos(FLIGHT_RING_REFERENCE_SCATTER_DEG * Math.PI / 180))});
    if (ringFloor > 0.0) alpha = max(ringFloor, alpha * ringGain);
    alpha = min(0.8, alpha);
    if (alpha < ${glsl(FLIGHT_RING_MIN_ALPHA)}) discard;
    alpha *= smoothstep(0.0, 0.55, t) * smoothstep(0.0, 0.08, 1.0 - t);
    // 목성의 그림자에 든 쪽은 빛을 받지 못한다.
    float dist = length(ringWorld);
    float along = dot(ringPlanet.xyz, incoming);
    if (along > 0.0 && along < dist) {
      float miss = length(ringPlanet.xyz - along * incoming);
      alpha *= smoothstep(ringPlanet.w * 0.98, ringPlanet.w * 1.02, miss);
    }
    gl_FragColor = vec4(ringColor, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function shown(object) {
  for (let node = object; node; node = node.parent) if (!node.visible) return false;
  return true;
}

/**
 * jupiter: { holder, body }, moons: [{ id, mesh, radius, mapYaw }], radius: 목성의 적도 반지름(U).
 * features로 2차 기능을 켠다. 1차에서는 모두 false다.
 */
export function createJupiterSystemFlight({ jupiter, moons, radius, invalidate = () => {}, features = {} }) {
  if (!jupiter?.holder || !jupiter?.body || !Array.isArray(moons) || !(radius > 0)) throw new Error('jupiter, moons, radius가 필요합니다.');
  const { shadows = false, bandFlow = false, ring = false } = features;
  const galilean = MOON_IDS.map(id => moons.find(moon => moon.id === id)).filter(Boolean);
  const originalScale = jupiter.body.scale.clone();
  jupiter.body.scale.set(originalScale.x, originalScale.y * FLIGHT_POLAR_SCALE, originalScale.z);

  // 원과 견주기: 적도 반지름의 원을 늘 카메라를 향하게 둔다.
  const circle = new THREE.Mesh(new THREE.RingGeometry(radius * 0.994, radius * 1.006, 128),
    new THREE.MeshBasicMaterial({ color: 0xf9db96, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
  circle.name = 'jupiter-compare-circle';
  circle.renderOrder = 5;
  circle.visible = false;
  jupiter.holder.add(circle);

  // 목성 쪽 표시: 위성의 겉면에서 목성을 향한 자리에 붙인다.
  const markMaterial = new THREE.MeshBasicMaterial({ color: 0xfff1a8 });
  const marks = galilean.map(moon => {
    const yaw = moon.mapYaw ?? 0;
    const mark = new THREE.Mesh(new THREE.SphereGeometry(moon.radius * 0.14, 12, 8), markMaterial);
    mark.name = `jupiter-facing-mark-${moon.id}`;
    mark.position.set(-Math.cos(yaw) * moon.radius, 0, -Math.sin(yaw) * moon.radius);
    mark.visible = false;
    moon.mesh.add(mark);
    return mark;
  });

  const planetShadow = shadows ? attachOccluderShadows(jupiter.body.material, { max: 4 }) : null;
  const moonShadows = shadows ? galilean.map(moon => attachOccluderShadows(moon.mesh.material, { max: 1 })) : [];
  const softness = Object.fromEntries(MOON_IDS.map(id => [id, shadowSoftness(id)]));
  const flow = bandFlow ? attachBandFlow(jupiter.body.material) : null;

  let ringMesh = null;
  if (ring) {
    const geometry = new THREE.RingGeometry(radius * FLIGHT_RING.innerR, radius * FLIGHT_RING.outerR, FLIGHT_RING.segments, 1);
    geometry.rotateX(-Math.PI / 2);
    ringMesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      uniforms: {
        planetRadius: { value: radius }, ringColor: { value: new THREE.Color('#d8b89a') },
        ringGain: { value: 1 }, ringFloor: { value: 0 }, ringPlanet: { value: new THREE.Vector4(0, 0, 0, radius) },
      },
      vertexShader: ringVertexShader, fragmentShader: ringFragmentShader,
      transparent: true, depthTest: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending,
    }));
    ringMesh.name = 'jupiter-ring';
    jupiter.holder.add(ringMesh);
  }

  // 그림자 길잡이: 그림자를 드리운 위성에서 그림자 점까지 선을 긋는다.
  const guidePositions = new Float32Array(galilean.length * 6);
  const guideGeometry = new THREE.BufferGeometry();
  guideGeometry.setAttribute('position', new THREE.BufferAttribute(guidePositions, 3));
  const guides = new THREE.LineSegments(guideGeometry, new THREE.LineBasicMaterial({ color: 0xf9db96, transparent: true, opacity: 0.7, depthTest: false, depthWrite: false }));
  guides.name = 'jupiter-shadow-guides';
  guides.frustumCulled = false;
  guides.visible = false;
  jupiter.holder.add(guides);

  const state = { circleOn: false, marksOn: false, shadowsOn: shadows, bandOn: bandFlow, ringOn: ring, emphasized: false, guidesOn: false,
    quiet: false, casting: [], eclipsed: [], bandLead: 0 };
  const status = { active: false, casting: state.casting, eclipsed: state.eclipsed };
  const center = new THREE.Vector3(), point = new THREE.Vector3(), spot = new THREE.Vector3();
  const holderRotation = new THREE.Quaternion();
  let disposed = false;

  /** 위성의 그림자가 목성에 닿는 점(세계 좌표). 목성을 공으로 보고 셈한다. 닿지 않으면 null. */
  function shadowSpot(moonCenter, out) {
    const dist = moonCenter.length();
    if (!(dist > 0)) return null;
    out.copy(moonCenter).multiplyScalar(1 / dist);
    const along = center.dot(out);
    const missSq = center.lengthSq() - along * along;
    if (missSq >= radius * radius) return null;
    const hit = along - Math.sqrt(radius * radius - missSq);
    return hit > dist ? out.multiplyScalar(hit) : null;
  }

  function showOverlays() {
    circle.visible = state.circleOn && !state.quiet;
    for (const [index, mark] of marks.entries()) mark.visible = state.marksOn && !state.quiet && shown(galilean[index].mesh);
  }

  /** 한 프레임에 한 번, 장면의 시간을 적용한 뒤에 부른다. quiet이면 원·점·그림자·흐름·고리를 쉰다(유로파 관측 모드). */
  function update({ camera = null, spinSeconds = 0, quiet = false } = {}) {
    if (disposed) return;
    state.quiet = quiet;
    showOverlays();
    jupiter.holder.getWorldPosition(center);
    state.casting.length = 0; state.eclipsed.length = 0;
    let count = 0, guideCount = 0;
    galilean.forEach((moon, index) => {
      moon.mesh.getWorldPosition(point);
      const eclipsed = sphereLit([point.x, point.y, point.z], [center.x, center.y, center.z], radius, PLANET_SHADOW_SOFTNESS) < 0.5;
      const hit = shadowSpot(point, spot);
      const active = state.shadowsOn && !quiet && shown(moon.mesh);
      if (eclipsed && active) state.eclipsed.push(moon.id);
      if (hit && active) state.casting.push(moon.id);
      if (planetShadow && active) planetShadow.set(count++, [point.x, point.y, point.z], moon.radius, softness[moon.id]);
      if (moonShadows[index]) {
        moonShadows[index].set(0, [center.x, center.y, center.z], radius, PLANET_SHADOW_SOFTNESS);
        moonShadows[index].setCount(active ? 1 : 0);
      }
      if (hit && active && state.guidesOn) {
        jupiter.holder.worldToLocal(point); jupiter.holder.worldToLocal(spot);
        point.toArray(guidePositions, guideCount * 6); spot.toArray(guidePositions, guideCount * 6 + 3);
        guideCount++;
      }
    });
    planetShadow?.setCount(count);
    guideGeometry.setDrawRange(0, guideCount * 2);
    guideGeometry.attributes.position.needsUpdate = true;
    guides.visible = guideCount > 0;
    if (flow) {
      const turns = state.bandOn && !quiet ? flightBandLeadTurns(spinSeconds) : 0;
      state.bandLead = turns - Math.floor(turns);
      flow.lead.value = state.bandLead;
    }
    if (ringMesh) {
      ringMesh.visible = state.ringOn && !quiet;
      ringMesh.material.uniforms.ringPlanet.value.set(center.x, center.y, center.z, radius);
    }
    if (camera && circle.visible) {
      jupiter.holder.getWorldQuaternion(holderRotation);
      const cameraRotation = camera.getWorldQuaternion(new THREE.Quaternion());
      circle.quaternion.copy(holderRotation).invert().multiply(cameraRotation);
    }
  }

  const toggle = (key, apply = () => {}) => on => { state[key] = Boolean(on); apply(state[key]); invalidate(); };
  return {
    circle, marks, ring: ringMesh, guides,
    update,
    setCompareCircle: toggle('circleOn', showOverlays),
    setFacingMarks: toggle('marksOn', showOverlays),
    setShadows: toggle('shadowsOn'),
    setBandFlow: toggle('bandOn'),
    setRing: toggle('ringOn'),
    setShadowGuides: toggle('guidesOn'),
    setRingEmphasis: toggle('emphasized', on => {
      if (!ringMesh) return;
      ringMesh.material.uniforms.ringGain.value = on ? FLIGHT_RING_EMPHASIS.gain : 1;
      ringMesh.material.uniforms.ringFloor.value = on ? FLIGHT_RING_EMPHASIS.floor : 0;
    }),
    /** 정보 패널의 상태 줄이 프레임마다 읽는 값. 같은 객체를 돌려주므로 고치지 않는다. */
    status: () => { status.active = state.shadowsOn && !state.quiet; return status; },
    debug: () => ({
      version: JUPITER_SYSTEM_FLIGHT_VERSION, polarScale: jupiter.body.scale.y / originalScale.y,
      compareCircle: circle.visible, facingMarks: marks.some(mark => mark.visible),
      shadows: state.shadowsOn && !state.quiet, casting: [...state.casting], eclipsed: [...state.eclipsed],
      shadowCount: planetShadow ? planetShadow.uniforms.jovCount.value : 0,
      bandFlow: state.bandOn && !state.quiet, bandLead: state.bandLead,
      ring: Boolean(ringMesh?.visible), ringEmphasis: state.emphasized, guides: guides.visible,
    }),
    dispose() {
      if (disposed) return;
      disposed = true;
      jupiter.body.scale.copy(originalScale);
      // The cloud flow hook wraps the shadow hook. Restore in reverse order.
      flow?.dispose();
      for (const shadow of [...moonShadows].reverse()) shadow.dispose();
      planetShadow?.dispose();
      for (const mark of marks) { mark.removeFromParent(); mark.geometry.dispose(); }
      markMaterial.dispose();
      for (const object of [circle, guides, ringMesh]) if (object) { object.removeFromParent(); object.geometry.dispose(); object.material.dispose(); }
    },
  };
}
