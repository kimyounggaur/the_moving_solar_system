// All sound is synthesized locally. The caller owns trusted gestures and supplies
// effective flight/model state; this module never registers keyboard listeners.
import { GATE_HZ, WARP_TIMES } from './warp-timeline.js';

export const AUDIO_SETTINGS_KEY = 'movingSolarSystem.audio.v1';
export const DEFAULT_AUDIO_SETTINGS = Object.freeze({ enabled: false, volume: 30 });

export function validateAudioSettings(value) {
  return value && typeof value.enabled === 'boolean' && Number.isInteger(value.volume) &&
    value.volume >= 0 && value.volume <= 100
    ? { enabled: value.enabled, volume: value.volume } : { ...DEFAULT_AUDIO_SETTINGS };
}

const clamp = (value, min = 0, max = 1) => Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
const CUES = Object.freeze({
  startup: { duration: .250, peak: .14, notes: [[329.628, 0, .145], [493.883, .09, .160]] },
  'sound-on': { duration: .085, peak: .12, notes: [[440, 0, .085]] },
  switch: { duration: .060, peak: .10, notes: [[650, 0, .060]], noise: true },
  target: { duration: .095, peak: .13, notes: [[659.255, 0, .095]] },
  'arrival-ready': { duration: .240, peak: .16, notes: [[587.330, 0, .140], [783.991, .09, .150]] },
  'anchor-on': { duration: .230, peak: .16, notes: [[391.995, 0, .230], [587.330, 0, .230]], chord: true },
  'anchor-off': { duration: .130, peak: .12, notes: [[390, 0, .130, 'sine', 280]] },
  observation: { duration: .110, peak: .12, notes: [[523.251, 0, .110], [523.251, 0, .110, 'triangle']], chord: true },
  pair: { duration: .270, peak: .14, notes: [[523.251, 0, .155], [783.991, .1, .170]] },
  'hz-enter': { duration: .26, peak: .13, notes: [[523, 0, .14], [784, .10, .16]] },
  'hz-exit': { duration: .26, peak: .13, notes: [[659, 0, .14], [440, .10, .16]] },
  'landing-warning': { duration: .285, peak: .18, notes: [[880, 0, .105], [880, .18, .105]] },
  'landing-touchdown': { duration: .260, peak: .18, notes: [[175, 0, .155, 'triangle', 72], [262, .10, .16]], noise: true },
  'landing-shutter': { duration: .088, peak: .10, notes: [[1100, 0, .024, 'triangle', 490], [810, .06, .028, 'triangle', 350]], noise: true },
});
const PRIORITIES = { switch: 1, target: 2, observation: 2, pair: 2, 'arrival-ready': 3, 'anchor-off': 3, 'anchor-on': 4,
  'landing-warning': 4, 'landing-touchdown': 4, 'hz-enter': 2, 'hz-exit': 2 };
const INTRO_RISE = Object.freeze({ pilot: 1.15, survey: .70 });

