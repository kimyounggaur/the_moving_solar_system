import { advanceVenusLander, venusLanding, type VenusLanding } from './surface';
import * as C from './atmosphere';
const STEP_INDEX = { intro: 0, orbit: 1, entry: 2, balloon: 3, descent: 4, surface: 5, end: 5, journal: 6 };
const TITLES = { intro: '샛별호 — 구름에서 땅까지', orbit: '② 궤도 · 구름 아래를 고른다', entry: '③ 진입 · 풍선 캡슐', balloon: '④ 풍선 · 지구와 닮은 층',
  descent: '⑤ 강하 · 47 km에서 땅까지', surface: '⑥ 땅 · 남은 시간 안에', end: '⑥ 땅 · 마지막 신호', journal: '⑦ 관측일지 · 결론' };
const fmt = (x:number, n = 0) => Number(x).toLocaleString('ko-KR', { minimumFractionDigits: n, maximumFractionDigits: n });
const ENTRY_SIM = C.simulateEntry();
const FLOAT_KM = C.floatAltitude(C.VEGA_BALLOON.totalKg);
const DESCENT_RATE = 56;                 // 실제 1초 = 강하 56초 (55.5분 → 약 1분)

const CLIMB_KM_PER_H = 1;                // 높이 조절 풍선이 오르내리는 빠르기 (가정값)
const ENTRY_REAL_S = 10;
export const CONTACT_SECONDS = .72;


