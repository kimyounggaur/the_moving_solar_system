// The opener owns the renderer until both the chosen shot and its destination are ready.
const COMMON_MS = 8000;
const PILOT_MS = 1200;
const SURVEY_MS = 750;
const HANDOFF_MS = 700;
const TERMINAL_MS = 1175;
const DARK_HOLD_START_MS = 1800;
const DARK_HOLD_END_MS = 2400;
const clamp01 = value => Math.max(0, Math.min(1, value));
const smooth = value => { const t = clamp01(value); return t * t * (3 - 2 * t); };
const SEEN_KEY = 'movingSolarSystem.intro.v1';
const heldFlightKeys = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'ShiftLeft', 'ShiftRight', 'Space', 'Enter', 'NumpadEnter', 'Digit1', 'Digit2', 'Digit3', 'Digit4']);

function hasVisited() {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY))?.seen === true; }
  catch { return false; }
}

function rememberVisit() {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify({ seen: true })); }
  catch { /* Storage may be disabled in a classroom browser. */ }
}

// Stop presses held across the handoff from becoming thrust or a second button click.
// Keep native button activation and Tab behavior during the opening screen.
function guardIntroKeys() {
  const held = new Set();
  let active = true;
  const listeners = new AbortController();
  const options = { capture: true, signal: listeners.signal };
  function releaseIfDone() {
    if (!active && !held.size) listeners.abort();
  }
  function isolate(event) {
    if (!active && !held.has(event.code)) return;
    if (event.type === 'keydown' && active && heldFlightKeys.has(event.code)) held.add(event.code);
    if (event.type === 'keyup') held.delete(event.code);
    event.stopImmediatePropagation();
    if (!active) event.preventDefault();
    releaseIfDone();
  }
  window.addEventListener('keydown', isolate, options);
  window.addEventListener('keyup', isolate, options);
  window.addEventListener('blur', () => { held.clear(); releaseIfDone(); }, options);
  return () => { active = false; releaseIfDone(); };
}