export function createSceneAudio({ captureMode = false, contextFactory, loadSettings, saveSettings } = {}) {
  let settings;
  try {
    const raw = loadSettings ? loadSettings() : JSON.parse(globalThis.localStorage?.getItem(AUDIO_SETTINGS_KEY) ?? 'null');
    settings = validateAudioSettings(raw);
  } catch { settings = { ...DEFAULT_AUDIO_SETTINGS }; }
  const listeners = new Set();
  const voices = new Set();
  const cooldowns = new Map();
  const actions = new Map();
  const paramTargets = new WeakMap();
  const counts = Object.fromEntries(Object.keys(CUES).map(name => [name, 0]));
  let context = null, graph = null, noiseBuffer = null;
  let disposed = false, suspended = false, generation = 0, contextCount = 0;
  let pendingUnlock = null, pendingSuspend = null;
  let engine = null, solar = null;
  let warp = null, warpStarts = 0, warpRequest = 0, warpSuspendTimer = null;
  let engineStarts = 0, solarStarts = 0, maxVoices = 0;
  let thrustMagnitude = 0, solarTarget = null;

  function active() {
    return !disposed && !captureMode && !suspended && !!graph && settings.enabled && settings.volume > 0 && context?.state === 'running';
  }
  function getState() {
    return Object.freeze({ ...settings, active: !!active(), captureMode,
      contextState: disposed ? 'disposed' : context?.state ?? 'uninitialized', contextCount,
      needsGesture: !captureMode && !disposed && settings.enabled && settings.volume > 0 && !active(),
      activeVoices: voices.size, maxVoices, pendingVoices: [...voices].filter(voice => voice.pending).length,
      cueCounts: Object.freeze({ ...counts }),
      warp: Object.freeze({ active: !!warp && !warp.stopping, sources: warp?.sources.size ?? 0, starts: warpStarts }),
      engine: Object.freeze({ active: !!engine, sources: engine?.sources.size ?? 0, targetGain: engine && !engine.stopping ? thrustMagnitude : 0, starts: engineStarts }),
      solar: Object.freeze({ active: !!solar, sources: solar?.sources.size ?? 0, targetGain: solar && !solar.stopping ? solar.intensity : 0,
        starts: solarStarts, runId: solar?.runId ?? null, type: solar?.type ?? null,
        frequency: solar?.frequency ?? 0 }),
    });
  }
  function notify() { const state = getState(); for (const listener of listeners) listener(state); }
  function persist() {
    try {
      if (saveSettings) saveSettings({ ...settings });
      else globalThis.localStorage?.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(settings));
    } catch { /* Storage restrictions do not disable the in-memory controls. */ }
  }
  function smooth(param, value, seconds = .030, force = false) {
    if (!context || (!force && paramTargets.get(param) === value)) return;
    paramTargets.set(param, value);
    const now = context.currentTime;
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
    else { param.cancelScheduledValues(now); param.setValueAtTime(param.value, now); }
    if (seconds > 0) param.linearRampToValueAtTime(value, now + seconds);
    else param.setValueAtTime(value, now);
  }
  function disconnect(node) { try { node.disconnect(); } catch { /* Already disconnected. */ } }
  function stop(source, at) { try { source.stop(at); } catch { /* Already stopped. */ } }
  function clearTimer(timer) { if (timer !== null && timer !== undefined) clearTimeout(timer); }

  function makeGraph() {
    const master = context.createGain(); master.gain.value = 0;
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -12; compressor.ratio.value = 4;
    compressor.attack.value = .006; compressor.release.value = .160;
    const cues = context.createGain(), engineBus = context.createGain(), solarBus = context.createGain();
    cues.gain.value = 1; engineBus.gain.value = .20; solarBus.gain.value = .18;
    for (const bus of [cues, engineBus, solarBus]) bus.connect(master);
    master.connect(compressor); compressor.connect(context.destination);
    graph = { master, compressor, cues, engineBus, solarBus };
    noiseBuffer = context.createBuffer(1, Math.max(1, Math.round(context.sampleRate)), context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let seed = 0x51f15e;
    for (let i = 0; i < data.length; i++) {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      data[i] = ((seed >>> 0) / 4294967296) * 2 - 1;
    }
    // Crossfade the seam, keeping the fixed-seed buffer bounded by [-1, 1].
    const seam = Math.min(256, Math.floor(data.length / 2));
    for (let i = 0; i < seam; i++) {
      const t = i / seam;
      data[data.length - seam + i] = data[data.length - seam + i] * (1 - t) + data[i] * t;
    }
    context.onstatechange = () => {
      if (disposed) return;
      if (context.state !== 'running') clearSounds(0);
      applyMaster(); notify();
    };
  }
  function applyMaster() { if (graph) smooth(graph.master.gain, active() ? .85 * settings.volume / 100 : 0); }

  function cleanupVoice(voice) {
    if (!voices.has(voice)) return;
    clearTimer(voice.timer);
    for (const source of voice.sources) { source.onended = null; stop(source, context.currentTime); disconnect(source); }
    for (const node of voice.nodes) disconnect(node);
    voice.sources.clear(); voices.delete(voice);
    if (voice === warp) warp = null;
    const pending = voice.pending;
    if (pending && pending.generation === generation && active()) playCue(pending.name, pending.options);
  }
  function cleanupLoop(loop) {
    if (!loop) return;
    clearTimer(loop.timer); clearTimer(loop.idleTimer);
    for (const source of loop.sources) { source.onended = null; stop(source, context.currentTime); disconnect(source); }
    for (const node of loop.nodes) disconnect(node);
    loop.sources.clear();
    if (engine === loop) engine = null;
    if (solar === loop) solar = null;
  }
  function fadeLoop(loop, seconds) {
    if (!loop) return;
    if (!seconds) { cleanupLoop(loop); return; }
    if (loop.stopping) return;
    loop.stopping = true; clearTimer(loop.idleTimer);
    smooth(loop.gain.gain, 0, seconds, true);
    for (const source of loop.sources) stop(source, context.currentTime + seconds);
    loop.timer = setTimeout(() => cleanupLoop(loop), Math.ceil(seconds * 1000) + 20);
  }
  function fadeVoice(voice, fade) {
    voice.pending = null;
    if (!fade) return cleanupVoice(voice);
    voice.stopping = true;
    smooth(voice.gain.gain, 0, fade, true);
    for (const source of voice.sources) stop(source, context.currentTime + fade);
    clearTimer(voice.timer);
    voice.timer = setTimeout(() => cleanupVoice(voice), Math.ceil(fade * 1000) + 20);
  }
  function clearSounds(fade = 0) {
    warpRequest++;
    clearTimer(warpSuspendTimer); warpSuspendTimer = null;
    for (const voice of [...voices]) fadeVoice(voice, fade);
    fadeLoop(engine, fade); fadeLoop(solar, fade);
    thrustMagnitude = 0; solarTarget = null;
    cooldowns.clear(); actions.clear();
  }

  // Creation and resume() deliberately occur before this method returns a Promise.
  function unlockFromGesture() {
    clearTimer(warpSuspendTimer); warpSuspendTimer = null;
    if (disposed || captureMode || !settings.enabled || settings.volume === 0) return Promise.resolve(false);
    suspended = false;
    const currentGeneration = generation;
    const previousAttempt = pendingUnlock;
    const attempt = { generation: currentGeneration, promise: null };
    pendingUnlock = attempt;
    const isCurrent = () => pendingUnlock === attempt && currentGeneration === generation && !disposed && !suspended;
    try {
      if (!context) {
        const create = contextFactory ?? createAudioContext;
        context = create(); contextCount++; makeGraph();
      }
      const priorSuspend = pendingSuspend;
      // A browser may leave a non-gesture resume pending indefinitely. Every new
      // activation must issue its own synchronous request while that gesture lasts.
      const resumed = context.state === 'running' && !priorSuspend && !previousAttempt ? undefined : context.resume?.();
      const promise = Promise.resolve(resumed).then(() => priorSuspend).then(() => {
        // suspend() can settle after an immediate restore gesture. Wait for that
        // operation before making the final state decision; never revive a newer mute.
        if (!isCurrent()) return;
        if (context.state !== 'running') return context.resume?.();
      }).then(() => {
        if (!isCurrent()) return false;
        applyMaster(); notify(); return !!active();
      }, () => {
        if (isCurrent()) { clearSounds(0); applyMaster(); notify(); }
        return false;
      }).finally(() => { if (pendingUnlock === attempt) pendingUnlock = null; });
      attempt.promise = promise; return promise;
    } catch {
      if (pendingUnlock === attempt) pendingUnlock = null;
      if (context && !graph) {
        try { Promise.resolve(context.close?.()).catch(() => {}); } catch { /* Incomplete graph stays silent. */ }
      }
      applyMaster(); notify(); return Promise.resolve(false);
    }
  }

  function setEnabled(enabled) {
    if (disposed || typeof enabled !== 'boolean') return;
    settings.enabled = enabled;
    if (enabled && settings.volume === 0) settings.volume = 30;
    if (!enabled) { generation++; clearSounds(.030); }
    persist(); applyMaster(); notify();
  }
  function setVolume(value) {
    if (disposed || !Number.isFinite(value)) return;
    settings.volume = Math.round(clamp(value, 0, 100));
    if (settings.volume === 0) { generation++; clearSounds(.030); }
    persist(); applyMaster(); notify();
  }

  function addVoiceSource(voice, source, destination, startAt, endAt) {
    voice.sources.add(source); source.connect(destination);
    source.onended = () => { disconnect(source); voice.sources.delete(source); if (!voice.sources.size) cleanupVoice(voice); };
    source.start(startAt); source.stop(endAt);
  }
  function noteEnvelope(gain, start, duration, peak) {
    gain.value = 0;
    gain.setValueAtTime(0, start);
    gain.linearRampToValueAtTime(peak, start + Math.min(.008, duration / 4));
    gain.setValueAtTime(peak, start + Math.max(.008, duration - .040));
    gain.linearRampToValueAtTime(0, start + duration);
  }

  // One voice on the existing bus. Schedule all stages against a single audio
  // clock sample, including gates that may fall between two rendered frames.
  // The existing arrival cue stays conditional on the final safety check.
  function scheduleWarp({ view, gates = [] }) {
    if (warp?.stopping) cleanupVoice(warp);
    if (!active() || voices.size >= 3 || warp) return false;
    const now = context.currentTime;
    const free = view === 4;
    const { tunnel, brake, arrival, freeLaunch, freeArrival } = WARP_TIMES;
    const launch = free ? freeLaunch : WARP_TIMES.launch;
    const output = context.createGain(); output.connect(graph.cues);
    const voice = { sources: new Set(), nodes: [output], gain: output, priority: 3, timer: null, pending: null };
    warp = voice; voices.add(voice); warpStarts++;
    maxVoices = Math.max(maxVoices, voices.size);

    function sound(start, end, from, to, level, attack, release, air = false) {
      const source = air ? context.createBufferSource() : context.createOscillator();
      const envelope = context.createGain();
      voice.nodes.push(envelope); envelope.connect(output);
      let target = envelope;
      if (air) {
        source.buffer = noiseBuffer; source.loop = true;
        target = context.createBiquadFilter(); target.type = 'bandpass'; target.Q.value = .8;
        target.connect(envelope); voice.nodes.push(target);
      }
      const pitch = air ? target.frequency : source.frequency;
      pitch.setValueAtTime(from, now + start);
      if (to !== from) pitch.linearRampToValueAtTime(to, now + end);
      envelope.gain.setValueAtTime(0, now + start);
      envelope.gain.linearRampToValueAtTime(level, now + start + attack);
      envelope.gain.setValueAtTime(level, now + end - release);
      envelope.gain.linearRampToValueAtTime(0, now + end);
      addVoiceSource(voice, source, target, now + start, now + end);
      return pitch;
    }
    for (const hz of [82.41, 123.47, 164.81, 246.94]) {
      sound(0, launch, hz, hz * 2 ** (3 / 12), .062, launch - .05, .05);
    }
    sound(0, launch, 180, 2000, .055, launch - .05, .05, true);
    sound(launch, launch + .42, 110, 38, .157, .012, .36);
    sound(launch, launch + .60, 1900, 320, .122, .025, .54, true);
    if (!free) {
      const slow = arrival - brake;
      for (const hz of [55, 82.5]) {
        const pitch = sound(tunnel, arrival, hz, hz, .06, .08, slow);
        pitch.setValueAtTime(hz, now + brake);
        pitch.linearRampToValueAtTime(hz * .6, now + arrival);
      }
      sound(tunnel, arrival, 460, 170, .12, .08, slow, true);
      for (const [i, gate] of gates.entries()) {
        const hz = gate.hz ?? GATE_HZ[GATE_HZ.length - gates.length + i];
        sound(gate.time, gate.time + .2, hz, hz, .055, .008, .16);
      }
      sound(brake, arrival, 420, 150, .052, .03, .48);
    }
    voice.timer = setTimeout(() => cleanupVoice(voice), 1000 * (free ? freeArrival : arrival) + 40);
    return true;
  }
  function startWarp(options = {}) {
    if (options.reducedMotion || options.skipped || disposed) return false;
    if (active()) return scheduleWarp(options);
    // Some browsers complete gesture resume after the first transit frame.
    // Ignore that resolution if the request has already ended.
    if (!pendingUnlock) return false;
    const request = ++warpRequest;
    pendingUnlock.promise.then(ready => {
      if (ready && request === warpRequest) scheduleWarp(options);
    });
    return true;
  }
  function stopWarp({ suspend: pause = false } = {}) {
    warpRequest++;
    clearTimer(warpSuspendTimer); warpSuspendTimer = null;
    if (warp && !warp.stopping) fadeVoice(warp, .08);
    if (pause && context && !disposed) {
      if (warp) warpSuspendTimer = setTimeout(suspend, 80);
      else suspend();
    }
  }
  function risingIntroPad(voice, output, start, rise) {
    // Filtered low fifths and breath open up into the app's existing E–B cue.
    // Use the same bounded voices, master volume and mute/suspend cleanup as
    // every other effect; there are no separate contexts or downloaded sounds.
    const ramp = (parameter, value, at) => {
      if (parameter.exponentialRampToValueAtTime) parameter.exponentialRampToValueAtTime(value, at);
      else parameter.linearRampToValueAtTime(value, at);
    };
    const filter = context.createBiquadFilter(); filter.type = 'lowpass'; filter.Q.value = .8;
    filter.frequency.setValueAtTime(160, start); ramp(filter.frequency, 2600, start + rise);
    const pad = context.createGain();
    pad.gain.setValueAtTime(.0001, start);
    ramp(pad.gain, .075, start + rise * .85);
    ramp(pad.gain, .0008, start + rise + .35);
    voice.nodes.push(filter, pad); filter.connect(pad); pad.connect(output);
    for (const [frequency, type, detune] of [[82.41, 'sawtooth', -6], [123.47, 'sawtooth', 5], [164.81, 'triangle', 0], [246.94, 'triangle', 4]]) {
      const oscillator = context.createOscillator(); oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency * Math.pow(2, detune / 1200), start);
      addVoiceSource(voice, oscillator, filter, start, start + rise + .45);
    }
    const noise = context.createBufferSource(); noise.buffer = noiseBuffer; noise.loop = true;
    const band = context.createBiquadFilter(); band.type = 'bandpass'; band.Q.value = 1.2;
    band.frequency.setValueAtTime(300, start); ramp(band.frequency, 3200, start + rise);
    const air = context.createGain(); air.gain.setValueAtTime(.0001, start);
    ramp(air.gain, .025, start + rise * .8);
    ramp(air.gain, .0005, start + rise + .25);
    voice.nodes.push(band, air); band.connect(air); air.connect(output);
    addVoiceSource(voice, noise, band, start, start + rise + .25);
  }
  function playCue(name, options = {}) {
    const rise = name === 'startup' && Object.hasOwn(INTRO_RISE, options.introRoute) ? INTRO_RISE[options.introRoute] : 0;
    const definition = rise ? { duration: rise + .45, peak: CUES.startup.peak,
      notes: [[329.628, rise - .12, .145], [493.883, rise - .03, .160]] } : CUES[name];
    if (!definition || !active()) return false;
    const now = context.currentTime;
    if (now - (cooldowns.get(name) ?? -Infinity) < .070) return false;
    const actionKey = options.actionId === undefined ? null : String(options.actionId);
    if (actionKey !== null && actions.has(actionKey)) return false;
    const priority = Number.isFinite(options.priority) ? options.priority : PRIORITIES[name] ?? 2;
    if (voices.size >= 3) {
      if (priority < 3) return false;
      const victim = [...voices].filter(voice => !voice.pending && voice.priority < priority)
        .sort((a, b) => a.priority - b.priority)[0];
      if (!victim) return false;
      victim.pending = { name, options, generation };
      smooth(victim.gain.gain, 0, .012, true);
      for (const source of victim.sources) stop(source, now + .012);
      clearTimer(victim.timer); victim.timer = setTimeout(() => cleanupVoice(victim), 20);
      return true;
    }
    cooldowns.set(name, now);
    if (actionKey !== null) { actions.set(actionKey, true); if (actions.size > 64) actions.delete(actions.keys().next().value); }
    const output = context.createGain(); output.gain.value = 1; output.connect(graph.cues);
    const voice = { sources: new Set(), nodes: [output], gain: output, priority, timer: null, pending: null,
      introEndsAt: rise ? now + definition.duration : 0 };
    voices.add(voice); maxVoices = Math.max(maxVoices, voices.size); counts[name]++;
    // Notes overlap briefly; normalize their sum as well as chords to the cue peak.
    const level = definition.peak / (definition.chord || definition.notes.length > 1 ? 2 : 1) * (definition.noise ? .8 : 1);
    for (const [frequency, offset, duration, type = 'sine', endFrequency] of definition.notes) {
      const oscillator = context.createOscillator(); oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, now + offset);
      if (endFrequency) oscillator.frequency.linearRampToValueAtTime(endFrequency, now + offset + duration);
      const envelope = context.createGain(); voice.nodes.push(envelope);
      noteEnvelope(envelope.gain, now + offset, duration, level); envelope.connect(output);
      addVoiceSource(voice, oscillator, envelope, now + offset, now + offset + duration);
    }
    if (rise) risingIntroPad(voice, output, now, rise);
    if (definition.noise) {
      const source = context.createBufferSource(); source.buffer = noiseBuffer;
      const filter = context.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 650; filter.Q.value = .7;
      const envelope = context.createGain(); noteEnvelope(envelope.gain, now, definition.duration, .02);
      voice.nodes.push(filter, envelope); filter.connect(envelope); envelope.connect(output);
      addVoiceSource(voice, source, filter, now, now + definition.duration);
    }
    voice.timer = setTimeout(() => cleanupVoice(voice), Math.ceil(definition.duration * 1000) + 40);
    return true;
  }

  function playIntroCue(route) {
    if (!Object.hasOwn(INTRO_RISE, route)) return false;
    return playCue('startup', { introRoute: route });
  }
  // Allows the survey handoff to finish the chosen entrance sound before
  // suspending the shared flight audio context, without delaying its UI.
  function introCueRemaining() {
    if (!active()) return 0;
    return Math.max(0, ...[...voices].map(voice => (voice.introEndsAt - context.currentTime) * 1000));
  }

  function createLoop(kind) {
    const gain = context.createGain(); gain.gain.value = 0;
    const filter = context.createBiquadFilter(); filter.type = kind === 'engine' ? 'lowpass' : 'bandpass'; filter.Q.value = .7;
    filter.frequency.value = kind === 'engine' ? 320 : 650;
    const noiseGain = context.createGain(); noiseGain.gain.value = .7;
    const toneGain = context.createGain(); toneGain.gain.value = .3;
    const noise = context.createBufferSource(); noise.buffer = noiseBuffer; noise.loop = true;
    const tone = context.createOscillator(); tone.type = 'sine'; tone.frequency.value = kind === 'engine' ? 100 : 440;
    noise.connect(noiseGain); noiseGain.connect(filter); tone.connect(toneGain); toneGain.connect(filter);
    filter.connect(gain); gain.connect(kind === 'engine' ? graph.engineBus : graph.solarBus);
    const loop = { sources: new Set([noise, tone]), nodes: [gain, filter, noiseGain, toneGain], gain, filter, tone,
      timer: null, idleTimer: null, stopping: false, intensity: 0, runId: null, type: null, frequency: 0 };
    for (const source of loop.sources) {
      source.onended = () => { disconnect(source); loop.sources.delete(source); if (!loop.sources.size) cleanupLoop(loop); };
      source.start();
    }
    return loop;
  }
  function setThrust(input = {}) {
    const allowed = active() && [1, 2, 3].includes(input.mode) && !input.parked && !input.anchored && !input.recovered;
    const axis = value => Number.isFinite(value) ? clamp(value, -1, 1) : 0;
    const magnitude = allowed ? Math.min(1, Math.hypot(axis(input.forward), .7 * axis(input.lift), .35 * axis(input.turn))) : 0;
    thrustMagnitude = magnitude;
    if (magnitude > 0) {
      if (!engine) { engine = createLoop('engine'); engineStarts++; }
      if (engine.stopping) return;
      clearTimer(engine.idleTimer); engine.idleTimer = null;
      smooth(engine.gain.gain, magnitude, .080);
      smooth(engine.filter.frequency, 320 + 430 * magnitude, .080);
      smooth(engine.tone.frequency, 100 + 90 * magnitude, .080);
    } else if (engine && !engine.stopping) {
      smooth(engine.gain.gain, 0, .140);
      if (engine.idleTimer === null) {
        const idle = engine;
        idle.idleTimer = setTimeout(() => { if (engine === idle && thrustMagnitude === 0) cleanupLoop(idle); }, 350);
      }
    }
  }
  function setSolarDemo(input = {}) {
    // Copy primitives: solar-activity intentionally reuses its mutable sample.
    solarTarget = { runId: input.runId, type: input.type, phase: input.phase,
      intensity: clamp(input.intensity), progress: clamp(input.progress), audible: !!input.audible };
    const valid = active() && solarTarget.audible && solarTarget.runId !== undefined && solarTarget.runId !== null &&
      ['flare', 'cme'].includes(solarTarget.type) && ['rise', 'peak', 'fade'].includes(solarTarget.phase);
    if (!valid) { fadeLoop(solar, .080); return; }
    if (solar && (solar.runId !== solarTarget.runId || solar.type !== solarTarget.type)) fadeLoop(solar, .025);
    if (solar?.stopping) return;
    if (!solar) {
      solar = createLoop('solar'); solarStarts++;
      solar.runId = solarTarget.runId; solar.type = solarTarget.type;
    }
    solar.intensity = solarTarget.intensity;
    solar.frequency = solarTarget.type === 'flare' ? 650 + 600 * solarTarget.intensity : 240 + 360 * solarTarget.progress;
    smooth(solar.gain.gain, solar.intensity, .030);
    smooth(solar.filter.frequency, solar.frequency, .030);
    smooth(solar.tone.frequency, solarTarget.type === 'flare' ? 440 + 150 * solarTarget.intensity : 120 + 70 * solarTarget.progress, .030);
  }
  function reset() {
    generation++; clearSounds(0); applyMaster(); notify();
  }
  function suspend() {
    generation++; suspended = true; clearSounds(0); applyMaster();
    try {
      const operation = Promise.resolve(context?.suspend?.()).catch(() => {});
      pendingSuspend = operation;
      operation.finally(() => { if (pendingSuspend === operation) pendingSuspend = null; });
    } catch { /* Visual app continues. */ }
    notify();
  }
  function resume() {
    // Page restoration may retry an existing context, but cannot create one.
    if (!context || !settings.enabled || settings.volume === 0 || captureMode || disposed) return Promise.resolve(false);
    return unlockFromGesture();
  }
  function dispose() {
    if (disposed) return;
    generation++; suspended = true; clearSounds(0); disposed = true;
    if (context) {
      context.onstatechange = null;
      if (graph) for (const node of Object.values(graph)) disconnect(node);
      try { Promise.resolve(context.close?.()).catch(() => {}); } catch { /* Already closed. */ }
    }
    graph = null; noiseBuffer = null; notify(); listeners.clear();
  }
  return {
    get settings() { return Object.freeze({ ...settings }); }, get state() { return getState(); }, getState,
    subscribe(listener) { listeners.add(listener); listener(getState()); return () => listeners.delete(listener); },
    wakeWarp: unlockFromGesture, startWarp, stopWarp,
    unlockFromGesture, setEnabled, setVolume, playCue, playIntroCue, introCueRemaining, setThrust, setSolarDemo, suspend, resume, reset, dispose,
  };
}

