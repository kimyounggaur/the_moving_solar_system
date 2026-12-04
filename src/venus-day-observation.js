import * as THREE from 'three';
import { applyNeptuneViewOffset } from './neptune-camera.js';
import { get } from './textures.js';
import { VENUS_DAY, VENUS_DAY_PRESETS, advanceVenusDay, clampVenusDay, sampleVenusDay } from './planetary-day.js';

const RADIUS = 1.35;
const LIGHT = new THREE.Vector3(1, 0, 0);
const DEFAULT_DIRECTION = new THREE.Vector3(.34, .14, -1).normalize();
const ORIGIN = new THREE.Vector3();
const markerPoint = new THREE.Vector3();
const vertexShader = `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  void main() {
    vUv = uv;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;
const fragmentShader = `
  uniform sampler2D map;
  uniform bool hasMap;
  uniform bool clouds;
  uniform vec3 lightDir;
  uniform float cloudOpacity;
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  void main() {
    vec3 normal = normalize(vWorldNormal);
    float day = smoothstep(-.08, .24, dot(normal, lightDir));
    float diffuse = max(.0, dot(normal, lightDir));
    vec3 col = hasMap ? texture2D(map, vUv).rgb : vec3(.62, .37, .16);
    float alpha = clouds ? cloudOpacity * (.38 + .62 * clamp(dot(col, vec3(.2126,.7152,.0722)), 0., 1.)) : 1.;
    if (clouds) col = mix(col, vec3(.91,.72,.45), .28);
    col *= .13 + day * (.38 + .5 * diffuse);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
function makeMaterial(clouds = false) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, hasMap: { value: false }, clouds: { value: clouds },
      lightDir: { value: LIGHT }, cloudOpacity: { value: .62 } },
    vertexShader, fragmentShader, transparent: clouds, depthWrite: !clouds,
  });
}

