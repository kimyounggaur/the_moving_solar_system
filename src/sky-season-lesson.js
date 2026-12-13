import { constellationsAt, readTransitions } from './sky-seasons.js';
import { koNames } from './sky-names.js';
import { stateAt } from './real-orbits/ephemeris.js';
import { julianDate } from './real-orbits/orbit-core.js';
import { createSolarMission } from './exploration/solarTimeMissions.ts';
import { kstLabel, shiftQuarter } from './exploration/solarTimeEvidence.ts';
import './sky-season-lesson.css';

const offset=9*3600000;
const DEG=Math.PI/180;
const lower=Date.UTC(1980,0,1),upper=Date.UTC(2071,0,1)-offset;
const linePreference=lesson=>document.dispatchEvent(new CustomEvent('solar-time:constellations',{detail:{lesson}}));
const modelTime=(year,month)=>Date.UTC(year,month,15,3);
const place=(element,x,y)=>{
  element.setAttribute('cx',x);
  element.setAttribute('cy',y);
};

// The same orbit diagram is used in WebGL and the entirely flat fallback.
export function createStarsPanel(api) {
  const box = document.createElement('section');
  box.className='season-lab';
  box.setAttribute('aria-labelledby','season-title');
  box.hidden=true;
  box.innerHTML=`
    <header><h2 id="season-title">계절 별자리</h2><button type="button" data-close>닫기</button></header>
    <p>지구에서 태양 쪽과 반대쪽을 본 뒤 세 달 뒤의 방향과 비교하세요.</p>
    <div class="season-actions">
      <button type="button" data-actual aria-pressed="true">실제 날짜</button>
      <button type="button" data-model aria-pressed="false">공전 모형</button>
    </div>
    <label data-model-slider hidden>모형 속 지구의 위치
      <input type="range" min="0" max="11" step="1" aria-label="지구가 공전하는 달">
    </label>
    <p data-now></p>
    <svg class="season-svg" viewBox="0 0 300 218" role="img" aria-label="태양과 지구를 위에서 본 모습">
      <defs>
        <radialGradient id="seasonGlow"><stop stop-color="#ffc05a" stop-opacity=".62"/><stop offset="1" stop-color="#ffc05a" stop-opacity="0"/></radialGradient>
        <marker id="seasonSun" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path fill="#ffd98b" stroke="none" d="M0 0L6 3L0 6Z"/></marker>
        <marker id="seasonNight" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path fill="#9be0ff" stroke="none" d="M0 0L6 3L0 6Z"/></marker>
      </defs>
      <circle cx="150" cy="109" r="58" fill="none" stroke="#43607a" stroke-width="1.2" stroke-dasharray="3 4"/>
      <circle cx="150" cy="109" r="100" fill="none" stroke="#30475b"/>
      <line data-day-axis stroke="#ffd98b" marker-end="url(#seasonSun)"/>
      <line data-night-axis stroke="#9be0ff" stroke-dasharray="4 3" marker-end="url(#seasonNight)"/>
      <circle cx="150" cy="109" r="25" fill="url(#seasonGlow)" stroke="none"/>
      <circle cx="150" cy="109" r="10" fill="#ffce69" stroke="none"/>
      <circle data-earth r="7" fill="#42a8e8" stroke="#b2edff"/>
      <g stroke="none" font-size="13" fill="#f7fcff" text-anchor="middle" font-weight="700">
        <text x="150" y="86">태양</text><text data-earth-label>지구</text>
      </g>
    </svg>
    <div class="season-pair">
      <div>태양 뒤쪽 별자리<strong data-sun></strong></div>
      <div>한밤중 방향의 별자리<strong data-night></strong></div>
    </div>
    <div class="season-actions">
      <button type="button" data-back>세 달 전으로</button>
      <button type="button" data-next>세 달 뒤로</button>
    </div>
    <p class="season-note">별 위치는 관측 자료, 연결선과 위에서 본 궤도는 수업용 모형이에요. 한밤중 방향은 태양의 정반대로 서울에서 실제로 보이는 하늘과 다를 수 있어요.</p>
    <p data-about>별자리 경계는 국제천문연맹 기준으로 계산했어요.</p>
    <div data-work></div>
    <a href="./sky/CREDITS.txt" target="_blank" rel="noopener">자료 출처와 사용 조건</a>`;
  api.root.append(box);
  const node=field=>box.querySelector('[data-'+field+']');
  const slider=box.querySelector('input[type="range"]');
  let mode='actual', modelMs, transitions, current, journal, revision=0, previousKey;
  node('close').onclick=api.closeDetail;
  function selectMode(next,when=api.snapshot().utcMs) {
    mode=next;
    if(next==='model') {
      const date=new Date(when+offset);
      modelMs=modelTime(date.getUTCFullYear(),date.getUTCMonth());
      api.pause();
    }
    node('actual').setAttribute('aria-pressed',String(next==='actual'));
    node('model').setAttribute('aria-pressed',String(next==='model'));
    node('model-slider').hidden=next!=='model';
    update();
  }
  node('model').onclick=()=>selectMode('model');
  node('actual').onclick=()=>selectMode('actual');
  slider.oninput=()=>{
    modelMs=modelTime(new Date(modelMs+offset).getUTCFullYear(),Number(slider.value));
    update();
  };
  function jump(n) {
    const when=shiftQuarter(mode==='model'?modelMs:api.snapshot().utcMs,n);
    if(when<lower||when>=upper)return;
    if(mode==='model')modelMs=when;
    else api.seek(when);
    update();
  }
  node('next').onclick=()=>jump(1);
  node('back').onclick=()=>jump(-1);
  function restore(row) {
    if(row.mode==='actual')api.seek(row.utcMs);
    selectMode(row.mode,row.utcMs);
  }
  function update() {
    if(box.hidden||!transitions)return;
    const utcMs=mode==='model'?modelMs:api.snapshot().utcMs;
    const key=mode+':'+Math.floor(utcMs/1000);
    if(key===previousKey)return;
    previousKey=key;
    const pair=constellationsAt(transitions,utcMs);
    // Display a unit direction, never use scene-scaled body positions to classify the IAU region.
    const planet=api.data.planets.find(b=>b.id==='earth');
    const earth=stateAt(planet,mode==='actual' && api.frame.utcMs===utcMs ? api.frame.jd : julianDate(utcMs));
    const theta=Math.atan2(earth.y,earth.x);
    const longitudeDeg=(theta/DEG+540)%360;
    current={utcMs,mode,longitudeDeg,version:'IAU-AE2.1.19-v1',sun:pair.sun,night:pair.night,
      sunLabel:koNames[pair.sun],nightLabel:koNames[pair.night]};
    const dx=Math.cos(theta),dy=-Math.sin(theta),x=150+58*dx,y=109+58*dy;
    place(node('earth'),x,y);
    node('earth-label').setAttribute('x',x-dy*23);
    node('earth-label').setAttribute('y',y+dx*23+5);
    for(const [axis,sign] of [['day-axis',-1],['night-axis',1]]){
      const line=node(axis);
      for(const [attr,value] of Object.entries({x1:x,y1:y,x2:150+sign*dx*100,y2:109+sign*dy*100}))line.setAttribute(attr,value);
    }
    if(mode==='model'){
      const month=new Date(modelMs+offset).getUTCMonth();
      slider.value=month;
      slider.setAttribute('aria-valuetext',(month+1)+'월');
    }
    node('now').textContent=(mode==='model'?'모형 기준일 · ':'관측 시각 · ')+kstLabel(utcMs);
    node('sun').textContent=current.sunLabel;
    node('night').textContent=current.nightLabel;
    node('back').disabled=shiftQuarter(utcMs,-1)<lower;
    node('next').disabled=shiftQuarter(utcMs)>=upper;
    journal?.refresh();
  }
  function close() {
    revision++;
    if(box.hidden)return;
    linePreference(false);
    box.hidden=true;
    journal?.dispose();
    journal=previousKey=current=null;
  }
  return {
    async open(){
      const generation=++revision;
      api.pause();
      api.topView();
      if(!transitions){
        const res=await fetch('./sky/seasons.bin',{signal:api.signal});
        if(!res.ok)throw Error('Unable to load constellation crossings');
        transitions=readTransitions(await res.arrayBuffer());
      }
      if(generation!==revision||api.signal.aborted)return;
      linePreference(true);
      box.hidden=false;
      box.scrollTop=0;
      selectMode('actual');
      journal=createSolarMission(node('work'),{id:'seasonal-constellations',read:()=>current,restore});
      node('close').focus({preventScroll:true});
    },
    update,close,
    dispose(){close();box.remove();},
  };
}
