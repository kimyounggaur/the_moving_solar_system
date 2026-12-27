import { MOON, sky, siteSky } from './landing-core.js';
import { addPhoto, completedVisitIds, readLandings, readLandingVisits, recordDrop } from './landing-journal.ts';

import { LANDING_CARDS } from './landing-cards.js';
import {listObservations} from '../exploration/journal';
import {siteById} from '../exploration/venus-probe/atmosphere';
import { listProbeLandings } from '../surface/ui/landing-journal';
import { getSurfaceCard } from '../surface/cards';
const groups = [
  ['역추진', '수성 달 이오 유로파 가니메데 칼리스토 엔셀라두스 명왕성 카론'],
  ['대기 제동', '지구 화성 타이탄'],
  ['샛별호 원격 탐사', '금성'],
  ['접안', '포보스 데이모스'],
  ['대기 강하', '목성 토성 천왕성 해왕성'],
];

const actions = {
  sky: ['하늘 보기', 'M19 14a8 8 0 0 1-9-10A8.5 8.5 0 1 0 19 14ZM18 3v6m-3-3h6'],
  drop: ['낙하 실험', 'M2 21h20M6 3a3 3 0 1 0 .01 0M17 3a3 3 0 1 0 .01 0M6 12v5m-2-2 2 2 2-2m9-3v5m-2-2 2 2 2-2'],
  photo: ['사진 찍기', 'M3 7h4l2-3h6l2 3h4v13H3ZM12 10a3.5 3.5 0 1 0 .01 0'],
  deploy: ['탐사선 내보내기', 'M4 16h16M7 12h10l3 4H4ZM10 12V6h4v6M6 19h2m8 0h2'],
  journal: ['착륙 수첩', 'M5 3h15v18H5ZM3 7h4m-4 5h4m-4 5h4m4-9h5m-5 4h4'],
  takeoff: ['이륙', 'M3 21h18M12 17V3m-6 6 6-6 6 6'],
};

function action(key, card) {
  let [label, path] = actions[key];
  if (key === 'takeoff') label = card.mode === 'dock' ? '고정 해제·이탈' : card.id === 'titan' ? '모선으로 복귀 · 회수 연출' : '이륙';
  return `<button id="landing-${key}" ${key === 'takeoff' ? 'class="ld-primary"' : ''}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${label}</button>`;
}

const skyText = `<div class="ld-label">물리식 계산 · 서쪽 하늘 ${sky.elevation.toFixed(1)}°</div>
  <h2>달에서 보는 지구</h2>
  <p>지구의 겉보기 지름은 <b>${sky.diameter.toFixed(2)}°</b>예요. 금빛 고리는 지구에서 본 보름달(${sky.moonDiameter.toFixed(2)}°)이에요.
  지구가 지름으로 <b>${sky.ratio.toFixed(1)}배</b> 커 보이고, 약 ${Math.round(sky.lit * 100)}%가 빛나요.</p>
  <p>달은 늘 같은 면을 지구로 향해요. 그래서 이곳에서는 지구가 하늘의 거의 같은 자리에 머물러요.</p>
  <small>달의 흔들림을 뺀 평균 위치예요. 지구 무늬의 방향과 기울기는 교육용 모형이에요.</small>`;

function experiment(flat, card) {
  return `<div class="ld-label">물리식 계산 · 진공</div><h2>2 m 높이에서 놓으면</h2>
    <p>같은 높이에서 두 공을 동시에 놓아 보세요. 공기 저항이 없을 때 어느 쪽이 먼저 닿을까요?</p>
    ${flat ? '<div class="ld-rig" aria-hidden="true"><i></i><i></i></div>' : ''}
    <div class="ld-times"><span>흰 공 · ${card.name} <b id="landing-white">—</b></span>
    <span>푸른 공 · 지구라면 <b id="landing-blue">—</b></span></div>
    <button id="landing-release" class="ld-primary">공 놓기</button>
    <p id="landing-observation" role="status"></p>`;
}