/** Perspective fit for one sphere in the available area, independent of flight scale. */
export function fitVenusDayView({ camera, safeRect, width, height, radius = RADIUS, direction = DEFAULT_DIRECTION }) {
  const rect = applyNeptuneViewOffset(camera, safeRect, width, height);
  const tangent = Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV() / 2));
  const screenAngle = Math.atan(.87 * tangent * Math.min(camera.aspect * (rect.right - rect.left) / width,
    (rect.bottom - rect.top) / height));
  const distance = radius * 1.13 / Math.sin(screenAngle);
  return { position: direction.clone().normalize().multiplyScalar(distance), target: ORIGIN.clone(),
    minDistance: radius * 1.3, maxDistance: Math.max(distance * 2.5, radius * 8), safeRect: rect };
}
const setText = (element, value) => { if (element.textContent !== value) element.textContent = value; };
const visibleRect = (selector) => {
  const el = document.querySelector(selector);
  if (!el || el.hidden || getComputedStyle(el).display === 'none' || getComputedStyle(el).visibility === 'hidden') return null;
  const rect = el.getBoundingClientRect();
  return rect.width && rect.height ? rect : null;
};
export function createVenusDayObservation({ scene, onExit, onChange = () => {} }) {
  const group = new THREE.Group();
  group.name = 'venus-day-observation-scene';
  group.visible = false;
  scene.add(group);
  const surfaceMaterial = makeMaterial();
  const cloudsMaterial = makeMaterial(true);
  const geometry = new THREE.SphereGeometry(RADIUS, 64, 48);
  const surface = new THREE.Mesh(geometry, surfaceMaterial);
  const clouds = new THREE.Mesh(geometry, cloudsMaterial);
  clouds.scale.setScalar(1.035);
  clouds.renderOrder = 2;
  const surfaceGroup = new THREE.Group();
  surfaceGroup.add(surface);
  const marker = new THREE.Group();
  marker.position.set(0, 0, -RADIUS * 1.035);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, .16, 8),
    new THREE.MeshBasicMaterial({ color: '#fff1a3', toneMapped: false }));
  pole.rotation.x = Math.PI / 2;
  pole.position.z = -.08;
  marker.add(pole);
  const flagGeo = new THREE.BufferGeometry();
  flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.14, 0, 0, -.045, .16, .015, -.14], 3));
  const flag = new THREE.Mesh(flagGeo, new THREE.MeshBasicMaterial({ color: '#ffee75', side: THREE.DoubleSide, toneMapped: false }));
  marker.add(flag);
  surfaceGroup.add(marker);
  group.add(surfaceGroup, clouds);

  let active = false, paused = true, day = 0, cloudMode = false, disposed = false;
  let safeRect = null, loaded = false, loadState = 'idle';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const ui = document.createElement('section');
  ui.id = 'venus-day-observation';
  ui.hidden = true;
  ui.setAttribute('aria-labelledby', 'venus-day-title');
  ui.innerHTML = `<div class="venus-day-head"><strong id="venus-day-title">금성의 하루</strong><button id="venus-day-exit" aria-label="금성의 하루 관측 종료">관측 종료</button></div>
    <div class="venus-day-stats"><div><small>지난 날수</small><output id="venus-day-date"></output></div><div><small>구름 회전 수</small><output id="venus-day-cloud-laps"></output></div><div><small>재생 속도</small><output id="venus-day-speed"></output></div></div>
    <div class="venus-day-horizon" aria-label="깃발에서 본 하늘"><svg viewBox="0 0 260 62" role="img" aria-labelledby="venus-day-sky-title">
      <title id="venus-day-sky-title">깃발에서 본 하늘: 서쪽에서 동쪽으로 이동하는 태양</title>
      <rect width="260" height="47" fill="#25233b"/><path d="M20 46 Q130 -26 240 46" stroke="#d9a87a" stroke-dasharray="4 4" fill="none" opacity=".65"/>
      <rect y="47" width="260" height="15" fill="#40372d"/><path d="M0 47H260" stroke="#eccd9f" stroke-width="1"/>
      <circle id="venus-day-horizon-sun" cx="20" cy="46" r="6" fill="#ffd16e" stroke="#fff3bb"/>
      <text x="6" y="58" fill="#faead1" font-size="10">서쪽</text><text x="254" y="58" text-anchor="end" fill="#faead1" font-size="10">동쪽</text>
      <text id="venus-day-horizon-label" x="130" y="57" text-anchor="middle" fill="#fff2ce" font-size="10"></text>
    </svg></div>
    <div class="venus-day-presets" role="group" aria-label="하루 시점">${VENUS_DAY_PRESETS.map(p => `<button data-venus-preset="${p.id}" type="button">${p.label}</button>`).join('')}</div>
    <div class="venus-day-controls"><button type="button" id="venus-day-play">하루 재생</button><button type="button" id="venus-day-cloud" aria-pressed="false">구름 보기</button>
      <button type="button" id="venus-day-minus" aria-label="하루 전으로">−1일</button><button type="button" id="venus-day-plus" aria-label="하루 뒤로">+1일</button></div>
    <label class="venus-day-slider"><span>0일</span><input id="venus-day-slider" type="range" min="0" max="${VENUS_DAY.solarDays}" step=".05" aria-label="지난 날수"><span>116.75일</span></label>
    <p class="venus-day-summary">해는 서쪽에서 뜨고 동쪽으로 집니다. 낮·밤은 각각 약 58일입니다.</p>
    <details><summary>모형 범례와 출처</summary><p>별 기준 자전은 역방향으로 약 243일, 공전은 약 225일입니다. 하루(해 기준)는 116.75일입니다. 구름 꼭대기는 약 4일 만에 한 바퀴 돌며 표면보다 빠릅니다. 실제 구름은 표면을 가리지만 여기서는 설명을 위해 반투명합니다. 크기와 시간은 학습용으로 조정했습니다.</p>
      <p class="venus-day-attribution">표면·구름 지도: <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noopener noreferrer">Solar System Scope</a> · CC BY 4.0(저장소 출처 표기). <a href="https://science.nasa.gov/venus/venus-facts/" target="_blank" rel="noopener noreferrer">NASA 금성 자료</a> · <a href="https://nssdc.gsfc.nasa.gov/planetary/factsheet/venusfact.html" target="_blank" rel="noopener noreferrer">NSSDC</a> · <a href="https://sci.esa.int/web/venus-express/-/54065-4-super-rotation-is-speeding-up" target="_blank" rel="noopener noreferrer">ESA 구름 관측</a></p></details>
    <p id="venus-day-status" role="status" aria-live="polite"></p>`;
  document.getElementById('ui').appendChild(ui);
  const q = selector => ui.querySelector(selector);
  const slider = q('#venus-day-slider');
  const play = q('#venus-day-play');
  const cloudButton = q('#venus-day-cloud');
  const horizonSun = q('#venus-day-horizon-sun');
  const horizonLabel = q('#venus-day-horizon-label');
  const status = q('#venus-day-status');
  const presets = [...ui.querySelectorAll('[data-venus-preset]')];
  const pin = document.createElement('span');
  pin.className = 'venus-day-pin';
  pin.textContent = '적도 깃발';
  pin.hidden = true;
  document.getElementById('ui').append(pin);
  const lightPin = document.createElement('span');
  lightPin.className = 'venus-day-light';
  lightPin.textContent = '☀ 태양 방향';
  lightPin.hidden = true;
  document.getElementById('ui').append(lightPin);

  function loadTextures() {
    if (loaded || loadState === 'loading') return;
    loadState = 'loading';
    Promise.all([get('venus', 'standard'), get('venus_atmo', 'standard')]).then(([surfaceMap, cloudMap]) => {
      if (disposed) return;
      surfaceMaterial.uniforms.map.value = surfaceMap;
      surfaceMaterial.uniforms.hasMap.value = true;
      cloudsMaterial.uniforms.map.value = cloudMap;
      cloudsMaterial.uniforms.hasMap.value = true;
      loaded = true; loadState = 'ready';
      if (active) onChange(false);
    }).catch(() => {
      if (disposed) return;
      loadState = 'fallback';
      if (active) setText(status, '표면 지도를 불러오지 못했습니다. 기본 색 모형으로 표시합니다.');
      if (active) onChange(false);
    });
  }
  function sync() {
    const sample = sampleVenusDay(day);
    surfaceGroup.rotation.y = sample.surfaceRotation;
    clouds.rotation.y = sample.cloudRotation;
    cloudsMaterial.uniforms.cloudOpacity.value = cloudMode ? .88 : .62;
    slider.value = String(day);
    slider.setAttribute('aria-valuetext', `${day.toFixed(2)}일째`);
    setText(q('#venus-day-date'), `${day.toFixed(2)}일`);
    setText(q('#venus-day-cloud-laps'), `${sample.cloudLaps.toFixed(1)}바퀴`);
    setText(q('#venus-day-speed'), cloudMode ? '1초 = 1일' : '1초 = 4일');
    setText(play, paused ? '하루 재생' : '일시정지');
    play.setAttribute('aria-pressed', String(!paused));
    cloudButton.setAttribute('aria-pressed', String(cloudMode));
    for (const button of presets) {
      const preset = VENUS_DAY_PRESETS.find(p => p.id === button.dataset.venusPreset);
      button.setAttribute('aria-pressed', String(Math.abs(day - preset.day) < .025));
    }
    horizonSun.setAttribute('visibility', sample.sunlight || sample.fraction === 1 ? 'visible' : 'hidden');
    const progress = sample.fraction === 1 ? 0 : sample.fraction * 2;
    horizonSun.setAttribute('cx', String(20 + 220 * progress));
    horizonSun.setAttribute('cy', String(46 - Math.max(0, sample.sunElevation) / 90 * 36));
    setText(horizonLabel, sample.fraction === 0 || sample.fraction === 1 ? '해돋이'
      : Math.abs(sample.fraction - .5) < 1e-6 ? '해넘이'
      : sample.sunlight ? '낮' : '밤');
  }
  function seek(nextDay, announce = true) {
    day = clampVenusDay(nextDay);
    paused = true;
    sync();
    if (announce) setText(status, `${day.toFixed(1)}일째 · 구름 ${sampleVenusDay(day).cloudLaps.toFixed(1)}바퀴`);
    onChange(false);
  }
  for (const button of presets) button.onclick = () => seek(VENUS_DAY_PRESETS.find(p => p.id === button.dataset.venusPreset).day);
  slider.oninput = () => seek(Number(slider.value), false);
  q('#venus-day-minus').onclick = () => seek(day - 1);
  q('#venus-day-plus').onclick = () => seek(day + 1);
  q('#venus-day-exit').onclick = onExit;
  play.onclick = () => {
    if (paused && day >= VENUS_DAY.solarDays) day = 0;
    paused = !paused;
    sync(); onChange(false);
  };
  cloudButton.onclick = () => {
    cloudMode = !cloudMode;
    sync(); onChange(false);
  };
  ui.querySelector('details').addEventListener('toggle', () => onChange(true));
  function motionChanged(event) {
    if (active && event.matches) { paused = true; sync(); onChange(false); }
  }
  motion.addEventListener('change', motionChanged);

  function layout(width, height) {
    const top = Math.max(12, (visibleRect('.topbar')?.bottom ?? 0) + 8);
    const margin = 12;
    if (width <= 720 && height > 460) {
      ui.style.left = `${margin}px`; ui.style.right = `${margin}px`; ui.style.top = 'auto'; ui.style.bottom = `${margin}px`;
      ui.style.width = 'auto'; ui.style.maxHeight = `${height * .55}px`;
      return { left: margin, right: width - margin, top, bottom: Math.max(top + 45, ui.getBoundingClientRect().top - 8) };
    }
    // Compact landscape and desktop reserve a column beside the globe.
    const rail = visibleRect('#native-rail');
    const right = Math.min(width - margin, rail?.left > width / 2 ? rail.left - 8 : width - margin);
    const panelWidth = Math.min(width <= 900 ? 320 : 370, Math.max(210, width * .38));
    ui.style.right = `${width - right}px`; ui.style.left = 'auto'; ui.style.top = `${top}px`; ui.style.bottom = 'auto';
    ui.style.width = `${panelWidth}px`; ui.style.maxHeight = `${Math.max(120, height - top - margin)}px`;
    return { left: margin, right: Math.max(margin + 44, ui.getBoundingClientRect().left - 8),
      top, bottom: height - margin };
  }
  function fit(camera, { width = innerWidth, height = innerHeight, preserve = false } = {}) {
    const rect = layout(width, height);
    const direction = preserve && camera.position.lengthSq() > 0 ? camera.position : DEFAULT_DIRECTION;
    const pose = fitVenusDayView({ camera, safeRect: rect, width, height, direction });
    safeRect = pose.safeRect;
    return pose;
  }
  function update(camera, { dt = 0, width = innerWidth, height = innerHeight } = {}) {
    if (!active || disposed) return;
    if (!paused) {
      day = advanceVenusDay(day, dt, cloudMode);
      if (day >= VENUS_DAY.solarDays) {
        paused = true;
        setText(status, '다음 해돋이 · 116.75일, 구름 약 29바퀴를 돌았습니다.');
      }
      sync();
    }
    group.updateMatrixWorld(true);
    marker.getWorldPosition(markerPoint);
    const visible = markerPoint.dot(camera.position.clone().sub(markerPoint)) >= 0;
    markerPoint.project(camera);
    const x = (markerPoint.x + 1) * width / 2, y = (1 - markerPoint.y) * height / 2;
    pin.hidden = !visible || !safeRect || x < safeRect.left + 25 || x > safeRect.right - 25 ||
      y < safeRect.top + 12 || y > safeRect.bottom - 12 || markerPoint.z < -1 || markerPoint.z > 1;
    if (!pin.hidden) { pin.style.left = `${x}px`; pin.style.top = `${y}px`; }
    if (safeRect) {
      lightPin.hidden = false;
      const lightScreen = LIGHT.clone().multiplyScalar(RADIUS * 1.25).project(camera);
      const originScreen = ORIGIN.clone().project(camera);
      const left = lightScreen.x <= originScreen.x;
      lightPin.style.left = `${left ? safeRect.left + 4 : safeRect.right - 4}px`;
      lightPin.style.top = `${safeRect.top + (width <= 720 && !left ? 48 : 4)}px`;
      lightPin.style.transform = left ? 'none' : 'translateX(-100%)';
      setText(lightPin, left ? '← ☀ 태양 방향' : '태양 방향 ☀ →');
    }
  }
  function enter({ day: nextDay = 0 } = {}) {
    if (disposed) throw new Error('Venus day observation disposed');
    active = true; paused = true; cloudMode = false;
    day = clampVenusDay(nextDay); group.visible = true; ui.hidden = false;
    sync(); loadTextures();
    setText(status, '금성의 해돋이에서 출발합니다. 해는 서쪽에서 뜹니다.');
  }
  function exit() {
    active = false; paused = true; ui.hidden = true; pin.hidden = true; lightPin.hidden = true;
    group.visible = false; safeRect = null;
  }
  function dispose() {
    if (disposed) return;
    exit(); disposed = true;
    geometry.dispose(); surfaceMaterial.dispose(); cloudsMaterial.dispose(); pole.geometry.dispose(); pole.material.dispose();
    flagGeo.dispose(); flag.material.dispose();
    group.removeFromParent(); ui.remove(); pin.remove(); lightPin.remove();
    motion.removeEventListener('change', motionChanged);
  }
  return { group, enter, exit, dispose, fit, update, seek, focus: () => q('#venus-day-exit').focus({ preventScroll: true }),
    get active() { return active; }, get needsAnimation() { return active && !paused; },
    getState: () => ({ ...sampleVenusDay(day), active, paused, cloudMode, safeRect, loadState }) };
}
