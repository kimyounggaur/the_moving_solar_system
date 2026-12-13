import assert from 'node:assert/strict';
import test from 'node:test';
import { createSceneAudio, validateAudioSettings } from '../src/scene-audio.js';

class Param {
  constructor(value = 0) { this.value = value; this.events = []; }
  event(type, value, time) { assert.ok(Number.isFinite(value)); assert.ok(Number.isFinite(time)); this.value = value; this.events.push({ type, value, time }); }
  setValueAtTime(value, time) { this.event('set', value, time); }
  linearRampToValueAtTime(value, time) { this.event('ramp', value, time); }
  cancelAndHoldAtTime(time) { this.events = this.events.filter(event => event.time < time); }
  cancelScheduledValues(time) { this.events = this.events.filter(event => event.time < time); }
}
class Node {
  constructor(context, kind) {
    this.context = context; this.kind = kind; this.connections = new Set(); this.gain = new Param(1);
    this.frequency = new Param(440); this.Q = new Param(1);
    for (const name of ['threshold', 'ratio', 'attack', 'release']) this[name] = new Param();
    context.nodes.push(this);
  }
  connect(node) { this.connections.add(node); return node; }
  disconnect() { this.connections.clear(); }
}
class Source extends Node {
  constructor(context, kind) { super(context, kind); this.ended = false; this.stopAt = Infinity; context.sources.push(this); }
  start(at = this.context.currentTime) { this.startAt = at; }
  stop(at = this.context.currentTime) { if (!this.ended) this.stopAt = at; }
  finish() { if (!this.ended) { this.ended = true; this.onended?.(); } }
}
class Context {
  constructor() { this.currentTime = 0; this.sampleRate = 8000; this.state = 'suspended'; this.nodes = []; this.sources = []; this.destination = {}; this.resumes = 0; }
  createGain() { return new Node(this, 'gain'); }
  createBiquadFilter() { return new Node(this, 'filter'); }
  createDynamicsCompressor() { return new Node(this, 'compressor'); }
  createOscillator() { return new Source(this, 'oscillator'); }
  createBufferSource() { return new Source(this, 'buffer'); }
  createBuffer(channels, size) { const data = new Float32Array(size); return { getChannelData: () => data }; }
  resume() { this.resumes++; this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  close() { this.state = 'closed'; return Promise.resolve(); }
  advance(seconds) {
    this.currentTime += seconds;
    for (const source of [...this.sources]) if (source.stopAt <= this.currentTime) source.finish();
  }
}
function fixture(options = {}) {
  const context = new Context(); let creates = 0;
  const audio = createSceneAudio({ loadSettings: () => ({ enabled: true, volume: 30 }),
    contextFactory: () => { creates++; return context; }, ...options });
  return { context, audio, get creates() { return creates; } };
}

test('settings validate strictly and muted/capture boot never creates a context', async () => {
  for (const value of [null, {}, { enabled: 1, volume: 30 }, { enabled: true, volume: -1 },
    { enabled: true, volume: 101 }, { enabled: true, volume: 30.5 }]) {
    assert.deepEqual(validateAudioSettings(value), { enabled: false, volume: 30 });
  }
  for (const options of [{ loadSettings: () => null }, { captureMode: true }]) {
    const f = fixture(options);
    assert.equal(await f.audio.unlockFromGesture(), false);
    f.audio.resume(); f.audio.setThrust({ mode: 1, forward: 1 });
    f.audio.setSolarDemo({ runId: 1, type: 'flare', phase: 'peak', intensity: 1, audible: true });
    assert.equal(f.creates, 0); assert.equal(f.audio.playCue('target'), false);
    f.audio.dispose();
  }
});

test('warp uses the shared audio clock, last gate pitches and a separate validated arrival cue', async () => {
  const { audio, context, creates } = fixture();
  assert.equal(creates, 0);
  await audio.wakeWarp();
  context.advance(12);
  const gates = [{ time: 1.92 }, { time: 2.52 }, { time: 3.12 }];
  assert.equal(audio.startWarp({ view: 2, gates }), true);
  assert.equal(audio.startWarp({ view: 2, gates }), false);
  assert.equal(audio.getState().activeVoices, 1);
  assert.equal(audio.getState().warp.starts, 1);
  const notes = context.sources.filter(source => source.kind === 'oscillator');
  const charge = notes.filter(note => note.startAt === 12);
  assert.deepEqual(charge.map(note => note.frequency.events[0].value), [82.41, 123.47, 164.81, 246.94]);
  for (const note of charge) {
    const [first, last] = note.frequency.events;
    assert.ok(Math.abs(12 * Math.log2(last.value / first.value) - 3) < 1e-6);
    assert.equal(last.time, 13.1);
  }
  const chimes = notes.filter(note => Math.abs(note.stopAt - note.startAt - .2) < 1e-6);
  assert.deepEqual(chimes.map(note => note.startAt), gates.map(gate => gate.time + 12));
  assert.deepEqual(chimes.map(note => note.frequency.events[0].value), [493.9, 587.3, 659.3]);
  assert.ok(context.sources.every(source => source.stopAt <= 16));
  context.advance(4);
  assert.equal(audio.getState().warp.sources, 0);
  assert.equal(audio.getState().activeVoices, 0);
  assert.equal(audio.getState().cueCounts['arrival-ready'], 0);
  assert.equal(audio.playCue('arrival-ready', { actionId: 'warp-1' }), true);
  assert.equal(audio.getState().cueCounts['arrival-ready'], 1);
  audio.dispose();
});

test('warp cancellation fades all scheduled sources for 80ms, then suspends without reviving on retry', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { audio, context } = fixture();
  await audio.wakeWarp();
  audio.startWarp({ view: 3, gates: [{ time: 2.52 }] });
  context.advance(.4);
  audio.stopWarp({ suspend: true });
  assert.equal(audio.getState().warp.active, false);
  assert.ok(context.sources.every(source => source.stopAt <= .4 + .08));
  t.mock.timers.tick(79);
  assert.equal(context.state, 'running');
  t.mock.timers.tick(1);
  assert.equal(context.state, 'suspended');
  assert.equal(audio.getState().warp.sources, 0);
  assert.ok(context.sources.every(source => source.connections.size === 0));
  await audio.wakeWarp();
  assert.equal(audio.startWarp({ view: 4, gates: [{ time: 2.52 }] }), true);
  assert.ok(context.sources.every(source => source.stopAt <= .4 + 1.5));
  audio.stopWarp({ suspend: true });
  await audio.resume(); // The preview closed during its cancellation fade.
  context.advance(.1); t.mock.timers.tick(100);
  assert.equal(context.state, 'running');
  assert.equal(audio.getState().warp.sources, 0);
  assert.equal(audio.getState().contextCount, 1);
  audio.dispose();
});

