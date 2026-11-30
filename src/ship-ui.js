import './ship-view.css';

const BASE_FOV = 50;
const MIN_FOV = 22;
const MAX_FOV = 65;
const TAP_SLOP = 8;

export function createShipUI({ canvas, setMode, zoomBy, resetZoom, getMode }) {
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
  const compact = matchMedia('(max-width: 1024px), (max-height: 540px)');
  const pointers = new Map();
  let visible = false;
  let lastMode = 0;
  let fov = BASE_FOV;
  let lastGap = 0;
  let rejectClick = false;

  function openChoices(open, restoreFocus = false) {
    toggle.setAttribute('aria-expanded', String(open));
    if (restoreFocus && compact.matches && visible) toggle.focus({ preventScroll: true });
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
    openChoices(false, true);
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
  compact.addEventListener('change', () => openChoices(false));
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
    if (!pointers.size) rejectClick = false;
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
    if (!cockpit()) return;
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
  window.addEventListener('blur', discardGesture);
  window.addEventListener('resize', discardGesture);

  function consumeTap(event) {
    // Native keyboard and AT activation has no pointer click count.
    if (!event.detail && !event.pointerType) return false;
    return rejectClick || pointers.size > 0;
  }
  document.addEventListener('click', event => {
    if (visible && event.target.matches?.('.lbl') && consumeTap(event)) {
      event.stopPropagation();
      event.preventDefault();
    }
  }, true);

  function update(mode, nextFov = fov) {
    if (mode !== lastMode) discardGesture();
    fov = nextFov;
    lastMode = mode;
    frame.hidden = !visible || mode !== 1;
    zoom.hidden = mode !== 1;
    for (const button of buttons) {
      const current = Number(button.dataset.mode) === mode;
      button.setAttribute('aria-pressed', String(current));
      if (current) name.textContent = button.lastChild.textContent.trim();
    }
    const rad = Math.PI / 360;
    const magnification = Math.tan(BASE_FOV * rad) / Math.tan(fov * rad);
    zoomReset.textContent = magnification.toFixed(1) + '×';
    zoomIn.disabled = fov <= MIN_FOV;
    zoomOut.disabled = fov >= MAX_FOV;
  }
  function setVisible(value) {
    visible = value;
    views.hidden = !value;
    if (!value) {
      openChoices(false);
      discardGesture();
    }
    update(getMode());
  }

  return { update, setVisible, consumeTap };
}