type Stage=keyof typeof TITLES;
const allowed:Record<Stage,string[]>={
 intro:[], orbit:['optical','radar','hcol','launch'], entry:['skip-entry'],
 balloon:['up','down','recA','lander','ff'], descent:['ff','rewind','skip-descent'],
 surface:['eye','ff','end-now','drop-again'], end:['journal','drop-again'], journal:['submit']
};
type Balloon=ReturnType<typeof C.balloonRecord>;
type Surface=ReturnType<typeof C.surfaceRecord>;
export function initial(runId:string,reduced=false,mode:C.Probe['renderMode']='2d'){
return {
  stage: 'intro' as Stage, auto: false, fastForward: false, sound: false, reduced,
  runId: runId, clock: 0, stageClock: 0,
  view: 'optical', heightColor: false, sweep: 0, radarSeen: false, siteId: null as string|null,
  entry: { real: 0, sim: 0, z: C.ENTRY.startKm, v: ENTRY_SIM.v0, g: 0, phase: 'interface', chute: 0, inflate: 0, heat: 0 },
  balloon: { z: FLOAT_KM, target: 54, hours: 0, lon: 0, lon0: 0, sub0: 0, track: [] as number[][], record: null as Balloon|null, dawnNoted: false, vegaNoted: false },
  descent: { t: 0, z: C.LANDER.separationKm, events: new Set<number>(), skipped: false },
  landing: null as VenusLanding|null,
  surface: { min: 0, contactRemaining: 0, survival: 127, tasks: [] as string[], running: null as string|null, runStart: 0, results: [] as string[], ended: false, lastSignal: null as number|null },
  records: { A: null as Balloon|null, B: null as Surface|null }, answer: null as number|null, verdict: null as {ok:boolean;text:string}|null, note: '',
  renderMode: mode, effects: [] as Effect[], profile: null as ReturnType<typeof C.descentProfile>|null, surfaceView: 'out',
};

}
type Effect={name:string;args:(string|number|boolean)[]};
export type VenusProbeState=ReturnType<typeof initial>;
export const step=(s:VenusProbeState,dt:number)=>transition(s,'tick',dt);
export const act=(s:VenusProbeState,name:string,value:string|number='')=>transition(s,name,value);
// Copy mutable branches only. The descent profile and captured records are read-only.
function transition(prev:VenusProbeState,action:string,value:string|number) {
 const effects:Effect[]=[];
 const S={...prev,effects,entry:{...prev.entry},balloon:{...prev.balloon,track:prev.balloon.track.slice()},
 descent:{...prev.descent,events:new Set(prev.descent.events)},surface:{...prev.surface,tasks:prev.surface.tasks.slice(),results:prev.surface.results.slice()},records:{...prev.records}};
 const reduced=S.reduced;
 const emit=(name:string)=>(...args:Effect['args'])=>{effects.push({name,args})};
 const toast=emit('toast'),announce=emit('announce'),renderPanel=emit('panel'),saveJournal=emit('save'),startDropDemo=emit('drop');
 const sound={blip:emit('blip'),wind:emit('wind')};
 const view={task:emit('task'),taskProgress:emit('progress'),focusSite:emit('focus')};
 function start(){goto('orbit')}
function goto(stage:Stage) {
  S.stage = stage; S.stageClock = 0;
  if (stage === 'orbit') { S.view = S.view || 'optical'; }
  if (stage === 'entry') Object.assign(S.entry, { real: 0, sim: 0, z: C.ENTRY.startKm, v: ENTRY_SIM.v0, g: 0, phase: 'interface', chute: 0, inflate: 0, heat: 0 });
  if (stage === 'balloon') startBalloon();
  if (stage === 'descent') {
    S.landing = venusLanding(S.siteId ?? 'venera13');
    S.profile = C.descentProfile(C.LANDER.separationKm, S.landing.weather.z);
    S.descent.t = 0; S.descent.z = C.LANDER.separationKm; S.descent.events = new Set(); S.descent.skipped=false;
  }
  if (stage === 'surface') startSurface();
  if (stage === 'journal') { S.answer = null; S.verdict = null; }
  announce(TITLES[stage]);
  if (reduced && stage === 'entry') { finishEntry(); return; }
}
function setRadar(on:boolean) {
  S.view = on ? 'radar' : 'optical';
  if (on && !S.radarSeen) { S.radarSeen = true; S.sweep = reduced ? 1 : 0; toast('레이더 띠가 구름 아래 땅을 훑어요 (마젤란 자료)'); }
  renderPanel();
}
function pickSite(id:string) {
  if (S.stage !== 'orbit') return;
  if (S.view !== 'radar') setRadar(true);
  S.siteId = id;
  view?.focusSite?.(id);
  renderPanel();
  announce(C.siteById(id).name + ' 선택');
}
function launch() { if (!S.siteId) return; goto('entry'); }

// ── 진입: 실제 10초에 진입 계산(200 km → 음속 아래) + 낙하산 + 풍선 펴기를 담는다 ──────
function entryTimeline(real:number) {
  const sub = ENTRY_SIM.subsonic!, peakT = ENTRY_SIM.peakAt!.t;
  const map = [[0, 0], [1.6, peakT * 0.72], [4.6, peakT * 1.18], [6.4, sub.t]];
  if (real <= 6.4) {
    let k = 0; while (k < map.length - 2 && real > map[k + 1][0]) k++;
    const [r0, s0] = map[k], [r1, s1] = map[k + 1];
    return { phase: real < 1.6 ? 'interface' : real < 4.6 ? 'plasma' : 'slow', sim: s0 + (s1 - s0) * (real - r0) / (r1 - r0) };
  }
  if (real <= 7.6) return { phase: 'chute', sim: sub.t, f: (real - 6.4) / 1.2 };
  if (real <= 9.1) return { phase: 'inflate', sim: sub.t, f: (real - 7.6) / 1.5 };
  return { phase: 'float', sim: sub.t, f: Math.min(1, (real - 9.1) / 0.9) };
}
function sampleEntry(sim:number) {
  const s = ENTRY_SIM.samples;
  let lo = 0, hi = s.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m].t <= sim) lo = m; else hi = m; }
  const a = s[lo], b = s[hi], f = b.t > a.t ? Math.min(1, Math.max(0, (sim - a.t) / (b.t - a.t))) : 0;
  return { z: a.z + (b.z - a.z) * f, v: a.v + (b.v - a.v) * f, g: a.decelG + (b.decelG - a.decelG) * f };
}
function stepEntry(dt:number) {
  const E = S.entry;
  E.real += dt;
  const tl = entryTimeline(E.real);
  E.phase = tl.phase;
  if (tl.sim !== undefined && tl.phase !== 'chute' && tl.phase !== 'inflate' && tl.phase !== 'float') {
    const s = sampleEntry(tl.sim); Object.assign(E, { sim: tl.sim, z: s.z, v: s.v, g: s.g });
    E.heat = Math.min(1, E.g / ENTRY_SIM.peakG);
  } else if (tl.phase === 'chute') { E.chute = tl.f!; E.z = ENTRY_SIM.subsonic!.z + (64 - ENTRY_SIM.subsonic!.z) * tl.f!; E.v = ENTRY_SIM.subsonic!.v * (1 - tl.f!) + 35 * tl.f!; E.g = 0.2; E.heat = 0; }
  else if (tl.phase === 'inflate') { E.chute = 1; E.inflate = tl.f!; E.z = 64 - (64 - 52) * tl.f!; E.v = 30 * (1 - tl.f!) + 6 * tl.f!; E.g = 0; }
  else if (tl.phase === 'float') { E.inflate = 1; E.z = 52 + (FLOAT_KM - 52) * tl.f!; E.v = 3 * (1 - tl.f!); }
  if (E.real >= ENTRY_REAL_S) finishEntry();
}
function finishEntry() { goto('balloon'); toast(`풍선이 ${fmt(FLOAT_KM, 1)} km에 떴어요 (베가 풍선과 같은 크기와 무게)`, 4); }

