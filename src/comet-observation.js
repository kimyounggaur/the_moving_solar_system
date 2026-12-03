import * as THREE from 'three';
import { applyNeptuneViewOffset } from './neptune-camera.js';
import { COMET_CONFIG, createCometSystem, cometTimeForTrueAnomaly } from './comet-system.js';
import { createCometNucleus } from './comet-nucleus.js';
import { createCometDustModel, COMET_DUST_CONFIG } from './comet-dust-model.js';
import { createCometVisuals, cometTailLength } from './comet-visuals.js';

export const COMET_PRESETS = Object.freeze({
  far: { label: '먼 곳', anomaly: -Math.PI },
  inbound: { label: '접근', anomaly: -Math.PI / 2 },
  perihelion: { label: '근일점', anomaly: 0 },
  outbound: { label: '멀어짐', anomaly: 75 * Math.PI / 180 },
});

const PERIOD = COMET_CONFIG.period;
const SUN_RADIUS = 1.5;
const ORIGIN = new THREE.Vector3();
const BLUE = new THREE.Color('#a5e4ff');
const WHITE = new THREE.Color('#f4f4ed');
const GOLD = new THREE.Color('#f5d4a1');
const MUTED = new THREE.Color('#536773');
const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];

export function cometObservationStage(time) {
  const phase = ((time % PERIOD) + PERIOD) % PERIOD;
  if (phase < PERIOD * .42 || phase > PERIOD * .58) return 'far';
  if (Math.abs(phase - PERIOD / 2) < .2) return 'perihelion';
  return phase < PERIOD / 2 ? 'inbound' : 'outbound';
}

/** Keep both physical direction cues in the same unobstructed scene. */
export function fitCometObservationView({ camera, sample, sunPosition = ORIGIN, points,
  safeRect, width, height, preservePosition, previousTarget }) {
  const bounds = points?.length ? points : [sunPosition, sample.center.clone().add(sunPosition)];
  const box = new THREE.Box3().setFromPoints(bounds);
  const target = box.getCenter(new THREE.Vector3());
  const direction = preservePosition && previousTarget
    ? preservePosition.clone().sub(previousTarget).normalize()
    : sample.normal.clone().addScaledVector(sample.out, .3).normalize();
  if (direction.lengthSq() < 1e-10) direction.set(0, 1, .2).normalize();
  const rect = applyNeptuneViewOffset(camera, safeRect, width, height);
  const basis = new THREE.Matrix4().lookAt(direction, ORIGIN, camera.up);
  const right = new THREE.Vector3().setFromMatrixColumn(basis, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(basis, 1);
  const tangent = Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV() / 2));
  const tanX = .88 * tangent * camera.aspect * Math.max(1, rect.right - rect.left) / width;
  const tanY = .88 * tangent * Math.max(1, rect.bottom - rect.top) / height;
  const offset = new THREE.Vector3();
  let distance = SUN_RADIUS + camera.near * 2;
  for (const point of bounds) {
    offset.subVectors(point, target);
    distance = Math.max(distance, offset.dot(direction)
      + Math.max(Math.abs(offset.dot(right)) / tanX, Math.abs(offset.dot(up)) / tanY, camera.near * 2));
  }
  if (preservePosition && previousTarget) distance = Math.max(distance, preservePosition.distanceTo(previousTarget));
  return { target, position: target.clone().addScaledVector(direction, distance),
    minDistance: .1, safeRect: rect };
}

function createDirectionMesh() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(90 * 3), 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(90 * 3), 3));
  geometry.setDrawRange(0, 0);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true,
    opacity: .95, depthTest: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  material.forceSinglePass = true;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'comet-observation-directions';
  mesh.frustumCulled = false;
  return mesh;
}

const setText = (element, value) => { if (element.textContent !== value) element.textContent = value; };
const visibleRect = selector => {
  const element = document.querySelector(selector);
  if (!element || element.hidden || getComputedStyle(element).display === 'none') return null;
  const rect = element.getBoundingClientRect();
  return rect.width && rect.height ? rect : null;
};

