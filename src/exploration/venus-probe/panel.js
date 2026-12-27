import * as C from './atmosphere';
import { createVenusProbeAudio as createSound } from '../../scene-audio.js';
import { createView2D } from './view2d.js';

import {act as change,step,initial,STEP_INDEX,TITLES,ENTRY_SIM,FLOAT_KM,CLIMB_KM_PER_H,DESCENT_RATE} from './flow';
export async function mountProbe(window,{reduced,forceFallback,save,signal}) {
const document=window.document,performance=window.performance;
const requestAnimationFrame=cb=>signal.aborted?0:window.requestAnimationFrame(cb);
const cancelAnimationFrame=id=>window.cancelAnimationFrame(id);
const setTimeout=window.setTimeout.bind(window),clearTimeout=window.clearTimeout.bind(window);
const newId=()=>globalThis.crypto?.randomUUID?.()??Date.now()+'-'+Math.random().toString(36).slice(2);
let S=initial(newId(),reduced), panoramaUrl=null, audioOn=false;
const inBand=z=>C.tempC(z)>=0&&C.tempC(z)<=50;
const balloonSub=h=>C.subsolarLon(h,S.balloon.sub0);
const pickSite=id=>dispatch('site',id),startTask=id=>dispatch('task',id);
const act=name=>dispatch(name,name==='restart'||name==='again-site'?newId():'');
const setAuto=on=>{if(on!==S.auto)dispatch('auto')};
function dispatch(action,value){
 const old=S;
 S=action==='tick'?step(S,value):change(S,action,value);
 const changed=old.stage!==S.stage;
 let refresh=changed;
 for(const {name,args} of S.effects){
   switch(name){
     case 'save':save(S).then(ok=>{if(!ok&&!signal.aborted)toast('저장 공간을 확인하세요. 이번 접속에서만 기록을 볼 수 있어요.',6)}).catch(()=>{if(!signal.aborted)toast('기록을 저장하지 못했어요.')});break;
     case 'panel':refresh=true;break;
     case 'toast':toast(...args);break;
     case 'announce':announce(...args);break;
     case 'focus':view?.focusSite?.(...args);break;
     case 'task':view?.task?.(...args);break;
     case 'progress':view?.taskProgress?.(...args);break;
     case 'capture':panoramaUrl=view?.capturePanorama?.()??null;break;
     case 'drop':startDropDemo(...args);break;
     case 'blip':sound.blip(...args);break;
     case 'wind':sound.wind(...args);break;
   }
 }
 if(refresh)sync(changed);
}
function sync(changed){
 $('#btn-auto').setAttribute('aria-pressed',String(S.auto));
 const active=document.activeElement;
 if(changed){
   if(S.stage==='surface')panoramaUrl=null;
   view?.setStage(S.stage,S);sound.setStage(S.stage);
   renderRail();renderOverlay();
   body.scrollTop=0;
   $('#panel').classList.remove('folded');$('#fold').textContent='접기';$('#fold').setAttribute('aria-expanded','true');
 }
 renderPanel();
 if(changed&&S.stage!=='intro'){panelTitle.tabIndex=-1;panelTitle.focus({preventScroll:true})}
 else if(active&&!active.isConnected){
   const key=['act','site','answer','task'].find(k=>active.dataset[k]);
   const match=key&&body.querySelector('[data-'+key+'="'+active.dataset[key]+'"]:not(:disabled)');
   (match||body.querySelector('button:not(:disabled)'))?.focus({preventScroll:true});
 }
}
const $ = s => document.querySelector(s);
const BADGE = { public_observation: '공개 관측 자료', physical_calculation: '물리식 계산', education_model: '교육용 모형', hypothesis_reconstruction: '가설 재현' };
const badge = k => `<span class="badge" data-kind="${k}">${BADGE[k]}</span>`;
const fmt = (x, n = 0) => Number(x).toLocaleString('ko-KR', { minimumFractionDigits: n, maximumFractionDigits: n });
const stageEl = $('#stage'), labelsEl = $('#labels');
const sound = createSound();
let view = null;
async function setupView() {
  const wantGL = !forceFallback && !signal.aborted;
  if (wantGL) {
      try {
      const { createView3D } = await import('./view3d.js');
      const canvas = document.createElement('canvas');
      stageEl.prepend(canvas);
      if(!canvas.getContext('webgl2',{antialias:true,powerPreference:'high-performance'}))throw Error('WebGL2 unavailable');
      view = await createView3D(canvas, { signal, reduced, onPickSite: id => pickSite(id) });
      S.renderMode = 'webgl';
      canvas.addEventListener('webglcontextlost',async()=>{
        if(signal.aborted)return;
        view?.dispose();view=null;canvas.remove();
        try{
          await setupFlat();
          if(signal.aborted)return;
          document.body.dataset.mode=S.renderMode;
          view.setStage(S.stage,S);
        }catch{if(!signal.aborted)toast('지도를 불러오지 못했어요. 계기와 단추로 계속하세요.')}
      },{once:true});
      return;
    } catch (error) {
      console.warn('3D를 쓸 수 없어 평면 단면으로 바꿉니다:', error?.message ?? error);
      stageEl.querySelectorAll('canvas').forEach(c => c.remove());
    }
  }
  await setupFlat();
}
async function setupFlat(){
  const canvas = document.createElement('canvas');
  stageEl.prepend(canvas);
  view = await createView2D(canvas, { onPickSite: id => pickSite(id) });
  S.renderMode = '2d';
  toast('이 기기에서는 3D를 쓸 수 없어 평면 단면으로 보여 줘요. 숫자와 기록은 같아요.', 5);
}

function renderRail() {
  const i = STEP_INDEX[S.stage];
  document.querySelectorAll('#rail span').forEach((el, k) => { el.className = k < i ? 'done' : k === i ? 'now' : ''; });
  $('#stage-title').textContent = TITLES[S.stage];
}
// ── 아래 판 ─────────────────────────────────────────────────────────
const body = $('#panel-body'), panelTitle = $('#panel-title');
let gaugeFns = [];
function gauges(list) {
  gaugeFns = list;
  return `<dl class="gauges">${list.map((g, i) => `<div data-g="${i}"><dt><span>${g.label}</span>${g.badge ? badge(g.badge).replace('class="badge"', 'class="badge" style="font-size:9px;padding:0 3px"') : ''}</dt><dd></dd></div>`).join('')}</dl>`;
}
function updateGauges() {
  const rec=body.querySelector('[data-act="recA"]');
  if(rec)rec.disabled=!!S.records.A||!inBand(S.balloon.z);

  gaugeFns.forEach((g, i) => {
    const el = body.querySelector(`[data-g="${i}"]`);
    if (!el) return;
    const dd = el.querySelector('dd'), v = g.value();
    const html = `${v}<small>${g.unit ?? ''}</small>`;
    if (dd.innerHTML !== html) dd.innerHTML = html;
    const cls = g.cls ? g.cls() : '';
    if (el.className !== cls) el.className = cls;
  });
}
function renderPanel() {
  const st = S.stage, site = S.siteId ? C.siteById(S.siteId) : (st === 'orbit' ? null : C.siteById('venera13'));
  panelTitle.textContent = TITLES[st];
  $('#panel').hidden = st === 'intro';
  let html = '';
  gaugeFns = [];
  if (st === 'orbit') {
    const w = site && C.siteWeather(site);
    html += `<p class="lead">${S.view === 'radar' ? '레이더는 구름을 뚫고 땅을 봐요. 착륙지를 고르세요.' : '광학 카메라로는 구름 꼭대기만 보여요. 레이더로 바꿔 보세요.'}</p>
      <div class="row"><button class="btn" data-act="optical" aria-pressed="${S.view === 'optical'}">광학</button><button class="btn" data-act="radar" aria-pressed="${S.view === 'radar'}">레이더</button><button class="btn" data-act="hcol" aria-pressed="${S.heightColor}" ${S.view === 'radar' ? '' : 'disabled'}>높이 색</button></div>
      <div class="chips" role="group" aria-label="착륙지 후보">${C.SITES.map(s => `<button class="btn" data-site="${s.id}" aria-pressed="${S.siteId === s.id}">${s.short}</button>`).join('')}</div>`;
    if (site) html += `<div class="card"><h3>${site.name} ${badge('public_observation')}</h3>
      <p class="note">${site.landform}</p>
      <dl class="kv"><dt>위치</dt><dd>${site.lat < 0 ? '남위' : '북위'} ${fmt(Math.abs(site.lat), 1)}°, 동경 ${fmt(site.lon, 1)}°</dd>
      <dt>높이 (마젤란)</dt><dd>${site.h >= 0 ? '+' : ''}${fmt(site.h)} m <span class="note">반지름 6,051 km 기준</span></dd>
      <dt>그곳의 날씨 ${badge('physical_calculation')}</dt><dd>${fmt(w.T)}°C · ${fmt(w.P, 1)} bar</dd>
      ${site.measured ? `<dt>실제로 잰 값</dt><dd>${site.measured.text}</dd>` : ''}
      <dt>버틸 시간 ${badge('education_model')}</dt><dd>약 ${fmt(C.survivalMinutes(site))}분</dd></dl></div>
      <button class="btn primary" data-act="launch">이곳으로 샛별호 보내기 ›</button>
      <p class="note">풍선 캡슐이 먼저 들어가고, 착륙 캡슐은 어미선에 남아 이곳 위를 지날 때를 기다려요.</p>`;
    else html += `<p class="note">높이는 마젤란 레이더 고도계 자료(USGS), 날씨는 금성 표준 대기(VIRA) 표로 셈해요. 지도 높이는 25배 과장했어요.</p>`;
  }
  if (st === 'entry') {
    html += `<p class="lead">궤도에서 떨어뜨린 캡슐이 대기에 들어가요. 열 방패가 빛나요.</p>` + gauges([
      { label: '높이', unit: 'km', badge: 'physical_calculation', value: () => fmt(S.entry.z, S.entry.z < 100 ? 1 : 0) },
      { label: '빠르기', unit: 'km/s', badge: 'physical_calculation', value: () => fmt(S.entry.v / 1e3, 2) },
      { label: '감속', unit: 'g', badge: 'physical_calculation', value: () => fmt(S.entry.g, 1), cls: () => S.entry.g > 20 ? 'hot' : '' },
    ]) + `<p class="fact">샛별호 캡슐: 궤도 속도 초속 <b>${fmt(ENTRY_SIM.v0 / 1e3, 1)} km</b>로 들어가 최대 약 <b>${fmt(ENTRY_SIM.peakG)} g</b> (가정: 경로각 ${C.ENTRY.gammaDeg}°, 탄도 계수 ${C.ENTRY.beta} kg/m²) ${badge('physical_calculation')}</p>
      <p class="fact">파이어니어 비너스 탐사구(1978)는 지구에서 곧장 날아와 초속 <b>11.5 km</b>로 들어갔고, 감속은 최대 <b>219~487 g</b>였어요. ${badge('public_observation')}</p>
      <p class="fact">${S.entry.phase === 'chute' || S.entry.phase === 'inflate' || S.entry.phase === 'float' ? '낙하산이 펴졌어요. 64 km에서 접힌 풍선을 꺼내 헬륨을 채워요(베가 풍선과 같은 순서).' : '음속보다 느려지면 낙하산을 펴요.'}</p>
      <div class="row"><button class="btn" data-act="skip-entry">건너뛰기 ›</button></div>`;
  }
  if (st === 'balloon') {
    const B = S.balloon;
    html += `<p class="lead">바람을 타고 서쪽으로 날아요. <b style="color:var(--band)">초록 띠(0~50°C)</b> 안에서 기록 A를 남기세요.</p>` + gauges([
      { label: '높이', unit: 'km', badge: 'physical_calculation', value: () => fmt(S.balloon.z, 1), cls: () => inBand(S.balloon.z) ? 'good' : '' },
      { label: '온도', unit: '°C', badge: 'public_observation', value: () => fmt(C.tempC(S.balloon.z), 1), cls: () => inBand(S.balloon.z) ? 'good' : '' },
      { label: '기압', unit: 'bar', badge: 'public_observation', value: () => fmt(C.pressBar(S.balloon.z), 2) },
      { label: '바람', unit: 'm/s', badge: 'public_observation', value: () => fmt(C.wind(S.balloon.z), 0) },
      { label: '한 바퀴', unit: '일', badge: 'physical_calculation', value: () => fmt(C.lapDays(S.balloon.z), 1) },
      { label: '현지 시각', unit: '', badge: 'physical_calculation', value: () => { const h = C.localSolarHour(S.balloon.lon, balloonSub(S.balloon.hours)); return `${C.isDay(h) ? '낮' : '밤'} ${String(Math.floor(h)).padStart(2, '0')}시`; } },
    ]) + `<div class="row"><button class="btn" data-act="up" aria-label="1 km 올라가기">▲ 올라가기</button><button class="btn" data-act="down" aria-label="1 km 내려가기">▼ 내려가기</button>
      <button class="btn" data-act="recA" ${B.record ? 'disabled' : ''}>${B.record ? '기록 A ✓' : '기록 A 남기기'}</button></div>
      <div class="row"><button class="btn" data-act="ff" aria-pressed="${S.fastForward}">빨리 감기</button><button class="btn primary" data-act="lander">착륙선 보내기 ›</button></div>
      <canvas id="map2" width="560" height="170" aria-label="풍선의 길과 낮·밤 지도"></canvas>
      <p class="note">목표 ${B.target} km · 뜬 지 <span data-live="hours">${fmt(B.hours)}</span>시간 · 실제 1초 = 1시간 · 오르내림 시간당 ${CLIMB_KM_PER_H} km(가정)</p>
      <p class="fact">베가 1·2호 풍선(1985)은 54 km에서 46시간 날며 행성의 약 3분의 1을 돌았고, 밤쪽에서 낮쪽으로 넘어갔어요. ${badge('public_observation')}</p>`;
  }
  if (st === 'descent') {
    const D = S.descent;
    html += `<p class="lead">모선에서 보낸 별도 착륙선이 47 km에서 낙하산을 떼고 제동판으로 내려가요. 실제 약 ${fmt(S.profile.total / 60, 1)}분이 화면에서 약 1분이에요.</p>` + gauges([
      { label: '높이', unit: 'km', badge: 'physical_calculation', value: () => fmt(S.descent.z, 1) },
      { label: '착륙지까지', unit: 'm', badge: 'physical_calculation', value: () => fmt(Math.max(0,(S.descent.z-S.landing.weather.z)*1000)) },
      { label: '온도', unit: '°C', badge: 'public_observation', value: () => fmt(C.tempC(S.descent.z)), cls: () => C.tempC(S.descent.z) > 327.5 ? 'hot' : '' },
      { label: '기압', unit: 'bar', badge: 'public_observation', value: () => fmt(C.pressBar(S.descent.z), C.pressBar(S.descent.z) < 10 ? 1 : 0) },
      { label: '빠르기', unit: 'm/s', badge: 'physical_calculation', value: () => fmt(C.descentSpeed(S.descent.z), 1) },
      { label: '흐른 시간', unit: '분', badge: 'physical_calculation', value: () => fmt(Math.min(S.descent.t, S.profile.total) / 60, 1) },
      { label: '빠르기 배율', unit: '', value: () => '×' + fmt(DESCENT_RATE * (S.auto ? 2 : 1) * (S.fastForward ? 4 : 1)) },
    ]) + `<div class="row"><button class="btn" data-act="rewind">되감기 10분</button><button class="btn" data-act="ff" aria-pressed="${S.fastForward}">빨리 감기</button><button class="btn" data-act="skip-descent">건너뛰기 ›</button></div>
      <p class="fact">셈: 무게 ${C.LANDER.massKg} kg(베네라 13호 착륙 무게), 땅에 초속 ${C.LANDER.groundSpeed} m로 닿는 제동 면적 ${fmt(C.CDA, 2)} m². 파이어니어 탐사구들은 53~56분 동안 내려갔어요. ${badge('physical_calculation')}</p>`;
  }
  if (st === 'surface' || st === 'end') {
    const F = S.surface, w = S.landing.weather;
    html += `<p class="lead">${site.name}. ${st === 'end' ? '착륙선이 조용해졌어요.' : F.contactRemaining>0?'지표 신호를 받았어요. 접촉 자세를 확인하고 있어요.':'남은 시간 안에 할 일을 골라요. 한 번에 하나씩 해요.'}</p>` + gauges([
      { label: '바깥 온도', unit: '°C', badge: 'physical_calculation', value: () => fmt(w.T), cls: () => 'hot' },
      { label: '기압', unit: 'bar', badge: 'physical_calculation', value: () => fmt(S.landing.vehicle.pressureBar, 1) },
      { label: '남은 시간', unit: '분', badge: 'education_model', value: () => fmt(S.landing.vehicle.remainingMin) },
    ]) + `<div><div class="heat" role="img" aria-label="열 여유"><i></i></div><p class="note" data-live="heat"></p></div>`;
    if (st === 'surface') html += `<div class="tasks">${C.TASKS.map(t => `<button class="btn ${F.tasks.includes(t.id) ? 'done' : ''} ${F.running === t.id ? 'running' : ''}" data-task="${t.id}" ${F.contactRemaining>0 || F.running || F.tasks.includes(t.id) ? 'disabled' : ''}>${t.name}<small>${F.tasks.includes(t.id) ? '했어요 ✓' : F.running === t.id ? '하는 중…' : t.minutes + '분'}</small></button>`).join('')}</div>
      <div class="row"><button class="btn" data-act="eye" aria-pressed="${S.surfaceView === 'lander'}">${S.surfaceView === 'lander' ? '밖에서 보기' : '착륙선 눈으로'}</button><button class="btn" data-act="ff" aria-pressed="${S.fastForward}">빨리 감기</button><button class="btn" data-act="end-now">끝까지 건너뛰기</button></div>`;
    html += `<div class="results">${F.results.map(id => resultCard(id, site, w)).join('')}${F.running === 'drop' ? '' : ''}</div>`;
    if (F.running === 'drop' || F.tasks.includes('drop')) html += `<div class="drop-box"><canvas id="drop-canvas" width="720" height="440" aria-label="2 m에서 떨어뜨린 공 세 개, 금성과 지구"></canvas><div class="row" style="margin-top:6px"><button class="btn" data-act="drop-again">다시 떨어뜨리기</button></div></div>`;
    if (st === 'end') html += `<div class="card"><h3>마지막 신호를 받았어요</h3><p>${fmt(F.lastSignal)}분 동안 일했어요. 해 본 일: ${F.tasks.map(id => C.TASKS.find(t => t.id === id).name).join(', ') || '없음'}.</p>
      <p class="note">실제 베네라 13호는 1982년 3월 1일 적어도 127분 동안 신호를 보냈어요(설계 수명은 32분). 샛별호의 버티는 시간은 이 기록에 맞춘 교육용 모형이에요.</p></div>
      <button class="btn primary" data-act="journal">관측일지 열기 ›</button>`;
    html += `<p class="fact">${S.landing.site.label} · 바람 초속 ${fmt(w.u,1)} m (VIRA 추정). ${S.landing.site.visited?'':'아직 아무도 내려앉지 않은 곳이에요.'}</p>`;
  }
  if (st === 'journal') html += journalHtml();
  body.innerHTML = html;
  bindPanel();
  updateGauges();
  if (st === 'balloon') drawMiniMap();
  if (st === 'surface' || st === 'end') { updateHeat(); if (body.querySelector('#drop-canvas')) startDropDemo(false); }
}
function resultCard(id, site, w) {
  if (id === 'panorama') return `<div class="card"><h3>파노라마 사진 ${badge('education_model')}</h3>${panoramaUrl ? `<img src="${panoramaUrl}" alt="착륙선 둘레의 주황빛 땅 (모형 사진)">` : ''}<p class="note">주황빛 하늘 아래 판판한 바위. 실제 베네라 13호의 사진은 <a href="https://nssdc.gsfc.nasa.gov/planetary/image/venera13_left_col.gif" target="_blank" rel="noreferrer">NASA NSSDC</a>에서 볼 수 있어요.</p></div>`;
  if (id === 'drill') return `<div class="card"><h3>시료 분석 ${badge(site.rock.known ? 'public_observation' : 'education_model')}</h3><p>${site.rock.text}</p><p class="note">드릴로 땅을 뚫어 시료를 안으로 옮기고 X선을 쬐어 성분을 재요. 베네라 13·14호와 베가 2호가 이렇게 쟀어요.</p></div>`;
  if (id === 'wind') return `<div class="card"><h3>바람 소리 ${badge('public_observation')}</h3><p>초속 약 0.6 m의 약한 바람 (NASA 자료표: 초속 0.3~1.0 m).</p><p class="note">베네라 13호가 다른 행성의 소리를 처음 녹음했어요(1982). 여기서 들리는 소리는 만든 합성음이에요 ${badge('hypothesis_reconstruction')}</p></div>`;
  if (id === 'light') return `<div class="card"><h3>하늘 밝기 ${badge('public_observation')}</h3><p>베네라 9호 10,500 lux, 베네라 10호 6,900 lux. 지구의 흐린 날 정도이고 빛은 주황빛이에요.</p><p class="note">베네라 8호는 위에서 오는 햇빛의 약 1.5%만 땅에 닿는다고 쟀어요.</p></div>`;
  if (id === 'drop') { const t = dropTableFor(site); return `<div class="card"><h3>2 m에서 공 떨어뜨리기 ${badge('physical_calculation')}</h3><dl class="kv">${t.map(r => `<dt>${r.name}</dt><dd>금성 ${fmt(r.venus.time, 2)}초 · 지구 ${fmt(r.earth.time, 2)}초</dd>`).join('')}</dl><p class="note">이곳 공기 밀도 ${fmt(w.rho, 1)} kg/m³ (지구 공기의 약 ${fmt(w.rho / 1.225)}배). 공기가 짙어 가벼운 공은 천천히 떨어져요.</p></div>`; }
  return '';
}
const dropCache = new Map();
function dropTableFor(site) {
  if (!dropCache.has(site.id)) { const w = C.siteWeather(site); dropCache.set(site.id, C.dropTable(w.rho, w.g)); }
  return dropCache.get(site.id);
}
let dropStart = 0, dropLoop = 0;
function startDropDemo(restart = true) {
  if (restart || !dropStart) dropStart = performance.now();
  cancelAnimationFrame(dropLoop);
  const draw = () => {
    const cv = document.querySelector('#drop-canvas');
    if (!cv) return;
    const site = C.siteById(S.siteId ?? 'venera13'), t = (performance.now() - dropStart) / 1000;
    drawDrop(cv, dropTableFor(site), t);
    if (t < 6) dropLoop = requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}
function posAt(path, t) {
  if (t >= path[path.length - 1][0]) return path[path.length - 1][1];
  let lo = 0, hi = path.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (path[m][0] <= t) lo = m; else hi = m; }
  const [t0, y0] = path[lo], [t1, y1] = path[hi];
  return y0 + (y1 - y0) * (t - t0) / (t1 - t0);
}
function drawDrop(cv, table, t) {
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  const halves = [{ name: '금성 땅', key: 'venus', x0: 0, sky: ['#7a4a20', '#c98a45'], ground: '#4a3424' }, { name: '지구', key: 'earth', x0: W / 2, sky: ['#2b4f7a', '#8fb7d9'], ground: '#4b5a3c' }];
  const top = 70, bottom = H - 60, colors = { steel: '#c9d0d6', tennis: '#d8f05a', pingpong: '#fff6e8' }, sizes = { steel: 9, tennis: 16, pingpong: 12 };
  for (const hf of halves) {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, hf.sky[0]); g.addColorStop(1, hf.sky[1]);
    ctx.fillStyle = g; ctx.fillRect(hf.x0, 0, W / 2, H);
    ctx.fillStyle = hf.ground; ctx.fillRect(hf.x0, bottom, W / 2, H - bottom);
    ctx.fillStyle = '#fff'; ctx.font = '700 26px system-ui, sans-serif'; ctx.fillText(hf.name, hf.x0 + 16, 34);
    ctx.font = '18px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillText('2 m', hf.x0 + 16, top + 6);
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(hf.x0 + 10, top); ctx.lineTo(hf.x0 + W / 2 - 10, top); ctx.stroke(); ctx.setLineDash([]);
    table.forEach((row, i) => {
      const x = hf.x0 + 80 + i * (W / 2 - 110) / 3 + 20, y = top + (bottom - top) * posAt(row[hf.key].path, t) / 2;
      ctx.fillStyle = colors[row.id]; ctx.beginPath(); ctx.arc(x, y - sizes[row.id], sizes[row.id], 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '16px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(row.name, x, H - 34);
      const done = t >= row[hf.key].time;
      ctx.font = (done ? '700 ' : '') + '17px system-ui, sans-serif';
      ctx.fillText(done ? fmt(row[hf.key].time, 2) + '초' : fmt(t, 1) + '초', x, H - 12);
      ctx.textAlign = 'left';
    });
  }
}
function updateHeat() {
  const F = S.surface, used = Math.min(1, F.min / F.survival), bar = body.querySelector('.heat i'), note = body.querySelector('[data-live="heat"]');
  if (bar) bar.style.width = (used * 100).toFixed(1) + '%';
  if (note) note.textContent = `열 여유 ${fmt((1 - used) * 100)}% · ${C.heatPhase(used).label} (교육용 모형: 바깥 열은 온도 차이에 비례해 들어온다고 봄)`;
}
function drawMiniMap() {
  const cv = document.querySelector('#map2');
  if (!cv) return;
  if (view?.drawMiniMap) view.drawMiniMap(cv, S, balloonSub(S.balloon.hours)); else miniMapFallback(cv);
}
function miniMapFallback(cv) { const ctx = cv.getContext('2d'); ctx.fillStyle = '#222'; ctx.fillRect(0, 0, cv.width, cv.height); }

function journalHtml() {
  const A = S.records.A, B = S.records.B, site = B ? C.siteById(B.siteId) : null;
  const ev = C.threeLayersEvidence(A, B);
  const rec = (title, r, rows) => `<div class="card"><h3>${title}</h3>${r ? `<dl class="kv">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` : '<p class="note">아직 없어요.</p>'}</div>`;
  return `<p class="lead">두 기록을 견주어 결론을 골라요.</p>`
    + rec('기록 A · 풍선', A, A ? [['높이', fmt(A.altitudeKm, 1) + ' km'], ['온도', fmt(A.temperatureC, 1) + '°C'], ['기압', fmt(A.pressureBar, 2) + ' bar'], ['바람', fmt(A.windMs) + ' m/s · 한 바퀴 ' + fmt(A.lapDays, 1) + '일'], ['뜬 시간', fmt(A.hoursAloft) + '시간 · ' + (A.day ? '낮' : '밤')]] : [])
    + rec('기록 B · 땅', B, B ? [['착륙지', site.name], ['높이', (B.heightM >= 0 ? '+' : '') + fmt(B.heightM) + ' m (마젤란)'], ['온도', fmt(B.temperatureC, 1) + '°C'], ['기압', fmt(B.pressureBar, 1) + ' bar'], ['일한 시간', fmt(B.lastSignalMin) + '분'], ['해 본 일', B.tasks.map(id => C.TASKS.find(t => t.id === id).name).join(', ') || '없음']] : [])
    + `<div class="card"><h3>미션 「금성의 세 층」</h3><p>${C.MISSION.title}</p><p class="note">${C.MISSION.prompt}</p>
      ${ev ? `<p class="note" style="color:var(--warn)">${ev}</p>` : ''}
      <div role="radiogroup" aria-label="결론 고르기" style="display:grid;gap:6px">${C.MISSION.options.map((o, i) => `<button class="btn" style="text-align:left" role="radio" aria-checked="${S.answer === i}" data-answer="${i}" ${ev ? 'disabled' : ''}>${o}</button>`).join('')}</div>
      <label class="note" for="note-in">내 말로 한 줄</label><input id="note-in" maxlength="80" value="${S.note.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" style="min-height:38px;border-radius:9px;border:1px solid var(--line);background:#0b1220;color:var(--ink);padding:0 10px;font:inherit">
      <button class="btn primary" data-act="submit" ${ev || S.answer === null ? 'disabled' : ''}>결론 제출</button>
      ${S.verdict ? `<p class="fact" style="color:${S.verdict.ok ? 'var(--good)' : 'var(--warn)'}">${S.verdict.text}</p>` : ''}</div>
      <div class="row"><button class="btn" data-act="again-site">다른 착륙지로 다시</button><button class="btn" data-act="restart">처음부터</button></div>`;
}
function bindPanel() {
  body.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => act(b.dataset.act)));
  body.querySelectorAll('[data-site]').forEach(b => b.addEventListener('click', () => pickSite(b.dataset.site)));
  body.querySelectorAll('[data-task]').forEach(b => b.addEventListener('click', () => startTask(b.dataset.task)));
  body.querySelectorAll('[data-answer]').forEach(b => b.addEventListener('click', () => { dispatch('answer',b.dataset.answer); }));
  const note = body.querySelector('#note-in');
  if (note) note.addEventListener('input', () => { dispatch('note',note.value); });
}
// ── 시작 화면 ───────────────────────────────────────────────────────
const icon = {
  mother: '<svg viewBox="0 0 30 30"><rect x="11" y="11" width="8" height="8" rx="1.5" fill="#dfd8c7"/><rect x="1" y="13" width="9" height="4" fill="#3d5a8a"/><rect x="20" y="13" width="9" height="4" fill="#3d5a8a"/><path d="M15 11 L15 5 M11 5 Q15 1 19 5" stroke="#be9864" stroke-width="1.6" fill="none"/></svg>',
  balloon: '<svg viewBox="0 0 30 30"><circle cx="15" cy="10" r="8" fill="#e9e4d8"/><path d="M15 18 L15 25" stroke="#a9a99f"/><rect x="13" y="25" width="4" height="4" fill="#be9864"/></svg>',
  lander: '<svg viewBox="0 0 30 30"><ellipse cx="15" cy="8" rx="12" ry="2.6" fill="#a9a99f"/><circle cx="15" cy="16" r="6.5" fill="#dfd8c7"/><ellipse cx="15" cy="26" rx="10" ry="2.4" fill="none" stroke="#be9864" stroke-width="2"/></svg>',
};
function renderOverlay() {
  const ov = $('#overlay'), sh = $('#ov-sheet');
  if (S.stage !== 'intro') { ov.hidden = true; return; }
  ov.hidden = false;
  sh.innerHTML = `<p class="note">움직이는 태양계 · 금성 카드의 새 활동 <span class="tag">금성 탐사</span></p>
    <h2 id="ov-title">샛별호 — 구름에서 땅까지</h2>
    <p>금성을 <b>위에서 아래로 한 줄로</b> 지나가요. 궤도에서 착륙지를 고르고, 구름 속에 풍선을 띄우고, 착륙선이 땅까지 내려가요.</p>
    <p class="fact" style="color:var(--accent)"><b style="color:var(--accent)">샛별호는 실제로 간 적 없는 가상 탐사선입니다.</b> 이름과 생김새만 지어냈고, 부품마다 실제로 해 본 원조가 있어요.</p>
    <div class="kit">
      <div>${icon.mother}<span><b>어미선 (궤도선)</b>레이더로 구름 아래 땅을 보고 신호를 이어 줘요. 원조: 마젤란(1990~1994), 베네라 13호의 비행선</span></div>
      <div>${icon.balloon}<span><b>풍선 캡슐</b>지름 3.54 m 헬륨 풍선과 작은 곤돌라. 원조: 베가 1·2호 풍선(1985). 높이 조절은 샛별호의 가정(JPL 시제품, 2022)</span></div>
      <div>${icon.lander}<span><b>착륙 캡슐</b>공 모양 압력 용기, 제동판, 받침 고리, 드릴, 마이크. 원조: 베네라 13호(1982)</span></div>
    </div>
    <p class="note">금성의 높이별 온도·기압·바람은 금성 표준 대기(VIRA) 표, 땅의 높이는 마젤란 레이더 자료에서 와요. 두 기록은 탐사 관측일지에도 남아요.</p>
    <div class="row"><button class="btn primary" id="ov-start">샛별호 보내기 ›</button><button class="btn" id="ov-auto">자동으로 보기</button></div>`;
  $('#ov-start').onclick = () => start();
  $('#ov-auto').onclick = () => { setAuto(true); };
  setTimeout(() => $('#ov-start')?.focus(), 50);
}
function start() { sound.unlock(); act('start'); }