export function startIntro(api) {
  const root = document.getElementById('intro');
  if (!root) return { finish() {}, state: () => ({ phase: 'published' }) };
  const center = root.querySelector('.intro-center');
  const stack = root.querySelector('.intro-stack');
  const sound = document.getElementById('intro-sound');
  const soundCopy = document.getElementById('intro-sound-label');
  const labels = document.getElementById('intro-labels');
  const labelNodes = new Map();
  const status = document.getElementById('introStatus');
  const pilot = document.getElementById('introGo');
  const survey = document.getElementById('intro-exploration');
  const reticle = document.getElementById('intro-reticle');
  const escape = document.getElementById('intro-to-pilot');
  const retry = document.getElementById('intro-retry');
  const overlay = document.getElementById('introBg');
  const experience = document.getElementById('experience');
  const ui = document.getElementById('ui');
  const host = document.getElementById('exploration-host');
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const releaseKeys = guardIntroKeys();
  const events = {};
  const revisiting = hasVisited();
  let staticMode = media.matches;
  let phase = staticMode ? 'still' : revisiting ? 'idle' : 'common';
  let commonMs = staticMode || revisiting ? COMMON_MS : 0;
  let spinMs = commonMs;
  let pointerX = 0, pointerY = 0, pointerTargetX = 0, pointerTargetY = 0;
  let seekFrozen = false;
  let branchMs = 0;
  let ready = false;
  let route = null;
  let destinationReady = false;
  let failedSurvey = false;
  let destination = null;
  let slowTimer = 0;
  let motion = null;
  let lastMotion = null;
  let panelRect = null;
  let panelWidth = 0, panelHeight = 0;
  let raf = 0;
  let lastTick = null;
  let nativeDrawn = false;
  let nativeWarmed = false;
  let terminalShown = false;
  let fromPoster = false;
  let landing = null;
  let handoff = null;
  let drawCount = 0;
  let selections = 0;
  let publications = 0;
  let decorationFailed = false;
  let contextLost = false;
  let skipShot = staticMode || revisiting;
  let resizeObserver = null;

  document.body.classList.add('intro-running');
  experience.inert = ui.inert = host.inert = true;
  pilot.disabled = true;
  survey.disabled = true;
  root.dataset.phase = phase;
  root.dataset.revisiting = String(revisiting);
  root.dataset.reduced = String(staticMode);
  root.dataset.entrance = 'true';
  root.style.setProperty('--intro-day', commonMs === 0 ? '1' : '0');

  function mark(event) {
    events[event] = performance.now();
  }
  function announce(message) {
    if (status.textContent !== message) status.textContent = message;
  }
  function setPhase(next) {
    if (phase === next) return;
    phase = next;
    root.dataset.phase = next;
  }
  function stopTick() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }
  function requestTick() {
    if (!raf && !document.hidden && phase !== 'published' && phase !== 'failed') raf = requestAnimationFrame(tick);
  }
  function hideLabels() {
    for (const node of labelNodes.values()) node.style.opacity = '0';
  }
  function syncLabels(items = []) {
    if (!labels || route || staticMode || revisiting || spinMs >= 12000) {
      hideLabels();
      return;
    }
    const seen = new Set();
    const fade = 1 - smooth((spinMs - 10500) / 1500);
    for (const item of items) {
      if (!item.id || !Number.isFinite(item.x) || !Number.isFinite(item.y)) continue;
      let node = labelNodes.get(item.id);
      if (!node) {
        node = document.createElement('span');
        node.textContent = item.label;
        labels.append(node);
        labelNodes.set(item.id, node);
      }
      seen.add(item.id);
      const place = item.place || 'side';
      node.dataset.place = place;
      const align = place === 'flip' ? ' translateX(-100%)' : place === 'under' ? ' translateX(-50%)' : '';
      node.style.transform = `translate(${Math.round(item.x)}px, ${Math.round(item.y)}px)${align}`;
      node.style.opacity = item.visible ? String(clamp01(item.alpha ?? 0.9) * fade) : '0';
    }
    for (const [id, node] of labelNodes) if (!seen.has(id)) node.style.opacity = '0';
  }
  function syncSound() {
    if (!sound || !api.onIntroSoundState) return;
    const enabled = Boolean(api.onIntroSoundState());
    sound.setAttribute('aria-pressed', String(enabled));
    sound.setAttribute('aria-label', enabled ? '인트로 소리 끄기' : '인트로 소리 켜기');
    sound.title = enabled ? '소리 끄기' : '소리 켜기';
    if (soundCopy) soundCopy.textContent = enabled ? '소리 켬' : '소리 끔';
  }
  function toggleSound(event) {
    if (route || phase === 'failed' || !api.onIntroSoundToggle) return;
    try {
      const result = api.onIntroSoundToggle(event);
      syncSound();
      Promise.resolve(result).then(syncSound, syncSound);
    } catch { syncSound(); }
  }
  function syncEffects() {
    const mobile = root.clientWidth <= 700 && root.clientWidth < root.clientHeight;
    const sunrise = lastMotion?.sunrise ?? (commonMs >= (mobile ? 3300 : 3250));
    if (!revisiting && !staticMode && !route && sunrise) {
      if (root.dataset.sunrise !== 'true') root.dataset.sunrise = 'true';
    }
    else delete root.dataset.sunrise;
    root.style.setProperty('--intro-day', !revisiting && !staticMode && !route
      ? String(1 - smooth((commonMs - 700) / 1400)) : '0');
    syncLabels(lastMotion?.labels || []);
  }
  function discardMotion() {
    if (motion) motion.dispose();
    motion = null;
  }
  function usePoster() {
    discardMotion();
    decorationFailed = true;
    lastMotion = null;
    root.dataset.scene = 'poster';
    delete root.dataset.composite;
    overlay.width = overlay.height = 0;
    if (!route) {
      stopTick();
      commonMs = COMMON_MS;
      spinMs = Math.max(spinMs, COMMON_MS);
      setPhase('still');
    } else {
      // A lost decorative scene must never leave tracking corners above a
      // static image, nor prolong the wait for an already prepared route.
      skipShot = true;
      reticle.hidden = true;
    }
    hideLabels();
    root.style.setProperty('--intro-day', '0');
    delete root.dataset.sunrise;
  }

  function paintMotion(at = branchMs, allowDegrade = false, deltaMs = 0) {
    if (!motion) return false;
    try {
      const rendered = motion.render({ commonMs, spinMs, route, branchMs: at, landing, panelRect,
        pointerX, pointerY, revisiting, allowDegrade, deltaMs });
      if (!rendered) { usePoster(); return false; }
      lastMotion = rendered;
      if (!rendered.skipped) drawCount++;
      root.dataset.scene = 'live';
      syncEffects();
      return true;
    } catch (error) {
      console.warn('달 인트로를 정지 화면으로 표시합니다.', error);
      usePoster();
      return false;
    }
  }

  function setReticle() {
    const t = Math.max(0, Math.min(1, (branchMs - 150) / 450));
    const ease = t * t * (3 - 2 * t);
    const short = Math.min(root.clientHeight, root.clientWidth);
    const anchor = lastMotion?.anchor;
    root.style.setProperty('--intro-anchor-x', anchor ? anchor.x + 'px' : '50%');
    root.style.setProperty('--intro-anchor-y', anchor ? anchor.y + 'px' : '48%');
    root.style.setProperty('--intro-frame-half', Math.round(short * (.35 - .13 * ease)) + 'px');
    root.style.setProperty('--intro-frame-opacity', String(ease));
  }

  function copyDecoration() {
    // The WebGL back buffer is readable only during the frame just painted.
    if (!paintMotion(HANDOFF_MS)) return false;
    try {
      const source = api.rendererCanvas;
      overlay.width = source.width;
      overlay.height = source.height;
      const ctx = overlay.getContext('2d');
      if (!ctx) return false;
      ctx.drawImage(source, 0, 0);
      root.dataset.composite = 'true';
      overlay.style.opacity = '1';
      return true;
    } catch { return false; }
  }

  function drawNative() {
    api.renderPilotFrame();
    landing = api.getLanding();
    nativeDrawn = true;
  }
  function paintPilot() {
    const canopy = smooth((branchMs - 150) / 600);
    document.body.style.setProperty('--intro-canopy', String(canopy));
    const flash = skipShot ? 0 : 0.32 * smooth((branchMs - HANDOFF_MS) / 220) *
      (1 - smooth((branchMs - 920) / (TERMINAL_MS - 920)));
    const anchor = landing?.center ?? lastMotion?.anchor;
    root.style.setProperty('--intro-flash', String(flash));
    root.style.setProperty('--intro-flash-x', anchor ? `${anchor.x}px` : '50%');
    root.style.setProperty('--intro-flash-y', anchor ? `${anchor.y}px` : '50%');
    if (branchMs < HANDOFF_MS) {
      // Prime native materials under the moving Moon, after the click feedback has painted.
      // Repainting the opener in this callback keeps the warm-up frame off screen.
      if (!nativeWarmed && motion && destinationReady && !contextLost && branchMs >= 100) {
        nativeWarmed = true;
        api.renderPilotFrame();
      }
      paintMotion();
      return;
    }
    if (!destinationReady || contextLost) return;
    if (!nativeDrawn) {
      fromPoster = !skipShot && !copyDecoration();
      root.dataset.scene = fromPoster ? 'poster-fade' : 'live';
      drawNative();
    }
    const opacity = Math.min(1, Math.max(0, (TERMINAL_MS - branchMs) / (TERMINAL_MS - HANDOFF_MS)));
    overlay.style.opacity = String(opacity);
    root.style.setProperty('--intro-poster-opacity', String(opacity));
  }

  function releaseDestination() {
    if (phase === 'published' || document.hidden) return;
    clearTimeout(slowTimer);
    stopTick();
    discardMotion();
    listeners.abort();
    resizeObserver?.disconnect();
    releaseKeys();
    if (window.__dissolveTo === seek) delete window.__dissolveTo;
    root.remove();
    document.body.classList.remove('intro-running', 'intro-pilot-handoff');
    document.body.style.removeProperty('--intro-canopy');
    experience.inert = ui.inert = route === 'survey';
    host.inert = false; // The existing survey launcher manages the host after handoff.
    overlay.width = overlay.height = 0;
    api.publish(route, { failedSurvey });
    rememberVisit();
    publications++;
    mark('interactive');
    setPhase('published');
  }

  function tick(now) {
    raf = 0;
    if (document.hidden || phase === 'published' || phase === 'failed') return;
    if (!Object.hasOwn(events, 'first-visible')) mark('first-visible');
    const delta = lastTick === null ? 0 : Math.max(0, now - lastTick);
    lastTick = now;
    if (!route) {
      if (!motion) return; // Still poster: readiness is a separate event.
      if (!seekFrozen) {
        const blend = Math.min(1, delta * .003);
        pointerX += (pointerTargetX - pointerX) * blend;
        pointerY += (pointerTargetY - pointerY) * blend;
        // The dark part of the shot is a natural place to slow for the already
        // requested planetary textures. The route buttons never wait for this.
        const waiting = commonMs < COMMON_MS && motion.ready && !motion.ready();
        // Even a long dropped frame cannot skip over the dark waiting window.
        const step = !waiting ? delta : commonMs < DARK_HOLD_START_MS
          ? Math.min(delta, DARK_HOLD_START_MS - commonMs)
          : Math.min(delta * .08, Math.max(0, DARK_HOLD_END_MS - commonMs));
        const previous = commonMs;
        commonMs = Math.min(COMMON_MS, commonMs + step);
        // Keep lunar and orbital motion continuous even while asset loading holds the camera.
        spinMs += step;
        if (previous >= COMMON_MS) spinMs = Math.max(spinMs, COMMON_MS);
      }
      paintMotion(branchMs, !seekFrozen, delta);
      if (commonMs >= COMMON_MS && motion) setPhase('idle');
      if (!seekFrozen && motion) requestTick();
      return;
    }

    // The idle keeps moving; revisits and reduced-motion preference skip
    // only the shot after the visitor selects a destination.
    const duration = route === 'pilot' ? PILOT_MS : SURVEY_MS;
    branchMs = skipShot ? duration : Math.min(duration, branchMs + delta);
    if (route === 'pilot') {
      try { paintPilot(); }
      catch (error) { console.warn('조종석을 그리지 못했습니다.', error); fatal(); return; }
    } else if (phase === 'branch' && !skipShot) { paintMotion(); setReticle(); }
    if (route === 'pilot' && nativeDrawn && branchMs >= TERMINAL_MS && !terminalShown) {
      handoff = landing;
      terminalShown = true;
      document.dispatchEvent(new Event('solar:intro-terminal-frame'));
      // The final 25ms holds the frozen cockpit inside the 1200ms shot.
      // If a frame was missed, still give the zero-opacity composite one paint.
      if (!skipShot) { requestTick(); return; }
    }
    if (branchMs < duration) { requestTick(); return; }
    if (!destinationReady || (route === 'pilot' && contextLost)) {
      setPhase('waiting');
      announce(route === 'survey' ? '관측 화면을 준비하는 중…' : '조종석을 준비하는 중…');
      return;
    }
    releaseDestination();
  }

  function fatal() {
    clearTimeout(slowTimer);
    stopTick();
    discardMotion();
    destination?.abort();
    resizeObserver?.disconnect();
    hideLabels();
    setPhase('failed');
    root.dataset.scene = 'poster';
    delete root.dataset.route;
    delete root.dataset.composite;
    root.style.setProperty('--intro-day', '0');
    root.style.setProperty('--intro-flash', '0');
    document.body.classList.remove('intro-pilot-handoff');
    pilot.disabled = survey.disabled = true;
    escape.hidden = true;
    retry.hidden = false;
    retry.onclick = () => location.reload();
    announce('3D 화면을 시작하지 못했어요. 다시 시도하거나 WebGL 2를 지원하는 브라우저에서 열어 주세요.');
    retry.focus({ preventScroll: true });
  }

  function startDestination() {
    destination?.abort();
    destination = new AbortController();
    const { signal } = destination;
    destinationReady = false;
    try {
      const result = api.prepare(route, { signal });
      if (route === 'pilot') landing = api.getLanding();
      Promise.resolve(result).then(onReady, onError);
    } catch (error) { onError(error); }

    function onReady() {
      if (signal.aborted) return;
      destinationReady = true;
      mark('destination-ready');
      clearTimeout(slowTimer);
      escape.hidden = true;
      requestTick();
    }
    function onError(error) {
      if (signal.aborted) return;
      if (route === 'survey') {
        console.warn('달 관측 화면을 준비하지 못했습니다.', error);
        returnToPilot(true);
      } else fatal();
    }
  }

  function returnToPilot(failed) {
    if (route !== 'survey' || phase === 'published') return;
    clearTimeout(slowTimer);
    failedSurvey = failed;
    route = 'pilot';
    branchMs = PILOT_MS;
    skipShot = true;
    root.dataset.route = route;
    escape.hidden = reticle.hidden = true;
    setPhase('branch');
    document.body.classList.add('intro-pilot-handoff');
    startDestination();
    requestTick();
  }

  function select(next, event) {
    if (!ready || route || phase === 'failed' || (next === 'survey' && survey.hidden)) return;
    route = next;
    selections++;
    mark('entry-accepted');
    skipShot = staticMode || revisiting || !motion || !lastMotion;
    hideLabels();
    window.performance?.mark?.('solar-first-input');
    if (event?.isTrusted) api.onGesture?.(route, { skipShot });
    pilot.disabled = survey.disabled = true;
    root.dataset.route = route;
    setPhase('branch');
    lastTick = performance.now();
    if (route === 'pilot') {
      document.body.classList.add('intro-pilot-handoff');
      document.body.style.setProperty('--intro-canopy', '0');
    } else {
      reticle.hidden = skipShot;
      setReticle();
      slowTimer = setTimeout(() => {
        if (route === 'survey' && !destinationReady) escape.hidden = false;
      }, 8000);
    }
    startDestination();
    requestTick();
  }

  function resize() {
    const width = root.clientWidth, height = root.clientHeight;
    const resized = width !== panelWidth || height !== panelHeight;
    const rect = center.getBoundingClientRect();
    // The title disappears when a survey is waiting. Preserve the framing
    // used at selection rather than interpreting its hidden box as 0,0.
    if (rect.width > 0 && rect.height > 0) panelRect = rect;
    else if (resized && panelRect && panelWidth && panelHeight) {
      const left = panelRect.left * width / panelWidth;
      const top = panelRect.top * height / panelHeight;
      const w = panelRect.width * width / panelWidth;
      const h = panelRect.height * height / panelHeight;
      panelRect = { x: left, y: top, left, top, right: left + w, bottom: top + h, width: w, height: h };
    }
    panelWidth = width; panelHeight = height;
    root.style.setProperty('--intro-panel-top', `${stack?.getBoundingClientRect().top ?? panelRect?.top ?? 0}px`);
    if (phase === 'published' || phase === 'failed') return;
    if (route === 'pilot' && destinationReady && resized) {
      if (!document.hidden) landing = api.getLanding();
      nativeDrawn = false;
    }
    if (document.hidden) return;
    if (route === 'survey' && phase === 'waiting') {
      if (resized && !skipShot && motion) { paintMotion(); setReticle(); }
    } else if (!route && seekFrozen) {
      paintMotion();
    } else if (route || motion) requestTick();
  }
  function visibility() {
    lastTick = null;
    if (document.hidden) { stopTick(); return; }
    if (!Object.hasOwn(events, 'first-visible')) mark('first-visible');
    if (route === 'pilot' && destinationReady && !nativeDrawn) landing = api.getLanding();
    if (!route && motion && seekFrozen) paintMotion();
    else if (route || motion) requestTick();
  }
  function simplify() {
    if (phase === 'failed' || !media.matches || staticMode) return;
    staticMode = true;
    skipShot = true;
    root.dataset.reduced = 'true';
    hideLabels();
    root.style.setProperty('--intro-day', '0');
    delete root.dataset.sunrise;
    nativeDrawn = terminalShown = false;
    commonMs = COMMON_MS;
    spinMs = COMMON_MS;
    discardMotion();
    root.dataset.scene = 'poster';
    delete root.dataset.composite;
    overlay.width = overlay.height = 0;
    if (!route) { setPhase('still'); stopTick(); }
    else { reticle.hidden = true; requestTick(); }
  }
  function seek(progress) {
    if (!motion || route || staticMode || !Number.isFinite(progress)) return;
    stopTick();
    seekFrozen = true;
    commonMs = Math.max(0, Math.min(1, progress)) * COMMON_MS;
    spinMs = commonMs;
    setPhase(commonMs >= COMMON_MS ? 'idle' : 'common');
    lastTick = null;
    paintMotion();
  }

  function point(event) {
    if (event.pointerType !== 'mouse' || root.clientWidth <= 0 || root.clientHeight <= 0) return;
    pointerTargetX = clamp01(event.clientX / root.clientWidth) * 2 - 1;
    pointerTargetY = clamp01(event.clientY / root.clientHeight) * 2 - 1;
  }
  function resetPointer() { pointerTargetX = pointerTargetY = 0; }
  sound?.addEventListener('click', toggleSound, options);
  syncSound();
  window.addEventListener('pointermove', point, options);
  window.addEventListener('blur', resetPointer, options);
  root.querySelector('.intro-scroll')?.addEventListener('scroll', resize, options);

  pilot.addEventListener('click', event => select('pilot', event), options);
  survey.addEventListener('click', event => select('survey', event), options);
  escape.addEventListener('click', () => returnToPilot(false), options);
  window.addEventListener('resize', resize, options);
  document.addEventListener('visibilitychange', visibility, options);
  media.addEventListener('change', simplify, options);
  api.rendererCanvas.addEventListener('webglcontextlost', () => {
    contextLost = true;
    nativeDrawn = terminalShown = false;
    usePoster();
  }, options);
  api.rendererCanvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    if (route) requestTick();
  }, options);
  window.__dissolveTo = seek;

  resize();
  if (!document.hidden) mark('first-visible');
  if (typeof ResizeObserver === 'function' && stack) {
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stack);
  }
  Promise.resolve(api.ready).then(() => {
    if (phase === 'failed') return;
    ready = true;
    mark('boot-ready');
    pilot.disabled = false;
    window.performance?.mark?.('solar-start-enabled');
    pilot.classList.add('show');
    if (!survey.hidden) { survey.disabled = false; survey.classList.add('show'); }
    announce('준비 완료 · 탐험 방법을 선택하세요');
  }, fatal);
  if (!staticMode) {
    Promise.resolve().then(() => api.createMotion()).then(scene => {
      if (decorationFailed || staticMode || route || phase === 'failed') {
        scene?.dispose();
        return;
      }
      if (!scene) { usePoster(); return; }
      motion = scene;
      lastTick = null;
      requestTick();
    }).catch(() => { if (!route && phase !== 'failed') usePoster(); });
  }

  function state() {
    return { phase, route, ready, destinationReady, commonMs, branchMs, staticMode,
      revisiting, spinMs, skipShot, failedSurvey, decorationFailed, lastMotion, handoff, events: { ...events },
      rafPending: Boolean(raf), drawCount, selections, publications };
  }
  return { finish: (event, surveyRequested = false) => select(surveyRequested ? 'survey' : 'pilot', event),
    state, getState: state };
}
