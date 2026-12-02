import { MathUtils } from 'three';

// This is a finite educational replay, not a predicted Europan eruption.
export const EUROPA_HYPOTHESIS_SECONDS = 6;
export const EUROPA_PLUME_HEIGHT = .20;
export const EUROPA_PLUME_LIMIT = 240;
export const EUROPA_PLUME_SEED = 40611;

export const createHypothesisState = () => ({ enabled: false, replay: 'idle', time: 0 });
export function setHypothesis(state, enabled) {
  if (state.enabled === !!enabled) return;
  state.enabled = !!enabled;
  state.replay = 'idle';
  state.time = 0;
}
export function activateHypothesisReplay(state) {
  if (!state.enabled || state.replay === 'running') return false;
  if (state.replay !== 'paused') state.time = 0;
  state.replay = 'running';
  return true;
}
export function pauseHypothesisReplay(state) {
  if (state.replay === 'running') state.replay = 'paused';
}
export function resetHypothesisReplay(state) {
  state.replay = 'idle';
  state.time = 0;
}
export function advanceHypothesis(state, dt, frozen = false) {
  if (frozen || !state.enabled || state.replay !== 'running') return;
  state.time = Math.min(EUROPA_HYPOTHESIS_SECONDS, state.time +
    (Number.isFinite(dt) ? Math.max(0, dt) : 0));
  if (state.time >= EUROPA_HYPOTHESIS_SECONDS - 1e-8) {
    state.time = EUROPA_HYPOTHESIS_SECONDS;
    state.replay = 'complete';
  }
}
export function hypothesisEnvelope(time) {
  if (time <= 0 || time >= EUROPA_HYPOTHESIS_SECONDS) return 0;
  if (time < 1) return MathUtils.smoothstep(time, 0, 1);
  if (time < 3) return 1;
  if (time < 4) return MathUtils.lerp(1,.7,MathUtils.smoothstep(time,3,4));
  if (time < 5) return MathUtils.lerp(.7,.15,MathUtils.smoothstep(time,4,5));
  return .15 * (1-MathUtils.smoothstep(time,5,6));
}
export function europaParticleBudget({ mobile = false, quality = 'high', reduced = false } = {}) {
  if (reduced || quality === 'standard') return mobile ? 72 : 120;
  if (mobile) return quality === 'ultra' ? 120 : 96;
  return quality === 'ultra' ? 240 : 192;
}
function sequence(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
export function createEuropaSamples(seed = EUROPA_PLUME_SEED, count = EUROPA_PLUME_LIMIT) {
  const rand = sequence(seed);
  return Array.from({ length: count }, () => {
    const birth = rand()*3, life = 1.2+1.6*rand();
    const angle = rand()*Math.PI*2, spread = Math.sqrt(rand()) * (.038 + rand()*.064);
    return Object.freeze({ birth, life, angle, spread,
      height: EUROPA_PLUME_HEIGHT * (.60+.60*rand()), brightness: .20 + .65*rand(),
      size: 1 + 1.4*rand() });
  });
}

// Normalized-body coordinates. A non-looping birth window, then each particle
// expires independently, with a hard ceiling at six seconds.
export function sampleEuropaParticle(sample, time, out = {}) {
  const age = (time - sample.birth)/sample.life;
  const envelope = hypothesisEnvelope(time);
  if (age <= 0 || age >= 1 || !envelope) {
    out.opacity = 0;out.height = 0;out.sideA = 0;out.sideB = 0;out.size = sample.size;
    return out;
  }
  const spread = sample.spread * age * (.55+.45*age);
  out.height = sample.height * (.65*age+.35*age*age);
  out.sideA = Math.cos(sample.angle)*spread;
  out.sideB = Math.sin(sample.angle)*spread;
  out.opacity = .48 * sample.brightness * envelope *
    MathUtils.smoothstep(age,0,.12) * (1-MathUtils.smoothstep(age,.48,1));
  out.size = sample.size * (.8+.2*age);
  return out;
}
