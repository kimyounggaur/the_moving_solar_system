import * as THREE from 'three';
import { DEFAULT_SETTINGS } from './catalog';
import { measureArrokothGeometry } from './kuiper-render';
import type { Observation, Vec3 } from './types';

export { measureArrokothGeometry } from './kuiper-render';
export type { GeometryEvidence, ArrokothGeometryResult } from './kuiper-render';

export type ArrokothFlightCaptureOptions = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  model: THREE.Object3D | null;
  center: THREE.Vector3;
  radius: number;
  ship: THREE.Vector3;
  sun: THREE.Vector3;
  time: number;
  mode: number;
  targetId: string | null;
  canObserve: boolean;
  anchorId: string | null;
  transitioning?: boolean;
  exclude?: readonly THREE.Object3D[];
  obstacles?: readonly THREE.Object3D[];
  lod: 'low' | 'high' | null;
  sessionId: string;
  travelMode?: 'direct' | 'warp';
  zoom?: number;
};
type CaptureResult = { observation: Observation | null; reason: string };
const failure = (reason: string): CaptureResult => ({ observation: null, reason });
const finiteVector = (v: THREE.Vector3) => Number.isFinite(v.x + v.y + v.z);
const asVec3 = (v: THREE.Vector3): Vec3 => [v.x, v.y, v.z];

/** Keep the exact optical camera projection, regardless of canvas DPR or photo resolution. */
export function arrokothCaptureSize(renderer: THREE.WebGLRenderer): [number, number] {
  const { x: width, y: height } = renderer.getDrawingBufferSize(new THREE.Vector2());
  const scale = Math.min(1, 1280 / Math.max(width, height));
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

function modelInExclusions(model: THREE.Object3D, exclusions: readonly THREE.Object3D[]): boolean {
  for (let node: THREE.Object3D | null = model; node; node = node.parent) {
    if (exclusions.includes(node)) return true;
  }
  return false;
}

/** Renders and reads pixels synchronously, restoring the live renderer before PNG encoding. */
function capturePixels({ renderer, scene, camera, exclude = [] }: ArrokothFlightCaptureOptions, width: number, height: number): Uint8Array | null {
  const target = new THREE.WebGLRenderTarget(width, height, { depthBuffer: true, stencilBuffer: false });
  target.texture.colorSpace = renderer.outputColorSpace;
  const previousTarget = renderer.getRenderTarget();
  const previousFace = renderer.getActiveCubeFace();
  const previousLevel = renderer.getActiveMipmapLevel();
  const previousAutoClear = renderer.autoClear;
  const previousVisibility = new Map([...new Set(exclude)].map(object => [object, object.visible]));
  try {
    for (const object of previousVisibility.keys()) object.visible = false;
    // The target has its own full viewport and disabled scissor test; the
    // renderer restores the previous target's viewport/scissor on rebinding.
    renderer.setRenderTarget(target);
    renderer.autoClear = true;
    renderer.clear(true, true, false);
    renderer.render(scene, camera);
    if (renderer.getContext().isContextLost()) return null;
    const pixels = new Uint8Array(width * height * 4);
    renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
    if (renderer.getContext().isContextLost()) return null;
    // A zeroed readback (or uniform framebuffer with no visible target) cannot
    // be used as optical evidence, even when the geometry calculation passed.
    let nonUniform = false;
    for (let i = 4; i < pixels.length; i += 4) {
      if (pixels[i] !== pixels[0] || pixels[i + 1] !== pixels[1] || pixels[i + 2] !== pixels[2] || pixels[i + 3] !== pixels[3]) {
        nonUniform = true;
        break;
      }
    }
    return nonUniform ? pixels : null;
  } finally {
    for (const [object, visible] of previousVisibility) object.visible = visible;
    renderer.autoClear = previousAutoClear;
    try { renderer.setRenderTarget(previousTarget, previousFace, previousLevel); }
    finally { target.dispose(); }
  }
}

async function encodePng(pixels: Uint8Array, width: number, height: number): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const image = context.createImageData(width, height);
  const stride = width * 4;
  // WebGL reads the bottom row first, Canvas expects the top row first.
  for (let y = 0; y < height; y++) image.data.set(pixels.subarray(y * stride, (y + 1) * stride), (height - y - 1) * stride);
  context.putImageData(image, 0, 0);
  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}

