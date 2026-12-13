import { newMoons2027 } from './eclipse-geometry.js';
import { EARTH_RADIUS_KM } from './earth-moon.js';

const format = ms => new Date(ms+32400000).toISOString().slice(5,16).replace('T',' ');

export function createEclipseLesson({ A, host, api, events }) {
  const rows = newMoons2027(A,events);
  host.innerHTML = `<h2>왜 매달 일식이 없을까?</h2>
    <p>삭은 달이 태양 쪽에 오는 때예요. 2027년 삭 중 일식이 없는 날과 있는 날을 골라 각각 기록하세요.</p>
    <div class="st-controls"><button data-prev type="button">이전 삭</button>
      <select aria-label="2027년 삭 선택" data-sel></select><button data-next type="button">다음 삭</button></div>
    <div class="st-axis-box">
      <div class="st-axis" aria-hidden="true"><i></i><b></b></div>
      <strong data-axis></strong>
      <div data-result></div>
    </div>
    <p class="st-note">파란 원은 지구, 세로선은 그림자 중심축이에요. 중심축이 원 밖에 있어도 반그림자가 닿으면 부분일식이 생겨요. 일식의 종류는 전 지구 기준이에요.</p>
    <div data-lesson></div>`;
  const q = sel => host.querySelector(sel);
  const select = q('[data-sel]');
  for (const [i,row] of rows.entries()) {
    select.add(new Option(format(row.utcMs)+' KST',String(i)));
  }
  let current = null, closed = false, mission;
  function choose(index) {
    const row = rows[index];
    if (!row) return;
    api.seek(row.utcMs);
    update(row.utcMs);
  }
  select.onchange = () => choose(Number(select.value));
  select.onkeydown = e => e.stopPropagation();
  q('[data-prev]').onclick = () => choose(select.selectedIndex-1);
  q('[data-next]').onclick = () => choose(select.selectedIndex+1);
  function update(ms) {
    const index = rows.findIndex(row => Math.abs(row.utcMs-ms)<1000);
    const row = rows[index] ?? null;
    if (row===current && mission) return;
    current = row;
    select.selectedIndex = index;
    q('[data-prev]').disabled = index<=0;
    q('[data-next]').disabled = index===rows.length-1;
    q('.st-axis').hidden = !row;
    if (!row) {
      q('[data-axis]').textContent = '2027년 삭을 선택하세요.';
      q('[data-result]').textContent = '';
    } else {
      q('.st-axis b').style.left = (16 + row.axisMissKm/EARTH_RADIUS_KM * 12)+'%';
      q('[data-axis]').textContent = '중심에서 비켜 간 거리 '+Math.round(row.axisMissKm).toLocaleString('ko-KR')+
        ' km · 지구 반지름의 '+(row.axisMissKm/EARTH_RADIUS_KM).toFixed(2)+'배';
      const label = {none:'일식 없음',total:'개기일식',annular:'금환일식',partial:'부분일식'}[row.globalKind];
      q('[data-result]').textContent = (index+1)+' / 13 · '+label+(row.globalKind!=='none' && row.localVisibility==='none' ? ' · 서울에서는 안 보여요':'');
    }
    mission?.refresh();
  }
  const index = rows.findIndex(r => Math.abs(r.utcMs-api.snapshot().utcMs)<86400000/2);
  choose(Math.max(0,index));
  import('../exploration/solarTimeMissions.ts').then(({createSolarMission})=>{
    if (!closed) mission = createSolarMission(q('[data-lesson]'),{
      id:'eclipse-comparison',read:() => current,restore:row=>api.seek(row.utcMs),
    });
  }).catch(()=>{if (!closed) q('[data-lesson]').textContent='관측일지를 불러오지 못했어요. 수업을 다시 여세요.';});
  return { update, dispose() {closed=true;mission?.dispose();} };
}
