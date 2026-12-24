import type {LandingView} from '../core/landing/final';
import type {Rehearsal, ToolStep} from '../core/landing/plan';
// @ts-expect-error The flight's existing JS audio module is not typed.
import {AUDIO_SETTINGS_KEY, validateAudioSettings} from '../../scene-audio.js';

export const LANDING_CUES_URL = '/assets/landing/phase-cues.mp3';
/** Measured intervals in the edited, decoded mono Sound-generated recording. */
export const LANDING_CUES = Object.freeze({
  thruster: [0, 2.48], shield: [2.60, .86], chute: [3.58, 2],
  touchdown: [5.70, .86], release: [6.68, .65],
} as const);
export type LandingCueName = keyof typeof LANDING_CUES;
export type LandingCue = {key: string; name: LandingCueName; gain?: number};
type AudioSettings = {enabled: boolean; volume: number};

export function highLandingCue(steps: readonly ToolStep[], elapsed: number, method: Rehearsal['method']): LandingCue | null {
  const i = Math.floor((elapsed - .65) / 2.3);
  const step = steps[i];
  if (!step) return null;
  const key = 'high-' + i;
  if (step.tool === 'retro') return {key, name: 'thruster'};
  if (step.tool === 'chute') return {key, name: 'chute'};
  // The gas-probe heat shield stays on until its separate final-scene jettison.
  if (step.tool === 'shield' && method !== 'probe' && elapsed >= .65 + i*2.3 + 1.4)
    return {key, name: 'shield'};
  return null;
}

export function finalLandingCue(plan: Rehearsal, view: LandingView): LandingCue | null {
  switch (view.phase) {
    case 'burn': case 'crane-brake': case 'crane-lower':
      return {key: 'final-thrust', name: 'thruster'};
    case 'probe-chute':
      return {key: 'final-chute', name: 'chute'};
    case 'chute':
      // The opening itself already happened in the high scene when indicated.
      return plan.steps.some(step => step.heard && step.tool === 'chute') ? null : {key: 'final-chute', name: 'chute'};
    case 'probe-shield':
      return view.elapsed >= 8 ? {key: 'final-shield', name: 'shield'} : null;
    case 'release':
      return {key: 'final-release', name: 'release'};
    case 'landed': case 'rollout': case 'flyaway':
      return {key: 'final-contact', name: 'touchdown'};
    case 'bounce':
      // This is a brief educational foley cue, not an acoustic physics model.
      return view.bounceIndex <= 3 ? {key: 'bounce-' + view.bounceIndex, name: 'touchdown', gain: .55 ** (view.bounceIndex - 1)} : null;
    case 'stopped':
      return view.bounceIndex === 0 ? {key: 'final-contact', name: 'touchdown'} : null;
    // No ground-impact sound at the wind/pressure target on gas/ice giants.
    default: return null;
  }
}

type Environment = {
  settings: () => AudioSettings;
  hidden: () => boolean;
  capture: () => boolean;
  createContext: () => AudioContext;
  load: (signal: AbortSignal) => Promise<ArrayBuffer>;
  document: EventTarget;
  window: EventTarget;
};

