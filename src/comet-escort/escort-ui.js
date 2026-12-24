import {
  ROUNDS, SEGMENTS, RULER, CARD_SPOTS, IMPULSE, makeSetup, derive, actionChoices, bandAt,
  rewindChoices, cardGate, cardPreview, makeRecord, legOutlook, lastOpenLeg, ensemble, recordKind, evidenceProblem, weighingOrbit,
} from './escort-core.js';
import {
  T, WHY, CARDS, RULES, RECORD_LABELS, num, arrivalText, signedText, diameterText, caseTitle, profileText,
  statusText, segmentTitle, actionLabel, actionDetail, bandText, remainingText,
} from './escort-texts.js';
import { createEscortScene } from './escort-scene.js';
import { createEscortFlat, renderOrbit } from './escort-flat.js';
import { snapshot, dissolve } from '../landing/landing-transition.js';
import { createTimeRuler, positionOf } from '../time-ruler/time-ruler.js';
import { escortPushProgress } from './escort-scene-layout.js';
import '../time-ruler/time-ruler.css';
import './escort.css';

const clamp = (v, a=0, b=1) => Math.min(b, Math.max(a,v));
const escape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button = (id, text, primary=false, disabled=false) =>
  `<button type="button" id="escort-${id}"${primary?' class="ce-primary"':''}${disabled?' disabled':''}>${escape(text)}</button>`;
const row = (...items) => `<div class="ce-row">${items.join('')}</div>`;
const text = (value, cls='') => `<p${cls ? ` class="${cls}"` : ''}>${escape(value)}</p>`;
const coords = positionOf;
const isPush = action => action==='front'||action==='back';
const legNumber = i => T.stageLabels[i];
const rewindLabel = id => T[id==='early'?'rewindEarly':id==='ships'?'rewindShips':'rewindBoth'];
const tag = label => `<span class="ce-learning-tag">${escape(label)}</span>`;
const capabilities = side=>`${num(side)}분`;
function displayOutlook(outlook, final) {
  if(!outlook)return '';
  if(!outlook.weighed)return `<section class="ce-outlook"><h3>${T.outlook}</h3>${text(T.notKnownMass)}</section>`;
  const line=(name,side)=>`<tr><th scope="row">${name}</th><td>${capabilities(side.needMin)}</td><td>${capabilities(side.allMin)}<small class="ce-possible" data-clear="${side.allCanClear}">${side.allCanClear?'돼요':'모자라요'}</small></td>${final?'':`<td>${capabilities(side.skipMin)}<small class="ce-possible" data-clear="${side.skipCanClear}">${side.skipCanClear?'돼요':'모자라요'}</small></td>`}</tr>`;
  const terms=side=>side.legs.map(l=>`${legNumber(l.index)} ${num(l.amount)}`).join(' + ')||'없음';
  return `<section class="ce-outlook"><h3>${T.outlook}</h3><table><thead><tr><th scope="col">방향</th><th scope="col">${T.need}</th><th scope="col">${final?T.thisLeg:T.allLegs}</th>${final?'':`<th scope="col">${T.skipLeg}</th>`}</tr></thead><tbody>${line('늦게 오게',outlook.late)}${line('일찍 오게',outlook.early)}</tbody></table><p class="ce-leg-terms">남은 구간에서 밀 수 있는 분 · 늦게 오게: ${terms(outlook.late)} · 일찍 오게: ${terms(outlook.early)}</p>${outlook.canClear?'':text(T.allInsufficient)}</section>`;
}
const caseName = state => state.setup.number!==null && state.setup.number!==undefined ? `${T.newComet} ${state.setup.number}번`:`혜성 ${state.case.label}`;
function recordName(record) { const label=record.number==null?ROUNDS[record.round-1].cases[record.caseIndex]?.label:`${record.number}번`;return `판 ${record.round} · 혜성 ${label} · ${RECORD_LABELS[recordKind(record)]}`; }

