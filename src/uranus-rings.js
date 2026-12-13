import * as THREE from 'three';

// Representative ring-center distances from the NASA PDS Ring-Moon Systems
// Node, Uranus ring tables (https://pds-rings.seti.org/uranus/uranus_tables.html).
// The equatorial radius is from JPL's planetary physical parameters
// (https://ssd.jpl.nasa.gov/planets/phys_par.html).
const EQUATOR_RADIUS_KM = 25_559;
const RING_RADIUS_PADDING = .024;
const ring = (id, radiusKm, displayHalfWidthR, alpha) => Object.freeze({
  id, radiusKm, radiusR: radiusKm / EQUATOR_RADIUS_KM, displayHalfWidthR, alpha,
});
const rings = Object.freeze([
  ring('alpha',   44_718, .0040, .48),
  ring('beta',    45_661, .0040, .44),
  ring('eta',     47_176, .0035, .33),
  ring('gamma',   47_627, .0035, .42),
  ring('delta',   48_300, .0040, .45),
  ring('lambda',  50_024, .0030, .30),
  ring('epsilon', 51_149, .0090, .68),
]);

/** Ring centers retain their source ratios. Widths and opacity are illustrative. */
export const URANUS_RING_CONFIG = Object.freeze({
  equatorRadiusKm: EQUATOR_RADIUS_KM,
  innerRadiusR: rings[0].radiusR - RING_RADIUS_PADDING,
  outerRadiusR: rings.at(-1).radiusR + RING_RADIUS_PADDING,
  segments: 192,
  color: '#ABB4C2',
  rings,
});

export const URANUS_RING_NOTE = '대표 고리 · 폭과 밝기를 보기 쉽게 조정';

const glslFloat = n => n.toFixed(9);
const ringTerms = rings.map(({ radiusR, displayHalfWidthR, alpha }) =>
  `density = max(density, ${glslFloat(alpha)} * ringBand(radiusR, ${glslFloat(radiusR)}, ${glslFloat(displayHalfWidthR)}, radialPixel));`);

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
  varying vec2 ringXZ;

  // Ensure a finely resolved band remains readable on a small screen without
  // increasing its radial width enough to merge the neighboring ring centers.
  // This is an educational display, not a measured optical-depth model.
  float ringBand(float radiusR, float center, float displayHalfWidth, float radialPixel) {
    float halfWidth = max(displayHalfWidth, min(0.0075, radialPixel * 0.65));
    float aa = max(0.0003, min(0.010, radialPixel * 0.5));
    return 1.0 - smoothstep(max(0.0, halfWidth - aa), halfWidth + aa, abs(radiusR - center));
  }

  void main() {
    float radiusR = length(ringXZ);
    float radialPixel = max(fwidth(radiusR), 0.000001);
    float density = 0.0;
    ${ringTerms.join('\n    ')}
    // Very distant rings become finer than a pixel during the approach.
    // Fade them smoothly rather than rendering a thick noisy line.
    float alpha = density * (1.0 - smoothstep(0.032, 0.10, radialPixel));
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(ringColor, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Attach one reusable visualization to the existing Uranus body. This keeps
 * the ring plane perpendicular to the body's actual local Y axis at every
 * spin phase, using its existing tilt and retrograde rotation. No body
 * transform, physics record, or bounding radius is changed.
 *
 * innerRadius / outerRadius are local display geometry bounds in world units
 * at the body's standard scale. frame is the body's equatorial local frame.
 */
export function createUranusRings({ radius, body } = {}) {
  if (!(radius > 0) || !Number.isFinite(radius) || !body?.isObject3D) {
    throw new TypeError('A positive Uranus radius and existing body are required.');
  }
  const innerRadius = radius * URANUS_RING_CONFIG.innerRadiusR;
  const outerRadius = radius * URANUS_RING_CONFIG.outerRadiusR;
  const geometry = new THREE.RingGeometry(innerRadius, outerRadius, URANUS_RING_CONFIG.segments, 1);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      planetRadius: { value: radius },
      ringColor: { value: new THREE.Color(URANUS_RING_CONFIG.color) },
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
  mesh.name = 'uranus-representative-rings';
  mesh.visible = false;
  mesh.userData.educationalDisplay = true;
  // The existing celestial picking objects remain the sole selectable body
  // primitives. These representative rings have no collision/selection mesh.
  mesh.raycast = () => {};
  body.add(mesh);
  let disposed = false;
  return {
    mesh, frame: body, innerRadius, outerRadius,
    setVisible(visible) {
      if (!disposed) mesh.visible = !!visible;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      mesh.visible = false;
      body.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
}
