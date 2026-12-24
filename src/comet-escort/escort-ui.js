import { initialize, derive, SEGMENTS, ROUNDS, cardGate, cardPreview, makeRecord } from './escort-core.js';
import { createEscortScene } from './escort-scene.js';
import { createEscortFlat, createEscortOrbitMap } from './escort-flat.js';
import { snapshot, dissolve } from '../landing/landing-transition.js';
import { CASE_NAMES, ROUND_TITLES, ACTIONS, WHY, CARDS, RESULT, minutes, num } from './escort-texts.js';
import './escort.css';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const bandPosition = x => clamp((x + 26) / 52 * 100, 0, 100);
const names = ['①','②','③','④'];
const durations = [9,7.5,7.5,9];
function button(action, label, extra='') { return `<button type="button" data-do="${action}" ${extra}>${label}</button>`; }
function bandText(center, width, informed) {
  if (!informed) return '띠 28분쯤 · 맞을 가능성은 넷 중 하나쯤';
  return `띠 ${width}분 · ${minutes(center - width / 2)} ~ ${minutes(center + width / 2)}`;
}
function ruler(center, width, informed, preview) {
  const interval = (c,w,cls) => {
    const a = bandPosition(c-w/2), b = bandPosition(c+w/2);
    return `<i class="${cls}" style="left:${a}%;width:${Math.max(.5,b-a)}%"></i>`;
  };
  const clear = Math.abs(center) >= (7+width)/2;
  return `<div class="es-ruler" aria-label="지구와 혜성의 통과 시각">
    <div class="es-ruler-label"><span>◀ 일찍</span><b>지구 7분</b><span>늦게 ▶</span></div>
    <div class="es-track"><i class="es-earth"></i>${interval(center,width,'es-band '+(clear?'clear':'risk')+(informed?'':' unknown'))}${preview ? interval(preview.centerMin, preview.widthMin, 'es-ghost') : ''}
    ${[-21,-14,-7,0,7,14,21].map(n=>`<span style="left:${bandPosition(n)}%">${Math.abs(n)}</span>`).join('')}</div>
    <div class="es-ruler-copy">${Math.abs(center)>26?'자 밖 · '+minutes(center)+' · ':''}${bandText(center,width,informed)}</div></div>`;
}
function brief(round, maxRound) {
  return `<h2>혜성 곁으로 가 볼까요?</h2><p>지어낸 이야기예요. 지구 근처를 지나갈 작은 혜성을 만나 오래 관측하고, 필요하다면 아주 조금 궤도를 바꿔 보세요.</p>
    <div class="es-rounds" role="group" aria-label="판 고르기">${ROUNDS.slice(0,maxRound).map((r,i)=>
      button('round:'+r.id,`판 ${r.id} · ${r.diameterM>=1000?'1 km':r.diameterM+' m'}<small>${ROUND_TITLES[i]}</small>`,`aria-pressed="${round===r.id}"`)).join('')}</div>
    <p>한 구간에 한 가지 일만 할 수 있어요. 이미 비켜 갈 혜성은 밀지 않아요.</p>
    <div class="es-actions">${button('cards','카드')}${button('why','왜?')}${button('begin','임무 시작','class="es-primary"')}</div>`;
}
function optionMessage(o) {
  return `${o.possible?'됩니다':'그래도 모자라요'} · 늦추기 ${num(Math.abs(o.backMin))}분 / 당기기 ${num(Math.abs(o.frontMin))}분`;
}
function choiceLabel(id, state, index) {
  if (id==='watch') return index===1?'함께 가며 지켜보기':index===3&&(state.blindMin||state.informedMin)?'그만 밀기':'지켜보기';
  if (id==='weigh') return ACTIONS[id];
  return (state.informed?'':'모르는 채 ')+ACTIONS[id];
}

