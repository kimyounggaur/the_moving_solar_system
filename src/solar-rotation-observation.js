import * as THREE from 'three';
import { applyNeptuneViewOffset } from './neptune-camera.js';
import { SOLAR_ROTATION, SOLAR_ROTATION_COPY, solarRotationPeriod, sampleSolarRotation,
  formatSolarRotation, formatSolarRotationSpoken, formatSolarRotationDay, formatSolarRotationLaps,
  formatSolarRotationSummary, advanceSolarRotationClock, seekSolarRotationClock } from './solar-rotation.js';
import { createSolarRotationVisuals } from './solar-rotation-visuals.js';

export const SOLAR_ROTATION_VIEW = Object.freeze({ azimuthDeg: -35, elevationDeg: 15, fovDeg: 24,
  fill: .88, minDistanceRatio: 1.6, maxDistanceRatio: 2 });

export function fitSolarRotationView({ camera, center, radius, safeRect, width, height, preservePosition }) {
  const rect = applyNeptuneViewOffset(camera, safeRect, width, height);
  const view = SOLAR_ROTATION_VIEW;
  const t = Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV() / 2));
  const fill = view.fill * Math.min(t * (rect.bottom - rect.top) / height,
    t * camera.aspect * (rect.right - rect.left) / width);
  const distance = Math.sqrt(radius ** 2 + (radius / fill) ** 2);
  const az = THREE.MathUtils.degToRad(view.azimuthDeg), el = THREE.MathUtils.degToRad(view.elevationDeg);
  const direction = preservePosition ? preservePosition.clone().sub(center).normalize()
    : new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
  return { position: center.clone().addScaledVector(direction, preservePosition
    ? Math.max(distance, preservePosition.distanceTo(center)) : distance),
    target: center.clone(), minDistance: radius * view.minDistanceRatio,
    maxDistance: distance * view.maxDistanceRatio, safeRect: rect };
}

const setText = (element, value) => { if (element.textContent !== value) element.textContent = value; };
const visibleRect = selector => {
  const el = document.querySelector(selector);
  if (!el || el.hidden || getComputedStyle(el).display === 'none' || getComputedStyle(el).visibility === 'hidden') return null;
  const rect = el.getBoundingClientRect();
  return rect.width && rect.height ? rect : null;
};
const glyphs = { circle: '<circle cx="6" cy="6" r="4.5"/>',
  triangle: '<path d="M6 1.2 11 10.5H1Z"/>', square: '<rect x="1.5" y="1.5" width="9" height="9"/>' };

