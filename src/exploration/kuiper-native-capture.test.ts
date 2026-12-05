// @ts-expect-error The Vitest worker has Node's fs; the browser tsconfig excludes Node types.
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { disposeObject, measureArrokothGeometry } from './kuiper-render';
import { captureArrokothFlight, arrokothCaptureSize, type ArrokothFlightCaptureOptions } from './kuiper-native-capture';
import { evidencePair } from '../kuiper-data.js';

async function realModel(lod: 'low' | 'high') {
  // The test measures the original asset's geometry and marker nodes. Texture
  // decoding is unnecessary in Node and the original asset stays untouched.
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }));
  try {
    const bytes = await readFile(`public/exploration/kuiper/models/arrokoth-${lod}.glb`);
    return (await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')).scene;
  } finally { vi.unstubAllGlobals(); }
}

function perspective(center: THREE.Vector3, eye: THREE.Vector3, aspect = 16 / 9, fov = 50) {
  const camera = new THREE.PerspectiveCamera(fov, aspect, .002, 3000);
  camera.position.copy(center).add(eye);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  return camera;
}

function viewFor(model: THREE.Object3D, center: THREE.Vector3, view: 'end' | 'side', width: number, height: number) {
  const aspect = width / height;
  const eye = view === 'end' ? new THREE.Vector3(.075, 0, 0) : new THREE.Vector3(0, 0, .075);
  // Portrait needs a wider vertical FOV to contain the same physical
  // silhouette. End-on is narrower than side-on and admits more zoom.
  const fov = aspect < 1 ? view === 'end' ? 80 : 110 : 50;
  const camera = perspective(center, eye, aspect, fov);
  return { camera, result: measureArrokothGeometry({ model, camera, center, width, height }) };
}

describe('shared actual Arrokoth camera geometry', () => {
  for (const lod of ['low', 'high'] as const) {
    it(`${lod} accepts end and side in dedicated orthographic and native perspective cameras`, async () => {
      const model = await realModel(lod);
      try {
        const dedicated = new THREE.OrthographicCamera(-1, 1, .5625, -.5625, .01, 100);
        dedicated.zoom = 1.45;
        dedicated.updateProjectionMatrix();
        const origin = new THREE.Vector3();
        for (const view of ['end', 'side'] as const) {
          dedicated.position.set(view === 'end' ? 3 : 0, 0, view === 'side' ? 3 : 0);
          dedicated.lookAt(origin);
          const result = measureArrokothGeometry({ model, camera: dedicated, center: origin, width: 1280, height: 720 });
          expect(result.evidence?.view, result.reason).toBe(view);
        }
        const center = new THREE.Vector3(20.76, 1.63, 17.49);
        model.position.copy(center);
        model.scale.setScalar(.08);
        for (const [width, height] of [[1280, 720], [320, 568], [844, 390]]) {
          for (const view of ['end', 'side'] as const) {
            const { result } = viewFor(model, center, view, width, height);
            expect(result.evidence?.view, `${width}x${height}: ${result.reason}`).toBe(view);
            const e = result.evidence!;
            expect(e.frameRatio).toBeGreaterThanOrEqual(.25);
            expect(e.frameRatio).toBeLessThanOrEqual(.75);
            expect(Math.min(...e.margins)).toBeGreaterThanOrEqual(.05);
            expect(.075).toBeGreaterThan(.04 + .004 + .009);
            expect(.075 - (.04 + .004 + .009)).toBeLessThanOrEqual(.03);
          }
        }
      } finally { disposeObject(model); }
    });
  }

  it('preserves measurement under shared world translation and rejects malformed or occluded views', async () => {
    const model = await realModel('low');
    try {
      const center = new THREE.Vector3(20.76, 1.63, 17.49);
      model.position.copy(center);
      model.scale.setScalar(.08);
      const args = { model, center, width: 1280, height: 720 };
      const { camera, result } = viewFor(model, center, 'side', args.width, args.height);
      expect(result.evidence?.view).toBe('side');
      const offset = new THREE.Vector3(-10.2, 2.8, 11.5);
      model.position.add(offset); center.add(offset); camera.position.add(offset);
      const moved = measureArrokothGeometry({ ...args, camera }).evidence!;
      expect(moved.view).toBe('side');
      expect(moved.centerSeparationOverWidth).toBeCloseTo(result.evidence!.centerSeparationOverWidth, 8);
      expect(moved.axisAlignment).toBeCloseTo(result.evidence!.axisAlignment, 8);
      moved.margins.forEach((m, i) => expect(m).toBeCloseTo(result.evidence!.margins[i], 8));
      camera.zoom *= .9;
      camera.updateProjectionMatrix();
      expect(measureArrokothGeometry({ ...args, camera }).evidence?.view).toBe('side');
      const obstacle = new THREE.Mesh(new THREE.SphereGeometry(.02), new THREE.MeshBasicMaterial());
      obstacle.position.copy(camera.position).lerp(center, .5);
      expect(measureArrokothGeometry({ ...args, camera, obstacles: [obstacle] }).reason).toContain('가리고');
      obstacle.visible = false;
      expect(measureArrokothGeometry({ ...args, camera, obstacles: [obstacle] }).evidence?.view).toBe('side');
      disposeObject(obstacle);
      camera.lookAt(camera.position.clone().sub(new THREE.Vector3(0, 0, -1)));
      expect(measureArrokothGeometry({ ...args, camera }).evidence).toBeNull();
      const near = perspective(center, new THREE.Vector3(0, 0, .01));
      expect(measureArrokothGeometry({ ...args, camera: near }).evidence).toBeNull();
      const neck = model.getObjectByName('NeckCenter')!;
      neck.removeFromParent();
      expect(measureArrokothGeometry({ ...args, camera }).evidence).toBeNull();
    } finally { disposeObject(model); }
  });
});

