// TextureStore：按需加载、颜色空间、缓存、释放、异步防串台
import * as THREE from 'three';
import { rgbaBytes } from './texture-policy.js';
import { tierUrl, baseTier } from './texture-tiers.js';

const loaded = new Map();

const loader = new THREE.TextureLoader();
const cache = new Map();          // url -> Promise<THREE.Texture>
const pendingTicket = new Map();  // slot -> ticket（快速切换时旧结果不得覆盖当前）
let maxAniso = 8;

export function initTextureStore(renderer) {
  maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
}

export function urlFor(id, quality, ext) {
  if ((id === 'pluto' || id === 'charon') && quality !== 'standard') return `./assets/pluto/2k_${id}.webp`;
  if (id === 'europa' && quality === 'high') return './assets/europa/2k_europa.webp';
  if (id === 'europa' && quality === 'ultra') return './assets/europa/4k_europa.webp';
  if (id === 'enceladus' && ['high', 'ultra'].includes(quality)) return './assets/enceladus/2k_enceladus.webp';
  if (quality === 'ultra' && ['sun','saturn','jupiter'].includes(id)) quality = 'high';
  if (quality === 'high') return `./assets/hires/4k_${id}.jpg`;
  if (quality === 'ultra') return `./assets/hires/8k_${id}.jpg`;
  return `./assets/system/tex/${id}.${ext || 'webp'}`;
}

function applyCommon(tex, srgb, id) {
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAniso;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = ['enceladus', 'europa'].includes(id) ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  return tex;
}

export function get(id, quality = 'standard', { srgb = true, ext } = {}) {
  return requestMap(id, urlFor(id, quality, ext), srgb);
}

export async function getTextureTier(id, size, { srgb = id !== 'earth_clouds' } = {}) {
  const attempted = new Set();
  for (const width of [size, 512, 256]) {
    if (width > size) continue;
    const url = tierUrl(id, width);
    if (!url || attempted.has(url)) continue;
    attempted.add(url);
    try { return await requestMap(id, url, srgb); }
    catch { /* Try a smaller derivative, then let the existing base retry own any error. */ }
  }
  return get(id,'standard',{srgb});
}

function requestMap(id, url, srgb) {
  if (!cache.has(url)) {
    cache.set(url, new Promise((resolve, reject) => {
      loader.load(url,
        (t) => { loaded.set(url, t); resolve(applyCommon(t, srgb, id)); },
        undefined,
        () => { cache.delete(url); reject(new Error('표면 그림을 불러오지 못했습니다: ' + url)); });
    }));
  }
  return cache.get(url);
}

// Europa detail maps have one exclusive owner. Remove the cache entry before
// disposal so a later request gets a new texture, not a disposed shared object.
export function releaseEuropaDetail(quality, texture) {
  if (quality === 'standard') return;
  const url = urlFor('europa', quality);
  const promise = cache.get(url);
  if (!promise) return;
  if (loaded.get(url) === texture) disposeEntry(url, texture);
}

function disposeEntry(url, texture) {
  cache.delete(url);
  loaded.delete(url);
  texture.dispose();
}

// Decoded image estimates, not total GPU memory. Shared assets count once.
export function textureStats() {
  let bytes = 0;
  const seen = new Set();
  for (const texture of loaded.values()) {
    if (seen.has(texture)) continue;
    seen.add(texture);
    const { width = 0, height = 0 } = texture.image ?? {};
    bytes += rgbaBytes(width, height, texture.generateMipmaps);
  }
  return { count: seen.size, bytes };
}

// Pending loads check the latest owners, not a frozen list from an old scene.
// Checking the promise identity also guards retries and overlapping prunes.
export function prune(keepUrls = [], isCandidate = () => true) {
  const pending = [];
  for (const [url, promise] of cache) {
    if (!isCandidate(url)) continue;
    const release = texture => {
      if (cache.get(url) !== promise) return;
      const keep = typeof keepUrls === 'function' ? keepUrls() : keepUrls;
      if (!(keep.has?.(url) ?? keep.includes(url))) disposeEntry(url, texture);
    };
    if (loaded.has(url)) release(loaded.get(url));
    else pending.push(promise.then(release, () => {}));
  }
  return Promise.all(pending);
}

/* 带票据的按需加载：同一 slot 连续切换时，只有最后一次生效 */
export function loadSelected(slot, id, quality, opts) {
  const ticket = Symbol(slot);
  pendingTicket.set(slot, ticket);
  return get(id, quality, opts).then((tex) => {
    if (pendingTicket.get(slot) !== ticket) return null;   // 已被更新的请求取代
    pendingTicket.delete(slot);
    return tex;
  }).catch((err) => {
    if (pendingTicket.get(slot) === ticket) pendingTicket.delete(slot);
    throw err;
  });
}

export function collectUrls(bodies, quality) {
  return bodies.flatMap(cfg => cfg.tiers?.includes(quality)
    ? [cfg.texStd, cfg.night, cfg.clouds].filter(Boolean).map(id => urlFor(id, quality))
    : []);
}

// Shared by the opening scene and the Earth–Moon detail screen. The store,
// not a consumer drawing into a canvas, owns the underlying image.
const basePromises = new Map();
const protectedSources = new Set();
export function isBaseOriginal(url) { return protectedSources.has(url); }
export function getBaseTexture(id) {
  if (!basePromises.has(id)) {
    const tier = baseTier(id);
    const promise = tier ? getTextureTier(id, tier) : get(id,'standard',{srgb:id !== 'earth_clouds'});
    basePromises.set(id,promise);
    promise.then(t => {
      const url = urlFor(id,'standard');
      if (loaded.get(url) === t) protectedSources.add(url);
    }, () => basePromises.delete(id));
  }
  return basePromises.get(id);
}
