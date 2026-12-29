// 샛별호 시안의 3D 장면(three.js 0.180, 게임과 같은 판). 궤도 · 진입 · 풍선 · 강하 · 땅.
// 장차 게임에서는 scene-orbit.ts, scene-entry.ts, scene-cloud.ts(풍선·강하), scene-surface.ts, probe-models.ts로 나뉜다.
import * as THREE from 'three';
import * as C from './atmosphere';
import { CONTACT_SECONDS } from './flow';
import { groundShadow } from '../../surface/stage/ground';
import { loadImages, drawMiniMap } from './maps.js';
import { graphicsEnabled } from '../../graphics/config.js';
import { skyPhaseGLSL, atmosphereProfile } from '../../graphics/atmosphere.js';
import { venusCloudDensity, phaseAt } from '../../graphics/clouds.js';
import { createCloudVolume } from '../../graphics/cloud-volume.js';
import { gradeMaterial } from '../../graphics/grade.js';

const DEG = Math.PI / 180;
const EXAG = 25;                                  // 궤도 지구본의 높이 과장 배율
const H_BASE = -3000, H_STEP = 15000 / 255;       // height.png: 값 × 58.8 m − 3000 m
const PAL = { ivory: '#dfd8c7', ceramic: '#a9a99f', alloy: '#787d7b', graphite: '#424b51', inset: '#222c32', brass: '#be9864', amber: '#ffca82', glass: '#354b54', panel: '#2c4470' };

export function latLonDir(lat, lon) {
  const a = lat * DEG, b = lon * DEG;
  return new THREE.Vector3(Math.cos(a) * Math.cos(b), Math.sin(a), -Math.cos(a) * Math.sin(b));
}

// ── 잡음과 지형 ──────────────────────────────────────────────────────
function hash(x, y, s) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s, oct = 5) { let f = 0, a = 0.5, sum = 0; for (let i = 0; i < oct; i++) { f += a * vnoise(x, y, s + i * 17); sum += a; x *= 2.03; y *= 2.03; a *= 0.5; } return f / sum; }
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

function makeTerrainHeight(kind, slab) {
  const seed = { plains: 3, tessera: 7, mountain: 11, volcano: 19 }[kind] ?? 3;
  const micro = (x, z) => slab ? slab(x / 5, z / 5) : 0;            // 판판한 바위의 작은 단차(타일 5 m)
  const base = {
    plains: (x, z) => 0.9 * (fbm(x / 40, z / 40, seed) - 0.5) + 0.35 * (fbm(x / 9, z / 9, seed + 5) - 0.5) + 0.11 * micro(x, z),
    tessera: (x, z) => { const r = 1 - Math.abs(Math.sin(x / 7 + z / 23 + 3 * fbm(x / 60, z / 60, seed))); return 2.6 * r * r * r + 1.6 * (fbm(x / 30, z / 30, seed + 3) - 0.5) + 0.13 * micro(x, z); },
    mountain: (x, z) => 9 * (fbm(x / 35, z / 35, seed) - 0.5) + 4 * (fbm(x / 9, z / 9, seed + 4) - 0.5) + 0.12 * x + 0.2 * micro(x, z),
    volcano: (x, z) => 1.8 * smooth(0.42, 0.58, fbm(x / 16, z / 16, seed)) + 0.7 * (fbm(x / 6, z / 6, seed + 2) - 0.5) + 0.06 * x + 0.1 * micro(x, z),
  }[kind] ?? (() => 0);
  return (x, z) => { const r = Math.hypot(x, z), f = smooth(2.2, 4.8, r); return base(x, z) * f + base(0, 0) * (1 - f) - base(0, 0); };
}

// ── 공용 재료 ───────────────────────────────────────────────────────
function skyDome(radius, directional=false) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, sun: {value:new THREE.Vector3(3,10,4).normalize()}, scatterG:{value:atmosphereProfile('venus').g} },
    defines:directional?{DIRECTIONAL_SKY:1}:{},
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom,sun;uniform float scatterG; varying vec3 vDir;
      ${skyPhaseGLSL}
      void main(){ float y = vDir.y; vec3 c = y > 0.0 ? mix(horizon, top, pow(y, 0.6)) : mix(horizon, bottom, pow(-y, 0.5));
        #ifdef DIRECTIONAL_SKY
          if(y>0.) c=scatterSky(normalize(vDir),sun,scatterG,top,horizon);
        #endif
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), mat);
  m.renderOrder = -10; m.frustumCulled = false;
  return m;
}
const SKY_KEYS = [   // 높이 km, 위, 지평, 아래, 밝기, 보이는 거리 m (교육용 모형)
  [0, '#c9884a', '#a8693a', '#3d2a1a', 0.62, 700],
  [10, '#c48a50', '#a87443', '#5a3d25', 0.66, 2500],
  [32, '#c19866', '#a8845a', '#806040', 0.74, 6000],
  [47, '#d8c393', '#c6ae80', '#a99067', 0.84, 4200],
  [52, '#ede1bf', '#e3d4ad', '#cdb98d', 0.92, 3000],
  [58, '#f6efd8', '#efe5c8', '#ddd0aa', 1.0, 4500],
  [68, '#fbf6e6', '#f4edd6', '#e8dcb8', 1.08, 9000],
  [76, '#9aadd0', '#ece5d2', '#f0e6c8', 1.15, 30000],
];
const _c1 = new THREE.Color(), _c2 = new THREE.Color(), NIGHT = new THREE.Color('#1d2434');
export function skyModel(z, day) {
  let k = 0; while (k < SKY_KEYS.length - 2 && z > SKY_KEYS[k + 1][0]) k++;
  const a = SKY_KEYS[k], b = SKY_KEYS[k + 1], f = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0])));
  const col = i => _c1.set(a[i]).lerp(_c2.set(b[i]), f).clone().lerp(NIGHT, 1 - day);
  return { top: col(1), horizon: col(2), bottom: col(3), light: (a[4] + (b[4] - a[4]) * f) * (0.2 + 0.8 * day), vis: a[5] + (b[5] - a[5]) * f };
}
function cloudDensity(z) {   // 구름 알갱이 그림의 진하기 (교육용 모형: 아래·가운데·위 구름층)
  if(graphicsEnabled('cloudVolume','venus')||graphicsEnabled('scattering','venus'))return venusCloudDensity(z,C.CLOUDS);
  if (z >= 47.5 && z < 50.5) return 0.85;
  if (z >= 50.5 && z < 56.5) return 0.62;
  if (z >= 56.5 && z < 68) return 0.42;
  if (z >= 32 && z < 47.5) return 0.1;
  return 0.03;
}
function puffTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d'), grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(255,255,255,0.95)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.45)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 60; i++) { const r = 8 + (i % 7) * 4, x = 64 + Math.cos(i * 2.4) * (i % 9) * 5, y = 64 + Math.sin(i * 2.4) * (i % 9) * 4; const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,0.18)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function glowTexture(color = '255,180,90') {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, `rgba(${color},1)`); grd.addColorStop(0.35, `rgba(${color},.55)`); grd.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function std(color, extra = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.15, ...extra }); }

