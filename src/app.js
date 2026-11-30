// SOLAR SYSTEM · UI 薄适配层（场景/算法全部复用现有实现）
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BODIES, MOONS_MINOR, TILTS, SPIN_T, ORBIT_T, K } from './data.js';
import { initTextureStore, get, loadSelected } from './textures.js';
import { earthNight, makeAtmosphere, makeClouds, makeSaturnRing } from './materials.js';
import { startIntro } from './intro.js';
import { initExtras } from './ui-extras.js';
import { createShipView } from './ship-view.js';
import { createShipUI } from './ship-ui.js';

const POEM = {
  sun: '모든 빛과 열이 시작되는 곳.',
  mercury: '태양과 가장 가까운 작은 세계.',
  venus: '구름 아래에 숨은 뜨거운 세계.',
  earth: '생명이 살아가는 푸른 우리 집.',
  moon: '충돌구마다 오랜 시간이 새겨져 있습니다.',
  mars: '붉은 사막 너머로 상상력이 닿는 곳.',
  jupiter: '구름띠 아래에서 수백 년의 폭풍이 이어집니다.',
  saturn: '얼음 알갱이가 둥근 고리로 빛납니다.',
  uranus: '옆으로 누운 채 태양 주위를 여행합니다.',
  neptune: '태양계 끝자락의 짙은 푸른 세계.',
};

const VIEW_NAMES = {
  default: '기본 시점', lit: '낮쪽', terminator: '주야 경계',
  polar: '극지', limb: '가장자리', detail: '세부 관찰', nightside: '밤쪽',
};
const QUERY = new URLSearchParams(location.search);
const captureMode = QUERY.has('capture') || QUERY.has('t');

/* ================= 渲染器 ================= */
const isMobile = matchMedia('(max-width: 720px)').matches;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: captureMode, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('viewport').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050505);
window.__scene = scene;
window.__SCENE_READY__ = false;
window.__renderer = renderer;

const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.002, 3000);
window.__camera = camera;
camera.position.set(0, 6.5, 13.5);   // 初始即总览机位，避免从太阳中心飞出
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0, 0);
window.__controls = controls;
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 0.01;
controls.maxDistance = 300;

initTextureStore(renderer);

/* ================= 加载状态 ================= */
const statusEl = document.getElementById('load-status');
const errorEl = document.getElementById('load-error');
const errorText = document.getElementById('error-text');
let readyResolver;
window.__ready = new Promise((r) => { readyResolver = r; });
let booted = false, pendingAssets = 0;
const loadErrors = [];
window.__loadErrors = loadErrors;

function showStatus(msg) { statusEl.textContent = msg; }
function clearStatus() { statusEl.textContent = ''; }
function showError(msg, retryFn) {
  errorText.textContent = msg;
  errorEl.hidden = false;
  document.getElementById('retry').onclick = () => { errorEl.hidden = true; retryFn(); };
  document.getElementById('use-standard').onclick = () => {
    errorEl.hidden = true;
    const q = panelBody.querySelector('#qSel');
    if (q) { q.value = 'standard'; q.dispatchEvent(new Event('change')); }
  };
}
function track(p, label) {
  pendingAssets++;
  showStatus(booted ? '현재 천체의 표면을 불러오는 중…' : '장면을 준비하는 중…');
  p.catch((e) => {
    loadErrors.push(String(e.message || e));
    showError(label ? `${label} 자료를 불러오지 못했습니다` : '표면 자료를 불러오지 못했습니다', () => track(p, label));
  }).finally(() => {
    pendingAssets--;
    if (pendingAssets <= 0) {
      clearStatus();
      if (!booted) { booted = true; readyResolver(); }
    }
  });
  return p;
}

/* ================= 稀疏固定星点 ================= */
{
  const N = 650, pos = new Float32Array(N * 3);
  const rng = (() => { let s = 20260914; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  for (let i = 0; i < N; i++) {
    const v = new THREE.Vector3(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1).normalize().multiplyScalar(900);
    pos.set([v.x, v.y, v.z], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbfccdd, size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0.7 })));
}

/* ================= 灯光 ================= */
const sunLight = new THREE.PointLight(0xfff2e0, 500, 0, 2);
scene.add(sunLight);
const ambient = new THREE.AmbientLight(0x8899bb, 0.16);
scene.add(ambient);
const uSunDir = { value: new THREE.Vector3(1, 0, 0) };

