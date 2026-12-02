// TextureStore：按需加载、颜色空间、缓存、释放、异步防串台
import * as THREE from 'three';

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
  const url = urlFor(id, quality, ext);
  if (!cache.has(url)) {
    cache.set(url, new Promise((resolve, reject) => {
      loader.load(url,
        (t) => resolve(applyCommon(t, srgb, id)),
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
  cache.delete(url);
  promise.then(map => { if (map === texture) map.dispose(); }).catch(() => {});
}

/* 释放不在 keep 列表中的已完成纹理；pending 请求不误释放 */
export async function prune(keepUrls = []) {
  const keep = new Set(keepUrls);
  for (const [url, p] of [...cache.entries()]) {
    if (keep.has(url)) continue;
    let done = false;
    p.then(() => { done = true; }, () => { done = true; });
    // 已完成的才释放；未完成的等它落地后再判断
    p.then((t) => {
      if (!keep.has(url)) { t.dispose(); cache.delete(url); }
    }, () => cache.delete(url));
    void done;
  }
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
  const urls = [];
  for (const b of bodies) {
    if (!b.tiers.includes(quality)) continue;
    urls.push(urlFor(b.texStd.startsWith('4k_') || b.texStd.startsWith('8k_') ? b.texStd : b.id === 'earth' ? 'earth_day' : b.texStd, quality));
  }
  return urls;
}
