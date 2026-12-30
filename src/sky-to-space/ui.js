import {TERMS, TERM_GROUPS, milestoneAt, recommendedTerm} from './terms.js';
import './lesson.css';

export function altitudeLabel(hM){return hM<1000?Math.round(hM)+'m':hM<100000?(hM/1000).toFixed(1)+'km':Math.round(hM/1000)+'km';}
const button=(id,text,cls='',action=id)=>`<button type="button" id="ascent-${id}" class="${cls}" data-act="${action}">${text}</button>`;
const kmText=km=>Number(km.toFixed(4)).toString()+'km';
const quick=(km,act='height')=>`<button type="button" data-act="${act}" data-km="${km}">${kmText(km)}</button>`;
const cards=TERM_GROUPS.map(group=>`<section class="ss-term-group"><h3>${group.label}</h3><div class="ss-term-rows">${group.terms.map(t=>`<div class="ss-term-row">
  <button type="button" class="ss-term-name" data-act="term" data-term="${t.id}" aria-pressed="false">${t.ko}<small>${t.en}</small></button>
  <button type="button" class="ss-term-toggle" data-act="toggle" data-term="${t.id}" aria-label="${t.ko} 효과" aria-pressed="true">켜짐</button>
</div>`).join('')}</div></section>`).join('');