/* ================= 太阳 ================= */
const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(12 * K, 64, 48), new THREE.MeshBasicMaterial({ color: 0xffffff }));
track(get('sun', 'standard').then((t) => { sunMesh.material.map = t; sunMesh.material.needsUpdate = true; }), '태양');
scene.add(sunMesh);
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 8, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,230,190,0.85)'); gr.addColorStop(0.4, 'rgba(255,180,110,0.22)'); gr.addColorStop(1, 'rgba(255,160,80,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
sunGlow.scale.setScalar(12 * K * 2.2);
scene.add(sunGlow);

/* ================= 天体构建 ================= */
const sysGroup = new THREE.Group();
scene.add(sysGroup);
const nodes = {};
let atmoMesh = null;
const orbitLines = [];
const hitMeshes = [];
const labelEls = [];
const labLayer = document.createElement('div');
labLayer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4;';
document.body.appendChild(labLayer);

const texCache = {};
function stdTex(id, opt) {
  if (!texCache[id]) texCache[id] = track(get(id, 'standard', opt), id);
  return texCache[id];
}
function boundingRadius(cfg) {
  if (cfg.id === 'saturn') return 2.4 * cfg.R * K;
  return cfg.R * K;
}
function phaseFor(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return ((h >>> 0) / 4294967296) * Math.PI * 2;
}

for (const cfg of BODIES) {
  if (cfg.id === 'sun') { nodes.sun = { cfg, body: sunMesh, holder: null, orbit: null }; continue; }
  const orbit = new THREE.Group();
  sysGroup.add(orbit);
  const holder = new THREE.Group();
  orbit.add(holder);

  const mat = new THREE.MeshStandardMaterial({ roughness: cfg.type === 'gas' ? 0.75 : 0.92, metalness: 0 });
  track(stdTex(cfg.texStd).then((t) => {
    mat.map = t;
    if (cfg.bump) { mat.bumpMap = t; mat.bumpScale = cfg.bump; }
    mat.needsUpdate = true;
  }), cfg.cn);

  let body;
  if (cfg.type === 'earth') {
    track(stdTex(cfg.night).then((t) => { earthNight(mat, t, uSunDir); mat.needsUpdate = true; }), '지구 밤 불빛');
    body = new THREE.Mesh(new THREE.SphereGeometry(cfg.R * K, 96, 64), mat);
    track(stdTex(cfg.clouds, { srgb: false }).then((t) => {
      const cl = makeClouds(cfg.R * K, t);
      holder.add(cl);
      nodes.earth.clouds = cl;
    }), '지구 구름');
    atmoMesh = makeAtmosphere(cfg.R * K, uSunDir);
    holder.add(atmoMesh);
  } else if (cfg.id === 'moon') {
    body = new THREE.Mesh(new THREE.SphereGeometry(cfg.R * K, 96, 64), mat);
  } else {
    body = new THREE.Mesh(new THREE.SphereGeometry(cfg.R * K, 64, 48), mat);
  }
  body.castShadow = true;
  body.receiveShadow = true;
  if (TILTS[cfg.id]) body.rotation.z = THREE.MathUtils.degToRad(TILTS[cfg.id]);
  body.userData.bodyId = cfg.id;
  holder.add(body);
  nodes[cfg.id] = Object.assign(nodes[cfg.id] || {}, { cfg, orbit, holder, body, angle: phaseFor(cfg.id) });

  if (cfg.ring) {
    const tiltG = new THREE.Group();
    tiltG.rotation.z = THREE.MathUtils.degToRad(27);
    holder.remove(body);
    tiltG.add(body);
    track(get('saturn_ring', 'standard', { ext: 'webp' }).then((t) => {
      const ring = makeSaturnRing(cfg.R * K, t);
      tiltG.add(ring);
      nodes.saturn.ring = ring;
    }), '토성 고리');
    holder.add(tiltG);
    nodes.saturn.tiltG = tiltG;
  }

  if (cfg.of) {
    const host = nodes[cfg.of];
    host.moonDrive = new THREE.Group();
    host.moonDrive.position.x = host.cfg.orbitD * K;
    host.orbit.add(host.moonDrive);
    holder.position.x = cfg.orbitD * K;
    host.moonDrive.add(holder);
    nodes[cfg.of].moonHolder = holder;
  } else {
    holder.position.x = cfg.orbitD * K;
    const pts = [];
    for (let i = 0; i <= 180; i++) {
      const a = i / 180 * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * cfg.orbitD * K, 0, Math.sin(a) * cfg.orbitD * K));
    }
    const ol = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x33405c, transparent: true, opacity: 0.4 }));
    sysGroup.add(ol);
    orbitLines.push(ol);
  }

  const hit = new THREE.Mesh(new THREE.SphereGeometry(Math.max(boundingRadius(cfg) * 1.6, 0.28), 12, 8),
    new THREE.MeshBasicMaterial({ visible: false }));
  hit.userData.bodyId = cfg.id;
  holder.add(hit);
  hitMeshes.push(hit);
}

/* 小卫星（非目录项） */
const minorMoons = [];
for (const mc of MOONS_MINOR) {
  const host = nodes[mc.of];
  const drv = new THREE.Group();
  host.holder.add(drv);
  const mat = mc.tex
    ? new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 })
    : new THREE.MeshStandardMaterial({ color: 0xb5763a, roughness: 0.55, metalness: 0 });
  if (mc.tex) track(stdTex(mc.tex).then((t) => { mat.map = t; mat.needsUpdate = true; }), mc.cn);
  const mo = new THREE.Mesh(new THREE.SphereGeometry(mc.R * K, 32, 24), mat);
  mo.position.x = mc.D * K;
  drv.add(mo);
  minorMoons.push({ drv, mo, T: mc.T, angle: phaseFor(mc.id) });
}

/* ================= 纹理质量 ================= */
let quality = 'high';
function applyQualityToBody(cfg) {
  if (!cfg.tiers.includes(quality)) return;
  const n = nodes[cfg.id];
  showStatus('현재 천체의 표면을 불러오는 중…');
  loadSelected('body-' + cfg.id, cfg.texStd, quality).then((t) => {
    if (!t) return;
    n.body.material.map = t;
    if (cfg.bump) n.body.material.bumpMap = t;
    n.body.material.needsUpdate = true;
    clearStatus();
  }).catch(() => {});
  if (cfg.type === 'earth') {
    loadSelected('earth-night', cfg.night, quality).then((t) => {
      if (!t) return;
      const u = n.body.material.userData.shader?.uniforms?.atlasNight;
      if (u) u.value = t;
      n.body.material.needsUpdate = true;
    }).catch(() => {});
    if (nodes.earth.clouds) {
      loadSelected('earth-clouds', cfg.clouds, quality, { srgb: false }).then((t) => {
        if (!t) return;
        nodes.earth.clouds.material.alphaMap = t;
        nodes.earth.clouds.material.needsUpdate = true;
      }).catch(() => {});
    }
  }
}

