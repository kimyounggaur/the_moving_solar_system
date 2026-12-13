import { isoDate, MIN_JD, MAX_JD } from './real-orbits/calendar.js';
import { stateAt } from './real-orbits/ephemeris.js';
import { scaledDistance } from './real-orbits/distance-ruler.js';

const icons = {
  orbit: '<ellipse cx="12" cy="12" rx="11" ry="5" transform="rotate(-32 12 12)"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="6" r="2"/>',
  top: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4"/>',
  names: '<path d="M3 18l5-13 5 13M5 14h6m10 4v-7m0 3a3 3 0 1 0 0 1"/>',
  list: '<path d="M8 5h13M8 12h13M8 19h13M3 5h.4M3 12h.4M3 19h.4"/>',
  lessons: '<path d="M9 5H5v16h14V5h-4M8 11l2 2 5-5M9 17h6"/><rect x="9" y="2" width="6" height="4" rx="1"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4.5 2.6Q12 12.5 12 14m0 3h.1"/>',
  exit: '<path d="M6 6l12 12M6 18L18 6"/>',
  scenes: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M5 9h14M7 5l-2 4M13 5l-2 4M19 5l-2 4"/>',
  play: '<path d="M7 4v16l13-8Z" fill="currentColor"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
};

export const icon = key => '<svg aria-hidden="true" viewBox="0 0 24 24">' + icons[key] + '</svg>';
export const title = body => body.ko || body.name || body.n;
const types = {
  HTC: '핼리형', JFC: '목성족', JFc: '목성족', ETc: '엥케형', CTc: '키론형',
  COM: '장주기', HYP: '열린 궤도', PAR: '포물선 궤도', INT: '성간',
};
export const kind = body => ['2I', '3I'].includes(body.id) ? '성간' : types[body.kind || body.c] || body.kind || '혜성';

function steps(sign) {
  const pairs = [['year', '해', '1년'], ['month', '달', '한 달'], ['day', '일', '하루']];
  return (sign === '-' ? pairs : pairs.reverse()).map(([unit, label, duration]) => {
    const text = sign === '-' ? '‹ ' + label : label + ' ›';
    return '<button data-step="' + sign + unit + '" aria-label="' + duration +
      (sign === '-' ? ' 전' : ' 후') + '">' + text + '</button>';
  }).join('');
}

export function makeDialog() {
  const root = document.createElement('dialog');
  root.id = 'real-sky';
  root.autofocus = true;
  root.setAttribute('aria-labelledby', 'rs-title');
  root.innerHTML = `
    <div class="rs-map" aria-label="태양 중심 궤도 지도"></div>
    <header class="rs-head">
      <section class="rs-observatory">
        <h1 id="rs-title">${icon('orbit')}오늘의 태양계 <small id="rs-mode">실제 날짜 모드</small></h1>
        <label class="rs-calendar">
          <time id="rs-day"></time>
          <input id="rs-date" type="date" min="${isoDate(MIN_JD)}" max="${isoDate(MAX_JD)}" aria-label="관측 날짜 선택">
        </label>
        <div id="rs-counts"></div>
        <div id="rs-stale" hidden>자료가 오래됐어요. 새 혜성이 빠져 있을 수 있어요.</div>
        <div class="rs-legend"><span>들어오는 중</span><span>멀어지는 중</span></div>
        <div id="rs-source"></div>
      </section>
      <div class="rs-tools">
        <button id="rs-top" title="비스듬히 또는 위에서 보기">${icon('top')}<span>비스듬히</span></button>
        <button id="rs-names" title="혜성 이름 표시 바꾸기">${icon('names')}<span>이름 · 대표</span></button>
        <button id="rs-list" aria-label="대표 혜성 목록" aria-haspopup="dialog">${icon('list')}<span>대표 혜성</span></button>
        <button id="rs-lessons" aria-haspopup="dialog">${icon('lessons')}<span>관측 미션</span></button>
        <button id="rs-help" aria-label="설명" aria-haspopup="dialog">${icon('help')}</button>
        <button id="rs-exit">${icon('exit')}관측 종료</button>
      </div>
    </header>
    <section id="rs-card" aria-label="선택한 혜성" hidden>
      <div class="rs-name"><h2 id="rs-comet"></h2><span id="rs-kind"></span></div>
      <div id="rs-readout" aria-live="polite" aria-atomic="true">
        <p id="rs-journey"></p>
        <span id="rs-quality"></span>
      </div>
      <div id="rs-more" hidden>
        <p id="rs-perihelion"></p><p id="rs-story"></p><p id="rs-elements"></p>
        <div class="rs-badges"><span>공개 관측 자료</span><span>물리식 계산</span><span>교육용 모형</span></div>
      </div>
      <div class="rs-card-actions">
        <button id="rs-details" aria-expanded="false" aria-controls="rs-more">자세히</button>
        <button id="rs-follow" aria-pressed="false">따라가기</button>
        <button id="rs-orbit">궤도 전체</button>
        <button id="rs-close" aria-label="안내 상자 닫기">${icon('exit')}</button>
      </div>
    </section>
    <section class="rs-clock" aria-label="날짜 조작">
      <div class="rs-ruler">
        <span>1980</span><div><input type="range" id="rs-range" min="0" max="${MAX_JD - MIN_JD}" step="1" aria-label="관측 날짜"></div><span>2070</span>
      </div>
      <div class="rs-actions">
        <div class="rs-steps">${steps('-')}<button id="rs-today">오늘</button>${steps('+')}</div>
        <div class="rs-playback">
          <button id="rs-play">${icon('play')}재생</button>
          <select id="rs-speed" aria-label="재생 빠르기">
            <option value="1">1일/초</option><option value="7" selected>1주/초</option>
            <option value="30">1달/초</option><option value="365">1년/초</option>
          </select>
          <button id="rs-scenes" aria-haspopup="dialog">${icon('scenes')}<span>장면 고르기</span></button>
        </div>
      </div>
    </section>
    <dialog id="rs-sheet" aria-labelledby="rs-heading">
      <header><h2 id="rs-heading"></h2><button id="rs-dismiss" aria-label="닫기">${icon('exit')}</button></header>
      <div id="rs-body"></div>
    </dialog>`;
  return root;
}

