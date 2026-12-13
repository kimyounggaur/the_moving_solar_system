import { adjacentEvent, getEvents } from './events.js';
import { kstParts } from './scene-clock.js';

const kinds = {solar:'일식', lunar:'월식', supermoon:'슈퍼문', opposition:'충', season:'절기',
  perihelion:'혜성 근일점', inferior:'내합'};
const planets = {mercury:'수성',venus:'금성',mars:'화성',jupiter:'목성',saturn:'토성',uranus:'천왕성',neptune:'해왕성'};
const seasons = {mar_equinox:'춘분',jun_solstice:'하지',sep_equinox:'추분',dec_solstice:'동지'};
const type = {total:'개기',annular:'금환',partial:'부분',penumbral:'반그림자'};
const stamp = sec => {
  const {date,time}=kstParts(sec*1000);
  return date + ' ' + time;
};
function name(row) {
  if (row.kind==='season') return seasons[row.subtype];
  const subject = row.bodyId ? (planets[row.bodyId] || row.bodyId) + ' ' : '';
  return subject + (type[row.subtype] ?? '') + kinds[row.kind];
}

function describe(row, local) {
  const s = row.seoul;
  const info = [stamp(local && s?.peakUtcSec || row.peakUtcSec)+' KST',name(row)];
  if (row.totalSec) info.push('개기 약 '+Math.round(row.totalSec/60)+'분');
  if (row.pointDeg) info.push('중심 위도 '+row.pointDeg.lat.toFixed(1)+'°, 경도 '+row.pointDeg.lon.toFixed(1)+'°');
  if (s) {
    if(s.visibility==='none') info.push('서울에서 보이지 않음');
    else {
      info.push(s.visibility==='part' ? '서울에서 일부 시간만 보임' : '서울에서 최대 때 보임');
      if (row.kind==='solar') {
        info.push('전 지구 최대 '+stamp(row.peakUtcSec)+' KST');
        info.push('서울 '+type[s.subtype]+'일식 '+stamp(s.peakUtcSec)+' KST · 면적 '+(100*s.obscuration01).toFixed(1)+'%');
      }
      info.push((row.kind==='solar'?'해':'달')+' 높이 '+s.altitudeDeg.toFixed(1)+'°');
      info.push('접촉 '+stamp(s.contactsUtcSec[0])+' ~ '+stamp(s.contactsUtcSec.at(-1))+' KST');
    }
  }
  if (row.distanceKm) {
    const from = row.kind==='perihelion'?'태양에서 ':'지구에서 ';
    info.push(from+row.distanceKm.toLocaleString('ko-KR')+' km');
  }
  if (row.kind==='supermoon') info.push('가까운 보름달 · 이 수업의 90% 기준');
  if (row.kind==='perihelion') info.push('궤도 자료에서 추정 · 실제와 다를 수 있어요');
  return info.join(' · ');
}

export function mountNextEvent(button, onChoose = event => document.dispatchEvent(
  new CustomEvent('solar-time:open',{detail:{event}}))) {
  const signal = new AbortController();
  let item;
  async function refresh(){
    try {
      const list=await getEvents();
      if (signal.signal.aborted) return;
      const now=Date.now()/1000;
      item=list.find(e=>e.peakUtcSec>now && e.kind!=='inferior');
      button.disabled=!item;
      const title=item?'다음 · '+stamp(item.peakUtcSec).slice(5,10)+' '+name(item):'남은 사건이 없어요';
      button.textContent=title;
      button.title=title;
    } catch {
      if (signal.signal.aborted) return;
      button.textContent='사건 다시 불러오기';
      button.disabled=false;
    }
  }
  button.addEventListener('click',()=>item ? onChoose(item) : refresh(),{signal:signal.signal});
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden) void refresh(); },{signal:signal.signal});
  void refresh();
  const timer=setInterval(()=>{if(!document.hidden) void refresh();},60000);
  return () => {signal.abort(); clearInterval(timer);};
}