/* ================= 相机系统 ================= */
let focused = null;
let followHold = false;
let camAnim = null;
let shipView = null;
let shipUI = null;
const activeCamera = () => shipView?.activeCamera ?? camera;
const easeOut = (x) => 1 - Math.pow(1 - x, 3);

function frameDistance(radius, fill) {
  const vf = THREE.MathUtils.degToRad(camera.fov / 2);
  const hf = Math.atan(Math.tan(vf) * camera.aspect);
  const f = Math.min(vf, hf);
  return radius / (Math.tan(f) * fill);
}
function camOffset(dirKey, d, p) {
  // 太阳位于原点时方向退化，使用固定观景方向
  const toSun = p.lengthSq() < 1e-9
    ? new THREE.Vector3(0.55, 0.38, 0.74).normalize()
    : p.clone().negate().normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(up, toSun).normalize();
  switch (dirKey) {
    case 'lit': return toSun.multiplyScalar(d * 0.9).add(up.multiplyScalar(d * 0.28)).add(side.multiplyScalar(d * 0.22));
    case 'terminator': return toSun.multiplyScalar(d * 0.3).add(side.multiplyScalar(d * 0.92)).add(up.multiplyScalar(d * 0.22));
    case 'polar': return up.multiplyScalar(d * 0.95).add(side.multiplyScalar(d * 0.3)).add(toSun.multiplyScalar(d * 0.1));
    case 'limb': return side.multiplyScalar(d * 0.95).add(up.multiplyScalar(d * 0.10)).add(toSun.multiplyScalar(d * 0.15));
    case 'nightside': return toSun.multiplyScalar(-d * 0.85).add(side.multiplyScalar(d * 0.4)).add(up.multiplyScalar(d * 0.25));
    case 'detail': return toSun.multiplyScalar(d * 0.55).add(side.multiplyScalar(d * 0.7)).add(up.multiplyScalar(d * 0.35));
    default: return toSun.multiplyScalar(d * 0.62).add(side.multiplyScalar(d * 0.66)).add(up.multiplyScalar(d * 0.34));
  }
}
function flyCamTo(pos, target, ms = 850) {
  const now = performance.now();
  shipView?.flyTo(pos, target, reduceMotion ? 0 : ms, now);
  const anchor = focused ? focused.node : null;
  const offVec = anchor ? pos.clone().sub(anchor.body.getWorldPosition(new THREE.Vector3())) : pos.clone();
  if (captureMode || reduceMotion || ms <= 0) {
    camera.position.copy(pos);
    controls.target.copy(target);
    if (focused) focused.prev.copy(focused.node.body.getWorldPosition(new THREE.Vector3()));
    return;
  }
  followHold = true;
  camAnim = {
    t0: now, dur: ms,
    fromPos: camera.position.clone(),
    fromTgt: controls.target.clone(),
    offVec, anchorNode: anchor,
    staticPos: anchor ? null : pos.clone(),
    staticTgt: anchor ? null : target.clone(),
  };
}
controls.addEventListener('start', () => {
  shipView?.cancelFlight();
  camAnim = null;
  followHold = false;
});

/* ================= 选择 / 总览 ================= */
let currentId = null;
let currentHl = null;
const selectHooks = [];
function onSelection(fn) { selectHooks.push(fn); }
function notifySelection(cfg, preset) { for (const fn of selectHooks) fn(cfg, preset); }

function setSolo(id) {
  const wideView = shipView?.mode === 3;
  const isMoon = id === 'moon';
  for (const [k, n] of Object.entries(nodes)) {
    if (k === 'sun') continue;
    const keep = (k === id) || (isMoon && k === 'earth') || (n.cfg.of && (k === id || n.cfg.of === id));
    if (n.orbit) n.orbit.visible = wideView || keep;
  }
  for (const ol of orbitLines) ol.visible = (!id || wideView) && showOrbits;
  sunMesh.visible = wideView || !isMoon;
  sunGlow.visible = wideView || !isMoon;
  labLayer.style.display = id ? 'none' : '';
  sunLight.intensity = isMoon ? 140 : 500;
  ambient.intensity = isMoon ? 0.07 : 0.16;
}

function changeView(mode, immediate = false) {
  if (!shipView || shipView.mode === mode) return;
  shipView.setMode(mode, performance.now(), immediate);
  controls.enabled = mode === 4;
  setSolo(currentId);
  shipUI.update(mode, shipView.cockpitFov);
}

function zoomCockpit(factor) {
  if (shipView?.mode !== 1) return;
  shipView.zoomBy(factor);
  shipUI.update(1, shipView.cockpitFov);
}

function useOriginalView(error) {
  console.warn('우주선 시점 초기화 또는 갱신 실패', error);
  if (shipView) scene.remove(shipView.ship);
  shipUI?.setVisible(false);
  shipView = null;
  controls.enabled = true;
  setSolo(currentId);
}

function startShipViews() {
  try {
    shipView = createShipView({ scene, camera, controls, reduceMotion });
    shipUI = createShipUI({
      canvas: renderer.domElement, setMode: changeView, zoomBy: zoomCockpit,
      getMode: () => shipView?.mode ?? 4,
      resetZoom() {
        if (shipView?.mode !== 1) return;
        shipView.resetZoom();
        shipUI.update(1, shipView.cockpitFov);
      },
    });
    changeView(1, true);
    shipUI.setVisible(true);
  } catch (error) {
    useOriginalView(error);
  }
}

