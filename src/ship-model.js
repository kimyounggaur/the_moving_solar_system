// The hull is built in ship coordinates: nose −Z, dorsal +Y, one unit from bow to stern.
import * as THREE from 'three';

export function createShipModel() {
  const positions = [];
  const colors = [];
  const ivory = '#dfd8c7';
  const ceramic = '#a9a99f';
  const alloy = '#787d7b';
  const graphite = '#424b51';
  const inset = '#222c32';
  const brass = '#be9864';
  const amber = '#ffca82';
  const glass = '#354b54';
  const lamp = new THREE.Vector3(-0.50, 0.81, 0.31).normalize();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), normal = new THREE.Vector3();
  const color = new THREE.Color();

  // Bake directional facet lighting into vertex colours so the ship remains legible
  // from the inner planets to the outer system without adding a scene-wide light.
  function face(a, b, c, paint, luminous = false) {
    ab.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    ac.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    normal.crossVectors(ab, ac).normalize();
    const shade = luminous ? 1 : 0.52 + 0.48 * Math.max(0, normal.dot(lamp));
    color.set(paint).multiplyScalar(shade);
    positions.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
  }

  // Join convex sections in order from bow to stern. Their rims run counterclockwise
  // as seen from behind the ship. An optional paint list distinguishes the upper shell.
  function skin(rings, paints, cap = graphite) {
    for (let s = 0; s < rings.length - 1; s++) {
      const a = rings[s], b = rings[s + 1];
      for (let i = 0; i < a.length; i++) {
        const j = (i + 1) % a.length;
        const paint = Array.isArray(paints) ? paints[i] : paints;
        face(a[i], a[j], b[j], paint);
        face(a[i], b[j], b[i], paint);
      }
    }
    const front = rings[0], back = rings[rings.length - 1];
    for (let i = 1; i < front.length - 1; i++) {
      face(front[0], front[i + 1], front[i], cap);
      face(back[0], back[i], back[i + 1], cap);
    }
  }

  const octagon = [
    [-0.56, -1], [0.56, -1], [1, -0.4], [1, 0.28],
    [0.58, 1], [-0.58, 1], [-1, 0.28], [-1, -0.4],
  ];
  function shell(x, stations, paints, cap) {
    const rings = stations.map(([z, width, y, height]) =>
      octagon.map(([u, v]) => [x + width * u, y + height * v, z]));
    skin(rings, paints, cap);
  }

  const fairing = [inset, graphite, alloy, ivory, ivory, ivory, alloy, graphite];
  shell(0, [
    [-0.50, 0.012, -0.013, 0.015], [-0.36, 0.085, 0, 0.051],
    [-0.15, 0.145, 0, 0.084], [0.16, 0.155, 0, 0.088],
    [0.34, 0.117, -0.004, 0.067], [0.40, 0.083, -0.008, 0.046],
  ], fairing);

  // Faceted observation canopy on a dark gasket with a narrow ochre aft frame.
  shell(0, [
    [-0.35, 0.019, 0.043, 0.013], [-0.19, 0.08, 0.071, 0.048],
    [-0.06, 0.093, 0.078, 0.060], [0.015, 0.078, 0.077, 0.035],
  ], [inset, graphite, graphite, glass, '#769097', '#48636c', graphite, inset]);
  shell(0, [
    [-0.078, 0.093, 0.078, 0.061], [-0.067, 0.094, 0.079, 0.061],
  ], brass);

  function roundRim(x, y, z, radius) {
    return Array.from({length: 12}, (_, i) => {
      const angle = (i + 0.5) * Math.PI / 6;
      return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, z];
    });
  }

  function exhaust(x) {
    const y = -0.011;
    const rings = [[0.369, 0.074], [0.389, 0.087], [0.411, 0.075],
      [0.468, 0.062], [0.488, 0.068], [0.50, 0.060], [0.50, 0.045],
      [0.470, 0.037]].map(([z, r]) => roundRim(x, y, z, r));
    const finishes = [alloy, graphite, inset, graphite, alloy, ceramic, inset];
    // The last segments turn back inside the nozzle to reveal its recessed throat.
    for (let k = 0; k < rings.length - 1; k++) {
      const a = rings[k], b = rings[k + 1];
      for (let i = 0; i < a.length; i++) {
        const j = (i + 1) % a.length;
        face(a[i], a[j], b[j], finishes[k]);
        face(a[i], b[j], b[i], finishes[k]);
      }
    }
    const throat = rings.at(-1), core = roundRim(x, y, 0.471, 0.020);
    for (let i = 0; i < throat.length; i++) {
      const j = (i + 1) % throat.length;
      face(throat[i], throat[j], core[j], '#dc9358', true);
      face(throat[i], core[j], core[i], '#dc9358', true);
      face(core[i], core[j], [x, y, 0.473], '#ffe1a8', true);
    }
  }

  for (const side of [-1, 1]) {
    const x = side * 0.274;
    // Swept shoulder and outer survey vane. Their side profile creates a readable
    // break between the fuselage, twin propulsion booms, and raked wingtips.
    shell(side * 0.155, [
      [-0.20, 0.013, -0.012, 0.012], [-0.055, 0.10, -0.008, 0.029],
      [0.19, 0.153, -0.008, 0.035], [0.29, 0.125, -0.013, 0.020],
    ], [graphite, graphite, alloy, ceramic, ceramic, ceramic, alloy, graphite]);
    const vaneStations = [
      [-0.025, 0.282, 0.015, 0.014], [0.125, 0.329, 0.069, 0.020],
      [0.320, 0.390, 0.072, 0.022], [0.361, 0.422, 0.045, 0.012],
    ];
    const vane = vaneStations.map(([z, center, width, height]) => octagon.map(([u, v]) =>
      [side * center + width * u, -0.015 + v * height + (center - 0.282) * 0.30, z]));
    skin(vane, fairing);

    shell(x, [
      [-0.19, 0.014, -0.012, 0.017], [-0.074, 0.055, -0.007, 0.054],
      [0.13, 0.078, -0.008, 0.068], [0.30, 0.079, -0.009, 0.072],
      [0.384, 0.069, -0.011, 0.061],
    ], fairing);
    shell(x, [[0.246, 0.081, -0.009, 0.073], [0.270, 0.081, -0.009, 0.073]], brass);
    exhaust(x);
    // Canted vertical tail on the propulsion boom.
    const fin = [
      [0.005, 0.050, 0.055], [0.231, 0.057, 0.170], [0.34, 0.048, 0.170],
      [0.299, 0.046, 0.060],
    ];
    const outer = fin.map(([z, base, y]) => [x + side * (base + (y - 0.055) * 0.32), y, z]);
    const inner = outer.map(([xx, y, z]) => [xx - side * 0.014, y, z]);
    const [left, right] = side > 0 ? [inner, outer] : [outer, inner];
    face(right[0], right[1], right[2], ceramic); face(right[0], right[2], right[3], ceramic);
    face(left[0], left[2], left[1], alloy); face(left[0], left[3], left[2], alloy);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      face(left[i], left[j], right[j], i === 1 ? amber : graphite);
      face(left[i], right[j], right[i], i === 1 ? amber : graphite);
    }
  }

  // Raised instrument spine and four radiator louvers aft of the canopy.
  shell(0, [[0.006, 0.041, 0.078, 0.031], [0.20, 0.063, 0.087, 0.032],
    [0.323, 0.044, 0.063, 0.015]], graphite);
  for (let i = 0; i < 4; i++) {
    const z = 0.08 + 0.031 * i;
    shell(0, [[z, 0.051, 0.114, 0.006], [z + 0.012, 0.052, 0.116, 0.006]], alloy);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({vertexColors: true, toneMapped: false}));
  mesh.name = 'Survey vessel hull';
  const group = new THREE.Group();
  group.name = 'Survey vessel';
  group.add(mesh);
  return group;
}
