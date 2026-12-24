import { createDescent, advance, speedBand, recommended, gravity, approach, sky, MOON, siteSky, canDeploy, deployParachute, dangerSpeed } from './landing-core.js';
import { createLandingScene, createPlanetLandingScene } from './landing-scene.js';
import { attachGear } from './landing-gear.js';
import { snapshot, dissolve, qualityMonitor } from './landing-transition.js';
import { createSurface } from './landing-surface.js';
import { recordLanding } from './landing-journal.ts';
import './landing.css';

function guidance(state, band) {
  if (state.safety === 'bounce') return '너무 빠르게 닿아 튕겨 나갔어요. 처음 위치에서 다시 시도합니다.';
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
  const target = state.stage === 'chute' ? state.card.chuteSpeed : recommended(state.height, state.card);
  const danger = dangerSpeed(state);
  const max = Math.max(5, target + 4, danger * 1.25, state.speed);
  const bar = ui('bar');
  bar.style.setProperty('--good', 100 * Math.min(danger, target + 1) / max + '%');
  bar.style.setProperty('--danger', 100 * danger / max + '%');
  bar.style.setProperty('--speed', 100 * Math.max(0, state.speed) / max + '%');
  ui('alt').textContent = state.height.toFixed(1);
  ui('rate').textContent = Math.abs(state.speed).toFixed(2);
  ui('rate').dataset.band = band;
  ui('direction').textContent = state.card.mode === 'dock' ? (state.speed < 0 ? '멀어지는 속도' : '다가가는 속도') : state.speed < 0 ? '상승 속도' : '하강 속도';
  ui('target').textContent = target.toFixed(1);
  const hint = state.safety ? guidance(state, band) : state.stage === 'chute' ? '안전 범위가 되면 낙하산을 펴세요.' : state.stage === 'dock' ? '천천히 다가가 닿을 때 초속 0.3 m 이하로 줄이세요.' : state.stage === 'coast' ? '낙하산으로 천천히 내려갑니다.' : guidance(state, band);
  if (hint !== ui('hint').textContent) ui('hint').textContent = hint;
  ui('thrust').classList.toggle('burn', state.power > .05);
  ui('thrust').disabled = !!state.safety || state.card.thrust === 0;
  const chute = ui('chute');
  if (chute) { chute.hidden = state.stage !== 'chute'; chute.disabled = !canDeploy(state); }
  const forward = ui('forward');
  if (forward) forward.disabled = !!state.safety;
}

const instrument = `
  <div class="ld-instruments">
  <section class="ld-panel ld-meter">
    <div class="ld-label">고요의 바다 · 강하</div>
    <div><span id="landing-distance-label">고도</span> <strong id="landing-alt"></strong> m</div>
    <div><span id="landing-direction">하강 속도</span> <strong id="landing-rate"></strong> m/s</div>
    <div id="landing-bar" aria-hidden="true"></div>
    <small>권장 <b id="landing-target"></b> m/s · 중력 ${gravity().toFixed(2)} m/s²</small>
  </section>
  <p id="landing-hint" class="ld-panel" role="status"></p>
  </div>
  <button id="landing-auto">자동 착륙</button>
  <button id="landing-thrust" aria-keyshortcuts="Space ArrowUp">↑ 분사</button>
`;

const verdict = state => (state.result === 'soft' ? '부드러운 ' : '거친 ') + (state.card.mode === 'dock' ? '접안' : '착륙');

