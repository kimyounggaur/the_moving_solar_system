import { arrivalPlan, cardDistance, formatTravel, pulseAt } from './light-pulse.js';
import { createDistanceCard, makeRuler } from './distance-card.js';
import { auToU } from '../scale-map.js';
import './light-panel.css';

const names = {mercury:'수성',venus:'금성',earth:'지구',mars:'화성',jupiter:'목성',saturn:'토성',uranus:'천왕성',neptune:'해왕성'};
const put = (node, value) => { if (node.textContent !== value) node.textContent = value; };

function wave(layer, project, reduced) {
  const el = document.createElement('canvas');
  el.className = 'st-light-wave';
  el.setAttribute('aria-hidden','true');
  layer.append(el);
  const ctx = el.getContext('2d');
  const v = {x:0,y:0,z:0};
  function draw(au, arrivals, getPosition) {
    if (!ctx) return;
    const w = layer.clientWidth, h = layer.clientHeight;
    if (el.width !== w) el.width = w;
    if (el.height !== h) el.height = h;
    ctx.clearRect(0,0,w,h);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffe09d';
    ctx.fillStyle = '#ffd67e';
    ctx.beginPath();
    let connected = false;
    const count = reduced ? 72 : 120;
    for (let i = 0; i <= count; i++) {
      const a = 2*Math.PI*i/count;
      v.x = Math.cos(a)*au;
      v.y = Math.sin(a)*au;
      const p = project(v);
      if (!p || p.visible === false || !Number.isFinite(p.x+p.y)) { connected = false; continue; }
      if (connected) ctx.lineTo(p.x,p.y);
      else ctx.moveTo(p.x,p.y);
      connected = true;
    }
    ctx.stroke();
    // The ring is the intersection of the light sphere with the ecliptic.
    // Actual arrival markers follow the separate 3D distance solution.
    for (const {id} of arrivals) {
      const p = getPosition(id);
      if (!p || p.visible === false || !Number.isFinite(p.x+p.y)) continue;
      ctx.beginPath();
      ctx.arc(p.x,p.y,9,0,2*Math.PI);
      ctx.stroke();
    }
  }
  return {draw,dispose:()=>el.remove()};
}