// ── 풍선 ───────────────────────────────────────────────────────────
function startBalloon() {
  const site = C.siteById(S.siteId ?? 'venera13');
  const B = S.balloon;
  B.z = FLOAT_KM; B.target = 54; B.hours = 0; B.record = null; B.dawnNoted = false; B.vegaNoted = false;
  B.lon0 = C.wrap360(site.lon + 95); B.lon = B.lon0;
  B.sub0 = C.wrap360(B.lon0 + 15 * (5 - 12));    // 시작 현지 시각 새벽 5시: 12 − (lon − sub)/15 = 5
  B.track = [[B.lon, B.z, 0]];
}
function balloonSub(hours:number) { return C.subsolarLon(hours, S.balloon.sub0); }
function stepBalloon(dt:number) {
  const B = S.balloon, dh = dt * (S.auto ? 2 : 1) * (S.fastForward ? 4 : 1);    // 실제 1초 = 1시간
  B.hours += dh;
  const dz = Math.max(-CLIMB_KM_PER_H * dh, Math.min(CLIMB_KM_PER_H * dh, B.target - B.z));
  B.z += dz;
  const u = C.wind(B.z);
  B.lon = C.wrap360(B.lon - (u * 3600 * dh) / (C.R_V + B.z * 1e3) * 180 / Math.PI);
  const lastT = B.track[B.track.length - 1][2];
  if (B.hours - lastT >= 0.5) { B.track.push([B.lon, B.z, B.hours]); if (B.track.length > 800) B.track.shift(); }
  const hour = C.localSolarHour(B.lon, balloonSub(B.hours));
  if (!B.dawnNoted && C.isDay(hour) && B.hours > 1) { B.dawnNoted = true; toast(`${fmt(B.hours)}시간째, 밤에서 낮으로 넘어왔어요. 풍선의 하루는 약 ${fmt(C.balloonSolarDayDays(B.z), 1)}일이에요.`, 5); renderPanel(); }
  if (!B.vegaNoted && B.hours >= 46) { B.vegaNoted = true; toast('베가 풍선은 46시간 날며 행성의 약 3분의 1을 돌았어요.', 5); }
  if (S.auto) {
    if (B.hours > 1 && B.target !== 55) setTarget(55);
    if (!B.record && B.hours > 4 && inBand(B.z)) recordA();
    if (B.record && B.hours > 52) sendLander();
  }
}
function inBand(z:number) { const T = C.tempC(z); return T >= C.EARTH_LIKE.tLo && T <= C.EARTH_LIKE.tHi; }
function setTarget(z:number) { S.balloon.target = Math.max(50, Math.min(62, Math.round(z))); renderPanel(); }
function recordA() {
  const B = S.balloon;
  if(B.record)return;
  if (!inBand(B.z)) { toast('초록 띠(0~50°C) 안에서 기록할 수 있어요.'); return; }
  B.record = C.balloonRecord({ runId: S.runId, z: B.z, hours: B.hours, lon: B.lon, subLon: balloonSub(B.hours), renderMode: S.renderMode });
  S.records.A = B.record; saveJournal();
  sound.blip('record');
  toast(`기록 A를 남겼어요 · ${fmt(B.record.altitudeKm, 1)} km, ${fmt(B.record.temperatureC, 1)}°C, ${fmt(B.record.pressureBar, 2)} bar`, 4);
  renderPanel();
}
function sendLander() { if (S.stage !== 'balloon') return; goto('descent'); toast('모선에서 다른 착륙선을 보냈어요. 풍선은 계속 부유하고, 착륙선이 낙하산을 떼는 47 km부터 따라가요.', 5); }

