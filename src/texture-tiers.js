import manifest from './texture-tiers.json' with { type: 'json' };

// Do not fetch a manifest during startup or require a second request on retry.
export function tierUrl(id, target) {
  if (manifest?.schemaVersion !== 1 || !Array.isArray(manifest.images)) return null;
  let best;
  for (const entry of manifest.images) {
    if (entry.id === id && entry.width <= target && entry.width > (best?.width || 0)) best = entry;
  }
  return best?.url ? './' + best.url : null;
}

export function baseTier(id) {
  if (id === 'moon') return null;
  const target = id.startsWith('earth_') ? 1024 : 512;
  return tierUrl(id,target) ? target : null;
}