// ── 자료 패널과 점검 ─────────────────────────────────────────────────
function renderInfo() {
  $('#info').innerHTML = `<h3>자료의 성격</h3>
    <ul><li>${badge('public_observation')} 실제로 잰 값과 공개 자료: VIRA 표, 마젤란 지도, 베네라·베가·파이어니어 기록</li>
    <li>${badge('physical_calculation')} 그 값으로 셈한 것: 착륙지 날씨, 강하·진입 빠르기, 한 바퀴, 공 낙하</li>
    <li>${badge('education_model')} 보여 주려고 만든 것: 샛별호 모습, 하늘·구름·땅 그림, 버티는 시간</li>
    <li>${badge('hypothesis_reconstruction')} 지어 들려주는 것: 바람 합성음</li></ul>
    <h3>금성 탐사 소식</h3><p>2026-12-11 설계 자료 기준 · 다빈치는 2030년 12월 발사, 2032년 10월 3일 탐사구 분리를 목표로 해요. 엔비전과 베리타스도 금성을 탐사할 계획이에요. 일정은 바뀔 수 있어요.</p><h3>출처</h3>
    <ul><li>VIRA 금성 표준 대기: Seiff 외(1985)·Kerzhanovich 외(1985), T. Balint(JPL, 2008)의 표</li>
    <li><a href="https://nssdc.gsfc.nasa.gov/planetary/factsheet/venusfact.html" target="_blank" rel="noreferrer">NASA 금성 자료표</a></li>
    <li><a href="https://astrogeology.usgs.gov/search/map/venus_magellan_c3_mdir_global_mosaic_2025m" target="_blank" rel="noreferrer">USGS 마젤란 레이더 모자이크 C3-MDIR</a>, GTDR 2판 고도(공개 영역)</li>
    <li><a href="https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1978-078D" target="_blank" rel="noreferrer">파이어니어 비너스 큰 탐사구 (NSSDC)</a></li>
    <li>베네라 13호·베가 2호·베가 풍선 기록 (위키백과, 스미스소니언, NSSDC)</li></ul>
    <h3>샛별호에서 정한 값 (가정)</h3>
    <ul><li>캡슐 진입: 궤도 속도, 경로각 ${C.ENTRY.gammaDeg}°, 탄도 계수 ${C.ENTRY.beta} kg/m²</li><li>풍선 오르내림 시간당 ${CLIMB_KM_PER_H} km, 범위 50~62 km</li><li>착륙선 분리 47 km, 시간 배율: 풍선 1초=1시간, 강하 ×${DESCENT_RATE}, 땅 1초=1분</li><li>버티는 시간: 베네라 13호 자리 127분에 맞춘 열 모형(안은 약 ${C.SURVIVAL.holdC}°C로 버틴다고 가정)</li></ul>
    <p class="note">레이더 지도는 줄이면서 띠 사이 틈과 극지방 빈 곳을 메웠어요(빈 곳은 고도 자료의 음영). <a href="#check" id="go-check">계산 점검 보기</a></p>`;
  $('#go-check').onclick = e => { e.preventDefault(); runCheck(); };
}
function runCheck() {
  const out = [], t = (name, got, want, tol) => out.push(`${Math.abs(got - want) <= tol ? 'ok  ' : 'FAIL'} ${name}: ${got.toFixed(3)} (기대 ${want})`);
  t('1 bar 높이 km', C.altitudeOfPressure(1), 50.5, 0.05);
  t('0~50°C 높이 아래 km', C.altitudeWhere(1, 50), 52.8, 0.05);
  t('0~50°C 높이 위 km', C.altitudeWhere(1, 0), 58.7, 0.05);
  t('47 km → 땅(0 km) 분', C.descentProfile(47).total / 60, 55.5, 0.05);
  t('풍선이 뜨는 높이 km', FLOAT_KM, 54.3, 0.05);
  t('베네라 13호 자리 °C', C.siteWeather(C.siteById('venera13')).T, 458.1, 0.06);
  t('베네라 13호 자리 bar', C.siteWeather(C.siteById('venera13')).P, 89.0, 0.06);
  t('탁구공 2 m 금성 s', C.dropTable(C.density(0), C.gravity(0))[2].venus.time, 4.32, 0.006);
  t('버티는 시간 베네라 13호 분', C.survivalMinutes(C.siteById('venera13')), 127, 1e-6);
  out.push(`그리기: ${S.renderMode} · 진입 최대 ${ENTRY_SIM.peakG.toFixed(1)} g · 음속 아래 ${ENTRY_SIM.subsonic.z.toFixed(1)} km`);
  const el = $('#check'); el.hidden = false; el.textContent = out.join('\n') + '\n(눌러서 닫기)'; el.onclick = () => { el.hidden = true; };
}