test('silent, reduced-motion and skipped warps do not create transit audio', async () => {
  for (const settings of [{ enabled: true, volume: 0 }, { enabled: false, volume: 30 }]) {
    const f = fixture({ loadSettings: () => settings });
    assert.equal(await f.audio.wakeWarp(), false);
    assert.equal(f.audio.startWarp(), false);
    f.audio.stopWarp({ suspend: true });
    assert.equal(f.creates, 0);
    f.audio.dispose();
  }
  const { audio, context } = fixture();
  await audio.wakeWarp();
  assert.equal(audio.startWarp({ reducedMotion: true }), false);
  assert.equal(audio.startWarp({ skipped: true }), false);
  assert.equal(context.sources.length, 0);
  audio.startWarp({ view: 1 });
  audio.stopWarp(); // Skip midway. The context must stay available for arrival.
  context.advance(.1);
  assert.equal(audio.getState().warp.sources, 0);
  assert.equal(audio.playCue('arrival-ready'), true);
  audio.dispose();
});

test('a late gesture cannot start warp audio after cancellation', async () => {
  const { audio, context } = fixture();
  let finish;
  context.resume = () => new Promise(resolve => { finish = () => { context.state = 'running'; resolve(); }; });
  const pending = audio.wakeWarp();
  assert.equal(audio.startWarp(), true);
  audio.stopWarp();
  finish(); await pending;
  assert.equal(context.sources.length, 0);
  audio.dispose();
});

