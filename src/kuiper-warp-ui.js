import { Vector3 } from 'three';
import { auToU, uToAU, NEPTUNE } from './kuiper-data.js';
import { mapProjection } from './kuiper-flight-ui.js';
import './kuiper-warp-ui.css';

const ACTIVE_PHASES = new Set(['preparing', 'transit', 'commit']);
const KEY_CODES = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'ShiftRight', 'Enter', 'NumpadEnter']);

const isFlightKey = code => KEY_CODES.has(code) || /^Digit[0-9]$|^Key[A-Z]$/.test(code);
const write = (element, value) => { if (element.textContent !== value) element.textContent = value; };
const vector = value => {
  const point = value?.position ?? value?.center ?? value;
  if (!point) return null;
  const components = [point.x ?? point[0], point.y ?? point[1], point.z ?? point[2]];
  return components.every(Number.isFinite) ? new Vector3(...components) : null;
};

// The preview uses the exact world coordinates and the same projection as the
// flight map. Labels can move to remain readable, but markers never do.
function drawPreview(map, data, side) {
  const ship = vector(data.position);
  const sun = vector(data.sun);
  const entry = vector(data.entry);
  const target = vector(data.target);
  const neptune = vector(data.neptune);
  if (!ship || !sun) return;
  const points = [ship, entry, target, neptune].filter(Boolean);
  const extent = Math.max(auToU(53), ...points.map(p => p.distanceTo(sun) * 1.15));
  const scale = 111 / extent;
  const [sx, sy] = mapProjection(sun, side);
  const point = p => {
    const [x, y] = mapProjection(p, side);
    return [200 + (x - sx) * scale, 130 + (y - sy) * scale];
  };
  const el = id => map.querySelector('#kuiper-warp-' + id);
  const ring = el('neptune-ring');
  ring.setAttribute('rx', NEPTUNE * scale);
  ring.setAttribute('ry', side ? 1 : NEPTUNE * scale);
  for (const [name, radius] of [['inner', auToU(30)], ['outer', auToU(50)]]) {
    const circle = el(name + '-ring');
    circle.setAttribute('rx', radius * scale);
    circle.setAttribute('ry', side ? 1 : radius * scale);
  }
  const labelBoxes = [];
  function mark(id, p) {
    const node = el(id + '-mark');
    const label = el(id + '-label');
    node.style.display = label.style.display = p ? '' : 'none';
    if (!p) return;
    const [x, y] = point(p);
    node.setAttribute('transform', 'translate(' + x + ' ' + y + ')');
    const length = label.textContent.length * 9;
    const positions = [[9, -11], [9, 18], [-length - 9, -11], [-length - 9, 18], [9, -27], [-length - 9, 34]];
    for (const [dx, dy] of positions) {
      const px = Math.max(5, Math.min(395 - length, x + dx));
      const py = Math.max(14, Math.min(255, y + dy));
      const box = [px, py - 13, px + length, py + 2];
      if (labelBoxes.some(([l, t, r, b]) => r + 2 >= box[0] && l - 2 <= box[2] && b + 2 >= box[1] && t - 2 <= box[3])) continue;
      labelBoxes.push(box);
      label.setAttribute('x', px);
      label.setAttribute('y', py);
      return;
    }
    label.style.display = 'none';
  }
  mark('sun', sun);
  mark('neptune', neptune);
  mark('entry', entry);
  mark('target', target);
  mark('ship', ship);
  const route = el('route');
  route.setAttribute('points', [ship, entry, target].filter(Boolean).map(p => point(p).join(',')).join(' '));
  route.style.display = entry ? '' : 'none';
  const radius = ship.distanceTo(sun);
  write(document.getElementById('kuiper-warp-source-description'), radius >= auToU(29.9) ? '태양 거리 약 ' + uToAU(radius).toFixed(2) + ' AU' : '현재 위치' + (data.sourceName ? ' · ' + data.sourceName : ''));
}