// ── 탐사선 모형 (교육용 모형: 부품의 구실만 보이게) ──────────────────────
function makeMotherShip() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.034, 0.034), std(PAL.ivory)));
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.002, 0.028), std(PAL.panel, { metalness: 0.15, roughness: 0.35 }));
  const p1 = panel.clone(); p1.position.x = 0.058; const p2 = panel.clone(); p2.position.x = -0.058; g.add(p1, p2);
  const dish = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.012, 24, 1, true), std(PAL.brass, { side: THREE.DoubleSide, metalness: 0.15 }));
  dish.position.y = 0.026; dish.rotation.x = Math.PI; g.add(dish);
  const radar = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.07), std(PAL.graphite)); radar.position.set(0, -0.022, 0); g.add(radar);
  return g;
}
function makeCapsule() {
  const g = new THREE.Group();
  const shield = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.42, 40), std(PAL.ceramic, { roughness: 0.9 }));
  shield.rotation.z = -Math.PI / 2; shield.position.x = 0.21; g.add(shield);           // 앞(+x)을 향한 열 방패
  const back = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.8, 40), std(PAL.brass, { metalness: 0.1, roughness: 0.55 }));
  back.rotation.z = Math.PI / 2; back.position.x = -0.4; g.add(back);
  g.userData.shield = shield;
  return g;
}
function makeBalloon() {
  const g = new THREE.Group();
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
  const x = cv.getContext('2d'); x.fillStyle = '#eeeae0'; x.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 16; i++) { x.fillStyle = 'rgba(120,110,95,.25)'; x.fillRect(i * 16, 0, 1.5, 64); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const env = new THREE.Mesh(new THREE.SphereGeometry(1.77, 48, 24), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32, metalness: 0.05 }));
  g.add(env);
  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 10.5, 6), std('#d9d3c4')); line.position.y = -1.77 - 5.25; g.add(line);
  const gondola = new THREE.Group(); gondola.position.y = -12.6;
  gondola.add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.0, 16), std(PAL.ivory)));
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.6, 6), std(PAL.graphite)); ant.position.y = -0.8; gondola.add(ant);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.02, 0.02), std(PAL.brass)); arm.position.y = 0.2; gondola.add(arm);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff5a3c' })); lamp.position.set(0, -0.55, 0.12); gondola.add(lamp);
  g.add(gondola);
  g.userData = { env, lamp };
  return g;
}
function makeLander() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.11, 10, 40), std(PAL.brass, { metalness: 0.12, roughness: 0.5 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.16; g.add(ring);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, s = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.25, 6), std(PAL.alloy));
    s.position.set(Math.cos(a) * 0.82, 0.62, Math.sin(a) * 0.82); s.lookAt(0, 1.4, 0); s.rotateX(Math.PI / 2); g.add(s);
  }
  const vessel = new THREE.Mesh(new THREE.SphereGeometry(0.78, 40, 24), std(PAL.ivory, { roughness: 0.45 }));
  vessel.position.y = 1.3; g.add(vessel);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.79, 0.045, 8, 40), std(PAL.brass, { metalness: 0.12, roughness: 0.45, emissive: '#000000' }));
  band.rotation.x = Math.PI / 2; band.position.y = 1.3; g.add(band);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.25, 0.08, 48), std(PAL.ceramic, { roughness: 0.7 }));
  plate.position.y = 2.18; g.add(plate);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.75, 16), std(PAL.ceramic)); mast.position.y = 2.6; g.add(mast);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 8), std(PAL.graphite)); cap.position.y = 3.0; g.add(cap);
  for (const sx of [-1, 1]) {
    const cam = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 12), std(PAL.graphite)); cam.rotation.z = Math.PI / 2; cam.position.set(sx * 0.82, 1.45, 0.2); g.add(cam);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.07, 16), new THREE.MeshStandardMaterial({ color: PAL.glass, metalness: 0.1, roughness: 0.2 })); lens.position.set(sx * 0.94, 1.45, 0.2); lens.rotation.y = sx * Math.PI / 2; g.add(lens);
  }
  const armPivot = new THREE.Group(); armPivot.position.set(0, 0.9, 0.72);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 1.1), std(PAL.alloy)); arm.position.z = 0.55; armPivot.add(arm);
  const bit = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 10), std(PAL.graphite)); bit.position.set(0, -0.12, 1.08); bit.rotation.x = Math.PI; armPivot.add(bit);
  g.add(armPivot);
  g.userData = { armPivot, band, plate };
  return g;
}

