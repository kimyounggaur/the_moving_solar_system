import { Vector3 } from 'three';
import { arrokothPoint, auToU, uToAU, KUIPER_INNER_U, KUIPER_OUTER_U, validArrokothEvidence } from './kuiper-data.js';

const guideRadius = auToU(32);
const guideStep = Math.PI / 9;
const boundaryMargin = auToU(30.1) - KUIPER_INNER_U;
const departureDistance = .5;
const departureAdvance = .15;
const sunOrigin = new Vector3();
const targetCenter = new Vector3(...arrokothPoint);
let sessionSequence = 0;

/** Closest three-dimensional distance from the Sun to a finite line segment. */
export function segmentSunDistance(start, end, sun = sunOrigin) {
  const segment = new Vector3().subVectors(end, start);
  const offset = new Vector3().subVectors(start, sun);
  const denominator = segment.lengthSq();
  const t = denominator > 1e-14 ? Math.max(0, Math.min(1, -offset.dot(segment) / denominator)) : 0;
  return offset.addScaledVector(segment, t).length();
}

/** One advisory waypoint. This never moves the ship or changes the real target. */
export function calculateWaypoint(position, target = targetCenter, sun = sunOrigin) {
  if (segmentSunDistance(position, target, sun) >= KUIPER_INNER_U - 1e-10) return null;
  const offset = new Vector3().subVectors(position, sun);
  const destination = new Vector3().subVectors(target, sun);
  const horizontalRadius = Math.hypot(offset.x, offset.z);
  const angle = horizontalRadius > 1e-9 ? Math.atan2(offset.z, offset.x) : Math.atan2(destination.z, destination.x);
  // First gain sufficient radial room. Retaining altitude makes this first
  // leg radial outward even for a high-inclination ship.
  if (horizontalRadius < guideRadius - .01) {
    return new Vector3(Math.cos(angle) * guideRadius, offset.y, Math.sin(angle) * guideRadius).add(sun);
  }
  const delta = Math.atan2(destination.z, destination.x) - angle;
  const wrapped = Math.atan2(Math.sin(delta), Math.cos(delta));
  // Both sides are almost equally short at opposition. Prefer one of them
  // inside a narrow deadband so tiny motion doesn't flip the advice.
  const shortest = Math.PI - Math.abs(wrapped) < .005 ? Math.PI : wrapped;
  const step = Math.sign(shortest) * Math.min(Math.abs(shortest), guideStep);
  const waypoint = new Vector3(Math.cos(angle + step) * guideRadius, offset.y, Math.sin(angle + step) * guideRadius).add(sun);
  if (segmentSunDistance(position, waypoint, sun) < KUIPER_INNER_U - 1e-10) {
    return new Vector3(Math.cos(angle) * guideRadius, offset.y, Math.sin(angle) * guideRadius).add(sun);
  }
  return waypoint;
}

function initialRegion(radius) {
  if (radius < KUIPER_INNER_U) return 'inner';
  return radius <= KUIPER_OUTER_U ? 'belt' : 'outer';
}
function nextRegion(radius, previous) {
  const lower = KUIPER_INNER_U + (previous === 'inner' ? boundaryMargin : -boundaryMargin);
  const upper = KUIPER_OUTER_U + (previous === 'outer' ? -boundaryMargin : boundaryMargin);
  if (radius < lower) return 'inner';
  return radius > upper ? 'outer' : 'belt';
}

function makeState() {
  return {
    active: false, id: 'arrokoth', sessionId: null, region: null, heliocentricAU: null,
    waypoint: null, departure: null, outward: false, identified: false, approached: false,
    travelMode: 'direct', entryPosition: null, history: [],
    events: [], photos: { end: null, side: null }, photoPersistent: { end: false, side: false },
    observationRecordIds: [],
    voyageRecordIds: [], completed: false, persistent: false,
  };
}