// The current selection is independent of the "next from now" button.
export function createEventUI({ui, signal, current, onChoose, openSheet}) {
  const unmount=mountNextEvent(ui('next'), e=>choose(e,false));
  signal.addEventListener('abort',unmount,{once:true});
  let filter='all', local=false, cursor=null, selected=null;
  ui('events').onclick=()=>openSheet('events');
  ui('event-title').onclick=()=>openSheet('events');
  function clear() {
    selected=cursor=null;
    ui('event-title').hidden=true;
    ui('next').hidden=false;
  }
  function choose(event, seoul=false) {
    onChoose(event,seoul);
    cursor=event.id;
    selected={event,seoul};
    ui('next').hidden=true;
    const button=ui('event-title');
    button.hidden=false;
    button.textContent=name(event) + (seoul?' · 서울':'')+' · 자세히';
    button.title=describe(event,seoul);
  }
  async function show(container) {
    const slot=document.createElement('section');
    slot.className='rs-event-table';
    container.append(slot);
    slot.textContent='사건 목록을 불러오고 있어요.';
    try {
      const list=await getEvents();
      if (signal.aborted || !container.contains(slot)) return;
      slot.innerHTML=`
        <label>사건 종류 <select aria-label="사건 종류" id="rs-filter"></select></label>
        <label><input type="checkbox" id="rs-local"> 서울에서 보이는 일식·월식만</label>
        <div class="rs-event-steps">
          <button type="button" id="rs-prev-event">◀ 사건</button>
          <button type="button" id="rs-next-event">사건 ▶</button>
        </div>
        <p id="rs-event-summary"></p><div id="rs-event-nearby"></div>
        <small>물리식 계산 · 지평선 위 기준으로 날씨와 지형은 반영하지 않아요. 분 단위 예보는 천문 기관 자료에서 확인하세요.</small>`;
      const select=ui('filter');
      select.add(new Option('전체', 'all'));
      for (const [key,label] of Object.entries(kinds)) {
        if(key!=='inferior') select.add(new Option(label,key));
      }
      select.value=filter;
      const check=ui('local');
      check.checked=local;
      function refresh() {
        filter=select.value;
        if(local!==check.checked && check.checked && !['solar','lunar'].includes(filter)) {
          select.value=filter='all';
        } else if (!['all','solar','lunar'].includes(filter)) check.checked=false;
        local=check.checked;
        const filtered=list.filter(e=>e.kind!=='inferior' && (filter==='all'||filter===e.kind) &&
          (!local||['peak','part'].includes(e.seoul?.visibility)));
        const now=current()/1000;
        const previous=adjacentEvent(filtered,now,-1,cursor);
        const next=adjacentEvent(filtered,now,1,cursor);
        for (const [id,item] of [['prev-event',previous],['next-event',next]]) {
          ui(id).disabled=!item;
          ui(id).onclick=()=>choose(item,local);
        }
        ui('event-summary').textContent=selected ? describe(selected.event,selected.seoul)
          : '선택 시각 '+stamp(now)+' KST를 기준으로 앞뒤 사건을 찾습니다.';
        const nearby=ui('event-nearby');
        nearby.replaceChildren();
        for (const [label,event] of [['이전',previous],['다음',next]]) {
          const button=document.createElement('button');
          button.disabled=!event;
          button.textContent=label+' · '+(event?describe(event,local):'자료 범위에 사건이 없어요.');
          button.onclick=()=>choose(event,local);
          nearby.append(button);
        }
      }
      select.onchange=check.onchange=refresh;
      refresh();
    } catch {
      if (signal.aborted || !container.contains(slot)) return;
      const retry=document.createElement('button');
      retry.textContent='자료를 다시 불러오기';
      retry.onclick=()=>{slot.remove();void show(container);};
      slot.replaceChildren(retry);
    }
  }
  return {clear,choose,show};
}
