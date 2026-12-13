// Intro B uses the app's existing renderer and texture cache. No network loads or
// renderer ownership are introduced here; the controller owns readiness and time.
import * as THREE from 'three';
import { createCore } from './intro-world.js';

export const INTRO_COMMON_MS = 8000;
export const INTRO_BRANCH_MS = 1200;
export const INTRO_PILOT_BRANCH_MS = 1200;
export const INTRO_SURVEY_BRANCH_MS = 750;
export const INTRO_HANDOFF_MS = 700;
export const INTRO_ROTATION_MS = 60000;
export const INTRO_CRATER = Object.freeze({ u: 971 / 2048, row: 219 / 1024 });
const TEXTURES = ['moon', 'earthDay', 'earthNight', 'earthClouds', 'sun', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'saturnRing', 'uranus', 'neptune'];
const SHARED_KEYS = { earthDay: 'earth_day', earthNight: 'earth_night', earthClouds: 'earth_clouds', saturnRing: 'saturn_ring' };
const TAU = Math.PI * 2;

function radial(stops, size = 256, sy = 1) {
  if (typeof document === 'undefined') return solidTexture([255,255,255,255]);
  const c = document.createElement('canvas'); c.width = size; c.height = Math.max(4, Math.round(size * sy));
  const g = c.getContext('2d');
  g.translate(size / 2, c.height / 2); g.scale(1, sy);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, size / 2);
  for (const [at, color] of stops) gr.addColorStop(at, color);
  g.fillStyle = gr; g.fillRect(-size / 2, -size / 2 / sy, size, size / sy);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function solidTexture(rgba) {
  const t = new THREE.DataTexture(new Uint8Array(rgba), 1, 1);
  t.needsUpdate = true; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function seeded(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function milkyWayTexture() {
  if (typeof document === 'undefined') return solidTexture([0,0,0,255]);
  // A soft band along the texture's equator, brighter and warmer toward its centre, with dust lanes.
  // Written pixel by pixel so faint gradients stay smooth; canvas filters are avoided because Safari lacks them.
  const w = 1024, h = 512, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), image = g.createImageData(w, h), d = image.data;
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  // Cache the noise lattice, not the image: exactly the same seeded value noise
  // as the design mock, without recomputing millions of trigonometric hashes
  // on the main thread while the two entry buttons become ready.
  const lattices = new Map();
  for (let period = 8; period <= 256; period *= 2) {
    const rows = Math.ceil(1.6 * h * period / w) + 2;
    const grid = new Float64Array(period * rows);
    for (let y = 0; y < rows; y++) for (let x = 0; x < period; x++) grid[y * period + x] = hash(x, y);
    lattices.set(period, grid);
  }
  const noise = (x, y, period) => {                                   // value noise that wraps in x
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const grid = lattices.get(period), i = xi % period, j = (xi + 1) % period, row = yi * period;
    const a = grid[row + i], b2 = grid[row + j], c2 = grid[row + period + i], e = grid[row + period + j];
    return a + (b2 - a) * u + (c2 - a) * v + (a - b2 - c2 + e) * u * v;
  };
  const fbm = (x, y, base) => { let sum = 0, amp = 0.5, f = base; for (let o = 0; o < 5; o++) { sum += amp * noise(x * f / w, y * f / w, f); amp *= 0.5; f *= 2; } return sum; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const core = Math.exp(-(((x - w / 2) / 170) ** 2)), mid = h / 2 + 13 * Math.sin(x / 95), dy = (y - mid) / (22 + 34 * core);
    let v = Math.exp(-dy * dy) * (0.30 + 0.70 * core) * (0.35 + 1.1 * fbm(x, y, 8));
    const lane = fbm(x + 300, y * 1.6, 16), cut = Math.exp(-(((y - mid - 4) / (9 + 10 * lane)) ** 2)) * Math.max(0, lane * 2.2 - 0.75) * (0.4 + 0.6 * core);
    v = Math.max(0, v * (1 - 0.85 * cut)) + (hash(x, y) - 0.5) / 255;    // a little dither against banding
    const warm = core * 0.6, i = (y * w + x) * 4;
    d[i] = 255 * Math.min(1, v * (0.66 + 0.30 * warm)); d[i + 1] = 255 * Math.min(1, v * (0.71 + 0.13 * warm)); d[i + 2] = 255 * Math.min(1, v * (0.90 - 0.25 * warm)); d[i + 3] = 255;
  }
  g.putImageData(image, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
function raysTexture() {
  if (typeof document === 'undefined') return solidTexture([255,255,255,255]);
  const s = 512, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'), r = seeded(7919);
  g.translate(s / 2, s / 2); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * TAU + (r() - 0.5) * 0.25, len = s / 2 * (0.30 + 0.62 * r() ** 2) * (i % 4 === 0 ? 1 : 0.72), half = 0.012 + 0.018 * r();
    const gr = g.createLinearGradient(0, 0, Math.cos(ang) * len, Math.sin(ang) * len);
    gr.addColorStop(0, 'rgba(255,238,205,0.55)'); gr.addColorStop(1, 'rgba(255,220,170,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0);
    g.lineTo(Math.cos(ang - half) * len, Math.sin(ang - half) * len); g.lineTo(Math.cos(ang + half) * len, Math.sin(ang + half) * len); g.closePath(); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const BODY_VERT = `varying vec3 vN; varying vec3 vP; varying vec2 vUv;
  void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vP = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * wp; }`;

function createScene({ renderer, core, world, mobile, textures, texture }) {
  const { R_MOON } = core, V3 = THREE.Vector3;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(core.FOV0, 1, 0.01, 9000);
  const overlay = new THREE.Scene(), flat = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
  const uSun = { value: world.S.clone() }, uTime = { value: 0 }, uPR = { value: 1 };
  let W = 1, H = 1, tier = 'full', pixelRatio = 1;
  let disposed = false, economy = null;

  /* ---------- shared textures (the intro never disposes them) ---------- */
  const black = solidTexture([0, 0, 0, 255]);
  const pending = {}, ownedTextures = new Set([black]);
  let settled = 0;
  for (const key of TEXTURES) {
    const value = key === 'moon' ? texture : textures?.[key] ?? textures?.[SHARED_KEYS[key]];
    pending[key] = value;
  }
  const use = (key, set) => {
    const value = pending[key];
    const accept = t => { if (!disposed && t?.image) set(t); };
    if (value?.isTexture) { accept(value); settled++; }
    else Promise.resolve(value).then(accept, () => {}).finally(() => { settled++; });
  };
  const own = t => { ownedTextures.add(t); return t; };

  /* ---------- sky ---------- */
  const sky = new THREE.Group(), skySpin = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 24), new THREE.ShaderMaterial({
    uniforms: { map: { value: own(milkyWayTexture()) }, gain: { value: 0.46 } }, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D map; uniform float gain; varying vec2 vUv;
      void main(){ gl_FragColor = vec4(texture2D(map, vUv).rgb * gain + vec3(0.0025, 0.004, 0.008), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  dome.renderOrder = -10;
  skySpin.add(dome);
  let stars = null;
  function buildStars(scale) {
    if (stars) { skySpin.remove(stars); stars.geometry.dispose(); stars.material.dispose(); }
    const r = seeded(20261208), pos = [], col = [], attr = [];
    const star = (band, bright, size) => {
      const lon = r() * TAU, lat = band ? (r() + r() + r() - 1.5) * 0.30 : Math.asin(r() * 2 - 1), warm = r();
      pos.push(4600 * Math.cos(lat) * Math.cos(lon), 4600 * Math.sin(lat), 4600 * Math.cos(lat) * Math.sin(lon));
      const tint = warm < 0.16 ? [1.0, 0.82, 0.66] : warm > 0.82 ? [0.72, 0.84, 1.0] : [0.94, 0.96, 1.0];
      col.push(tint[0] * bright, tint[1] * bright, tint[2] * bright);
      attr.push(size, r() * TAU, 0.6 + 1.9 * r());                   // size, twinkle phase, twinkle speed
    };
    for (let i = 0; i < 5200 * scale; i++) star(i % 3 === 0, 0.10 + 0.30 * r() ** 2, 1.1 + 0.9 * r());
    for (let i = 0; i < 900 * scale; i++) star(false, 0.32 + 0.40 * r(), 1.8 + 1.2 * r());
    for (let i = 0; i < 90 * scale; i++) star(false, 0.85 + 0.75 * r(), 3.0 + 2.6 * r());
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('twinkle', new THREE.Float32BufferAttribute(attr, 3));
    stars = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: { pr: uPR, time: uTime, amount: { value: 1 }, fade: { value: 1 } }, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
      vertexShader: `attribute vec3 color; attribute vec3 twinkle; uniform float pr, time, amount, fade; varying vec3 vC;
        void main(){ float big = smoothstep(1.6, 3.0, twinkle.x);
          vC = color * fade * (1.0 + amount * (0.10 + 0.30 * big) * sin(time * twinkle.z + twinkle.y));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = twinkle.x * pr; }`,
      fragmentShader: `varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, r);
        gl_FragColor = vec4(vC * a * a, 1.0);
        #include <colorspace_fragment>
      }`,
    }));
    stars.frustumCulled = false; stars.renderOrder = -9;
    skySpin.add(stars);
  }
  {
    // Lay the galactic band diagonally behind the vista, then let the whole sky turn about ecliptic north.
    const X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);
    skySpin.quaternion.setFromAxisAngle(X, -0.30).multiply(new THREE.Quaternion().setFromAxisAngle(Z, 0.50)).multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.PI / 2 + 0.15));
    sky.add(skySpin); scene.add(sky);
  }

  /* ---------- Sun ---------- */
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(world.sunRadius, 40, 28), new THREE.ShaderMaterial({
    uniforms: { map: { value: black }, opacity: { value: 1 } }, transparent: true,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D map; uniform float opacity; varying vec2 vUv;
      void main(){ vec3 c = 1.0 - exp(-texture2D(map, vUv).rgb * vec3(9.0, 8.0, 6.5)); gl_FragColor = vec4(mix(c, vec3(1.0, 0.985, 0.94), 0.82), opacity);   // white-hot, with only a trace of grain
        #include <colorspace_fragment>
      }` }));
  sunMesh.position.copy(world.S);
  use('sun', t => { sunMesh.material.uniforms.map.value = t; });
  scene.add(sunMesh);
  const glowSoft = own(radial([[0, 'rgba(255,246,226,1)'], [0.10, 'rgba(255,226,170,0.72)'], [0.32, 'rgba(255,178,104,0.20)'], [0.62, 'rgba(255,140,70,0.05)'], [1, 'rgba(255,130,60,0)']]));
  const glowWide = own(radial([[0, 'rgba(255,214,160,0.50)'], [0.25, 'rgba(255,170,110,0.16)'], [0.6, 'rgba(160,150,255,0.035)'], [1, 'rgba(120,130,255,0)']]));
  const sunGlows = [[glowSoft, 9, 1], [glowWide, 34, 0.8]].map(([map, scale, opacity]) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity }));
    s.position.copy(world.S); s.scale.setScalar(world.sunRadius * scale); s.userData.opacity = opacity; scene.add(s); return s;
  });

  /* ---------- Moon: the app's own shading, in world space ---------- */
  const mapAnchor = (() => { const u = 971 / 2048, row = 219 / 1024; return new V3(-Math.cos(TAU * u) * Math.sin(Math.PI * row), Math.cos(Math.PI * row), Math.sin(TAU * u) * Math.sin(Math.PI * row)); })();
  const moonBase = new THREE.Quaternion().setFromUnitVectors(mapAnchor, core.LIT_RIM), moonSpin = new THREE.Quaternion();
  const moonMaterial = new THREE.ShaderMaterial({
    uniforms: { atlas: { value: black }, grain: { value: 0 }, pixelsPerCell: { value: 2 }, rim: { value: 1 }, sunPos: uSun, gain: { value: 1 }, altPos: { value: new V3() }, alt: { value: 0 } },
    vertexShader: BODY_VERT,
    fragmentShader: `uniform sampler2D atlas; uniform float grain, pixelsPerCell, rim, gain, alt; uniform vec3 sunPos, altPos; varying vec3 vN; varying vec3 vP; varying vec2 vUv;
      float bayer2(vec2 cell){ return 2.0 * mod(cell.x + cell.y, 2.0) + mod(cell.y, 2.0); }
      void main(){
        vec3 albedo = texture2D(atlas, vUv).rgb, N = normalize(vN), L = normalize(mix(normalize(sunPos - vP), normalize(altPos - vP), alt)), V = normalize(cameraPosition - vP);
        float ndl = dot(N, L);
        vec3 light = vec3(0.055, 0.064, 0.080) * gain + max(0.0, ndl) * vec3(2.05, 1.97, 1.86);   // gain lifts the night side only
        vec3 col = 1.0 - exp(-albedo * light);
        float fr = pow(1.0 - max(dot(N, V), 0.0), 3.2), back = pow(max(dot(-V, L), 0.0), 5.0);
        col += vec3(1.0, 0.86, 0.66) * rim * 1.5 * pow(fr, 3.0) * back * smoothstep(-0.30, -0.03, ndl);   // grazing light near the Sun's side of the limb
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
        if (grain > 0.0) {
          vec2 cell = floor(gl_FragCoord.xy / pixelsPerCell);
          float threshold = (4.0 * bayer2(cell) + bayer2(floor(cell / 2.0)) + 0.5) / 16.0;
          float gray = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(floor(gray * 3.0 + threshold) / 3.0), grain);
        }
      }`,
  });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(1, mobile ? 64 : 96, mobile ? 44 : 64), moonMaterial);
  moon.position.copy(world.M); moon.scale.setScalar(R_MOON);
  use('moon', t => { moonMaterial.uniforms.atlas.value = t; });
  scene.add(moon);
  let moonFrame = new THREE.Quaternion();                              // Moon's own frame placed in the world (from the path)

  /* ---------- Earth and the planets ---------- */
  const BODY_FRAG = `uniform sampler2D map; uniform sampler2D nightMap; uniform sampler2D cloudMap;
    uniform float useNight, useClouds, gain, wrap, atmoPow, atmoGain, ringShadow, R, fade;
    uniform vec3 sunPos, atmo, ambient, center, ringN; uniform vec2 ringSpan;
    varying vec3 vN; varying vec3 vP; varying vec2 vUv;
    void main(){
      vec3 N = normalize(vN), L = normalize(sunPos - vP), V = normalize(cameraPosition - vP);
      float ndl = dot(N, L), lit = max((ndl + wrap) / (1.0 + wrap), 0.0);
      vec3 base = texture2D(map, vUv).rgb;
      float cloud = useClouds * texture2D(cloudMap, vUv).r;
      vec3 surf = mix(base, vec3(0.96), cloud * 0.82);
      float shade = 1.0;
      if (ringShadow > 0.5) {
        float denom = dot(L, ringN);
        if (abs(denom) > 0.0001) { float t = dot(center - vP, ringN) / denom;
          if (t > 0.0) { float rr = length(vP + L * t - center) / R;
            shade = 1.0 - 0.62 * smoothstep(ringSpan.x, ringSpan.x + 0.05, rr) * (1.0 - smoothstep(ringSpan.y - 0.05, ringSpan.y, rr)); } }
      }
      vec3 col = surf * (ambient + gain * shade * lit);
      col += texture2D(nightMap, vUv).rgb * useNight * (1.0 - smoothstep(-0.22, 0.04, ndl)) * (1.0 - cloud * 0.7) * 1.9;
      float fr = pow(1.0 - max(dot(N, V), 0.0), atmoPow);
      col += atmo * atmoGain * fr * smoothstep(-0.40, 0.35, ndl);
      col = (1.0 - exp(-col)) * fade;
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`;
  function makeBody(o) {
    const uniforms = {
      map: { value: black }, nightMap: { value: black }, cloudMap: { value: black }, useNight: { value: 0 }, useClouds: { value: 0 },
      gain: { value: o.gain ?? 2.0 }, wrap: { value: o.wrap ?? 0.08 }, ambient: { value: new THREE.Color(...(o.ambient ?? [0.012, 0.016, 0.022])) },
      atmo: { value: new THREE.Color(...(o.atmo ?? [0, 0, 0])) }, atmoPow: { value: o.atmoPow ?? 3.0 }, atmoGain: { value: o.atmoGain ?? 0 },
      sunPos: uSun, ringShadow: { value: o.ring ? 1 : 0 }, R: { value: o.R }, center: { value: new V3() }, fade: { value: 1 },
      ringN: { value: new V3(0, 1, 0) }, ringSpan: { value: new THREE.Vector2(o.ring?.inner ?? 0, o.ring?.outer ?? 0) },
    };
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(o.R, o.seg ?? 48, Math.round((o.seg ?? 48) * 0.66)), new THREE.ShaderMaterial({ uniforms, vertexShader: BODY_VERT, fragmentShader: BODY_FRAG }));
    group.add(mesh);
    use(o.tex, t => { uniforms.map.value = t; });
    if (o.night) use(o.night, t => { uniforms.nightMap.value = t; uniforms.useNight.value = 1; });
    if (o.clouds) use(o.clouds, t => { uniforms.cloudMap.value = t; uniforms.useClouds.value = 1; });
    let shell = null, ring = null;
    if (o.halo) {
      const k = o.halo.scale ?? 1.09, dMax = Math.sqrt(1 - 1 / (k * k));
      shell = new THREE.Mesh(new THREE.SphereGeometry(o.R * k, 48, 32), new THREE.ShaderMaterial({
        uniforms: { sunPos: uSun, center: uniforms.center, color: { value: new THREE.Color(...o.halo.color) }, dMax: { value: dMax }, gain: { value: o.halo.gain ?? 1 }, fade: uniforms.fade },
        side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, vertexShader: BODY_VERT,
        fragmentShader: `uniform vec3 sunPos, center, color; uniform float dMax, gain, fade; varying vec3 vN; varying vec3 vP;
          void main(){ float d = dot(normalize(vN), normalize(vP - cameraPosition)); float a = pow(clamp(d / dMax, 0.0, 1.0), 2.4);
            float sunSide = smoothstep(-0.55, 0.45, dot(normalize(vP - center), normalize(sunPos - center)));
            gl_FragColor = vec4(color * gain * fade * a * (0.10 + 0.90 * sunSide), 1.0);
            #include <colorspace_fragment>
          }`,
      }));
      group.add(shell);
    }
    if (o.ring) {
      ring = new THREE.Mesh(new THREE.RingGeometry(o.R * o.ring.inner, o.R * o.ring.outer, 128, 1), new THREE.ShaderMaterial({
        uniforms: { map: { value: black }, sunPos: uSun, center: uniforms.center, R: uniforms.R, ringN: uniforms.ringN, span: { value: new THREE.Vector2(o.R * o.ring.inner, o.R * o.ring.outer) }, fade: uniforms.fade },
        side: THREE.DoubleSide, transparent: true, depthWrite: false,
        vertexShader: 'varying vec3 vP; varying vec2 vXY; void main(){ vXY = position.xy; vec4 wp = modelMatrix * vec4(position,1.0); vP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }',
        fragmentShader: `uniform sampler2D map; uniform vec3 sunPos, center, ringN; uniform float R, fade; uniform vec2 span; varying vec3 vP; varying vec2 vXY;
          void main(){ float u = (length(vXY) - span.x) / (span.y - span.x); vec4 t = texture2D(map, vec2(u, 0.5));
            vec3 L = normalize(sunPos - vP), oc = vP - center; float b = dot(oc, L), miss = sqrt(max(dot(oc, oc) - b * b, 0.0));
            float shadow = b < 0.0 ? mix(0.05, 1.0, smoothstep(R * 0.96, R * 1.04, miss)) : 1.0;
            vec3 col = 1.0 - exp(-t.rgb * 2.2 * (0.45 + 0.55 * abs(dot(ringN, L))) * shadow);
            gl_FragColor = vec4(col, t.a * 0.95 * fade);
            #include <colorspace_fragment>
          }`,
      }));
      use('saturnRing', t => { ring.material.uniforms.map.value = t; });
      group.add(ring);
    }
    scene.add(group);
    return { group, mesh, uniforms, ring, o };
  }
  const earth = makeBody({ tex: 'earthDay', night: 'earthNight', clouds: 'earthClouds', R: 1, seg: 64, gain: 2.3, wrap: 0.12,
    atmo: [0.30, 0.55, 1.0], atmoGain: 1.3, atmoPow: 3.0, halo: { color: [0.25, 0.50, 1.0], gain: 1.0, scale: 1.09 } });
  earth.group.position.copy(world.E);
  const earthAxis = world.n.clone().applyAxisAngle(world.u, 23.4 * core.DEG).normalize();
  const earthTilt = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), earthAxis);
  const planetLook = {
    mercury: { tex: 'mercury', gain: 2.0, glint: [1.0, 0.9, 0.78] }, venus: { tex: 'venus', gain: 2.2, wrap: 0.25, glint: [1.0, 0.93, 0.74] },
    mars: { tex: 'mars', gain: 2.2, glint: [1.0, 0.58, 0.38] }, jupiter: { tex: 'jupiter', gain: 2.3, wrap: 0.12, seg: 56 },
    saturn: { tex: 'saturn', gain: 2.3, wrap: 0.12, seg: 56, ring: { inner: 1.24, outer: 2.27 } },
    uranus: { tex: 'uranus', gain: 1.35, wrap: 0.2, glint: [0.7, 0.95, 1.0] }, neptune: { tex: 'neptune', gain: 1.9, wrap: 0.2, glint: [0.6, 0.72, 1.0] },
  };
  const glintTex = own(radial([[0, 'rgba(255,255,255,1)'], [0.18, 'rgba(255,255,255,0.55)'], [0.5, 'rgba(255,255,255,0.10)'], [1, 'rgba(255,255,255,0)']], 128));
  const planets = {};
  for (const [key, look] of Object.entries(planetLook)) {
    const p = world.planets[key], body = makeBody({ ...look, R: p.R });
    const tilt = key === 'saturn' ? 26.7 : key === 'uranus' ? 82 : key === 'neptune' ? 28 : key === 'jupiter' ? 3 : key === 'mars' ? 25 : 2;
    const axis = world.n.clone().applyAxisAngle(world.u, tilt * core.DEG).normalize();
    body.mesh.quaternion.setFromUnitVectors(new V3(0, 1, 0), axis);
    if (body.ring) { body.ring.quaternion.setFromUnitVectors(new V3(0, 0, 1), axis); body.uniforms.ringN.value.copy(axis); }
    let glint = null;
    if (look.glint) {
      glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintTex, color: new THREE.Color(...look.glint), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, sizeAttenuation: false }));
      scene.add(glint);
    }
    planets[key] = { ...body, glint, data: p, phi: p.phi0, position: new V3() };
  }

  /* ---------- orbits with a light trail behind each planet ---------- */
  const plane = new THREE.Group();
  plane.position.copy(world.S);
  plane.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(world.u, world.v, world.n));
  scene.add(plane);
  const orbitLook = { mercury: [0.9, 0.006, 1], venus: [0.8, 0.006, 1], earth: [0.18, 0.0042, 0.42], mars: [0.28, 0.0036, 1], jupiter: [0.4, 0.004, 0.8], saturn: [0.35, 0.003, 0.7], uranus: [0.3, 0.0024, 0.55], neptune: [0.3, 0.0016, 0.4] };
  const orbits = {};
  for (const key of Object.keys(world.planets)) {
    const a = world.planets[key].a, [trail, width, opacity] = orbitLook[key], N = 360, pts = [], ang = [];
    for (let i = 0; i < N; i++) { const f = i / N * TAU; pts.push(a * Math.cos(f), a * Math.sin(f), 0); ang.push(f); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    geo.setAttribute('ang', new THREE.Float32BufferAttribute(ang, 1));
    const uniforms = { phi: { value: 0 }, draw: { value: 1 }, opacity: { value: opacity }, trail: { value: trail }, a: { value: a }, w: { value: a * width },
      color: { value: new THREE.Color(0.55, 0.68, 0.95) }, trailColor: { value: new THREE.Color(1.0, 0.86, 0.62) } };
    const line = new THREE.LineLoop(geo, new THREE.ShaderMaterial({ uniforms, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      vertexShader: `attribute float ang; uniform float phi, draw, opacity, trail; varying float vK;
        void main(){ float behind = mod(phi - ang, 6.2831853);
          float shown = step(0.001, draw) * (1.0 - smoothstep(draw * 5.34, draw * 6.2831853, behind));
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vK = 0.21 * opacity * shown * (0.45 + 0.75 * exp(-behind / trail)) * min(1.0, 46.0 / length(mv.xyz) + 0.10);
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 color; varying float vK; void main(){ gl_FragColor = vec4(color * vK, 1.0); }` }));
    const glow = new THREE.Mesh(new THREE.RingGeometry(a - a * width, a + a * width, 360, 1), new THREE.ShaderMaterial({ uniforms, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vXY; void main(){ vXY = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float a, w, phi, trail, draw, opacity; uniform vec3 color, trailColor; varying vec2 vXY;
        void main(){ float t = abs(length(vXY) - a) / w; float core = pow(smoothstep(1.0, 0.0, t), 2.6) * clamp(0.7 / max(fwidth(t), 0.0001), 0.0, 1.0);   // thinner than a pixel: dim it instead of letting it break into dots
          float behind = mod(phi - atan(vXY.y, vXY.x), 6.2831853), tr = exp(-behind / trail);
          float shown = step(0.001, draw) * (1.0 - smoothstep(draw * 5.34, draw * 6.2831853, behind));
          gl_FragColor = vec4(mix(color * 0.10, trailColor * 0.85, tr * tr) * core * opacity * shown, 1.0); }` }));
    line.frustumCulled = glow.frustumCulled = false;
    plane.add(line, glow);
    orbits[key] = { uniforms, line, glow };
  }

  /* ---------- lens flare and dive streaks on a flat layer ---------- */
  const flareParts = [];
  const flareSprite = (map, color = 0xffffff) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true })); overlay.add(s); return s; };
  const glare = flareSprite(own(radial([[0, 'rgba(255,251,240,0.95)'], [0.035, 'rgba(255,240,206,0.62)'], [0.14, 'rgba(255,198,132,0.20)'], [0.45, 'rgba(255,150,90,0.045)'], [1, 'rgba(255,140,80,0)']], 512)));
  const rays = flareSprite(own(raysTexture()));
  const streak = flareSprite(own(radial([[0, 'rgba(255,236,210,0.72)'], [0.3, 'rgba(190,210,255,0.26)'], [1, 'rgba(150,180,255,0)']], 512, 0.06)));
  const ghostTex = own(radial([[0, 'rgba(255,255,255,0.10)'], [0.55, 'rgba(255,255,255,0.10)'], [0.86, 'rgba(255,255,255,0.20)'], [1, 'rgba(255,255,255,0)']], 128));
  for (const [t, size, color] of [[0.42, 0.016, 0x78c8ff], [0.68, 0.034, 0xffaa6e], [1.18, 0.022, 0x96ffd2], [1.52, 0.058, 0xaa96ff], [1.86, 0.030, 0xffd296]]) flareParts.push({ sprite: flareSprite(ghostTex, color), t, size });
  const STREAKS = 150, streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(STREAKS * 6), 3));
  streakGeo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(STREAKS * 6), 3));
  const streakSeed = (() => { const r = seeded(4441), list = []; for (let i = 0; i < STREAKS; i++) list.push([r() * TAU, 0.10 + 0.50 * r(), 0.10 + 0.28 * r(), 0.12 + 0.5 * r()]); return list; })();
  const streakLines = new THREE.LineSegments(streakGeo, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthTest: false, depthWrite: false }));
  streakLines.frustumCulled = false; streakLines.visible = false;
  overlay.add(streakLines);

  /* ---------- sizing and quality; render into a smaller buffer when needed ---------- */
  function applySize() {
    const base = Math.min(renderer.getPixelRatio(), mobile ? 1.5 : 2);
    pixelRatio = tier === 'full' ? base : Math.max(0.5, base * 0.66);
    uPR.value = pixelRatio; moonMaterial.uniforms.pixelsPerCell.value = 2 * pixelRatio;
    camera.aspect = W / H;
    flat.right = W; flat.top = H; flat.updateProjectionMatrix();
    if (economy) {
      const w = Math.max(1, Math.round(W * pixelRatio)), h = Math.max(1, Math.round(H * pixelRatio));
      if (economy.target.width !== w || economy.target.height !== h) economy.target.setSize(w, h);
    }
  }
  function resize(width, height) { W = Math.max(1, width); H = Math.max(1, height); applySize(); }
  function setTier(next) {
    tier = next;
    if (next === 'economy' && !economy) {
      const target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true });
      target.texture.colorSpace = THREE.SRGBColorSpace;
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({
        map: target.texture, depthTest: false, depthWrite: false, toneMapped: false,
      }));
      const copy = new THREE.Scene(); copy.add(plane);
      economy = { target, copy, plane, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
    }
    buildStars(next === 'full' ? 1 : 0.4);
    for (const o of Object.values(orbits)) o.glow.visible = next === 'full';
    applySize();
  }
  setTier('full');
  // Native renderer uses ACES tone mapping; the prototype's authored shading
  // assumes no tone mapping. Keep that local to our own materials.
  for (const graph of [scene, overlay]) graph.traverse(o => { if (o.material) o.material.toneMapped = false; });

  /* ---------- one frame ---------- */
  const tmp = new V3(), ndc = new V3();
  const project = P => { ndc.copy(P).project(camera); return { x: (ndc.x + 1) / 2 * W, y: (1 - ndc.y) / 2 * H, front: ndc.z < 1 }; };
  function place(pose) {
    camera.position.copy(pose.position); camera.quaternion.copy(pose.quaternion); camera.fov = pose.fov;
    const nearest = camera.position.distanceTo(world.M) - R_MOON;
    camera.near = Math.max(0.004, nearest * 0.3); camera.far = 9000;
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }
  function paint(f) {
    // f: { pose, time, skyAngle, grain, sunGain, sunHidden, reveal, orbit, phases, moonSpin, earthSpin, twinkle, streak:{amount, x, y}, moonQuaternion, moonAlt, flareScale }
    place(f.pose);
    uTime.value = f.time;
    sky.position.copy(camera.position);
    sky.quaternion.setFromAxisAngle(world.n, -f.skyAngle);
    stars.material.uniforms.amount.value = f.twinkle;
    const skyGain = f.skyGain ?? 1;
    dome.material.uniforms.gain.value = 0.46 * skyGain; stars.material.uniforms.fade.value = 0.5 + 0.5 * skyGain;
    // Moon
    if (f.moonQuaternion) moonFrame = f.moonQuaternion;
    moon.quaternion.copy(moonFrame).multiply(moonBase).multiply(moonSpin.setFromAxisAngle(new V3(0, 1, 0), f.moonSpin));
    moonMaterial.uniforms.grain.value = tier === 'full' ? f.grain : 0;
    moonMaterial.uniforms.rim.value = f.sunGain;
    moonMaterial.uniforms.gain.value = f.moonNight ?? 1.45;
    moonMaterial.uniforms.alt.value = f.moonAlt ?? 0;
    if (f.moonAlt) moonMaterial.uniforms.altPos.value.set(-0.55, 0.50, 0.66).multiplyScalar(40).applyQuaternion(camera.quaternion).add(camera.position);
    // Earth
    earth.uniforms.center.value.copy(world.E);
    earth.group.visible = f.earthVisible !== false;
    earth.uniforms.fade.value = f.earthGain ?? 1;
    earth.mesh.quaternion.copy(earthTilt).multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), f.earthSpin));
    // Planets ride their orbits; small ones become points of light.
    const focal = H / (2 * Math.tan(camera.fov * core.DEG / 2)), sunAt = project(world.S), sunSize = focal * world.sunRadius / camera.position.distanceTo(world.S);
    for (const [key, p] of Object.entries(planets)) {
      p.phi = f.phases[key];
      p.position.copy(world.at(p.data.a, p.phi));
      p.group.position.copy(p.position); p.uniforms.center.value.copy(p.position);
      const px = focal * p.data.R / camera.position.distanceTo(p.position), at = project(p.position);
      // A planet passing close behind the Sun is lost in its glare rather than showing as a lump on its edge.
      const reveal = (f.reveal[key] ?? 1) * core.smooth((Math.hypot(at.x - sunAt.x, at.y - sunAt.y) - sunSize - 0.3 * px) / (1.2 * sunSize + px));
      // Mercury and Venus stay points of light: seen against the Sun they would only be dark dots.
      const least = key === 'mercury' || key === 'venus' ? 26 : key === 'mars' ? 10 : 0.7;
      p.uniforms.fade.value = reveal * (least > 1 ? core.smooth((px - least) / 4) : 1);
      p.group.visible = reveal > 0.01 && px > least;
      if (p.glint) {
        const show = reveal * (least > 1 ? 1 - core.smooth((px - least) / 4) : 1 - core.smooth((px - 3) / 4));   // a spark while the disc is too small to read
        p.glint.visible = show > 0.01;
        p.glint.position.copy(p.position); p.glint.material.opacity = 0.95 * show;
        p.glint.scale.setScalar((key === 'venus' ? 20 : key === 'mars' ? 17 : 14) * Math.sqrt(H / 720) / focal);
      }
      orbits[key].uniforms.phi.value = p.phi; orbits[key].uniforms.draw.value = f.orbit[key] ?? 1;
    }
    orbits.earth.uniforms.phi.value = world.planets.earth.phi0; orbits.earth.uniforms.draw.value = f.orbit.earth ?? 1;
    // Sun and its glow
    sunMesh.material.uniforms.opacity.value = f.sunDiscGain ?? f.sunGain; sunMesh.visible = (f.sunDiscGain ?? f.sunGain) > 0.01;
    for (const s of sunGlows) { s.material.opacity = s.userData.opacity * f.sunGain; s.visible = f.sunGain > 0.01; }
    renderer.clear?.();
    renderer.render(scene, camera);
    // Flare: only as much as the Sun's disc is in the clear.
    const sunScreen = project(world.S), seen = f.sunGain * (1 - f.sunHidden) * (sunScreen.front ? 1 : 0);
    const edge = Math.min(sunScreen.x, W - sunScreen.x, sunScreen.y, H - sunScreen.y), inFrame = core.smooth((edge + 0.12 * H) / (0.16 * H));
    const s = seen * inFrame * (f.flareScale ?? 1) * (1 + (f.twinkle ?? 0) * 0.035 * Math.sin(f.time * 0.7)), D = Math.hypot(W, H);
    const visible = s > 0.004;
    glare.visible = rays.visible = streak.visible = visible;
    for (const g of flareParts) g.sprite.visible = visible && tier === 'full';
    if (visible) {
      const sx = sunScreen.x, sy = H - sunScreen.y;
      const sunPx = focal * world.sunRadius / camera.position.distanceTo(world.S), glow = Math.max(D * 0.60, sunPx * 21);   // never smaller than the disc it has to drown
      glare.position.set(sx, sy, 0); glare.scale.set(glow, glow, 1); glare.material.opacity = 0.66 * s;
      rays.position.set(sx, sy, 0); rays.scale.set(D * 0.40, D * 0.40, 1); rays.material.opacity = 0.55 * s; rays.material.rotation = 0.05 * Math.sin(f.time * 0.21);
      const wide = D * 0.60 * (W < H ? 0.7 : 1);
      streak.position.set(sx, sy, 0); streak.scale.set(wide, wide * 0.06, 1); streak.material.opacity = 0.8 * s;
      for (const g of flareParts) {
        g.sprite.position.set(sx + (W / 2 - sx) * g.t, sy + (H / 2 - sy) * g.t, 0);
        g.sprite.scale.set(D * g.size * 2, D * g.size * 2, 1); g.sprite.material.opacity = 0.75 * s;
      }
    }
    // Dive streaks radiate from the point the camera is flying at.
    const amount = f.streak?.amount ?? 0;
    streakLines.visible = amount > 0.01;
    if (streakLines.visible) {
      const pos = streakGeo.attributes.position.array, col = streakGeo.attributes.color.array, cx = f.streak.x, cy = H - f.streak.y;
      for (let i = 0; i < STREAKS; i++) {
        const [ang, d0, len, alpha] = streakSeed[i], r0 = D * d0 * (1 + 0.35 * amount), r1 = r0 + D * len * amount, k = alpha * amount, c = Math.cos(ang), sn = Math.sin(ang);
        pos.set([cx + c * r0, cy + sn * r0, 0, cx + c * r1, cy + sn * r1, 0], i * 6);
        col.set([0, 0, 0, 0.84 * k, 0.90 * k, 1.0 * k], i * 6);
      }
      streakGeo.attributes.position.needsUpdate = true; streakGeo.attributes.color.needsUpdate = true;
    }
    renderer.render(overlay, flat);
  }

  function render(f) {
    if (disposed || renderer.getContext().isContextLost()) throw new Error('달 화면의 그래픽 연결이 끊겼어요.');
    const previousTarget = renderer.getRenderTarget(), previousClear = renderer.autoClear;
    const previousError = renderer.debug.onShaderError;
    let failed = false;
    renderer.debug.onShaderError = (...args) => { failed = true; previousError?.(...args); };
    try {
      renderer.autoClear = false;
      if (tier === 'economy') renderer.setRenderTarget(economy.target);
      paint(f);
      if (tier === 'economy') {
        renderer.setRenderTarget(previousTarget);
        renderer.clear?.();
        renderer.render(economy.copy, economy.camera);
      }
      if (failed) throw new Error('달 장면의 셰이더를 준비하지 못했어요.');
    } finally {
      renderer.autoClear = previousClear;
      renderer.debug.onShaderError = previousError;
      if (renderer.getRenderTarget() !== previousTarget) renderer.setRenderTarget(previousTarget);
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const graph of [scene, overlay]) graph.traverse(o => {
      o.geometry?.dispose(); o.material?.dispose();
    });
    for (const t of ownedTextures) t.dispose();
    if (economy) {
      economy.target.dispose(); economy.plane.geometry.dispose(); economy.plane.material.dispose();
    }
  }
  return {
    camera, resize, setTier, render, project, place, dispose,
    get tier() { return tier; }, get pixelRatio() { return pixelRatio; },
    planetPosition: key => (key === 'earth' ? world.E : key === 'moon' ? world.M : key === 'sun' ? world.S : planets[key].position),
    ready: () => settled === TEXTURES.length,
  };
}

