import { surfaceArrival } from './remaster/arrival.js';
import { createDescent, advance, speedBand, recommended, gravity, approach, sky, MOON, siteSky, canDeploy, deployParachute, dangerSpeed, sampleMotion } from './landing-core.js';
import { sampleApproach, samplePathFrame } from './motion/path.js';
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
  if (state.auto) return `자동 ${state.card.mode === 'dock' ? '접안' : state.card.mode === 'probe' ? '강하' : '착륙'} 중 · 권장 속도에 맞추고 있어요.`;
  if (band === 'red') return '지금 분사!';
  if (band === 'yellow') return '조금 빨라요. 분사해서 줄이세요.';
  if (state.speed < 0) return '올라가고 있어요. 분사 버튼에서 손을 떼세요.';
  if (state.height < 25) return `좋아요. 닿을 때 초속 ${state.card.soft} m 이하로!`;
  if (state.rescues >= 2) return '어려우면 [자동 착륙]을 눌러 보세요.';
  return '분사를 길게 누르면 속도가 줄어요. 자동으로 한 번 보고 직접 해 보세요.';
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
  const hint = state.safety ? guidance(state, band) : state.stage === 'chute' ? '안전 범위가 되면 낙하산을 펴세요.' : state.stage === 'dock' ? (state.auto ? '자동 접안 중 · 권장 속도에 맞추고 있어요.' : '천천히 다가가 닿을 때 초속 0.3 m 이하로 줄이세요.') : state.stage === 'coast' ? '낙하산으로 천천히 내려갑니다.' : guidance(state, band);
  if (hint !== ui('hint').textContent) ui('hint').textContent = hint;
  ui('thrust').classList.toggle('burn', state.card.mode === 'dock' ? state.dockCommand < 0 : state.power > .05);
  ui('thrust').disabled = !!state.safety || state.card.thrust === 0;
  const chute = ui('chute');
  if (chute) { chute.hidden = state.stage !== 'chute'; chute.disabled = !canDeploy(state); }
  const forward = ui('forward');
  if (forward) { forward.disabled = !!state.safety; forward.classList.toggle('burn', state.dockCommand > 0); }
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