function select(id, preset) {
  const n = nodes[id];
  if (!n) return;
  currentId = id;
  currentHl = null;
  focused = { node: n, prev: n.body.getWorldPosition(new THREE.Vector3()) };
  setSolo(id);
  applyQualityToBody(n.cfg);
  // 太阳用带黑边的远景构图（0.45 填充），避免"身处太阳中心"的压迫感
  const fill = n.cfg.id === 'sun' ? 0.45 : (n.cfg.id === 'moon' ? 0.78 : 0.7);
  const d = frameDistance(boundingRadius(n.cfg), fill);
  const p = n.body.getWorldPosition(new THREE.Vector3());
  const off = camOffset(preset || 'default', d, p);
  flyCamTo(p.clone().add(off), p);
  syncUI(n.cfg);
  notifySelection(n.cfg, preset);
  if (captureMode) renderStill(simOrbit);
}

function overview() {
  currentId = null;
  currentHl = null;
  focused = null;
  setSolo(null);
  for (const cfg of BODIES) {
    if (cfg.tiers.length > 1 && nodes[cfg.id]) {
      get(cfg.texStd, 'standard').then((t) => {
        nodes[cfg.id].body.material.map = t;
        nodes[cfg.id].body.material.needsUpdate = true;
      }).catch(() => {});
    }
  }
  closePanel();
  flyCamTo(new THREE.Vector3(0, 6.5, 13.5), new THREE.Vector3(0, 0, 0));
  syncUI(null);
  notifySelection(null);
  if (captureMode) renderStill(simOrbit);
}

/* ================= UI 动效（字符滚动 / 像素揭示 / 信息淡入淡出） ================= */
function rollify(btn) {
  const text = btn.textContent.trim();
  const mk = (cls) => `<span class="r ${cls}" ${cls === 'b' ? 'aria-hidden="true"' : ''}>` +
    [...text].map((ch, i) => `<span style="transition-delay:${i * 30}ms">${ch === ' ' ? '&nbsp;' : ch}</span>`).join('') + '</span>';
  btn.innerHTML = `<span style="display:inline-block;overflow:hidden;height:1.75em;">${mk('a')}${mk('b')}</span>`;
}
function pixelReveal(container) {
  if (captureMode || isMobile || reduceMotion || !container) return;
  const rect = container.getBoundingClientRect();
  if (rect.width < 10) return;
  const mask = document.createElement('div');
  mask.className = 'pxreveal';
  const cell = 12, cols = Math.ceil(rect.width / cell), rows = Math.ceil(rect.height / cell);
  mask.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  mask.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
  for (let i = 0; i < cols * rows; i++) {
    const d = document.createElement('div');
    d.style.transitionDelay = `${Math.abs(Math.sin((i + 1) * 12.9898) * 43758.5453 % 1) * 100}ms`;
    mask.appendChild(d);
  }
  container.appendChild(mask);
  requestAnimationFrame(() => requestAnimationFrame(() => mask.classList.add('go')));
  setTimeout(() => mask.remove(), 280);
}
function fadeCaption(fn) {
  const cap = document.querySelector('.caption');
  if (captureMode || reduceMotion) { fn(); return; }
  cap.classList.add('fading');
  setTimeout(() => { fn(); cap.classList.remove('fading'); }, 190);
}
for (const b of document.querySelectorAll('.navroll')) rollify(b);

/* ================= UI：铭牌 / 目录 / 面板 ================= */
const elIndex = document.getElementById('body-index');
const elName = document.getElementById('body-name');
const elEn = document.getElementById('body-en');
const elKind = document.getElementById('body-kind');
const elDesc = document.getElementById('body-description');
const elDia = document.getElementById('body-dia');
const elDetails = document.getElementById('details');
const elStepLabel = document.getElementById('step-label');
const planetList = document.getElementById('planet-list');
const selector = document.getElementById('selector');

