import { Vector3 } from 'three';
import { auToU, distribution, plutoLine, NEPTUNE, uToAU, arrokothPoint } from './kuiper-data.js';
import './kuiper-flight-ui.css';

const PROFILE_LABEL = { precision: '정밀', explore: '탐사', rapid: '신속' };
const REGION_LABEL = { inner: '해왕성 궤도 안쪽', belt: '주 카이퍼 벨트', outer: '주 카이퍼 벨트 바깥' };
const UPDATE_MS = 125;
const SUN_ORIGIN = new Vector3();
const write = (node, value) => { if (node.textContent !== value) node.textContent = value; };

// Draw the exact representative coordinates already used by the model map.
// x is common to both projections; the other axis is z (above) or -y (side).
export function mapProjection(point, side) {
  return [point.x ?? point[0], side ? -(point.y ?? point[1]) : (point.z ?? point[2])];
}

function mapRenderer() {
  const points = distribution(1200, 13891);
  const pluto = plutoLine();
  const ring = radius => Array.from({ length: 129 }, (_, i) => {
    const angle = i / 128 * Math.PI * 2;
    return [Math.cos(angle) * radius, 0, Math.sin(angle) * radius];
  });
  const orbits = [ring(auToU(30)), ring(NEPTUNE), ring(auToU(50)), pluto];
  const direction = new Vector3();

  return function draw(canvas, data, side, full = false) {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height || !data?.flight?.position) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(width * dpr), h = Math.round(height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0e1720'; ctx.fillRect(0, 0, width, height);
    const extent = Math.max(auToU(53), data.flight.position.length() * 1.15);
    const scale = Math.max(1, Math.min(width, height) - (full ? 36 : 14)) / (2 * extent);
    const uv = p => { const [x, y] = mapProjection(p, side); return [width / 2 + x * scale, height / 2 + y * scale]; };
    const path = (vertices, color, dashed = false) => {
      ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.setLineDash(dashed ? [4, 4] : []);
      vertices.forEach((v, i) => { const [x, y] = uv(v); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke(); ctx.setLineDash([]);
    };
    ctx.fillStyle = '#7798b1aa';
    for (const point of points.slice(0, full ? 1200 : 400)) {
      const [x, y] = uv(point); ctx.fillRect(x, y, full ? 1.6 : 1.1, full ? 1.6 : 1.1);
    }
    orbits.forEach((vertices, i) => path(vertices, ['#607b8a', '#79cbe3', '#607b8a', '#af946d'][i], i !== 1));
    const target = data.target?.center ?? arrokothPoint;
    const ship = data.flight.position;
    if (data.active) {
      if (data.waypoint) path([ship, data.waypoint], '#e4c98f99', true);
      else path([ship, target], '#e4c98f77', true);
    }
    const labelSlots = [];
    const backgroundLabels = [];
    function labelAt(label, x, y, color) {
      if (!full || !label) return;
      ctx.font = '13px system-ui, sans-serif';
      const length = ctx.measureText(label).width;
      for (const [dx, dy] of [[8, -8], [8, 16], [-length - 8, -8], [-length - 8, 16], [8, -26], [-length - 8, 34]]) {
        const left = Math.max(2, Math.min(width - length - 2, x + dx));
        const baseline = Math.max(13, Math.min(height - 2, y + dy));
        const box = { l: left, t: baseline - 13, r: left + length, b: baseline + 2 };
        if (labelSlots.some(b => b.r + 2 >= box.l && b.l - 2 <= box.r && b.b + 2 >= box.t && b.t - 2 <= box.b)) continue;
        labelSlots.push(box);
        ctx.strokeStyle = '#0e1720'; ctx.lineWidth = 3; ctx.strokeText(label, left, baseline);
        ctx.fillStyle = color; ctx.fillText(label, left, baseline);
        break;
      }
    }
    function mark(p, color, radius, shape = 'circle', label = '') {
      if (!p) return;
      const [x, y] = uv(p);
      ctx.fillStyle = color;
      ctx.beginPath();
      if (shape === 'triangle') {
        ctx.moveTo(x, y - radius); ctx.lineTo(x + radius, y + radius); ctx.lineTo(x - radius, y + radius); ctx.closePath();
      } else ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      backgroundLabels.push([label, x, y, color]);
    }
    mark(data.sun ?? [0, 0, 0], '#ffd783', 3, 'circle', '태양');
    mark(data.neptune?.center, '#79cbe3', 3, 'circle', '해왕성 (현재)');
    if (data.waypoint) {
      const [wx, wy] = uv(data.waypoint);
      ctx.strokeStyle = '#e4c98f'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(wx - 4, wy); ctx.lineTo(wx + 4, wy);
      ctx.moveTo(wx, wy - 4); ctx.lineTo(wx, wy + 4); ctx.stroke();
      backgroundLabels.push(['경유 방향', wx, wy, '#e4c98f']);
    }
    mark(target, '#ffb8aa', 4, 'triangle', '아로코스');
    if (data.entryPosition) {
      const [ex, ey] = uv(data.entryPosition);
      ctx.save();
      ctx.translate(ex, ey); ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = '#ffdf99'; ctx.lineWidth = 2;
      ctx.strokeRect(-6, -6, 12, 12);
      ctx.restore();
      labelAt('워프 지점', ex, ey, '#ffdf99');
      canvas.dataset.entryPoint = JSON.stringify([ex, ey]);
    } else delete canvas.dataset.entryPoint;
    const [x, y] = uv(ship);
    direction.set(0, 0, -1).applyQuaternion(data.flight.quaternion);
    const [dx, dy] = mapProjection(direction, side);
    const angle = Math.atan2(dy, dx);
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(3, 0); ctx.lineTo(8, 0); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#071119';
    ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    labelAt('내 우주선', x, y, '#fff');
    backgroundLabels.forEach(args => labelAt(...args));
    canvas.dataset.shipPoint = JSON.stringify([x, y]);
    canvas.dataset.targetPoint = JSON.stringify(uv(target));
    canvas.dataset.side = String(side);
  };
}

export function createKuiperFlightUI({ onProfileChange, onBrakeChange, onPauseChange, onJournal, onRetryModel, onFocusFlight = () => {} }) {
  const ui = document.getElementById('ui');
  const course = document.getElementById('flight-course');
  const courseAnchor = document.createComment('flight-course-original-position');
  course?.before(courseAnchor);
  const panel = document.createElement('section');
  panel.id = 'kuiper-flight-panel';
  panel.hidden = true;
  panel.setAttribute('aria-label', '아로코스 항법');
  panel.innerHTML = `
    <div class="kuiper-flight-readout"><span id="kuiper-flight-au"></span><span id="kuiper-flight-relative"></span></div>
    <p id="kuiper-flight-note" role="status" aria-live="polite" aria-atomic="true"></p>
    <div class="kuiper-flight-actions">
      <label class="kuiper-flight-profile"><span class="kuiper-flight-sr">속도 프로필</span><select id="kuiper-speed-profile" aria-label="속도 프로필"><option value="precision">정밀</option><option value="explore" selected>탐사</option><option value="rapid">신속</option></select></label>
      <button type="button" id="kuiper-flight-brake" aria-pressed="false" title="누르는 동안 감속">감속</button>
      <button type="button" id="kuiper-flight-map" aria-haspopup="dialog" aria-label="항법 지도"><span class="kuiper-map-label">항법 </span>지도</button>
      <button type="button" id="kuiper-flight-journal" hidden>일지</button>
      <button type="button" id="kuiper-model-retry" hidden>모형 다시 불러오기</button>
      <details class="kuiper-flight-mini" id="kuiper-mini-map"><summary aria-label="미니맵·항법 이력">미니맵</summary><div class="kuiper-mini-body"><canvas aria-label="태양, 내 기체, 해왕성, 아로코스 위치를 위에서 본 지도" role="img"></canvas><p class="kuiper-flight-legend">● 내 우주선 · ◇ 워프 지점 · △ 아로코스</p><ol></ol></div></details>
    </div>
    <div id="kuiper-optics-slot"></div>`;
  ui.append(panel);
  const profile = panel.querySelector('#kuiper-speed-profile');
  const brake = panel.querySelector('#kuiper-flight-brake');
  const mapButton = panel.querySelector('#kuiper-flight-map');
  const journal = panel.querySelector('#kuiper-flight-journal');
  const retry = panel.querySelector('#kuiper-model-retry');
  const au = panel.querySelector('#kuiper-flight-au');
  const speed = panel.querySelector('#kuiper-flight-relative');
  const note = panel.querySelector('#kuiper-flight-note');
  const mini = panel.querySelector('#kuiper-mini-map');
  const miniCanvas = mini.querySelector('canvas');
  const miniEvents = mini.querySelector('ol');
  // The mini-map stays collapsed at first; only the compact pilot readout is essential.
  const modal = document.createElement('dialog');
  modal.id = 'kuiper-navigation-map';
  modal.setAttribute('aria-labelledby', 'kuiper-navigation-title');
  modal.setAttribute('aria-modal', 'true');
  modal.innerHTML = `<header><h2 id="kuiper-navigation-title">카이퍼 벨트 항법 지도</h2><button type="button" id="kuiper-map-close" autofocus>비행으로 돌아가기</button></header>
    <p>비행 일시정지 · 교육용 대표 위치 · 주 카이퍼 벨트 약 30~50 AU</p>
    <div class="kuiper-map-views" role="group" aria-label="지도 방향"><button type="button" data-side="false" aria-pressed="true">위에서 보기</button><button type="button" data-side="true" aria-pressed="false">옆에서 보기</button></div>
    <canvas role="img" aria-label="태양, 해왕성, 아로코스, 내 우주선, 워프 지점, 경유 방향"></canvas>
    <p class="kuiper-flight-legend">● 내 우주선 · ◇ 워프 지점 · △ 아로코스 · ＋ 경유 방향 · 하늘색 점 해왕성 · 점선 모형 궤도/항로</p>
    <p id="kuiper-map-location"></p>
    <h3>이 탭의 항해 이력</h3><ol></ol>`;
  document.body.append(modal);
  const fullCanvas = modal.querySelector('canvas');
  const fullLocation = modal.querySelector('#kuiper-map-location');
  const fullEvents = modal.querySelector('ol');
  const viewButtons = [...modal.querySelectorAll('[data-side]')];
  const abort = new AbortController();
  const opts = { signal: abort.signal };
  let pointers = new Set(), keys = new Set(), pulse = null;
  let braking = false, last = null, draw = null, nextUpdate = 0, side = false, mapPaused = false;
  let miniEventKey = null, fullEventKey = null;

  function updateBrake(next) {
    if (next === braking) return;
    braking = next;
    brake.setAttribute('aria-pressed', String(next));
    onBrakeChange?.(next);
  }
  const held = () => updateBrake(pointers.size > 0 || keys.size > 0 || pulse != null);
  function clearInput() {
    for (const id of pointers) if (brake.hasPointerCapture(id)) brake.releasePointerCapture(id);
    pointers.clear(); keys.clear(); clearTimeout(pulse); pulse = null;
    held();
  }
  brake.addEventListener('pointerdown', e => {
    if (e.button !== 0 || panel.hidden || modal.open) return;
    e.preventDefault(); pointers.add(e.pointerId); brake.setPointerCapture(e.pointerId); held();
  }, opts);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    brake.addEventListener(type, e => { pointers.delete(e.pointerId); held(); }, opts);
  }
  brake.addEventListener('keydown', e => {
    if (!['Space', 'Enter'].includes(e.code) || panel.hidden || modal.open) return;
    e.preventDefault(); keys.add(e.code); held();
  }, opts);
  window.addEventListener('keyup', e => { if (keys.delete(e.code)) held(); }, opts);
  brake.addEventListener('focusout', clearInput, opts);
  brake.addEventListener('click', e => {
    if (e.detail || e.pointerType || braking || panel.hidden) return;
    pulse = setTimeout(() => { pulse = null; held(); }, 300); held();
  }, opts);
  window.addEventListener('blur', clearInput, opts);
  window.addEventListener('resize', clearInput, opts);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearInput(); }, opts);
  profile.addEventListener('change', () => { onProfileChange?.(profile.value); onFocusFlight(); }, opts);
  journal.addEventListener('click', event => { clearInput(); onJournal?.(event.currentTarget); }, opts);
  retry.addEventListener('click', () => { onRetryModel?.(); onFocusFlight(); }, opts);

  function appendEvents(node, events, key, full) {
    const rows = events ?? [];
    const next = rows.map(e => e.kind + ':' + e.time + ':' + e.label + ':' + (e.requestId ?? '')).join('|');
    if (key === next) return key;
    const children = (full ? rows : rows.slice(-3)).map(event => {
      const el = document.createElement('li');
      const seconds = Number.isFinite(event.time) ? Math.max(0, Math.floor(event.time)) : null;
      el.textContent = (event.sessionId ? '이전 구간 · ' : '') + event.label + (seconds == null ? '' : ' · ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'));
      return el;
    });
    if (!children.length) { const el = document.createElement('li'); el.textContent = '항해 이력이 아직 없습니다.'; children.push(el); }
    node.replaceChildren(...children);
    return next;
  }
  function drawMap() {
    if (!last) return;
    if ((!mini.open || panel.hidden) && !modal.open) return;
    draw ??= mapRenderer();
    if (mini.open && !panel.hidden) {
      draw(miniCanvas, last, false);
      miniEventKey = appendEvents(miniEvents, last.events, miniEventKey, false);
    }
    if (modal.open) {
      draw(fullCanvas, last, side, true);
      const radius = last.flight.position.distanceTo(last.sun ?? SUN_ORIGIN);
      const currentLocation = radius >= auToU(29.9)
        ? '내 우주선 · 태양 거리 약 ' + uToAU(radius).toFixed(2) + ' AU'
        : '내 우주선 · 해왕성 궤도 안쪽';
      write(fullLocation, currentLocation + (last.entryPosition ? ' · ◇ 수업용 워프 지점 35 AU' : ''));
      fullEventKey = appendEvents(fullEvents, [...(last.history ?? []), ...(last.events ?? [])], fullEventKey, true);
    }
  }
  function openMap() {
    if (modal.open || !last?.flight?.position) return;
    clearInput();
    modal.showModal(); mapPaused = true; onPauseChange?.(true);
    drawMap();
    requestAnimationFrame(drawMap);
  }
  function closeMap() {
    if (modal.open) modal.close();
    if (!mapPaused) return;
    mapPaused = false; clearInput(); onPauseChange?.(false); onFocusFlight();
  }
  mapButton.addEventListener('click', openMap, opts);
  modal.querySelector('#kuiper-map-close').addEventListener('click', closeMap, opts);
  modal.addEventListener('close', closeMap, opts);
  modal.addEventListener('cancel', e => { e.preventDefault(); closeMap(); }, opts);
  viewButtons.forEach(btn => btn.addEventListener('click', () => {
    side = btn.dataset.side === 'true';
    viewButtons.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    drawMap();
  }, opts));
  mini.addEventListener('toggle', drawMap, opts);
  const observer = new ResizeObserver(() => {
    if (!panel.hidden) ui.style.setProperty('--kuiper-panel-bottom', panel.getBoundingClientRect().bottom + 'px');
    drawMap();
  });
  observer.observe(miniCanvas); observer.observe(fullCanvas); observer.observe(panel);

  function update(data) {
    last = data;
    const visible = data.active && data.target?.id === 'arrokoth' && data.mode >= 1 && data.mode <= 4;
    if (!visible) {
      if (!panel.hidden) { panel.hidden = true; if (course) courseAnchor.after(course); clearInput(); }
      const now = data.now ?? performance.now();
      if (modal.open && now >= nextUpdate) {
        nextUpdate = now + UPDATE_MS;
        drawMap();
      }
      return;
    }
    const first = panel.hidden;
    if (first) { panel.hidden = false; if (course) panel.prepend(course); }
    const parked = data.mode === 4;
    const optical = Boolean(data.opticalOpen && data.opticalEligible);
    if (panel.dataset.optical !== String(optical)) {
      panel.dataset.optical = String(optical);
      if (optical) { mini.open = false; clearInput(); }
    }
    profile.closest('label').hidden = parked;
    brake.hidden = parked;
    if (parked) clearInput();
    const selected = data.flight.speedProfile ?? 'explore';
    if (profile.value !== selected && PROFILE_LABEL[selected]) profile.value = selected;
    journal.hidden = !onJournal || data.opticsAvailable === false || data.opticalControlsReady;
    retry.hidden = !onRetryModel || !data.modelStatus?.failed;
    const now = data.now ?? performance.now();
    if (!first && !data.force && now < nextUpdate) return;
    nextUpdate = now + UPDATE_MS;
    const metrics = data.flight.approachMetrics;
    const heliocentric = data.flight.position.length();
    const outerDistance = heliocentric >= auToU(29.9);
    write(au, (outerDistance ? '태양에서 약 ' + uToAU(heliocentric).toFixed(1) + ' AU' : '해왕성 궤도 안쪽') + (data.region === 'outer' ? ' · 벨트 바깥' : ''));
    const signed = metrics?.signedClosing;
    write(speed, Number.isFinite(signed) ? (signed > .001 ? '다가가는 중 ' : signed < -.001 ? '멀어지는 중 ' : '정체 ') + Math.abs(signed).toFixed(3) + ' U/s' : '상대속도 —');
    const guidance = parked ? '자유 관측 중 · 조종석에서 비행을 이어가세요.' :
      metrics?.warning === 'collision' ? '안전 거리를 확보하세요.' :
      metrics?.warning === 'brake' ? '제동 권장 · 전진 입력을 놓고 감속하세요.' :
      metrics?.warning === 'lateral' ? '옆으로 움직이는 속도를 줄이세요.' :
      data.modelStatus?.failed ? '모형 불러오기 실패 · 항법을 계속할 수 있습니다.' :
      !data.departure && data.travelMode !== 'warp' ? '해왕성 근처에서 항해를 시작하세요.' :
      data.waypoint ? '경유 방향 · 바깥쪽으로 비행하세요.' :
      data.flight.anchorId === 'arrokoth' ? '아로코스 따라가는 중' : data.flight.canObserve ? '안전 접근 · 광학 관측 준비' :
      metrics && metrics.surfaceDistance <= 2 ? '정밀 속도로 표적에 접근하세요.' :
      (REGION_LABEL[data.region] || '외곽 항법') + ' · 목표 방향표를 따르세요.';
    write(note, guidance);
    if (mini.open || modal.open) drawMap();
  }

  function dispose() {
    closeMap(); clearInput(); abort.abort(); observer.disconnect();
    if (course && courseAnchor.parentNode) courseAnchor.after(course);
    courseAnchor.remove(); panel.remove(); modal.remove(); ui.style.removeProperty('--kuiper-panel-bottom'); last = null; draw = null;
  }
  return { update, clearInput, openMap, closeMap, dispose };
}