// ── 강하 ───────────────────────────────────────────────────────────
const DESCENT_EVENTS = [
  { z: C.CLOUDS.base, text: '구름 밑으로 나왔어요 (약 48 km). 아래는 옅은 연무예요.' },
  { z: C.altitudeWhere(1, 100), text: '바깥이 물이 끓는 100°C보다 뜨거워요.' },
  { z: C.CLOUDS.hazeBottom, text: '연무를 지나 맑지만 어둑한 공기로 들어왔어요 (약 32 km).' },
  { z: C.altitudeWhere(1, 327.5), text: '바깥이 납이 녹는 327°C보다 뜨거워요.' },
  { z: C.altitudeOfPressure(50), text: '기압이 지구 해수면의 약 50배예요.' },
];
function stepDescent(dt:number) {
  const D = S.descent, zG = S.landing!.weather.z;
  D.t = Math.min(S.profile!.total, D.t + dt * DESCENT_RATE * (S.auto ? 2 : 1) * (S.fastForward ? 4 : 1));
  D.z = S.profile!.altitudeAt(D.t);
  for (const e of DESCENT_EVENTS) if (e.z!==null && D.z <= e.z && !D.events.has(e.z) && e.z > zG) { D.events.add(e.z); toast(e.text, 3.4); }
  if (D.t >= S.profile!.total) land();
}
function descentRewind() { S.descent.t = Math.max(0, S.descent.t - 600); S.descent.z = S.profile!.altitudeAt(S.descent.t); }
function land() {
  const {target:site,weather} = S.landing!;
  sound.blip('land');
  toast(`땅에 닿았어요 · ${site.short} · 초속 ${fmt(C.descentSpeed(weather.z), 1)} m`, 4);
  const easeContact=!S.reduced&&!S.descent.skipped&&S.renderMode==='webgl';
  goto('surface');
  // Visual settling does not consume the measured surface lifetime or
  // replay the last part of the physical descent.
  S.surface.contactRemaining=easeContact?CONTACT_SECONDS:0;
}

// ── 땅 ─────────────────────────────────────────────────────────────
function startSurface() {
  Object.assign(S.surface, { min: 0, contactRemaining: 0, survival: S.landing!.vehicle.remainingMin, tasks: [], running: null, runStart: 0, results: [], ended: false, lastSignal: null });
}
function startTask(id:string) {
  const F = S.surface;
  if (F.contactRemaining > 0 || F.running || F.ended || F.tasks.includes(id)) return;
  const task = C.TASKS.find(t => t.id === id)!;
  if (task.minutes > S.landing!.vehicle.remainingMin) { toast('남은 시간이 모자라요.'); return; }
  F.running = id; F.runStart = F.min;
  view?.task?.(id, true);
  if (id === 'wind') sound.wind(task.minutes / surfaceRate());
  if (id === 'drop') startDropDemo();
  renderPanel();
}
function surfaceRate() { return (S.auto ? 2 : 1) * (S.fastForward ? 4 : 1); }
function stepSurface(dt:number) {
  const F = S.surface;
  if (F.ended) return;
  if(F.contactRemaining>0){
    const settling=Math.min(F.contactRemaining,dt);
    F.contactRemaining=Math.max(0,F.contactRemaining-settling);
    dt-=settling;
    if(F.contactRemaining===0)renderPanel();
    if(dt<=0)return;
  }
  S.landing = advanceVenusLander(S.landing!,dt * surfaceRate()); // 실제 1초 = 땅 1분
  F.min = F.survival - S.landing.vehicle.remainingMin;
  if (F.running) {
    const task = C.TASKS.find(t => t.id === F.running)!;
    view?.taskProgress?.(F.running, Math.min(1, (F.min - F.runStart) / task.minutes));
    if (F.min - F.runStart >= task.minutes) finishTask(task);
  }
  if (S.auto && !F.running) {
    const next = ['panorama', 'drill', 'drop', 'wind', 'light'].find(id => !F.tasks.includes(id));
    if (next && F.min + C.TASKS.find(t => t.id === next)!.minutes <= F.survival) startTask(next);
    else S.fastForward = true;
  }
  if (S.landing.vehicle.remainingMin === 0) endSurface();
}
function finishTask(task:typeof C.TASKS[number]) {
  const F = S.surface;
  F.running = null; F.tasks.push(task.id);
  view?.task?.(task.id, false);
  if (task.id === 'panorama') emit('capture')();
  F.results.unshift(task.id);
  sound.blip('done');
  announce(task.name + ' 끝');
  renderPanel();
}
function endSurface() {
  const F = S.surface;
  if (F.ended) return;
  F.ended = true; F.min = Math.max(F.min, F.survival); F.lastSignal = F.survival;   // 「끝까지 건너뛰기」도 열 여유가 다 할 때까지 시간을 넘긴다
  if (F.running) { view?.task?.(F.running, false); F.running = null; }
  S.landing = advanceVenusLander(S.landing!,F.survival);
  const site = S.landing.target;
  S.records.B = C.surfaceRecord({ runId: S.runId, site, tasks: F.tasks, lastSignalMin: F.lastSignal, renderMode: S.renderMode });
  saveJournal();
  S.fastForward = false;
  sound.blip('end');
  goto('end');
}

