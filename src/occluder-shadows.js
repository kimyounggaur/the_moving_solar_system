/**
 * 가리는 공이 드리우는 그림자를 재질 셰이더에서 직접 셈한다. 그림자 맵을 쓰지 않는다.
 * 빛은 원점(태양)의 점광원 하나라고 본다. 설계: docs/jupiter-system-remaining-design.ko.md
 */
export const OCCLUDER_SHADOWS_VERSION = 'occluder-shadows-v1';
export const OCCLUDER_MIN_SOFTNESS = 0.02;

const smoothstep = (edge0, edge1, x) => { const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0))); return t * t * (3 - 2 * t); };

/**
 * 점 point가 받는 직접광의 몫(0은 그림자 속, 1은 다 받음).
 * center와 radius는 가리는 공, softness는 가장자리가 흐린 정도(반지름에 견준 반폭)다.
 * 좌표는 태양을 원점으로 한 [x, y, z]다.
 */
export function sphereLit(point, center, radius, softness = 0) {
  const dist = Math.hypot(point[0], point[1], point[2]);
  if (!(dist > 0) || !(radius > 0)) return 1;
  const dir = [point[0] / dist, point[1] / dist, point[2] / dist];
  const along = center[0] * dir[0] + center[1] * dir[1] + center[2] * dir[2];
  if (along <= 0 || along >= dist) return 1;
  const miss = Math.hypot(center[0] - along * dir[0], center[1] - along * dir[1], center[2] - along * dir[2]);
  const soft = Math.max(softness, OCCLUDER_MIN_SOFTNESS);
  return smoothstep(radius * (1 - soft), radius * (1 + soft), miss);
}
/** 여러 공의 그림자를 곱한다. occluders는 { center, radius, softness }의 목록이다. */
export function occludersLit(point, occluders, strength = 1) {
  let lit = 1;
  for (const occluder of occluders) lit *= sphereLit(point, occluder.center, occluder.radius, occluder.softness);
  return 1 + (lit - 1) * strength;
}

/** JOV_MAX를 먼저 정의하고 붙인다. p는 세계 좌표다. */
export const OCCLUDER_SHADOW_GLSL = `
uniform vec4 jovOccluders[JOV_MAX];
uniform float jovSoft[JOV_MAX];
uniform int jovCount;
uniform float jovStrength;
float jovOccluderLit(vec3 p, vec4 occluder, float soft) {
  float dist = length(p);
  vec3 dir = p / max(dist, 0.000001);
  float along = dot(occluder.xyz, dir);
  if (along <= 0.0 || along >= dist) return 1.0;
  float miss = length(occluder.xyz - along * dir);
  float s = max(soft, ${OCCLUDER_MIN_SOFTNESS.toFixed(2)});
  return smoothstep(occluder.w * (1.0 - s), occluder.w * (1.0 + s), miss);
}
float jovLit(vec3 p) {
  float lit = 1.0;
  for (int i = 0; i < JOV_MAX; i++) {
    if (i >= jovCount) break;
    lit *= jovOccluderLit(p, jovOccluders[i], jovSoft[i]);
  }
  return mix(1.0, lit, jovStrength);
}
`;

/** 셰이더에 넘길 값 묶음. 재질마다 하나씩 만든다. */
export function createOccluderUniforms(max = 4) {
  if (!Number.isInteger(max) || max < 1 || max > 8) throw new RangeError('가리는 공은 1~8개여야 합니다.');
  return {
    jovOccluders: { value: new Float32Array(4 * max) },
    jovSoft: { value: new Float32Array(max).fill(0.25) },
    jovCount: { value: 0 },
    jovStrength: { value: 1 },
  };
}

/**
 * MeshStandardMaterial에 그림자 계산을 붙인다. 이미 붙은 재질이면 같은 조종기를 돌려준다.
 * 직접광(확산, 정반사)에만 곱하므로 주변광과 스스로 내는 빛은 그대로 남는다.
 */
export function attachOccluderShadows(material, { max = 4 } = {}) {
  if (material.userData.occluderShadows) return material.userData.occluderShadows;
  const uniforms = createOccluderUniforms(max);
  const originalCompile = material.onBeforeCompile;
  const originalKey = material.customProgramCacheKey;
  const compile = function (shader, renderer) {
    originalCompile.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `varying vec3 vJovWorld;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvJovWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = `varying vec3 vJovWorld;\n#define JOV_MAX ${max}\n${OCCLUDER_SHADOW_GLSL}\n${shader.fragmentShader}`
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          float jovShade = jovLit(vJovWorld);
          reflectedLight.directDiffuse *= jovShade;
          reflectedLight.directSpecular *= jovShade;
        }`);
  };
  material.onBeforeCompile = compile;
  material.customProgramCacheKey = () => `${originalKey.call(material)}|${OCCLUDER_SHADOWS_VERSION}:${max}`;
  material.needsUpdate = true;
  const controller = {
    uniforms, max,
    /** index번째 공의 중심(세계 좌표 [x, y, z]), 반지름, 가장자리의 흐린 정도를 적는다. */
    set(index, center, radius, softness = 0.25) {
      if (!Number.isInteger(index) || index < 0 || index >= max) throw new RangeError('공의 번호가 범위를 벗어났습니다.');
      uniforms.jovOccluders.value.set([center[0], center[1], center[2], radius], 4 * index);
      uniforms.jovSoft.value[index] = softness;
    },
    setCount(count) { uniforms.jovCount.value = Math.max(0, Math.min(max, Math.floor(count))); },
    setStrength(strength) { uniforms.jovStrength.value = Math.max(0, Math.min(1, strength)); },
    dispose() {
      if (material.onBeforeCompile === compile) {
        material.onBeforeCompile = originalCompile;
        material.customProgramCacheKey = originalKey;
        material.needsUpdate = true;
      }
      delete material.userData.occluderShadows;
    },
  };
  material.userData.occluderShadows = controller;
  return controller;
}
