import * as THREE from 'three';

type OpticalRenderOptions = { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; exclude?: readonly THREE.Object3D[] };

/** Keep the exact optical camera projection, regardless of canvas DPR or photo resolution. */
export function opticalCaptureSize(renderer: THREE.WebGLRenderer): [number, number] {
  const { x: width, y: height } = renderer.getDrawingBufferSize(new THREE.Vector2());
  const scale = Math.min(1, 1280 / Math.max(width, height));
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

/** Renders and reads pixels synchronously, restoring the live renderer before PNG encoding. */
export function captureOpticalPixels({ renderer, scene, camera, exclude = [] }: OpticalRenderOptions, width: number, height: number): Uint8Array | null {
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

export async function encodeOpticalPng(pixels: Uint8Array, width: number, height: number): Promise<Blob | null> {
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

