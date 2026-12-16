// The caller owns the cloned origin pose and the last *drawn* camera. Keep the
// opaque flight token by identity, never serialize it or clone a scene graph.
export function createCelestialTravel() {
  const state = {
    phase: 'idle', sessionId: 0, requestId: 0, origin: null, source: null,
    trackingKind: null, pendingId: null, committedId: null,
    elapsedMs: 0, durationMs: 0, pausedMs: 0, pauseReasons: new Set(),
    resumePhase: null, endReason: null,
  };
  let lastNow = null, clockNow = null, pausedAt = null;
  const isCurrent = id => state.phase !== 'idle' && id === state.requestId;

  function begin(id, origin, source = 'list') {
    if (typeof id !== 'string' || !id.trim() || state.phase === 'paused' ||
        state.pendingId === id || (state.trackingKind === 'body' && state.committedId === id)) return null;
    if (state.phase === 'idle') {
      if (!origin) return null;
      state.sessionId++;
      state.origin = origin;
      state.committedId = origin.observedId ?? null;
    }
    lastNow = clockNow = null;
    Object.assign(state, {
      phase: 'preparing', pendingId: id, source, trackingKind: null,
      durationMs: 0, elapsedMs: 0, pausedMs: 0, endReason: null,
    });
    return ++state.requestId;
  }

  function start(id, durationMs, now) {
    if (!isCurrent(id) || state.phase !== 'preparing' ||
        !Number.isFinite(durationMs) || durationMs < 0) return false;
    state.phase = 'moving';
    state.durationMs = durationMs;
    lastNow = sampleClock(now);
    return true;
  }

  // Use presentation time, independent of orbital rate and physics step caps.
  function tick(now) {
    if (state.phase === 'moving' && Number.isFinite(now) && (clockNow === null || now >= clockNow)) {
      if (lastNow !== null) state.elapsedMs = Math.min(state.durationMs, state.elapsedMs + (now - lastNow));
      lastNow = clockNow = now;
    }
    return state.elapsedMs;
  }

  function pause(reason, now) {
    if (!reason || state.phase === 'idle') return false;
    state.pauseReasons.add(reason);
    if (state.phase === 'paused') {
      sampleClock(now);
      return false;
    }
    tick(now);
    // A DOM event's performance.now() can be newer than the next RAF
    // timestamp. Never rewind the clock at a pause/resume boundary.
    pausedAt = sampleClock(now) ?? clockNow;
    state.resumePhase = state.phase;
    state.phase = 'paused';
    return true;
  }

  function sampleClock(now) {
    if (!Number.isFinite(now)) return null;
    clockNow = Math.max(clockNow ?? now, now);
    return clockNow;
  }

  function resume(reason, now) {
    if (!state.pauseReasons.delete(reason)) return false;
    const sample = sampleClock(now);
    if (state.pauseReasons.size) return false;
    lastNow = sample;
    if (pausedAt !== null && lastNow !== null) state.pausedMs += lastNow - pausedAt;
    pausedAt = null;
    state.phase = state.resumePhase;
    state.resumePhase = null;
    return true;
  }

  function skip(id = state.requestId) {
    if (!isCurrent(id) || state.phase !== 'moving') return false;
    state.elapsedMs = state.durationMs;
    return true;
  }

  // The owner calls commit only after drawing the verified endpoint. Sampling
  // a frame (or a pending texture callback) cannot itself confirm an arrival.
  function commit(id) {
    if (!isCurrent(id) || state.phase !== 'moving' || state.elapsedMs < state.durationMs) return false;
    state.committedId = state.pendingId;
    state.pendingId = null;
    state.phase = 'tracking';
    state.trackingKind = 'body';
    return true;
  }

  function free() {
    if (state.phase === 'idle' || state.phase === 'paused' || state.trackingKind === 'free') return false;
    state.requestId++;
    state.pendingId = null;
    state.phase = 'tracking';
    state.trackingKind = 'free';
    return true;
  }

  function end(reason = 'cancel') {
    if (state.phase === 'idle') return null;
    const { origin } = state;
    state.requestId++;
    state.pauseReasons.clear();
    lastNow = clockNow = pausedAt = null;
    Object.assign(state, {
      phase: 'idle', origin: null, source: null, pendingId: null, committedId: null,
      trackingKind: null, resumePhase: null, endReason: reason,
    });
    return origin;
  }

  return {
    state, begin, isCurrent, start, tick, pause, resume, skip, commit, free, end,
    get active() { return state.phase !== 'idle'; },
    get moving() { return state.phase === 'moving'; },
  };
}
