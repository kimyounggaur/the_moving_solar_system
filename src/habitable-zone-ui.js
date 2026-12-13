import './habitable-zone-ui.css';
import { HZ_BOUNDS, HZ_FUZZ, gaugePosition, GAUGE_PLANETS, RULER_PLANETS, RULER_FACTS } from './habitable-zone.js';

const fmt = value => Number.isFinite(value) ? value.toFixed(2) : '—';
const gaugeX = au => `${(gaugePosition(au) * 100).toFixed(3)}%`;

function element(tag, id = '', className = '', content = '') {
  const node = document.createElement(tag);
  if (id) node.id = id;
  if (className) node.className = className;
  if (content) node.textContent = content;
  return node;
}

function button(id, content, attributes = {}) {
  const node = element('button', id, 'hz-button', content);
  node.type = 'button';
  node.dataset.hzControl = '';
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

function boxOf(node) {
  if (!node || node.hidden || !node.getClientRects().length || getComputedStyle(node).visibility === 'hidden') return null;
  const box = node.getBoundingClientRect();
  return box.width > 0 && box.height > 0 ? box : null;
}

function rectsOverlap(a, b, padding = 4) {
  return a.left < b.right + padding && a.right > b.left - padding &&
    a.top < b.bottom + padding && a.bottom > b.top - padding;
}

function normalizeBox(box) {
  if ('left' in box && 'right' in box) return box;
  return { left: box.x - box.width / 2, right: box.x + box.width / 2,
    top: box.y - (box.height || 44), bottom: box.y };
}

const legendContent = `
  <p>골디락스 영역(생명 가능 지대)은 별에서 알맞게 떨어져 있어, 지구 같은 행성의 표면에 물이 액체로 있을 수 있는 거리예요.</p>
  <div class="hz-swatch-line"><span class="hz-swatch hz-dense"></span>진한 띠: 조심스러운 추정 · 0.95~1.67 AU</div>
  <div class="hz-swatch-line"><span class="hz-swatch hz-light"></span>옅은 띠: 넉넉한 추정 · 0.75~1.77 AU</div>
  <p>띠 안이라고 물이 있는 것은 아니에요. 달과 화성을 보세요. 띠 밖이라고 물이 없는 것도 아니에요. 엔셀라두스에는 얼음 아래 바다가 있어요.</p>
  <p><span class="hz-badge">물리식 계산</span> 햇빛은 거리의 제곱에 반비례해요. 태양까지의 거리만으로 세기를 계산해요.</p>
  <p><span class="hz-badge">공개 관측 자료</span> 금성의 온도와 얼음 아래 바다 연구는 <a href="https://science.nasa.gov/venus/facts/" target="_blank" rel="noopener noreferrer">NASA 금성 자료</a>와 <a href="https://science.nasa.gov/solar-system/ocean-worlds/" target="_blank" rel="noopener noreferrer">NASA 바다 세계 자료</a>에서 볼 수 있어요.</p>
  <p><span class="hz-badge">교육용 모형</span> 경계는 기후 모형의 추정값이에요. <a href="https://doi.org/10.1088/0004-637X/765/2/131" target="_blank" rel="noopener noreferrer">Kopparapu 외(2013)</a>와 연구의 범위를 반영했어요. 연구마다 값이 달라 가장자리를 흐리게 그렸어요.</p>
  <p>위성의 궤도는 크게 그렸어요. 실제로는 행성 바로 곁을 돌아요. 앱에서는 거리와 크기도 보기 좋게 조정했어요.</p>`;

function createGauge() {
  const gauge = element('div', 'hz-gauge', 'hz-gauge');
  const statusRow = element('div', '', 'hz-status-row');
  const status = element('strong', 'hz-status', 'hz-status', '알맞아요');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');
  const near = element('span', 'hz-near', 'hz-near');
  statusRow.append(status, near);
  const numbers = element('p', 'hz-reading', '', '태양까지 — AU · 햇빛 —배');
  const track = element('div', 'hz-gauge-track');
  track.setAttribute('aria-hidden', 'true');
  const band = (className, low, high) => {
    const b = element('div', '', className);
    b.style.left = gaugeX(low); b.style.right = `${100 - 100 * gaugePosition(high)}%`;
    return b;
  };
  track.append(band('hz-track-light', HZ_BOUNDS.optimisticInner, HZ_BOUNDS.optimisticOuter),
    band('hz-track-dense', HZ_BOUNDS.conservativeInner, HZ_BOUNDS.conservativeOuter));
  const needle = element('span', 'hz-needle');
  track.append(needle);
  for (const { label, au } of GAUGE_PLANETS) {
    const tick = element('span', '', 'hz-gauge-tick', label);
    tick.style.left = gaugeX(au);
    track.append(tick);
  }
  const ends = element('div', '', 'hz-gauge-ends');
  ends.append(element('span', '', '', '뜨거운 쪽'), element('span', '', '', '추운 쪽'));
  gauge.append(statusRow, numbers, track, ends);
  return {gauge, status, numbers, near, needle};
}

function rulerSvg() {
  const axis = (au, max) => 17 + 304 * au / max;
  const band = (lo, hi, y, h, max, fill, opacity = 1) =>
    `<rect x="${axis(lo,max)}" y="${y}" width="${axis(hi,max)-axis(lo,max)}" height="${h}" fill="${fill}" opacity="${opacity}"/>`;
  const fine = 2, coarse = 30;
  const ranges = RULER_PLANETS.map(({au,range,label}, i) => {
    const x = axis(au, fine), y = i % 2 ? 29 : 15;
    return `<path d="M${x} ${y+5}V44" stroke="#cbd8dc" stroke-width=".7"/><text x="${x}" y="${y}" text-anchor="middle" fill="#e8efed">${label}</text>
      ${range ? `<line x1="${axis(range[0],fine)}" x2="${axis(range[1],fine)}" y1="77" y2="77" stroke="#f5e7b2" stroke-width="3" stroke-linecap="round"/>` : ''}
      <circle cx="${x}" cy="58" r="2.4" fill="#e9f2ed" stroke="#203139"/>`;
  }).join('');
  const ticks = [0,.5,1,1.5,2].map(au => `<path d="M${axis(au,fine)} 83v4" stroke="#b3c7d0"/><text x="${axis(au,fine)}" y="98" font-size="10" text-anchor="middle" fill="#b3c7d0">${au}</text>`).join('');
  const coarsePlanets = [[0,'해'],[5.2,'목성'],[9.58,'토성'],[19.2,'천왕성'],[30,'해왕성']].map(([au,label]) => `<path d="M${axis(au,coarse)} 27v9" stroke="#dae8e7"/><text x="${axis(au,coarse)}" y="20" text-anchor="${au === 0 ? 'start' : au === 30 ? 'end' : 'middle'}" fill="#e8efed">${label}</text>`).join('');
  return `
  <svg class="hz-ruler-svg" viewBox="0 0 338 123" role="img" aria-label="태양에서 2 AU의 실제 거리. 금성은 옅은 띠 밖, 지구는 안쪽에, 화성은 바깥쪽에 있습니다.">
    <defs><pattern id="hz-hatch" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M-1 4L4 -1M2 7L7 2" stroke="#f2dfb9" stroke-width=".75" opacity=".8"/></pattern></defs>
    <rect x="17" y="44" width="304" height="30" rx="3" fill="#101a23" stroke="#7791a0"/>
    ${band(HZ_BOUNDS.optimisticInner,HZ_BOUNDS.optimisticOuter,45,28,fine,'#7ebd91',.35)}
    ${band(HZ_BOUNDS.conservativeInner,HZ_BOUNDS.conservativeOuter,45,28,fine,'#32986a',.83)}
    ${band(...HZ_FUZZ.inner,45,28,fine,'url(#hz-hatch)')}
    ${band(...HZ_FUZZ.outer,45,28,fine,'url(#hz-hatch)')}
    <g font-size="11">${ranges}${ticks}<text x="321" y="112" text-anchor="end" fill="#a7bed0">AU</text></g>
    <g id="hz-ruler-marker" transform="translate(${axis(1,fine)} 0)" fill="#ffe8a3"><path d="M0 78l-6 8h12z"/><text y="113" text-anchor="middle" font-size="10">우주선</text></g>
  </svg>
  <svg class="hz-ruler-svg hz-ruler-coarse" viewBox="0 0 338 70" role="img" aria-label="태양에서 해왕성까지 30 AU 중 진한 띠의 폭은 약 2.4퍼센트입니다.">
    <rect x="17" y="31" width="304" height="14" rx="2" fill="#101a23" stroke="#7791a0"/>
    ${band(HZ_BOUNDS.optimisticInner,HZ_BOUNDS.optimisticOuter,32,12,coarse,'#7ebd91',.35)}
    ${band(HZ_BOUNDS.conservativeInner,HZ_BOUNDS.conservativeOuter,32,12,coarse,'#32986a',.95)}
    <g font-size="11">${coarsePlanets}<text x="321" y="60" text-anchor="end" fill="#b8cece">30 AU · 진한 띠의 폭 ${RULER_FACTS.conservativeWidthPercent.toFixed(1)}%</text></g>
  </svg>`;
}

function rulerContent() {
  return `<p>위의 자는 2 AU, 아래의 자는 해왕성까지 30 AU를 실제 비율로 나타내요. 빗금은 연구마다 다른 구간이고, 밝은 선은 행성이 한 해 동안 오가는 거리예요.</p>
    ${rulerSvg()}
    <p id="hz-ruler-ship" class="hz-ruler-ship">우주선 거리 — AU</p>
    <div class="hz-ruler-key"><span class="hz-swatch-line"><span class="hz-swatch hz-dense"></span>조심스럽게 잡은 띠</span><span class="hz-swatch-line"><span class="hz-swatch hz-light"></span>넉넉하게 잡은 띠</span><span class="hz-swatch-line"><span class="hz-swatch hz-hatch"></span>연구마다 다른 구간</span></div>
    <ul class="hz-ruler-notes">
      <li>금성은 해에서 가장 멀 때(0.728 AU)에도 옅은 띠까지 약 <b>${Math.round(RULER_FACTS.venusGapKm/1e5)*10}만 km</b>가 모자라요. 지구에서 달까지 거리의 약 ${Math.round(RULER_FACTS.venusGapMoonDistances)}배예요.</li>
      <li>지구는 해에서 가장 가까울 때(0.983 AU)에도 진한 띠의 안쪽 끝에서 약 <b>${Math.round(RULER_FACTS.earthMarginKm/1e5)*10}만 km</b> 안에 있어요. 달까지 거리의 약 ${Math.round(RULER_FACTS.earthMarginMoonDistances)}배예요.</li>
      <li>화성은 해에 가까울 때 1.38 AU, 멀 때 1.67 AU예요. 진한 띠의 바깥 끝 가까이를 돌아요.</li>
    </ul>
    <p>띠는 지구 같은 공기를 가진 행성을 놓고 셈한 값이에요. 공기가 다르면 결과도 달라요. 앱의 거리는 보기 좋게 조정해 띠가 실제보다 크게 보입니다.</p>`;
}

/** Shared overview controls and observation overlays for the ordinary flight scene. */
export function createHabitableZoneUI({ onToggle, onOverview, onShell, onChange } = {}) {
  const ui = document.getElementById('ui');
  const header = document.querySelector('.topbar');
  const rail = document.getElementById('native-rail');
  const toggle = button('habitable-zone-toggle', '골디락스 영역 · 꺼짐', {
    'aria-pressed':'false', 'aria-controls':'habitable-zone-controls'
  });
  document.getElementById('wind-toolbar-row').after(toggle);
  const panel = element('section', 'habitable-zone-controls');
  panel.setAttribute('aria-label', '골디락스 영역 조작');
  panel.hidden = true;
  const heading = element('div', '', 'hz-heading', '골디락스 영역');
  const actions = element('div', '', 'hz-actions');
  const inner = button('hz-overview-inner', '안쪽 태양계', {'aria-pressed':'false'});
  const full = button('hz-overview-full', '태양계 전체', {'aria-pressed':'false'});
  const legendButton = button('hz-legend-toggle', '범례·설명', {'aria-haspopup':'dialog','aria-controls':'hz-legend-dialog'});
  actions.append(inner, full, legendButton);
  const rulerButton = button('hz-ruler-toggle', '자 보기', {'aria-haspopup':'dialog','aria-controls':'hz-ruler-dialog'});
  actions.append(rulerButton);
  const shell = button('hz-shell-toggle', '껍질로 보기', {'aria-pressed':'false'});
  actions.append(shell);
  const legendLine = element('small', 'hz-legend-line', '', '진한 띠: 조심스러운 추정 · 옅은 띠: 넉넉한 추정');
  panel.append(heading, actions, legendLine);
  const labelLayer = element('div', 'hz-map-labels');
  labelLayer.setAttribute('aria-hidden', 'true');
  labelLayer.hidden = true;
  const modalRoot = document.body;
  const meter = createGauge();
  panel.insertBefore(meter.gauge, actions);
  const notice = element('p', 'hz-notice', '');
  notice.setAttribute('role', 'status');
  notice.setAttribute('aria-live','polite');
  notice.setAttribute('aria-atomic','true');
  notice.hidden = true;
  ui.append(panel, labelLayer);
  ui.append(notice);

  let snapshot = { enabled:false, active:false, available:true, mode:1, overview:null,
    windEnabled:false, shell:false, reading:null };
  let disposed = false;
  let layout = null;
  let activeDialog = null;
  let dialogTrigger = null;
  let noticeTimer = 0;
  let tab = 'hz';
  const labels = new Map();
  const events = new AbortController();
  const {signal} = events;
  const on = (el, name, fn, options = {}) => el.addEventListener(name, fn, {...options,signal});

  function dialog(id, title) {
    const dialog = element('dialog', id, 'hz-dialog');
    dialog.setAttribute('aria-labelledby', id+'-title');
    dialog.setAttribute('role','dialog');
    const dialogHeader = element('header', '', 'hz-dialog-header');
    const titleElement = element('h2', id+'-title', '', title);
    const close = button(id+'-close', '닫기');
    dialogHeader.append(titleElement, close);
    const body = element('div', '', 'hz-dialog-body');
    dialog.append(dialogHeader, body);
    modalRoot.append(dialog);
    on(close,'click',()=>dialog.close());
    on(dialog,'keydown', event => {
      event.stopPropagation();
      if (event.key === 'Escape') { event.preventDefault(); dialog.close(); }
    });
    on(dialog,'close',()=>{
      if (activeDialog !== dialog) return;
      activeDialog = null;
      const returnTo = dialogTrigger;
      dialogTrigger = null;
      if (returnTo?.isConnected && boxOf(returnTo)) returnTo.focus({preventScroll:true});
      onChange?.();
      positionControls();
    });
    return {dialog,body,close};
  }
  const legend = dialog('hz-legend-dialog', '범례·설명');
  const tabs = element('div', 'hz-legend-tabs', 'hz-legend-tabs');
  tabs.setAttribute('role','tablist');
  tabs.setAttribute('aria-label','관측 범례');
  const hzTab = button('hz-legend-tab-hz', '골디락스 영역', {'role':'tab','aria-controls':'hz-legend-content','aria-selected':'true'});
  const windTab = button('hz-legend-tab-wind', '태양풍 스캔', {'role':'tab','aria-controls':'hz-legend-content','aria-selected':'false'});
  tabs.append(hzTab,windTab);
  const legendPanel = element('div','hz-legend-content','');
  legendPanel.setAttribute('role','tabpanel');
  legend.body.append(tabs, legendPanel);
  const ruler = dialog('hz-ruler-dialog', '자 · 실제 비율');
  ruler.body.innerHTML = rulerContent();

  function setLegendTab(value, focus = false) {
    tab = value === 'wind' && snapshot.windEnabled ? 'wind' : 'hz';
    hzTab.setAttribute('aria-selected', String(tab==='hz'));
    windTab.setAttribute('aria-selected', String(tab==='wind'));
    hzTab.tabIndex = tab==='hz' ? 0 : -1;
    windTab.tabIndex = tab==='wind' ? 0 : -1;
    tabs.hidden = !snapshot.windEnabled;
    legendPanel.setAttribute('aria-labelledby',tab==='hz'?'hz-legend-tab-hz':'hz-legend-tab-wind');
    if (tab === 'hz') {
      legendPanel.innerHTML = legendContent;
      const hint = element('p','','','실제 비율은 [자 보기]에서 보세요.');
      legendPanel.append(hint);
    } else {
      const source = document.querySelector('#wind-explanation');
      const children = source ? [...source.children].filter(item => !item.hidden).map(item => {
        const copy = item.cloneNode(true);
        copy.removeAttribute('id');
        for (const node of copy.querySelectorAll('[id]')) node.removeAttribute('id');
        return copy;
      }) : [];
      legendPanel.replaceChildren(...children);
      if (!children.length) legendPanel.append(element('p','','','태양풍은 태양의 코로나에서 바깥으로 흐르는 전하 입자입니다.'));
    }
    if (focus) (tab==='hz'?hzTab:windTab).focus();
  }
  on(hzTab,'click',()=>setLegendTab('hz'));
  on(windTab,'click',()=>setLegendTab('wind'));
  on(tabs,'keydown',event=>{
    if (['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) {
      event.preventDefault();
      setLegendTab(event.key==='Home'?'hz':event.key==='End'?'wind':tab==='hz'?'wind':'hz',true);
    }
  });

  function openDialog(target, trigger) {
    if (!snapshot.active || disposed) return;
    if (activeDialog?.open) activeDialog.close();
    activeDialog = target.dialog;
    dialogTrigger = trigger;
    clearNotice();
    labelLayer.hidden = true;
    target.dialog.showModal();
    target.close.focus({preventScroll:true});
    onChange?.();
  }

  function getRects() {
    if (!snapshot.active || activeDialog?.open) return [];
    return [layout?.panel,layout?.notice].filter(Boolean);
  }

  function positionControls() {
    if (disposed || !snapshot.active) { layout = null; return; }
    const head = header.getBoundingClientRect();
    const railBox = boxOf(rail);
    const margin = innerWidth <= 720 ? 8 : 12;
    const maxRight = Math.max(margin + 120, (railBox?.left ?? innerWidth) - margin);
    let left = margin, top = head.bottom + 8;
    const selector = document.getElementById('selector');
    if (innerWidth > 720 && selector && !selector.classList.contains('hidden')) {
      const list = boxOf(selector);
      if (list) left = Math.min(list.right + 8, maxRight - 160);
    }
    // In flight, the targeting compass occupies the top left.
    const course = boxOf(document.getElementById('flight-course'));
    if (snapshot.mode === 1 && course && course.top < head.bottom + 30) {
      if (innerWidth >= 900 && maxRight - course.right >= 320) left = Math.max(left, course.right + 8);
      else top = Math.max(top, course.bottom + 6);
    }
    const wind = snapshot.windEnabled ? boxOf(document.getElementById('wind-controls')) : null;
    if (wind) {
      const space = maxRight - wind.right - 8;
      if (space >= 270) left = Math.max(left, wind.right + 8);
      else top = Math.max(top, wind.bottom + 6);
    }
    const width = Math.max(120,Math.min(490, maxRight - left));
    const short = innerHeight <= 500;
    const maxHeight = Math.max(84, innerHeight - top - (short ? 88 : Math.max(150,innerHeight * .4)));
    const styles = {left:`${left}px`, top:`${top}px`, width:`${width}px`, maxHeight:`${maxHeight}px`};
    for (const [key,value] of Object.entries(styles)) if (panel.style[key] !== value) panel.style[key] = value;
    const panelBox = boxOf(panel);
    notice.style.top = `${Math.round((panelBox?.bottom ?? top) + 5)}px`;
    notice.style.left = `${left}px`;
    notice.style.width = `${width}px`;
    layout = {panel:panelBox, rail:railBox, header:head};
    layout.notice = boxOf(notice);
  }

  function updateGauge(reading) {
    if (!reading) return;
    const {status, flux, au, nearName, nearLabel} = reading;
    const statusText = status?.label || '—';
    if (meter.status.textContent !== statusText) meter.status.textContent = statusText;
    if (meter.status.dataset.state !== status?.id) meter.status.dataset.state = status?.id || '';
    if (status?.color && meter.status.style.getPropertyValue('--hz-status-color') !== status.color)
      meter.status.style.setProperty('--hz-status-color', status.color);
    const nearText = nearLabel || (nearName ? nearName+' 곁' : '');
    if (meter.near.textContent !== nearText) meter.near.textContent = nearText;
    const numbers = `태양까지 ${fmt(au)} AU · 햇빛 ${fmt(flux)}배`;
    if (meter.numbers.textContent !== numbers) meter.numbers.textContent = numbers;
    const x = gaugeX(au);
    if (meter.lastX !== x) { meter.lastX = x; meter.needle.style.left = x; }
    if (ruler.dialog.open) updateRuler(reading);
  }

  function showNotice(message) {
    if (!snapshot.active || activeDialog?.open || !message) return;
    clearTimeout(noticeTimer);
    notice.textContent = message;
    notice.hidden = false;
    positionControls();
    noticeTimer = setTimeout(clearNotice,2800);
  }
  function clearNotice() {
    clearTimeout(noticeTimer);
    if (notice.hidden) return;
    notice.hidden = true;
    notice.textContent = '';
    positionControls();
  }

  function updateRuler(reading) {
    if (!reading || !Number.isFinite(reading.au)) return;
    const au = reading.au;
    const x = 17 + 304 * Math.max(0,Math.min(1,au/2));
    const marker = ruler.body.querySelector('#hz-ruler-marker');
    marker.setAttribute('transform',`translate(${x} 0)`);
    marker.style.display = au > 2 ? 'none' : '';
    const description = `우주선 거리 ${fmt(au)} AU${au>2?' · 위 자의 범위 밖':''}`;
    ruler.body.querySelector('#hz-ruler-ship').textContent = description;
  }

  function setMapLabels(points = [], bounds = {left:6,top:6,right:innerWidth-6,bottom:innerHeight-6}, blockedRects = []) {
    if (!snapshot.active || activeDialog?.open) {
      labelLayer.hidden = true;
      return;
    }
    labelLayer.hidden = false;
    const seen = new Set();
    const blocked = [...getRects(),...blockedRects.filter(Boolean).map(normalizeBox)];
    const railBox = layout?.rail, headerBox = layout?.header;
    if (railBox) blocked.push(railBox);
    if (headerBox) blocked.push(headerBox);
    for (const point of points) {
      const {key,text,x,y,color} = point;
      if (!key || !Number.isFinite(x) || !Number.isFinite(y) || !text) continue;
      seen.add(key);
      let label = labels.get(key);
      if (!label) {
        const node = element('span','','hz-map-label',text);
        node.dataset.label = key; labelLayer.append(node);
        label = {node,text:null};
        labels.set(key,label);
      }
      const {node} = label;
      if (label.text !== text) {
        label.text = text; node.textContent = text; node.hidden = false;
        label.width = node.offsetWidth; label.height = node.offsetHeight;
      }
      if (color && node.style.color !== color) node.style.color = color;
      // Hidden/display transitions and a rotated viewport can change a label's
      // measured width. Use the actual box before offering it a new position.
      node.hidden = false;
      const w = node.offsetWidth || label.width, h = node.offsetHeight || label.height;
      const candidates = [[0,0],[-w*.7,0],[w*.7,0],[0,-h-6],[0,h+6],[-w*.6,-h],[w*.6,-h]];
      let position = null;
      for (const [dx,dy] of candidates) {
        const left = Math.round(x+dx-w/2), top = Math.round(y+dy-h/2);
        const test = {left,top,right:left+w,bottom:top+h};
        if (test.left<bounds.left || test.right>bounds.right || test.top<bounds.top || test.bottom>bounds.bottom || blocked.some(other=>rectsOverlap(test,other))) continue;
        if (label.x !== test.left) node.style.left = `${test.left}px`;
        if (label.y !== test.top) node.style.top = `${test.top}px`;
        label.x = test.left; label.y = test.top;
        const actual = node.getBoundingClientRect();
        if (actual.left<bounds.left || actual.right>bounds.right || actual.top<bounds.top || actual.bottom>bounds.bottom ||
            blocked.some(other=>rectsOverlap(actual,other))) continue;
        position = actual;
        break;
      }
      node.hidden = !position;
      if (position) blocked.push(position);
    }
    for (const [key, {node}] of labels) if (!seen.has(key)) node.hidden = true;
    // After every label has been placed the browser may reflow a wrap at a
    // responsive width. Keep priority order and reject any actual overlap.
    const accepted = [...getRects(), ...blockedRects.filter(Boolean).map(normalizeBox)];
    if (railBox) accepted.push(railBox);
    if (headerBox) accepted.push(headerBox);
    for (const point of points) {
      const node = labels.get(point.key)?.node;
      if (!node || node.hidden) continue;
      const actual = node.getBoundingClientRect();
      if (accepted.some(other=>rectsOverlap(actual,other)) ||
          actual.left < bounds.left || actual.right > bounds.right ||
          actual.top < bounds.top || actual.bottom > bounds.bottom) node.hidden = true;
      else accepted.push(actual);
    }
  }

  let uiSignature = '';
  let previousNotice = null;
  function sync(state) {
    if (disposed) return;
    snapshot = {...snapshot,...state};
    const active = !!snapshot.active;
    const wide = active && snapshot.mode===4;
    const overview = snapshot.overview;
    const signature = [snapshot.enabled,active,snapshot.available,snapshot.mode,overview,snapshot.windEnabled,snapshot.shell].join('|');
    if (signature !== uiSignature) {
      uiSignature = signature;
      toggle.textContent = '골디락스 영역 · '+(snapshot.enabled?'켜짐':'꺼짐');
      toggle.setAttribute('aria-pressed', String(!!snapshot.enabled));
      toggle.hidden = snapshot.available === false;
      panel.hidden = !active;
      labelLayer.hidden = !active;
      heading.hidden = !!wide;
      legendLine.hidden = !wide;
      inner.setAttribute('aria-pressed', String(wide && overview==='inner' && !snapshot.windEnabled));
      full.setAttribute('aria-pressed', String(wide && (overview==='full' || snapshot.windEnabled)));
      shell.setAttribute('aria-pressed', String(!!snapshot.shell));
      document.body.classList.toggle('hz-active', active);
      document.body.classList.toggle('hz-overview', wide);
      document.body.classList.toggle('hz-wind-combined', active && !!snapshot.windEnabled);
      // When switching from the wind-only explanation to shared tabs, close the
      // original disclosure so the app does not treat a hidden sheet as open.
      if (active && snapshot.windEnabled) {
        const windExplanation = document.getElementById('wind-explanation');
        if (windExplanation && !windExplanation.hidden) document.getElementById('wind-explanation-toggle')?.click();
      }
      if (!active) { clearNotice(); if (activeDialog?.open) activeDialog.close(); }
      if (legend.dialog.open) setLegendTab(tab);
      positionControls();
    }
    if (active) updateGauge(snapshot.reading);
    if ('notice' in state && state.notice !== previousNotice) {
      previousNotice = state.notice;
      const message = typeof state.notice === 'string' ? state.notice : state.notice?.message;
      if (message) showNotice(message); else clearNotice();
    }
  }

  on(toggle,'click',()=>onToggle?.(!snapshot.enabled));
  on(inner,'click',()=>onOverview?.('inner'));
  on(full,'click',()=>onOverview?.('full'));
  on(legendButton,'click',()=>{setLegendTab('hz'); openDialog(legend,legendButton);});
  on(rulerButton,'click',()=>{updateRuler(snapshot.reading); openDialog(ruler,rulerButton);});
  on(shell,'click',()=>onShell?.(!snapshot.shell));
  on(window,'resize',()=>{
    for (const label of labels.values()) { label.text = null; label.node.hidden = true; }
    positionControls();
  });
  const resize = new ResizeObserver(positionControls);
  for (const el of [panel,header,rail,document.getElementById('wind-controls'),document.getElementById('flight-course')].filter(Boolean)) resize.observe(el);
  // Keep the panel aligned when the other tool strip is folded.
  const bodyObserver = new MutationObserver(positionControls);
  bodyObserver.observe(document.body,{attributes:true,attributeFilter:['class']});
  sync(snapshot);

  return {
    sync, showNotice, clearNotice, setMapLabels, relayout:positionControls, getRects,
    isDialogOpen:()=>!!activeDialog?.open,
    closeDialog:()=>activeDialog?.close(),
    dispose() {
      if (disposed) return;
      disposed = true;
      clearTimeout(noticeTimer);
      events.abort(); resize.disconnect(); bodyObserver.disconnect();
      activeDialog?.close();
      legend.dialog.remove();
      ruler.dialog.remove();
      toggle.remove(); panel.remove(); labelLayer.remove();
      notice.remove();
      for (const cls of ['hz-active','hz-overview','hz-wind-combined']) document.body.classList.remove(cls);
    }
  };
}