export async function captureArrokothFlight(options: ArrokothFlightCaptureOptions): Promise<CaptureResult> {
  const { renderer, scene, camera, model, center, radius, ship, sun, time, mode, targetId,
    canObserve, anchorId, transitioning = false, obstacles = [], exclude = [], lod, sessionId, travelMode = 'direct', zoom = 1 } = options;
  if (mode !== 1 || transitioning) return failure('조종석 광학 시야에서 다시 촬영하세요.');
  if (targetId !== 'arrokoth' || (!canObserve && anchorId !== 'arrokoth')) return failure('아로코스 안전 접근 후 촬영하세요.');
  if (!model || !lod || !sessionId || modelInExclusions(model, exclude)) return failure('아로코스 모형을 준비하고 있어요.');
  if (!finiteVector(ship) || !finiteVector(center) || !finiteVector(sun) || !Number.isFinite(time) || !Number.isFinite(radius) || radius <= 0) return failure('광학 위치를 확인할 수 없어요.');
  const surfaceDistance = ship.distanceTo(center) - radius;
  if (!(surfaceDistance > 0)) return failure('안전 거리로 물러나세요.');

  try {
    if (renderer.getContext().isContextLost()) return failure('WebGL 연결을 복구한 뒤 다시 촬영하세요.');
    const [width, height] = arrokothCaptureSize(renderer);
    scene.updateMatrixWorld(true);
    const geometry = measureArrokothGeometry({ model, camera, center, width, height, obstacles });
    const evidence = geometry.evidence;
    if (!evidence) return failure(geometry.reason);

    // Freeze the matrices and metadata before borrowing the renderer. There is
    // no await until after the pixels are copied; ongoing simulation therefore
    // cannot invalidate the measured pose while the PNG is encoded.
    const featureId = `arrokoth_${evidence.view}`;
    const name = evidence.view === 'end' ? '끝에서 촬영' : '옆에서 촬영';
    const observation: Observation = {
      id: crypto.randomUUID(), createdAt: new Date().toISOString(), bodyId: 'arrokoth', featureId, instrument: 'optical',
      world: {
        bodyId: 'arrokoth', featureId, ship: asVec3(ship), camera: asVec3(camera.getWorldPosition(new THREE.Vector3())), center: asVec3(center), sun: asVec3(sun),
        surfaceDistance, radius, time, aimed: true, visible: true, available: true, mode: 1, region: evidence.view, viewKind: 'flight',
      },
      settings: { ...DEFAULT_SETTINGS, zoom },
      measurement: {
        title: name, kind: 'education_model', summary: (travelMode === 'warp' ? '워프 후 직접 비행 촬영' : '직접 비행 촬영') + ' · 교육용 근접 확대 모형', unit: '', labels: [], values: [],
        sourceIds: ['arrokoth-nh'], details: [{ label: '방향', value: name }], scenario: 'arrokoth-shape-v1', quality: 'valid',
        arrokoth: {
          ...evidence, modelVersion: 'arrokoth-v1', captureMode: 'webgl', navigationMode: 'continuous-flight', navigationSessionId: sessionId, travelMode, lod,
          cameraQuaternion: camera.getWorldQuaternion(new THREE.Quaternion()).toArray(), projectionMatrix: camera.projectionMatrix.toArray(),
          modelMatrix: model.matrixWorld.toArray(), captureSize: [width, height],
        },
      },
      evidenceIds: [],
    };
    const pixels = capturePixels(options, width, height);
    if (!pixels) return failure('유효한 광학 사진을 얻지 못했어요.');
    const photo = await encodePng(pixels, width, height);
    if (!photo?.size || renderer.getContext().isContextLost()) return failure('광학 사진이 완성되지 않았어요. 다시 촬영하세요.');
    observation.photo = photo;
    return { observation, reason: '촬영됨 · 저장 전' };
  } catch {
    return failure('유효한 광학 사진을 얻지 못했어요. 다시 촬영하세요.');
  }
}