// The lesson owns a separate lifetime while flight is suspended.
function createAudioContext(){
  const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if(!AC)throw Error('Web Audio unavailable');
  return new AC();
}

// 합성음(가설 재현): 실제 녹음이 아니라 Web Audio로 만든 소리. 처음에는 꺼져 있고, 단추를 눌러야 켠다.
export function createVenusProbeAudio() {
  let ctx = null, master = null, bed = null, bedFilter = null, bedGain = null, on = false, stage = 'intro';
  function ensure() {
    if (ctx) return ctx;
    try{ctx=createAudioContext()}catch{return null}
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    // 갈색 잡음 한 덩이를 돌려 바람 바탕음으로 쓴다.
    const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
    bed = ctx.createBufferSource(); bed.buffer = buf; bed.loop = true;
    bedFilter = ctx.createBiquadFilter(); bedFilter.type = 'lowpass'; bedFilter.frequency.value = 500;
    bedGain = ctx.createGain(); bedGain.gain.value = 0;
    bed.connect(bedFilter).connect(bedGain).connect(master);
    bed.start();
    return ctx;
  }
  function level() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const map = { balloon: [0.22, 380], descent: [0.32, 260], surface: [0.08, 300], entry: [0.4, 900] };
    const [g, f] = map[stage] ?? [0, 400];
    bedGain.gain.setTargetAtTime(g, t, 0.6);
    bedFilter.frequency.setTargetAtTime(f, t, 0.6);
  }
  return {
    dispose(){on=false;bed?.stop();ctx?.close().catch(()=>{});},
    pause(hidden){if(ctx&&on)(hidden?ctx.suspend():ctx.resume()).catch(()=>{});},
    unlock() { /* 첫 누름에서 만들어 두면 모바일에서도 뒤에 켤 수 있다 */ if (on) ensure()?.resume(); },
    enable(v) {
      on = v; const c = ensure(); if (!c) return false;
      c.resume().catch(()=>{});
      master.gain.setTargetAtTime(v ? 0.8 : 0, c.currentTime, 0.2);
      level(); return true;
    },
    setStage(s) { stage = s; level(); },
    wind(seconds) {
      if (!on || !ctx) return;
      const t = ctx.currentTime;
      bedGain.gain.cancelScheduledValues(t);
      bedGain.gain.setTargetAtTime(0.5, t, 0.3);
      bedFilter.frequency.setTargetAtTime(420, t, 0.3);
      // 초속 0.6 m의 느린 바람: 천천히 오르내리는 세기
      for (let k = 0; k < Math.max(2, seconds); k += 1.3) bedGain.gain.setTargetAtTime(0.32 + 0.22 * Math.sin(k * 1.7), t + k, 0.5);
      bedGain.gain.setTargetAtTime(0.08, t + Math.max(2, seconds), 0.8);
    },
    blip(kind) {
      if (!on || !ctx) return;
      const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
      const f = { record: [660, 990], done: [520, 780], land: [180, 120], end: [440, 220] }[kind] ?? [600, 600];
      o.type = kind === 'land' ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(f[0], t); o.frequency.exponentialRampToValueAtTime(f[1], t + 0.25);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'end' ? 1.4 : 0.35));
      o.connect(g).connect(master); o.start(t); o.stop(t + 1.5);
    },
  };
}
