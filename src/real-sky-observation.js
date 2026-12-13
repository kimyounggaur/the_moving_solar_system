import { stateAt, nearestSet, validateSky } from './real-orbits/ephemeris.js';
import { MIN_JD, MAX_JD, dateJD, isoDate, recentOpacity, isVisible } from './real-orbits/calendar.js';
import { accuracy } from './real-orbits/accuracy.js';
import { makeDialog, makeChoice, title, kind, planetName, helpMarkup, diagnostics, icon } from './real-sky-ui.js';
import { stories } from './real-sky-stories.js';
import { createRealSkyLessons } from './real-sky-lessons.js';
import './real-sky-observation.css';

// Reuse a successful download. A cancelled or failed first request must not
// poison a second entry. Only the packaged JSON is ever fetched by the app.
let catalog;
async function readCatalog(signal) {
  if (catalog) return catalog;
  const response = await fetch(import.meta.env.BASE_URL + 'real-orbits/sky.json', { signal });
  if (!response.ok) throw new Error('sky.json ' + response.status);
  return catalog = validateSky(await response.json());
}

const put = (el, value) => { if (el.textContent !== value) el.textContent = value; };
const makeRows = bodies => bodies.map(body => ({ ...body, id: body.id || body.n, state: {} }));
const year = 365.25;
import { createSceneClock, jdTdb, kstParts, moveCalendar, parseKst } from './real-orbits/scene-clock.js';
import { toScene } from './real-orbits/distance-ruler.js';
import { experiments } from './solar-time-panels.js';
import { createLightPanel } from './real-orbits/light-panel.js';
import { createEventUI } from './real-orbits/event-ui.js';
import { getEvents } from './real-orbits/events.js';

// Both catalogue UTC bounds and the date control's final Korean year apply.
const classroomEnd = parseKst('2071-01-01');