export function mountLessonUI({reduced=false,onAction,signal}={}) {
  const dialog=document.createElement('dialog');
  dialog.id='earth-ascent';dialog.setAttribute('aria-label','노을에서 우주까지');
  const heightChoice=`<button type="button" id="ascent-height-lab" data-act="height-lab" class="${reduced?'ss-primary':''}"><strong>높이만 바꾸기</strong><small>태양의 방향을 고정한 채 고도별 장면을 비교해요.</small></button>`;
  const autoChoice=`<button type="button" id="ascent-auto" data-act="auto" class="${reduced?'':'ss-primary'}"><strong>자동으로 보기</strong><small>조작 없이 약 90초 동안 올라가요.</small></button>`;
  dialog.innerHTML=`<header class="ss-header">
    <div><div class="ss-alt"><small>고도</small><output id="ascent-height" aria-live="off">0m</output></div><p class="ss-phase" id="ascent-phase">노을의 해상 실험대</p></div>
    <div class="ss-header-actions">${button('terms','용어')}${button('pause','일시정지')}${button('exit','종료')}</div>
  </header>
  <div class="ss-main">
    <section class="ss-stage" aria-label="고도별 우주 장면">
      <div class="ss-render" tabindex="0" role="group" aria-label="지구에서 우주까지 3D 장면"></div>
      <div class="ss-context">가상 해안 · 시간 압축</div>
      <div class="ss-fallback" id="ascent-fallback" hidden><div class="ss-flat-card">
       <svg viewBox="0 0 320 162" role="img" aria-label="지구 곡률과 지평선 원리"><rect width="320" height="162" fill="#111627"/>
       <circle id="ascent-flat-sun" cx="85" cy="53" r="14" fill="#facc8d"/>
       <path id="ascent-flat-ground" d="M0 93Q160 93 320 93L320 162H0Z" fill="#314a70"/>
       <path id="ascent-flat-horizon" d="M0 93Q160 93 320 93" stroke="#99c6ee" fill="none" stroke-width="1.5"/>
       <path d="M0 50H320" stroke="#829eb9" stroke-dasharray="4 5" fill="none"/>
       <text x="236" y="45" font-size="10" fill="#d7e6f5">눈높이</text></svg>
       <p id="ascent-flat-label">글과 원리 그림으로 보기</p><p id="ascent-flat-term"></p></div>
      </div>
      <div class="ss-note-group" id="ascent-note-group" hidden><p class="ss-note" id="ascent-note"></p></div>
      <div class="ss-controls" id="ascent-controls" hidden>
        <button id="ascent-left" type="button" aria-label="왼쪽으로 이동">←</button><small id="ascent-steer">좌우로 밀기 · 방향키</small><button id="ascent-right" type="button" aria-label="오른쪽으로 이동">→</button>
      </div>
      <div class="ss-overlay" id="ascent-ready"><div class="ss-card">
       <p class="ss-kicker">지구 대기 관찰 수업</p><h1>노을에서 우주까지</h1>
       <p>태양이 보이지 않아도 더 높이 올라가면 다시 볼 수 있을까요?</p>
       <div class="ss-mode-list">
       ${reduced?heightChoice+autoChoice:autoChoice+`<button type="button" id="ascent-manual" data-act="manual"><strong>직접 조종</strong><small>좌우로 이동해 바람 고리와 표식을 만나요.</small></button>`+heightChoice}
       ${button('return-ready','지구 관측으로','','exit')}
       </div><p class="ss-side-label" style="margin:12px 0 0">교육용 고도 모형 · 실제 발사 시간과 다릅니다.</p></div>
      </div>
      <div class="ss-overlay" id="ascent-paused" hidden><div class="ss-card"><h2>일시정지</h2><p>같은 장면에서 다시 시작할 수 있어요.</p><div class="ss-mode-list">${button('resume','계속 보기','ss-primary','pause')}${button('paused-terms','용어 비교','','terms')}${button('paused-exit','지구 관측으로','','exit')}</div></div></div>
      <div class="ss-overlay" id="ascent-arrived" hidden><div class="ss-card"><p class="ss-kicker">고도 목표 도달</p><h2>400km 도착!</h2><p>우리가 높이 올라갈수록 지평선은 눈높이보다 아래로 내려가요. 아까 지구에 가려졌던 해를 다시 볼 수 있지요.</p><div class="ss-mode-list">${button('arrived-height','높이만 바꾸기','ss-primary','height-lab')}${button('replay','다시 보기')}${button('arrived-exit','지구 관측으로','','exit')}</div></div></div>
    </section>
    <aside class="ss-panel" aria-label="용어와 고도 비교" id="ascent-panel" hidden>
      <div class="ss-panel-head"><h2 id="ascent-panel-title" tabindex="-1">용어와 고도 비교</h2>${button('panel-close','닫기','','close-panel')}</div>
      <p class="ss-muted" id="ascent-quality"></p>
      <fieldset><legend>고도 바꾸기 · 높이를 바꾸면 태양 −4.5° 고정</legend>
        <output id="ascent-precise" for="ascent-slider"></output>
        <input id="ascent-slider" type="range" min="0" max="400" step="0.01" value="0" aria-label="비교 고도(킬로미터)">
        <div class="ss-quick-heights">${[0,9,19.7004,400].map(km=>quick(km)).join('')}</div>
        <p class="ss-compare-result" id="ascent-geometry" aria-live="off"></p>
      </fieldset>
      <div class="ss-panel-actions">${button('cloud-cover','구름으로 가리기')}${button('current','지금 화면에서 비교')}${button('expand','설명 크게 보기')}${button('tour','하나씩 보기')}${button('all-off','모두 끄기')}${button('all-on','모두 켜기')}</div>
      <p id="ascent-recommend" class="ss-muted"></p>
      <section class="ss-detail" id="ascent-detail"><h3 id="ascent-term-title"></h3><p class="ss-definition" id="ascent-term-summary"></p><p id="ascent-term-question"></p><p class="ss-muted" id="ascent-term-condition"></p>
        <div class="ss-panel-actions">${button('preset','잘 보이는 높이로','ss-primary')}${button('detail-toggle','효과 끄기')}</div>
        <div class="ss-quick-heights" id="ascent-term-heights"></div>
        <div id="ascent-principle" hidden></div>
        <p class="ss-side-label" id="ascent-off-state"></p>
      </section>
      <section id="ascent-tour-panel" class="ss-tour" hidden><p id="ascent-tour-stage"></p><div class="ss-tour-actions">${button('previous','이전','','tour-previous')}${button('next','다음','','tour-next')}${button('tour-pause','정지')}${button('tour-exit','나가기','','tour-exit')}</div></section>
      ${cards}<div class="ss-panel-actions">${button('back-lesson','수업으로 돌아가기','ss-primary','close-panel')}${button('panel-exit','지구 관측으로','','exit')}</div>
    </aside>
  </div><div id="ascent-announcer" class="ss-screenreader" role="status" aria-live="polite" aria-atomic="true"></div>`;
  dialog.addEventListener('click',e=>{
    const target=e.target.closest('button[data-act]');if(!target||target.disabled)return;
    onAction?.(target.dataset.act,target.dataset.term??(target.dataset.km!=null?Number(target.dataset.km)*1000:undefined),e);
  },{signal});
  dialog.querySelector('#ascent-slider').addEventListener('input',e=>onAction?.('height',Number(e.target.value)*1000,e),{signal});
  const ui={dialog,host:dialog.querySelector('.ss-render'),stage:dialog.querySelector('.ss-stage'),panel:dialog.querySelector('.ss-panel'),el:id=>dialog.querySelector('#ascent-'+id)};
  return ui;
}
export function renderHUD(ui,frame,view={}) {
  const {el,dialog}=ui;
  const hM=Number(frame.hM)||0, m=milestoneAt(hM);
  const visible=Number(frame.geometricDisk01)||0,dip=(Number(frame.dipRad)||0)*180/Math.PI;
  el('height').textContent=altitudeLabel(hM);el('phase').textContent=m[1];
  dialog.dataset.heightM=hM.toFixed(3);dialog.dataset.sunVisible=visible.toFixed(5);
  dialog.dataset.phase=view.phase;dialog.dataset.mode=view.mode;
  dialog.dataset.quality=String(frame.quality??0);
  el('terms').disabled=view.phase==='ready';el('pause').disabled=view.panel||!['running','paused'].includes(view.phase);
  el('pause').textContent=view.phase==='paused'?'계속 보기':'일시정지';
  el('ready').hidden=view.panel||view.phase!=='ready';
  el('paused').hidden=view.panel||view.phase!=='paused';
  el('arrived').hidden=view.panel||view.phase!=='arrived';
  el('controls').hidden=view.panel||view.phase!=='running'||view.mode!=='manual';
  el('note-group').hidden=view.panel||view.phase!=='running'||!view.note;
  el('note').textContent=view.note||'';
  el('steer').textContent=view.feedback||'좌우로 밀기 · 방향키';
  if (view.announce) el('announcer').textContent=view.announce;
  if(view.panel){
    if(document.activeElement!==el('slider'))el('slider').value=String(hM/1000);
    el('precise').textContent=`고도 ${(hM/1000).toFixed(4)}km · 판정상 해 원반 ${Math.round(visible*100)}%`;
    el('geometry').textContent=`지평선 하강 ${dip.toFixed(2)}° · ${visible<=.0001?'지구에 가려짐':view.cloudCover?'구름 가림 비교':visible<.9999?'원반 일부가 보임':'원반 전체가 지평선 위'}`;
    el('quality').textContent=view.activeQuality||'간편 표현';
  }
  el('fallback').hidden=!view.flat;
  if(view.flat){
    const y=93+Math.min(50,dip*2);
    const d=`M0 ${y-8} Q160 ${y} 320 ${y-8}`;
    el('flat-ground').setAttribute('d',d+'L320 162H0Z');el('flat-horizon').setAttribute('d',d);
    const sunY=93+(1-visible)*18-visible*14;
    el('flat-sun').setAttribute('cy',sunY.toFixed(2));
    el('flat-label').textContent=`원리 그림 · ${altitudeLabel(hM)} · ${visible<=.0001?'해는 지구에 가려져요':visible<.9999?'해의 일부가 보여요':'해가 지평선 위에 있어요'}`;
    el('flat-term').textContent=view.term?.summary||m[2];
  }
}