test('retrying during the cancellation fade keeps the new warp running', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { audio, context } = fixture();
  await audio.wakeWarp();
  audio.startWarp({ view: 1 });
  audio.stopWarp({ suspend: true });
  await audio.wakeWarp();
  assert.equal(audio.startWarp({ view: 1 }), true);
  t.mock.timers.tick(150);
  assert.equal(audio.getState().warp.active, true);
  assert.equal(audio.getState().activeVoices, 1);
  assert.equal(context.state, 'running');
  audio.suspend();
  assert.equal(audio.getState().warp.sources, 0);
  audio.dispose();
});

test('intro B has one route-specific rising cue on the shared audio graph', async () => {
  for (const [route, rise] of [['pilot', 1.15], ['survey', .70]]) {
    const f = fixture({ loadSettings: () => null });
    assert.equal(f.audio.playIntroCue(route), false);
    assert.equal(f.audio.introCueRemaining(), 0);
    assert.equal(f.creates, 0);
    f.audio.setEnabled(true);
    assert.equal(await f.audio.unlockFromGesture(), true);
    assert.equal(f.audio.playIntroCue('invalid'), false);
    assert.equal(f.audio.playIntroCue(route), true);
    assert.equal(f.audio.getState().cueCounts.startup, 1);
    assert.equal(f.audio.getState().activeVoices, 1);
    assert.equal(f.creates, 1);
    assert.ok(Math.abs(f.audio.introCueRemaining() - (rise + .45) * 1000) < 1e-9);
    const notes = f.context.sources.filter(source => source.kind === 'oscillator');
    assert.equal(notes.length, 6);
    assert.equal(notes[0].frequency.events[0].value, 329.628);
    assert.ok(Math.abs(notes[0].startAt - (rise - .12)) < 1e-9);
    assert.equal(notes[1].frequency.events[0].value, 493.883);
    assert.ok(Math.abs(notes[1].startAt - (rise - .03)) < 1e-9);
    f.context.advance(.2);
    assert.ok(Math.abs(f.audio.introCueRemaining() - (rise + .25) * 1000) < 1e-9);
    f.audio.setEnabled(false);
    assert.equal(f.audio.introCueRemaining(), 0);
    assert.equal(f.audio.playIntroCue(route), false);
    f.context.advance(.1);
    assert.equal(f.audio.getState().activeVoices, 0);
    assert.equal(f.audio.getState().cueCounts.startup, 1);
    f.audio.dispose();
  }
});

test('volume zero preserves enabled intent and explicit enabling restores only a zero volume', async () => {
  const saved = [];
  const { audio, context } = fixture({ saveSettings: value => saved.push(value) });
  assert.equal(audio.getState().active, false);
  const promise = audio.unlockFromGesture(); assert.equal(context.resumes, 1);
  assert.equal(await promise, true);
  audio.setVolume(60); assert.deepEqual(audio.settings, { enabled: true, volume: 60 });
  audio.setVolume(0); assert.deepEqual(audio.settings, { enabled: true, volume: 0 });
  assert.equal(audio.getState().active, false); assert.equal(audio.playCue('switch'), false);
  audio.setEnabled(true); assert.deepEqual(audio.settings, { enabled: true, volume: 30 });
  audio.setEnabled(false); audio.setVolume(70);
  assert.deepEqual(audio.settings, { enabled: false, volume: 70 });
  audio.setEnabled(true); assert.equal(audio.settings.volume, 70);
  assert.deepEqual(saved.at(-1), { enabled: true, volume: 70 });
  audio.dispose();
});

test('late unlock cannot undo mute, context is single, and notifications describe actual state', async () => {
  const f = fixture(); const observed = [];
  f.audio.subscribe(state => observed.push(state.active));
  let resolveResume;
  f.context.resume = () => new Promise(resolve => { resolveResume = () => { f.context.state = 'running'; resolve(); }; });
  const unlocking = f.audio.unlockFromGesture();
  assert.equal(f.creates, 1); f.audio.setEnabled(false); resolveResume();
  assert.equal(await unlocking, false); assert.equal(f.audio.getState().active, false);
  assert.equal(f.audio.playCue('sound-on'), false);
  f.audio.setEnabled(true); assert.equal(await f.audio.unlockFromGesture(), true);
  assert.equal(f.creates, 1); assert.equal(observed.at(-1), true);
  f.audio.dispose();
});

