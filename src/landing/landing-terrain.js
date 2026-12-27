import * as THREE from 'three';
import { MOON } from './landing-core.js';
import { drawLandingGround } from './remaster/ground-art.js';
import { makeSurfaceEffects } from './motion/terrain.js';
import { sunDirection } from './motion/camera.js';

const { smoothstep, degToRad } = THREE.MathUtils;
const ringCount = 150, sectors = 192;
const sun = degToRad(MOON.sunElevation);
const shadowLength = 1 / Math.tan(sun);
const tau = 2 * Math.PI;

// A repeatable educational landscape. Keep a level landing site and a clear
// path for the long western shadow. World axes are east, up, south in metres.
function basin(random) {
  const craters = [];
  for (let i = 0; i < 164; i++) {
    const angle = random() * tau, distance = 13 * Math.pow(610, random());
    const radius = distance * (.07 + .17 * random());
    craters.push({
      distance, radius, reachSquared: (1.6 * radius) ** 2,
      x: distance * Math.cos(angle), z: distance * Math.sin(angle),
    });
  }
  const mesh = new THREE.BufferGeometry(), positions = [0, 0, 0], triangles = [];
  for (let i = 1; i <= ringCount; i++) {
    const r = 10 * (2601 ** (i / ringCount) - 1);
    const nearby = craters.filter(c => Math.abs(c.distance - r) < c.radius * 1.6);
    // Drop below the tangent plane. The plain alone gives a 2.64 km horizon
    // for an observer at a height of 2 m.
    const curvature = -(r * r) / (MOON.radius + Math.sqrt(MOON.radius ** 2 - r * r));
    for (let j = 0; j < sectors; j++) {
      const a = j * tau / sectors, x = r * Math.cos(a), z = r * Math.sin(a);
      let relief = .13 * Math.sin(x * .22 + z * .1) * Math.sin(z * .27)
        + .48 * Math.sin(x * .039 + z * .018) * Math.cos(z * .064)
        + 2.7 * Math.sin(x * .007 + z * .008) * Math.cos(z * .005)
        + 9 * Math.sin(x * .002 - z * .001) * Math.sin(z * .0013);
      for (const c of nearby) {
        const distanceSquared = (x - c.x) ** 2 + (z - c.z) ** 2;
        if (distanceSquared >= c.reachSquared) continue;
        const d = Math.sqrt(distanceSquared) / c.radius;
        const rim = .074 * Math.exp(-((d - 1) ** 2) * 22);
        const bowl = .26 * (1 - smoothstep(d, .19, 1));
        relief += Math.min(c.radius, 140) * (rim - bowl);
      }
      const corridor = x < 0 ? smoothstep(Math.abs(z), 6, 14) : 1;
      const site = smoothstep(r, 24, 49) * Math.max(corridor, smoothstep(r, 190, 280));
      positions.push(x, curvature + site * relief, z);
      const start = 1 + (i - 1) * sectors;
      const b = start + j, c = start + (j + 1) % sectors;
      if (i === 1) triangles.push(0, c, b);
      else triangles.push(b - sectors, c - sectors, b, b, c - sectors, c);
    }
  }
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  mesh.setIndex(triangles);
  mesh.computeVertexNormals();
  return mesh;
}

