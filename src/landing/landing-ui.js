import { createDescent, advance, speedBand, recommended, gravity, MOON } from './landing-core.js';
import { createLandingScene } from './landing-scene.js';
import './landing.css';

function guidance(state, band) {
  if (state.safety === 'brake') return '너무 빨라요! 안전 장치가 대신 분사합니다.';
  if (state.safety === 'rise') return '다시 떠오릅니다. 30 m에서 한 번 더!';
  if (state.auto) return '자동 착륙 중 · 권장 속도에 맞추고 있어요.';
  if (band === 'red') return '지금 분사!';
  if (band === 'yellow') return '조금 빨라요. 분사해서 줄이세요.';
  if (state.speed < 0) return '올라가고 있어요. 분사 버튼에서 손을 떼세요.';
  if (state.height < 25) return '좋아요. 닿을 때 초속 2 m 이하로!';
  if (state.rescues >= 2) return '어려우면 [자동 착륙]을 눌러 보세요.';
  return '분사를 길게 누르면 속도가 줄어요.';
}

function meter(ui, state) {
  const band = speedBand(state);
  const target = recommended(state.height);
  const danger = Math.min(state.height < 12 ? 2.5 : Infinity,
    .75 * Math.sqrt(MOON.soft ** 2 + 2 * (MOON.thrust - gravity(state.height)) * state.height));
  const max = Math.max(5, target + 4, danger * 1.25, state.speed);
  const bar = ui('bar');
  bar.style.setProperty('--good', 100 * Math.min(danger, target + 1) / max + '%');
  bar.style.setProperty('--danger', 100 * danger / max + '%');
  bar.style.setProperty('--speed', 100 * Math.max(0, state.speed) / max + '%');
  ui('alt').textContent = state.height.toFixed(1);
  ui('rate').textContent = Math.abs(state.speed).toFixed(2);
  ui('rate').dataset.band = band;
  ui('direction').textContent = state.speed < 0 ? '상승 속도' : '하강 속도';
  ui('target').textContent = target.toFixed(1);
  const hint = guidance(state, band);
  if (hint !== ui('hint').textContent) ui('hint').textContent = hint;
  ui('thrust').classList.toggle('burn', state.power > .05);
  ui('thrust').disabled = !!state.safety;
}

const instrument = `
  <div class="ld-instruments">
  <section class="ld-panel ld-meter">
    <div class="ld-label">고요의 바다 · 강하</div>
    <div>고도 <strong id="landing-alt"></strong> m</div>
    <div><span id="landing-direction">하강 속도</span> <strong id="landing-rate"></strong> m/s</div>
    <div id="landing-bar" aria-hidden="true"></div>
    <small>권장 <b id="landing-target"></b> m/s · 중력 ${gravity().toFixed(2)} m/s²</small>
  </section>
  <p id="landing-hint" class="ld-panel" role="status"></p>
  </div>
  <button id="landing-auto">자동 착륙</button>
  <button id="landing-thrust" aria-keyshortcuts="Space ArrowUp">↑ 분사</button>
`;

const verdict = state => state.result === 'soft' ? '부드러운 착륙' : '거친 착륙';

function resultCard(state) {
  return `<section class="ld-panel ld-result">
    <div class="ld-label">달 · 고요의 바다</div>
    <h2>${verdict(state)}</h2>
    <dl><div><dt>닿은 속도</dt><dd>${state.speed.toFixed(2)} m/s</dd></div>
      <div><dt>강하 시간</dt><dd>${state.elapsed.toFixed(1)}초</dd></div></dl>
    <p>${state.usedAuto ? '자동 착륙 사용' : '직접 조종'}${state.rescues ? ' · 안전 장치 도움 ' + state.rescues + '회' : ''}</p>
    <p><a href="${MOON.gearSource}" target="_blank" rel="noopener">공개 관측 자료 ↗</a> 아폴로 착륙선 다리는 초속 3.05 m의 수직 속도를 견디도록 설계됐어요.</p>
    <button id="landing-look" class="ld-primary">둘러보기</button>
    <button id="landing-retry">한 번 더 내려 보기</button>
  </section>`;
}

