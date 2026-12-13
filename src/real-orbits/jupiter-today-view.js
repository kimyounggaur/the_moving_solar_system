import { jupiterAt, JUPITER_RADIUS_KM, MOONS } from './jupiter-today.js';
import { kst, km, setText } from './lunar-view.js';

function orbitMap(canvas,positions) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const half = canvas.width/2, scale = half/2080000;
  function dot(x,y,r,color,filled) {
    ctx.beginPath();
    ctx.arc(x,y,r,0,Math.PI*2);
    if (filled) {ctx.fillStyle=color;ctx.fill();}
    else {ctx.strokeStyle=color;ctx.stroke();}
  }
  ctx.clearRect(0,0,2*half,2*half);
  ctx.lineWidth = 2;
  ctx.save();
  ctx.translate(half,half);
  const planet = ctx.createLinearGradient(0,-16,0,16);
  ['#ecc9a4','#bf7a50','#ffdfb0','#ae6247','#eed5b5'].forEach((c,i)=>planet.addColorStop(i/4,c));
  dot(0,0,JUPITER_RADIUS_KM*scale,planet,true);
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.font='bold 21px sans-serif';
  for (const [i,p] of positions.entries()) {
    const {color} = MOONS[i];
    const x = p.xKm*scale, y = p.zKm*scale;
    dot(0,0,Math.hypot(x,y),'#405d73',false);
    dot(x,y,16,color,true);
    ctx.fillStyle='#102338';
    ctx.fillText(String(i+1),x,y);
  }
  ctx.restore();
}

export function createJupiterView({ A, host, api }) {
  host.innerHTML = `<header><h2>갈릴레이 위성의 오늘 배치</h2><time></time></header>
    <p class="st-note">황도 북쪽에서 본 목성 중심의 계산 위치예요. 빛이 오는 시간을 빼지 않아 망원경으로 보는 순간과 달라요.</p>
    <div class="st-controls">
      <button type="button" data-jprev>하루 전</button>
      <button type="button" data-jtoday>오늘</button>
      <button type="button" data-jnext>하루 뒤</button>
    </div>
    <div class="st-jupiter-grid">
      <figure><canvas aria-hidden="true" width="480" height="480"></canvas>
        <figcaption>위성 기호는 확대 · 동심원은 현재 거리를 보여 주는 눈금이에요.</figcaption>
      </figure>
      <dl>${MOONS.map(({id,label,color},i)=>`<div><dt style="color:${color}">${i+1} · ${label}</dt>
        <dd data-moon="${id}"></dd><dd class="st-note" data-place="${id}"></dd></div>`).join('')}</dl>
    </div>
    <p class="st-note">RJ는 목성의 적도 반지름 71,492 km예요. 가로는 X, 세로는 Z, 황도 북쪽 높이는 Y예요.</p>
    <p>같은 시각에 하루 간격으로 두 번 기록하세요. 셋째 날에도 비교할 수 있어요.</p>
    <div data-lesson></div>
    <small>물리식 계산 · <a href="./real-orbits/astronomy-LICENSE.txt" target="_blank" rel="noopener">Astronomy Engine · MIT ↗</a></small>`;
  let current, mission, closed = false;
  const q = sel => host.querySelector(sel);
  const step = 86400000;
  function seek(ms) {
    api.seek(ms);
    update(api.snapshot().utcMs,true);
  }
  q('[data-jprev]').onclick = () => seek(current.utcMs-step);
  q('[data-jnext]').onclick = () => seek(current.utcMs+step);
  q('[data-jtoday]').onclick = () => {
    api.goLive();
    api.pause();
    update(api.snapshot().utcMs,true);
  };
  api.pause();
  let last = -Infinity;
  function update(ms,force) {
    const snap = api.snapshot();
    if (!force && snap.mode!=='paused' && performance.now()-last < 100) return;
    if (snap.mode==='paused') ms=snap.utcMs;
    last = performance.now();
    current = jupiterAt(A,ms);
    q('[data-jprev]').disabled = ms-step < Date.UTC(1980,0,1);
    q('[data-jnext]').disabled = ms+step >= Date.parse('2071-01-01T00:00:00+09:00');
    setText(host,'time',kst(ms)+' KST');
    orbitMap(q('canvas'),current.positions);
    for (const p of current.positions) {
      const radius = Math.hypot(p.xKm,p.yKm,p.zKm);
      setText(host,'[data-moon="'+p.id+'"]',km(radius)+' · '+(radius/JUPITER_RADIUS_KM).toFixed(2)+' RJ');
      setText(host,'[data-place="'+p.id+'"]','X '+Math.round(p.xKm)+' · Z '+Math.round(p.zKm)+' · Y '+Math.round(p.yKm)+' km');
    }
    mission?.refresh();
  }
  update(api.snapshot().utcMs,true);
  import('../exploration/solarTimeMissions.ts').then(({createSolarMission})=>{
    if (!closed) mission = createSolarMission(q('[data-lesson]'),{
      id:'galilean-positions',read:() => current,restore:row=>seek(row.utcMs),
    });
  }).catch(()=>{if (!closed) q('[data-lesson]').textContent='관측일지를 불러오지 못했어요. 수업을 다시 여세요.';});
  return {update,dispose(){closed=true;mission?.dispose();}};
}