test('restore waits for an outstanding suspend before confirming a running context', async () => {
  const { audio, context } = fixture(); await audio.unlockFromGesture();
  let finishSuspend;
  context.suspend = () => new Promise(resolve => { finishSuspend = () => { context.state = 'suspended'; resolve(); }; });
  audio.suspend('hidden');
  const restored = audio.resume();
  finishSuspend();
  assert.equal(await restored, true); assert.equal(context.state, 'running');
  assert.ok(context.resumes >= 3); assert.equal(audio.getState().contextCount, 1);
  audio.dispose();
});

test('a fresh gesture retries a pending browser resume and stale attempts cannot clear current sounds', async () => {
  const { audio, context } = fixture(); await audio.unlockFromGesture();
  audio.suspend('hidden');
  let rejectBlocked;
  context.resume = () => {
    context.resumes++;
    return new Promise((resolve, reject) => { rejectBlocked = reject; });
  };
  const backgroundResume = audio.resume();
  const beforeGesture = context.resumes;
  context.resume = () => { context.resumes++; context.state = 'running'; return Promise.resolve(); };
  const trustedRetry = audio.unlockFromGesture();
  assert.equal(context.resumes, beforeGesture + 1); // Called before any await.
  assert.equal(await trustedRetry, true);
  audio.playCue('sound-on'); assert.equal(audio.getState().activeVoices, 1);
  rejectBlocked(new Error('Earlier background resume was blocked'));
  assert.equal(await backgroundResume, false);
  assert.equal(audio.getState().activeVoices, 1);
  assert.equal(audio.getState().active, true); assert.equal(audio.getState().contextCount, 1);
  audio.dispose();
});

test('cue slots stay at three, enforce cooldown/action identity, and reserve higher priority only after fading', async () => {
  const { audio, context } = fixture(); await audio.unlockFromGesture();
  assert.equal(audio.playCue('switch', { actionId: 'one' }), true);
  assert.equal(audio.playCue('target', { actionId: 'one' }), false);
  assert.equal(audio.playCue('switch'), false);
  assert.equal(audio.playCue('target'), true); assert.equal(audio.playCue('observation'), true);
  assert.equal(audio.getState().activeVoices, 3);
  assert.equal(audio.playCue('pair'), false);
  assert.equal(audio.playCue('anchor-on'), true);
  assert.equal(audio.getState().pendingVoices, 1);
  assert.equal(audio.getState().cueCounts['anchor-on'], 0);
  context.advance(.013);
  assert.equal(audio.getState().activeVoices, 3);
  assert.equal(audio.getState().cueCounts['anchor-on'], 1);
  context.advance(1);
  assert.equal(audio.getState().activeVoices, 0); assert.equal(audio.getState().maxVoices, 3);
  assert.equal(context.nodes.filter(node => node.kind !== 'compressor' && node.connections.size).length, 4);
  audio.dispose();
});

test('effective thrust is input-driven, missing axes zero, holds one loop and reuses it through camera changes', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { audio, context } = fixture(); await audio.unlockFromGesture();
  audio.setThrust({ mode: 1 }); assert.equal(audio.getState().engine.active, false);
  audio.setThrust({ mode: 1, turn: 1 }); assert.equal(audio.getState().engine.targetGain, .35);
  for (let frame = 0; frame < 600; frame++) {
    context.advance(1 / 60); audio.setThrust({ mode: frame % 3 + 1, forward: 1, lift: 0, turn: 0 });
  }
  assert.equal(audio.getState().engine.starts, 1); assert.equal(audio.getState().engine.sources, 2);
  audio.setThrust({ mode: 1, forward: 0 });
  t.mock.timers.tick(120);
  audio.setThrust({ mode: 2, forward: 1 });
  assert.equal(audio.getState().engine.starts, 1);
  audio.setThrust({ mode: 4, forward: 1 }); assert.equal(audio.getState().engine.targetGain, 0);
  t.mock.timers.tick(351); assert.equal(audio.getState().engine.active, false);
  audio.setThrust({ mode: 1, forward: 1, anchored: true }); assert.equal(audio.getState().engine.active, false);
  audio.setThrust({ mode: 1, forward: 1, recovered: true }); assert.equal(audio.getState().engine.active, false);
  audio.setThrust({ mode: 1, lift: 1 }); assert.equal(audio.getState().engine.targetGain, .7);
  // A stable input does not append an unbounded automation queue.
  assert.ok(context.nodes.every(node => node.frequency.events.length <= 3));
  audio.dispose();
});

