import { coachMenu } from './coach-mark.js';
import { installPanelSize } from './native-panel-size.js';
// UI 附加体验：字符解码 / 观测十字线 / 悬停预览 / 键盘操控 / 观测日志 / 系统罗盘
import * as THREE from 'three';

const DIRECTION_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const PILOT_KEYS = new Set([...DIRECTION_KEYS, 'Space', 'ShiftLeft', 'ShiftRight']);
const CONTROL_FOCUS = 'button, a, summary, input, select, textarea, [role="button"], [role="option"], [contenteditable="true"]';
// Native non-modal menu buttons and the two Kuiper navigation dialogs support
// immediate piloting. Editors nested inside them retain native arrow handling.
const DIRECTION_EDITORS = [
  'input, select, textarea, [contenteditable]:not([contenteditable="false"])',
  '[role="textbox"], [role="slider"], [role="spinbutton"], [role="combobox"], [role="listbox"]',
  '[role="menu"], [role="menubar"], [role="tree"], [role="grid"], [role="tablist"], [role="radiogroup"]',
  ':is(dialog,[role="dialog"],[role="alertdialog"]):not(#panel[aria-modal="false"],#kuiper-warp-dialog,#kuiper-navigation-map)',
].join(', ');
export function isManualDirectionKey(event) {
  return DIRECTION_KEYS.has(event.code) && !event.defaultPrevented && !event.isComposing && event.keyCode !== 229 &&
    !event.altKey && !event.ctrlKey && !event.metaKey && !event.target?.isContentEditable &&
    !event.target?.closest?.(DIRECTION_EDITORS);
}
export const viewDigit = (event) => event.code.match(/^Digit([1-4])$/)?.[1]
  || (/^Numpad[1-4]$/.test(event.code) && event.key.match(/^([1-4])$/)?.[1]);

export function createFlightKeyboard(now = () => performance.now()) {
  const down = new Set();
  let shiftAt = Infinity;
  let shiftUsed = false;
  function shiftDown() { return down.has('ShiftLeft') || down.has('ShiftRight'); }
  return {
    press(event) {
      if (event.shiftKey && viewDigit(event)) shiftUsed = true;
      if (!PILOT_KEYS.has(event.code)) return false;
      if (!event.repeat && !down.has(event.code)) {
        if (event.code.startsWith('Shift') && !shiftDown()) {
          shiftAt = now();
          shiftUsed = false;
        }
        down.add(event.code);
      }
      return true;
    },
    release(code) {
      down.delete(code);
      if (!shiftDown()) { shiftAt = Infinity; shiftUsed = false; }
    },
    clear() { down.clear(); shiftAt = Infinity; shiftUsed = false; },
    read() {
      return {
        forward: Number(down.has('ArrowUp')) - Number(down.has('ArrowDown')),
        turn: Number(down.has('ArrowRight')) - Number(down.has('ArrowLeft')),
        lift: Number(down.has('Space')) - Number(!shiftUsed && now() - shiftAt >= 160),
      };
    },
  };
}

const GLYPHS = '01△▢▣◆◇#$%&*+=?';
let glyphState = 20260914;
const decoding = new WeakMap();
function randGlyph() {
  glyphState = (Math.imul(glyphState, 1664525) + 1013904223) >>> 0;
  return GLYPHS[Math.floor((glyphState / 4294967296) * GLYPHS.length)];
}

/** 字符解码：乱码 → 逐位落定 */
export function decodeText(el, text, { duration = 320, reduceMotion = false } = {}) {
  if (!el) return;
  cancelAnimationFrame(decoding.get(el));
  decoding.delete(el);
  if (reduceMotion || el.textContent === text) { el.textContent = text; return; }
  const n = text.length;
  const t0 = performance.now();
  function tick(now) {
    const k = Math.min(1, (now - t0) / duration);
    let out = '';
    for (let i = 0; i < n; i++) {
      out += i / n < k ? text[i] : (text[i] === ' ' ? ' ' : randGlyph());
    }
    el.textContent = out;
    if (k < 1) decoding.set(el, requestAnimationFrame(tick));
    else decoding.delete(el);
  }
  decoding.set(el, requestAnimationFrame(tick));
}

export function attachCoachMenu(host, start) {
  const menu = coachMenu(start);
  if (menu) host.querySelector('.help-tabs').before(menu);
}

