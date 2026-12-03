// Share the game's existing GPU assets. Upload one visible texture per idle
// slot, without drawing into the intro's canvas or delaying entry readiness.
import { Frustum, Group, Matrix4, Vector3 } from 'three';

export function warmCockpitAssets({ renderer, scene, camera, earth, moon, canWarm }) {
  if (!canWarm()) return;
  const view = camera.clone();
  const earthCenter = earth.getWorldPosition(new Vector3());
  const moonCenter = moon.getWorldPosition(new Vector3());
  // This conservative frustum only chooses assets, never the ship's spawn.
  view.position.copy(earthCenter).lerp(moonCenter, .3);
  view.lookAt(moonCenter);
  view.updateMatrixWorld();
  const frustum = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(
    view.projectionMatrix, view.matrixWorldInverse));
  scene.updateMatrixWorld();
  const geometry = new Group();
  const maps = new Set();
  scene.traverseVisible(object => {
    if ((!object.isMesh && !object.isLine && !object.isPoints) ||
        !object.layers.test(view.layers) || (object.frustumCulled && !frustum.intersectsObject(object))) return;
    // These lightweight views retain the original geometry and material;
    // adding them never changes ownership or transforms in the game scene.
    if (!object.isInstancedMesh && !object.isSkinnedMesh) geometry.add(object.clone(false));
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      for (const texture of [material.map, material.bumpMap, material.alphaMap]) {
        if (texture?.image) maps.add(texture);
      }
    }
  });
  const textures = [...maps];
  const idle = window.requestIdleCallback?.bind(window) ?? (callback => setTimeout(callback, 32));
  // Program variants now see their final base maps. Native rendering remains
  // available on drivers that decline or interrupt background preparation.
  idle(() => {
    if (!canWarm()) return;
    Promise.resolve().then(() => renderer.compileAsync(geometry, view, scene)).catch(() => {});
    function upload() {
      if (!canWarm() || !textures.length) return;
      try { renderer.initTexture(textures.shift()); }
      catch { return; }
      if (textures.length) idle(upload);
    }
    idle(upload);
  });
}