function browserEnvironment(): Environment {
  return {
    settings() {
      try { return validateAudioSettings(JSON.parse(localStorage.getItem(AUDIO_SETTINGS_KEY) ?? 'null')); }
      catch { return {enabled: false, volume: 30}; }
    },
    hidden: () => document.hidden,
    capture() {
      const query = new URLSearchParams(location.search);
      return query.has('capture') || query.has('t');
    },
    createContext() {
      const Context = globalThis.AudioContext ?? (globalThis as typeof globalThis & {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
      if (!Context) throw new Error('Web Audio unavailable');
      return new Context();
    },
    async load(signal) {
      const response = await fetch(LANDING_CUES_URL, {signal});
      if (!response.ok) throw new Error('Landing audio unavailable');
      return response.arrayBuffer();
    },
    document, window,
  };
}

/** Per-landing playback lifetime. All sound is captured sample material; no oscillator,
 * synthetic fallback or playback without the existing flight's explicit opt-in. */
export function createLandingAudio(env = browserEnvironment()) {
  let context: AudioContext | undefined, gain: GainNode | undefined;
  let buffer: AudioBuffer | undefined, source: AudioBufferSourceNode | undefined;
  let disposed = false, finishing = false, listening = false;
  let key: string | null = null, pending: LandingCue | null = null;
  let lastCue: LandingCue | null = null;
  const abort = new AbortController();

  const allowed = () => {
    const settings = env.settings();
    return !disposed && !env.hidden() && !env.capture() && settings.enabled && settings.volume > 0;
  };
  function stop() {
    pending = null; lastCue = null;
    const active = source; source = undefined;
    if (active) {
      active.onended = null;
      try { active.stop(); } catch { /* already ended */ }
      try { active.disconnect(); } catch { /* already disconnected */ }
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true; abort.abort(); stop();
    if (listening) {
      env.document.removeEventListener('visibilitychange', onVisibility);
      env.window.removeEventListener('storage', onSettings);
      env.window.removeEventListener('pagehide', dispose);
      listening = false;
    }
    try { gain?.disconnect(); } catch { /* already disconnected */ }
    try { void context?.close().catch(() => {}); } catch { /* already closed */ }
    context = undefined; gain = undefined; buffer = undefined;
  }
  function onVisibility() {
    if (env.hidden()) {
      if (finishing) dispose(); else stop();
      // Keep the current phase key so the interrupted one shot is not replayed
      // late when the player comes back to the tab.
    } else if (context?.state === 'suspended' && allowed()) {
      // Resume only an existing, gesture-unlocked context. No replay.
      void context.resume().catch(() => {});
    }
  }
  function onSettings() {
    if (!allowed()) {
      if (finishing) dispose(); else stop();
    } else if (gain && context && lastCue) {
      gain.gain.setTargetAtTime(.85 * env.settings().volume / 100 * (lastCue.gain ?? 1), context.currentTime, .02);
    }
  }
  function play(cue: LandingCue) {
    if (!allowed() || !context || context.state !== 'running' || !gain || !buffer) return;
    pending = null;
    try {
      const [offset, duration] = LANDING_CUES[cue.name];
      if (offset + duration > buffer.duration + .02) return;
      const node = context.createBufferSource();
      node.buffer = buffer;
      node.connect(gain);
      gain.gain.value = .85 * env.settings().volume / 100 * (cue.gain ?? 1);
      source = node; lastCue = cue;
      node.onended = () => {
        if (source !== node) return;
        node.disconnect(); source = undefined; lastCue = null;
        if (finishing) dispose();
      };
      node.start(0, offset, duration);
    } catch { stop(); }
  }
  /** Called synchronously from the existing begin button, before awaiting fetch/decode. */
  function unlockFromGesture() {
    if (!allowed() || context) return false;
    try {
      const ctx = env.createContext(); context = ctx;
      gain = ctx.createGain(); gain.connect(ctx.destination);
      const resume = ctx.resume();
      env.document.addEventListener('visibilitychange', onVisibility);
      env.window.addEventListener('storage', onSettings);
      env.window.addEventListener('pagehide', dispose);
      listening = true;
      // Fetch/decode only on an opted-in, non-skipped landing run. Failure
      // does not delay navigation or affect the physics/result.
      void Promise.all([resume, env.load(abort.signal).then(bytes => ctx.decodeAudioData(bytes))])
        .then(([, decoded]) => {
          if (disposed) return;
          buffer = decoded;
          if (pending && allowed()) play(pending);
        }).catch(dispose);
      return true;
    } catch { dispose(); return false; }
  }
  function setCue(cue: LandingCue | null) {
    if (disposed || finishing || (cue?.key ?? null) === key) return;
    key = cue?.key ?? null;
    stop();
    if (!cue || !context || !allowed()) return;
    if (buffer) play(cue); else pending = cue;
  }
  function finish(watched: boolean) {
    // A completed landing may let its already-playing, short impact decay
    // naturally into the record card. Skip, exit and background never do.
    if (watched && allowed() && source && lastCue?.name === 'touchdown') {
      finishing = true; pending = null;
    } else dispose();
  }
  return {unlockFromGesture, setCue, finish, dispose};
}
export type LandingAudio = ReturnType<typeof createLandingAudio>;