export function createRealSkyObservation(options) {
  const { onExit, onError, renderer, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches } = options;
  const root = makeDialog();
  const ui = id => root.querySelector('#rs-' + id);
  const map = root.querySelector('.rs-map');
  const clock = root.querySelector('.rs-clock');
  const header = root.querySelector('.rs-head');
  const card = ui('card'), sheet = ui('sheet');
  const range = ui('range'), speed = ui('speed'), dateInput = ui('date');
  const events = new AbortController();
  const { signal } = events;
  const frame = {
    jd: null, utcMs: null, planets: [], featured: [], recent: [], opacity: 0, selected: null,
    labels: 'head', top: !!options.flat, follow: null, dt: 0,
  };
  let flat = !!options.flat, view, data, lessons, observer, featureRows, recentRows, objects;
  const timeline = createSceneClock({maxExclusiveMs:classroomEnd});
  let currentStory, calcMs = 0, frameId, previous;
  let closed = false, switching = false, lastInsets = '', current, currentDetail;
  const panels = new Map();
  let activeExperiment, panelGeneration = 0, eventUI;
  const timeInput = ui('time');

  function syncDate(snap = timeline.snapshot()) {
    const {utcMs,mode} = current = snap;
    const jd = frame.jd = jdTdb(utcMs);
    frame.utcMs = utcMs;
    const playing = mode === 'travel';
    const play = ui('play');
    if (play.dataset.mode !== mode) {
      play.dataset.mode = mode;
      play.innerHTML = mode !== 'paused' ? icon('pause') + '정지' : icon('play') + '재생';
      play.setAttribute('aria-pressed', String(mode !== 'paused'));
    }
    put(ui('status'), snap.atEnd ? '자료의 끝이에요' : mode === 'live' ? '지금' :
      playing ? '시간 여행 · ' + (activeExperiment === 'light' ? snap.rate + '배' : speed.selectedOptions[0].text) : '멈춤');
    const start = performance.now();
    frame.opacity = recentOpacity(jd, data.epochJD);
    frame.featured = featureRows.filter(body => isVisible(body, jd));
    frame.recent = frame.opacity > 0 ? recentRows : [];
    for (const group of [frame.planets, frame.featured, frame.recent]) {
      for (const body of group) stateAt(body, jd, body.state);
    }
    calcMs = performance.now() - start;
    const days = Math.round(Math.abs(jd - data.epochJD));
    const count = frame.opacity === 1 ? '최근 혜성 ' + frame.recent.length + '개 · 대표 혜성 ' + frame.featured.length + '개'
      : frame.opacity > 0 ? '기준일에서 ' + days + '일 · 최근 혜성이 흐려집니다'
      : '기준일에서 ' + (days / year).toFixed(1) + '년 · 최근 혜성은 숨김';
    put(ui('counts'), count);
    const {date,time} = kstParts(utcMs);
    const calendarJD = dateJD(date);
    if (document.activeElement !== timeInput && timeInput.value !== time) timeInput.value = time;
    const day = ui('day');
    day.dateTime = date;
    put(day, date.replaceAll('-', '.'));
    if (document.activeElement !== dateInput && dateInput.value !== date) dateInput.value = date;
    range.value = String(calendarJD - MIN_JD);
    range.setAttribute('aria-valuetext', date);
    range.style.setProperty('--progress', 100 * (calendarJD - MIN_JD) / (MAX_JD - MIN_JD) + '%');
    for (const button of clock.querySelectorAll('[data-step]')) {
      button.disabled = button.dataset.step[0] === '-' ? calendarJD <= MIN_JD : calendarJD >= MAX_JD;
    }
    syncCard();
  }

  function syncCard() {
    const body = objects.get(frame.selected);
    card.hidden = !body;
    if (!body) return;
    const { jd } = frame;
    const missing = !isVisible(body, jd);
    const hidden = body.el && frame.opacity <= 0;
    const unavailable = missing || hidden;
    if (unavailable) frame.follow = null;
    put(ui('comet'), title(body));
    put(ui('kind'), body.planet ? '행성' : kind(body));
    const { r, speed, inbound } = body.state;
    const quality = ui('quality');
    if (unavailable) {
      put(ui('journey'), missing ? body.gone.label : '이 날짜에는 최근 혜성을 숨겨요.');
      put(quality, missing ? '핵이 부서진 뒤의 위치는 표시하지 않아요.' : '자료 기준일 앞뒤 1년까지 볼 수 있어요.');
      quality.dataset.level = 'yellow';
    } else {
      const result = accuracy(body, jd);
      put(ui('journey'), '태양에서 ' + r.toFixed(r < 1 ? 2 : 1) + ' AU · ' +
        (inbound ? '들어오는 중' : '멀어지는 중') + ' · 초속 ' + speed.toFixed(1) + ' km');
      put(quality, result.text);
      quality.dataset.level = result.level;
    }
    const set = nearestSet(body, jd);
    // Use the elements nearest the passage for its date and distance. An
    // osculating orbit decades away can shift Halley's 2061 return by days.
    const passage = nearestSet(body, set[6]);
    put(ui('perihelion'), '근일점 추정 ' + isoDate(passage[6]) + ' · ' + Number(passage[1].toPrecision(4)) + ' AU');
    const from = body.el ? (body.src === 'horizons' ? 'JPL Horizons' : 'JPL 소천체 목록')
      : body.sets.length > 1 ? 'JPL Horizons · 날짜별 궤도' : 'JPL Horizons';
    const name = body.name && body.name !== title(body) ? body.name + ' · ' : '';
    put(ui('elements'), name + from + ' · 선택일에 가장 가까운 궤도 기준일 ' + isoDate(set[0]));
    put(ui('story'), body.planet ? '행성계 무게중심으로 계산한 궤도입니다.' : (missing && body.gone.note) || body.story || (body.lo ? '마지막 관측 ' + body.lo : ''));
    ui('follow').disabled = ui('orbit').disabled = !!unavailable;
    ui('follow').setAttribute('aria-pressed', String(frame.follow === body.id));
    put(ui('follow'), frame.follow ? '따라가기 해제' : '따라가기');
  }

  function details(open) {
    ui('more').hidden = !open;
    ui('details').setAttribute('aria-expanded', String(open));
    put(ui('details'), open ? '접기' : '자세히');
  }

  function select(id, center = true) {
    if (id != null && !objects.has(id)) return false;
    if (id && currentDetail) closeDetail();
    if (sheet.open) sheet.close();
    if (id !== frame.selected) {
      frame.follow = null;
      details(innerWidth >= 700);
      card.scrollTop = 0;
    }
    frame.selected = id ?? null;
    syncCard();
    fit();
    draw(0);
    if (id && center && !ui('follow').disabled && !view.project(id)?.visible) view.center(id, 'follow');
    return true;
  }

  function setPlaying(value) {
    if (value) eventUI?.clear();
    if (value) timeline.play(Number(speed.value) * 86400);
    else timeline.pause();
    syncDate();
  }

  function resetStory() {
    currentStory = null;
    speed.querySelector('[data-custom]')?.remove();
    speed.value = speed.dataset.normal;
    put(ui('scenes').querySelector('span'), '장면 고르기');
  }

  // Legacy date-only callers represent calendar labels. Do not infer that a
  // floating point JD in the old exercise path is a precise UTC instant.
  function setDate(value) {
    const date = typeof value === 'number' ? isoDate(value) : value;
    seek(parseKst(date, kstParts(frame.utcMs).fullTime));
  }

  function seek(utcMs) {
    eventUI?.clear();
    if (activeExperiment === 'light') closeDetail();
    if (sheet.open) sheet.close();
    resetStory();
    timeline.seek(utcMs);
    syncDate();
    draw(0);
  }

  function goLive() {
    eventUI?.clear();
    closeDetail();
    resetStory();
    speed.value = speed.dataset.normal = String(1/86400);
    timeline.goLive();
    syncDate();
    draw(0);
  }

  let lightElement, beforeLightTop;
  function closeDetail() {
    panelGeneration++;
    const old = currentDetail;
    activeExperiment = currentDetail = null;
    old?.close();
    if (lightElement) {
      observer?.unobserve(lightElement);
      lightElement = null;
      if (!closed) {
        viewpoint(beforeLightTop);
        fit();
      }
    }
    if (old && !closed) ui('experiments').focus({preventScroll:true});
  }

  let renderingPanel = false;
  const panelAPI = {
    root, frame, signal, reduced, card, getEvents, lastUtcMs:classroomEnd - 1,
    get data(){return data;}, get flat(){return flat;},
    get scene(){return flat ? null : options.scene;},
    get camera(){return flat ? null : options.camera;},
    get selectedId(){return frame.selected;},
    topView() {viewpoint(true);},
    position:vector => view?.position(toScene(vector)),
    closeDetail, pause:timeline.pause, seek:timeline.seek,
    play:timeline.play, goLive:timeline.goLive,
    snapshot:() => renderingPanel ? current : timeline.snapshot(),
  };

  async function openAt({view:target, utcMs, event} = {}) {
    if (closed || !view) return;
    if (event && !target) return eventUI.choose(event);
    closeDetail();
    if (sheet.open) sheet.close();
    const ticket = panelGeneration;
    if (Number.isFinite(utcMs)) seek(utcMs);
    if (currentStory) resetStory();
    if (target === 'jupiter-moons') target = 'jupiter';
    const item = experiments.find(entry => entry.id === target);
    if (!item) return;
    try {
      let panel = panels.get(item.key);
      if (!panel) {
        const create = await item.load();
        if (ticket !== panelGeneration || closed) return;
        panel = create(panelAPI);
        panels.set(item.key, panel);
      }
      select(null);
      if (target === 'light') {
        beforeLightTop = frame.top;
        viewpoint(true);
        view.center(null, 'home');
      }
      activeExperiment = item.key;
      currentDetail = panel;
      ui('notice').hidden = true;
      await panel.open(target,event);
      if (target === 'light' && currentDetail === panel) {
        lightElement = root.querySelector('.st-light-panel');
        observer.observe(lightElement);
        fit();
      }
    } catch {
      if (ticket !== panelGeneration || closed) return;
      closeDetail();
      put(ui('notice'),'도구를 열지 못했어요. 관측 도구에서 다시 시도해 주세요.');
      ui('notice').hidden = false;
    }
  }

  function viewpoint(top) {
    frame.top = flat || top;
    put(ui('top').querySelector('span'), frame.top ? '위에서' : '비스듬히');
    ui('top').setAttribute('aria-pressed', String(frame.top));
    ui('top').hidden = flat;
    put(ui('mode'), flat ? '실제 날짜 모드 · 평면' : '실제 날짜 모드');
    root.dataset.flat = String(flat);
  }

  function scene(id) {
    if (sheet.open) sheet.close();
    if (id === 'today') {
      frame.follow = null;
      viewpoint(false);
      select(null);
      goLive();
      view.center(null, 'home');
      return true;
    }
    const story = stories.find(item => item.id === id);
    if (!story || !objects.has(story.comet)) return false;
    closeDetail();
    seek(parseKst(story.start, '09:00'));
    currentStory = story;
    put(ui('scenes').querySelector('span'), story.label);
    if (!Array.from(speed.options).some(option => +option.value === story.speed)) {
      const custom = new Option(story.pace, story.speed);
      custom.dataset.custom = '';
      speed.add(custom);
    }
    speed.value = String(story.speed);
    viewpoint(story.camera === 'wide');
    frame.follow = null;
    select(story.comet, false);
    if (story.camera === 'close') frame.follow = story.comet;
    syncCard();
    fit();
    draw(0);
    view.center(story.comet, story.camera);
    setPlaying(!reduced);
    return true;
  }

  function fit() {
    if (!view || closed) return;
    const bounds = clock.getBoundingClientRect();
    const top = header.getBoundingClientRect().bottom + 6;
    root.style.setProperty('--rs-footer', innerHeight - bounds.top + 10 + 'px');
    root.style.setProperty('--rs-header', top + 'px');
    const overlay = lightElement ?? (card.hidden ? null : card);
    const rect = overlay?.getBoundingClientRect();
    // A side panel leaves the entire area to its left available for the map.
    const side = lightElement ? rect.left >= innerWidth / 2
      : !!rect && matchMedia('(max-height: 520px) and (orientation: landscape)').matches;
    const bottom = innerHeight - (rect && !side ? rect.top : bounds.top) + 6;
    const right = side ? innerWidth - rect.left + 6 : 6;
    const key = [top, bottom, right, innerWidth, innerHeight].join(',');
    if (key === lastInsets) return;
    lastInsets = key;
    view.fit({ top, bottom, left: 6, right });
  }

  function check() { return diagnostics(data, view.stats(), calcMs); }

  function openSheet(name) {
    if (name !== 'experiments' && name !== 'help') setPlaying(false);
    const container = ui('body');
    const heading = { events:'천문 사건 · 한국 시각', list: '행성 및 대표 혜성', experiments:'관측 도구', scenes: '장면 고르기', help: '오늘의 태양계' };
    put(ui('heading'), heading[name]);
    container.replaceChildren();
    container.dataset.content = name;
    if (name === 'list') {
      for (const body of frame.planets) {
        const choice = makeChoice(title(body), null, '행성 · 태양에서 ' + body.state.r.toFixed(2) + ' AU');
        choice.dataset.planet = body.id;
        choice.setAttribute('aria-pressed', String(frame.selected === body.id));
        choice.onclick = () => select(body.id);
        container.append(choice);
      }
      for (const body of featureRows) {
        const choice = makeChoice(title(body), body.name !== title(body) ? body.name : null, body.gone?.label || kind(body));
        choice.dataset.comet = body.id;
        choice.setAttribute('aria-pressed', String(frame.selected === body.id));
        choice.onclick = () => select(body.id);
        container.append(choice);
      }
    } else if (name === 'events') {
      void eventUI.show(container);
    } else if (name === 'experiments') {
      for (const item of experiments) {
        const choice = makeChoice(item.label, item.description);
        choice.dataset.experiment = item.id;
        choice.onclick = () => openAt({view:item.id});
        container.append(choice);
      }
    } else if (name === 'scenes') {
      for (const item of stories) {
        const dates = item.start ? item.start + ' → ' + item.end + '  ·  ' + item.pace : kstParts(Date.now()).date;
        const choice = makeChoice(item.label, item.description, dates);
        choice.dataset.scene = item.id;
        choice.setAttribute('aria-pressed', String(currentStory?.id === item.id));
        choice.disabled = !!item.comet && !objects.has(item.comet);
        choice.onclick = () => scene(item.id);
        container.append(choice);
      }
    } else {
      container.innerHTML = helpMarkup(data, frame.jd, frame.utcMs);
      ui('check').onclick = () => {
        const output = ui('checks');
        output.hidden = !output.hidden;
        ui('check').setAttribute('aria-expanded', String(!output.hidden));
        if (!output.hidden) {
          output.replaceChildren(...check().map(text => {
            const li = document.createElement('li');
            li.textContent = text;
            return li;
          }));
          output.scrollIntoView({ block: 'nearest' });
        }
      };
    }
    sheet.showModal();
    container.scrollTop = 0;
  }

  function key(event) {
    if (root.querySelector('dialog[open]') || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) {
        if (currentDetail) closeDetail();
        else if (frame.selected) select(null);
        else onExit();
      }
    } else if (['ArrowLeft', 'ArrowRight'].includes(event.key) && !event.target.closest('input,select,textarea')) {
      event.preventDefault();
      event.stopPropagation();
      seek(moveCalendar(frame.utcMs, 'day', (event.key === 'ArrowLeft' ? -1 : 1) * (event.shiftKey ? 30 : 1)));
    }
  }

  function chooseEvent(event, local) {
    closeDetail();
    const utcMs = (local && event.seoul?.peakUtcSec || event.peakUtcSec) * 1000;
    select(null);
    seek(utcMs);
    viewpoint(true);
    const id = event.bodyId || 'earth';
    select(id, false);
    view.center(id, event.kind === 'perihelion' ? 'close' : 'full');
    if (['solar','lunar','supermoon'].includes(event.kind)) {
      void openAt({view:'earth-moon', event});
    }
  }

  function bind() {
    eventUI = createEventUI({ui, signal, current:()=>frame.utcMs, onChoose:chooseEvent, openSheet});
    ui('exit').onclick = onExit;
    ui('dismiss').onclick = () => sheet.close();
    root.oncancel = event => {
      if (event.target !== root) return;
      event.preventDefault();
      if (currentDetail) closeDetail();
      else if (frame.selected) select(null);
      else onExit();
    };
    ui('top').onclick = () => { viewpoint(!frame.top); draw(0); };
    ui('names').onclick = () => {
      frame.labels = { head: 'all', all: 'none', none: 'head' }[frame.labels];
      put(ui('names').querySelector('span'), '이름 · ' + { head: '대표', all: '모두', none: '끔' }[frame.labels]);
      draw(0);
    };
    ui('experiments').hidden = !experiments.length;
    ui('info').onclick = () => {
      const guide = new CustomEvent('solar-time:guide', {cancelable:true, detail:{topic:'real-sky'}});
      if (document.dispatchEvent(guide)) openSheet('help');
    };
    for (const name of ['list', 'scenes', 'experiments', 'help']) ui(name).onclick = () => openSheet(name);
    ui('scenes').hidden = !stories.length;
    ui('lessons').hidden = !lessons;
    ui('lessons').onclick = () => { setPlaying(false); lessons.open(); };
    ui('close').onclick = () => select(null);
    ui('details').onclick = () => { details(ui('more').hidden); fit(); };
    ui('follow').onclick = () => {
      frame.follow = frame.follow ? null : frame.selected;
      syncCard();
      draw(0);
      if (frame.follow) view.center(frame.follow, 'follow');
    };
    ui('orbit').onclick = () => {
      frame.follow = null;
      syncCard();
      draw(0);
      view.center(frame.selected, 'full');
    };
    ui('today').onclick = goLive;
    timeInput.onchange = () => {
      if (!timeInput.value || !timeInput.validity.valid) timeInput.value = kstParts(frame.utcMs).time;
      else {
        const value = parseKst(kstParts(frame.utcMs).date,timeInput.value);
        timeInput.blur();
        seek(value);
      }
    };
    for (const button of root.querySelectorAll('[data-step]')) {
      const step = button.dataset.step;
      button.onclick = () => seek(moveCalendar(frame.utcMs, step.slice(1), step[0] === '-' ? -1 : 1));
    }
    speed.dataset.normal = speed.value;
    speed.onchange = () => {
      if (activeExperiment === 'light') { closeDetail(); syncDate(); }
      if (current.mode !== 'paused') {
        timeline.setRate(Number(speed.value)*86400);
        syncDate();
      }
      if (!speed.selectedOptions[0]?.hasAttribute('data-custom')) speed.dataset.normal = speed.value;
    };
    range.oninput = () => setDate(MIN_JD + Number(range.value));
    dateInput.onchange = () => {
      if (dateInput.value && dateInput.validity.valid) setDate(dateInput.value);
      else dateInput.value = kstParts(frame.utcMs).date;
    };
    ui('play').onclick = () => {
      if (activeExperiment === 'light') { closeDetail(); syncDate(); }
      const playing = current.mode !== 'paused';
      if (!playing && currentStory && frame.utcMs >= parseKst(currentStory.end,'09:00')) {
        timeline.seek(parseKst(currentStory.start,'09:00'));
      } else if (!playing && current.atEnd) return;
      setPlaying(!playing);
    };
    document.addEventListener('visibilitychange', () => {
      previous = null;
      timeline.visibilityChanged(document.hidden);
      if (!document.hidden) { syncDate(); draw(0); }
    }, { signal });
    window.addEventListener('keydown', key, { capture: true, signal });
    window.addEventListener('resize', fit, { signal });
    observer = new ResizeObserver(fit);
    for (const el of [header, card, clock]) observer.observe(el);
  }

  function draw(dt) {
    if (!view || closed || switching || document.hidden) return;
    let snap = timeline.snapshot();
    if (currentStory && snap.utcMs >= parseKst(currentStory.end,'09:00')) {
      timeline.seek(parseKst(currentStory.end,'09:00'));
      snap = timeline.snapshot();
    }
    // The live second is shared by the entire map. Avoid rebuilding comet
    // dust geometry 60 times a second when the date strip shows minutes.
    if (snap.mode !== current.mode || snap.utcMs !== frame.utcMs &&
        (snap.mode !== 'live' || Math.floor(snap.utcMs/1000) !== Math.floor(frame.utcMs/1000))) syncDate(snap);
    frame.dt = dt;
    view.update(frame);
    renderingPanel = true;
    try {
      for (const [key,panel] of panels) if (activeExperiment === key || key === 'light') panel.update();
    } finally {
      renderingPanel = false;
    }

  }

  function flatFrame(now) {
    if (closed || !flat) return;
    const dt = previous == null ? 0 : Math.min(.25, (now - previous) / 1000);
    previous = now;
    try { draw(dt); } catch (error) { onError(error); return; }
    frameId = requestAnimationFrame(flatFrame);
  }

  async function setupView() {
    const module = flat ? await import('./real-sky-flat.js') : await import('./real-sky-visuals.js');
    if (closed) return;
    view = module.createSkyView({ ...options, root, data, reduced, onSelect: id => select(id) });
    root.inert = false;
    root.focus({ preventScroll: true });
    lastInsets = '';
    viewpoint(frame.top);
    switching = false;
    fit();
    draw(0);
    view.center(null, 'home');
    if (frame.follow) view.center(frame.follow, 'follow');
    if (flat) frameId = requestAnimationFrame(flatFrame);
  }

  async function switchToFlat() {
    if (flat || closed) return;
    flat = switching = true;
    root.inert = true;
    try {
      view?.dispose();
      view = null;
      map.replaceChildren();
      await setupView();
    } catch (error) { if (!closed) onError(error); }
  }

  async function enter() {
    if (closed || root.open) return;
    try {
      data = await readCatalog(signal);
      if (closed) return;
      frame.planets = makeRows(data.planets).map(p => ({...p, planet:true, ko:planetName[p.id]}));
      featureRows = makeRows(data.featured);
      recentRows = makeRows(data.recent);
      panels.set('light', createLightPanel(panelAPI));
      objects = new Map([...frame.planets,...featureRows, ...recentRows].map(body => [body.id, body]));
      put(ui('source'), '자료 기준일 ' + data.dataDate + ' · NASA JPL');
      ui('stale').hidden = dateJD(kstParts(Date.now()).date) - data.epochJD <= 180;
      range.parentElement.style.setProperty('--epoch', 100 * (data.epochJD - MIN_JD) / (MAX_JD - MIN_JD) + '%');
      syncDate();
      document.body.classList.add('real-sky-view');
      document.body.append(root);
      root.inert = true;
      root.showModal();
      lessons = createRealSkyLessons({ host: root, data, getDate: () => dateJD(kstParts(frame.utcMs).date),
        getSelected: () => frame.selected, scene, select, setDate });
      bind();
      try {
        await setupView();
      } catch (error) {
        if (flat) throw error;
        await switchToFlat();
      }
      if (!closed && !flat) {
        renderer.domElement.addEventListener('webglcontextlost', switchToFlat, { signal });
        if (renderer.getContext().isContextLost()) await switchToFlat();
      }
    } catch (error) {
      if (closed) return;
      dispose();
      throw error;
    }
  }

  function dispose() {
    if (closed) return;
    closed = true;
    closeDetail();
    for (const panel of panels.values()) panel.dispose();
    panels.clear();
    events.abort();
    observer?.disconnect();
    cancelAnimationFrame(frameId);
    lessons?.dispose();
    if (sheet.open) sheet.close();
    root.close();
    root.remove();
    document.body.classList.remove('real-sky-view');
    view?.dispose();
    view = lessons = objects = data = featureRows = recentRows = null;
    frame.planets = frame.featured = frame.recent = [];
  }

  function state() {
    return {
      flat, jd: frame.jd, date: kstParts(frame.utcMs).date, ...current, dataDate: data?.dataDate, playing: current.mode === 'travel', speed: Number(speed.value),
      featured: frame.featured.length, recent: frame.recent.length, opacity: frame.opacity, top: frame.top,
      names: frame.labels, scene: currentStory?.id ?? null, selected: frame.selected, follow: frame.follow,
      stats: view?.stats(), visible: [...frame.featured, ...frame.recent].map(body => body.id),
    };
  }
  return {
    enter, openAt, select, exit: dispose, dispose, fit, switchToFlat,
    update(dt) { if (!flat) { try { draw(dt); } catch (error) { onError(error); } } },
    debug: { setDate, seek, goLive, openAt, select, scene, check, state, project: id => view?.project(id),
      orbitBounds: id => view?.orbitBounds(id) },
  };
}