/** Per-tab voyage progress. All movement and body samples are supplied by the existing flight runtime. */
export function createKuiperNavigation() {
  const state = makeState();
  const photos = new Map();
  const warpRequests = new Set();
  const lastPosition = new Vector3();
  let lastRadius = null, inputMoved = false, approachQualified = false, lastTime = 0;
  let conclusion = null;

  function event(kind, label, time = lastTime) {
    if (!state.events.some(item => item.kind === kind)) state.events.push({ kind, label, time });
  }
  function clearMotionSample() { lastRadius = null; }
  // Remote observation must never call select(), which can start a fresh
  // voyage near Neptune. Rebase only the two motion samples at handoff.
  function resetMotionBaseline(position, sun = sunOrigin) {
    if (!state.active || !position || !sun) return false;
    const radius = position.distanceTo(sun);
    if (!Number.isFinite(radius)) return false;
    lastPosition.copy(position);
    lastRadius = radius;
    return true;
  }
  const newSession = () => globalThis.crypto?.randomUUID?.() ?? `kuiper-flight-${Date.now()}-${++sessionSequence}`;
  function resetSegment({ history = [], entryPosition = null } = {}) {
    Object.assign(state, makeState(), { history, entryPosition });
    photos.clear();
    lastPosition.set(0, 0, 0);
    lastTime = 0;
    inputMoved = false;
    approachQualified = false;
    conclusion = null;
    clearMotionSample();
  }
  function archiveSegment() {
    return [...state.history, ...state.events.map(item => ({
      ...item, sessionId: state.sessionId, travelMode: state.travelMode,
    }))];
  }
  function nearNeptune(position, neptune) {
    return Boolean(position && neptune?.center &&
      position.distanceTo(neptune.center) - neptune.radius <= departureDistance);
  }
  function select({ position, neptune } = {}) {
    // An explicit new departure near Neptune is the only way to recover
    // continuous-voyage eligibility after using a warp.
    if (state.travelMode === 'warp' && nearNeptune(position, neptune)) {
      resetSegment({ history: archiveSegment(), entryPosition: state.entryPosition });
    }
    if (!state.sessionId) state.sessionId = newSession();
    if (!state.active) clearMotionSample();
    state.active = true;
    return state;
  }
  function pause() {
    state.active = false;
    state.waypoint = null;
    clearMotionSample();
    return state;
  }
  function cancel() {
    resetSegment();
    warpRequests.clear();
    return state;
  }
  function warpArrival({ requestId, position, sun = sunOrigin, time = 0, active = false }) {
    if (requestId == null || warpRequests.has(requestId) || !position ||
        !Number.isFinite(position.distanceTo(sun))) return false;
    const radius = position.distanceTo(sun);
    const history = archiveSegment();
    resetSegment({ history, entryPosition: position.clone() });
    Object.assign(state, {
      active, sessionId: newSession(), travelMode: 'warp', region: initialRegion(radius),
      heliocentricAU: radius >= KUIPER_INNER_U - boundaryMargin ? uToAU(radius) : null,
    });
    lastTime = Number.isFinite(time) ? time : 0;
    warpRequests.add(requestId);
    state.events.push({ kind: 'warp', label: '워프 · 카이퍼 벨트 입구', time: lastTime, requestId });
    return true;
  }
  function update({ position, input, neptune, target, sun = sunOrigin, canObserve = false, anchorId = null, mode = 1, time = 0, shipId = null }) {
    if (!state.active || !position || !target || target.id !== 'arrokoth') return state;
    const radius = position.distanceTo(sun);
    if (!Number.isFinite(radius)) return state;
    lastTime = Number.isFinite(time) ? time : lastTime;
    state.region = state.region ? nextRegion(radius, state.region) : initialRegion(radius);
    state.heliocentricAU = radius >= KUIPER_INNER_U - boundaryMargin ? uToAU(radius) : null;
    state.waypoint = calculateWaypoint(position, target.center, sun);
    if (state.travelMode === 'direct' && nearNeptune(position, neptune) && !state.departure) {
      state.departure = { position: position.toArray(), radius, time: lastTime, shipId };
      event('departure', '해왕성 부근 출발');
    }
    const moving = mode >= 1 && mode <= 3 && (!anchorId) &&
      lastRadius !== null && lastPosition.distanceToSquared(position) > 1e-14;
    if (state.departure && moving && !input?.brake && (input?.forward || input?.lift || input?.vertical)) inputMoved = true;
    if (state.departure && !state.outward && inputMoved && moving) {
      const startedInside = state.departure.radius < KUIPER_INNER_U - boundaryMargin;
      const crossed = lastRadius < KUIPER_INNER_U && radius >= KUIPER_INNER_U;
      const advanced = radius - state.departure.radius >= departureAdvance;
      if (startedInside ? crossed : advanced) {
        state.outward = true;
        event('outward', startedInside ? '카이퍼 벨트 진입' : '외향 진출');
      }
    }
    if (!state.identified && position.distanceTo(target.center) - target.radius <= 2) {
      state.identified = true;
      event('identified', '표적 식별');
    }
    if (mode >= 1 && mode <= 3 && (canObserve || anchorId === target.id)) {
      if (!state.approached) {
        state.approached = true;
        event('approached', '안전 접근');
      }
      if (state.departure && state.outward) approachQualified = true;
    }
    lastPosition.copy(position);
    lastRadius = radius;
    return state;
  }

  function refreshPersistence() {
    state.persistent = Boolean(conclusion?.persistent && conclusion.ids.every(id => photos.get(id)?.persistent));
  }
  function recordPhoto(observation, persistent = false) {
    const measurement = observation?.measurement?.arrokoth;
    if (!state.sessionId || measurement?.navigationSessionId !== state.sessionId || (!state.active && !photos.has(observation?.id)) ||
        !observation?.id || measurement.navigationMode !== 'continuous-flight' ||
        (measurement.travelMode && measurement.travelMode !== state.travelMode) ||
        measurement.captureMode !== 'webgl' || !validArrokothEvidence(observation)) return false;
    const id = observation.id;
    const view = measurement.view;
    const previous = photos.get(id);
    // A retry of an earlier observation is still the same observation, and
    // cannot gain eligibility after a later successful approach.
    if (previous && previous.view !== view) return false;
    const eligible = previous ? previous.eligible : approachQualified;
    const observed = previous ? previous.observed : state.approached;
    photos.set(id, { view, eligible, observed, persistent: Boolean(persistent || previous?.persistent) });
    // A retry for an older record must not replace the most recently captured
    // photo (which may be the qualifying photo for this flight).
    if (!previous || state.photos[view] === id) {
      state.photos[view] = id;
      state.photoPersistent[view] = photos.get(id).persistent;
    }
    if (observed && !state.observationRecordIds.includes(id)) state.observationRecordIds.push(id);
    if (eligible && !state.voyageRecordIds.includes(id)) state.voyageRecordIds.push(id);
    event(`photo-${view}`, view === 'end' ? '끝 사진 저장' : '옆 사진 저장');
    refreshPersistence();
    return true;
  }
  function complete(recordIds, persistent = false) {
    if (state.travelMode !== 'direct' || !state.sessionId || !Array.isArray(recordIds) || recordIds.length !== 2 || recordIds[0] === recordIds[1]) return false;
    const pair = recordIds.map(id => photos.get(id));
    if (!pair.every(photo => photo?.eligible) || pair[0].view === pair[1].view) return false;
    const prior = conclusion && recordIds.every(id => conclusion.ids.includes(id)) && conclusion.persistent;
    conclusion = { ids: [...recordIds], persistent: Boolean(persistent || prior) };
    state.completed = true;
    event('completed', '아로코스 연속 탐사 완료');
    refreshPersistence();
    return true;
  }
  return { state, select, pause, cancel, warpArrival, update, recordPhoto, complete, resetMotionBaseline };
}