function placement(node, point) {
  node.hidden = !point || !Number.isFinite(point.x) || !Number.isFinite(point.y) || point.visible;
  if (node.hidden) return;
  const dx = point.x - innerWidth / 2, dy = point.y - innerHeight / 2;
  const t = Math.min((innerWidth / 2 - 50) / (Math.abs(dx) || 1),
    (innerHeight / 2 - 103) / (Math.abs(dy) || 1));
  node.style.left = innerWidth / 2 + dx * t + 'px';
  node.style.top = innerHeight / 2 + dy * t + 'px';
  node.firstElementChild.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)';
}

const stamp = date => new Date(date).toLocaleString('ko-KR', {
  year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
});

async function notebook(container, pending) {
  await pending;
  const entries = await readLandings();
  const visits = await readLandingVisits();
  const venus=(await listObservations()).map(o=>o.measurement?.venusProbe).filter(v=>v?.stage==='surface');
  const probes = await listProbeLandings();
  const byBody = new Map();
  for (const record of probes) {
    const name = getSurfaceCard(record.bodyId)?.name;
    if (!name) continue;
    if (!byBody.has(name)) byBody.set(name, []);
    byBody.get(name).push(record);
  }
  if (!container.isConnected) return;
  const visited = completedVisitIds(visits,probes);
  if (entries.length) visited.add('moon');
  if (venus.length) visited.add('venus');
  container.innerHTML = `<div class="ld-label">관측일지 · 방문 ${visited.size} / 19</div>
    <h2>착륙 수첩</h2>
    ${groups.map(([title, bodies]) => `<div class="ld-group"><strong>${title}</strong><div>
      ${bodies.split(' ').map(name => { const card = Object.values(LANDING_CARDS).find(c => c.name === name); const mark = card && visited.has(card.id); return name === '달' && mark ? '<a href="#landing-records">✓ 달</a>' : `<span>${mark ? '✓ ' : ''}${name}</span>`; }).join('')}
    </div></div>`).join('')}
    <small>착륙·접안, 샛별호 지표 도달 또는 탐사정의 20 bar 도달을 기록해요.</small>
    ${venus.length?'<p>금성 · 샛별호 '+venus.length+'회 · 최근 '+siteById(venus[0].siteId).name+' '+venus[0].temperatureC+'°C · '+venus[0].lastSignalMin+'분 (교육용 모형)</p>':''}
    ${[...byBody].map(([name,records])=>`<p>${name} · 탐사선 ${records.length}회 · 최근 ${records[0].method==='probe'?'1 bar에 도착 (방문 완료 아님)':`초속 ${records[0].touchdownMs.toFixed(2)} m로 닿음`}</p>`).join('')}
    <section id="landing-records" tabindex="-1"><h3>달 · ${MOON.site} (${entries.length}회)</h3>
      <p>${MOON.history} · <a target="_blank" rel="noopener" href="${MOON.siteSource}">착륙지 자료 ↗</a></p>
      ${entries.length ? '<p>물리식 계산 · 풍경 사진은 교육용 모형</p>' : '착륙을 마치면 이곳에 기록이 남아요.'}
    </section>`;
  const other = document.createElement('section');
  const heading = document.createElement('h3'); heading.textContent = '다른 천체의 방문 기록'; other.append(heading);
  for (const row of visits.filter(row => row.bodyId !== 'moon')) {
    const item = document.createElement('article');
    const card = LANDING_CARDS[row.bodyId];
    const data = row.measurement?.landing;
    const title = document.createElement('strong'); title.textContent = (card?.name || row.bodyId) + ' · ' + (data?.site || card?.site || '탐사');
    const detail = document.createElement('p');
    detail.textContent = data ? `${stamp(row.createdAt)} · ${(data.result === 'soft' ? '부드러운 ' : '거친 ') + (card?.mode === 'dock' ? '접안' : '착륙')} · ${data.speed.toFixed(2)} m/s · ${data.elapsed.toFixed(1)}초` : `${stamp(row.createdAt)} · 탐사 완료`;
    if(data?.terrain?.label)detail.textContent+=' · '+data.terrain.label;
    item.append(title, detail);
    if (row.photo?.size) {
      const image=new Image();
      const photo=URL.createObjectURL(row.photo);
      image.alt=(card?.name || row.bodyId)+' 착륙지 사진 · 교육용 모형';
      image.onload=image.onerror=()=>URL.revokeObjectURL(photo);
      image.src=photo; item.append(image);
    }
    other.append(item);
  }
  container.append(other);
  const list = container.querySelector('section');
  const link = container.querySelector('a[href="#landing-records"]');
  if (link) link.onclick = event => { event.preventDefault(); list.focus(); };
  for (const entry of entries) {
    const row = document.createElement('article');
    const date = document.createElement('small');
    date.textContent = stamp(entry.date) + (entry.saved ? '' : ' · 이번 접속에서만 보관');
    const result = document.createElement('strong');
    result.textContent = (entry.result === 'soft' ? '부드러운 착륙' : '거친 착륙') +
      ' · ' + entry.speed.toFixed(2) + ' m/s · ' + entry.elapsed.toFixed(1) + '초';
    const details = document.createElement('p');
    details.textContent = (entry.usedAuto ? '자동 착륙' : '직접 조종') +
      (entry.rescues ? ' · 안전 장치 도움 ' + entry.rescues + '회' : '') +
      ` · 중력 ${entry.gravity.toFixed(2)} m/s² · 2 m 낙하 ${entry.dropTime.toFixed(2)}초 · 지구 지름 ${entry.earthDiameter.toFixed(2)}°`;
    if(entry.terrain?.label)details.textContent+=' · '+entry.terrain.label;
    row.append(date, result, details);
    if (entry.photo) {
      const image = new Image();
      image.alt = '고요의 바다에서 남긴 풍경 · 교육용 모형';
      image.loading = 'lazy';
      image.src = entry.photo;
      row.append(image);
    }
    list.append(row);
  }
}

