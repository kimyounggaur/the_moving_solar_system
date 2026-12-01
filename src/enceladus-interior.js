import * as THREE from 'three';

export const ENCELADUS_INTERIOR_RADIUS = Object.freeze({ core: .60, ocean: .84, ice: 1 });

function createHemisphere(radius) {
  // Retain z <= 0. Remap the half-sphere UVs to the same full globe as the real body.
  const geometry = new THREE.SphereGeometry(radius, 64, 64, Math.PI, Math.PI);
  const uv = geometry.attributes.uv;
  for (let index = 0; index < uv.count; index++) uv.setX(index, .5 + .5 * uv.getX(index));
  const material = new THREE.MeshStandardMaterial({ color: '#e5edf2', roughness: .93, metalness: 0 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'enceladus-interior-hemisphere';
  return mesh;
}

function createLayers(radius) {
  const geometry = new THREE.CircleGeometry(radius, 128);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      radius: { value: radius },
      coreRadius: { value: ENCELADUS_INTERIOR_RADIUS.core },
      oceanRadius: { value: ENCELADUS_INTERIOR_RADIUS.ocean },
      iceColor: { value: new THREE.Color('#d1e8f8') },
      oceanColor: { value: new THREE.Color('#238c9f') },
      rockColor: { value: new THREE.Color('#a27e66') },
    },
    vertexShader: `
      uniform float radius;
      varying vec2 sectionXY;
      void main() {
        sectionXY = position.xy / radius;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float coreRadius;
      uniform float oceanRadius;
      uniform vec3 iceColor;
      uniform vec3 oceanColor;
      uniform vec3 rockColor;
      varying vec2 sectionXY;

      float grain(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec2 p = sectionXY;
        float r = length(p);
        float aa = max(fwidth(r), .001);
        float mineral = mix(.82, 1.06, grain(floor(p * 73.0)));
        float veins = .94 + .14 * sin(38.0 * r + 8.0 * p.x + 2.0 * sin(16.0 * p.y));
        vec3 core = rockColor * mineral * veins * (.94 + .14 * p.y);
        float ripple = .96 + .12 * sin(87.0 * r + 2.0 * sin(17.0 * p.x + 5.0 * p.y));
        vec3 ocean = oceanColor * ripple * mix(.62, 1.27, smoothstep(coreRadius, oceanRadius, r));
        float iceLayers = .87 + .11 * sin(147.0 * r + 1.6 * sin(12.0 * p.x - 9.0 * p.y));
        vec3 ice = iceColor * iceLayers;
        float coreEdge = smoothstep(coreRadius - aa, coreRadius + aa, r);
        float oceanEdge = smoothstep(oceanRadius - aa, oceanRadius + aa, r);
        vec3 color = mix(mix(core, ocean, coreEdge), ice, oceanEdge);
        float outline = 1.0 - smoothstep(.002, .004 + aa, min(abs(r - coreRadius), abs(r - oceanRadius)));
        color *= 1.0 - .29 * outline;
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    depthTest: true,
    depthWrite: true,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'enceladus-interior-layers';
  return mesh;
}

function createSouthLink(radius) {
  const points = [[.11, -.735, .008], [.08, -.84, .01], [.027, -.947, .017], [.014, -1.075, .022]]
    .map(([x, y, z]) => new THREE.Vector3(x * radius, y * radius, z * radius));
  const path = new THREE.CatmullRomCurve3(points);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(path, 20, .008 * radius, 5, false),
    new THREE.MeshBasicMaterial({ color: '#ffe4a2' }));
  mesh.name = 'enceladus-interior-south-link';
  return mesh;
}

/**
 * The section opens toward local +Z. Use group.localToWorld() for label
 * anchors. The app owns visibility and selection of the real globe.
 */
export function createEnceladusInterior({ body, radius } = {}) {
  if (!body?.isMesh || !body.parent || !Number.isFinite(radius) || radius <= 0) {
    throw new Error('Enceladus interior requires the existing globe and a valid radius.');
  }
  const group = new THREE.Group();
  group.name = 'enceladus-interior';
  group.visible = false;
  body.parent.add(group);
  const hemisphere = createHemisphere(radius);
  const layers = createLayers(radius);
  const link = createSouthLink(radius);
  const parts = [hemisphere, layers, link];
  group.add(...parts);
  const anchor = (x, y, z = .014) => new THREE.Vector3(x * radius, y * radius, z * radius);
  const anchors = Object.freeze({
    ice: anchor(.36, .85),
    ocean: anchor(.54, .49),
    core: anchor(.24, .11),
    south: anchor(.015, -1.075, .023),
  });
  let disposed = false;

  function update({ active = false } = {}) {
    if (disposed) return;
    group.visible = !!active;
    if (!active) return;
    group.position.copy(body.position);
    group.quaternion.copy(body.quaternion);
    group.scale.copy(body.scale);
    const map = body.material?.map ?? null;
    if (hemisphere.material.map !== map) {
      hemisphere.material.map = map;
      hemisphere.material.needsUpdate = true;
    }
    group.updateWorldMatrix(true, false);
  }

  function getState() {
    return {
      visible: group.visible,
      radius,
      layerRadii: ENCELADUS_INTERIOR_RADIUS,
      drawCalls: group.visible ? parts.length : 0,
      geometryIds: parts.map(part => part.geometry.id),
      materialIds: parts.map(part => part.material.id),
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    group.visible = false;
    group.removeFromParent();
    for (const mesh of parts) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }

  return { group, update, anchors, getState, dispose };
}
