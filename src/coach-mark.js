import { coachCopy, coachBlocked } from './strings/ko.js';

const find = selector => document.querySelector(selector);
const visible = node => !!node && !node.disabled && !node.closest('[inert]') &&
  !!node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden';
function unfold(id) {
  const toggle = find(id + '[data-size="collapsed"] .native-sheet-sizes button');
  if (visible(toggle)) toggle.click();
}
function openButton(selector) {
  return async (_api, signal) => {
    // Mobile rails are hidden while the previous sheet releases its layout.
    const until = performance.now() + 4000;
    do {
      if (signal.aborted) return;
      const button = find(selector);
      if (visible(button)) {
        if (button.getAttribute('aria-expanded') !== 'true') {
          button.focus({ preventScroll: true });
          button.click();
        }
        return;
      }
      await new Promise(resolve => requestAnimationFrame(resolve));
    } while (performance.now() < until);
  };
}
function openMenu() { find('#native-menu').open = true; }

function lesson(id, prepare, target, alternate, preferredPlacement = 'below') {
  return {
    id, name: coachCopy[id][0],
    allowed: api => api.available(id),
    prepare,
    resolveTarget: api => find(typeof target === 'string' ? target : target(api)),
    copy: api => coachCopy[id][alternate?.(api) ? 2 : 1],
    preferredPlacement,
    cleanup: node => node.classList.remove('solar-coach-target'),
  };
}
export const lessons = [
  lesson('body', api => { api.openBodies(); unfold('#selector'); }, '#body-search'),
  lesson('time', api => { api.openTime(); unfold('#time-toolbar'); }, '#orb', api => !api.orbiting(), 'above'),
  lesson('overview', openMenu, '#navOverview'),
  lesson('camera', openButton('#ship-view-toggle'),
    api => '#ship-view-choices [data-mode="' + (api.view() === 2 ? '1' : '2') + '"]', api => api.view() === 2),
  lesson('equipment', () => {}, '#exploration-open'),
  lesson('warp', openButton('#kuiper-warp-open'), '#kuiper-warp-destination'),
  lesson('journal', api => api.openSurvey(), '[data-testid="exploration-journal-open"]'),
  lesson('archive', openMenu, '#remaster-open'),
];

export function coachMenu(start, chapter = 'start') {
  const show = {
    start: lessons.map(l => l.id), flight: ['body','time','overview','camera'],
    'kuiper-navigation': ['warp'], journal: ['journal'], 'nasa-observation': ['archive'],
    'optical-tools': ['equipment'], 'field-tools': ['equipment'],
    classroom: lessons.map(l => l.id),
  }[chapter];
  if (!show) return null;
  const box = document.createElement('details');
  box.className = 'solar-coach-menu';
  const summary = document.createElement('summary');
  summary.textContent = '직접 해 보기 · ' + show.length + '가지';
  const buttons = document.createElement('div');
  for (const l of lessons.filter(l => show.includes(l.id))) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.coach = l.id;
    button.textContent = l.name;
    button.setAttribute('aria-label', l.name + ' 해 보기');
    button.onclick = () => { box.open = false; start(l.id); };
    buttons.append(button);
  }
  box.append(summary, buttons);
  return box;
}

export function placeCoach(t, w, h, box, preferred = 'below') {
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
  const x = clamp((t.left + t.right - w) / 2, box.left, box.right - w);
  const y = clamp((t.top + t.bottom - h) / 2, box.top, box.bottom - h);
  const slots = {
    above: { x, y: t.top - h - 10 }, below: { x, y: t.bottom + 10 },
    left: { x: t.left - w - 10, y }, right: { x: t.right + 10, y },
  };
  return [slots[preferred], slots.above, slots.below, slots.left, slots.right]
    .find(p => p.x >= box.left && p.y >= box.top && p.x + w <= box.right && p.y + h <= box.bottom)
    ?? { x:box.left, y: t.top - box.top >= box.bottom - t.bottom ? box.top : box.bottom - h };
}

