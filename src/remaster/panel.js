// Lucian UX/UI Prompt #434 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#434
// Lucian UX/UI Prompt #435 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#435
// Lucian UX/UI Prompt #438 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#438
// Lucian UX/UI Prompt #439 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#439
// Lucian UX/UI Prompt #440 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#440
import catalog from './catalog.json';
import { selectAssets, validateAsset, modelForQuality } from './registry.js';
import { createViewer } from './viewer.js';
import './panel.css';

const recordKey = 'movingSolarSystem.nasaObservation.v1';
const bodyNames = {
  earth:'지구', moon:'달', mars:'화성', sun:'태양', mercury:'수성', venus:'금성', jupiter:'목성',
  saturn:'토성', uranus:'천왕성', neptune:'해왕성', pluto:'명왕성', comet:'혜성', vesta:'베스타',
  asteroid:'소행성', space:'우주·항성', europa:'유로파', ganymede:'가니메데', callisto:'칼리스토',
  io:'이오', titan:'타이탄', phobos:'포보스',
};
const kinds = { image:'실제 이미지', 'local-terrain':'천체 지형', mission:'탐사 임무', reference:'공식 원본 아카이브' };
const archiveFile = /^https:\/\/(trek\.nasa\.gov|eyes\.nasa\.gov|science\.nasa\.gov|www\.nasa\.gov|assets\.science\.nasa\.gov)\//;

function readRecords() {
  const records = JSON.parse(localStorage.getItem(recordKey) ?? '[]');
  if (!Array.isArray(records)) throw new Error('기록 형식을 읽을 수 없습니다.');
  return records;
}

