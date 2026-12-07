// The opener owns the renderer until both the chosen shot and its destination are ready.
const COMMON_MS = 3600;
const BRANCH_MS = 750;
const HANDOFF_MS = 600;
const TERMINAL_MS = 725;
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
  let phase = staticMode ? 'still' : 'common';
  let commonMs = staticMode || revisiting ? COMMON_MS : 0;
  let spinMs = 0;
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

  document.body.classList.add('intro-running');
  experience.inert = ui.inert = host.inert = true;
  pilot.disabled = true;
  survey.disabled = true;
  root.dataset.phase = phase;

  function mark(event) {
    events[event] = performance.now();
  }
  function announce(message) {
    if (status.textContent !== message) status.textContent = message;
  }
  function setPhase(next) {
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
  function discardMotion() {
    if (motion) motion.dispose();
    motion = null;
  }
  function usePoster() {
    discardMotion();
    decorationFailed = true;
    lastMotion = null;
    root.dataset.scene = 'poster';
    if (!route) {
      commonMs = COMMON_MS;
      setPhase('still');
    }
  }

  function paintMotion(at = branchMs) {
    if (!motion) return false;
    try {
      lastMotion = motion.render({ commonMs, spinMs, route, branchMs: at, landing, panelRect });
      if (!lastMotion) { usePoster(); return false; }
      drawCount++;
      root.dataset.scene = 'live';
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
    const canopy = Math.max(0, Math.min(1, (branchMs - 150) / 450));
    document.body.style.setProperty('--intro-canopy', String(canopy));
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
      fromPoster = !staticMode && !revisiting && !copyDecoration();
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
      if (!seekFrozen) spinMs += delta;
      commonMs = Math.min(COMMON_MS, commonMs + delta);
      paintMotion();
      if (commonMs >= COMMON_MS) setPhase('still');
      if (!seekFrozen && motion) requestTick();
      return;
    }

    // A returning visitor still sees the rotating Moon while choosing a route.
    // Skip only the transition after that explicit choice.
    const skipShot = staticMode || revisiting;
    branchMs = skipShot ? BRANCH_MS : Math.min(BRANCH_MS, branchMs + delta);
    if (route === 'pilot') {
      try { paintPilot(); }
      catch (error) { console.warn('조종석을 그리지 못했습니다.', error); fatal(); return; }
    } else if (phase === 'branch' && !skipShot) { paintMotion(); setReticle(); }
    if (route === 'pilot' && nativeDrawn && branchMs >= TERMINAL_MS && !terminalShown) {
      handoff = landing;
      terminalShown = true;
      document.dispatchEvent(new Event('solar:intro-terminal-frame'));
      // The final 25ms holds the frozen cockpit inside the 750ms shot.
      // If a frame was missed, still give the zero-opacity composite one paint.
      if (!skipShot) { requestTick(); return; }
    }
    if (branchMs < BRANCH_MS) { requestTick(); return; }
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
    setPhase('failed');
    root.dataset.scene = 'poster';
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
    branchMs = BRANCH_MS;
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
    if (event?.isTrusted) api.onGesture?.();
    pilot.disabled = survey.disabled = true;
    root.dataset.route = route;
    setPhase('branch');
    lastTick = performance.now();
    if (route === 'pilot') {
      document.body.classList.add('intro-pilot-handoff');
      document.body.style.setProperty('--intro-canopy', '0');
    } else {
      reticle.hidden = staticMode || revisiting;
      setReticle();
      slowTimer = setTimeout(() => {
        if (route === 'survey' && !destinationReady) escape.hidden = false;
      }, 8000);
    }
    startDestination();
    requestTick();
  }

  function resize() {
    panelRect = center.getBoundingClientRect();
    if (document.hidden || phase === 'published' || phase === 'failed') return;
    if (route === 'pilot' && destinationReady) {
      landing = api.getLanding();
      nativeDrawn = false;
    }
    if (route === 'survey' && phase === 'waiting' && !staticMode) {
      paintMotion();
      setReticle();
    } else requestTick();
  }
  function visibility() {
    lastTick = null;
    if (document.hidden) stopTick();
    else requestTick();
  }
  function simplify() {
    if (phase === 'failed' || !media.matches || staticMode) return;
    staticMode = true;
    nativeDrawn = terminalShown = false;
    commonMs = COMMON_MS;
    discardMotion();
    root.dataset.scene = 'poster';
    if (!route) setPhase('still');
    else reticle.hidden = true;
    requestTick();
  }
  function seek(progress) {
    if (!motion || route || staticMode || !Number.isFinite(progress)) return;
    stopTick();
    seekFrozen = true;
    commonMs = Math.max(0, Math.min(1, progress)) * COMMON_MS;
    spinMs = commonMs;
    setPhase('still');
    lastTick = null;
    paintMotion();
  }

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
    requestTick();
  }, options);
  window.__dissolveTo = seek;

  resize();
  Promise.resolve(api.ready).then(() => {
    if (phase === 'failed') return;
    ready = true;
    mark('boot-ready');
    pilot.disabled = false;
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
      revisiting, spinMs, failedSurvey, decorationFailed, lastMotion, handoff, events: { ...events },
      rafPending: Boolean(raf), drawCount, selections, publications };
  }
  return { finish: (event, surveyRequested = false) => select(surveyRequested ? 'survey' : 'pilot', event),
    state, getState: state };
}
