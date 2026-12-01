import * as THREE from 'three';

const ATLAS_PATH = `${import.meta.env?.BASE_URL ?? './'}assets/solar-wind/wind-masks-v2.png`;

/** Own one mask per scan layer, including an immediate shader fallback while loading. */
export function createWindMaskAtlas({ url = ATLAS_PATH, loader, onChange } = {}) {
  const fallback = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  fallback.needsUpdate = true;
  const uniforms = { windAtlas: { value: fallback }, windAtlasReady: { value: 0 } };
  const released = new WeakSet();
  let disposed = false;
  let status = 'idle';
  let requests = 0;
  let texture = null;
  let pendingTexture = null;
  let completion = null;
  let settle = null;

  function release(value) {
    if (!value || released.has(value)) return;
    released.add(value);
    value.dispose();
  }

  function load() {
    if (completion) return completion;
    if (disposed) return Promise.resolve(false);
    // Node model tests have no image decoder. Loading begins in the browser only.
    if (!loader && typeof document === 'undefined') return Promise.resolve(false);
    completion = new Promise(resolve => { settle = resolve; });
    status = 'loading';
    requests++;
    const success = value => {
      if (disposed || status !== 'loading') { release(value); return; }
      texture = value;
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.wrapS = THREE.ClampToEdgeWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
      texture.generateMipmaps = false;
      texture.flipY = false;
      texture.colorSpace = THREE.NoColorSpace;
      texture.needsUpdate = true;
      uniforms.windAtlas.value = texture;
      uniforms.windAtlasReady.value = 1;
      status = 'ready';
      settle(true);
      onChange?.();
    };
    const failure = () => {
      if (disposed || status !== 'loading') return;
      status = 'failed';
      release(pendingTexture);
      settle(false);
      onChange?.();
    };
    try {
      const returned = (loader ?? new THREE.TextureLoader()).load(url, success, undefined, failure);
      pendingTexture = returned;
      if (disposed || status === 'failed') release(returned);
    } catch {
      failure();
    }
    return completion;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    status = 'disposed';
    settle?.(false);
    release(texture);
    release(pendingTexture);
    release(fallback);
    uniforms.windAtlas.value = fallback;
    uniforms.windAtlasReady.value = 0;
  }

  return {
    uniforms, load, dispose,
    getState: () => ({ status, requests, ready: status === 'ready', failed: status === 'failed' }),
  };
}

