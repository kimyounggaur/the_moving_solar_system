import './solar-wind-ui.css';

/** One set of scan controls, shared by the header and the compact tools menu. */
export function createSolarWindUI({ onToggle, onPause, onField, onChange } = {}) {
  const ui = document.getElementById('ui');
  const header = document.querySelector('.topbar');
  const nav = header.querySelector('nav');
  const toolbar = document.getElementById('time-toolbar');
  const compactQuery = matchMedia('(max-width: 1100px), (pointer: coarse), (max-height: 500px)');
  const flightToolsQuery = matchMedia('(max-width: 720px), (pointer: coarse), (max-height: 500px)');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'wind-toggle';
  toggle.className = 'wind-button';
  toggle.textContent = '태양풍 스캔';
  toggle.setAttribute('aria-pressed', 'false');
  toggle.setAttribute('aria-controls', 'wind-controls');

  const toolbarRow = document.createElement('div');
  toolbarRow.id = 'wind-toolbar-row';
  const panel = document.createElement('section');
  panel.id = 'wind-controls';
  panel.setAttribute('aria-label', '태양풍 스캔 관측');
  panel.hidden = true;
  panel.innerHTML = `
    <div class="wind-heading"><span>느린 재생 · 관측 시각화</span><span id="wind-paused" hidden>일시정지</span></div>
    <p id="wind-legend">점·화살표는 입자의 흐름</p>
    <div class="wind-actions">
      <button type="button" id="wind-pause" class="wind-button">스캔 일시정지</button>
      <button type="button" id="wind-field" class="wind-button" aria-pressed="true" hidden>자기장 보기</button>
      <button type="button" id="wind-explanation-toggle" class="wind-button" aria-expanded="false" aria-controls="wind-explanation">범례·설명</button>
    </div>
    <div id="wind-explanation" hidden>
      <p class="wind-detail-legend">점·화살표는 입자의 흐름</p>
      <p>태양풍은 태양의 코로나에서 바깥으로 흐르는 전하 입자입니다. 지구 궤도 부근에서는 초속 약 400km가 대표값 중 하나입니다.</p>
      <p id="wind-field-explanation" hidden>태양이 자전하는 동안 태양풍이 자기장을 바깥으로 끌고 가면 파커 나선이 나타납니다. 화면의 거리와 속도는 관측하기 쉽게 조정했습니다.</p>
    </div>`;
  const status = document.createElement('p');
  status.id = 'wind-announcement';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');
  ui.append(panel, status);
  const pause = panel.querySelector('#wind-pause');
  const field = panel.querySelector('#wind-field');
  const legend = panel.querySelector('#wind-legend');
  const detailLegend = panel.querySelector('.wind-detail-legend');
  const paused = panel.querySelector('#wind-paused');
  const explanation = panel.querySelector('#wind-explanation');
  const explanationToggle = panel.querySelector('#wind-explanation-toggle');
  const fieldExplanation = panel.querySelector('#wind-field-explanation');
  let state = { enabled: false, paused: false, overviewActive: false, showField: true, mode: 1 };
  let disposed = false;
  let lastAnnouncement = '';
  let previousSignature = '';
  let observedLayout = '';
  let previousUIState = '';

  function placeToggle() {
    if (disposed) return;
    if (compactQuery.matches) {
      if (toolbarRow.parentElement !== ui) ui.append(toolbarRow);
      if (toggle.parentElement !== toolbarRow) toolbarRow.append(toggle);
    } else {
      if (toggle.parentElement !== nav) nav.append(toggle);
      toolbarRow.remove();
    }
    positionControls();
  }

  function positionToggle() {
    if (!compactQuery.matches || disposed) return;
    const toolbarRect = toolbar.getBoundingClientRect();
    toolbarRow.hidden = !toolbarRect.height;
    if (toolbarRow.hidden) return;
    const buttonWidth = toggle.getBoundingClientRect().width;
    const views = document.getElementById('ship-views');
    const viewsRect = views.getBoundingClientRect();
    let top;
    let left;
    if (document.body.classList.contains('piloting') && flightToolsQuery.matches) {
      // The open flight tools already hide the caption. Float their first control
      // above the footer without changing the camera's legacy layout bounds.
      top = toolbarRect.top - 50;
      left = toolbarRect.left + (toolbarRect.width - buttonWidth) / 2;
    } else if (!views.hidden && viewsRect.width > 0 && viewsRect.left - buttonWidth - 8 >= 16) {
      top = viewsRect.top;
      left = viewsRect.left - buttonWidth - 8;
    } else {
      const selector = document.getElementById('selector');
      const selectorRect = selector.getBoundingClientRect();
      top = header.getBoundingClientRect().bottom + 8;
      if (innerWidth <= 720 && !selector.classList.contains('hidden')) top = Math.max(top, selectorRect.bottom + 8);
      if (!views.hidden && viewsRect.height > 0) top = Math.max(top, viewsRect.bottom + 8);
      left = innerWidth - buttonWidth - 16;
    }
    toolbarRow.style.top = `${Math.max(8, top)}px`;
    toolbarRow.style.left = `${Math.max(16, left)}px`;
  }

  function positionControls() {
    positionToggle();
    if (disposed || !state.enabled) return;
    const compact = compactQuery.matches;
    const headerRect = header.getBoundingClientRect();
    const selector = document.getElementById('selector');
    const views = document.getElementById('ship-views');
    const selectorRect = selector.getBoundingClientRect();
    const viewsRect = views.getBoundingClientRect();
    const selectorVisible = !selector.classList.contains('hidden') && selectorRect.height > 0;
    let top = headerRect.bottom + 10;
    let left = 32;
    let right = innerWidth - 32;
    if (compact) {
      left = 16;
      right = innerWidth - 16;
      if (innerWidth <= 720 && selectorVisible) top = Math.max(top, selectorRect.bottom + 8);
      if (!views.hidden && viewsRect.height > 0) top = Math.max(top, viewsRect.bottom + 8);
    } else {
      if (selectorVisible) left = Math.max(left, selectorRect.right + 18);
      if (!views.hidden && viewsRect.height > 0) right = Math.min(right, viewsRect.left - 18);
    }
    const width = Math.min(520, Math.max(240, right - left));
    const layout = `${top},${left},${width}`;
    if (layout === observedLayout) return;
    observedLayout = layout;
    panel.style.top = `${top}px`;
    panel.style.left = `${left}px`;
    panel.style.width = `${width}px`;
  }

  function announce(message) {
    if (message === lastAnnouncement) return;
    status.textContent = message;
    lastAnnouncement = message;
  }

  function sync(snapshot) {
    if (disposed) return;
    state = { ...state, ...snapshot };
    const enabled = Boolean(state.enabled);
    const wide = Boolean(state.overviewActive);
    const uiState = `${enabled},${state.paused},${wide},${state.showField},${state.mode},${state.error || ''}`;
    if (uiState === previousUIState) return;
    previousUIState = uiState;
    const message = wide
      ? state.showField ? '점·화살표는 입자의 흐름 · 곡선은 자기장 모형' : '점·화살표는 입자의 흐름'
      : state.mode === 4 ? '전체 보기를 눌러 태양풍을 관찰하세요' : '점·화살표는 입자의 흐름';
    toggle.setAttribute('aria-pressed', String(enabled));
    panel.hidden = !enabled;
    paused.hidden = !state.paused;
    pause.textContent = state.paused ? '스캔 재생' : '스캔 일시정지';
    field.hidden = !wide;
    field.setAttribute('aria-pressed', String(Boolean(state.showField)));
    legend.textContent = message;
    detailLegend.textContent = wide ? message : '점·화살표는 입자의 흐름';
    fieldExplanation.hidden = !wide;
    document.body.classList.toggle('wind-scan-on', enabled);
    document.body.classList.toggle('wind-overview', wide);
    panel.classList.toggle('wind-wide-view', wide);
    const signature = `${enabled},${state.paused},${wide},${state.showField},${state.error || ''}`;
    if (signature !== previousSignature) {
      if (state.error) announce(String(state.error));
      else if (previousSignature) announce(enabled
        ? `태양풍 스캔 켜짐. ${state.paused ? '일시정지.' : '재생 중.'} ${message}`
        : '태양풍 스캔 꺼짐');
      previousSignature = signature;
    }
    if (!enabled) {
      if (panel.contains(document.activeElement)) {
        const toolsToggle = document.getElementById('flight-tools-toggle');
        const focusTarget = toggle.getClientRects().length ? toggle : toolsToggle;
        focusTarget?.focus({ preventScroll: true });
      }
      explanation.hidden = true;
      explanationToggle.setAttribute('aria-expanded', 'false');
    } else if (field.hidden && document.activeElement === field) {
      pause.focus({ preventScroll: true });
    }
    positionControls();
  }

  const toggleHandler = () => onToggle?.(!state.enabled);
  const pauseHandler = () => onPause?.(!state.paused);
  const fieldHandler = () => onField?.(!state.showField);
  const explanationHandler = () => {
    explanation.hidden = !explanation.hidden;
    explanationToggle.setAttribute('aria-expanded', String(!explanation.hidden));
    onChange?.();
  };
  toggle.addEventListener('click', toggleHandler);
  pause.addEventListener('click', pauseHandler);
  field.addEventListener('click', fieldHandler);
  explanationToggle.addEventListener('click', explanationHandler);
  compactQuery.addEventListener('change', placeToggle);
  window.addEventListener('resize', placeToggle);
  const observer = new ResizeObserver(positionControls);
  observer.observe(toolbar);
  observer.observe(header);
  observer.observe(document.getElementById('selector'));
  observer.observe(document.getElementById('ship-views'));
  const bodyObserver = new MutationObserver(positionControls);
  bodyObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  placeToggle();
  sync(state);

  return {
    sync,
    relayout: placeToggle,
    dispose() {
      disposed = true;
      compactQuery.removeEventListener('change', placeToggle);
      window.removeEventListener('resize', placeToggle);
      observer.disconnect();
      bodyObserver.disconnect();
      toggle.removeEventListener('click', toggleHandler);
      pause.removeEventListener('click', pauseHandler);
      field.removeEventListener('click', fieldHandler);
      explanationToggle.removeEventListener('click', explanationHandler);
      toggle.remove();
      toolbarRow.remove();
      panel.remove();
      status.remove();
      document.body.classList.remove('wind-scan-on');
      document.body.classList.remove('wind-overview');
    },
  };
}