function photograph(scene, view, canvas, card) {
  // Copy immediately after rendering, and keep only the reduced journal image.
  const photo = document.createElement('canvas');
  if (!scene || !canvas || !canvas.width || !canvas.height) throw new Error('촬영 장면 없음');
  const scale = Math.min(1, 480 / Math.max(canvas.width, canvas.height));
  photo.width = Math.round(canvas.width * scale);
  photo.height = Math.round(canvas.height * scale);
  scene.render(view);
  photo.getContext('2d').drawImage(canvas, 0, 0, photo.width, photo.height);
  return photo.toDataURL('image/jpeg', .88);
}

export function createSurface({ dialog, stage, ui, view, scene, canvas, audio, landing, state, takeoff, deploy, card = MOON }) {
  const info = siteSky(card);
  const fallTime = info.dropTime || info.moonDrop;
  const experimentTime = Math.max(fallTime, sky.earthDrop);
  const nav = stage.querySelector('nav');
  const names = Object.keys(actions).filter(name => name !== 'deploy' || deploy);
  nav.innerHTML = names.map(name=>action(name,card)).join('');
  nav.setAttribute('aria-label', '지표 활동');
  if (scene) stage.insertAdjacentHTML('beforeend', `
    <div class="ld-arrow" id="landing-earth" hidden><i>→</i> ${card.skyBody?.name || '하늘'}</div>
    <div class="ld-arrow" id="landing-sun" hidden><i>→</i> 해</div>`);
  const panel = document.createElement('section');
  panel.className = 'ld-panel ld-card';
  let pending = Promise.resolve(landing || {id:'', saved:false});
  function close() {
    const from = view.panel;
    view.panel = null;
    dialog.dataset.panel = '';
    view.dropTime = -1;
    panel.remove();
    stage.inert = false;
    nav.hidden = false;
    ui(from)?.focus({preventScroll: true});
  }
  function open(name) {
    if (name === 'takeoff') { takeoff(); return; }
    if (name === 'deploy') { deploy?.(); return; }
    let photo = null;
    if (name === 'photo') { try { photo = photograph(scene, view, canvas, card); } catch { /* Show an honest fallback in the photo card. */ } }
    view.panel = dialog.dataset.panel = name;
    view.panelTime = 0;
    nav.hidden = true;
    stage.inert = true;
    panel.innerHTML = '<button id="landing-close" aria-label="카드 닫기">닫기</button><div></div>';
    dialog.append(panel);
    const content = panel.lastElementChild;
    if (name === 'sky') content.innerHTML = card.id === 'moon' ? skyText : `<div class="ld-label">물리식 계산 · 교육용 모형</div><h2>${card.name}의 하늘</h2><p>${info.visible === false || !card.skyBody ? '대기와 안개로 천체가 보이지 않아요.' : `${info.name || card.skyBody.name || '하늘 천체'}의 겉보기 지름은 약 ${(info.diameter || 0).toFixed(2)}°예요.`}</p>`;
    if (name === 'drop') {
      content.innerHTML = experiment(!scene || card.id!=='moon', card);
      ui('release').onclick = () => {
        if (view.dropTime >= 0 && view.dropTime < experimentTime) return;
        view.dropTime = 0;
        ui('release').disabled = true;
        ui('observation').textContent = '';
      };
    }
    if (name === 'photo') {
      audio?.playCue('landing-shutter');
      content.innerHTML = `<div class="ld-label">풍경 · 교육용 모형</div><h2>${card.name} · ${card.site}</h2>
        <img alt="착륙지에서 바라본 풍경">
        <p>${stamp(Date.now())} · 닿은 속도 ${Number.isFinite(state?.speed) ? state.speed.toFixed(2) + ' m/s' : '기록 없음'}</p>
        <p role="status">관측일지에 사진을 남기고 있어요.</p>`;
      if (photo) content.querySelector('img').src = photo;
      else content.querySelector('img').remove();
      const status = content.querySelector('[role="status"]');
      if (!photo) status.textContent = '3D 장면을 촬영할 수 없어 사진을 저장하지 않았어요.';
      else pending = pending.then(async record => {
        const saved = await addPhoto(record.id, photo);
        status.textContent = saved ? '이번 착륙의 사진 한 장을 관측일지에 저장했어요.' : '사진을 기기에 저장하지 못했어요.';
        return record;
      });
    }
    if (name === 'journal') {
      content.textContent = '관측일지를 읽고 있어요.';
      notebook(content, pending).catch(() => { content.textContent = '관측일지를 열지 못했어요.'; });
    }
    ui('close').onclick = close;
    ui('close').focus({preventScroll: true});
    panel.scrollTop = 0;
  }
  names.forEach(name => { ui(name).onclick = () => open(name); });

  function update(dt, points) {
    if (!view.panel && points && ui('earth') && ui('sun')) {
      placement(ui('earth'), card.skyBody || card.id === 'moon' ? points.earth : null);
      placement(ui('sun'), points.sun);
    }
    if (view.panel !== 'drop' || view.dropTime < 0) return;
    const elapsed = view.dropTime;
    view.dropTime += dt;
    const done = view.dropTime >= experimentTime;
    if (elapsed >= experimentTime) return;
    for (const [i, time] of [fallTime, sky.earthDrop].entries()) {
      const ratio = Math.min(1, view.dropTime / time);
      ui(i ? 'blue' : 'white').textContent = Math.min(view.dropTime, time).toFixed(2) + '초';
      const ball = panel.querySelectorAll('.ld-rig i')[i];
      if (ball) ball.style.top = ratio ** 2 * 100 + '%';
    }
    if (done) {
      ui('release').disabled = false;
      ui('release').textContent = '다시 놓기';
      const status = ui('observation');
      recordDrop(card).then(saved => {
        const ratio = fallTime / sky.earthDrop;
        status.textContent = (Math.abs(ratio-1)<.005 ? '두 공이 같은 시간에 닿아요.' : card.name + '의 낙하 시간은 지구의 약 ' + ratio.toFixed(2) + '배예요.') + (saved ? ' 관측일지에 남겼어요.' : ' 이번 접속에서만 볼 수 있어요.');
      });
    }
  }
  return { close, update, dispose: () => panel.remove() };
}