export function makeChoice(name, description, kind) {
  const button = document.createElement('button');
  for (const [tag, value] of [['strong', name], ['span', description], ['small', kind]]) {
    if (!value) continue;
    const el = document.createElement(tag);
    el.textContent = value;
    button.append(el);
  }
  return button;
}

export function helpMarkup(data, jd) {
  return `<p class="rs-callout">실제 날짜 모드 · 방향은 실제, 거리는 게임의 눈금</p>
    <p>점이나 이름을 누르면 태양까지의 거리와 속도가 나와요. 지도를 끌거나 두 손가락과 마우스 휠로 확대해 보세요.</p>
    <p>←와 →는 하루씩, Shift를 함께 누르면 30일씩 움직여요. 노란 눈금은 자료 기준일이에요.</p>
    <p>최근 두 해 동안 관측된 혜성은 자료 기준일에서 300일을 지나면 흐려지고 1년 뒤에는 숨겨요.</p>
    <h3>숫자와 그림은 어떻게 다른가요?</h3>
    <dl>
      <dt>공개 관측 자료</dt>
      <dd><a href="https://ssd.jpl.nasa.gov/tools/sbdb_query.html" target="_blank" rel="noopener noreferrer">JPL 소천체 목록 ↗</a>에서 이름과 궤도 값을 읽어요.
      <a href="https://ssd.jpl.nasa.gov/horizons/" target="_blank" rel="noopener noreferrer">JPL Horizons ↗</a> 자료로 천체의 위치를 계산해요.</dd>
      <dt>물리식 계산</dt><dd>거리, 빠르기, 꼬리 방향을 계산해요. 1 AU는 지구와 태양 사이의 평균 거리예요.</dd>
      <dt>교육용 모형</dt><dd>천체의 크기와 밝기, 꼬리 길이, 화면의 거리 눈금은 보기 쉽게 바꿨어요.</dd>
    </dl>
    <p>밤하늘에서 보이는지 알려 주는 예보가 아니에요.
      <a href="https://eyes.nasa.gov/apps/solar-system/#/home?rate=0&amp;time=${isoDate(jd)}T00:00:00.000+00:00" target="_blank" rel="noopener noreferrer">NASA Eyes에서 비교 ↗</a></p>
    <button id="rs-check" aria-expanded="false" aria-controls="rs-checks">계산을 NASA 값과 견주어 보기</button>
    <ol id="rs-checks" hidden></ol>`;
}

function maxDifference(rows, match, jd) {
  let max = 0, count = 0;
  for (const body of rows) {
    for (const [day,x,y,z] of body.reference || []) {
      if (!match(Math.abs(day - jd))) continue;
      const calc = stateAt(body, day);
      max = Math.max(max, Math.hypot(x - calc.x, y - calc.y, z - calc.z));
      count++;
    }
  }
  return count ? count + '개 위치 · 최대 차이 ' + (max < .0001 ? max.toExponential(2) : max.toPrecision(3)) + ' AU' : '비교 자료 없음';
}

export function diagnostics(data, stats, cost) {
  const ruler = [.00465, .39, .72, 1, 1.52, 5.2, 9.58, 19.2, 30.1, 39];
  const expected = [1.5, 3, 4, 5.25, 6.75, 9.75, 13, 16.25, 19, 24];
  const error = Math.max(...ruler.map((r,i) => Math.abs(scaledDistance(r) - expected[i])));
  return [
    '대표 혜성 · 기준일  ' + maxDifference(data.featured, d => d < .5, data.epochJD),
    '대표 혜성 · 앞뒤 1년  ' + maxDifference(data.featured, d => Math.abs(d - 365) < .5, data.epochJD),
    '행성 · 기준일  ' + maxDifference(data.planets, d => d < .5, data.epochJD),
    '거리 눈금 열 자리 · 최대 차이 ' + error.toPrecision(2) + ' U',
    '자료 기준일 ' + data.dataDate + ' · 대표 ' + data.featured.length + '개 · 최근 ' + data.recent.length +
      '개 · 제외 ' + (data.excluded?.length || 0) + '개',
    '한 날짜의 위치 계산 ' + cost.toFixed(2) + ' ms',
    stats.mode === '평면' ? '평면 지도 · 2D 캔버스' : '3D 그리기 ' + stats.calls + '회 · 삼각형 ' + stats.triangles + '개',
  ];
}