export function createKuiperWarpUI({ onOpen, onClose, onStart, onSkip, onCancel, onReplay, onSelect, onMap, onResume, onFocusFlight = () => {} }) {
  const ui = document.getElementById('ui');
  const rail = document.getElementById('native-rail');
  const opener = document.createElement('button');
  opener.id = 'kuiper-warp-open';
  opener.type = 'button';
  opener.textContent = '항법';
  opener.hidden = true;
  opener.setAttribute('aria-haspopup', 'dialog');
  opener.setAttribute('aria-expanded', 'false');
  opener.setAttribute('aria-controls', 'kuiper-warp-dialog');
  rail.querySelector('#ship-views')?.after(opener);
  if (!opener.parentNode) rail.prepend(opener);

  const arrival = document.createElement('section');
  arrival.id = 'kuiper-warp-arrival';
  arrival.hidden = true;
  arrival.setAttribute('aria-label', '카이퍼 벨트 입구 도착');
  arrival.innerHTML = `
    <div class="kuiper-warp-arrival-head"><strong>카이퍼 벨트 입구 도착</strong><button type="button" id="kuiper-warp-dismiss" aria-label="도착 안내 닫기">×</button></div>
    <p>태양 거리 약 35 AU <span class="kuiper-warp-light-time">태양에서 여기까지 빛으로도 약 4시간 51분</span></p>
    <p>실제로는 태양이 지구에서 볼 때의 35분의 1 크기, 1,225분의 1 밝기로 보여요.</p>
    <p class="kuiper-warp-direction">△ 아로코스 방향 · 수동 조종</p>
    <div class="kuiper-warp-arrival-actions">
      <button type="button" id="kuiper-warp-replay" hidden>태양계 돌아보기</button>
      <button type="button" id="kuiper-warp-target">아로코스 목표 지정</button>
      <button type="button" id="kuiper-warp-map">분포 지도 보기</button>
      <button type="button" id="kuiper-warp-resume" hidden>조종 재개</button>
    </div>`;
  ui.appendChild(arrival);
  const announcement = document.createElement('p');
  announcement.id = 'kuiper-warp-announcement';
  announcement.setAttribute('role', 'status');
  announcement.setAttribute('aria-live', 'polite');
  announcement.setAttribute('aria-atomic', 'true');
  ui.appendChild(announcement);

  const modal = document.createElement('dialog');
  modal.id = 'kuiper-warp-dialog';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'kuiper-warp-title');
  modal.innerHTML = `
    <div class="kuiper-warp-card">
      <header><h2 id="kuiper-warp-title">항법</h2><button type="button" id="kuiper-warp-close">닫기</button></header>
      <button type="button" id="kuiper-warp-destination">
        <span class="kuiper-warp-destination-icon" aria-hidden="true">◇</span>
        <span><strong>카이퍼 벨트 입구</strong><small>태양 거리 약 35 AU · 수업용 경유점</small></span>
        <span aria-hidden="true">›</span>
      </button>
      <div id="kuiper-warp-preview" hidden>
        <div class="kuiper-warp-map-wrap">
          <div class="kuiper-warp-map-heading"><strong>항로 미리보기</strong><div role="group" aria-label="지도 방향">
            <button type="button" id="kuiper-warp-above" aria-pressed="true">위에서</button>
            <button type="button" id="kuiper-warp-side" aria-pressed="false">옆에서</button>
          </div></div>
          <svg id="kuiper-warp-preview-map" viewBox="0 0 400 260" role="img" aria-label="태양, 해왕성 궤도, 내 우주선, 워프 지점, 아로코스 방향 지도">
            <rect width="400" height="260" rx="8" fill="#0b1520"/>
            <g fill="none" stroke-width="1.1" stroke-dasharray="3 4">
              <ellipse id="kuiper-warp-inner-ring" cx="200" cy="130" stroke="#617b8d"/>
              <ellipse id="kuiper-warp-outer-ring" cx="200" cy="130" stroke="#617b8d"/>
            </g>
            <ellipse id="kuiper-warp-neptune-ring" cx="200" cy="130" fill="none" stroke="#83cce5" stroke-width="1.2"/>
            <polyline id="kuiper-warp-route" fill="none" stroke="#ebc994" stroke-width="1.4" stroke-dasharray="5 4"/>
            <g id="kuiper-warp-sun-mark"><circle r="4" fill="#ffd783"/></g>
            <g id="kuiper-warp-neptune-mark"><circle r="3.5" fill="#83cce5"/></g>
            <g id="kuiper-warp-entry-mark"><path d="M0 -8 8 0 0 8 -8 0 Z" fill="none" stroke="#ffe0a8" stroke-width="1.8"/></g>
            <g id="kuiper-warp-target-mark"><path d="M0 -5 5 5 -5 5 Z" fill="#ffb8aa"/></g>
            <g id="kuiper-warp-ship-mark"><circle r="3.5" fill="#f9feff" stroke="#0b1520" stroke-width="1"/></g>
            <g font-size="12" font-family="system-ui,sans-serif" stroke="#0b1520" stroke-width="2.5" paint-order="stroke">
              <text id="kuiper-warp-sun-label" fill="#ffd783">태양</text>
              <text id="kuiper-warp-neptune-label" fill="#83cce5">해왕성</text>
              <text id="kuiper-warp-entry-label" fill="#ffe0a8">워프 지점</text>
              <text id="kuiper-warp-target-label" fill="#ffb8aa">아로코스</text>
              <text id="kuiper-warp-ship-label" fill="#fff">내 우주선</text>
            </g>
          </svg>
          <p class="kuiper-warp-legend">● 내 우주선 · ◇ 워프 지점 · △ 아로코스<br>청색 실선 해왕성 궤도 · 점선 주 카이퍼 벨트(약 30~50 AU)</p>
        </div>
        <div class="kuiper-warp-preview-details">
          <dl><dt>출발점</dt><dd id="kuiper-warp-source-description">현재 위치</dd>
          <dt>도착점</dt><dd>태양 거리 약 35 AU</dd></dl>
          <p>게임에서 정한 가상 경유점입니다. 1 AU는 지구와 태양 사이의 평균 거리예요.</p>
          <p>워프 후 직접 조종할 수 있어요.</p>
        </div>
      </div>
      <div id="kuiper-warp-at-entry" hidden>
        <p>이미 카이퍼 벨트 입구에 있어요.</p>
        <div class="kuiper-warp-entry-actions">
          <button type="button" class="kuiper-warp-primary" id="kuiper-warp-entry-target">아로코스 목표 지정</button>
          <button type="button" id="kuiper-warp-entry-map">분포 지도 보기</button>
          <button type="button" id="kuiper-warp-entry-resume" hidden>조종 재개</button>
        </div>
      </div>
      <div id="kuiper-warp-status" role="status" aria-live="polite" aria-atomic="true"></div>
      <div id="kuiper-warp-footer" hidden><button type="button" class="kuiper-warp-primary" id="kuiper-warp-start">워프 시작</button></div>
      <div class="kuiper-warp-jump" hidden>
        <span>카이퍼 벨트 입구 · 35 AU</span>
        <button type="button" id="kuiper-warp-skip">건너뛰기</button>
        <button type="button" id="kuiper-warp-cancel">취소</button>
      </div>
    </div>
    <div id="kuiper-warp-reticle" aria-hidden="true" hidden>◇</div>`;
  document.body.appendChild(modal);

  // This readout continues across the dialog boundary for the first 0.8 s
  // after arrival. Only phase changes belong in the live status region.
  const hud = document.createElement('div');
  hud.id = 'kuiper-warp-hud';
  hud.hidden = true;
  hud.setAttribute('aria-hidden', 'true');
  hud.innerHTML = `
    <strong id="kuiper-warp-au" hidden></strong>
    <div id="kuiper-warp-gate" hidden></div>
    <div id="kuiper-warp-caption" hidden>
      <strong>떠나온 태양계 · 태양 거리 35 AU</strong>
      <small>모형의 크기와 거리는 보기 좋게 조정한 값이에요.</small>
    </div>`;
  document.body.appendChild(hud);

  const el = id => document.getElementById('kuiper-warp-' + id);
  const destination = el('destination');
  const preview = el('preview');
  const footer = el('footer');
  const start = el('start');
  const cancel = el('cancel');
  const skip = el('skip');
  const replay = el('replay');
  const reticle = el('reticle');
  const au = el('au');
  const gate = el('gate');
  const caption = el('caption');
  const closeButton = el('close');
  const title = el('title');
  const status = el('status');
  const atEntry = el('at-entry');
  const map = el('preview-map');
  const above = el('above');
  const sideways = el('side');
  const jump = modal.querySelector('.kuiper-warp-jump');
  const abort = new AbortController();
  const options = { signal: abort.signal };
  const captured = { ...options, capture: true };
  const pressed = new Set(), blocked = new Set();
  let last = { available: false };
  let stage = 'list', side = false, phase = 'flying', dismissed = true;
  let arrivalShown = false;
  let announcementId = null;
  let mapKey = '';

  function refreshMap() {
    const key = [side, ...['position', 'sun', 'entry', 'target', 'neptune'].map(name => vector(last[name])?.toArray().join(',') ?? ''), last.sourceName ?? ''].join('|');
    if (key === mapKey) return;
    mapKey = key;
    drawPreview(map, last, side);
  }

  function useResponse(response) {
    if (response && typeof response === 'object') update(response);
  }
  function renderReadout(cinematic) {
    const visible = cinematic && last.available !== false && !last.reducedMotion &&
      (phase === 'transit' || phase === 'commit' || cinematic.lookback);
    hud.toggleAttribute('data-lookback', !!(visible && cinematic.lookback));
    const marker = visible && cinematic.view === 1 && cinematic.marker;
    reticle.hidden = !marker;
    if (marker) {
      // Clip projected off-screen targets along their true bearing.
      const scale = Math.max(1, Math.abs(marker.x) / .90, Math.abs(marker.y) / .90);
      reticle.style.left = (50 + 50 * marker.x / scale) + '%';
      reticle.style.top = (50 - 50 * marker.y / scale) + '%';
    }
    hud.hidden = !visible || cinematic.view === 4 || !(cinematic.showAU || cinematic.caption);
    if (hud.hidden) return;
    caption.hidden = !cinematic.caption;
    au.hidden = !caption.hidden || !cinematic.showAU;
    gate.hidden = au.hidden || !cinematic.gate;
    if (!au.hidden) write(au, '태양 거리 ' + cinematic.au.toFixed(1) + ' AU');
    if (!gate.hidden) write(gate, cinematic.gate.name + ' 궤도 통과 · ' + cinematic.gate.au + ' AU');
  }
  function render() {
    const active = ACTIVE_PHASES.has(phase);
    const current = stage !== 'list' && !active && !last.atEntry;
    const already = stage !== 'list' && !active && last.atEntry;
    modal.dataset.phase = active ? phase : already ? 'already' : stage;
    opener.hidden = last.available === false;
    renderReadout(last.cinematic);
    if (!modal.open) return;
    write(title, active ? '워프 이동' : '항법');
    destination.hidden = active;
    closeButton.hidden = active;
    preview.hidden = footer.hidden = !current;
    atEntry.hidden = !already;
    jump.hidden = !active;
    skip.disabled = phase === 'commit';
    el('entry-resume').hidden = last.mode !== 4;
    write(start, last.entry ? '워프 시작' : '다시 준비하기');
    let note = last.message || '';
    if (active) {
      note = phase === 'preparing' ? '항로 확인 중' : last.cinematic?.label || '방향 정렬';
    } else if (current && !last.entry && !note) {
      note = '지금은 도착 공간을 확보할 수 없어요. 다시 준비할 수 있어요.';
    }
    write(status, note);
    if (current) refreshMap();
  }
  function showList() {
    if (modal.open || last.available === false) return;
    const response = onOpen?.();
    if (response === false) return;
    stage = 'list';
    side = false;
    arrival.hidden = true;
    write(announcement, '');
    above.setAttribute('aria-pressed', 'true');
    sideways.setAttribute('aria-pressed', 'false');
    modal.showModal();
    opener.setAttribute('aria-expanded', 'true');
    useResponse(response);
    render();
    destination.focus({ preventScroll: true });
  }
  function closeDialog({ notify = true, focus = 'opener' } = {}) {
    if (!modal.open) return;
    pressed.forEach(key => blocked.add(key));
    modal.close();
    opener.setAttribute('aria-expanded', 'false');
    stage = 'list';
    reticle.hidden = hud.hidden = true;
    if (notify) onClose?.();
    if (focus === 'flight') onFocusFlight();
    else if (focus === 'opener' && !opener.hidden) opener.focus({ preventScroll: true });
  }
  function cancelRequest() {
    if (!ACTIVE_PHASES.has(phase)) return;
    useResponse(onCancel?.());
  }

  function update(data) {
    if (!data) return;
    const previous = phase, previousAtEntry = last.atEntry;
    last = { ...last, ...data };
    phase = String(last.phase ?? phase).toLowerCase();
    if (phase === 'arrived' && previous !== 'arrived') {
      closeDialog({ notify: false, focus: 'flight' });
      dismissed = false;
      arrivalShown = true;
      const id = last.requestId ?? Symbol();
      if (announcementId !== id) {
        announcementId = id;
        write(announcement, '카이퍼 벨트 입구 도착 · 태양 거리 약 35 AU');
      }
    } else if (modal.open && ACTIVE_PHASES.has(previous) && !ACTIVE_PHASES.has(phase)) {
      stage = 'preview';
      destination.hidden = false;
      destination.focus({ preventScroll: true });
    } else if (modal.open && !ACTIVE_PHASES.has(previous) && ACTIVE_PHASES.has(phase)) {
      jump.hidden = false;
      cancel.focus({ preventScroll: true });
    }
    if (!arrivalShown && last.atEntry && !previousAtEntry) { arrivalShown = true; dismissed = false; }
    arrival.hidden = last.available === false || !arrivalShown || dismissed || modal.open || !!last.cinematic?.lookback;
    replay.hidden = !onReplay || last.mode === 4 || last.reducedMotion || !(last.cinematic?.canReplay ?? last.atEntry);
    opener.hidden = last.available === false;
    el('resume').hidden = last.mode !== 4;
    render();
  }

  function openPreview() {
    stage = 'preview';
    render();
    (last.atEntry ? el('entry-target') : start).focus({ preventScroll: true });
  }
  function routeAction(callback, dismissArrival = false, fromDialog = false) {
    if (dismissArrival) {
      dismissed = true;
      arrival.hidden = true;
    }
    if (fromDialog) closeDialog({ focus: null });
    callback?.();
  }
  opener.addEventListener('click', showList, options);
  destination.addEventListener('click', openPreview, options);
  closeButton.addEventListener('click', () => closeDialog(), options);
  start.addEventListener('click', () => {
    if (!ACTIVE_PHASES.has(phase) && !last.atEntry) useResponse(onStart?.());
  }, options);
  cancel.addEventListener('click', cancelRequest, options);
  skip.addEventListener('click', () => {
    if (phase === 'preparing' || phase === 'transit') useResponse(onSkip?.());
  }, options);
  replay.addEventListener('click', () => {
    if (arrival.hidden || replay.hidden) return;
    onFocusFlight();
    useResponse(onReplay?.());
  }, options);
  modal.addEventListener('cancel', event => {
    event.preventDefault();
    if (ACTIVE_PHASES.has(phase)) cancelRequest(); else closeDialog();
  }, options);
  above.addEventListener('click', () => {
    side = false;
    above.setAttribute('aria-pressed', 'true');
    sideways.setAttribute('aria-pressed', 'false');
    refreshMap();
  }, options);
  sideways.addEventListener('click', () => {
    side = true;
    above.setAttribute('aria-pressed', 'false');
    sideways.setAttribute('aria-pressed', 'true');
    refreshMap();
  }, options);
  el('target').addEventListener('click', () => routeAction(onSelect, true), options);
  el('map').addEventListener('click', () => routeAction(onMap), options);
  el('resume').addEventListener('click', () => routeAction(onResume), options);
  el('entry-target').addEventListener('click', () => routeAction(onSelect, true, true), options);
  el('entry-map').addEventListener('click', () => routeAction(onMap, false, true), options);
  el('entry-resume').addEventListener('click', () => routeAction(onResume, false, true), options);
  el('dismiss').addEventListener('click', () => {
    dismissed = true; arrival.hidden = true; onFocusFlight();
  }, options);

  // Prevent held keys from triggering flight on the first frame after the
  // dialog. A fresh press is accepted even if the OS dropped a prior keyup.
  window.addEventListener('keydown', event => {
    if (isFlightKey(event.code)) pressed.add(event.code);
    if (blocked.has(event.code)) {
      if (event.repeat) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      blocked.delete(event.code);
    }
    if (!modal.open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) {
        if (ACTIVE_PHASES.has(phase)) cancelRequest(); else closeDialog();
      }
    } else if (event.repeat && ['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, captured);
  // Bubble only as far as the dialog. Native Tab, button activation and scroll
  // keep working, while camera, thrust and shortcut listeners stay inactive.
  modal.addEventListener('keydown', event => event.stopPropagation(), options);
  window.addEventListener('keyup', event => {
    pressed.delete(event.code);
    blocked.delete(event.code);
  }, captured);
  window.addEventListener('blur', () => { pressed.forEach(key => blocked.add(key)); pressed.clear(); }, options);

  return {
    update,
    get open() { return modal.open; },
    close() { if (ACTIVE_PHASES.has(phase)) cancelRequest(); closeDialog(); },
    dispose() {
      closeDialog({ focus: null });
      abort.abort();
      modal.remove(); opener.remove(); arrival.remove(); announcement.remove(); hud.remove();
      pressed.clear(); blocked.clear();
    },
  };
}
