// Selective, single-owner map lifecycle. Standard is always the fallback;
// superseded requests may complete but cannot overwrite the current material.
export function europaEffectiveQuality(quality, { mobile = false, maxTextureSize = 4096 } = {}) {
  if (quality === 'ultra' && !mobile && maxTextureSize >= 4096) return 'ultra';
  if (quality !== 'standard' && maxTextureSize >= 2048) return 'high';
  return 'standard';
}

export function createEuropaSurface({ material, load, release, onChange = () => {} }) {
  const maps = new Map(), pending = new Map();
  let requested = 'standard', desired = 'standard', effective = null;
  let generation = 0, started = false, loading = false, error = null, task = null;
  const snapshot = () => ({
    requestedQuality: requested, targetQuality: desired, effectiveQuality: effective,
    ready: !!material.map, pending: loading, error,
    standard: maps.has('standard'), retained: [...maps.keys()],
    mapRevision: 'europa-usgs-ivo-v021-20261202',
  });
  function notify() { onChange(snapshot()); }
  function apply(tier) {
    const map = maps.get(tier) ?? null;
    if (!map) return false;
    if (material.map !== map) {
      material.map = map;
      material.color.setHex(0xffffff);
      material.needsUpdate = true;
    }
    effective = tier;
    return true;
  }
  function trim() {
    for (const [tier, map] of maps) {
      if (tier === 'standard' || tier === desired || map === material.map) continue;
      maps.delete(tier);
      release(tier, map);
    }
  }
  function ensure(tier) {
    if (maps.has(tier)) return Promise.resolve(maps.get(tier));
    if (pending.has(tier)) return pending.get(tier);
    const promise = Promise.resolve().then(() => load(tier)).then(map => {
      if (tier !== 'standard' && desired !== tier) {
        release(tier, map);
        return null;
      }
      maps.set(tier, map);
      return map;
    }).finally(() => pending.delete(tier));
    pending.set(tier, promise);
    return promise;
  }
  function request(quality = 'standard', caps = {}, { retry = false } = {}) {
    const next = europaEffectiveQuality(quality, caps);
    const requestChanged = requested !== quality;
    requested = quality;
    if (started && desired === next && !retry) {
      if (requestChanged) notify();
      return task ?? Promise.resolve(snapshot());
    }
    started = true;
    desired = next;
    const token = ++generation;
    error = null;
    loading = true;
    if (!apply(desired)) apply('standard');
    trim();
    notify();
    task = (async () => {
      let baseError = false;
      try { await ensure('standard'); } catch { baseError = true; }
      if (generation !== token) return snapshot();
      if (maps.has('standard') && !maps.has(desired)) apply('standard');
      if (desired === 'standard') {
        if (!apply('standard')) error = 'standard';
      } else {
        try {
          const map = await ensure(next);
          if (generation !== token) return snapshot();
          if (map) apply(next);
          else if (!material.map) error = 'standard';
        } catch {
          if (generation !== token) return snapshot();
          error = baseError && !material.map ? 'standard' : 'detail';
        }
      }
      if (generation === token) {
        trim();
        loading = false;
        notify();
      }
      return snapshot();
    })();
    return task;
  }
  return { request, getState: snapshot };
}
