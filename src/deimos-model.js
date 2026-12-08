import { Color, Mesh, MeshStandardMaterial, SRGBColorSpace, TextureLoader, Vector3 } from 'three';
import grid from './deimos-shape-grid.json' with { type: 'json' };
import { createPdsGeometry, createPdsShape } from './pds-moon-shape.js';

export const DEIMOS_MAX_RADIUS_KM = grid.maxRadiusKm;
export const DEIMOS_MODEL_VERSION = 'thomas-pds-v2.1-shape-m2deimos-200202:mesh-1';
export const deimosShapeDirection = createPdsShape(grid, grid.radiusUnits);

/** Radius bounds the whole PDS shape, not the mean radius or a marker. */
export function createDeimosGeometry(radius, longitudeSegments = 72, latitudeSegments = 36) {
  return createPdsGeometry(deimosShapeDirection, radius, longitudeSegments, latitudeSegments);
}

export function createDeimosModel(radius, {
  load = (url) => new TextureLoader().loadAsync(url),
  onChange = () => {},
  textureUrl = './assets/deimos/deimos-detail.webp',
} = {}) {
  const low = createDeimosGeometry(radius, 36, 18);
  let high = null;
  function highGeometry() {
    if (!high) {
      high = createDeimosGeometry(radius);
    }
    return high;
  }
  const material = new MeshStandardMaterial({ color: new Color(0xaaa39d), roughness: .98, metalness: 0 });
  const mesh = new Mesh(low, material);
  mesh.name = 'deimos-pds-shape';
  let state = 'idle';
  let near = false;
  let texture = null;
  let disposed = false;
  function loadTexture() {
    if (disposed || state === 'loading' || state === 'ready') return;
    state = 'loading'; onChange();
    Promise.resolve().then(() => load(textureUrl)).then(map => {
      if (disposed) { map.dispose(); return; }
      texture = map;
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = 4;
      state = 'ready';
      material.map = near ? texture : null;
      material.needsUpdate = true;
      onChange();
    }).catch(() => {
      if (!disposed) { state = 'failed'; onChange(); }
    });
  }
  const position = new Vector3(), cameraPos = new Vector3();
  return {
    mesh, version: DEIMOS_MODEL_VERSION, radius,
    get ready() { return near && state === 'ready'; },
    get state() { return state; },
    get lod() { return near ? 'high' : 'low'; },
    update(camera, height) {
      mesh.getWorldPosition(position);
      camera.getWorldPosition(cameraPos);
      const distance = Math.max(radius, cameraPos.distanceTo(position));
      const diameter = height * radius * Math.abs(camera.projectionMatrix.elements[5]) / distance;
      const nextNear = near ? diameter >= 22 : diameter >= 42;
      if (nextNear !== near) {
        near = nextNear;
        mesh.geometry = near ? highGeometry() : low;
        material.map = near ? texture : null;
        material.needsUpdate = true;
        onChange();
      }
      if (near && state === 'idle') loadTexture();
    },
    retry: loadTexture,
    dispose() {
      disposed = true;
      low.dispose(); high?.dispose(); material.dispose(); texture?.dispose();
    },
  };
}