export async function runLanding(options) {
  const scene = createLandingScene(options);
  const dialog = document.createElement('dialog');
  dialog.id = 'landing';
  dialog.setAttribute('aria-label', '달 착륙 · 고요의 바다');
  dialog.innerHTML = `<div class="ld-stage"></div>
    <div class="ld-tools"><button id="landing-exit">비행 복귀</button></div>`;
  const stage = dialog.firstElementChild;
  const ui = key => dialog.querySelector('#landing-' + key);
  let finish;
  const done = new Promise(resolve => { finish = resolve; });
  const controller = new AbortController();
  const events = { signal: controller.signal };
  const held = new Set();
  let state, previous, frameId, pointer;
  const view = { phase: '', time: 0, height: 0, power: 0, reduced: false,
    yaw: 285, pitch: 2.7, panel: null, panelTime: 0, dropTime: -1 };

  function enter(phase) {
    held.clear();
    pointer = null;
    view.phase = dialog.dataset.phase = phase;
    view.time = 0;
    stage.replaceChildren();
    if (phase === 'descent') {
      state = createDescent({ auto: view.reduced });
      view.height = state.height;
      stage.innerHTML = instrument;
      const thrust = ui('thrust');
      thrust.onpointerdown = event => {
        if (event.button !== 0 || state.safety) return;
        thrust.setPointerCapture(event.pointerId);
        held.add(event.pointerId);
        automatic(false);
      };
      thrust.onlostpointercapture = thrust.onpointerup = thrust.onpointercancel = event => held.delete(event.pointerId);
      thrust.oncontextmenu = event => event.preventDefault();
      ui('auto').onclick = () => automatic(!state.auto);
      automatic(state.auto);
      meter(ui, state);
    } else if (phase === 'result') {
      stage.innerHTML = resultCard(state);
      ui('retry').onclick = () => enter('descent');
      ui('look').onclick = () => enter('surface');
    } else if (phase === 'surface') {
      stage.innerHTML = `<div class="ld-panel ld-site"><b>달 · 고요의 바다</b><br>땅 모양은 모형</div>
        <nav class="ld-actions"><button id="landing-takeoff" class="ld-primary">이륙</button></nav>`;
      ui('takeoff').onclick = finish;
    }
    const focus = stage.querySelector('button');
    if (focus) focus.focus({ preventScroll: true });
  }

  function automatic(value) {
    state.auto = value;
    if (value) held.clear();
    dialog.dataset.auto = String(value);
    ui('auto').setAttribute('aria-pressed', String(value));
    ui('auto').textContent = value ? '직접 조종' : '자동 착륙';
  }

  function key(event) {
    event.stopPropagation();
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const { code } = event;
    if (event.type === 'keyup') { held.delete(code); return; }
    if (code === 'Escape') {
      event.preventDefault();
      if (!event.repeat) finish();
    } else if (view.phase === 'descent') {
      if (code === 'KeyA' && !event.repeat) automatic(!state.auto);
      if (code === 'Space' || code === 'ArrowUp') {
        event.preventDefault();
        if (!event.repeat && !state.safety) { held.add(code); automatic(false); }
      }
    } else if (view.phase === 'surface' && code.startsWith('Arrow')) {
      event.preventDefault();
      held.add(code);
    }
  }

  function turn(dx, dy) {
    view.yaw = (view.yaw + dx + 360) % 360;
    view.pitch = Math.max(-85, Math.min(89, view.pitch + dy));
  }

  function update(dt) {
    view.time += dt;
    if (view.phase === 'descent') {
      advance(state, dt, held.size > 0);
      view.height = state.height;
      view.power = state.power;
      if (state.safety) held.clear();
      if (state.result) enter('touchdown');
      else meter(ui, state);
    } else if (view.phase === 'touchdown' && view.time >= 1.15) {
      enter('result');
    } else if (view.phase === 'surface') {
      turn(65 * dt * (held.has('ArrowRight') - held.has('ArrowLeft')),
        65 * dt * (held.has('ArrowUp') - held.has('ArrowDown')));
    }
  }

  function landingFrame(now) {
    if (!document.hidden) {
      const dt = previous == null ? 0 : Math.max(0, Math.min(.05, (now - previous) / 1000));
      previous = now;
      update(dt);
      scene.render(view);
    }
    frameId = requestAnimationFrame(landingFrame);
  }

  function release() { held.clear(); pointer = null; previous = null; }
  try {
    document.body.append(dialog);
    dialog.showModal();
    dialog.oncancel = event => { event.preventDefault(); finish(); };
    ui('exit').onclick = finish;
    window.addEventListener('keydown', key, { ...events, capture: true });
    window.addEventListener('keyup', key, { ...events, capture: true });
    window.addEventListener('blur', release, events);
    document.addEventListener('visibilitychange', release, events);
    dialog.onpointerdown = event => {
      if (view.phase !== 'surface' || event.target.closest('button, a, .ld-panel')) return;
      dialog.setPointerCapture(event.pointerId);
      pointer = event;
    };
    dialog.onpointermove = event => {
      if (pointer?.pointerId !== event.pointerId) return;
      turn((pointer.clientX - event.clientX) * .2, (event.clientY - pointer.clientY) * .2);
      pointer = event;
    };
    dialog.onlostpointercapture = () => { pointer = null; };
    enter('descent');
    frameId = requestAnimationFrame(landingFrame);
    await done;
  } finally {
    cancelAnimationFrame(frameId);
    controller.abort();
    dialog.close();
    dialog.remove();
    scene.dispose();
  }
}
