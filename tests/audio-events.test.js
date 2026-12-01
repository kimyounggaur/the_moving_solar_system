import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudioEvents } from '../src/audio-events.js';

const pose = (patch = {}) => ({
  targetId: 'moon', targetRadius: 0.03375, mode: 1, parked: false,
  anchorId: null, canObserve: false, clearance: 0.1, now: 0, ...patch,
});
const name = (event) => event?.name ?? null;

test('initialization and quiet tracking discard past changes instead of replaying them', () => {
  const events = createAudioEvents();
  assert.equal(events.update(pose()), null);
  assert.equal(events.update(pose({ targetId: 'saturn', mode: 3 }), { quiet: true }), null);
  assert.equal(events.update(pose({ targetId: 'saturn', mode: 3, now: 1 })), null);
  events.prime(pose({ canObserve: true, clearance: 0.01 }));
  assert.equal(events.update(pose({ canObserve: true, clearance: 0.01, now: 2 })), null);
});

test('selection and mode cues require an actual change and copy mutable snapshots', () => {
  const events = createAudioEvents();
  const state = pose(); events.prime(state);
  assert.equal(events.update(state), null);
  state.mode = 2;
  assert.equal(name(events.update(state)), 'switch');
  state.targetId = 'saturn';
  assert.equal(name(events.update(state)), 'target');
  assert.equal(events.update(state), null);
  state.targetId = null;
  assert.equal(events.update(state), null);
});

test('one arrival survives readiness jitter, free observation, and returning to flight', () => {
  const events = createAudioEvents(); events.prime(pose());
  assert.equal(name(events.update(pose({ canObserve: true, clearance: 0.02, now: 1 }))), 'arrival-ready');
  assert.equal(events.update(pose({ clearance: 0.025, now: 2 })), null);
  assert.equal(events.update(pose({ canObserve: true, clearance: 0.02, now: 3 })), null);
  assert.equal(name(events.update(pose({ mode: 4, parked: true, clearance: 0.02, now: 4 }))), 'switch');
  assert.equal(name(events.update(pose({ clearance: 0.02, now: 5 }))), 'switch');
  assert.equal(events.update(pose({ canObserve: true, clearance: 0.02, now: 6 })), null);
});

test('only finite physical departure rearms arrival, with a 1.2 second minimum interval', () => {
  const events = createAudioEvents(); events.prime(pose());
  const near = (now, extra = {}) => pose({ canObserve: true, clearance: 0.02, now, ...extra });
  assert.equal(name(events.update(near(1))), 'arrival-ready');
  events.update(pose({ clearance: Infinity, now: 1.1 }));
  assert.equal(events.update(near(1.2)), null);
  events.update(pose({ clearance: 0.041, now: 1.3 }));
  assert.equal(events.update(near(1.4)), null);
  // Suppressed rapid re-entry is consumed, rather than sounding later in place.
  assert.equal(events.update(near(3)), null);
  events.update(pose({ clearance: 0.041, now: 3.1 }));
  assert.equal(name(events.update(near(3.5))), 'arrival-ready');
});

test('arrival uses the actual target radius and changing target starts a new approach', () => {
  const events = createAudioEvents(); events.prime(pose({ targetId: 'saturn', targetRadius: 0.625, clearance: 0.6 }));
  const state = (patch) => pose({ targetId: 'saturn', targetRadius: 0.625, ...patch });
  assert.equal(name(events.update(state({ canObserve: true, clearance: 0.2, now: 2 }))), 'arrival-ready');
  events.update(state({ clearance: 0.4, now: 3 })); // Still inside 1.35 * radius / 2.
  assert.equal(events.update(state({ canObserve: true, clearance: 0.2, now: 4 })), null);
  events.update(state({ clearance: 0.43, now: 5 }));
  assert.equal(name(events.update(state({ canObserve: true, clearance: 0.2, now: 6 }))), 'arrival-ready');
  assert.equal(name(events.update(pose({ now: 6.1 }))), 'target');
  assert.equal(name(events.update(pose({ canObserve: true, clearance: 0.02, now: 6.2 }))), 'arrival-ready');
});

test('anchor success and release compare IDs, while failed engage produces no sound', () => {
  const events = createAudioEvents(); events.prime(pose());
  assert.equal(events.update(pose()), null); // Failed out-of-range engage.
  assert.equal(name(events.update(pose({ anchorId: 'moon', canObserve: true, now: 1 }))), 'anchor-on');
  assert.equal(events.update(pose({ anchorId: 'moon', now: 2 })), null);
  assert.equal(name(events.update(pose({ now: 3 }))), 'anchor-off');
  assert.equal(events.update(pose({ now: 4 })), null);
  events.update(pose({ anchorId: 'moon', now: 5 }));
  assert.equal(name(events.update(pose({ targetId: 'earth', now: 6 }))), 'target');
});

test('compound presets and display toggles emit one preferred cue and suppress no-ops', () => {
  const events = createAudioEvents(); events.prime(pose({ anchorId: 'moon' }));
  const view = pose({ targetId: 'charon', mode: 4, parked: true, now: 1 });
  assert.deepEqual(events.update(view, { preferredCue: 'pair' }), { name: 'pair', priority: 2 });
  assert.equal(events.update(view), null);
  assert.equal(name(events.update(view, { preferredCue: 'observation' })), 'observation');
  assert.equal(events.update(view, { preferredCue: 'observation', changed: false }), null);
  assert.equal(name(events.update(view, { preferredCue: 'switch' })), 'switch');
});

test('quiet recovery consumes a near target before the dwell completes', () => {
  const events = createAudioEvents(); events.prime(pose());
  events.prime(pose({ clearance: 0.02, now: 10 }));
  assert.equal(events.update(pose({ clearance: 0.02, canObserve: true, now: 10.5 })), null);
  events.update(pose({ clearance: 0.05, now: 11 }));
  assert.equal(name(events.update(pose({ clearance: 0.02, canObserve: true, now: 12 }))), 'arrival-ready');
});

test('muted readiness is consumed and does not replay when sound becomes available', () => {
  const events = createAudioEvents(); events.prime(pose());
  assert.equal(events.update(pose({ clearance: 0.02, canObserve: true, now: 1 }), { quiet: true }), null);
  assert.equal(events.update(pose({ clearance: 0.02, canObserve: true, now: 2 })), null);
  events.update(pose({ clearance: 0.02, now: 3 }));
  assert.equal(events.update(pose({ clearance: 0.02, canObserve: true, now: 4 })), null);
});
