// A preference is durable. Hardware limits, selection and pressure are not.
export function isHandheld({ width = innerWidth, height = innerHeight,
  coarse = matchMedia('(pointer: coarse)').matches } = {}) {
  return coarse || Math.min(width, height) <= 820;
}
export const defaultSurfaceQuality = (handheld = isHandheld()) => handheld ? 'standard' : 'high';
export const maxDpr = (handheld = isHandheld()) => handheld ? 1.5 : 2;
export const rgbaBytes = (width, height, mipmaps = true) =>
  Math.ceil(width * height * 4 * (mipmaps ? 4 / 3 : 1));
export const surfaceBudget = handheld => (handheld ? 128 : 384) * 1024 * 1024;

export function resolveQuality(preference, handheld, maxPixels, follow = false) {
  const wanted = preference === 'auto' ? (follow ? 'high' : defaultSurfaceQuality(handheld)) : preference;
  if (wanted === 'ultra' && !handheld && maxPixels >= 8192) return wanted;
  if (wanted !== 'standard' && maxPixels >= 4096) return 'high';
  return 'standard';
}

// The standard maps are already included in occupiedBytes. Reserve new
// resources *before* loading them so concurrent day/night/cloud loads fit.
export function planSurface(cfg, requested, handheld, occupiedBytes) {
  let remaining = surfaceBudget(handheld) - occupiedBytes;
  return [cfg.texStd, cfg.night, cfg.clouds].filter(Boolean).map(id => {
    const candidates = requested === 'ultra' && !handheld ? ['ultra', 'high']
      : requested !== 'standard' ? ['high'] : [];
    for (const quality of candidates) {
      if (!cfg.tiers.includes(quality)) continue;
      const width = quality === 'ultra' ? 8192 : 4096;
      const bytes = rgbaBytes(width, width / 2);
      if (bytes > remaining) continue;
      remaining -= bytes;
      return { id, quality, bytes };
    }
    return { id, quality: 'standard', bytes: 0 };
  });
}
