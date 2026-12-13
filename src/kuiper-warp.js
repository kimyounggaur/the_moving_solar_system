import { WARP_TIMES } from './warp-timeline.js';

export const KUIPER_ENTRY_ID = 'kuiper-entry-35';
export const WARP_PREPARE_MS = 5000;
export const WARP_TRANSIT_MS = WARP_TIMES.arrival * 1000;

let sequence = 0;

function initialState() {
  return {
    phase: 'flying', destinationId: KUIPER_ENTRY_ID, requestId: null,
    candidate: null, departure: null, reducedMotion: false, skipped: false, durationMs: WARP_TRANSIT_MS,
    elapsedMs: 0, progress: 0, result: null, reason: null,
  };
}

function snapshotCandidate(candidate) {
  if (!candidate) return null;
  // The candidate contains the exact previewed pose. Independent vectors
  // protect it from mutable world samples throughout the request.
  return {
    ...candidate,
    position: candidate.position?.clone?.() ?? candidate.position,
    forward: candidate.forward?.clone?.() ?? candidate.forward,
  };
}

function hasCandidate(candidate) {
  return Boolean(candidate?.position && candidate?.forward);
}

/**
 * A frame-driven, per-tab warp. Preparation may finish asynchronously, but
 * validation and the one synchronous physical commit run only inside tick().
 * The owner holds the existing flight paused and calls interrupt before a
 * visibility change, graphics context loss or leaving the flight.
 */
export function createKuiperWarp({
  prepare = () => true,
  validate,
  commit,
  onChange = () => {},
  now = () => performance.now(),
} = {}) {
  let state = initialState();
  let active = null;
  let committing = false;

  function publish(changes) {
    state = { ...state, ...changes };
    onChange(state);
  }

  function stillActive(request) {
    return active === request && !request.signal.aborted;
  }

  function finish(result, reason = null) {
    if (!active) return false;
    const request = active;
    active = null;
    if (result !== 'success') request.abort.abort();
    publish({
      phase: result === 'success' ? 'arrived' : 'preview',
      result, reason,
      elapsedMs: result === 'success' ? state.elapsedMs : 0,
      progress: result === 'success' ? 1 : 0,
    });
    return true;
  }

  function openPreview(candidate, departure = null) {
    if (active || committing) return false;
    publish({
      ...initialState(), phase: 'preview',
      candidate: snapshotCandidate(candidate), departure,
    });
    return true;
  }

  function setPreviewCandidate(candidate) {
    if (state.phase !== 'preview' || active) return false;
    publish({ candidate: snapshotCandidate(candidate) });
    return true;
  }

  function closePreview() {
    if (active || committing || !['preview', 'arrived'].includes(state.phase)) return false;
    publish(initialState());
    return true;
  }

  function beginWarp({ reducedMotion = false, durationMs = WARP_TRANSIT_MS } = {}) {
    if (active) return active.id; // coalesce repeated clicks and key presses
    if (state.phase !== 'preview') return null;
    if (!hasCandidate(state.candidate)) {
      publish({ result: 'failed', reason: 'unavailable' });
      return null;
    }

    const abort = new AbortController();
    const request = {
      id: ++sequence, destinationId: KUIPER_ENTRY_ID,
      candidate: snapshotCandidate(state.candidate), departure: state.departure,
      reducedMotion: Boolean(reducedMotion), abort, signal: abort.signal,
      durationMs: Number.isFinite(durationMs) && durationMs > 0 ? durationMs : WARP_TRANSIT_MS,
      skipped: false, startedAt: now(), preparedAt: null, preparationFailed: false,
      transitStartedAt: null,
    };
    active = request;
    publish({
      phase: 'preparing', requestId: request.id, candidate: request.candidate,
      durationMs: request.durationMs, skipped: false,
      reducedMotion: request.reducedMotion, elapsedMs: 0, progress: 0,
      result: null, reason: null,
    });
    // A synchronous onChange handler may already have cancelled the request.
    if (!stillActive(request)) return request.id;

    function prepared(ready) {
      if (!stillActive(request) || request.preparedAt !== null || request.preparationFailed) return;
      if (ready === true) request.preparedAt = now();
      else request.preparationFailed = true;
    }

    try {
      const readiness = prepare(request.candidate, request);
      if (readiness && typeof readiness.then === 'function') {
        Promise.resolve(readiness).then(prepared, () => prepared(false));
      } else prepared(readiness);
    } catch {
      prepared(false);
    }
    return request.id;
  }

  function cancelWarp(reason = 'cancelled', requestId = state.requestId) {
    if (!active || committing || requestId !== active.id) return false;
    return finish(reason === 'cancelled' ? 'cancelled' : 'interrupted', reason);
  }

  // Fast-forward the presentation only. Even a skip during asynchronous
  // preparation must wait for readiness, validation and a frame boundary.
  function skipWarp(requestId = state.requestId) {
    if (!active || committing || active.skipped || active.id !== requestId ||
        !['preparing', 'transit'].includes(state.phase)) return false;
    active.skipped = true;
    publish({ skipped: true });
    return true;
  }

  function interrupt() {
    return cancelWarp('interrupted');
  }

  function tick(nowMs = now()) {
    const request = active;
    if (!request || committing || !Number.isFinite(nowMs)) return state;

    if (state.phase === 'preparing') {
      if (request.preparationFailed) finish('failed', 'unavailable');
      else if (request.preparedAt !== null && request.preparedAt - request.startedAt <= WARP_PREPARE_MS) {
        request.transitStartedAt = nowMs;
        publish({ phase: 'transit' });
      } else if (nowMs - request.startedAt >= WARP_PREPARE_MS ||
          request.preparedAt !== null) {
        finish('failed', 'prepare-timeout');
      }
      return state;
    }

    if (state.phase !== 'transit') return state;
    const elapsedMs = Math.min(request.durationMs,
      Math.max(state.elapsedMs, nowMs - request.transitStartedAt, 0));
    if (!request.skipped && !request.reducedMotion && elapsedMs < request.durationMs) {
      if (elapsedMs !== state.elapsedMs) publish({ elapsedMs, progress: elapsedMs / request.durationMs });
      return state;
    }

    // Notify the owner before the final check. A cancellation received here
    // still wins; once the synchronous commit begins, cancellation is late.
    publish({ phase: 'commit', elapsedMs: request.reducedMotion ? 0 : elapsedMs, progress: 1 });
    if (!stillActive(request)) return state;
    let safe = false;
    try {
      safe = validate?.(request.candidate, request) === true;
    } catch { /* fail closed when the last physical sample is invalid */ }
    if (!stillActive(request)) return state;
    if (!safe) {
      finish('failed', 'unsafe');
      return state;
    }

    committing = true;
    let committed;
    try {
      committed = commit?.(request.candidate, request) === true;
    } catch {
      committed = false;
    } finally {
      committing = false;
    }
    finish(committed ? 'success' : 'failed', committed ? null : 'commit-failed');
    return state;
  }

  return {
    openPreview, setPreviewCandidate, closePreview,
    beginWarp, cancelWarp, skipWarp, interrupt, tick,
    get state() { return state; },
  };
}
