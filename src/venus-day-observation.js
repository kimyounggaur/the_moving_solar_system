import * as THREE from 'three';
import { applyNeptuneViewOffset } from './neptune-camera.js';
import { solarDayDays, planetDaySample, VENUS_CLOUD_LAP_DAYS } from './inner-planets.js';

export const VENUS_DAY = Object.freeze({
  model: 'venus-day-observation-v1',
  endDay: 117, steps: Object.freeze([0, 29, 58, 88, 117]),
  speeds: Object.freeze({ day: 4, clouds: 1 }),
  flagLatitudeDeg: 30, flagLongitudeDeg: 90,
  orbitRadius: 4, cloudScale: 1.02,
  cloudOpacity: Object.freeze({ translucent: 0.55, clear: 0, real: 1 }),
  camera: Object.freeze({ fovDeg: 24, elevationDeg: 50, azimuthDeg: 25, discFraction: 0.62 }),
});

export const VENUS_DAY_TEXT = Object.freeze({
  title: '금성의 하루',
  steps: Object.freeze(['해돋이', '한낮', '해넘이', '한밤', '다음 해돋이']),
  stepsLabel: '하루의 장면',
  play: '하루 재생', pause: '일시정지', replay: '처음부터 재생',
  exit: '관측 종료', exitLabel: '금성 관측 종료',
  time: '날짜', timeLabel: '금성의 날짜',
  speedButton: '구름 보기', speedDay: '1초 = 4일', speedClouds: '1초 = 1일',
  clouds: Object.freeze({ translucent: '구름: 반투명', clear: '구름: 걷기', real: '구름: 실제처럼' }),
  countDay: day => '날짜 ' + Math.round(day) + '일',
  countClouds: laps => '구름 ' + laps.toFixed(1) + '바퀴',
  sunArrow: '해 쪽',
  stripLabel: '깃발에서 본 해의 자리', stripEast: '동', stripWest: '서',
  legend: '범례', legendLabel: '금성 관측 범례와 설명',
  legendLines: Object.freeze([
    '흰 깃발은 북위 30°의 한 지점입니다.',
    '금색 화살표는 해가 있는 쪽입니다.',
    '고리는 구름에 붙인 표식입니다. 표면보다 훨씬 빨리 돕니다.',
    '금성은 다른 행성과 반대 방향으로 243일에 한 번 자전합니다. 그래서 해가 서쪽에서 떠서 동쪽으로 집니다.',
    '해돋이에서 다음 해돋이까지는 약 117일입니다.',
    '구름 꼭대기의 대기는 약 4일 만에 한 바퀴 돕니다. 화면의 구름 무늬는 그림이고, 도는 빠르기만 이 비율을 따릅니다.',
    "기록과 미션은 탐사 수업의 '금성의 하루 보기'에서 합니다.",
  ]),
  modelNote: '학습용 모형 · 구름을 반투명하게 그렸습니다. 실제 금성은 구름에 완전히 덮여 있습니다.',
  textureSurfaceFailed: '표면 지도를 불러오지 못했습니다. 구름만 보여 줍니다.',
  textureFailed: '금성 관측을 준비하지 못했습니다. 다시 열어 주세요.',
  entered: '금성의 하루 관측을 시작합니다. 0일째 해돋이입니다.',
  ended: '117일째. 다음 해돋이입니다. 해가 다시 서쪽에서 뜹니다. 구름은 그동안 29바퀴를 돌았습니다.',
  speedAnnouncement: Object.freeze({ clouds: '구름 보기. 1초에 1일씩 흐릅니다.', day: '하루 보기. 1초에 4일씩 흐릅니다.' }),
  cloudAnnouncement: Object.freeze({
    translucent: '구름을 반투명하게 했습니다.',
    clear: '구름을 걷었습니다. 표면 지도가 보입니다.',
    real: '구름을 실제처럼 덮었습니다. 표면이 보이지 않습니다.',
  }),
});

const RADIUS = .11875;
const CENTER = new THREE.Vector3(VENUS_DAY.orbitRadius, 0, 0);
const LIGHT = new THREE.Vector3(-1, 0, 0);
const elevation = THREE.MathUtils.degToRad(VENUS_DAY.camera.elevationDeg);
const azimuth = THREE.MathUtils.degToRad(VENUS_DAY.camera.azimuthDeg);
const DEFAULT_DIRECTION = new THREE.Vector3(-Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation),
  Math.cos(azimuth) * Math.cos(elevation));