export function renderPanel(ui,view) {
  const {el,dialog}=ui,term=view.term;
  ui.panel.hidden=!view.panel;dialog.dataset.panel=view.expanded?'expanded':view.panel?'open':'closed';
  if(!view.panel)return;
  el('panel-title').textContent=view.heightLab?'높이만 바꾸기':'용어와 고도 비교';
  el('expand').textContent=view.expanded?'장면과 함께 보기':'설명 크게 보기';
  el('cloud-cover').setAttribute('aria-pressed',String(view.cloudCover));el('cloud-cover').textContent=view.cloudCover?'구름 가림 해제':'구름으로 가리기';
  el('recommend').textContent='지금 추천 · '+recommendedTerm(view.heightM).ko;
  el('term-title').textContent=term.ko+' · '+term.en;
  el('term-summary').textContent=term.summary;el('term-question').textContent=term.question;
  el('term-condition').textContent=view.notice||'현재 장면을 유지해 효과를 비교하거나 대표 높이로 이동할 수 있어요.';
  el('off-state').textContent='효과 끄기 · '+term.offState;
  const enabled=view.effects.has(term.id)&&!view.blocked.has(term.id);
  el('detail-toggle').textContent=enabled?'효과 끄기':'효과 켜기';
  el('detail-toggle').disabled=view.blocked.has(term.id)||term.requires.some(x=>!view.effects.has(x));
  if(el('term-heights').dataset.term!==term.id){el('term-heights').dataset.term=term.id;el('term-heights').innerHTML=term.preset.heightsKm.map(km=>quick(km,'term-height')).join('');}
  for(const b of dialog.querySelectorAll('[data-act="term"]'))b.setAttribute('aria-pressed',String(b.dataset.term===term.id));
  for(const b of dialog.querySelectorAll('[data-act="toggle"]')){
    const item=TERMS.find(t=>t.id===b.dataset.term),active=view.effects.has(item.id)&&!view.blocked.has(item.id);
    b.disabled=view.blocked.has(item.id)||item.requires.some(x=>!view.effects.has(x));
    b.setAttribute('aria-pressed',String(active));b.textContent=active?'켜짐':view.blocked.has(item.id)?'미지원':'꺼짐';
  }
  const p=el('principle');p.hidden=!(term.id==='E07'||(term.id==='E05'&&(view.reduced||view.flat)));
  if(!p.hidden&&term.id==='E07')p.innerHTML='<svg viewBox="0 0 280 90" role="img" aria-label="평면과 구면의 단면 비교" style="width:100%;height:auto"><path d="M15 30H265" stroke="#7e9bae" stroke-dasharray="4 4"/><text x="15" y="24" fill="#e2e8f0" font-size="12">평면</text><path d="M15 72Q140 -14 265 72" stroke="#c4f5ec" fill="none" stroke-width="2"/><text x="15" y="85" fill="#e2e8f0" font-size="12">구면 · 휘어짐 4배 확대 도식</text></svg>';
  else if(!p.hidden)p.innerHTML='<svg viewBox="0 0 280 72" role="img" aria-label="수증기 응결 원리 그림" style="width:100%;height:auto"><path d="M140 7L127 24V60H153V24Z" fill="#c7d7e6"/><path d="M140 18L100 47Q140 64 180 47Z" fill="#9ac9e7" opacity=".5"/><text x="12" y="66" fill="#e2e8f0" font-size="12">원리 그림 · 얇은 응결층</text></svg>';
  else p.replaceChildren();
  el('tour-panel').hidden=!view.tour;
  renderTour(ui,view.tour);
}
export function renderTour(ui,tour){
  if(!tour)return;
  ui.el('tour-stage').textContent=`${tour.index+1}/12 · ${TERMS[tour.index].ko} · ${tour.label}`;
  ui.el('tour-pause').textContent=tour.running?'정지':'계속';
  ui.el('previous').disabled=tour.index<=0;ui.el('next').disabled=tour.index>=TERMS.length-1;
}