function resultCard(state, card) {
  return `<section class="ld-panel ld-result">
    <div class="ld-label">${card.name} · ${card.site}</div>
    <small>하늘과 수치는 계산값 · 지형은 모형</small>
    <h2>${verdict(state)}</h2>
    <dl><div><dt>닿은 속도</dt><dd>${state.speed.toFixed(2)} m/s</dd></div>
      <div><dt>강하 시간</dt><dd>${state.elapsed.toFixed(1)}초</dd></div></dl>
    <p>${state.usedAuto ? '자동 착륙 사용' : '직접 조종'}${state.rescues ? ' · 안전 장치 도움 ' + state.rescues + '회' : ''}</p>
    ${card.id === 'moon' ? `<p><a href="${MOON.gearSource}" target="_blank" rel="noopener">공개 관측 자료 ↗</a> 아폴로 착륙선 다리는 초속 3.05 m의 수직 속도를 견디도록 설계됐어요.</p>` : ''}
    ${card.mode === 'dock' ? `<p>고정 장치로 표면을 붙잡았어요. 탈출 속도는 약 ${siteSky(card).escapeSpeed.toFixed(1)} m/s예요.</p>` : ''}
    ${card.mode === 'atmosphere' ? `<p>교육용 모형의 종단 속도: 낙하산 없이 ${card.terminalSpeed.toFixed(1)} m/s → 낙하산 전개 후 ${card.parachuteSpeed.toFixed(1)} m/s</p>` : ''}
    <button id="landing-look" class="ld-primary">둘러보기</button>
    <button id="landing-retry">한 번 더 내려 보기</button>
  </section>`;
}

