import {
  ROUNDS, SEGMENTS, RULER, CARD_SPOTS, IMPULSE, makeSetup, derive, actionChoices, bandAt,
  rewindChoices, cardGate, cardPreview, makeRecord,
} from './escort-core.js';
import {
  T, WHY, CARDS, num, arrivalText, signedText, diameterText, caseTitle, profileText,
  statusText, segmentTitle, actionLabel, actionDetail, bandText, remainingText,
} from './escort-texts.js';
import { createEscortScene } from './escort-scene.js';
import { createEscortFlat, renderOrbit } from './escort-flat.js';
import { snapshot, dissolve } from '../landing/landing-transition.js';
import './escort.css';

const clamp = (v, a=0, b=1) => Math.min(b, Math.max(a,v));
const escape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button = (id, text, primary=false, disabled=false) =>
  `<button type="button" id="escort-${id}"${primary?' class="ce-primary"':''}${disabled?' disabled':''}>${escape(text)}</button>`;
const row = (...items) => `<div class="ce-row">${items.join('')}</div>`;
const text = (value, cls='') => `<p${cls ? ` class="${cls}"` : ''}>${escape(value)}</p>`;
const coords = min => (min+RULER.extentMin)/(2*RULER.extentMin)*100;

function rulerTemplate() {
  return `<section class="ce-ruler" aria-label="${T.ruler}">
    <div class="ce-ruler-head"><span>${T.rulerLeft}</span><strong>${T.ruler}</strong><span>${T.rulerRight}</span></div>
    <div class="ce-track" aria-hidden="true"><div class="ce-axis"></div>
      ${[-21,-14,-7,0,7,14,21].map(min=>`<span class="ce-tick" style="left:${coords(min)}%"><span>${Math.abs(min)}</span></span>`).join('')}
      <div class="ce-earth"><span>${T.earthSlot}</span></div>
      <div class="ce-band" id="escort-band"></div><div class="ce-band ce-preview" id="escort-preview" hidden></div>
      <div class="ce-band-off" id="escort-band-off" hidden></div>
    </div>
    <p id="escort-band-note" role="status"></p>
  </section>`;
}