// ── 작은 도우미 ─────────────────────────────────────────────────────
let toastTimer = 0;
function toast(text, sec = 3) {
  const el = $('#toast'), panel = $('#panel');
  const pTop = panel && !panel.hidden && window.innerWidth < 760 ? panel.getBoundingClientRect().top : window.innerHeight - 20;
  el.style.top = 'auto'; el.style.bottom = (window.innerHeight - pTop + 10) + 'px';
  el.textContent = text; el.classList.remove('off');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.add('off'), sec * 1000);
  announce(text);
}
function announce(text) { const el = $('#live'); el.textContent = ''; requestAnimationFrame(() => { el.textContent = text; }); }

$('#btn-auto').onclick = () => setAuto(!S.auto);
$('#btn-sound').onclick = () => { if(!sound.enable(!audioOn)){toast('소리를 쓸 수 없는 기기예요.');return} audioOn = !audioOn; $('#btn-sound').setAttribute('aria-pressed', String(audioOn)); toast(audioOn ? '소리를 켰어요 (합성음)' : '소리를 껐어요'); };
$('#btn-info').onclick = () => { const el = $('#info'), open = el.hidden; if (open) renderInfo(); el.hidden = !open; $('#btn-info').setAttribute('aria-expanded', String(open)); };
$('#fold').onclick = () => { const p = $('#panel'), folded = p.classList.toggle('folded'); $('#fold').textContent = folded ? '펼치기' : '접기'; $('#fold').setAttribute('aria-expanded', String(!folded)); view?.resize?.(); };
window.addEventListener('resize', () => view?.resize?.());
document.addEventListener('visibilitychange', () => { last = performance.now(); });

