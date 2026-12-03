import { MathUtils, Matrix4, Vector3 } from 'three';
import { applyNeptuneViewOffset } from './neptune-camera.js';
import { createEnceladusPlume, enceladusPlumeFocus } from './enceladus-plume.js';
import { createEnceladusERing, enceladusERingBounds, ENCELADUS_E_RING_RETURN_SECONDS } from './enceladus-e-ring.js';
import { createEnceladusInterior } from './enceladus-interior.js';
import './enceladus-observation.css';

export const ENCELADUS_PRESETS = Object.freeze({
  'enceladus-plume': 'plume',
  'enceladus-e-ring': 'e-ring',
  'enceladus-interior': 'interior',
});

const COPY = {
  plume: ['남극 분출 관측', '호랑이 줄무늬 균열에서 수증기와 얼음 알갱이가 솟습니다.'],
  'e-ring': ['토성 E 고리', '얼음 입자 일부가 주 고리 바깥의 옅은 E 고리에 보태집니다. 경로의 거리와 시간은 학습용으로 조정했습니다.'],
  interior: ['엔셀라두스 내부 바다', '카시니 자료를 바탕으로 한 학습용 모형입니다. 층 두께와 색을 조정했습니다.'],
};

const UP = new Vector3(0, 1, 0);
const extrema = radius => [
  new Vector3(radius, 0, 0), new Vector3(-radius, 0, 0),
  new Vector3(0, radius, 0), new Vector3(0, -radius, 0),
  new Vector3(0, 0, radius), new Vector3(0, 0, -radius),
];
function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