export async function runCometEscort({ renderer, ship, first, reduced=false, mobile=false, maxRound=4 }={}) {
  maxRound = maxRound === 3 ? 3 : 4;
  const dialog = document.createElement('dialog');
  dialog.id = 'comet-escort';
  dialog.setAttribute('aria-label','혜성 길동무');
  dialog.innerHTML = `<header class="es-head"><div><small class="es-badge">가설 재현</small><h1>혜성 길동무</h1><div data-part="subtitle"></div></div>${button('exit',renderer?'비행 복귀':'닫기')}</header>
    <div class="es-stage"><div data-part="flat" class="es-flat" hidden></div><div class="es-orbit" data-part="orbit"></div><div class="es-scene-status" data-part="status"></div></div>
    <section class="es-panel" data-part="panel"></section><section class="es-overlay" data-part="overlay" hidden></section>`;
  const get = k => dialog.querySelector('[data-part="'+k+'"]');
  document.body.append(dialog);
  dialog.showModal();
  const aborter = new AbortController(), evt = {signal:aborter.signal};
  let scene=null, flat=null, orbit=null, raf=0, done=false, timer=0, resolveDone;
  const finished = new Promise(resolve => {resolveDone=resolve;});
  let prep=initialize(), actions=[], card=null, state=derive(prep,actions,card);
  let phase='brief', choice=null, overlay=null, viewTime=0, saving='', resultToken=0, cardShown=false;
  let cardDraft={accord:'early',spot:'peri',side:'back',strengthCms:0.1};
  let animation=null, progress=0, previousFrame=0, auto=false, periBand=null, overlayFocus=null, cardConfirmed=false;

  function switchFlat() {
    if (flat) return;
    try { scene?.dispose(); } catch {}
    scene=null;
    get('flat').hidden=false;
    flat=createEscortFlat({container:get('flat')});
    dialog.dataset.flat='true';
  }
  try {
    if (renderer && !renderer.getContext().isContextLost()) scene=createEscortScene({renderer,ship,mobile});
    else switchFlat();
  } catch { switchFlat(); }
  orbit=createEscortOrbitMap({container:get('orbit')});
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const isReduced=()=>reduced || motion.matches;
  function focusPart() {
    const node=get('panel').querySelector('h2');
    if (node) { node.tabIndex=-1; node.focus({preventScroll:true}); }
  }
  function reset(p, next='choose') {
    resultToken++;
    prep=p; actions=[]; card=null; cardShown=false; state=derive(prep,actions,card);
    phase=next; choice=null; auto=false; animation=null; periBand=null; progress=0; viewTime=0; saving='';
    closeOverlay(false); paint(true);
  }
  function sync() { state=derive(prep,actions,card); }
  function result() {
    phase='result'; auto=false; animation=null; progress=1;
    const token=++resultToken;
    saving='기록을 저장하는 중이에요.';
    paint(true);
    try {
      const record=makeRecord(prep,actions,card);
      import('../exploration/cometEscort.ts').then(m=>m.saveCometEscort(record)).then(receipt=>{
        if (done || token!==resultToken) return;
        saving=receipt.persistent?'관측일지에 기록을 남겼어요.':'이번 접속에서만 기록을 볼 수 있어요.';
        const node=get('panel').querySelector('[data-save]'); if(node) node.textContent=saving;
      }).catch(()=>{if(token===resultToken&&!done){saving='이번 접속에서만 기록을 볼 수 있어요.';const node=get('panel').querySelector('[data-save]');if(node)node.textContent=saving;}});
    } catch { saving='기록을 만들지 못했어요.'; paint(); }
  }
  function enterPeri(before) {
    phase='peri';
    periBand=isReduced()?null:{before,at:performance.now()};
    paint(true);
  }
  function goAfterRun() {
    const a=animation;
    if (!a) return;
    animation=null; progress=1; viewTime=a.end;
    if (a.phase==='burst') { cardShown=true; auto=true; advanceAuto(); return; }
    const before=actions.length===1&&!prep.early?{...state,centerMin:state.centerMin+(state.allowedActions.find(o=>o.id===a.action)?.deltaMin||0)}:state;
    actions=[...actions,a.action]; sync(); choice=null;
    if (card&&!cardShown) { advanceAuto();return; }
    if (actions.length===4) {result();return;}
    if (actions.length===2) {enterPeri(before);return;}
    if (state.autoWatch || auto) { advanceAuto();return;}
    phase='choose'; paint(true);
  }
  function startRun(action, automatic=false) {
    const seg=SEGMENTS[actions.length];
    if (!seg || !state.allowedActions.some(o=>o.id===action && o.enabled)) return;
    auto=automatic;
    phase='run'; progress=0; viewTime=seg.startTime;
    animation={phase:'run',action,start:seg.startTime,end:seg.endTime,elapsed:0,duration:isReduced()?350:durations[actions.length]*1000,
      next:derive(prep,[...actions,action],card)};
    paint(true);
  }
  function advanceAuto() {
    if(card&&!cardShown&&actions.length===({peri:2,departure:3,far:4}[card.spot])) {
      phase='burst'; progress=0;
      const moment={peri:90,departure:94.68,far:180}[card.spot];
      viewTime=moment;
      animation={phase:'burst',action:'watch',start:moment,end:moment,elapsed:0,duration:isReduced()?350:3500};
      paint(true);return;
    }
    if(actions.length===4)result(); else startRun('watch',true);
  }
  function continuePeri() {
    periBand=null;
    if(state.autoWatch){advanceAuto();return;}
    phase='choose';choice=null;paint(true);
  }
  function showOverlay(which) {
    overlayFocus=document.activeElement;
    overlay=which; get('panel').inert=true; get('overlay').hidden=false; renderOverlay(true);
  }
  function closeOverlay(restore=true) {
    overlay=null; cardConfirmed=false; get('overlay').hidden=true;get('overlay').innerHTML='';get('panel').inert=false;
    if(restore&&overlayFocus?.isConnected)overlayFocus.focus({preventScroll:true});overlayFocus=null;
  }
  function renderOverlay(focus=false) {
    let body='';
    if(overlay==='why'||overlay==='cards') {
      const list=overlay==='why'?WHY:CARDS;
      body=`<h2>${overlay==='why'?'왜?':'함께 생각할 카드'}</h2>${list.map(([q,a])=>`<details><summary>${q}</summary><p>${a}</p></details>`).join('')}`;
    } else if(overlay==='last') {
      const preview=cardPreview(prep,actions,cardDraft);
      const limit=preview.limitCms||1;
      const option=(field,id,label,disabled=false)=>button('card:'+field+':'+id,label,`aria-pressed="${cardDraft[field]===id}" ${disabled?'disabled':''}`);
      body=`<h2>마지막 수단: 멀찍이서 터뜨리기</h2><p class="es-badge">가설 재현 · 만약에 · 세계가 함께 정했다면</p>
      <p>실제 혜성에서 쓰인 방법이 아니에요. 혜성을 부수지 않는 가상의 속도 변화만 비교합니다. 지금의 국제 약속으로는 사용할 수 없는 방법이에요.</p>
      <fieldset><legend>함께 정하는 일</legend><div class="es-actions">${option('accord','early','미리 정해 두었다')}${option('accord','late','그때 가서 정한다')}</div></fieldset>
      <fieldset><legend>언제</legend><div class="es-actions">${option('spot','peri','근일점 직후',cardDraft.accord==='late')}${option('spot','departure','멀어짐',cardDraft.accord==='late')}${option('spot','far','먼 곳')}</div></fieldset>
      <fieldset><legend>어느 쪽</legend><div class="es-actions">${option('side','front','앞에서',cardDraft.spot!=='far')}${option('side','back','뒤에서')}</div></fieldset>
      <label class="es-range">세기 · 초속 cm (가설)<input type="range" data-strength min="0.001" max="${Math.max(.001,preview.maxCms||limit*1.3)}" step=".001" value="${cardDraft.strengthCms}"></label>
      <div data-card-preview class="es-card-preview" role="status"></div>
      <div class="es-actions">${button('required','필요한 만큼 맞추기')}${button('rewind-agree','되감기: 미리 정해 두었다면', cardDraft.accord==='late'?'':'hidden')}${button('confirm-card','터뜨리기','class="es-primary"')}</div>
      <p class="es-muted">게임은 속도의 작은 변화를 다뤄요. 폭발의 크기나 장치는 다루지 않아요.</p>`;
      if(cardConfirmed) body+=`<div class="es-confirm"><p>정말 터뜨릴까요? 한 판에 한 번이에요.</p><div class="es-actions">${button('cancel-confirm','취소')}${button('apply-card','확인','class="es-primary"')}</div></div>`;
    }
    get('overlay').innerHTML=`<div class="es-overlay-top">${button('close-overlay','닫기')}</div>${body}`;
    if(overlay==='last') updateCardPreview();
    if(focus) get('overlay').querySelector('button')?.focus({preventScroll:true});
  }
  function updateCardPreview() {
    const p=cardPreview(prep,actions,cardDraft);
    const node=get('overlay').querySelector('[data-card-preview]');
    if (!node) return;
    node.textContent=`초속 ${cardDraft.strengthCms.toFixed(3)} cm · 한도의 ${num(p.percent)}% · 약 ${num(Math.abs(p.expectedMin))}분 (덜 밀리면 ${num(Math.abs(p.minMin))}분, 더 밀리면 ${num(Math.abs(p.maxMin))}분). ${p.reason || (p.clear?'띠가 벗어나요.':'이대로는 모자라요.')}`;
    get('overlay').querySelector('[data-do="confirm-card"]').disabled=!p.allowed;
    const apply=get('overlay').querySelector('[data-do="apply-card"]'); if(apply)apply.disabled=!p.allowed;
  }
  function chooseHTML() {
    const i=actions.length, seg=SEGMENTS[i];
    const selected=state.allowedActions.find(o=>o.id===choice);
    return `<h2>${names[i]} ${seg.label}</h2><p>문제의 날까지 ${num(seg.startYears)}년 · ${i===1||i===2?'91일':'4년 6개월'}</p>
      <div class="es-choices" role="group" aria-label="할 일 고르기">${state.allowedActions.map(o=>button('action:'+o.id,choiceLabel(o.id,state,i)+
      (!o.enabled?`<small>${o.reason}</small>`:''),`aria-pressed="${choice===o.id}" ${o.enabled?'':'disabled'}`)).join('')}</div>
      ${selected && ['front','back'].includes(choice)?`<p>약 ${minutes(selected.deltaMin)}${!state.weighed?` (무게를 몰라 ${num(Math.abs(selected.deltaMin)/2)}~${num(Math.abs(selected.deltaMin)*2)}분 사이)`:''}</p>`:''}
      ${selected&&['front','back'].includes(choice)&&!state.informed?'<p class="es-warning">어느 쪽으로 올지 모르고 밀어요. 비켜 갈 혜성을 맞게 만들 수도 있어요. 띠가 통째로 밀릴 뿐 맞을 가능성은 그대로예요.</p>':''}
      ${choice==='weigh'?'<p>핵 반지름 3배 거리에서 혜성이 끄는 힘을 재요.</p>':''}
      ${i===3&&selected&&!derive(prep,[...actions,choice],card).clear?'<p class="es-warning">이 일로는 띠가 지구 칸을 벗어나지 못해요.</p>':''}
      <div class="es-actions">${button('why','왜?')}${button('undo','되돌리기',actions.length?'':'disabled')}${button('start','출발 ▶','class="es-primary" '+(selected?.enabled?'':'disabled'))}</div>`;
  }
  function periHTML() {
    const o=state.options.current, gate=cardGate(prep,actions);
    return `<h2>근일점을 함께 지났어요</h2><p>혜성이 스스로 미는 양을 쟀어요. ${prep.early?'지난 바퀴에 이미 재어 띠는 2분이에요.':'띠가 28분에서 2분으로 좁아졌어요.'}</p>
      <p class="es-verdict">${state.classification==='clear'?'이대로도 비켜 가요':state.classification==='hit'?'이대로면 맞아요':'이대로면 맞을 수 있어요'}</p>
      ${state.startClear&&!state.clear&&state.blindMin?'<p class="es-warning">밀지 않았다면 비켜 갈 혜성이었어요. 모르고 민 탓에 지구 칸으로 들어왔어요.</p>':''}
      ${!state.weighed?'<p>무게를 재지 않아 얼마나 밀릴지 미리 알 수 없어요.</p>':''}
      ${state.clear?'<p>비켜 가는 혜성은 더 밀지 않아요. 남은 구간은 저절로 지나갑니다.</p>':`<p>${o.possible?'남은 구간으로 벗어날 수 있어요.':'이 준비로는 모자라요.'} 늦추기 ${num(Math.abs(o.backMin))}분 · 당기기 ${num(Math.abs(o.frontMin))}분까지.</p>`}
      ${!state.clear&&state.needsMore?'<div class="es-rewinds">'+state.options.rewinds.map((v,i)=>button('rewind:'+v.id,['한 바퀴 일찍 도착했다면','우주선이 두 대였다면','한 바퀴 일찍, 두 대였다면'][i]+`<small>${optionMessage(v)}</small>`)).join('')+'</div>':''}
      ${prep.round===4&&!state.clear?`<p>${gate.allowed?'레이저로 해결되지 않는 가설이에요.':gate.reason}</p>${button('last','마지막 수단 카드 보기',gate.allowed?'':'disabled')}`:''}
      <div class="es-actions">${button('undo','되돌리기')}${button('why','왜?')}${button('continue',state.needsMore?'그래도 해 보기':'계속 ▶','class="es-primary"')}</div>`;
  }
  function resultHTML() {
    const more=prep.caseIndex+1<ROUNDS.find(r=>r.id===prep.round).cases.length;
    const gate=prep.round===4&&cardGate(prep,actions.slice(0,2)).allowed;
    return `<h2>${RESULT[state.outcome]||'그날'}</h2><p>혜성은 지구보다 ${minutes(state.finalOffsetMin)} 지나가요.</p>
      <dl class="es-results"><div><dt>혜성 지름</dt><dd>${state.diameterM} m</dd></div><div><dt>무게</dt><dd>${state.weighed?num(state.massKg/1e8)+'억 kg':'재지 않음'}</dd></div><div><dt>띠</dt><dd>2분</dd></div><div><dt>모르는 채 민 양</dt><dd>${minutes(state.blindMin)}</dd></div><div><dt>재고 나서 민 양</dt><dd>${minutes(state.informedMin)}</dd></div>${card?`<div><dt>카드로 민 양</dt><dd>${minutes(state.cardMin)}</dd></div>`:''}</dl>
      <p>재고 나면 4.5분을 밀어도 되지만 모르는 채였다면 17.5분이 필요했어요. 지어낸 작은 혜성이에요. 사람이 다녀온 67P 혜성이었다면 이 가설의 레이저로 약 1.5초만 바뀌어요. 실제 혜성에 적용할 수 있는 수치가 아니에요.</p><p data-save role="status">${saving}</p>
      ${gate&&state.outcome==='insufficient'?button('return-peri','근일점으로 되감기'):''}
      <div class="es-actions">${button('retry','같은 혜성 다시')}${button('next','다음 혜성',more?'':'disabled')}${button('other','다른 판')}${button('cards','카드')}</div>`;
  }
  function paint(focus=false) {
    dialog.dataset.phase=phase;
    get('subtitle').textContent=`판 ${prep.round} · 혜성 ${CASE_NAMES[prep.caseIndex]} · 지어낸 혜성 · 지름 ${state.diameterM} m · 레이저 우주선 ${prep.ships===2?'두':'한'} 대`;
    let preview=null;
    if(phase==='choose'&&choice&&state.allowedActions.some(o=>o.id===choice&&o.enabled)) {
      preview=derive(prep,[...actions,choice],card);
      if(actions.length===1&&!prep.early)preview={...preview,widthMin:28,centerMin:state.centerMin+(state.allowedActions.find(o=>o.id===choice)?.deltaMin||0)};
    }
    const shown=card&&!cardShown?derive(prep,actions,null):state;
    let html=phase==='brief'?brief(prep.round,maxRound):phase==='choose'?chooseHTML():phase==='peri'?periHTML():phase==='result'?resultHTML():
      `<h2>${phase==='burst'?'가설 장면 · 멀찍이서':names[actions.length]+' '+SEGMENTS[actions.length].label}</h2><p data-run-copy role="status"></p><progress max="1" value="0" aria-label="구간 진행률"></progress><div class="es-actions">${button('skip','건너뛰기','class="es-primary"')}</div>`;
    get('panel').innerHTML=`<div data-ruler>${ruler(shown.centerMin,shown.widthMin,shown.informed,preview)}</div>${html}`;
    if(focus)focusPart();
  }
  function finish() {
    if(done)return;
    done=true;let final=null;
    if(scene && !isReduced() && renderer && !renderer.getContext().isContextLost()) {try{scene.render({time:viewTime,phase,progress,action:'watch',ships:prep.ships});final=snapshot(renderer.domElement);}catch{}}
    cancelAnimationFrame(raf);aborter.abort();clearTimeout(timer);
    try{scene?.dispose();flat?.dispose();orbit?.dispose();}finally{dialog.close();dialog.remove();resolveDone(final);}
  }
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(overlay)closeOverlay();else finish();},evt);
  dialog.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();if(overlay)closeOverlay();else finish();}},evt);
  dialog.addEventListener('keyup',e=>e.stopPropagation(),evt);
  dialog.addEventListener('input',e=>{
    if(e.target.matches('[data-strength]')){cardDraft.strengthCms=Number(e.target.value);cardConfirmed=false;updateCardPreview();}
  },evt);
  dialog.addEventListener('click',e=>{
    const btn=e.target.closest('[data-do]');if(!btn||btn.disabled)return;
    const [cmd,a,b]=btn.dataset.do.split(':');
    if(cmd==='exit'){finish();return;}
    if(cmd==='close-overlay'){closeOverlay();return;}
    if(cmd==='why'||cmd==='cards'){showOverlay(cmd);return;}
    if(cmd==='round'){reset(initialize(+a), 'brief');return;}
    if(cmd==='begin'){reset(initialize(prep.round));return;}
    if(cmd==='action'){choice=a;paint();get('panel').querySelector('[data-do="action:'+a+'"]')?.focus();return;}
    if(cmd==='start'){if(choice)startRun(choice);return;}
    if(cmd==='skip'){goAfterRun();return;}
    if(cmd==='continue'){continuePeri();return;}
    if(cmd==='undo'&&actions.length&&!card){actions=actions.slice(0,-1);sync();phase='choose';choice=null;viewTime=SEGMENTS[actions.length].startTime;periBand=null;paint(true);return;}
    if(cmd==='rewind'){const opt=state.options.rewinds.find(x=>x.id===a);if(opt)reset(initialize(prep.round,prep.caseIndex,opt.early,opt.ships));return;}
    if(cmd==='retry'){reset(initialize(prep.round,prep.caseIndex,prep.early,prep.ships));return;}
    if(cmd==='next'){reset(initialize(prep.round,prep.caseIndex+1));return;}
    if(cmd==='other'){reset(initialize(prep.round), 'brief');return;}
    if(cmd==='return-peri'){actions=actions.slice(0,2);card=null;cardShown=false;sync();phase='peri';viewTime=90;paint(true);return;}
    if(cmd==='last'&&cardGate(prep,actions).allowed){cardDraft={accord:'early',spot:'peri',side:'back',strengthCms:.1};showOverlay('last');return;}
    if(overlay!=='last')return;
    if(cmd==='card'){
      cardDraft={...cardDraft,[a]:b};if(cardDraft.accord==='late')cardDraft.spot='far';if(cardDraft.spot!=='far')cardDraft.side='back';cardConfirmed=false;renderOverlay();get('overlay').querySelector('[data-do="card:'+a+':'+b+'"]')?.focus();return;
    }
    if(cmd==='required'){
      const p=cardPreview(prep,actions,cardDraft);cardDraft.strengthCms=clamp(p.requiredCms,.001,p.maxCms);cardConfirmed=false;renderOverlay();return;
    }
    if(cmd==='rewind-agree'){cardDraft={...cardDraft,accord:'early',spot:'peri',side:'back'};cardConfirmed=false;renderOverlay();return;}
    if(cmd==='confirm-card'){if(cardPreview(prep,actions,cardDraft).allowed){cardConfirmed=true;renderOverlay();get('overlay').querySelector('[data-do="apply-card"]')?.focus();}return;}
    if(cmd==='cancel-confirm'){cardConfirmed=false;renderOverlay();return;}
    if(cmd==='apply-card'&&cardConfirmed&&cardPreview(prep,actions,cardDraft).allowed){card={...cardDraft};cardShown=false;sync();closeOverlay(false);advanceAuto();}
  },evt);

  function tick(now) {
    if(done)return;
    const dt=previousFrame?Math.min(100,now-previousFrame):0;previousFrame=now;
    if(animation&&!document.hidden) {
      animation.elapsed+=dt;
      progress=clamp(animation.elapsed/animation.duration,0,1);
      viewTime=animation.start+(animation.end-animation.start)*progress;
      const pr=get('panel').querySelector('progress');if(pr)pr.value=progress;
      const copy=get('panel').querySelector('[data-run-copy]');
      if(copy)copy.textContent=phase==='burst'?(progress<.4?'우주선이 멀리 물러나요.':progress<.6?'짧은 섬광':'겉에서 기체가 나와요.'):
        `${ACTIONS[animation.action]} · ${Math.round(progress*100)}% · 문제의 날까지 ${num(SEGMENTS[actions.length].startYears+(SEGMENTS[actions.length].endYears-SEGMENTS[actions.length].startYears)*progress)}년`;
      if(animation.next) {
        const next=animation.next;
        const before=card&&!cardShown?derive(prep,actions,null):state;
        const after=card&&!cardShown?derive(prep,[...actions,animation.action],null):next;
        const target=actions.length===1&&!prep.early?before.centerMin+(state.allowedActions.find(o=>o.id===animation.action)?.deltaMin||0):after.centerMin;
        const center=before.centerMin+(target-before.centerMin)*progress;
        const width=actions.length===1&&!prep.early?28:state.widthMin;
        get('panel').querySelector('[data-ruler]').innerHTML=ruler(center,width,state.informed);
      }
      if(progress>=1)goAfterRun();
    }
    if(phase==='burst'&&card&&!cardShown){
      const before=derive(prep,actions,null);
      const f=clamp((progress-.55)/.45,0,1);
      get('panel').querySelector('[data-ruler]').innerHTML=ruler(before.centerMin+(state.centerMin-before.centerMin)*f,state.widthMin,true);
    }
    if(periBand) {
      const f=clamp((now-periBand.at)/650,0,1), before=periBand.before;
      get('panel').querySelector('[data-ruler]').innerHTML=ruler(before.centerMin+(state.centerMin-before.centerMin)*f,before.widthMin+(state.widthMin-before.widthMin)*f,f===1);
      if(f===1)periBand=null;
    }
    if(!document.hidden){
      const rect=get('panel').getBoundingClientRect(), stage=get('orbit').getBoundingClientRect(), head=dialog.querySelector('header').getBoundingClientRect();
      const wide=innerWidth>=820||matchMedia('(orientation:landscape) and (max-height:500px)').matches;
      const safeRect={left:0,top:head.bottom,right:wide?rect.left:innerWidth,bottom:wide?innerHeight:rect.top};
      const v={time:viewTime,phase,action:animation?.action||choice||'watch',progress,ships:prep.ships,side:card?.side,reduced:isReduced(),safeRect};
      let info;
      try { if(scene)info=scene.render(v); }
      catch {switchFlat();}
      if(flat)info=flat.render(v);
      orbit.render(v);
      if(info)get('status').textContent=`${flat?'3D를 켤 수 없어 그림으로 보여 줘요. · ':''}먼지 구역 ${num(info.dustRadius)}배 · 우주선 ${num(info.shipRadius)}배 (핵 반지름 기준)`;
    }
    raf=requestAnimationFrame(tick);
  }
  renderer?.domElement.addEventListener('webglcontextlost',switchFlat,evt);
  paint(true);
  if(first&&!isReduced()){dissolve(first,dialog);}
  raf=requestAnimationFrame(tick);
  return finished;
}