// ── 화면 조작 (끌기·집기) ─────────────────────────────────────────────
function makeControls(el, o) {
  const st = { yaw: o.yaw ?? 0, pitch: o.pitch ?? 0, dist: o.dist ?? 3, touched: 0, pointers: new Map(), pinch: 0, moved: 0, onTap: null, enabled: true };
  el.addEventListener('pointerdown', e => { if (!st.enabled) return; el.setPointerCapture?.(e.pointerId); st.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); st.moved = 0; st.touched = performance.now(); });
  el.addEventListener('pointermove', e => {
    const p = st.pointers.get(e.pointerId); if (!p || !st.enabled) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; st.moved += Math.abs(dx) + Math.abs(dy);
    if (st.pointers.size === 1) { st.yaw -= dx * (o.rotSpeed ?? 0.006); st.pitch = Math.max(o.minPitch ?? -1.2, Math.min(o.maxPitch ?? 1.2, st.pitch + dy * (o.rotSpeed ?? 0.006))); }
    else if (st.pointers.size === 2) {
      const [a, b] = [...st.pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (st.pinch) st.dist = Math.max(o.minDist ?? 1, Math.min(o.maxDist ?? 10, st.dist * st.pinch / d));
      st.pinch = d;
    }
    st.touched = performance.now();
  });
  const up = e => { const tap = st.pointers.size === 1 && st.moved < 7; st.pointers.delete(e.pointerId); st.pinch = 0; if (tap && st.onTap) st.onTap(e); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', e => { st.pointers.delete(e.pointerId); st.pinch = 0; });
  el.addEventListener('wheel', e => { if (!st.enabled) return; e.preventDefault(); st.dist = Math.max(o.minDist ?? 1, Math.min(o.maxDist ?? 10, st.dist * (1 + Math.sign(e.deltaY) * 0.08))); st.touched = performance.now(); }, { passive: false });
  st.idle = () => performance.now() - st.touched > 2500;
  return st;
}

export async function createView3D(canvas, { signal=new AbortController().signal, reduced = false, onPickSite } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const gl=renderer.getContext(), debug=gl.getExtension('WEBGL_debug_renderer_info');
  const software=/swiftshader|llvmpipe|softpipe|software rasterizer/i.test(String(gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)??''));
  const light = software || innerWidth < 760 || navigator.hardwareConcurrency <= 4;
  const directionalSky=!light&&graphicsEnabled('scattering','venus');
  let volume=null;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, light ? 1.25 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.autoClear = false;
  const models=import.meta.env.VITE_LANDING_REMASTER==='1'
    ? await import('../../landing/remaster/assets.js').then(({loadAssets,limitedLoad,mobileTier})=>
      limitedLoad(signal,active=>loadAssets('venus',mobileTier(),active,'venus'))).catch(()=>null)
    : null;
  const imgs = await loadImages(light);
  const loader = new THREE.TextureLoader();
  const load = (src, srgb = true) => new Promise((ok, no) => loader.load(src, t => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; ok(t); }, undefined, no));
  const [radarTex, cloudTex, heightTex, groundTex] = await Promise.all([load((light ? './venus-probe/radar_1k.jpg':'./venus-probe/radar_2k.jpg')), load('./assets/system/tex/venus_atmo.webp'), load('./venus-probe/height_1k.png', false), load('./venus-probe/ground.jpg')]);
  for (const t of [radarTex, cloudTex, heightTex]) { t.wrapS = THREE.RepeatWrapping; }
  groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
  const slab = await (async () => {           // 바위 단차 표 (ground_h.png, 4 m 타일)
    const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = './venus-probe/ground_h.png'; });
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'); x.drawImage(im, 0, 0, 128, 128);
    const d = x.getImageData(0, 0, 128, 128).data;
    return (u, v) => { const px = ((Math.floor(u * 128) % 128) + 128) % 128, py = ((Math.floor(v * 128) % 128) + 128) % 128; return d[(py * 128 + px) * 4] / 255 - 0.5; };
  })();
  const puff = puffTexture(), glow = glowTexture(), dustGlow = glowTexture('220,170,120');
  const el = canvas.parentElement;
  let stageName = 'intro', W = 1, H = 1;

  canvas.dataset.assetTier=models?.tier??'basic';
  function equipment(id,keys,fallback) {
    const item=models?.part('venus-'+id);
    if(!item||keys.some(k=>!item.getObjectByName(k)))return fallback();
    for(const key of keys)item.userData[key]=item.getObjectByName(key);
    if(item.userData.band){
      const band=item.userData.band;
      band.material=band.material.clone();
    }
    return item;
  }
  const landerModel=()=>equipment('lander',['armPivot','band','plate'],makeLander);
  const balloonModel=()=>equipment('balloon',['env','lamp'],makeBalloon);
  function resize() {
    W = el.clientWidth || innerWidth; H = el.clientHeight || innerHeight;
    if(software)renderer.setPixelRatio(Math.min(devicePixelRatio||1,1,880/Math.max(W,H)));
    renderer.setSize(W, H, false);
    for (const sc of Object.values(scenes)) if (sc) { sc.camera.aspect = W / H; sc.camera.updateProjectionMatrix(); if (sc.bgCamera) { sc.bgCamera.aspect = W / H; sc.bgCamera.updateProjectionMatrix(); } }
  }
  // 아래 판이 가린 만큼 장면의 가운데를 위로 올린다(폰).
  function visibleFraction() {
    const panel = canvas.ownerDocument.getElementById('panel');
    const covered = panel && !panel.hidden && W < 760 ? Math.max(0, H - panel.getBoundingClientRect().top) : 0;
    if (panel && !panel.hidden && W >= 760) return Math.max(0.5, Math.min(1, (panel.getBoundingClientRect().left - 20) / W * 1.6));
    return Math.max(0.3, (H - covered - 80) / H);
  }
  /** 대상(높이 m)이 보이는 곳 높이의 fill만큼 차게 하는 카메라 거리. */
  function fitDistance(cam, heightM, fill = 0.7) { return heightM / fill / (2 * Math.tan(cam.fov * DEG / 2) * visibleFraction()); }
  function viewOffset(cam) {
    const panel = canvas.ownerDocument.getElementById('panel');
    if (panel && !panel.hidden && W >= 760) {          // 넓은 화면: 판이 오른쪽에 있으니 장면의 가운데를 왼쪽으로
      const r = panel.getBoundingClientRect();
      cam.setViewOffset(W, H, Math.max(0, (W - r.left) / 2), 0, W, H);
      return;
    }
    const covered = panel && !panel.hidden && W < 760 ? Math.max(0, H - panel.getBoundingClientRect().top) : 0;
    const shift = Math.min(H * 0.32, covered * 0.5);
    cam.setViewOffset(W, H, 0, shift, W, H);
  }

  // ── ② 궤도 ──────────────────────────────────────────────────────
  function makeOrbit() {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, W / H, 0.01, 300);
    const starGeo = new THREE.BufferGeometry(), sp = [];
    for (let i = 0; i < 1800; i++) { const v = new THREE.Vector3(hash(i, 1, 5) - 0.5, hash(i, 2, 5) - 0.5, hash(i, 3, 5) - 0.5).normalize().multiplyScalar(120); sp.push(v.x, v.y, v.z); }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#cfd8ff', size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0.85 })));
    const uniforms = {
      radarTex: { value: radarTex }, cloudTex: { value: cloudTex }, heightTex: { value: heightTex },
      mode: { value: 0 }, sweep: { value: 0 }, hcol: { value: 0 }, exag: { value: EXAG }, relief: { value: 0 },
      lightDir: { value: new THREE.Vector3(1, 0.4, 1).normalize() }, camPos: { value: new THREE.Vector3() },
    };
    const planet = new THREE.Mesh(new THREE.SphereGeometry(1, light?128:256, light?64:128), new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `uniform sampler2D heightTex; uniform float exag; uniform float relief;
        varying vec2 vUv; varying vec3 vWorld; varying vec3 vNormalW;
        void main(){ vUv = uv; float h = texture2D(heightTex, uv).r * 255.0 * ${H_STEP.toFixed(6)} + ${H_BASE.toFixed(1)};
          vec3 p = position * (1.0 + relief * exag * h / 6051800.0);
          vec4 w = modelMatrix * vec4(p, 1.0); vWorld = w.xyz; vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform sampler2D radarTex; uniform sampler2D cloudTex; uniform sampler2D heightTex;
        uniform float mode; uniform float sweep; uniform float hcol; uniform vec3 lightDir; uniform vec3 camPos;
        varying vec2 vUv; varying vec3 vWorld; varying vec3 vNormalW;
        vec3 ramp(float t){ return t < 0.33 ? mix(vec3(0.12,0.25,0.55), vec3(0.2,0.6,0.45), t/0.33) : t < 0.66 ? mix(vec3(0.2,0.6,0.45), vec3(0.9,0.8,0.35), (t-0.33)/0.33) : mix(vec3(0.9,0.8,0.35), vec3(0.95,0.45,0.25), (t-0.66)/0.34); }
        void main(){
          vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld))); if (dot(n, vWorld) < 0.0) n = -n;
          vec3 V = normalize(camPos - vWorld); vec3 N0 = normalize(vNormalW);
          float lam = max(dot(N0, normalize(lightDir)), 0.0);
          vec3 cloud = texture2D(cloudTex, vUv).rgb;
          float rim = pow(1.0 - max(dot(N0, V), 0.0), 2.5);
          vec3 optical = cloud * (0.05 + 1.05 * lam) + vec3(0.9, 0.8, 0.55) * rim * 0.25 * lam;
          float rad = texture2D(radarTex, vUv).r;
          float hm = texture2D(heightTex, vUv).r;
          vec3 rcol = vec3(1.0, 0.68, 0.38) * (0.18 + 0.95 * rad);
          rcol = mix(rcol, ramp(clamp((hm - 0.12) / 0.55, 0.0, 1.0)) * (0.4 + 0.75 * rad), hcol);
          float shade = 0.5 + 0.65 * max(dot(n, V), 0.0);
          vec3 radar = rcol * shade;
          float reveal = 1.0 - smoothstep(sweep - 0.004, sweep + 0.004, vUv.x);
          vec3 col = mix(optical, radar, mode * reveal);
          col += vec3(1.0, 0.85, 0.55) * mode * (1.0 - smoothstep(0.0, 0.006, abs(vUv.x - sweep))) * step(sweep, 0.998) * 1.4;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    scene.add(planet);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(1.045, 96, 48), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
      uniforms: { camPos: uniforms.camPos, strength: { value: 1 } },
      vertexShader: 'varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform vec3 camPos; uniform float strength; varying vec3 vN; varying vec3 vW;
        void main(){ vec3 V = normalize(vW - camPos); float d = length(cross(vW, V));
          float g = clamp((1.045 - d) / 0.045, 0.0, 1.0); g = g * g * step(1.0, d + 0.002);
          gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * g * 0.75 * strength, g * strength);
          #include <colorspace_fragment>
        }`,
    }));
    scene.add(halo);
    const ship = makeMotherShip(); scene.add(ship);
    scene.add(new THREE.HemisphereLight('#ffffff', '#30384a', 1.2)); const dl = new THREE.DirectionalLight('#ffffff', 1.6); dl.position.set(3, 2, 4); scene.add(dl);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.03, 1, 12, 1, true), new THREE.MeshBasicMaterial({ color: '#ffd28a', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(beam);
    const pins = new THREE.Group(); scene.add(pins);
    const pinMeshes = new Map();
    for (const s of C.SITES) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffca82' }));
      pins.add(m); pinMeshes.set(s.id, m);
    }
    const ctl = makeControls(el, { yaw: 1.2, pitch: 0.18, dist: 3.5, minDist: 2.2, maxDist: 7, minPitch: -1.35, maxPitch: 1.35, rotSpeed: 0.006 });
    let goal = null, shipT = 0;
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    ctl.onTap = e => {
      if (stageName !== 'orbit') return;
      const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObject(planet)[0];
      if (!hit) return;
      const p = hit.point.clone().normalize();
      let best = null, bestD = 1;
      for (const s of C.SITES) { const d = 1 - p.dot(latLonDir(s.lat, s.lon)); if (d < bestD) { bestD = d; best = s; } }
      if (best && bestD < 1 - Math.cos(14 * DEG)) onPickSite?.(best.id);
    };
    function sitePos(s, relief) { return latLonDir(s.lat, s.lon).multiplyScalar(1 + relief * EXAG * s.h / 6051800 + 0.004); }
    return {
      scene, camera, ctl,
      enter() { ctl.enabled = true; },
      focus(id) { const s = C.siteById(id), d = latLonDir(s.lat, s.lon); goal = { yaw: Math.atan2(d.x, d.z), pitch: Math.asin(d.y) * 0.85 }; },
      update(S, dt) {
        const radarMode = S.view === 'radar' ? 1 : 0;
        uniforms.mode.value += (radarMode - uniforms.mode.value) * Math.min(1, dt * 4);
        uniforms.relief.value += (radarMode - uniforms.relief.value) * Math.min(1, dt * 2);
        uniforms.sweep.value = S.sweep; uniforms.hcol.value += ((S.heightColor ? 1 : 0) - uniforms.hcol.value) * Math.min(1, dt * 5);
        halo.material.uniforms.strength.value = 1 - 0.6 * uniforms.mode.value;
        if (goal) { const k = Math.min(1, dt * 2.5); let dy = goal.yaw - ctl.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); ctl.yaw += dy * k; ctl.pitch += (goal.pitch - ctl.pitch) * k; ctl.dist += (2.9 - ctl.dist) * k; if (Math.abs(dy) < 0.003 && Math.abs(goal.pitch - ctl.pitch) < 0.003) goal = null; }
        else if (!reduced && ctl.idle() && !S.siteId) ctl.yaw += dt * 0.05;
        // 화면 비율에 맞춰 행성 지름이 보이는 폭의 약 80%가 되게 거리를 정한다(사용자가 집어 바꾼 배율은 곱한다).
        const vf = camera.fov * DEG, hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect), fit = 1.0 / Math.sin(Math.min(vf, hf) / 2 * 0.8);
        const cp = new THREE.Vector3(Math.cos(ctl.pitch) * Math.sin(ctl.yaw), Math.sin(ctl.pitch), Math.cos(ctl.pitch) * Math.cos(ctl.yaw)).multiplyScalar(fit * ctl.dist / 3.5);
        camera.position.copy(cp); camera.lookAt(0, 0, 0); uniforms.camPos.value.copy(cp);
        uniforms.lightDir.value.copy(cp).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.6).add(new THREE.Vector3(0, 0.25, 0)).normalize();
        shipT += dt * (reduced ? 0.1 : 0.3);
        const inc = 85.5 * DEG, a = shipT, r = 1.22;
        ship.position.set(Math.cos(a) * r, Math.sin(a) * Math.sin(inc) * r, Math.sin(a) * Math.cos(inc) * r);
        ship.lookAt(0, 0, 0);
        beam.visible = radarMode === 1;
        if (beam.visible) { const mid = ship.position.clone().multiplyScalar(0.5 + 0.5 / r); beam.position.copy(mid); beam.scale.set(1, ship.position.length() - 1, 1); beam.lookAt(0, 0, 0); beam.rotateX(Math.PI / 2); }
        for (const s of C.SITES) { const m = pinMeshes.get(s.id); m.position.copy(sitePos(s, uniforms.relief.value)); m.visible = radarMode === 1 && S.sweep > (C.wrap180(s.lon) + 180) / 360; m.scale.setScalar(S.siteId === s.id ? 1.6 : 1); }
        viewOffset(camera);
      },
      project(S) {
        const out = [], v = new THREE.Vector3(), camDir = camera.position.clone().normalize();
        for (const s of C.SITES) {
          const p = sitePos(s, uniforms.relief.value); v.copy(p).project(camera);
          const facing = p.clone().normalize().dot(camDir);
          out.push({ id: s.id, x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H - 4, visible: S.view === 'radar' && S.sweep > (C.wrap180(s.lon) + 180) / 360 && facing > 0.12, far: facing < 0.4 });
        }
        return out;
      },
    };
  }

  // ── ③ 진입 ──────────────────────────────────────────────────────
  // 앞 장면(m)과 배경(km)을 따로 그린다. 두 카메라는 같은 방향을 본다: +x = 나아가는 쪽, +y = 위(행성 반대쪽).
  function makeEntry() {
    const bg = new THREE.Scene(), bgCamera = new THREE.PerspectiveCamera(55, W / H, 1, 30000);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, W / H, 0.05, 30000);
    const R = C.R_VIRA / 1e3;
    const pivot = new THREE.Group(); bg.add(pivot);
    const planet = new THREE.Mesh(new THREE.SphereGeometry(R, 192, 96), new THREE.MeshStandardMaterial({ map: cloudTex, roughness: 1, metalness: 0 }));
    planet.rotation.x = Math.PI / 2;                 // 극을 옆으로 돌려 카메라 아래가 적도가 되게(극의 텍스처 모임을 피함)
    pivot.add(planet);
    const atm = new THREE.Mesh(new THREE.SphereGeometry(R + 90, 128, 64), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, uniforms: { camPos: { value: new THREE.Vector3() } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform vec3 camPos; varying vec3 vW;
        void main(){ vec3 V = normalize(vW - camPos); float tca = dot(-camPos, V); float d = length(camPos + V * tca);
          float g = clamp((${(R + 90).toFixed(1)} - d) / 90.0, 0.0, 1.0); g = pow(g, 1.6) * step(${R.toFixed(1)}, d);
          gl_FragColor = vec4(vec3(1.0, 0.82, 0.55) * g * 1.3, g);
          #include <colorspace_fragment>
        }`,
    }));
    bg.add(atm);
    const starGeo = new THREE.BufferGeometry(), sp = [];
    for (let i = 0; i < 1400; i++) { const v = new THREE.Vector3(hash(i, 4, 9) - 0.5, hash(i, 5, 9) - 0.5, hash(i, 6, 9) - 0.5).normalize().multiplyScalar(25000); sp.push(v.x, v.y, v.z); }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#dfe6ff', size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0.85 }));
    bg.add(stars);
    const sunB = new THREE.DirectionalLight('#fff1da', 2.2); sunB.position.set(0.9, 0.35, -0.5); bg.add(sunB); bg.add(new THREE.AmbientLight('#3a3f55', 0.5));
    // 앞 장면
    const sky = skyDome(20000,directionalSky); scene.add(sky);
    const hemi = new THREE.HemisphereLight('#fff3df', '#4a3a28', 1.2), key = new THREE.DirectionalLight('#ffffff', 1.3); key.position.set(-3, 5, 4); scene.add(hemi, key);
    const cap = equipment('entry',['shield'],makeCapsule); scene.add(cap);
    const plasma = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 } },
      vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix*normal); vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform float k; uniform float t; varying vec3 vN; varying vec3 vP;
        void main(){ float f = pow(1.0 - abs(vN.z), 1.2); float flick = 0.97 + 0.03*sin(t*3.0 + vP.y*6.0 + vP.z*5.0);
          vec3 c = mix(vec3(1.0,0.42,0.12), vec3(1.0,0.93,0.78), f) * k * flick; gl_FragColor = vec4(c * 1.8, k * (0.25 + 0.75*f));
          #include <colorspace_fragment>
        }`,
    }));
    plasma.scale.set(0.5, 1.05, 1.05); plasma.position.x = 0.5; scene.add(plasma);
    const trailMat = new THREE.SpriteMaterial({ map: glow, color: '#ff9a4a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const trail = []; for (let i = 0; i < 46; i++) { const s = new THREE.Sprite(trailMat.clone()); scene.add(s); trail.push(s); }
    const lineGeo = new THREE.BufferGeometry(), lp = new Float32Array(240 * 6);
    for (let i = 0; i < 240; i++) { const a = hash(i, 7, 3) * Math.PI * 2, r = 2.5 + hash(i, 8, 3) * 14, x = (hash(i, 9, 3) - 0.5) * 300; lp.set([x, Math.sin(a) * r, Math.cos(a) * r, x - 6, Math.sin(a) * r, Math.cos(a) * r], i * 6); }
    lineGeo.setAttribute('position', new THREE.BufferAttribute(lp, 3));
    const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: '#ffe2b8', transparent: true, opacity: 0.5 }));
    scene.add(lines);
    const chute = new THREE.Group();
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(2.4, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2.2), new THREE.MeshStandardMaterial({ color: '#e8742c', side: THREE.DoubleSide, roughness: 0.8 }));
    chute.add(canopy);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, l = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 4.6, 4), std('#e8e2d6')); l.position.set(Math.cos(a) * 1.1, -2.2, Math.sin(a) * 1.1); l.lookAt(0, -4.5, 0); l.rotateX(Math.PI / 2); chute.add(l); }
    scene.add(chute);
    const balloon = balloonModel(); scene.add(balloon);
    const entryClouds = makeCloudField(scene, 160);
    const shield = cap.userData.shield;
    const fwd = new THREE.Vector3(), q = new THREE.Quaternion();
    let t = 0;
    return {
      scene, camera, bg, bgCamera, useBg: true,
      enter() { t = 0; shield.position.set(0.21, 0, 0); shield.rotation.set(0, 0, -Math.PI / 2); cap.visible = true; cap.position.set(0, 0, 0); cap.rotation.set(0, 0, 0); balloon.visible = false; chute.visible = false; scene.fog = null; },
      update(S, dt) {
        t += dt;
        const E = S.entry, zk = E.z, high = E.phase === 'interface' || E.phase === 'plasma' || E.phase === 'slow';
        this.useBg = high;
        if (high) {
          hemi.groundColor.set('#4a3a28');
          scene.fog = null; sky.visible = false; entryClouds.update(200, 0, new THREE.Color('#ffffff'));
          const ang = (E.sim * E.v / 1000 * 0.9) / R;            // 지나온 거리만큼 행성을 뒤로 돌린다
          pivot.rotation.z = ang;
          const pos = new THREE.Vector3(0, R + zk, 0);
          bgCamera.position.copy(pos);
          const pitch = -7 * DEG - Math.max(0, (90 - zk) / 90) * 8 * DEG;
          fwd.set(Math.cos(pitch), Math.sin(pitch), 0.18).normalize();
          bgCamera.up.set(0, 1, 0); bgCamera.lookAt(pos.clone().add(fwd));
          atm.material.uniforms.camPos.value.copy(pos);
          stars.material.opacity = Math.min(0.85, Math.max(0, (zk - 72) / 50));
          // 앞 카메라 = 배경 카메라와 같은 방향, 캡슐 뒤 8 m
          const shake = reduced ? 0 : Math.min(0.05, E.g / 500);
          const retreat=smooth(4.6,6.4,E.real);
          camera.position.copy(fwd).multiplyScalar(-8.5-retreat*3).add(new THREE.Vector3(0, 1.9+retreat*1.2, 6.2+retreat*2));
          camera.up.set(0, 1, 0); camera.lookAt(fwd.clone().multiplyScalar(1.2).add(new THREE.Vector3(0, -0.4, 0)));
          camera.position.add(new THREE.Vector3(Math.sin(t * 5) * shake, Math.sin(t * 4) * shake, Math.sin(t * 6) * shake));
          bgCamera.quaternion.copy(camera.quaternion);
          cap.rotation.set(0, 0, Math.atan2(fwd.y, fwd.x)); cap.position.set(0, 0, 0);
          const heat = E.heat;
          plasma.visible = heat > 0.01; plasma.rotation.copy(cap.rotation); plasma.position.copy(fwd).multiplyScalar(0.5);
          plasma.material.uniforms.k.value = Math.min(1, heat * 1.4); plasma.material.uniforms.t.value = t;
          trail.forEach((s, i) => { const f = ((t * 3 + i / trail.length) % 1), sp = 0.5 + f * 1.8; s.visible = heat > 0.02; s.position.copy(fwd).multiplyScalar(0.1 - f * 10).add(new THREE.Vector3(0, (hash(i, 1, 1) - 0.5) * sp, (hash(i, 2, 1) - 0.5) * sp)); s.scale.setScalar((0.8 + f * 2.4) * heat); s.material.opacity = (1 - f) * heat; });
          const sp = E.v / 1000, pa = lineGeo.attributes.position.array;
          for (let i = 0; i < 240; i++) { let x = pa[i * 6] - dt * sp * 40; if (x < -150) x += 300; pa[i * 6] = x; pa[i * 6 + 3] = x - Math.min(14, 1 + sp * 1.6); }
          lineGeo.attributes.position.needsUpdate = true;
          lines.visible = true; lines.material.opacity = Math.min(0.55, sp / 6); lines.rotation.copy(cap.rotation);
          chute.visible = false; balloon.visible = false; cap.visible = true;
        } else {
          // 음속 아래: 구름 속. 낙하산 → (64 km) 풍선 꺼내 채우기 → 낙하산을 떼고 떠오름
          sky.visible = true; plasma.visible = false; lines.visible = false; trail.forEach(s => { s.visible = false; }); hemi.groundColor.set('#a89878');
          const sk = skyModel(zk, 0.45);
          sky.material.uniforms.top.value.copy(sk.top); sky.material.uniforms.horizon.value.copy(sk.horizon); sky.material.uniforms.bottom.value.copy(sk.bottom);
          scene.fog = new THREE.Fog(sk.horizon, 30, 2600); hemi.intensity = 0.7 + 1.0 * sk.light; key.intensity = 1.0 * sk.light;
          entryClouds.update(zk, 0, sk.horizon.clone().lerp(new THREE.Color('#ffffff'), 0.35));
          chute.visible = E.phase !== 'float' || E.inflate < 1.01;
          cap.rotation.set(0, 0, Math.PI / 2);                   // 열 방패가 아래
          const chuteY = 6.5;
          chute.position.set(0, chuteY, 0); chute.scale.setScalar(Math.min(1, 0.15 + E.chute * 1.7));
          shield.position.set(0.21 - E.chute * 0, 0, 0);
          if (E.phase === 'chute') { shield.position.x = 0.21 + E.chute * 7; cap.visible = true; balloon.visible = false; cap.position.set(0, 0, 0);
            camera.position.set(-9, 1.5, 9); camera.lookAt(0, 2.6, 0); }
          else {
            cap.visible = E.phase === 'inflate' && E.inflate < 0.7; cap.position.y = -E.inflate * 20;
            balloon.visible = true;
            const s = Math.max(0.06, Math.min(1, E.phase === 'float' ? 1 : E.inflate));
            balloon.scale.set(s, s, s);
            let by = chuteY - 4.6 - 1.77 * s;
            if (E.phase === 'float') { const f = E.inflate === 1 ? Math.min(1, (S.entry.real - 9.1) / 0.9) : 0; chute.position.y = chuteY - f * 6; by += f * 3; chute.visible = f < 0.95; }
            balloon.position.set(0, by, 0);
            const floatBlend=E.phase==='float'?smooth(9.1,10,E.real):0;
            // Match the first buoyant observation framing as inflation ends.
            balloon.position.y*=1-floatBlend;
            const bDist=fitDistance(camera,8.5,.75);
            const floatCam=new THREE.Vector3(Math.cos(.05)*Math.sin(.6)*bDist,Math.sin(.05)*bDist-1.6,Math.cos(.05)*Math.cos(.6)*bDist);
            camera.position.set(-15,by-3,14).lerp(floatCam,floatBlend);
            camera.lookAt(new THREE.Vector3(0,by-4,0).lerp(new THREE.Vector3(0,-1.6,0),floatBlend));
          }
        }
        viewOffset(camera); viewOffset(bgCamera);
      },
    };
  }

  // ── ④ 풍선과 ⑤ 강하: 구름 속 장면 ────────────────────────────────────
  function makeCloudField(scene, count) {
    if(light) count=Math.ceil(count/2);
    const sprites = [];
    for (let i = 0; i < count; i++) {
      const m = new THREE.SpriteMaterial({ map: puff, color: '#ffffff', transparent: true, depthWrite: false, fog: true, opacity: 0.5 });
      const s = new THREE.Sprite(m);
      s.userData = { zc: 44 + hash(i, 3, 21) * 26, x: (hash(i, 4, 21) - 0.5) * 7000, y0: 0, z: (hash(i, 5, 21) - 0.5) * 7000, size: 380 + hash(i, 6, 21) * 900 };
      s.scale.setScalar(s.userData.size);
      scene.add(s); sprites.push(s);
    }
    return {
      update(zView, shearDt, tint) {
        for (const s of sprites) {
          const u = s.userData, dy = (u.zc - zView) * 1000;
          u.x += (C.wind(u.zc) - C.wind(zView)) * (reduced&&graphicsEnabled('scattering','venus')?0:shearDt);
          if (u.x > 3500) u.x -= 7000; if (u.x < -3500) u.x += 7000;
          s.position.set(u.x, dy, u.z);
          const d = cloudDensity(u.zc);
          s.material.opacity = d * (scene.userData.volumeVisible ? .52 : .8) * Math.max(0, 1 - Math.abs(dy) / 4500);
          s.material.color.copy(tint).multiplyScalar(0.8 + 0.32 * hash(u.size | 0, 7, 3));
          s.visible = s.material.opacity > 0.01;
        }
      },
    };
  }
  function makeBalloonScene() {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, W / H, 0.1, 20000);
    const sky = skyDome(15000,directionalSky); scene.add(sky);
    scene.fog = new THREE.Fog('#ffffff', 60, 4000);
    const hemi = new THREE.HemisphereLight('#ffffff', '#ccbb99', 1.4), sunL = new THREE.DirectionalLight('#fff6e6', 1.2); sunL.position.set(3, 10, 4);
    scene.add(hemi, sunL);
    const balloon = balloonModel(); scene.add(balloon);
    const fill = new THREE.PointLight('#b9c6ff', 0, 0, 0); scene.add(fill);
    const clouds = makeCloudField(scene, 420);
    const near = [];
    for (let i = 0; i < (light?75:150); i++) {
      const m = new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false, fog: false, opacity: 0.6 });
      const sp = new THREE.Sprite(m);
      const a = hash(i, 11, 77) * Math.PI * 2, r = 70 + hash(i, 12, 77) * 900;
      sp.userData = { x: Math.cos(a) * r, z: Math.sin(a) * r, r, off: hash(i, 13, 77) * 3000, size: 50 + hash(i, 14, 77) * 230, shade: 0.8 + 0.25 * hash(i, 15, 77) };
      sp.scale.set(sp.userData.size * 1.6, sp.userData.size, 1);
      scene.add(sp); near.push(sp);
    }
    const ctl = makeControls(el, { yaw: 0.6, pitch: 0.05, dist: 28, minDist: 14, maxDist: 70, minPitch: -0.9, maxPitch: 0.9 });
    let t = 0;
    return {
      scene, camera, ctl,
      enter() { ctl.enabled = true; },
      update(S, dt) {
        t += dt;
        const B = S.balloon, hour = C.localSolarHour(B.lon, C.subsolarLon(B.hours, B.sub0));
        const elev = Math.sin((hour - 6) / 12 * Math.PI), day = smooth(-0.15, 0.22, elev);
        const sk = skyModel(B.z, day);
        const sunDir=sky.material.uniforms.sun.value;
        sunDir.set(Math.cos((hour-6)/12*Math.PI),elev,.45).normalize();
        if(directionalSky)sunL.position.copy(sunDir);
        sky.material.uniforms.top.value.copy(sk.top); sky.material.uniforms.horizon.value.copy(sk.horizon); sky.material.uniforms.bottom.value.copy(sk.bottom);
        scene.fog.color.copy(sk.horizon); scene.fog.far = sk.vis * (0.6 + 0.4 * day) + 600; scene.fog.near = 40;
        hemi.color.copy(sk.top); hemi.groundColor.copy(sk.bottom); hemi.intensity = 0.25 + 1.35 * sk.light;
        sunL.intensity = 1.3 * sk.light * day;
        clouds.update(B.z, dt * 3600 * 0.02, sk.horizon.clone().lerp(new THREE.Color('#ffffff'), 0.5 * day));
        // 가까운 구름: 풍선 높이 둘레 ±1.5 km에서 돌려 쓴다(오르면 아래로 지나간다). 진하기는 그 높이의 구름층(교육용 모형)
        for (const sp of near) {
          const u = sp.userData, dy = ((u.off - B.z * 1000) % 3000 + 3000) % 3000 - 1500;
          sp.position.set(u.x, dy, u.z);
          const d = cloudDensity(B.z + dy / 1000);
          sp.material.opacity = Math.min(0.9, d * (scene.userData.volumeVisible ? .72 : 1.1) * (1 - Math.abs(dy) / 1500) * (1 - u.r / 1250));
          if (day > 0.5) sp.material.color.copy(sk.horizon).lerp(new THREE.Color('#fffdf6'), 0.3).multiplyScalar(u.shade);
          else sp.material.color.copy(sk.horizon).lerp(new THREE.Color('#6f7a96'), 0.55).multiplyScalar(u.shade);
          sp.visible = sp.material.opacity > 0.02;
        }
        balloon.userData.lamp.visible = day < 0.5 && Math.sin(t * 5) > 0;
        fill.intensity = (1 - day) * 2.2; fill.position.copy(camera.position).multiplyScalar(0.6).add(new THREE.Vector3(0, 6, 0));
        if (!reduced) { balloon.position.y = Math.sin(t * 0.7) * 0.25; balloon.rotation.y += dt * 0.05; }
        if (!reduced && ctl.idle()) ctl.yaw += dt * 0.03;
        const tgt = new THREE.Vector3(0, -1.6, 0), dist = fitDistance(camera, 8.5, 0.75) * ctl.dist / 28;
        camera.position.set(Math.cos(ctl.pitch) * Math.sin(ctl.yaw) * dist, Math.sin(ctl.pitch) * dist - 1.6, Math.cos(ctl.pitch) * Math.cos(ctl.yaw) * dist);
        camera.lookAt(tgt);
        viewOffset(camera);
      },
    };
  }
  function makeTerrain(landing, size = 160, seg = 180) {
    if(light) seg=96;
    const kind = landing.target.kind;
    const localDetail = makeTerrainHeight(kind, slab);
    // Both scales use the site's shared height field and the same slab texture.
    // Keep the lander's contact patch flat for the drill and ball experiments.
    const hf = (x,z) => localDetail(x,z) + landing.height(x,z)*smooth(2.2,4.8,Math.hypot(x,z));
    // Keep the same central sample lattice for the 2400 m and 160 m views.
    const geo = new THREE.PlaneGeometry(size, size, seg, seg); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, uv = geo.attributes.uv, colors = new Float32Array(pos.count * 3);
    const tint = { plains: [1, 0.96, 0.9], tessera: [0.95, 0.9, 0.86], mountain: [0.9, 0.88, 0.86], volcano: [0.78, 0.74, 0.72] }[kind] ?? [1, 1, 1];
    for (let i = 0; i < pos.count; i++) {
      const warp=v=>{
        const cells=Math.abs(v)*seg/size;
        return Math.sign(v)*(cells<=16?cells*.25:4+(size/2-4)*((cells-16)/(seg/2-16))**1.65);
      };
      const x = warp(pos.getX(i)), z = warp(pos.getZ(i));
      pos.setXYZ(i,x,hf(x,z),z);
      uv.setXY(i, x / 5, z / 5);
      const v = 0.82 + 0.3 * fbm(x / 25, z / 25, 31);
      colors.set([tint[0] * v, tint[1] * v, tint[2] * v], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: groundTex, vertexColors: true, roughness: 0.95, metalness: 0 }));
    const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#6d6158', roughness: 0.9, flatShading: true }), light ? 60 : kind === 'plains' ? 90 : 150);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < rocks.count; i++) {
      let x, z, k = 0; do { x = (hash(i, k, 41) - 0.5) * size * 0.8; z = (hash(i, k + 9, 41) - 0.5) * size * 0.8; k++; } while (Math.hypot(x, z) < 3.2 && k < 20);
      const s = 0.12 + Math.pow(hash(i, 2, 43), 3) * (kind === 'mountain' ? 1.6 : 0.9);
      e.set(hash(i, 3, 43) * 3, hash(i, 4, 43) * 6, hash(i, 5, 43) * 3); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(x, hf(x, z) + s * 0.15, z), q, new THREE.Vector3(s * 1.3, s * (kind === 'plains' ? 0.32 : 0.6), s));
      rocks.setMatrixAt(i, m4);
    }
    gradeMaterial(mesh.material,'venus',true,!light);gradeMaterial(rocks.material,'venus',true,!light);
    const g = new THREE.Group(); g.add(mesh, rocks); g.userData.height = hf;
    const ring=Array.from({length:16},(_,i)=>hf(1.15*Math.cos(i*Math.PI/8),1.15*Math.sin(i*Math.PI/8)));
    canvas.dataset.ringGap=String(Math.max(...ring)-Math.min(...ring));
    for(const [x,z,yaw] of [[-4.1,-1,.4],[3.7,2.1,-.9],[-1.5,5.4,1.4]]){
      const patch=models?.part('venus-slab');
      if(patch){patch.position.set(x,hf(x,z),z);patch.rotation.y=yaw;g.add(patch);}
    }
    return g;
  }
  function makeDescentScene() {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(52, W / H, 0.1, 30000);
    const sky = skyDome(20000,directionalSky); scene.add(sky);
    scene.fog = new THREE.Fog('#ffffff', 50, 4000);
    const hemi = new THREE.HemisphereLight('#ffffff', '#887766', 1.3), key = new THREE.DirectionalLight('#fff0dc', 1.0); key.position.set(4, 10, 2);
    scene.add(hemi, key);
    const lander = landerModel(); lander.name='descending-lander'; scene.add(lander);
    const clouds = makeCloudField(scene, 300);
    const chute = new THREE.Mesh(new THREE.SphereGeometry(3.2, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2.2), new THREE.MeshStandardMaterial({ color: '#e8742c', side: THREE.DoubleSide, roughness: 0.8, transparent: true }));
    scene.add(chute);
    const dustGeo = new THREE.BufferGeometry(), dp = new Float32Array(500 * 3);
    for (let i = 0; i < 500; i++) dp.set([(hash(i, 1, 51) - 0.5) * 80, (hash(i, 2, 51) - 0.5) * 120, (hash(i, 3, 51) - 0.5) * 80], i * 3);
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: dustGlow, size: 0.5, transparent: true, depthWrite: false, opacity: 0.55, color: '#fff0d8' }));
    scene.add(dust);
    let ground = null, groundKind = null, t = 0;
    const ctl = makeControls(el, { yaw: 0.9, pitch: 0.25, dist: 13, minDist: 7, maxDist: 40, minPitch: -0.6, maxPitch: 1.2 });
    return {
      scene, camera, ctl,
      enter(S) {
        t = 0; ctl.enabled = true;
        if (groundKind !== S.landing.site.id) { if (ground) { scene.remove(ground); release(ground); } ground = makeTerrain(S.landing, 2400, 160); groundKind = S.landing.site.id; scene.add(ground); }
      },
      update(S, dt) {
        t += dt;
        const D = S.descent, zG = S.landing.weather.z;
        const sk = skyModel(D.z, 1);
        sky.material.uniforms.top.value.copy(sk.top); sky.material.uniforms.horizon.value.copy(sk.horizon); sky.material.uniforms.bottom.value.copy(sk.bottom);
        scene.fog.color.copy(sk.horizon); scene.fog.far = sk.vis + 300;
        if(directionalSky)sky.material.uniforms.sun.value.copy(key.position).normalize();
        hemi.color.copy(sk.top); hemi.groundColor.copy(sk.bottom); hemi.intensity = 0.3 + 1.2 * sk.light; key.intensity = 0.9 * sk.light;
        clouds.update(D.z, 0, sk.horizon.clone().lerp(new THREE.Color('#ffffff'), 0.4));
        const above = Math.max(0,(D.z - zG) * 1000);
        const approach=1-smooth(30,500,above), contact=1-smooth(0,30,above);
        ground.position.y = -above; ground.visible = above < Math.max(500,sk.vis * 1.4);
        scene.fog.near=50*(1-approach)+9*approach;
        scene.fog.far=Math.max(220,sk.vis+300);
        chute.visible = D.t < 120; chute.position.set(2, 12 + D.t * 0.35, -1); chute.material.opacity = Math.max(0, 1 - D.t / 120);
        const v = C.descentSpeed(D.z), pa = dustGeo.attributes.position.array, rise = (reduced&&graphicsEnabled('scattering','venus')?0:dt) * Math.min(60, v * 0.6) * (S.fastForward ? 3 : 1);
        for (let i = 0; i < 500; i++) { let y = pa[i * 3 + 1] + rise; if (y > 60) y -= 120; pa[i * 3 + 1] = y; }
        dustGeo.attributes.position.needsUpdate = true;
        dust.material.opacity = (0.25 + 0.4 * Math.min(1, D.z < 48 ? 1 : 0.4))*(1-.75*contact);
        if (!reduced) { lander.rotation.y += dt * 0.08*(1-contact); lander.position.x = Math.sin(t * 0.9) * 0.15*(1-contact); }
        if (!reduced && ctl.idle()) ctl.yaw += dt * 0.04;
        const tgt = new THREE.Vector3(0,1.4-approach*.45-contact*.35,0);
        // 500 m: wide profile that reveals ground in the lower frame.
        // 30 m: low contact framing, constrained above the actual local ground.
        const wide=(1-smooth(250,500,above))*smooth(30,130,above);
        const dist=fitDistance(camera,3.4,.5)*ctl.dist/13*(1+wide*2.6+contact*.2);
        const pitch=THREE.MathUtils.lerp(ctl.pitch,-.025,contact);
        camera.position.set(Math.cos(pitch)*Math.sin(ctl.yaw)*dist, Math.sin(pitch)*dist+tgt.y+wide*dist*.65,Math.cos(pitch)*Math.cos(ctl.yaw)*dist);
        if(above<=500){
          const gy=ground.userData.height(camera.position.x,camera.position.z)-above+.65;
          camera.position.y=Math.max(camera.position.y,gy);
        }
        camera.lookAt(tgt);
        viewOffset(camera);
      },
    };
  }

  // ── ⑥ 땅 ───────────────────────────────────────────────────────
  function makeSurfaceScene() {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, W / H, 0.05, 3000);
    const sky = skyDome(2000,directionalSky); scene.add(sky);
    const shadow = groundShadow();
    scene.add(shadow);
    scene.fog = new THREE.Fog('#b47a3e', 25, 520);
    scene.add(new THREE.HemisphereLight('#ffcf90', '#3b2515', 1.35));
    const key = new THREE.DirectionalLight('#ffdcab', 0.7); key.position.set(-6, 14, 4); scene.add(key);
    const lander = landerModel(); scene.add(lander);
    let ground = null, groundKind = null;
    const balls = C.BALLS.map((b, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(b.d / 2 * 2.2, 20, 12), std(['#c9d0d6', '#d8f05a', '#fff6e8'][i], { metalness: i === 0 ? 0.8 : 0, roughness: i === 0 ? 0.25 : 0.7 })); m.visible = false; scene.add(m); return m; });
    const motesGeo = new THREE.BufferGeometry(), mp = new Float32Array(260 * 3);
    for (let i = 0; i < 260; i++) mp.set([(hash(i, 1, 61) - 0.5) * 16, hash(i, 2, 61) * 3, (hash(i, 3, 61) - 0.2) * 12], i * 3);
    motesGeo.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    const motes = new THREE.Points(motesGeo, new THREE.PointsMaterial({ map: dustGlow, size: 0.07, transparent: true, depthWrite: false, opacity: 0.8, color: '#ffe0b8' }));
    motes.visible = false; scene.add(motes);
    const puffs = []; for (let i = 0; i < 14; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: '#b08860', transparent: true, depthWrite: false, opacity: 0 })); scene.add(s); puffs.push(s); }
    const ctl = makeControls(el, { yaw: 0, pitch: 0, dist: 1, minDist: 0.5, maxDist: 3, minPitch: -0.6, maxPitch: 0.3, rotSpeed: 0.005 });
    const task = { id: null, p: 0, dropT: 0 };
    let dropTable = null, t = 0, panoramaYaw = null;
    const contactEye=new THREE.Vector3(),contactTarget=new THREE.Vector3();
    return {
      scene, camera, ctl,
      enter(S,previous) {
        ctl.enabled = true; ctl.yaw = S.surface.contactRemaining>0?(previous?.ctl?.yaw??.9)-.6:0; ctl.pitch = 0; ctl.dist = 1;
        const {site, card, weather, vehicle} = S.landing;
        if (groundKind !== site.id) { if (ground) { scene.remove(ground); release(ground); } ground = makeTerrain(S.landing); groundKind = site.id; scene.add(ground); }
        sky.material.uniforms.top.value.set(card.atmosphere.sky.top);
        sky.material.uniforms.horizon.value.set(card.atmosphere.sky.horizon);
        sky.material.uniforms.bottom.value.set(card.ground.dark);
        dropTable = C.dropTable(weather.rho, weather.g);
        const {x,z} = vehicle.pose;
        lander.position.set(x, ground.userData.height(x,z), z);
        shadow.position.copy(lander.position);
        shadow.position.y += .015;
        // Terminal descent camera expressed relative to the same landed craft.
        const yaw=ctl.yaw+.6,cDist=fitDistance(camera,3.4,.5)*1.2;
        contactTarget.set(x,lander.position.y+.60,z);
        contactEye.set(x+Math.sin(yaw)*cDist,lander.position.y+.65,z+Math.cos(yaw)*cDist);
        if(previous?.scene&&S.surface.contactRemaining>0) {
          lander.rotation.y=previous.scene.getObjectByName('descending-lander')?.rotation.y??0;
        } else lander.rotation.y=0;
      },
      task(id, on) { task.id = on ? id : null; task.p = 0; task.dropT = 0; if (id === 'panorama') panoramaYaw = on ? ctl.yaw : null; if (!on && id === 'panorama') ctl.yaw = 0; },
      taskProgress(id, p) { task.p = p; },
      update(S, dt) {
        t += dt;
        const arm = lander.userData.armPivot;
        const drilling = task.id === 'drill', p = task.p;
        const armA = drilling ? (p < 0.25 ? p / 0.25 : p < 0.6 ? 1 : Math.max(0, 1 - (p - 0.6) / 0.2)) : 0;
        arm.rotation.x = armA * 0.62;
        puffs.forEach((s, i) => { const on = drilling && p > 0.22 && p < 0.62; const f = ((t * 0.6 + i / puffs.length) % 1); s.position.set(Math.sin(i * 2.1) * f * 0.7, ground.userData.height(0, 1.9) + 0.1 + f * 0.6, 1.9 + Math.cos(i * 2.1) * f * 0.5); s.scale.setScalar(0.2 + f * 0.8); s.material.opacity = on ? (1 - f) * 0.5 : 0; });
        lander.userData.band.material.emissive.set(drilling && p > 0.65 ? '#ff8a3c' : '#000000'); lander.userData.band.material.emissiveIntensity = 0.5 + 0.5 * Math.sin(t * 8);
        motes.visible = task.id === 'wind';
        if (motes.visible) { const pa = motesGeo.attributes.position.array; for (let i = 0; i < 260; i++) { let x = pa[i * 3] + dt * 0.6; if (x > 8) x -= 16; pa[i * 3] = x; pa[i * 3 + 1] += Math.sin(t * 1.3 + i) * dt * 0.05; } motesGeo.attributes.position.needsUpdate = true; }
        const dropping = task.id === 'drop';
        if (dropping) task.dropT += dt / (S.fastForward ? 4 : 1) / (S.auto ? 2 : 1) * (S.auto ? 2 : 1);
        balls.forEach((b, i) => {
          b.visible = dropping;
          if (!dropping || !dropTable) return;
          const path = dropTable[i].venus.path, tt = task.dropT;
          let y = 2;
          if (tt >= path[path.length - 1][0]) y = 0; else { let k = 0; while (k < path.length - 1 && path[k + 1][0] < tt) k++; const [t0, y0] = path[k], [t1, y1] = path[Math.min(k + 1, path.length - 1)]; y = 2 - (y0 + (y1 - y0) * (t1 > t0 ? (tt - t0) / (t1 - t0) : 0)); }
          const gx = -0.5 + i * 0.5, gz = 2.6;
          b.position.set(gx, ground.userData.height(gx, gz) + Math.max(0, y) + 0.04, gz);
        });
        const eye = task.id === 'panorama' || S.surfaceView === 'lander';
        if (eye) {
          const yaw = task.id === 'panorama' ? -1.6 + task.p * 3.2 : ctl.yaw;
          camera.position.set(0, lander.position.y + 1.45, 1.05);
          const pitch = task.id === 'panorama' ? -0.06 : Math.max(-0.9, Math.min(0.2, ctl.pitch - 0.04));
          const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
          camera.lookAt(camera.position.clone().add(dir));
        } else {
          if (!reduced && ctl.idle() && !dropping) ctl.yaw += dt * 0.05;
          const pitch = Math.max(0.06, Math.min(0.9, ctl.pitch + 0.27));
          const tgt = dropping ? new THREE.Vector3(0, lander.position.y + 0.9, 2.2) : new THREE.Vector3(0, lander.position.y + 1.25, 0.3);
          const dist = (dropping ? fitDistance(camera, 2.6, 0.6) : fitDistance(camera, 3.4, 0.36)) * ctl.dist;
          const yaw = dropping ? 0.5 : ctl.yaw + 0.6;
          camera.position.set(tgt.x + Math.cos(pitch) * Math.sin(yaw) * dist, tgt.y + Math.sin(pitch) * dist, tgt.z + Math.cos(pitch) * Math.cos(yaw) * dist);
          const gy = ground.userData.height(camera.position.x, camera.position.z) + 0.6;
          if (camera.position.y < gy) camera.position.y = gy;
          if(S.surface.contactRemaining>0&&S.stage==='surface'){
            const f=smooth(0,1,1-S.surface.contactRemaining/CONTACT_SECONDS);
            camera.position.lerp(contactEye,1-f);
            camera.position.y=Math.max(camera.position.y,ground.userData.height(camera.position.x,camera.position.z)+.6);
            tgt.lerp(contactTarget,1-f);
          }
          camera.lookAt(tgt);
        }
        viewOffset(camera);
      },
      capture() {
        const rt = new THREE.WebGLRenderTarget(420, 236); rt.texture.colorSpace = THREE.SRGBColorSpace;
        const strip = document.createElement('canvas'); strip.width = 420 * 3; strip.height = 236;
        const sx = strip.getContext('2d'), buf = new Uint8Array(420 * 236 * 4), img = sx.createImageData(420, 236);
        const cam = camera.clone(); cam.aspect = 420 / 236; cam.clearViewOffset(); cam.updateProjectionMatrix();
        [-1.05, 0, 1.05].forEach((yaw, k) => {
          cam.position.set(0, lander.position.y + 1.55, 0.95);
          cam.lookAt(cam.position.clone().add(new THREE.Vector3(Math.sin(yaw) * 0.9, -0.38, Math.cos(yaw) * 0.9)));
          renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam);
          renderer.readRenderTargetPixels(rt, 0, 0, 420, 236, buf);
          for (let y = 0; y < 236; y++) img.data.set(buf.subarray((235 - y) * 420 * 4, (236 - y) * 420 * 4), y * 420 * 4);
          sx.putImageData(img, k * 420, 0);
        });
        renderer.setRenderTarget(null); rt.dispose();
        try { return strip.toDataURL('image/jpeg', 0.78); } catch { return null; }
      },
    };
  }

  function release(root){
    root?.traverse(o=>{if(!models?.borrowed.has(o.geometry))o.geometry?.dispose();if(o.isInstancedMesh)o.dispose();
      for(const m of [o.material].flat())if(m&&!models?.borrowed.has(m)){if(m.map?.isCanvasTexture)m.map.dispose();m.dispose();}
    });
  }
  const scenes = { orbit: null, entry: null, balloon: null, descent: null, surface: null };
  const makers = { orbit: makeOrbit, entry: makeEntry, balloon: makeBalloonScene, descent: makeDescentScene, surface: makeSurfaceScene };
  function sceneFor(name) {
    const key = name === 'end' ? 'surface' : name === 'intro' || name === 'journal' ? 'orbit' : name;
    if (!scenes[key]) { scenes[key] = makers[key](); scenes[key].camera.aspect = W / H; scenes[key].camera.updateProjectionMatrix(); }
    return scenes[key];
  }
  resize();
  let current = sceneFor('orbit'), paintNext=true, softwareFrames=0;
  return {
    kind: '3d',
    dispose(){
      volume?.dispose();volume=null;
      for(const sc of Object.values(scenes)){release(sc?.scene);release(sc?.bg)}
      for(const tex of [radarTex,cloudTex,heightTex,groundTex,puff,glow,dustGlow])tex.dispose();
      models?.dispose();
      renderer.dispose();renderer.forceContextLoss();
    },
    setStage(name, S) {
      stageName = name;
      for (const sc of Object.values(scenes)) if (sc?.ctl) sc.ctl.enabled = false;
      const previous=current;
      volume?.dispose();volume=null;previous.scene.userData.volumeVisible=false;
      current = sceneFor(name);
      current.enter?.(S,previous);
      paintNext=true;resize();
    },
    frame(S, dt) {
      if (el.clientWidth !== W || el.clientHeight !== H) resize();
      current.update(S, dt);
      // On software GPUs, retain the same full simulation/camera update
      // and sample every second display frame to keep the UI responsive.
      if(software&&!paintNext&&++softwareFrames%2===1)return;
      paintNext=false;
      renderer.setRenderTarget(null);
      renderer.clear();
      if (current.bg && current.useBg !== false) { renderer.render(current.bg, current.bgCamera); renderer.clearDepth(); }
      renderer.render(current.scene, current.camera);
      // Canopy & entry scenes retain sorted billboards. The opaque
      // balloon and post-release lander can use conservative scene depth.
      const z=stageName==='balloon'?S.balloon.z:stageName==='descent'?S.descent.z:NaN;
      const inLayer=z>=C.CLOUDS.hazeBottom-.5&&z<=C.CLOUDS.top+.5;
      const hasDepthSafeCraft=stageName==='balloon'||(stageName==='descent'&&S.descent.t>=120);
      const highVolume=!light&&!reduced&&W>768&&!matchMedia('(pointer:coarse)').matches&&
        inLayer&&hasDepthSafeCraft&&graphicsEnabled('cloudVolume','venus');
      if(highVolume){
        volume??=createCloudVolume(renderer);
        current.scene.userData.volumeVisible=volume.render(current.scene,current.camera,{
          density:cloudDensity(z), tint:current.scene.fog.color, distance:1000,scale:.005,
          phase:phaseAt(stageName==='balloon'?S.balloon.hours*.2:S.descent.t*.03),
          layer:[(C.CLOUDS.hazeBottom-.5-z)*1000,(C.CLOUDS.top+.5-z)*1000]
        });
      }else{
        volume?.dispose();volume=null;current.scene.userData.volumeVisible=false;
      }
      if(models && canvas.dataset.drawnCount!==String(models.drawn.size)){
        canvas.dataset.drawnCount=String(models.drawn.size);
        canvas.dataset.drawn=[...models.drawn].join(',');
      }
    },
    resize,
    projectSites: S => (stageName === 'orbit' ? scenes.orbit?.project(S) ?? [] : []),
    focusSite: id => scenes.orbit?.focus(id),
    drawMiniMap: (cv, S, sub) => drawMiniMap(cv, S, sub, imgs),
    task: (id, on) => scenes.surface?.task(id, on),
    taskProgress: (id, p) => scenes.surface?.taskProgress(id, p),
    capturePanorama: () => scenes.surface?.capture?.() ?? null,
    info: () => ({ renderer: renderer.info.render, memory: renderer.info.memory }),
  };
}