export function createEnceladusObservation({ body, frame, radius, orbitRadius, hostRadius,
  reduceMotion, onMode, onExit, onResize }) {
  const ui = document.createElement('section');
  ui.id = 'enceladus-observation';
  ui.hidden = true;
  ui.setAttribute('aria-labelledby', 'enceladus-observation-title');
  ui.innerHTML = `
    <div class="enceladus-copy">
      <strong id="enceladus-observation-title" role="status"></strong>
      <p class="enceladus-summary"></p>
      <ul class="enceladus-layers" hidden aria-label="내부 구조">
        <li>얼음 지각</li><li>지하 바다</li><li>암석 핵</li>
      </ul>
      <p class="enceladus-demo-caption" hidden></p>
    </div>
    <div class="enceladus-actions" role="group" aria-label="엔셀라두스 관측 조작">
      <button type="button" id="enceladus-pause" aria-pressed="false">분출 일시정지</button>
      <button type="button" id="enceladus-demo" aria-pressed="false" hidden>경로 재생</button>
      <button type="button" id="enceladus-show-plume" hidden>남극 분출</button>
      <button type="button" id="enceladus-show-e-ring" aria-label="E 고리 보기">E 고리</button>
      <button type="button" id="enceladus-show-interior" aria-label="내부 바다 보기">내부 바다</button>
      <button type="button" id="enceladus-exit">관측 종료</button>
    </div>
    <div class="enceladus-pin" id="enceladus-moon-pin" hidden>엔셀라두스</div>
    <div class="enceladus-pin" id="enceladus-south-pin" hidden>남극 균열</div>`;
  document.getElementById('ui').append(ui);
  const get = selector => ui.querySelector(selector);
  const title = get('#enceladus-observation-title');
  const summary = get('.enceladus-summary');
  const actions = get('.enceladus-actions');
  const pauseButton = get('#enceladus-pause');
  const demoButton = get('#enceladus-demo');
  const demoCaption = get('.enceladus-demo-caption');
  const layerLegend = get('.enceladus-layers');
  const exitButton = get('#enceladus-exit');
  const plumeButton = get('#enceladus-show-plume');
  const ringButton = get('#enceladus-show-e-ring');
  const interiorButton = get('#enceladus-show-interior');
  const moonPin = get('#enceladus-moon-pin');
  const southPin = get('#enceladus-south-pin');

  let mode = 'off';
  let paused = reduceMotion;
  let localTime = 0;
  let demoTime = 0;
  let demoPaused = false;
  let orbitDemoRate = 0;
  let pausedOrbitTime = 0;
  let safeRect = null;
  let plume, eRing, interior;
  const south = enceladusPlumeFocus();
  const sunDirection = new Vector3(), worldPosition = new Vector3();
  const moonCenter = new Vector3(), pin = new Vector3(), arrival = new Vector3();
  const launcher = new Vector3();
  const shellBounds = extrema(radius);
  const plumeBounds = [...shellBounds];
  const aroundSouth = new Vector3().crossVectors(south, new Vector3(1, 0, 0)).normalize();
  const acrossSouth = new Vector3().crossVectors(aroundSouth, south);
  for (const axis of [aroundSouth, acrossSouth]) {
    for (const sign of [-1, 1]) plumeBounds.push(south.clone().multiplyScalar(2.9 * radius)
      .addScaledVector(axis, sign * .8 * radius));
  }
  const ringBounds = extrema(hostRadius);
  const ringRim = enceladusERingBounds(orbitRadius).outerRadius;
  for (let index = 0; index < 48; index++) {
    const angle = index * 2 * Math.PI / 48;
    ringBounds.push(new Vector3(Math.cos(angle) * ringRim, 0, Math.sin(angle) * ringRim));
  }

  function syncDemoUI() {
    const state = mode === 'e-ring' ? eRing?.getState() : null;
    const live = state?.demoActive;
    const moved = Math.abs((demoInputs?.orbitTime ?? 0) - pausedOrbitTime) > 1e-6;
    const text = live ? (demoPaused ? (moved ? '경로 다시 시작' : '경로 이어 보기') : '경로 일시정지') : '경로 재생';
    setText(demoButton, text);
    demoButton.setAttribute('aria-pressed', String(Boolean(live && !demoPaused)));
    const changed = demoCaption.hidden === Boolean(live);
    demoCaption.hidden = !live;
    if (live) setText(demoCaption, state.elapsed < 2 ? '남극에서 얼음 입자가 솟아나옵니다.'
      : '금빛은 위성으로 돌아가고 청백색은 E 고리로 퍼지는 경로입니다.');
    if (changed) onResize();
  }

  function setMode(next) {
    if (next === mode) return;
    // Prepare the target before replacing the visible mode.
    if (next === 'plume') plume ??= createEnceladusPlume({ body, radius });
    if (next === 'e-ring') eRing ??= createEnceladusERing({ frame, body, orbitRadius, radius });
    if (next === 'interior') interior ??= createEnceladusInterior({ body, radius });
    if (mode === 'e-ring') eRing.stopDemo();
    if (plume) plume.group.visible = false;
    if (eRing) eRing.group.visible = false;
    if (interior) interior.update({ active: false });
    mode = next;
    ui.hidden = mode === 'off';
    ui.dataset.mode = next;
    moonPin.hidden = southPin.hidden = true;
    if (ui.hidden) { safeRect = null; return; }
    setText(title, COPY[mode][0]);
    setText(summary, COPY[mode][1]);
    pauseButton.hidden = mode !== 'plume';
    plumeButton.hidden = mode === 'plume';
    ringButton.hidden = mode === 'e-ring';
    demoButton.hidden = mode !== 'e-ring';
    interiorButton.hidden = mode === 'interior';
    layerLegend.hidden = mode !== 'interior';
    demoCaption.hidden = true;
    setText(demoButton, '경로 재생');
    demoButton.setAttribute('aria-pressed', 'false');
    syncPause();
  }

  function syncPause() {
    setText(pauseButton, paused ? '분출 재생' : '분출 일시정지');
    pauseButton.setAttribute('aria-pressed', String(paused));
  }
  pauseButton.onclick = () => {
    paused = !paused;
    syncPause();
    onResize(false);
  };
  exitButton.onclick = onExit;
  plumeButton.onclick = () => onMode('plume');
  ringButton.onclick = () => onMode('e-ring');
  interiorButton.onclick = () => onMode('interior');
  let demoInputs;
  function startDemo() {
    orbitDemoRate = demoInputs.orbitRate;
    const moonAngleAdvance = demoInputs.moonAngularSpeed * orbitDemoRate * ENCELADUS_E_RING_RETURN_SECONDS;
    body.getWorldPosition(moonCenter);
    frame.worldToLocal(moonCenter);
    arrival.copy(moonCenter).applyAxisAngle(UP, moonAngleAdvance);
    launcher.copy(south).multiplyScalar(radius * 1.006);
    frame.worldToLocal(body.localToWorld(launcher));
    demoTime = 0;
    demoPaused = false;
    eRing.startDemo({ localTime: demoTime, moonPosition: moonCenter, moonEndPosition: arrival,
      ventPosition: launcher, moonAngleAdvance });
  }
  demoButton.onclick = () => {
    if (!demoInputs) return;
    if (!eRing.getState().demoActive) startDemo();
    else if (!demoPaused) {
      demoPaused = true;
      pausedOrbitTime = demoInputs.orbitTime;
    } else if (Math.abs(demoInputs.orbitTime - pausedOrbitTime) > 1e-6) {
      startDemo();
    } else demoPaused = false;
    syncDemoUI();
    onResize(false);
  };

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  motion.addEventListener('change', event => {
    if (!event.matches) return;
    paused = true;
    demoPaused = true;
    pausedOrbitTime = demoInputs?.orbitTime ?? 0;
    syncPause();
    syncDemoUI();
    onResize(false);
  });

  function layout() {
    const margin = 12;
    const header = document.querySelector('.topbar').getBoundingClientRect();
    const selector = document.getElementById('selector');
    const menu = document.getElementById('ship-views');
    const bar = document.getElementById('time-toolbar');
    const panel = document.getElementById('panel');
    const listRect = selector.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const scanRow = document.getElementById('wind-toolbar-row');
    const narrow = innerWidth <= 720;
    const left = !narrow && listRect.width ? listRect.right + margin : margin;
    let right = innerWidth - margin;
    if (!narrow && menuRect.width > 0) right = Math.min(right, menuRect.left - margin);
    if (!narrow && !panel.hidden && panel.classList.contains('open')) {
      right = Math.min(right, panel.getBoundingClientRect().left - margin);
    }
    const compactTop = narrow ? Math.max(listRect.bottom, menu.hidden ? 0 : menuRect.bottom,
      scanRow?.hidden ? 0 : scanRow?.getBoundingClientRect().bottom ?? 0) : 0;
    const top = Math.max(header.bottom, compactTop) + margin;
    ui.style.left = `${left}px`;
    ui.style.top = `${top}px`;
    ui.style.maxWidth = `${Math.max(160, right - left)}px`;
    const actionBottom = actions.getBoundingClientRect().bottom;
    const barRect = bar.getBoundingClientRect();
    const bottom = barRect.height ? Math.min(innerHeight - margin, barRect.top - margin) : innerHeight - margin;
    return { left, right: Math.max(left + 40, right),
      top: Math.min(actionBottom + 8, bottom - 40), bottom };
  }

  function fit({ camera, sunPosition, preserveOffset }) {
    const anchor = mode === 'e-ring' ? frame : body;
    const localTarget = mode === 'plume' ? south.clone().multiplyScalar(.62 * radius) : new Vector3();
    const target = anchor.localToWorld(localTarget.clone());
    const localDirection = mode === 'e-ring' ? new Vector3(.29, .48, 1)
      : mode === 'interior' ? new Vector3(.42, -.14, 1) : south.clone();
    if (mode === 'plume' && !preserveOffset) {
      sunDirection.copy(sunPosition);
      body.worldToLocal(sunDirection);
      sunDirection.addScaledVector(south, -sunDirection.dot(south));
      if (sunDirection.lengthSq() < 1e-9) sunDirection.copy(aroundSouth);
      sunDirection.normalize();
      localDirection.multiplyScalar(.72).addScaledVector(sunDirection, .43);
      localDirection.addScaledVector(new Vector3().crossVectors(south, sunDirection), .56);
    }
    if (preserveOffset?.lengthSq() > 1e-12) localDirection.copy(preserveOffset);
    localDirection.normalize();
    const worldDirection = anchor.localToWorld(localTarget.clone().add(localDirection)).sub(target).normalize();
    const axes = new Matrix4().lookAt(worldDirection, new Vector3(), camera.up);
    const right = new Vector3().setFromMatrixColumn(axes, 0);
    const up = new Vector3().setFromMatrixColumn(axes, 1);
    safeRect = applyNeptuneViewOffset(camera, layout(), innerWidth, innerHeight);
    const tangent = Math.tan(MathUtils.degToRad(camera.getEffectiveFOV() / 2));
    const tanX = .86 * tangent * camera.aspect * (safeRect.right - safeRect.left) / innerWidth;
    const tanY = .86 * tangent * (safeRect.bottom - safeRect.top) / innerHeight;
    const bounds = mode === 'e-ring' ? ringBounds : mode === 'plume' ? plumeBounds : shellBounds;
    const minDistance = (mode === 'e-ring' ? hostRadius : radius) + localTarget.length() + 2 * camera.near;
    let distance = minDistance;
    for (const bound of bounds) {
      const p = anchor.localToWorld(bound.clone()).sub(target);
      const margin = Math.max(Math.abs(p.dot(right)) / tanX, Math.abs(p.dot(up)) / tanY, camera.near * 2);
      distance = Math.max(distance, p.dot(worldDirection) + margin);
    }
    if (preserveOffset) distance = Math.max(distance, preserveOffset.length());
    return { anchor, localTarget, target, minDistance,
      position: target.clone().addScaledVector(worldDirection, distance) };
  }

  function updatePin(element, worldPoint, camera, lift) {
    if (!safeRect || worldPoint.distanceToSquared(camera.position) < 1e-9) { element.hidden = true; return; }
    pin.copy(worldPoint).project(camera);
    const x = (pin.x + 1) * innerWidth / 2, y = (1 - pin.y) * innerHeight / 2 + lift;
    const visible = pin.z > -1 && pin.z < 1 && x >= safeRect.left && x <= safeRect.right
      && y > safeRect.top && y < safeRect.bottom;
    element.hidden = !visible;
    if (!visible) return;
    element.style.left = `${Math.round(x)}px`;
    element.style.top = `${Math.round(y)}px`;
  }

  function update(camera, settings) {
    if (mode === 'off') return;
    demoInputs = settings;
    const { dt, orbitRate } = settings;
    if (mode === 'plume') {
      if (!paused) localTime += dt;
      plume.update(camera, { ...settings, active: true, time: localTime, paused, reduceMotion: motion.matches });
    }
    if (mode === 'e-ring') {
      const state = eRing.getState();
      if (state.demoActive && orbitDemoRate !== orbitRate) eRing.stopDemo();
      if (state.demoActive && !demoPaused) demoTime += dt;
      eRing.update(camera, { ...settings, active: true, time: demoTime, playing: !demoPaused });
      syncDemoUI();
      body.getWorldPosition(worldPosition);
      updatePin(moonPin, worldPosition, camera, 13);
    }
    if (mode === 'interior') {
      interior.update({ active: true });
      updatePin(southPin, interior.group.localToWorld(worldPosition.copy(interior.anchors.south)), camera, 13);
    }
  }

  function reset() {
    setMode('off');
    plume?.dispose(); eRing?.dispose(); interior?.dispose();
    plume = eRing = interior = null;
  }
  return {
    get mode() { return mode; },
    get active() { return mode !== 'off'; },
    get needsAnimation() {
      return mode === 'plume' && !paused && plume.needsAnimation
        || mode === 'e-ring' && !demoPaused && eRing.needsAnimation;
    },
    getState: () => ({ mode, paused, localTime, safeRect,
      plume: mode === 'plume' ? plume?.getState() : null,
      eRing: mode === 'e-ring' ? eRing?.getState() : null,
      interior: mode === 'interior' ? interior?.getState() : null }),
    setMode, fit, update, reset,
    focus: () => exitButton.focus({ preventScroll: true }),
  };
}
