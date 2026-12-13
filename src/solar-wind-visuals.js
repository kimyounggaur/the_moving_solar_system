import * as THREE from 'three';
import {
  WIND_CONFIG, WIND_FLOW_TIERS, createWindCell, sampleWindCell, fillParkerSegments, createOverviewArrows,
  windParticleStyle, createOverviewWindParticles, sampleOverviewWindParticle,
} from './solar-wind-model.js';
import { createWindMaskAtlas, createWindMarkerBatch } from './solar-wind-materials.js';

const MAX_POINTS = WIND_FLOW_TIERS.high.points;
const MAX_ARROWS = WIND_FLOW_TIERS.high.arrows;
const MAX_OVERVIEW_ARROWS = WIND_FLOW_TIERS.high.overviewArrows;
const EMPTY_RECTS = Object.freeze([]);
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
export function createSolarWindVisuals({ scene, rMin, rMax, captureMode = false, onChange } = {}) {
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
  const projectedTail = new THREE.Vector3(), projectedTip = new THREE.Vector3();
  const cameraSpace = new THREE.Vector3();
  const pointSample = {}, particleStyle = {};
  const styleView = { fov: 50, viewMode: 1, maxClass: 2 };
  const markerHead = new THREE.Vector3(), markerTail = new THREE.Vector3();
  const atlas = createWindMaskAtlas({ onChange });
  let points, localArrows, wideMarkers, field;
  let ready = false, disposed = false, mobile = false, mode = 'hidden';
  let pointCount = 0, arrowCount = 0, fieldVertices = 0, trailCount = 0, longTrailCount = 0;
  let cssWidth = 800, cssHeight = 800, safeRect = null, blockedRects = EMPTY_RECTS;
  let arrowX = 0, arrowY = 0, arrowLength = 0;
  const arrowCenters = Array.from({ length: MAX_OVERVIEW_ARROWS }, () => ({ x: 0, y: 0 }));
  let visibleMovingPoints = 0;
  let fade = 0, needsAnimation = false;
  let cellKey = '', fieldTier = '';
  let transition = null;
  let requestedMode = 'hidden';
  let cellRebuilds = 0;
  const cells = [], arrowCandidates = [];
  const pointIds = new Array(MAX_POINTS);
  const arrowSlots = Array.from({ length: MAX_ARROWS }, () => ({ cell: null, alpha: 0 }));
  const wantedArrows = [];
  const overviewArrows = { high: null, standard: null };
  let particleRatio = 1;
  const overviewParticles = { high: null, standard: null };

  function initialize() {
    if (ready) return;
    points = createWindMarkerBatch('solar-wind-particles', MAX_POINTS, { atlas });
    localArrows = createWindMarkerBatch('solar-wind-local-arrows', MAX_ARROWS, { atlas });
    wideMarkers = createWindMarkerBatch('solar-wind-overview-markers', 48 + MAX_OVERVIEW_ARROWS, { atlas });
    field = lineBatch('solar-wind-parker-field', 4 * 127 * 2, '#b69afa');
    group.add(points, localArrows, wideMarkers, field);
    overviewArrows.high = createOverviewArrows(config, 'high');
    overviewArrows.standard = createOverviewArrows(config, 'standard');
    overviewParticles.high = createOverviewWindParticles(config, 'high');
    overviewParticles.standard = createOverviewWindParticles(config, 'standard');
    atlas.load();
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
          for (let slot = 0; slot < 2; slot++) {
            const descriptor = createWindCell(cell, slot, config);
            cells.push(descriptor);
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
    const compare = (a, b) => a.selectionRank - b.selectionRank || a.id.localeCompare(b.id);
    cells.sort(compare);
  }

  function writeMarker(batch, index, head, tailPosition, size, opacity, shape = 0, trail = 0,
    palette = 0, limit = 0) {
    const attributes = batch.geometry.attributes;
    attributes.windHead.setXYZ(index, head.x, head.y, head.z);
    attributes.windTail.setXYZ(index, tailPosition.x, tailPosition.y, tailPosition.z);
    attributes.windSize.setX(index, size);
    attributes.windAlpha.setX(index, opacity);
    attributes.windShape.setX(index, shape);
    attributes.windTrail.setX(index, trail);
    attributes.windPalette.setX(index, palette);
    attributes.windLimit.setX(index, limit);
  }

  function finishMarkers(batch, count) {
    batch.geometry.instanceCount = count;
    const attributes = batch.geometry.attributes;
    for (const name in attributes) {
      if (name.startsWith('wind')) attributes[name].needsUpdate = true;
    }
    batch.visible = count > 0;
  }

  function updatePoints(scanTime, camera) {
    pointCount = 0;
    trailCount = 0;
    longTrailCount = 0;
    const budget = WIND_FLOW_TIERS[mobile ? 'standard' : 'high'];
    for (let index = 0; index < cells.length && pointCount < Math.floor(budget.points*particleRatio); index++) {
      const cell = cells[index];
      if (mobile && cell.slot !== 0) continue;
      sampleWindCell(pointSample, cell, 0, scanTime, config);
      const distance = Math.hypot(pointSample.x - localEye.x, pointSample.y - localEye.y,
        pointSample.z - localEye.z);
      const cameraAlpha = smooth(distance, .12, .24) * (1 - smooth(distance, 1.65, 2));
      const baseOpacity = pointSample.alpha * cameraAlpha;
      if (!(baseOpacity > .001)) continue;
      styleView.maxClass = 2;
      windParticleStyle(particleStyle, pointSample, cell, distance, scanTime, mobile, config, styleView);
      const opacity = baseOpacity * particleStyle.density;
      if (!(opacity > .001)) continue;
      if (particleStyle.classIndex === 2 && longTrailCount >= budget.longTrails) {
        styleView.maxClass = 1;
        windParticleStyle(particleStyle, pointSample, cell, distance, scanTime, mobile, config, styleView);
      }
      if (trailCount >= budget.trails) particleStyle.trailAlpha = 0;
      markerHead.set(pointSample.x, pointSample.y, pointSample.z);
      countVisiblePoint(markerHead, camera);
      direction.set(pointSample.dirX, pointSample.dirY, pointSample.dirZ);
      markerTail.copy(markerHead).addScaledVector(direction, -particleStyle.tailLength);
      writeMarker(points, pointCount, markerHead, markerTail, particleStyle.coreSize,
        opacity, 0, particleStyle.trailAlpha, particleStyle.palette, particleStyle.maxTrailPixels);
      pointIds[pointCount] = cell.id;
      if (particleStyle.tailLength > 0 && particleStyle.trailAlpha > .001) {
        trailCount++;
        if (particleStyle.classIndex === 2) longTrailCount++;
      }
      pointCount++;
    }
    finishMarkers(points, pointCount);
  }

  function countVisiblePoint(position, camera) {
    projectedTail.copy(position).add(group.position).project(camera);
    if (Math.abs(projectedTail.x) <= 1 && Math.abs(projectedTail.y) <= 1 &&
        projectedTail.z >= -1 && projectedTail.z < 1) visibleMovingPoints++;
  }

  // Projection only chooses readable markers. Their endpoints remain Sun-relative.
  function prepareArrow(camera, height, wide) {
    cameraSpace.copy(tail).add(group.position).applyMatrix4(camera.matrixWorldInverse);
    if (cameraSpace.z >= -camera.near) return false;
    const tailDepth = -cameraSpace.z;
    toEye.copy(localEye).sub(tail).normalize();
    const sideLength = side.crossVectors(direction, toEye).length();
    if (sideLength < .06) return false;
    const pixelsPerUnit = height * camera.projectionMatrix.elements[5] / (-2 * cameraSpace.z);
    const desiredPixels = mobile ? 10 : 12;
    const desiredLength = desiredPixels / Math.max(.0001, pixelsPerUnit * sideLength);
    const length = Math.min(desiredLength, wide ? (config.rMax - config.rMin) * .15 : .30);
    tip.copy(tail).addScaledVector(direction, length);
    cameraSpace.copy(tip).add(group.position).applyMatrix4(camera.matrixWorldInverse);
    if (cameraSpace.z >= -camera.near) return false;
    const tipDepth = -cameraSpace.z;
    projectedTail.copy(tail).add(group.position).project(camera);
    projectedTip.copy(tip).add(group.position).project(camera);
    arrowLength = Math.hypot((projectedTip.x - projectedTail.x) * cssWidth / 2,
      (projectedTip.y - projectedTail.y) * cssHeight / 2);
    if (arrowLength > desiredPixels) {
      const ratio = desiredPixels / arrowLength;
      const weight = ratio * tailDepth / (tipDepth * (1 - ratio) + ratio * tailDepth);
      tip.copy(tail).addScaledVector(direction, length * weight);
      projectedTip.copy(tip).add(group.position).project(camera);
      arrowLength = desiredPixels;
    }
    if (arrowLength < 6 || projectedTail.z < -1 || projectedTail.z > 1 ||
        Math.abs(projectedTail.x) > 1.04 || Math.abs(projectedTail.y) > 1.04) return false;
    arrowX = ((projectedTip.x + projectedTail.x) * .25 + .5) * cssWidth;
    arrowY = (.5 - (projectedTip.y + projectedTail.y) * .25) * cssHeight;
    const inset = 10;
    const left = safeRect?.left ?? 0, top = safeRect?.top ?? 0;
    const right = safeRect?.right ?? cssWidth, bottom = safeRect?.bottom ?? cssHeight;
    if (arrowX < left + inset || arrowX > right - inset ||
        arrowY < top + inset || arrowY > bottom - inset) return false;
    for (const rect of blockedRects) {
      if (arrowX >= rect.left - inset && arrowX <= rect.right + inset &&
          arrowY >= rect.top - inset && arrowY <= rect.bottom + inset) return false;
    }
    return true;
  }

  function hasArrowSpace(count, minimumDistance) {
    for (let index = 0; index < count; index++) {
      if (Math.hypot(arrowX - arrowCenters[index].x, arrowY - arrowCenters[index].y) < minimumDistance) return false;
    }
    return true;
  }

  function appendArrow(batch, index, camera, height, alpha, wide) {
    if (alpha <= .001 || !prepareArrow(camera, height, wide) ||
        !hasArrowSpace(index, wide ? 36 : 64)) return false;
    const width = mobile ? 4.5 : 5.5;
    const opacity = alpha * smooth(arrowLength, 6, 8);
    writeMarker(batch, index, tip, tail, width, opacity, 1);
    arrowCenters[index].x = arrowX;
    arrowCenters[index].y = arrowY;
    return true;
  }

  function selectLocalArrows(camera, height, deltaTime, immediate) {
    const maximum = WIND_FLOW_TIERS[mobile ? 'standard' : 'high'].arrows;
    wantedArrows.length = 0;
    for (const candidate of arrowCandidates) {
      candidate.distanceSq = (candidate.baseX - localEye.x) ** 2 + (candidate.baseY - localEye.y) ** 2
        + (candidate.baseZ - localEye.z) ** 2;
      if (candidate.distanceSq < .24 ** 2 || candidate.distanceSq > 1.8 ** 2 ||
          candidate.rBase < config.rMin || candidate.rBase > config.rMax) continue;
      tail.set(candidate.baseX, candidate.baseY, candidate.baseZ);
      direction.set(candidate.dirX, candidate.dirY, candidate.dirZ);
      if (!prepareArrow(camera, height, false)) continue;
      candidate.screenX = arrowX;
      candidate.screenY = arrowY;
      const occupied = arrowSlots.some(slot => slot.alpha > 0 && slot.cell?.id === candidate.id);
      candidate.priority = candidate.distanceSq * (occupied ? .78 : 1);
      wantedArrows.push(candidate);
    }
    wantedArrows.sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
    let selected = 0;
    for (let index = 0; index < wantedArrows.length && selected < maximum; index++) {
      const candidate = wantedArrows[index];
      arrowX = candidate.screenX;
      arrowY = candidate.screenY;
      if (!hasArrowSpace(selected, 64)) continue;
      arrowCenters[selected].x = arrowX;
      arrowCenters[selected].y = arrowY;
      wantedArrows[selected++] = candidate;
    }
    wantedArrows.length = selected;
    if (immediate) {
      for (let index = 0; index < MAX_ARROWS; index++) {
        arrowSlots[index].cell = wantedArrows[index] ?? null;
        arrowSlots[index].alpha = wantedArrows[index] ? 1 : 0;
      }
      return;
    }
    const step = clamp(deltaTime, 0, .05) / .20;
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
    finishMarkers(localArrows, arrowCount);
  }

  function updateOverview(camera, height, showField, scanTime) {
    const tier = mobile ? 'standard' : 'high';
    if (fieldTier !== tier) {
      fieldVertices = fillParkerSegments({ positions: field.geometry.attributes.position.array,
        alphas: field.geometry.attributes.windAlpha.array }, config, tier);
      field.geometry.setDrawRange(0, fieldVertices);
      markAttributes(field.geometry);
      fieldTier = tier;
    }
    pointCount = 0;
    trailCount = 0;
    longTrailCount = 0;
    const particles = overviewParticles[tier];
    const count = Math.floor(particles.length*particleRatio);
    for (let i = 0; i < count; i++) {
      const descriptor = particles[i];
      sampleOverviewWindParticle(pointSample, descriptor, scanTime, config);
      if (pointSample.alpha <= .001) continue;
      markerHead.set(pointSample.x, pointSample.y, pointSample.z);
      countVisiblePoint(markerHead, camera);
      writeMarker(wideMarkers, pointCount, markerHead, markerHead, pointSample.size, pointSample.alpha);
      pointIds[pointCount] = pointSample.id;
      pointCount++;
    }
    arrowCount = 0;
    for (const arrow of overviewArrows[tier]) {
      if (arrowCount >= WIND_FLOW_TIERS[tier].overviewArrows) break;
      tail.set(arrow.x, arrow.y, arrow.z);
      direction.copy(tail).normalize();
      if (!prepareArrow(camera, height, true) || !hasArrowSpace(arrowCount, 36)) continue;
      writeMarker(wideMarkers, pointCount + arrowCount, tip, tail, 4.5, .55, 1);
      arrowCenters[arrowCount].x = arrowX;
      arrowCenters[arrowCount].y = arrowY;
      arrowCount++;
    }
    finishMarkers(wideMarkers, pointCount + arrowCount);
    field.visible = showField;
  }

  function displayMode(nextMode, snapshot) {
    const immediate = captureMode || snapshot.captureMode || snapshot.reduceMotion || snapshot.paused;
    if (nextMode !== requestedMode) {
      transition = !immediate && mode !== 'hidden' && nextMode !== 'hidden'
        ? { from: mode, to: nextMode, elapsed: 0 } : null;
      requestedMode = nextMode;
    }
    if (immediate) transition = null;
    if (!transition) return { mode: nextMode, opacity: 1 };
    transition.elapsed += clamp(snapshot.deltaTime ?? 0, 0, .05);
    const progress = transition.elapsed / .18;
    if (progress >= 1) {
      transition = null;
      return { mode: nextMode, opacity: 1 };
    }
    return progress < .5
      ? { mode: transition.from, opacity: 1 - progress * 2 }
      : { mode: transition.to, opacity: (progress - .5) * 2 };
  }

  function update(camera, snapshot = {}) {
    if (disposed) return;
    fade = clamp(snapshot.fade ?? (snapshot.enabled ? 1 : 0), 0, 1);
    const nextMode = snapshot.overviewActive ? 'overview' : snapshot.flightView ? 'flight' : 'hidden';
    const display = displayMode(nextMode, snapshot);
    visibleMovingPoints = 0;
    needsAnimation = fade > 0 && fade < 1 || !!transition ||
      fade > 0 && snapshot.enabled && !snapshot.paused && nextMode !== 'hidden';
    if (!camera || fade <= 0 || nextMode === 'hidden') {
      mode = nextMode;
      group.visible = false;
      pointCount = 0;
      arrowCount = 0;
      trailCount = 0;
      longTrailCount = 0;
      return;
    }
    initialize();
    const previousMode = mode;
    mode = display.mode;
    const previousMobile = mobile;
    particleRatio = snapshot.particleRatio === .5 ? .5 : 1;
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
    for (const batch of [points, localArrows, wideMarkers, field]) {
      batch.visible = false;
      batch.material.uniforms.visibility.value = fade * display.opacity;
    }
    const height = Math.max(1, snapshot.height ?? 800);
    const width = Math.max(1, snapshot.width ?? height * camera.aspect);
    cssWidth = width;
    cssHeight = height;
    safeRect = snapshot.safeRect ?? null;
    blockedRects = snapshot.blockedRects ?? EMPTY_RECTS;
    styleView.fov = camera.fov;
    styleView.viewMode = snapshot.viewMode ?? 1;
    for (const batch of [points, localArrows, wideMarkers]) {
      batch.material.uniforms.viewport.value.set(width, height);
      batch.material.uniforms.cameraNear.value = camera.near;
      batch.material.uniforms.maxTrailPx.value = mobile ? 15 : 26;
    }
    if (mode === 'flight') {
      rebuildCells();
      updatePoints(snapshot.scanTime ?? 0, camera);
      updateLocalArrows(camera, height, snapshot.deltaTime ?? 1 / 60,
        captureMode || snapshot.reduceMotion || previousMode !== 'flight' || previousMobile !== mobile);
    } else {
      updateOverview(camera, height, snapshot.showField !== false, snapshot.scanTime ?? 0);
    }
    needsAnimation = fade > 0 && fade < 1 || !!transition ||
      fade > 0 && snapshot.enabled && !snapshot.paused && visibleMovingPoints > 0;
  }

  function getState({ samples = false } = {}) {
    const batches = ready ? [points, localArrows, wideMarkers, field] : [];
    const state = {
      version: 3, ready, visible: group.visible, mode, mobile, pointCount, arrowCount, trailCount, longTrailCount, visibleMovingPoints,
      overviewPointCount: mode === 'overview' ? pointCount : 0, atlas: atlas.getState(),
      fieldVertices: ready && field.visible && group.visible ? fieldVertices : 0,
      maxPoints: mode === 'overview' ? (mobile ? 24 : 48) : WIND_FLOW_TIERS[mobile ? 'standard' : 'high'].points,
      maxArrows: WIND_FLOW_TIERS[mobile ? 'standard' : 'high'][mode === 'overview' ? 'overviewArrows' : 'arrows'],
      maxTrails: WIND_FLOW_TIERS[mobile ? 'standard' : 'high'].trails,
      maxLongTrails: WIND_FLOW_TIERS[mobile ? 'standard' : 'high'].longTrails,
      drawCalls: group.visible ? batches.filter(batch => batch.visible).length : 0,
      geometryIds: batches.map(batch => batch.geometry.id), materialIds: batches.map(batch => batch.material.id),
      cellKey, cellRebuilds,
    };
    if (captureMode && samples && ready) {
      state.pointIds = pointIds.slice(0, pointCount);
      const active = mode === 'overview' ? wideMarkers : points;
      state.positions = Array.from(active.geometry.attributes.windHead.array.subarray(0, pointCount * 3));
      state.tailPositions = Array.from(active.geometry.attributes.windTail.array.subarray(0, pointCount * 3));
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
    trailCount = 0;
    longTrailCount = 0;
    visibleMovingPoints = 0;
    group.removeFromParent();
    if (ready) {
      for (const batch of [points, localArrows, wideMarkers, field]) {
        batch.geometry.dispose();
        batch.material.dispose();
      }
    }
    atlas.dispose();
    cells.length = 0;
    arrowCandidates.length = 0;
  }

  return { group, update, getState, dispose, get needsAnimation() { return needsAnimation; } };
}
