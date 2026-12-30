import { skyFlags } from './sky-to-space/config.js';
import { createCelestialTravel } from './celestial-travel.js';
import { resolveFraming, framingRect, travelObstacles } from './celestial-framing.js';
import { planTravel, advanceTravel, checkTravelSegment, cameraMargin } from './celestial-travel-path.js';
import { createCelestialTravelUI } from './celestial-travel-ui.js';
import { createUranusRings, URANUS_RING_NOTE } from './uranus-rings.js';
import {createQualityGovernor, qualityProfile, createPacer, qaScale} from './quality-governor.js';
import { loadRulebook } from './exploration/load-rulebook.ts';
import explorationModuleUrl from 'virtual:exploration-entry-url';
// SOLAR SYSTEM · UI 薄适配层（场景/算法全部复用现有实现）
import * as THREE from 'three';
import { createStellarSky } from './sky-stars.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BODIES, MOONS_MINOR, TILTS, SPIN_T, ORBIT_T, K, PLUTO_BODIES, SHORTCUT_ORDER } from './data.js';
import { MOON_NEAR_SIDE_YAW } from './earth-moon.js';
import { initTextureStore, get, loadSelected, releaseEuropaDetail, prune, urlFor, textureStats, getBaseTexture, isBaseOriginal } from './textures.js';
import { isHandheld, maxDpr, defaultSurfaceQuality, resolveQuality, planSurface, rgbaBytes, surfaceBudget } from './texture-policy.js';
import { earthNight, makeAtmosphere, makeClouds, makeSaturnRing } from './materials.js';
import { startIntro } from './intro.js';
import { createIntroMotion, projectIntroMoon } from './intro-motion.js';
import { createUploadQueue, createTextureBlends } from './texture-upgrades.js';
import { baseTier } from './texture-tiers.js';
import { warmCockpitAssets } from './intro-prewarm.js';
import { watchUpdates } from './update-notice.js';
import { displaySettings } from './display-settings.js';
import { isPerfEnabled, togglePerformance, noteUpdate } from './perf-overlay.js';
import './solar-time.css';
import { initExtras } from './ui-extras.js';
import { createShipView } from './ship-view.js';
import { createFlightLight } from './flight-light.js';
import { installShowcase, isShowcaseActive } from './showcase-mode.js';
import './classroom.css';
import './classroom-notes.js';
import { parseClassroomLink } from './classroom-links.js';
import { createCoach } from './coach-mark.js';
import { createShipUI } from './ship-ui.js';
import { createFlight, FLIGHT_SPEED_PROFILES } from './flight.js';
import { createFlightBodies, minorMoonConfig, orbitAngularSpeed } from './flight-bodies.js';
import { createPhobosModel, phobosOccludedByMars } from './phobos-model.js';
import { createDeimosModel } from './deimos-model.js';
import { applyMinorMoonMotion } from './minor-moon-motion.js';
import { createEuropaSurface } from './europa-surface.js';
import { createEuropaObservation, EUROPA_PRESETS } from './europa-observation.js';
import { createFlightHUD, PROBE_LABELS } from './flight-hud.js';
import { snapshot, dissolve } from './landing/landing-transition.js';
import { landingCardForFlight } from './landing/landing-access.js';
import { LANDING_CARDS, cardForSite } from './landing/landing-cards.js';
import { createLandingSession } from './landing/motion/session.js';
import { arrokothPoint, createArrokothFlightBody, KUIPER_INNER_U } from './kuiper-data.js';
import { createKuiperNavigation } from './kuiper-flight-navigation.js';
import { createKuiperFlightWorld } from './kuiper-flight-world.js';
import { createKuiperFlightUI } from './kuiper-flight-ui.js';
import { resolveKuiperEntry, isKuiperEntrySafe, isAtKuiperEntry } from './kuiper-warp-destination.js';
import { createWarpCinematic } from './warp-cinematic.js';
import { createKuiperWarp } from './kuiper-warp.js';
import { createKuiperWarpUI } from './kuiper-warp-ui.js';
import { createSolarActivity, prominencePoint } from './solar-activity.js';
import { createSolarVisuals } from './solar-visuals.js';
import { graphicsEnabled } from './graphics/config.js';
import { visibleSolarDisk, solarScreenWeight } from './graphics/sun.js';
import { createSaturnRingDensity } from './saturn-ring-mask.js';
import { createSolarUI } from './solar-ui.js';
import { createPlutoSystem, PLUTO_CONFIG } from './pluto-system.js';
import { createPlutoVisuals, PLUTO_LANDMARKS } from './pluto-visuals.js';
import { createPlutoUI } from './pluto-ui.js';
import { createSceneAudio } from './scene-audio.js';
import { createAudioEvents } from './audio-events.js';
import { createAudioUI } from './audio-ui.js';
import { createNeptuneRings } from './neptune-rings.js';
import { createJupiterSystemFlight } from './jupiter-system-flight.js';
import { JOVIAN_LESSON_VIEWS, JOVIAN_LESSON_LABELS } from './exploration/jupiter-system-routing.ts';
import { createAxisFrame } from './axis-frame.js';
import { createMarsFrost } from './mars-frost.js';
import { capEdgeDeg, lsFromGeometry } from './mars.js';
import { createAsteroidBeltFlight } from './asteroid-belt-flight.js';
import { fitNeptuneView, applyNeptuneViewOffset } from './neptune-camera.js';
import './neptune-ui.css';
import { createSaturnRingDetail } from './saturn-ring-detail.js';
import { createSaturnRingPose, constrainSaturnRingCamera } from './saturn-ring-camera.js';
import './saturn-ring-ui.css';
import { createWindState, setWindEnabled, setWindReducedMotion, advanceWind } from './solar-wind-model.js';
import { createSolarWindVisuals } from './solar-wind-visuals.js';
import { createSolarWindUI } from './solar-wind-ui.js';
import { createEarthMagnetosphereVisuals } from './earth-magnetosphere-visuals.js';
import { createMagnetosphereFrame, updateMagnetosphereFrame, MAGNETOSPHERE_CONFIG } from './earth-magnetosphere-model.js';
import './solar-wind-ui.css';
import { HZ_RADII, PLANET_MARKERS, sampleHabitableZone, boundaryCrossings } from './habitable-zone.js';
import { createHabitableZoneUI } from './habitable-zone-ui.js';
import { createEnceladusObservation, ENCELADUS_PRESETS } from './enceladus-observation.js';
import { createCometSystem, COMET_CONFIG } from './comet-system.js';
import { createCometNucleus } from './comet-nucleus.js';
import { createCometVisuals } from './comet-visuals.js';
import { createCometObservation } from './comet-observation.js';
import './comet-observation.css';
import './native-panels.css';
import './flight-ux.css';
import './body-selector.css';
import { installBodySearch } from './body-search.js';
import './rulebook/entry.css';
import { installPanelSize } from './native-panel-size.js';
import { installNativeMenuFocus } from './native-menu-focus.js';
import { recommendedActivity, otherLessons } from './exploration/activity-routing.ts';
import { DASHBOARD_NAVIGATION_EVENT } from './exploration/dashboard-navigation.ts';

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
  pluto: '하트 지형을 품은 작은 얼음 세계.',
  charon: '명왕성과 함께 같은 면을 마주 봅니다.',
  europa: '얼음 균열 사이에 아직 밝혀지지 않은 이야기가 있습니다.',
  enceladus: '남극의 얼음 균열에서 물과 얼음 알갱이를 뿜습니다.',
  comet: '태양을 돌아 나오는 길에도 꼬리는 태양 반대쪽을 향합니다.',
};

const VIEW_NAMES = {
  default: '기본 시점', lit: '낮쪽', terminator: '주야 경계',
  polar: '극지', limb: '가장자리', detail: '세부 관찰', nightside: '밤쪽',
  heart: '하트 지형', pair: '둘 함께 보기', prominence: '홍염 관찰', activity: '활동 영역',
  'neptune-rings': '고리 전체 보기', 'neptune-adams': '애덤스 고리의 호',
  'saturn-ring-close': '고리 입자 확대',
  'europa-fissures': '균열 따라 보기', 'europa-hypothesis': '분출 가설 알아보기',
  'enceladus-plume': '남극 분출 관측',
  'enceladus-e-ring': '토성 E 고리',
  'enceladus-interior': '엔셀라두스 내부 바다',
  'comet-nucleus': '핵 가까이 보기', 'comet-tails': '혜성의 두 꼬리',
  'comet-today': '오늘의 혜성 보기',
};
const QUERY = new URLSearchParams(location.search);
const captureMode = QUERY.has('capture') || QUERY.has('t');
const celestialTravelEnabled = !captureMode && import.meta.env.VITE_CELESTIAL_TRAVEL_ENABLED === '1';
const display = displaySettings();
const audio = createSceneAudio({ captureMode });
// The existing audio key remains authoritative for explicit mute and volume.
if (!captureMode) {
  try {
    if (localStorage.getItem('movingSolarSystem.audio.v1') === null && display.value.volume !== 30)
      audio.setVolume(display.value.volume);
  } catch { /* private browsing */ }
  audio.subscribe(({volume}) => {
    if (display.value.volume !== volume) display.save({volume});
  });
}
const audioUI = createAudioUI({ audio });
const audioEvents = createAudioEvents();
let audioReady = false;
let audioActionDepth = 0;
let observationKey = null;

function audioSnapshot() {
  return {
    targetId: celestialTravelEnabled && flight ? flight.targetId : flight?.targetId ?? currentId,
    targetRadius: flightBodies.byId.get(celestialTravelEnabled && flight ? flight.targetId : flight?.targetId ?? currentId)?.radius ?? 0,
    mode: shipView?.mode ?? 4, parked: flight?.parked ?? true,
    anchorId: flight?.anchorId ?? null, canObserve: flight?.canObserve ?? false,
    clearance: flight?.clearance ?? Infinity, now: performance.now() / 1000,
  };
}
function syncAudioEvents(options) {
  if (!audioReady || audioActionDepth) return;
  const cue = audioEvents.update(audioSnapshot(), options);
  if (cue) audio.playCue(cue.name, { priority: cue.priority });
}
function audioAction(callback, options) {
  audioActionDepth++;
  try { return callback(); }
  finally { audioActionDepth--; syncAudioEvents(options); }
}
function switchCue(changed = true) {
  syncAudioEvents({ preferredCue: 'switch', changed });
}

/* ================= 渲染器 ================= */
const isMobile = matchMedia('(max-width: 720px)').matches;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: captureMode, powerPreference: 'high-performance' });
let appliedLevel = 0, activeProfile = qualityProfile(0), renderDprScale = 1, targetFps = 60;
// Shipping the local review build cannot silently enable uncalibrated thresholds.
const localQA = import.meta.env.DEV || ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
const limitsVerified = localQA || import.meta.env.VITE_SOLAR_ADAPTIVE_VERIFIED === '1';
const compareOnly = !limitsVerified || (QUERY.get('perf') === '1' && QUERY.get('observe') === '1');
const stressQA = !captureMode && localQA && QUERY.get('perf') === '1' && QUERY.get('load') === '3';
const governor = createQualityGovernor({mode: captureMode ? 'sharp' : display.value.qualityMode,
  observe: compareOnly, onChange:applyProfile});
function applyProfile(level) {
  appliedLevel = level;
  activeProfile = qualityProfile(level);
  renderDprScale = activeProfile.dpr;
  setSurfaceCap(activeProfile.maxTexture);
  resizeSurface();
  updateJovianBandQuality();
  stellarSky.setLevel(level);
  for (const mesh of [asteroidBeltFlight.belt, asteroidBeltFlight.trojans]) {
    const geometry = mesh.geometry;
    geometry.setDrawRange(0, Math.floor(geometry.attributes.position.count * activeProfile.particleRatio));
  }
  syncProfileLabel();
  invalidateScene();
}
function syncProfileLabel() {
  const text = document.getElementById('solar-quality-state');
  if (text) text.textContent = '적용 ' + appliedLevel + '단계 · ' +
    (compareOnly && governor.mode === 'auto' ? '자동 조정은 측정만 해요.' : appliedLevel >= 3 ? '표면 그림은 최대 2K예요.' : '화면과 기기에 맞춰 해상도를 제한해요.');
}
function resolveRenderDpr() {
  const base = Math.min(devicePixelRatio, maxDpr());
  const scale = stressQA ? qaScale(innerWidth,innerHeight,base,renderer.capabilities.maxTextureSize,navigator.deviceMemory) : 1;
  return base * scale * renderDprScale;
}
renderer.setPixelRatio(resolveRenderDpr());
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

// A paused, parked observer can leave the last frame on the canvas. Scene
// edits and late texture loads must wake the renderer even with a fixed camera.
let sceneNeedsRender = true;
function invalidateScene() { sceneNeedsRender = true; }
controls.addEventListener('change', invalidateScene);

initTextureStore(renderer);
const uploadTexture = createUploadQueue(renderer);
const surfaceBlends = createTextureBlends(invalidateScene);
const baseTexture = id => captureMode ? get(id,'standard',{ srgb:id !== 'earth_clouds' }) : getBaseTexture(id);

/* ================= 加载状态 ================= */
const statusEl = document.getElementById('load-status');
const errorEl = document.getElementById('load-error');
const errorText = document.getElementById('error-text');
let readyResolver;
window.__ready = new Promise((r) => { readyResolver = r; });
let booted = false, pendingAssets = 0;
// The intro borrows the promises already used by native materials. A failed
// image is not fetched again just for decoration (the native retry owns it).
const introTextureKeys = new Set(['sun', 'moon', 'earth_day', 'earth_night', 'earth_clouds',
  'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'saturn_ring', 'uranus', 'neptune']);
const introTextures = {};
function getSharedIntroTexture(id, quality = 'standard', options) {
  const promise = quality === 'standard' ? baseTexture(id) : get(id, quality, options);
  if (!captureMode && quality === 'standard' && introTextureKeys.has(id)) introTextures[id] = promise;
  return promise;
}
const loadErrors = [];
window.__loadErrors = loadErrors;

function showStatus(msg) { statusEl.textContent = statusEl.dataset.introNotice ?? msg; }
function clearStatus() { statusEl.textContent = statusEl.dataset.introNotice ?? ''; }
function showError(msg, retryFn, standardFn) {
  errorText.textContent = msg;
  errorEl.hidden = false;
  document.getElementById('retry').onclick = () => { errorEl.hidden = true; retryFn(); };
  const fallback = document.getElementById('use-standard');
  fallback.hidden = !standardFn;
  fallback.onclick = () => { errorEl.hidden = true; standardFn?.(); };
}
function track(start, label) {
  const p = start();
  pendingAssets++;
  showStatus(booted ? '현재 천체의 표면을 불러오는 중…' : '장면을 준비하는 중…');
  p.catch((e) => {
    loadErrors.push(String(e.message || e));
    showError(label ? `${label} 자료를 불러오지 못했습니다` : '표면 자료를 불러오지 못했습니다', () => track(start, label));
  }).finally(() => {
    invalidateScene();
    pendingAssets--;
    if (pendingAssets <= 0) {
      clearStatus();
      if (!booted) { performance.mark('solar-images-ready'); booted = true; readyResolver(); }
    }
  });
  return p;
}

/* ================= 稀疏固定星点 ================= */
let backgroundStars;
{
  const N = 650, pos = new Float32Array(N * 3);
  const rng = (() => { let s = 20260914; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  for (let i = 0; i < N; i++) {
    const v = new THREE.Vector3(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1).normalize().multiplyScalar(900);
    pos.set([v.x, v.y, v.z], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  backgroundStars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbfccdd, size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0.7 }));
  scene.add(backgroundStars);
}
const stellarSky = createStellarSky(backgroundStars, invalidateScene, () => ({
  blocked: realSkyReturn ? [] : getWindBlockedRects(),
  labels: realSkyReturn ? [] : labelEls,
  sun: sunMesh,
}));

/* ================= 灯光 ================= */
const sunLight = new THREE.PointLight(0xfff2e0, 500, 0, 2);
scene.add(sunLight);
const ambient = new THREE.AmbientLight(0x8899bb, 0.16);
scene.add(ambient);
const uSunDir = { value: new THREE.Vector3(1, 0, 0) };

/* ================= 太阳 ================= */
const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(12 * K, 64, 48), new THREE.MeshBasicMaterial({ color: 0xffffff }));
track(() => getSharedIntroTexture('sun', 'standard').then((t) => { sunMesh.material.map = t; sunMesh.material.needsUpdate = true; }), '태양');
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
const solarActivity = createSolarActivity();
if (QUERY.get('solar') === 'off') solarActivity.setOptions({ enabled: false });
let solarVisuals = null;
try {
  solarVisuals = createSolarVisuals({ sunMesh, sunGlow, activity: solarActivity, reduceMotion });
} catch (error) {
  console.warn('태양 활동 표시를 준비하지 못했습니다.', error);
  solarActivity.setOptions({ enabled: false });
}
const solarUI = createSolarUI({
  activity: solarActivity,
  onObserve: preset => select('sun', preset === 'surface' ? 'detail' : preset),
  onChange({ cue } = {}) {
    invalidateScene();
    solarUI.update(!playing || !timeScale);
    switchCue(cue);
    if (captureMode) window.__render();
  },
});
let gfxRecentPath=false,gfxSpeedBlur=true,gfxRingTexture=null,gfxRingDensity=null;
const gfxReference=new THREE.Vector3(), gfxEye=new THREE.Vector3(), gfxSunDirection=new THREE.Vector3();
function updateSolarVisuals(view) {
  if (!solarVisuals) return;
  try {
    let optical=1;
    if(graphicsEnabled('sunVisibility',currentId) && !captureMode && appliedLevel<5) {
      const sun=flightBodies.byId.get('sun');
      const ringBody=flightBodies.byId.get('saturn'), tex=nodes.saturn?.ring?.material?.map;
      if(tex && gfxRingTexture!==tex){gfxRingTexture=tex;gfxRingDensity=createSaturnRingDensity(tex);}
      const ring=ringBody&&gfxRingDensity?{center:ringBody.center,normal:ringBody.ringNormal,radius:ringBody.radius,sample:rr=>gfxRingDensity.sample(rr)}:null;
      if(sun){
        const bodies=flightBodies.list;
        const visible=bodies.filter(b=>b.mesh&&isInView(b.mesh));
        optical=visibleSolarDisk(view.getWorldPosition(gfxEye),sun,visible,nodes.saturn?.ring&&isInView(nodes.saturn.ring)?ring:null,32)
          *solarScreenWeight(view,sun.center);
        if(shipView?.mode===1&&flight){
          const light=visibleSolarDisk(flight.position,sun,bodies,ring,32);
          gfxSunDirection.copy(sun.center).sub(flight.position).applyQuaternion(flight.quaternion.clone().invert()).normalize();
          shipView.setSunLight(light,gfxSunDirection);
        }
      }
    } else shipView?.setSunLight(1,null);
    solarVisuals.update(view, innerHeight,optical);
  } catch (error) {
    console.warn('태양 활동 표시를 기본 표면으로 복원했습니다.', error);
    solarVisuals.dispose();
    solarVisuals = null;
    solarActivity.setOptions({ enabled: false });
    invalidateScene();
  }
}


const windState = createWindState({ reduceMotion, captureMode });
let windVisuals = null;
let windUI = null;
let enceladusObservation = null;
let europaSurface = null;
let europaObservation = null;
let europaReturn = null;
const europaHiddenObjects = new Map();
const europaFillMaterials = new Map();
let europaBackdrop = null;

let cometObservation = null;
let cometReturn = null;
const cometHiddenObjects = new Map();
let enceladusReturn = null;
const enceladusHiddenObjects = new Map();
let windError = null;
let windOverviewSafeRect = null;
const windSunPosition = new THREE.Vector3();
const windMotionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const windPointerQuery = matchMedia('(pointer: coarse)');
const magnetosphereState = { active: false, localTime: 0, paused: reduceMotion, error: null };
let magnetosphereVisuals = null;
let magnetosphereReturn = null;
let magnetosphereSafeRect = null;
const magnetosphereHiddenObjects = new Map();
const magnetosphereFrame = createMagnetosphereFrame();
const magnetosphereAnchor = new THREE.Group();
magnetosphereAnchor.name = 'Earth magnetosphere observation anchor';
scene.add(magnetosphereAnchor);
const magnetosphereNode = { cfg: { id: 'earth' }, body: magnetosphereAnchor };
const earthWorldPosition = new THREE.Vector3();
const earthWorldScale = new THREE.Vector3();
const magnetosphereLabelPosition = new THREE.Vector3();
let windLayoutSignature = '';
let windBlockedRects = [];
function syncWindUI() {
  windUI?.sync({ ...windState, mode: shipView?.mode ?? 4, error: windError,
    magnetosphereActive: magnetosphereState.active, localPaused: magnetosphereState.paused,
    localTime: magnetosphereState.localTime, earthSelected: currentId === 'earth',
    magnetosphereError: magnetosphereState.error });
}
function windChanged() {
  invalidateScene();
  syncWindUI();
  if (captureMode) window.__render?.();
}
function setWindScan(on) {
  setWindEnabled(windState, on, { immediate: captureMode || windMotionQuery.matches });
  windChanged();
  if (habitable.active && habitableOverviewActive()) {
    if (on) enterWindOverview();
    else if (!currentId) { windState.overviewActive = false; fitHabitableOverview(); }
  }
}
windMotionQuery.addEventListener('change', event => {
  setWindReducedMotion(windState, event.matches);
  if (event.matches) magnetosphereState.paused = true;
  windChanged();
});
function updateWindVisuals(view, deltaTime = 0) {
  updateMagnetosphereVisuals(view);
  if (!windVisuals && (windState.enabled || windState.fade > 0) && !windError) {
    try {
      windVisuals = createSolarWindVisuals({ scene, rMin: 12 * K * 1.12,
        rMax: PLUTO_CONFIG.semiMajorAxis * (1 + PLUTO_CONFIG.eccentricity) + .5,
        captureMode, onChange: () => { invalidateScene(); if (captureMode) window.__render?.(); } });
    } catch (error) {
      windError = '태양풍 표시를 준비하지 못했습니다. 페이지를 새로 열어 다시 시도해 주세요.';
      setWindEnabled(windState, false, { immediate: true });
      console.warn(windError, error);
    }
  }
  if (windVisuals) {
    try {
      sunMesh.getWorldPosition(windSunPosition);
      windVisuals.update(view, { ...windState, fade: magnetosphereState.active || enceladusObservation?.active || cometObservation?.active || europaObservation?.active ? 0 : windState.fade,
        flightView: isFlightView(), viewMode: shipView?.mode ?? 4,
        mobile: windPointerQuery.matches || innerWidth <= 720,
        quality, particleRatio: activeProfile.particleRatio, width: renderer.domElement.clientWidth, height: renderer.domElement.clientHeight,
        pixelRatio: renderer.getPixelRatio(),
        sunPosition: windSunPosition, deltaTime, blockedRects: getWindBlockedRects() });
    } catch (error) {
      windVisuals.dispose();
      windVisuals = null;
      windError = '태양풍 표시를 준비하지 못했습니다. 페이지를 새로 열어 다시 시도해 주세요.';
      setWindEnabled(windState, false, { immediate: true });
      console.warn(windError, error);
    }
  }
  syncWindUI();
}

// The overlay owns no simulation time or flight dynamics. A paused exhibit
// hides it and primes the next reading, preserving the user's toggle state.
const HABITABLE_STAGE = 4;
const habitable = { enabled: false, active: false, overview: 'inner', shell: false,
  sample: null, notice: null, rect: null, previousAU: null, lastCue: -Infinity };
let habitableUI = null, habitableVisuals = null, habitableLoading = null;
let habitablePlaced = [], hzRectAt = -Infinity;
const hzSun = new THREE.Vector3(), hzPoint = new THREE.Vector3();

function habitableAvailable() {
  return !captureMode && exploring && !!flight && !contextLost && !realSkyReturn &&
    !explorationActive && !explorationLoading && !nativeRulebookActive && !remasterActive &&
    !kuiperPauses.size && !cinematic?.active && !kuiperNavigation.state.active &&
    flight.position.length() < KUIPER_INNER_U && currentId !== 'arrokoth' &&
    !magnetosphereState.active && !europaObservation?.active &&
    !cometObservation?.active && !enceladusObservation?.active;
}
function habitableOverviewActive() {
  return habitable.active && !isFlightView();
}
function syncHabitableUI(available = habitableAvailable()) {
  habitableUI?.sync({ enabled: habitable.enabled, active: habitable.active, available,
    mode: shipView?.mode ?? 4, overview: habitableOverviewActive()
      ? (windState.enabled || windState.overviewActive ? 'full' : habitable.overview) : null,
    windEnabled: windState.enabled, shell: habitable.shell, reading: habitable.sample,
    notice: habitable.notice });
}
function hideHabitable() {
  if (!habitable.active && !habitable.notice && habitable.previousAU == null) return;
  habitable.active = false;
  habitable.rect = null; hzRectAt = -Infinity;
  habitable.previousAU = null;
  habitable.notice = null;
  habitablePlaced = [];
  habitableVisuals?.hide();
  habitableUI?.clearNotice();
  habitableUI?.setMapLabels([], {left:0,top:0,right:0,bottom:0});
  clearHabitableMarkers();
  syncHabitableUI(false);
  invalidateScene();
}
function initHabitableVisuals() {
  if (habitableVisuals || habitableLoading) return;
  habitableLoading = import('./habitable-zone-flight.js').then(({ createHabitableZoneVisuals }) => {
    if (!habitable.enabled) return;
    habitableVisuals = createHabitableZoneVisuals({ scene });
    if (!habitable.active) habitableVisuals.hide();
    invalidateScene();
  }).catch(error => {
    console.warn('골디락스 영역을 준비하지 못했습니다.', error);
    habitable.enabled = false;
    hideHabitable();
    syncHabitableUI();
    showStatus('골디락스 영역을 준비하지 못했어요. 다시 켜 주세요.');
  }).finally(() => { habitableLoading = null; });
}
function setHabitableEnabled(on) {
  if (captureMode || on && !habitableAvailable()) return;
  const wasOverview = habitableOverviewActive();
  habitable.enabled = !!on;
  habitable.previousAU = null;
  habitable.notice = null;
  habitable.lastCue = -Infinity;
  if (!on) {
    hideHabitable();
    habitable.shell = false;
    syncHabitableUI();
    if (wasOverview) {
      if (windState.overviewActive) fitWindOverview();
      else { camera.clearViewOffset(); overview(); }
    }
  } else {
    initHabitableVisuals();
    updateHabitable(activeCamera(), performance.now());
    if (habitableOverviewActive()) fitHabitableOverview();
  }
  syncHabitableUI();
  invalidateScene();
}
function setHabitableOverview(range) {
  if (!habitable.enabled || !habitableAvailable()) return;
  habitable.overview = range === 'full' ? 'full' : 'inner';
  overview();
}
function setHabitableShell(on) {
  if (HABITABLE_STAGE < 4 || !habitable.enabled || !habitableAvailable()) return;
  habitable.shell = !!on;
  if (on) setHabitableOverview('inner');
  else if (habitableOverviewActive()) fitHabitableOverview();
  syncHabitableUI();
  invalidateScene();
}
function habitableRect() {
  const r = windOverviewRect();
  for (const box of habitableUI?.getRects() ?? []) {
    if (box.width === 0 || box.height === 0) continue;
    if (box.top < innerHeight / 2 && box.bottom > r.top) r.top = Math.max(r.top, box.bottom + 8);
  }
  const caption = document.querySelector('.caption');
  if (caption && getComputedStyle(caption).visibility !== 'hidden') {
    const box = caption.getBoundingClientRect();
    if (box.height > 0 && box.top > innerHeight / 2) r.bottom = Math.min(r.bottom, box.top - 8);
  }
  const rail = document.getElementById('native-rail').getBoundingClientRect();
  // A slim portrait rail can overlap the side of the map; leave labels clear
  // with collision testing instead of shrinking the sphere into a narrow strip.
  if (innerWidth > 720 && rail.width > 0 && rail.height > 0) r.right = Math.min(r.right, rail.left - 10);
  r.top = Math.min(r.top, r.bottom - 80);
  r.left = Math.min(r.left, r.right - 80);
  return r;
}
function fitHabitableOverview(preserve = false) {
  if (!habitable.enabled || !habitableAvailable() || isFlightView() ||
      currentId && !windState.overviewActive) return;
  if (windState.enabled || windState.overviewActive) { fitWindOverview(preserve); return; }
  habitable.active = true;
  syncHabitableUI();
  habitableUI?.relayout();
  const rect = habitable.rect = habitableRect();
  applyNeptuneViewOffset(camera, rect, innerWidth, innerHeight);
  const center = sunMesh.getWorldPosition(new THREE.Vector3());
  const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const angle = Math.atan(Math.min(tangent * Math.max(1, rect.bottom - rect.top) / innerHeight,
    tangent * camera.aspect * Math.max(1, rect.right - rect.left) / innerWidth));
  const extent = habitable.overview === 'full' ? windOverviewExtent() : 8.15;
  const distance = extent / Math.sin(angle) * 1.06;
  const direction = preserve ? camera.position.clone().sub(controls.target).normalize()
    : new THREE.Vector3(0, 1, habitable.shell ? .65 : .4).normalize();
  controls.minDistance = 2.5;
  controls.maxDistance = Math.max(170, distance * 1.5);
  if (preserve) {
    camAnim = null; followHold = false;
    camera.position.copy(center).addScaledVector(direction, distance);
    controls.target.copy(center);
    camera.lookAt(center);
  } else flyCamTo(center.clone().addScaledVector(direction, distance), center, windMotionQuery.matches ? 0 : 600);
  invalidateScene();
}
function updateHabitable(view, now) {
  if (!habitableUI) return;
  const available = habitableAvailable();
  const active = available && habitable.enabled && (isFlightView() || !currentId || windState.overviewActive);
  if (!active) {
    if (habitable.active) hideHabitable();
    syncHabitableUI(available);
    return;
  }
  habitable.active = true;
  sunMesh.getWorldPosition(hzSun);
  if (!habitableVisuals) initHabitableVisuals();
  if (HABITABLE_STAGE >= 2) {
    const reading = sampleHabitableZone(flight.position, flightBodies.byId);
    const suppressed = !isFlightView() || habitableUI.isDialogOpen() ||
      panelMode || !selector.classList.contains('hidden') || nativeMenu.open ||
      document.body.classList.contains('flight-tools-open') || document.querySelector('#kbd-help.show, dialog[open], #wind-explanation:not([hidden])');
    if (suppressed) {
      habitable.previousAU = null;
      habitable.notice = null;
      habitableUI.clearNotice();
    } else {
      const events = habitable.previousAU == null ? [] : boundaryCrossings(habitable.previousAU, reading.au);
      const crossing = events.at(-1);
      if (crossing) {
        const message = crossing.message;
        habitable.notice = { ...crossing, message, expires: now + 2800 };
        if (now - habitable.lastCue >= 450 && audio.playCue(crossing.entering ? 'hz-enter' : 'hz-exit')) {
          habitable.lastCue = now;
        }
      }
      habitable.previousAU = reading.au;
      if (habitable.notice && now >= habitable.notice.expires) {
        habitable.notice = null;
        habitableUI.clearNotice();
      }
    }
    habitable.sample = reading;
  }
  const overview = habitableOverviewActive();
  if (overview && (!habitable.rect || now - hzRectAt >= 200 || now < hzRectAt)) {
    habitable.rect = habitableRect(); hzRectAt = now;
  }
  habitableVisuals?.update(view, { enabled: true, overview, sunPosition: hzSun,
    shipPosition: flight.position, nearPlanet: !!habitable.sample?.near,
    shell: HABITABLE_STAGE >= 4 && overview && habitable.shell, pixelRatio: renderer.getPixelRatio() });
  syncHabitableUI(available);
}

function updateHabitableMapLabels(view) {
  if (!habitable.active || !habitableUI) return;
  const overview = habitableOverviewActive();
  const rect = overview ? (habitable.rect ?? habitableRect()) : {left:8, top:68, right:innerWidth-8, bottom:innerHeight-8};
  habitable.rect = rect;
  const blocked = [...getWindBlockedRects(), ...habitablePlaced];
  const labels = [];
  const project = (key, text, p, color) => {
    hzPoint.copy(p).project(view);
    if (hzPoint.z < -1 || hzPoint.z > 1) return;
    labels.push({key, text, x:(hzPoint.x + 1) * innerWidth / 2,
      y:(1 - hzPoint.y) * innerHeight / 2, color});
  };
  if (overview) {
    const angle = Math.atan2(view.position.z - hzSun.z, view.position.x - hzSun.x) + Math.PI;
    const add = (key, message, r, theta, color) => project(key, message,
      new THREE.Vector3(Math.cos(theta)*r, .035, Math.sin(theta)*r).add(hzSun), color);
    add('band', '골디락스 영역 · 물이 액체로 있을 수 있는 거리', (HZ_RADII.conservativeInner + HZ_RADII.conservativeOuter) / 2, angle, '#adffd0');
    // In a short landscape viewport the large controls and planet markers
    // leave too little vertical space for two additional explanatory tags.
    // Keep the band title; the hot/cold meanings remain on the gauge and legend.
    const shortLandscape = innerHeight <= 440 && innerWidth > innerHeight;
    if (!habitable.shell && !shortLandscape) {
      add('hot', '너무 뜨거워요', 3.15, angle + .8, '#ffb38a');
      add('cold', '너무 추워요', 7.6, angle - .8, '#9cc8ff');
    }
  } else if (HABITABLE_STAGE >= 2) {
    for (const label of habitableVisuals?.getState()?.wallLabels ?? []) {
      project(label.side, label.text, label.position, label.side === 'inner' ? '#ffb38a' : '#9cc8ff');
    }
  }
  habitableUI.setMapLabels(labels, rect, blocked);
}

let realSkyObservation = null;
let realSkyReturn = null;
const realSkyHiddenObjects = new Map();

document.addEventListener('solar-time:open', event => {
  if (realSkyReturn?.ready) realSkyObservation.openAt(event.detail);
  else void enterRealSkyObservation(event.detail);
});
async function enterRealSkyObservation(destination) {
  if (realSkyReturn || explorationActive || nativeRulebookActive || kuiperPauses.size || contextLost) return;
  if (cometObservation?.active) endCometObservation();
  if (europaObservation?.active) endEuropaObservation();
  if (enceladusObservation?.active) endEnceladusObservation();
  if (magnetosphereState.active) endMagnetosphere();
  const ui = document.getElementById('ui');
  const saved = {
    currentId, currentHl, observationKey, focused, panelMode, panelReturnFocus,
    focus: document.activeElement, highlight: document.activeElement?.dataset?.hl,
    selectorOpen: !selector.classList.contains('hidden'), timeOpen: document.body.classList.contains('flight-tools-open'),
    panelScroll: panelBody.scrollTop, overviewActive: windState.overviewActive,
    mode: shipView?.mode ?? 4, velocity: isFlightView() && !flight.anchorId ? flight.velocity.clone() : null,
    position: camera.position.clone(), target: controls.target.clone(), up: camera.up.clone(),
    view: camera.view && { ...camera.view }, min: controls.minDistance, max: controls.maxDistance,
    damping: controls.enableDamping, pan: controls.enablePan, enabled: controls.enabled,
    uiInert: ui.inert, labelsHidden: labLayer.hidden, ready: false,
  };
  windState.overviewActive = false;
  changeView(4, true, false, true);
  flightLight?.close();
  realSkyReturn = saved;
  hideHabitable();
  focused = camAnim = null;
  followHold = false;
  shipUI?.clearInput();
  closePanel();
  setTimeOpen(false);
  if (saved.selectorOpen) setSelectorOpen(false);
  ui.inert = true;
  labLayer.hidden = true;
  controls.enabled = false;
  const loading = document.createElement('div');
  loading.id = 'real-sky-loading';
  loading.innerHTML = '<span role="status">오늘의 태양계를 준비하고 있어요.</span><button type="button">취소</button>';
  document.body.append(loading);
  loading.querySelector('button').onclick = () => endRealSkyObservation();
  loading.querySelector('button').focus({ preventScroll: true });
  try {
    const { createRealSkyObservation } = await import('./real-sky-observation.js');
    if (realSkyReturn !== saved) return;
    // Only the Sun, stars and lights are shared. Keep the model clock running
    // behind the dated layer, including its separate flight and Kuiper objects.
    for (const object of scene.children) {
      if (object === sunMesh || object === sunGlow || object === backgroundStars || object.isLight) continue;
      realSkyHiddenObjects.set(object, object.visible);
      object.visible = false;
    }
    // Keep the Sun's texture and halo. The full surface and activity layers
    // are only useful in the normal close-up view, and are restored on exit.
    for (const effect of sunMesh.children) {
      realSkyHiddenObjects.set(effect, effect.visible);
      effect.visible = false;
    }
    saved.sunGeometry = sunMesh.geometry;
    sunMesh.geometry = new THREE.SphereGeometry(12 * K, 40, 28);
    sunMesh.visible = sunGlow.visible = true;
    camera.clearViewOffset();
    controls.enabled = true;
    realSkyObservation = createRealSkyObservation({
      scene, camera, controls, renderer, nodes, sunGlow, canvas: renderer.domElement,
      onExit: () => { if (realSkyReturn === saved) endRealSkyObservation(); },
      onError: error => { if (realSkyReturn === saved) failRealSkyObservation(error); },
    });
    await realSkyObservation.enter();
    if (realSkyReturn !== saved) return;
    window.__realSky = realSkyObservation.debug;
    if (destination) realSkyObservation.openAt(destination);
    saved.ready = true;
    clearStatus();
    updateRealSkyObservation(0);
  } catch (error) {
    if (realSkyReturn === saved) failRealSkyObservation(error);
  } finally { loading.remove(); }
}

function endRealSkyObservation(restore = true) {
  const saved = realSkyReturn;
  if (!saved) return;
  realSkyReturn = null;
  delete window.__realSky;
  document.getElementById('real-sky-loading')?.remove();
  realSkyObservation?.dispose();
  realSkyObservation = null;
  if (saved.sunGeometry) {
    sunMesh.geometry.dispose();
    sunMesh.geometry = saved.sunGeometry;
  }
  for (const [object, visible] of realSkyHiddenObjects) object.visible = visible;
  realSkyHiddenObjects.clear();
  document.getElementById('ui').inert = saved.uiInert;
  labLayer.hidden = saved.labelsHidden;
  controls.enabled = true;
  controls.enablePan = saved.pan;
  controls.enableDamping = false;
  controls.update(); // Consume any residual orbit gesture before restoring the view.
  controls.minDistance = saved.min;
  controls.maxDistance = saved.max;
  camera.clearViewOffset();
  camera.up.copy(saved.up);
  camera.position.copy(saved.position);
  controls.target.copy(saved.target);
  ({ currentId, currentHl, observationKey } = saved);
  if (restore) {
    focused = saved.focused;
    windState.overviewActive = saved.overviewActive;
    if (focused) {
      const target = focusPoint();
      if (focused.localOffset) camera.position.copy(focused.node.body.localToWorld(
        focused.localTarget.clone().add(focused.localOffset)));
      else camera.position.add(target.clone().sub(focused.prev));
      controls.target.copy(target);
      focused.prev.copy(target);
    }
    changeView(saved.mode, true, false, saved.overviewActive);
    if (saved.velocity && isFlightView() && !flight.anchorId) flight.velocity.copy(saved.velocity);
  }
  setSolo(currentId);
  const v = saved.view;
  if (restore && v?.enabled && v.fullWidth === innerWidth && v.fullHeight === innerHeight) {
    camera.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX, v.offsetY, v.width, v.height);
  }
  controls.update();
  controls.enableDamping = saved.damping;
  controls.enabled = !restore || saved.enabled;
  syncWindUI();
  setNavStates();
  if (restore) {
    if (saved.overviewActive && v?.fullWidth !== innerWidth) fitWindOverview(true);
    if (saved.panelMode) {
      openPanel(saved.panelMode);
      panelReturnFocus = saved.panelReturnFocus;
      panelBody.scrollTop = saved.panelScroll;
    } else if (saved.selectorOpen) setSelectorOpen(true);
    else if (saved.timeOpen) setTimeOpen(true);
    const trigger = saved.focus?.isConnected ? saved.focus :
      [...panelBody.querySelectorAll('[data-hl]')].find(button => button.dataset.hl === saved.highlight);
    (trigger ?? document.getElementById('viewport')).focus({ preventScroll: true });
  }
  if (restore && travel.active && !travelInternal) { travelSpecial = false; syncTravelUI(); travelLayoutDirty = true; }
  invalidateScene();
  if (captureMode) renderStill(simOrbit);
}

function failRealSkyObservation(error) {
  endRealSkyObservation();
  showStatus('오늘의 태양계를 준비하지 못했습니다. 다시 열어 주세요.');
  console.warn('오늘의 태양계 초기화 실패', error);
}

function updateRealSkyObservation(dt) {
  if (!realSkyReturn?.ready) return;
  try {
    realSkyObservation.update(dt);
    if (realSkyReturn?.ready && !contextLost) renderer.render(scene, camera);
  } catch (error) { failRealSkyObservation(error); }
}

function fitCometObservation(preserve = false) {
  if (!cometObservation?.active) return;
  const pose = cometObservation.fit(camera, { preserve });
  focused = null;
  camAnim = null;
  followHold = false;
  controls.minDistance = pose.minDistance;
  controls.maxDistance = 180;
  camera.position.copy(pose.position);
  controls.target.copy(pose.target);
  controls.update();
  invalidateScene();
}
function enterCometObservation() {
  endRealSkyObservation(false);
  if (europaObservation?.active) endEuropaObservation();
  if (cometObservation?.active) return;
  if (enceladusObservation?.active) endEnceladusObservation();
  if (magnetosphereState.active) endMagnetosphere();
  const savedFocus = focused ? { ...focused } : null;
  if (savedFocus) for (const key of ['prev', 'localTarget', 'localOffset', 'saturnEye']) {
    if (savedFocus[key]?.clone) savedFocus[key] = savedFocus[key].clone();
  }
  cometReturn = { currentId, currentHl, observationKey, focused: savedFocus,
    position: camera.position.clone(), target: controls.target.clone(), up: camera.up.clone(),
    view: camera.view ? { ...camera.view } : null, minDistance: controls.minDistance,
    maxDistance: controls.maxDistance, mode: shipView?.mode ?? 4, panelMode,
    focus: document.activeElement, focusHighlight: document.activeElement?.dataset?.hl,
    overviewActive: windState.overviewActive,
    shipVelocity: isFlightView() && !flight.anchorId ? flight.velocity.clone() : null };
  try {
    windState.overviewActive = false;
    changeView(4, true, false, true);
    closePanel();
    cometObservation ??= createCometObservation({
      scene, sunPosition: sunMesh.getWorldPosition(new THREE.Vector3()), reduceMotion,
      onExit: () => endCometObservation(),
      onResize: (preserve, options) => options?.fit === false
        ? invalidateScene() : fitCometObservation(Boolean(preserve)),
    });
    cometObservation.enter();
    document.body.classList.add('comet-view');
    currentId = 'comet';
    currentHl = 'comet-tails';
    observationKey = 'comet:comet-tails';
    const hidden = [sysGroup, cometRoot, sunGlow, nodes.pluto.body, nodes.charon.body];
    for (const object of hidden) {
      cometHiddenObjects.set(object, object.visible);
      object.visible = false;
    }
    focused = null;
    clearStatus();
    syncUI(cometCfg);
    syncWindUI();
    fitCometObservation();
    document.getElementById('comet-exit')?.focus({ preventScroll: true });
    if (captureMode) renderStill(simOrbit);
  } catch (error) {
    failCometObservation(error);
  }
}
function endCometObservation(restore = true) {
  const saved = cometReturn;
  if (!cometObservation?.active && !saved) return;
  cometReturn = null;
  cometObservation?.exit();
  document.body.classList.remove('comet-view');
  for (const [object, visible] of cometHiddenObjects) object.visible = visible;
  cometHiddenObjects.clear();
  focused = null;
  camAnim = null;
  followHold = false;
  camera.clearViewOffset();
  controls.minDistance = .01;
  controls.maxDistance = 300;
  if (restore && saved) {
    ({ currentId, currentHl, observationKey, focused } = saved);
    windState.overviewActive = saved.overviewActive;
    camera.up.copy(saved.up);
    camera.position.copy(saved.position);
    controls.target.copy(saved.target);
    controls.minDistance = saved.minDistance;
    controls.maxDistance = saved.maxDistance;
    if (focused) {
      const target = focusPoint();
      if (focused.localOffset) camera.position.copy(focused.node.body.localToWorld(
        focused.localTarget.clone().add(focused.localOffset)));
      else camera.position.add(target.clone().sub(focused.prev));
      controls.target.copy(target);
      focused.prev.copy(target);
    }
    changeView(saved.mode, true, false, saved.overviewActive);
    if (saved.shipVelocity && isFlightView() && !flight.anchorId) flight.velocity.copy(saved.shipVelocity);
    setSolo(currentId);
    if (saved.view?.enabled && saved.view.fullWidth === innerWidth && saved.view.fullHeight === innerHeight) {
      camera.setViewOffset(innerWidth, innerHeight, saved.view.offsetX, saved.view.offsetY, innerWidth, innerHeight);
    }
    if (saved.overviewActive) fitWindOverview(true);
    controls.update();
    syncUI(currentId ? bodyNode(currentId).cfg : null);
    if (saved.panelMode) openPanel(saved.panelMode);
    const trigger = saved.focus?.isConnected ? saved.focus
      : [...panelBody.querySelectorAll('[data-hl]')].find(button => button.dataset.hl === saved.focusHighlight);
    (trigger ?? document.getElementById('viewport')).focus({ preventScroll: true });
  } else {
    currentHl = null;
    observationKey = null;
    setSolo(currentId);
  }
  invalidateScene();
  syncWindUI();
  setNavStates();
  if (restore && travel.active && !travelInternal) { travelSpecial = false; syncTravelUI(); }
}
function failCometObservation(error) {
  endCometObservation();
  cometObservation?.dispose();
  cometObservation = null;
  showStatus('혜성 관측을 준비하지 못했습니다. 다시 열어 주세요.');
  console.warn('혜성 관측 초기화 실패', error);
}
function updateCometObservation(view, dt = 0) {
  if (!cometObservation?.active) return;
  try {
    cometObservation.update(view, { dt, quality, mobile: innerWidth <= 720 || windPointerQuery.matches,
      width: innerWidth, height: innerHeight, pixelRatio: renderer.getPixelRatio() });
    for (const object of cometHiddenObjects.keys()) object.visible = false;
  } catch (error) { failCometObservation(error); }
}

function fitEnceladusObservation(preserve = false) {
  if (!enceladusObservation?.active) return;
  const pose = enceladusObservation.fit({ camera,
    sunPosition: sunMesh.getWorldPosition(windSunPosition),
    preserveOffset: preserve ? focused?.localOffset : null });
  const cfg = nodes.enceladus.cfg;
  focused = { node: { cfg, body: pose.anchor }, prev: pose.target.clone(), localTarget: pose.localTarget };
  controls.minDistance = pose.minDistance;
  controls.maxDistance = enceladusObservation.mode === 'e-ring' ? 18 : cfg.R * K * 45;
  flyCamTo(pose.position, pose.target, preserve ? 0 : 780);
  invalidateScene();
}

function setEnceladusSurfaceFill(on) {
  const material = nodes.enceladus.body.material;
  const map = on ? material.map : null;
  if (material.emissiveMap !== map) {
    material.emissiveMap = map;
    material.needsUpdate = true;
  }
  material.emissive.setHex(on ? 0xb4cbe0 : 0);
  material.emissiveIntensity = on ? .34 : 0;
}

function restoreEnceladusVisibility() {
  setEnceladusSurfaceFill(false);
  for (const [object, visible] of enceladusHiddenObjects) object.visible = visible;
  enceladusHiddenObjects.clear();
}
function setEnceladusVisibility(mode) {
  restoreEnceladusVisibility();
  const hidden = [sunMesh, sunGlow, nodes.titan.body];
  for (const [id, node] of Object.entries(nodes)) {
    if (id !== 'saturn' && node.orbit) hidden.push(node.orbit);
    if (node.cfg.system === 'pluto-charon') hidden.push(node.body);
  }
  setEnceladusSurfaceFill(mode === 'plume');
  if (mode !== 'e-ring') hidden.push(nodes.saturn.body, nodes.saturn.ring);
  if (mode === 'interior') hidden.push(nodes.enceladus.body);
  for (const object of hidden) {
    if (!object) continue;
    enceladusHiddenObjects.set(object, object.visible);
    object.visible = false;
  }
}

function enterEnceladusObservation(mode) {
  endRealSkyObservation(false);
  if (europaObservation?.active) endEuropaObservation();
  if (cometObservation?.active) endCometObservation();
  if (!enceladusObservation || enceladusObservation.mode === mode) return;
  if (magnetosphereState.active) endMagnetosphere();
  try {
    if (!enceladusObservation.active) {
      const savedFocus = focused ? { ...focused } : null;
      if (savedFocus) for (const key of ['prev', 'localTarget', 'localOffset', 'saturnEye']) {
        if (savedFocus[key]?.clone) savedFocus[key] = savedFocus[key].clone();
      }
      enceladusReturn = {
        currentId, currentHl, observationKey, focused: savedFocus,
        position: camera.position.clone(), target: controls.target.clone(), up: camera.up.clone(),
        view: camera.view ? { ...camera.view } : null, minDistance: controls.minDistance,
        maxDistance: controls.maxDistance, mode: shipView?.mode ?? 4,
        overviewActive: windState.overviewActive, panelMode, focus: document.activeElement,
        focusHighlight: document.activeElement?.dataset?.hl,
        shipVelocity: isFlightView() && !flight.anchorId ? flight.velocity.clone() : null,
      };
      windState.overviewActive = false;
      changeView(4, true, false, true);
      closePanel();
    }
    enceladusObservation.setMode(mode);
    document.body.classList.add('enceladus-view');
    currentId = 'enceladus';
    currentHl = Object.keys(ENCELADUS_PRESETS).find(key => ENCELADUS_PRESETS[key] === mode);
    observationKey = `enceladus:${currentHl}`;
    clearStatus();
    setSolo(currentId);
    setEnceladusVisibility(mode);
    syncUI(nodes.enceladus.cfg);
    applyQualityToBody(nodes.enceladus.cfg);
    fitEnceladusObservation();
    enceladusObservation.focus();
    syncWindUI();
    switchCue();
    if (captureMode) renderStill(simOrbit);
  } catch (error) {
    failEnceladusObservation(error);
  }
}

function endEnceladusObservation(restore = true) {
  const saved = enceladusReturn;
  if (!enceladusObservation?.active && !saved) return;
  enceladusReturn = null;
  enceladusObservation.setMode('off');
  restoreEnceladusVisibility();
  document.body.classList.remove('enceladus-view');
  focused = null;
  camAnim = null;
  followHold = false;
  camera.clearViewOffset();
  controls.minDistance = .01;
  controls.maxDistance = 300;
  if (restore && saved) {
    ({ currentId, currentHl, observationKey, focused } = saved);
    windState.overviewActive = saved.overviewActive;
    camera.up.copy(saved.up);
    camera.position.copy(saved.position);
    controls.target.copy(saved.target);
    controls.minDistance = saved.minDistance;
    controls.maxDistance = saved.maxDistance;
    if (focused) {
      const target = focusPoint();
      if (focused.localOffset) camera.position.copy(focused.node.body.localToWorld(
        focused.localTarget.clone().add(focused.localOffset)));
      else camera.position.add(target.clone().sub(focused.prev));
      controls.target.copy(target);
      focused.prev.copy(target);
    }
    changeView(saved.mode, true, false, saved.overviewActive);
    if (saved.shipVelocity && isFlightView() && !flight.anchorId) flight.velocity.copy(saved.shipVelocity);
    setSolo(currentId);
    if (saved.view?.enabled && saved.view.fullWidth === innerWidth && saved.view.fullHeight === innerHeight) camera.setViewOffset(innerWidth, innerHeight,
      saved.view.offsetX, saved.view.offsetY, innerWidth, innerHeight);
    if (saved.overviewActive) fitWindOverview(true);
    controls.update();
    syncUI(currentId ? bodyNode(currentId).cfg : null);
    if (saved.panelMode) openPanel(saved.panelMode);
    const trigger = saved.focus?.isConnected ? saved.focus
      : [...panelBody.querySelectorAll('[data-hl]')].find(button => button.dataset.hl === saved.focusHighlight);
    (trigger ?? document.getElementById('viewport')).focus({ preventScroll: true });
  } else {
    currentHl = null;
    observationKey = null;
    setSolo(currentId);
  }
  syncWindUI();
  setNavStates();
  invalidateScene();
  if (restore && travel.active && !travelInternal) { travelSpecial = false; syncTravelUI(); }
}

function failEnceladusObservation(error) {
  endEnceladusObservation();
  enceladusObservation.reset();
  showStatus('엔셀라두스 관측을 준비하지 못했습니다. 다시 열어 주세요.');
  console.warn('엔셀라두스 관측 초기화 실패', error);
}

function updateEnceladusObservation(view, dt = 0) {
  if (!enceladusObservation?.active) return;
  try {
    enceladusObservation.update(view, { dt, orbitRate: playing && orbitPlaying ? timeScale : 0,
      moonAngularSpeed: orbitAngularSpeed(nodes.enceladus.cfg), orbitTime: simOrbit,
      sunPosition: sunMesh.getWorldPosition(windSunPosition),
      width: innerWidth, height: innerHeight, pixelRatio: renderer.getPixelRatio(),
      mobile: windPointerQuery.matches || innerWidth <= 720 });
  } catch (error) {
    failEnceladusObservation(error);
  }
}

function setEuropaFill() {
  for (const [id, intensity] of [['europa', .52], ['jupiter', .32]]) {
    const material = nodes[id].body.material;
    if (!europaFillMaterials.has(material)) europaFillMaterials.set(material, {
      emissive: material.emissive.clone(), emissiveMap: material.emissiveMap,
      emissiveIntensity: material.emissiveIntensity,
    });
    const map = material.map;
    if (material.emissiveMap !== map) {
      material.emissiveMap = map;
      material.needsUpdate = true;
    }
    material.emissive.setHex(map ? (id === 'europa' ? 0xe8eef5 : 0xf1e8da) : 0);
    material.emissiveIntensity = map ? intensity : 0;
  }
}
function syncEuropaBackdrop() {
  const session = europaBackdrop;
  if (!session) return;
  const material = nodes.jupiter.body.material;
  const allowDetail = innerWidth > 720 && !windPointerQuery.matches &&
    quality !== 'standard' && renderer.capabilities.maxTextureSize >= 4096;
  session.wantsDetail = allowDetail;
  if (!allowDetail) {
    if (material.map !== session.original) {
      material.map = session.original;
      material.needsUpdate = true;
      setEuropaFill(); invalidateScene();
    }
    return;
  }
  if (session.detail) {
    if (material.map !== session.detail) {
      material.map = session.detail; material.needsUpdate = true;
      setEuropaFill(); invalidateScene();
    }
    return;
  }
  if (session.pending || session.failed) return;
  session.pending = true;
  // The desktop backdrop uses the app's existing shared Jupiter high map.
  get('jupiter', 'high').then(map => {
    if (europaBackdrop !== session) return;
    session.detail = map;
    if (session.wantsDetail) {
      material.map = map; material.needsUpdate = true;
      setEuropaFill(); invalidateScene();
    }
  }).catch(() => { session.failed = true; }).finally(() => { session.pending = false; });
}
function restoreEuropaVisuals() {
  if (europaBackdrop) {
    const material = nodes.jupiter.body.material;
    if (material.map !== europaBackdrop.original) {
      material.map = europaBackdrop.original; material.needsUpdate = true;
    }
    europaBackdrop = null;
  }
  for (const [object, visible] of europaHiddenObjects) object.visible = visible;
  europaHiddenObjects.clear();
  for (const [material, saved] of europaFillMaterials) {
    material.emissive.copy(saved.emissive);
    material.emissiveMap = saved.emissiveMap;
    material.emissiveIntensity = saved.emissiveIntensity;
    material.needsUpdate = true;
  }
  europaFillMaterials.clear();
}
function enterEuropaObservation(preset = 'europa-fissures') {
  endRealSkyObservation(false);
  if (!europaObservation || europaObservation.active) return;
  if (cometObservation?.active) endCometObservation();
  if (enceladusObservation?.active) endEnceladusObservation();
  if (magnetosphereState.active) endMagnetosphere();
  const savedFocus = focused ? { ...focused } : null;
  if (savedFocus) for (const key of ['prev','localTarget','localOffset','saturnEye']) {
    if (savedFocus[key]?.clone) savedFocus[key] = savedFocus[key].clone();
  }
  europaReturn = {
    currentId, currentHl, observationKey, focused: savedFocus, panelMode,
    position: camera.position.clone(), target: controls.target.clone(), up: camera.up.clone(),
    view: camera.view ? { ...camera.view } : null,
    minDistance: controls.minDistance, maxDistance: controls.maxDistance,
    damping: controls.enableDamping, pan: controls.enablePan,
    mode: shipView?.mode ?? 4, overviewActive: windState.overviewActive,
    selectorHidden: selector.classList.contains('hidden'),
    focus: document.activeElement, focusHighlight: document.activeElement?.dataset?.hl,
    shipVelocity: isFlightView() && !flight.anchorId ? flight.velocity.clone() : null,
  };
  try {
    windState.overviewActive = false;
    changeView(4, true, false, true);
    closePanel();
    selector.classList.add('hidden');
    currentId = 'europa'; currentHl = preset; observationKey = 'europa:' + preset;
    camAnim = null; followHold = false;
    focused = { node: nodes.europa, prev: nodes.europa.body.getWorldPosition(new THREE.Vector3()) };
    // Keep the real Jupiter and Europa scene objects. Remove only clutter in
    // this view and retain their real transforms and illumination.
    setSolo(currentId);
    for (const object of [sunMesh, sunGlow, ...minorMoons.filter(m => m.cfg.id !== 'europa').map(m => m.mo)]) {
      europaHiddenObjects.set(object, object.visible); object.visible = false;
    }
    europaBackdrop = { original: nodes.jupiter.body.material.map, pending: false, detail: null, failed: false };
    setEuropaFill();
    syncEuropaBackdrop();
    controls.enableDamping = false; controls.enablePan = false; controls.update();
    controls.minDistance = .004; controls.maxDistance = .16;
    document.body.classList.add('europa-view');
    europaObservation.setSurfaceStatus(europaSurface.getState());
    europaObservation.enter(preset);
    clearStatus();
    syncUI(nodes.europa.cfg); applyQualityToBody(nodes.europa.cfg);
    syncWindUI(); invalidateScene(); switchCue();
    if (captureMode) renderStill(simOrbit);
  } catch (error) { failEuropaObservation(error); }
}
function endEuropaObservation(restore = true) {
  const saved = europaReturn;
  if (!europaObservation?.active && !saved) return null;
  europaReturn = null;
  europaObservation?.exit(); restoreEuropaVisuals();
  document.body.classList.remove('europa-view');
  focused = null; camAnim = null; followHold = false;
  camera.clearViewOffset();
  camera.up.copy(saved?.up ?? new THREE.Vector3(0,1,0));
  controls.enableDamping = saved?.damping ?? true;
  controls.enablePan = saved?.pan ?? true;
  controls.minDistance = .01; controls.maxDistance = 300;
  if (restore && saved) {
    ({ currentId, currentHl, observationKey, focused } = saved);
    selector.classList.toggle('hidden', saved.selectorHidden);
    windState.overviewActive = saved.overviewActive;
    camera.position.copy(saved.position); controls.target.copy(saved.target);
    controls.minDistance = saved.minDistance; controls.maxDistance = saved.maxDistance;
    if (focused) {
      const target = focusPoint();
      if (focused.localOffset) camera.position.copy(focused.node.body.localToWorld(
        focused.localTarget.clone().add(focused.localOffset)));
      else camera.position.add(target.clone().sub(focused.prev));
      controls.target.copy(target); focused.prev.copy(target);
    }
    changeView(saved.mode, true, false, saved.overviewActive);
    if (saved.shipVelocity && isFlightView() && !flight.anchorId) flight.velocity.copy(saved.shipVelocity);
    setSolo(currentId);
    if (saved.view?.enabled && saved.view.fullWidth === innerWidth && saved.view.fullHeight === innerHeight) {
      camera.setViewOffset(innerWidth, innerHeight, saved.view.offsetX, saved.view.offsetY, innerWidth, innerHeight);
    }
    if (saved.overviewActive) fitWindOverview(true);
    else if (saved.view?.enabled && (saved.view.fullWidth !== innerWidth || saved.view.fullHeight !== innerHeight)) refitObservationViews();
    controls.update();
    syncUI(currentId ? bodyNode(currentId).cfg : null);
    if (saved.panelMode) openPanel(saved.panelMode);
    const trigger = saved.focus?.isConnected ? saved.focus :
      [...panelBody.querySelectorAll('[data-hl]')].find(b => b.dataset.hl === saved.focusHighlight);
    (trigger ?? document.getElementById('viewport')).focus({ preventScroll: true });
  } else {
    currentHl = null; observationKey = null; setSolo(currentId);
  }
  syncWindUI(); setNavStates(); invalidateScene();
  if (captureMode) window.__render?.();
  if (restore && travel.active && !travelInternal) { travelSpecial = false; syncTravelUI(); }
  return saved;
}
function failEuropaObservation(error) {
  endEuropaObservation();
  showStatus('유로파 관측을 준비하지 못했습니다. 다시 열어 주세요.');
  console.warn('유로파 관측 초기화 또는 갱신 실패', error);
}
function updateEuropaObservation(view, dt = 0) {
  if (!europaObservation?.active) return;
  try {
    for (const object of europaHiddenObjects.keys()) object.visible = false;
    europaObservation.update(view, { dt, quality, mobile: innerWidth <= 720 || windPointerQuery.matches,
      pixelRatio: renderer.getPixelRatio(), reduced: windMotionQuery.matches });
  } catch (error) { failEuropaObservation(error); }
}

function getWindBlockedRects() {
  const ids = ['.topbar', '#selector', '#native-rail', '#time-toolbar', '#wind-controls', '#panel', '.caption'];
  const signature = [innerWidth, innerHeight, currentId, shipView?.mode, windState.enabled,
    windState.overviewActive, magnetosphereState.active, panelMode, habitable.active, habitable.enabled,
    document.getElementById('flight-tools-toggle')?.getAttribute('aria-expanded'),
    document.getElementById('ship-view-toggle')?.getAttribute('aria-expanded'),
    document.getElementById('wind-explanation-toggle')?.getAttribute('aria-expanded'),
    document.getElementById('selector')?.className].join('|');
  if (signature === windLayoutSignature) return [...windBlockedRects, ...(habitable.active ? habitableUI?.getRects() ?? [] : [])];
  windLayoutSignature = signature;
  windBlockedRects = ids.flatMap(selector => {
    const element = document.querySelector(selector);
    if (!element || element.hidden || getComputedStyle(element).display === 'none') return [];
    const rect = element.getBoundingClientRect();
    return rect.width && rect.height && rect.right > 0 && rect.left < innerWidth && rect.bottom > 0 && rect.top < innerHeight
      ? [{ left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }] : [];
  });
  return [...windBlockedRects, ...(habitable.active ? habitableUI?.getRects() ?? [] : [])];
}

function updateMagnetosphereAnchor() {
  if (!magnetosphereState.active || !nodes.earth) return;
  nodes.earth.body.getWorldPosition(earthWorldPosition);
  nodes.earth.body.getWorldScale(earthWorldScale);
  sunMesh.getWorldPosition(windSunPosition);
  const radius = nodes.earth.cfg.R * K * Math.max(earthWorldScale.x, earthWorldScale.y, earthWorldScale.z);
  if (!updateMagnetosphereFrame(magnetosphereFrame, earthWorldPosition, windSunPosition, radius)) return;
  magnetosphereAnchor.position.copy(earthWorldPosition)
    .addScaledVector(magnetosphereFrame.xAxis, MAGNETOSPHERE_CONFIG.centerX * radius);
  magnetosphereAnchor.quaternion.copy(magnetosphereFrame.quaternion);
  magnetosphereAnchor.updateMatrixWorld();
}

function fitMagnetosphere(preserve = false) {
  updateMagnetosphereAnchor();
  syncWindUI();
  windUI?.relayout();
  magnetosphereSafeRect = windOverviewRect();
  applyNeptuneViewOffset(camera, magnetosphereSafeRect, innerWidth, innerHeight);
  const rect = magnetosphereSafeRect;
  const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const radius = magnetosphereFrame.radius;
  const direction = preserve ? camera.position.clone().sub(magnetosphereAnchor.position).normalize()
    : new THREE.Vector3(0, .25, 1).normalize().applyQuaternion(magnetosphereFrame.quaternion);
  const pose = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(direction, new THREE.Vector3(), camera.up));
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(pose);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(pose);
  const extent = axis => radius * (11 * Math.abs(axis.dot(magnetosphereFrame.xAxis)) +
    3.6 * Math.abs(axis.dot(magnetosphereFrame.yAxis)) + 3.6 * Math.abs(axis.dot(magnetosphereFrame.zAxis)));
  const horizontalTangent = tangent * camera.aspect * Math.max(1, rect.right - rect.left) / innerWidth;
  const verticalTangent = tangent * Math.max(1, rect.bottom - rect.top) / innerHeight;
  const distance = extent(direction) + Math.max(extent(right) / horizontalTangent,
    extent(up) / verticalTangent) * 1.08;
  controls.minDistance = radius * 1.2;
  controls.maxDistance = Math.max(300, distance * 3);
  const center = magnetosphereAnchor.position.clone();
  const offset = preserve ? camera.position.clone().sub(center)
    : direction.multiplyScalar(distance);
  if (preserve && offset.length() < distance) offset.setLength(distance);
  camAnim = null;
  followHold = false;
  camera.position.copy(center).add(offset);
  controls.target.copy(center);
  controls.update();
  focused.localOffset = magnetosphereAnchor.worldToLocal(camera.position.clone());
  focused.prev.copy(center);
  invalidateScene();
}

function enterMagnetosphere() {
  endRealSkyObservation(false);
  if (europaObservation?.active) endEuropaObservation();
  if (cometObservation?.active) endCometObservation();
  if (magnetosphereState.active) return;
  if (enceladusObservation?.active) endEnceladusObservation();
  const savedFocus = focused ? { ...focused } : null;
  if (savedFocus) for (const key of ['prev', 'localTarget', 'localOffset', 'saturnEye']) {
    if (savedFocus[key]?.clone) savedFocus[key] = savedFocus[key].clone();
  }
  magnetosphereReturn = { currentId, currentHl, observationKey, focused: savedFocus,
    position: camera.position.clone(), target: controls.target.clone(), up: camera.up.clone(),
    view: camera.view ? { ...camera.view } : null, minDistance: controls.minDistance,
    maxDistance: controls.maxDistance, mode: shipView?.mode ?? 4,
    overviewActive: windState.overviewActive, panelMode,
    focusId: document.activeElement?.id || 'wind-toggle' };
  windState.overviewActive = false;
  changeView(4, true, false);
  magnetosphereState.active = true;
  magnetosphereState.error = null;
  clearStatus();
  currentId = 'earth';
  currentHl = 'magnetosphere';
  observationKey = 'earth:magnetosphere';
  updateMagnetosphereAnchor();
  focused = { node: magnetosphereNode, prev: magnetosphereAnchor.position.clone(),
    localTarget: new THREE.Vector3(), magnetosphere: true };
  closePanel();
  syncUI(nodes.earth.cfg);
  setSolo('earth');
  scene.traverse(object => {
    if (!(object.isMesh || object.isLine || object.isSprite) ||
        object === nodes.earth.body || object === nodes.earth.clouds || object === atmoMesh) return;
    for (let parent = object; parent; parent = parent.parent) {
      if (parent.name === 'earth-magnetosphere') return;
    }
    magnetosphereHiddenObjects.set(object, object.visible);
    object.visible = false;
  });
  fitMagnetosphere();
  windChanged();
  switchCue();
}

function endMagnetosphere(restore = true) {
  if (!magnetosphereState.active) return;
  const saved = magnetosphereReturn;
  magnetosphereState.active = false;
  for (const [object, visible] of magnetosphereHiddenObjects) object.visible = visible;
  magnetosphereHiddenObjects.clear();
  magnetosphereReturn = null;
  magnetosphereSafeRect = null;
  focused = null;
  camera.clearViewOffset();
  windUI?.setMagnetosphereLabels({ sun: null, tail: null });
  if (restore && saved) {
    currentId = saved.currentId;
    currentHl = saved.currentHl;
    observationKey = saved.observationKey;
    focused = saved.focused;
    windState.overviewActive = saved.overviewActive;
    camera.up.copy(saved.up);
    camera.position.copy(saved.position);
    controls.target.copy(saved.target);
    controls.minDistance = saved.minDistance;
    controls.maxDistance = saved.maxDistance;
    if (focused) {
      const target = focusPoint();
      if (focused.localOffset) camera.position.copy(focused.node.body.localToWorld(
        focused.localTarget.clone().add(focused.localOffset)));
      else camera.position.add(target.clone().sub(focused.prev));
      controls.target.copy(target);
      focused.prev.copy(target);
    }
    camAnim = null;
    followHold = false;
    changeView(saved.mode, true, false, saved.overviewActive);
    setSolo(currentId);
    if (saved.view?.enabled) camera.setViewOffset(innerWidth, innerHeight,
      saved.view.offsetX, saved.view.offsetY, innerWidth, innerHeight);
    if (saved.overviewActive) fitWindOverview(true);
    controls.update();
    syncUI(currentId ? bodyNode(currentId).cfg : null);
    if (saved.panelMode) openPanel(saved.panelMode);
    document.getElementById(saved.focusId)?.focus({ preventScroll: true });
  }
  if (!restore || !saved) setSolo(currentId);
  invalidateScene();
  syncWindUI();
  setNavStates();
  if (restore && travel.active && !travelInternal) { travelSpecial = false; syncTravelUI(); }
}

function updateMagnetosphereVisuals(view) {
  try {
    if (magnetosphereState.active && !magnetosphereVisuals) {
      magnetosphereVisuals = createEarthMagnetosphereVisuals({ scene });
    }
    if (magnetosphereVisuals) magnetosphereVisuals.update(view, { ...magnetosphereState,
      mobile: windPointerQuery.matches || innerWidth <= 720, quality,
      width: renderer.domElement.clientWidth, height: renderer.domElement.clientHeight,
      pixelRatio: renderer.getPixelRatio(), earthPosition: earthWorldPosition,
      sunPosition: windSunPosition, earthRadius: magnetosphereFrame.radius });
    if (magnetosphereState.active) for (const object of magnetosphereHiddenObjects.keys()) object.visible = false;
    if (magnetosphereState.active && magnetosphereFrame.valid) {
      const label = x => {
        magnetosphereLabelPosition.copy(earthWorldPosition).addScaledVector(magnetosphereFrame.xAxis, x * magnetosphereFrame.radius).project(view);
        return magnetosphereLabelPosition.z >= -1 && magnetosphereLabelPosition.z <= 1
          ? { x: (magnetosphereLabelPosition.x + 1) * innerWidth / 2,
            y: (1 - magnetosphereLabelPosition.y) * innerHeight / 2 } : null;
      };
      const earth = label(0);
      if (earth) earth.y += 26;
      windUI?.setMagnetosphereLabels({ sun: label(-5), tail: label(15), earth, rect: magnetosphereSafeRect });
    }
  } catch (error) {
    magnetosphereVisuals?.dispose();
    magnetosphereVisuals = null;
    endMagnetosphere();
    magnetosphereState.error = '지구 자기권 표시를 준비하지 못했습니다. 다시 열어 주세요.';
    showStatus(magnetosphereState.error);
    syncWindUI();
    console.warn(magnetosphereState.error, error);
  }
}


/* ================= 天体构建 ================= */
const sysGroup = new THREE.Group();
scene.add(sysGroup);
const nodes = {};
let saturnDetail = null;
let saturnSafeRect = null;
let atmoMesh = null;
const orbitLines = [];
const hitMeshes = [];
const labelEls = [];
const labLayer = document.createElement('div');
labLayer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4;';
document.body.appendChild(labLayer);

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
  if (cfg.system === 'pluto-charon' || cfg.type === 'comet') continue;
  if (cfg.id === 'sun') { nodes.sun = { cfg, body: sunMesh, holder: null, orbit: null }; continue; }
  const orbit = new THREE.Group();
  sysGroup.add(orbit);
  const holder = new THREE.Group();
  orbit.add(holder);

  const mat = new THREE.MeshStandardMaterial({ roughness: cfg.type === 'gas' ? 0.75 : 0.92, metalness: 0 });
  track(() => getSharedIntroTexture(cfg.texStd, 'standard').then((t) => {
    mat.map = t;
    if (cfg.bump) { mat.bumpMap = t; mat.bumpScale = cfg.bump; }
    mat.needsUpdate = true;
  }), cfg.cn);

  let body;
  if (cfg.type === 'earth') {
    track(() => getSharedIntroTexture(cfg.night).then((t) => { earthNight(mat, t, uSunDir); mat.needsUpdate = true; }), '지구 밤 불빛');
    body = new THREE.Mesh(new THREE.SphereGeometry(cfg.R * K, 96, 64), mat);
    track(() => getSharedIntroTexture(cfg.clouds, 'standard', { srgb: false }).then((t) => {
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
    track(() => getSharedIntroTexture('saturn_ring', 'standard', { ext: 'webp' }).then((t) => {
      const ring = makeSaturnRing(cfg.R * K, t);
      tiltG.add(ring);
      nodes.saturn.ring = ring;
      try {
        saturnDetail = createSaturnRingDetail({ radius: cfg.R * K, frame: tiltG,
          ring, texture: t, mobile: isMobile, reduceMotion });
      } catch (error) {
        console.warn('토성 고리의 근접 표시를 준비하지 못했습니다.', error);
      }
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

const asteroidBeltFlight = createAsteroidBeltFlight({ parent: sysGroup, invalidate: invalidateScene });

const cometSystem = createCometSystem();
const cometCfg = BODIES.find(cfg => cfg.id === 'comet');
const cometRoot = new THREE.Group();
cometRoot.name = 'comet-world-root';
scene.add(cometRoot);
const cometNucleus = createCometNucleus({ radius: COMET_CONFIG.radius });
cometNucleus.mesh.name = 'comet-nucleus';
cometNucleus.mesh.userData.bodyId = 'comet';
cometRoot.add(cometNucleus.mesh);
nodes.comet = { cfg: cometCfg, body: cometNucleus.mesh, holder: cometRoot, orbit: null };
const cometOrbitPoints = [];
for (let i = 0; i <= 512; i++) cometOrbitPoints.push(cometSystem.orbitPoint(i / 512, new THREE.Vector3()));
const cometOrbitLine = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(cometOrbitPoints),
  new THREE.LineBasicMaterial({ color: 0x6e7886, transparent: true, opacity: .35 }));
cometOrbitLine.name = 'comet-orbit';
sysGroup.add(cometOrbitLine);
orbitLines.push(cometOrbitLine);
let cometVisuals = null;
let cometVisualError = false;
function updateCometVisuals(view) {
  const active = isInView(nodes.comet.body) && !cometObservation?.active
    && !magnetosphereState.active && !enceladusObservation?.active && !europaObservation?.active;
  try {
    if (!cometVisuals && active && cometSystem.state.activity > .001 && !cometVisualError) {
      cometVisuals = createCometVisuals({ parent: scene, radius: COMET_CONFIG.radius, system: cometSystem });
    }
    cometVisuals?.update(view, { active, sample: cometSystem.state, time: simOrbit,
      quality, mobile: innerWidth <= 720 || windPointerQuery.matches, reduceMotion: windMotionQuery.matches,
      paused: !playing || !orbitPlaying || !timeScale, width: innerWidth, height: innerHeight,
      pixelRatio: renderer.getPixelRatio() });
  } catch (error) {
    cometVisuals?.dispose();
    cometVisuals = null;
    cometVisualError = true;
    console.warn('혜성 꼬리 표시를 준비하지 못했습니다.', error);
  }
}

/* 小卫星（非目录项） */
const minorMoons = [];
for (const mc of MOONS_MINOR) {
  const host = nodes[mc.of];
  const drv = new THREE.Group();
  (mc.orbitFrame === 'saturn-ring' ? host.tiltG : host.holder).add(drv);
  const mat = mc.tex
    ? new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 })
    : new THREE.MeshStandardMaterial({ color: 0xb5763a, roughness: 0.55, metalness: 0 });
  const mappedIce = ['enceladus', 'europa'].includes(mc.id);
  if (mappedIce) mat.color.setHex(0xdce7ed);
  else if (mc.tex) track(() => baseTexture(mc.tex).then((t) => { mat.map = t; mat.needsUpdate = true; }), mc.cn);
  const phobosModel = mc.id === 'phobos' ? createPhobosModel(mc.R * K, { onChange: invalidateScene }) : null;
  const deimosModel = mc.id === 'deimos' ? createDeimosModel(mc.R * K, { onChange: invalidateScene }) : null;
  const mo = phobosModel?.mesh ?? deimosModel?.mesh ?? new THREE.Mesh(new THREE.SphereGeometry(mc.R * K,
    mappedIce ? 64 : 32, mappedIce ? 48 : 24), mat);
  if (phobosModel || deimosModel) mat.dispose();
  mo.position.x = mc.D * K;
  drv.add(mo);
  mo.userData.bodyId = mc.id;
  const cfg = minorMoonConfig(mc);
  nodes[mc.id] = { cfg, body: mo, holder: drv, orbit: null, ...(phobosModel ? { phobosModel } : {}), ...(deimosModel ? { deimosModel } : {}) };
  minorMoons.push({ drv, mo, cfg, initialPhase: mc.orbitPhase ?? (mc.tidallyLocked ? phaseFor(mc.id) : 0) });
}

europaSurface = createEuropaSurface({
  material: nodes.europa.body.material,
  load: tier => tier === 'standard' ? baseTexture('europa') : get('europa', tier), release: releaseEuropaDetail,
  onChange(state) {
    invalidateScene();
    if (europaObservation?.active) setEuropaFill();
    europaObservation?.setSurfaceStatus(state);
    syncEuropaMapStatus(state);
    if (captureMode && booted) window.__render?.();
  },
});
function syncEuropaMapStatus(state = europaSurface.getState()) {
  if (currentId !== 'europa') return;
  const retry = document.getElementById('europa-texture-retry');
  if (retry) retry.hidden = !state.error;
  if (state.error) showStatus(state.error === 'detail'
    ? '유로파 세부 지도를 불러오지 못했습니다. 표준 지도를 사용합니다.'
    : '유로파 지도를 불러오지 못했습니다. 다시 시도해 주세요.');
  else if (!state.pending && state.ready) clearStatus();
}
function requestEuropaQuality(retry = false) {
  if (!europaSurface) return;
  const selected = currentId === 'europa' && !windState.overviewActive;
  if (europaObservation?.active) syncEuropaBackdrop();
  const caps = { mobile: isHandheld(), maxTextureSize: maxSurfacePixels() };
  return europaSurface.request(selected ? selectedQuality() : 'standard', caps, { retry });
}

let iceRequest = 0;
const enceladusTexture = { standard: null, detail: null, pending: false, error: null };
function applyEnceladusMap(map) {
  const material = nodes.enceladus.body.material;
  if (material.map === map) return;
  material.map = map;
  material.color.setHex(0xffffff);
  if (enceladusObservation?.mode === 'plume') setEnceladusSurfaceFill(true);
  material.needsUpdate = true;
  invalidateScene();
}
function syncEnceladusMapStatus() {
  const button = document.getElementById('enceladus-texture-retry');
  if (button) button.hidden = !enceladusTexture.error;
}
async function loadEnceladusMaps({ retry = false } = {}) {
  if (retry) enceladusTexture.error = null;
  if (enceladusTexture.error) return;
  const token = ++iceRequest;
  enceladusTexture.pending = true;
  syncEnceladusMapStatus();
  try {
    enceladusTexture.standard ??= await baseTexture('enceladus');
    if (token !== iceRequest) return;
    applyEnceladusMap(enceladusTexture.standard);
    if (currentId === 'enceladus' && selectedQuality() !== 'standard') {
      surfaceKeep.add(urlFor('enceladus','high'));
      const detail = await get('enceladus', 'high');
      if (token !== iceRequest || currentId !== 'enceladus') return;
      enceladusTexture.detail = detail;
      applyEnceladusMap(detail);
    }
  } catch {
    if (token === iceRequest) enceladusTexture.error = enceladusTexture.standard ? 'detail' : 'standard';
  } finally {
    if (token === iceRequest) {
      enceladusTexture.pending = false;
      syncEnceladusMapStatus();
    }
  }
}

const neptuneRings = createNeptuneRings({ radius: nodes.neptune.cfg.R * K,
  holder: nodes.neptune.holder, body: nodes.neptune.body, tilt: TILTS.neptune });
const neptuneRingNode = { cfg: nodes.neptune.cfg, body: neptuneRings.frame };
const jupiterSystemFlight = createJupiterSystemFlight({
  jupiter: nodes.jupiter,
  moons: minorMoons.filter(moon => moon.cfg.of === 'jupiter')
    .map(moon => ({ id: moon.cfg.id, mesh: moon.mo, radius: moon.cfg.R * K, mapYaw: moon.cfg.mapYaw ?? 0 })),
  radius: nodes.jupiter.cfg.R * K,
  invalidate: invalidateScene,
  features: { shadows: true, bandFlow: true, ring: true },
});
const jovianToggles = { circle: false, marks: false, guides: false, ringEmphasis: false };
const JOVIAN_TOGGLE = {
  circle: ['원과 견주기', on => jupiterSystemFlight.setCompareCircle(on)],
  marks: ['목성 쪽 표시', on => jupiterSystemFlight.setFacingMarks(on)],
  guides: ['그림자 길잡이', on => jupiterSystemFlight.setShadowGuides(on)],
  ringEmphasis: ['고리 강조', on => jupiterSystemFlight.setRingEmphasis(on)],
};
const marsAxis = createAxisFrame({ holder: nodes.mars.holder, body: nodes.mars.body,
  tiltDeg: TILTS.mars, name: 'mars-axis' });
nodes.mars.equator = marsAxis.frame;
for (const moon of minorMoons) {
  if (moon.cfg.orbitFrame === 'mars-equator') marsAxis.frame.add(moon.drv);
}
const marsFrost = createMarsFrost({ radius: nodes.mars.cfg.R * K, frame: marsAxis.frame });
let marsSceneLs = 90;
let neptuneEmphasis = false;
let neptuneSafeRect = null;

const plutoSystem = createPlutoSystem();
const plutoOptions = { haze: true, barycenter: false };
const pairAnchor = new THREE.Object3D();
scene.add(pairAnchor);
const pairNode = { cfg: PLUTO_BODIES[0], body: pairAnchor };
for (const cfg of PLUTO_BODIES) {
  const body = new THREE.Mesh(new THREE.SphereGeometry(cfg.R * K, 64, 48),
    new THREE.MeshStandardMaterial({ color: cfg.id === 'pluto' ? 0xd5c5af : 0xb6aea7, roughness: .95 }));
  body.userData.bodyId = cfg.id;
  scene.add(body);
  nodes[cfg.id] = { cfg, body, orbit: null, holder: body };
}
const plutoVisuals = createPlutoVisuals({ plutoMesh: nodes.pluto.body, charonMesh: nodes.charon.body, system: plutoSystem });
scene.add(plutoVisuals.root);
const plutoUI = createPlutoUI({
  onObserve(preset) {
    const id = preset === 'charon' ? 'charon' : preset === 'pair' && ['pluto', 'charon'].includes(currentId) ? currentId : 'pluto';
    const key = `${id}:${preset === 'charon' ? 'default' : preset}`;
    const changed = observationKey !== key || isFlightView();
    audioAction(() => {
      select(id, preset === 'charon' ? 'default' : preset);
      if (isMobile) closePanel();
    }, { preferredCue: preset === 'pair' ? 'pair' : 'observation', changed });
  },
  onChange(patch) {
    Object.assign(plutoOptions, patch);
    plutoUI.update(plutoOptions);
    invalidateScene();
    switchCue();
    if (captureMode) window.__render();
  },
});
const flightBodies = createFlightBodies(nodes, plutoSystem, cometSystem);
const plutoLoads = new Map();
const plutoRetryAt = new Map();
function loadPlutoTexture(cfg, requestedQuality = 'standard', retry = false) {
  const tier = requestedQuality === 'standard' ? 'standard' : 'high';
  const key = cfg.id + '-' + tier;
  const generation = surfaceRequest;
  if (tier === 'high') surfaceKeep.add(urlFor(cfg.id, tier));
  if (!retry && performance.now() < (plutoRetryAt.get(key) ?? 0)) return;
  const cached = plutoLoads.get(key);
  if (cached === 'pending') return;
  const apply = texture => {
    if (currentId !== cfg.id && nodes[cfg.id].body.material.map) return;
    if (tier === 'high' && (currentId !== cfg.id || generation !== surfaceRequest)) return;
    if (tier === 'standard' && currentId === cfg.id && nodes[cfg.id].body.material.userData.plutoHigh) return;
    const material = nodes[cfg.id].body.material;
    if (material.map === texture) return;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    material.map = texture;
    material.color.set(0xffffff);
    material.userData.plutoHigh = tier === 'high';
    material.needsUpdate = true;
    invalidateScene();
    if (currentId === cfg.id) clearStatus();
    if (captureMode) window.__render();
  };
  if (cached?.isTexture) { apply(cached); return; }
  plutoLoads.set(key, 'pending');
  get(cfg.id, tier).then(texture => {
    if (tier === 'high' && generation !== surfaceRequest) return;
    plutoLoads.set(key, texture);
    apply(texture);
  }).catch(() => {
    if (tier === 'high' && generation !== surfaceRequest) return;
    plutoLoads.delete(key);
    plutoRetryAt.set(key, performance.now() + 5000);
    if (currentId === cfg.id) showStatus('표면 그림을 불러오지 못했습니다. 천체를 다시 선택하면 재시도합니다.');
  });
}
function updatePlutoVisuals(view) {
  plutoVisuals.update(view, innerHeight, { ...plutoOptions, orbits: showOrbits && (!currentId || isFlightView() || windState.overviewActive), visible: isInView(nodes.pluto.body) || isInView(nodes.charon.body) });
  for (const cfg of PLUTO_BODIES) {
    if (!isInView(nodes[cfg.id].body)) continue;
    const distance = view.position.distanceTo(plutoSystem.state[cfg.id].center);
    const diameter = innerHeight * cfg.R * K / (Math.max(distance, .001) * Math.tan(THREE.MathUtils.degToRad(view.fov / 2)));
    if (diameter > 8) loadPlutoTexture(cfg);
  }
}

/* ================= 纹理质量 ================= */
let requestedQuality = display.value.quality;
let quality = resolveQuality(requestedQuality, isHandheld(), renderer.capabilities.maxTextureSize);
let maxSurfaceSize = Infinity;
let surfaceKeep = new Set();
let surfaceOwner = null;
let surfaceRestore = null;
function maxSurfacePixels() { return Math.min(maxSurfaceSize, renderer.capabilities.maxTextureSize); }
function selectedQuality() { return resolveQuality(requestedQuality, isHandheld(), maxSurfacePixels(), true); }
solarActivity.setOptions({ quality });
function updateJovianBandQuality() {
  jupiterSystemFlight.setBandFlow(activeProfile.decorative && quality !== 'standard' && !windMotionQuery.matches);
}
updateJovianBandQuality();
windMotionQuery.addEventListener('change', updateJovianBandQuality);
let surfaceRequest = 0;
function syncQualityControl() {
  const control = document.getElementById('qSel');
  if (!control) return;
  control.value = quality;
  control.querySelector('[value=ultra]').disabled = isHandheld() || maxSurfacePixels() < 8192;
  control.querySelector('[value=high]').disabled = maxSurfacePixels() < 4096;
  const hint = document.getElementById('texture-quality-hint');
  if (hint) hint.textContent = isHandheld()
    ? '휴대 기기는 8K를 쓰지 않아요. 가까이 보는 천체 한 곳만 메모리 범위에서 선명하게 보여 줘요.'
    : maxSurfacePixels() < 8192 ? '그래픽 장치와 화면 성능에 맞춰 해상도를 제한했어요.'
    : '원본과 메모리가 충분할 때만 최고 화질을 적용해요. 지구의 낮 지도를 먼저 올려요.';
}
function setSurfaceQuality(value) {
  requestedQuality = value;
  quality = resolveQuality(value, isHandheld(), maxSurfacePixels());
  updateJovianBandQuality();
  solarActivity.setOptions({ quality });
  syncQualityControl();
  invalidateScene();
  if (currentId && (!isHandheld() || surfaceOwner || value !== 'auto')) applyQualityToBody(flightBodies.byId.get(currentId).cfg);
}
function setSurfaceCap(maxTexturePx = Infinity) {
  if (maxSurfaceSize === maxTexturePx) return;
  maxSurfaceSize = maxTexturePx;
  setSurfaceQuality(requestedQuality);
}
let previousDeviceClass = isHandheld();
function resizeSurface() {
  if (document.body.matches('.landing-active,.escort-active,.earth-ascent-active')) return;
  const ratio = resolveRenderDpr();
  if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
  if (previousDeviceClass !== isHandheld()) {
    previousDeviceClass = isHandheld();
    if (previousDeviceClass) {
      restoreSurface();
      for (const {cfg,id,fallback} of desktopBases.values()) {
        surfaceBlends.finish(nodes[cfg.id].body.material);
        surfaceBlends.finish(nodes[cfg.id].clouds?.material);
        assignLayer(cfg,id,fallback,false);
      }
      desktopBases.clear();
      pruneSurfaces();
    }
    setSurfaceQuality(requestedQuality);
  }
}
windPointerQuery.addEventListener('change', resizeSurface);

// Only full-size maps promoted from a derivative can be evicted. Never
// evict the shared opening image or an original used as an error fallback.
const promotedUrls = new Set();
const desktopBases = new Map();
function pruneSurfaces() {
  void prune(() => new Set([...surfaceKeep, ...desktopBases.keys()]), url =>
    /^\.\/assets\/(hires|enceladus|pluto)\//.test(url) ||
    (promotedUrls.has(url) && !isBaseOriginal(url)));
}

function assignLayer(cfg, id, texture, near) {
  const n = nodes[cfg.id], material = n.body.material;
  const slot = id === cfg.night ? 'night' : id === cfg.clouds ? 'alpha' : 'map';
  const target = slot === 'alpha' ? n.clouds?.material : material;
  const night = material.userData.nightMap;
  if (!target || (slot === 'night' && !night)) return;
  const previous = slot === 'alpha' ? target.alphaMap : slot === 'night' ? night.value : material.map;
  if (previous === texture) return;
  if (near && !captureMode && !windMotionQuery.matches) surfaceBlends.begin(target, slot, previous);
  if (slot === 'night') night.value = texture;
  else if (slot === 'alpha') target.alphaMap = texture;
  else {
    if (!material.map) material.needsUpdate = true;
    material.map = texture;
    if (cfg.bump) material.bumpMap = texture;
  }
  invalidateScene();
}

// Fill the distant desktop maps in order of projected importance. The mobile
// path keeps small bases and requests originals only on explicit selection.
async function refineDesktopBases() {
  if (isHandheld() || captureMode || navigator.connection?.saveData) return;
  const idle = () => new Promise(resolve => window.requestIdleCallback
    ? window.requestIdleCallback(resolve) : setTimeout(resolve, 50));
  const importance = cfg => cfg.R / Math.max(.001, camera.position.distanceTo(
    nodes[cfg.id].body.getWorldPosition(new THREE.Vector3())));
  const order = BODIES.filter(cfg => !cfg.system && cfg.type !== 'comet' && baseTier(cfg.texStd))
    .sort((a,b) => importance(b) - importance(a));
  for (const cfg of order) {
    for (const id of [cfg.texStd, cfg.night, cfg.clouds].filter(Boolean)) {
      await idle();
      if (isHandheld() || contextLost || document.hidden) return;
      const url = urlFor(id, 'standard');
      if (surfaceOwner === cfg.id || isBaseOriginal(url) || desktopBases.has(url)) continue;
      // Leave room for a selected 8K day map and 4K night and cloud maps.
      if (textureStats().bytes + rgbaBytes(2048,1024) > surfaceBudget(false) - rgbaBytes(8192,4096)) continue;
      const valid = () => !isHandheld() && !contextLost && !document.hidden && surfaceOwner !== cfg.id;
      const node = nodes[cfg.id], mat = node.body.material;
      const fallback = id === cfg.night ? mat.userData.nightMap?.value :
        id === cfg.clouds ? node.clouds?.material.alphaMap : mat.map;
      if (!fallback) continue;
      promotedUrls.add(url);
      desktopBases.set(url, {cfg, id, fallback});
      try {
        const texture = await get(id, 'standard', {srgb:id !== 'earth_clouds'});
        if (valid() && await uploadTexture(texture, valid) && valid()) {
          assignLayer(cfg, id, texture, importance(cfg) > .1);
          continue;
        }
      } catch { /* The current preview already provides a usable surface. */ }
      desktopBases.delete(url);
      pruneSurfaces();
    }
  }
}

function restoreSurface() {
  if (!surfaceOwner) return;
  ++surfaceRequest;
  if (surfaceOwner === 'europa' && currentId !== 'europa') void requestEuropaQuality();
  surfaceRestore?.();
  surfaceRestore = null;
  if (surfaceOwner === 'enceladus') {
    ++iceRequest;
    enceladusTexture.pending = false;
    enceladusTexture.detail = null;
    if (enceladusTexture.standard) applyEnceladusMap(enceladusTexture.standard);
  }
  if (nodes[surfaceOwner]?.cfg.system === 'pluto-charon') {
    const mat = nodes[surfaceOwner].body.material;
    plutoLoads.delete(surfaceOwner + '-high');
    if (mat.userData.plutoHigh) {
      mat.map = plutoLoads.get(surfaceOwner + '-standard')?.isTexture
        ? plutoLoads.get(surfaceOwner + '-standard') : null;
      mat.userData.plutoHigh = false;
      mat.needsUpdate = true;
    }
  }
  surfaceOwner = null;
  surfaceKeep.clear();
  // Shared base maps, including intro/lesson borrowers, stay pinned. Europa's
  // high resolution resources have their own generation and release policy.
  pruneSurfaces();
  clearStatus();
  if (errorEl.dataset.surface) {
    errorEl.hidden = true;
    delete errorEl.dataset.surface;
  }
  invalidateScene();
}

function applyQualityToBody(cfg) {
  restoreSurface();
  if (cfg.id !== currentId || windState.overviewActive || cfg.type === 'comet') return;
  const request = ++surfaceRequest;
  const requested = selectedQuality();
  surfaceOwner = cfg.id;
  if (cfg.id === 'europa') { void requestEuropaQuality(!!europaSurface.getState().error); return; }
  if (cfg.id === 'enceladus') { void loadEnceladusMaps(); return; }
  if (cfg.system === 'pluto-charon') {
    loadPlutoTexture(cfg, 'standard', true);
    if (requested !== 'standard') loadPlutoTexture(cfg, requested, true);
    return;
  }
  if (!cfg.texStd || !cfg.tiers) return;
  const n = nodes[cfg.id];
  const material = n.body.material;
  const night = material.userData.nightMap;
  const clouds = n.clouds?.material, ring = n.ring?.material;
  const fallback = { ring: ring?.map, map: material.map, bump: material.bumpMap, night: night?.value, clouds: clouds?.alphaMap };
  surfaceRestore = () => {
    surfaceBlends.finish(material);
    surfaceBlends.finish(clouds);
    if (ring && ring.map !== fallback.ring) {
      surfaceBlends.finish(ring);
      ring.map = fallback.ring;
      saturnDetail?.setTexture(fallback.ring);
    }
    material.map = fallback.map;
    if (cfg.bump) material.bumpMap = fallback.bump;
    if (night) night.value = fallback.night;
    if (clouds) clouds.alphaMap = fallback.clouds;
  };
  const used = textureStats().bytes;
  const layers = planSurface(cfg, requested, isHandheld(), used);
  // The particles are sampled from the same radial mask as the ring.
  // Its 512-wide opening proxy cannot resolve all of the close-view gaps.
  if (ring) layers.push({ id: 'saturn_ring', quality: 'standard', bytes: 0 });
  let spare = surfaceBudget(isHandheld()) - used - layers.reduce((sum, layer) => sum + layer.bytes, 0);
  const eligible = layers.filter(layer => {
    if (layer.quality !== 'standard') return true;
    const id = layer.id, url = urlFor(id, 'standard');
    if (!baseTier(id) || captureMode || isBaseOriginal(url) || desktopBases.has(url)) return false;
    const reserve = rgbaBytes(2048,id === 'saturn_ring' ? 125 : 1024);
    if (reserve > spare) return false;
    spare -= reserve;
    promotedUrls.add(url);
    return true;
  });
  if (!eligible.length) return;
  showStatus('현재 천체의 표면을 불러오는 중…');
  function reportSurfaceError() {
    if (currentId !== cfg.id || request !== surfaceRequest) return;
    clearStatus();
    const tier = {standard:'표준', high:'고화질', ultra:'최고 화질'}[requested];
    errorEl.dataset.surface = cfg.id;
    showError(cfg.cn + '의 ' + tier + ' 지도를 불러오지 못했어요.',
      () => applyQualityToBody(cfg), requested === 'standard' ? null : () => setSurfaceQuality('standard'));
  }
  const valid = () => currentId === cfg.id && request === surfaceRequest && !contextLost;
  for (const layer of eligible) {
    surfaceKeep.add(urlFor(layer.id, layer.quality));
    loadSelected('detail-' + layer.id, layer.id, layer.quality, { srgb: layer.id !== cfg.clouds }).then(async t => {
      if (!t || !valid()) return;
      if (!captureMode && !(await uploadTexture(t, valid, true))) {
        if (valid()) reportSurfaceError();
        return;
      }
      if (!valid()) return;
      const view = activeCamera();
      const distance = n.body.getWorldPosition(new THREE.Vector3()).distanceTo(view.position);
      const near = innerHeight * boundingRadius(cfg) / Math.max(.001,
        distance * Math.tan(THREE.MathUtils.degToRad(view.fov / 2))) >= 32;
      if (layer.id === 'saturn_ring') {
        if (near && !windMotionQuery.matches) surfaceBlends.begin(ring, 'map', ring.map);
        ring.map = t;
        saturnDetail?.setTexture(t);
      } else assignLayer(cfg, layer.id, t, near);
      clearStatus();
    }).catch(reportSurfaceError);
  }
}

/* ================= 相机系统 ================= */
let focused = null;
let followHold = false;
let camAnim = null;
let shipView = null;
let shipUI = null;
let flight = null;
let flightHUD = null;
let kuiperWorld = null, kuiperUI = null, kuiperOptics = null, kuiperNative = null;
let kuiperNativeLoading = null, kuiperOpticsFailed = false, kuiperBrake = false, kuiperAssessment = null;
let kuiperOpticalEligible = false, kuiperOpticalAt = 0, kuiperFlightTime = 0;
const kuiperNavigation = createKuiperNavigation();
const kuiperPauses = new Set();
let arrokothNode = null;
let warpUI = null, warpController = null, cinematic = null, warpFrameAt = 0;
// The remote observation owns only the camera. Flight and lesson state remain
// with their existing owners; every menu request has a single completion.
const travel = createCelestialTravel();
const travelMotion = matchMedia('(prefers-reduced-motion: reduce)');
let displayedTravelPose = null, previousTravelPose = null, displayedTravelAt = null, previousTravelAt = null;
let travelPlan = null, travelLastPose = null, travelPreviousBodies = null, travelFirstFrame = false;
let travelArrival = null, travelLayoutDirty = false, travelPlanElapsedOffset = 0, travelMinClearance = Infinity, travelWide = false;
let travelFallbackReason = null, travelCompletionCount = 0, travelInternal = false, travelSpecial = false;
let travelStartLight = null, travelCompact = false;
let travelManualTracking = false, travelCometFit = null;
const travelObstacleBuffers = [[],[]];
let travelUI = null, uranusTravelRings = null;
const travelY = new THREE.Vector3(0, 1, 0);
const travelForward = new THREE.Vector3(0, 0, -1);
const travelCometProjection = new THREE.Vector3();
const travelCometMarker = document.getElementById('body-comet-nucleus-marker');
const movingTravel = () => travel.active && (travel.moving || travel.state.phase === 'preparing' || (travel.state.phase === 'paused' && travel.state.resumePhase !== 'tracking'));
const travelOwnsCamera = () => movingTravel() && !travelSpecial;
const travelBodyId = () => travel.state.trackingKind === 'free' ? null : travel.state.pendingId ?? travel.state.committedId;
function readTravelPose(view = activeCamera(), out = {}) {
  const eye = view.getWorldPosition(out.eye ?? new THREE.Vector3());
  const quaternion = view.getWorldQuaternion(out.quaternion ?? new THREE.Quaternion());
  const v = view.view, point = out.principalPointPx ?? [0,0];
  point[0] = v?.enabled ? innerWidth * (.5 - v.offsetX / v.fullWidth) : innerWidth / 2;
  point[1] = v?.enabled ? innerHeight * (.5 - v.offsetY / v.fullHeight) : innerHeight / 2;
  const distance = view === camera ? eye.distanceTo(controls.target) : Math.max(.1, flightBodies.byId.get(flight?.targetId)?.center.distanceTo(eye) ?? 1);
  return Object.assign(out,{eye,quaternion,principalPointPx:point,focusDistance:Math.max(.01,distance),
    near:view.near,far:view.far,fovY:view.fov,zoom:view.zoom,up:(out.up ?? new THREE.Vector3()).copy(view.up)});
}
function cloneTravelPose(pose) {
  return {...pose,eye:pose.eye.clone(),quaternion:pose.quaternion.clone(),principalPointPx:[...pose.principalPointPx],up:pose.up?.clone()};
}
function applyTravelPose(pose) {
  camera.position.copy(pose.eye);
  if (pose.up) camera.up.copy(pose.up);
  camera.quaternion.copy(pose.quaternion);
  camera.fov = pose.fovY; camera.zoom = pose.zoom;
  camera.near = pose.near; camera.far = pose.far;
  camera.aspect = innerWidth / innerHeight;
  const [cx, cy] = pose.principalPointPx;
  if (Math.abs(cx - innerWidth / 2) < .01 && Math.abs(cy - innerHeight / 2) < .01) camera.clearViewOffset();
  else camera.setViewOffset(innerWidth, innerHeight, innerWidth / 2 - cx, innerHeight / 2 - cy, innerWidth, innerHeight);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  controls.target.copy(pose.target ?? travelForward.clone().applyQuaternion(pose.quaternion).multiplyScalar(pose.focusDistance).add(pose.eye));
}
function captureTravelOrigin() {
  const freePose = readTravelPose(camera);
  return {mode: shipView.mode, lastFlightMode, flight, motion: flight.captureTravelMotion(), targetId: flight.targetId,
    observedId: currentId, currentHl, observationKey, freePose, freeTarget: controls.target.clone(),
    freeRelative: focused ? camera.position.clone().sub(focusPoint()) : null,
    freeFocus: focused ? {...focused, prev: focused.prev.clone(), localTarget: focused.localTarget?.clone(), localOffset: focused.localOffset?.clone(), saturnEye: focused.saturnEye?.clone()} : null,
    minDistance: controls.minDistance, maxDistance: controls.maxDistance,
    folded: cardFold.getAttribute('aria-expanded') === 'false'};
}
function travelName(id) { return flightBodies.byId.get(id)?.name ?? bodyNode(id)?.cfg.cn ?? null; }
function syncTravelUI() {
  if (!celestialTravelEnabled || !travelUI) return;
  travelUI.sync({targetId: flight?.targetId ?? null, anchored: !!flight?.anchorId});
  if (!travel.active || (travelSpecial && (realSkyReturn || europaObservation?.active || cometObservation?.active || enceladusObservation?.active || magnetosphereState.active || windState.overviewActive))) { travelUI.hide(); return; }
  const id = travelBodyId();
  const comet = id === 'comet' && !travelSpecial && travel.state.trackingKind === 'body';
  const cometTail = comet && (travelPlan?.framing?.tail ? cometSystem.state.activity > .05 : cometSystem.state.activity >= .10);
  travelUI.show({name: travelName(id), targetName: travelName(flight?.targetId), previous: travel.state.origin?.mode === 4,
    phase: movingTravel() ? 'travel' : 'tracking', free: travel.state.trackingKind === 'free',
    note: id === 'uranus' ? uranusTravelRings ? URANUS_RING_NOTE : '본체 관측 · 대표 고리를 표시할 수 없습니다.' :
      comet && !cometTail ? '지금은 꼬리가 희미해요.' : '',
    nucleusAction: !!cometTail});
}
// Match the label to the actual drawn view rather than assume the nucleus is
// still centered after the learner has rotated or zoomed the camera.
function updateCometNucleusMarker(view) {
  const marker = travelCometMarker;
  if (!marker) return;
  const body = flightBodies.byId.get('comet');
  const frame = travelPlan?.framing;
  if (!travel.active || travelSpecial || travel.state.phase !== 'tracking' || travelBodyId() !== 'comet' ||
      !frame?.tail || cometSystem.state.activity <= .05 || !body || view !== camera || !innerWidth || !innerHeight) {
    marker.hidden = true; return;
  }
  const distance = view.position.distanceTo(body.center);
  const angular = Math.asin(Math.min(1, body.radius / distance));
  const diameter = Math.tan(angular) * innerHeight * view.zoom / Math.tan(THREE.MathUtils.degToRad(view.fov / 2));
  travelCometProjection.copy(body.center).project(view);
  const x = (travelCometProjection.x + 1) * innerWidth / 2;
  const y = (1 - travelCometProjection.y) * innerHeight / 2;
  const r = frame.safeRect;
  marker.hidden = !(Number.isFinite(diameter + x + y) && diameter < 24 && travelCometProjection.z >= -1 &&
    travelCometProjection.z <= 1 && r && x >= r.left + 10 && x <= r.right - 10 && y >= r.top + 10 && y <= r.bottom - 10);
  if (!marker.hidden) {
    marker.style.left = `${x}px`; marker.style.top = `${y}px`;
    marker.dataset.side = x + 45 > r.right ? 'left' : 'right';
  }
}
function ringNormal(frame) { return frame ? travelY.clone().applyQuaternion(frame.getWorldQuaternion(new THREE.Quaternion())) : undefined; }
function travelRingOptions(id = travelBodyId()) {
  return {uranusRing: !!uranusTravelRings && (id === 'uranus' || uranusTravelRings.mesh.visible),
    uranusNormal: ringNormal(nodes.uranus.body), neptuneNormal: ringNormal(neptuneRings.frame),
    jupiterRing: !!jovianToggles.ringEmphasis};
}
function travelSafeRect() {
  const excludes = [];
  let captionBounds = null;
  for (const query of ['.topbar', '#native-rail', '#selector:not(.hidden)', '#panel.open', '.caption',
    '#time-toolbar', '#body-travel-bar']) {
    const element = document.querySelector(query);
    if (!element || element.hidden || !element.getClientRects().length) continue;
    const cs = getComputedStyle(element);
    if (cs.display === 'none' || (cs.visibility === 'hidden' && query !== '.caption')) continue;
    const r = element.getBoundingClientRect();
    if (r.width && r.height && r.bottom > 0 && r.top < innerHeight) {
      const box = {left:r.left,top:r.top,right:r.right,bottom:r.bottom};
      excludes.push(box); if (query === '.caption') captionBounds = box;
    }
  }
  let rect = framingRect(innerWidth,innerHeight,excludes,travelPlan?.framing?.safeRect,12);
  if ((!rect || Math.min(rect.width,rect.height)<140) && cardFold.getAttribute('aria-expanded') === 'true') {
    travelCompact = true; foldTargetCard(true);
    const r = document.querySelector('.caption').getBoundingClientRect();
    const revised = excludes.filter(b => b !== captionBounds);
    revised.push({left:r.left,top:r.top,right:r.right,bottom:r.bottom});
    rect = framingRect(innerWidth,innerHeight,revised,travelPlan?.framing?.safeRect,12) ?? rect;
  }
  return rect;
}
function resolveTravelFraming(id, eye, near = camera.near, far = camera.far, preserveDirection = false) {
  const safeRect = travelSafeRect();
  if (!safeRect) return null;
  return resolveFraming({id,bodies:flightBodies.list,viewportWidth:innerWidth,viewportHeight:innerHeight,
    safeRect,eye,near,far,preserveDirection,marsAxis:marsAxis.axisWorld(),comet:cometSystem.state,
    ...travelRingOptions(id),previousTail:!!travelPlan?.framing?.tail});
}
function restoreFreeLens(origin) {
  camera.fov = origin?.freePose?.fovY ?? 50; camera.zoom = origin?.freePose?.zoom ?? 1;
  camera.near = origin?.freePose?.near ?? .002; camera.far = origin?.freePose?.far ?? 3000;
  camera.clearViewOffset(); camera.updateProjectionMatrix();
  controls.minDistance = origin?.minDistance ?? .01; controls.maxDistance = origin?.maxDistance ?? 300;
  controls.enabled = !isFlightView();
}
function clearTravelSession(reason) {
  const origin = travel.end(reason);
  travelPlan = travelLastPose = travelPreviousBodies = travelArrival = null;
  travelLayoutDirty = travelFirstFrame = travelSpecial = false;
  travelManualTracking = false; travelCometFit = null;
  document.body.classList.remove('celestial-travel-moving');
  uranusTravelRings?.setVisible(false);
  travelUI?.hide();
  if (origin) restoreFreeLens(origin);
  invalidateScene();
  return origin;
}
function endTravel(reason = 'return', mode = null, restoreVelocity = true) {
  if (!travel.active) return false;
  const origin = clearTravelSession(reason);
  if (!origin || !shipView || !flight) return false;
  const previous = reason === 'previous' && origin.mode === 4;
  travelInternal = true;
  try {
    camAnim = null; followHold = false; focused = null;
    if (previous) {
      changeView(4,true,false);
      camAnim = null; followHold = false; focused = null;
      currentId = bodyNode(origin.observedId) ? origin.observedId : null;
      currentHl = currentId ? origin.currentHl : null; observationKey = currentId ? origin.observationKey : null;
      if (currentId && origin.freeFocus) focused = origin.freeFocus;
      setSolo(currentId);
      const pose = {...origin.freePose,eye:origin.freePose.eye.clone()};
      if (focused && origin.freeRelative) {
        const center = focusPoint(focused.node,focused.localTarget);
        if (focused.localTarget && focused.localOffset) {
          pose.eye.copy(focused.node.body.localToWorld(focused.localTarget.clone().add(focused.localOffset)));
          pose.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(pose.eye,center,pose.up));
        } else pose.eye.copy(center).add(origin.freeRelative);
        pose.target = center;
        focused.prev.copy(center);
      } else if (origin.observedId && !currentId) {
        // A dynamically registered object may disappear while visiting a
        // different body. Do not restore its obsolete (possibly unsafe) eye.
        camera.fov = 50; camera.zoom = 1; camera.clearViewOffset();
        const extent = PLUTO_CONFIG.semiMajorAxis * (1 + PLUTO_CONFIG.eccentricity) + .5;
        const distance = safeViewDistance(extent);
        pose.eye.set(0,6.5,13.5).normalize().multiplyScalar(distance);
        pose.target = new THREE.Vector3(); pose.focusDistance = distance;
        pose.up = travelY.clone(); pose.fovY = 50; pose.zoom = 1;
        pose.principalPointPx = [innerWidth / 2,innerHeight / 2];
        pose.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(pose.eye,pose.target,pose.up));
        controls.minDistance = .01; controls.maxDistance = 300;
        showStatus('이전 천체를 표시할 수 없어 전체 보기로 돌아왔습니다.');
      } else pose.target = origin.freeTarget;
      applyTravelPose(pose);
    } else {
      currentId = flight.targetId; currentHl = null; observationKey = null;
      phobosReading = deimosReading = false;
      changeView(mode ?? origin.lastFlightMode ?? lastFlightMode, true, false);
      currentId = flight.targetId; currentHl = null; observationKey = null; focused = null; camAnim = null; followHold = false;
      if (restoreVelocity && origin.flight === flight && origin.motion && !flight.restoreTravelMotion(origin.motion)) {
        showStatus('안전하게 정지한 상태로 복귀했습니다.');
      }
      shipView.update(performance.now(),flight,{});
      setSolo(currentId);
    }
    if (kuiperNavigation.state.active) kuiperNavigation.resetMotionBaseline(flight.position,flightBodies.byId.get('sun').center);
    syncUI(bodyNode(currentId)?.cfg ?? null); notifySelection(bodyNode(currentId)?.cfg ?? null);
    if (previous || currentId === origin.observedId) foldTargetCard(origin.folded);
    controls.enabled = !isFlightView();
    if (panelMode) closePanel();
    focusFlight();
  } finally { travelInternal = false; }
  return true;
}
function rejectTravel(message) { showStatus(message); return false; }
function canStartTravel() {
  return celestialTravelEnabled && exploring && flight && shipView && !contextLost && !document.hidden
    && innerWidth > 0 && innerHeight > 0
    && !explorationActive && !explorationLoading && !nativeRulebookActive && !remasterActive
    && !kuiperPauses.size && !cinematic?.active && !realSkyReturn && !isShowcaseActive() && !habitableUI?.isDialogOpen()
    && !document.querySelector('dialog[open]') && !document.querySelector('#kbd-help.show');
}
function requestBodyChoice(id, intent = 'observe', source = 'list') {
  if (!celestialTravelEnabled) { setSelectorOpen(false); select(id); return true; }
  updateTravelPauses(performance.now());
  if (!canStartTravel()) return rejectTravel('현재 화면을 닫은 뒤 천체를 선택해 주세요.');
  if (!flightBodies.byId.has(id) || !bodyNode(id)) return rejectTravel('이 천체를 지금 표시할 수 없습니다.');
  if (intent === 'navigate') {
    setSelectorOpen(false);
    if (travel.active) endTravel('navigate',null,id === flight.targetId);
    if (!isFlightView()) changeView(lastFlightMode,true,false);
    if (id === 'phobos' || id === 'deimos') selectMarsMoonTarget(id);
    else select(id);
    syncTravelUI(); travelUI?.focusTrigger();
    return true;
  }
  if (movingTravel() && travel.state.pendingId === id || travel.state.phase === 'tracking' && !travelSpecial && travel.state.trackingKind === 'body' && travel.state.committedId === id) {
    setSelectorOpen(false); if (!movingTravel()) { foldTargetCard(false); travelLayoutDirty=true; } travelUI?.focusTrigger(); return true;
  }
  const from = displayedTravelPose ? cloneTravelPose(displayedTravelPose) : readTravelPose();
  const startId = travel.active ? travel.state.trackingKind === 'free' || travelSpecial ? null : travel.state.committedId : isFlightView() && currentId === id ? null : currentId;
  const origin = travel.active ? travel.state.origin : captureTravelOrigin();
  const hadSpecial = travelSpecial;
  // End exhibit-specific camera ownership through its existing cleanup.
  if (europaObservation?.active || cometObservation?.active || enceladusObservation?.active || magnetosphereState.active || windState.overviewActive) {
    travelInternal = true;
    try { changeView(4,true,false); } finally { travelInternal = false; }
  }
  if (hadSpecial) travel.free();
  const request = travel.begin(id,origin,source);
  if (request === null) return false;
  travelSpecial = false; travelArrival = null; travelCompact = false;
  travelManualTracking = false; travelCometFit = null;
  clearTimeout(captionTimer); document.querySelector('.caption').classList.remove('fading');
  if (surfaceOwner) restoreSurface();
  document.body.classList.add('celestial-travel-moving');
  syncTravelUI(); setSelectorOpen(false);
  if (panelMode) closePanel();
  flightBodies.sample(playing && orbitPlaying ? timeScale : 0);
  travelStartLight = {sun:sunLight.intensity,ambient:ambient.intensity};
  const framing = resolveTravelFraming(id,from.eye,from.near,from.far);
  const bodies = travelObstacles(flightBodies.list,travelRingOptions(id),travelObstacleBuffers[0]);
  const velocity = previousTravelPose && displayedTravelAt > previousTravelAt ?
    from.eye.clone().sub(previousTravelPose.eye).multiplyScalar(1000/(displayedTravelAt-previousTravelAt)) : null;
  const plan = framing && planTravel({from,framing,bodies,sourceId:startId,reduceMotion:travelMotion.matches,velocity});
  if (!plan) { endTravel(origin.mode === 4 ? 'previous' : 'failed'); return rejectTravel('안전한 관측 위치를 계산하지 못했습니다.'); }
  travelPlan = plan; travelPlanElapsedOffset = 0;
  travelLastPose = from; travelPreviousBodies = bodies; travelFirstFrame = true;
  travelMinClearance = Infinity; travelFallbackReason = plan.fallbackReason ?? null;
  travelLayoutDirty = false; travelWide = false;
  travelInternal = true;
  try {
    // Preserve the last displayed lens, including a chase-camera transition.
    changeView(4,true,false);
    camAnim = null; followHold = false; focused = null;
    controls.enabled = false;
    applyTravelPose(from);
  } finally { travelInternal = false; }
  travel.start(request,plan.durationMs,performance.now());
  uranusTravelRings?.setVisible(id === 'uranus' || startId === 'uranus');
  clearStatus(); invalidateScene(); travelUI?.focusTrigger();
  return true;
}
function skipTravel() {
  if (!movingTravel()) return;
  travel.skip(); travelFirstFrame = false; invalidateScene();
}
function updateTravelPauses(now) {
  if (!travel.active) return;
  const reasons = {
    hidden: document.hidden, context: contextLost, viewport: !(innerWidth > 0 && innerHeight > 0),
    lesson: explorationActive || explorationLoading || nativeRulebookActive || remasterActive,
    dialog: !!document.querySelector('dialog[open]') || !!document.querySelector('#kbd-help.show') || !!habitableUI?.isDialogOpen(),
    exclusive: kuiperPauses.size > 0
  };
  for (const [reason,blocked] of Object.entries(reasons)) if (blocked) travel.pause(reason,now);
  for (const [reason,blocked] of Object.entries(reasons)) if (!blocked) travel.resume(reason,now);
}
function updateTravelCamera(now) {
  if (!travelOwnsCamera() || travel.state.phase === 'paused' || !travelPlan) return;
  const id = travel.state.pendingId, body = flightBodies.byId.get(id);
  if (!body || !bodyNode(id)) { endTravel(travel.state.origin?.mode === 4 ? 'previous' : 'failed'); rejectTravel('이 천체를 지금 표시할 수 없습니다.'); return; }
  let elapsed = travel.tick(now);
  const bodies = travelObstacles(flightBodies.list,travelRingOptions(id),travelPreviousBodies === travelObstacleBuffers[0] ? travelObstacleBuffers[1] : travelObstacleBuffers[0]);
  if (travelMotion.matches) { travel.skip(); elapsed = travel.state.durationMs; }
  if (travelFirstFrame && travelPlan.durationMs > 0 && !travelMotion.matches) {
    applyTravelPose(travelLastPose); invalidateScene(); return;
  }
  travelFirstFrame = false;
  if (travelLayoutDirty && innerWidth && innerHeight) {
    const framing = resolveTravelFraming(id,travelLastPose.eye);
    const remaining = Math.max(0, travel.state.durationMs - elapsed);
    const next = framing && planTravel({from:travelLastPose,framing,bodies,sourceId:null,reduceMotion:travelMotion.matches,durationMs:remaining});
    if (next) { travelPlan = next; travelPlanElapsedOffset = elapsed; }
    travelLayoutDirty = false;
  }
  const elapsedPlan = elapsed >= travel.state.durationMs ? travelPlan.durationMs : Math.max(0,elapsed - travelPlanElapsedOffset);
  const result = advanceTravel(travelPlan,elapsedPlan,bodies,travelLastPose,travelPreviousBodies);
  travelPlan = result.plan ?? travelPlan;
  travelMinClearance = Math.min(travelMinClearance,result.minClearance ?? Infinity);
  travelFallbackReason = travelPlan.fallbackReason ?? travelFallbackReason;
  if (!result.pose) {
    endTravel(travel.state.origin?.mode === 4 ? 'previous' : 'failed');
    rejectTravel('안전한 관측 위치를 찾지 못했습니다.'); return;
  }
  travelLastPose = result.pose; travelPreviousBodies = bodies;
  applyTravelPose(result.pose);
  // Keep all orbiting bodies visible while the camera crosses the system.
  if (result.pose.progress > 0) {
    if (!travelWide) { setSolo(null); applyTravelPose(result.pose); travelWide = true; }
    const lightMix = THREE.MathUtils.smoothstep(result.pose.progress,.62,1);
    if (travelStartLight) {
      sunLight.intensity = THREE.MathUtils.lerp(travelStartLight.sun,id === 'moon' ? 140 : 500,lightMix);
      ambient.intensity = THREE.MathUtils.lerp(travelStartLight.ambient,id === 'moon' ? .07 : .16,lightMix);
    }
    if (result.pose.progress > .26) uranusTravelRings?.setVisible(id === 'uranus');
  }
  if (result.pose.done) { travel.skip(); travelArrival = {requestId:travel.state.requestId, id, pose:result.pose}; }
  invalidateScene();
}
function commitTravelDraw() {
  const arrival = travelArrival;
  if (!arrival || !travel.commit(arrival.requestId)) return;
  travelArrival = null; travelCompletionCount++;
  currentId = arrival.id; currentHl = null; observationKey = null;
  uranusTravelRings?.setVisible(currentId === 'uranus');
  phobosReading = deimosReading = false;
  const n = bodyNode(currentId);
  if (!n) { endTravel('failed'); return; }
  focused = {node:n,prev:focusPoint(n)};
  followHold = false; camAnim = null;
  controls.minDistance = (flightBodies.byId.get(currentId)?.radius ?? .01) + camera.near*2;
  controls.maxDistance = 300;
  setSolo(currentId);
  applyTravelPose(arrival.pose);
  // Flush any residual damping before the first user-controlled tracking frame.
  const damping = controls.enableDamping;
  camera.up.set(0,1,0);
  controls.enableDamping = false; controls.update(); controls.enableDamping = damping;
  applyTravelPose(arrival.pose);
  controls.enabled = true;
  travelManualTracking = false; travelCometFit = null;
  document.body.classList.remove('celestial-travel-moving');
  syncTravelUI(); syncUI(n.cfg); notifySelection(n.cfg);
  if (currentId !== 'arrokoth') applyQualityToBody(n.cfg);
  travelLayoutDirty = true;
  invalidateScene();
}
function refitTravelTracking(reset = false, now = performance.now()) {
  if (!travel.active || travelSpecial || travel.state.trackingKind === 'free') { travelLayoutDirty = false; return; }
  if (isShowcaseActive()) return;
  if (travel.state.phase !== 'tracking') return;
  if (reset) travelManualTracking = false;
  let dynamicFit = false;
  if (travel.state.committedId === 'comet' && travelPlan?.framing) {
    const tail = !!travelPlan.framing.tail;
    const {activity, out} = cometSystem.state;
    if (!travelCometFit || now - travelCometFit.at >= 250) {
      const changed = !travelCometFit || Math.abs(activity - travelCometFit.activity) >= .025 ||
        out.dot(travelCometFit.out) < .998;
      if (changed) {
        travelCometFit = {at:now, activity, out:out.clone()};
        syncTravelUI();
        dynamicFit = !travelManualTracking && (tail || activity >= .10);
      }
    }
    if (!travelManualTracking && (tail ? activity <= .05 : activity >= .10)) { dynamicFit = true; reset = true; }
  }
  if (!travelLayoutDirty && !dynamicFit) return;
  // A student's own comet zoom/rotation is preserved until an explicit reset.
  // Recompute only on a real layout change in that case, not on orbital motion.
  travelLayoutDirty = false;
  const id = travel.state.committedId, framing = resolveTravelFraming(id,camera.position,camera.near,camera.far,!reset);
  if (!framing) return;
  const priorRect = travelPlan?.framing?.safeRect;
  if (!reset && !dynamicFit && priorRect && ['left','top','right','bottom'].every(k=>Math.abs(priorRect[k]-framing.safeRect[k])<1)) return;
  const bodies = travelObstacles(flightBodies.list,travelRingOptions(id));
  const check = checkTravelSegment(camera.position,framing.eye,bodies,bodies,cameraMargin(framing));
  // Automatic updates may not jump through an obstacle just to obtain a
  // better fit; keep following the current view if the intervening arc is unsafe.
  const safe = check.safe || (!dynamicFit && checkTravelSegment(framing.eye,framing.eye,bodies,bodies,cameraMargin(framing)).safe);
  if (safe) {
    applyTravelPose(framing);
    if (travelPlan) travelPlan.framing = framing;
    if (focused) focused.prev.copy(focusPoint());
    if (id === 'comet' && dynamicFit) syncTravelUI();
    invalidateScene();
  }
}
function freeTravelCamera() {
  if (!travelOwnsCamera()) return;
  if (!travel.free()) return;
  travelArrival = travelPlan = null; travelLayoutDirty = false;
  const shown = displayedTravelPose ?? readTravelPose();
  focused = null; camAnim = null; followHold = false; currentId = null;
  controls.enabled = true; currentHl = null; observationKey = null;
  document.body.classList.remove('celestial-travel-moving');
  setSolo(null); applyTravelPose(shown); syncUI(null); syncTravelUI(); invalidateScene();
}

let warpStyle = display.value.warpStyle;
const shotLevel = () => QUERY.get('perf') === '1' && QUERY.get('shots') === 'legacy' ? 0 : appliedLevel;
const simpleWarp = () => shotLevel() >= 2 || warpStyle === 'simple' || quality === 'standard';
let warpAtEntry = false, warpPauseAt = null, lastFlightMode = 1;
let warpPreviewEntry = null;
const warpTarget = new THREE.Vector3(...arrokothPoint);
const warpMessages = {
  cancelled: '워프가 취소됐어요. 다시 시작할 수 있어요.',
  interrupted: '워프가 중단됐어요. 다시 시작할 수 있어요.',
  unavailable: '지금은 도착 공간을 확보할 수 없어요.',
  'prepare-timeout': '도착 준비에 시간이 걸려요. 다시 시도해 주세요.',
  unsafe: '도착 공간이 달라졌어요. 새 항로를 확인해 주세요.',
  'commit-failed': '안전하게 도착하지 못했어요. 다시 시도해 주세요.',
};
function warpAvailable() {
  return !!(exploring && flight && shipView && kuiperWorld && !captureMode && !travel.active &&
    !contextLost && !document.hidden && !explorationActive && !explorationLoading &&
    !nativeRulebookActive && [...kuiperPauses].every(reason => reason === 'warp'));
}
function sampleWarpBodies() { return flightBodies.sample(playing && orbitPlaying ? timeScale : 0); }
function resolveWarpCandidate() {
  const bodies = sampleWarpBodies();
  const result = resolveKuiperEntry({ sun: flightBodies.byId.get('sun').center,
    target: flightBodies.byId.get('arrokoth')?.center ?? warpTarget, bodies });
  warpPreviewEntry = result.ready ? result.position.clone() : null;
  return result.ready ? result : null;
}
function updateWarpUI(state = warpController?.state) {
  if (!warpUI || !flight || !state) return;
  const lastEntry = kuiperNavigation.state.entryPosition;
  const entry = state.phase === 'preview' ? state.candidate?.position : (state.candidate?.position ?? lastEntry ?? warpPreviewEntry);
  const membershipEntry = lastEntry && isAtKuiperEntry(flight.position, lastEntry, warpAtEntry) ? lastEntry : entry;
  warpAtEntry = !!membershipEntry && isAtKuiperEntry(flight.position, membershipEntry, warpAtEntry);
  warpUI.update({ available: warpAvailable(), position: flight.position,
    sun: flightBodies.byId.get('sun').center, neptune: flightBodies.byId.get('neptune').center,
    target: flightBodies.byId.get('arrokoth')?.center ?? warpTarget, entry,
    atEntry: warpAtEntry, lastEntry, mode: shipView.mode, phase: state.phase, requestId: state.requestId,
    elapsedMs: state.elapsedMs, reducedMotion: state.reducedMotion || windMotionQuery.matches ||
      (!cinematic?.active && cinematic?.immediate),
    cinematic: cinematic?.hud ?? null,
    lowQuality: simpleWarp(), result: state.result,
    message: state.reason ? warpMessages[state.reason] : null });
}
function releaseWarpPause() {
  if (!kuiperPauses.has('warp')) return;
  if (camAnim && warpPauseAt !== null) camAnim.t0 += performance.now() - warpPauseAt;
  warpPauseAt = null;
  pauseKuiper('warp', false);
}
function warpCommit(candidate, request) {
  if (!warpAvailable() || !flight.arriveAtWaypoint({position: candidate.position,
    forward: candidate.forward, bodies: sampleWarpBodies()})) return false;
  kuiperNavigation.warpArrival({ requestId: request.id, position: flight.position,
    sun: flightBodies.byId.get('sun').center, active: flight.targetId === 'arrokoth',
    time: kuiperFlightTime });
  return true;
}
function publishWarpArrival() {
  ensureArrokothRecord();
  kuiperBrake = false;
  kuiperOpticalEligible = false; kuiperAssessment = null; kuiperOpticalAt = 0;
  shipUI.clearInput(); kuiperOptics?.clear(); shipView.setOptical(false);
  if (europaObservation?.active) endEuropaObservation(false);
  if (cometObservation?.active) endCometObservation(false);
  if (enceladusObservation?.active) endEnceladusObservation(false);
  if (magnetosphereState.active) endMagnetosphere(false);
  windState.overviewActive = false;
  focused = null; camAnim = null; followHold = false;
  camera.clearViewOffset();
  shipView.snapPose(performance.now(), flight);
  if (shipView.mode === 4) {
    controls.minDistance = .01; controls.maxDistance = 300;
    controls.target.copy(flight.position);
    camera.position.copy(flight.position).add(new THREE.Vector3(0, .035, .085).applyQuaternion(flight.quaternion));
    camera.up.set(0, 1, 0); controls.update();
    shipView.ship.visible = true;
  }
  setSolo(shipView.mode === 4 ? null : currentId);
  invalidateScene();
  syncWindUI(); setNavStates();
  resetMotionSamples = true;
  updateKuiper(activeCamera(), performance.now(), true);
}
function createWarpControls() {
  sunLight.layers.enable(1);
  ambient.layers.enable(1);
  cinematic = createWarpCinematic({ scene, renderer, shipView, flight,
    sun: flightBodies.byId.get('sun').center, audio,
    allowBlur:()=>gfxSpeedBlur && !isHandheld() && !windMotionQuery.matches && !reduceMotion && appliedLevel<2 });
  warpController = createKuiperWarp({
    prepare: candidate => {
      if (!warpAvailable() || !candidate.position) return false;
      return kuiperWorld.prepareForWarp(candidate.position);
    },
    validate: candidate => warpAvailable() && isKuiperEntrySafe({position: candidate.position,
      bodies: sampleWarpBodies()}),
    commit: warpCommit,
    onChange: state => {
      // The frame updates transit UI after projecting the marker from this
      // frame's camera. Avoid announcing the previous sample a second time.
      if (state.phase === 'transit') {
        cinematic.start(state);
        return;
      }
      if (state.phase === 'preview' && state.result) {
        cinematic.cancel(state.result === 'interrupted');
        invalidateScene();
      }
      if (state.phase === 'arrived') {
        cinematic.arrive(state, warpFrameAt);
        try { publishWarpArrival(); }
        catch (error) { console.warn('워프 도착 화면 동기화 실패', error); invalidateScene(); }
        finally { releaseWarpPause(); }

        void audio.resume().then(ready => {
          if (ready && warpController?.state.requestId === state.requestId && !kuiperPauses.size && !document.hidden)
            audio.playCue('arrival-ready', {actionId: 'warp-arrive-' + state.requestId});
        });
      }
      updateWarpUI(state);
      if (state.reason === 'unsafe' && state.phase === 'preview') {
        // Recompute only after showing the failed preview, and only once.
        const fresh = resolveWarpCandidate();
        const old = state.candidate;
        if ((fresh && (!old || !fresh.position.equals(old.position))) || (!fresh && old)) warpController.setPreviewCandidate(fresh);
      }
    },
  });
  warpUI = createKuiperWarpUI({
    onOpen() {
      if (!warpAvailable() || kuiperPauses.size) return false;
      cinematic.reset();
      warpPauseAt = performance.now();
      pauseKuiper('warp', true);
      const candidate = resolveWarpCandidate();
      warpController.openPreview(candidate, { mode: shipView.mode, position: flight.position.clone() });
      return true;
    },
    onClose() {
      warpController.interrupt();
      cinematic.reset();
      warpController.closePreview();
      releaseWarpPause();
      updateWarpUI();
    },
    onStart() {
      if (!warpAvailable() || warpAtEntry) return;
      if (!warpController.state.candidate) {
        const next = resolveWarpCandidate();
        if (next) { warpController.setPreviewCandidate(next); return; }
      }
      void audio.wakeWarp();
      warpController.beginWarp(cinematic.prepare(simpleWarp(), windMotionQuery.matches || shotLevel() >= 6));
    },
    onCancel: () => warpController.cancelWarp(),
    onSkip() {
      if (warpController.skipWarp()) audio.stopWarp();
    },
    onReplay() {
      if (!warpAvailable() || !warpAtEntry || windMotionQuery.matches || shotLevel() >= 6) return;
      cinematic.replay(simpleWarp());
      focusFlight();
    },
    onSelect: () => { if (warpAvailable()) selectArrokoth(); },
    onMap: () => {
      if (!warpAvailable()) return;
      ensureArrokothRecord();
      updateKuiper(activeCamera(), performance.now());
      kuiperUI.openMap();
    },
    onResume: () => { if (warpAvailable()) { changeView(lastFlightMode, true, false); focusFlight(); } },
    onFocusFlight: focusFlight,
  });
}

const bodyNode = id => id === 'arrokoth' ? arrokothNode : nodes[id];
const focusFlight = () => document.getElementById('viewport').focus({ preventScroll: true });
function pauseKuiper(reason, paused) {
  if (paused) { kuiperPauses.add(reason); hideHabitable(); }
  else kuiperPauses.delete(reason);
  resetFrameClock();
}

async function sendProbe() {
  const id = flight?.targetId;
  if (!explorationEnabled || !id || !Object.hasOwn(PROBE_LABELS, id) || !isFlightView() ||
      landingBlocked() || landingOpticalOpen(id) || !exploring) return;
  // Anchor first so the survey suspends an already stable flight pose.
  if (flight.anchorId !== id && (!flight.canObserve || !flight.toggleObserve())) return;
  syncAudioEvents();
  await openExploration({ bodyId:id, activityId:'surface-' + id, probeArrival:true }, document.getElementById('flight-probe'));
}

// Keep the flight integration and clock paused through the surface-lesson
// module load, including the existing Venus lesson.
let activeLandingSession = null;
function landingBlocked() {
  return !!activeLandingSession || movingTravel() || captureMode || contextLost || document.hidden || kuiperPauses.size > 0 ||
    explorationActive || explorationLoading || nativeRulebookActive || remasterActive || !!realSkyReturn ||
    Boolean(cinematic?.active) || isShowcaseActive();
}
function landingOpticalOpen(id) {
  return (id === 'phobos' && Boolean(phobosOptics?.opticalOpen)) ||
    (id === 'deimos' && Boolean(deimosOptics?.opticalOpen));
}

async function landOnTarget() {
  const bodyId = flight?.targetId;
  const card = landingCardForFlight({
    targetId: bodyId, anchorId: flight?.anchorId, mode: shipView?.mode ?? 4,
    blocked: landingBlocked(), opticalOpen: landingOpticalOpen(bodyId), explorationEnabled,
  });
  if (!card) return;
  return landForCard(card, document.getElementById('flight-land'), 'flight');
}

// The observation exercise uses the selected body, not the flight target.
async function landForCard(card, button, origin = 'observation') {
  const bodyId = card.id;
  if (!exploring || landingBlocked() || !button?.isConnected || button.hidden ||
      (origin === 'observation' && (currentId !== bodyId || isFlightView() || !explorationEnabled)) ||
      (origin === 'flight' && landingCardForFlight({targetId:flight?.targetId,anchorId:flight?.anchorId,mode:shipView?.mode,explorationEnabled,opticalOpen:landingOpticalOpen(bodyId)})?.id !== bodyId)) return;
  if (landingOpticalOpen(bodyId)) { showStatus('광학 관측을 닫은 뒤 체험을 시작하세요.'); return; }
  const enhanced = import.meta.env.VITE_LANDING_REMASTER === '1';
  if (enhanced && bodyId==='mars') card = cardForSite(card,'jezero-real');
  const session = createLandingSession(card, origin, button);
  activeLandingSession = session;
  const ui = document.getElementById('ui');
  const restoreFocus = () => {
    if (button.isConnected && !button.hidden && !button.disabled) button.focus({preventScroll:true});
    else focusFlight();
  };
  shipUI?.clearInput();
  const start = performance.now();
  if (card.vehicle === 'venus') {
    pauseKuiper('landing-transfer', true);
    ui.inert = true;
    try {
      await openExploration({ bodyId, activityId:'venus-recommended', landingOrigin:origin }, button);
    } finally {
      // The next lesson has its own pause/clock from explorationStart.
      if (camAnim) camAnim.t0 += (explorationActive ? explorationStart : performance.now()) - start;
      if (!explorationActive) { ui.inert = false; restoreFocus(); }
      pauseKuiper('landing-transfer', false);
      session.cancel(); activeLandingSession = null;
    }
    return;
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cover = document.createElement('dialog');
  cover.id = 'landing-loading';
  cover.innerHTML = '<span role="status"></span><button type="button">취소</button>';
  const status = cover.querySelector('[role="status"]');
  status.textContent = card.name + ' · ' + card.site + '으로 갈 준비를 하고 있어요.' +
    (origin === 'observation' ? ' 우주선은 현재 위치에 있어요.' : '');
  document.body.append(cover);
  let cancel;
  const cancelled = new Promise(resolve => { cancel = () => { session.cancel(); resolve(null); }; });
  cover.oncancel = event => { event.preventDefault(); cancel(); };
  cover.querySelector('button').onclick = cancel;
  cover.onkeydown = event => event.stopPropagation();
  let first, final, failed = false, shipTimer, delayTimer, remaster, retry=false;
  const ratio = renderer.getPixelRatio();
  const previousLabVisibility = labLayer.hidden;
  pauseKuiper('landing', true);
  ui.inert = true;
  labLayer.hidden = true;
  document.body.classList.add('landing-active');
  try {
    if (!reduced) {
      try {
        renderFlightScene(activeCamera());
        first = snapshot(renderer.domElement);
        cover.prepend(first);
      } catch { /* The landing module can still use the lightweight scene. */ }
    }
    cover.showModal();
    const mobile = isMobile || matchMedia('(pointer: coarse), (max-width: 768px)').matches || (navigator.deviceMemory??8)<=4;
    const deadline = performance.now()+4000;
    const remaining = () => Math.max(0,deadline-performance.now());
    const work = new AbortController();
    const stop = () => work.abort();
    session.signal.addEventListener('abort',stop,{once:true});
    let useBasic;
    const basic=new Promise(resolve=>{useBasic=()=>{stop();resolve(null);};});
    const extra=enhanced ? import('./landing/remaster/runtime.js').then(async mod=>{
      if (work.signal.aborted || !remaining()) return null;
      const lease=await mod.prepareRemaster(card,mobile,work.signal,remaining());
      if(work.signal.aborted){lease?.dispose();return null;}
      remaster=lease;
      return lease;
    }).catch(()=>null) : null;
    delayTimer = setTimeout(() => {
      status.textContent = card.name + ' 장면을 불러오고 있어요.';
      for(const label of ['다시 시도','기본 모형']){
        const action=document.createElement('button');
        action.textContent=label;
        action.onclick=()=>{ if(label==='기본 모형'){ useBasic(); action.disabled=true; status.textContent='기본 장면을 준비하고 있어요.'; }
          else { retry=true; cancel(); } };
        cover.append(action);
      }
      cover.querySelector('button').textContent='돌아가기';
    }, 8000);
    const exterior = Promise.resolve().then(() => shipView?.requestExterior()).catch(() => null);
    const timeout = new Promise(resolve => { shipTimer = setTimeout(() => {if(!remaster)stop();resolve(null);},remaining()); });
    const assets = await Promise.race([cancelled, Promise.all([
      import('./landing/landing-ui.js'), Promise.race([exterior,timeout,basic]), Promise.race([extra,timeout,basic]),
    ])]);
    if (!assets || session.signal.aborted) return;
    clearTimeout(delayTimer); clearTimeout(shipTimer);
    const [{ runLanding }, ship, loaded] = assets;
    cover.close();
    const skyNode = card.id === 'moon' ? nodes.earth : nodes[card.skyBody?.id];
    if(loaded) loaded.graphicsQualityLevel=shotLevel();
    final = await runLanding({
      card, origin, sessionId:session.id, signal:session.signal,
      onRetry: next=>session.retry(next),
      onDeploy: explorationEnabled ? payload => session.accept(payload) : undefined,
      renderer, ship, first, reduced, audio, qualityLevel:shotLevel(), mobile, remaster:work.signal.aborted?null:loaded,
      moonMap: nodes[bodyId]?.body?.material?.map, earthMap: skyNode?.body?.material?.map,
      bodyGeometry: nodes[bodyId]?.body?.geometry,
      cloudMap: skyNode?.clouds?.material?.alphaMap,
    });
  } catch (error) {
    failed = true;
    console.warn(card.name + ' 착륙 준비 실패', error);
  } finally {
    clearTimeout(delayTimer); clearTimeout(shipTimer);
    remaster?.dispose();
    cover.remove();
    // A captured still belongs to the transition, not to the shared renderer.
    first?.remove();
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
    document.body.classList.remove('landing-active');
    resizeSurface();
    labLayer.hidden = previousLabVisibility;
    const deploy = !failed && !!session.transfer;
    if (deploy) pauseKuiper('landing-transfer', true);
    else ui.inert = false;
    pauseKuiper('landing', false);
    shipUI?.clearInput();
    flight?.resetSamples();
    if (!contextLost) {
      try { renderFlightScene(activeCamera()); if (!deploy) dissolve(final, document.body); }
      catch (error) { console.warn('비행 장면 복귀 렌더 실패', error); }
    }
    if (!deploy) {
      if (camAnim) camAnim.t0 += performance.now() - start;
      session.cancel(); activeLandingSession = null;
      restoreFocus();
      if(retry)queueMicrotask(()=>landForCard(card,button,origin));
    }
  }
  if (failed) {
    showError(card.name + ' 탐사를 시작할 수 없어요. 다시 시도해 주세요.', () => landForCard(card, button, origin));
    return;
  }
  if (session.transfer) {
    const payload = session.transfer;
    try {
      await openExploration({ bodyId, activityId:'surface-' + bodyId,
        landingSurface:payload.arrival,
        landingProbe:payload.kind === 'gas-probe' ? payload : undefined,
        landingOrigin:origin }, button);
    } finally {
      if (camAnim) camAnim.t0 += (explorationActive ? explorationStart : performance.now()) - start;
      if (!explorationActive) { ui.inert = false; restoreFocus(); }
      pauseKuiper('landing-transfer', false);
      session.cancel(); activeLandingSession = null;
    }
  }
}
// Separate educational session. It may borrow the exterior and renderer, never flight state.
async function openEarthAscent(button) {
  if (!skyFlags.active || !explorationEnabled || !exploring || currentId!=='earth' ||
      isFlightView() || !button?.isConnected || button.disabled || button.hidden ||
      landingBlocked() || landingOpticalOpen('earth') || habitableUI?.isDialogOpen() ||
      document.querySelector('dialog[open], #kbd-help.show')) return;
  const ui=document.getElementById('ui'), experience=document.getElementById('experience');
  const c=new AbortController(), events={signal:c.signal};
  const canvas=renderer.domElement;
  const saved={ui:ui.inert,experience:experience.inert,labels:labLayer.hidden,dpr:renderer.getPixelRatio(),
    ratio:renderer.getSize(new THREE.Vector2()),target:renderer.getRenderTarget(),
    viewport:renderer.getViewport(new THREE.Vector4()),scissor:renderer.getScissor(new THREE.Vector4()),
    scissorTest:renderer.getScissorTest(),autoClear:renderer.autoClear,color:renderer.getClearColor(new THREE.Color()),
    alpha:renderer.getClearAlpha(),toneMapping:renderer.toneMapping,exposure:renderer.toneMappingExposure,space:renderer.outputColorSpace,
    parent:canvas.parentNode,next:canvas.nextSibling};
  const start=performance.now(), reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const unlock=governor.lock();
  const cover=document.createElement('dialog');cover.id='earth-ascent-loading';
  cover.setAttribute('aria-label','노을에서 우주까지 준비');
  cover.innerHTML='<p role="status">지구에서 우주까지 갈 준비를 하고 있어요.</p><button type="button">취소</button>';
  document.body.append(cover);
  const cancel=()=>c.abort();
  const cancelled=new Promise(resolve=>c.signal.addEventListener('abort',()=>resolve(null),{once:true}));
  let pending=true, timeout, shipTimeout, retry=false, error=null;
  cover.oncancel=e=>{e.preventDefault();cancel();};cover.querySelector('button').onclick=cancel;
  cover.addEventListener('keydown',e=>e.stopPropagation(),events);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&pending)cancel();},events);
  window.addEventListener('pagehide',cancel,events);
  canvas.addEventListener('webglcontextlost',()=>{if(pending)cancel();},events);
  shipUI?.clearInput(); pauseKuiper('earth-ascent',true);renderer.setAnimationLoop(null);
  ui.inert=experience.inert=true;labLayer.hidden=true;document.body.classList.add('earth-ascent-active');
  try{
    cover.showModal();
    const exterior=Promise.race([Promise.resolve().then(()=>shipView?.requestExterior()).catch(()=>null),
      new Promise(resolve=>{shipTimeout=setTimeout(()=>resolve(null),4000);})]);
    timeout=setTimeout(()=>{
      cover.querySelector('p').textContent='장면 준비에 시간이 걸려요.';
      const b=document.createElement('button');b.type='button';b.textContent='다시 시도';b.onclick=()=>{retry=true;cancel();};cover.append(b);
    },8000);
    const assets=await Promise.race([cancelled,Promise.all([import('./sky-to-space/session.js'),exterior])]);
    if(!assets||c.signal.aborted||document.hidden||contextLost)return;
    clearTimeout(timeout);clearTimeout(shipTimeout);pending=false;cover.close();
    await assets[0].runSkyLesson({renderer,ship:assets[1],signal:c.signal,reduced,mobile:isHandheld(),
      qualityLevel:shotLevel(),flags:skyFlags,audio,origin:'observation'});
  }catch(cause){if(!c.signal.aborted){error=cause;console.warn('지구 상승 수업 준비 실패',cause);}}
  finally{
    clearTimeout(timeout);clearTimeout(shipTimeout);c.abort();cover.remove();
    if(canvas.parentNode!==saved.parent&&saved.parent){
      saved.parent.insertBefore(canvas,saved.next?.parentNode===saved.parent?saved.next:null);
    }
    renderer.autoClear=saved.autoClear;renderer.toneMapping=saved.toneMapping;renderer.toneMappingExposure=saved.exposure;
    renderer.outputColorSpace=saved.space;
    if(!contextLost){
      try{renderer.setRenderTarget(saved.target);renderer.setPixelRatio(saved.dpr);renderer.setSize(saved.ratio.x,saved.ratio.y);
      renderer.setViewport(saved.viewport);renderer.setScissor(saved.scissor);renderer.setScissorTest(saved.scissorTest);renderer.setClearColor(saved.color,saved.alpha);}
      catch(cause){console.warn('수업 복귀 렌더 상태 복원',cause);}
    }
    document.body.classList.remove('earth-ascent-active');ui.inert=saved.ui;experience.inert=saved.experience;labLayer.hidden=saved.labels;
    if(camAnim)camAnim.t0+=performance.now()-start;
    unlock();pauseKuiper('earth-ascent',false);shipUI?.clearInput();flight?.resetSamples();
    if(!contextLost){
      window.dispatchEvent(new Event('resize'));
      if(exploring&&!explorationActive&&!nativeRulebookActive)renderer.setAnimationLoop(frame);
      if(!document.hidden)try{renderFlightScene(activeCamera());}catch(cause){console.warn('관측 복귀 렌더 실패',cause);}
    }
    const destination=button.isConnected&&!button.hidden?button:document.getElementById('viewport');
    destination?.focus({preventScroll:true});
    if(retry)queueMicrotask(()=>void openEarthAscent(button));
    else if(error)showError('노을에서 우주까지 수업을 시작할 수 없어요.',()=>openEarthAscent(button));
  }
}

// The escort is a separate, lazy-loaded lesson. No flight position, orbit
// clock or navigation target is ever written by this scene.
async function openCometEscort({ classroom = false, roundLimit = 4 } = {}) {
  if (!explorationEnabled || !exploring || !flight || !shipView || captureMode || contextLost ||
      document.hidden || kuiperPauses.size || explorationActive || explorationLoading ||
      nativeRulebookActive || remasterActive || realSkyReturn || isShowcaseActive() || cinematic?.active ||
      habitableUI?.isDialogOpen() || document.querySelector('dialog[open], #kbd-help.show')) return;
  if (!classroom && (!isFlightView() || flight.anchorId !== 'comet' || flight.targetId !== 'comet')) return;

  const ui = document.getElementById('ui');
  const experience = document.getElementById('experience');
  const button = classroom ? document.getElementById('viewport') : document.getElementById('flight-mission');
  const saved = { uiInert: ui.inert, experienceInert: experience.inert, labelsHidden: labLayer.hidden,
    ratio: renderer.getPixelRatio() };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cover = document.createElement('dialog');
  cover.id = 'escort-loading';
  cover.setAttribute('aria-label', '혜성 곁 임무 준비');
  cover.innerHTML = '<span role="status">혜성과 길을 함께 갈 준비를 하고 있어요.</span><button type="button">취소</button>';
  document.body.append(cover);
  const controller = new AbortController();
  let pending = true;
  const cancel = () => controller.abort();
  const cancelIfHidden = () => { if (pending && document.hidden) cancel(); };
  const cancelIfLost = () => { if (pending) cancel(); };
  const cancelled = new Promise(resolve => controller.signal.addEventListener('abort', () => resolve(null), { once: true }));
  cover.oncancel = event => { event.preventDefault(); cancel(); };
  cover.querySelector('button').onclick = cancel;
  cover.onkeydown = event => event.stopPropagation();
  document.addEventListener('visibilitychange', cancelIfHidden);
  renderer.domElement.addEventListener('webglcontextlost', cancelIfLost);
  window.addEventListener('pagehide', cancel, { once: true });
  let first, final, error;
  shipUI?.clearInput();
  pauseKuiper('escort', true);
  renderer.setAnimationLoop(null);
  ui.inert = experience.inert = true;
  labLayer.hidden = true;
  document.body.classList.add('escort-active');
  try {
    if (!reduced) {
      try {
        renderFlightScene(activeCamera());
        first = snapshot(renderer.domElement);
        cover.prepend(first);
      } catch { /* The lightweight lesson can still open without a transition. */ }
    }
    cover.showModal();
    const assets = await Promise.race([cancelled, Promise.all([
      import('./comet-escort/escort-ui.js'), import('./exploration/cometEscort.ts'),
      Promise.resolve().then(() => shipView.requestExterior()).catch(() => null),
    ])]);
    if (!assets || controller.signal.aborted || document.hidden || contextLost) return;
    const [{ runCometEscort }, { saveCometEscort, escortMissionName }, ship] = assets;
    pending = false;
    cover.close();
    final = await runCometEscort({
      renderer, ship, first, reduced, qualityLevel: shotLevel(), mobile: isHandheld(),
      roundLimit, signal: controller.signal,
      missionName: escortMissionName(),
      onRecord: async summary => (await saveCometEscort(summary)).persistent,
    });
  } catch (cause) {
    if (!controller.signal.aborted) { error = cause; console.warn('혜성 곁 임무 준비 실패', cause); }
  } finally {
    document.removeEventListener('visibilitychange', cancelIfHidden);
    renderer.domElement.removeEventListener('webglcontextlost', cancelIfLost);
    window.removeEventListener('pagehide', cancel);
    cover.remove();
    document.body.classList.remove('escort-active');
    // The scene can change pixel ratio/viewport while rendering its own camera.
    if (renderer.getPixelRatio() !== saved.ratio) renderer.setPixelRatio(saved.ratio);
    ui.inert = saved.uiInert;
    experience.inert = saved.experienceInert;
    labLayer.hidden = saved.labelsHidden;
    pauseKuiper('escort', false);
    window.dispatchEvent(new Event('resize'));
    if (!contextLost && !document.hidden) {
      try { updateFlightHUD(activeCamera(), performance.now(), true); renderFlightScene(activeCamera()); if (!reduced) dissolve(final, document.body); }
      catch (cause) { console.warn('비행 장면 복귀 렌더 실패', cause); }
    }
    if (!contextLost && exploring && !explorationActive && !nativeRulebookActive) renderer.setAnimationLoop(frame);
    let attempts = 0;
    const restoreFocus = () => {
      if (kuiperPauses.size || explorationActive || nativeRulebookActive || document.querySelector('dialog[open]')) return;
      const active = document.activeElement;
      const viewport = document.getElementById('viewport');
      if (active && ![document.body, document.documentElement, viewport, button].includes(active)) return;
      const destination = button?.isConnected && !button.hidden ? button : viewport;
      destination?.focus({ preventScroll: true });
      if (document.activeElement !== button && ++attempts < 60) requestAnimationFrame(restoreFocus);
    };
    requestAnimationFrame(restoreFocus);
    if (error) showError('혜성 곁 임무를 시작할 수 없어요. 다시 시도해 주세요.', () => openCometEscort({ classroom, roundLimit }));
  }
}
let phobosOptics = null, phobosOpticsLoading = null, phobosBrake = false;
let phobosOpticsFailed = false, phobosWasActive = false, phobosPreviousFov = null;
function phobosOpticalInputs(stage, first) {
  if (!flight || !shipView || flight.targetId !== 'phobos' || contextLost || document.hidden) return null;
  const target = flightBodies.byId.get('phobos'), metrics = flight.approachMetrics;
  if (!target || !metrics) return null;
  return {
    renderer, scene, camera: activeCamera(), model: nodes.phobos.phobosModel,
    ship: flight.position, center: target.center, sun: flightBodies.byId.get('sun').center,
    radius: target.radius, time: simOrbit, mode: shipView.mode, targetId: flight.targetId,
    transitioning: shipView.transitioning, clearance: metrics.clearance, relativeSpeed: metrics.relativeSpeed,
    canObserve: flight.canObserve, anchorId: flight.anchorId, zoom: 50 / shipView.cockpitFov,
    exclude: [shipView.ship], obstacles: [nodes.mars.body], stage, first,
  };
}
function changePhobosOptical(open) {
  if (!shipView) return;
  if (open) {
    if (phobosPreviousFov === null) phobosPreviousFov = shipView.cockpitFov;
    if (activeCamera().aspect < 1) shipView.setCockpitFov(Math.max(shipView.cockpitFov, 100));
  } else if (phobosPreviousFov !== null) {
    shipView.setCockpitFov(phobosPreviousFov);
    phobosPreviousFov = null;
  }
  shipUI?.update(shipView.mode, shipView.cockpitFov);
  invalidateScene();
}
function preparePhobosOptics() {
  if (phobosOptics || phobosOpticsLoading || phobosOpticsFailed) return;
  phobosOpticsLoading = import('./exploration/phobos-native-ui.tsx').then(({createPhobosNativeUI}) => {
    if (!flight || !shipView) return;
    phobosOptics = createPhobosNativeUI({
      getInputs: phobosOpticalInputs,
      onEnterCockpit: () => { changeView(1); focusFlight(); },
      onPauseChange: paused => pauseKuiper('phobos-dialog', paused),
      onFocusFlight: focusFlight,
      onOpenHelp: trigger => void openNativeRulebook(trigger, 'phobos-photo'),
      onShutter: () => shipView?.shutter(performance.now()),
      onBrakeChange: active => { phobosBrake = active; },
      onPrecisionChange: active => flight?.setSpeedProfile(active ? 'precision' : null),
      onOpticalChange: changePhobosOptical,
      onRetryModel: () => nodes.phobos.phobosModel.retry(),
    });
    invalidateScene();
  }).catch(error => {
    phobosOpticsFailed = true;
    console.warn('포보스 광학 장비 준비 실패', error);
    showStatus('스틱니 광학 장비를 준비하지 못했어요. 포보스 목표를 다시 지정해 주세요.');
  }).finally(() => { phobosOpticsLoading = null; });
}
function updatePhobosOptics(now) {
  if (!flight || !shipView) return;
  const activeGoal = !captureMode && flight.targetId === 'phobos';
  const active = explorationEnabled && activeGoal;
  if (active) {
    preparePhobosOptics();
    const model = nodes.phobos.phobosModel;
    phobosOptics?.update(true, shipView.mode, now, flight.speedProfile === 'precision', model.state === 'failed');
    shipView.setOptical(Boolean(phobosOptics?.opticalOpen));
  } else if (phobosWasActive && !activeGoal) {
    phobosOptics?.update(false, shipView.mode, now);
    phobosBrake = false;
    if (!['arrokoth','deimos'].includes(flight.targetId)) {
      flight.setSpeedProfile(null);
      shipView.setMaxFov(65);
    }
  }
  phobosWasActive = activeGoal;
}
let deimosOptics = null, deimosOpticsLoading = null, deimosBrake = false;
let deimosOpticsFailed = false, deimosWasActive = false, deimosPreviousFov = null;
function deimosOpticalInputs() {
  if (!flight || !shipView || flight.targetId !== 'deimos' || contextLost || document.hidden) return null;
  const target = flightBodies.byId.get('deimos'), mars = flightBodies.byId.get('mars'), metrics = flight.approachMetrics;
  if (!target || !mars || !metrics) return null;
  return {
    renderer, scene, camera: activeCamera(), model: nodes.deimos.deimosModel,
    ship: flight.position, center: target.center, sun: flightBodies.byId.get('sun').center,
    mars: nodes.mars.body, marsCenter: mars.center, marsRadius: mars.radius,
    radius: target.radius, time: simOrbit, mode: shipView.mode, targetId: flight.targetId,
    transitioning: shipView.transitioning, clearance: metrics.clearance, relativeSpeed: metrics.relativeSpeed,
    precisionMaxSpeed: FLIGHT_SPEED_PROFILES.precision.forward, zoom: 50 / shipView.cockpitFov,
    exclude: [shipView.ship, ...orbitLines],
    obstacles: Object.entries(nodes).filter(([id, node]) => id !== 'deimos' && id !== 'mars' && node.body?.isMesh).map(([, node]) => node.body),
  };
}
function changeDeimosOptical(open) {
  if (!shipView) return;
  if (open) {
    if (deimosPreviousFov === null) deimosPreviousFov = shipView.cockpitFov;
    if (activeCamera().aspect < 1) shipView.setCockpitFov(Math.max(shipView.cockpitFov, 100));
  } else if (deimosPreviousFov !== null) {
    shipView.setCockpitFov(deimosPreviousFov);
    deimosPreviousFov = null;
  }
  shipUI?.update(shipView.mode, shipView.cockpitFov);
  invalidateScene();
}
function prepareDeimosOptics() {
  if (deimosOptics || deimosOpticsLoading || deimosOpticsFailed) return;
  deimosOpticsLoading = import('./exploration/deimos-native-ui.tsx').then(({createDeimosNativeUI}) => {
    if (!flight || !shipView) return;
    deimosOptics = createDeimosNativeUI({
      getInputs: deimosOpticalInputs,
      onEnterCockpit: () => { changeView(1); focusFlight(); },
      onPauseChange: paused => pauseKuiper('deimos-dialog', paused),
      onFocusFlight: focusFlight,
      onOpenHelp: trigger => void openNativeRulebook(trigger, 'deimos-photo'),
      onShutter: () => shipView?.shutter(performance.now()),
      onBrakeChange: active => { deimosBrake = active; },
      onPrecisionChange: active => flight?.setSpeedProfile(active ? 'precision' : null),
      onOpticalChange: changeDeimosOptical,
      onRetryModel: () => nodes.deimos.deimosModel.retry(),
    });
    invalidateScene();
  }).catch(error => {
    deimosOpticsFailed = true;
    console.warn('데이모스 광학 장비 준비 실패', error);
    showStatus('광학 장비를 준비하지 못했어요. 데이모스 목표를 다시 지정해 주세요.');
  }).finally(() => { deimosOpticsLoading = null; });
}
function updateDeimosOptics(now) {
  if (!flight || !shipView) return;
  const activeGoal = !captureMode && flight.targetId === 'deimos';
  if (explorationEnabled && activeGoal) {
    prepareDeimosOptics();
    const model = nodes.deimos.deimosModel;
    deimosOptics?.update(true, shipView.mode, now, flight.speedProfile === 'precision', model.state === 'failed');
    shipView.setOptical(Boolean(deimosOptics?.opticalOpen));
  } else if (deimosWasActive && !activeGoal) {
    deimosOptics?.update(false, shipView.mode, now);
    deimosBrake = false;
    if (!['arrokoth','phobos'].includes(flight.targetId)) {
      flight.setSpeedProfile(null);
      shipView.setMaxFov(65);
    }
  }
  deimosWasActive = activeGoal;
}
function openKuiperJournal() {
  if (!explorationEnabled) return;
  void openExploration({bodyId: 'arrokoth', activityId: 'kuiper-journal'}, document.getElementById('viewport'));
}
function prepareKuiperOptics() {
  if (!explorationEnabled || kuiperNativeLoading || kuiperOptics || kuiperOpticsFailed) return;
  kuiperNativeLoading = Promise.all([import('./exploration/kuiper-native-capture.ts'), import('./exploration/kuiper-native-ui.ts')])
    .then(([capture, ui]) => {
      if (!flight || !kuiperUI) return;
      kuiperNative = capture;
      kuiperOptics = ui.createKuiperNativeUI({
        onEnterCockpit: () => { changeView(1); focusFlight(); },
        onCapture: takeKuiperPhoto,
        onOpenJournal: openKuiperJournal,
        onPauseChange: paused => pauseKuiper('preview', paused),
        onFocusFlight: focusFlight,
        onPhotoSaved: (record, persistent) => kuiperNavigation.recordPhoto(record, persistent),
      });
      invalidateScene();
    }).catch(error => { kuiperOpticsFailed = true; console.warn('광학 장비 준비 실패', error); showStatus('광학 장비를 준비하지 못했습니다. 다시 시도해 주세요.'); })
    .finally(() => { kuiperNativeLoading = null; });
}
function kuiperOpticalInputs() {
  const target = flightBodies.byId.get('arrokoth');
  return {
    renderer, scene, camera: activeCamera(), model: kuiperWorld?.model, center: target?.center,
    radius: target?.radius, ship: flight?.position, sun: flightBodies.byId.get('sun').center,
    time: simOrbit, mode: shipView?.mode, targetId: flight?.targetId, canObserve: flight?.canObserve,
    anchorId: flight?.anchorId, transitioning: shipView?.transitioning,
    exclude: [kuiperWorld?.decorations, shipView?.ship].filter(Boolean),
    obstacles: flightBodies.nativeList.map(body => body.mesh).filter(Boolean), lod: kuiperWorld?.status.lod,
    sessionId: kuiperNavigation.state.sessionId, travelMode: kuiperNavigation.state.travelMode, zoom: 50 / (shipView?.cockpitFov || 50),
  };
}
async function takeKuiperPhoto() {
  if (!kuiperNative || !kuiperOptics?.opticalOpen || contextLost || document.hidden || !kuiperNavigation.state.active) return {observation: null, reason: '광학 모형을 준비해 주세요.'};
  const inputs = kuiperOpticalInputs();
  const result = await kuiperNative.captureArrokothFlight(inputs);
  if (contextLost || document.hidden || !kuiperNavigation.state.active || flight?.targetId !== inputs.targetId || kuiperNavigation.state.sessionId !== inputs.sessionId) return {observation: null, reason: '관측 상태가 바뀌었습니다. 다시 촬영하세요.'};
  if (result.observation) shipView?.shutter(performance.now());
  return result;
}
function updateKuiper(view, now, force = false) {
  if (!kuiperWorld || !flight) return;
  const nav = kuiperNavigation.state;
  if (flight.position.length() >= KUIPER_INNER_U) ensureArrokothRecord();
  kuiperWorld.update({active: nav.active || flight.position.length() >= KUIPER_INNER_U || currentId === 'arrokoth' || travelBodyId() === 'arrokoth',
    position: flight.position, camera: view, targetId: flight.targetId, quality,
    mobile: innerWidth <= 720 || windPointerQuery.matches, viewportWidth: innerWidth,
    viewportHeight: innerHeight, reduceMotion: windMotionQuery.matches, captureLocked: kuiperPauses.has('preview')});
  kuiperUI?.update({active: nav.active, flight, target: flightBodies.byId.get('arrokoth'),
    neptune: flightBodies.byId.get('neptune'), sun: flightBodies.byId.get('sun').center, waypoint: nav.waypoint, region: nav.region, events: nav.events,
    entryPosition: nav.entryPosition ?? (warpAtEntry ? warpPreviewEntry : null), history: nav.history, travelMode: nav.travelMode,
    camera: view, mode: shipView.mode, now, force, opticsAvailable: explorationEnabled, modelStatus: kuiperWorld.status,
    opticalControlsReady: !!kuiperOptics, opticalOpen: !!kuiperOptics?.opticalOpen, opticalEligible: kuiperOpticalEligible, departure: nav.departure});
  if (!nav.active || !explorationEnabled) {
    kuiperAssessment = null; kuiperOpticalEligible = false;
    if (!['phobos','deimos'].includes(flight.targetId) || !explorationEnabled) shipView.setOptical(false);
    kuiperOptics?.update({active: false, mode: shipView.mode, eligible: false, assessment: null, progress: 0, completed: false, sessionId: nav.sessionId});
    return;
  }
  prepareKuiperOptics();
  kuiperOpticalEligible = Boolean(kuiperWorld.status.ready && flight.targetId === 'arrokoth' &&
    (flight.canObserve || flight.anchorId === 'arrokoth') && shipView.mode === 1 && !shipView.transitioning);
  shipView.setOptical(kuiperOpticalEligible && !!kuiperOptics?.opticalOpen);
  if (!kuiperOpticalEligible) { kuiperAssessment = null; kuiperOpticalAt = 0; }
  else if (kuiperNative && now >= kuiperOpticalAt) {
    kuiperOpticalAt = now + 125;
    const inputs = kuiperOpticalInputs();
    const [width, height] = kuiperNative.arrokothCaptureSize(renderer);
    kuiperAssessment = kuiperNative.measureArrokothGeometry({...inputs, width, height});
  }
  kuiperOptics?.update({active: true, mode: shipView.mode, eligible: kuiperOpticalEligible,
    assessment: kuiperAssessment, progress: Number((nav.travelMode === 'warp' ? nav.observationRecordIds : nav.voyageRecordIds).includes(nav.photos.end)) + Number((nav.travelMode === 'warp' ? nav.observationRecordIds : nav.voyageRecordIds).includes(nav.photos.side)), travelMode: nav.travelMode,
    completed: nav.completed, persistent: nav.persistent, sessionId: nav.sessionId});
}
function ensureArrokothRecord() {
  if (flightBodies.byId.has('arrokoth')) return;
  const record = createArrokothFlightBody();
  flightBodies.register(record);
  arrokothNode = {cfg: record.cfg, body: kuiperWorld.root};
  if (!NAV_ORDER.includes(record.id)) {
    NAV_ORDER.push(record.id);
    const title = document.createElement('div'); title.className = 'group'; title.id = 'kuiper-nav-group'; title.textContent = '카이퍼 벨트';
    planetList.append(title); addBodyButton(planetList, record.id);
  }
}
function selectArrokoth() {
  if (travel.active && !travelInternal) endTravel('navigate',null,flight?.targetId === 'arrokoth');
  if (!flight || !kuiperWorld || captureMode) return;
  if (europaObservation?.active) endEuropaObservation(false);
  if (cometObservation?.active) endCometObservation(false);
  if (enceladusObservation?.active) endEnceladusObservation(false);
  if (magnetosphereState.active) endMagnetosphere(false);
  windState.overviewActive = false;
  ensureArrokothRecord();
  const resume = flight.targetId === 'arrokoth' && kuiperNavigation.state.active;
  currentId = 'arrokoth'; currentHl = null; observationKey = null;
  flight.setTarget('arrokoth');
  if (!kuiperNavigation.state.sessionId) kuiperFlightTime = 0;
  kuiperNavigation.select({position: flight.position, neptune: flightBodies.byId.get('neptune')});
  shipView.setMaxFov(120);
  shipUI.update(shipView.mode, shipView.cockpitFov);
  if (!resume) flight.setSpeedProfile('explore');
  focused = null; camAnim = null; followHold = false;
  if (!isFlightView()) observeBody(arrokothNode);
  setSolo(currentId); clearStatus();
  closePanel(); setSelectorOpen(false); setTimeOpen(false);
  syncUI(arrokothNode.cfg); foldTargetCard(true); notifySelection(arrokothNode.cfg);
  kuiperOpticsFailed = false;
  focusFlight(); prepareKuiperOptics();
}
function suspendKuiper() {
  if (!kuiperNavigation.state.active) return;
  kuiperNavigation.pause();
  flight?.setSpeedProfile(null);
  shipView?.setMaxFov(65);
  if (shipView) shipUI?.update(shipView.mode, shipView.cockpitFov);
  kuiperUI?.clearInput();
  kuiperOptics?.clear();
  shipView?.setOptical(false);
}
let exploring = false;
let introShipPrepared = false;
let needsInitialMoonDetail = false;
let stagedSurvey = null;
let contextLost = false;
let explorationActive = false;
let nativeRulebookActive = false;
let remasterActive = false;
let explorationLoading = false;
let explorationCleanup = null;
let explorationStart = 0;
let explorationReturnFocus = null;
let explorationNeedsResize = false;
const explorationEnabled = import.meta.env.VITE_EXPLORATION_ENABLED !== '0';
let resetMotionSamples = true;
let lastOrbitRate = 0;
const isFlightView = () => !!shipView && shipView.mode !== 4;
const activeCamera = () => shipView?.activeCamera ?? camera;
const easeOut = (x) => 1 - Math.pow(1 - x, 3);

let explorationModule;
let failedExplorationLoads = 0;

function loadExploration() {
  if (!explorationModule) {
    let request;
    if (failedExplorationLoads === 0) {
      request = import('./exploration/mount.tsx');
    } else {
      const url = new URL(explorationModuleUrl, document.baseURI);
      url.searchParams.set('retry', String(failedExplorationLoads));
      request = import(/* @vite-ignore */ url.href);
    }
    explorationModule = request.catch(error => {
      failedExplorationLoads++;
      explorationModule = undefined;
      throw error;
    });
  }
  return explorationModule;
}

// The survey owns its own lesson scene while the original simulation is
// suspended. Retain the original flight, preset, clock and camera for return.
async function openExploration(intent = null, origin = null, stage = null) {
  if (kuiperPauses.has('earth-ascent') || kuiperPauses.has('escort') || kuiperPauses.has('warp') || (kuiperPauses.has('phobos-dialog') || kuiperPauses.has('deimos-dialog'))) return;
  if ((!explorationEnabled && intent?.activityId !== 'kuiper-map') || (!exploring && !stage) || explorationActive || explorationLoading || nativeRulebookActive) return;
  if (statusEl.dataset.introNotice) { delete statusEl.dataset.introNotice; clearStatus(); }
  const button = document.getElementById('exploration-open');
  const host = document.getElementById('exploration-host');
  explorationLoading = true;
  updateTravelPauses(performance.now());
  if (kuiperNavigation.state.active) pauseKuiper('exploration-load', true);
  const launcher = origin ?? document.activeElement;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  try {
    const { mountExploration } = await loadExploration();
    if (stage?.signal.aborted) return;
    explorationReturnFocus = launcher;
    explorationStart = performance.now();
    explorationActive = true;
    hideHabitable();
    shipUI?.clearInput();
    renderer.setAnimationLoop(null);
    if (!stage) {
      audio.suspend();
      document.body.classList.add('survey-active');
    } else {
      host.dataset.introPending = 'true';
      host.inert = true;
    }
    for (const id of ['experience', 'ui']) document.getElementById(id).inert = true;
    host.hidden = false;
    explorationCleanup = mountExploration(host, {
      initialTarget: intent?.bodyId ?? currentId ?? flight?.targetId ?? 'moon',
      initialActivityId: intent?.activityId,
      landingProbe: intent?.landingProbe,
      landingSurface: intent?.landingSurface,
      landingOrigin: intent?.landingOrigin,
      probeArrival: intent?.probeArrival === true,
      initialReferenceRecordId: typeof intent?.recordId === 'string' ? intent.recordId : undefined,
      canKuiperObserve: explorationEnabled,
      onKuiperFlightTarget: flight && !captureMode ? () => {
        explorationReturnFocus = document.getElementById('viewport');
        closeExploration(); selectArrokoth();
      } : undefined,
      kuiperFlight: intent?.activityId === 'kuiper-journal' ? {
        photoIds: kuiperNavigation.state.travelMode === 'warp' ? kuiperNavigation.state.observationRecordIds : kuiperNavigation.state.voyageRecordIds, travelMode: kuiperNavigation.state.travelMode, completed: kuiperNavigation.state.completed, persistent: kuiperNavigation.state.persistent,
        onConclusion: (ids, persistent) => kuiperNavigation.complete(ids, persistent),
        onRecordRetry: (record, persistent) => kuiperNavigation.recordPhoto(record, persistent),
      } : undefined,
      onBeltArchive: !captureMode && import.meta.env.VITE_NASA_REMASTER_ENABLED !== '0' &&
        intent?.activityId?.startsWith('belt-') ? bodyId => {
          const trigger = launcher instanceof HTMLElement && launcher.isConnected ? launcher : document.getElementById('exploration-open');
          closeExploration();
          void launchRemaster(trigger, bodyId);
        } : undefined,
      onBack: closeExploration,
      onFirstViewReady: stage?.ready,
      onFirstViewError: stage?.fail,
    });
  } catch (error) {
    if (stage) { stage.fail(error); return; }
    console.warn('탐사 장비 준비 실패', error);
    if (explorationActive) closeExploration();
    showStatus('탐사 장비를 준비하지 못했습니다. 다시 시도해 주세요.');
  } finally {
    // An old import may settle after cancellation and a later ordinary entry.
    if (!stage || stage === stagedSurvey) {
      explorationLoading = false;
      if (kuiperPauses.has('exploration-load')) pauseKuiper('exploration-load', false);
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }
}

async function openNativeRulebook(trigger, requestedSection) {
  if (kuiperPauses.has('earth-ascent') || kuiperPauses.has('escort') || kuiperPauses.has('warp') || (kuiperPauses.has('phobos-dialog') || kuiperPauses.has('deimos-dialog'))) return;
  if (!exploring || nativeRulebookActive || explorationActive || explorationLoading || captureMode) return;
  nativeRulebookActive = true;
  updateTravelPauses(performance.now());
  hideHabitable();
  const openedAt = performance.now();
  shipUI?.clearInput();
  audio.suspend();
  renderer.setAnimationLoop(null);
  trigger.setAttribute('aria-busy', 'true');
  for (const id of ['experience', 'ui']) document.getElementById(id).inert = true;
  const resume = () => {
    if (!nativeRulebookActive) return;
    nativeRulebookActive = false;
    for (const id of ['experience', 'ui']) document.getElementById(id).inert = false;
    trigger.removeAttribute('aria-busy');
    if (camAnim) camAnim.t0 += performance.now() - openedAt;
    resetFrameClock();
    if (exploring && !contextLost && !captureMode) renderer.setAnimationLoop(frame);
  };
  try {
    const { openRulebook } = await loadRulebook();
    if (!openRulebook({
      returnFocus: trigger, onClose: resume, onCoach: coach.start,
      sectionId: requestedSection ?? (kuiperNavigation.state.active || (warpAtEntry && kuiperNavigation.state.travelMode === 'warp')
        ? 'kuiper-navigation' : currentId === 'deimos' || flight?.targetId === 'deimos' ? 'deimos' : currentId === 'phobos' || flight?.targetId === 'phobos' ? 'phobos' : undefined),
    })) resume();
  } catch (error) {
    console.warn('롤북 준비 실패', error);
    resume();
    showStatus('롤북을 준비하지 못했어요. 다시 눌러 주세요.');
    trigger.focus({ preventScroll: true });
  }
}

function closeExploration() {
  if (!explorationActive) return;
  try { explorationCleanup?.(); }
  finally {
    explorationCleanup = null;
    document.getElementById('exploration-host').hidden = true;
    document.body.classList.remove('survey-active');
    for (const id of ['experience', 'ui']) document.getElementById(id).inert = false;
    explorationActive = false;
    shipView?.startAssets();
    const now = performance.now();
    updateTravelPauses(now);
    if (travel.active) travelLayoutDirty = true;
    if (camAnim) camAnim.t0 += now - explorationStart;
    last = now;
    resetMotionSamples = true;
    flight?.resetSamples();
    shipUI?.clearInput();
    invalidateScene();
    if (explorationNeedsResize) {
      explorationNeedsResize = false;
      window.dispatchEvent(new Event('resize'));
    }
    if (audioReady) audioEvents.prime(audioSnapshot());
    if (!document.hidden && !contextLost) audio.resume();
    if (exploring && !contextLost && !captureMode) renderer.setAnimationLoop(frame);
    scheduleInitialMoonDetail();
    const previous = explorationReturnFocus;
    explorationReturnFocus = null;
    const restore = previous instanceof HTMLElement && previous.isConnected && previous !== document.body
      ? previous : document.getElementById('exploration-open');
    // Native focus can become available one frame after the React host is
    // removed and the original canvas is visible again.
    let attempts = 0;
    const restoreOrigin = () => {
      if (explorationActive || !restore.isConnected) return;
      const active = document.activeElement;
      if (active && active !== document.body && active !== document.documentElement &&
          active !== restore && active.id !== 'viewport') return;
      restore.focus({ preventScroll: true });
      if (document.activeElement !== restore && ++attempts < 60) requestAnimationFrame(restoreOrigin);
    };
    requestAnimationFrame(restoreOrigin);
  }
}

function frameDistance(radius, fill) {
  const vf = THREE.MathUtils.degToRad(camera.fov / 2);
  const hf = Math.atan(Math.tan(vf) * camera.aspect);
  const f = Math.min(vf, hf);
  return radius / (Math.tan(f) * fill);
}
function camOffset(dirKey, d, p, up = new THREE.Vector3(0, 1, 0)) {
  // 太阳位于原点时方向退化，使用固定观景方向
  const toSun = p.lengthSq() < 1e-9
    ? new THREE.Vector3(0.55, 0.38, 0.74).normalize()
    : p.clone().negate().normalize();
  up = up.clone();
  const side = new THREE.Vector3().crossVectors(up, toSun).normalize();
  switch (dirKey) {
    case 'lit': return toSun.multiplyScalar(d * 0.9).add(up.multiplyScalar(d * 0.28)).add(side.multiplyScalar(d * 0.22));
    case 'terminator': return toSun.multiplyScalar(d * 0.3).add(side.multiplyScalar(d * 0.92)).add(up.multiplyScalar(d * 0.22));
    case 'polar': return up.multiplyScalar(d * 0.95).add(side.multiplyScalar(d * 0.3)).add(toSun.multiplyScalar(d * 0.1));
    case 'limb': return side.multiplyScalar(d * 0.95).add(up.multiplyScalar(d * 0.10)).add(toSun.multiplyScalar(d * 0.15));
    case 'nightside': return toSun.multiplyScalar(-d * 0.85).add(side.multiplyScalar(d * 0.4)).add(up.multiplyScalar(d * 0.25));
    case 'south-lit': return toSun.multiplyScalar(d * 0.84).add(up.multiplyScalar(-d * 0.36)).add(side.multiplyScalar(d * 0.2));
    case 'detail': return toSun.multiplyScalar(d * 0.55).add(side.multiplyScalar(d * 0.7)).add(up.multiplyScalar(d * 0.35));
    default: return toSun.multiplyScalar(d * 0.62).add(side.multiplyScalar(d * 0.66)).add(up.multiplyScalar(d * 0.34));
  }
}
function focusPoint(node = focused?.node, localTarget = focused?.localTarget) {
  if (localTarget) return node.body.localToWorld(localTarget.clone());
  return node.body.getWorldPosition(new THREE.Vector3());
}
function isNeptuneRingView() {
  return !isFlightView() && !!focused?.neptunePreset;
}
function isSaturnRingCloseView() {
  return !isFlightView() && !!focused?.saturnClose;
}
function observationViewRect() {
  const mobile = innerWidth <= 720;
  const topbar = document.querySelector('.topbar').getBoundingClientRect();
  const views = document.getElementById('ship-views');
  const selectorRect = selector.getBoundingClientRect();
  const caption = document.querySelector('.caption').getBoundingClientRect();
  const toolbar = document.getElementById('time-toolbar').getBoundingClientRect();
  let top = topbar.bottom + 12;
  if (!views.hidden) top = Math.max(top, views.getBoundingClientRect().bottom + 12);
  if (mobile && !selector.classList.contains('hidden')) top = Math.max(top, selectorRect.bottom + 12);
  const left = mobile || selector.classList.contains('hidden') ? 16 : Math.max(16, selectorRect.right + 16);
  const right = innerWidth - (panelMode && !mobile ? panel.offsetWidth + 16 : 16);
  const bottom = toolbar.height ? Math.min(toolbar.top - 12, innerHeight - 16) : innerHeight - 16;
  const aboveCaption = { left, top, right, bottom: Math.min(bottom, caption.top - 12) };
  const besideCaption = { left: Math.max(left, caption.right + 16), top, right, bottom };
  const available = [aboveCaption, besideCaption].filter(rect => rect.right - rect.left >= 40 && rect.bottom - rect.top >= 40);
  return available.sort((a, b) => Math.min(b.right - b.left, b.bottom - b.top)
    - Math.min(a.right - a.left, a.bottom - a.top))[0]
    ?? { left, top, right: Math.max(left + 40, right), bottom: Math.max(top + 40, bottom) };
}
function fitNeptuneObservation(preset, preserve = false) {
  document.body.classList.add('neptune-ring-view');
  neptuneSafeRect = observationViewRect();
  const localOffset = preserve ? focused.localOffset ?? neptuneRings.frame.worldToLocal(camera.position.clone())
    .sub(focused.localTarget) : undefined;
  const pose = fitNeptuneView({ camera, frame: neptuneRings.frame, radius: nodes.neptune.cfg.R * K,
    preset, safeRect: neptuneSafeRect, viewportWidth: innerWidth, viewportHeight: innerHeight,
    localOffset, preserveDistance: preserve });
  focused.localTarget = pose.localTarget;
  focused.prev.copy(focusPoint());
  controls.minDistance = pose.minDistance;
  flyCamTo(pose.worldPosition, pose.worldTarget, preserve ? (camAnim ? 500 : 0) : 850);
}
function fitSaturnObservation(preserve = false) {
  document.body.classList.add('saturn-ring-close-view');
  saturnSafeRect = observationViewRect();
  const frame = nodes.saturn.tiltG;
  const localOffset = preserve ? focused.localOffset ?? frame.worldToLocal(camera.position.clone())
    .sub(focused.localTarget) : undefined;
  const pose = createSaturnRingPose({ camera, frame, radius: nodes.saturn.cfg.R * K,
    safeRect: saturnSafeRect, viewportWidth: innerWidth, viewportHeight: innerHeight,
    localTarget: focused.localTarget, localOffset });
  focused.localTarget = pose.localTarget;
  focused.prev.copy(focusPoint());
  focused.saturnEye = pose.localEye.clone();
  controls.minDistance = pose.minDistance;
  controls.maxDistance = pose.maxDistance;
  flyCamTo(pose.worldPosition, pose.worldTarget, 0);
}
function guardSaturnCamera() {
  if (!isSaturnRingCloseView()) return;
  const pose = constrainSaturnRingCamera({ camera, frame: nodes.saturn.tiltG,
    radius: nodes.saturn.cfg.R * K, localTarget: focused.localTarget,
    previousLocalEye: focused.saturnEye });
  focused.saturnEye.copy(pose.localEye);
  if (!focused.localOffset) focused.localOffset = pose.localOffset.clone();
  else focused.localOffset.copy(pose.localOffset);
}
function refitObservationViews() {
  if (travel.active && !travelSpecial) {
    if (travel.state.phase !== 'preparing') travelLayoutDirty = true;
    return;
  }
  if (realSkyReturn) { if (realSkyReturn.ready) realSkyObservation.fit(); return; }
  if (europaObservation?.active) { europaObservation.fit(true); return; }
  if (cometObservation?.active) { fitCometObservation(true); return; }
  if (enceladusObservation?.active) fitEnceladusObservation(true);
  else if (magnetosphereState.active) fitMagnetosphere(true);
  else if (isNeptuneRingView()) fitNeptuneObservation(focused.neptunePreset, true);
  else if (isSaturnRingCloseView()) fitSaturnObservation(true);
}
function updateNeptuneVisuals(view) {
  const visible = movingTravel() || !currentId || currentId === 'neptune' || isFlightView() || windState.overviewActive;
  neptuneRings.update(view, innerHeight, { visible: visible && isInView(nodes.neptune.body) });
}
function updateJupiterSystem(view) {
  jupiterSystemFlight.update({ camera: view, spinSeconds: simSpin, quiet: Boolean(europaObservation?.active) });
  const line = document.getElementById('jupiter-system-status');
  if (!line) return;
  const { active, casting, eclipsed } = jupiterSystemFlight.status();
  const key = active && jovianToggles.guides ? casting.join() + '|' + eclipsed.join() : 'off';
  if (line.dataset.statusKey === key) return;
  line.dataset.statusKey = key;
  const names = ids => ids.map(id => nodes[id].cfg.cn).join(', ') || '없음';
  line.textContent = key === 'off' ? '' : `구름 위에 그림자를 드리운 위성 · ${names(casting)} / 목성의 그림자 속 · ${names(eclipsed)}`;
}
function toggleJovian(button) {
  const key = button.dataset.jovianToggle;
  const [label, apply] = JOVIAN_TOGGLE[key];
  jovianToggles[key] = !jovianToggles[key];
  apply(jovianToggles[key]);
  button.setAttribute('aria-pressed', String(jovianToggles[key]));
  button.textContent = `${label} · ${jovianToggles[key] ? '켜짐' : '꺼짐'}`;
  invalidateScene();
  switchCue();
  if (captureMode) window.__render();
}
function updateSaturnVisuals(view) {
  if (!saturnDetail) return;
  try {
    const visible = movingTravel() || !currentId || currentId === 'saturn' || isFlightView() || windState.overviewActive;
    saturnDetail.update({ camera: view, shipPosition: isFlightView() ? flight.position : null,
      time: simOrbit, visible: visible && isInView(nodes.saturn.ring), height: innerHeight,
      pixelRatio: renderer.getPixelRatio(), mobile: isMobile || innerWidth <= 720, quality });
  } catch (error) {
    console.warn('토성 고리의 근접 표시를 정리했습니다.', error);
    nodes.saturn.ring.userData.detailMask.set({ detail: 0 });
    saturnDetail.dispose();
    saturnDetail = null;
    invalidateScene();
  }
}
function safeViewDistance(radius) {
  const side = innerWidth > 720 ? Math.max(180, panelMode ? panel.getBoundingClientRect().width + 20 : 180) : 16;
  const width = Math.max(innerWidth * .3, innerWidth - 2 * side);
  let height = Math.max(innerHeight * .4, innerHeight - 170);
  if (focused?.pair && innerWidth <= 720) {
    document.body.classList.add('pluto-pair-view');
    const top = 110;
    const bottom = Math.min(innerHeight - 170, document.querySelector('.caption').getBoundingClientRect().top - 20);
    height = Math.max(100, bottom - top);
    camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight / 2 - (top + bottom) / 2, innerWidth, innerHeight);
  } else camera.clearViewOffset();
  const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const angle = Math.atan(Math.min(tangent * height / innerHeight, tangent * camera.aspect * width / innerWidth));
  return radius / Math.sin(angle) * 1.15;
}
function flyCamTo(pos, target, ms = 850) {
  const now = performance.now();
  const anchor = focused ? focused.node : null;
  const offVec = anchor ? pos.clone().sub(focusPoint(anchor)) : pos.clone();
  const anchorLocalOffset = focused?.localTarget
    ? anchor.body.worldToLocal(pos.clone()).sub(focused.localTarget) : null;
  if (focused) focused.localOffset = anchorLocalOffset;
  if (captureMode || reduceMotion || ms <= 0) {
    camAnim = null;
    followHold = false;
    camera.position.copy(pos);
    controls.target.copy(target);
    if (focused) focused.prev.copy(focusPoint());
    return;
  }
  followHold = true;
  camAnim = {
    t0: now, dur: ms,
    fromPos: camera.position.clone(),
    fromTgt: controls.target.clone(),
    offVec, anchorNode: anchor, anchorLocalTarget: focused?.localTarget, anchorLocalOffset,
    staticPos: anchor ? null : pos.clone(),
    staticTgt: anchor ? null : target.clone(),
  };
}
let travelPointerStart = null;
renderer.domElement.addEventListener('pointerdown', event => {
  if (!travelOwnsCamera()) return;
  travelPointerStart = {x:event.clientX,y:event.clientY,id:event.pointerId};
  if (event.pointerType === 'touch' && !event.isPrimary) freeTravelCamera();
},true);
renderer.domElement.addEventListener('pointermove', event => {
  if (!travelOwnsCamera() || !travelPointerStart || travelPointerStart.id !== event.pointerId) return;
  if (Math.hypot(event.clientX-travelPointerStart.x,event.clientY-travelPointerStart.y) > 5) {
    freeTravelCamera();
    // OrbitControls sees a fresh down only after motion intent is established.
    renderer.domElement.dispatchEvent(new PointerEvent('pointerdown',{pointerId:event.pointerId, pointerType:event.pointerType,
      clientX:event.clientX,clientY:event.clientY,button:0,buttons:event.buttons,bubbles:true,isPrimary:event.isPrimary}));
    travelPointerStart = null;
  }
},true);
for (const type of ['pointerup','pointercancel']) window.addEventListener(type,()=>{travelPointerStart=null;},true);
renderer.domElement.addEventListener('wheel',()=>{ if (travelOwnsCamera()) freeTravelCamera(); },{capture:true,passive:true});
controls.addEventListener('start', () => {
  if (europaObservation?.active) { europaObservation.controlStart(); return; }
  if (travel.active && !travelSpecial && travel.state.phase === 'tracking') travelManualTracking = true;
  if (focused?.localTarget) focused.localOffset = null;
  camAnim = null;
  followHold = false;
});

controls.addEventListener('end', () => {
  if (europaObservation?.active) { europaObservation.controlChange(); return; }
  if (focused?.localTarget) {
    focused.localOffset = focused.node.body.worldToLocal(camera.position.clone()).sub(focused.localTarget);
  }
});
controls.addEventListener('change', () => {
  guardSaturnCamera();
  if (europaObservation?.active) europaObservation.controlChange();
});

/* ================= 选择 / 总览 ================= */
let nextEventCleanup, nextEventRequest = 0;
const nextEventButton = document.createElement('button');
nextEventButton.type = 'button';
nextEventButton.id = 'solar-next-event';
nextEventButton.hidden = true;
document.getElementById('native-card-actions').append(nextEventButton);
function syncNextEvent(show) {
  if (show === !nextEventButton.hidden) return;
  nextEventButton.hidden = !show;
  const token = ++nextEventRequest;
  nextEventCleanup?.();
  nextEventCleanup = undefined;
  if (show) {
    nextEventButton.textContent = '다음 사건 불러오는 중…';
    import('./real-orbits/event-ui.js').then(({mountNextEvent}) => {
      if (nextEventRequest === token) nextEventCleanup = mountNextEvent(nextEventButton);
    }).catch(() => { if (nextEventRequest === token) nextEventButton.hidden = true; });
  }
}
let currentId = null;
let currentHl = null;
const selectHooks = [];
function onSelection(fn) { selectHooks.push(fn); }
function notifySelection(cfg, preset) {
  if (surfaceOwner && surfaceOwner !== cfg?.id) restoreSurface();
  for (const fn of selectHooks) fn(cfg, preset); }

function setSolo(id) {
  if (surfaceOwner && (surfaceOwner !== id || windState.overviewActive)) restoreSurface();
  invalidateScene();
  void requestEuropaQuality();
  cometRoot.visible = !cometObservation?.active && (!id || id === 'comet' || isFlightView() || windState.overviewActive);
  if (cometObservation?.active) return;
  if (windState.overviewActive) id = null;
  const wideView = isFlightView() || windState.overviewActive;
  document.body.classList.toggle('pluto-pair-view', !wideView && !!focused?.pair);
  document.body.classList.toggle('neptune-ring-view', isNeptuneRingView());
  document.body.classList.toggle('saturn-ring-close-view', isSaturnRingCloseView());
  if (europaObservation?.active || enceladusObservation?.active) {
    // These exhibits own their projection offset.
  } else if (isNeptuneRingView()) {
    neptuneSafeRect = observationViewRect();
    applyNeptuneViewOffset(camera, neptuneSafeRect, innerWidth, innerHeight);
  } else if (isSaturnRingCloseView()) {
    saturnSafeRect = observationViewRect();
    applyNeptuneViewOffset(camera, saturnSafeRect, innerWidth, innerHeight);
  } else if (travel.active && !travelSpecial && travel.state.phase === 'tracking' && !wideView) {
    // The fitted principal point remains owned by the observation framer.
  } else if (wideView || !focused?.pair || innerWidth > 720) camera.clearViewOffset();
  else safeViewDistance((PLUTO_CONFIG.separation + PLUTO_CONFIG.plutoRadius + PLUTO_CONFIG.charonRadius) / 2);
  const isMoon = id === 'moon' && !wideView;
  for (const [k, n] of Object.entries(nodes)) {
    if (k === 'sun') continue;
    const keep = !id || (k === id) || (k === nodes[id]?.cfg.of) || (n.cfg.of && (k === id || n.cfg.of === id));
    if (n.orbit) n.orbit.visible = wideView || keep;
    if (n.cfg.system === 'pluto-charon') n.body.visible = wideView || !id || ['pluto', 'charon'].includes(id);
  }
  for (const ol of orbitLines) ol.visible = (!id || wideView) && showOrbits;
  asteroidBeltFlight.setVisible(!id || wideView);
  sunMesh.visible = wideView || !isMoon;
  sunGlow.visible = wideView || !isMoon;
  labLayer.style.display = id && !wideView && !focused?.pair ? 'none' : '';
  sunLight.intensity = isMoon ? 140 : 500;
  ambient.intensity = isMoon ? 0.07 : 0.16;
}

function changeView(mode, immediate = false, alignFree = true, keepWindOverview = false) {
  if (travel.active && !travelInternal && (!travelSpecial || mode !== 4)) {
    if (mode !== 4) { endTravel('view',mode); return; }
    if (alignFree) { skipTravel(); return; }
    handTravelToExhibit();
  }

  endRealSkyObservation(false);
  let europaSaved = null;
  if (europaObservation?.active) {
    europaSaved = endEuropaObservation(false);
    if (mode === 4 && currentId && !isFlightView()) observeBody(bodyNode(currentId));
  }
  if (cometObservation?.active) {
    endCometObservation(false);
    if (mode === 4 && currentId && !isFlightView()) observeBody(bodyNode(currentId));
  }
  if (enceladusObservation?.active) {
    endEnceladusObservation(false);
    if (mode === 4 && currentId && !isFlightView()) observeBody(bodyNode(currentId));
  }
  if (magnetosphereState.active) endMagnetosphere(false);
  const leavingWindOverview = windState.overviewActive && !keepWindOverview;
  if (leavingWindOverview) {
    windState.overviewActive = false;
    if (mode === 4 && currentId) observeBody(bodyNode(currentId));
    invalidateScene();
    syncWindUI();
    setNavStates();
  }
  if (!shipView || shipView.mode === mode) {
    if (leavingWindOverview) setSolo(currentId);
    return;
  }
  shipUI.clearInput();
  flight.setParked(mode === 4);
  if (europaSaved?.shipVelocity && mode !== 4 && !flight.anchorId) flight.velocity.copy(europaSaved.shipVelocity);
  shipView.setMode(mode, performance.now(), immediate);
  if (mode !== 4) lastFlightMode = mode;
  if (mode === 4 && alignFree && currentId && focused?.node.cfg.id !== currentId) {
    observeBody(bodyNode(currentId));
  }
  controls.enabled = mode === 4;
  if (!travelOwnsCamera()) setSolo(currentId);
  shipUI.update(mode, shipView.cockpitFov);
  setNavStates();
  if (mode === 4 && alignFree) refitObservationViews();
  syncAudioEvents();
}

function resumeManualDirection(repeat) {
  if (isShowcaseActive()) return false;
  if (realSkyReturn || habitableUI?.isDialogOpen()) return false;
  if (!exploring || captureMode || !flight || !shipView || contextLost || document.hidden ||
      explorationActive || explorationLoading || nativeRulebookActive || remasterActive) return false;
  // Navigation dialogs can be cancelled without losing any observation data.
  // Photo previews/save operations and the separate lesson screens own their keys.
  if ([...kuiperPauses].some(reason => reason !== 'map' && reason !== 'warp') ||
      document.querySelector('dialog[open]:not(#kuiper-navigation-map):not(#kuiper-warp-dialog)')) return false;
  if (repeat) return kuiperPauses.size === 0;

  if (kuiperPauses.has('warp')) warpUI?.close();
  if (kuiperPauses.has('map')) kuiperUI?.closeMap();
  if (kuiperPauses.size) return false;

  if (travel.active) {
    endTravel('direction');
    if (!isFlightView()) return false;
  }
  const leavingObservation = shipView.mode === 4 || focused || camAnim || currentHl || observationKey || phobosReading || deimosReading ||
    windState.overviewActive || magnetosphereState.active || europaObservation?.active ||
    cometObservation?.active || enceladusObservation?.active;
  if (leavingObservation) {
    changeView(shipView.mode === 4 ? lastFlightMode : shipView.mode, true, false);
    // Keep the actual navigation target. The observation camera may have been
    // looking at a different body or highlight without retargeting the ship.
    const target = flight.targetId;
    phobosReading = deimosReading = false;
    const selectionChanged = currentId !== target;
    currentId = target;
    currentHl = null; observationKey = null;
    focused = null; camAnim = null; followHold = false;
    setSolo(currentId);
    if (selectionChanged) {
      const cfg = currentId ? bodyNode(currentId)?.cfg : null;
      syncUI(cfg);
      notifySelection(cfg);
    } else {
      for (const button of panelBody.querySelectorAll('[data-hl][aria-pressed="true"]')) button.setAttribute('aria-pressed', 'false');
      setNavStates();
    }
    syncWindUI();
  }

  if (panelMode) closePanel();
  if (!selector.classList.contains('hidden')) setSelectorOpen(false);
  if (document.body.classList.contains('flight-tools-open')) setTimeOpen(false);
  if (nativeMenu.open) nativeMenu.open = false;
  if (document.querySelector('#kbd-help.show')) document.querySelector('#kbd-help [aria-label="조작법 닫기"]')?.click();
  if (document.querySelector('#wind-explanation:not([hidden])')) document.getElementById('wind-explanation-toggle')?.click();
  shipUI.closeChoices();
  if (kuiperBrake) kuiperUI?.clearInput();
  if (document.activeElement?.id !== 'viewport') focusFlight();
  return true;
}

function zoomCockpit(factor) {
  if (shipView?.mode !== 1) return;
  shipView.zoomBy(factor);
  shipUI.update(1, shipView.cockpitFov);
}

function useOriginalView(error) {
  if (travel.active) clearTravelSession('flight-unavailable');
  console.warn('우주선 시점 초기화 또는 갱신 실패', error);
  shipUI?.clearInput();
  warpController?.interrupt(); warpUI?.dispose();
  cinematic?.dispose(); cinematic = null;
  warpUI = warpController = null; warpPauseAt = null; warpAtEntry = false; warpPreviewEntry = null;
  phobosOptics?.dispose(); phobosOptics = null; phobosBrake = false; phobosWasActive = false;
  deimosOptics?.dispose(); deimosOptics = null; deimosBrake = false; deimosWasActive = false;
  kuiperNavigation.cancel(); kuiperOptics?.dispose(); kuiperUI?.dispose(); kuiperWorld?.dispose();
  kuiperOptics = null; kuiperUI = null; kuiperWorld = null; kuiperPauses.clear();
  if (currentId === 'arrokoth') { currentId = null; focused = null; syncUI(null); }
  if (flightBodies.unregister('arrokoth')) {
    NAV_ORDER.splice(NAV_ORDER.indexOf('arrokoth'), 1);
    document.getElementById('kuiper-nav-group')?.remove();
    planetList.querySelector('[data-id=arrokoth]')?.remove();
    arrokothNode = null;
  }
  flightHUD?.dispose();
  flightHUD = null;
  shipView?.dispose();
  shipUI?.setVisible(false);
  shipView = null;
  flight = null;
  controls.enabled = true;
  setSolo(currentId);
  if (currentId && nodes[currentId]) observeBody(bodyNode(currentId));
  audio.setThrust({});
  if (audioReady) audioEvents.prime(audioSnapshot());
}

function startShipViews() {
  try {
    flight = createFlight({ reduceMotion });
    flight.spawn(flightBodies.sample(playing && orbitPlaying ? timeScale : 0));
    shipView = createShipView({ scene, camera, reduceMotion, deferAssets: true, onChange: invalidateScene,
      cameraArmFraction: (eye, end) => flight.cameraArmFraction(eye, end),
    });
    shipView.update(performance.now(), flight);
    shipUI = createShipUI({
      canvas: renderer.domElement, setMode: changeView, zoomBy: zoomCockpit,
      getMode: () => shipView?.mode ?? 4,
      getMaxFov: () => shipView?.maxFov ?? 65,
      onInputCleared: () => { shipView?.clearThrust(); kuiperUI?.clearInput(); phobosOptics?.clearInput(); deimosOptics?.clearInput(); },
      onManualDirection: resumeManualDirection,
      resetZoom() {
        if (shipView?.mode !== 1) return;
        shipView.resetZoom();
        shipUI.update(1, shipView.cockpitFov);
      },
    });
    flightHUD = createFlightHUD({ onLand: landOnTarget, onProbe: explorationEnabled ? sendProbe : undefined, onMission: explorationEnabled && !captureMode ? () => void openCometEscort() : undefined, onObserve: () => {
      flight?.toggleObserve();
      shipView?.clearTrail();
      // The cockpit loads its near exterior only on demand. Warm the shared
      // hull and its attached optical pod while the Moon is being followed.
      if (landingCardForFlight({targetId:flight?.targetId,anchorId:flight?.anchorId,mode:shipView.mode,explorationEnabled})?.vehicle === 'ship') void Promise.resolve(shipView.requestExterior()).catch(() => {});
      syncAudioEvents();
    } });
    if (!captureMode) {
      kuiperWorld = createKuiperFlightWorld({scene, invalidate: invalidateScene, captureMode});
      kuiperUI = createKuiperFlightUI({
        onProfileChange: profile => flight?.setSpeedProfile(profile),
        onBrakeChange: active => { kuiperBrake = active; },
        onPauseChange: paused => pauseKuiper('map', paused),
        onJournal: explorationEnabled ? openKuiperJournal : undefined,
        onRetryModel: () => kuiperWorld?.retry(),
        onFocusFlight: focusFlight,
      });
      createWarpControls();
    }
    changeView(1, true);
    select('moon', undefined, { deferDetail: true });
    needsInitialMoonDetail = true;
    shipUI.setVisible(true);
  } catch (error) {
    useOriginalView(error);
  }
}

function observeBody(n, preset) {
  camera.clearViewOffset();
  if (n.cfg.id === 'arrokoth') {
    focused = { node: n, prev: n.body.getWorldPosition(new THREE.Vector3()) };
    const target = focusPoint();
    const radius = flightBodies.byId.get('arrokoth').radius;
    controls.minDistance = radius + camera.near * 2;
    controls.maxDistance = 300;
    const direction = camera.position.clone().sub(target);
    if (direction.lengthSq() < 1e-9) direction.set(1, .3, 1);
    flyCamTo(target.clone().addScaledVector(direction.normalize(), frameDistance(radius, .6)), target);
    return;
  }
  if (n.cfg.type === 'comet') {
    const radius = COMET_CONFIG.radius;
    focused = { node: n, prev: n.body.getWorldPosition(new THREE.Vector3()) };
    controls.minDistance = radius + camera.near * 2;
    controls.maxDistance = 300;
    const target = focusPoint();
    const direction = target.clone().negate().normalize().multiplyScalar(.7)
      .addScaledVector(new THREE.Vector3(0, 1, 0), .5).normalize();
    const distance = frameDistance(radius * (preset === 'comet-nucleus' ? 1.3 : 2), .65);
    flyCamTo(target.clone().addScaledVector(direction, distance), target);
    return;
  }
  focused = { node: n, prev: n.body.getWorldPosition(new THREE.Vector3()) };
  controls.minDistance = .01;
  controls.maxDistance = 300;
  if (n.cfg.id === 'saturn' && preset === 'saturn-ring-close') {
    focused = { node: { cfg: n.cfg, body: n.tiltG }, prev: new THREE.Vector3(), saturnClose: true };
    fitSaturnObservation();
    return;
  }
  if (n.cfg.id === 'neptune' && ['neptune-rings', 'neptune-adams'].includes(preset)) {
    focused = { node: neptuneRingNode, prev: new THREE.Vector3(), neptunePreset: preset };
    fitNeptuneObservation(preset);
    return;
  }
  if (n.cfg.system === 'pluto-charon') {
    const radius = n.cfg.R * K;
    if (preset === 'pair') {
      pairNode.cfg = n.cfg;
      const extent = (PLUTO_CONFIG.separation + PLUTO_CONFIG.plutoRadius + PLUTO_CONFIG.charonRadius) / 2;
      focused = { node: pairNode, prev: pairAnchor.position.clone(), localTarget: new THREE.Vector3(), pair: true };
      controls.minDistance = extent * 1.05;
      const offset = new THREE.Vector3(.3, 1, .4).normalize().multiplyScalar(safeViewDistance(extent));
      const target = focusPoint();
      flyCamTo(pairAnchor.localToWorld(offset), target);
      return;
    }
    const heart = n.cfg.id === 'pluto' && preset === 'heart';
    const direction = heart ? PLUTO_LANDMARKS.heartLocal.clone() : new THREE.Vector3(0, .45, 1).normalize();
    const localTarget = heart ? direction.clone().multiplyScalar(radius) : new THREE.Vector3();
    focused.localTarget = localTarget;
    focused.prev.copy(focusPoint());
    controls.minDistance = heart ? radius * 2.1 : Math.max(radius * 1.1, radius + camera.near * 2);
    const distance = frameDistance(radius * (heart ? .85 : 1.04), .65);
    const eye = localTarget.clone().addScaledVector(direction, distance);
    flyCamTo(n.body.localToWorld(eye), focusPoint());
    return;
  }
  if (n.cfg.id === 'sun' && ['prominence', 'activity'].includes(preset)) {
    const region = solarActivity.regions[0];
    const radius = n.cfg.R * K;
    const localTarget = preset === 'prominence'
      ? prominencePoint(region, 0.5, radius)
      : region.centerDir.clone().multiplyScalar(radius);
    focused.localTarget = localTarget;
    const target = focusPoint();
    focused.prev.copy(target);
    const normal = region.centerDir.clone().transformDirection(sunMesh.matrixWorld);
    const tangent = region.footpointDirs[1].clone().sub(region.footpointDirs[0])
      .transformDirection(sunMesh.matrixWorld);
    const side = new THREE.Vector3().crossVectors(tangent, normal).normalize();
    const distance = frameDistance(radius * 0.5, 0.55);
    const direction = preset === 'prominence'
      ? side.multiplyScalar(0.9).addScaledVector(normal, 0.45).normalize()
      : normal;
    flyCamTo(target.clone().addScaledVector(direction, distance), target);
    return;
  }
  // 太阳用带黑边的远景构图（0.45 填充），避免"身处太阳中心"的压迫感
  const fill = n.cfg.id === 'sun' ? 0.45 : (n.cfg.id === 'moon' ? 0.78 : 0.7);
  const d = frameDistance(boundingRadius(n.cfg), fill);
  const p = n.body.getWorldPosition(new THREE.Vector3());
  const off = camOffset(preset || 'default', d, p,
    n.cfg.id === 'mars' && preset === 'polar' ? marsAxis.axisWorld() : undefined);
  flyCamTo(p.clone().add(off), p);
}

let phobosReading = false, deimosReading = false;
function selectMarsMoonTarget(id) {
  if (travel.active && !travelInternal) endTravel('navigate',null,flight?.targetId === id);
  if (!flight || captureMode || !nodes[id] || kuiperPauses.size) return;
  if (id === 'phobos') phobosOpticsFailed = false;
  if (id === 'deimos') deimosOpticsFailed = false;
  suspendKuiper();
  const previousVelocity = flight.velocity.clone();
  flight.setTarget(id);
  flight.setSpeedProfile('precision');
  shipView?.setMaxFov(120);
  flight.velocity.copy(previousVelocity);
  phobosReading = deimosReading = false;
  currentId = id;
  currentHl = null;
  observationKey = null;
  clearStatus();
  syncUI(nodes[id].cfg);
  foldTargetCard(true);
  notifySelection(nodes[id].cfg);
  if (isFlightView()) focusFlight();
}
function selectPhobosTarget() { selectMarsMoonTarget('phobos'); }
function selectDeimosTarget() { selectMarsMoonTarget('deimos'); }
document.addEventListener('solar:phobos-target', selectPhobosTarget);
document.addEventListener('solar:deimos-target', selectDeimosTarget);

function select(id, preset, { deferDetail = false } = {}) {
  const remotePreset = travel.active && !!preset && !travelInternal;
  if (remotePreset) handTravelToExhibit();
  else if (travel.active && !travelInternal) clearTravelSession('direct-selection');

  if (id === 'comet' && preset === 'comet-today') return enterRealSkyObservation();
  endRealSkyObservation(false);
  if ((kuiperPauses.has('phobos-dialog') || kuiperPauses.has('deimos-dialog'))) return;
  if (['phobos', 'deimos'].includes(id) && flight && !captureMode) {
    phobosReading = id === 'phobos' && flight.targetId !== id;
    deimosReading = id === 'deimos' && flight.targetId !== id;
    currentId = id;
    currentHl = null;
    if (preset) {
      if (isFlightView()) changeView(4, false, false);
      observeBody(nodes[id], preset);
      setSolo(id);
    }
    syncUI(nodes[id].cfg);
    notifySelection(nodes[id].cfg, preset);
    if (remotePreset) syncTravelUI();
    return;
  }
  phobosReading = deimosReading = false;
  if (id === 'arrokoth') {
    if (!remotePreset) return selectArrokoth();
    currentId=id; currentHl=null; observationKey=null; observeBody(arrokothNode,preset); setSolo(id); syncUI(arrokothNode.cfg); syncTravelUI(); return;
  }
  delete statusEl.dataset.introNotice;
  const n = nodes[id];
  if (!n) return;
  if (!remotePreset) suspendKuiper();
  if (id === 'europa' && EUROPA_PRESETS.includes(preset)) return enterEuropaObservation(preset);
  if (id === 'comet' && preset === 'comet-tails') return enterCometObservation();
  if (cometObservation?.active) endCometObservation(false);
  if (id === 'enceladus' && Object.hasOwn(ENCELADUS_PRESETS, preset)) {
    return enterEnceladusObservation(ENCELADUS_PRESETS[preset]);
  }
  if (enceladusObservation?.active) endEnceladusObservation(false);
  if (europaObservation?.active) endEuropaObservation(false);
  if (magnetosphereState.active) endMagnetosphere(false);
  windState.overviewActive = false;
  const changed = currentId !== id || (preset && (isFlightView() || observationKey !== `${id}:${preset}`));
  return audioAction(() => {
    currentId = id;
    currentHl = null;
    observationKey = preset ? `${id}:${preset}` : null;
    if (!remotePreset) flight?.setTarget(id);
    if (preset && isFlightView()) changeView(4, false, false);
    if (!isFlightView()) observeBody(n, preset);
    setSolo(id);
    clearStatus();
    if (!deferDetail) applyQualityToBody(n.cfg);
    syncUI(n.cfg);
    notifySelection(n.cfg, preset);
    if (remotePreset) syncTravelUI();
    if (captureMode) renderStill(simOrbit);
  }, { preferredCue: preset ? (preset === 'pair' ? 'pair' : 'observation') : null, changed: Boolean(changed) });
}

function windOverviewExtent() {
  return PLUTO_CONFIG.semiMajorAxis * (1 + PLUTO_CONFIG.eccentricity) + .5;
}
function windOverviewRect() {
  const header = document.querySelector('.topbar').getBoundingClientRect();
  const list = selector.getBoundingClientRect();
  const views = document.getElementById('ship-views');
  const scan = document.getElementById('wind-controls');
  const toolbar = document.getElementById('time-toolbar').getBoundingClientRect();
  let top = header.bottom + 8;
  if (innerWidth <= 720 && !selector.classList.contains('hidden')) top = Math.max(top, list.bottom + 8);
  if (!views.hidden) top = Math.max(top, views.getBoundingClientRect().bottom + 8);
  if ((windState.enabled || magnetosphereState.active) && scan && !scan.hidden) top = Math.max(top, scan.getBoundingClientRect().bottom + 8);
  const bottom = Math.min(innerHeight - 16, toolbar.height ? toolbar.top - 12 : innerHeight - 16);
  return {
    left: innerWidth > 720 && !selector.classList.contains('hidden') ? list.right + 16 : 16,
    top: Math.min(top, bottom - 40), right: innerWidth - 16, bottom,
  };
}
function fitWindOverview(preserve = false) {
  if (preserve) {
    camAnim = null;
    followHold = false;
  }
  syncWindUI();
  windUI?.relayout();
  windOverviewSafeRect = habitable.enabled && habitableAvailable() ? habitableRect() : windOverviewRect();
  applyNeptuneViewOffset(camera, windOverviewSafeRect, innerWidth, innerHeight);
  const sunCenter = sunMesh.getWorldPosition(new THREE.Vector3());
  const center = preserve ? controls.target.clone() : sunCenter.clone();
  const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const width = Math.max(1, windOverviewSafeRect.right - windOverviewSafeRect.left);
  const height = Math.max(1, windOverviewSafeRect.bottom - windOverviewSafeRect.top);
  const angle = Math.atan(Math.min(tangent * height / innerHeight,
    tangent * camera.aspect * width / innerWidth));
  const extent = windOverviewExtent() + center.distanceTo(sunCenter);
  const distance = extent / Math.sin(angle) * 1.08;
  const direction = preserve
    ? camera.position.clone().sub(center).normalize()
    : new THREE.Vector3(0, 1, .4).normalize();
  const nextDistance = preserve ? Math.max(distance, camera.position.distanceTo(center)) : distance;
  controls.minDistance = .01;
  controls.maxDistance = Math.max(300, distance * 2);
  if (preserve) {
    camera.position.copy(center).addScaledVector(direction, nextDistance);
    controls.target.copy(center);
    camera.lookAt(center);
  } else flyCamTo(center.clone().addScaledVector(direction, nextDistance), center);
  invalidateScene();
}
function enterWindOverview() {
  if (!travel.active) suspendKuiper();
  return audioAction(() => {
    windState.overviewActive = true;
    if (isFlightView()) changeView(4, false, false, true);
    focused = null;
    setSolo(null);
    closePanel();
    fitWindOverview();
    syncWindUI();
    setNavStates();
    if (captureMode) renderStill(simOrbit);
  }, { preferredCue: 'switch', changed: !windState.overviewActive });
}
function overview() {
  const remote = travel.active;
  if (remote) {
    travel.free(); travelArrival = travelPlan = null; travelSpecial = true;
    controls.enabled = true;
    document.body.classList.remove('celestial-travel-moving');
    uranusTravelRings?.setVisible(false); restoreFreeLens(travel.state.origin);
  }
  endRealSkyObservation(false);
  if (!remote) suspendKuiper();
  if (europaObservation?.active) endEuropaObservation(false);
  if (cometObservation?.active) endCometObservation(false);
  if (enceladusObservation?.active) endEnceladusObservation(false);
  if (magnetosphereState.active) endMagnetosphere(false);
  if (windState.enabled || windState.overviewActive) { const result = enterWindOverview(); if (remote) { travelSpecial=false; syncTravelUI(); } return result; }
  const changed = !!currentId || isFlightView();
  return audioAction(() => {
    if (isFlightView()) changeView(4, false, false);
    if (!remote) flight?.setTarget(null);
    currentId = null;
    currentHl = null;
    observationKey = null;
    focused = null;
    setSolo(null);
    closePanel();
    controls.minDistance = .01;
    controls.maxDistance = 300;
    const extent = PLUTO_CONFIG.semiMajorAxis * (1 + PLUTO_CONFIG.eccentricity) + .5;
    const position = new THREE.Vector3(0, 6.5, 13.5).normalize().multiplyScalar(safeViewDistance(extent));
    if (habitable.enabled && habitableAvailable()) fitHabitableOverview();
    else flyCamTo(position, new THREE.Vector3());
    syncUI(null);
    notifySelection(null);
    if (remote) { travelSpecial = false; syncTravelUI(); }
    if (captureMode) renderStill(simOrbit);
  }, { preferredCue: 'switch', changed });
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
let captionTimer = 0;
function fadeCaption(fn) {
  const cap = document.querySelector('.caption');
  clearTimeout(captionTimer);
  if (captureMode || reduceMotion || travel.active || (celestialTravelEnabled && travelMotion.matches)) {
    cap.classList.remove('fading');
    fn();
    return;
  }
  cap.classList.add('fading');
  captionTimer = setTimeout(() => { fn(); cap.classList.remove('fading'); }, 190);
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
const NAV_ORDER = captureMode ? ORDER : flightBodies.nativeList.map(body => body.id);
const browseKinds = ['항성', '행성', '왜행성', '위성', '혜성'];
const moonDisclosures = new Map();

function chooseBody(id, source = 'list') {
  if (celestialTravelEnabled && flight && shipView) return requestBodyChoice(id,travelUI?.intent() ?? 'observe',source);
  setSelectorOpen(false);
  select(id);
  if (id !== 'arrokoth') navBodies.focus({ preventScroll: true });
}

function addBodyButton(parent, id) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.id = id;
  button.setAttribute('aria-pressed', 'false');
  const number = document.createElement('span');
  number.className = 'no';
  number.textContent = String(NAV_ORDER.indexOf(id) + 1).padStart(2, '0');
  const label = document.createElement('span');
  label.textContent = flightBodies.byId.get(id).name;
  button.append(number, label);
  button.onclick = () => chooseBody(id);
  parent.appendChild(button);
}

function addMoonGroup(parent, moons) {
  const toggle = document.createElement('button');
  const group = document.createElement('div');
  toggle.type = 'button';
  group.id = `moons-${parent.id}`;
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', `${parent.name}의 위성`);
  toggle.setAttribute('aria-controls', group.id);
  toggle.setAttribute('aria-label', `${parent.name}의 위성 ${moons.length}개`);
  const setOpen = open => {
    group.hidden = !open;
    group.style.display = open ? 'contents' : '';
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = `${open ? '▾' : '▸'} 위성 ${moons.length}개`;
  };
  toggle.onclick = () => setOpen(group.hidden);
  setOpen(false);
  for (const moon of moons) {
    addBodyButton(group, moon.id);
    moonDisclosures.set(moon.id, () => setOpen(true));
  }
  planetList.append(toggle, group);
}

{
  for (const gname of browseKinds) {
    const ids = BODIES.filter(cfg => (cfg.type === 'comet' ? '혜성' : cfg.kind) === gname
      && (cfg.type !== 'moon' || cfg.id === 'moon')).map(cfg => cfg.id);
    const gh = document.createElement('div');
    gh.className = 'group';
    gh.textContent = gname;
    planetList.appendChild(gh);
    for (const id of ids) {
      addBodyButton(planetList, id);
      if (captureMode && id !== 'pluto') continue;
      const moons = flightBodies.nativeList.filter(body => body.parentId === id && (!ORDER.includes(body.id) || body.id === 'charon'));
      if (moons.length) addMoonGroup(flightBodies.byId.get(id), moons);
    }
  }
}

const bodySearch = installBodySearch({
  selector, planetList, order: NAV_ORDER, byId: flightBodies.byId, choose: chooseBody,
});

const targetCard = document.querySelector('.caption');
const flightLight = captureMode ? null : createFlightLight({
  host: targetCard, bodies: flightBodies.byId, ship: () => flight, camera: activeCamera, reduced: reduceMotion,
  overview: () => !currentId && !isFlightView() && !windState.overviewActive && !realSkyReturn,
});
const cardFold = document.getElementById('native-card-fold');
function foldTargetCard(folded) {
  targetCard.classList.toggle('native-card-folded', folded);
  cardFold.setAttribute('aria-expanded', String(!folded));
  cardFold.textContent = folded ? '관측 펼치기' : '접기';
}
cardFold.onclick = () => { foldTargetCard(cardFold.getAttribute('aria-expanded') === 'true'); if (travel.active) travelLayoutDirty = true; };
if (celestialTravelEnabled) {
  try { uranusTravelRings = createUranusRings({radius:nodes.uranus.cfg.R*K,body:nodes.uranus.body}); }
  catch (error) { console.warn('천왕성 대표 고리를 준비하지 못했습니다.',error); }
  travelUI = createCelestialTravelUI({enabled:true,onSkip:skipTravel,onReturn:()=>endTravel('return'),
    onPrevious:()=>endTravel('previous'),onNucleus:()=>{
      if (travel.active && travel.state.phase === 'tracking' && travelBodyId() === 'comet') {
        select('comet','comet-nucleus');
      }
    },onLayout:()=>{ if (travel.active) travelLayoutDirty = true; }});
}
function handTravelToExhibit() {
  if (!travel.active || travelInternal) return;
  if (movingTravel()) freeTravelCamera();
  // A settled body's framing is still needed after the exhibit restores the
  // observation camera (notably the continuously changing comet envelope).
  travelSpecial = true; travelArrival = null; travelLayoutDirty = false;
  if (travel.state.trackingKind !== 'body') travelPlan = null;
  uranusTravelRings?.setVisible(false);
  travelUI?.hide(); controls.enabled = true;
}
function syncUI(cfg) {
  const changed = targetCard.dataset.bodyId !== (cfg?.id || '');
  targetCard.dataset.bodyId = cfg?.id || '';
  flightLight?.sync(cfg?.id);
  if (changed) foldTargetCard(travel.active && travelCompact);
  const primary = document.getElementById('native-primary-activity');
  const selectedLanding = document.getElementById('native-landing');
  const landingCard = cfg?.id && Object.hasOwn(LANDING_CARDS, cfg.id) ? LANDING_CARDS[cfg.id] : null;
  selectedLanding.hidden = !explorationEnabled || captureMode || !landingCard;
  selectedLanding.onclick = null;
  const ascentButton=document.getElementById('earth-ascent-open');
  ascentButton.hidden=!(skyFlags.active&&explorationEnabled&&!captureMode&&cfg?.id==='earth'&&!isFlightView());
  ascentButton.onclick=()=>void openEarthAscent(ascentButton);
  if (!selectedLanding.hidden && landingCard) {
    const action = landingCard.vehicle === 'venus' ? '원격 샛별호 체험'
      : landingCard.mode === 'probe' ? '원격 대기 강하 체험'
      : landingCard.mode === 'dock' ? '원격 접안 체험' : '원격 착륙 체험';
    selectedLanding.textContent = action;
    selectedLanding.setAttribute('aria-label', cfg.cn + ' · ' + action);
    selectedLanding.title = '선택한 천체의 체험 화면을 엽니다. 우주선 위치는 바뀌지 않습니다.';
    selectedLanding.onclick = () => {
      if (currentId !== cfg.id || landingBlocked()) return;
      void landForCard(landingCard, selectedLanding, 'observation');
    };
  }
  document.getElementById('remaster-card').hidden = captureMode || import.meta.env.VITE_NASA_REMASTER_ENABLED === '0' || !cfg?.id;
  const extra = document.getElementById('native-activities');
  document.getElementById('native-breadcrumb').textContent = cfg?.cn ?? '태양계';
  syncModelClock();
  const recommendation = explorationEnabled && !captureMode && cfg && cfg.id !== 'arrokoth' ? recommendedActivity(cfg.id) : null;
  const ringCloseup = cfg?.highlights?.find(highlight => highlight.camDir === 'saturn-ring-close');
  const nativeHighlight = ringCloseup ?? cfg?.highlights?.[0];
  const phobosTarget = document.getElementById('phobos-flight-target');
  phobosTarget.hidden = cfg?.id !== 'phobos' || captureMode || !flight;
  phobosTarget.onclick = selectPhobosTarget;
  const deimosTarget = document.getElementById('deimos-flight-target');
  deimosTarget.hidden = cfg?.id !== 'deimos' || captureMode || !flight;
  deimosTarget.onclick = selectDeimosTarget;
  primary.hidden = !phobosTarget.hidden || !deimosTarget.hidden || !(recommendation || nativeHighlight);
  primary.textContent = ringCloseup?.title ?? recommendation?.label ?? nativeHighlight?.title ?? '';
  primary.onclick = () => {
    if (currentId !== cfg?.id) return;
    if (recommendation && !ringCloseup) {
      document.dispatchEvent(new CustomEvent('solar:observe-activity', {
        detail: { bodyId: cfg.id, activityId: recommendation.id },
      }));
    } else if (nativeHighlight) {
      runHighlight(cfg, nativeHighlight);
    }
  };
  const routeEntry = document.getElementById('kuiper-flight-target');
  routeEntry.hidden = !flight || captureMode || !['neptune','arrokoth'].includes(cfg?.id);
  routeEntry.textContent = cfg?.id === 'arrokoth' ? '아로코스 항로 안내' : '아로코스 목표 지정';
  routeEntry.onclick = selectArrokoth;
  const kuiperEntry = document.getElementById('kuiper-open');
  kuiperEntry.hidden = cfg?.id !== 'neptune' || captureMode;
  kuiperEntry.onclick = () => void openExploration({bodyId:'neptune',activityId:'kuiper-map'}, kuiperEntry);
  const beltEntry = document.getElementById('belt-open');
  beltEntry.hidden = !explorationEnabled || captureMode || !['mars','jupiter'].includes(cfg?.id);
  beltEntry.textContent = cfg?.id === 'jupiter' ? '트로이 소행성 보기' : '소행성대 보기';
  beltEntry.onclick = () => void openExploration({bodyId:cfg?.id,activityId:cfg?.id === 'jupiter' ? 'belt-trojans' : 'belt-map'},beltEntry);
  const jovianEntry = document.getElementById('jovian-open');
  jovianEntry.hidden = !explorationEnabled || captureMode || !['jupiter','io','europa','ganymede','callisto'].includes(cfg?.id);
  jovianEntry.onclick = () => void openExploration({bodyId:'jupiter',activityId:'jovian-resonance'},jovianEntry);
  extra.hidden = !cfg || cfg.id === 'arrokoth';
  moonDisclosures.get(currentId)?.();
  for (const button of planetList.querySelectorAll('button[data-id]')) {
    const selected = button.dataset.id === currentId;
    button.classList.toggle('on', selected);
    button.setAttribute('aria-pressed', String(selected));
    if (selected && isMobile && !selector.classList.contains('hidden')) {
      button.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  }
  if (panelMode && panelBody.dataset.bodyId !== (currentId || '')) renderPanel();
  setNavStates();
  fadeCaption(() => {
    if (cfg) {
      const idx = NAV_ORDER.indexOf(cfg.id) + 1;
      elIndex.textContent = cfg.id === 'arrokoth' ? '카이퍼 벨트 · 교육용 대표 위치' : `${idx}번째 · 전체 ${NAV_ORDER.length}개`;
      elName.textContent = cfg.cn;
      elEn.textContent = cfg.en && cfg.en !== cfg.cn ? cfg.en : '';
      elEn.hidden = !elEn.textContent;
      elKind.textContent = moonDisclosures.has(cfg.id) ? `${flightBodies.byId.get(cfg.of).name}의 위성` : cfg.kind;
      elKind.hidden = false;
      elDesc.textContent = cfg.brief || POEM[cfg.id];
      elDia.textContent = `지름 ${cfg.dia} · 실제 크기와 거리는 화면용으로 조정했습니다.`;
      elStepLabel.textContent = cfg.cn;
      elDetails.style.display = '';
    } else {
      elIndex.textContent = `태양과 여덟 행성, 왜행성, 위성 ${NAV_ORDER.filter(id => bodyNode(id)?.cfg.of).length}개와 혜성 · ${NAV_ORDER.length}개 천체`;
      elName.textContent = '움직이는 태양계';
      elEn.textContent = '';
      elEn.hidden = true;
      elKind.hidden = true;
      elDesc.textContent = '천체를 선택하거나 화면을 끌어 자유롭게 관찰해 보세요.';
      elDia.textContent = '크기와 거리, 운동 속도는 보기 좋게 조정한 값입니다.';
      elStepLabel.textContent = '전체';
      elDetails.style.display = 'none';
    }
    if (isNeptuneRingView()) fitNeptuneObservation(focused.neptunePreset);
    else if (isSaturnRingCloseView()) fitSaturnObservation();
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
  if ((mode === 'details' || mode === 'activities') && !currentId) return;
  setSelectorOpen(false);
  setTimeOpen(false);
  const changed = panelMode !== mode;
  shipUI?.clearInput();
  clearTimeout(panelHideTimer);
  if (panel.hidden || !panel.contains(document.activeElement)) panelReturnFocus = nativeReturnFocus(document.activeElement);
  panelMode = mode;
  document.getElementById('native-activities').setAttribute('aria-expanded', String(mode === 'activities'));
  elDetails.setAttribute('aria-expanded', String(mode === 'details'));
  document.getElementById('navSettings').setAttribute('aria-expanded', String(mode === 'settings'));
  panel.hidden = false;
  panel.inert = false;
  requestAnimationFrame(() => {
    if (panelMode !== mode) return;
    panel.classList.add('open');
    pixelReveal(panel.querySelector('.panel-head'));
  });
  renderPanel();
  document.getElementById('close-panel').focus({ preventScroll: true });
  refitObservationViews();
  switchCue(changed);
}
function closePanel() {
  const changed = panelMode !== null;
  clearTimeout(panelHideTimer);
  panel.classList.remove('open');
  // Keep the fade-out visual only. Hidden controls must not take keyboard focus.
  panel.inert = true;
  panelMode = null;
  document.getElementById('native-activities').setAttribute('aria-expanded', 'false');
  setNavStates();
  elDetails.setAttribute('aria-expanded', 'false');
  document.getElementById('navSettings').setAttribute('aria-expanded', 'false');
  panelHideTimer = setTimeout(() => { panel.hidden = true; }, 260);
  if (panelReturnFocus instanceof HTMLElement && document.contains(panelReturnFocus)) {
    panelReturnFocus.focus({ preventScroll: true });
  }
  panelReturnFocus = null;
  if (changed) refitObservationViews();
  switchCue(changed);
}
document.getElementById('close-panel').onclick = closePanel;
document.getElementById('native-activities').onclick = () => panelMode === 'activities' ? closePanel() : openPanel('activities');

const displayControls = ['orbitT', 'labelT'].map(id => document.getElementById(id));
function renderPanel() {
  document.getElementById('native-display-store').append(...displayControls);
  panelBody.dataset.bodyId = currentId || '';
  if (panelMode === 'settings') {
    panelTitle.textContent = '화면·소리 설정';
    renderSettingsPanel();
  } else if (currentId && (panelMode === 'details' || panelMode === 'activities')) {
    const cfg = flightBodies.byId.get(currentId).cfg;
    panelTitle.textContent = panelMode === 'details' ? cfg.cn + ' · 천체 자료' : cfg.cn + ' · 여기서 해볼 관측';
    renderDetailsPanel(cfg);
  } else {
    closePanel();
  }
}

function perfState(lightweight = false) {
  return {
    scene: !exploring ? '인트로' : realSkyReturn ? '오늘의 태양계' : currentId === 'jupiter' ? '목성계'
      : isFlightView() ? '우주선 비행' : currentId ? '천체 관측' : '전체 보기',
    mobile: matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) <= 820,
    quality, level:appliedLevel, target:targetFps, adaptive:governor.info(), textureBytes: lightweight ? 0 : textureStats().bytes, build: __SOLAR_BUILD__.label,
  };
}
function renderSettingsPanel() {
  panelBody.innerHTML = `
    <h3>화면 표시</h3><div class="native-options" id="native-display-options"></div>
    <div class="row flight-quality"><label for="solar-quality-mode">그리기 품질</label>
      <select id="solar-quality-mode" aria-describedby="solar-quality-state"><option value="auto">자동</option>
      <option value="sharp">선명하게</option><option value="fast">빠르게</option></select></div>
    <p class="kv" id="solar-quality-state"></p>
    <div class="row flight-quality"><label for="qSel">표면 그림 해상도</label>
      <select id="qSel"><option value="standard">표준</option>
      <option value="high">고화질</option><option value="ultra">최고 화질</option></select></div>
    <p class="kv" id="texture-quality-hint"></p>
    <div class="row flight-quality"><label for="warp-style">워프 연출</label>
      <select id="warp-style" aria-describedby="warp-quality-hint">
        <option value="full">화려하게</option><option value="simple">간단히</option>
      </select></div>
    <p class="kv" id="warp-quality-hint">표준 해상도에서는 간단히 보여 줘요. 동작 줄이기를 켜면 바로 도착해요.</p>`;
  const preference = panelBody.querySelector('#solar-quality-mode');
  preference.value = governor.mode;
  preference.onchange = () => {
    display.save({qualityMode:preference.value});
    governor.setMode(preference.value);
    syncProfileLabel();
  };
  syncProfileLabel();
  const style = panelBody.querySelector('#warp-style');
  style.value = warpStyle;
  style.onchange = () => { warpStyle = style.value; display.save({warpStyle}); };
  panelBody.querySelector('#native-display-options').append(...displayControls);
  const q = panelBody.querySelector('#qSel');
  syncQualityControl();
  q.onchange = () => {
    setSurfaceQuality(q.value);
    display.save({quality: requestedQuality});
  };
  if(graphicsEnabled('flightTrail') || graphicsEnabled('speedBlur')){
    const effects=document.createElement('section');
    effects.className='solar-settings';
    const heading=document.createElement('h3');heading.textContent='비행 화면 효과';effects.append(heading);
    function toggle(label, read, write){
      const b=document.createElement('button');b.type='button';
      const sync=()=>{b.textContent=label+' · '+(read()?'켜짐':'꺼짐');b.setAttribute('aria-pressed',String(read()));};
      sync();b.onclick=()=>{write(!read());sync();invalidateScene();};effects.append(b);
    }
    if(graphicsEnabled('flightTrail'))toggle('최근 비행 경로 (후방 시점)',()=>gfxRecentPath,v=>{gfxRecentPath=v;if(!v)shipView?.clearTrail();});
    if(graphicsEnabled('speedBlur'))toggle('워프 주변부 흐림 (PC)',()=>gfxSpeedBlur,v=>{gfxSpeedBlur=v;});
    const help=document.createElement('p');help.className='kv';help.textContent='경로는 모형 기준계에서 잠깐 지나온 위치예요. 동작 줄이기에서는 생략해요.';effects.append(help);
    panelBody.append(effects);
  }
  const time = document.createElement('section');
  time.className = 'settings-time';
  time.innerHTML = '<h3>시간</h3><button type="button" aria-controls="time-toolbar">시간 조절 열기</button>';
  time.querySelector('button').onclick = () => setTimeOpen(true);
  panelBody.append(time);
  audioUI.mountSettings(panelBody);
  const perfButton = document.createElement('button');
  perfButton.type = 'button';
  perfButton.id = 'solar-perf-toggle';
  const syncPerf = () => {
    perfButton.setAttribute('aria-pressed', String(isPerfEnabled()));
    perfButton.textContent = isPerfEnabled() ? '성능 보기 · 켜짐' : '성능 보기 · 꺼짐';
  };
  syncPerf();
  perfButton.onclick = () => {
    togglePerformance(renderer, perfState, !isPerfEnabled());
    syncPerf();
  };
  const system = document.createElement('section');
  system.className = 'solar-settings';
  system.innerHTML = `<h3>설정 관리</h3>
    <div class="solar-settings-actions"><button type="button" id="solar-reset">처음 설정으로</button></div>
    <p class="kv">관측 기록과 미션은 그대로 남아요.</p>
    <p class="kv"><a href="./sky/CREDITS.txt" target="_blank" rel="noopener">별과 별자리 자료 출처</a> · <a href="./real-orbits/astronomy-LICENSE.txt" target="_blank" rel="noopener">천문 계산 라이선스</a></p>
    <p class="kv" id="solar-version"></p><div id="solar-release-notes"></div>`;
  system.querySelector('#solar-version').textContent = '버전 ' + __SOLAR_BUILD__.label;
  system.querySelector('.solar-settings-actions').append(perfButton);
  panelBody.append(system);
  system.querySelector('#solar-reset').onclick = () => {
    display.reset();
    gfxRecentPath=false;gfxSpeedBlur=true;shipView?.clearTrail();
    governor.setMode(display.value.qualityMode);
    warpStyle = display.value.warpStyle;
    setSurfaceQuality(display.value.quality);
    if (!showOrbits) document.getElementById('orbitT').click();
    if (!showLabels) setLabels(true);
    audio.setVolume(display.value.volume);
    applyConstellations();
    renderPanel();
    panelBody.querySelector('#solar-reset').focus({preventScroll:true});
  };
  const stars = document.createElement('button');
  stars.id = 'solar-constellations';
  stars.type = 'button';
  stars.className = 'tb';
  stars.onclick = () => {
    display.save({constellations: !display.value.constellations});
    applyConstellations();
  };
  panelBody.querySelector('#native-display-options').append(stars);
  syncConstellationControl();
  document.dispatchEvent(new Event('solar:settings-opened'));
}

function syncConstellationControl() {
  const stars = document.getElementById('solar-constellations');
  if (!stars) return;
  const enabled = display.value.constellations;
  stars.textContent = '별자리 · ' + (enabled ? '켜짐' : '꺼짐');
  stars.setAttribute('aria-pressed', String(enabled));
}

function applyConstellations() {
  syncConstellationControl();
  document.dispatchEvent(new CustomEvent('solar-time:constellations', {detail:{enabled:display.value.constellations}}));
  invalidateScene();
}

function appendBodyControls(cfg) {
  if (cfg.id === 'arrokoth') return;
  const controls = document.createElement('div');
  controls.innerHTML = `<details><summary>관측 시점 더 보기</summary><div class="view-grid">
    <button class="chip" id="sLit" data-view="lit">낮쪽</button>
    <button class="chip" id="sTer" data-view="terminator">주야 경계</button>
    <button class="chip" id="sPol" data-view="polar">극지</button>
    <button class="chip" id="sNight" data-view="nightside">밤쪽</button>
    <button class="chip" id="sDetail" data-view="detail">세부 관찰</button>
    </div></details>`;
  for (const button of controls.querySelectorAll('[data-view]')) {
    button.onclick = () => select(cfg.id, button.dataset.view);
  }
  if (cfg.id === 'sun') {
    controls.prepend(solarUI.element);
    solarUI.update(!playing || !timeScale);
  } else if (cfg.id === 'pluto' || cfg.id === 'charon') {
    controls.prepend(plutoUI.element);
    plutoUI.update(plutoOptions);
  } else if (cfg.id === 'earth') {
    const layers = document.createElement('div');
    layers.id = 'earthLayers';
    layers.innerHTML = '<h3>지구에 겹쳐 표시</h3><div class="native-options"></div>';
    const clouds = nodes.earth?.clouds;
    const shader = nodes.earth?.body.material.userData.shader;
    const night = shader?.uniforms.atlasNightOn;
    for (const [id, label, layer, prop] of [
      ['layClouds', '구름', clouds, 'visible'],
      ['layAtmo', '대기', atmoMesh, 'visible'],
      ['layNight', '밤 불빛', night, 'value'],
    ]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = id;
      btn.className = 'chip';
      const isOn = Boolean(layer?.[prop]);
      btn.setAttribute('aria-pressed', String(isOn));
      btn.textContent = label + (isOn ? ' · 켜짐' : ' · 꺼짐');
      btn.disabled = !layer;
      btn.onclick = () => {
        layer[prop] = prop === 'value' ? Number(!layer[prop]) : !layer[prop];
        setLayerState(btn, Boolean(layer[prop]), label);
      };
      layers.lastElementChild.append(btn);
    }
    controls.prepend(layers);
  }
  panelBody.append(controls);
}

function setLayerState(btn, on, label) {
  invalidateScene();
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  btn.textContent = label + (on ? ' · 켜짐' : ' · 꺼짐');
  switchCue();
}

function renderDetailsPanel(cfg) {
  if (panelMode === 'details') {
    panelBody.innerHTML = `
      <p>${cfg.intro}</p><p>${cfg.kind} · 지름 ${cfg.dia}</p>
      <h3>핵심 정보</h3><ul>${cfg.facts.map(fact => `<li>${fact}</li>`).join('')}</ul>
      <h3>자료·출처</h3><p>${cfg.sources.join(' · ')}</p>
      ${cfg.more.map(link => `<p><a href="${link.u}" target="_blank" rel="noopener">${link.t} ↗</a></p>`).join('')}
      <button class="chip" id="native-data-activities" ${cfg.id === 'arrokoth' ? 'hidden' : ''}>여기서 해볼 관측</button>`;
    panelBody.querySelector('#native-data-activities').onclick = () => openPanel('activities');
    return;
  }
  panelBody.innerHTML = '<div class="hl" id="iHl"></div>';
  if (cfg.id === 'europa') {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'chip'; button.id = 'europa-texture-retry';
    button.textContent = '표면 지도 다시 불러오기';
    button.hidden = !europaSurface.getState().error;
    button.onclick = () => void requestEuropaQuality(true);
    panelBody.append(button);
  }
  const hl = panelBody.querySelector('#iHl');
  for (const h of cfg.highlights) {
    const b = document.createElement('button');
    b.className = 'hlbtn';
    b.dataset.hl = h.id;
    if (cfg.id === 'earth' && h.id === 'magnetosphere') b.id = 'earth-magnetosphere-open';
    b.setAttribute('aria-pressed', currentHl === h.id ? 'true' : 'false');
    b.innerHTML = `<b>${cfg.id === 'jupiter' && h.id === 'surface' ? '밝은 면의 구름띠' : h.title}</b><span>${h.desc}</span>`;
    b.onclick = () => runHighlight(cfg, h);
    hl.appendChild(b);
  }
  if (otherLessons(cfg.id).length && explorationEnabled && !captureMode) {
    const lessons = document.createElement('section');
    lessons.id = 'native-'+cfg.id+'-lessons';
    const heading = document.createElement('h3');
    heading.textContent = '다른 수업';
    lessons.append(heading);
    for (const activity of otherLessons(cfg.id)) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'chip'; button.dataset.activity = activity.id;
      button.textContent = activity.label;
      button.onclick = () => void openExploration({bodyId:cfg.id,activityId:activity.id},button);
      lessons.append(button);
    }
    panelBody.append(lessons);
  }
  if (cfg.id === 'jupiter') {
    const section = document.createElement('section');
    section.id = 'jupiter-system-info';
    section.innerHTML = `<p>목성은 빨리 돌아 위아래가 6.5% 눌려 있습니다. 네 위성은 늘 같은 면을 목성으로 향합니다.</p>
      ${Object.entries(JOVIAN_TOGGLE).map(([key, [label]]) => `<button type="button" class="chip" data-jovian-toggle="${key}" aria-pressed="${jovianToggles[key]}">${label} · ${jovianToggles[key] ? '켜짐' : '꺼짐'}</button>`).join('')}
      <p class="kv" id="jupiter-system-status"></p>
      <p class="kv">위성의 크기와 궤도, 도는 시간은 화면용으로 조정했습니다. 안쪽 세 위성의 박자(1 : 2 : 4)는 실제 비율에 가깝습니다.</p>
      <p class="kv">그림자와 식은 실제보다 자주 일어납니다. 고리는 이오 궤도 안쪽으로 줄여 그렸고, 해 쪽을 바라볼 때 희미한 고리가 밝아집니다. 적도의 띠는 차이를 열 배 키워 흘립니다.</p>`;
    panelBody.append(section);
    for (const button of section.querySelectorAll('[data-jovian-toggle]')) button.onclick = event => toggleJovian(event.currentTarget);
    updateJupiterSystem(activeCamera());
  }
  if (cfg.id === 'jupiter' && explorationEnabled && !captureMode) {
    const lessons = document.createElement('section');
    lessons.id = 'native-jovian-lessons';
    const heading = document.createElement('h3');
    heading.textContent = '목성계 수업';
    lessons.append(heading);
    for (const view of JOVIAN_LESSON_VIEWS) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'chip'; button.dataset.activity = 'jovian-' + view;
      button.textContent = JOVIAN_LESSON_LABELS[view];
      button.onclick = () => void openExploration({bodyId:'jupiter',activityId:'jovian-'+view},button);
      lessons.append(button);
    }
    panelBody.append(lessons);
  }
  if (cfg.id === 'enceladus') {
    const retry = document.createElement('button');
    retry.className = 'chip';
    retry.type = 'button';
    retry.id = 'enceladus-texture-retry';
    retry.textContent = '표면 지도 다시 불러오기';
    retry.onclick = () => { void loadEnceladusMaps({ retry: true }); };
    hl.after(retry);
    syncEnceladusMapStatus();
  }
  if (cfg.id === 'neptune') {
    const section = document.createElement('section');
    section.id = 'neptune-ring-info';
    section.innerHTML = `<p>해왕성에는 희미한 먼지 고리가 있습니다. 애덤스 고리의 일부에는 물질이 모여 짧고 밝은 호가 보입니다.</p>
      <button type="button" class="chip" id="neptune-emphasis" aria-pressed="${neptuneEmphasis}">고리 강조 · ${neptuneEmphasis ? '켜짐' : '꺼짐'}</button>
      <p class="kv">구조를 구분하기 쉽도록 고리의 폭과 밝기를 조정했습니다.</p>
      <p class="kv">대표적인 관측 구조를 바탕으로 재구성한 배치입니다.</p><button type="button" class="chip" data-kuiper-entry>카이퍼 벨트 보기</button>`;
    hl.after(section);
    if (flight && !captureMode) {
      const route = document.createElement('button'); route.type = 'button'; route.className = 'chip';
      route.textContent = '아로코스 목표 지정'; route.onclick = selectArrokoth; section.append(route);
    }
    section.querySelector('[data-kuiper-entry]').onclick = event => void openExploration({bodyId:'neptune',activityId:'kuiper-map'},event.currentTarget);
    section.querySelector('button').onclick = (event) => {
      neptuneEmphasis = !neptuneEmphasis;
      neptuneRings.setEmphasis(neptuneEmphasis);
      event.currentTarget.setAttribute('aria-pressed', String(neptuneEmphasis));
      event.currentTarget.textContent = `고리 강조 · ${neptuneEmphasis ? '켜짐' : '꺼짐'}`;
      invalidateScene();
      switchCue();
      if (captureMode) window.__render();
    };
  }
  if (cfg.id === 'saturn') {
    const info = document.createElement('section');
    info.id = 'saturn-ring-info';
    info.innerHTML = `<p>고리의 대부분은 물얼음입니다. 얼음 조각 사이에 암석 조각과 미세한 먼지가 섞여 있습니다.</p>
      <p class="kv">입자의 모양을 알아보기 쉽도록 크기와 간격을 조정했습니다.</p>`;
    const activity = explorationEnabled && !captureMode && recommendedActivity(cfg.id);
    if (activity) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip';
      button.textContent = activity.label + ' · 관측 장비';
      button.onclick = () => void openExploration({ bodyId: cfg.id, activityId: activity.id }, button);
      info.append(button);
    }
    hl.after(info);
  }
  appendBodyControls(cfg);
}

elDetails.onclick = () => {
  if (!currentId) return;
  if (panelMode === 'details') { closePanel(); return; }
  openPanel('details');
};

/* 观察重点 */
function runHighlight(cfg, h) {
  if (travel.active) handTravelToExhibit();
  if (h.id === 'comet-today') { void enterRealSkyObservation(); return; }
  if (cfg.id === 'europa' && EUROPA_PRESETS.includes(h.id)) { enterEuropaObservation(h.id); return; }
  if (h.id === 'comet-tails') { enterCometObservation(); return; }
  if (cfg.id === 'enceladus' && Object.hasOwn(ENCELADUS_PRESETS, h.id)) {
    enterEnceladusObservation(ENCELADUS_PRESETS[h.id]);
    return;
  }
  if (cfg.id === 'earth' && h.id === 'magnetosphere') {
    enterMagnetosphere();
    return;
  }
  if ((cfg.id === 'neptune' && h.id.startsWith('neptune-')) || h.id === 'saturn-ring-close') {
    const active = currentHl !== h.id;
    audioAction(() => {
      if (innerWidth <= 720) closePanel();
      select(cfg.id, active ? h.camDir : 'default');
      currentHl = active ? h.id : null;
      for (const button of panelBody.querySelectorAll('.hlbtn')) {
        button.setAttribute('aria-pressed', String(button.dataset.hl === currentHl));
      }
    }, { preferredCue: 'observation' });
    return;
  }
  const active = currentHl !== h.id;
  if (h.layer === 'night' && nodes.earth.body.material.userData.shader) {
    nodes.earth.body.material.userData.shader.uniforms.atlasNightOn.value = 1;
  }
  if (h.layer === 'clouds' && nodes.earth.clouds) nodes.earth.clouds.visible = true;
  if (h.layer === 'atmo' && atmoMesh) atmoMesh.visible = true;
  select(cfg.id, active ? h.camDir : 'default');
  currentHl = active ? h.id : null;
  if (panelMode === 'activities') {
    for (const b of panelBody.querySelectorAll('.hlbtn')) {
      b.setAttribute('aria-pressed', b.dataset.hl === currentHl ? 'true' : 'false');
    }
  }
}

/* 导航 */
let showcase;
const navOverview = document.getElementById('navOverview');
const navBodies = document.getElementById('navBodies');
const navSettings = document.getElementById('navSettings');
function setNavStates() {
  document.getElementById('earth-ascent-open').hidden=!(skyFlags.active&&explorationEnabled&&!captureMode&&currentId==='earth'&&!isFlightView());
  if (celestialTravelEnabled && travelUI) travelUI.sync({targetId: flight?.targetId ?? null, anchored:!!flight?.anchorId});
  syncNextEvent(!captureMode && !isFlightView() && !currentId && !windState.overviewActive);
  showcase?.refresh();
  document.getElementById('real-sky-open').hidden = isFlightView() || (!!currentId && !windState.overviewActive);
  navOverview.classList.toggle('on', (!isFlightView() && !currentId) || windState.overviewActive);
  navBodies.classList.toggle('on', !selector.classList.contains('hidden'));
  navSettings.classList.toggle('on', panelMode === 'settings');
  navBodies.setAttribute('aria-expanded', selector.classList.contains('hidden') ? 'false' : 'true');
}
navOverview.onclick = () => { overview(); setNavStates(); };
document.getElementById('real-sky-open').onclick = () => void enterRealSkyObservation();
function setSelectorOpen(open) {
  if (open) {
    shipUI?.clearInput();
    if (panelMode) closePanel();
    setTimeOpen(false);
    document.getElementById('native-menu').open = false;
  }
  if (!open) bodySearch.reset();
  selector.classList.toggle('hidden', !open);
  setNavStates();
  refitObservationViews();
  if (open) {
    if (celestialTravelEnabled && travelUI) {
      const pending = travel.state.pendingId;
      if (pending) {
        moonDisclosures.get(pending)?.();
        for (const b of planetList.querySelectorAll('button[data-id]')) {
          b.classList.toggle('on',b.dataset.id === pending);
          b.setAttribute('aria-pressed',String(b.dataset.id === pending));
        }
      }
      travelUI.focusSelection();
    }
    else (selector.querySelector('[aria-pressed="true"]') ?? selector.querySelector('button')).focus({ preventScroll: true });
  }
}
navBodies.onclick = event => {
  const open = selector.classList.contains('hidden');
  setSelectorOpen(open);
  if (open && event.detail === 0 && selector.dataset.size !== 'collapsed') bodySearch.focus();
  switchCue();
};
document.getElementById('native-selector-close').onclick = () => {
  setSelectorOpen(false);
  navBodies.focus();
};
const nativeMenu = document.getElementById('native-menu');
function nativeReturnFocus(el) {
  return nativeMenu.contains(el) ? nativeMenu.querySelector('summary') : el;
}
function setTimeOpen(open) {
  if (open) {
    shipUI?.clearInput();
    setSelectorOpen(false);
    if (panelMode) closePanel();
  }
  document.body.classList.toggle('flight-tools-open', open);
  if (travel.active) travelLayoutDirty = true;
  document.getElementById('flight-tools-toggle').setAttribute('aria-expanded', String(open));
  if (open) document.getElementById('native-time-close').focus({ preventScroll: true });
}
document.getElementById('flight-tools-toggle').onclick = () => setTimeOpen(!document.body.classList.contains('flight-tools-open'));
document.getElementById('native-time-close').onclick = () => {
  setTimeOpen(false);
  nativeMenu.querySelector('summary').focus();
};
nativeMenu.addEventListener('toggle', () => {
  if (!nativeMenu.open) return;
  shipUI?.clearInput();
  setSelectorOpen(false);
  setTimeOpen(false);
});
for (const drawer of [panel, selector, document.getElementById('time-toolbar')]) {
  installPanelSize(drawer, drawer.querySelector('.panel-head, .native-sheet-head'), refitObservationViews);
}
document.getElementById('native-rail').addEventListener('click', event => {
  if (event.target.closest('#real-sky-open')) return;
  if (!event.target.closest?.('button')) return;
  if (panelMode) closePanel();
  if (!selector.classList.contains('hidden')) setSelectorOpen(false);
  if (document.body.classList.contains('flight-tools-open')) setTimeOpen(false);
}, true);
installNativeMenuFocus(nativeMenu);
document.addEventListener('pointerdown', e => {
  if (nativeMenu.open && !nativeMenu.contains(e.target)) nativeMenu.open = false;
});

navSettings.onclick = () => {
  if (panelMode === 'settings') { closePanel(); }
  else openPanel('settings');
  navSettings.setAttribute('aria-expanded', panelMode === 'settings' ? 'true' : 'false');
  setNavStates();
};
const remasterEntry = document.getElementById('remaster-open');
remasterEntry.hidden = captureMode || import.meta.env.VITE_NASA_REMASTER_ENABLED === '0';
async function launchRemaster(trigger, bodyId = currentId) {
  if (!exploring || remasterActive || nativeRulebookActive || explorationActive || explorationLoading || kuiperPauses.has('warp') || (kuiperPauses.has('phobos-dialog') || kuiperPauses.has('deimos-dialog'))) return;
  remasterActive = true;
  updateTravelPauses(performance.now());
  hideHabitable();
  shipUI?.clearInput();
  const restore = () => { remasterActive = false; updateTravelPauses(performance.now());
    if (travel.active) travelLayoutDirty = true;
    shipUI?.clearInput(); if (trigger === remasterEntry) { nativeMenu.open = true; } trigger.focus({preventScroll:true}); };
  try { const { openRemaster } = await import('./remaster/panel.js'); openRemaster({bodyId,trigger,onClose:restore}); }
  catch(error) { restore(); showStatus('실제 관측 자료를 열지 못했어요.'); }
}
remasterEntry.onclick = () => void launchRemaster(remasterEntry);
const remasterCard = document.getElementById('remaster-card');
remasterCard.onclick = () => void launchRemaster(remasterCard);
const rulebookEntry = document.getElementById('rulebook-open');
rulebookEntry.hidden = captureMode;
rulebookEntry.onclick = () => void openNativeRulebook(rulebookEntry);
const explorationEntry = document.getElementById('exploration-open');
explorationEntry.hidden = !explorationEnabled || captureMode;
const explorationHint = document.getElementById('exploration-shortcut');
function hideExplorationHint() { explorationHint.hidden = true; }
explorationEntry.addEventListener('pointerenter', event => {
  if (event.pointerType !== 'touch') explorationHint.hidden = false;
});
explorationEntry.addEventListener('focus', () => {
  if (explorationEntry.matches(':focus-visible')) explorationHint.hidden = false;
});
for (const event of ['blur', 'pointerleave', 'pointerdown', 'click']) {
  explorationEntry.addEventListener(event, hideExplorationHint);
}
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !explorationHint.hidden) {
    hideExplorationHint();
    event.preventDefault();
  }
});
explorationEntry.onclick = () => void openExploration(null, explorationEntry);
const surfaceListButton = document.getElementById('native-surface-list');
surfaceListButton.hidden = !explorationEnabled || captureMode;
surfaceListButton.onclick = () => {
  nativeMenu.open = false;
  void openExploration({activityId:'surface-list'}, nativeMenu.querySelector('summary'));
};
document.addEventListener('solar:observe-activity', event => {
  const intent = event.detail;
  if (intent && typeof intent.bodyId === 'string' && typeof intent.activityId === 'string') void openExploration(intent, document.getElementById('native-primary-activity'));
});
// Progress is a read-only journal. After its original owner closes, destination
// clicks reuse the body's camera travel, the activity host, or the actual-date
// lesson host. No separate ship/camera movement is introduced here.
const dashboardNavigationAvailable = () => exploring && !captureMode && !contextLost && !document.hidden &&
  !explorationActive && !explorationLoading && !nativeRulebookActive && !remasterActive &&
  !kuiperPauses.size && !cinematic?.active && !realSkyReturn && !isShowcaseActive() &&
  !habitableUI?.isDialogOpen() && !document.querySelector('dialog[open]') && !document.querySelector('#kbd-help.show');
document.addEventListener(DASHBOARD_NAVIGATION_EVENT, async event => {
  const { bodyId, activityId } = event.detail ?? {};
  if (typeof bodyId !== 'string' || (activityId !== undefined && typeof activityId !== 'string')) return;
  if (!dashboardNavigationAvailable()) { showStatus('현재 화면을 닫은 뒤 탐사 장소를 선택해 주세요.'); return; }
  try {
    const { resolveDashboardRoute } = await import('./exploration/dashboard-route.ts');
    if (!dashboardNavigationAvailable()) return;
    const route = resolveDashboardRoute(bodyId, activityId);
    if (!route) { showStatus('이 탐사 장소를 표시할 수 없어요.'); return; }
    if (route.kind === 'sky') {
      if (travel.active) endTravel('previous');
      void enterRealSkyObservation({ view: route.view });
      return;
    }
    if (route.kind === 'activity') {
      void openExploration({ bodyId: route.bodyId, activityId: route.activityId }, explorationEntry);
      return;
    }
    if (!flight || !shipView) { showStatus('우주선을 준비한 뒤 천체를 선택해 주세요.'); return; }
    if (route.bodyId === 'arrokoth') {
      if (!kuiperWorld) { showStatus('아로코스 항로를 아직 준비하지 못했어요.'); return; }
      ensureArrokothRecord();
    }
    if (!flightBodies.byId.has(route.bodyId)) { showStatus('이 천체를 표시할 수 없어요.'); return; }
    if (!celestialTravelEnabled && route.intent === 'navigate') {
      if (!isFlightView()) changeView(lastFlightMode, true, false);
      if (route.bodyId === 'phobos' || route.bodyId === 'deimos') selectMarsMoonTarget(route.bodyId);
      else select(route.bodyId);
      focusFlight();
    } else requestBodyChoice(route.bodyId, route.intent, 'dashboard');
  } catch (error) {
    console.warn('탐사 현황판 이동 실패', error);
    showStatus('탐사 장소를 열지 못했어요. 다시 시도해 주세요.');
  }
});
const introExploration = document.getElementById('intro-exploration');
introExploration.hidden = !explorationEnabled || captureMode;
addEventListener('keydown', event => {
  if (realSkyReturn) {
    if (!realSkyReturn.ready && event.key === 'Escape') endRealSkyObservation();
    return;
  }
  if (habitableUI?.isDialogOpen() || remasterActive || explorationActive || nativeRulebookActive || kuiperPauses.has('earth-ascent') || kuiperPauses.has('escort') || kuiperPauses.has('warp') || (kuiperPauses.has('phobos-dialog') || kuiperPauses.has('deimos-dialog'))) return;
  if (explorationEnabled && exploring && event.code === 'KeyI' && !event.repeat &&
      !event.defaultPrevented && !event.isComposing && !event.ctrlKey && !event.altKey && !event.metaKey &&
      !event.target.closest?.('input, select, textarea, [contenteditable], [role="dialog"]')) {
    event.preventDefault();
    void openExploration();
    return;
  }
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  if (document.querySelector('#kbd-help.show')) return;
  const innerDisclosure = document.activeElement?.closest?.('details[open]');
  if (innerDisclosure && innerDisclosure !== nativeMenu && panel.contains(innerDisclosure)) {
    innerDisclosure.open = false;
    innerDisclosure.querySelector('summary')?.focus();
    return;
  }
  for (const [openSelector, toggleId] of [
    ['#europa-facts-panel:not([hidden])', 'europa-facts'],
    ['#wind-explanation:not([hidden])', 'wind-explanation-toggle'],
  ]) {
    if (document.querySelector(openSelector)) {
      const button = document.getElementById(toggleId);
      button.click();
      button.focus();
      return;
    }
  }
  const cometLegend = document.querySelector('#comet-observation:not([hidden]) details[open]');
  if (cometLegend) {
    cometLegend.open = false;
    cometLegend.querySelector('summary')?.focus();
    return;
  }
  if (nativeMenu.open) { nativeMenu.open = false; nativeMenu.querySelector('summary').focus(); return; }
  if (!selector.classList.contains('hidden')) { document.getElementById('native-selector-close').click(); return; }
  if (document.body.classList.contains('flight-tools-open')) { document.getElementById('native-time-close').click(); return; }
  if (panelMode) closePanel();
  else if (europaObservation?.active && !document.getElementById('kbd-help').classList.contains('show')) {
    endEuropaObservation();
  }
  else if (cometObservation?.active && !document.getElementById('kbd-help').classList.contains('show')) {
    endCometObservation();
  }
  else if (enceladusObservation?.active && !document.getElementById('kbd-help').classList.contains('show')) {
    endEnceladusObservation();
  } else if (magnetosphereState.active) endMagnetosphere();
  else if (travel.active) endTravel('previous');
});

/* 工具栏状态（与场景真实状态同步） */
let playing = true, spinPlaying = true, orbitPlaying = true, timeScale = 1, showOrbits = true, showLabels = true;
function setPlaying(on) {
  const changed = playing !== on;
  playing = on;
  syncModelClock();
  const b = document.getElementById('pp');
  b.setAttribute('aria-pressed', String(on));
  b.innerHTML = `<span class="ic" aria-hidden="true">${on ? '⏸' : '▶'}</span>${on ? '일시정지' : '재생'}`;
  switchCue(changed);
}
function setSpin(on) {
  const changed = spinPlaying !== on;
  spinPlaying = on;
  const b = document.getElementById('spn');
  b.setAttribute('aria-pressed', String(on));
  document.getElementById('spn').textContent = '자전 · ' + (on ? '켜짐' : '꺼짐');
  switchCue(changed);
}
function setOrbit(on) {
  const changed = orbitPlaying !== on;
  orbitPlaying = on;
  const b = document.getElementById('orb');
  b.setAttribute('aria-pressed', String(on));
  document.getElementById('orb').textContent = '공전 · ' + (on ? '켜짐' : '꺼짐');
  switchCue(changed);
}
function setLabels(on) {
  const changed = showLabels !== on;
  showLabels = on;
  display.save({labelT: on});
  document.getElementById('labelT').setAttribute('aria-pressed', String(on));
  updateLabels();
  document.getElementById('labelT').textContent = '천체 이름 · ' + (on ? '켜짐' : '꺼짐');
  switchCue(changed);
}

function syncModelClock() {
  const badge = document.getElementById('solar-speed-state');
  const button = document.getElementById('solar-clock-info');
  const rate = !playing || timeScale === 0 ? '멈춤' : timeScale + '배';
  badge.textContent = (innerWidth < 500 ? '모형 ' : '모형 시간 · ') + rate;
  button.title = '모형 시간 · ' + rate + ' · 지구가 약 50초에 한 바퀴 돌아요. 크기와 거리 설명 열기';
  button.setAttribute('aria-label', document.getElementById('native-breadcrumb').textContent + ' · ' + button.title);
}
document.getElementById('solar-clock-info').onclick = e => openNativeRulebook(e.currentTarget, 'real-sky');
window.addEventListener('resize', syncModelClock);
document.getElementById('pp').onclick = () => setPlaying(!playing);
document.getElementById('spn').onclick = () => setSpin(!spinPlaying);
document.getElementById('orb').onclick = () => setOrbit(!orbitPlaying);
document.getElementById('labelT').onclick = () => setLabels(!showLabels);
document.getElementById('solar-speed-reset').onclick = () => {
  const speed = document.getElementById('spd');
  speed.value = '1';
  speed.dispatchEvent(new Event('input', {bubbles:true}));
};
document.getElementById('spd').oninput = (e) => {
  e.target.setAttribute('aria-valuetext', e.target.value + '배');
  timeScale = parseFloat(e.target.value);
  syncModelClock();
  document.getElementById('native-speed').textContent = timeScale.toFixed(1) + '×';
};
document.getElementById('orbitT').onclick = () => {
  invalidateScene();
  showOrbits = !showOrbits;
  display.save({orbitT: showOrbits});
  for (const ol of orbitLines) ol.visible = (!focused || isFlightView()) && showOrbits;
  document.getElementById('orbitT').setAttribute('aria-pressed', String(showOrbits));
  document.getElementById('orbitT').textContent = '궤도선 · ' + (showOrbits ? '켜짐' : '꺼짐');
  switchCue();
};
document.getElementById('resetV').onclick = () => {
  if (travel.active && !travelSpecial && !isFlightView()) {
    if (movingTravel()) skipTravel();
    else if (travel.state.trackingKind === 'body') { travelLayoutDirty = true; refitTravelTracking(true); }
    else overview();
    return;
  }
  if (europaObservation?.active) { europaObservation.fit(false); return; }
  if (cometObservation?.active) { fitCometObservation(); return; }
  if (enceladusObservation?.active) { fitEnceladusObservation(); return; }
  if (windState.overviewActive) { fitWindOverview(); return; }
  if (habitableOverviewActive()) { fitHabitableOverview(); return; }
  if (isFlightView()) {
    shipView.resetZoom();
    shipUI.update(shipView.mode, shipView.cockpitFov);
  } else if (currentId) select(currentId, 'default');
  else overview();
};
document.getElementById('previous').onclick = () => stepBody(-1);
document.getElementById('next').onclick = () => stepBody(1);
function stepBody(dir) {
  const selected = travel.active ? travelBodyId() ?? currentId : currentId;
  const index = selected ? NAV_ORDER.indexOf(selected) : (dir > 0 ? -1 : 0);
  const next = NAV_ORDER[(index + dir + NAV_ORDER.length) % NAV_ORDER.length];
  if (celestialTravelEnabled && flight && shipView) requestBodyChoice(next,travelUI?.intent() ?? 'observe',dir < 0 ? 'previous' : 'next');
  else select(next);
}

/* 点选 */
const ray = new THREE.Raycaster();
const mouse = new THREE.Vector2();
sunMesh.userData.bodyId = 'sun';
const selectableMeshes = [sunMesh, ...hitMeshes, nodes.pluto.body, nodes.charon.body];
const pickSphere = new THREE.Sphere();
const pickPoint = new THREE.Vector3();
const projectedCenter = new THREE.Vector3();
const centerRay = new THREE.Ray();
const ringPlane = new THREE.Plane();

function isInView(object) {
  for (let part = object; part; part = part.parent) {
    if (part.visible === false) return false;
  }
  return true;
}

// Intersect the tilted annulus analytically. This runs for every label as well
// as taps, so it must not walk the ring's triangles or allocate hit records.
function firstSurface(line, view) {
  let closest = null;
  let bestDistanceSq = Infinity;
  const ring = nodes.saturn.ring;
  if (ring && isInView(ring)) {
    const saturn = flightBodies.byId.get('saturn');
    ringPlane.setFromNormalAndCoplanarPoint(saturn.ringNormal, saturn.center);
    if (line.intersectPlane(ringPlane, pickPoint)) {
      const radiusSq = pickPoint.distanceToSquared(saturn.center) / (saturn.radius * saturn.radius);
      if (radiusSq >= 1.24 ** 2 && radiusSq <= 2.27 ** 2) {
        const distanceSq = line.origin.distanceToSquared(pickPoint);
        if (Math.abs(pickPoint.project(view).z) <= 1) {
          closest = saturn;
          bestDistanceSq = distanceSq;
        }
      }
    }
  }
  for (const body of flightBodies.nativeList) {
    if (!isInView(body.mesh)) continue;
    pickSphere.set(body.center, body.radius);
    if (!line.intersectSphere(pickSphere, pickPoint)) continue;
    const distanceSq = line.origin.distanceToSquared(pickPoint);
    if (distanceSq >= bestDistanceSq || Math.abs(pickPoint.project(view).z) > 1) continue;
    closest = body;
    bestDistanceSq = distanceSq;
  }
  return closest;
}

function centerIsVisible(body, view) {
  centerRay.origin.setFromMatrixPosition(view.matrixWorld);
  centerRay.direction.subVectors(body.center, centerRay.origin).normalize();
  return firstSurface(centerRay, view) === body;
}

function centerOnScreen(body, view) {
  projectedCenter.copy(body.center).project(view);
  return Math.abs(projectedCenter.x) <= 1 && Math.abs(projectedCenter.y) <= 1 &&
    projectedCenter.z >= -1 && projectedCenter.z <= 1;
}

function pickBody(event, view, bounds) {
  const direct = firstSurface(ray.ray, view);
  if (direct) return direct;

  // A tiny moon's extra tap area stays the same size at every optical zoom.
  let closest = null;
  let bestError = (event.pointerType === 'touch' ? 22 : 10) ** 2;
  for (const body of flightBodies.nativeList) {
    if (!isInView(body.mesh) || !centerOnScreen(body, view)) continue;
    const dx = (projectedCenter.x - mouse.x) * bounds.width / 2;
    const dy = (projectedCenter.y - mouse.y) * bounds.height / 2;
    const error = dx * dx + dy * dy;
    if (error < bestError && centerIsVisible(body, view)) {
      closest = body;
      bestError = error;
    }
  }
  return closest;
}

renderer.domElement.addEventListener('click', (e) => {
  if (realSkyReturn) return;
  if (e.button !== 0 || shipUI?.consumeTap(e) || europaObservation?.active) return;
  const bounds = renderer.domElement.getBoundingClientRect();
  mouse.set((e.clientX - bounds.left) / bounds.width * 2 - 1,
    1 - (e.clientY - bounds.top) / bounds.height * 2);
  const view = activeCamera();
  ray.setFromCamera(mouse, view);
  if (captureMode) {
    const hit = ray.intersectObjects(selectableMeshes, false).find(({ object }) => isInView(object));
    if (hit) select(hit.object.userData.bodyId);
    return;
  }
  const body = pickBody(e, view, bounds);
  if (body) select(body.id);
});

/* 总览标签 */
function makeLabel(body) {
  const el = document.createElement('button');
  el.className = 'lbl';
  el.dataset.bodyId = body.id;
  el.textContent = body.name;
  el.onclick = (e) => { e.stopPropagation(); select(body.id); };
  labLayer.appendChild(el);
  labelEls.push({ el, body, width: Math.max(44, body.name.length * 12 + 8), visible: true, x: null, y: null });
}
for (const body of flightBodies.nativeList) {
  if (!captureMode || BODIES.some(cfg => cfg.id === body.id)) makeLabel(body);
}

/* ================= 主循环 ================= */
const TWO_PI = Math.PI * 2;
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const lastFreeWorld = new THREE.Matrix4();
const lastFreeProjection = new THREE.Matrix4();
let last = performance.now();
let simOrbit = 0, simSpin = 0;

function applySceneTime() {
  const comet = cometSystem.sample(simOrbit, playing && orbitPlaying ? timeScale : 0);
  nodes.comet.body.position.copy(comet.center);
  nodes.comet.body.rotation.set(.23, simSpin * TWO_PI / 14, -.16);
  const state = plutoSystem.sample(simOrbit, playing && orbitPlaying ? timeScale : 0);
  for (const cfg of PLUTO_BODIES) {
    nodes[cfg.id].body.position.copy(state[cfg.id].center);
    nodes[cfg.id].body.quaternion.copy(state[cfg.id].quaternion);
  }
  const extent = (PLUTO_CONFIG.separation + PLUTO_CONFIG.plutoRadius + PLUTO_CONFIG.charonRadius) / 2;
  const fraction = (extent - PLUTO_CONFIG.plutoRadius) / PLUTO_CONFIG.separation;
  pairAnchor.position.lerpVectors(state.pluto.center, state.charon.center, fraction);
  pairAnchor.quaternion.copy(state.pluto.quaternion);
  for (const [k, n] of Object.entries(nodes)) {
    if (!n.orbit) continue;
    n.orbit.rotation.y = k === 'moon' ? simOrbit * TWO_PI / (ORBIT_T[k] * 2.5) : simOrbit * orbitAngularSpeed(n.cfg);
    n.body.rotation.y = k === 'moon' ? MOON_NEAR_SIDE_YAW : simSpin * TWO_PI / (SPIN_T[k] * 3);
  }
  if (nodes.earth?.moonDrive) nodes.earth.moonDrive.rotation.y = simOrbit * orbitAngularSpeed(nodes.moon.cfg);
  if (activeProfile.decorative && nodes.earth?.clouds) nodes.earth.clouds.rotation.y = simSpin * TWO_PI / 22;
  for (const mn of minorMoons) applyMinorMoonMotion(mn, simOrbit);
  sunMesh.rotation.y = simSpin * TWO_PI / (SPIN_T.sun * 3);
  neptuneRings.updateTransform();
  marsAxis.updateTransform();
  marsSceneLs = lsFromGeometry(marsAxis.axisWorld(_v), nodes.mars.holder.getWorldPosition(_v2));
  marsFrost.setEdges(capEdgeDeg(marsSceneLs, 'north'), capEdgeDeg(marsSceneLs, 'south'));
  updateMagnetosphereAnchor();
  asteroidBeltFlight.update(simOrbit);
}


function updateCaptureLabels(view) {
  const placed = [];
  for (const { el, body } of labelEls) {
    const vis = showLabels && (!focused || focused.pair && body.cfg.system === 'pluto-charon');
    if (!vis) { el.style.display = 'none'; continue; }
    body.mesh.getWorldPosition(_v);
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

let habitableMarkerOrder = null, habitableMarkersShown = false;
function clearHabitableMarkers() {
  if (!habitableMarkersShown) return;
  habitableMarkersShown = false;
  for (const label of labelEls) {
    label.el.classList.remove('hz-overview-label', 'hz-marked');
    if (label.hzMarker) label.hzMarker.hidden = true;
  }
}
function updateHabitableLabels(view) {
  if (!shipView) flightBodies.sample(0);
  const sorted = habitableMarkerOrder ??= [...labelEls].sort((a, b) =>
    (PLANET_MARKERS[a.body.id]?.priority ?? 100) - (PLANET_MARKERS[b.body.id]?.priority ?? 100));
  habitableMarkersShown = true;
  const placed = [], visibleNodes = [];
  const blocked = getWindBlockedRects();
  const detailed = HABITABLE_STAGE >= 3 && habitable.overview !== 'full' && !windState.overviewActive &&
    view.position.distanceTo(controls.target) < 52;
  const rect = habitable.rect ?? habitableRect();
  const overlap = (a,b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  for (const label of sorted) {
    const { el, body } = label;
    const marker = PLANET_MARKERS[body.id];
    let visible = showLabels && isInView(body.mesh) && centerOnScreen(body, view);
    el.classList.add('hz-overview-label');
    if (visible) {
      const x = Math.round((projectedCenter.x + 1) * innerWidth / 2);
      const y = Math.round((1 - projectedCenter.y) * innerHeight / 2);
      visible = centerIsVisible(body, view);
      if (visible) {
        if (detailed && marker && !label.hzMarker) {
          const mark = label.hzMarker = document.createElement('span');
          mark.className = 'hz-body-marker ' + (marker.inside ? 'hz-inside' : 'hz-outside');
          mark.textContent = marker.label;
          el.append(mark);
        }
        // Approximate text width conservatively without causing a DOM layout
        // at each orbital update. Measured in CSS pixels at the fixed font size.
        const markerWidth = marker ? Math.max(label.width, marker.label.length * 12 + 12) : label.width;
        const bounds = (width,height) => ({left:x-width/2-2, right:x+width/2+2, top:y-height-4, bottom:y+2});
        const fits = b => b.left >= 4 && b.right <= innerWidth-4 && b.top >= rect.top-4 && b.bottom <= rect.bottom+6 &&
          !blocked.some(r => overlap(r,b)) && !placed.some(r => overlap(r,b));
        let withMarker = detailed && !!marker && fits(bounds(markerWidth,52));
        let b = bounds(withMarker ? markerWidth : label.width, withMarker ? 52 : 44);
        visible = withMarker || fits(b);
        el.classList.toggle('hz-marked', withMarker && visible);
        if (label.hzMarker) label.hzMarker.hidden = !withMarker || !visible;
        if (visible) {
          if (x !== label.x) el.style.left = x + 'px';
          if (y !== label.y) el.style.top = y + 'px';
          label.x = x; label.y = y;
          placed.push(b);
          visibleNodes.push(el);
        }
      }
    }
    if (label.visible !== visible) {
      el.style.display = visible ? '' : 'none';
      label.visible = visible;
    }
  }
  habitablePlaced = visibleNodes.map(node => node.getBoundingClientRect());
}

function updateLabels(view = activeCamera()) {
  if (captureMode) return updateCaptureLabels(view);
  if (habitableOverviewActive()) return updateHabitableLabels(view);
  habitablePlaced = [];
  clearHabitableMarkers();
  if (!shipView) flightBodies.sample(0);
  const flying = isFlightView();
  const placed = [];
  for (const label of labelEls) {
    const { el, body, width } = label;
    const pairLabel = focused?.pair && body.cfg.system === 'pluto-charon';
    let visible = showLabels && (flying ? body.id !== currentId : !focused || pairLabel) &&
      isInView(body.mesh) && centerOnScreen(body, view);
    if (visible) {
      const x = Math.round(Math.max(width / 2, Math.min(innerWidth - width / 2, (projectedCenter.x + 1) * innerWidth / 2)));
      const y = Math.round((1 - projectedCenter.y) * innerHeight / 2);
      visible = y >= 70 && !placed.some(other =>
        Math.abs(other.x - x) < (other.width + width) / 2 && Math.abs(other.y - y) < 44) &&
        centerIsVisible(body, view);
      if (visible) {
        if (x !== label.x) el.style.left = x + 'px';
        if (y !== label.y) el.style.top = y + 'px';
        label.x = x;
        label.y = y;
        placed.push(label);
      }
    }
    if (label.visible !== visible) {
      el.style.display = visible ? '' : 'none';
      label.visible = visible;
    }
  }
}

function renderFlightScene(view, now) {
  if (habitable.active && !habitableAvailable()) hideHabitable();
  if (view === cinematic?.camera && cinematic.active) cinematic.draw(now);
  else renderer.render(scene, view);
  // A newly loaded model must not replace the fallback halfway through the
  // intro handoff. Once published, the first successful foreground draw owns it.
  const foreground = exploring && shipView?.mode === 1 && shipView.renderCockpit(renderer, cinematic?.shake);
  shipUI?.setCockpitRendered(!!foreground);
  if (celestialTravelEnabled && exploring) {
    const recycled = previousTravelPose ?? {};
    previousTravelPose = displayedTravelPose; previousTravelAt = displayedTravelAt;
    displayedTravelPose = readTravelPose(view,recycled); displayedTravelAt = Number.isFinite(now) ? now : performance.now();
    if (view === camera && travelOwnsCamera()) { travelFirstFrame = false; commitTravelDraw(); }
    updateCometNucleusMarker(view);
  }
}

function updateFlightHUD(view, now, force = false) {
  if (!flightHUD || !flight) return;
  const nav = kuiperNavigation.state;
  flightHUD.update({
    camera: view, position: flight.position, target: flightBodies.byId.get(flight.targetId),
    canObserve: flight.canObserve, anchorId: flight.anchorId, mode: shipView.mode, now, force,
    landingBlocked: landingBlocked(), opticalOpen: landingOpticalOpen(flight.targetId), explorationEnabled,
    waypoint: nav.active ? nav.waypoint : null,
    direction: nav.entryPosition && flight.targetId !== 'arrokoth' ? warpTarget : null,
    phobosApproach: flight.targetId === 'phobos' ? flight.approachMetrics : null,
    phobosOccluded: flight.targetId === 'phobos' && phobosOccludedByMars(
      view.getWorldPosition(new THREE.Vector3()), flightBodies.byId.get('phobos').center,
      flightBodies.byId.get('mars').center, flightBodies.byId.get('mars').radius),
    deimosApproach: flight.targetId === 'deimos' ? flight.approachMetrics : null,
    deimosOccluded: flight.targetId === 'deimos' && phobosOccludedByMars(
      view.getWorldPosition(new THREE.Vector3()), flightBodies.byId.get('deimos').center,
      flightBodies.byId.get('mars').center, flightBodies.byId.get('mars').radius),
    deimosInside: flight.targetId === 'deimos' &&
      flight.position.clone().sub(flightBodies.byId.get('deimos').center)
        .dot(flightBodies.byId.get('deimos').center.clone().sub(flightBodies.byId.get('mars').center)) < 0,
  });
}
// Pacing affects only the final draw, never controls, clock, orbit or flight integration.
const pacer = createPacer(), heldInputs = new Set();
const allowIdle = limitsVerified && !(QUERY.get('perf') === '1' && QUERY.get('idle') === 'off');
let lastInteraction = performance.now(), lastDraw = null, endShot = null;
function clearFrameHistory() {
  lastDraw = null;
  targetFps = 60;
  pacer.reset();
  governor.reset();
}
function inputActivity(event) {
  lastInteraction = performance.now();
  const token = event.code || 'p' + event.pointerId;
  if (event.type === 'pointerdown' || event.type === 'keydown') heldInputs.add(token);
  if (event.type === 'pointerup' || event.type === 'pointercancel' || event.type === 'keyup') heldInputs.delete(token);
  if (event.type === 'blur') heldInputs.clear();
}
for (const type of ['pointerdown','pointerup','pointercancel','keydown','keyup','wheel','blur']) {
  window.addEventListener(type, inputActivity, {capture:true, passive:true});
}
function pinShot(lock) {
  if (!!endShot === lock) return;
  if (lock) endShot = governor.lock();
  else { endShot(); endShot = null; }
  clearFrameHistory();
}
function drawDue(now, force, animating) {
  const idle = allowIdle && !force && !animating && !endShot && !heldInputs.size && now-lastInteraction >= 2000 &&
    isHandheld() && !document.getElementById('ui').classList.contains('st-light-active') &&
    !document.body.classList.contains('showcase-active');
  targetFps = idle ? 30 : 60;
  if (!pacer.draw(now,idle,force)) return false;
  const gap = lastDraw === null ? 0 : now-lastDraw;
  governor.sample(now,gap,{idle,paused:force || captureMode || !window.__SCENE_READY__});
  lastDraw = idle || force ? null : now;
  return true;
}
function frame(now, _xrFrame, frozenIntroFrame = false) {
  updateTravelPauses(now);
  if (!(innerWidth > 0 && innerHeight > 0)) return;
  pinShot(travel.moving || kuiperPauses.has('warp') || kuiperPauses.has('landing') || !!camAnim || !!cinematic?.active ||
    document.body.classList.contains('showcase-active'));
  noteUpdate();
  if (habitable.active && !habitableAvailable()) hideHabitable();
  if (kuiperPauses.has('warp')) {
    if (contextLost || document.hidden || explorationActive || nativeRulebookActive) {
      warpController?.interrupt();
      return;
    }
    warpFrameAt = now;
    warpController.tick(now);
    // The flight clock stays frozen. Only camera-dependent rendering can
    // advance until the validated pose has been published at this boundary.
    const drawing = cinematic.active;
    const shotCamera = cinematic.sample(now, warpController.state);
    updateWarpUI();
    if (drawing || warpController.state.phase === 'arrived' || sceneNeedsRender) {
      const view = shotCamera ?? activeCamera();
      view.updateMatrixWorld();
      updateSolarVisuals(view);
      updateSaturnVisuals(view);
      updateNeptuneVisuals(view);
      updatePlutoVisuals(view);
      updateJupiterSystem(view);
      if (!shotCamera || warpController.state.phase === 'arrived') {
        updateLabels(view);
        updateFlightHUD(view, now, true);
      }
      renderFlightScene(view, now);
      sceneNeedsRender = false;
    }
    return;
  }
  if ((!exploring && !captureMode && !frozenIntroFrame) || explorationActive || nativeRulebookActive || kuiperPauses.size || contextLost || document.hidden) return;
  const dt = Math.max(0, Math.min((now - last) / 1000, 0.05));
  last = now;
  if (playing && orbitPlaying) simOrbit += dt * timeScale;
  if (playing && spinPlaying && !(habitable.active && windMotionQuery.matches)) simSpin += dt * timeScale;
  solarActivity.advance(dt, { playing, timeScale });
  const windWasFading = windState.fade !== (windState.enabled ? 1 : 0);
  advanceWind(windState, dt, { active: !magnetosphereState.active && !enceladusObservation?.active && !cometObservation?.active && !europaObservation?.active });
  if (magnetosphereState.active && !magnetosphereState.paused) magnetosphereState.localTime += dt;
  if (windWasFading) invalidateScene();
  applySceneTime();

  if (realSkyReturn) {
    // Keep moving anchors in sync without sending the date controls to the ship.
    if (flight) {
      const rate = playing && orbitPlaying ? timeScale : 0;
      flight.update(dt, flightBodies.sample(rate), {}, resetMotionSamples || rate !== lastOrbitRate);
      resetMotionSamples = false;
      lastOrbitRate = rate;
    }
    updateRealSkyObservation(dt);
    return;
  }
  const orbitRateForFrame = playing && orbitPlaying ? timeScale : 0;
  const sampledBodies = travel.active && shipView ? flightBodies.sample(orbitRateForFrame) : null;
  if (travelOwnsCamera()) updateTravelCamera(now);
  else if (europaObservation?.active) {
    try { europaObservation.beforeControls(dt); } catch (error) { failEuropaObservation(error); }
  } else if (camAnim) {
    const elapsed = enceladusObservation?.active
      ? (camAnim.elapsed = (camAnim.elapsed ?? 0) + dt * 1000) : now - camAnim.t0;
    const k = easeOut(Math.min(elapsed / camAnim.dur, 1));
    const anchorNow = camAnim.anchorNode
      ? focusPoint(camAnim.anchorNode, camAnim.anchorLocalTarget)
      : null;
    const goal = camAnim.anchorLocalOffset
      ? camAnim.anchorNode.body.localToWorld(camAnim.anchorLocalTarget.clone().add(camAnim.anchorLocalOffset))
      : anchorNow ? anchorNow.clone().add(camAnim.offVec) : camAnim.staticPos;
    const goalT = anchorNow || camAnim.staticTgt;
    camera.position.lerpVectors(camAnim.fromPos, goal, k);
    controls.target.lerpVectors(camAnim.fromTgt, goalT, k);
    if (k >= 1) {
      camAnim = null;
      followHold = false;
      if (focused) focused.prev.copy(focusPoint());
    }
  }

  if (!travelOwnsCamera() && !europaObservation?.active && focused && !followHold) {
    _v2.copy(focusPoint());
    if (focused.localOffset) {
      camera.position.copy(focused.node.body.localToWorld(focused.localTarget.clone().add(focused.localOffset)));
    } else camera.position.add(_v2.clone().sub(focused.prev));
    controls.target.copy(_v2);
    focused.prev.copy(_v2);
  }
  if (!travelOwnsCamera()) {
    showcase?.update(now);
    controls.update();
    refitTravelTracking(false, now);
  }
  if (europaObservation?.active) { try { europaObservation.afterControls(); } catch (error) { failEuropaObservation(error); } }
  guardSaturnCamera();
  if (focused?.localOffset && !followHold) {
    focused.localOffset.copy(focused.node.body.worldToLocal(camera.position.clone())).sub(focused.localTarget);
  }

  if (shipView) {
    try {
      const orbitRate = playing && orbitPlaying ? timeScale : 0;
      const previousTarget = flight.targetId;
      let input = habitableUI?.isDialogOpen() ? {} : shipUI.readInput();
      if (input.forward || input.turn || input.lift || input.brake) cinematic?.release();
      if ((kuiperBrake && kuiperNavigation.state.active) || (phobosBrake && flight.targetId === 'phobos') || (deimosBrake && flight.targetId === 'deimos')) input = {...input, brake: true};
      const recovery = flight.update(dt, sampledBodies ?? flightBodies.sample(orbitRate), input,
        resetMotionSamples || orbitRate !== lastOrbitRate);
      if (recovery === 'recovered') { shipUI.clearInput(); input = {}; }
      if (travel.active && (recovery === 'recovered' || (previousTarget && !flight.targetId))) { endTravel('recovery',null,false); }
      if (previousTarget && !flight.targetId && !enceladusObservation?.active && !cometObservation?.active && !europaObservation?.active) {
        suspendKuiper();
        currentId = null;
        currentHl = null;
        focused = null;
        setSolo(null);
        syncUI(null);
        notifySelection(null);
      }
      resetMotionSamples = false;
      lastOrbitRate = orbitRate;
      if (kuiperNavigation.state.active && !travel.active) {
        kuiperFlightTime += dt;
        kuiperNavigation.update({position: flight.position, velocity: flight.velocity,
          input, neptune: flightBodies.byId.get('neptune'), target: flightBodies.byId.get(flight.targetId),
          sun: flightBodies.byId.get('sun').center, canObserve: flight.canObserve, anchorId: flight.anchorId,
          mode: shipView.mode, time: kuiperFlightTime, shipId: shipView.ship.uuid});
      }
      if (input.brake) input = {};
      shipView.update(now, flight, input, appliedLevel<5 && graphicsEnabled('nozzleBounce',currentId));
      const showPath=!kuiperPauses.size && gfxRecentPath && graphicsEnabled('flightTrail',currentId) && appliedLevel<5 &&
        [2,3].includes(shipView.mode) && !reduceMotion && !windMotionQuery.matches && !cinematic?.active &&
        !['preparing','transit'].includes(warpController?.state?.phase) && recovery!=='recovered' && !flight.parked && !flight.anchorId &&
        flight.copyVisualReference(gfxReference);
      shipView.updateTrail({time:now/1000,position:flight.position,reference:gfxReference,epoch:flight.visualReferenceId,allowed:showPath});
      shipUI.updateThrust(shipView.thrusterOutput);
      audio.setThrust({ ...input, mode: shipView.mode, parked: flight.parked,
        anchored: !!flight.anchorId, recovered: recovery === 'recovered' });
      syncAudioEvents({ quiet: recovery === 'recovered' });
    } catch (error) {
      useOriginalView(error);
    }
  }

  nodes.earth.body.getWorldPosition(_v);
  uSunDir.value.copy(_v).normalize().negate();

  if (cinematic?.active) invalidateScene();
  const view = cinematic?.sample(now, warpController?.state) ?? activeCamera();
  view.updateMatrixWorld();
  nodes.phobos.phobosModel.update(view, innerHeight);
  nodes.deimos.deimosModel.update(view, innerHeight);
  updateKuiper(view, now);
  updatePhobosOptics(now);
  updateDeimosOptics(now);
  updateSolarVisuals(view);
  updatePlutoVisuals(view);
  updateNeptuneVisuals(view);
  updateJupiterSystem(view);
  updateSaturnVisuals(view);
  updateHabitable(view, now);
  updateWindVisuals(view, dt);
  updateCometVisuals(view);
  updateCometObservation(view, dt);
  updateEnceladusObservation(view, dt);
  updateEuropaObservation(view, dt);
  solarUI.update(!playing || !timeScale);
  const demo = solarActivity.demo;
  audio.setSolarDemo({ ...demo, audible: !!demo && currentId === 'sun' &&
    playing && timeScale > 0 && solarActivity.options.enabled && solarActivity.options.animate });
  updateLabels(view);
  updateHabitableMapLabels(view);
  flightLight?.update(now, currentId);
  updateFlightHUD(view, now);
  updateWarpUI();
  const staticFreeView = shipView?.mode === 4 && flight.parked && !travel.moving && !camAnim &&
    !(playing && timeScale && (orbitPlaying || spinPlaying ||
      (solarActivity.options.animate && solarVisuals?.needsAnimation)));
  if (!staticFreeView || windVisuals?.needsAnimation || magnetosphereVisuals?.needsAnimation || enceladusObservation?.needsAnimation || cometVisuals?.needsAnimation || cometObservation?.needsAnimation || europaObservation?.needsAnimation || sceneNeedsRender ||
      !lastFreeWorld.equals(view.matrixWorld) || !lastFreeProjection.equals(view.projectionMatrix)) {
    if (!drawDue(now, staticFreeView || frozenIntroFrame || captureMode || !window.__SCENE_READY__,
        travel.moving || !!demo || !!windVisuals?.needsAnimation || !!cometObservation?.needsAnimation ||
        !!magnetosphereVisuals?.needsAnimation || !!enceladusObservation?.needsAnimation ||
        !!europaObservation?.needsAnimation || surfaceBlends.active === true)) return;
    renderFlightScene(view, now);
    sceneNeedsRender = !staticFreeView || travelLayoutDirty;
    if (staticFreeView) {
      lastFreeWorld.copy(view.matrixWorld);
      lastFreeProjection.copy(view.projectionMatrix);
    }
  } else if (lastDraw !== null) clearFrameHistory();
  window.__SCENE_READY__ = true;
}
// Synchronize the celestial bodies before spawn without advancing simulation time.
if (!captureMode) applySceneTime();

function resetFrameClock(event) {
  updateTravelPauses(performance.now());
  if (travel.active && (event?.type === 'freeze' || event?.type === 'pagehide')) travel.pause('lifecycle',performance.now());
  if (travel.active && (event?.type === 'resume' || event?.type === 'pageshow')) travel.resume('lifecycle',performance.now());
  if (travel.active) travelLayoutDirty = true;
  heldInputs.clear();
  lastInteraction = performance.now();
  clearFrameHistory();
  pinShot(kuiperPauses.has('warp') || kuiperPauses.has('landing'));
  if (contextLost || document.hidden || ['freeze', 'pagehide'].includes(event?.type)) {
    warpController?.interrupt();
    cinematic?.reset();
  }
  invalidateScene();
  last = performance.now();
  resetMotionSamples = true;
  flight?.resetSamples();
  shipView?.clearTrail();
  shipUI?.clearInput();
  if (audioReady) audioEvents.prime(audioSnapshot());
  const stopped = explorationActive || nativeRulebookActive || kuiperPauses.size || contextLost || document.hidden || ['freeze', 'pagehide'].includes(event?.type);
  if (!exploring && !stopped) return;
  if (stopped) { hideHabitable(); audio.suspend(event?.type ?? 'webgl'); }
  else { audio.setThrust({}); audio.resume(); }
}
for (const event of ['visibilitychange', 'freeze', 'resume']) {
  document.addEventListener(event, resetFrameClock);
}
window.addEventListener('pagehide', resetFrameClock);
window.addEventListener('pageshow', resetFrameClock);
renderer.domElement.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  contextLost = true;
  showcase?.exit();
  deimosOptics?.invalidateAssessment();
  shipUI?.setCockpitRendered(false);
  renderer.setAnimationLoop(null);
  resetFrameClock();
});
renderer.domElement.addEventListener('webglcontextrestored', () => {
  contextLost = false;
  deimosOptics?.invalidateAssessment();
  resetFrameClock();
  if (captureMode) renderStill(simOrbit);
  else if (exploring && !explorationActive && !nativeRulebookActive && !kuiperPauses.has('escort') && !kuiperPauses.has('earth-ascent')) renderer.setAnimationLoop(frame);
});

/* ================= resize ================= */
addEventListener('resize', () => {
  if (kuiperPauses.has('escort') || kuiperPauses.has('earth-ascent')) return;
  if (!(innerWidth > 0 && innerHeight > 0)) { resetFrameClock(); return; }
  resizeSurface();
  if (travel.active) travelLayoutDirty = true;
  if (explorationActive && !stagedSurvey) { explorationNeedsResize = true; return; }
  invalidateScene();
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  shipView?.resize();
  renderer.setSize(innerWidth, innerHeight);
  void requestEuropaQuality();
  if (focused?.pair && focused.localOffset && !isFlightView()) {
    const extent = (PLUTO_CONFIG.separation + PLUTO_CONFIG.plutoRadius + PLUTO_CONFIG.charonRadius) / 2;
    focused.localOffset.setLength(safeViewDistance(extent));
    camera.position.copy(pairAnchor.localToWorld(focused.localTarget.clone().add(focused.localOffset)));
  }
  if (isShowcaseActive()) return;
  refitObservationViews();
  if (windState.overviewActive) fitWindOverview(true);
  else if (habitableOverviewActive()) fitHabitableOverview(true);
  habitableUI?.relayout();
  syncWindUI();
  if (captureMode) {
    controls.update();
    camera.updateMatrixWorld();
    updateLabels(camera);
    window.__render();
  }
});

/* ================= 钩子 ================= */
window.__render = () => {
  if (realSkyReturn) return updateRealSkyObservation(0);
  if (europaObservation?.active) { europaObservation.beforeControls(); controls.update(); europaObservation.afterControls(); }
  guardSaturnCamera();
  const view = activeCamera();
  view.updateMatrixWorld();
  updateSolarVisuals(view);
  updatePlutoVisuals(view);
  updateNeptuneVisuals(view);
  updateJupiterSystem(view);
  updateSaturnVisuals(view);
  updateHabitable(view, performance.now());
  updateWindVisuals(view);
  if (habitable.enabled) { updateLabels(view); updateHabitableMapLabels(view); }
  updateCometVisuals(view);
  updateCometObservation(view);
  updateEnceladusObservation(view);
  updateEuropaObservation(view);
  renderFlightScene(view);
};
window.__views = {
  realSky: () => enterRealSkyObservation(),
  saturnClose: () => select('saturn', 'saturn-ring-close'),
  neptuneRings: () => select('neptune', 'neptune-rings'),
  neptuneAdams: () => select('neptune', 'neptune-adams'),
  pluto: () => select('pluto', 'default'),
  heart: () => select('pluto', 'heart'),
  charon: () => select('charon', 'default'),
  pair: () => select(['pluto', 'charon'].includes(currentId) ? currentId : 'pluto', 'pair'),
  sun: () => select('sun', 'detail'),
  prominence: () => select('sun', 'prominence'),
  home: () => overview(),
  moon: () => select('moon', 'terminator'),
  moonlit: () => select('moon', 'lit'),
  earth: () => select('earth'),
  saturn: () => select('saturn'),
  comet: () => select('comet'),
  cometNucleus: () => select('comet', 'comet-nucleus'),
  cometTails: () => enterCometObservation(),
  enceladus: () => select('enceladus'),
  enceladusPlume: () => select('enceladus', 'enceladus-plume'),
  enceladusERing: () => select('enceladus', 'enceladus-e-ring'),
  enceladusInterior: () => select('enceladus', 'enceladus-interior'),
  europa: () => select('europa'),
  europaFissures: () => select('europa','europa-fissures'),
  europaHypothesis: () => select('europa','europa-hypothesis'),
  jupiter: () => select('jupiter'),
  top: () => { endRealSkyObservation(false); if (europaObservation?.active) endEuropaObservation(false); if (cometObservation?.active) endCometObservation(false); focused = null; setSolo(null); camera.position.set(0, 30, 0.01); controls.target.set(0, 0, 0); },
};
for (const key of Object.keys(window.__views)) {
  const view = window.__views[key];
  window.__views[key] = (...args) => audioAction(() => view(...args), { quiet: true });
}
window.__select = (...args) => audioAction(() => select(...args), { quiet: true });
window.__overview = () => audioAction(overview, { quiet: true });
window.__openInfo = () => audioAction(() => openPanel('details'), { quiet: true });
window.__screenPosOf = (id) => {
  const n = nodes[id];
  if (!n) return null;
  const v = n.body.getWorldPosition(new THREE.Vector3()).project(activeCamera());
  return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight, v.z];
};
window.__dbgState = () => ({
  adaptive: {...governor.info(),appliedLevel,targetFps,renderDprScale},
  graphics: { trailVisible: !!shipView?.trailVisible, trailEnabled: gfxRecentPath, speedBlurEnabled: gfxSpeedBlur },
  habitableZone: { ...habitable, visuals: habitableVisuals?.getState() ?? null },
  realSky: { active: !!realSkyReturn?.ready, loading: !!realSkyReturn && !realSkyReturn.ready },
  asteroidBelt: asteroidBeltFlight.debug(),
  jupiterSystem: jupiterSystemFlight.debug(),
  moonFacingDeg: nodes.moon?.body && nodes.earth?.body ? (() => {
    const moon = nodes.moon.body;
    const direction = nodes.earth.body.getWorldPosition(new THREE.Vector3())
      .sub(moon.getWorldPosition(new THREE.Vector3())).normalize();
    const front = new THREE.Vector3(1, 0, 0).transformDirection(moon.matrixWorld);
    return THREE.MathUtils.radToDeg(front.angleTo(direction));
  })() : null,
  introLanding: introLanding(),
  magnetosphere: { ...magnetosphereState, ...(magnetosphereVisuals?.getState({ samples: captureMode }) ?? {}),
    active: magnetosphereState.active, safeRect: magnetosphereSafeRect },
  enceladus: { ...enceladusObservation?.getState(),
    texture: { standard: !!enceladusTexture.standard, detail: !!enceladusTexture.detail,
      pending: enceladusTexture.pending, error: enceladusTexture.error } },
  currentId,
  europa: { ...europaObservation?.getState(), surface: europaSurface?.getState() },
  comet: { normal: { time: cometSystem.state.time, center: cometSystem.state.center.toArray(),
      velocity: cometSystem.state.velocity.toArray(), baseVelocity: cometSystem.state.baseVelocity.toArray(),
      out: cometSystem.state.out.toArray(), heading: cometSystem.state.heading.toArray(),
      distance: cometSystem.state.distance, activity: cometSystem.state.activity,
      directionAngleDeg: cometSystem.state.directionAngleDeg },
    observation: cometObservation?.getState() ?? { active: false },
    visuals: cometVisuals?.getState({ samples: captureMode }) ?? null },
  wind: { ...windState, ...(windVisuals?.getState({ samples: captureMode }) ?? {}),
    safeRect: windState.overviewActive ? windOverviewSafeRect : null, error: windError },
  saturnDetail: { ...(saturnDetail?.getState() ?? {}), safeRect: saturnSafeRect,
    frameMatrix: nodes.saturn.tiltG.matrixWorld.toArray(),
    cameraLocal: isSaturnRingCloseView() ? nodes.saturn.tiltG.worldToLocal(camera.position.clone()).toArray() : null },
  neptune: {
    emphasis: neptuneEmphasis, preset: focused?.neptunePreset ?? null,
    frameMatrix: neptuneRings.frame.matrixWorld.toArray(),
    bodyQuaternion: nodes.neptune.body.quaternion.toArray(),
    visible: neptuneRings.mesh.visible, projectedOuterRadius: neptuneRings.projectedOuterRadius,
    visibility: neptuneRings.visibility, safeRect: neptuneSafeRect,
    ringGeometryId: neptuneRings.mesh.geometry.id, ringMaterialId: neptuneRings.mesh.material.id,
  },
  mars: {
    ls: marsSceneLs,
    subsolarLatDeg: THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(
      marsAxis.axisWorld().dot(nodes.mars.holder.getWorldPosition(new THREE.Vector3()).negate().normalize()), -1, 1))),
    northEdgeDeg: capEdgeDeg(marsSceneLs, 'north'), southEdgeDeg: capEdgeDeg(marsSceneLs, 'south'),
    axisWorld: marsAxis.axisWorld().toArray(), frameMatrix: marsAxis.frame.matrixWorld.toArray(),
    frost: marsFrost.getState(),
  },
  audio: audio.getState(),
  focused: focused ? focused.node.cfg.id : null,
  cam: camera.position.toArray().map((x) => +x.toFixed(3)),
  tgt: controls.target.toArray().map((x) => +x.toFixed(3)),
  viewMode: shipView?.mode ?? 4, cockpitFov: shipView?.cockpitFov ?? camera.fov,
  viewFov: (cinematic?.camera ?? activeCamera()).fov,
  viewPosition: (cinematic?.camera ?? activeCamera()).position.toArray(),
  viewQuaternion: (cinematic?.camera ?? activeCamera()).quaternion.toArray(),
  shipPosition: shipView?.ship.position.toArray() ?? null, shipVisible: shipView?.ship.visible ?? false,
  cockpitReady: shipView?.cockpitReady ?? false,
  shipMaterialQuality: shipView?.materialQuality ?? null,
  cockpit3D: document.getElementById('cockpit-frame').dataset.model === '3d',
  thrusterOutput: shipView ? { ...shipView.thrusterOutput } : null,
  targetId: flight?.targetId ?? currentId, anchorId: flight?.anchorId ?? null,
  ...(celestialTravelEnabled && localQA ? {navigationTargetId:flight?.targetId ?? null,
    celestialTravel:{phase:travel.state.phase,pendingId:travel.state.pendingId,committedId:travel.state.committedId,
      requestId:travel.state.requestId,sessionId:travel.state.sessionId,trackingKind:travel.state.trackingKind,
      originMode:travel.state.origin?.mode ?? null,elapsedMs:travel.state.elapsedMs,durationMs:travel.state.durationMs,
      completionCount:travelCompletionCount,minClearance:Number.isFinite(travelMinClearance)?travelMinClearance:null,
      fallbackReason:travelFallbackReason,pausedMs:travel.state.pausedMs,pauseReasons:[...travel.state.pauseReasons],
      safeRect:travelPlan?.framing?.safeRect ?? null,uranusRings:!!uranusTravelRings?.mesh.visible,
      drawnPose:displayedTravelPose?{eye:displayedTravelPose.eye.toArray(),quaternion:displayedTravelPose.quaternion.toArray(),fovY:displayedTravelPose.fovY,principalPointPx:displayedTravelPose.principalPointPx}:null}} : {}),

  warp: warpController ? {
    ...warpController.state, cinematic: cinematic?.debug(),
    departure: warpController.state.departure ? {...warpController.state.departure,
      position: warpController.state.departure.position?.toArray()} : null,
    candidate: warpController.state.candidate ? {...warpController.state.candidate,
      position: warpController.state.candidate.position.toArray(), forward: warpController.state.candidate.forward.toArray()} : null,
    lastEntry: kuiperNavigation.state.entryPosition?.toArray() ?? null,
    atEntry: warpAtEntry, paused: kuiperPauses.has('warp'),
  } : null,
  kuiper: { ...kuiperNavigation.state,
    entryPosition: kuiperNavigation.state.entryPosition?.toArray() ?? null,
    waypoint: kuiperNavigation.state.waypoint?.toArray?.() ?? kuiperNavigation.state.waypoint,
    lod: kuiperWorld?.status.lod ?? null, model: kuiperWorld?.status ?? null,
    paused: kuiperPauses.size > 0 || explorationActive, speedProfile: flight?.speedProfile ?? null,
    optical: {eligible: kuiperOpticalEligible, ready: Boolean(kuiperAssessment?.evidence),
      view: kuiperAssessment?.evidence?.view ?? null, reason: kuiperAssessment?.reason ?? '', ...kuiperAssessment}},
  parked: flight?.parked ?? false, input: shipUI?.readInput() ?? null,
  shipVelocity: flight?.velocity.toArray() ?? null, heading: flight?.heading ?? null,
  yawRate: flight?.yawRate ?? null, clearance: flight?.clearance ?? null,
  canObserve: flight?.canObserve ?? false, relativeSpeed: flight?.relativeSpeed ?? null,
  surfaceDistance: flight?.targetId ? Math.max(0, flight.position.distanceTo(flightBodies.byId.get(flight.targetId).center) - flightBodies.byId.get(flight.targetId).radius) : null,
  deimos: { lod: nodes.deimos.deimosModel.lod, ready: nodes.deimos.deimosModel.ready,
    state: nodes.deimos.deimosModel.state, version: nodes.deimos.deimosModel.version,
    quaternion: nodes.deimos.body.getWorldQuaternion(new THREE.Quaternion()).toArray(),
    center: flightBodies?.byId.get('deimos')?.center.toArray(),
    velocity: flightBodies?.byId.get('deimos')?.velocity.toArray(),
    radius: nodes.deimos.deimosModel.radius,
    approach: flight?.targetId === 'deimos' ? flight.approachMetrics : null, reading: deimosReading, opticalOpen: Boolean(deimosOptics?.opticalOpen), opticalAssessment: deimosOptics?.assessment ?? null },
  phobos: { lod: nodes.phobos.phobosModel.lod, ready: nodes.phobos.phobosModel.ready,
    state: nodes.phobos.phobosModel.state, version: nodes.phobos.phobosModel.version,
    quaternion: nodes.phobos.body.getWorldQuaternion(new THREE.Quaternion()).toArray(),
    landmarks: { center: nodes.phobos.phobosModel.landmarks.center.toArray(),
      rim: nodes.phobos.phobosModel.landmarks.rim.map(p => p.toArray()),
      floor: nodes.phobos.phobosModel.landmarks.floor.map(p => p.toArray()) },
    approach: flight?.targetId === 'phobos' ? flight.approachMetrics : null,
    reading: phobosReading, opticalOpen: Boolean(phobosOptics?.opticalOpen), opticalAssessment: phobosOptics?.assessment ?? null },
  targets: flightBodies.list.map(body => ({ id: body.id, parentId: body.parentId, center: body.center.toArray(), radius: body.radius, velocity: body.velocity.toArray() })),
  solar: { time: solarActivity.time, options: { ...solarActivity.options },
    regionCount: solarActivity.sample().regionCount,
    demo: solarActivity.demo ? { ...solarActivity.demo } : null,
    projectedDiameter: solarVisuals?.projectedDiameter ?? 0,
    needsAnimation: solarVisuals?.needsAnimation ?? false },
  pluto: { options: { ...plutoOptions }, time: plutoSystem.state.time,
    center: plutoSystem.state.center.toArray(), velocity: plutoSystem.state.velocity.toArray(),
    plutoQuaternion: plutoSystem.state.pluto.quaternion.toArray(), charonQuaternion: plutoSystem.state.charon.quaternion.toArray(),
    pair: focused?.pair ?? false },
  quality, requestedQuality, surfaceOwner, surfaceTextures: textureStats(), currentHl, simOrbit, simSpin, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
});

/* 임의 시점으로 이동하고 그 프레임을 명시적으로 그립니다. */
function renderStill(t = simOrbit) {
  invalidateScene();
  simOrbit = Number.isFinite(Number(t)) ? Math.max(0, Number(t)) : 0;
  simSpin = simOrbit;
  solarActivity.seek(simOrbit);
  camAnim = null;
  followHold = false;
  applySceneTime();
  flightBodies.sample(0);
  if (europaObservation?.active) europaObservation.beforeControls();
  else if (focused) {
    const p = focusPoint();
    if (focused.localOffset) {
      camera.position.copy(focused.node.body.localToWorld(focused.localTarget.clone().add(focused.localOffset)));
    } else camera.position.add(p.clone().sub(focused.prev));
    controls.target.copy(p);
    focused.prev.copy(p);
  }
  controls.update();
  if (europaObservation?.active) { try { europaObservation.afterControls(); } catch (error) { failEuropaObservation(error); } }
  guardSaturnCamera();
  camera.updateMatrixWorld();
  updateSolarVisuals(camera);
  updatePlutoVisuals(camera);
  updateNeptuneVisuals(camera);
  updateJupiterSystem(camera);
  updateSaturnVisuals(camera);
  updateWindVisuals(camera);
  updateCometVisuals(camera);
  updateCometObservation(camera);
  updateEnceladusObservation(camera);
  updateEuropaObservation(camera);
  solarUI.update(!playing || !timeScale);
  updateLabels(camera);
  renderer.render(scene, camera);
}
// Local browser QA: place the ship outside the real collision margin, then
// let the ordinary flight solver establish arrival and handle the button.
if (import.meta.env.DEV) {
  window.__probeLandingQA = id => {
    if (!flight || !shipView || explorationActive || !flightBodies.byId.has(id)) return false;
    setPlaying(false);
    if (['phobos','deimos'].includes(id)) selectMarsMoonTarget(id);
    else select(id);
    changeView(1,true,false);
    const bodies=flightBodies.sample(0), target=flightBodies.byId.get(id);
    const distance=target.radius+Math.max(.004,target.radius*.06)+.009+.027;
    const directions=[target.ringNormal?.clone(),new THREE.Vector3(0,1,0),new THREE.Vector3(0,-1,0),new THREE.Vector3(1,0,0),new THREE.Vector3(-1,0,0)].filter(Boolean);
    for(const outward of directions){
      const position=target.center.clone().addScaledVector(outward.normalize(),distance);
      if(!flight.arriveAtWaypoint({position,forward:target.center.clone().sub(position),bodies}))continue;
      flight.velocity.copy(target.velocity);
      resetMotionSamples=true;invalidateScene();return true;
    }
    return false;
  };
}
// Enabled only in dedicated local QA builds. Shipping builds have no pose setter.
if (import.meta.env.DEV || import.meta.env.VITE_PHOBOS_QA === '1') {
  window.__phobosQA = ({ positionLocal, lookAtLocal = [0, 0, 0], velocityLocal = [0, 0, 0], time } = {}) => {
    if (!flight || !shipView || !Array.isArray(positionLocal) || positionLocal.length !== 3) return false;
    if (Number.isFinite(time)) { setPlaying(false); simOrbit = time; applySceneTime(); }
    const bodies = flightBodies.sample(playing && orbitPlaying ? timeScale : 0);
    const moon = nodes.phobos.body;
    const position = moon.localToWorld(new THREE.Vector3(...positionLocal));
    const forward = moon.localToWorld(new THREE.Vector3(...lookAtLocal)).sub(position).normalize();
    const velocity = new THREE.Vector3(...velocityLocal).applyQuaternion(moon.getWorldQuaternion(new THREE.Quaternion()));
    if (!flight.arriveAtWaypoint({position, forward, bodies})) return false;
    flight.velocity.copy(velocity).add(flightBodies.byId.get('phobos').velocity);
    selectPhobosTarget();
    changeView(1, true, false);
    flight.setSpeedProfile('precision');
    resetMotionSamples = true;
    shipView.update(performance.now(), flight, {});
    const view = activeCamera();
    view.updateMatrixWorld();
    nodes.phobos.phobosModel.update(view, innerHeight);
    invalidateScene();
    return true;
  };
}
// Deterministic local/world fixtures never ship in production builds.
if (import.meta.env.DEV || import.meta.env.VITE_DEIMOS_QA === '1') {
  window.__deimosQA = ({ positionLocal, positionWorld, lookAtLocal = [0, 0, 0], lookAtWorld,
    velocityLocal = [0, 0, 0], time } = {}) => {
    const coords = positionWorld ?? positionLocal;
    if (!flight || !shipView || !Array.isArray(coords) || coords.length !== 3 || !coords.every(Number.isFinite)) return false;
    if (Number.isFinite(time)) { setPlaying(false); simOrbit = time; applySceneTime(); }
    const bodies = flightBodies.sample(playing && orbitPlaying ? timeScale : 0);
    const moon = nodes.deimos.body;
    const position = positionWorld ? new THREE.Vector3(...positionWorld) : moon.localToWorld(new THREE.Vector3(...positionLocal));
    const aim = lookAtWorld ? new THREE.Vector3(...lookAtWorld) : moon.localToWorld(new THREE.Vector3(...lookAtLocal));
    const forward = aim.sub(position).normalize();
    const velocity = new THREE.Vector3(...velocityLocal).applyQuaternion(moon.getWorldQuaternion(new THREE.Quaternion()));
    if (!flight.arriveAtWaypoint({position, forward, bodies})) return false;
    flight.velocity.copy(velocity).add(flightBodies.byId.get('deimos').velocity);
    selectDeimosTarget();
    changeView(1, true, false);
    flight.setSpeedProfile('precision');
    resetMotionSamples = true;
    shipView.update(performance.now(), flight, {});
    const view = activeCamera();
    view.updateMatrixWorld();
    nodes.deimos.deimosModel.update(view, innerHeight);
    invalidateScene();
    return true;
  };
}
window.__seek = (t) => {
  audio.reset();
  audioAction(() => { setPlaying(false); renderStill(t); }, { quiet: true });
  if (audioReady) audioEvents.prime(audioSnapshot());
};
window.__play = () => {
  audioAction(() => setPlaying(true), { quiet: true });
  last = performance.now();
  renderer.setAnimationLoop(frame);
};

/* 시작: 픽셀 달 소개 후 전체 태양계로 진입합니다. */
enceladusObservation = createEnceladusObservation({
  body: nodes.enceladus.body, frame: nodes.saturn.tiltG,
  radius: nodes.enceladus.cfg.R * K, orbitRadius: nodes.enceladus.cfg.orbitD * K,
  hostRadius: nodes.saturn.cfg.R * K, reduceMotion,
  onMode: enterEnceladusObservation, onExit: () => endEnceladusObservation(),
  onResize(refit = true) { if (refit) fitEnceladusObservation(true); else invalidateScene(); },
});
europaObservation = createEuropaObservation({
  body: nodes.europa.body, jupiter: nodes.jupiter.body,
  radius: nodes.europa.cfg.R * K, hostRadius: nodes.jupiter.cfg.R * K,
  camera, controls, reduceMotion, captureMode,
  onExit: () => endEuropaObservation(),
  onChange: invalidateScene, onRetry: () => void requestEuropaQuality(true), onError: failEuropaObservation,
});
europaObservation.setSurfaceStatus(europaSurface.getState());
syncUI(null);
void loadEnceladusMaps();
track(() => europaSurface.request('standard'), '유로파');
track(() => Promise.resolve(), '초기화');

function introLanding() {
  if (!shipView) return null;
  const canvas = renderer.domElement;
  const moon = nodes.moon;
  return projectIntroMoon(activeCamera(), moon.body.getWorldPosition(_v), moon.cfg.R * K,
    canvas.clientWidth, canvas.clientHeight);
}

function scheduleInitialMoonDetail() {
  if (!needsInitialMoonDetail) return;
  requestAnimationFrame(() => {
    if (explorationActive || !needsInitialMoonDetail) return;
    needsInitialMoonDetail = false;
    if (currentId === 'moon' && !isHandheld()) applyQualityToBody(nodes.moon.cfg);
  });
}

function renderIntroCockpit() {
  if (!introShipPrepared || contextLost || document.hidden) return;
  invalidateScene();
  last = performance.now();
  frame(last, undefined, true);
}

function prepareIntroDestination(route, { signal }) {
  if (!introShipPrepared) {
    overview();
    startShipViews();
    introShipPrepared = true;
  }
  if (route === 'pilot') return;
  // A late import or React commit belongs only to the original request.
  // Keep the host laid out, inert and covered until its first card is ready.
  return new Promise((resolve, reject) => {
    const stage = {
      signal, focus: null,
      ready(target) {
        if (stage !== stagedSurvey || signal.aborted) return;
        stage.focus = target;
        resolve();
      },
      fail(error) {
        if (stage !== stagedSurvey) return;
        cancel();
        reject(error);
      },
      detach() { signal.removeEventListener('abort', abort); },
    };
    function cancel() {
      stage.detach();
      if (stage !== stagedSurvey) return;
      stagedSurvey = null;
      explorationCleanup?.();
      explorationCleanup = null;
      explorationLoading = false;
      explorationActive = false;
      explorationReturnFocus = null;
      const host = document.getElementById('exploration-host');
      host.hidden = true;
      delete host.dataset.introPending;
      host.inert = false;
      explorationEntry.disabled = false;
      explorationEntry.removeAttribute('aria-busy');
    }
    function abort() {
      cancel();
      reject(new DOMException('관측 진입 취소', 'AbortError'));
    }
    stagedSurvey = stage;
    if (signal.aborted) { abort(); return; }
    signal.addEventListener('abort', abort, { once: true });
    void openExploration({ bodyId: 'moon' }, explorationEntry, stage);
  });
}

function publishIntroDestination(route, { failedSurvey } = {}) {
  exploring = true;
  audioEvents.prime(audioSnapshot());
  audioReady = true;
  shipUI?.clearInput();
  if (route === 'survey' && stagedSurvey) {
    const stage = stagedSurvey;
    stage.detach();
    stagedSurvey = null;
    const host = document.getElementById('exploration-host');
    document.body.classList.add('survey-active');
    delete host.dataset.introPending;
    host.inert = false;
    // A chosen intro cue may still be finishing when the survey is ready.
    // Keep that short tail without delaying the actual view handoff; never
    // suspend a later flight or a different survey after the user has left.
    const startedAt = explorationStart;
    const remaining = audio.introCueRemaining?.() ?? 0;
    if (remaining > 0 && !document.hidden) {
      setTimeout(() => {
        if (explorationActive && explorationStart === startedAt) audio.suspend();
      }, Math.min(1500, remaining + 25));
    } else audio.suspend();
    stage.focus?.focus({ preventScroll: true });
    return;
  }
  if (failedSurvey) {
    statusEl.dataset.introNotice = '관측 화면을 열지 못했어요. 장비로 관측하기를 눌러 다시 시도해 주세요.';
    clearStatus();
  }
  const viewport = document.getElementById('viewport');
  viewport.focus({ preventScroll: true });
  renderIntroCockpit();
  performance.mark('solar-cockpit-first-frame');
  document.dispatchEvent(new Event('solar:intro-first-native-frame'));
  shipView?.startAssets();
  // Disregard time spent compositing or compiling the first native frame.
  last = performance.now();
  if (!contextLost) renderer.setAnimationLoop(frame);
  if (classroomLink) {
    const link = classroomLink;
    classroomLink = null;
    if (link.go) audioAction(() => select(link.go, 'default'), { quiet:true });
    else if (link.lesson === 'comet-escort' || link.lesson === 'comet-escort-3') void openCometEscort({ classroom: true, roundLimit: link.lesson === 'comet-escort-3' ? 3 : 4 });
    else if (link.lesson) void openExploration({ bodyId:'moon', activityId:recommendedActivity('moon').id }, explorationEntry);
    else document.dispatchEvent(new CustomEvent('solar-time:open', { detail:link }));
  } else scheduleInitialMoonDetail();
}

let classroomLink = parseClassroomLink(location.search);
if (classroomLink?.lesson && !explorationEnabled) classroomLink = null;
let intro = { finish: () => {} };
let introSoundGesture = 0;
if (captureMode) {
  document.getElementById('intro')?.remove();
  for (const id of ['experience', 'ui']) document.getElementById(id).inert = false;
} else {
  intro = startIntro({
    ready: window.__ready, rendererCanvas: renderer.domElement,
    createMotion: async () => createIntroMotion({ renderer, qualityLevel:shotLevel(),
      texture: await introTextures.moon, textures: { ...introTextures } }),
    onGesture(route) {
      if (audio.settings.enabled && audio.settings.volume > 0) {
        audio.unlockFromGesture().then(unlocked => {
          if (!unlocked || document.hidden) return;
          audio.playIntroCue(route);
        });
      }
    },
    onIntroSoundState: () => audio.settings.enabled && audio.settings.volume > 0,
    onIntroSoundToggle(event) {
      if (!event.isTrusted) return;
      const id = ++introSoundGesture;
      if (audio.settings.enabled && audio.settings.volume > 0) {
        audio.setEnabled(false);
        return;
      }
      audio.setEnabled(true);
      return audio.unlockFromGesture().then(unlocked => {
        if (unlocked && id === introSoundGesture && audio.getState().active && !document.hidden) audio.playCue('sound-on');
      });
    },
    prepare: prepareIntroDestination, getLanding: introLanding,
    renderPilotFrame: renderIntroCockpit, publish: publishIntroDestination,
  });
  window.__ready.then(() => refineDesktopBases());
  if (classroomLink) window.__ready.then(() => intro.finish(), () => {});
  window.__ready.then(() => warmCockpitAssets({ renderer, uploadTexture, scene, camera, earth: nodes.earth.body, moon: nodes.moon.body,
    canWarm: () => !introShipPrepared && !contextLost && !document.hidden }));
}

if (!captureMode) showcase = installShowcase({
  camera, controls, invalidate: invalidateScene,
  preparing: () => !!camAnim,
  allowed: () => exploring && !isFlightView() && !contextLost && !realSkyReturn && !movingTravel() &&
    !explorationActive && !explorationLoading && !remasterActive && !nativeRulebookActive &&
    !kuiperPauses.size && !cinematic?.active && !document.querySelector('dialog[open]') &&
    !europaObservation?.active && !enceladusObservation?.active && !cometObservation?.active && !magnetosphereState.active,
  prepare: () => { shipUI?.clearInput(); },
});

windUI = createSolarWindUI({
  onToggle: () => {
    if (europaObservation?.active) endEuropaObservation();
    if (enceladusObservation?.active) endEnceladusObservation();
    if (cometObservation?.active) endCometObservation();
    setWindScan(!windState.enabled);
  },
  onPause: () => { windState.paused = !windState.paused; windChanged(); },
  onField: () => { windState.showField = !windState.showField; windChanged(); },
  onMagnetosphere: active => active ? enterMagnetosphere() : endMagnetosphere(),
  onLocalPause: paused => { magnetosphereState.paused = paused; windChanged(); },
});
syncWindUI();
habitableUI = createHabitableZoneUI({
  onToggle: setHabitableEnabled, onOverview: setHabitableOverview, onShell: setHabitableShell,
  onChange() {
    if (habitableUI?.isDialogOpen()) {
      shipUI?.clearInput();
      habitable.previousAU = null;
      habitable.notice = null;
      habitableUI.clearNotice();
    }
    invalidateScene();
  },
});
syncHabitableUI();
window.addEventListener('keydown', event => {
  if (event.defaultPrevented || !isFlightView() || !habitable.enabled && event.target.id !== 'habitable-zone-toggle' ||
      event.code !== 'Space' || habitableUI.isDialogOpen() || !event.target.closest?.('#habitable-zone-toggle, #habitable-zone-controls')) return;
  focusFlight();
  // Reuse the same flight keyboard state without dispatching a synthetic click.
  shipUI?.handleFlightKey({ code:event.code, repeat:event.repeat, target:document.getElementById('viewport'), shiftKey:event.shiftKey });
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);
if (import.meta.env.DEV || import.meta.env.VITE_HABITABLE_ZONE_QA === '1') {
  window.__hzQA = ({ position, forward, camera: eye, target, enabled, overview: range, now } = {}) => {
    if (enabled !== undefined) setHabitableEnabled(enabled);
    if (range) setHabitableOverview(range);
    if (position && flight) {
      flight.position.fromArray(position);
      flight.velocity.set(0, 0, 0);
      flight.resetSamples();
      if (forward || target && isFlightView()) {
        const direction = forward ? new THREE.Vector3(...forward) : new THREE.Vector3(...target).sub(flight.position).normalize();
        flight.arriveAtWaypoint({position: new THREE.Vector3(...position), forward: direction, bodies: flightBodies.sample(0)});
      }
      shipView.update(performance.now(), flight);
    }
    if (eye) { camAnim = null; camera.position.fromArray(eye); }
    if (target) controls.target.fromArray(target);
    if (eye || target) { controls.update(); camera.updateMatrixWorld(); }
    const view = activeCamera();
    view.updateMatrixWorld();
    updateHabitable(view, now ?? performance.now());
    updateLabels(view);
    updateHabitableMapLabels(view);
    invalidateScene();
    return window.__dbgState().habitableZone;
  };
}
window.__windSeek = t => {
  windState.scanTime = Number.isFinite(Number(t)) ? Math.max(0, Number(t)) : 0;
  windChanged();
};
window.__windSet = options => {
  if ('enabled' in options) setWindScan(!!options.enabled);
  if ('paused' in options) windState.paused = !!options.paused;
  if ('showField' in options) windState.showField = !!options.showField;
  windChanged();
};
window.__magnetosphereSet = options => {
  if ('active' in options) options.active ? enterMagnetosphere() : endMagnetosphere();
  if ('paused' in options) magnetosphereState.paused = !!options.paused;
  windChanged();
};
window.__magnetosphereSeek = time => {
  magnetosphereState.localTime = Number.isFinite(Number(time)) ? Math.max(0, Number(time)) : 0;
  windChanged();
};

const coach = createCoach({
  available: id => exploring && !captureMode && !contextLost && !explorationLoading &&
    !realSkyReturn && !remasterActive && !kuiperPauses.size && !isShowcaseActive() &&
    !nativeRulebookActive && !explorationActive && !document.querySelector('dialog[open]') &&
    (!['journal', 'equipment'].includes(id) || explorationEnabled) &&
    (id !== 'archive' || !remasterEntry.hidden),
  closePanels() {
    nativeMenu.open = false;
    shipUI?.clearInput();
    shipUI?.closeChoices();
    if (panelMode) closePanel();
    if (!selector.classList.contains('hidden')) setSelectorOpen(false);
    setTimeOpen(false);
  },
  openBodies: () => setSelectorOpen(true),
  openTime: () => setTimeOpen(true),
  openSurvey: () => openExploration({bodyId:'moon'}, explorationEntry),
  orbiting: () => orbitPlaying,
  view: () => shipView?.mode,
  notify: showStatus,
});

initExtras({
  onCoach: captureMode ? undefined : coach.start,
  camera, controls, renderer, nodes, BODIES: captureMode ? BODIES : flightBodies.nativeList.map(body => body.cfg), ORDER: SHORTCUT_ORDER, POEM, VIEW_NAMES,
  select, overview, onSelection, reduceMotion,
  activeCamera, getView: () => shipView?.mode ?? null, getCurrent: () => currentId,
  isExplorationActive: () => (!exploring && !captureMode) || !!realSkyReturn || habitableUI?.isDialogOpen() || remasterActive || explorationActive || nativeRulebookActive || kuiperPauses.size > 0,
  changeView, zoomCockpit, isInView, handleFlightKey: e => shipUI?.handleFlightKey(e),
  onHelpChange: () => switchCue(),
  dollyFocus: factor => {
    if (europaObservation?.active) return europaObservation.dolly(factor);
    if (windState.overviewActive) {
      camAnim = null;
      followHold = false;
      camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target);
      invalidateScene();
      return true;
    }
    if (!focused?.localTarget) return false;
    camAnim = null;
    followHold = false;
    const target = focusPoint();
    camera.position.sub(target).multiplyScalar(factor).add(target);
    focused.localOffset = focused.node.body.worldToLocal(camera.position.clone()).sub(focused.localTarget);
    return true;
  },
});
window.__intro = intro;
if (governor.level) applyProfile(governor.level);
syncModelClock();
if (import.meta.env.PROD && !captureMode) {
  watchUpdates(__SOLAR_BUILD__, () => exploring && !realSkyReturn && !explorationActive &&
    !nativeRulebookActive && !kuiperPauses.size && !contextLost && !cinematic?.active);
}
if (!captureMode) {
  if (!display.value.orbitT) document.getElementById('orbitT').click();
  if (!display.value.labelT) setLabels(false);
  if (display.value.constellations) applyConstellations();
}
if (QUERY.get('perf') === '1') togglePerformance(renderer, perfState, true);
window.__ready.then(() => {
  if (!captureMode) return;
  setPlaying(false);
  overview();
  const t = QUERY.get('t');
  if (t !== null) window.__seek(t);
  else renderStill(0);
  window.__SCENE_READY__ = true;
});
