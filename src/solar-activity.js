import { MathUtils, Vector3 } from 'three';

const DEFAULT_SEED = 20261201;
const FLARE_DURATION = 4;
const CME_DURATION = 8;
const TIME_EPSILON = 1e-10;
const smooth = value => MathUtils.smoothstep(value, 0, 1);

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function createRegions(seed) {
  const random = seededRandom(seed);
  // The first arch lies near the limb of the initial solar observation view.
  // The second region exposes surface activity in the same hemisphere.
  const locations = [[1.9, .12], [.7, -.2], [-1.4, .28], [3.3, -.3]];
  return locations.map(([longitude, latitude], index) => {
    const lon = longitude + (random() - .5) * .14;
    const lat = latitude + (random() - .5) * .12;
    const centerDir = new Vector3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon));
    const tangent = new Vector3(Math.cos(lon), 0, -Math.sin(lon));
    const halfSpan = MathUtils.degToRad(6 + random() * 8);
    const footpointDirs = [-1, 1].map(side => centerDir.clone().multiplyScalar(Math.cos(halfSpan))
      .addScaledVector(tangent, side * Math.sin(halfSpan)).normalize());
    return {
      id: 'solar-region-' + (index + 1),
      centerDir,
      footpointDirs,
      angularRadius: MathUtils.degToRad(3.5 + random() * 2),
      loopHeightR: .08 + random() * .12,
      flowPhase: random() * Math.PI * 2,
    };
  });
}

// The optional target lets the visual module fill a reusable geometry buffer.
export function prominencePoint(region, s, radius = 1.5, target = new Vector3()) {
  const t = Number.isFinite(s) ? MathUtils.clamp(s, 0, 1) : 0;
  const r = Number.isFinite(radius) && radius > 0 ? radius : 1.5;
  const [a, b] = region.footpointDirs;
  if (t === 0) return target.copy(a).multiplyScalar(r);
  if (t === 1) return target.copy(b).multiplyScalar(r);
  const angle = Math.acos(MathUtils.clamp(a.dot(b), -1, 1));
  const sine = Math.sin(angle);
  if (Math.abs(sine) < 1e-8) target.lerpVectors(a, b, t).normalize();
  else target.copy(a).multiplyScalar(Math.sin((1 - t) * angle) / sine)
    .addScaledVector(b, Math.sin(t * angle) / sine).normalize();
  const height = r * region.loopHeightR * Math.pow(Math.sin(Math.PI * t), 1.3);
  return target.multiplyScalar(r + height);
}

export function createSolarActivity({ seed = DEFAULT_SEED } = {}) {
  const sceneSeed = Number.isFinite(seed) ? seed >>> 0 : DEFAULT_SEED;
  const regions = createRegions(sceneSeed);
  const options = {
    enabled: true,
    surface: true,
    corona: true,
    prominences: true,
    animate: true,
    intensity: 'quiet',
    quality: 'high',
  };
  let time = 0;
  let activeDemo = null;
  let runId = 0;
  const demoState = { type: 'flare', phase: 'rise', intensity: 0, progress: 0, regionIndex: 0, elapsed: 0 };
  const state = { time, options, regions, regionCount: 2, demo: null };

  function sample() {
    state.time = time;
    state.regionCount = options.intensity === 'active' && options.quality !== 'standard' ? 4 : 2;
    state.demo = null;
    if (activeDemo) {
      const elapsed = Math.max(0, time - activeDemo.startTime);
      const duration = activeDemo.type === 'flare' ? FLARE_DURATION : CME_DURATION;
      const riseEnd = activeDemo.type === 'flare' ? .35 : .8;
      const peakEnd = activeDemo.type === 'flare' ? 1.05 : 2;
      let intensity = 0;
      let phase = 'ended';
      if (elapsed + TIME_EPSILON < riseEnd) {
        phase = 'rise';
        intensity = smooth(elapsed / riseEnd);
      } else if (elapsed + TIME_EPSILON < peakEnd) {
        phase = 'peak';
        intensity = 1;
      } else if (elapsed + TIME_EPSILON < duration) {
        phase = 'fade';
        intensity = 1 - smooth((elapsed - peakEnd) / (duration - peakEnd));
      }
      Object.assign(demoState, { runId: activeDemo.runId, type: activeDemo.type, phase, intensity,
        progress: phase === 'ended' ? 1 : MathUtils.clamp(elapsed / duration, 0, 1), regionIndex: activeDemo.regionIndex, elapsed });
      state.demo = demoState;
    }
    return state;
  }

  function setOptions(patch = {}) {
    for (const key of ['enabled', 'surface', 'corona', 'prominences', 'animate']) {
      if (typeof patch[key] === 'boolean') options[key] = patch[key];
    }
    if (['quiet', 'active'].includes(patch.intensity)) options.intensity = patch.intensity;
    if (['standard', 'high', 'ultra'].includes(patch.quality)) options.quality = patch.quality;
    return sample();
  }

  return {
    regions,
    options,
    get time() { return time; },
    get demo() { return sample().demo; },
    setOptions,
    advance(dt, { playing = true, timeScale = 1 } = {}) {
      if (playing && options.animate && Number.isFinite(dt) && dt > 0 &&
          Number.isFinite(timeScale) && timeScale > 0) {
        const nextTime = time + Math.min(dt, .05) * timeScale;
        if (Number.isFinite(nextTime)) time = nextTime;
      }
      return sample();
    },
    seek(t) {
      time = Number.isFinite(t) ? Math.max(0, t) : 0;
      activeDemo = null;
      return sample();
    },
    startDemo(type, regionIndex = 0) {
      if (!['flare', 'cme'].includes(type)) return sample().demo;
      const count = sample().regionCount;
      const region = Number.isFinite(regionIndex) ? MathUtils.clamp(Math.floor(regionIndex), 0, count - 1) : 0;
      activeDemo = { runId: ++runId, type, startTime: time, regionIndex: region };
      return sample().demo;
    },
    stopDemo() {
      activeDemo = null;
      return sample();
    },
    sample,
  };
}
