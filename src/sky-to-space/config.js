// Build-time opt-in, independent of G/R. Unknown disable values fail closed.
export const EFFECT_IDS = Object.freeze(Array.from({length:12},(_,i)=>'E'+String(i+1).padStart(2,'0')));
export function resolveSkyFlags(env = {}) {
  const requested = String(env.VITE_SOLAR_SKY_DISABLE ?? '').split(',').map(v=>v.trim()).filter(Boolean);
  const active = env.VITE_SOLAR_SKY_S === '1' && requested.every(v=>EFFECT_IDS.includes(v));
  const disable = new Set(active ? requested : EFFECT_IDS);
  if(disable.has('E03'))disable.add('E04');
  return {active,mainEarth:active && env.VITE_SOLAR_SKY_MAIN_EARTH === '1' && !['E01','E06','E09'].some(id=>disable.has(id)),
    volume:active && !disable.has('E03') && env.VITE_SOLAR_SKY_VOLUME === '1', disable};
}
export const skyFlags=resolveSkyFlags(import.meta.env ?? {});
