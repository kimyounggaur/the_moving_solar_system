import * as THREE from 'three';
import { createSaturnRingDensity, saturnRingDetailMask } from './saturn-ring-mask.js';

const TAU = Math.PI * 2;
const SECTORS = 24;
const SECTOR_ANGLE = TAU / SECTORS;
const HALF_WIDTH = Math.PI / 12;
const SOLID_LAYERS = 12;
const DUST_LAYERS = 24;
const SOLIDS_PER_SECTOR = 7;
const DUST_PER_SECTOR = 22;
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const sectorIndex = value => ((value % SECTORS) + SECTORS) % SECTORS;
const smooth = (value, start, end) => THREE.MathUtils.smoothstep(value, start, end);

export function ringDetailDistance(point, radius) {
  const radial = Math.hypot(point.x, point.z);
  return Math.hypot(radial - THREE.MathUtils.clamp(radial, 2.10 * radius, 2.20 * radius), point.y);
}

export function ringAngularSpeed(radius, referenceRadius) {
  return .09 * Math.pow(radius / referenceRadius, -1.5);
}

function randomSequence(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ state >>> 15, 1 | state);
    value ^= value + Math.imul(value ^ value >>> 7, 61 | value);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

function createPopulation(radius, layers, perSector, dust) {
  const population = [];
  for (let layer = 0; layer < layers; layer++) {
    const radial = radius * (2.10 + .10 * (layer + .5) / layers);
    for (let sector = 0; sector < SECTORS; sector++) {
      for (let index = 0; index < perSector; index++) {
        const id = (layer * SECTORS + sector) * perSector + index;
        const random = randomSequence(id + (dust ? 0x3dd057 : 0x1ce824));
        const kindRoll = random();
        const kind = dust ? 'dust' : kindRoll < .82 ? 'ice' : kindRoll < .94 ? 'dirty-ice' : 'rock';
        const sizeRoll = Math.pow(random(), 2.4);
        const diameter = dust ? .0003 + .0004 * random() :
          kind === 'rock' ? .002 + .008 * sizeRoll : .003 + (kind === 'ice' ? .011 : .009) * sizeRoll;
        const axis = new THREE.Vector3(random() - .5, random() - .5, random() - .5).normalize();
        const color = new THREE.Color(kind === 'rock' ? '#77726b' : kind === 'dirty-ice' ? '#b2b0a6' : '#e4edf0');
        color.multiplyScalar(.82 + .18 * random());
        population.push({ id, layer, sector, index, radius: radial, angle: (sector + random()) * SECTOR_ANGLE,
          height: (random() * 2 - 1) * (dust ? .003 : .006), diameter, kind, color, axis,
          phase: random() * TAU, spin: .08 + .37 * random(), densityRoll: random(),
          shape: new THREE.Vector3(.72 + .50 * random(), .65 + .55 * random(), .70 + .55 * random()) });
      }
    }
  }
  return population;
}