const TAU = Math.PI * 2;
const CLAMP_DAY = day => THREE.MathUtils.clamp(Number.isFinite(day) ? day : 0, 0, VENUS_DAY.endDay);

export function venusDayAngles(day) {
  const surface = -TAU * day / solarDayDays('venus');
  return { surface, clouds: surface - TAU * day / VENUS_CLOUD_LAP_DAYS };
}

export function venusDayStatus(day) {
  const sample = planetDaySample('venus', day, VENUS_DAY.flagLongitudeDeg);
  const rounded = Math.round(day);
  const description = {
    sunrise: '해가 서쪽 지평선에 있습니다',
    noon: '해가 가장 높이 떠 있습니다',
    sunset: '해가 동쪽 지평선에 있습니다',
    midnight: '해는 땅 아래에 있습니다',
    night: '해는 땅 아래에 있습니다',
    day: sample.sunSide === 'west' ? '해가 서쪽 하늘에서 올라갑니다' : '해가 동쪽 하늘로 내려갑니다',
  }[sample.localTime];
  const names = { sunrise: '해돋이', noon: '한낮', sunset: '해넘이', midnight: '한밤', night: '밤', day: '낮' };
  const ended = day >= VENUS_DAY.endDay;
  const text = ended
    ? '117일째 · 다음 해돋이 · 구름은 그동안 29바퀴를 돌았습니다'
    : rounded + '일째 · ' + names[sample.localTime] + ' · ' + description;
  return { text, spoken: ended ? VENUS_DAY_TEXT.ended : text,
    localTime: sample.localTime, sunSide: sample.sunSide, cloudLaps: sample.cloudLaps };
}

export function advanceVenusDay(state, dt) {
  if (!state.playing || !Number.isFinite(dt) || dt <= 0) return { ...state, ended: false };
  const next = state.day + dt * VENUS_DAY.speeds[state.speed];
  const ended = next >= VENUS_DAY.endDay - 1e-9;
  return { ...state, day: ended ? VENUS_DAY.endDay : next, playing: !ended, ended };
}

export function nextVenusDayClouds(mode) {
  return ({ translucent: 'clear', clear: 'real', real: 'translucent' })[mode] ?? 'translucent';
}

/** Fit the observation globe in the available CSS-pixel rectangle. */
export function fitVenusDayView({ camera, center = CENTER, radius = RADIUS, safeRect,
  width, height, preservePosition = false, previousTarget = center }) {
  if (!(width > 0) || !(height > 0) || !(radius > 0)) throw new Error('Invalid Venus view dimensions');
  const rect = applyNeptuneViewOffset(camera, safeRect, width, height);
  const shortSide = Math.min(rect.right - rect.left, rect.bottom - rect.top);
  const tanA = VENUS_DAY.camera.discFraction * Math.tan(THREE.MathUtils.degToRad(VENUS_DAY.camera.fovDeg / 2))
    * shortSide / height;
  const distance = radius * VENUS_DAY.cloudScale / Math.sin(Math.atan(tanA));
  const direction = preservePosition
    ? (preservePosition.isVector3 ? preservePosition : camera.position).clone().sub(previousTarget) : DEFAULT_DIRECTION.clone();
  if (direction.lengthSq() < 1e-12) direction.copy(DEFAULT_DIRECTION);
  return { position: direction.normalize().multiplyScalar(distance).add(center), target: center.clone(),
    minDistance: radius * 1.6, maxDistance: radius * 40, safeRect: rect };
}

const visibleRect = selector => {
  const el = document.querySelector(selector);
  if (!el || el.hidden || getComputedStyle(el).display === 'none' || getComputedStyle(el).visibility === 'hidden') return null;
  const rect = el.getBoundingClientRect();
  return rect.width && rect.height ? rect : null;
};
const setText = (element, value) => { if (element.textContent !== value) element.textContent = value; };