const vertexShader = `
  attribute vec3 windHead;
  attribute vec3 windTail;
  attribute float windSize;
  attribute float windAlpha;
  attribute float windShape;
  attribute float windTrail;
  attribute float windPalette;
  attribute float windLimit;
  uniform vec2 viewport;
  uniform float cameraNear;
  uniform float maxTrailPx;
  varying vec2 markerCoordTimesW;
  varying float markerClipW;
  varying float markerLength;
  varying float markerSize;
  varying float markerAlpha;
  varying float markerShape;
  varying float markerTrail;
  varying float markerPalette;
  varying vec2 markerNdcDepth;

  void main() {
    vec4 headView = modelViewMatrix * vec4(windHead, 1.0);
    vec4 tailView = modelViewMatrix * vec4(windTail, 1.0);
    vec4 headClip = projectionMatrix * headView;
    vec4 tailClip = projectionMatrix * tailView;
    markerAlpha = windAlpha;
    markerSize = max(.5, windSize);
    markerShape = windShape;
    markerTrail = windTrail;
    markerPalette = clamp(windPalette, 0.0, 1.0);
    vec2 cssViewport = max(viewport, vec2(1.0));
    if (headView.z >= -cameraNear || headClip.w <= .000001) {
      markerAlpha = 0.0;
      markerCoordTimesW = vec2(0.0);
      markerClipW = 1.0;
      markerLength = 0.0;
      markerNdcDepth = vec2(1.0);
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    bool tailValid = tailView.z < -cameraNear && tailClip.w > .000001;
    if (!tailValid) tailClip = headClip;
    vec2 headScreen = headClip.xy / headClip.w * cssViewport * .5;
    vec2 tailScreen = tailClip.xy / tailClip.w * cssViewport * .5;
    vec2 delta = headScreen - tailScreen;
    float lengthPx = length(delta);
    bool arrow = windShape > .5;
    if (!arrow && (windTrail <= .0001 || !tailValid || lengthPx < 1.5)) {
      tailClip = headClip;
      tailScreen = headScreen;
      delta = vec2(1.0, 0.0);
      lengthPx = 0.0;
      markerTrail = 0.0;
    } else if (!arrow) {
      markerTrail *= smoothstep(1.5, 3.0, lengthPx);
      float trailLimit = windLimit > 0.0 ? windLimit : maxTrailPx;
      if (lengthPx > trailLimit) {
        // Solve the perspective interpolation factor for the requested screen length.
        float ratio = trailLimit / lengthPx;
        float weight = ratio * headClip.w /
          max(.000001, tailClip.w * (1.0 - ratio) + ratio * headClip.w);
        tailClip = mix(headClip, tailClip, weight);
        tailScreen = tailClip.xy / tailClip.w * cssViewport * .5;
        delta = headScreen - tailScreen;
        lengthPx = length(delta);
      }
    }
    if (arrow && (!tailValid || lengthPx < 1.0)) markerAlpha = 0.0;
    markerNdcDepth = vec2(tailClip.z / tailClip.w, headClip.z / headClip.w);
    vec2 along = lengthPx > .00001 ? delta / lengthPx : vec2(1.0, 0.0);
    vec2 across = vec2(-along.y, along.x);
    float padding = max(markerSize * .6, 1.0);
    float halfWidth = markerSize * .6 + 1.0;
    vec2 uv = position.xy + .5;
    float x = mix(-padding, lengthPx + padding, uv.x);
    float y = mix(-halfWidth, halfWidth, uv.y);
    float section = lengthPx > .00001 ? clamp(x / lengthPx, 0.0, 1.0) : 1.0;
    float weight = section * tailClip.w /
      max(.000001, headClip.w * (1.0 - section) + section * tailClip.w);
    vec4 clip = mix(tailClip, headClip, weight);
    vec2 screen = tailScreen + along * x + across * y;
    clip.xy = screen / (cssViewport * .5) * clip.w;
    gl_Position = clip;
    markerCoordTimesW = vec2(x, y) * clip.w;
    markerClipW = clip.w;
    markerLength = lengthPx;
  }
`;

