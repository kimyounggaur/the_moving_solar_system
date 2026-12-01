import './solar-wind-ui.css';

/** One set of scan controls, shared by the header and the compact tools menu. */
export function createSolarWindUI({ onToggle, onPause, onField, onMagnetosphere, onLocalPause, onChange } = {}) {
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
    <div class="wind-heading"><span id="wind-title">느린 재생 · 관측 시각화</span><span id="wind-paused" hidden>일시정지</span></div>
    <p id="wind-legend">가는 빛줄기와 화살촉은 태양에서 바깥으로 흐르는 방향을 나타냅니다.</p>
    <div class="wind-actions">
      <button type="button" id="wind-pause" class="wind-button">스캔 일시정지</button>
      <button type="button" id="wind-field" class="wind-button" aria-pressed="true" hidden>자기장 보기</button>
      <button type="button" id="wind-magnetosphere" class="wind-button" aria-pressed="false" hidden>지구 자기권 보기</button>
      <button type="button" id="wind-explanation-toggle" class="wind-button" aria-expanded="false" aria-controls="wind-explanation">범례·설명</button>
    </div>
    <div id="wind-explanation" hidden>
      <p class="wind-detail-legend">가는 빛줄기와 화살촉은 태양에서 바깥으로 흐르는 방향을 나타냅니다.</p>
      <p id="wind-flow-explanation">태양풍은 태양의 코로나에서 바깥으로 흐르는 전하 입자입니다. 지구 궤도 부근에서는 초속 약 400km가 대표값 중 하나입니다.</p>
      <p>금빛과 청백색은 흐름을 구분하기 위한 표시 색입니다. 화면의 거리와 속도는 관측용으로 조정했습니다.</p>
      <p id="wind-magnetosphere-explanation" hidden>태양풍이 태양 쪽 자기권을 누릅니다. 반대쪽으로는 자기 꼬리가 길게 이어집니다. 화면은 경계와 평균 흐름을 단순화한 모형입니다.</p>
      <p id="wind-field-explanation" hidden>태양이 자전하는 동안 태양풍이 자기장을 바깥으로 끌고 가면 파커 나선이 나타납니다. 화면의 거리와 속도는 관측하기 쉽게 조정했습니다.</p>
    </div>`;
  const status = document.createElement('p');
  status.id = 'wind-announcement';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');
  const sunLabel = document.createElement('span');
  sunLabel.id = 'magnetosphere-sun-label';
  sunLabel.className = 'magnetosphere-direction-label';
  sunLabel.textContent = '태양 방향';
  sunLabel.hidden = true;
  const tailLabel = document.createElement('span');
  tailLabel.id = 'magnetosphere-tail-label';
  tailLabel.className = 'magnetosphere-direction-label';
  tailLabel.textContent = '자기 꼬리';
  tailLabel.hidden = true;
  const earthLabel = document.createElement('span');
  earthLabel.id = 'magnetosphere-earth-label';
  earthLabel.className = 'magnetosphere-direction-label';
  earthLabel.textContent = '지구';
  earthLabel.hidden = true;
  ui.append(panel, status, sunLabel, tailLabel, earthLabel);
  const pause = panel.querySelector('#wind-pause');
  const field = panel.querySelector('#wind-field');
  const magnetosphere = panel.querySelector('#wind-magnetosphere');
  const title = panel.querySelector('#wind-title');
  const legend = panel.querySelector('#wind-legend');
  const detailLegend = panel.querySelector('.wind-detail-legend');
  const paused = panel.querySelector('#wind-paused');
  const explanation = panel.querySelector('#wind-explanation');
  const explanationToggle = panel.querySelector('#wind-explanation-toggle');
  const fieldExplanation = panel.querySelector('#wind-field-explanation');
  const flowExplanation = panel.querySelector('#wind-flow-explanation');
  const magnetosphereExplanation = panel.querySelector('#wind-magnetosphere-explanation');
  let state = { enabled: false, paused: false, overviewActive: false, showField: true, mode: 1,
    magnetosphereActive: false, localPaused: false, earthSelected: false };
  let disposed = false;
  let lastAnnouncement = '';
  let previousSignature = '';
  let observedLayout = '';
  let previousUIState = '';
  let previousLabelLayout = '';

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
    if (disposed || (!state.enabled && !state.magnetosphereActive)) return;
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

  function setMagnetosphereLabels({ sun, tail, earth, rect } = {}) {
    if (disposed) return;
    const bounds = rect ?? { left: 16, top: 16, right: innerWidth - 16, bottom: innerHeight - 16 };
    const sunX = Number.isFinite(sun?.x) ? Math.round(sun.x) : null;
    const sunY = Number.isFinite(sun?.y) ? Math.round(sun.y) : null;
    const tailX = Number.isFinite(tail?.x) ? Math.round(tail.x) : null;
    const tailY = Number.isFinite(tail?.y) ? Math.round(tail.y) : null;
    const earthX = Number.isFinite(earth?.x) ? Math.round(earth.x) : null;
    const earthY = Number.isFinite(earth?.y) ? Math.round(earth.y) : null;
    const layout = `${state.magnetosphereActive},${sunX},${sunY},${tailX},${tailY},${earthX},${earthY},${Math.round(bounds.left)},${Math.round(bounds.top)},${Math.round(bounds.right)},${Math.round(bounds.bottom)},${innerWidth},${innerHeight}`;
    if (layout === previousLabelLayout) return;
    previousLabelLayout = layout;
    const place = (label, point) => {
      const visible = state.magnetosphereActive && point && Number.isFinite(point.x) && Number.isFinite(point.y);
      label.hidden = !visible;
      if (!visible) return;
      const width = label.offsetWidth;
      const height = label.offsetHeight;
      if (bounds.right - bounds.left < width || bounds.bottom - bounds.top < height) {
        label.hidden = true;
        return;
      }
      const x = Math.max(bounds.left, Math.min(bounds.right - width, point.x - width / 2));
      const y = Math.max(bounds.top, Math.min(bounds.bottom - height, point.y - height / 2));
      label.style.left = `${x}px`;
      label.style.top = `${y}px`;
    };
    place(sunLabel, sun);
    place(tailLabel, tail);
    place(earthLabel, earth);
    if (!sunLabel.hidden && !tailLabel.hidden) {
      const a = sunLabel.getBoundingClientRect();
      const b = tailLabel.getBoundingClientRect();
      if (a.right + 8 > b.left && b.right + 8 > a.left && a.bottom + 4 > b.top && b.bottom + 4 > a.top) {
        tailLabel.hidden = true;
      }
    }
    if (!sunLabel.hidden && !earthLabel.hidden) {
      const a = sunLabel.getBoundingClientRect();
      const b = earthLabel.getBoundingClientRect();
      if (a.right + 8 > b.left && b.right + 8 > a.left && a.bottom + 4 > b.top && b.bottom + 4 > a.top) {
        earthLabel.hidden = true;
      }
    }
  }

  function sync(snapshot) {
    if (disposed) return;
    state = { ...state, ...snapshot };
    const enabled = Boolean(state.enabled);
    const local = Boolean(state.magnetosphereActive);
    const active = enabled || local;
    const isPaused = local ? Boolean(state.localPaused) : Boolean(state.paused);
    const wide = Boolean(state.overviewActive) && !local;
    const error = local ? state.magnetosphereError : state.error;
    const uiState = `${enabled},${isPaused},${wide},${state.showField},${state.mode},${local},${state.earthSelected},${error || ''}`;
    if (uiState === previousUIState) return;
    previousUIState = uiState;
    const flowMessage = '가는 빛줄기와 화살촉은 태양에서 바깥으로 흐르는 방향을 나타냅니다.';
    const localMessage = '금빛·청백색은 지구 양옆을 지나는 태양풍, 푸른 선은 자기권 경계 모형입니다.';
    const wideMessage = state.showField
      ? '점·화살촉은 태양풍의 흐름, 보라색 곡선은 파커 나선 모형입니다.'
      : '점·화살촉은 태양에서 바깥으로 흐르는 방향을 나타냅니다.';
    let message = flowMessage;
    if (local) message = localMessage;
    else if (wide) message = wideMessage;
    else if (state.mode === 4) message = '전체 보기를 눌러 태양풍을 관찰하세요.';
    toggle.setAttribute('aria-pressed', String(enabled));
    panel.hidden = !active;
    panel.setAttribute('aria-label', local ? '지구 자기권 관측' : '태양풍 스캔 관측');
    title.textContent = local ? '지구 자기권 관측' : '느린 재생 · 관측 시각화';
    paused.hidden = !isPaused;
    if (local) pause.textContent = isPaused ? '흐름 재생' : '흐름 일시정지';
    else pause.textContent = isPaused ? '스캔 재생' : '스캔 일시정지';
    pause.setAttribute('aria-pressed', String(isPaused));
    field.hidden = !wide;
    field.setAttribute('aria-pressed', String(Boolean(state.showField)));
    magnetosphere.hidden = !local && !state.earthSelected;
    magnetosphere.textContent = local ? '관측 종료' : '지구 자기권 보기';
    magnetosphere.setAttribute('aria-pressed', String(local));
    legend.textContent = message;
    detailLegend.textContent = local || wide ? message : flowMessage;
    fieldExplanation.hidden = !wide;
    flowExplanation.hidden = local;
    magnetosphereExplanation.hidden = !local;
    document.body.classList.toggle('wind-scan-on', enabled);
    document.body.classList.toggle('wind-overview', wide);
    document.body.classList.toggle('wind-magnetosphere', local);
    panel.classList.toggle('wind-wide-view', wide);
    if (!local) setMagnetosphereLabels();
    const signature = `${enabled},${isPaused},${wide},${state.showField},${local},${error || ''}`;
    if (signature !== previousSignature) {
      if (error) announce(String(error));
      else if (previousSignature) {
        const playState = isPaused ? '일시정지.' : '재생 중.';
        if (local) announce(`지구 자기권 관측. ${playState} ${localMessage}`);
        else if (enabled) announce(`태양풍 스캔 켜짐. ${playState} ${message}`);
        else announce('태양풍 스캔 꺼짐');
      }
      previousSignature = signature;
    }
    if (!active) {
      if (panel.contains(document.activeElement)) {
        const toolsToggle = document.getElementById('flight-tools-toggle');
        const focusTarget = toggle.getClientRects().length ? toggle : toolsToggle;
        focusTarget?.focus({ preventScroll: true });
      }
      explanation.hidden = true;
      explanationToggle.setAttribute('aria-expanded', 'false');
    } else if ((field.hidden && document.activeElement === field) ||
        (magnetosphere.hidden && document.activeElement === magnetosphere)) {
      pause.focus({ preventScroll: true });
    }
    positionControls();
  }

  const toggleHandler = () => onToggle?.(!state.enabled);
  const pauseHandler = () => {
    if (state.magnetosphereActive) onLocalPause?.(!state.localPaused);
    else onPause?.(!state.paused);
  };
  const fieldHandler = () => onField?.(!state.showField);
  const magnetosphereHandler = () => onMagnetosphere?.(!state.magnetosphereActive);
  const explanationHandler = () => {
    explanation.hidden = !explanation.hidden;
    explanationToggle.setAttribute('aria-expanded', String(!explanation.hidden));
    onChange?.();
  };
  toggle.addEventListener('click', toggleHandler);
  pause.addEventListener('click', pauseHandler);
  field.addEventListener('click', fieldHandler);
  magnetosphere.addEventListener('click', magnetosphereHandler);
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
    setMagnetosphereLabels,
    dispose() {
      disposed = true;
      compactQuery.removeEventListener('change', placeToggle);
      window.removeEventListener('resize', placeToggle);
      observer.disconnect();
      bodyObserver.disconnect();
      toggle.removeEventListener('click', toggleHandler);
      pause.removeEventListener('click', pauseHandler);
      field.removeEventListener('click', fieldHandler);
      magnetosphere.removeEventListener('click', magnetosphereHandler);
      explanationToggle.removeEventListener('click', explanationHandler);
      toggle.remove();
      toolbarRow.remove();
      panel.remove();
      status.remove();
      sunLabel.remove();
      tailLabel.remove();
      earthLabel.remove();
      document.body.classList.remove('wind-scan-on');
      document.body.classList.remove('wind-overview');
      document.body.classList.remove('wind-magnetosphere');
    },
  };
}
