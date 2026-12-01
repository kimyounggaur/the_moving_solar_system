import * as THREE from 'three';
import {
  WIND_CONFIG, createWindCell, sampleWindCell, fillParkerSegments, createOverviewArrows,
} from './solar-wind-model.js';

const MAX_POINTS = 7 * 7 * 7 * 2;
const MAX_ARROWS = 24;
const smooth = (value, low, high) => THREE.MathUtils.smoothstep(value, low, high);
const clamp = THREE.MathUtils.clamp;

function dynamicAttribute(array, width) {
  return new THREE.BufferAttribute(array, width).setUsage(THREE.DynamicDrawUsage);
}

function lineBatch(name, maximumVertices, color) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', dynamicAttribute(new Float32Array(maximumVertices * 3), 3));
  geometry.setAttribute('windAlpha', dynamicAttribute(new Float32Array(maximumVertices), 1));
  geometry.setDrawRange(0, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: { windColor: { value: new THREE.Color(color) }, visibility: { value: 0 } },
    vertexShader: `attribute float windAlpha;
      varying float opacity;
      void main() {
        opacity = windAlpha;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform vec3 windColor; uniform float visibility;
      varying float opacity;
      void main() {
        float alpha = opacity * visibility;
        if (alpha < .001) discard;
        gl_FragColor = vec4(windColor, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthTest: true, depthWrite: false, blending: THREE.NormalBlending,
  });
  const batch = new THREE.LineSegments(geometry, material);
  batch.name = name;
  batch.frustumCulled = false;
  return batch;
}

function markAttributes(geometry) {
  for (const attribute of Object.values(geometry.attributes)) attribute.needsUpdate = true;
}

/** A bounded scan overlay, rooted in the Sun's position and independent of its spin. */
export function createSolarWindVisuals({ scene, rMin, rMax, captureMode = false } = {}) {
  if (!scene) throw new Error('Solar wind requires the existing scene.');
  const config = { ...WIND_CONFIG };
  if (Number.isFinite(rMin)) config.rMin = rMin;
  if (Number.isFinite(rMax)) config.rMax = rMax;
  const group = new THREE.Group();
  group.name = 'solar-wind-scan';
  group.visible = false;
  scene.add(group);

  const eye = new THREE.Vector3(), localEye = new THREE.Vector3();
  const tail = new THREE.Vector3(), tip = new THREE.Vector3(), direction = new THREE.Vector3();
  const side = new THREE.Vector3(), toEye = new THREE.Vector3();
  const headCenter = new THREE.Vector3(), headCorner = new THREE.Vector3();
  const projectedTail = new THREE.Vector3(), projectedTip = new THREE.Vector3();
  const cameraSpace = new THREE.Vector3();
  const pointSample = {};
  let points, localArrows, wideArrows, field;
  let ready = false, disposed = false, mobile = false, mode = 'hidden';
  let pointCount = 0, arrowCount = 0, fieldVertices = 0;
  let fade = 0, needsAnimation = false;
  let cellKey = '', fieldTier = '';
  let cellRebuilds = 0;
  const cells = [], arrowCandidates = [];
  const pointIds = new Array(MAX_POINTS);
  const arrowSlots = Array.from({ length: MAX_ARROWS }, () => ({ cell: null, alpha: 0 }));
  const wantedArrows = [];
  const overviewArrows = { high: null, standard: null };

  function initialize() {
    if (ready) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', dynamicAttribute(new Float32Array(MAX_POINTS * 3), 3));
    geometry.setAttribute('windAlpha', dynamicAttribute(new Float32Array(MAX_POINTS), 1));
    geometry.setAttribute('windSize', dynamicAttribute(new Float32Array(MAX_POINTS), 1));
    geometry.setDrawRange(0, 0);
    const material = new THREE.ShaderMaterial({
      uniforms: { pixelRatio: { value: 1 }, visibility: { value: 0 },
        windColor: { value: new THREE.Color('#edf6ff') } },
      vertexShader: `attribute float windAlpha; attribute float windSize;
        uniform float pixelRatio;
        varying float opacity;
        void main() {
          opacity = windAlpha;
          gl_PointSize = clamp(windSize, 1.2, 2.3) * pixelRatio;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `uniform float visibility; uniform vec3 windColor;
        varying float opacity;
        void main() {
          float radius = length(gl_PointCoord - vec2(.5));
          float alpha = opacity * visibility * (1.0 - smoothstep(.12, .5, radius));
          if (alpha < .001) discard;
          gl_FragColor = vec4(windColor, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true, depthTest: true, depthWrite: false, blending: THREE.NormalBlending,
    });
    points = new THREE.Points(geometry, material);
    points.name = 'solar-wind-particles';
    points.frustumCulled = false;
    localArrows = lineBatch('solar-wind-local-arrows', MAX_ARROWS * 6, '#77d9ff');
    wideArrows = lineBatch('solar-wind-overview-arrows', MAX_ARROWS * 6, '#77d9ff');
    field = lineBatch('solar-wind-parker-field', 4 * 127 * 2, '#b69afa');
    group.add(points, localArrows, wideArrows, field);
    overviewArrows.high = createOverviewArrows(config, 'high');
    overviewArrows.standard = createOverviewArrows(config, 'standard');
    ready = true;
  }

  function rebuildCells() {
    const x = Math.floor(localEye.x / config.cellSize);
    const y = Math.floor(localEye.y / config.cellSize);
    const z = Math.floor(localEye.z / config.cellSize);
    const key = `${x},${y},${z}:${mobile}`;
    if (cellKey === key) return;
    cellKey = key;
    cellRebuilds++;
    cells.length = 0;
    arrowCandidates.length = 0;
    const range = config.cellRange;
    for (let dz = -range; dz <= range; dz++) {
      for (let dy = -range; dy <= range; dy++) {
        for (let dx = -range; dx <= range; dx++) {
          const cell = { x: x + dx, y: y + dy, z: z + dz };
          for (let slot = 0; slot < (mobile ? 1 : 2); slot++) {
            cells.push(createWindCell(cell, slot, config));
          }
          // Candidate density is separate from the draw budget. A sparse
          // portrait frustum must still find a readable outward direction.
          for (let arrowSlot = 8; arrowSlot < 12; arrowSlot++) {
            const arrow = createWindCell(cell, arrowSlot, config);
            arrow.distanceSq = Infinity;
            arrowCandidates.push(arrow);
          }
        }
      }
    }
  }

  function updatePoints(scanTime, pixelRatio) {
    const position = points.geometry.attributes.position.array;
    const alpha = points.geometry.attributes.windAlpha.array;
    const size = points.geometry.attributes.windSize.array;
    pointCount = 0;
    for (const cell of cells) {
      sampleWindCell(pointSample, cell, 0, scanTime, config);
      const distance = Math.hypot(pointSample.x - localEye.x, pointSample.y - localEye.y,
        pointSample.z - localEye.z);
      const cameraAlpha = smooth(distance, .12, .24) * (1 - smooth(distance, 1.65, 2));
      const opacity = pointSample.alpha * cameraAlpha;
      if (!(opacity > .001)) continue;
      const offset = pointCount * 3;
      position[offset] = pointSample.x;
      position[offset + 1] = pointSample.y;
      position[offset + 2] = pointSample.z;
      alpha[pointCount] = opacity;
      size[pointCount] = pointSample.size;
      pointIds[pointCount] = cell.id;
      pointCount++;
    }
    points.geometry.setDrawRange(0, pointCount);
    markAttributes(points.geometry);
    points.material.uniforms.pixelRatio.value = pixelRatio;
    points.visible = pointCount > 0;
  }

  // Test before allocating a limited visible slot. The field samples remain
  // Sun-relative; changing the view only changes which samples can be read.
  function prepareArrow(camera, height, wide) {
    cameraSpace.copy(tail).add(group.position).applyMatrix4(camera.matrixWorldInverse);
    if (cameraSpace.z >= -.001) return false;
    toEye.copy(localEye).sub(tail).normalize();
    const sideLength = side.crossVectors(direction, toEye).length();
    if (sideLength < .06) return false;
    side.multiplyScalar(1 / sideLength);
    const pixelsPerUnit = height * camera.projectionMatrix.elements[5] / (-2 * cameraSpace.z);
    const desiredLength = (wide ? 12 : 11) / Math.max(.0001, pixelsPerUnit * sideLength);
    const length = wide ? clamp(desiredLength, .03, (config.rMax - config.rMin) * .15)
      : clamp(desiredLength, .08, .30);
    tip.copy(tail).addScaledVector(direction, length);
    projectedTail.copy(tail).add(group.position).project(camera);
    projectedTip.copy(tip).add(group.position).project(camera);
    const width = height * camera.aspect;
    const pixelLength = Math.hypot((projectedTip.x - projectedTail.x) * width / 2,
      (projectedTip.y - projectedTail.y) * height / 2);
    if (pixelLength < 6 || Math.abs(projectedTail.x) > 1.04 || Math.abs(projectedTail.y) > 1.04) return false;
    headCenter.copy(tip).addScaledVector(direction, -length * .28);
    side.multiplyScalar(length * .16);
    return true;
  }

  function appendArrow(batch, index, camera, height, alpha, wide) {
    if (alpha <= .001 || !prepareArrow(camera, height, wide)) return false;
    const position = batch.geometry.attributes.position.array;
    const alphas = batch.geometry.attributes.windAlpha.array;
    let vertex = index * 6;
    const write = vector => {
      vector.toArray(position, vertex * 3);
      alphas[vertex] = alpha;
      vertex++;
    };
    write(tail);
    write(tip);
    write(tip);
    headCorner.copy(headCenter).add(side);
    write(headCorner);
    write(tip);
    headCorner.copy(headCenter).sub(side);
    write(headCorner);
    return true;
  }

  function selectLocalArrows(camera, height, deltaTime, immediate) {
    const maximum = mobile ? 12 : MAX_ARROWS;
    wantedArrows.length = 0;
    for (const candidate of arrowCandidates) {
      candidate.distanceSq = (candidate.baseX - localEye.x) ** 2 + (candidate.baseY - localEye.y) ** 2
        + (candidate.baseZ - localEye.z) ** 2;
      if (candidate.distanceSq < .24 ** 2 || candidate.distanceSq > 1.8 ** 2 ||
          candidate.rBase < config.rMin || candidate.rBase > config.rMax) continue;
      tail.set(candidate.baseX, candidate.baseY, candidate.baseZ);
      direction.set(candidate.dirX, candidate.dirY, candidate.dirZ);
      if (!prepareArrow(camera, height, false)) continue;
      wantedArrows.push(candidate);
    }
    wantedArrows.sort((a, b) => a.distanceSq - b.distanceSq || a.id.localeCompare(b.id));
    wantedArrows.length = Math.min(wantedArrows.length, maximum);
    if (immediate) {
      for (let i = 0; i < MAX_ARROWS; i++) {
        arrowSlots[i].cell = wantedArrows[i] ?? null;
        arrowSlots[i].alpha = wantedArrows[i] ? 1 : 0;
      }
      return;
    }
    const step = clamp(deltaTime, 0, .05) / .20;
    // Fading replacements share the same active budget; unused desktop slots
    // must never become overflow slots on a standard-quality view.
    for (let index = maximum; index < MAX_ARROWS; index++) {
      arrowSlots[index].cell = null;
      arrowSlots[index].alpha = 0;
    }
    for (let index = 0; index < maximum; index++) {
      const slot = arrowSlots[index];
      if (!slot.cell) continue;
      const wanted = wantedArrows.find(candidate => candidate.id === slot.cell.id);
      slot.alpha = clamp(slot.alpha + (wanted ? step : -step), 0, 1);
      if (wanted) slot.cell = wanted;
      if (!slot.alpha) slot.cell = null;
    }
    for (const candidate of wantedArrows) {
      if (arrowSlots.some(slot => slot.cell?.id === candidate.id)) continue;
      const slot = arrowSlots.find((item, index) => index < maximum && !item.cell);
      if (!slot) break;
      slot.cell = candidate;
      slot.alpha = step;
    }
  }

  function updateLocalArrows(camera, height, deltaTime, immediate) {
    selectLocalArrows(camera, height, deltaTime, immediate);
    arrowCount = 0;
    for (const slot of arrowSlots) {
      if (!slot.cell || slot.alpha <= 0) continue;
      const cell = slot.cell;
      tail.set(cell.baseX, cell.baseY, cell.baseZ);
      direction.set(cell.dirX, cell.dirY, cell.dirZ);
      const distance = tail.distanceTo(localEye);
      const alpha = .55 * slot.alpha * smooth(distance, .12, .24) * (1 - smooth(distance, 1.65, 2));
      if (appendArrow(localArrows, arrowCount, camera, height, alpha, false)) arrowCount++;
    }
    localArrows.geometry.setDrawRange(0, arrowCount * 6);
    markAttributes(localArrows.geometry);
    localArrows.visible = arrowCount > 0;
  }

  function updateOverview(camera, height, showField) {
    const tier = mobile ? 'standard' : 'high';
    if (fieldTier !== tier) {
      fieldVertices = fillParkerSegments({ positions: field.geometry.attributes.position.array,
        alphas: field.geometry.attributes.windAlpha.array }, config, tier);
      field.geometry.setDrawRange(0, fieldVertices);
      markAttributes(field.geometry);
      fieldTier = tier;
    }
    arrowCount = 0;
    for (const arrow of overviewArrows[tier]) {
      tail.set(arrow.x, arrow.y, arrow.z);
      direction.copy(tail).normalize();
      if (appendArrow(wideArrows, arrowCount, camera, height, .55, true)) arrowCount++;
    }
    wideArrows.geometry.setDrawRange(0, arrowCount * 6);
    markAttributes(wideArrows.geometry);
    wideArrows.visible = arrowCount > 0;
    field.visible = showField;
  }

  function update(camera, snapshot = {}) {
    if (disposed) return;
    fade = clamp(snapshot.fade ?? (snapshot.enabled ? 1 : 0), 0, 1);
    const nextMode = snapshot.overviewActive ? 'overview' : snapshot.flightView ? 'flight' : 'hidden';
    needsAnimation = fade > 0 && fade < 1 ||
      fade > 0 && snapshot.enabled && !snapshot.paused && nextMode === 'flight';
    if (!camera || fade <= 0 || nextMode === 'hidden') {
      mode = nextMode;
      group.visible = false;
      pointCount = 0;
      arrowCount = 0;
      return;
    }
    initialize();
    const previousMode = mode;
    mode = nextMode;
    const previousMobile = mobile;
    mobile = !!snapshot.mobile || snapshot.quality === 'standard';
    const sun = snapshot.sunPosition;
    if (Array.isArray(sun)) group.position.fromArray(sun);
    else if (sun) group.position.copy(sun);
    else group.position.set(0, 0, 0);
    group.visible = true;
    group.updateMatrixWorld();
    camera.updateMatrixWorld();
    camera.getWorldPosition(eye);
    localEye.copy(eye).sub(group.position);
    for (const batch of [points, localArrows, wideArrows, field]) {
      batch.visible = false;
      batch.material.uniforms.visibility.value = fade;
    }
    const height = Math.max(1, snapshot.height ?? 800);
    if (mode === 'flight') {
      rebuildCells();
      updatePoints(snapshot.scanTime ?? 0, snapshot.pixelRatio ?? 1);
      updateLocalArrows(camera, height, snapshot.deltaTime ?? 1 / 60,
        captureMode || snapshot.reduceMotion || previousMode !== 'flight' || previousMobile !== mobile);
    } else {
      pointCount = 0;
      updateOverview(camera, height, snapshot.showField !== false);
    }
  }

  function getState({ samples = false } = {}) {
    const batches = ready ? [points, localArrows, wideArrows, field] : [];
    const state = {
      ready, visible: group.visible, mode, mobile, pointCount, arrowCount,
      fieldVertices: ready && field.visible && group.visible ? fieldVertices : 0,
      maxPoints: mobile ? MAX_POINTS / 2 : MAX_POINTS, maxArrows: mobile ? 12 : MAX_ARROWS,
      drawCalls: group.visible ? batches.filter(batch => batch.visible).length : 0,
      geometryIds: batches.map(batch => batch.geometry.id), materialIds: batches.map(batch => batch.material.id),
      cellKey, cellRebuilds,
    };
    if (captureMode && samples && ready) {
      state.pointIds = pointIds.slice(0, pointCount);
      state.positions = Array.from(points.geometry.attributes.position.array.subarray(0, pointCount * 3));
    }
    return state;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    group.visible = false;
    needsAnimation = false;
    pointCount = 0;
    arrowCount = 0;
    group.removeFromParent();
    if (ready) {
      for (const batch of [points, localArrows, wideArrows, field]) {
        batch.geometry.dispose();
        batch.material.dispose();
      }
    }
    cells.length = 0;
    arrowCandidates.length = 0;
  }

  return { group, update, getState, dispose, get needsAnimation() { return needsAnimation; } };
}