const fragmentShader = `
  uniform sampler2D windAtlas;
  uniform float windAtlasReady;
  uniform float visibility;
  uniform vec3 windColor;
  uniform vec3 tailColor;
  uniform vec3 windArrowColor;
  uniform vec3 windGoldColor;
  uniform vec3 tailGoldColor;
  varying vec2 markerCoordTimesW;
  varying float markerClipW;
  varying float markerLength;
  varying float markerSize;
  varying float markerAlpha;
  varying float markerShape;
  varying float markerTrail;
  varying float markerPalette;
  varying vec2 markerNdcDepth;

  float segmentDistance(vec2 point, vec2 start, vec2 end) {
    vec2 line = end - start;
    float part = clamp(dot(point - start, line) / max(.000001, dot(line, line)), 0.0, 1.0);
    return length(point - start - line * part);
  }

  float boxDistance(vec2 point, vec2 halfSize) {
    vec2 outside = abs(point) - halfSize;
    return length(max(outside, 0.0)) + min(max(outside.x, outside.y), 0.0);
  }

  float triangleDistance(vec2 point, vec2 a, vec2 b, vec2 c) {
    float edgeDistance = min(segmentDistance(point, a, b),
      min(segmentDistance(point, b, c), segmentDistance(point, c, a)));
    vec2 ab = b - a, bc = c - b, ca = a - c;
    vec2 ap = point - a, bp = point - b, cp = point - c;
    float inside = min(ab.x * ap.y - ab.y * ap.x,
      min(bc.x * bp.y - bc.y * bp.x, ca.x * cp.y - ca.y * cp.x));
    return inside >= 0.0 ? -edgeDistance : edgeDistance;
  }

  float pixelCoverage(float signedDistance) {
    float footprint = max(fwidth(signedDistance), .0001);
    return 1.0 - smoothstep(-footprint * .5, footprint * .5, signedDistance);
  }

  float atlasAlpha(vec2 uv, vec2 tile) {
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
    vec2 atlasUv = tile * .5 + (vec2(8.5) + uv * 111.0) / 256.0;
    return texture2D(windAtlas, atlasUv).a;
  }

  void main() {
    vec2 markerPx = markerCoordTimesW / max(.000001, markerClipW);
    float section = markerLength > .00001 ? clamp(markerPx.x / markerLength, 0.0, 1.0) : 1.0;
    float ndcDepth = mix(markerNdcDepth.x, markerNdcDepth.y, section);
    float opacity;
    vec3 color;
    if (markerShape > .5) {
      float wing = markerSize * .5;
      float headLength = markerLength * .38;
      float neck = markerLength - headLength;
      float shaftHalfWidth = clamp(markerSize * .115, .5, .75);
      float shaftEnd = neck + .3;
      float shaft = boxDistance(markerPx - vec2(shaftEnd * .5, 0.0),
        vec2(shaftEnd * .5, shaftHalfWidth));
      float head = triangleDistance(markerPx, vec2(neck, -wing),
        vec2(markerLength, 0.0), vec2(neck, wing));
      float silhouette = min(shaft, head);
      float core = pixelCoverage(silhouette);
      float halo = .22 * (1.0 - smoothstep(0.0, .9, max(0.0, silhouette)));
      opacity = core + halo * (1.0 - core);
      color = windArrowColor;
    } else {
      vec2 coreUv = (markerPx - vec2(markerLength, 0.0)) / markerSize + .5;
      float core = 1.0 - smoothstep(.12, .5, length(coreUv - .5));
      if (windAtlasReady > .5) core = atlasAlpha(coreUv, vec2(0.0));
      float longitudinal = clamp(markerPx.x / max(.001, markerLength), 0.0, 1.0);
      float headHalfWidth = markerSize * .42;
      float radius = max(.18, headHalfWidth * (.23 + .77 * pow(longitudinal, .8)));
      // Integrating transverse coverage keeps subpixel tails visible between rows.
      float footprint = max(fwidth(markerPx.y), .0001);
      float tailCoverage = max(0.0, min(radius, markerPx.y + footprint * .5)
        - max(-radius, markerPx.y - footprint * .5)) / footprint;
      float longitudinalFade = smoothstep(0.0, .14, longitudinal) * pow(longitudinal, 1.55);
      float tail = tailCoverage * longitudinalFade * markerTrail;
      float halo = .16 * (1.0 - smoothstep(radius, radius + .65, abs(markerPx.y)))
        * longitudinalFade * markerTrail;
      if (markerPx.x < 0.0 || markerPx.x > markerLength || markerLength < 1.5) {
        tail = 0.0;
        halo = 0.0;
      }
      // The head billboard uses its own depth throughout its padding.
      if (core >= tail + halo) ndcDepth = markerNdcDepth.y;
      opacity = max(core, tail) + halo * (1.0 - max(core, tail));
      vec3 headColor = mix(windColor, windGoldColor, markerPalette);
      vec3 trailColor = mix(tailColor, tailGoldColor, markerPalette);
      color = mix(trailColor, headColor, core / max(.0001, core + tail));
    }
    float alpha = markerAlpha * visibility * opacity;
    if (alpha < .001) discard;
    gl_FragDepth = clamp(ndcDepth * .5 + .5, 0.0, 1.0);
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** A single bounded draw for particles, trails, and optional overview arrows. */
export function createWindMarkerBatch(name, capacity, { atlas } = {}) {
  if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError('A marker batch needs a positive capacity.');
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0,
  ], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [attribute, size] of [['windHead', 3], ['windTail', 3], ['windSize', 1],
    ['windAlpha', 1], ['windShape', 1], ['windTrail', 1], ['windPalette', 1], ['windLimit', 1]]) {
    geometry.setAttribute(attribute, new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size)
      .setUsage(THREE.DynamicDrawUsage));
  }
  geometry.instanceCount = 0;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...(atlas?.uniforms ?? { windAtlas: { value: null }, windAtlasReady: { value: 0 } }),
      visibility: { value: 0 }, viewport: { value: new THREE.Vector2(1, 1) },
      cameraNear: { value: .002 }, maxTrailPx: { value: 12 },
      windColor: { value: new THREE.Color('#e3fbff') },
      tailColor: { value: new THREE.Color('#7dc7e9') },
      windGoldColor: { value: new THREE.Color('#ffe1a0') },
      tailGoldColor: { value: new THREE.Color('#e9a957') },
      windArrowColor: { value: new THREE.Color('#ddf9ff') },
    },
    vertexShader, fragmentShader, transparent: true, depthTest: true, depthWrite: false,
    blending: THREE.NormalBlending, side: THREE.DoubleSide,
  });
  const batch = new THREE.Mesh(geometry, material);
  batch.name = name;
  batch.frustumCulled = false;
  return batch;
}