// ── 장면의 이름표(궤도의 착륙지) ─────────────────────────────────────────
const pins = new Map();
function updateLabels() {
  const show = S.stage === 'orbit';
  if (!show) { if (pins.size) { pins.forEach(p => p.remove()); pins.clear(); } return; }
  const list = view?.projectSites?.(S) ?? [];
  for (const s of list) {
    let el = pins.get(s.id);
    if (!el) {
      el = document.createElement('button'); el.className = 'site-pin'; el.type = 'button';
      el.innerHTML = `<b>${C.siteById(s.id).short}</b><i></i>`;
      el.onclick = () => pickSite(s.id);
      labelsEl.append(el); pins.set(s.id, el);
    }
    el.hidden = !s.visible;
    el.classList.toggle('far', !!s.far);
    el.setAttribute('aria-pressed', String(S.siteId === s.id));
    el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%)`;
  }
}

// ── 돌리기 ─────────────────────────────────────────────────────────
let last = performance.now(), uiTimer = 0;
function tick(now) {
  if(signal.aborted)return;
  const dt = document.hidden ? 0 : Math.max(0,Math.min(0.1, (now - last) / 1000)); last = now;
  dispatch('tick',dt);
  view?.frame(S, dt);
  updateLabels();
  uiTimer += dt;
  if (uiTimer > 0.12) {
    uiTimer = 0; updateGauges();
    if (S.stage === 'balloon') { drawMiniMap(); const h = body.querySelector('[data-live="hours"]'); if (h) h.textContent = fmt(S.balloon.hours); }
    if (S.stage === 'surface') updateHeat();
  }
  requestAnimationFrame(tick);
}

signal.addEventListener('abort',()=>{sound.dispose();view?.dispose?.()},{once:true});
document.addEventListener('visibilitychange',()=>sound.pause(document.hidden));
await setupView();
if(signal.aborted){view?.dispose?.();return}
document.body.dataset.mode=S.renderMode;
sync(true);
requestAnimationFrame(tick);
}