function makeSprite(kind, pixelSize) {
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Cannot create Venus marker');
  if (kind === 'flag') {
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#665d55'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(27, 90); ctx.lineTo(27, 18); ctx.lineTo(108, 39);
    ctx.lineTo(27, 64); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (kind === 'cloud') {
    ctx.strokeStyle = '#fff2ba'; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.arc(64, 64, 40, 0, TAU); ctx.stroke();
  } else {
    ctx.fillStyle = '#ffe29d'; ctx.font = '600 47px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(VENUS_DAY_TEXT.sunArrow, 64, 64);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false,
    depthWrite: false, toneMapped: false }));
  sprite.renderOrder = 10;
  sprite.userData.pixelSize = pixelSize;
  return sprite;
}

function makeObservationScene() {
  const group = new THREE.Group();
  group.name = 'venus-day-observation-scene';
  group.position.copy(CENTER);
  const surface = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 64, 48),
    new THREE.MeshStandardMaterial({ color: 0xb8793a, roughness: .92, metalness: 0 }));
  surface.name = 'venus-day-surface';
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(RADIUS * VENUS_DAY.cloudScale, 64, 48),
    new THREE.MeshStandardMaterial({ color: 0xd9bd84, transparent: true, opacity: .55, depthWrite: false, roughness: .9 }));
  clouds.name = 'venus-day-clouds';
  clouds.renderOrder = 2;
  const latitude = THREE.MathUtils.degToRad(VENUS_DAY.flagLatitudeDeg);
  const normal = new THREE.Vector3(0, Math.sin(latitude), Math.cos(latitude));
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS * .012, RADIUS * .012, RADIUS * .18, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff }));
  pole.name = 'venus-day-flag-pole';
  pole.position.copy(normal).multiplyScalar(RADIUS * 1.09);
  pole.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
  const flag = makeSprite('flag', 22);
  flag.name = 'venus-day-flag-head';
  flag.position.copy(normal).multiplyScalar(RADIUS * 1.2);
  surface.add(pole, flag);
  const cloudMarker = makeSprite('cloud', 14);
  cloudMarker.name = 'venus-day-cloud-marker';
  cloudMarker.position.set(0, 0, RADIUS * VENUS_DAY.cloudScale);
  clouds.add(cloudMarker);
  const arrow = new THREE.ArrowHelper(LIGHT, LIGHT.clone().multiplyScalar(RADIUS * 1.5),
    RADIUS * .5, 0xf4c86c, RADIUS * .16, RADIUS * .09);
  arrow.name = 'venus-day-sun-arrow';
  arrow.line.geometry = arrow.line.geometry.clone();
  arrow.cone.geometry = arrow.cone.geometry.clone();
  const label = makeSprite('sun', 44);
  label.position.copy(LIGHT).multiplyScalar(RADIUS * 1.9);
  label.position.y += RADIUS * .2;
  group.add(surface, clouds, arrow, label);
  return { group, surface, clouds, flag, cloudMarker, arrow, label };
}

function disposeObservationScene(objects) {
  const geometries = new Set(), materials = new Set(), spriteMaps = new Set();
  objects.group.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!material) continue;
      materials.add(material);
      if (object.isSprite && material.map) spriteMaps.add(material.map);
    }
  });
  objects.group.removeFromParent();
  // Sprite geometry is shared by three.js; dispose only the geometry we own.
  geometries.delete(objects.flag.geometry);
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const map of spriteMaps) map.dispose();
}