export function initExtras(api) {
  const { camera, activeCamera, getView, changeView, handleFlightKey, isInView,
    renderer, nodes, BODIES, ORDER, POEM, VIEW_NAMES, select, overview, onSelection, reduceMotion } = api;
  const dom = renderer.domElement;

  /* ---------- 观测日志 ---------- */
  const log = document.createElement('div');
  log.id = 'obslog';
  document.getElementById('ui').appendChild(log);
  function obs(msg) {
    const t = new Date();
    const hh = String(t.getHours()).padStart(2, '0');
    const mm = String(t.getMinutes()).padStart(2, '0');
    const ss = String(t.getSeconds()).padStart(2, '0');
    const line = document.createElement('div');
    line.textContent = `${hh}:${mm}:${ss} ${msg}`;
    log.prepend(line);
    while (log.children.length > 3) log.lastChild.remove();
  }
  obs('관측 장치가 준비됐습니다');

  /* ---------- 字符解码 + 切换日志 ---------- */
  const elName = document.getElementById('body-name');
  const poemEl = document.getElementById('body-description');
  const travelBar = document.getElementById('body-travel-bar');
  onSelection((cfg, preset) => {
    if (!cfg || !travelBar.hidden) {
      // syncUI owns the final live text during a remote observation.
      for (const el of [elName, poemEl]) {
        cancelAnimationFrame(decoding.get(el));
        decoding.delete(el);
      }
    }
    if (cfg) {
      if (travelBar.hidden) {
        decodeText(elName, cfg.cn, { reduceMotion });
        decodeText(poemEl, POEM[cfg.id] || cfg.brief, { duration: 420, reduceMotion });
      }
      const action = getView() >= 1 && getView() <= 3 ? '비행 목표' : '관측 초점';
      obs(`${action} · ${cfg.cn}${preset && preset !== 'default' ? ' · ' + (VIEW_NAMES[preset] || preset) : ''}`);
    } else {
      obs('전체 보기로 돌아왔습니다');
    }
  });

  /* ---------- 观测十字线 + 表面经纬读数 ---------- */
  const cross = document.createElement('div');
  cross.id = 'crosshair';
  cross.innerHTML = '<i></i><i></i>';
  const readout = document.createElement('div');
  readout.id = 'surf-readout';
  document.getElementById('ui').appendChild(cross);
  document.getElementById('ui').appendChild(readout);
  const ray = new THREE.Raycaster();
  const m2 = new THREE.Vector2();
  let lastHit = 0, pending = false;
  dom.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') { cross.style.display = 'none'; readout.style.display = 'none'; return; }
    cross.style.display = '';
    cross.style.left = e.clientX + 'px';
    cross.style.top = e.clientY + 'px';
    m2.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    if (performance.now() - lastHit > 120 && !pending) {
      pending = true;
      setTimeout(() => {
        lastHit = performance.now();
        pending = false;
        ray.setFromCamera(m2, activeCamera());
        const meshes = Object.values(nodes).map((n) => n.body).filter(isInView);
        const hit = ray.intersectObjects(meshes, false)[0];
        if (hit) {
          const id = hit.object.userData.bodyId;
          const cfg = BODIES.find((b) => b.id === id);
          const local = hit.object.worldToLocal(hit.point.clone());
          const lat = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(local.y / local.length(), -1, 1)));
          const lon = THREE.MathUtils.radToDeg(Math.atan2(local.z, local.x));
          readout.textContent = `위도 ${lat >= 0 ? '+' : ''}${lat.toFixed(1)}도 · 경도 ${lon >= 0 ? '+' : ''}${lon.toFixed(1)}도 · ${cfg ? cfg.cn : id}`;
          readout.style.display = '';
        } else {
          readout.style.display = 'none';
        }
      }, 120);
    }
  });
  dom.addEventListener('pointerleave', () => { cross.style.display = 'none'; readout.style.display = 'none'; });

  /* ---------- 目录悬停预览卡 ---------- */
  const prev = document.createElement('div');
  prev.id = 'hover-preview';
  document.getElementById('ui').appendChild(prev);
  const list = document.getElementById('planet-list');
  list.addEventListener('pointerover', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const cfg = BODIES.find((x) => x.id === b.dataset.id);
    if (!cfg) return;
    prev.innerHTML = `<b>${cfg.cn}</b><p>지름 ${cfg.dia}</p><p>${cfg.au && cfg.au !== '—' ? '태양과의 거리 ' + cfg.au : cfg.kind}</p><p class="poem">${POEM[cfg.id] || cfg.brief}</p>`;
    const r = b.getBoundingClientRect();
    prev.style.left = Math.min(innerWidth - 240, r.right + 14) + 'px';
    prev.style.top = Math.max(60, r.top - 6) + 'px';
    prev.classList.add('show');
  });
  list.addEventListener('pointerleave', () => prev.classList.remove('show'));

  /* ---------- 键盘全操控 ---------- */
  const help = document.createElement('div');
  help.id = 'kbd-help';
  help.hidden = true;
  help.setAttribute('role', 'region');
  help.setAttribute('aria-label', '조작법');
  const helpButton = document.getElementById('flight-help');
  help.innerHTML = `<header><h3>조작법</h3><button type="button" aria-label="조작법 닫기">닫기</button></header>
    <div role="tablist" aria-label="조작 장치" class="help-tabs">
      <button type="button" role="tab" id="help-keyboard-tab" aria-controls="help-keyboard">키보드·마우스</button>
      <button type="button" role="tab" id="help-touch-tab" aria-controls="help-touch">터치</button>
    </div>
    <section id="help-keyboard" role="tabpanel" aria-labelledby="help-keyboard-tab">
      <details open><summary>비행과 시점</summary>
        <p class="pilot-help">↑ ↓ 전진·후진 · ← → 좌회전·우회전<br>Space 상승 · Shift를 길게 눌러 하강<br>조종석에서는 휠로 확대하거나 축소해요.</p>
        <p class="observer-help"></p>
        <p>1 조종석 · 2 근거리 후방 · 3 원거리 후방 · 4 자유 관측</p>
        <p>비행 중 방향키를 누르면 비행 메뉴나 관측 시점에서 바로 조종으로 돌아와요. U는 기체에서 천체 표면까지의 모형 거리예요.</p>
      </details>
      <details><summary>천체 선택과 도구</summary>
        <p>Shift+1~4 태양·수성·금성·지구<br>5~0 화성·목성·토성·천왕성·해왕성·달</p>
        <p>명왕성과 카론은 천체 선택에서 고른 뒤 다른 관측 보기를 눌러요.</p>
        <p>O 태양계 전체 보기 · D 천체 자료 · S 화면·소리 설정 · H 조작법${document.getElementById('exploration-open')?.hidden ? '' : ' · I 장비로 관측하기'}</p>
      </details>
    </section>
    <section id="help-touch" role="tabpanel" aria-labelledby="help-touch-tab" hidden>
      <details open><summary>방향과 높이 조종</summary>
        <p>조종석과 후방 시점에서는 왼쪽 방향 패드로 전진·후진하고 좌우로 돌아요. 오른쪽 상승·하강을 누른 동안 높이가 바뀌어요.</p>
      </details>
      <details><summary>시점과 천체 관측</summary>
        <p>오른쪽 시점 버튼에서 네 가지 시점을 바꿔요. 조종석에서는 두 손가락을 벌리거나 모아서 확대·축소해요.</p>
        <p>상단의 천체 선택에서 관찰할 대상을 고르세요. 현재 천체 카드에서 관측 활동과 자료를 열 수 있어요.</p>
      </details>
    </section>`;
  document.getElementById('ui').appendChild(help);
  const helpClose = help.querySelector('header button');
  const tabs = [...help.querySelectorAll('[role="tab"]')];
  function selectHelpTab(current) {
    for (const tab of tabs) {
      const selected = tab === current;
      tab.tabIndex = selected ? 0 : -1;
      tab.setAttribute('aria-selected', String(selected));
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
    }
  }
  for (const tab of tabs) {
    tab.addEventListener('click', () => selectHelpTab(tab));
    tab.addEventListener('keydown', event => {
      const next = { ArrowLeft: tabs[1 - tabs.indexOf(tab)], ArrowRight: tabs[1 - tabs.indexOf(tab)], Home: tabs[0], End: tabs[1] }[event.key];
      if (!next) return;
      event.preventDefault();
      selectHelpTab(next);
      next.focus();
    });
  }
  selectHelpTab(tabs[matchMedia('(pointer: coarse)').matches ? 1 : 0]);
  installPanelSize(help, help.querySelector('header'));
  let helpReturnFocus;
  function showHelp(open) {
    if (open === !help.hidden) return;
    help.hidden = !open;
    help.classList.toggle('show', open);
    helpButton.setAttribute('aria-expanded', String(open));
    api.onHelpChange?.(open);
    if (open) {
      help.querySelector('.observer-help').innerHTML = getView()
        ? '↑ ↓ 전진·후진 · ← → 좌회전·우회전<br>방향키를 누르면 마지막 비행 시점으로 돌아가 바로 조종합니다.<br>드래그로 둘러보기 · Space 재생·정지'
        : '← → 이전·다음 천체 · ↑ ↓ 거리 확대·축소<br>드래그로 둘러보기 · Space 재생·정지';
      const menu = document.getElementById('native-menu');
      helpReturnFocus = menu?.contains(document.activeElement) ? menu.querySelector('summary') : document.activeElement;
      helpClose.focus({ preventScroll: true });
    } else if (helpReturnFocus?.isConnected && helpReturnFocus !== document.body) {
      helpReturnFocus.focus({ preventScroll: true });
    } else {
      document.getElementById('viewport').focus({ preventScroll: true });
    }
  }
  if (api.onCoach) attachCoachMenu(help, id => { showHelp(false); api.onCoach(id); });
  helpButton.onclick = () => showHelp(help.hidden);
  helpClose.onclick = () => showHelp(false);
  addEventListener('keydown', (e) => {
    if (api.isExplorationActive?.()) return;
    if (e.repeat && ['Enter', ' '].includes(e.key) && e.target.closest?.('button')) {
      e.preventDefault();
      return;
    }
    if (document.getElementById('intro') || e.defaultPrevented || e.isComposing || e.keyCode === 229 ||
        e.altKey || e.ctrlKey || e.metaKey || e.target.isContentEditable ||
        e.target.closest?.('input, select, textarea, [role="textbox"], [aria-modal="true"]')) return;
    if (e.key.toLowerCase() === 'h' || (e.key === 'Escape' && !help.hidden)) {
      if (!e.repeat) showHelp(help.hidden);
      e.preventDefault();
      return;
    }
    if (!help.hidden) return;
    const mode = getView();
    const pilot = mode >= 1 && mode <= 3;
    // Ship direction keys are handled before UI shortcuts, including when
    // the free observation camera or a menu was active. An unhandled arrow
    // must not fall through to the old free-camera zoom/body navigation.
    if (mode && DIRECTION_KEYS.has(e.code)) return;
    if (pilot && handleFlightKey?.(e)) {
      e.preventDefault();
      return;
    }
    if (pilot && (PILOT_KEYS.has(e.code) || ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key))) return;
    const digit = viewDigit(e);
    if (mode && digit) {
      const number = Number(digit);
      if (!e.repeat) {
        if (e.shiftKey) select(ORDER[number - 1]);
        else changeView(number);
      }
      e.preventDefault();
      return;
    }
    if (e.target.closest?.(CONTROL_FOCUS) && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) return;
    if (e.repeat && !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    switch (e.key) {
      case 'ArrowLeft': document.getElementById('previous').click(); break;
      case 'ArrowRight': document.getElementById('next').click(); break;
      case 'ArrowUp': case 'ArrowDown': {
        const factor = e.key === 'ArrowUp' ? 0.85 : 1.18;
        dolly(factor);
        e.preventDefault();
        break;
      }
      case ' ':
        if (e.target.closest?.('button, a, summary, [role="button"]')) return;
        document.getElementById('pp').click(); e.preventDefault(); break;
      case 'o': case 'O': overview(); break;
      case 'd': case 'D': document.getElementById('details').click(); break;
      case 's': case 'S': document.getElementById('navSettings').click(); break;
      default: {
        const n = parseInt(e.key, 10);
        if (!isNaN(n) && n >= 0 && n <= 9) {
          const i = n === 0 ? 9 : n - 1;
          if (i < ORDER.length) select(ORDER[i]);
        }
      }
    }
  });
  function dolly(f) {
    if (api.dollyFocus?.(f)) return;
    const cur = api.getCurrent();
    if (!cur) {
      camera.position.multiplyScalar(f);
      return;
    }
    const n = nodes[cur];
    const p = n.body.getWorldPosition(new THREE.Vector3());
    const off = camera.position.clone().sub(p).multiplyScalar(f);
    camera.position.copy(p.clone().add(off));
  }

}
