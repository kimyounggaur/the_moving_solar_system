import { Vector3 } from 'three';
import { landingCardForFlight } from './landing/landing-access.js';
import './flight-hud.css';

export const PROBE_LABELS = Object.freeze(Object.fromEntries([
  ...['mercury','earth','mars','phobos','deimos','io','europa','ganymede','callisto','titan','enceladus','pluto','charon'].map(id => [id, '탐사선']),
  ...['jupiter','saturn','uranus','neptune'].map(id => [id, '탐사정']),
  ['venus', '샛별호'],
]));

const DISTANCE_INTERVAL_MS = 125;
const HALF_TURN_DEADBAND = Math.sin(Math.PI / 90);

function writeText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

export function createFlightHUD({ onObserve, onLand, onProbe, onMission }) {
  const ui = document.getElementById('ui');
  const course = document.createElement('section');
  course.id = 'flight-course';
  course.hidden = true;
  course.setAttribute('aria-label', '비행 목표와 표면까지의 모형 거리');
  course.innerHTML = `
    <div class="flight-course-readout">
      <span class="flight-course-sight" aria-hidden="true"></span>
      <strong class="flight-name"></strong>
      <span id="flight-distance" title="기체에서 천체 표면까지의 모형 거리"></span>
      <span id="phobos-relative-speed" hidden></span>
      <span id="phobos-navigation-hint" hidden></span>
      <span id="deimos-relative-speed" hidden></span>
      <span id="deimos-navigation-hint" hidden></span>
    </div>
    <button type="button" id="flight-observe" hidden>천체 따라가기</button>
    <button type="button" id="flight-land" aria-haspopup="dialog" hidden>착륙하기</button>
    <button type="button" id="flight-probe" aria-haspopup="dialog" hidden>탐사선 내려보내기</button>
    <button type="button" id="flight-mission" aria-haspopup="dialog" hidden>혜성 곁 임무</button>`;
  ui.appendChild(course);
  const name = course.querySelector('.flight-name');
  const distance = course.querySelector('#flight-distance');
  const observe = course.querySelector('#flight-observe');
  const land = course.querySelector('#flight-land');
  const probe = course.querySelector('#flight-probe');
  if (onProbe) probe.addEventListener('click', onProbe);
  const mission = course.querySelector('#flight-mission');
  if (onMission) mission.addEventListener('click', onMission);
  if (onLand) land.addEventListener('click', onLand);
  const phobosSpeed = course.querySelector('#phobos-relative-speed');
  const phobosHint = course.querySelector('#phobos-navigation-hint');
  const deimosSpeed = course.querySelector('#deimos-relative-speed');
  const deimosHint = course.querySelector('#deimos-navigation-hint');
  observe.addEventListener('click', onObserve);

  // This lane reserves space for the existing menus and both flight controls.
  const lane = document.createElement('div');
  lane.className = 'flight-marker-lane';
  lane.setAttribute('aria-hidden', 'true');
  lane.innerHTML = `<div id="flight-marker" hidden>
    <span class="flight-bracket"></span>
    <span class="flight-pointer"></span>
    <span class="flight-label"></span>
  </div><div id="flight-waypoint-marker" hidden>
    <span class="flight-bracket"></span>
    <span class="flight-pointer"></span>
    <span class="flight-label"></span>
  </div>`;
  ui.appendChild(lane);
  const marker = lane.firstElementChild;
  const label = marker.querySelector('.flight-label');
  const pointer = marker.querySelector('.flight-pointer');
  const waypointMarker = lane.querySelector('#flight-waypoint-marker');
  const waypointLabel = waypointMarker.querySelector('.flight-label');
  const waypointPointer = waypointMarker.querySelector('.flight-pointer');
  const message = document.createElement('div');
  message.className = 'flight-announcement';
  message.setAttribute('role', 'status');
  message.setAttribute('aria-live', 'polite');
  message.setAttribute('aria-atomic', 'true');
  ui.appendChild(message);

  const cameraPoint = new Vector3();
  const projected = new Vector3();
  let bounds = lane.getBoundingClientRect();
  const resize = new ResizeObserver(() => { bounds = lane.getBoundingClientRect(); });
  resize.observe(lane);
  let nextDistanceUpdate = 0;
  let lastTarget = null;
  let lastAnchor = null;
  let arrived = false;
  let turn = 1;
  let waypointTurn = 1;

  function trackMarker(camera, target, marker, label, pointer, turnDirection) {
    cameraPoint.copy(target.center).applyMatrix4(camera.matrixWorldInverse);
    const halfW = window.innerWidth * 0.5;
    const halfH = window.innerHeight * 0.5;
    const behind = cameraPoint.z >= 0;
    const gap = 10;
    const left = bounds.left + gap;
    const right = bounds.right - gap;
    const top = bounds.top + gap;
    const bottom = bounds.bottom - gap;
    let x, y;

    if (!behind && cameraPoint.z < -1e-9) {
      projected.copy(cameraPoint).applyMatrix4(camera.projectionMatrix);
      x = (1 + projected.x) * halfW;
      y = (1 - projected.y) * halfH;
    }
    const onScreen = !behind && x >= left && x <= right && y >= top && y <= bottom;
    if (onScreen) {
      if (marker.dataset.location !== 'inside') marker.dataset.location = 'inside';
      writeText(label, target.name);
    } else {
      let dx = cameraPoint.x * camera.projectionMatrix.elements[0] * halfW;
      let dy = -cameraPoint.y * camera.projectionMatrix.elements[5] * halfH;
      if (behind) {
        const length = Math.max(cameraPoint.length(), 1e-9);
        if (Math.abs(cameraPoint.x) > length * HALF_TURN_DEADBAND) turnDirection = Math.sign(cameraPoint.x);
        // A point directly aft projects to the middle. Guide the pilot around
        // the last chosen side until the target leaves that small deadband.
        dx = turnDirection * Math.max(Math.abs(dx), length * camera.projectionMatrix.elements[0] * halfW * 0.35);
      } else if (!dx && !dy) {
        dx = turnDirection;
      }
      // An opened panel can put the optical center outside the usable lane.
      const ox = Math.min(right, Math.max(left, halfW));
      const oy = Math.min(bottom, Math.max(top, halfH));
      const tx = dx === 0 ? Infinity : ((dx < 0 ? left : right) - ox) / dx;
      const ty = dy === 0 ? Infinity : ((dy < 0 ? top : bottom) - oy) / dy;
      const scale = Math.max(0, Math.min(tx, ty));
      x = ox + dx * scale;
      y = oy + dy * scale;
      const location = behind ? 'behind' : 'edge';
      if (marker.dataset.location !== location) marker.dataset.location = location;
      pointer.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)';
      const suffix = behind ? (turnDirection < 0 ? ' · 뒤쪽 ↶' : ' · 뒤쪽 ↷') : '';
      writeText(label, target.name + suffix);
    }
    marker.classList.toggle('flight-label-left', x > (left + right) * 0.5);
    marker.style.transform = 'translate3d(' + (x - bounds.left).toFixed(1) + 'px, ' + (y - bounds.top).toFixed(1) + 'px, 0)';
    return turnDirection;
  }

  function update({ camera, position, target, canObserve, anchorId, waypoint, direction, mode, force = false, now = performance.now(), phobosApproach, phobosOccluded, deimosApproach, deimosOccluded, deimosInside, landingBlocked = false, opticalOpen = false, explorationEnabled = true }) {
    const show = mode >= 1 && mode <= 3 && camera && position && target?.center &&
      Number.isFinite(target.radius) && Number.isFinite(position.distanceToSquared(target.center));
    if (!show) {
      land.hidden = probe.hidden = mission.hidden = true;
      if (!course.hidden) course.hidden = true;
      if (!marker.hidden) marker.hidden = true;
      waypointMarker.hidden = !(direction && mode >= 1 && mode <= 3 && camera);
      if (!waypointMarker.hidden) waypointTurn = trackMarker(camera, { center: direction, name: '아로코스 방향' },
        waypointMarker, waypointLabel, waypointPointer, waypointTurn);
      lastTarget = null;
      lastAnchor = null;
      arrived = false;
      return;
    }
    if (course.hidden) {
      course.hidden = false;
      bounds = lane.getBoundingClientRect();
    }
    if (marker.hidden) marker.hidden = false;
    const changed = lastTarget !== target.id;
    const phobos = target.id === 'phobos';
    const deimos = target.id === 'deimos';
    const marsMoon = phobos || deimos;
    const approach = phobos ? phobosApproach : deimosApproach;
    course.classList.toggle('phobos-course', phobos);
    course.classList.toggle('deimos-course', deimos);
    phobosSpeed.hidden = phobosHint.hidden = !phobos;
    deimosSpeed.hidden = deimosHint.hidden = !deimos;
    course.setAttribute('aria-label', marsMoon ? target.name + ' 안전 경계까지의 거리와 상대속도' : '비행 목표와 표면까지의 모형 거리');
    distance.title = marsMoon ? '안전 경계까지의 거리 · 모형 단위' : '기체에서 천체 표면까지의 모형 거리';
    const observing = anchorId === target.id;
    const landingCard = onLand && landingCardForFlight({targetId: target.id, anchorId, mode, blocked: landingBlocked, opticalOpen, explorationEnabled});
    land.hidden = !landingCard;
    if (landingCard) {
      writeText(land, landingCard.button);
      land.setAttribute('aria-label', target.name + ' · ' + landingCard.button);
    }
    const probeName = Object.hasOwn(PROBE_LABELS, target.id) ? PROBE_LABELS[target.id] : null;
    const canProbe = !!onProbe && !!probeName && !landingBlocked && !opticalOpen && (observing || canObserve) && !(target.id === 'venus' && landingCard);
    probe.hidden = !canProbe;
    if (canProbe) {
      const label = target.id === 'venus' ? '샛별호 내려보내기' : probeName + ' 착륙 계획';
      writeText(probe, label);
      probe.setAttribute('aria-label', target.name + ' ' + label);
    }
    mission.hidden = !(observing && target.id === 'comet' && onMission && !landingBlocked);
    const arrivalMessage = target.name + (canProbe ? ' 도착. 따라가거나 착륙 계획을 열 수 있습니다.' : ' 도착. 이 천체를 따라갈 수 있습니다.');
    const displayingAction = observing || canObserve;
    if (observe.hidden !== !displayingAction) observe.hidden = !displayingAction;
    if (changed || anchorId !== lastAnchor) {
      writeText(observe, observing ? '따라가기 해제' : '천체 따라가기');
      observe.setAttribute('aria-label', target.name + (observing ? ' 따라가기 해제' : ' 따라가기'));
    }
    if (changed) {
      writeText(name, marsMoon ? target.name : target.name + '까지');
      writeText(message, canObserve ? arrivalMessage : target.name + ' 목표 선택');
    } else if (lastAnchor && !observing) {
      writeText(message, target.name + ' 따라가기 해제');
    } else if (canObserve && !arrived && !observing) {
      writeText(message, arrivalMessage);
    }
    if (force || changed || now >= nextDistanceUpdate) {
      const remaining = Math.max(0, marsMoon ? (approach?.clearance ?? 0) : position.distanceTo(target.center) - target.radius);
      writeText(distance, (marsMoon ? '안전 경계까지 ' : '') + remaining.toFixed(remaining < 0.1 ? 3 : 2) + ' U');
      if (marsMoon) writeText(phobos ? phobosSpeed : deimosSpeed, '상대속도 ' + (approach?.relativeSpeed?.toFixed(3) ?? '—') + ' U/s');
      nextDistanceUpdate = now + DISTANCE_INTERVAL_MS;
    }
    turn = trackMarker(camera, target, marker, label, pointer, turn);
    marker.classList.toggle('deimos-occluded', deimos && deimosOccluded);
    if (marsMoon) {
      const occluded = phobos ? phobosOccluded : deimosOccluded;
      const hint = occluded ? '화성 뒤편 · 가장자리를 돌아 접근' :
        approach?.warning === 'collision' ? '안전 경계 밖으로 이동하세요' :
        approach?.warning === 'brake' || approach?.warning === 'lateral' ||
        deimos && (approach?.clearance ?? Infinity) < .20 && approach.relativeSpeed > .06 ? '감속하세요' :
        deimos && deimosInside && (approach?.clearance ?? Infinity) < .40 ? '화성에서 먼 바깥쪽으로 돌아 접근' :
        (approach?.clearance ?? Infinity) < .20 ? '정밀 조종으로 접근하세요' : '';
      const hintNode = phobos ? phobosHint : deimosHint;
      writeText(hintNode, hint);
      hintNode.hidden = !hint;
      if (occluded) writeText(label, target.name + ' · 화성 뒤편');
      else if (deimos && marker.dataset.location === 'edge') writeText(label, target.name + ' · 화면 바깥');
    }
    waypointMarker.hidden = !waypoint && !direction;
    if (waypoint || direction) {
      waypointTurn = trackMarker(camera, { center: waypoint ?? direction, name: waypoint ? '경유 방향' : '아로코스 방향' },
        waypointMarker, waypointLabel, waypointPointer, waypointTurn);
    }
    arrived = canObserve;
    lastAnchor = anchorId;
    lastTarget = target.id;
  }

  function dispose() {
    resize.disconnect();
    observe.removeEventListener('click', onObserve);
    if (onProbe) probe.removeEventListener('click', onProbe);
    if (onLand) land.removeEventListener('click', onLand);
    if (onMission) mission.removeEventListener('click', onMission);
    course.remove();
    lane.remove();
    message.remove();
  }

  return { update, dispose };
}