function step(dt:number) {
  S.clock += dt; S.stageClock += dt;
  if (S.stage === 'orbit' && S.view === 'radar' && S.sweep < 1) S.sweep = Math.min(1, S.sweep + dt / 2.6);
  if (S.stage === 'entry') stepEntry(dt);
  else if (S.stage === 'balloon') stepBalloon(dt);
  else if (S.stage === 'descent') stepDescent(dt);
  else if (S.stage === 'surface') stepSurface(dt);
  if (S.auto) {
    if (S.stage === 'intro' && S.stageClock > 1.2) start();
    if (S.stage === 'orbit') {
      if (S.stageClock > 1.0 && S.view !== 'radar') setRadar(true);
      if (S.stageClock > 3.6 && !S.siteId) pickSite('venera13');
      if (S.stageClock > 6.2 && S.siteId) launch();
    }
    if (S.stage === 'end' && S.stageClock > 3) goto('journal');
    if (S.stage === 'journal' && S.stageClock > 2 && S.answer === null) { S.answer = C.MISSION.answer; submitAnswer(); }
  }
}
function setAuto(on:boolean){S.auto=on;
  if (!on) S.fastForward = false;
  toast(on ? '자동: 추천대로 스스로 진행해요. 언제든 끌 수 있어요.' : '자동을 껐어요.');
  renderPanel();
}
function submitAnswer() {
  if(C.threeLayersEvidence(S.records.A??undefined,S.records.B??undefined)||S.answer===null)return;
  const ok = S.answer === C.MISSION.answer;
  S.verdict = { ok, text: ok ? '제출했어요. 구름 속 약 52.8~58.7 km는 0~50°C, 지구 산 위와 비슷한 기압이에요. 땅은 지구 바닷속 약 900 m만큼 누르는 공기와 납이 녹는 온도라 열이 조금씩 들어와 착륙선이 오래 버티지 못해요.' : C.MISSION.review[S.answer as 0|2] };
  saveJournal(); renderPanel();
}
function act(name:string) {
  if(!allowed[S.stage].includes(name))return;
  if (name === 'optical') setRadar(false);
  else if (name === 'radar') setRadar(true);
  else if (name === 'hcol') { S.heightColor = !S.heightColor; renderPanel(); }
  else if (name === 'launch') launch();
  else if (name === 'skip-entry') finishEntry();
  else if (name === 'up') setTarget(S.balloon.target + 1);
  else if (name === 'down') setTarget(S.balloon.target - 1);
  else if (name === 'recA') recordA();
  else if (name === 'lander') { if (!S.balloon.record) toast('기록 A 없이 내려가요. 결론에는 기록 A가 필요해요.', 3); sendLander(); }
  else if (name === 'ff') { S.fastForward = !S.fastForward; renderPanel(); }
  else if (name === 'eye') { S.surfaceView = S.surfaceView === 'lander' ? 'out' : 'lander'; renderPanel(); }
  else if (name === 'rewind') descentRewind();
  else if (name === 'skip-descent') { S.descent.t = S.profile!.total; S.descent.skipped=true; }
  else if (name === 'end-now') endSurface();
  else if (name === 'drop-again') startDropDemo(true);
  else if (name === 'journal') goto('journal');
  else if (name === 'submit') submitAnswer();


}
 if(action==='tick'&&Number.isFinite(value)&&Number(value)>=0)step(Number(value));
 else if(action==='auto')setAuto(!S.auto);
 else if(action==='start'&&S.stage==='intro')start();
 else if(action==='site'&&C.SITES.some(s=>s.id===value))pickSite(String(value));
 else if(action==='task'&&S.stage==='surface'&&C.TASKS.some(t=>t.id===value))startTask(String(value));
 else if(action==='answer'&&S.stage==='journal'&&[0,1,2].includes(Number(value))){S.answer=Number(value);S.verdict=null;renderPanel()}
 else if(action==='note')S.note=String(value).slice(0,80);
 else if(action==='restart'||action==='again-site'){
   const fresh=initial(String(value),reduced,S.renderMode);if(action==='again-site')fresh.stage='orbit';return fresh;
 }else act(action);
 return S;
}
export {ENTRY_SIM,FLOAT_KM,CLIMB_KM_PER_H,DESCENT_RATE,STEP_INDEX,TITLES};