function fakeRenderer(decoration: THREE.Object3D, fail = false) {
  const original = new THREE.WebGLRenderTarget(32, 16);
  let active = original as THREE.WebGLRenderTarget | null;
  const renderer = {
    getContext: () => ({ isContextLost: () => false }),
    outputColorSpace: THREE.SRGBColorSpace,
    getDrawingBufferSize: (out: THREE.Vector2) => out.set(160, 90),
    getRenderTarget: () => active,
    getActiveCubeFace: () => 3,
    getActiveMipmapLevel: () => 2,
    setRenderTarget: vi.fn((target: THREE.WebGLRenderTarget | null) => { active = target; }),
    autoClear: false,
    clear: vi.fn(),
    render: vi.fn(() => {
      expect(decoration.visible).toBe(false);
      expect(active).not.toBe(original);
      if (fail) throw new Error('readback lost');
    }),
    readRenderTargetPixels: (_target: unknown, _x: number, _y: number, _w: number, _h: number, pixels: Uint8Array) => {
      pixels.fill(255);
      pixels[0] = 12;
    },
  };
  return { renderer, original };
}

async function captureFixture(fail = false) {
  const scene = new THREE.Scene();
  const model = await realModel('low');
  const center = new THREE.Vector3(20.76, 1.63, 17.49);
  model.position.copy(center); model.scale.setScalar(.08);
  const decoration = new THREE.Group();
  scene.add(model, decoration);
  const camera = viewFor(model, center, 'side', 160, 90).camera;
  const { renderer, original } = fakeRenderer(decoration, fail);
  const options: ArrokothFlightCaptureOptions = {
    renderer: renderer as unknown as THREE.WebGLRenderer, scene, model, camera, center, radius: .04,
    ship: camera.position.clone(), sun: new THREE.Vector3(), time: 7.5, mode: 1, targetId: 'arrokoth',
    canObserve: true, anchorId: 'arrokoth', exclude: [decoration], lod: 'low', sessionId: 's1',
  };
  return { options, renderer, original, decoration };
}

describe('native capture commits one measured frame', () => {
  it.each(['direct', 'warp'] as const)('copies %s-flight pixels and metadata before asynchronous PNG encoding, and restores borrowed rendering state', async (travelMode) => {
    const { options, renderer, original, decoration } = await captureFixture();
    let finish: ((blob: Blob) => void) | undefined;
    try {
      vi.stubGlobal('document', { createElement: () => ({
        getContext: () => ({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: vi.fn() }),
        toBlob: (receive: (blob: Blob) => void) => { finish = receive; },
      }) });
      expect(arrokothCaptureSize(options.renderer)).toEqual([160, 90]);
      const promise = captureArrokothFlight({ ...options, travelMode });
      expect(renderer.render).toHaveBeenCalledTimes(1);
      expect(renderer.getRenderTarget()).toBe(original);
      expect(renderer.setRenderTarget).toHaveBeenLastCalledWith(original, 3, 2);
      expect(renderer.autoClear).toBe(false);
      expect(decoration.visible).toBe(true);
      const oldShip = options.ship.toArray();
      options.ship.set(1, 2, 3); options.camera.position.set(4, 5, 6); options.model!.position.set(0, 0, 0);
      expect(finish).toBeTypeOf('function');
      finish!(new Blob(['png'], { type: 'image/png' }));
      const { observation } = await promise;
      expect(observation!.world.ship).toEqual(oldShip);
      expect(observation!.world.time).toBe(7.5);
      expect(observation!.measurement.arrokoth).toMatchObject({ view: 'side', navigationMode: 'continuous-flight', navigationSessionId: 's1', travelMode, lod: 'low', captureSize: [160, 90] });
      expect(observation!.photo!.size).toBeGreaterThan(0);
      expect(evidencePair(observation!, observation!)).not.toBeNull();
    } finally { vi.unstubAllGlobals(); disposeObject(options.scene); original.dispose(); }
  });

  it('does not capture transition, unsafe approach, or failed rendering, and restores state even on failure', async () => {
    const { options, renderer, original, decoration } = await captureFixture(true);
    try {
      expect((await captureArrokothFlight({ ...options, transitioning: true })).observation).toBeNull();
      expect((await captureArrokothFlight({ ...options, canObserve: false, anchorId: null })).observation).toBeNull();
      expect((await captureArrokothFlight({ ...options, mode: 3 })).observation).toBeNull();
      expect(renderer.render).not.toHaveBeenCalled();
      expect((await captureArrokothFlight(options)).observation).toBeNull();
      expect(renderer.getRenderTarget()).toBe(original);
      expect(renderer.autoClear).toBe(false);
      expect(decoration.visible).toBe(true);
    } finally { disposeObject(options.scene); original.dispose(); }
  });
});