export function openRemaster({ bodyId, trigger, onClose, initialAssetId }) {
  const entries = selectAssets(catalog.filter(validateAsset), bodyId);
  const dialog = document.createElement('dialog');
  dialog.className = 'remaster-dialog';
  dialog.setAttribute('aria-labelledby', 'remaster-title');
  dialog.innerHTML = `
    <header><div><h2 id="remaster-title">실제 우주 관측 자료</h2><p>NASA 과학 자료 전시</p></div>
      <button type="button" data-close>닫기 ×</button></header>
    <div class="remaster-grid">
      <aside aria-label="NASA 자료 탐색">
        <details data-browser open><summary>자료 검색·목록 <span data-summary-count></span></summary>
          <div class="remaster-filters">
            <label for="remaster-search">검색</label><input id="remaster-search" type="search" placeholder="천체·임무·자료명" autocomplete="off">
            <label for="remaster-filter">자료 종류</label><select id="remaster-filter"><option value="all">전체</option></select>
            <label for="remaster-body">천체</label><select id="remaster-body"><option value="all">모든 천체</option></select>
            <p data-count role="status"></p><div data-list></div>
            <button type="button" data-clear hidden>필터 초기화</button>
          </div>
        </details>
        <details><summary>공식 자료 아카이브</summary><ul>
          <li><a href="https://trek.nasa.gov/" target="_blank" rel="noopener noreferrer">NASA Treks 지형 지도 ↗</a></li>
          <li><a href="https://eyes.nasa.gov/apps/solar-system/" target="_blank" rel="noopener noreferrer">NASA Eyes 태양계 ↗</a></li>
          <li><a href="https://www.nasa.gov/nasa-brand-center/images-and-media/" target="_blank" rel="noopener noreferrer">NASA 미디어 이용 안내 ↗</a></li>
        </ul></details>
      </aside>
      <section aria-label="자료 상세">
        <h3 data-title tabindex="-1"></h3><p data-badge></p>
        <div class="remaster-viewport">
          <div data-canvas hidden></div>
          <div data-reference hidden><p>원본 아카이브의 파일 목록입니다.</p><ul data-files></ul></div>
          <img data-preview hidden alt=""><div data-skeleton aria-hidden="true" hidden></div>
        </div>
        <p data-status role="status"></p>
        <div class="remaster-controls"><button data-left aria-label="왼쪽 회전">↶</button><button data-right aria-label="오른쪽 회전">↷</button>
          <button data-zoom-in aria-label="확대">＋</button><button data-zoom-out aria-label="축소">−</button><button data-reset>초기화</button>
          <label data-light-label>전시 조명 <input data-light type="range" min="0" max="360" value="40"></label>
          <label data-quality-label hidden>3D 품질 <select data-quality aria-label="3D 품질"><option value="auto">자동</option><option value="web">고화질</option><option value="mobile">데이터 절약</option></select></label></div>
        <div class="remaster-motion" data-motion-wrap hidden>
          <label>교육용 모션 <select data-motion aria-label="교육용 모션"><option value="drive_cycle">바퀴 주행</option><option value="mast_scan">마스트 관찰</option><option value="arm_inspect">로봇 팔 관측</option><option value="suspension_demo">현가장치</option></select></label>
          <button type="button" data-motion-play>재생</button><button type="button" data-motion-reset>자세 초기화</button>
        </div>
        <button data-retry hidden>다시 불러오기</button>
        <div data-info hidden><p data-description></p><p data-credit></p><a data-source target="_blank" rel="noopener noreferrer">원본 자료 보기 ↗</a>
          <details data-rover-parts hidden><summary>퍼서비어런스 과학 장비 7종</summary><ul>
            <li><strong>Mastcam-Z</strong> · 마스트의 두 카메라로 지형을 입체로 보고 암석을 확대합니다.</li>
            <li><strong>SuperCam</strong> · 마스트 머리에서 암석의 빛을 분석합니다.</li>
            <li><strong>PIXL</strong> · 로봇 팔 끝에서 암석의 화학 원소 분포를 살펴봅니다.</li>
            <li><strong>SHERLOC / WATSON</strong> · 팔 끝에서 광물·유기물을 조사하고 암석 표면을 촬영합니다.</li>
            <li><strong>MEDA</strong> · 여러 센서로 바람·온도·먼지를 기록합니다.</li>
            <li><strong>RIMFAX</strong> · 차체 뒤쪽 아래의 레이더로 땅속 층을 살펴봅니다.</li>
            <li><strong>MOXIE</strong> · 차체 앞쪽 오른편 내부에서 화성 대기로 산소를 만드는 기술을 시험했습니다.</li>
          </ul><a href="https://science.nasa.gov/mission/mars-2020-perseverance/science-instruments/" target="_blank" rel="noopener noreferrer">NASA 공식 장비 설명 ↗</a></details>
          <p class="remaster-note">표시 크기·조명은 전시용이며 실제 위치나 물리적 크기를 나타내지 않습니다. NASA의 후원·인증을 의미하지 않습니다.</p>
          <label class="remaster-memo">관측 메모 <textarea data-memo maxlength="300" rows="2" placeholder="무엇을 발견했나요?" aria-describedby="remaster-storage"></textarea></label>
          <p class="remaster-note" id="remaster-storage">이 브라우저에만 최대 100개를 보관합니다.</p>
          <button data-save>관측 메모 저장</button>
          <div data-feedback hidden><span data-saved role="status"></span><button data-dismiss aria-label="저장 안내 닫기">×</button></div>
        </div>
        <details class="remaster-records"><summary>저장한 전시 관측 기록 · 최근 10개</summary><p data-empty-records></p><ol data-records></ol></details>
      </section>
    </div>`;
  document.body.append(dialog);
  const q = selector => dialog.querySelector(selector);
  const search = q('#remaster-search'), filter = q('#remaster-filter'), body = q('#remaster-body');
  const browser = q('[data-browser]'), viewport = q('.remaster-viewport'), memo = q('[data-memo]');
  const narrow = matchMedia('(max-width: 700px), (max-height: 500px)');
  const adaptBrowser = () => { browser.open = !narrow.matches; };
  adaptBrowser();
  narrow.addEventListener('change', adaptBrowser);
  let current = null, viewer = null, closed = false, imageZoom = 1, motionPlaying = false;
  let image = q('[data-preview]');

  function records() {
    const list = q('[data-records]'), message = q('[data-empty-records]');
    list.replaceChildren();
    try {
      const items = readRecords().slice(-10).reverse();
      message.textContent = items.length ? '' : '아직 저장한 기록이 없어요. 자료를 열고 관측 메모를 저장하세요.';
      for (const item of items) {
        const li = document.createElement('li');
        li.textContent = item.title + (item.memo ? ' · ' + item.memo : '');
        list.append(li);
      }
    } catch {
      message.textContent = '이 브라우저의 저장 기록을 읽지 못했어요.';
    }
  }

  function feedback(text = '', success = false) {
    q('[data-feedback]').hidden = !text;
    q('[data-feedback]').dataset.tone = success ? 'success' : 'error';
    q('[data-saved]').textContent = text;
    q('[data-save]').textContent = success ? '✓ 저장 완료' : '관측 메모 저장';
  }

  function state(phase, message) {
    q('[data-status]').textContent = message;
    q('[data-status]').dataset.phase = phase;
    q('[data-skeleton]').hidden = phase !== 'loading';
    viewport.setAttribute('aria-busy', String(phase === 'loading'));
    q('[data-retry]').hidden = phase !== 'error';
    for (const button of dialog.querySelectorAll('.remaster-controls button,.remaster-controls input,.remaster-motion button,[data-motion]')) {
      button.disabled = phase !== 'ready';
    }
  }

  function releaseViewer() {
    viewer?.destroy();
    viewer = null;
  }

  function selectionControls(asset) {
    const model = asset && ['local-terrain','mission'].includes(asset.kind);
    q('[data-canvas]').hidden = !model;
    q('[data-reference]').hidden = asset?.kind !== 'reference';
    q('.remaster-controls').hidden = !asset || asset.kind === 'reference';
    for (const key of ['left', 'right', 'light-label']) q('[data-' + key + ']').hidden = !model;
    q('[data-quality-label]').hidden = !asset?.mobileModel;
    q('[data-motion-wrap]').hidden = asset?.id!=='mars-2020-perseverance';
    q('[data-rover-parts]').hidden = asset?.id!=='mars-2020-perseverance';
    motionPlaying = false;
    q('[data-motion-play]').textContent = '재생';
    viewport.hidden = !asset;
    q('[data-info]').hidden = !asset;
    q('[data-badge]').hidden = !asset;
    // Replace the image element so late events from a previous request cannot update this selection.
    const nextImage = document.createElement('img');
    nextImage.dataset.preview = '';
    nextImage.alt = '';
    nextImage.hidden = true;
    image.replaceWith(nextImage);
    image = nextImage;
    imageZoom = 1;
  }

  function modelStatus(phase) {
    if (closed || !current || !['mission','local-terrain'].includes(current.kind)) return;
    const messages = {
      loading:'3D 자료 불러오는 중…', ready:'3D 자료 준비 완료',
      error:'3D 자료를 표시하지 못했어요. 다시 불러오거나 원본 자료를 열어 보세요.',
    };
    state(phase, messages[phase]);
    q('[data-canvas]').hidden = phase === 'error';
    image.hidden = phase !== 'error' || !current.preview;
    if (!image.hidden) {
      image.alt = current.title + ' · 미리보기';
      image.src = current.preview;
    }
  }

  function select(asset) {
    const changed = current !== asset;
    current = asset;
    selectionControls(asset);
    q('[data-title]').textContent = asset.title;
    q('[data-badge]').textContent = kinds[asset.kind] + ' · ' + asset.scienceClass;
    q('[data-description]').textContent = asset.description;
    q('[data-credit]').textContent = '자료 출처 · ' + asset.credit;
    q('[data-source]').href = asset.source;
    if (changed) memo.value = '';
    feedback();
    for (const button of q('[data-list]').children) button.setAttribute('aria-pressed', String(button.dataset.id === asset.id));

    if (asset.kind === 'reference') {
      releaseViewer();
      const list = q('[data-files]');
      list.replaceChildren();
      for (const file of asset.files) {
        const li = document.createElement('li');
        if (file.url && archiveFile.test(file.url)) {
          const link = document.createElement('a');
          link.href = file.url; link.textContent = file.name; link.target = '_blank'; link.rel = 'noopener noreferrer';
          li.append(link);
        } else li.textContent = file.name;
        list.append(li);
      }
      state('ready', '원본 링크에서 자료를 확인하세요.');
    } else if (asset.kind === 'image') {
      releaseViewer();
      state('loading', '이미지 불러오는 중…');
      const selectedImage = image;
      image.onload = () => {
        if (closed || selectedImage !== image) return;
        image.hidden = false;
        state('ready', '실제 이미지 · 확대해서 관측하세요.');
      };
      image.onerror = () => {
        if (!closed && selectedImage === image) state('error', '이미지를 불러오지 못했어요. 다시 불러오거나 원본 링크를 열어 보세요.');
      };
      image.alt = asset.title;
      image.src = asset.image;
    } else {
      try {
        viewer ??= createViewer(q('[data-canvas]'), modelStatus);
        viewer.light(Number(q('[data-light]').value));
        void viewer.load(modelForQuality(asset,q('[data-quality]').value,narrow.matches || navigator.connection?.saveData));
      } catch {
        modelStatus('error');
      }
    }
  }

  for (const [value, label] of Object.entries(kinds)) filter.add(new Option(label, value));
  for (const id of new Set(entries.map(asset => asset.bodyId))) body.add(new Option(bodyNames[id] ?? id, id));

  function fill() {
    const term = search.value.trim().toLowerCase();
    const filtered = entries.filter(asset => (filter.value === 'all' || asset.kind === filter.value)
      && (body.value === 'all' || asset.bodyId === body.value)
      && (!term || [asset.title, asset.id, asset.description, bodyNames[asset.bodyId], ...(asset.files ?? []).map(file => file.name)].join(' ').toLowerCase().includes(term)));
    q('[data-count]').textContent = filtered.length + '개 자료';
    q('[data-summary-count]').textContent = filtered.length + '개';
    q('[data-clear]').hidden = !term && filter.value === 'all' && body.value === 'all';
    const buttons = filtered.map(asset => {
      const button = document.createElement('button');
      button.type = 'button'; button.dataset.id = asset.id;
      button.setAttribute('aria-pressed', String(current === asset));
      const name = document.createElement('strong'), kind = document.createElement('small');
      name.textContent = asset.title; kind.textContent = kinds[asset.kind];
      button.append(name, kind);
      button.onclick = () => {
        if (current !== asset) select(asset);
        if (narrow.matches) {
          browser.open = false;
          q('[data-title]').focus();
        }
      };
      return button;
    });
    q('[data-list]').replaceChildren(...buttons);
    if (filtered.includes(current)) return;
    // An explicit click on a model is the only route which downloads its GLB.
    const first = filtered.find(asset => asset.kind === 'image' || asset.kind === 'reference');
    if (first) { select(first); return; }
    current = null;
    releaseViewer();
    selectionControls(null);
    feedback();
    q('[data-title]').textContent = filtered.length ? '3D 자료를 선택하세요' : '검색 결과 없음';
    state('idle', filtered.length ? '목록에서 자료를 선택하면 3D 모형을 불러옵니다.' : '검색어나 천체·종류 필터를 바꾸거나 초기화하세요.');
  }
  search.oninput = fill;
  body.onchange = filter.onchange = fill;
  q('[data-clear]').onclick = () => {
    search.value = ''; body.value = filter.value = 'all'; fill(); search.focus();
  };
  q('[data-close]').onclick = () => dialog.close();
  q('[data-retry]').onclick = () => {
    if (!current) return;
    if (['mission','local-terrain'].includes(current.kind)) releaseViewer();
    select(current);
  };
  q('[data-left]').onclick = () => viewer?.rotate(-Math.PI / 8);
  q('[data-right]').onclick = () => viewer?.rotate(Math.PI / 8);
  function zoom(factor) {
    if (current?.kind !== 'image') { viewer?.zoom(1 / factor); return; }
    imageZoom = Math.max(1, Math.min(4, imageZoom * factor));
    image.style.transform = 'scale(' + imageZoom + ')';
  }
  q('[data-zoom-in]').onclick = () => zoom(1.25);
  q('[data-zoom-out]').onclick = () => zoom(0.8);
  q('[data-reset]').onclick = () => current?.kind === 'image' ? zoom(1 / imageZoom) : viewer?.reset();
  q('[data-light]').oninput = e => viewer?.light(Number(e.target.value));
  q('[data-quality]').onchange = () => { if(current?.mobileModel) select(current); };
  function resetMotion(){
    viewer?.resetMotion();motionPlaying=false;q('[data-motion-play]').textContent='재생';
  }
  q('[data-motion]').onchange=resetMotion;
  q('[data-motion-reset]').onclick=resetMotion;
  q('[data-motion-play]').onclick=()=>{
    if(motionPlaying){viewer?.pauseMotion();motionPlaying=false;}
    else{motionPlaying=viewer?.playMotion(q('[data-motion]').value)===true;}
    q('[data-motion-play]').textContent=motionPlaying?'일시정지':'재생';
  };
  memo.oninput = () => feedback();
  q('[data-dismiss]').onclick = () => { feedback(); q('[data-save]').focus(); };
  q('[data-save]').onclick = event => {
    if (!current) return;
    const button = event.currentTarget;
    button.setAttribute('aria-busy', 'true');
    try {
      const {id, bodyId, title, source, scienceClass} = current;
      const items = readRecords();
      items.push({id, bodyId, title, source, scienceClass, memo:memo.value.trim(), recordedAt:new Date().toISOString()});
      localStorage.setItem(recordKey, JSON.stringify(items.slice(-100)));
      records();
      feedback('이 브라우저에 전시 관측 기록을 저장했어요.', true);
    } catch {
      feedback('저장하지 못했어요. 메모를 복사하거나 브라우저 저장 공간을 확인한 뒤 다시 시도하세요.');
    } finally {
      button.removeAttribute('aria-busy');
    }
  };
  const isolate = e => { if (dialog.open && dialog.contains(e.target)) e.stopPropagation(); };
  dialog.addEventListener('keydown', isolate);
  dialog.addEventListener('keyup', isolate);
  dialog.addEventListener('close', () => {
    closed = true;
    narrow.removeEventListener('change', adaptBrowser);
    releaseViewer();
    dialog.remove();
    onClose?.();
    if (trigger?.getClientRects().length) trigger.focus({preventScroll:true});
    else trigger?.closest('details')?.querySelector('summary')?.focus({preventScroll:true});
  }, {once:true});
  dialog.showModal();
  records();
  fill();
  const initialAsset = initialAssetId && entries.find(asset => asset.id === initialAssetId);
  if (initialAsset) select(initialAsset);
  q('[data-close]').focus();
  return dialog;
}