// One seamless height field, with east-facing facets baked into its red
// channel. Four world-space scales are filtered by the GPU mip chain.
function regolith(random) {
  const size = 256;
  const height = new Float32Array(size * size);
  for (let n = 4; n <= size; n *= 2) {
    const noise = Float32Array.from({ length: n * n }, random);
    const sample = (x, y) => noise[(y % n) * n + x % n];
    for (let y = 0; y < size; y++) {
      const v = y * n / size, j = Math.floor(v), t = smoothstep(v - j, 0, 1);
      for (let x = 0; x < size; x++) {
        const u = x * n / size, i = Math.floor(u), s = smoothstep(u - i, 0, 1);
        const a = sample(i, j) * (1 - s) + sample(i + 1, j) * s;
        const b = sample(i, j + 1) * (1 - s) + sample(i + 1, j + 1) * s;
        height[y * size + x] += (a * (1 - t) + b * t - .5) / Math.sqrt(n);
      }
    }
  }
  const data = new Uint8ClampedArray(size * size);
  for (let i = 0; i < data.length; i++) {
    const east = i % size === size - 1 ? i - size + 1 : i + 1;
    data[i] = 128 + height[i] * 198 + (height[i] - height[east]) * 1740;
  }
  const texture = new THREE.DataTexture(new Uint8Array(data.buffer), size, size, THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function surfaceMaterial(map) {
  return new THREE.ShaderMaterial({
    uniforms: {
      grain: { value: map }, lightDirection: { value: new THREE.Vector3(Math.cos(sun), Math.sin(sun), 0) },
      jet: { value: 0 },
    },
    vertexShader: `
      varying vec3 p, n;
      void main() {
        p = position;
        n = normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      varying vec3 p, n;
      uniform sampler2D grain;
      uniform vec3 lightDirection;
      uniform float jet;
      void main() {
        vec2 uv = p.xz;
        vec3 N = normalize(n);
        float detail = texture2D(grain, uv / 1.1).r * .58 +
                       texture2D(grain, uv / 7.3).r * .60 +
                       texture2D(grain, uv / 61.).r * .48 +
                       texture2D(grain, uv / 677.).r * .34;
        float incidence = max(0., dot(N, lightDirection));
        float grazing = smoothstep(0., .15, dot(N, normalize(cameraPosition - p)));
        float value = (.019 + .91 * incidence) * mix(1., detail, .45 + .55 * grazing);
        vec2 offset = vec2(abs(p.x) - 2.74, p.z - 1.);
        vec3 plume = vec3(.25, .58, 1.) * jet / (1. + .5 * dot(offset, offset));
        gl_FragColor = vec4(vec3(1.0, .976, .949) * value + plume, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function scatter(group, ground, count, random) {
  const shape = new THREE.IcosahedronGeometry(1, 1);
  const vertices = shape.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const chip = 1 + .16 * Math.sin(5 * x + 8 * y - 11 * z);
    vertices.setXYZ(i, x * (chip + .31 * z) - y * .18, y * (chip + .3 * x), z * (.85 * chip + .32 * y));
  }
  shape.computeVertexNormals();
  const rocks = new THREE.InstancedMesh(shape, new THREE.MeshLambertMaterial({ flatShading: true }), count);
  const shade = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x14161c, transparent: true, opacity: .81, depthWrite: false }), count);
  const transform = new THREE.Object3D(), color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const index = 1 + (10 + Math.floor(32 * random())) * sectors + Math.floor(sectors * random());
    const size = .048 + .48 * random() ** 3;
    const h = size * (.37 + .51 * random());
    transform.position.fromBufferAttribute(ground.attributes.position, index);
    transform.position.y -= h * .12;
    transform.rotation.y = random() * tau;
    transform.scale.set(size, h, size * (.74 + random() * .4));
    transform.updateMatrix();
    rocks.setMatrixAt(i, transform.matrix);
    rocks.setColorAt(i, color.setScalar(.085 + random() * .35));
    const length = h * shadowLength;
    transform.position.x -= .5 * length;
    transform.position.y += h * .12 + .011;
    transform.rotation.y = 0;
    transform.scale.set(.5 * length + size * .64, 1, size * .96);
    transform.updateMatrix();
    shade.setMatrixAt(i, transform.matrix);
  }
  group.add(rocks, shade);
}

// The plane follows the Sun's rays to the west. Copy transforms only; the
// meshes borrow the hull's geometry and never allocate a shadow map.
function shipSilhouette(scene, ship, gear) {
  const matrix = new THREE.Matrix4().set(
    1, -shadowLength, 0, 0,
    0, 0, 0, .014,
    0, 0, 1, 0,
    0, 0, 0, 1,
  );
  const material = new THREE.MeshBasicMaterial({ color: 0x191b23, side: THREE.DoubleSide });
  const group = new THREE.Group(), parts = new Map();
  const addMesh = mesh => {
    if (!mesh.isMesh || parts.has(mesh) || mesh.material.transparent || mesh.material.isShaderMaterial) return;
    const copy = new THREE.Mesh(mesh.geometry, material);
    copy.matrixAutoUpdate = false;
    copy.frustumCulled = false;
    parts.set(mesh, copy);
    group.add(copy);
  };
  ship.traverse(addMesh);
  scene.add(group);
  gear?.ready.then(() => {
    if (group.parent) ship.traverse(addMesh);
  });
  return {
    update() {
      // At 36 m the Sun has already carried the silhouette 189 m west,
      // outside the landing camera's field of view.
      group.visible = ship.position.y < 36;
      if (!group.visible) return;
      ship.updateWorldMatrix(true, true);
      for (const [node, copy] of parts) {
        copy.matrix.multiplyMatrices(matrix, node.matrixWorld);
        copy.matrixWorldNeedsUpdate = true;
      }
    },
    dispose() {
      group.removeFromParent();
      material.dispose();
      parts.clear();
    },
  };
}

function spray(group, count, random) {
  const seeds = [];
  for (let i = 0; i < count; i++) {
    const angle = random() * tau, speed = 3.5 + random() * 8;
    seeds.push(Math.cos(angle) * speed, .3 + random() * .56, Math.sin(angle) * speed);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(seeds, 3));
  const material = new THREE.ShaderMaterial({
    depthWrite: false, transparent: true,
    uniforms: { age: { value: 0 }, force: { value: 0 } },
    vertexShader: `
      uniform float age, force;
      varying float opacity;
      void main() {
        float t = max(0., age - (position.y - .3) * .09);
        // Short, ballistic paths in a vacuum. No drifting atmosphere.
        float h = position.y * t - .8121 * t * t;
        vec2 origin = vec2(sign(position.x) * 2.74, 1.);
        vec2 xz = origin + position.xz * t;
        vec4 mv = modelViewMatrix * vec4(xz.x, h + .04, xz.y, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(235. / max(1., -mv.z), 1., 15.);
        opacity = force * smoothstep(0., .08, h) * (1. - smoothstep(.2, 1., t));
      }`,
    fragmentShader: `
      varying float opacity;
      void main() {
        float r = length(gl_PointCoord - .5);
        gl_FragColor = vec4(.82, .81, .77, opacity * (1. - smoothstep(.04, .5, r)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const particles = new THREE.Points(geometry, material);
  particles.frustumCulled = false;
  group.add(particles);
  return ({ phase, time, reduced }) => {
    particles.visible = !reduced && (phase === 'touchdown' || phase === 'takeoff') && time < 1.1;
    material.uniforms.age.value = time;
    material.uniforms.force.value = phase === 'touchdown' ? .46 : .33;
  };
}

export function createTerrain({ scene, ship, mobile, gearFactory, remaster }) {
  if (remaster?.ground) {
    const patch=drawLandingGround(scene,MOON,mobile,remaster);
    const gear=gearFactory?.(ship);
    const fx=makeSurfaceEffects(scene,ship,MOON,sunDirection(MOON),patch.heightAt,mobile,remaster);
    return {
      ...patch,
      ready:gear?.ready??Promise.resolve(),
      update(view) { gear?.update(view); fx.update(view); },
      dispose() {
        fx.dispose();
        gear?.dispose();
        patch.group.removeFromParent();
        const owned=new Set();
        patch.group.traverse(node=>{
          if (node.isInstancedMesh) owned.add(node);
          if (node.geometry) owned.add(node.geometry);
          if (node.material) owned.add(node.material);
        });
        for (const res of owned) if (!remaster.borrowed?.has(res)) res.dispose();
      },
    };
  }
  let seed = 19690720;
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  const group = new THREE.Group();
  group.name = 'Mare Tranquillitatis';
  const map = regolith(random);
  const ground = new THREE.Mesh(basin(random), surfaceMaterial(map));
  group.add(ground);
  scatter(group, ground.geometry, mobile ? MOON.mobileRocks : MOON.rocks, random);
  const dust = spray(group, mobile ? 220 : 320, random);
  const gear = gearFactory?.(ship);
  const shadow = shipSilhouette(scene, ship, gear);
  scene.add(group);
  return {
    ready: gear?.ready ?? Promise.resolve(),
    update(view) {
      gear?.update(view);
      shadow.update();
      dust(view);
      ground.material.uniforms.jet.value = view.power * (1 - smoothstep(view.height, 0, 11));
    },
    dispose() {
      shadow.dispose();
      gear?.dispose();
      group.removeFromParent();
      group.traverse(node => {
        node.geometry?.dispose();
        node.material?.dispose();
        if (node.isInstancedMesh) node.dispose();
      });
      map.dispose();
    },
  };
}