test('lunar descent, contact and shutter use the same mute and visibility controls as flight', async () => {
  const { audio, context } = fixture();
  await audio.unlockFromGesture();
  audio.setThrust({ mode: 2, lift: 1 });
  assert.equal(audio.playCue('landing-warning'), true);
  assert.equal(audio.playCue('landing-warning'), false);
  assert.equal(audio.getState().engine.active, true);
  audio.suspend();
  assert.equal(audio.getState().engine.active, false);
  assert.equal(audio.getState().activeVoices, 0);
  assert.equal(audio.playCue('landing-touchdown'), false);
  await audio.resume();
  assert.equal(audio.playCue('landing-touchdown'), true);
  context.advance(.4);
  assert.equal(audio.getState().activeVoices, 0);
  assert.equal(audio.playCue('landing-shutter'), true);
  audio.setEnabled(false);
  context.advance(.1);
  assert.equal(audio.getState().activeVoices, 0);
  assert.equal(audio.playCue('landing-shutter'), false);
  assert.equal(audio.getState().contextCount, 1);
  audio.dispose();
});

test('solar reuses a running demo, follows copied intensity/progress and stops before a new run', async () => {
  const { audio, context } = fixture(); await audio.unlockFromGesture();
  const sample = { runId: 1, type: 'flare', phase: 'peak', intensity: 1, progress: .2, audible: true };
  for (let i = 0; i < 20; i++) audio.setSolarDemo(sample);
  assert.equal(audio.getState().solar.starts, 1); assert.equal(audio.getState().solar.frequency, 1250);
  sample.intensity = .5; audio.setSolarDemo(sample);
  assert.equal(audio.getState().solar.targetGain, .5);
  sample.runId = 2; sample.type = 'cme'; sample.progress = .5;
  audio.setSolarDemo(sample); assert.equal(audio.getState().solar.sources, 2);
  context.advance(.03); audio.setSolarDemo(sample);
  assert.equal(audio.getState().solar.starts, 2); assert.equal(audio.getState().solar.frequency, 420);
  sample.audible = false; audio.setSolarDemo(sample);
  assert.equal(audio.getState().solar.targetGain, 0);
  audio.suspend('hidden'); // Also clears a loop that was already fading.
  assert.equal(audio.getState().solar.active, false);
  assert.equal(audio.getState().engine.active, false);
  assert.equal(audio.getState().activeVoices, 0);
  audio.dispose();
});

test('reset/dispose stop all sources and queued cues without replay after restoration', async () => {
  const { audio, context } = fixture(); await audio.unlockFromGesture();
  audio.playCue('startup'); audio.setThrust({ mode: 1, forward: 1 });
  audio.setSolarDemo({ runId: 2, type: 'flare', phase: 'peak', intensity: 1, audible: true });
  audio.reset();
  assert.equal(audio.getState().activeVoices, 0); assert.equal(audio.getState().engine.active, false);
  assert.equal(audio.getState().solar.active, false);
  assert.equal(audio.getState().cueCounts.startup, 1);
  audio.suspend(); await audio.resume();
  assert.equal(audio.getState().cueCounts.startup, 1);
  audio.dispose(); context.advance(5);
  assert.equal(context.state, 'closed'); assert.equal(audio.getState().active, false);
  assert.ok(context.nodes.every(node => node.connections.size === 0));
});
