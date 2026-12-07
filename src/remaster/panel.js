import catalog from './catalog.json';
import {selectAssets,validateAsset} from './registry.js';
import {createViewer} from './viewer.js';
import './panel.css';
export function openRemaster({bodyId,trigger,onClose}){
  const entries=selectAssets(catalog.filter(validateAsset),bodyId);
  const dialog=document.createElement('dialog');
  dialog.className='remaster-dialog';dialog.setAttribute('aria-labelledby','remaster-title');
  dialog.innerHTML='<header><div><h2 id="remaster-title">실제 우주 관측 자료</h2><p>과학 자료 전시 · 현재 비행과 별개</p></div><button type="button" data-close>닫기 ×</button></header><div class="remaster-grid"><aside><label for="remaster-filter">자료 종류</label><select id="remaster-filter"><option value="all">전체</option><option value="image">실제 이미지</option><option value="local-terrain">천체 지형</option><option value="mission">탐사 임무</option><option value="reference">공식 원본 아카이브</option></select><label for="remaster-search">검색</label><input id="remaster-search" type="search" placeholder="천체·임무·자료명" /><label for="remaster-body">천체</label><select id="remaster-body"><option value="all">모든 천체</option></select><p data-count role="status"></p><div data-list></div><details><summary>공식 자료 아카이브</summary><p><a href="https://trek.nasa.gov/" target="_blank" rel="noopener noreferrer">NASA Treks 지형 지도 ↗</a></p><p><a href="https://eyes.nasa.gov/apps/solar-system/" target="_blank" rel="noopener noreferrer">NASA Eyes 태양계 ↗</a></p><p><a href="https://www.nasa.gov/nasa-brand-center/images-and-media/" target="_blank" rel="noopener noreferrer">NASA 미디어 이용 안내 ↗</a></p></details></aside><section><h3 data-title></h3><p data-badge></p><div class="remaster-viewport"><div data-canvas></div><div data-reference hidden><p>이 항목은 원본 자료 참조입니다. 게임 내 표면 또는 3D 모델로 직접 적용한 자료가 아닙니다.</p><ul data-files></ul></div><img data-preview hidden alt="3D 모형 미리보기"></div><p data-status role="status" aria-live="polite"></p><div class="remaster-controls"><button data-left aria-label="왼쪽 회전">↶</button><button data-right aria-label="오른쪽 회전">↷</button><button data-zoom-in aria-label="확대">＋</button><button data-zoom-out aria-label="축소">−</button><button data-reset>초기화</button><label>전시 조명 <input data-light type="range" min="0" max="360" value="40"></label><button data-retry hidden>다시 불러오기</button></div><p data-description></p><p data-credit></p><a data-source target="_blank" rel="noopener noreferrer">원본 자료 보기 ↗</a><p class="remaster-note">표시 크기·조명은 전시용이며 실제 위치나 물리적 크기를 나타내지 않습니다. NASA의 후원·인증을 의미하지 않습니다.</p><label class="remaster-memo">관측 메모 <textarea data-memo maxlength="300" rows="2" placeholder="무엇을 발견했나요?"></textarea></label><button data-save>관측 메모 저장</button><details><summary>저장한 전시 관측 기록</summary><ol data-records></ol></details><span data-saved role="status"></span></section></div>';
  document.body.append(dialog);
  const q=s=>dialog.querySelector(s);
  let current=null,viewer=null,closed=false,imageZoom=1;
  const key='movingSolarSystem.nasaObservation.v1';
  function entriesStored(){try{const a=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(a)?a:[];}catch{return [];}}
  function records(){q('[data-records]').replaceChildren();for(const entry of entriesStored().slice(-10).reverse()){const li=document.createElement('li');li.textContent=entry.title+(entry.memo?' · '+entry.memo:'');q('[data-records]').append(li);}}
  const status=state=>{
    if(closed || ['image','reference'].includes(current?.kind))return;
    q('[data-status]').textContent=({loading:'3D 자료 불러오는 중…',ready:'3D 자료 준비 완료',error:'3D 자료를 표시하지 못했어요. 원본 자료 또는 미리보기를 확인하세요.'})[state];
    q('[data-retry]').hidden=state!=='error';
    q('[data-preview]').hidden=state!=='error'||!current?.preview;
    q('[data-canvas]').hidden=state==='error';
  };
  function select(asset){
    current=asset;for(const k of ['left','right','light','zoom-in','zoom-out','reset'])q('[data-'+k+']').disabled=asset.kind==='reference'||(asset.kind==='image'&&['left','right','light'].includes(k));
    q('[data-reference]').hidden=asset.kind!=='reference';q('[data-title]').textContent=asset.title;q('[data-badge]').textContent=asset.scienceClass;q('[data-description]').textContent=asset.description;
    q('[data-credit]').textContent='자료 출처: '+asset.credit;q('[data-source]').href=asset.source;
    q('[data-saved]').textContent='';q('[data-memo]').value='';q('[data-preview]').hidden=true;
    for(const btn of q('[data-list]').querySelectorAll('button'))btn.setAttribute('aria-pressed',String(btn.dataset.id===asset.id));
    q('[data-preview]').style.transform=''; imageZoom=1;
    if(asset.kind==='reference'){
      viewer?.destroy();viewer=null;q('[data-canvas]').hidden=true;q('[data-preview]').hidden=true;
      q('[data-files]').replaceChildren();for(const f of asset.files){const li=document.createElement('li');if(f.url && /^https:\/\/(trek\.nasa\.gov|eyes\.nasa\.gov|science\.nasa\.gov|www\.nasa\.gov|assets\.science\.nasa\.gov)\//.test(f.url)){const link=document.createElement('a');link.textContent=f.name;link.href=f.url;link.target='_blank';link.rel='noopener noreferrer';li.append(link);}else li.textContent=f.name;q('[data-files]').append(li);}
      q('[data-status]').textContent='원본 링크에서 자료를 확인하세요.';q('[data-retry]').hidden=true;return;
    }
    if(asset.kind==='image'){
      viewer?.destroy();viewer=null;q('[data-canvas]').hidden=true;q('[data-preview]').hidden=false;
      q('[data-preview]').alt=asset.title;q('[data-preview]').src=asset.image;
      q('[data-preview]').onerror=()=>{if(current===asset){q('[data-status]').textContent='이미지를 불러오지 못했어요. 원본 링크를 확인하세요.';q('[data-retry]').hidden=false;}};
      q('[data-status]').textContent='실제 이미지 · 확대해서 관측하세요.';q('[data-retry]').hidden=true;
      return;
    }
    q('[data-preview]').onerror=null;q('[data-canvas]').hidden=false;
    q('[data-preview]').alt='3D 모형 미리보기';if(asset.preview)q('[data-preview]').src=asset.preview;else q('[data-preview]').removeAttribute('src');
    for(const btn of q('[data-list]').querySelectorAll('button'))btn.setAttribute('aria-pressed',String(btn.dataset.id===asset.id));
    if(!viewer){try{viewer=createViewer(q('[data-canvas]'),status);}catch{status('error');return;}}
    status('loading');void viewer.load(asset);
  }
  const bodyNames={earth:'지구',moon:'달',mars:'화성',sun:'태양',mercury:'수성',venus:'금성',jupiter:'목성',saturn:'토성',uranus:'천왕성',neptune:'해왕성',pluto:'명왕성',comet:'혜성',vesta:'베스타',asteroid:'소행성',space:'우주·항성',europa:'유로파',ganymede:'가니메데',callisto:'칼리스토',io:'이오',titan:'타이탄',phobos:'포보스'};
  for(const id of [...new Set(entries.map(x=>x.bodyId))]){const o=document.createElement('option');o.value=id;o.textContent=bodyNames[id]??id;q('#remaster-body').append(o);}
  function fill(){const kind=q('#remaster-filter').value,body=q('#remaster-body').value,search=q('#remaster-search').value.trim().toLowerCase();
    const filtered=entries.filter(x=>(kind==='all'||x.kind===kind)&&(body==='all'||x.bodyId===body)&&(!search||[x.title,x.id,x.description,bodyNames[x.bodyId],...(x.files??[]).map(f=>f.name)].join(' ').toLowerCase().includes(search)));
    q('[data-count]').textContent=filtered.length+'개 자료';q('[data-list]').replaceChildren();
    for(const asset of filtered){const b=document.createElement('button');b.type='button';b.dataset.id=asset.id;b.textContent=asset.title;b.onclick=()=>select(asset);q('[data-list]').append(b);}
    if(filtered.length){const keep=filtered.find(x=>x===current);if(keep){q('[data-list]').querySelector('[data-id="'+keep.id+'"]')?.setAttribute('aria-pressed','true');}else select(filtered[0]);}else{current=null;viewer?.destroy();viewer=null;q('[data-canvas]').hidden=true;q('[data-preview]').hidden=true;q('[data-reference]').hidden=true;q('[data-title]').textContent='검색 결과 없음';q('[data-status]').textContent='필터를 변경하세요.';q('[data-source]').removeAttribute('href');q('[data-description]').textContent='';q('[data-badge]').textContent='';q('[data-credit]').textContent='';}
  }
  q('#remaster-filter').onchange=fill;q('#remaster-body').onchange=fill;q('#remaster-search').oninput=fill;q('[data-close]').onclick=()=>dialog.close();q('[data-retry]').onclick=()=>current&&select(current);
  q('[data-left]').onclick=()=>viewer?.rotate(-Math.PI/8);q('[data-right]').onclick=()=>viewer?.rotate(Math.PI/8);function zoomImage(f){imageZoom=Math.max(1,Math.min(4,imageZoom*f));q('[data-preview]').style.transform='scale('+imageZoom+')';}
  q('[data-zoom-in]').onclick=()=>current?.kind==='image'?zoomImage(1.25):viewer?.zoom(.8);q('[data-zoom-out]').onclick=()=>current?.kind==='image'?zoomImage(.8):viewer?.zoom(1.25);q('[data-reset]').onclick=()=>{if(current?.kind==='image'){imageZoom=1;zoomImage(1);}else viewer?.reset();};q('[data-light]').oninput=e=>viewer?.light(Number(e.target.value));
  q('[data-save]').onclick=()=>{if(!current)return;try{const old=entriesStored();localStorage.setItem(key,JSON.stringify([...old,{id:current.id,bodyId:current.bodyId,title:current.title,source:current.source,scienceClass:current.scienceClass,memo:q('[data-memo]').value.trim(), recordedAt:new Date().toISOString()}].slice(-100)));records();q('[data-saved]').textContent=' 이 브라우저에 전시 관측 기록을 저장했어요.';}catch{q('[data-saved]').textContent=' 저장하지 못했어요.';}};
  // Prevent global flight controls while preserving native Tab/Escape and form behavior.
  const isolate=e=>{if(dialog.open&&e.target instanceof Node&&dialog.contains(e.target))e.stopPropagation();};
  dialog.addEventListener('keydown',isolate);dialog.addEventListener('keyup',isolate);
  dialog.addEventListener('close',()=>{closed=true;viewer?.destroy();dialog.remove();onClose?.();trigger?.focus({preventScroll:true});},{once:true});
  dialog.showModal();records();fill();q('[data-close]').focus();return dialog;
}