export async function runCometEscort(options={}) {
  const { renderer, ship, first, mobile=false, qualityLevel=0, onRecord, signal } = options;
  const reduced = options.reduced ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  const roundLimit = options.roundLimit===3 ? 3 : 4;
  if (signal?.aborted) return null;
  const dialog=document.createElement('dialog');
  dialog.id='comet-escort';dialog.setAttribute('aria-label',T.title);
  dialog.innerHTML=`<div class="ce-shell">
    <header class="ce-head"><div><div class="ce-headline"><span class="ce-badge">${T.badge}</span><h1>${T.title}</h1></div>
    <div class="ce-case" id="escort-case"></div><div id="escort-profile"></div></div>${button('exit',T.exit)}</header>
    <main class="ce-main">
      <section class="ce-stage" aria-label="${T.orbit}"><div class="ce-render"></div>
        <aside class="ce-top-stage" aria-label="${T.orbit}"><canvas style="width:100%;height:72px;display:block" aria-label="${T.orbit}" role="img"></canvas></aside>
        <div class="ce-stage-note"><span id="escort-dust"></span><span id="escort-flat-note" hidden>${T.no3D}</span></div><div class="ce-flash"></div>
      </section><section class="ce-panel"><div class="ce-panel-inner"></div></section>
    </main>
  </div><div class="ce-overlay" role="dialog" aria-modal="true" hidden><div class="ce-overlay-inner"></div></div>`;
  const el = id=>dialog.querySelector('#escort-'+id);
  const shell=dialog.querySelector('.ce-shell'), renderHost=dialog.querySelector('.ce-render');
  const panel=dialog.querySelector('.ce-panel'), inner=dialog.querySelector('.ce-panel-inner');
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
  let viewDirty=true, saveStatus='', lastSave=0, lastFrame=null;

  const ordinal=new Map();
  const state=()=>derive(setup,actions,card);
  const getView=()=>({time:sceneTime,action:sceneAction,phase,progress:run?run.progress:0,
    running:phase==='run'||phase==='burst',ships:setup.ships});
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
      if(rendered)el('dust').textContent=`${T.dust} ${num(rendered.dust)}배 · ${T.ship} ${num(rendered.distance)}배 (${T.dustHint})`;
      // One restrained flash, and no fragments or weapon representation.
      flash.style.opacity=!reduced && phase==='burst' && view.progress>.41 && view.progress<.53 ? String(Math.sin((view.progress-.41)/.12*Math.PI)*.45):'0';
    } catch {
      if(gpu){ gpuOff(); try{paint();}catch{} }
    }
  }
  function bandDisplay(s, band=s.band, preview=null) {
    const draw=(id,b,w)=>{
      const node=el(id);if(!node)return;
      const outside=b.high < -RULER.extentMin || b.low > RULER.extentMin;
      node.hidden=outside;
      if(outside)return;
      const a=clamp(coords(b.low),0,100),z=clamp(coords(b.high),0,100);
      node.style.left=a+'%';node.style.width=Math.max(.8,z-a)+'%';
      node.dataset.clear=String(b.clear);node.dataset.unknown=String(w>=RULER.beforeMin-.01);
    };
    draw('band',band,s.bandMin);
    if(preview)draw('preview',preview,s.bandMin);else if(el('preview'))el('preview').hidden=true;
    const off=el('band-off'), outside=band.low<-RULER.extentMin||band.high>RULER.extentMin;
    if(off){off.hidden=!outside;if(outside){
      off.textContent=band.center<0?'◀':'▶';off.style.left=band.center<0?'0':'auto';off.style.right=band.center<0?'auto':'0';
    }}
    const note=el('band-note');if(note)note.textContent=(outside?`자 밖 · ${arrivalText(band.center)} · `:'')+bandText(band,s);
  }
  function renderPanel(html, ruler=true){
    inner.innerHTML=(ruler?rulerTemplate():'')+html;
    panel.scrollTop=0;
    dialog.dataset.phase=phase;
    const s=state();el('case').textContent=caseTitle(s);el('profile').textContent=profileText(s);
    if(ruler)bandDisplay(s);
    viewDirty=true;
  }
  function openOverlay(title, html, type, focusId='overlay-close'){
    overlayFocus=document.activeElement;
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
    openOverlay(kind==='why'?T.why:T.cards,`<dl>${items.map(([q,a])=>`<div><dt>${escape(q)}</dt><dd>${escape(a)}</dd></div>`).join('')}</dl>`,kind);
  }
  const hookInfo=()=>{
    if(el('why'))el('why').onclick=()=>showInfo('why');
    if(el('cards'))el('cards').onclick=()=>showInfo('cards');
  };
  function showBrief(newSetup=setup) {
    setup=newSetup;actions=[];card=null;phase='brief';selected=null;sceneTime=0;sceneAction='watch';run=null;pendingCard=false;
    renderPanel(`
      <div><div class="ce-kicker">${T.briefing}</div><h2>${T.rounds}</h2>
      <div class="ce-rounds">${ROUNDS.slice(0,roundLimit).map(r=>`<button id="escort-round-${r.round}" type="button" aria-pressed="${r.round===setup.round}"><strong>판 ${r.round} · ${diameterText(r.diameterM)}</strong><small>혜성 ${r.cases.length}개</small></button>`).join('')}</div></div>
      <div>${T.intro.map(v=>text(v)).join('')}${text(T.roundIntro[setup.round-1])}</div>
      ${row(button('cards',T.cards),button('why',T.why))}
      ${button('start',T.start,true)}
    `,false);
    for(const r of ROUNDS.slice(0,roundLimit)){
      el('round-'+r.round).onclick=()=>{showBrief(makeSetup(r.round,ordinal.get(r.round)||0));focus('round-'+r.round);};
    }
    el('start').onclick=()=>showChoose();
    hookInfo();
  }
  function showChoose(){
    const s=state();
    if(s.complete){showResult();return;}
    selected=null;phase='choose';sceneTime=SEGMENTS[s.segmentIndex].startTime;sceneAction='watch';
    if(s.canAutoPass){startSegment('watch');return;}
    const segment=SEGMENTS[s.segmentIndex], choices=actionChoices(setup,actions,card);
    renderPanel(`
      <div><div class="ce-kicker">${T.remaining} ${num(segment.remainingYears)}년</div><h2>${escape(segmentTitle(segment))}</h2>
      ${text(T.choice)}</div>
      <div class="ce-actions">${choices.map(c=>`<button type="button" id="escort-action-${c.id}" data-action="${c.id}" aria-pressed="false"${c.enabled?'':' disabled'}><strong>${escape(actionLabel(c.id,s))}</strong><small>${escape(actionDetail(c,s))}</small></button>`).join('')}</div>
      <p id="escort-choice-warning" class="ce-note" hidden></p>
      ${row(button('why',T.why),button('undo',T.undo,false,actions.length===0||!!card),button('depart',T.depart,true,true))}
    `);
    const choose=c=>{
      selected=c.id;sceneAction=c.id;
      for(const a of choices)el('action-'+a.id).setAttribute('aria-pressed',String(a.id===selected));
      el('depart').disabled=false;
      const expected=bandAt(s.band.center+c.shiftMin,s.bandMin);
      bandDisplay(s,s.band,expected);
      const warning=el('choice-warning');let message='';
      if(!s.known && (c.id==='front'||c.id==='back'))message=T.blindWarning;
      else if(s.segmentIndex===3&&!expected.clear)message=T.notEnoughWarning;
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
      ${s.canAutoPass?text(T.autoClear):''}${button('skip',T.skip,true)}
    `);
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
    const rewinds=!s.remaining.canClear&&!s.band.clear ? rewindChoices(setup):[];
    const gate=setup.round===4?cardGate(setup,actions):null;
    renderPanel(`
      <div><h2>${T.periTitle}</h2>${text(s.setup.early?T.periKnown:T.periNarrow)}
      <div class="ce-status" data-clear="${s.band.clear}">${escape(statusText(s.band))}</div>${text(remainingText(s))}</div>
      ${rewinds.length?`<section><h3>${T.rewindTitle}</h3><div class="ce-rewinds">${rewinds.map(r=>`<button type="button" id="escort-rewind-${r.id}"${r.enabled?'':' disabled'}>${escape(T[r.id==='early'?'rewindEarly':r.id==='ships'?'rewindShips':'rewindBoth'])}<small>${num(r.lateMin)}분 늦게 / ${num(r.earlyMin)}분 일찍 · ${r.canClear?T.canClear:T.notEnough}</small></button>`).join('')}</div></section>`:''}
      ${gate?`<div>${button('last-card',T.lastCard,false,!gate.allowed)}${gate.allowed?'':text(gate.reason)}</div>`:''}
      ${row(button('undo',T.undo),button('why',T.why),button('continue',T.continue,true))}
    `);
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
      ${text(T.lastIntro)}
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
      <progress class="ce-progress" id="escort-progress" max="1" value="0"></progress>${button('skip',T.skip,true)}`);
    if(!reduced)bandDisplay(before);
    el('skip').onclick=finishRun;focus('skip');
  }
  function showResult(){
    const s=state();phase='result';sceneAction='watch';sceneTime=180;run=null;
    ordinal.set(setup.round,setup.caseIndex);
    const record=makeRecord(setup,actions,card);
    const items=[[T.fictional,diameterText(s.diameterM)],[T.mass,`${num(s.massKg/1e8,0)}억 kg · ${s.weighed?T.weighed:T.notWeighed}`],
      [T.band,`${num(s.bandMin,0)}분`],[T.blindPush,signedText(s.blindMin)],[T.informedPush,signedText(s.informedMin)],
      ...(card?[[T.cardPush,signedText(s.cardMin)]]:[]),[T.arrival,arrivalText(s.finalOffsetMin)]];
    saveStatus=onRecord?T.saving:T.temporary;
    renderPanel(`
      <div><div class="ce-kicker">${T.resultDay}</div><h2 class="ce-status" data-clear="${s.band.clear}">${escape(T[s.outcome])}</h2>
        ${text(`혜성은 지구보다 ${arrivalText(s.finalOffsetMin)} 지나가요.`)}</div>
      <dl class="ce-result-table">${items.map(([a,b])=>`<div><dt>${escape(a)}</dt><dd>${escape(b)}</dd></div>`).join('')}</dl>
      ${s.startClear&&s.blindMin?text(T.initialClearWarning):''}${text(T.lessonResult)}${text(T.comparison)}<p id="escort-record-status" role="status">${escape(saveStatus)}</p>
      ${s.outcome==='insufficient'&&setup.round===4?button('back-peri',T.backPeri):''}
      ${row(button('rerun',T.rerun),button('next',T.next,true))}
      ${row(button('other-round',T.other),button('cards',T.cards))}
    `);

    const save=++lastSave;
    if(onRecord)Promise.resolve().then(()=>onRecord(record)).then(value=>{
      const persistent=typeof value==='object'?value?.persistent:!!value;
      if(!finished&&phase==='result'&&save===lastSave)el('record-status').textContent=persistent?T.saved:T.temporary;
    },()=>{if(!finished&&phase==='result'&&save===lastSave)el('record-status').textContent=T.temporary;});
    el('rerun').onclick=()=>{setup=makeSetup(setup.round,setup.caseIndex);actions=[];card=null;pendingCard=false;showChoose();};
    el('next').onclick=()=>{
      const i=(setup.caseIndex+1)%s.roundData.cases.length;
      ordinal.set(setup.round,i);setup=makeSetup(setup.round,i);actions=[];card=null;pendingCard=false;showChoose();
    };
    el('other-round').onclick=()=>showBrief(makeSetup(setup.round,setup.caseIndex));
    if(el('back-peri'))el('back-peri').onclick=()=>{actions=actions.slice(0,2);card=null;pendingCard=false;showPeri();};
    hookInfo();focus('rerun');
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
        el('run-caption').textContent=`${actionLabel(action,before)} 중 · ${Math.round(segment.days*progress)}${T.stageDays} · ${T.remaining} ${num(rem)}년${segment.id===2?' · '+T.dustRetreat:segment.id===3?' · '+T.dustApproach:''}`;
        // Do not reveal the known band until the perihelion screen. During
        // the segment only the selected shift moves the old band.
        if(shift&&!reduced)bandDisplay(before,bandAt(before.band.center+shift*progress,before.bandMin));
      }else {
        el('run-caption').textContent=T.burstFrames[run.progress<.42?0:run.progress<.64?1:2];
        if(!reduced)bandDisplay(run.before,bandAt(run.before.band.center+run.shift*clamp((run.progress-.45)/.4),run.before.bandMin));
      }
      el('progress').value=run.progress;viewDirty=true;
      if(run.progress>=1)finishRun();
    }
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