/* ---------- frame orchestration and native handoff ---------- */
const core = createCore(THREE);
const world = core.buildWorld();
const ORDER = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
const LABEL_ORDER = ['earth', 'moon', 'jupiter', 'saturn', 'mars', 'venus', 'mercury', 'uranus', 'neptune'];
const NAMES = { mercury: '수성', venus: '금성', earth: '지구', mars: '화성', jupiter: '목성', saturn: '토성', uranus: '천왕성', neptune: '해왕성', moon: '달' };
const FRAME = TAU / world.design.periods.jupiter;
const { smooth, clamp, mix } = core;
const cameraPoint = new THREE.Vector3(), pointNdc = new THREE.Vector3();
function screenPoint(position, camera, width, height) {
  pointNdc.copy(position).project(camera);
  return { x: (1 + pointNdc.x) * width / 2, y: (1 - pointNdc.y) * height / 2 };
}
// Keep the existing game-facing projection API. Actual cockpit geometry, not an
// approximate screen radius, is the authority for the final intro frame.
export function projectIntroMoon(camera, worldCenter, radius, width, height) {
  camera.updateWorldMatrix(true, false);
  cameraPoint.copy(worldCenter).applyMatrix4(camera.matrixWorldInverse);
  const depth = -cameraPoint.z;
  if (!(depth > radius && radius > 0 && width > 0 && height > 0)) return null;
  const denominator = depth * depth - radius * radius;
  const focalX = width * camera.projectionMatrix.elements[0] / 2;
  const diameter = 2 * focalX * radius * Math.sqrt(denominator + cameraPoint.x ** 2) / denominator;
  return { center: screenPoint(worldCenter, camera, width, height), diameter, fov: camera.fov };
}
// The authored phone dive deliberately lets the Moon straddle the camera's
// projection plane. Its finite on-screen horizon is valid, but a complete disc
// has no finite horizontal tangent extent there. Keep the native measurement
// exact and report a bounded, explicitly clipped silhouette only in the intro.
function measureIntroDisc(camera, center, radius, width, height) {
  const exact = projectIntroMoon(camera, center, radius, width, height);
  if (exact) return exact;
  const projected = screenPoint(center, camera, width, height);
  const d = camera.position.distanceTo(center);
  const focal = height / (2 * Math.tan(camera.fov * core.DEG / 2));
  const estimate = d > radius ? 2 * focal * radius / Math.sqrt(d * d - radius * radius) : 4 * Math.max(width, height);
  return { center: { x: Number.isFinite(projected.x) ? clamp(projected.x, -2 * width, 3 * width) : width / 2,
      y: Number.isFinite(projected.y) ? clamp(projected.y, -2 * height, 3 * height) : 2 * height },
    diameter: clamp(estimate, 1, 4 * Math.max(width, height)), fov: camera.fov, clipped: true };
}

