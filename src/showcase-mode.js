import { showcaseHint, showcaseExit } from './strings/ko.js';

let active = false;
export const isShowcaseActive = () => active;

export function showcaseOffset(out, start, ms) {
  const angle = (ms % 180000) * 2 * Math.PI / 180000;
  out.x = start.x * Math.cos(angle) + start.z * Math.sin(angle);
  out.z = start.z * Math.cos(angle) - start.x * Math.sin(angle);
  out.y = start.y;
  return out;
}

// Shares the flight loop and its existing moving anchor; never moves the ship.
export function installShowcase({ camera, controls, allowed, preparing, prepare, invalidate }) {
  const entry = document.getElementById('showcase-open');
  const menu = document.getElementById('native-menu');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const surface = document.createElement('button');
  surface.type = 'button';
  surface.id = 'showcase-exit';
  surface.setAttribute('aria-label', showcaseExit);
  surface.hidden = true;
  const hint = document.createElement('span');
  hint.textContent = showcaseHint;
  surface.append(hint);
  document.body.append(surface);

  const offset = camera.position.clone();
  let session, restoreTimer;
  const refresh = () => { entry.hidden = !allowed(); };
  menu.addEventListener('toggle', refresh);

  async function wake(s) {
    if (session !== s || document.hidden || !navigator.wakeLock || s.waking || s.lock) return;
    s.waking = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (session !== s || document.hidden) await lock.release();
      else {
        s.lock = lock;
        lock.addEventListener('release', () => { if (s.lock === lock) s.lock = null; }, { once: true });
      }
    } catch { /* screen wake lock is optional */ }
    finally { s.waking = false; }
  }

  function exit(back = false) {
    const s = session;
    if (!s) return;
    session = null;
    active = false;
    clearTimeout(s.hint);
    s.abort.abort();
    s.lock?.release().catch(() => {});
    if (s.full && document.fullscreenElement === document.documentElement) {
      document.exitFullscreen()?.catch(() => {});
    }
    if (!back && s.history && history.state?.solarShowcase === s.history) history.back();
    controls.enabled = s.enabled;
    surface.hidden = true;
    for (const node of s.muted) node.inert = false;
    document.body.classList.remove('showcase-active');
    document.body.classList.add('showcase-return');
    restoreTimer = setTimeout(() => document.body.classList.remove('showcase-return'), 320);
    menu.querySelector('summary').focus({ preventScroll: true });
    invalidate();
  }

  entry.addEventListener('click', () => {
    if (session || !allowed()) return;
    const abort = new AbortController();
    const s = session = { abort, enabled: controls.enabled, muted: [], start: null };
    active = true;
    prepare();
    clearTimeout(restoreTimer);
    document.body.classList.remove('showcase-return');
    document.body.classList.add('showcase-active');
    controls.enabled = false;
    for (const node of document.body.children) {
      if (node === surface || node.inert || !(node instanceof HTMLElement)) continue;
      s.muted.push(node);
      node.inert = true;
    }
    surface.hidden = false;
    surface.focus({ preventScroll: true });
    hint.hidden = false;
    s.hint = setTimeout(() => { hint.hidden = true; }, 3000);
    const opt = { signal: abort.signal };
    window.addEventListener('keydown', event => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      event.stopImmediatePropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        exit();
      }
    }, { ...opt, capture: true });
    window.addEventListener('pagehide', () => exit(true), opt);
    window.addEventListener('popstate', () => exit(true), opt);
    try {
      s.history = performance.now();
      history.pushState({ ...history.state, solarShowcase: s.history }, '');
    } catch { s.history = null; }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        s.hiddenAt = performance.now();
        s.lock?.release().catch(() => {});
        s.lock = null;
      } else {
        if (s.hiddenAt && s.start !== null) s.start += performance.now() - s.hiddenAt;
        s.hiddenAt = null;
        void wake(s);
      }
    }, opt);
    reduced.addEventListener('change', () => { s.start = null; }, opt);
    document.addEventListener('fullscreenchange', () => {
      if (s.full && !document.fullscreenElement) exit();
    }, opt);
    if (!document.fullscreenElement && document.fullscreenEnabled) {
      document.documentElement.requestFullscreen().then(() => {
        if (session === s) s.full = true;
        else if (!session && document.fullscreenElement === document.documentElement)
          document.exitFullscreen().catch(() => {});
      }).catch(() => {});
    }
    void wake(s);
  });
  surface.addEventListener('click', () => exit());
  refresh();
  return {
    refresh,
    exit,
    update(now) {
      if (!session || reduced.matches || preparing()) return;
      if (session.start === null) {
        session.start = now;
        offset.copy(camera.position).sub(controls.target);
      }
      showcaseOffset(camera.position, offset, now - session.start).add(controls.target);
    },
  };
}
