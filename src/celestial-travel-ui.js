// The intent belongs to this page load. It is deliberately separate from both
// the current camera focus and the ship's persistent navigation target.
export function choiceHelp(intent, anchored) {
  if (intent === 'navigate') return '목표를 정한 뒤 직접 조종하세요.';
  return anchored ? '카메라로 가까이 봅니다. 우주선은 계속 따라갑니다.'
    : '카메라로 가까이 봅니다. 우주선은 현재 위치를 유지합니다.';
}

export function travelText({ name, targetName, phase, free }) {
  const tracking = phase === 'tracking';
  return {
    status: free ? '자유 관측' : tracking ? `관측 중 · ${name}` : `${name} 가까이 보는 중`,
    goal: !targetName ? '비행 목표 없음' : !free && targetName === name ? '' : `비행 목표 · ${targetName}`,
  };
}

export function travelActions(state, nucleusEnabled = false) {
  const tracking = state.phase === 'tracking' || Boolean(state.free);
  return {
    skip: !tracking,
    previous: Boolean(state.previous && tracking),
    nucleus: Boolean(nucleusEnabled && state.nucleusAction && tracking && !state.free),
  };
}

export function setFlightGoalBadge(element, active) {
  const badge = element.querySelector('.body-flight-goal');
  if (!active) {
    badge?.remove();
  } else if (!badge) {
    const label = document.createElement('span');
    label.className = 'body-flight-goal';
    label.textContent = '비행 목표';
    element.append(label);
  }
}

function visible(element) {
  return element?.getClientRects().length && getComputedStyle(element).visibility === 'visible';
}

export function createCelestialTravelUI({ enabled, onSkip, onReturn, onPrevious, onNucleus, onLayout }) {
  const byId = id => document.getElementById(id);
  const selector = byId('selector');
  const choices = byId('body-choice-intent');
  const help = byId('body-choice-help');
  const bar = byId('body-travel-bar');
  const status = byId('body-travel-status');
  const goal = byId('body-travel-goal');
  const note = byId('body-travel-note');
  const skip = byId('body-travel-skip');
  const nucleus = byId('body-travel-nucleus');
  const marker = byId('body-comet-nucleus-marker');
  const previous = byId('body-travel-previous');
  const back = byId('body-travel-return');
  const caption = document.querySelector('#ui .caption');
  let following = false;

  function intent() {
    return enabled && choices.querySelector('[value="navigate"]').checked ? 'navigate' : 'observe';
  }
  function updateHelp() {
    const text = choiceHelp(intent(), following);
    if (help.textContent !== text) help.textContent = text;
  }
  function sync({ targetId, anchored } = {}) {
    if (!enabled) return;
    following = Boolean(anchored);
    updateHelp();
    selector.dataset.flightTarget = targetId || '';
    for (const item of selector.querySelectorAll('#planet-list button[data-id], #body-matches [data-body]')) {
      setFlightGoalBadge(item, (item.dataset.id || item.dataset.body) === targetId);
    }
  }

  function focusTrigger() {
    const button = byId('navBodies');
    (visible(button) ? button : byId('viewport')).focus({ preventScroll: true });
  }
  function focusSelection() {
    const expand = selector.querySelector('.native-sheet-sizes button[aria-expanded="false"]');
    const current = selector.querySelector('#planet-list button[data-id][aria-pressed="true"]');
    const button = visible(expand) ? expand : visible(current) ? current : byId('native-selector-close');
    button.focus({ preventScroll: true });
    if (button === current) current.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }

  function show(state) {
    if (!enabled) return;
    const { status: message, goal: flightGoal } = travelText(state);
    const tracking = state.phase === 'tracking' || state.free;
    const actions = travelActions(state, Boolean(onNucleus));
    const skipFocused = document.activeElement === skip;
    const nucleusFocused = document.activeElement === nucleus;
    bar.dataset.phase = state.free ? 'free' : tracking ? 'tracking' : 'travel';
    bar.hidden = false;
    // Only #body-name announces a committed arrival. Buttons and goal changes
    // stay outside the live region and can be explored independently.
    caption.setAttribute('aria-live', 'off');
    status.setAttribute('aria-live', tracking && !state.free ? 'off' : 'polite');
    if (status.textContent !== message) status.textContent = message;
    if (goal.textContent !== flightGoal) goal.textContent = flightGoal;
    goal.hidden = !flightGoal;
    const detail = tracking && !state.free ? state.note || '' : '';
    if (note.textContent !== detail) note.textContent = detail;
    note.hidden = !detail;
    previous.hidden = !actions.previous;
    skip.hidden = !actions.skip;
    nucleus.hidden = !actions.nucleus;
    if (nucleus.hidden) marker.hidden = true;
    if ((skipFocused && tracking) || (nucleusFocused && nucleus.hidden)) back.focus({ preventScroll: true });
  }

  function hide() {
    if (!enabled || bar.hidden) return;
    const restore = bar.contains(document.activeElement);
    bar.hidden = true;
    marker.hidden = true;
    status.textContent = '';
    caption.setAttribute('aria-live', document.body.classList.contains('piloting') ? 'off' : 'polite');
    if (restore) focusTrigger();
  }

  function fitSheet() {
    const viewport = window.visualViewport;
    const height = viewport?.height ?? innerHeight;
    const bottom = Math.max(0, innerHeight - height - (viewport?.offsetTop ?? 0));
    selector.style.setProperty('--body-available-height', height + 'px');
    selector.style.setProperty('--body-viewport-bottom', bottom + 'px');
    const keyboard = height < innerHeight * .8 && viewport?.scale === 1;
    selector.classList.toggle('body-keyboard-open', keyboard);
    selector.classList.toggle('body-keyboard-tight', keyboard && height < 220);
    onLayout?.();
  }

  if (enabled) {
    choices.querySelector('[value="observe"]').checked = true;
    choices.hidden = help.hidden = false;
    choices.addEventListener('change', updateHelp);
    skip.addEventListener('click', onSkip);
    if (onNucleus) nucleus.addEventListener('click', onNucleus);
    back.addEventListener('click', onReturn);
    previous.addEventListener('click', onPrevious);
    window.visualViewport?.addEventListener('resize', fitSheet);
    window.visualViewport?.addEventListener('scroll', fitSheet);
    window.addEventListener('resize', fitSheet);
    // Initial layout runs after the game has finished installing its controls.
    if (onLayout) new ResizeObserver(() => onLayout()).observe(bar);
    queueMicrotask(fitSheet);
  }
  return { intent, sync, show, hide, focusTrigger, focusSelection };
}
