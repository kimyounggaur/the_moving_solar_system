// The scene owns the actions and physics. This module compares only their final
// results, so it can keep tracking while output is muted or unavailable.
export const AUDIO_EVENT_PRIORITY = Object.freeze({
  switch: 1,
  target: 2,
  observation: 2,
  pair: 2,
  'hz-enter': 2,
  'hz-exit': 2,
  'arrival-ready': 3,
  'anchor-off': 3,
  'anchor-on': 4,
});

const EVENTS = Object.fromEntries(Object.entries(AUDIO_EVENT_PRIORITY)
  .map(([name, priority]) => [name, Object.freeze({ name, priority })]));
const id = (value) => typeof value === 'string' && value.length ? value : null;
const manual = (state) => state.mode >= 1 && state.mode <= 3 && !state.parked;
const rangeFor = (state) => Number.isFinite(state.targetRadius) && state.targetRadius > 0
  ? Math.max(0.03, state.targetRadius / 2) : null;

export function createAudioEvents({ now = () => (globalThis.performance?.now() ?? Date.now()) / 1000 } = {}) {
  let previous = null;
  let arrivalLatched = false;
  let lastArrivalAt = -Infinity;
  let lastTime = -Infinity;

  function snapshot(value = {}) {
    const time = Number.isFinite(value.now) ? value.now : now();
    lastTime = Math.max(lastTime, Number.isFinite(time) ? time : 0);
    // Copy primitives: both the flight model and the observation UIs reuse
    // mutable state objects between frames.
    return {
      targetId: id(value.targetId),
      targetRadius: value.targetRadius,
      mode: value.mode,
      parked: !!value.parked,
      anchorId: id(value.anchorId),
      canObserve: !!value.canObserve,
      clearance: value.clearance,
      now: lastTime,
    };
  }

  function prime(value) {
    previous = snapshot(value);
    const range = rangeFor(previous);
    // An already-near target after startup, seek, or recovery must not announce
    // an old arrival when the physics dwell check next becomes ready.
    arrivalLatched = !!previous.targetId && (previous.canObserve || !!previous.anchorId ||
      (range !== null && Number.isFinite(previous.clearance) && previous.clearance <= range));
    lastArrivalAt = -Infinity;
  }

  function update(value, { quiet = false, preferredCue = null, changed = true } = {}) {
    if (!previous) { prime(value); return null; }
    const current = snapshot(value);
    const targetChanged = current.targetId !== previous.targetId;
    let event = null;

    if (targetChanged) {
      arrivalLatched = current.canObserve || !!current.anchorId;
      lastArrivalAt = -Infinity;
      if (current.targetId) event = EVENTS.target;
    } else if (current.targetId) {
      const range = rangeFor(current);
      // Speed jitter and a temporary parked/free camera never rearm an arrival.
      // Infinity from a reset or missing sample is not evidence of departure.
      if (!current.anchorId && range !== null && Number.isFinite(current.clearance) &&
          current.clearance > 1.35 * range) arrivalLatched = false;
      const becameReady = current.canObserve && !previous.canObserve;
      if (becameReady && manual(current) && !current.anchorId && !arrivalLatched) {
        arrivalLatched = true;
        if (current.now - lastArrivalAt >= 1.2) {
          event = EVENTS['arrival-ready'];
          lastArrivalAt = current.now;
        }
      }
    }

    if (current.anchorId && current.anchorId !== previous.anchorId) {
      event = EVENTS['anchor-on'];
      arrivalLatched = true;
    } else if (previous.anchorId && !current.anchorId && !targetChanged && current.targetId) {
      // A false toggleObserve result may mean a successful release or a failed
      // engage. Only the actual old/new anchor IDs establish a release.
      event = EVENTS['anchor-off'];
    }

    if (!event && current.mode !== previous.mode) event = EVENTS.switch;
    // Compound camera presets replace their internal target/view transitions.
    // The caller supplies changed=false when the requested preset is a no-op.
    if (preferredCue && changed && EVENTS[preferredCue]) event = EVENTS[preferredCue];
    previous = current;
    return quiet || !changed ? null : event;
  }

  return {
    prime,
    update,
    get state() {
      return Object.freeze({ targetId: previous?.targetId ?? null, arrivalLatched, lastArrivalAt });
    },
  };
}
