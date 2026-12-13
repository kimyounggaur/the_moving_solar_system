import './ship-view.css';
import { createFlightKeyboard, isManualDirectionKey } from './ui-extras.js';
import { createThrusterInstrument } from './ship-instruments.mjs';

const BASE_FOV = 50;
const MIN_FOV = 22;
const MAX_FOV = 65;
const TAP_SLOP = 8;

export function createShipUI({ canvas, setMode, zoomBy, resetZoom, getMode, getMaxFov = () => MAX_FOV, onInputCleared = () => {}, onManualDirection = () => false }) {
  const views = document.getElementById('ship-views');
  const toggle = document.getElementById('ship-view-toggle');
  const choices = document.getElementById('ship-view-choices');
  const name = document.getElementById('ship-view-name');
  const frame = document.getElementById('cockpit-frame');
  const zoom = document.getElementById('cockpit-zoom');
  const zoomOut = zoom.querySelector('[data-zoom="out"]');
  const zoomReset = zoom.querySelector('[data-zoom="reset"]');
  const zoomIn = zoom.querySelector('[data-zoom="in"]');
  const buttons = [...choices.querySelectorAll('[data-mode]')];
  const pointers = new Map();
  const viewport = document.getElementById('viewport');
  const controls = document.getElementById('flight-controls');
  const pad = document.getElementById('flight-pad');
  const panel = document.getElementById('panel');
  const keyboard = createFlightKeyboard();
  const held = new Map();
  const controlContact = new Map();
  let lastReleaseWasControl = false;
  const controlButtons = [...controls.querySelectorAll('button')];
  const ui = document.getElementById('ui');
  const caption = ui.querySelector('.caption');
  const travelBar = document.getElementById('body-travel-bar');
  const travelChoices = document.getElementById('body-choice-intent');
  const thrustInstrument = createThrusterInstrument(document.getElementById('native-rail'));
  const panelSizes = new ResizeObserver(entries => {
    for (const { target, borderBoxSize } of entries) {
      const property = target.id === 'time-toolbar' ? '--toolbar-height' : '--caption-height';
      ui.style.setProperty(property, (borderBoxSize?.[0]?.blockSize ?? target.offsetHeight) + 'px');
    }
  });
  panelSizes.observe(document.getElementById('time-toolbar'));
  panelSizes.observe(caption);
  let visible = false;
  let lastMode = 0;
  let fov = BASE_FOV;
  let lastGap = 0;
  let rejectClick = false;


  function piloting() { return visible && getMode() >= 1 && getMode() <= 3; }
  function inputAvailable() {
    return piloting() && !ui.inert && !document.hidden && !document.body.classList.contains('flight-tools-open') &&
      !document.getElementById('native-menu').open && document.getElementById('selector').classList.contains('hidden') && toggle.getAttribute('aria-expanded') !== 'true' &&
      !panel.classList.contains('open') && !document.querySelector('#kbd-help.show');
  }
  function handleFlightKey(event) {
    if (!inputAvailable() || event.target.closest?.('button, a, summary, input, select, textarea, [contenteditable], [role="option"], [role="button"], [role="dialog"]')) return false;
    return keyboard.press(event);
  }
  // A fresh direction key takes the controls even if focus is on a flight
  // menu button. Register the same key only after the app has restored the
  // flight state and closed its overlays (which can clear held input).
  window.addEventListener('keydown', event => {
    if (!visible || !isManualDirectionKey(event) || !onManualDirection(event.repeat)) return;
    if (inputAvailable()) keyboard.press(event);
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  window.addEventListener('keyup', event => keyboard.release(event.code));

  function axesForButton(button) {
    return {
      forward: Number(button.dataset.steer === 'forward') - Number(button.dataset.steer === 'reverse'),
      turn: Number(button.dataset.steer === 'right') - Number(button.dataset.steer === 'left'),
      lift: Number(button.dataset.lift || 0),
    };
  }
  function drawControls() {
    for (const button of controlButtons) {
      const { forward, turn, lift } = axesForButton(button);
      const pressed = [...held.values()].some(point =>
        (forward && point.forward === forward) || (turn && point.turn === turn) || (lift && point.lift === lift));
      button.classList.toggle('thrust', pressed);
    }
  }
  function releaseControl(id) {
    if (held.delete(id)) drawControls();
  }
  function clearInput() {
    keyboard.clear();
    held.clear();
    drawControls();
    discardGesture();
    onInputCleared();
    thrustInstrument.update(undefined, cockpit());
  }
  document.addEventListener('focusin', event => {
    if (event.target.closest?.('#panel, #kbd-help, #selector, #native-menu, #time-toolbar, button, a, summary, input, select, textarea, [contenteditable]')) clearInput();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab' || event.altKey || event.metaKey || event.ctrlKey) clearInput();
  }, true);
  function readInput() {
    if (!inputAvailable()) {
      keyboard.clear();
      if (held.size) { held.clear(); drawControls(); }
      return {forward: 0, turn: 0, lift: 0};
    }
    const axes = keyboard.read();
    for (const entry of held.values()) {
      axes.forward += entry.forward;
      axes.turn += entry.turn;
      axes.lift += entry.lift;
    }
    axes.forward = Math.sign(axes.forward);
    axes.turn = Math.sign(axes.turn);
    axes.lift = Math.sign(axes.lift);
    return axes;
  }
  // Coordinates stay in the original control's frame until that finger is released.
  function moveControl(event) {
    const point = held.get(event.pointerId);
    if (!point) return;
    const rect = point.surface.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * 2 - 1;
    const y = (event.clientY - rect.top) / rect.height * 2 - 1;
    if (Math.abs(x) > 1 || Math.abs(y) > 1) {
      releaseControl(event.pointerId);
      return;
    }
    if (point.surface === pad) {
      point.turn = Math.abs(x) > 0.3 ? Math.sign(x) : 0;
      point.forward = Math.abs(y) > 0.3 ? -Math.sign(y) : 0;
    }
    drawControls();
  }
  controls.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !inputAvailable()) return;
    const surface = event.target.closest('#flight-pad, [data-lift]');
    if (!surface) return;
    event.preventDefault();
    controlContact.set(event.pointerId, {});
    if ([...held.values()].some(point => point.surface === surface)) return;
    held.set(event.pointerId, { ...axesForButton(surface), surface });
    if (pointers.size) rejectClick = true;
    surface.setPointerCapture(event.pointerId);
    moveControl(event);
  });
  document.addEventListener('pointermove', moveControl, true);
  document.addEventListener('pointerdown', event => {
    controlContact.delete(event.pointerId);
    lastReleaseWasControl = false;
  }, true);
  document.addEventListener('pointerup', event => {
    // A panel can cover a pressed pad before release. Some browsers then send
    // that pad's compatibility click to the control now under the finger.
    const contact = controlContact.get(event.pointerId);
    lastReleaseWasControl = !!contact;
    if (contact) setTimeout(() => {
      if (controlContact.get(event.pointerId) === contact) controlContact.delete(event.pointerId);
    }, 800);
  }, true);
  document.addEventListener('pointercancel', event => controlContact.delete(event.pointerId), true);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    document.addEventListener(type, event => releaseControl(event.pointerId), true);
  }
  controls.addEventListener('contextmenu', event => event.preventDefault());
  // A focused control has its own keyboard action, just like a touch on that button.
  controls.addEventListener('keydown', event => {
    const button = event.target.closest('button');
    if (!button || !['Space', 'Enter'].includes(event.code) || !inputAvailable()) return;
    event.preventDefault();
    held.set(button, axesForButton(button));
    drawControls();
  });
  controls.addEventListener('keyup', event => {
    if (['Space', 'Enter'].includes(event.code)) releaseControl(event.target);
  });
  controls.addEventListener('focusout', event => releaseControl(event.target));
  controls.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || event.detail || event.pointerType || !inputAvailable()) return;
    // Screen readers can synthesize a click without a corresponding key sequence.
    const id = Symbol();
    held.set(id, axesForButton(button));
    drawControls();
    setTimeout(() => releaseControl(id), 160);
  });

  function openChoices(open, restoreFocus = false) {
    if (open) clearInput();
    toggle.setAttribute('aria-expanded', String(open));
    updateViewLabel();
    if (restoreFocus && visible) toggle.focus({ preventScroll: true });
  }

  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    openChoices(open);
    if (open) buttons.find(button => button.getAttribute('aria-pressed') === 'true')?.focus({ preventScroll: true });
  });
  choices.addEventListener('click', event => {
    const button = event.target.closest('button[data-mode]');
    if (!button) return;
    setMode(Number(button.dataset.mode));
    openChoices(false, !event.detail && !event.pointerType);
  });
  document.addEventListener('pointerdown', event => {
    if (!views.contains(event.target)) openChoices(false);
  });
  views.addEventListener('focusout', event => {
    if (!views.contains(event.relatedTarget)) openChoices(false);
  });
  views.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || toggle.getAttribute('aria-expanded') !== 'true') return;
    event.stopPropagation();
    event.preventDefault();
    openChoices(false, true);
  });
  zoomIn.addEventListener('click', () => zoomBy(0.85));
  zoomOut.addEventListener('click', () => zoomBy(1 / 0.85));
  zoomReset.addEventListener('click', resetZoom);

  function isSceneTarget(target) {
    return target === canvas || (target instanceof Element && target.matches('.lbl'));
  }
  function cockpit() { return visible && getMode() === 1; }

  // Labels float above the canvas. Treat touches on either surface as one pinch.
  document.addEventListener('wheel', event => {
    if (!cockpit() || !isSceneTarget(event.target)) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1;
    const pixels = Math.max(-240, Math.min(240, event.deltaY * unit));
    zoomBy(Math.exp(pixels * 0.002));
  }, { passive: false, capture: true });

  function gap() {
    if (pointers.size !== 2) return 0;
    const [a, b] = pointers.values();
    if (!a.touch || !b.touch) return 0;
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  function discardGesture() {
    if (pointers.size) rejectClick = true;
    pointers.clear();
    lastGap = 0;
  }

  document.addEventListener('pointerdown', event => {
    if (!visible || !isSceneTarget(event.target) || event.button !== 0) return;
    if (!pointers.size) rejectClick = held.size > 0;
    pointers.set(event.pointerId, {
      x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY,
      touch: event.pointerType === 'touch',
    });
    if (pointers.size > 1) rejectClick = true;
    lastGap = gap();
  }, true);
  document.addEventListener('pointermove', event => {
    const point = pointers.get(event.pointerId);
    if (!point) return;
    point.x = event.clientX;
    point.y = event.clientY;
    if (Math.hypot(point.x - point.startX, point.y - point.startY) > TAP_SLOP) rejectClick = true;
    if (!cockpit() || held.size) return;
    const currentGap = gap();
    if (currentGap > 1 && lastGap > 1) {
      if (event.cancelable) event.preventDefault();
      zoomBy(lastGap / currentGap);
    }
    lastGap = currentGap;
  }, { passive: false, capture: true });
  function endPointer(event) {
    if (!pointers.has(event.pointerId)) return;
    if (event.type !== 'pointerup') rejectClick = true;
    pointers.delete(event.pointerId);
    lastGap = gap();
  }
  document.addEventListener('pointerup', endPointer, true);
  document.addEventListener('pointercancel', endPointer, true);
  document.addEventListener('lostpointercapture', endPointer, true);
  document.addEventListener('pointerout', event => {
    if (!event.relatedTarget) endPointer(event);
  }, true);
  window.addEventListener('blur', clearInput);
  window.addEventListener('resize', clearInput);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearInput(); });

  function consumeTap(event) {
    // Native keyboard and AT activation has no pointer click count.
    if (!event.detail && !event.pointerType) return false;
    return rejectClick || pointers.size > 0;
  }
  document.addEventListener('click', event => {
    if ((event.detail || event.pointerType) &&
        (controlContact.has(event.pointerId) || (event.pointerId == null && lastReleaseWasControl))) {
      controlContact.delete(event.pointerId);
      lastReleaseWasControl = false;
      event.stopImmediatePropagation();
      event.preventDefault();
      return;
    }
    if (visible && event.target.matches?.('.lbl') && consumeTap(event)) {
      event.stopPropagation();
      event.preventDefault();
      return;
    }
    // Selection restores focus to the header. Do not steal it on the next tick.
    if (!travelChoices.hidden && event.target.closest?.('#selector')) return;
    if ((event.detail || event.pointerType) && event.target.closest?.(
      '.lbl, #planet-list button, #ship-view-choices button, #flight-observe, #cockpit-zoom button, #previous, #next')) {
      setTimeout(() => { if (inputAvailable()) viewport.focus({ preventScroll: true }); }, 0);
    }
  }, true);

  function updateViewLabel() {
    const action = toggle.getAttribute('aria-expanded') === 'true' ? '닫기' : '열기';
    toggle.setAttribute('aria-label', `현재 시점 ${name.textContent}, 시점 선택 ${action}`);
  }

  function update(mode, nextFov = fov) {
    const changed = mode !== lastMode;
    if (changed) {
      clearInput();
      setCockpitRendered(false);
    }
    const pilot = visible && mode >= 1 && mode <= 3;
    controls.hidden = !pilot;
    document.body.classList.toggle('piloting', pilot);
    caption.setAttribute('aria-live', pilot || !travelBar.hidden ? 'off' : 'polite');
    fov = nextFov;
    lastMode = mode;
    ui.dataset.shipMode = visible ? String(mode) : '';
    frame.hidden = !visible || mode !== 1;
    if (mode !== 1 || !visible) setCockpitRendered(false);
    if (changed || !visible || mode !== 1) thrustInstrument.update(undefined, visible && mode === 1);
    zoom.hidden = mode !== 1;
    for (const button of buttons) {
      const current = Number(button.dataset.mode) === mode;
      button.setAttribute('aria-pressed', String(current));
      if (current) name.textContent = `${button.lastChild.textContent.trim()} · ${mode}`;
    }
    updateViewLabel();
    const rad = Math.PI / 360;
    const magnification = Math.tan(BASE_FOV * rad) / Math.tan(fov * rad);
    zoomReset.textContent = magnification.toFixed(1) + '×';
    zoomIn.disabled = fov <= MIN_FOV;
    zoomOut.disabled = fov >= getMaxFov();
  }
  function setVisible(value) {
    visible = value;
    views.hidden = !value;
    if (!value) {
      openChoices(false);
      clearInput();
    }
    update(getMode());
    thrustInstrument.update(undefined, cockpit());
  }

  function setCockpitRendered(rendered) {
    const model = rendered && cockpit();
    if (model && frame.dataset.model !== '3d') frame.dataset.model = '3d';
    else if (!model && frame.dataset.model) delete frame.dataset.model;
  }

  function updateThrust(output) {
    thrustInstrument.update(output, cockpit());
  }

  return { update, setVisible, setCockpitRendered, updateThrust, consumeTap, readInput, clearInput, handleFlightKey,
    closeChoices: () => openChoices(false) };
}