export function createCometObservation({ scene, sunPosition = ORIGIN, reduceMotion = false,
  onExit, onResize = () => {} }) {
  const group = new THREE.Group();
  group.name = 'comet-observation-scene';
  group.visible = false;
  scene.add(group);
  const system = createCometSystem();
  const dustLabelModel = createCometDustModel({ system });
  let nucleus, visuals, directions;
  let active = false, paused = true, showWind = false, preset = 'outbound';
  let time = cometTimeForTrueAnomaly(COMET_PRESETS.outbound.anomaly);
  let safeRect = null, disposed = false, autoFitDelay = 0, boundsCheckDelay = 0;
  const previousTarget = new THREE.Vector3();
  let hasFit = false;
  const state = system.sample(time);
  const dustLabel = new THREE.Vector3();
  let dustLabelTime = NaN;
  const placedPins = [];
  const worldCenter = new THREE.Vector3(), ionEnd = new THREE.Vector3(), headingEnd = new THREE.Vector3();
  const viewPoint = new THREE.Vector3(), screenPoint = new THREE.Vector3(), across = new THREE.Vector3();
  const temporary = new THREE.Vector3(), vertex = new THREE.Vector3();

  const ui = document.createElement('section');
  ui.id = 'comet-observation';
  ui.hidden = true;
  ui.setAttribute('aria-labelledby', 'comet-observation-title');
  ui.innerHTML = `<div class="comet-title-row"><strong id="comet-observation-title">혜성의 두 꼬리</strong>
      <span id="comet-angle" aria-label="진행과 이온 꼬리 사이 각도"></span></div>
    <div class="comet-presets" role="group" aria-label="혜성 궤도 위치">
      <button type="button" data-comet-preset="far">먼 곳</button>
      <button type="button" data-comet-preset="inbound">접근</button>
      <button type="button" data-comet-preset="perihelion">근일점</button>
      <button type="button" data-comet-preset="outbound">멀어짐</button>
      <button type="button" id="comet-pause" aria-pressed="true">혜성 궤도 재생</button>
      <button type="button" id="comet-exit" aria-label="혜성 관측 종료">관측 종료</button>
    </div>
    <div class="comet-time-row"><label for="comet-time">궤도 위치</label>
      <input id="comet-time" type="range" min="0" max="${PERIOD}" step=".05" aria-label="혜성 궤도 위치">
      <button type="button" id="comet-wind" aria-pressed="false" aria-label="태양풍 방향 보기">태양풍 방향</button>
      <details class="comet-explanation"><summary aria-label="혜성 범례와 설명">범례</summary>
        <p>흰 화살표는 이동 방향, 청색 화살표는 태양 반대 방향입니다.</p>
        <p>청백색 이온 꼬리는 태양풍에, 넓은 회백색 먼지 꼬리는 복사압과 먼지의 궤도에 영향을 받습니다.</p>
        <p id="comet-stage-copy"></p>
      </details></div>
    <p class="comet-model-note">학습용 모형 · 크기·거리·시간과 꼬리 표현 조정</p>
    <p class="comet-stage-announcement" role="status" aria-live="polite"></p>`;
  document.getElementById('ui').append(ui);
  const get = selector => ui.querySelector(selector);
  const slider = get('#comet-time'), pauseButton = get('#comet-pause'), windButton = get('#comet-wind');
  const exitButton = get('#comet-exit'), angle = get('#comet-angle');
  const stageCopy = get('#comet-stage-copy'), announcement = get('.comet-stage-announcement');
  const presetButtons = [...ui.querySelectorAll('[data-comet-preset]')];
  const pinLayer = document.createElement('div');
  pinLayer.className = 'comet-observation-pins';
  document.getElementById('ui').append(pinLayer);
  const pins = {};
  for (const [key, label] of [['sun', '태양'], ['comet', '혜성'], ['heading', '진행 방향'], ['ion', '이온 꼬리'], ['dust', '먼지 꼬리']]) {
    const pin = document.createElement('span');
    pin.className = `comet-observation-pin comet-pin-${key}`;
    pin.textContent = label;
    pin.hidden = true;
    pinLayer.append(pin);
    pins[key] = pin;
  }

  function ensureResources() {
    if (nucleus && visuals && directions) return;
    // Failed preparation releases the incomplete clone so the same button can retry.
    try {
      nucleus = createCometNucleus({ radius: COMET_CONFIG.radius });
      group.add(nucleus.mesh);
      visuals = createCometVisuals({ parent: group, radius: COMET_CONFIG.radius, system });
      directions = createDirectionMesh();
      group.add(directions);
    } catch (error) {
      visuals?.dispose(); nucleus?.dispose();
      directions?.geometry.dispose(); directions?.material.dispose();
      group.clear();
      nucleus = visuals = directions = null;
      throw error;
    }
  }
  function sample() {
    system.sample(time);
    group.position.copy(sunPosition);
    if (nucleus) {
      nucleus.mesh.position.copy(state.center);
      nucleus.mesh.rotation.set(.25, time * 2 * Math.PI / COMET_CONFIG.spinPeriod, .12);
    }
    return state;
  }
  function syncUI() {
    slider.value = String(time);
    slider.setAttribute('aria-valuetext', `${time.toFixed(1)} 모형초`);
    setText(pauseButton, paused ? '혜성 궤도 재생' : '혜성 궤도 일시정지');
    pauseButton.setAttribute('aria-pressed', String(paused));
    windButton.setAttribute('aria-pressed', String(showWind));
    setText(angle, `진행 ↔ 이온 ${Math.round(state.directionAngleDeg)}°`);
    for (const button of presetButtons) button.setAttribute('aria-pressed', String(button.dataset.cometPreset === preset));
    const stage = cometObservationStage(time);
    const copy = stage === 'far' ? '먼 곳에서는 핵의 활동이 약해집니다.'
      : stage === 'inbound' ? '태양에 가까워지며 코마와 두 꼬리가 나타납니다.'
        : stage === 'perihelion' ? '태양에 가장 가까운 지점에서 이온 꼬리와 진행 방향이 직각을 이룹니다.'
          : '혜성은 멀어지고 있어도 이온 꼬리는 태양 반대쪽을 향합니다.';
    setText(stageCopy, copy);
  }
  function seek(nextTime, selected = null) {
    if (!Number.isFinite(nextTime)) return;
    time = THREE.MathUtils.clamp(nextTime, 0, PERIOD);
    paused = true;
    preset = selected;
    sample(); syncUI();
    setText(announcement, `${selected ? COMET_PRESETS[selected].label : '선택한 궤도 위치'} · ${stageCopy.textContent}`);
    onResize(false);
  }
  for (const button of presetButtons) button.onclick = () => {
    const next = button.dataset.cometPreset;
    seek(cometTimeForTrueAnomaly(COMET_PRESETS[next].anomaly), next);
  };
  slider.addEventListener('input', () => seek(Number(slider.value)));
  pauseButton.onclick = () => {
    if (paused && time >= PERIOD) time = 0;
    paused = !paused;
    syncUI(); onResize(true, { fit: false });
  };
  windButton.onclick = () => { showWind = !showWind; syncUI(); onResize(true, { fit: false }); };
  exitButton.onclick = () => onExit();
  get('.comet-explanation').addEventListener('toggle', () => onResize(true));
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const motionChange = event => {
    if (!event.matches) return;
    paused = true; syncUI(); onResize(true);
  };
  motion.addEventListener('change', motionChange);

  function layout(width, height) {
    const margin = 12, narrow = width <= 720;
    const header = visibleRect('.topbar'), list = visibleRect('#selector');
    const views = visibleRect('#ship-views'), wind = visibleRect('#wind-toolbar-row');
    const bar = visibleRect('#time-toolbar'), panel = visibleRect('#panel.open');
    const left = narrow ? margin : Math.max(margin, (list?.right ?? 0) + margin);
    let right = width - margin;
    if (!narrow && views) right = Math.min(right, views.left - margin);
    if (!narrow && panel) right = Math.min(right, panel.left - margin);
    right = Math.max(left + 40, right);
    const top = Math.max(header?.bottom ?? 0, narrow ? Math.max(list?.bottom ?? 0,
      views?.bottom ?? 0, wind?.bottom ?? 0) : 0) + margin;
    ui.style.left = `${left}px`;
    ui.style.top = `${top}px`;
    ui.style.maxWidth = `${Math.max(160, right - left)}px`;
    const bottom = Math.min(height - margin, (bar?.top ?? height) - margin);
    return { left, top: Math.min(ui.getBoundingClientRect().bottom + 10, bottom - 48), right, bottom };
  }

  function envelopePoints() {
    const points = [];
    for (const axis of AXES) {
      points.push(sunPosition.clone().addScaledVector(axis, SUN_RADIUS));
      points.push(sunPosition.clone().addScaledVector(axis, -SUN_RADIUS));
    }
    const core = state.center.clone().add(sunPosition);
    const length = cometTailLength(state);
    points.push(core.clone(), core.clone().addScaledVector(state.out, length));
    const dustRadius = 3.1 * state.activity;
    for (const axis of AXES) {
      points.push(core.clone().addScaledVector(axis, dustRadius));
      points.push(core.clone().addScaledVector(axis, -dustRadius));
    }
    // Both direction arrows stay present when tails fade in the far preset.
    points.push(core.clone().addScaledVector(state.heading, 1));
    points.push(core.clone().addScaledVector(state.out, 1));
    return points;
  }

  function fit(camera, { preserve = false, width = innerWidth, height = innerHeight } = {}) {
    if (!active) return null;
    sample();
    const pose = fitCometObservationView({ camera, sample: state, sunPosition,
      points: envelopePoints(), safeRect: layout(width, height), width, height,
      preservePosition: preserve && hasFit ? camera.position : null,
      previousTarget: preserve && hasFit ? previousTarget : null });
    safeRect = pose.safeRect;
    previousTarget.copy(pose.target);
    hasFit = true;
    autoFitDelay = 1;
    return pose;
  }

  function updateDirections(camera, width, height) {
    const positions = directions.geometry.attributes.position;
    const colors = directions.geometry.attributes.color;
    let count = 0;
    const put = (point, color) => {
      positions.setXYZ(count, point.x, point.y, point.z);
      colors.setXYZ(count, color.r, color.g, color.b); count++;
    };
    const addArrow = (start, end, color, cssWidth = 5, head = true) => {
      temporary.subVectors(end, start);
      const length = temporary.length();
      if (length < 1e-8) return;
      temporary.divideScalar(length);
      viewPoint.copy(end).add(sunPosition).applyMatrix4(camera.matrixWorldInverse);
      const worldWidth = cssWidth * Math.max(camera.near, -viewPoint.z) *
        2 / (Math.max(1, height) * camera.projectionMatrix.elements[5]);
      across.subVectors(camera.position, sunPosition).sub(end).cross(temporary);
      if (across.lengthSq() < 1e-10) across.copy(state.normal).cross(temporary);
      if (across.lengthSq() < 1e-10) across.setFromMatrixColumn(camera.matrixWorld, 0);
      across.normalize();
      const neck = end.clone().addScaledVector(temporary, -Math.min(.18 * length, worldWidth * 2));
      const shaft = worldWidth * .11;
      put(vertex.copy(start).addScaledVector(across, shaft), color);
      put(vertex.copy(start).addScaledVector(across, -shaft), color);
      put(vertex.copy(neck).addScaledVector(across, shaft), color);
      put(vertex.copy(start).addScaledVector(across, -shaft), color);
      put(vertex.copy(neck).addScaledVector(across, -shaft), color);
      put(vertex.copy(neck).addScaledVector(across, shaft), color);
      if (head) {
        put(vertex.copy(neck).addScaledVector(across, worldWidth * .5), color);
        put(end, color);
        put(vertex.copy(neck).addScaledVector(across, -worldWidth * .5), color);
      }
    };
    addArrow(state.out.clone().multiplyScalar(SUN_RADIUS), state.center, MUTED, 1.5, false);
    const cueLength = THREE.MathUtils.clamp(state.distance * .17, .65, 1.45);
    headingEnd.copy(state.center).addScaledVector(state.heading, cueLength);
    ionEnd.copy(state.center).addScaledVector(state.out, cueLength);
    addArrow(state.center, headingEnd, WHITE, 7);
    addArrow(state.center, ionEnd, BLUE, 7);
    if (showWind) {
      for (let index = 0; index < 3; index++) {
        const s = .24 + index * .2;
        const start = state.center.clone().multiplyScalar(s);
        addArrow(start, start.clone().addScaledVector(state.out, Math.min(.55, state.distance * .09)), GOLD, 5);
      }
    }
    // A tiny screen-sized diamond identifies the nucleus in the contextual view.
    viewPoint.copy(state.center).add(sunPosition).applyMatrix4(camera.matrixWorldInverse);
    const marker = Math.max(camera.near, -viewPoint.z) * 4 /
      (Math.max(1, height) * camera.projectionMatrix.elements[5]);
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(marker);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar(marker);
    put(vertex.copy(state.center).add(right), WHITE); put(vertex.copy(state.center).sub(right), WHITE);
    put(vertex.copy(state.center).add(up), WHITE);
    put(vertex.copy(state.center).add(right), WHITE); put(vertex.copy(state.center).sub(up), WHITE);
    put(vertex.copy(state.center).sub(right), WHITE);
    directions.geometry.setDrawRange(0, count);
    positions.needsUpdate = colors.needsUpdate = true;
  }

  function placePin(element, point, camera, width, height, offsetY = 0) {
    screenPoint.copy(point).project(camera);
    const x = (screenPoint.x + 1) * width / 2;
    const projectedY = (1 - screenPoint.y) * height / 2;
    const labelWidth = element.textContent.length * 11 + 12;
    element.hidden = true;
    if (screenPoint.z < -1 || screenPoint.z > 1 || !safeRect ||
        x - labelWidth / 2 < safeRect.left || x + labelWidth / 2 > safeRect.right) return;
    for (const shift of [0, -16, 16, -32, 32]) {
      const y = projectedY + offsetY + shift;
      if (y < safeRect.top + 8 || y > safeRect.bottom - 18) continue;
      const overlaps = placedPins.some(pin => Math.abs(pin.x - x) < (pin.width + labelWidth) / 2 + 4
        && Math.abs(pin.y - y) < 18);
      if (overlaps) continue;
      element.hidden = false;
      element.style.left = `${Math.round(x)}px`;
      element.style.top = `${Math.round(y)}px`;
      placedPins.push({ x, y, width: labelWidth });
      return;
    }
  }
  function update(camera, settings = {}) {
    if (!active || disposed) return;
    const { dt = 0, mobile = false, width = innerWidth, height = innerHeight, pixelRatio = devicePixelRatio } = settings;
    if (!paused && Number.isFinite(dt)) {
      time = Math.min(PERIOD, time + THREE.MathUtils.clamp(dt, 0, .05));
      if (time >= PERIOD) paused = true;
      preset = null;
    }
    sample(); syncUI();
    visuals.update(camera, { sample: state, time, active: true, mobile,
      reduceMotion: motion.matches, quality: settings.quality, paused, width, height, pixelRatio });
    updateDirections(camera, width, height);
    worldCenter.copy(state.center).add(sunPosition);
    placedPins.length = 0;
    placePin(pins.sun, sunPosition, camera, width, height, 22);
    placePin(pins.comet, worldCenter, camera, width, height, 13);
    placePin(pins.heading, headingEnd.clone().add(sunPosition), camera, width, height, -15);
    placePin(pins.ion, ionEnd.clone().add(sunPosition), camera, width, height, 13);
    if (state.activity > .03) {
      if (time !== dustLabelTime) {
        dustLabelModel.samplePoint(time, COMET_DUST_CONFIG.maxAge * .65, .8, dustLabel, { seed: 2 });
        dustLabel.add(sunPosition);
        dustLabelTime = time;
      }
      placePin(pins.dust, dustLabel, camera, width, height, 16);
    } else pins.dust.hidden = true;
    autoFitDelay = Math.max(0, autoFitDelay - dt);
    boundsCheckDelay -= dt;
    if (!paused && safeRect && autoFitDelay === 0 && boundsCheckDelay <= 0) {
      boundsCheckDelay = .25;
      screenPoint.copy(worldCenter).project(camera);
      const x = (screenPoint.x + 1) * width / 2, y = (1 - screenPoint.y) * height / 2;
      if (x < safeRect.left + 24 || x > safeRect.right - 24 ||
          y < safeRect.top + 24 || y > safeRect.bottom - 24) onResize(true);
    }
  }

  function enter({ time: nextTime = cometTimeForTrueAnomaly(COMET_PRESETS.outbound.anomaly) } = {}) {
    if (disposed) throw new Error('Comet observation has been disposed');
    ensureResources();
    active = true; paused = true; showWind = false;
    time = THREE.MathUtils.clamp(Number.isFinite(nextTime) ? nextTime : 0, 0, PERIOD);
    preset = Math.abs(time - cometTimeForTrueAnomaly(COMET_PRESETS.outbound.anomaly)) < 1e-6 ? 'outbound' : null;
    group.visible = true; ui.hidden = false;
    sample(); syncUI();
  }
  function exit() {
    active = false; group.visible = false; ui.hidden = true;
    for (const pin of Object.values(pins)) pin.hidden = true;
    safeRect = null; hasFit = false;
  }
  function dispose() {
    if (disposed) return;
    exit(); disposed = true;
    visuals?.dispose(); nucleus?.dispose();
    directions?.geometry.dispose(); directions?.material.dispose();
    group.removeFromParent(); ui.remove(); pinLayer.remove();
    motion.removeEventListener('change', motionChange);
  }
  return {
    group, enter, exit, update, fit, seek, dispose,
    focus: () => exitButton.focus({ preventScroll: true }),
    get active() { return active; },
    get needsAnimation() { return active && !paused; },
    getState: () => ({ active, mode: active ? 'tails' : 'off', time, localOrbitTime: time, paused, preset,
      directionAngleDeg: state.directionAngleDeg, activity: state.activity, center: state.center.toArray(),
      safeRect, showWind, visuals: active ? visuals?.getState() : null }),
  };
}
