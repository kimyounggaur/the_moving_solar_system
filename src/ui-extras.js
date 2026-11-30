// UI 附加体验：字符解码 / 观测十字线 / 悬停预览 / 键盘操控 / 观测日志 / 系统罗盘
import * as THREE from 'three';

const GLYPHS = '01△▢▣◆◇#$%&*+=?';
let glyphState = 20260914;
function randGlyph() {
  glyphState = (Math.imul(glyphState, 1664525) + 1013904223) >>> 0;
  return GLYPHS[Math.floor((glyphState / 4294967296) * GLYPHS.length)];
}

/** 字符解码：乱码 → 逐位落定 */
export function decodeText(el, text, { duration = 320, reduceMotion = false } = {}) {
  if (!el) return;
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
    if (k < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

export function initExtras(api) {
  const { camera, controls, renderer, nodes, BODIES, ORDER, POEM, VIEW_NAMES, select, overview, onSelection, reduceMotion } = api;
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
  onSelection((cfg, preset) => {
    if (cfg) {
      decodeText(elName, cfg.cn, { reduceMotion });
      const poemEl = document.getElementById('body-description');
      decodeText(poemEl, POEM[cfg.id] || cfg.brief, { duration: 420, reduceMotion });
      obs(`${cfg.cn}에 초점${preset && preset !== 'default' ? ' · ' + (VIEW_NAMES[preset] || preset) : ''}`);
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
        ray.setFromCamera(m2, camera);
        const meshes = Object.values(nodes).map((n) => n.body).filter(Boolean);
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
    prev.innerHTML = `<b>${cfg.cn}</b><p>지름 ${cfg.dia}</p><p>${cfg.au !== '—' ? '태양과의 거리 ' + cfg.au : cfg.kind}</p><p class="poem">${POEM[cfg.id] || cfg.brief}</p>`;
    const r = b.getBoundingClientRect();
    prev.style.left = Math.min(innerWidth - 240, r.right + 14) + 'px';
    prev.style.top = Math.max(60, r.top - 6) + 'px';
    prev.classList.add('show');
  });
  list.addEventListener('pointerleave', () => prev.classList.remove('show'));

  /* ---------- 键盘全操控 ---------- */
  const help = document.createElement('div');
  help.id = 'kbd-help';
  help.innerHTML = `<h3>빠른 조작</h3><p>왼쪽·오른쪽 화살표: 이전·다음 천체<br>위·아래 화살표: 확대·축소<br>빈칸: 일시정지 · 숫자: 천체 바로 가기<br>알파벳 오: 전체 · 디: 자세히 · 에스: 설정 · 에이치: 도움말</p>`;
  document.getElementById('ui').appendChild(help);
  addEventListener('keydown', (e) => {
    if (e.target.matches('input, select, textarea')) return;
    const idx = ORDER.indexOf(api.getCurrent());
    switch (e.key) {
      case 'ArrowLeft': document.getElementById('previous').click(); break;
      case 'ArrowRight': document.getElementById('next').click(); break;
      case 'ArrowUp': dolly(0.85); e.preventDefault(); break;
      case 'ArrowDown': dolly(1.18); e.preventDefault(); break;
      case ' ': document.getElementById('pp').click(); e.preventDefault(); break;
      case 'o': case 'O': overview(); break;
      case 'd': case 'D': document.getElementById('details').click(); break;
      case 's': case 'S': document.getElementById('navSettings').click(); break;
      case 'h': case 'H': help.classList.toggle('show'); break;
      case 'Escape': help.classList.remove('show'); break;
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