export function createCoach(api) {
  let current;
  function stop() { current?.abort(); current = null; }
  async function start(id) {
    stop();
    const lesson = lessons.find(row => row.id === id);
    if (!lesson || !lesson.allowed(api)) return api.notify(coachBlocked);
    const task = current = new AbortController();
    const { signal } = task;
    api.closePanels();
    try {
      // Let the help or rulebook click finish restoring focus and layout first.
      await new Promise(resolve => requestAnimationFrame(resolve));
      if (signal.aborted) return;
      await lesson.prepare(api, signal);
      const until = performance.now() + 4000;
      do {
        await new Promise(resolve => requestAnimationFrame(resolve));
        if (signal.aborted) return;
        const target = lesson.resolveTarget(api);
        if (visible(target)) {
          mark(target, lesson, api, task);
          return;
        }
      } while (performance.now() < until);
    } catch (error) { console.warn('체험 준비 실패', error); }
    if (signal.aborted) return;
    stop();
    api.notify(coachBlocked);
  }
  return { start, stop };
}

function mark(target, lesson, api, task) {
  const { signal } = task;
  const remove = () => task.abort();
  const tip = document.createElement('div');
  tip.id = 'solar-coach';
  tip.setAttribute('role','tooltip');
  tip.textContent = lesson.copy(api);
  (target.closest('dialog[open]') || document.body).append(tip);
  const before = target.getAttribute('aria-describedby');
  target.setAttribute('aria-describedby', [before, tip.id].filter(Boolean).join(' '));
  target.classList.add('solar-coach-target');
  target.scrollIntoView({ block:'nearest', inline:'nearest' });
  target.focus({ preventScroll:true });

  const vv = window.visualViewport;
  function place() {
    if (!visible(target)) return remove();
    const style = getComputedStyle(tip);
    const space = side => 10 + (parseFloat(style.getPropertyValue('--safe-' + side)) || 0);
    const x = vv?.offsetLeft || 0, y = vv?.offsetTop || 0;
    const bounds = { left: x + space('left'), top: y + space('top'),
      right:x + (vv?.width ?? innerWidth) - space('right'),
      bottom:y + (vv?.height ?? innerHeight) - space('bottom') };
    tip.style.maxWidth = Math.max(0, bounds.right - bounds.left) + 'px';
    const rect = target.getBoundingClientRect();
    const pos = placeCoach(rect, tip.offsetWidth, tip.offsetHeight, bounds, lesson.preferredPlacement);
    tip.style.left = pos.x + 'px';
    tip.style.top = pos.y + 'px';
  }
  const resize = new ResizeObserver(place);
  resize.observe(target);
  resize.observe(tip);
  const observer = new MutationObserver(place);
  for (let node = target; node; node = node.parentElement) observer.observe(node, {
    attributes:true, attributeFilter:['hidden','open','class','inert','aria-expanded'], childList:true,
  });
  const timeout = setTimeout(remove, 6000);
  signal.addEventListener('abort', () => {
    observer.disconnect();
    resize.disconnect();
    clearTimeout(timeout);
    tip.remove();
    lesson.cleanup(target);
    const ids = (target.getAttribute('aria-describedby') || '').split(' ').filter(item => item && item !== tip.id);
    if (ids.length) target.setAttribute('aria-describedby', ids.join(' '));
    else target.removeAttribute('aria-describedby');
  }, { once:true });
  for (const node of [window, vv]) {
    node?.addEventListener('resize', place, { signal });
    node?.addEventListener('scroll', place, { signal, capture:true });
  }
  target.addEventListener('click', remove, { signal, capture:true });
  target.addEventListener('input', remove, { signal });
  document.addEventListener('pointerdown', e => { if (!target.contains(e.target)) remove(); }, { signal, capture:true });
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.stopImmediatePropagation();
      e.preventDefault();
      remove();
    } else if (e.key === 'Tab' || !target.contains(e.target) || !target.matches('input')) remove();
  }, { signal, capture:true });
  place();
}