const ORDER = BODIES.map((b) => b.id);
const GROUPS = [['항성', ['sun']], ['행성', ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']], ['위성', ['moon']]];
{
  const byId = Object.fromEntries(BODIES.map((b) => [b.id, b]));
  for (const [gname, ids] of GROUPS) {
    const gh = document.createElement('div');
    gh.className = 'group';
    gh.textContent = gname;
    planetList.appendChild(gh);
    for (const id of ids) {
      const cfg = byId[id];
      const i = ORDER.indexOf(id);
      const b = document.createElement('button');
      b.dataset.id = id;
      b.setAttribute('role', 'option');
      b.innerHTML = `<span class="no">${String(i + 1).padStart(2, '0')}</span><span>${cfg.cn}</span>`;
      b.onclick = () => select(id);
      planetList.appendChild(b);
    }
  }
}

function syncUI(cfg) {
  fadeCaption(() => {
    if (cfg) {
      const idx = ORDER.indexOf(cfg.id) + 1;
      elIndex.textContent = `${idx}번째 · 전체 ${ORDER.length}개`;
      elName.textContent = cfg.cn;
      elEn.textContent = '';
      elKind.textContent = cfg.kind;
      elKind.hidden = false;
      elDesc.textContent = POEM[cfg.id] || cfg.brief;
      elDia.textContent = `지름 ${cfg.dia} · 실제 크기와 거리는 화면용으로 조정했습니다.`;
      elStepLabel.textContent = cfg.cn;
      elDetails.style.display = '';
    } else {
      elIndex.textContent = '태양과 여덟 행성, 달';
      elName.textContent = '움직이는 태양계';
      elEn.textContent = '';
      elKind.hidden = true;
      elDesc.textContent = '천체를 선택하거나 화면을 끌어 자유롭게 관찰해 보세요.';
      elDia.textContent = '크기와 거리, 운동 속도는 보기 좋게 조정한 값입니다.';
      elStepLabel.textContent = '전체';
      elDetails.style.display = 'none';
    }
    for (const b of planetList.querySelectorAll('button')) {
      const on = cfg && b.dataset.id === cfg.id;
      b.classList.toggle('on', !!on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on && isMobile) b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  });
}


/* 面板 */
const panel = document.getElementById('panel');
const panelTitle = document.getElementById('panel-title');
const panelBody = document.getElementById('panel-body');
let panelMode = null;
let panelHideTimer = 0;
let panelReturnFocus = null;

function openPanel(mode) {
  clearTimeout(panelHideTimer);
  if (panel.hidden) panelReturnFocus = document.activeElement;
  panelMode = mode;
  panel.hidden = false;
  requestAnimationFrame(() => {
    panel.classList.add('open');
    pixelReveal(panel.querySelector('.panel-head'));
  });
  renderPanel();
  document.getElementById('close-panel').focus({ preventScroll: true });
}
function closePanel() {
  clearTimeout(panelHideTimer);
  panel.classList.remove('open');
  panelMode = null;
  elDetails.setAttribute('aria-expanded', 'false');
  document.getElementById('navSettings').setAttribute('aria-expanded', 'false');
  panelHideTimer = setTimeout(() => { panel.hidden = true; }, 260);
  if (panelReturnFocus instanceof HTMLElement && document.contains(panelReturnFocus)) {
    panelReturnFocus.focus({ preventScroll: true });
  }
  panelReturnFocus = null;
}
document.getElementById('close-panel').onclick = closePanel;

function renderPanel() {
  if (panelMode === 'settings') {
    panelTitle.textContent = '표시 설정';
    renderSettingsPanel();
  } else if (panelMode === 'details' && currentId) {
    panelTitle.textContent = '천체 자료';
    renderDetailsPanel(nodes[currentId].cfg);
  }
}

function renderSettingsPanel() {
  panelBody.innerHTML = `
    <h3>운동과 시간</h3>
    <div class="row"><span>전체 운동</span><button class="chip" id="sPause" aria-pressed="${playing}">${playing ? '일시정지' : '재생'}</button></div>
    <div class="row"><span>자전</span><button class="chip" id="sSpin" aria-pressed="${spinPlaying}">${spinPlaying ? '켜짐' : '꺼짐'}</button></div>
    <div class="row"><span>공전</span><button class="chip" id="sOrb" aria-pressed="${orbitPlaying}">${orbitPlaying ? '켜짐' : '꺼짐'}</button></div>
    <div class="row"><span>시간 진행 속도</span><input id="sSpd" type="range" min="0" max="4" step="0.1" value="${timeScale}" aria-label="시간 진행 속도"></div>
    <h3>관측 시점</h3>
    <div class="view-grid">
      <button class="chip" id="sLit">낮쪽</button><button class="chip" id="sTer">주야 경계</button>
      <button class="chip" id="sPol">극지</button><button class="chip" id="sNight">밤쪽</button>
      <button class="chip" id="sDetail">세부 관찰</button>
    </div>
    <p class="kv">조종석에서는 휠이나 두 손가락으로 확대합니다. 자유 관측에서는 화면을 끌어 방향도 바꿀 수 있습니다.</p>
    <h3>화면 표시</h3>
    <div class="row"><span>천체 이름</span><button class="chip" id="sLab" aria-pressed="${showLabels}">${showLabels ? '켜짐' : '꺼짐'}</button></div>
    <div class="row" id="earthLayers" style="display:${currentId === 'earth' ? '' : 'none'}"><span>지구 표시 요소</span>
      <span><button class="chip" id="layClouds" aria-pressed="true">구름</button> <button class="chip" id="layAtmo" aria-pressed="true">대기</button> <button class="chip" id="layNight" aria-pressed="true">밤 불빛</button></span></div>
    <h3>화질</h3>
    <div class="row"><span>표면 그림 해상도</span>
      <select id="qSel" aria-label="표면 그림 해상도">
        <option value="standard">표준</option>
        <option value="high">고화질</option>
        <option value="ultra">최고 화질</option>
      </select></div>
    <p class="kv">최고 화질은 불러오는 시간과 그래픽 메모리 사용량이 늘어납니다. 실제 선명도는 원본 자료에 따라 달라지며, 일부 천체만 고화질을 제공합니다.</p>
    <h3>관측 안내</h3>
    <p class="kv">낮과 밤의 경계에서는 지형의 그림자가 길어져 충돌구를 보기 좋습니다. 지구는 밤쪽에서 도시 불빛을, 토성은 극지에서 고리의 기울기를 관찰해 보세요.</p>
    <p class="kv">천체의 크기·거리·운동 속도는 실제 비율이 아니라 한눈에 살펴기 위해 조정했습니다.</p>`;
  const q = panelBody.querySelector('#qSel');
  q.value = quality;
  q.onchange = (e) => {
    quality = e.target.value;
    if (focused) applyQualityToBody(nodes[currentId].cfg);
  };
  panelBody.querySelector('#sPause').onclick = () => setPlaying(!playing);
  panelBody.querySelector('#sSpin').onclick = () => setSpin(!spinPlaying);
  panelBody.querySelector('#sOrb').onclick = () => setOrbit(!orbitPlaying);
  panelBody.querySelector('#sSpd').oninput = (e) => { timeScale = parseFloat(e.target.value); document.getElementById('spd').value = timeScale; };
  panelBody.querySelector('#sLit').onclick = () => select(currentId || 'moon', 'lit');
  panelBody.querySelector('#sTer').onclick = () => select(currentId || 'moon', 'terminator');
  panelBody.querySelector('#sPol').onclick = () => select(currentId || 'saturn', 'polar');
  panelBody.querySelector('#sNight').onclick = () => select(currentId || 'earth', 'nightside');
  panelBody.querySelector('#sDetail').onclick = () => select(currentId || 'moon', 'detail');
  panelBody.querySelector('#sLab').onclick = () => setLabels(!showLabels);
  panelBody.querySelector('#layClouds').onclick = () => {
    const c = nodes.earth?.clouds;
    if (!c) return;
    c.visible = !c.visible;
    setLayerState(panelBody.querySelector('#layClouds'), c.visible);
  };
  panelBody.querySelector('#layAtmo').onclick = () => {
    if (!atmoMesh) return;
    atmoMesh.visible = !atmoMesh.visible;
    setLayerState(panelBody.querySelector('#layAtmo'), atmoMesh.visible);
  };
  panelBody.querySelector('#layNight').onclick = () => {
    const sh = nodes.earth?.body.material.userData.shader;
    if (!sh) return;
    const on = sh.uniforms.atlasNightOn.value > 0 ? 0 : 1;
    sh.uniforms.atlasNightOn.value = on;
    setLayerState(panelBody.querySelector('#layNight'), on > 0);
  };
}

function setLayerState(btn, on) {
  const label = btn.textContent.replace(/·켜짐|·꺼짐|켜짐|꺼짐/g, '');
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  btn.textContent = label + (on ? '·켜짐' : '·꺼짐');
}

function renderDetailsPanel(cfg) {
  panelBody.innerHTML = `
    <h3>${cfg.cn} <span class="kv">${cfg.kind}</span></h3>
    <p>${cfg.intro}</p>
    <h3>핵심 정보</h3>
    <ul>${cfg.facts.map((f) => `<li>${f}</li>`).join('')}</ul>
    <h3>관측 포인트</h3>
    <div class="hl" id="iHl"></div>
    <h3>자료 출처</h3>
    <p class="kv">${cfg.sources.join('；')}</p>
    <details><summary>더 알아보기</summary>${cfg.more.map((m) => `<p><a href="${m.u}" target="_blank" rel="noopener">${m.t} ↗</a></p>`).join('')}</details>`;
  const hl = panelBody.querySelector('#iHl');
  for (const h of cfg.highlights) {
    const b = document.createElement('button');
    b.className = 'hlbtn';
    b.dataset.hl = h.id;
    b.setAttribute('aria-pressed', currentHl === h.id ? 'true' : 'false');
    b.innerHTML = `<b>${h.title}</b><span>${h.desc}</span>`;
    b.onclick = () => runHighlight(cfg, h);
    hl.appendChild(b);
  }
}

elDetails.onclick = () => {
  if (panelMode === 'details') { closePanel(); return; }
  elDetails.setAttribute('aria-expanded', 'true');
  openPanel('details');
};

/* 观察重点 */
function runHighlight(cfg, h) {
  currentHl = currentHl === h.id ? null : h.id;
  const active = currentHl === h.id;
  if (h.layer === 'night' && nodes.earth.body.material.userData.shader) {
    nodes.earth.body.material.userData.shader.uniforms.atlasNightOn.value = 1;
  }
  if (h.layer === 'clouds' && nodes.earth.clouds) nodes.earth.clouds.visible = true;
  if (h.layer === 'atmo' && atmoMesh) atmoMesh.visible = true;
  select(cfg.id, active ? h.camDir : 'default');
  if (panelMode === 'details') {
    for (const b of panelBody.querySelectorAll('.hlbtn')) {
      b.setAttribute('aria-pressed', b.dataset.hl === currentHl ? 'true' : 'false');
    }
  }
}

/* 导航 */
const navOverview = document.getElementById('navOverview');
const navBodies = document.getElementById('navBodies');
const navSettings = document.getElementById('navSettings');
function setNavStates() {
  navOverview.classList.toggle('on', !currentId);
  navBodies.classList.toggle('on', !selector.classList.contains('hidden'));
  navSettings.classList.toggle('on', panelMode === 'settings');
  navBodies.setAttribute('aria-expanded', selector.classList.contains('hidden') ? 'false' : 'true');
}
navOverview.onclick = () => { overview(); setNavStates(); };
navBodies.onclick = () => { selector.classList.toggle('hidden'); setNavStates(); };
navSettings.onclick = () => {
  if (panelMode === 'settings') { closePanel(); }
  else openPanel('settings');
  navSettings.setAttribute('aria-expanded', panelMode === 'settings' ? 'true' : 'false');
  setNavStates();
};
addEventListener('keydown', (e) => { if (e.key === 'Escape') closePanel(); });

/* 工具栏状态（与场景真实状态同步） */
let playing = true, spinPlaying = true, orbitPlaying = true, timeScale = 1, showOrbits = true, showLabels = true;
function setPlaying(on) {
  playing = on;
  const b = document.getElementById('pp');
  b.setAttribute('aria-pressed', String(on));
  b.innerHTML = `<span class="ic" aria-hidden="true">${on ? '⏸' : '▶'}</span>${on ? '일시정지' : '재생'}`;
  const s = panelBody.querySelector('#sPause');
  if (s) { s.setAttribute('aria-pressed', String(on)); s.textContent = on ? '일시정지' : '재생'; }
}
function setSpin(on) {
  spinPlaying = on;
  const b = document.getElementById('spn');
  b.setAttribute('aria-pressed', String(on));
  const s = panelBody.querySelector('#sSpin');
  if (s) { s.setAttribute('aria-pressed', String(on)); s.textContent = on ? '켜짐' : '꺼짐'; }
}
function setOrbit(on) {
  orbitPlaying = on;
  const b = document.getElementById('orb');
  b.setAttribute('aria-pressed', String(on));
  const s = panelBody.querySelector('#sOrb');
  if (s) { s.setAttribute('aria-pressed', String(on)); s.textContent = on ? '켜짐' : '꺼짐'; }
}
function setLabels(on) {
  showLabels = on;
  document.getElementById('labelT').setAttribute('aria-pressed', String(on));
  updateLabels();
  const s = panelBody.querySelector('#sLab');
  if (s) { s.setAttribute('aria-pressed', String(on)); s.textContent = on ? '켜짐' : '꺼짐'; }
}

document.getElementById('pp').onclick = () => setPlaying(!playing);
document.getElementById('spn').onclick = () => setSpin(!spinPlaying);
document.getElementById('orb').onclick = () => setOrbit(!orbitPlaying);
document.getElementById('labelT').onclick = () => setLabels(!showLabels);
document.getElementById('spd').oninput = (e) => timeScale = parseFloat(e.target.value);
document.getElementById('orbitT').onclick = () => {
  showOrbits = !showOrbits;
  for (const ol of orbitLines) ol.visible = (!focused || shipView?.mode === 3) && showOrbits;
  document.getElementById('orbitT').setAttribute('aria-pressed', String(showOrbits));
};
document.getElementById('resetV').onclick = () => { if (focused) select(currentId); else overview(); };
document.getElementById('previous').onclick = () => stepBody(-1);
document.getElementById('next').onclick = () => stepBody(1);
function stepBody(dir) {
  const idx = ORDER.indexOf(currentId);
  const next = ORDER[(idx + dir + ORDER.length) % ORDER.length];
  select(next);
}

/* 点选 */
const ray = new THREE.Raycaster();
const mouse = new THREE.Vector2();
sunMesh.userData.bodyId = 'sun';
const selectableMeshes = [sunMesh, ...hitMeshes];
function isInView(object) {
  for (let part = object; part; part = part.parent) {
    if (part.visible === false) return false;
  }
  return true;
}
renderer.domElement.addEventListener('click', (e) => {
  if (e.button !== 0 || shipUI?.consumeTap(e)) return;
  mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(mouse, activeCamera());
  const hit = ray.intersectObjects(selectableMeshes, false).find(({ object }) => isInView(object));
  if (hit && hit.object.userData.bodyId) select(hit.object.userData.bodyId);
});

/* 总览标签 */
function makeLabel(cfg, obj) {
  const el = document.createElement('button');
  el.className = 'lbl';
  el.textContent = cfg.cn;
  el.onclick = (e) => { e.stopPropagation(); select(cfg.id); };
  labLayer.appendChild(el);
  labelEls.push({ el, obj, id: cfg.id });
}
for (const cfg of BODIES) {
  if (cfg.id === 'sun') makeLabel(cfg, sunMesh);
  else if (nodes[cfg.id]) makeLabel(cfg, nodes[cfg.id].body);
}

/* ================= 主循环 ================= */
const TWO_PI = Math.PI * 2;
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
let last = performance.now();
let simOrbit = 0, simSpin = 0;

function applySceneTime() {
  for (const [k, n] of Object.entries(nodes)) {
    if (!n.orbit) continue;
    n.orbit.rotation.y = simOrbit * TWO_PI / (ORBIT_T[k] * 2.5);
    n.body.rotation.y = simSpin * TWO_PI / (SPIN_T[k] * 3);
  }
  if (nodes.earth?.moonDrive) nodes.earth.moonDrive.rotation.y = simOrbit * TWO_PI / (ORBIT_T.moon * 3);
  if (nodes.earth?.clouds) nodes.earth.clouds.rotation.y = simSpin * TWO_PI / 22;
  for (const mn of minorMoons) {
    mn.angle = simOrbit * TWO_PI / (mn.T * 3);
    mn.drv.rotation.y = mn.angle;
    mn.mo.rotation.y = mn.angle;
  }
  sunMesh.rotation.y = simSpin * TWO_PI / (SPIN_T.sun * 3);
}


function updateLabels(view = activeCamera()) {
  const placed = [];
  for (const { el, obj } of labelEls) {
    const vis = showLabels && !focused;
    if (!vis) { el.style.display = 'none'; continue; }
    obj.getWorldPosition(_v);
    const distance = _v.distanceTo(view.position);
    _v.project(view);
    const ok0 = _v.z >= -1 && _v.z < 1 && distance < 90;
    let x = 0, y = 0, ok = ok0;
    if (ok) {
      x = (_v.x * 0.5 + 0.5) * innerWidth;
      y = (-_v.y * 0.5 + 0.5) * innerHeight;
      for (const [px, py] of placed) {
        if (Math.abs(px - x) < 42 && Math.abs(py - y) < 24) { ok = false; break; }
      }
    }
    el.style.display = ok ? '' : 'none';
    if (ok) {
      placed.push([x, y]);
      el.style.left = Math.max(36, Math.min(innerWidth - 36, x)) + 'px';
      el.style.top = y + 'px';
    }
  }
}

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (playing && orbitPlaying) simOrbit += dt * timeScale;
  if (playing && spinPlaying) simSpin += dt * timeScale;
  applySceneTime();

  if (camAnim) {
    const k = easeOut(Math.min((now - camAnim.t0) / camAnim.dur, 1));
    const anchorNow = camAnim.anchorNode
      ? camAnim.anchorNode.body.getWorldPosition(new THREE.Vector3())
      : null;
    const goal = anchorNow ? anchorNow.clone().add(camAnim.offVec) : camAnim.staticPos;
    const goalT = anchorNow || camAnim.staticTgt;
    camera.position.lerpVectors(camAnim.fromPos, goal, k);
    controls.target.lerpVectors(camAnim.fromTgt, goalT, k);
    if (k >= 1) {
      camAnim = null;
      followHold = false;
      if (focused) focused.prev.copy(focused.node.body.getWorldPosition(new THREE.Vector3()));
    }
  }

  if (focused && !followHold) {
    focused.node.body.getWorldPosition(_v2);
    camera.position.add(_v2.clone().sub(focused.prev));
    controls.target.copy(_v2);
    focused.prev.copy(_v2);
  }
  controls.update();

  if (shipView) {
    const center = focused ? focused.node.body.getWorldPosition(_v2) : null;
    try {
      shipView.update(now, center, focused ? boundingRadius(focused.node.cfg) : 0);
    } catch (error) {
      useOriginalView(error);
    }
  }

  nodes.earth.body.getWorldPosition(_v);
  uSunDir.value.copy(_v).normalize().negate();

  const view = activeCamera();
  view.updateMatrixWorld();
  updateLabels(view);
  renderer.render(scene, view);
  window.__SCENE_READY__ = true;
}
if (!captureMode) {
  frame(performance.now());
  renderer.setAnimationLoop(null);
}

/* ================= resize ================= */
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  shipView?.resize();
  renderer.setSize(innerWidth, innerHeight);
});

