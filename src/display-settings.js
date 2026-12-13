export const DISPLAY_KEY = 'movingSolarSystem.display.v1';
const defaults = Object.freeze({
  version: 1, orbitT: true, labelT: true, quality: 'auto', qualityMode: 'auto',
  constellations: false, warpStyle: 'full', volume: 30,
});
const options = {
  quality: ['auto', 'standard', 'high', 'ultra'],
  qualityMode: ['auto', 'sharp', 'fast'],
  warpStyle: ['full', 'simple'],
};

function normalize(fields) {
  const clean = { ...defaults };
  for (const [key, value] of Object.entries(fields ?? {})) {
    if (typeof defaults[key] === 'boolean' && typeof value === 'boolean') clean[key] = value;
    if (Object.hasOwn(options, key) && options[key].includes(value)) clean[key] = value;
    if (key === 'volume' && Number.isInteger(value) && value >= 0 && value <= 100) clean.volume = value;
  }
  return Object.freeze(clean);
}

export function displaySettings(access = () => globalThis.localStorage) {
  let data = defaults, protectedVersion = false;
  try {
    const raw = JSON.parse(access().getItem(DISPLAY_KEY) ?? 'null');
    protectedVersion = raw?.version != null && raw.version !== defaults.version;
    if (!protectedVersion) data = normalize(raw);
  } catch { /* Keep in-memory settings available. */ }
  function save(patch) {
    const next = normalize({ ...data, ...patch });
    if (Object.keys(defaults).every(key => data[key] === next[key])) return;
    data = next;
    if (!protectedVersion) {
      try { access().setItem(DISPLAY_KEY, JSON.stringify(data)); } catch { /* session only */ }
    }
  }
  return { get value() { return data; }, save, reset() { save(defaults); } };
}