export function createSolarRotationObservation({ scene, sunMesh, reduceMotion = false, onExit, onResize = () => {} }) {
  const group = new THREE.Group();
  group.name = 'solar-rotation-observation';
  group.visible = false;
  scene.add(group);
  let visuals, active = false, disposed = false, safeRect = null, hasFit = false;
  let clock = seekSolarRotationClock(0), announceVersion = 0;
  const copy = SOLAR_ROTATION_COPY, labels = copy.labels;
  const ui = document.createElement('section');
  ui.id = 'solar-rotation-observation'; ui.hidden = true;
  ui.setAttribute('aria-labelledby', 'solar-rotation-title');
  ui.innerHTML = `
    <div class="solar-rotation-title-row"><strong id="solar-rotation-title">${labels.title}</strong><span id="solar-rotation-day-text"></span></div>
    <div class="solar-rotation-row">
      <button type="button" data-solar-rotation-preset="start">${labels.presetStart}</button>
      <button type="button" data-solar-rotation-preset="equator">${labels.presetEquator}</button>
      <button type="button" data-solar-rotation-preset="high">${labels.presetHigh}</button>
      <button type="button" id="solar-rotation-play" aria-pressed="true">${labels.play}</button>
    </div>
    <div class="solar-rotation-row">
      <button type="button" id="solar-rotation-minus" aria-label="${labels.minusAria}">${labels.minus}</button>
      <input type="range" id="solar-rotation-day" min="0" max="${SOLAR_ROTATION.maxDay}" step="${SOLAR_ROTATION.sliderStep}" aria-label="${labels.slider}">
      <button type="button" id="solar-rotation-plus" aria-label="${labels.plusAria}">${labels.plus}</button>
    </div>
    <div id="solar-rotation-tracks">
      ${SOLAR_ROTATION.markers.map(m => `<div class="solar-rotation-lane" data-marker="${m.id}">
        <span>${m.label}</span><span class="solar-rotation-track"><i><svg viewBox="0 0 12 12" fill="${m.color}" stroke="#0b141c" aria-hidden="true">${glyphs[m.shape]}</svg></i></span>
        <span class="solar-rotation-value"></span></div>`).join('')}
      <p id="solar-rotation-laps"></p>
    </div>
    <div class="solar-rotation-row">
      <details id="solar-rotation-legend"><summary>${labels.legend}</summary><ul>${copy.legend.map(text => `<li>${text}</li>`).join('')}</ul></details>
      <button type="button" id="solar-rotation-reset">${labels.reset}</button>
      <button type="button" id="solar-rotation-exit" aria-label="${labels.exitAria}">${labels.exit}</button>
    </div>
    <p id="solar-rotation-summary"></p>
    <p id="solar-rotation-live" role="status" aria-live="polite" aria-atomic="true"></p>`;
  const root = document.getElementById('ui');
  root.append(ui);
  const get = selector => ui.querySelector(selector);
  const slider = get('#solar-rotation-day'), play = get('#solar-rotation-play');
  const legend = get('#solar-rotation-legend'), exitButton = get('#solar-rotation-exit');
  const live = get('#solar-rotation-live'), dayText = get('#solar-rotation-day-text');
  const pinLayer = document.createElement('div');
  pinLayer.className = 'solar-rotation-pins'; pinLayer.setAttribute('aria-hidden', 'true');
  root.append(pinLayer);
  const pins = SOLAR_ROTATION.markers.map(marker => {
    const pin = document.createElement('span');
    pin.className = 'solar-rotation-pin'; pin.textContent = marker.label;
    pin.hidden = true; pinLayer.append(pin); return pin;
  });
  const lanes = [...ui.querySelectorAll('.solar-rotation-lane')];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let lastDay = NaN, lastPaused;
  function syncUI(force = false) {
    const { day, paused } = clock;
    if (force || lastPaused !== paused) {
      setText(play, paused ? labels.play : labels.pause);
      play.setAttribute('aria-pressed', String(paused));
      lastPaused = paused;
    }
    if (!force && day === lastDay) return;
    lastDay = day;
    slider.value = String(day);
    slider.setAttribute('aria-valuetext', formatSolarRotationDay(day));
    setText(dayText, formatSolarRotationDay(day));
    sampleSolarRotation(day).forEach((marker, i) => {
      lanes[i].querySelector('i').style.left = `${marker.within / 360 * 100}%`;
      setText(lanes[i].querySelector('.solar-rotation-value'), formatSolarRotation(marker));
      lanes[i].setAttribute('aria-label', formatSolarRotationSpoken(marker));
    });
    setText(get('#solar-rotation-laps'), formatSolarRotationLaps(day));
    setText(get('#solar-rotation-summary'), formatSolarRotationSummary(day));
  }
  function announce(key) {
    const text = copy.announce[key];
    if (!text || !active) return;
    const version = ++announceVersion;
    if (live.textContent === text) {
      live.textContent = '';
      requestAnimationFrame(() => { if (active && announceVersion === version) live.textContent = text; });
    } else live.textContent = text;
  }
  function seek(day, announcement) {
    clock = seekSolarRotationClock(day); syncUI();
    if (announcement) announce(announcement);
    onResize(false, { fit: false });
  }
  const presets = { start: [0, 'presetStart'], equator: [solarRotationPeriod(0), 'presetEquator'],
    high: [solarRotationPeriod(60), 'presetHigh'] };
  ui.querySelectorAll('[data-solar-rotation-preset]').forEach(button => {
    button.onclick = () => seek(...presets[button.dataset.solarRotationPreset]);
  });
  get('#solar-rotation-minus').onclick = () => seek(clock.day - 1);
  get('#solar-rotation-plus').onclick = () => seek(clock.day + 1);
  slider.addEventListener('input', () => seek(Number(slider.value)));
  play.onclick = () => {
    if (clock.paused && clock.day >= SOLAR_ROTATION.maxDay) {
      clock = seekSolarRotationClock(0);
      announce('restart');
    }
    clock = { ...clock, paused: !clock.paused }; syncUI(); onResize(true, { fit: false });
  };
  get('#solar-rotation-reset').onclick = () => onResize(false);
  exitButton.onclick = () => onExit?.();
  legend.addEventListener('toggle', () => { if (active) onResize(true); });
  const motionChange = event => {
    if (!event.matches || !active) return;
    clock = { ...clock, paused: true }; syncUI(); onResize(true, { fit: false });
  };
  motion.addEventListener('change', motionChange);
  function layout(width, height) {
    const margin = 12, narrow = width <= 720, landscape = height <= 460;
    const header = visibleRect('.topbar'), list = visibleRect('#selector');
    const views = visibleRect('#ship-views'), wind = visibleRect('#wind-toolbar-row');
    const toolbar = visibleRect('#time-toolbar'), panel = visibleRect('#panel.open');
    const left = narrow || landscape ? margin : Math.max(margin, (list?.right ?? 0) + margin);
    let right = width - margin;
    if (!narrow && !landscape && views) right = Math.min(right, views.left - margin);
    if (!narrow && !landscape && panel) right = Math.min(right, panel.left - margin);
    const top = Math.max(header?.bottom ?? 0, narrow ? Math.max(list?.bottom ?? 0, views?.bottom ?? 0, wind?.bottom ?? 0) : 0) + margin;
    const bottom = Math.min(height - margin, (toolbar?.top ?? height) - margin);
    const panelWidth = Math.max(160, Math.min(landscape ? 318 : 560, right - left));
    ui.style.left = `${left}px`;
    ui.style.top = `${top}px`;
    ui.style.width = `${panelWidth}px`;
    ui.style.maxHeight = `${Math.max(100, bottom - top - (landscape ? 0 : Math.ceil(120 / SOLAR_ROTATION_VIEW.fill) + 10))}px`;
    if (landscape) return { left: left + panelWidth + 12, right: width - margin, top, bottom };
    return { left: margin, right: width - margin, top: Math.min(ui.getBoundingClientRect().bottom + 10, bottom - 48), bottom };
  }
  function fit(camera, { preserve = false, width = innerWidth, height = innerHeight } = {}) {
    if (!active) return null;
    const center = sunMesh.getWorldPosition(new THREE.Vector3());
    const radius = sunMesh.geometry.boundingSphere.radius;
    const pose = fitSolarRotationView({ camera, center, radius, width, height, safeRect: layout(width, height),
      preservePosition: preserve && hasFit ? camera.position : null });
    hasFit = true; safeRect = pose.safeRect;
    return pose;
  }
  function enter({ day = 0 } = {}) {
    if (disposed) throw new Error('Disposed solar rotation observation');
    if (active) { seek(day); return; }
    if (!visuals) { visuals = createSolarRotationVisuals({ sunMesh }); group.add(visuals.group); }
    visuals.begin(sunMesh.rotation.y);
    active = true; group.visible = true; ui.hidden = false;
    clock = seekSolarRotationClock(day);
    // Always start paused, including if reduced motion was already selected.
    if (reduceMotion || motion.matches) clock.paused = true;
    syncUI(true); announce('enter');
  }
  function exit() {
    active = false; clock = { ...clock, paused: true };
    group.visible = false; ui.hidden = true;
    legend.open = false;
    for (const pin of pins) pin.hidden = true;
    safeRect = null; hasFit = false;
    announceVersion++;
  }
  function update(camera, { dt = 0, width = innerWidth, height = innerHeight } = {}) {
    if (!active || disposed) return;
    const next = advanceSolarRotationClock(clock, dt);
    clock = { day: next.day, paused: next.paused, autoPauseArmed: next.autoPauseArmed };
    next.events.forEach(announce);
    syncUI();
    visuals.update(camera, { day: clock.day, width, height });
    visuals.getState().markers.forEach((marker, i) => {
      const [x, y] = marker.screen;
      pins[i].hidden = !marker.pinVisible;
      pins[i].style.left = `${x}px`;
      pins[i].style.top = `${y + 14}px`;
    });
  }
  function dispose() {
    if (disposed) return;
    exit(); disposed = true; visuals?.dispose(); group.removeFromParent();
    ui.remove(); pinLayer.remove(); motion.removeEventListener('change', motionChange);
  }
  return { group, enter, exit, fit, update, seek, dispose,
    focus: () => exitButton.focus({ preventScroll: true }),
    get active() { return active; },
    get needsAnimation() { return active && !clock.paused; },
    getState: () => ({ active, ...clock, safeRect, fovDeg: SOLAR_ROTATION_VIEW.fovDeg,
      markers: sampleSolarRotation(clock.day).map((marker, i) => ({ ...marker, text: formatSolarRotation(marker),
        ...visuals?.getState().markers[i] })),
      visuals: active ? visuals?.getState() : null }) };
}