/* ================= 钩子 ================= */
window.__render = () => renderer.render(scene, camera);
window.__views = {
  home: () => overview(),
  moon: () => select('moon', 'terminator'),
  moonlit: () => select('moon', 'lit'),
  earth: () => select('earth'),
  saturn: () => select('saturn'),
  jupiter: () => select('jupiter'),
  top: () => { focused = null; setSolo(null); camera.position.set(0, 30, 0.01); controls.target.set(0, 0, 0); },
};
window.__select = select;
window.__overview = overview;
window.__openInfo = () => openPanel('details');
window.__screenPosOf = (id) => {
  const n = nodes[id];
  if (!n) return null;
  const v = n.body.getWorldPosition(new THREE.Vector3()).project(activeCamera());
  return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight, v.z];
};
window.__dbgState = () => ({
  focused: focused ? focused.node.cfg.id : null,
  cam: camera.position.toArray().map((x) => +x.toFixed(3)),
  tgt: controls.target.toArray().map((x) => +x.toFixed(3)),
  viewMode: shipView?.mode ?? 4, cockpitFov: shipView?.cockpitFov ?? camera.fov,
  viewFov: activeCamera().fov, viewPosition: activeCamera().position.toArray(),
  viewQuaternion: activeCamera().quaternion.toArray(),
  shipPosition: shipView?.ship.position.toArray() ?? null, shipVisible: shipView?.ship.visible ?? false,
  quality, currentHl, simOrbit, simSpin, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
});