// Math-only convenience for tests and debugging. The center is deliberately
// reported in addition to the old anchor/radius/dither shape.
export function sampleIntroCommon(commonMs, width, height, panelRect = null) {
  const path = core.buildPath(world, width, height, panelRect?.top, panelRect);
  const t = clamp(commonMs / 1000, 0, 8), pose = path.sample(t);
  const camera = new THREE.PerspectiveCamera(pose.fov, width / height, 0.004, 9000);
  camera.position.copy(pose.position); camera.quaternion.copy(pose.quaternion); camera.updateMatrixWorld();
  const disc = measureIntroDisc(camera, world.M, core.R_MOON, width, height);
  const crater = core.LIT_RIM.clone().applyQuaternion(path.moonQuaternion).multiplyScalar(core.R_MOON).add(world.M);
  return { ...disc, anchor: screenPoint(crater, camera, width, height), radius: disc.diameter / 2,
    dither: 0.50 * (1 - smooth(t / 1.1)) };
}
const rampIntegral = x => { x = clamp(x, 0, 1); return x ** 3 - 0.5 * x ** 4; };
function spinAngle(seconds, stack) {
  const slow = stack ? 0.4 * (2.5 * rampIntegral((seconds - 1.5) / 2.5) + Math.max(0, seconds - 4)) : 0;
  return TAU / 60 * Math.max(0, seconds - slow);
}
function makeLabels(draw, path, f, seen, elapsed, W, H, panelRect, route, revisiting) {
  const focal = H / (2 * Math.tan(f.pose.fov * core.DEG / 2));
  const sunAt = draw.project(world.S), sunPx = focal * world.sunRadius / seen.sun.dist;
  const labels = [], taken = [];
  for (const id of LABEL_ORDER) {
    const P = draw.planetPosition(id), point = draw.project(P), size = focal * (id === 'moon' ? core.R_MOON : world.planets[id].R) / f.pose.position.distanceTo(P);
    const reveal = id === 'moon' ? f.reveal.earth : f.reveal[id];
    const alpha = (!route && !revisiting ? reveal * (1 - smooth((elapsed - 10.5) / 1.5)) * 0.9 : 0);
    const r = Math.min(size, 60), width = NAMES[id].length * 12 + 12;
    let x, y, place = 'side';
    if (id === 'moon' && path.params.stack) {
      const top = draw.project(seen.limbTop);
      x = Math.min(W - 64, top.x + 0.22 * W); y = top.y + 20; place = 'bare';
    } else if (id === 'moon') { x = point.x - 0.72 * size - 30; y = point.y - 0.72 * size - 14; }
    else if (path.params.stack && id !== 'earth') {
      x = clamp(point.x, width / 2 + 4, W - width / 2 - 4); y = point.y + r + 4; place = 'under';
    } else if (point.x > W - 110) { x = point.x - Math.max(6, r + 4); y = point.y - 6; place = 'flip'; }
    else { x = point.x + Math.max(6, r + 4); y = point.y - 6; }
    const left = place === 'flip' ? x - width : place === 'under' ? x - width / 2 : x;
    const glare = id !== 'moon' && Math.hypot(point.x - sunAt.x, point.y - sunAt.y) < 1.5 * sunPx + 8;
    const clash = taken.some(b => left < b.x + b.width + 4 && left + width + 4 > b.x && Math.abs(y - b.y) < 15);
    const cover = panelRect && left < panelRect.right && left + width > panelRect.left && y < panelRect.bottom && y + 15 > panelRect.top;
    const inside = point.front && (id === 'moon' || (point.x > -2 && point.x < W + 2 && point.y > 0)) && left > 4 && left + width < W - 4 && y > 8 && y + 12 < H;
    const visible = alpha > 0.01 && inside && !glare && !clash && !cover && !(id === 'earth' && seen.earthHidden > 0.8);
    if (visible) taken.push({ x: left, y, width });
    labels.push({ id, label: NAMES[id], x, y, place, visible, alpha: visible ? Math.max(0, reveal) * 0.9 : 0, opacity: visible ? alpha : 0 });
  }
  return labels;
}