function resultCard(state, card, terrainLabel) {
  return `<section class="ld-panel ld-result">
    <div class="ld-label">${card.name} · ${card.site}</div>
    <small>하늘과 수치는 계산값 · ${terrainLabel}</small>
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

const shotNames = ['전방 보기', '가까운 후방', '먼 후방', '자유 시점', '착륙 장치', '자동 연출'];
const pathShots = [2, 3, 4, 6];
const allShots = [1, 2, 3, 4, 5, 6];
const clamp01 = x => Math.max(0, Math.min(1, x));

export async function runLanding(options) {
  const { renderer, reduced, audio } = options;
  const card = options.card || MOON;
  const posterOnly = options.posterOnly === true && !renderer && card.id === 'moon';
  const origin = options.origin === 'observation' ? 'observation' : 'flight';
  const returnLabel = posterOnly ? '닫기' : origin === 'observation' ? '관측 복귀' : '비행 복귀';
  const site = siteSky(card);
  const canvas = renderer?.domElement;
  // Freeze the chosen DPR for this landing. Standalone callers keep their fallback.
  if (renderer && options.qualityLevel >= 3) renderer.setPixelRatio(renderer.getPixelRatio() * .66);
  const sample = renderer && options.qualityLevel == null && qualityMonitor(renderer, matchMedia('(pointer: coarse)').matches);
  let scene, first = options.first;
  const dialog = document.createElement('dialog');
  dialog.id = 'landing';
  dialog.dataset.mode = card.mode;
  dialog.dataset.body = card.id;
  dialog.dataset.panel = '';
  dialog.dataset.origin = origin;
  const {remaster}=options;
  const ground=remaster?.ground;
  const terrainLabel=card.mode==='probe'?'대기 강하 모형':ground?.provenance.label??'지형은 교육용 모형';
  Object.assign(dialog.dataset,{site:card.siteId,assetTier:remaster?.tier??'basic',
    terrainVersion:ground?.snapshot.terrainVersion??'',evidence:ground?.snapshot.evidence??(card.mode==='probe'?'atmosphere':'education'),
    fallbackReason:remaster?remaster.missing.join(','):'basic'});
  let drawnCount=0, cockpitReady=false;
  const evidenceLabel=ground?.snapshot.evidence==='mixed'?
    (card.mode==='dock'?'관측 형상 · 교육용 접안면':'관측 고도 · 교육용 세부 지형'):card.mode==='probe'?'교육용 대기 모형':'교육용 지형';
  dialog.setAttribute('aria-label', `${card.name} · ${card.site}`);
  dialog.style.setProperty('--ld-ground', card.ground?.base || '#494953');
  dialog.style.setProperty('--ld-sky', card.atmosphere?.sky?.top || '#080d1b');
  dialog.innerHTML = `<div class="ld-stage"></div>
    ${origin === 'observation' ? '<p class="ld-origin" role="status">원격 체험 · 우주선은 현재 위치에 있어요.</p>' : ''}
    <div class="ld-tools"><button id="landing-exit">${returnLabel}</button><button id="landing-camera" aria-expanded="false" aria-controls="landing-camera-menu" hidden></button><button id="landing-sound" hidden></button></div>
    <section id="landing-camera-menu" class="ld-panel" aria-label="시점 선택" hidden></section>
    <p class="ld-flat-note" hidden>3D 그림 대신 계산 모형으로 체험합니다.</p>`;
  const stage = dialog.firstElementChild;
  // The buttons remain above the stage in the stacking order and precede it in tab order.
  dialog.querySelector('.ld-tools').after(stage);
  const ui = key => dialog.querySelector('#landing-' + key);
  let resolveDone, finished = false, transferred = false;
  const done = new Promise(resolve => { resolveDone = resolve; });
  const controller = new AbortController();
  const events = { signal: controller.signal };
  const held = new Map();
  let state, previous, frameId, pointer, surface, landing, unsubscribe;
  let attempt = 1, motion = null, seenMotion = 0, preferredShot = 6, cameraOpen = false;
  const view = { phase: '', time: 0, dt: 0, height: 0, power: 0, reduced,
    yaw: 285, pitch: 2.7, zoom: 1, shot: 6, panel: null, panelTime: 0, dropTime: -1,
    dockCommand: 0, lock01: 0, locked: false, canopy01: 0, impactMps: 0,
    departureHeight: card.mode === 'dock' ? 25 : 80 };

  function capture() {
    scene?.render({ ...view, dt: 0 });
    return snapshot(canvas);
  }
  function finish() {
    if (finished) return;
    finished = true;
    held.clear();
    let image = null;
    try {
      if (scene && view.phase && !reduced && !renderer.getContext().isContextLost()) image = capture();
    } catch {}
    resolveDone(image);
  }
  function transfer(kind) {
    if (finished || transferred) return;
    const arrival = kind==='surface' && ground ?
      surfaceArrival({ground,card,state,sessionId:options.sessionId,origin,attempt,view}) : undefined;
    const accepted = arrival!==null && options.onDeploy?.({card,state:Object.freeze({...state}),kind,
      sessionId:options.sessionId,attempt,origin,arrival,cloudHandoff:kind==='gas-probe'?scene?.cloudSnapshot?.():undefined});
    if(accepted===false){
      let error=dialog.querySelector('[data-transfer-error]');
      if(!error){error=document.createElement('p');error.dataset.transferError='';error.setAttribute('role','alert');
        (stage.querySelector('.ld-panel')??stage).append(error);}
      error.textContent=arrival===null?'안전한 출구가 없어 이 자리에서 둘러볼 수 있어요.':'인계를 완료하지 못했어요. 다시 시도하거나 돌아가세요.';
      return;
    }
    transferred=true;
    finish();
  }

  function allowedShots() {
    if (!scene || !['approach', 'descent', 'touchdown', 'takeoff', 'departure'].includes(view.phase)) return [];
    return ['approach', 'takeoff', 'departure'].includes(view.phase) ? pathShots : allShots;
  }
  function shotName(shot) {
    if (shot===1 && remaster?.cockpitReady) return '조종석';
    if (shot === 5 && card.mode === 'dock') return '고정 장치';
    if (shot === 5 && card.mode === 'probe') return '하방 보기';
    return shotNames[shot - 1];
  }
  function updateCamera() {
    const allowed = allowedShots(), button = ui('camera');
    button.hidden = !allowed.length;
    if (allowed.length && !allowed.includes(view.shot)) view.shot = allowed.includes(preferredShot) ? preferredShot : 6;
    dialog.dataset.shot = allowed.length ? String(view.shot) : '';
    button.textContent = `시점 ${view.shot}`;
    button.setAttribute('aria-label', `시점 ${view.shot} · ${shotName(view.shot)}, 시점 선택`);
    if (cameraOpen) {
      ui('camera-menu').replaceChildren(...allowed.map(shot => {
        const item = document.createElement('button');
        item.type = 'button';
        item.textContent = `${shot} · ${shotName(shot)}`;
        item.setAttribute('aria-pressed', String(view.shot === shot));
        item.setAttribute('aria-keyshortcuts', String(shot));
        item.onclick = () => selectShot(shot);
        return item;
      }));
    }
  }
  function closeCamera(focus = false) {
    if (!cameraOpen) return;
    cameraOpen = false;
    stage.inert = false;
    ui('camera-menu').hidden = true;
    ui('camera').setAttribute('aria-expanded', 'false');
    if (focus) ui('camera').focus({ preventScroll: true });
    previous = null;
  }
  function selectShot(shot) {
    if (!allowedShots().includes(shot)) return;
    preferredShot = view.shot = shot;
    closeCamera(cameraOpen);
    updateCamera();
  }
  function toggleCamera() {
    if (cameraOpen) return closeCamera(true);
    if (!allowedShots().length) return;
    release(); cameraOpen = true;
    stage.inert = true;
    ui('camera-menu').hidden = false;
    ui('camera').setAttribute('aria-expanded', 'true');
    updateCamera();
    (ui('camera-menu').querySelector('[aria-pressed="true"]') || ui('camera-menu').firstElementChild)?.focus();
  }

  function flat() {
    if (dialog.dataset.flat === 'true') return;
    dialog.dataset.flat = 'true';
    closeCamera();
    release();
    first?.remove();
    first = null;
    try { scene?.dispose(); } catch {}
    scene = null;
    audio?.setThrust({});
    view.power = 0;
    dialog.querySelector('.ld-flat-note').hidden = false;
    if (!view.phase) enter(posterOnly ? 'poster' : reduced ? 'descent' : 'approach');
    else if (view.phase === 'surface') enter('surface');
    if (motion) { motion = null; view.motion = null; dialog.dataset.motion = ''; view.visualHeight = undefined;
    view.pathFrame = undefined; view.canopy01 = state.parachute ? 1 : 0; }
    if (ui('pin')) ui('pin').hidden = true;
    updateCamera();
  }
  function transition(phase) {
    if (scene && !reduced) {
      first?.remove();
      try { first = capture(); }
      catch { first = null; flat(); }
    }
    enter(phase);
  }
  function syncDescentView() {
    view.height = state.height;
    view.power = state.power;
    view.parachute = state.parachute;
    view.canopy01 = Number(state.parachute);
    view.dockCommand = state.dockCommand;
    view.locked = state.locked;
    view.impactMps = state.impactMps ?? 0;
  }
  function beginMotion() {
    if (!state.motionEvent || seenMotion === state.motionSeq) return false;
    seenMotion = state.motionSeq;
    if (!scene || reduced) return false;
    held.clear();
    motion = { event: state.motionEvent, time: 0 };
    updateMotion(0);
    return true;
  }
  function updateMotion(dt) {
    motion.time += dt;
    const event = motion.event;
    const sampled = sampleMotion(event, motion.time);
    view.motionTime = motion.time;
    view.motion = event.kind;
    dialog.dataset.motion = event.kind;
    view.visualHeight = sampled.visualHeight;
    view.canopy01 = sampled.canopy01;
    view.power = 0;
    view.dockCommand = 0;
    meter(ui, state);
    ui('alt').textContent = sampled.visualHeight.toFixed(1);
    ui('rate').textContent = Math.abs(event.fromSpeed + (event.toSpeed - event.fromSpeed) * clamp01(motion.time / sampled.duration)).toFixed(2);
    ui('hint').textContent = event.kind === 'chute'
      ? '낙하산 전개 · 안정화 구간 시간 압축'
      : '고정되지 않았어요. 25 m에서 다시 접근해요.';
    if (sampled.done) {
      motion = null; view.motion = null; dialog.dataset.motion = ''; view.visualHeight = undefined;
    view.pathFrame = undefined;
      syncDescentView(); meter(ui, state);
      ui('auto').disabled = false;
    } else for (const key of ['auto','thrust','forward','chute']) if (ui(key)) ui(key).disabled = true;
  }

  function enter(phase) {
    closeCamera();
    surface?.dispose();
    surface = null;
    stage.inert = false;
    dialog.dataset.panel = '';
    view.panel = null;
    held.clear();
    pointer = null;
    motion = null;
    view.motion = null;
    dialog.dataset.motion = '';
    view.visualHeight = undefined;
    view.pathFrame = undefined;
    view.phase = dialog.dataset.phase = phase;
    view.time = 0;
    stage.replaceChildren();
    if (['approach', 'departure', 'takeoff'].includes(phase)) {
      const inbound = phase === 'approach';
      view.shot = pathShots.includes(preferredShot) ? preferredShot : 6;
      if (inbound) view.height = 0;
      if (phase === 'takeoff') {
        view.height = 0; view.unlocked01 = 0;
        if (card.id === 'titan') view.motion = 'recovery';
      }
      stage.innerHTML = `<div class="ld-panel ld-path">
        <div class="ld-label">${inbound ? `${card.name} · ${card.site}` : card.id === 'titan' ? '타이탄 · 모선으로 복귀' : `${card.name} 궤도로 복귀`}</div>
        <strong id="landing-height"></strong>
        ${inbound ? `<p>${card.mode === 'probe' ? '탐사정을 우주선에서 분리합니다.' : card.mode === 'dock' ? '접안 표면으로 천천히 접근합니다.' : '착륙지의 아침에 맞춰 갑니다.'}<br>${evidenceLabel}</p>` : ''}
        </div>${inbound && card.mode !== 'probe' && scene ? `<div id="landing-pin">◇ ${card.site}</div>` : ''}
        <button id="landing-skip">건너뛰기</button>`;
      if (inbound) ui('height').textContent = '고도 ' + sampleApproach(0, card).heightKm.toFixed(0) + ' km';
      ui('skip').onclick = () => inbound ? transition('descent') : finish();
    } else if (phase === 'descent') {
      state = createDescent({ auto: view.reduced, card });
      seenMotion = 0;
      view.shot = preferredShot;
      view.lock01 = 0; view.unlocked01 = 0;
      syncDescentView();
      stage.innerHTML = instrument;
      ui('auto').setAttribute('aria-describedby','landing-hint');
      stage.querySelector('.ld-label').textContent = `${card.name} · ${card.method}`;
      if (card.mode === 'probe') ui('distance-label').textContent = '1 bar까지';
      stage.querySelector('.ld-meter small').innerHTML = `권장 <b id="landing-target"></b> m/s · 중력 ${gravity(0,card).toFixed(2)} m/s²`;
      if (card.mode === 'atmosphere' || card.mode === 'probe') {
        stage.insertAdjacentHTML('beforeend', '<button id="landing-chute" class="ld-primary">낙하산 펴기</button>');
        ui('chute').onclick = () => {
          if (cameraOpen || motion || !deployParachute(state)) return;
          syncDescentView();
          if (!beginMotion()) meter(ui, state);
        };
      }
      function bindHold(button, command) {
        button.onpointerdown = event => {
          if (event.button !== 0 || state.safety || motion || cameraOpen || button.disabled) return;
          try { button.setPointerCapture(event.pointerId); } catch {}
          automatic(false);
          held.set('p:' + event.pointerId, command);
          event.preventDefault();
        };
        button.onpointerup = button.onpointercancel = button.onlostpointercapture = event => held.delete('p:' + event.pointerId);
        button.oncontextmenu = event => event.preventDefault();
      }
      if (card.mode === 'dock') {
        ui('distance-label').textContent = '남은 거리';
        stage.insertAdjacentHTML('beforeend', '<button id="landing-forward" aria-keyshortcuts="ArrowRight">다가가기</button>');
        bindHold(ui('forward'), 'approach');
        ui('thrust').textContent = '줄이기';
      }
      if (card.thrust === 0) ui('thrust').hidden = true;
      bindHold(ui('thrust'), 'burn');
      ui('auto').onclick = () => automatic(!state.auto);
      automatic(state.auto);
      meter(ui, state);
    } else if (phase === 'touchdown') {
      held.clear();
      view.lock01 = 0;
      audio?.playCue('landing-touchdown');
      landing = recordLanding(state, card, { sessionId: options.sessionId, attempt, ground:ground?.snapshot, label:terrainLabel }).catch(() => ({ id: '', saved: false }));
    } else if (phase === 'released') {
      stage.innerHTML = '<div class="ld-panel ld-path"><div class="ld-label">탐사정 · 1 bar 도달</div><strong>1 bar</strong><p>이제 기압 변화로 깊이를 살펴봐요. 다음 모형에서 속도가 다시 계산됩니다.</p></div>';
    } else if (phase === 'result' || phase === 'recovery') {
      if (phase === 'recovery') {
        view.locked = false; view.lock01 = 0;
        stage.innerHTML = '<section class="ld-panel ld-result"><h2>접촉 속도 확인 필요</h2><p>안전 범위를 벗어났어요. 이번 시도는 완료로 기록하지 않습니다.</p><button id="landing-retry">한 번 더 내려 보기</button></section>';
      } else {
        stage.innerHTML = resultCard(state, card, terrainLabel);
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
          deploy.onclick = () => transfer('surface');
          ui('look').after(deploy);
        }
        ui('look').onclick = () => enter('surface');
      }
      ui('retry').onclick = () => { ++attempt; options.onRetry?.(attempt); enter('descent'); };
    } else if (phase === 'poster' || phase === 'surface') {
      if (!scene && card.id === 'moon' && !dialog.querySelector('.ld-poster')) {
        const root = import.meta.env.BASE_URL + 'assets/landing/';
        dialog.insertAdjacentHTML('afterbegin', `<picture class="ld-poster">
          <source media="(orientation:portrait)" srcset="${root}poster-p.jpg">
          <img src="${root}poster-l.jpg" alt="고요의 바다 회색 평원에 착륙 다리를 펴고 서 있는 우주선 · 정지 그림">
        </picture>`);
      }
      view.shot = preferredShot;
      stage.innerHTML = `<div class="ld-panel ld-site"><b>${card.name} · ${card.site}</b><br>${phase === 'poster' ? '정지 그림 · 3D 착륙 체험이 아닙니다.' : terrainLabel}</div>
        ${scene ? '' : `<section class="ld-panel ld-numbers"><b>착륙지 그림 · 물리식 계산</b>
          <p>${card.name} 중력 ${gravity(0,card).toFixed(2)} m/s² · 지평선 ${(site.horizon || 0).toFixed(2)} km</p>
          <p>하늘 천체 지름 ${(site.diameter || 0).toFixed(2)}° · 2 m 낙하 ${(site.dropTime || site.moonDrop).toFixed(2)}초</p></section>`}
        <nav class="ld-actions"></nav>`;
      surface = createSurface({ dialog, stage, ui, view, scene, canvas, audio, landing, state, card, origin, returnLabel,
        deploy: !posterOnly && options.onDeploy && state?.result ? () => transfer('surface') : undefined,
        takeoff: () => reduced || !scene ? finish() : enter('takeoff') });
      if (phase === 'poster') {
        dialog.querySelector('.ld-flat-note').hidden = true;
        ui('photo').hidden = true;
        ui('takeoff').textContent = '그림 닫기';
      }
    }
    updateCamera();
    const focus = phase === 'descent' && !ui('thrust').hidden ? ui('thrust') : stage.querySelector('button');
    if (focus) focus.focus({ preventScroll: true });
  }

  function automatic(value) {
    if (motion || cameraOpen) return;
    state.auto = value;
    if (value) held.clear();
    dialog.dataset.auto = String(value);
    ui('auto').setAttribute('aria-pressed', String(value));
    ui('auto').textContent = value ? '직접 조종' : state.card.mode === 'dock' ? '자동 접안' : state.card.mode === 'probe' ? '자동 강하' : '자동 착륙';
  }

  function key(event) {
    event.stopPropagation();
    const { code } = event;
    if (event.type === 'keyup') { held.delete('k:' + code); return; }
    if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
    if (code === 'Escape') {
      event.preventDefault();
      if (!event.repeat) dismiss();
      return;
    }
    const number = /^(?:Digit|Numpad)([1-6])$/.exec(code);
    if (number && allowedShots().includes(Number(number[1]))) {
      event.preventDefault();
      if (!event.repeat) selectShot(Number(number[1]));
      return;
    }
    if (cameraOpen || view.panel || motion) return;
    if (view.phase === 'descent') {
      if (code === 'KeyA' && !event.repeat) { event.preventDefault(); automatic(!state.auto); }
      const brake = code === 'ArrowUp' || (code === 'Space' && (!event.target.closest?.('button,a') || event.target === ui('thrust')));
      const approach = card.mode === 'dock' && (code === 'ArrowRight' || (code === 'Space' && event.target === ui('forward')));
      if (brake || approach) {
        event.preventDefault();
        if (!event.repeat && !state.safety && (approach || card.thrust > 0)) {
          automatic(false);
          held.set('k:' + code, brake ? 'burn' : 'approach');
        }
      }
    } else if ((view.phase === 'surface' || view.shot === 4) && code.startsWith('Arrow')) {
      event.preventDefault();
      held.set('k:' + code, code);
    }
  }
  function turn(dx, dy) {
    view.yaw = (view.yaw + dx + 360) % 360;
    view.pitch = Math.max(-85, Math.min(89, view.pitch + dy));
  }
  function freeLook(dt) {
    const look = command => [...held.values()].includes(command);
    turn(65 * dt * (Number(look('ArrowRight')) - Number(look('ArrowLeft'))),
      65 * dt * (Number(look('ArrowUp')) - Number(look('ArrowDown'))));
  }

  function update(dt) {
    if (cameraOpen) return;
    view.time += dt;
    const originNote = dialog.querySelector('.ld-origin');
    if (originNote) originNote.hidden = !['approach','descent'].includes(view.phase) || view.time > 2.5;
    if (view.phase === 'approach' || view.phase === 'departure') {
      const inbound = view.phase === 'approach';
      const u = inbound ? view.time / 7 : 1 - view.time / 3.6;
      const path = samplePathFrame(view,card);
      view.pathFrame = path;
      const { heightKm } = path.point;
      ui('height').textContent = (card.mode === 'probe' ? '1 bar까지 ' : '고도 ') + (heightKm < 1 ? (heightKm * 1000).toFixed(1) + ' m' : heightKm.toFixed(heightKm < 10 ? 1 : 0) + ' km');
      if (view.shot === 4) freeLook(dt);
      if (inbound && u >= 1) transition('descent');
      if (!inbound && u <= 0) finish();
    } else if (view.phase === 'takeoff') {
      const t = view.time, r = .12;
      if (card.id === 'titan') {
        ui('height').textContent = '교육용 회수 · 모선으로 복귀';
        if (t >= 2.6) finish();
      } else if (card.mode === 'dock') {
        view.unlocked01 = clamp01(t / .45);
        view.lock01 = 1 - view.unlocked01;
        view.locked = view.unlocked01 < 1;
        view.dockCommand = t <= .45 ? 0 : -1;
        view.power = Number(t > .45);
        view.height = view.departureHeight * clamp01((t - .45) / 3) ** 2;
        ui('height').textContent = (t <= .45 ? '고정 해제 중' : '표면에서 분리 ' + view.height.toFixed(1) + ' m');
        if (t >= 3.45) transition('departure');
      } else if (card.id !== 'moon') {
        // A short illustrative departure, not an escape-velocity simulation.
        view.canopy01 = 0;
        view.power = clamp01(t / r);
        view.height = view.departureHeight * clamp01(t / 3) ** 2;
        ui('height').textContent = '교육용 이륙 ' + view.height.toFixed(1) + ' m';
        if (t >= 3) transition('departure');
      } else {
        // Integral of a linear 0.12 s ignition ramp followed by full thrust.
        const impulse = t < r ? t ** 3 / (6 * r) : (t * t - r * t + r * r / 3) / 2;
        view.power = Math.min(1, t / r);
        view.height = Math.min(view.departureHeight, Math.max(0, MOON.thrust * impulse - gravity() * t * t / 2));
        ui('height').textContent = '고도 ' + view.height.toFixed(1) + ' m';
        if (view.height >= view.departureHeight) transition('departure');
      }
    } else if (view.phase === 'descent') {
      if (motion) { updateMotion(dt); return; }
      const before = state.rescues;
      const values = [...held.values()];
      advance(state, dt, {burn: values.includes('burn'), approach: values.includes('approach')},
        {stopOnEvent: !!scene && !reduced});
      if (state.rescues > before) audio?.playCue('landing-warning');
      syncDescentView();
      if (state.safety) held.clear();
      if (beginMotion()) return;
      if (state.result === 'released') {
        if (scene && !reduced) enter('released');
        else transfer('gas-probe');
      } else if (state.result) {
        if (Number.isFinite(state.impactMps) && state.impactMps >= 0 && state.impactMps <= card.rough) enter('touchdown');
        else enter('recovery');
      } else meter(ui, state);
    } else if (view.phase === 'released' && view.time >= .65) {
      transfer('gas-probe');
    } else if (view.phase === 'touchdown') {
      view.lock01 = state.locked ? clamp01((view.time - .08) / .5) : 0;
      if (view.parachute) view.canopy01 = Math.max(0, 1 - view.time / .9);
      if (view.time >= 1.15) enter('result');
    } else if (view.phase === 'surface') {
      if (view.panel) { view.panelTime += dt; held.clear(); return; }
      freeLook(dt);
    }
  }

  function landingFrame(now) {
    if (!document.hidden) {
      const gap = previous == null ? 0 : Math.max(0, now - previous);
      previous = now;
      const dt = Math.min(.05, gap / 1000);
      view.dt = cameraOpen ? 0 : dt;
      update(dt);
      if (finished) return;
      let points;
      if (scene) {
        try {
          if (sample) sample(gap);
          points = scene.render(view);
          if(remaster && drawnCount!==remaster.drawn.size){
            drawnCount=remaster.drawn.size;
            dialog.dataset.drawn=[...remaster.drawn].sort().join(',');
          }
          if(remaster?.cockpitReady&&!cockpitReady){cockpitReady=true;updateCamera();}
          if(import.meta.env.DEV && renderer?.info){
            const stats=renderer.info.render;
            dialog.dataset.triangles=String(Math.max(Number(dialog.dataset.triangles||0),stats.triangles));
            dialog.dataset.calls=String(Math.max(Number(dialog.dataset.calls||0),stats.calls));
          }
          if (first) { dissolve(first, dialog); first = null; }
          const pin = ui('pin');
          if (pin && points?.site) {
            const panel=stage.querySelector('.ld-path')?.getBoundingClientRect();
            const overPanel=panel && points.site.x<panel.right+80 && points.site.y<panel.bottom+20;
            pin.hidden = points.site.visible === false || !!overPanel;
            pin.style.left = Math.max(76, Math.min(innerWidth - 76, points.site.x)) + 'px';
            pin.style.top = Math.max(124, Math.min(innerHeight - 76, points.site.y)) + 'px';
          }
        } catch { flat(); }
      }
      surface?.update(dt, points);
      audio?.setThrust(cameraOpen || motion ? {} : { mode: 2,
        lift: card.mode === 'dock' ? Number(view.dockCommand < 0) : view.phase === 'departure' ? 0 : view.power,
        forward: ['approach', 'departure'].includes(view.phase) ? .6 : card.mode === 'dock' ? Number(view.dockCommand > 0) : 0 });
    }
    frameId = requestAnimationFrame(landingFrame);
  }

  function release() { held.clear(); pointer = null; previous = null; }
  function dismiss() {
    if (cameraOpen) closeCamera(true);
    else if (view.panel) surface.close();
    else finish();
  }
  try {
    document.body.append(dialog);
    dialog.showModal();
    if (first) dialog.prepend(first);
    dialog.oncancel = event => { event.preventDefault(); dismiss(); };
    ui('exit').onclick = finish;
    ui('camera').onclick = toggleCamera;
    options.signal?.addEventListener('abort', finish, events);
    if (options.signal?.aborted) finish();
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
    window.addEventListener('orientationchange', release, events);
    function visibility() {
      release();
      if (document.hidden) audio?.suspend();
      else audio?.resume();
    }
    document.addEventListener('visibilitychange', visibility, events);
    window.addEventListener('pageshow', visibility, events);
    dialog.onpointerdown = event => {
      if (event.button !== 0 || !scene || view.panel || cameraOpen || event.target.closest('button, a, .ld-panel')) return;
      if (view.phase !== 'surface' && view.shot !== 4) return;
      if (pointer && pointer.pointerId !== event.pointerId) return;
      try { dialog.setPointerCapture(event.pointerId); } catch {}
      pointer = event;
    };
    dialog.onpointermove = event => {
      if (pointer?.pointerId !== event.pointerId) return;
      turn((pointer.clientX - event.clientX) * .2, (event.clientY - pointer.clientY) * .2);
      pointer = event;
    };
    dialog.onpointerup = dialog.onpointercancel = dialog.onlostpointercapture = event => {
      if (pointer?.pointerId === event.pointerId) pointer = null;
    };
    dialog.addEventListener('wheel', event => {
      if (scene && view.shot === 4 && !view.panel && !cameraOpen && !event.target.closest('.ld-panel,button')) {
        event.preventDefault();
        view.zoom = Math.min(2.5, Math.max(.65, view.zoom * Math.exp(event.deltaY * .001)));
      }
    }, { ...events, passive: false });
    canvas?.addEventListener('webglcontextlost', event => { event.preventDefault(); flat(); }, events);
    if (!renderer || renderer.getContext().isContextLost()) flat();
    else {
      try {
        scene = card.id === 'moon' ? createLandingScene({ ...options, gearFactory: attachGear }) : createPlanetLandingScene({ ...options, card, gearFactory: attachGear });
        // A slow gear download must not trap a pilot behind the previous frame.
        let timer;
        try {
          await Promise.race([done, scene.ready, new Promise(resolve => { timer = setTimeout(resolve, 4000); })]);
        } finally { clearTimeout(timer); }
        if (finished) return null;
        if (scene) enter(reduced ? 'descent' : 'approach');
      } catch { flat(); }
    }
    if (!finished) frameId = requestAnimationFrame(landingFrame);
    return await done;
  } finally {
    cancelAnimationFrame(frameId);
    controller.abort();
    audio?.setThrust({});
    unsubscribe?.();
    surface?.dispose();
    dialog.close();
    dialog.remove();
    try { scene?.dispose(); } catch {}
  }
}