/* 임의 시점으로 이동하고 그 프레임을 명시적으로 그립니다. */
function renderStill(t = simOrbit) {
  simOrbit = Number.isFinite(Number(t)) ? Math.max(0, Number(t)) : 0;
  simSpin = simOrbit;
  camAnim = null;
  followHold = false;
  applySceneTime();
  if (focused) {
    const p = focused.node.body.getWorldPosition(new THREE.Vector3());
    camera.position.add(p.clone().sub(focused.prev));
    controls.target.copy(p);
    focused.prev.copy(p);
  }
  controls.update();
  updateLabels(camera);
  renderer.render(scene, camera);
}
window.__seek = (t) => { setPlaying(false); renderStill(t); };
window.__play = () => {
  setPlaying(true);
  last = performance.now();
  renderer.setAnimationLoop(frame);
};

/* 시작: 픽셀 달 소개 후 전체 태양계로 진입합니다. */
syncUI(null);
track(Promise.resolve(), '초기화');

let pendingPeak = 1;
const _origShowStatus = showStatus;
showStatus = function (msg) {
  pendingPeak = Math.max(pendingPeak, pendingAssets);
  _origShowStatus(msg);
};

let intro = { finish: () => {} };
if (captureMode) {
  document.getElementById('intro')?.remove();
} else {
  intro = startIntro({
    reduceMotion,
    getProgress: () => (booted ? 1 : 1 - pendingAssets / pendingPeak),
    onEnter: () => {
      overview();
      startShipViews();
      last = performance.now();
      frame(last);
      renderer.setAnimationLoop(frame);
    },
  });
}

initExtras({
  camera, controls, renderer, nodes, BODIES, ORDER, POEM, VIEW_NAMES,
  select, overview, onSelection, reduceMotion,
  activeCamera, getView: () => shipView?.mode ?? null, getCurrent: () => currentId,
  changeView, zoomCockpit, isInView,
});
window.__intro = intro;
window.__ready.then(() => {
  if (!captureMode) return;
  setPlaying(false);
  overview();
  const t = QUERY.get('t');
  if (t !== null) window.__seek(t);
  else renderStill(0);
  window.__SCENE_READY__ = true;
});
