import { MathUtils } from 'three';

export const SATURN_DETAIL_BAND = Object.freeze({
  innerR: 2.10,
  outerR: 2.20,
  radialFade: .012,
  angularFade: Math.PI / 45,
});

const wrapAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Shared spatial coverage for ring attenuation and nearby particle batches. */
export function saturnRingDetailMask(radiusU, angle, { radius, angle: centerAngle = 0,
  halfWidth = Math.PI / 12, detail = 0 } = {}) {
  if (!(radius > 0) || !Number.isFinite(radiusU) || !Number.isFinite(angle) ||
      !Number.isFinite(centerAngle) || !(halfWidth > 0) || !(detail > 0)) return 0;
  const { innerR, outerR, radialFade, angularFade } = SATURN_DETAIL_BAND;
  const inner = innerR * radius;
  const outer = outerR * radius;
  const edge = Math.min(radialFade, (outer - inner) / 2);
  const radial = MathUtils.smoothstep(radiusU, inner, inner + edge)
    * (1 - MathUtils.smoothstep(radiusU, outer - edge, outer));
  const angularEdge = Math.min(angularFade, halfWidth);
  const angular = 1 - MathUtils.smoothstep(Math.abs(wrapAngle(angle - centerAngle)),
    halfWidth - angularEdge, halfWidth);
  return radial * angular * MathUtils.clamp(detail, 0, 1);
}

export const SATURN_DETAIL_MASK_GLSL = `
  float saturnRingDetailMask(float radiusU, float angle, float planetRadius,
      float centerAngle, float halfWidth, float detail) {
    float inner = 2.10 * planetRadius;
    float outer = 2.20 * planetRadius;
    float radialEdge = min(0.012, (outer - inner) * 0.5);
    float radial = smoothstep(inner, inner + radialEdge, radiusU)
      * (1.0 - smoothstep(outer - radialEdge, outer, radiusU));
    float delta = abs(atan(sin(angle - centerAngle), cos(angle - centerAngle)));
    float angularEdge = min(0.06981317007977318, halfWidth);
    float angular = 1.0 - smoothstep(halfWidth - angularEdge, halfWidth, delta);
    return radial * angular * clamp(detail, 0.0, 1.0);
  }
`;

/** Attach once. At zero detail the original ring's fragment color is untouched. */
export function attachSaturnRingMask(ring, radius) {
  if (ring.userData.detailMask) return ring.userData.detailMask;
  const uniforms = {
    saturnDetailRadius: { value: radius },
    saturnDetailAngle: { value: 0 },
    saturnDetailHalfWidth: { value: Math.PI / 12 },
    saturnDetailStrength: { value: 0 },
  };
  const material = ring.material;
  const originalCompile = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) {
    originalCompile.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'varying vec2 vSaturnDetailXZ;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vSaturnDetailXZ = position.xz;');
    shader.fragmentShader = `
      varying vec2 vSaturnDetailXZ;
      uniform float saturnDetailRadius;
      uniform float saturnDetailAngle;
      uniform float saturnDetailHalfWidth;
      uniform float saturnDetailStrength;
      ${SATURN_DETAIL_MASK_GLSL}
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `
      #include <alphatest_fragment>
      if (saturnDetailStrength > 0.0) {
        float detailMask = saturnRingDetailMask(length(vSaturnDetailXZ),
          atan(vSaturnDetailXZ.y, vSaturnDetailXZ.x), saturnDetailRadius,
          saturnDetailAngle, saturnDetailHalfWidth, saturnDetailStrength);
        diffuseColor.a *= 1.0 - 0.15 * detailMask;
      }
    `);
  };
  const controller = {
    uniforms,
    set({ angle = 0, halfWidth = Math.PI / 12, detail = 0 } = {}) {
      uniforms.saturnDetailAngle.value = Number.isFinite(angle) ? wrapAngle(angle) : 0;
      uniforms.saturnDetailHalfWidth.value = Number.isFinite(halfWidth) && halfWidth > 0
        ? Math.min(Math.PI, halfWidth) : Math.PI / 12;
      uniforms.saturnDetailStrength.value = Number.isFinite(detail) ? MathUtils.clamp(detail, 0, 1) : 0;
    },
  };
  ring.userData.detailMask = controller;
  material.needsUpdate = true;
  return controller;
}

function imagePixels(texture, canvasFactory) {
  const image = texture?.image;
  const width = image?.width ?? image?.naturalWidth;
  const height = image?.height ?? image?.naturalHeight;
  if (!(width > 0) || !(height > 0)) return null;
  if (image.data?.length >= width * height * 4) return { data: image.data, width, height };
  const canvas = canvasFactory ? canvasFactory() : globalThis.document?.createElement('canvas');
  if (!canvas) return null;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, width, height);
  return { data: context.getImageData(0, 0, width, height).data, width, height };
}

/** Read one stable alpha profile from the actual ring texture, or fail closed. */
export function createSaturnRingDensity(texture, { sampleCount = 256, canvasFactory } = {}) {
  try {
    const pixels = imagePixels(texture, canvasFactory);
    if (!pixels) return null;
    const { data, width, height } = pixels;
    const count = Number.isFinite(sampleCount) ? Math.max(2, Math.min(2048, Math.round(sampleCount))) : 256;
    const values = new Float32Array(count);
    const rows = [0.1, 0.3, 0.5, 0.7, 0.9].map(fraction => Math.round((height - 1) * fraction));
    for (let i = 0; i < count; i++) {
      const x = Math.round(i / (count - 1) * (width - 1));
      let alpha = 0;
      for (const y of rows) alpha += data[(y * width + x) * 4 + 3] / 255;
      alpha /= rows.length;
      values[i] = alpha > .04 ? alpha : 0;
    }
    return {
      values,
      sample(radiusR) {
        if (!Number.isFinite(radiusR) || radiusR < 1.24 || radiusR > 2.27) return 0;
        const position = (radiusR - 1.24) / 1.03 * (count - 1);
        const index = Math.min(count - 2, Math.floor(position));
        const alpha = MathUtils.lerp(values[index], values[index + 1], position - index);
        return alpha > .04 ? alpha : 0;
      },
    };
  } catch { return null; }
}