export function createIntroMotion({ renderer, texture, textures, qualityLevel=0 }) {
  if (!texture?.image) throw new Error('달 표면 그림을 준비하지 못했어요.');
  const mobile = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(pointer: coarse)').matches : renderer.domElement.clientWidth <= 720;
  if (qualityLevel >= 6) throw new Error('달의 정지 화면으로 전환합니다.');
  const draw = createScene({ renderer, core, world, mobile, textures, texture });
  if (qualityLevel >= 2) draw.setTier('economy');
  let path = null, W = 0, H = 0, lastTop = null;
  let lastSample = null, missedFrames = 0, cached = null, skipped = false, branchSource = null, wasRoute = null;
  function layout(width, height, panelRect) {
    const top = panelRect?.top ?? undefined;
    if (!path || W !== width || H !== height || lastTop === null || Math.abs((top ?? 0) - (lastTop ?? 0)) > 2) {
      W = width; H = height; lastTop = top ?? 0;
      path = core.buildPath(world, W, H, top, panelRect);
      draw.resize(W, H); cached = null; branchSource = null;
    }
  }
  function observeFrameSpacing(commonMs, spinMs, suppliedDelta) {
    const sample = Math.max(commonMs, spinMs);
    const interval = Number.isFinite(suppliedDelta) ? suppliedDelta : lastSample === null ? 0 : sample - lastSample;
    lastSample = sample;
    if (interval <= 0) { missedFrames = 0; return; }
    const budget = mobile ? 34 : 22;
    if (interval > budget * (draw.tier === 'economy' ? 1.85 : 1.15)) missedFrames++;
    else missedFrames = Math.max(0, missedFrames - 2);
    if (draw.tier === 'full' && missedFrames >= 9) { draw.setTier('economy'); missedFrames = 0; }
    else if (draw.tier === 'economy' && missedFrames >= 16) throw new Error('달의 정지 화면으로 전환합니다.');
  }
  return {
    ready: draw.ready,
    render({ commonMs = 0, spinMs = 0, route = null, branchMs = 0, landing = null, panelRect = null,
        pointerX = 0, pointerY = 0, revisiting = false, allowDegrade = true, deltaMs, reduced = false }) {
      const width = renderer.domElement.clientWidth, height = renderer.domElement.clientHeight;
      if (!(width > 0 && height > 0)) return null;
      layout(width, height, panelRect);
      if (!route && allowDegrade && !reduced) observeFrameSpacing(commonMs, spinMs, deltaMs);
      const t = clamp(commonMs / 1000, 0, 8), idle = Math.max(0, (spinMs - INTRO_COMMON_MS) / 1000);
      const elapsed = Math.max(0, spinMs / 1000);
      const time = revisiting ? idle : elapsed;
      const pose = t < 8 ? path.sample(t) : core.idlePose(world, path, idle, pointerX, pointerY);
      if (route !== wasRoute) { branchSource = route ? pose : null; wasRoute = route; }
      const from = branchSource ?? pose;
      const branch = route ? core.branchPose(world, from, route, branchMs, landing, W, H) : null;
      const f = { pose: branch?.pose ?? pose, time, twinkle: reduced ? 0 : smooth(t / 1.1), orbit: {}, reveal: {}, phases: {}, grain: 0,
        sunGain: 1, moonAlt: 0, flareScale: 0.78, earthGain: 1, earthVisible: true };
      if (t < 8) {
        f.grain = 0.5 * (1 - smooth(t / 1.1));
        f.skyGain = smooth((t - 0.9) / 1.6);
        f.moonNight = mix(1, 1.45, smooth(t / 1.6));
        f.sunGain = smooth((t - path.dawnAt) / 0.7);
        f.flareScale = mix(1, 0.78, smooth((t - path.sunriseAt - 0.6) / 2.4));
        ORDER.forEach((key, i) => { f.orbit[key] = smooth((t - (5.3 + 0.2 * i)) / 1.3); f.reveal[key] = smooth((t - (5.5 + 0.2 * i)) / 0.6); });
      } else for (const key of ORDER) { f.orbit[key] = 1; f.reveal[key] = 1; }
      const clock = 0.3 * (revisiting ? 0 : 2.5 * rampIntegral((t - 5.5) / 2.5)) + 0.3 * idle;
      for (const key of ORDER) f.phases[key] = key === 'earth' ? path.phases.earth : path.phases[key] + (TAU / world.design.periods[key] - FRAME) * clock;
      f.skyAngle = FRAME * clock;
      f.moonQuaternion = path.moonQuaternion;
      f.moonSpin = spinAngle(time, path.params.stack);
      f.earthSpin = time * TAU / 40;
      if (route === 'pilot') {
        const s = branchMs / 1000;
        const fade = 1 - smooth((s - 0.70) / 0.32);
        f.sunGain *= fade;
        for (const key of ORDER) { f.orbit[key] *= fade; f.reveal[key] *= fade; }
        f.moonAlt = smooth(s / 0.7) * 0.85;
        // Speed streaks belong to landscape approach only, never the phone rise.
        draw.place(f.pose);
        f.streak = { amount: (!path.params.stack && branch.rho > branch.rhoTo ? 1 : 0) * smooth(s / 0.45) * (1 - smooth((s - 0.54) / 0.16)), ...draw.project(world.M) };
      }
      const seen = core.observe(world, f.pose, W / H);
      f.sunHidden = seen.sunHidden;
      // The dawn glow is independent of the disc; it can play on the limb
      // before the authored sunrise cue without leaking the bright surface.
      f.sunDiscGain = !route && t < 8 ? f.sunGain * smooth((t - path.sunriseAt) / 0.12) : f.sunGain;
      // Render at half cadence for economy on touch devices. Never skip a
      // requested measurement (seek, handoff, resize), and preserve wall time.
      if (!route && allowDegrade && mobile && draw.tier === 'economy' && cached && !skipped && (deltaMs ?? 16) < 29) {
        skipped = true; return { ...cached, skipped: true, quality: draw.tier, stage: draw.tier };
      }
      skipped = false;
      draw.render(f);
      const disc = measureIntroDisc(draw.camera, world.M, core.R_MOON, W, H);
      const sunCenter = draw.project(world.S), earthCenter = draw.project(world.E), horizonY = draw.project(seen.limbTop).y;
      const anchor = disc.center;
      const labels = makeLabels(draw, path, f, seen, elapsed, W, H, panelRect, route, revisiting);
      cached = { ...disc, anchor, quality: draw.tier, stage: draw.tier, spinAngle: f.moonSpin, stack: path.params.stack,
        sunriseAt: path.sunriseAt, sunrise: t >= path.sunriseAt, titleLight: !revisiting && t >= path.sunriseAt && t < path.sunriseAt + 1.6,
        sunHidden: f.sunDiscGain <= 0.01 ? 1 : seen.sunHidden, sunOcclusion: seen.sunHidden, sunDiscGain: f.sunDiscGain, sunOnScreen: seen.sunOnScreen, earthHidden: seen.earthHidden, earthOnScreen: seen.earthOnScreen,
        horizonY, sunCenter, earthCenter, labels, elapsedMs: spinMs, commonMs, skipped: false };
      return cached;
    },
    dispose: draw.dispose,
  };
}