export async function runCometEscort(options={}) {
  const { renderer, ship, first, mobile=false, qualityLevel=0, onRecord, signal, missionName='혜성 길동무 미션' } = options;
  const reduced = options.reduced ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  const roundLimit = options.roundLimit===3 ? 3 : 4;
  if (signal?.aborted) return null;
  const dialog=document.createElement('dialog');
  dialog.id='comet-escort';dialog.setAttribute('aria-label',T.title);
  dialog.innerHTML=`<div class="ce-shell">
    <header class="ce-head"><div><div class="ce-headline"><span class="ce-badge">${T.badge}</span><h1>${T.title}</h1></div>
    <div class="ce-profile-line"><span class="ce-case" id="escort-case"></span><span id="escort-profile"></span></div></div>${button('exit',T.exit)}</header>
    <main class="ce-main">
      <section class="ce-stage" aria-label="${T.orbit}"><div class="ce-render"></div>
        <aside class="ce-top-stage" aria-label="${T.orbit}"><canvas style="width:100%;height:72px;display:block" aria-label="${T.orbit}" role="img"></canvas></aside>
        <div class="ce-stage-note"><span id="escort-dust"></span><span id="escort-flat-note" hidden>${T.no3D}</span></div><div class="ce-flash"></div>
      </section><section class="ce-panel"><div class="ce-ruler-mount" hidden></div><div class="ce-panel-inner"></div><footer class="ce-footer" hidden></footer></section>
    </main>
  </div><div class="ce-overlay" role="dialog" aria-modal="true" hidden><div class="ce-overlay-inner"></div></div>`;
  const el = id=>dialog.querySelector('#escort-'+id);
  const shell=dialog.querySelector('.ce-shell'), renderHost=dialog.querySelector('.ce-render');
  const panel=dialog.querySelector('.ce-panel'), inner=dialog.querySelector('.ce-panel-inner');
  const footer=dialog.querySelector('.ce-footer'), rulerMount=dialog.querySelector('.ce-ruler-mount');
  let timeRuler=null;
  const overlay=dialog.querySelector('.ce-overlay'), overlayInner=dialog.querySelector('.ce-overlay-inner');
  const orbit=dialog.querySelector('.ce-top-stage canvas'), flash=dialog.querySelector('.ce-flash');
  const abort=new AbortController(), events={signal:abort.signal};
  const canvas=renderer?.domElement;
  const oldParent=canvas?.parentNode, oldSibling=canvas?.nextSibling, oldStyle=canvas?.getAttribute('style');
  const oldRatio=renderer?.getPixelRatio();
  let oldWidth, oldHeight;
  if (renderer && canvas){oldWidth=canvas.width/oldRatio;oldHeight=canvas.height/oldRatio;}
  let gpu, flat, frameId, observer, finished=false, doneResolve, overlayFocus;
  const done=new Promise(resolve=>{doneResolve=resolve;});
  let setup=makeSetup(), actions=[], card=null, phase='brief', selected=null;
  let sceneTime=0, sceneAction='watch', run=null, afterBurst=null, pendingCard=false;
  let viewDirty=true, saveStatus='', lastSave=0, lastFrame=null, resultScanStart=null;

  const ordinal=new Map(), sessionRecords=[], evidenceRounds=new Set();
  const state=()=>derive(setup,actions,card);
  const getView=()=>({time:sceneTime,action:sceneAction,phase,progress:run?run.progress:0,
    running:phase==='run'||phase==='burst',ships:setup.ships,diameterM:ROUNDS[setup.round-1].diameterM,duration:run?.duration,reduced});
  function focus(id){queueMicrotask(()=>{if(!finished)el(id)?.focus({preventScroll:true});});}
  function gpuOff(){
    if(flat)return;
    gpu?.dispose();gpu=null;
    if(canvas)canvas.hidden=true;
    flat=createEscortFlat(renderHost);
    dialog.dataset.flat='true';
    el('flat-note').hidden=false;viewDirty=true;
  }
  function paint(){
    if(finished)return;
    try {
      const view=getView(), rendered=(gpu||flat)?.render(view);
      renderOrbit(orbit,view.time);
      if(rendered){const distance=el('dust');distance.textContent=`${T.dust} ${num(rendered.dustKm??rendered.dust*view.diameterM/2000)} km · ${T.ship} ${num(rendered.distanceKm??rendered.distance*view.diameterM/2000)} km`;distance.title=`${T.dust} ${num(rendered.dust)}배 · ${T.ship} ${num(rendered.distance)}배 (${T.dustHint})`;}
      // One restrained flash, and no fragments or weapon representation.
      flash.style.opacity=!reduced && phase==='burst' && view.progress>.41 && view.progress<.53 ? String(Math.sin((view.progress-.41)/.12*Math.PI)*.45):'0';
    } catch {
      if(gpu){ gpuOff(); try{paint();}catch{} }
    }
  }
  function bandDisplay(s, band=s.band, preview=null, scanMin=undefined) {
    if(!timeRuler)return;
    const shifted = s.bandMin===RULER.beforeMin ? band.center : band.center-s.case.offsetMin-s.blindMin;
    const origin=Math.abs(shifted)>1e-9 ? bandAt(band.center-shifted,s.bandMin) : undefined;
    const wide=s.bandMin===RULER.beforeMin;
    timeRuler.draw({band,origin,preview,kind:wide?'wide':band.clear?'clear':'touching',shifted:!!origin,
      points:wide?ensemble(band.center).points:[],whiteMin:phase==='result'?s.finalOffsetMin:undefined,scanMin,note:bandText(band,s)});
  }
  function renderPanel(html, ruler=true, footerHtml=''){
    inner.innerHTML=html;footer.innerHTML=footerHtml;footer.hidden=!footerHtml;
    rulerMount.hidden=!ruler;
    if(ruler){timeRuler=createTimeRuler({dots:true,prefix:'escort'});rulerMount.replaceChildren(timeRuler.element);}
    else{timeRuler=null;rulerMount.replaceChildren();}
    inner.scrollTop=0;dialog.dataset.phase=phase;
    const s=state();updateProfile(s);
    if(ruler)bandDisplay(s);
    viewDirty=true;
  }
  function updateProfile(s){el('case').textContent=caseTitle(s);el('profile').textContent=` · ${diameterText(s.diameterM)} · 레이저 ${s.setup.ships===2?'두 대':'한 대'}${s.setup.early?' · 일찍 도착':''}`;}
  function lastActionText(){
    const index=actions.length-1;if(index<0)return '';
    const action=actions[index], before=derive(setup,actions.slice(0,index)), choice=actionChoices(setup,actions.slice(0,index)).find(c=>c.id===action);
    if(action==='weigh')return text(`방금 무게 약 ${num(before.massKg/1e8,0)}억 kg · 핵 반지름 3배 거리에서 ${num(weighingOrbit(before.diameterM).periodHours,0)}시간에 한 바퀴`,'ce-just');
    if(!isPush(action)||!choice)return '';
    let message=`방금 이 구간에 ${signedText(choice.shiftMin)}.`;
    if(!before.known){
      const previous=ensemble(before.blindMin), moved=ensemble(before.blindMin+choice.shiftMin);
      if(Math.abs(previous.probability-moved.probability)<1e-8&&Math.abs(moved.probability-.25)<1e-8){
        const escaped=previous.points.filter((p,i)=>p.hit&&!moved.points[i].hit).length, entered=previous.points.filter((p,i)=>!p.hit&&moved.points[i].hit).length;
        message+=` 혜성 28개 가운데 7개, 그대로예요. ${escaped}개를 비켜 냈고 ${entered}개를 맞게 만들었어요.`;
      }else if(Math.abs(previous.probability-moved.probability)>1e-8)message+=` 띠의 겹친 길이가 달라졌어요. 맞을 가능성이 ${num(previous.probability*100,0)}%에서 ${num(moved.probability*100,0)}%로 ${moved.probability<previous.probability?'줄었어요':'늘었어요'}.`;
    }
    return text(message,'ce-just');
  }
  function openOverlay(title, html, type, focusId='overlay-close'){
    if(overlay.hidden)overlayFocus=document.activeElement;
    shell.inert=true;overlay.hidden=false;overlay.dataset.type=type;
    overlay.setAttribute('aria-label',title);
    overlayInner.innerHTML=`<div class="ce-overlay-title"><h2>${escape(title)}</h2>${button('overlay-close',T.close)}</div>${html}`;
    el('overlay-close').onclick=closeOverlay;
    focus(focusId);
  }
  function closeOverlay(){
    if(overlay.hidden)return;
    overlay.hidden=true;shell.inert=false;overlayInner.replaceChildren();
    if(overlayFocus?.isConnected)overlayFocus.focus({preventScroll:true});
    overlayFocus=null;
  }
  function showInfo(kind){
    const items=kind==='why'?WHY:CARDS;
    openOverlay(kind==='why'?T.why:T.cards,`<dl>${items.map(([q,a],i)=>`<div><dt>${escape(q)}</dt><dd>${escape(a)}</dd>${kind==='why'&&i===0?`<div id="escort-why-ruler"></div><label for="escort-time-slider">${T.slider}</label><input id="escort-time-slider" type="range" min="-21" max="21" step=".5" value="0">`:''}</div>`).join('')}</dl>${button('rules',T.rules)}`,kind);
    el('rules').onclick=()=>showRules(kind);
    if(kind==='why'){
      const demo=createTimeRuler({glide:!reduced,prefix:'escort-why'});el('why-ruler').append(demo.element);
      function update(){const n=Number(el('time-slider').value); demo.draw({whiteMin:n,note:`${n===0?'제때':signedText(n)} 오면 ${n>=-3.5&&n<3.5?'지구와 만나요.':'서로 비켜 가요.'}`});}
      el('time-slider').oninput=update;update();
    }
  }
  function showRules(back){
    openOverlay(T.rules,`<ol class="ce-rules">${RULES.map(rule=>`<li>${escape(rule)}</li>`).join('')}</ol>${button('info-back','돌아가기')}`,'rules');
    el('info-back').onclick=()=>showInfo(back);
  }
  const hookInfo=()=>{
    if(el('why'))el('why').onclick=()=>showInfo('why');
    if(el('cards'))el('cards').onclick=()=>showInfo('cards');
  };
  function showBrief(newSetup=setup) {
    setup=newSetup;actions=[];card=null;phase='brief';selected=null;sceneTime=0;sceneAction='watch';run=null;pendingCard=false;
    const round=ROUNDS[setup.round-1];
    renderPanel(`
      <div><div class="ce-kicker">${T.briefing}</div><h2>${T.rounds}</h2>
      <div class="ce-rounds">${ROUNDS.slice(0,roundLimit).map(r=>`<button id="escort-round-${r.round}" type="button" aria-pressed="${r.round===setup.round}"><strong>판 ${r.round} · ${diameterText(r.diameterM)}</strong><small>수업용 혜성 ${r.cases.length}개</small></button>`).join('')}</div></div>
      <section><h3>${T.chooseComet}</h3><div class="ce-cases">${round.cases.map((c,i)=>`<button id="escort-case-${i}" type="button" aria-pressed="${setup.number==null&&setup.caseIndex===i}">혜성 ${escape(c.label)}</button>`).join('')}</div>
      <div class="ce-number-row"><label for="escort-comet-number">${T.newComet} (1~9999)</label><input id="escort-comet-number" type="number" min="1" max="9999" step="1" required inputmode="numeric" value="${setup.number??1}"><button type="button" id="escort-select-number" aria-pressed="${setup.number!=null}">선택</button></div></section>
      <div>${T.intro.map(v=>text(v)).join('')}${text(T.roundIntro[setup.round-1])}</div>
    `,true,row(button('cards',T.cards),button('why',T.why),button('start',T.start,true)));
    for(const r of ROUNDS.slice(0,roundLimit)){
      el('round-'+r.round).onclick=()=>{const old=ordinal.get(r.round);showBrief(old?makeSetup(old.round,old.caseIndex,false,1,old.number):makeSetup(r.round));focus('round-'+r.round);};
    }
    for(let i=0;i<round.cases.length;i++)el('case-'+i).onclick=()=>{
      setup=makeSetup(round.round,i);updateProfile(state());
      round.cases.forEach((_,j)=>el('case-'+j).setAttribute('aria-pressed',String(i===j)));
      el('select-number').setAttribute('aria-pressed','false');
    };
    function selectNumber(){const input=el('comet-number'), value=input.valueAsNumber;if(!Number.isInteger(value)||value<1||value>9999){input.reportValidity();return false;}
      setup=makeSetup(round.round,0,false,1,value);round.cases.forEach((_,j)=>el('case-'+j).setAttribute('aria-pressed','false'));el('select-number').setAttribute('aria-pressed','true');updateProfile(state());return true;}
    el('select-number').onclick=selectNumber;
    el('comet-number').oninput=()=>{el('select-number').setAttribute('aria-pressed','true'); round.cases.forEach((_,i)=>el('case-'+i).setAttribute('aria-pressed','false'));};
    el('comet-number').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();selectNumber();}};
    el('start').onclick=()=>{if(el('select-number').getAttribute('aria-pressed')==='true'&&!selectNumber())return;showChoose();};
    hookInfo();
  }
  function showChoose(){
    const s=state();
    if(s.complete){showResult();return;}
    selected=null;phase='choose';sceneTime=SEGMENTS[s.segmentIndex].startTime;sceneAction='watch';
    if(s.canAutoPass){startSegment('watch');return;}
    const segment=SEGMENTS[s.segmentIndex], choices=actionChoices(setup,actions,card), outlook=legOutlook(setup,actions,card);
    renderPanel(`
      <div>${lastActionText()}<div class="ce-kicker">${T.remaining} ${num(segment.remainingYears)}년</div><h2>${escape(segmentTitle(segment))}</h2></div>
      ${displayOutlook(outlook,s.segmentIndex===3)}
      <div class="ce-actions">${choices.map(c=>`<button type="button" id="escort-action-${c.id}" data-action="${c.id}" aria-pressed="false"${c.enabled?'':' disabled'}><strong>${escape(actionLabel(c.id,s))} ${tag(isPush(c.id)?T.research:T.tried)}</strong><small>${escape(actionDetail(c,s))}</small>${!sessionRecords.length&&((s.segmentIndex===0&&c.id==='weigh')||(s.segmentIndex===1&&c.id==='watch'))?`<small class="ce-first-tip">${T.firstTip}</small>`:''}</button>`).join('')}</div>
      ${text(s.known?statusText(s.band):T.choice)}
    `,true,`<p id="escort-choice-warning" class="ce-note" role="status" hidden></p>${row(button('why',T.why),button('undo',T.undo,false,actions.length===0||!!card),button('depart',T.depart,true,true))}`);
    const choose=c=>{
      selected=c.id;sceneAction=c.id;
      for(const a of choices)el('action-'+a.id).setAttribute('aria-pressed',String(a.id===selected));
      el('depart').disabled=false;
      const expected=bandAt(s.band.center+c.shiftMin,s.bandMin);
      bandDisplay(s,s.band,expected);
      const warning=el('choice-warning');let message='';
      if(!s.known && isPush(c.id)){
        const before=s.band.overlapMin/s.bandMin, after=expected.overlapMin/s.bandMin;
        message=T.blindIntro+' '+(Math.abs(before-after)<1e-8?'띠가 통째로 밀릴 뿐, 맞을 가능성은 그대로예요.':`띠의 겹친 길이가 달라져 맞을 가능성이 ${num(after*100,0)}%로 ${after<before?'줄어요':'늘어요'}. 다 벗어나려면 ${num(RULER.unmeasuredNeedMin)}분을 밀어야 해요.`);
      }else if(outlook?.choices.find(v=>v.id===c.id)?.fatal){
        const after=outlook.choices.find(v=>v.id===c.id).after;
        message=!outlook.weighed?T.notKnownMass:s.segmentIndex===3?T.notEnoughWarning:`이 일을 고르면 남은 구간을 다 써도 모자라요. 늦게 오게: ${num(after.lateNeedMin)}분 필요, ${num(after.lateMin)}분까지 · 일찍 오게: ${num(after.earlyNeedMin)}분 필요, ${num(after.earlyMin)}분까지.`;
      }else if(s.known&&s.segmentIndex===3&&!expected.clear)message=s.weighed?T.notEnoughWarning:T.notKnownMass;
      warning.hidden=!message;warning.textContent=message;viewDirty=true;
    };
    for(const choice of choices)if(choice.enabled)el('action-'+choice.id).onclick=()=>choose(choice);
    el('depart').onclick=()=>{if(selected)startSegment(selected);};
    el('undo').onclick=undo;
    hookInfo();focus('action-'+choices.find(c=>c.enabled).id);
  }
  function undo(){
    if(card||!actions.length)return;
    actions=actions.slice(0,-1);run=null;showChoose();
  }
  function startSegment(action){
    const s=state(), segment=SEGMENTS[s.segmentIndex];
    if(!segment)return showResult();
    const choice=actionChoices(setup,actions,card).find(c=>c.id===action);
    if(!choice?.enabled)return showChoose();
    const displayedBefore=pendingCard ? derive(setup,actions) : s;
    run={kind:'segment',action,segment,before:displayedBefore,shift:choice.shiftMin,elapsed:0,progress:0,duration:reduced ? .35 : segment.durationSec};
    phase='run';sceneAction=action;sceneTime=segment.startTime;
    renderPanel(`
      <div><div class="ce-kicker">${T.remaining} ${num(segment.remainingYears)}년</div><h2>${escape(segmentTitle(segment))}</h2>
      <p id="escort-run-caption" aria-live="off">${escape(actionLabel(action,s))} 중</p></div>
      <progress class="ce-progress" id="escort-progress" max="1" value="0"></progress>
      ${s.canAutoPass?text(T.autoClear):''}
    `,true,button('skip',T.skip,true));
    if(pendingCard)bandDisplay(displayedBefore);
    el('skip').onclick=finishRun;focus('skip');
  }
  function finishRun(){
    if(!run)return;
    const current=run;run=null;
    if(current.kind==='burst'){
      pendingCard=false;
      const next=afterBurst;afterBurst=null;
      next?.();return;
    }
    actions.push(current.action);sceneTime=current.segment.endTime;sceneAction='watch';
    if(actions.length===2&&!card){showPeri();return;}
    if(card&&pendingCard&&((card.spot==='outbound'&&actions.length===3)||(card.spot==='far'&&actions.length===4))){
      startBurst(()=>actions.length===4?showResult():showChoose());return;
    }
    if(actions.length===4){showResult();return;}
    showChoose();
  }
  function applyRewind(rewind){
    if(!rewind.enabled)return;
    setup=rewind.setup;actions=[];card=null;pendingCard=false;run=null;showChoose();
  }
  function showPeri(){
    const s=state();phase='peri';run=null;sceneAction='watch';sceneTime=90;
    const rewinds=!s.band.clear&&(!s.weighed||!s.remaining.canClear) ? rewindChoices(setup):[];
    const gate=setup.round===4?cardGate(setup,actions):null;
    let observed='';
    if(s.blindMin){const prior=ensemble(s.blindMin);if(s.startClear&&!s.band.clear)observed='밀지 않았다면 비켜 갈 혜성이었어요. 모르고 민 탓에 지구 칸으로 들어왔어요.';
      else if(!s.startClear&&s.band.clear)observed=prior.probability<.25-1e-9?'띠가 칸 밖으로 나갈 만큼 세게 밀었어요.': '이번에는 운이 좋았어요. 재기 전에는 어느 혜성이 오는지 알 수 없었어요.';
      else if(prior.probability<.25-1e-9)observed=`밀었을 때 지구 칸과 겹치는 길이가 줄어 모형 속 가능성이 ${num(prior.probability*100,0)}%였어요.`;
    }
    renderPanel(`
      <div>${lastActionText()}<h2>${T.periTitle}</h2>${text(s.setup.early?T.periKnown:T.periNarrow)}
      <div class="ce-status" data-clear="${s.band.clear}">${escape(statusText(s.band))}</div>${observed?text(observed):''}${text(remainingText(s))}</div>
      ${rewinds.length?`<section><h3>${T.rewindTitle}</h3><div class="ce-rewinds">${rewinds.map(r=>`<button type="button" id="escort-rewind-${r.id}"${r.enabled?'':' disabled'}>${escape(T[r.id==='early'?'rewindEarly':r.id==='ships'?'rewindShips':'rewindBoth'])}<small>${s.weighed?`${num(r.lateMin)}분 늦게 / ${num(r.earlyMin)}분 일찍 · ${r.canClear?T.canClear:T.notEnough}`:T.notKnownMass}</small></button>`).join('')}</div></section>`:''}
      ${gate?`<div>${button('last-card',T.lastCard,false,!gate.allowed)} ${tag(T.untried)}${gate.allowed?'':text(gate.reason)}</div>`:''}
    `,true,row(button('undo',T.undo),button('why',T.why),button('continue',T.continue,true)));
    // The run just ended with the earlier band. Only after entering this
    // screen animate the uncertainty narrowing.
    if(!reduced&&!s.setup.early&&el('band')?.animate) {
      const before=bandAt(s.blindMin,RULER.beforeMin), actual=s.band, node=el('band');
      node.animate([{left:clamp(coords(before.low),0,100)+'%',width:(clamp(coords(before.high),0,100)-clamp(coords(before.low),0,100))+'%'},
        {left:clamp(coords(actual.low),0,100)+'%',width:(clamp(coords(actual.high),0,100)-clamp(coords(actual.low),0,100))+'%'}],{duration:650,easing:'ease-out'});
    }
    for(const r of rewinds)if(r.enabled)el('rewind-'+r.id).onclick=()=>applyRewind(r);
    if(gate?.allowed)el('last-card').onclick=()=>showCard();
    el('undo').onclick=undo;el('continue').onclick=showChoose;
    hookInfo();focus('continue');
  }
  function showCard(){
    const gate=cardGate(setup,actions);
    if(!gate.allowed)return;
    let draft={accord:'early',spot:'peri',side:'back',strengthCms:0},confirmed=false;
    const preview=()=>cardPreview(setup,actions,draft);
    function fit(){draft.strengthCms=Math.min(preview().requiredCms,preview().capCms*1.3);}
    fit();
    openOverlay(T.lastTitle,`
      <div class="ce-headline"><span class="ce-badge">${T.badge}</span><span class="ce-badge">${T.hypothetical}</span><span class="ce-badge">${T.world}</span></div>
      ${tag(T.untried)}${text(T.lastIntro)}${text(T.lastCardNote)}
      <fieldset><legend>${T.accord}</legend><div class="ce-row">${button('accord-early',T.accordEarly)}${button('accord-late',T.accordLate)}</div></fieldset>
      <fieldset><legend>${T.timing}</legend><div class="ce-row">${CARD_SPOTS.map(spot=>button('spot-'+spot.id,spot.label+' · '+num(spot.minPerCms,1)+'분/cm/s')).join('')}</div></fieldset>
      <fieldset><legend>${T.side}</legend><div class="ce-row">${button('side-back',T.sideBack)}${button('side-front',T.sideFront)}</div></fieldset>
      <fieldset><legend>${T.strength}</legend>
        <label class="ce-option-label" for="escort-strength" id="escort-strength-label"></label>
        <input type="range" id="escort-strength" min="0" step="0.001" max="${preview().capCms*1.3}" aria-labelledby="escort-strength-label" />
        ${button('fit',T.fit)}<p id="escort-card-preview" aria-live="polite"></p><p id="escort-card-error" class="ce-note" hidden></p>
      </fieldset>${button('rewind-accord',T.rewindAccord)}
      <div class="ce-row">${button('burst',T.burst,true)}</div>
      ${text(T.lastDisclaimer)}`,'lastcard');
    function refresh(){
      const p=preview();
      for(const a of ['early','late'])el('accord-'+a).setAttribute('aria-pressed',String(draft.accord===a));
      for(const spot of CARD_SPOTS){const node=el('spot-'+spot.id);node.setAttribute('aria-pressed',String(draft.spot===spot.id));node.disabled=draft.accord==='late'&&spot.id!=='far';}
      for(const side of ['back','front']){const node=el('side-'+side);node.setAttribute('aria-pressed',String(draft.side===side));node.disabled=!CARD_SPOTS.find(s=>s.id===draft.spot).sides.includes(side);}
      el('strength').value=String(draft.strengthCms);
      el('strength-label').textContent=`${num(draft.strengthCms,2)} cm/s · 가설 모형 한도의 ${num(p.percent,0)}%`;
      const expected=arrivalText(p.expectedMin),lo=arrivalText(p.minShiftMin),hi=arrivalText(p.maxShiftMin);
      el('card-preview').textContent=`예상: ${expected} · 가설의 범위 ${lo} ~ ${hi}`;
      const msg=el('card-error');msg.hidden=p.allowed;msg.textContent=p.reason;
      el('burst').disabled=!p.allowed;
      el('burst').textContent=confirmed?T.confirmYes:T.burst;
      el('rewind-accord').hidden=draft.accord!=='late';
    }
    function change(fn){confirmed=false;fn();refresh();}
    for(const a of ['early','late'])el('accord-'+a).onclick=()=>change(()=>{draft.accord=a;if(a==='late')draft.spot='far';else if(draft.spot==='far')draft.spot='peri';if(draft.spot!=='far')draft.side='back';fit();});
    for(const spot of CARD_SPOTS)el('spot-'+spot.id).onclick=()=>change(()=>{draft.spot=spot.id;if(!spot.sides.includes(draft.side))draft.side='back';fit();});
    for(const side of ['front','back'])el('side-'+side).onclick=()=>change(()=>{draft.side=side;fit();});
    el('strength').oninput=()=>change(()=>{draft.strengthCms=Number(el('strength').value);});
    el('fit').onclick=()=>change(fit);
    el('rewind-accord').onclick=()=>change(()=>{draft.accord='early';draft.spot='peri';draft.side='back';fit();});
    el('burst').onclick=()=>{
      if(!preview().allowed)return;
      if(!confirmed){confirmed=true;el('card-error').hidden=false;el('card-error').textContent=T.confirm;el('burst').textContent=T.confirmYes;return;}
      card={...draft};pendingCard=true;closeOverlay();
      if(card.spot==='peri')startBurst(showChoose);else showChoose();
    };
    refresh();
  }
  function startBurst(next){
    phase='burst';sceneAction='watch';afterBurst=next;
    const before=derive(setup,actions);
    run={kind:'burst',before,shift:state().cardMin,elapsed:0,progress:0,duration:reduced ? .35 : 3};
    renderPanel(`<div><div class="ce-kicker">${T.hypothetical}</div><h2>${T.lastTitle}</h2><p id="escort-run-caption">${T.burstFrames[0]}</p></div>
      <progress class="ce-progress" id="escort-progress" max="1" value="0"></progress>`,true,button('skip',T.skip,true));
    if(!reduced)bandDisplay(before);
    el('skip').onclick=finishRun;focus('skip');
  }
  function showSummary(){
    const rows=sessionRecords.map(r=>`<li><strong>${escape(recordName(r))}</strong><small>${escape(T[r.outcome])}</small></li>`).join('');
    const matched=[];for(const r of sessionRecords)if(sessionRecords.some(other=>other!==r&&!evidenceProblem(r,other))&&!matched.includes(r.round))matched.push(r.round);
    const missing=[...new Set(sessionRecords.map(r=>r.round))].filter(r=>!matched.includes(r)).map(r=>{const kinds=sessionRecords.filter(v=>v.round===r).map(recordKind);return `판 ${r}: ${!kinds.includes('blind')?'모르는 채 밀기':!kinds.includes('informed')?'재고 나서 밀기':''} 기록이 더 필요해요.`;});
    openOverlay(T.summary,`<ul class="ce-session-list">${rows}</ul>${matched.length?text(`${missionName}의 근거가 모였어요. (판 ${matched.join(', ')})`,'ce-evidence'):''}${missing.map(m=>text(m)).join('')||(!matched.length?text(T.summaryMissing):'')}`,'summary');
  }
  function replayLeg(index, peri=false){actions=actions.slice(0,index);card=null;pendingCard=false;run=null;if(peri)showPeri();else showChoose();}
  function nextSetup(){const round=ROUNDS[setup.round-1];return setup.number!=null?makeSetup(setup.round,0,false,1,setup.number===9999?1:setup.number+1):setup.caseIndex===round.cases.length-1?makeSetup(setup.round,0,false,1,1):makeSetup(setup.round,setup.caseIndex+1);}
  function showResult(){
    const s=state();phase='result';sceneAction='watch';sceneTime=180;run=null;resultScanStart=reduced?null:performance.now();
    ordinal.set(setup.round,setup);
    const record=makeRecord(setup,actions,card);sessionRecords.push(record);
    const evidenceNew=!evidenceRounds.has(s.round)&&sessionRecords.some(other=>other!==record&&!evidenceProblem(record,other));
    if(evidenceNew)evidenceRounds.add(s.round);
    const items=[[T.fictional,diameterText(s.diameterM)],[T.mass,`${num(s.massKg/1e8,0)}억 kg · ${s.weighed?T.weighed:T.notWeighed}`],
      [T.band,`${num(s.bandMin,0)}분`],[T.blindPush,signedText(s.blindMin)],[T.informedPush,signedText(s.informedMin)],
      ...(card?[[T.cardPush,signedText(s.cardMin)]]:[]),[T.arrival,arrivalText(s.finalOffsetMin)]];
    const openLeg=lastOpenLeg(setup,actions,card), legRows=[], candidates=[];let blindLeg=null;
    for(let i=0;i<actions.length;i++){
      if(i===2)legRows.push(button('rewind-peri','근일점'));
      if(card&&i>=2)continue;
      const before=derive(setup,actions.slice(0,i));
      if(before.canAutoPass)continue;
      const action=actions[i], choice=actionChoices(setup,actions.slice(0,i)).find(c=>c.id===action), blind=!before.known&&isPush(action);
      if(blind&&blindLeg===null)blindLeg=i;
      const label=`${legNumber(i)} ${actionLabel(action,before)}${isPush(action)?` · ${signedText(choice.shiftMin)}`:''}`;
      legRows.push(`<button type="button" id="escort-rewind-leg-${i}">${escape(label)}${blind?tag(T.blindLeg):''}${i===openLeg?tag(T.openLeg):''}</button>`);candidates.push(i);
    }
    const rewinds=rewindChoices(setup).filter(r=>r.enabled);
    const next=nextSetup(), nextName=caseName(derive(next));
    const recommended=s.outcome==='insufficient'?(openLeg!=null?{id:'recommended-leg',label:`${legNumber(openLeg)}구간으로 되감기`,action:()=>replayLeg(openLeg)}:blindLeg!=null?{id:'recommended-leg',label:`${legNumber(blindLeg)}구간으로 되감기`,action:()=>replayLeg(blindLeg)}:rewinds.some(r=>r.canClear)?{id:'recommended-setup',label:rewindLabel(rewinds.find(r=>r.canClear).id),action:()=>applyRewind(rewinds.find(r=>r.canClear))}:setup.round===4?{id:'back-peri',label:T.backPeri,action:()=>replayLeg(2,true)}:null):null;
    saveStatus=onRecord?T.saving:T.temporary;
    renderPanel(`
      <div>${lastActionText()}<div class="ce-kicker">${T.resultDay}</div><h2 class="ce-status" data-clear="${s.band.clear}">${escape(T[s.outcome])}</h2>
        ${text(`혜성은 지구보다 ${arrivalText(s.finalOffsetMin)} 지나가요.`)}</div>
      <dl class="ce-result-table">${items.map(([a,b])=>`<div><dt>${escape(a)}</dt><dd>${escape(b)}</dd></div>`).join('')}</dl>
      ${s.startClear&&s.blindMin?text(T.initialClearWarning):''}${text(T.lessonResult)}${text(T.comparison)}<p id="escort-record-status" role="status">${escape(saveStatus)}</p>
      ${evidenceNew?text(`${missionName}의 근거가 모였어요.`,'ce-evidence'):''}
      <details class="ce-result-legs" ${s.outcome==='insufficient'?'open':''}><summary>${T.rewindLegs}</summary><div class="ce-rewinds">${legRows.join('')}</div></details>
      ${s.outcome==='insufficient'&&openLeg==null?text(T.noOpenLeg):''}
      ${s.outcome==='insufficient'&&rewinds.length?`<section><h3>${T.rewindTitle}</h3><div class="ce-rewinds">${rewinds.map(r=>`<button type="button" id="escort-result-rewind-${r.id}">${escape(rewindLabel(r.id))}<small>${s.weighed?`${num(r.lateMin)}분 늦게 / ${num(r.earlyMin)}분 일찍 · ${r.canClear?T.canClear:T.notEnough}`:T.notKnownMass}</small></button>`).join('')}</div></section>`:''}
      ${row(button('other-round',T.other),button('cards',T.cards),button('summary',T.summary))}
      ${recommended?button('next',`${T.next} · ${nextName}`):''}
    `,true,row(button('rerun',T.rerun),recommended?button(recommended.id,recommended.label,true):button('next',`${T.next} · ${nextName}`,true)));
    const save=++lastSave;
    if(onRecord)Promise.resolve().then(()=>onRecord(record)).then(value=>{
      const persistent=typeof value==='object'?value?.persistent:!!value;
      if(!finished&&phase==='result'&&save===lastSave)el('record-status').textContent=persistent?T.saved:T.temporary;
    },()=>{if(!finished&&phase==='result'&&save===lastSave)el('record-status').textContent=T.temporary;});
    el('rerun').onclick=()=>{setup=makeSetup(setup.round,setup.caseIndex,false,1,setup.number);actions=[];card=null;pendingCard=false;showChoose();};
    el('next').onclick=()=>{ordinal.set(setup.round,next);setup=next;actions=[];card=null;pendingCard=false;showChoose();};
    el('other-round').onclick=()=>showBrief(makeSetup(setup.round,setup.caseIndex,false,1,setup.number));
    el('summary').onclick=showSummary;
    for(const i of candidates)el('rewind-leg-'+i).onclick=()=>replayLeg(i);
    if(el('rewind-peri'))el('rewind-peri').onclick=()=>replayLeg(2,true);
    for(const r of rewinds)if(el('result-rewind-'+r.id))el('result-rewind-'+r.id).onclick=()=>applyRewind(r);
    if(recommended)el(recommended.id).onclick=recommended.action;
    hookInfo();focus(recommended?.id||'next');
  }
  function tick(now){
    if(finished)return;
    if(document.hidden){lastFrame=null;frameId=requestAnimationFrame(tick);return;}
    const dt=lastFrame==null?0:Math.min(.08,Math.max(0,(now-lastFrame)/1000));lastFrame=now;
    if(run){
      run.elapsed+=dt;run.progress=clamp(run.elapsed/run.duration);
      if(run.kind==='segment'){
        const {segment,before,shift,action,progress}=run;
        sceneTime=segment.startTime+(segment.endTime-segment.startTime)*progress;
        const rem=segment.remainingYears+(segment.endRemainingYears-segment.remainingYears)*progress;
        const pushing=isPush(action), pushProgress=pushing?escortPushProgress(getView()):progress;
        el('run-caption').textContent=`${actionLabel(action,before)} 중 · ${Math.round(segment.days*progress)}${T.stageDays} · ${T.remaining} ${num(rem)}년${pushing?' · '+T.laserDistance:segment.id===2?' · '+T.dustRetreat:segment.id===3?' · '+T.dustApproach:''}`;
        // Do not reveal the known band until the perihelion screen. During
        // the segment only the selected shift moves the old band.
        if(shift&&!reduced)bandDisplay(before,bandAt(before.band.center+shift*pushProgress,before.bandMin));
      }else {
        el('run-caption').textContent=T.burstFrames[run.progress<.42?0:run.progress<.64?1:2];
        if(!reduced)bandDisplay(run.before,bandAt(run.before.band.center+run.shift*clamp((run.progress-.45)/.4),run.before.bandMin));
      }
      el('progress').value=run.progress;viewDirty=true;
      if(run.progress>=1)finishRun();
    }
    if(phase==='result'&&resultScanStart!=null){const progress=clamp((now-resultScanStart)/850);bandDisplay(state(),undefined,null,progress>=1?undefined:-RULER.extentMin+2*RULER.extentMin*progress);if(progress>=1)resultScanStart=null;}
    if(viewDirty){paint();viewDirty=false;}
    frameId=requestAnimationFrame(tick);
  }
  function finish(){
    if(finished)return;
    let final=null;
    if(gpu&&!reduced){try{paint();if(gpu)final=snapshot(canvas);}catch{}}
    finished=true;doneResolve(final);
  }
  function dismiss(){if(!overlay.hidden)closeOverlay();else finish();}
  function key(event){
    if(event.key==='Escape'){
      event.preventDefault();event.stopImmediatePropagation();
      if(!event.repeat)dismiss();return;
    }
    if(event.key==='Tab'&&!overlay.hidden){
      const focusables=Array.from(overlayInner.querySelectorAll('button:not(:disabled):not([hidden]),input:not(:disabled),a[href]'));
      if(!focusables.length)return;
      const start=focusables[0],end=focusables.at(-1);
      if(event.shiftKey&&document.activeElement===start){event.preventDefault();end.focus();}
      else if(!event.shiftKey&&document.activeElement===end){event.preventDefault();start.focus();}
    }
    // Prevent gameplay shortcuts leaking behind the modal but leave normal
    // controls, including the arrow keys on range inputs, usable.
    event.stopPropagation();
  }
  try{
    document.body.append(dialog);dialog.showModal();
    dialog.oncancel=e=>{e.preventDefault();dismiss();};
    el('exit').onclick=finish;
    dialog.addEventListener('keydown',key,events);dialog.addEventListener('keyup',e=>e.stopPropagation(),events);
    signal?.addEventListener('abort',finish,{...events,once:true});
    document.addEventListener('visibilitychange',()=>{lastFrame=null;viewDirty=true;},events);
    window.addEventListener('resize',()=>{viewDirty=true;},events);
    if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(()=>{viewDirty=true;});observer.observe(renderHost);}
    if(renderer&&canvas&&!renderer.getContext().isContextLost()){
      renderHost.append(canvas);canvas.hidden=false;
      Object.assign(canvas.style,{width:'100%',height:'100%',position:'absolute',inset:'0'});
      canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();gpuOff();},events);
      if(qualityLevel>=3)renderer.setPixelRatio(oldRatio*.66);
      try{gpu=createEscortScene({renderer,ship,mobile,reduced});}
      catch{gpuOff();}
    }else gpuOff();
    showBrief();paint();
    if(first&&!reduced&&gpu)dissolve(first,dialog);else first?.remove();
    focus('start');frameId=requestAnimationFrame(tick);
    if(signal?.aborted)finish();
    return await done;
  }finally{
    finished=true;abort.abort();cancelAnimationFrame(frameId);observer?.disconnect();gpu?.dispose();flat?.dispose();
    if(canvas&&oldParent){
      const before=oldSibling?.parentNode===oldParent?oldSibling:null;
      oldParent.insertBefore(canvas,before);canvas.hidden=false;
      if(oldStyle==null)canvas.removeAttribute('style');else canvas.setAttribute('style',oldStyle);
      if(renderer){renderer.setPixelRatio(oldRatio);renderer.setSize(oldWidth,oldHeight,false);}
    }
    first?.remove();dialog.close();dialog.remove();
  }
}
