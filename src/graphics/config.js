// Build-time opt-in keeps the existing landing remaster usable on rollback.
const env = import.meta.env ?? {};
const active = env.VITE_SOLAR_GRAPHICS_G === '1';
const names = ['surfaceDetail','contactShade','ssao','cascades','scattering','sunVisibility',
  'flightTrail','nozzleBounce','speedBlur','cloudFlow','cloudVolume','bodyGrade','lightLab'];
const disabled = new Set(String(env.VITE_SOLAR_GRAPHICS_DISABLE ?? '').split(',').map(s=>s.trim()));
const bodies = new Set(String(env.VITE_SOLAR_GRAPHICS_BODIES ?? '').split(',').map(s=>s.trim()).filter(Boolean));
// Higher-cost variants require a dedicated opt-in and device validation.
const advanced = new Set(String(env.VITE_SOLAR_GRAPHICS_ADVANCED ?? '').split(',').map(s=>s.trim()));
export function graphicsEnabled(name, bodyId) {
  return active && names.includes(name) && !disabled.has(name) &&
    (!bodyId || !bodies.size || bodies.has(bodyId)) &&
    (!['ssao','cascades','cloudVolume'].includes(name) || advanced.has(name));
}
export const graphicsActive = active;