function asymmetricGeometry(type) {
  const geometry = type === 'rock' ? new THREE.DodecahedronGeometry(1, 0) : new THREE.IcosahedronGeometry(1, 1);
  const position = geometry.attributes.position;
  const vector = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    vector.fromBufferAttribute(position, i);
    // A coordinate-based deformation keeps coincident vertices joined.
    const uneven = 1 + .09 * Math.sin(vector.x * 8 + vector.y * 5 + vector.z * 3);
    position.setXYZ(i, vector.x * uneven, vector.y * uneven, vector.z * uneven);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Three bounded batches share the existing tilted ring frame and scene clock. */
export function createSaturnRingDetail({ radius, frame, ring = null, texture = null,
  mobile = false, reduceMotion = false } = {}) {
  if (!(radius > 0) || !Number.isFinite(radius) || !frame) throw new Error('A valid Saturn radius and ring frame are required.');
  const group = new THREE.Group(); group.name = 'saturn-ring-detail'; frame.add(group);
  const iceMaterial = new THREE.MeshStandardMaterial({ roughness: .60, metalness: 0, flatShading: true });
  const rockMaterial = new THREE.MeshStandardMaterial({ roughness: .88, metalness: 0, flatShading: true });
  const ice = new THREE.InstancedMesh(asymmetricGeometry('ice'), iceMaterial, 256);
  const rock = new THREE.InstancedMesh(asymmetricGeometry('rock'), rockMaterial, 256);
  ice.name = 'saturn-ring-ice'; rock.name = 'saturn-ring-rock';
  for (const mesh of [ice, rock]) {
    mesh.count = 0; mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
  }
  const dustPositions = new Float32Array(1600 * 3);
  const dustAlphas = new Float32Array(1600);
  const dustSizes = new Float32Array(1600);
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3).setUsage(THREE.DynamicDrawUsage));
  dustGeometry.setAttribute('particleAlpha', new THREE.BufferAttribute(dustAlphas, 1).setUsage(THREE.DynamicDrawUsage));
  dustGeometry.setAttribute('particleSize', new THREE.BufferAttribute(dustSizes, 1).setUsage(THREE.DynamicDrawUsage));
  const dustMaterial = new THREE.ShaderMaterial({
    uniforms: { screenHeight: { value: 1 }, pixelRatio: { value: 1 } },
    vertexShader: `attribute float particleAlpha; attribute float particleSize;
      uniform float screenHeight; uniform float pixelRatio;
      varying float opacity; varying float scatter;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vec4 eye = viewMatrix * world;
        float pixels = particleSize * screenHeight * projectionMatrix[1][1] / max(.0001, -2.0 * eye.z);
        gl_PointSize = clamp(pixels, 1.0, 3.0) * pixelRatio;
        opacity = particleAlpha;
        vec3 toSun = normalize(-world.xyz);
        vec3 toEye = normalize(cameraPosition - world.xyz);
        scatter = 1.0 + .25 * pow(max(dot(toEye, -toSun), 0.0), 6.0);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `varying float opacity; varying float scatter;
      void main() {
        float radial = length(gl_PointCoord - vec2(.5));
        float alpha = opacity * (1.0 - smoothstep(.15, .5, radial));
        if (alpha < .001) discard;
        gl_FragColor = vec4(vec3(.52, .57, .59) * scatter, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthTest: true, depthWrite: false, blending: THREE.NormalBlending,
  });
  const dust = new THREE.Points(dustGeometry, dustMaterial);
  dust.name = 'saturn-ring-dust'; dust.frustumCulled = false; group.add(dust);
  const solids = createPopulation(radius, SOLID_LAYERS, SOLIDS_PER_SECTOR, false);
  const motes = createPopulation(radius, DUST_LAYERS, DUST_PER_SECTOR, true);
  const solidBatches = [ice, rock];
  const dustAttributes = Object.values(dustGeometry.attributes);
  const localEye = new THREE.Vector3(), localShip = new THREE.Vector3(), focus = new THREE.Vector3();
  const worldCenter = new THREE.Vector3(), position = new THREE.Vector3(), scale = new THREE.Vector3();
  const rotation = new THREE.Quaternion(), matrix = new THREE.Matrix4(), clip = new THREE.Matrix4();
  const frustum = new THREE.Frustum(), sphere = new THREE.Sphere();
  const activeSolids = new Int32Array(256), activeDust = new Int32Array(1600);
  const solidSpins = new Float64Array(256), solidPositions = new Float64Array(256 * 3);
  const dustStatePositions = new Float64Array(1600 * 3);
  const mask = { radius, angle: 0, halfWidth: HALF_WIDTH, detail: 0 };
  let density = null, disposed = false, detail = 0, time = 0, distance = Infinity;
  let solidCount = 0, dustCount = 0, currentMobile = mobile;

  function publishMask() {
    ring?.userData.detailMask?.set(mask);
  }
  function hide() {
    detail = 0; mask.detail = 0; group.visible = false;
    ice.count = 0; rock.count = 0; solidCount = 0; dustCount = 0;
    dustGeometry.setDrawRange(0, 0); publishMask();
  }
  function setTexture(value) {
    density = value ? createSaturnRingDensity(value, { sampleCount: 2048 }) : null;
    if (!density) hide();
    return !!density;
  }
  function fill(population, layers, perSector, limitPerSector, isDust, maximum) {
    for (let layer = 0; layer < layers; layer++) {
      const radial = radius * (2.10 + .10 * (layer + .5) / layers);
      const omega = ringAngularSpeed(radial, radius * 2.15);
      const centerSector = Math.floor((wrap(mask.angle - omega * time) + TAU) % TAU / SECTOR_ANGLE);
      for (let neighbor = -1; neighbor <= 1; neighbor++) {
        const sector = sectorIndex(centerSector + neighbor);
        for (let index = 0; index < limitPerSector; index++) {
          const particle = population[(layer * SECTORS + sector) * perSector + index];
          const opacity = density.sample(particle.radius / radius);
          if (particle.densityRoll >= opacity) continue;
          const angle = particle.angle + omega * time;
          const coverage = saturnRingDetailMask(particle.radius, angle, mask);
          if (coverage <= .000001) continue;
          position.set(Math.cos(angle) * particle.radius, particle.height, Math.sin(angle) * particle.radius);
          if (isDust) {
            if (dustCount >= maximum) continue;
            activeDust[dustCount] = particle.id;
            position.toArray(dustPositions, dustCount * 3); position.toArray(dustStatePositions, dustCount * 3);
            dustAlphas[dustCount] = .045 * coverage; dustSizes[dustCount] = particle.diameter; dustCount++;
          } else {
            if (solidCount >= maximum) continue;
            const nearFade = smooth(position.distanceTo(localEye), particle.diameter, particle.diameter * 2 + .003);
            const size = particle.diameter * .5 * Math.sqrt(coverage) * nearFade;
            if (size <= .000001) continue;
            const spin = particle.phase + (reduceMotion ? 0 : particle.spin * time);
            rotation.setFromAxisAngle(particle.axis, spin);
            scale.copy(particle.shape).multiplyScalar(size); matrix.compose(position, rotation, scale);
            const batch = particle.kind === 'rock' ? rock : ice;
            batch.setMatrixAt(batch.count, matrix); batch.setColorAt(batch.count, particle.color); batch.count++;
            activeSolids[solidCount] = particle.id; solidSpins[solidCount] = spin;
            position.toArray(solidPositions, solidCount * 3); solidCount++;
          }
        }
      }
    }
  }
  function update({ camera, shipPosition = null, time: sceneTime = 0, visible = true,
    height = 1, pixelRatio = 1, mobile: mobileView = mobile, quality = 'high' } = {}) {
    if (disposed) return;
    time = Number.isFinite(sceneTime) ? sceneTime : 0;
    currentMobile = !!mobileView || quality === 'standard';
    if (!camera || !visible || !density) { hide(); return; }
    frame.updateWorldMatrix(true, false); camera.updateWorldMatrix(true, false);
    camera.getWorldPosition(localEye); frame.worldToLocal(localEye);
    distance = ringDetailDistance(localEye, radius); focus.copy(localEye);
    if (shipPosition) {
      localShip.copy(shipPosition); frame.worldToLocal(localShip);
      const shipDistance = ringDetailDistance(localShip, radius);
      if (shipDistance < distance) { distance = shipDistance; focus.copy(localShip); }
    }
    detail = 1 - smooth(distance, .14, .40);
    if (detail <= 0) { hide(); return; }
    mask.angle = Math.atan2(focus.z, focus.x); mask.detail = detail;
    worldCenter.set(Math.cos(mask.angle) * 2.15 * radius, 0, Math.sin(mask.angle) * 2.15 * radius);
    frame.localToWorld(worldCenter); sphere.center.copy(worldCenter); sphere.radius = 2.20 * radius * Math.sin(HALF_WIDTH) + .05;
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(clip);
    if (!frustum.intersectsSphere(sphere)) { hide(); return; }
    group.visible = true; ice.count = 0; rock.count = 0; solidCount = 0; dustCount = 0;
    const perSolidSector = currentMobile ? 3 : SOLIDS_PER_SECTOR;
    const perDustSector = currentMobile ? 9 : DUST_PER_SECTOR;
    const maxSolid = currentMobile ? 128 : 256, maxDust = currentMobile ? 700 : 1600;

    fill(solids, SOLID_LAYERS, SOLIDS_PER_SECTOR, perSolidSector, false, maxSolid);
    fill(motes, DUST_LAYERS, DUST_PER_SECTOR, perDustSector, true, maxDust);
    for (const mesh of solidBatches) {
      mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    dust.visible = dustCount > 0; dustGeometry.setDrawRange(0, dustCount);
    for (const attribute of dustAttributes) attribute.needsUpdate = true;
    dustMaterial.uniforms.screenHeight.value = height; dustMaterial.uniforms.pixelRatio.value = pixelRatio;
    publishMask();
  }
  function getState() {
    return {
      ready: !!density, time, detail, distance, angle: mask.angle, halfWidth: mask.halfWidth,
      visible: group.visible, mobile: currentMobile, solidCount, iceCount: ice.count, rockCount: rock.count, dustCount,
      maxSolids: currentMobile ? 128 : 256, maxDust: currentMobile ? 700 : 1600,
      solidIds: Array.from(activeSolids.subarray(0, solidCount)), dustIds: Array.from(activeDust.subarray(0, Math.min(dustCount, 24))),
      positions: Array.from(solidPositions.subarray(0, solidCount * 3)), spins: Array.from(solidSpins.subarray(0, solidCount)),
      dustPositions: Array.from(dustStatePositions.subarray(0, Math.min(dustCount, 24) * 3)),
      geometryIds: [ice.geometry.id, rock.geometry.id, dust.geometry.id], materialIds: [ice.material.id, rock.material.id, dust.material.id],
    };
  }
  function dispose() {
    if (disposed) return;
    hide(); disposed = true; group.removeFromParent();
    for (const object of [ice, rock, dust]) { object.geometry.dispose(); object.material.dispose(); }
    density = null;
  }
  hide(); if (texture) setTexture(texture);
  return { group, ice, rock, dust, update, setTexture, getState, dispose, get state() { return getState(); } };
}