export async function runLanding(options) {
  const { renderer, reduced, audio } = options;
  const card = options.card || MOON;
  const site = siteSky(card);
  const canvas = renderer?.domElement;
  // Freeze the chosen DPR for this landing. Standalone callers keep their fallback.
  if (renderer && options.qualityLevel >= 3) renderer.setPixelRatio(renderer.getPixelRatio() * .66);
  const sample = renderer && options.qualityLevel == null && qualityMonitor(renderer, matchMedia('(pointer: coarse)').matches);
  let scene, first = options.first;
  const dialog = document.createElement('dialog');
  dialog.id = 'landing';
  dialog.setAttribute('aria-label', `${card.name} · ${card.site}`);
  dialog.style.setProperty('--ld-ground', card.ground?.base || '#494953');
  dialog.style.setProperty('--ld-sky', card.atmosphere?.sky?.top || '#080d1b');
  dialog.innerHTML = `<div class="ld-stage"></div>
    <div class="ld-tools"><button id="landing-sound" hidden></button><button id="landing-exit">비행 복귀</button></div>`;
  const stage = dialog.firstElementChild;
  const ui = key => dialog.querySelector('#landing-' + key);
  let resolveDone, finished = false;
  const done = new Promise(resolve => { resolveDone = resolve; });
  function finish() {
    if (finished) return;
    finished = true;
    resolveDone(scene && view.phase && !reduced && !renderer.getContext().isContextLost() ? capture() : null);
  }
  function capture() {
    scene.render(view);
    return snapshot(canvas);
  }
  const controller = new AbortController();
  const events = { signal: controller.signal };
  const held = new Set();
  let state, previous, frameId, pointer, surface, landing, unsubscribe;
  const view = { phase: '', time: 0, height: 0, power: 0, reduced,
    yaw: 285, pitch: 2.7, panel: null, panelTime: 0, dropTime: -1 };

  function flat() {
    if (dialog.dataset.flat === 'true') return;
    dialog.dataset.flat = 'true';
    first?.remove();
    first = null;
    scene?.dispose();
    scene = null;
    audio?.setThrust({});
    view.power = 0;
    ui('exit').textContent = renderer ? '비행 복귀' : '닫기';
    const root = import.meta.env.BASE_URL + 'assets/landing/';
    if (card.id === 'moon') dialog.insertAdjacentHTML('afterbegin', `<picture class="ld-poster">
      <source media="(orientation:portrait)" srcset="${root}poster-p.jpg">
      <img src="${root}poster-l.jpg" alt="고요의 바다 회색 평원에 착륙 다리를 펴고 서 있는 우주선">
    </picture>`);
    if (!view.phase) enter(card.id === 'moon' ? 'surface' : reduced ? 'descent' : 'approach');
    else if (view.phase === 'surface') enter('surface');
  }

  function transition(phase) {
    if (scene && !reduced) {
      first?.remove();
      first = capture();
    }
    enter(phase);
  }

  function enter(phase) {
    surface?.dispose();
    surface = null;
    stage.inert = false;
    dialog.dataset.panel = '';
    view.panel = null;
    held.clear();
    pointer = null;
    view.phase = dialog.dataset.phase = phase;
    view.time = 0;
    stage.replaceChildren();
    if (phase === 'approach' || phase === 'departure' || phase === 'takeoff') {
      const inbound = phase === 'approach';
      stage.innerHTML = `<div class="ld-panel ld-path">
        <div class="ld-label">${inbound ? `${card.name} · ${card.site}` : `${card.name} 궤도로 복귀`}</div>
        <strong id="landing-height"></strong>
        ${inbound ? `<p>${card.mode === 'probe' ? '탐사정을 우주선에서 분리합니다.' : card.mode === 'dock' ? '접안 표면으로 천천히 접근합니다.' : '착륙지의 아침에 맞춰 갑니다.'}<br>하늘과 수치는 계산값 · 지형은 모형</p>` : ''}
        </div>${inbound ? `<div id="landing-pin">◇ ${card.site}</div>` : ''}
        <button id="landing-skip">건너뛰기</button>`;
      ui('skip').onclick = () => inbound ? transition('descent') : finish();
    } else if (phase === 'descent') {
      state = createDescent({ auto: view.reduced, card });
      view.height = state.height;
      view.parachute = false;
      view.power = 0;
      stage.innerHTML = instrument;
      stage.querySelector('.ld-label').textContent = `${card.name} · ${card.method}`;
      if (card.mode === 'probe') ui('distance-label').textContent = '1 bar까지';
      stage.querySelector('.ld-meter small').innerHTML = `권장 <b id="landing-target"></b> m/s · 중력 ${gravity(0,card).toFixed(2)} m/s²`;
      if (card.mode === 'atmosphere' || card.mode === 'probe') {
        stage.insertAdjacentHTML('beforeend', '<button id="landing-chute" class="ld-primary">낙하산 펴기</button>');
        ui('chute').onclick = () => deployParachute(state);
      }
      if (card.mode === 'dock') {
        ui('distance-label').textContent = '남은 거리';
        stage.insertAdjacentHTML('beforeend', '<button id="landing-forward" aria-keyshortcuts="ArrowRight">다가가기</button>');
        const forward = ui('forward');
        forward.onpointerdown = event => { forward.setPointerCapture(event.pointerId); automatic(false); held.add('forward'); };
        forward.onpointerup = forward.onpointercancel = forward.onlostpointercapture = () => held.delete('forward');
        ui('thrust').textContent = '줄이기';
      }
      if (card.thrust === 0) ui('thrust').hidden = true;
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
    } else if (phase === 'touchdown') {
      audio?.playCue('landing-touchdown');
      landing = recordLanding(state, card).catch(() => ({ id: '', saved: false }));
    } else if (phase === 'result') {
      stage.innerHTML = resultCard(state, card);
      const receipt = document.createElement('small');
      receipt.setAttribute('role', 'status');
      ui('look').before(receipt);
      landing.then(({id, saved}) => {
        receipt.textContent = saved ? '관측일지에 기록했어요.' :
          id ? '이번 접속에서만 기록을 볼 수 있어요.' : '관측일지에 기록하지 못했어요.';
      });
      if (options.onDeploy) {
        const deploy = document.createElement('button');
        deploy.id = 'landing-deploy';
        deploy.textContent = '탐사선 내보내기';
        deploy.onclick = () => { options.onDeploy({card, state, kind:'surface'}); finish(); };
        ui('look').after(deploy);
      }
      ui('retry').onclick = () => enter('descent');
      ui('look').onclick = () => enter('surface');
    } else if (phase === 'surface') {
      stage.innerHTML = `<div class="ld-panel ld-site"><b>${card.name} · ${card.site}</b><br>땅 모양은 모형</div>
        ${scene ? '' : `<section class="ld-panel ld-numbers"><b>착륙지 그림 · 물리식 계산</b>
          <p>${card.name} 중력 ${gravity(0,card).toFixed(2)} m/s² · 지평선 ${(site.horizon || 0).toFixed(2)} km</p>
          <p>하늘 천체 지름 ${(site.diameter || 0).toFixed(2)}° · 2 m 낙하 ${(site.dropTime || site.moonDrop).toFixed(2)}초</p></section>`}
        <nav class="ld-actions"></nav>`;
      surface = createSurface({ dialog, stage, ui, view, scene, canvas, audio, landing, state, card,
        deploy: options.onDeploy && state?.result ? () => { options.onDeploy({card,state,kind:'surface'}); finish(); } : undefined,
        takeoff: () => reduced || !scene ? finish() : enter('takeoff') });
    }
    const focus = stage.querySelector('button');
    if (focus) focus.focus({ preventScroll: true });
  }

  function automatic(value) {
    state.auto = value;
    if (value) held.clear();
    dialog.dataset.auto = String(value);
    ui('auto').setAttribute('aria-pressed', String(value));
    ui('auto').textContent = value ? '직접 조종' : state.card.mode === 'dock' ? '자동 접안' : state.card.mode === 'probe' ? '자동 강하' : '자동 착륙';
  }

  function key(event) {
    event.stopPropagation();
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const { code } = event;
    if (event.type === 'keyup') { held.delete(code); if (code==='ArrowRight' && card.mode==='dock' && view.phase==='descent') held.delete('forward'); return; }
    if (code === 'Escape') {
      event.preventDefault();
      if (!event.repeat) dismiss();
    } else if (view.phase === 'descent') {
      if (code === 'KeyA' && !event.repeat) automatic(!state.auto);
      if (card.mode === 'dock' && code === 'ArrowRight') { event.preventDefault(); if (!event.repeat && !state.safety) { automatic(false); held.add('forward'); } }
      if ((code === 'Space' || code === 'ArrowUp') && event.target !== ui('chute')) {
        event.preventDefault();
        if (!event.repeat && !state.safety) { held.add(code); automatic(false); }
      }
    } else if (view.phase === 'surface' && !view.panel && code.startsWith('Arrow')) {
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
    if (view.phase === 'approach' || view.phase === 'departure') {
      const inbound = view.phase === 'approach';
      const u = inbound ? view.time / 7 : 1 - view.time / 3.6;
      const { heightKm } = approach(u, card);
      ui('height').textContent = '고도 ' + heightKm.toFixed(heightKm < 10 ? 1 : 0) + ' km';
      if (inbound && u >= 1) transition('descent');
      if (!inbound && u <= 0) finish();
    } else if (view.phase === 'takeoff') {
      // Integral of a linear 0.12 s ignition ramp followed by full thrust.
      const t = view.time, r = .12;
      if(card.id !== 'moon') {
        // A short illustrative departure, not an escape-velocity simulation.
        view.height = 80 * Math.min(1,(t/3)**2);
        ui('height').textContent = (card.mode==='dock'?'표면에서 분리 ':'이륙 ') + view.height.toFixed(1)+' m';
        if(t>=3) transition('departure');
        return;
      }
      const impulse = t < r ? t ** 3 / (6 * r) : (t * t - r * t + r * r / 3) / 2;
      view.power = Math.min(1, t / r);
      view.height = Math.max(0, MOON.thrust * impulse - gravity() * t * t / 2);
      ui('height').textContent = '고도 ' + view.height.toFixed(1) + ' m';
      if (view.height >= 80) transition('departure');
    } else if (view.phase === 'descent') {
      const before = state.rescues;
      advance(state, dt, {burn: [...held].some(x => x !== 'forward'), approach: held.has('forward')});
      if (state.rescues > before) audio?.playCue('landing-warning');
      view.height = state.height;
      view.parachute = state.parachute;
      view.power = state.power;
      if (state.safety) held.clear();
      if (state.result === 'released') { options.onDeploy?.({card, state, kind:'gas-probe'}); finish(); }
      else if (state.result) enter('touchdown');
      else meter(ui, state);
    } else if (view.phase === 'touchdown' && view.time >= 1.15) {
      enter('result');
    } else if (view.phase === 'surface') {
      if (view.panel) { view.panelTime += dt; held.clear(); return; }
      turn(65 * dt * (held.has('ArrowRight') - held.has('ArrowLeft')),
        65 * dt * (held.has('ArrowUp') - held.has('ArrowDown')));
    }
  }

  function landingFrame(now) {
    if (!document.hidden) {
      const gap = previous == null ? 0 : Math.max(0, now - previous);
      previous = now;
      const dt = Math.min(.05, gap / 1000);
      update(dt);
      if (finished) return;
      let points;
      if (scene) {
        if (sample) sample(gap);
        points = scene.render(view);
        if (first) {
          dissolve(first, dialog);
          first = null;
        }
        if (view.phase === 'approach') {
          ui('pin').style.left = Math.max(76, Math.min(innerWidth - 76, points.site.x)) + 'px';
          ui('pin').style.top = Math.max(124, Math.min(innerHeight - 76, points.site.y)) + 'px';
        }
      }
      surface?.update(dt, points);
      audio?.setThrust({ mode: 2, lift: view.phase === 'departure' ? 0 : view.power,
        forward: ['approach', 'departure'].includes(view.phase) ? .6 : 0 });
    }
    frameId = requestAnimationFrame(landingFrame);
  }

  function release() { held.clear(); pointer = null; previous = null; }
  function dismiss() {
    if (view.panel) surface.close();
    else finish();
  }
  try {
    document.body.append(dialog);
    dialog.showModal();
    if (first) dialog.prepend(first);
    dialog.oncancel = event => { event.preventDefault(); dismiss(); };
    ui('exit').onclick = finish;
    if (audio) {
      const sound = ui('sound');
      sound.hidden = false;
      unsubscribe = audio.subscribe(() => {
        sound.textContent = audio.settings.enabled ? '소리 켜짐' : '소리 꺼짐';
        sound.setAttribute('aria-pressed', String(audio.settings.enabled));
      });
      sound.onclick = () => {
        audio.setEnabled(!audio.settings.enabled);
        if (audio.settings.enabled) void audio.unlockFromGesture();
      };
      if (!document.hidden) void audio.resume();
    }
    window.addEventListener('keydown', key, { ...events, capture: true });
    window.addEventListener('keyup', key, { ...events, capture: true });
    window.addEventListener('blur', release, events);
    function visibility() {
      release();
      if (document.hidden) audio?.suspend();
      else audio?.resume();
    }
    document.addEventListener('visibilitychange', visibility, events);
    window.addEventListener('pageshow', visibility, events);
    dialog.onpointerdown = event => {
      if (view.phase !== 'surface' || !scene || view.panel || event.target.closest('button, a, .ld-panel')) return;
      dialog.setPointerCapture(event.pointerId);
      pointer = event;
    };
    dialog.onpointermove = event => {
      if (pointer?.pointerId !== event.pointerId) return;
      turn((pointer.clientX - event.clientX) * .2, (event.clientY - pointer.clientY) * .2);
      pointer = event;
    };
    dialog.onlostpointercapture = () => { pointer = null; };
    canvas?.addEventListener('webglcontextlost', flat, events);
    if (card.mode === 'probe') { dialog.dataset.flat = 'true'; enter(reduced ? 'descent' : 'approach'); }
    else if (!renderer || renderer.getContext().isContextLost()) flat();
    else {
      scene = card.id === 'moon' ? createLandingScene({ ...options, gearFactory: attachGear }) : createPlanetLandingScene({ ...options, card });
      // A slow gear download must not trap a pilot behind the previous frame.
      let timer;
      try {
        await Promise.race([done, scene.ready, new Promise(resolve => { timer = setTimeout(resolve, 4000); })]);
      } finally { clearTimeout(timer); }
      if (finished) return null;
      if (scene) enter(reduced ? 'descent' : 'approach');
    }
    frameId = requestAnimationFrame(landingFrame);
    return await done;
  } finally {
    cancelAnimationFrame(frameId);
    controller.abort();
    audio?.setThrust({});
    unsubscribe?.();
    surface?.dispose();
    dialog.close();
    dialog.remove();
    scene?.dispose();
  }
}