export function createVenusDayObservation({ scene, loadTexture, reduceMotion = false, onExit, onResize = () => {}, onError = () => {} }) {
  let objects = null, ui = null, safeRect = null, active = false, disposed = false, generation = 0;
  let state = { day: 0, playing: false, speed: 'day', ended: false };
  let cloudMode = 'translucent';
  let surfaceFailed = false;
  let textureState = { surface: 'idle', clouds: 'idle' };
  let textureMaps = {};
  let motion = null;
  const t = VENUS_DAY_TEXT;
  const previousTarget = CENTER.clone();
  const worldPoint = new THREE.Vector3(), radial = new THREE.Vector3(), toCamera = new THREE.Vector3();

  function announce(value) {
    if (ui) setText(ui.querySelector('.venus-day-announcement'), value);
  }
  function requestTextures() {
    const request = ++generation;
    for (const [key, id, mesh] of [['surface', 'venus', objects.surface], ['clouds', 'venus_atmo', objects.clouds]]) {
      if (textureMaps[key]) { mesh.material.map = textureMaps[key]; mesh.material.color.set(0xffffff); mesh.material.needsUpdate = true; continue; }
      textureState[key] = 'loading';
      Promise.resolve().then(() => loadTexture(id)).then(map => {
        if (disposed || !active || generation !== request) return;
        textureMaps[key] = map;
        textureState[key] = 'ready';
        mesh.material.map = map;
        mesh.material.color.set(0xffffff);
        mesh.material.needsUpdate = true;
        onResize(false);
      }).catch(error => {
        if (disposed || !active || generation !== request) return;
        textureState[key] = 'failed';
        if (key === 'clouds') { exit(); onError(error); return; }
        surfaceFailed = true; cloudMode = 'real'; sync();
        announce(t.textureSurfaceFailed); onResize(false);
      });
    }
  }
  function sync() {
    if (!objects) return;
    const angles = venusDayAngles(state.day);
    objects.surface.rotation.y = angles.surface;
    objects.clouds.rotation.y = angles.clouds;
    objects.clouds.material.opacity = VENUS_DAY.cloudOpacity[cloudMode];
    objects.clouds.visible = cloudMode !== 'clear';
    if (!ui) return;
    const q = selector => ui.querySelector(selector);
    const status = venusDayStatus(state.day);
    setText(q('#venus-day-status'), surfaceFailed ? t.textureSurfaceFailed : status.text);
    const slider = q('#venus-day-time');
    slider.value = String(state.day); slider.setAttribute('aria-valuetext', status.text);
    setText(q('#venus-day-count-day'), t.countDay(state.day));
    setText(q('#venus-day-count-clouds'), t.countClouds(status.cloudLaps));
    setText(q('#venus-day-count-speed'), state.speed === 'day' ? t.speedDay : t.speedClouds);
    const play = q('#venus-day-play');
    setText(play, state.playing ? t.pause : state.day === VENUS_DAY.endDay ? t.replay : t.play);
    play.setAttribute('aria-pressed', String(state.playing));
    play.hidden = !!(motion?.matches ?? reduceMotion);
    q('#venus-day-speed').setAttribute('aria-pressed', String(state.speed === 'clouds'));
    const cloudButton = q('#venus-day-clouds');
    cloudButton.disabled = surfaceFailed; setText(cloudButton, t.clouds[cloudMode]);
    for (const button of ui.querySelectorAll('[data-venus-day-step]')) {
      button.setAttribute('aria-pressed', String(Math.abs(state.day - Number(button.dataset.venusDayStep)) < 1e-9));
    }
    const sample = planetDaySample('venus', state.day, VENUS_DAY.flagLongitudeDeg);
    const H = THREE.MathUtils.degToRad(sample.hourAngleDeg);
    const night = sample.localTime === 'night' || sample.localTime === 'midnight';
    const sun = q('#venus-day-strip-sun');
    sun.setAttribute('cx', String(150 + 120 * Math.sin(H)));
    sun.setAttribute('cy', String(58 - (night ? 8 : 44) * Math.cos(H)));
    sun.setAttribute('opacity', night ? '.35' : '1');
    sun.setAttribute('r', night ? '3' : '6');
    if (night) sun.removeAttribute('clip-path');
    else sun.setAttribute('clip-path', 'url(#venus-day-sky-clip)');
    q('.venus-day-strip').setAttribute('aria-label', t.stripLabel + ' · ' + status.text);
  }
  function seek(nextDay, shouldAnnounce = true) {
    state = { ...state, day: CLAMP_DAY(nextDay), playing: false, ended: false };
    sync();
    if (shouldAnnounce) announce(venusDayStatus(state.day).text);
    onResize(false);
  }
  function motionChanged(event) {
    if (!active) return;
    if (event.matches) state.playing = false;
    sync(); onResize(true);
  }

  function createUI() {
    ui = document.createElement('section');
    ui.id = 'venus-day-observation'; ui.hidden = true;
    ui.setAttribute('aria-labelledby', 'venus-day-title');
    ui.innerHTML = `<div class="venus-day-title-row">
      <strong id="venus-day-title">${t.title}</strong><span id="venus-day-status"></span></div>
      <div class="venus-day-steps" role="group" aria-label="${t.stepsLabel}">
        ${VENUS_DAY.steps.map((day, i) => `<button type="button" data-venus-day-step="${day}">${t.steps[i]}</button>`).join('')}
        <button type="button" id="venus-day-play" aria-pressed="false" data-testid="venus-day-play">${t.play}</button>
        <button type="button" id="venus-day-exit" aria-label="${t.exitLabel}">${t.exit}</button></div>
      <div class="venus-day-time-row"><label for="venus-day-time">${t.time}</label>
        <input id="venus-day-time" type="range" min="0" max="117" step=".25" aria-label="${t.timeLabel}"/>
        <button type="button" id="venus-day-speed" aria-pressed="false">${t.speedButton}</button>
        <button type="button" id="venus-day-clouds">${t.clouds.translucent}</button>
        <details class="venus-day-explanation"><summary aria-label="${t.legendLabel}">${t.legend}</summary><ol>${t.legendLines.map(line => '<li>' + line + '</li>').join('')}</ol>
          <p class="venus-day-attribution"><a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noopener noreferrer">Solar System Scope</a> · CC BY 4.0 · 크기 조정 및 WebP 변환. <a href="https://science.nasa.gov/venus/venus-facts/" target="_blank" rel="noopener noreferrer">NASA 금성</a>, <a href="https://sci.esa.int/web/venus-express/-/54065-4-super-rotation-is-speeding-up" target="_blank" rel="noopener noreferrer">ESA 구름 관측</a></p>
        </details></div>
      <svg class="venus-day-strip" viewBox="0 0 300 70" role="img" aria-label="${t.stripLabel}">
        <defs><clipPath id="venus-day-sky-clip"><rect width="300" height="58"/></clipPath></defs><rect width="300" height="58" fill="#242738"/><path d="M30 58 Q150 -30 270 58" stroke="#b99b70" stroke-dasharray="4 4" fill="none"/>
        <rect y="58" width="300" height="12" fill="#4b3b32"/><path d="M30 58H270" stroke="#f2ddad"/>
        <circle id="venus-day-strip-sun" r="6" fill="#ffda7d" stroke="#fff2b8"/>
        <text x="18" y="68" text-anchor="middle" fill="#f4e9d8" font-size="10">${t.stripEast}</text><text x="282" y="68" text-anchor="middle" fill="#f4e9d8" font-size="10">${t.stripWest}</text>
      </svg>
      <p class="venus-day-counts"><span id="venus-day-count-day"></span> · <span id="venus-day-count-clouds"></span> · <span id="venus-day-count-speed"></span></p>
      <p class="venus-day-model-note">${t.modelNote}</p>
      <p class="venus-day-announcement" role="status" aria-live="polite"></p>`;
    document.getElementById('ui').append(ui);
    const q = selector => ui.querySelector(selector);
    for (const button of ui.querySelectorAll('[data-venus-day-step]')) button.onclick = () => seek(Number(button.dataset.venusDayStep));
    q('#venus-day-time').oninput = event => seek(Number(event.target.value), false);
    q('#venus-day-exit').onclick = onExit;
    q('#venus-day-play').onclick = () => {
      if (motion?.matches ?? reduceMotion) return;
      if (!state.playing && state.day === VENUS_DAY.endDay) state.day = 0;
      state.playing = !state.playing; state.ended = false;
      sync(); onResize(false);
    };
    q('#venus-day-speed').onclick = () => {
      state.speed = state.speed === 'day' ? 'clouds' : 'day';
      sync(); announce(t.speedAnnouncement[state.speed]); onResize(false);
    };
    q('#venus-day-clouds').onclick = () => {
      if (surfaceFailed) return;
      cloudMode = nextVenusDayClouds(cloudMode);
      sync(); announce(t.cloudAnnouncement[cloudMode]); onResize(false);
    };
    q('details').addEventListener('toggle', () => { if (active) onResize(true); });
    motion = matchMedia('(prefers-reduced-motion: reduce)');
    motion.addEventListener('change', motionChanged);
  }

  function layout(width, height) {
    const margin = 12;
    const top = Math.max(margin, (visibleRect('.topbar')?.bottom ?? 0) + 8,
      (visibleRect('#selector:not(.hidden)')?.bottom ?? 0) + 8);
    if (width <= 720) {
      ui.style.cssText = 'left:12px;right:12px;bottom:12px;top:auto;width:auto;max-height:' + height * .42 + 'px';
      ui.classList.remove('compact-legend', 'compact-note', 'compact-strip');
      const maxHeight = height * .42;
      if (ui.scrollHeight > maxHeight) ui.classList.add('compact-legend');
      if (ui.scrollHeight > maxHeight) ui.classList.add('compact-note');
      if (ui.scrollHeight > maxHeight) ui.classList.add('compact-strip');
      // Reserve room for the world-space Sun arrow at the left of the fitted sphere.
      return { left: margin + 30, right: width - margin, top, bottom: Math.max(top + 45, ui.getBoundingClientRect().top - 8) };
    }
    const rail = visibleRect('#native-rail');
    const right = Math.min(width - margin, rail?.left > width / 2 ? rail.left - 8 : width - margin);
    ui.classList.remove('compact-legend', 'compact-note', 'compact-strip');
    const panelWidth = Math.min(width <= 900 ? 320 : 420, Math.max(250, width * .38));
    ui.style.cssText = 'left:auto;bottom:auto;right:' + (width - right) + 'px;top:' + top
      + 'px;width:' + panelWidth + 'px;max-height:' + Math.max(100, height - top - margin) + 'px';
    return { left: margin, right: Math.max(margin + 44, ui.getBoundingClientRect().left - 8),
      top, bottom: height - margin };
  }
  function fit(camera, { width = innerWidth, height = innerHeight, preserve = false } = {}) {
    const rect = layout(width, height);
    const pose = fitVenusDayView({ camera, center: CENTER, radius: RADIUS, safeRect: rect, width, height,
      preservePosition: preserve, previousTarget });
    safeRect = pose.safeRect; previousTarget.copy(pose.target);
    return pose;
  }
  function update(view, { dt = 0, height = innerHeight } = {}) {
    if (!active || disposed || !objects) return;
    if (state.playing) {
      state = advanceVenusDay(state, dt);
      if (state.ended) announce(t.ended);
      sync();
    }
    objects.group.updateMatrixWorld(true);
    for (const sprite of [objects.flag, objects.cloudMarker, objects.label]) {
      sprite.getWorldPosition(worldPoint);
      const distance = worldPoint.distanceTo(view.position);
      const worldHeight = 2 * Math.tan(THREE.MathUtils.degToRad(view.getEffectiveFOV() / 2)) * distance;
      sprite.scale.setScalar(sprite.userData.pixelSize * worldHeight / height);
      if (sprite !== objects.label) {
        radial.copy(worldPoint).sub(CENTER).normalize();
        toCamera.copy(view.position).sub(worldPoint).normalize();
        sprite.material.opacity = .35 + .65 * THREE.MathUtils.smoothstep(radial.dot(toCamera), -.1, .1);
      }
    }
  }
  function enter({ day = 0 } = {}) {
    if (disposed) throw new Error('Venus day observation disposed');
    if (!objects) { objects = makeObservationScene(); scene.add(objects.group); }
    if (!ui) createUI();
    active = true; objects.group.visible = true; ui.hidden = false;
    state = { day: CLAMP_DAY(day), playing: false, speed: 'day', ended: false };
    surfaceFailed = false; cloudMode = 'translucent'; sync();
    announce(day === 0 ? t.entered : venusDayStatus(state.day).spoken);
    requestTextures();
  }
  function exit() {
    active = false; state.playing = false; generation++;
    if (objects) objects.group.visible = false;
    if (ui) { ui.hidden = true; ui.querySelector('details').open = false; }
    safeRect = null;
  }
  function dispose() {
    if (disposed) return;
    exit(); disposed = true;
    if (objects) disposeObservationScene(objects);
    if (ui) ui.remove();
    motion?.removeEventListener('change', motionChanged);
  }
  return { enter, exit, fit, update, seek, dispose,
    focus: () => ui?.querySelector((motion?.matches ?? reduceMotion) ? '[data-venus-day-step="0"]' : '#venus-day-play')?.focus({ preventScroll: true }),
    get group() { return objects?.group; },
    get active() { return active; }, get needsAnimation() { return active && state.playing; },
    getState: () => {
      const sample = planetDaySample('venus', state.day, VENUS_DAY.flagLongitudeDeg);
      return { active, day: state.day, playing: state.playing, speed: state.speed, clouds: cloudMode,
        hourAngleDeg: sample.hourAngleDeg, localTime: sample.localTime, cloudLaps: sample.cloudLaps,
        opacity: VENUS_DAY.cloudOpacity[cloudMode], textures: { ...textureState }, safeRect };
    },
  };
}