// Both date and model modes use an existing draw loop. A pulse always has
// exactly ONE time source. Closing a date experiment restores its old anchor.
export function createLightExperiment(api) {
  const model = !!api.model;
  let saved, canvas, panel, plan, previous, arrivals, rate, paused, finished, ruler;
  let output, status, toggle, list, replay, lastUnit, opener;
  // Use the same sampled instant as the planetary coordinates in this frame.
  const snapshot = () => {
    const current = api.snapshot();
    return model || !Number.isFinite(api.frame.utcMs) ? current : {...current, utcMs:api.frame.utcMs};
  };
  function start() {
    previous = 0;
    arrivals = [];
    finished = paused = false;
    list.replaceChildren();
    toggle.disabled = false;
    put(toggle, '멈춤');
    put(status, plan.length ? '첫 도착을 기다리고 있어요.' : '자료의 끝에 도달해 도착 시각을 계산할 수 없어요.');
    api.seek(saved.utcMs);
    if (plan.length) api.play(rate);
    else { finished = true; toggle.disabled = true; }
    lastUnit = null;
    ruler.update(0);
  }

  function open() {
    if (saved) return;
    opener = document.activeElement;
    saved = snapshot();
    rate = 100;
    plan = model ? arrivalPlan() : arrivalPlan({planets:api.data.planets, jd:api.frame.jd, maxSeconds:(api.lastUtcMs-saved.utcMs)/1000});
    canvas = wave(api.root, api.position, api.reduced);
    panel = document.createElement('section');
    panel.className = 'st-light-panel';
    panel.setAttribute('aria-label','햇빛 보내기');
    panel.innerHTML = `
      <div class="st-light-heading"><strong>햇빛 보내기</strong>
        <span>${model?'평균 거리 기준':'실제 날짜 · 물리식 계산'}</span>
        <button type="button" data-end>종료</button>
      </div>
      <div class="st-light-controls">
        <select aria-label="빛 실험 배속">
          <option value="1">실제 속도</option><option value="10">10배</option>
          <option value="100" selected>100배</option><option value="1000">1,000배</option>
        </select>
        <button type="button" data-toggle>멈춤</button>
        <button type="button" data-replay>다시 보내기</button>
      </div>
      <div class="st-light-progress"></div>
      <div class="st-light-status" role="status"></div>
      <details><summary>도착 기록과 실제 비율 자 안내</summary>
        <div class="st-light-list"></div>
        <p>노란 고리는 황도면의 빛이에요. 화면에서는 궤도 간격을 줄여 빛이 느려 보일 수 있어요. 자에서는 거리가 실제 비율이고 천체 기호는 확대했어요.</p>
      </details>`;
    output = panel.querySelector('.st-light-progress');
    status = panel.querySelector('.st-light-status');
    toggle = panel.querySelector('[data-toggle]');
    replay = panel.querySelector('[data-replay]');
    list = panel.querySelector('.st-light-list');
    ruler = makeRuler();
    output.before(ruler.el);
    panel.querySelector('[data-end]').onclick = api.closeDetail;
    panel.querySelector('select').onchange = event => {
      rate = Number(event.target.value);
      if (!finished && !paused) api.play(rate);
    };
    toggle.onclick = () => {
      if (paused) api.play(rate);
      else api.pause();
      paused = !paused;
      put(toggle,paused ? '계속' : '멈춤');
    };
    replay.onclick = start;
    api.root.append(panel);
    api.root.classList.add('st-light-active');
    start();
    panel.querySelector('[data-end]').focus({preventScroll:true});
  }

  function update() {
    if (!saved || document.hidden) return;
    const current = snapshot();
    const end = plan.at(-1)?.seconds ?? 0;
    const elapsed = Math.min(end, Math.max(0,(current.utcMs-saved.utcMs)/1000));
    if (!finished && current.mode !== 'paused' && elapsed < previous) { api.closeDetail(); return; }
    const {au, crossed} = pulseAt(plan, previous, elapsed);
    previous = elapsed;
    for (const item of crossed) {
      arrivals.push(item);
      const label = names[item.id]+' · '+formatTravel(item.seconds);
      const row = document.createElement('span');
      row.textContent = label;
      list.append(row);
      put(status,label+' 도착');
    }
    if (!finished && elapsed >= end) {
      finished = true;
      api.seek(saved.utcMs+end*1000);
      toggle.disabled = true;
      if (plan.length < 8) put(status,status.textContent+' · 이후 자료 없음');
    }
    paused = current.mode === 'paused';
    put(toggle,finished ? '완료' : paused ? '계속' : '멈춤');
    if (Math.floor(elapsed*10) !== lastUnit) {
      lastUnit = Math.floor(elapsed*10);
      put(output,'실제 비율 자 · '+au.toFixed(3)+' AU · '+formatTravel(elapsed));
      ruler.update(au);
    }
    canvas.draw(au,arrivals,api.planetPosition);
  }

  function close(restore = true) {
    if (!saved) return;
    const old = saved;
    saved = null;
    const returnFocus = panel.contains(document.activeElement);
    panel.remove();
    canvas.dispose();
    api.root.classList.remove('st-light-active');
    canvas = panel = list = replay = output = toggle = ruler = status = null;
    if (restore && !model) {
      if (old.mode === 'live') api.goLive();
      else {
        api.seek(old.utcMs);
        api.play(old.rate);
        if (old.mode === 'paused') { api.pause(); api.seek(old.utcMs); }
      }
    }
    if (returnFocus && restore && opener?.isConnected) opener.focus({preventScroll:true});
    opener = null;
  }
  return {open,update,close,get active(){return !!saved;}};
}

export function createLightPanel(api) {
  const card = createDistanceCard(api.card);
  const experiment = createLightExperiment({
    root:api.root, data:api.data, frame:api.frame, reduced:api.reduced, lastUtcMs:api.lastUtcMs,
    position:v=>api.position(v), snapshot:()=>api.snapshot(), seek:t=>api.seek(t),
    play:rate=>api.play(rate), pause:()=>api.pause(), goLive:()=>api.goLive(),
    closeDetail:()=>api.closeDetail(),
    planetPosition(id) {
      const target = api.frame.planets.find(row=>row.id === id);
      return target && api.position(target.state);
    },
  });
  const update = () => {
    const {planets, featured, recent} = api.frame;
    const id = api.selectedId;
    let next = null;
    if (id && !experiment.active && !api.card.hidden) {
      const rows = planets.some(row=>row.id===id) ? planets : [...planets,...featured,...recent];
      const target = rows.find(row=>row.id===id);
      if (target) next = {id, name:names[id] ?? target.ko ?? target.n ?? id,
        solarAU:target.state.r, ...cardDistance(rows,id)};
    }
    card.update(next);
    experiment.update();
  };
  return {open:experiment.open,update,close:experiment.close,
    dispose(){ experiment.close(false); card.dispose(); }};
}

// Projection helper for the ordinary flight overview only.
export function flightRingPoint({x,y}, out) {
  const au = Math.hypot(x,y);
  const k = au > 0 ? auToU(au,'linear')/au : 0;
  return out.set(x*k,0,-y*k);
}
