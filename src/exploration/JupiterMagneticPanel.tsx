import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { SOURCES } from './catalog';
import { isSessionObservation } from './journal';
import {
  JUPITER_HUBBLE_SOURCE_ID, JUPITER_SOURCE_IDS, JUPITER_TILT_DEG,
  classifyJupiterPick, jupiterCandidates, jupiterFootprint, jupiterLonLatToVector,
  jupiterProbe, jupiterRecordId, makeJupiterMeasurement, projectJupiterNorth,
  type JupiterMagneticMeasurement, type JupiterPhase, type JupiterRenderMode, type JupiterUV,
} from './jupiterMagnetic';
import { jupiterMagneticOf, latestIncompleteJupiterComparison } from './jupiterMagneticComparison';
import { createJupiterMagneticRenderer } from './jupiterMagneticRenderer';
import type { Observation } from './types';
import './jupiterMagnetic.css';

export type JupiterMagneticPanelProps = {
  onExit: () => void;
  onOpenJournal?: (comparisonId: string, phase?: JupiterPhase, view?: View) => void;
  onOpenRulebook?: (trigger: HTMLButtonElement) => void;
  onOpenJovian?: (trigger: HTMLButtonElement) => void;
  journalOpen?: boolean;
  returnLabel?: string;
  resumePhase?: { phase: JupiterPhase; key: number };
  onJournal: (comparisonId: string) => void;
  onSave: (data: JupiterMagneticMeasurement, id: string) => Promise<{ persistent: boolean }>;
  onLink: (id: string, sourceId: string) => Promise<{ persistent: boolean }>;
  onRetry: (id: string) => Promise<{ persistent: boolean }>;
  records: readonly Observation[];
  reducedMotion: boolean;
  forceFallback: boolean;
  initialComparisonId?: string;
};

type View = 'rotation' | 'uv' | 'connection';
type Playback = 'none' | 'rotation' | 'connection';
type LocalRecord = { data: JupiterMagneticMeasurement; persistent: boolean; linked: boolean };
type Pair = Partial<Record<JupiterPhase, LocalRecord>>;
type MapBounds = { cx: number; cy: number; radius: number };
const PHASES: readonly JupiterPhase[] = ['A', 'B'];
const ROTATION_MS = 4000;
const CONNECTION_MS = 1200;
const PHOTO_PATH = '/exploration/sources/hubble-io-footprint-1998.webp';
const HUBBLE_URL = 'https://science.nasa.gov/asset/hubble/aurora-crowns-jupiters-north-pole/';
const HUBBLE_ALT = '목성 북극 주변에 길게 이어진 밝은 오로라 띠가 보입니다. 이오 발자국은 왼쪽 가장자리, 가니메데의 흔적은 중앙 부근, 유로파의 흔적은 그 오른쪽 아래에 있습니다.';
const newComparison = () => globalThis.crypto?.randomUUID?.() ?? 'jupiter-' + Date.now() + '-' + Math.random().toString(36).slice(2);
const formatAngle = (value: number) => value.toFixed(2) + '°';

function initialState(records: readonly Observation[], requested?: string) {
  const id = requested ?? latestIncompleteJupiterComparison(records);
  const phases = new Set(records.flatMap(record => {
    const measurement = jupiterMagneticOf(record);
    return measurement && measurement.comparisonId === id ? [measurement.phaseId] : [];
  }));
  return { id: id ?? newComparison(), view: (id && phases.size ? 'uv' : 'rotation') as View,
    phase: (phases.has('A') && !phases.has('B') ? 'B' : 'A') as JupiterPhase, resumed: Boolean(id && phases.size) };
}

function MeterReadout({ angle, axes }: { angle: number; axes: boolean }) {
  const probe = jupiterProbe(angle);
  const start = jupiterProbe(0);
  return <dl className="jm-meter" data-testid="jupiter-meter">
    <div><dt>자전 위상</dt><dd data-testid="jupiter-meter-angle">{angle.toFixed(1)}°</dd></div>
    <div><dt>탐사선 위치 R<sub>J</sub></dt><dd data-testid="jupiter-probe-position">(2, 0, 0)</dd></div>
    <div><dt>시작 상대 세기</dt><dd data-testid="jupiter-start-magnitude">{start.magnitude.toFixed(6)}</dd></div>
    <div><dt>현재 상대 세기</dt><dd data-testid="jupiter-magnitude">{probe.magnitude.toFixed(6)}</dd></div>
    <div><dt>바늘 사이각</dt><dd data-testid="jupiter-angle-difference">{formatAngle(probe.angleFromStartDeg)}</dd></div>
    <div><dt>현재 방향 (X, Y, Z)</dt><dd data-testid="jupiter-vector">{probe.direction.map(v => v.toFixed(4)).join(', ')}</dd></div>
    {axes && <div><dt>자전축 · 자기축</dt><dd data-testid="jupiter-tilt">약 {JUPITER_TILT_DEG}°</dd></div>}
  </dl>;
}

function TextScene({ view, phase, angle, axes, marks }: { view: View; phase: JupiterPhase; angle: number; axes: boolean; marks: Partial<Record<JupiterPhase, JupiterUV>> }) {
  const footprint = jupiterFootprint(phase);
  return <div className="jm-text-scene" data-testid="jupiter-text-scene">
    {view === 'rotation' ? <>
      <h3>고정점 자력계 · 텍스트 관측</h3>
      <p>탐사선은 목성 중심에서 목성 반지름 두 배 떨어진 같은 위치를 유지합니다.</p>
      <p>시작 바늘과 현재 바늘의 방향을 아래 수치에서 비교할 수 있어요.</p>
      {axes && <p>자전 북극 축과 자기축의 기울기 차이는 약 10°입니다. 자기축이 목성과 함께 회전해요.</p>}
      <MeterReadout angle={angle} axes={axes}/>
    </> : <>
      <h3>{view === 'uv' ? '북극 지도' : '연결 경로 모형'} · 텍스트 관측</h3>
      <p>지도는 목성의 북극과 기준 경선을 고정합니다. 이오의 상대 위치 {phase} 는 {footprint.ioLongitudeDeg}°입니다.</p>
      {view === 'uv' ? <p>오른쪽의 지도 후보 탐색에서 각 지점의 위치, 모양, 밝기를 비교해 작은 빛점을 찾아보세요.</p> :
        <p>이오에서 이어지는 경로가 북쪽의 모형 교점 ({footprint.lonLatDeg.map(v => v.toFixed(2) + '°').join(', ')})에 닿아요.</p>}
      {PHASES.map(id => marks[id] && <p key={id}>표식 {id}: 지도 오른쪽·위쪽 정규 좌표 {marks[id]!.map(v => v.toFixed(3)).join(', ')}</p>)}
    </>}
  </div>;
}

export function JupiterMagneticPanel({ onExit, onJournal, onSave, onLink, onRetry, records, reducedMotion, forceFallback, initialComparisonId, onOpenJournal, onOpenRulebook, onOpenJovian, journalOpen = false, returnLabel = '탐사 장비로 돌아가기', resumePhase }: JupiterMagneticPanelProps) {
  const [initial] = useState(() => initialState(records, initialComparisonId));
  const [comparisonId, setComparisonId] = useState(initial.id);
  const [view, setView] = useState<View>(initial.view);
  const [phase, setPhase] = useState<JupiterPhase>(initial.phase);
  const [angle, setAngle] = useState(0);
  const [controlsExpanded, setControlsExpanded] = useState(true);
  const [showAxes, setShowAxes] = useState(false);
  const [transition, setTransition] = useState(1);
  const [playing, setPlaying] = useState<Playback>('none');
  const [mode, setMode] = useState<JupiterRenderMode>(forceFallback ? '2d' : 'webgl');
  const [local, setLocal] = useState<Pair>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(initial.resumed ? '이전 탐구를 이어서 관측해요.' : '탐사선이 멈춰 있어도 바늘이 움직일까요?');
  const [announcement, setAnnouncement] = useState('');
  const [geometry, setGeometry] = useState<MapBounds | null>(null);
  const [failedPick, setFailedPick] = useState<{ phase: JupiterPhase; uv: JupiterUV; inputMethod: 'pointer' | 'candidate' } | null>(null);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [photoHighlight, setPhotoHighlight] = useState(false);
  const dialog = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const photoHeading = useRef<HTMLHeadingElement>(null);
  const photoTrigger = useRef<HTMLButtonElement>(null);
  const rail = useRef<HTMLElement>(null);
  const layout = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const renderer = useRef<ReturnType<typeof createJupiterMagneticRenderer>>(null);
  const mounted = useRef(false);
  const busyRef = useRef(false);
  const clock = useRef({ angle: 0, transition: 1, playback: 'none' as Playback });

  const pair = useMemo(() => {
    const found: Pair = { ...local };
    for (const record of records) {
      const data = jupiterMagneticOf(record);
      if (data?.comparisonId === comparisonId) found[data.phaseId] = {
        data, persistent: !isSessionObservation(record.id), linked: record.evidenceIds?.includes(JUPITER_HUBBLE_SOURCE_ID) ?? false,
      };
    }
    return found;
  }, [comparisonId, local, records]);
  const marks = useMemo(() => {
    const result: Partial<Record<JupiterPhase, JupiterUV>> = {};
    for (const id of PHASES) {
      const selected = pair[id]?.data.selectedLonLatDeg;
      const uv = selected && projectJupiterNorth(jupiterLonLatToVector(selected));
      if (uv) result[id] = uv;
    }
    return result;
  }, [pair]);
  const count = Number(Boolean(pair.A)) + Number(Boolean(pair.B));
  const candidates = useMemo(() => jupiterCandidates(phase), [phase]);
  const footprint = jupiterFootprint(phase);

  function message(value: string) { setNotice(value); setAnnouncement(value); }
  function pause() { clock.current.playback = 'none'; setPlaying('none'); }
  function setPlay(value: Playback) { clock.current.playback = value; setPlaying(value); }
  function seekAngle(value: number) { clock.current.angle = value; setAngle(value); }
  function seekTransition(value: number) { clock.current.transition = value; setTransition(value); }
  function finishRotation() {
    seekAngle(180); pause();
    message('처음과 지금의 바늘 방향을 비교하세요. 같은 자리에서 방향이 달라졌어요.');
  }
  function startRotation() {
    if (busyRef.current) return;
    pause(); seekAngle(0);
    message('처음 바늘의 방향을 기억해 보세요.');
  }
  function toggleRotation() {
    if (busyRef.current) return;
    if (playing === 'rotation') { pause(); return; }
    if (reducedMotion) { finishRotation(); return; }
    if (angle >= 180) seekAngle(0);
    setPlay('rotation');
  }
  function openUv() {
    if (busyRef.current) return;
    pause(); seekTransition(1); setView('uv');
    message('오로라 띠 곁에 따로 밝은 곳을 찾아 찍으세요.');
  }
  function changePhase(id: JupiterPhase) {
    if (busyRef.current || id === phase) return;
    setPhase(id);
    message('이오의 위치 ' + id + ' · ' + (pair[id] ? '저장된 표식을 비교하세요.' : '작은 빛점을 찾아보세요.'));
  }
  function showConnection() {
    if (count !== 2 || busyRef.current) return;
    pause(); setView('connection'); seekTransition(reducedMotion ? 1 : 0);
    if (!reducedMotion) setPlay('connection');
    message('이오 주변에서 생긴 자기장의 흔들림이 목성까지 전해져, 극지 대기의 한 곳이 빛나요.');
  }
  function back() {
    if (busyRef.current) return;
    pause(); seekTransition(1);
    if (view === 'connection') openUv();
    else if (view === 'uv') { setView('rotation'); message('처음과 지금의 바늘 방향을 비교하세요.'); }
    else onExit();
  }
  function exit() { if (!busyRef.current) { pause(); onExit(); } }
  function journal() { if (count === 2 && !busyRef.current) onJournal(comparisonId); }
  function newGroup() {
    if (busyRef.current) return;
    pause(); seekTransition(1); setComparisonId(newComparison()); setLocal({}); setFailedPick(null);
    setPhase('A'); setView('uv'); message('새 비교를 시작했어요. 오로라 띠 곁의 작은 빛점을 찾으세요.');
  }
  function openSource() {
    if (busyRef.current || count !== 2) return;
    pause(); setPhotoFailed(false); setPhotoHighlight(false); setSourceOpen(true);
  }
  function closeSource() {
    if (busyRef.current) return;
    setSourceOpen(false);
    requestAnimationFrame(() => photoTrigger.current?.focus({ preventScroll: true }));
  }

  useLayoutEffect(() => {
    mounted.current = true;
    heading.current?.focus({ preventScroll: true });
    return () => { mounted.current = false; };
  }, []);
  useLayoutEffect(() => { if (sourceOpen) photoHeading.current?.focus({ preventScroll: true }); }, [sourceOpen]);

  const updateGeometry = useEffectEvent(() => {
    const next = renderer.current?.mapBounds() ?? null;
    setGeometry(old => old?.cx === next?.cx && old?.cy === next?.cy && old?.radius === next?.radius ? old : next);
  });
  const modeChanged = useEffectEvent((next: JupiterRenderMode) => { setMode(next); });
  useLayoutEffect(() => {
    if (!host.current) return;
    const instance = createJupiterMagneticRenderer(host.current, { forceFallback, onMode: modeChanged, onLayout: updateGeometry });
    renderer.current = instance;
    setMode(instance?.mode ?? 'text');
    return () => { renderer.current = null; instance?.dispose(); };
  }, [forceFallback]);
  useLayoutEffect(() => {
    if (journalOpen) return;
    renderer.current?.render({ scene: view, spinAngleDeg: angle, axes: showAxes, phaseId: phase, marks, transition, playing: playing !== 'none' });
    updateGeometry();
  }, [view, angle, showAxes, phase, marks, transition, playing, mode, journalOpen]);

  useEffect(() => {
    if (playing === 'none' || journalOpen) return;
    let frame = 0;
    let previous: number | undefined;
    function tick(now: number) {
      if (document.hidden || clock.current.playback !== playing) { pause(); return; }
      const elapsed = previous === undefined ? 0 : Math.max(0, Math.min(now - previous, 120));
      previous = now;
      if (playing === 'rotation') {
        seekAngle(Math.min(180, clock.current.angle + elapsed * 180 / ROTATION_MS));
        if (clock.current.angle >= 180) { finishRotation(); return; }
      } else {
        seekTransition(Math.min(1, clock.current.transition + elapsed / CONNECTION_MS));
        if (clock.current.transition >= 1) { pause(); return; }
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, journalOpen]);
  useEffect(() => {
    const visibility = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, []);
  useEffect(() => {
    if (!reducedMotion || playing === 'none') return;
    if (playing === 'rotation') finishRotation();
    else { seekTransition(1); pause(); }
  }, [reducedMotion, playing]);

  async function pick(uv: JupiterUV, inputMethod: 'pointer' | 'candidate') {
    if (view !== 'uv' || busyRef.current || sourceOpen) return;
    const kind = classifyJupiterPick(phase, uv);
    if (kind === 'outside') return;
    if (kind === 'oval') { message('길게 이어진 주 오로라 띠를 찾았어요. 띠 곁에서 따로 밝은 곳도 살펴보세요.'); return; }
    if (kind === 'dark') { message('다른 곳보다 밝은 작은 부분을 찾아보세요.'); return; }
    if (pair[phase]) { message('위치 ' + phase + '의 저장된 표식입니다.'); return; }
    const measurement = makeJupiterMeasurement(comparisonId, phase, uv, inputMethod, mode);
    if (!measurement) return;
    const target = phase;
    const data = measurement.jupiterMagnetic;
    busyRef.current = true; setBusy(true);
    try {
      const outcome = await onSave(data, jupiterRecordId(comparisonId, target));
      if (!mounted.current) return;
      setFailedPick(null);
      setLocal(previous => ({ ...previous, [target]: { data, persistent: outcome.persistent, linked: false } }));
      message('위치 ' + target + '에서 작은 빛점을 표시했어요. ' + (outcome.persistent ? '일지에 저장했어요.' : '이번 수업 동안만 보관해요. 새로고침 전에 저장을 다시 시도하세요.'));
    } catch {
      if (mounted.current) {
        setFailedPick({ phase: target, uv, inputMethod });
        message('점의 위치를 보관했어요. 저장을 다시 시도하세요.');
      }
    } finally {
      busyRef.current = false; if (mounted.current) setBusy(false);
    }
  }
  function onSceneClick(event: MouseEvent<HTMLDivElement>) {
    if (view !== 'uv' || mode === 'text') return;
    const uv = renderer.current?.hitTest(event.clientX, event.clientY);
    if (uv) void pick(uv, 'pointer');
  }
  async function retry(id: JupiterPhase) {
    const previous = pair[id];
    if (!previous || previous.persistent || busyRef.current) return;
    busyRef.current = true; setBusy(true);
    try {
      const outcome = await onRetry(jupiterRecordId(comparisonId, id));
      if (!mounted.current) return;
      setLocal(old => ({ ...old, [id]: { ...previous, persistent: outcome.persistent } }));
      message(outcome.persistent ? '일지에 저장했어요.' : '이번 수업 동안만 보관해요. 저장을 다시 시도할 수 있어요.');
    } catch { if (mounted.current) message('저장하지 못했어요. 다시 시도해 주세요.'); }
    finally { busyRef.current = false; if (mounted.current) setBusy(false); }
  }
  async function link(id: JupiterPhase) {
    const previous = pair[id];
    if (!previous || previous.linked || busyRef.current) return;
    busyRef.current = true; setBusy(true);
    try {
      const outcome = await onLink(jupiterRecordId(comparisonId, id), JUPITER_HUBBLE_SOURCE_ID);
      if (!mounted.current) return;
      setLocal(old => ({ ...old, [id]: { ...previous, linked: true, persistent: outcome.persistent } }));
      message('위치 ' + id + ' 기록에 허블 자료를 연결했어요.' + (outcome.persistent ? '' : ' 이번 수업 동안만 보관해요.'));
    } catch { if (mounted.current) message('자료를 연결하지 못했어요. 다시 시도해 주세요.'); }
    finally { busyRef.current = false; if (mounted.current) setBusy(false); }
  }

  const applyResume = useEffectEvent((requested: JupiterPhase) => {
    pause(); seekTransition(1); setSourceOpen(false); setView('uv'); setPhase(requested);
    setControlsExpanded(true);
    message('이오의 위치 ' + requested + ' · ' + (pair[requested] ? '저장된 표식을 살펴보세요.' : '작은 빛점을 찾아보세요.'));
    heading.current?.focus({ preventScroll: true });
  });
  const lastResumeKey = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    if (!journalOpen && resumePhase && resumePhase.key !== lastResumeKey.current) {
      lastResumeKey.current = resumePhase.key;
      applyResume(resumePhase.phase);
    }
  }, [journalOpen, resumePhase]);

  const escape = useEffectEvent(() => {
    if (busyRef.current) return;
    if (sourceOpen) closeSource();
    else if (view === 'connection' && playing === 'connection') back();
    else exit();
  });
  useLayoutEffect(() => {
    if (journalOpen) return;
    const trap = (event: KeyboardEvent) => {
      const root = dialog.current;
      if (!root || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); escape(); return; }
      if (event.key !== 'Tab') return;
      const focusable = [...root.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], summary')]
        .filter(el => el.tabIndex >= 0 && !el.closest('[hidden],[inert]') && el.getClientRects().length && getComputedStyle(el).visibility === 'visible')
        .filter(el => { const closed = el.closest('details:not([open])'); return !closed || closed.querySelector(':scope > summary') === el; });
      const i = focusable.indexOf(document.activeElement as HTMLElement);
      if (!focusable.length || i < 0 || (!event.shiftKey && i === focusable.length - 1) || (event.shiftKey && i === 0)) {
        event.preventDefault(); event.stopPropagation();
        (focusable[event.shiftKey ? focusable.length - 1 : 0] ?? heading.current)?.focus();
      }
    };
    document.addEventListener('keydown', trap, true);
    return () => document.removeEventListener('keydown', trap, true);
  }, [journalOpen]);
  const previousView = useRef(view);
  useLayoutEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    setControlsExpanded(true);
    if (rail.current) rail.current.scrollTop = 0;
    if (layout.current) layout.current.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [view]);
  useLayoutEffect(() => {
    if (journalOpen || !dialog.current || !document.hasFocus()) return;
    const active = document.activeElement as HTMLElement | null;
    if (!active || !dialog.current.contains(active) || active.matches(':disabled') || active.closest('[hidden],[inert]') || !active.getClientRects().length) {
      (sourceOpen ? photoHeading : heading).current?.focus({ preventScroll: true });
    }
  });

  const modeText = mode === 'webgl' ? '3D 관측' : mode === '2d' ? '간소화 보기' : '텍스트 관측';
  const title = view === 'rotation' ? '목성의 자전 관측' : view === 'uv' ? '북극 자외선 보기' : '연결 경로 모형';
  const status = (id: JupiterPhase) => {
    const record = pair[id];
    return <div className="jm-record" key={id} data-testid={'jupiter-record-' + id} data-state={record ? record.persistent ? 'saved' : 'session' : 'missing'} data-linked={record?.linked ?? false}>
      <span className={'jm-symbol jm-symbol-' + id.toLowerCase()} aria-hidden="true"/>
      <div><strong>위치 {id}</strong><span>{record ? (record.persistent ? '저장됨' : '이 탭에만 보관됨') + ' · ' + count + '/2' : '미기록'}</span>
      {record?.linked && <small>허블 자료 연결됨</small>}</div>
      {record && !record.persistent && <button type="button" onClick={() => void retry(id)} data-testid={'jupiter-retry-' + id} aria-disabled={busy}>저장 다시 시도</button>}
    </div>;
  };

  return <section ref={dialog} inert={journalOpen} aria-hidden={journalOpen || undefined} role="dialog" aria-modal="true" aria-labelledby="jupiter-magnetic-title" className="jupiter-magnetic-panel"
      data-testid="jupiter-magnetic-panel" data-view={view} data-phase={phase} data-render-mode={mode} data-spin-angle={angle.toFixed(3)}
      data-transition={transition.toFixed(3)} data-playing={journalOpen ? 'none' : playing} data-comparison-id={comparisonId} data-record-count={count}>
    <div className="jm-classroom" inert={sourceOpen} aria-hidden={sourceOpen || undefined}>
      <header className="jm-header">
        <div><p className="jm-kicker">목성 · 자기장 탐지기(자력계)</p><h2 id="jupiter-magnetic-title" tabIndex={-1} ref={heading}>{title}</h2></div>
        <span className="jm-mode">{modeText}</span>
        {onOpenJournal && <button data-testid="jupiter-open-journal" type="button" disabled={busy} onClick={() => onOpenJournal(comparisonId, view === 'rotation' ? undefined : phase, view)}>관측일지</button>}
        {onOpenRulebook&&<button type="button" data-rulebook-entry data-testid="jupiter-rulebook-open" aria-haspopup="dialog" disabled={busy} onClick={event=>onOpenRulebook(event.currentTarget)}>롤북</button>}
        <button data-testid="jupiter-exit" type="button" onClick={exit} aria-disabled={busy}>{returnLabel}</button>
      </header>
      <div className="jm-layout" ref={layout} data-controls-expanded={controlsExpanded}>
        <main className="jm-main">
          <div className="jm-stage">
            <div ref={host} className="jm-scene" role="group" aria-label={title + ' · 교육용 모형'} data-testid="jupiter-scene" onClick={onSceneClick}
              data-map-cx={geometry?.cx} data-map-cy={geometry?.cy} data-map-radius={geometry?.radius}
              data-map-spot-x={geometry ? geometry.cx + geometry.radius * footprint.uv[0] : undefined}
              data-map-spot-y={geometry ? geometry.cy - geometry.radius * footprint.uv[1] : undefined}
              data-point-a={marks.A?.join(',')} data-point-b={marks.B?.join(',')}>
              {mode === 'text' && <TextScene view={view} phase={phase} angle={angle} axes={showAxes} marks={marks}/>}
            </div>
            {(view !== 'connection' || mode === 'text') && <div className="jm-scene-label">{view === 'rotation' ? '고정 관측점 · 자력계 모형값' : view === 'uv' ? '교육용 자외선 재현 · 이오 위치 ' + phase + ' · ' + count + '/2' : '연결 경로 모형'}</div>}
          </div>
          {view === 'rotation' && mode !== 'text' && <MeterReadout angle={angle} axes={showAxes}/>}
          {view === 'connection' && <div className="jm-map-caption"><span>목성 고정 북극 · 경도 기준 유지</span><strong>이오 위치 {phase} · {footprint.ioLongitudeDeg}°</strong><span>주 오로라 띠와 작은 빛점은 교육 모형입니다.</span></div>}
          {view !== 'uv' && <p className="jm-notice" data-testid="jupiter-notice">{notice}</p>}
        </main>
        <div className="jm-controls-bar">
          {!controlsExpanded && view === 'uv' && count === 1 && pair[phase] && <button type="button" className="jm-primary" disabled={busy}
            data-testid="jupiter-compact-next" onClick={() => changePhase(pair.A ? 'B' : 'A')}>위치 {pair.A ? 'B' : 'A'} 관측 이어하기</button>}
          {!controlsExpanded && view === 'uv' && count === 2 && <button type="button" className="jm-primary" disabled={busy}
            data-testid="jupiter-compact-connection" onClick={showConnection}>이오와 빛점의 연결 보기</button>}
          <button type="button" className="jm-controls-toggle" aria-expanded={controlsExpanded} aria-controls="jupiter-lesson-controls"
          data-testid="jupiter-toggle-controls" onClick={() => setControlsExpanded(value => !value)}>{controlsExpanded ? '관측 조작 접기' : '관측 조작 펼치기'}</button>
        </div>
        <aside id="jupiter-lesson-controls" ref={rail} className="jm-rail" aria-label="목성 관측 조작">
          {view === 'rotation' ? <>
            <p className="jm-guide"><strong>목성이 반 바퀴 돌면 바늘은 어떻게 될까요?</strong> 탐사선은 같은 자리에 있어요. 속 빈 화살표는 시작, 꽉 찬 화살표는 현재 방향이에요.</p>
            <button data-testid="jupiter-spin" type="button" className={angle < 180 ? 'jm-primary' : undefined} onClick={toggleRotation} aria-disabled={busy}>{playing === 'rotation' ? '목성 자전 일시정지' : angle > 0 && angle < 180 ? '목성 자전 이어보기' : '반 바퀴 돌려 비교'}</button>
            <button data-testid="jupiter-start" type="button" aria-pressed={angle === 0} onClick={startRotation}>시작 · 0°</button>
            <button data-testid="jupiter-half" type="button" aria-pressed={angle === 180} onClick={finishRotation}>반 바퀴 · 180°</button>
            <button data-testid="jupiter-axes" type="button" aria-pressed={showAxes} onClick={() => setShowAxes(old => !old)}>자전축·자기축 보기 · {showAxes ? '켜짐' : '꺼짐'}</button>
            {showAxes && <div className="jm-guide jm-axes"><span><i className="jm-axis-spin"/>자전축 · 흰 점선</span><span><i className="jm-axis-mag"/>자기축 · 청록 실선</span><p>약 10° · 근접 모형</p></div>}
            <button className={angle === 180 ? 'jm-primary' : undefined} data-testid="jupiter-uv" type="button" onClick={openUv}>북극 자외선 보기</button>
            {onOpenJovian&&<button type="button" data-testid="jupiter-rotation-open-jovian" onClick={event=>onOpenJovian(event.currentTarget)}>구름으로 잰 하루 보기</button>}
            <details className="jm-info"><summary>자기장 과학 자료</summary>{JUPITER_SOURCE_IDS.filter(id => id !== JUPITER_HUBBLE_SOURCE_ID).map(id => {
              const source = SOURCES[id]; return source && <div className="jm-source-info" key={id}><strong>{source.title}</strong><p>{source.description}</p><a href={source.url} target="_blank" rel="noreferrer">원자료 열기 ↗</a></div>;
            })}</details>
          </> : <>
            {view === 'uv' && <div className="jm-map-caption"><strong>목성 고정 북극 · 이오 위치 {phase} · {footprint.ioLongitudeDeg}°</strong><span>같은 기준 경선에서 두 위치를 비교하세요.</span></div>}
            {view === 'uv' && <p className="jm-notice" data-testid="jupiter-notice">{notice}</p>}
            <div className="jm-phase-group" role="group" aria-label="이오의 상대 위치">
              {PHASES.map(id => <button key={id} data-testid={'jupiter-phase-' + id} type="button" aria-pressed={phase === id} onClick={() => changePhase(id)} aria-disabled={busy}>이오 위치 {id} · {jupiterFootprint(id).ioLongitudeDeg}°</button>)}
            </div>
            {view === 'uv' && <div className="jm-candidate-group" role="group" aria-label="지도 후보 탐색">
              <h3>지도 후보 탐색</h3><p>각 위치의 밝기와 모양을 읽고 하나를 선택하세요.</p>
              {candidates.map((candidate, index) => <button key={candidate.id} type="button" data-testid={'jupiter-candidate-' + candidate.id} data-candidate-index={index} data-candidate-uv={candidate.uv.join(',')} onClick={() => void pick(candidate.uv, 'candidate')} aria-disabled={busy}>{candidate.label}</button>)}
            </div>}
            {failedPick?.phase === phase && !pair[phase] && <button type="button" data-testid="jupiter-retry-pick" disabled={busy}
              onClick={() => void pick(failedPick.uv, failedPick.inputMethod)}>이 위치의 기록 저장 다시 시도</button>}
            <div className="jm-records" aria-label="관측 기록"><strong data-testid="jupiter-record-count">발견 {count}/2</strong>{PHASES.map(status)}</div>
            {view === 'uv' ? <>
              {count < 2 && <p className="jm-guide">두 위치의 빛점을 표시하면 연결을 볼 수 있어요.</p>}
              <button type="button" data-testid="jupiter-connection" className={count === 2 ? 'jm-primary' : undefined} disabled={count !== 2} aria-disabled={busy || count !== 2} onClick={showConnection}>이오와 빛점의 연결 보기</button>
              {count === 1 && pair[phase] && <button type="button" className="jm-primary" data-testid="jupiter-other-phase" aria-disabled={busy} onClick={() => changePhase(pair.A ? 'B' : 'A')}>위치 {pair.A ? 'B' : 'A'} 관측 이어하기</button>}
            </> : <>
              {transition < 1 && <button type="button" data-testid="jupiter-skip" className="jm-primary" onClick={() => { seekTransition(1); pause(); }}>건너뛰기</button>}
              {transition < 1 && playing === 'none' && <button type="button" data-testid="jupiter-resume-connection" onClick={() => setPlay('connection')}>계속 보기</button>}
              <p className="jm-guide">점선은 이오에서 목성 극지까지 이어지는 교육용 자기장 경로입니다. 실제 발자국의 위치에는 교란 전달 시간이 영향을 미쳐요.</p>
            </>}
            <button ref={photoTrigger} data-testid="jupiter-source" type="button" disabled={count !== 2} aria-disabled={busy || count !== 2} onClick={openSource}>허블 실제 사진 보기</button>
            <button data-testid="jupiter-journal" className={view === 'connection' && transition >= 1 ? 'jm-primary' : undefined} disabled={count !== 2} aria-disabled={busy || count !== 2} type="button" onClick={journal}>두 기록 비교하기</button>
            <button data-testid="jupiter-back" type="button" aria-disabled={busy} onClick={back}>{view === 'connection' ? '북극 지도로 돌아가기' : '고정점 자력계로 돌아가기'}</button>
            <button data-testid="jupiter-new" type="button" aria-disabled={busy} onClick={newGroup}>새 비교</button>
          </>}
        </aside>
      </div>
    </div>
    <div className="jm-live" aria-live="polite" aria-atomic="true">{announcement}</div>
    {sourceOpen && <section className="jm-source-modal" role="dialog" aria-modal="true" aria-labelledby="jupiter-photo-title" data-testid="jupiter-source-card">
      <header><div><p className="jm-kicker">허블 실제 관측 · 자외선 표시색</p><h3 ref={photoHeading} tabIndex={-1} id="jupiter-photo-title">목성의 북극을 장식하는 오로라</h3></div><button data-testid="jupiter-source-close" type="button" aria-disabled={busy} onClick={closeSource}>{view === 'connection' ? '연결 경로로 돌아가기' : '북극 지도로 돌아가기'}</button></header>
      <div className="jm-photo-meta">1998년 11월 26일 관측 · 허블 우주망원경 STIS<br/>2000년 12월 14일 공개</div>
      <figure className="jm-photo-figure">
        {photoFailed ? <div className="jm-photo-error" data-testid="jupiter-photo-error">사진을 불러오지 못했어요. 아래 설명과 출처를 확인할 수 있어요.</div> :
          <div className="jm-photo-frame"><img src={PHOTO_PATH} alt={HUBBLE_ALT} data-testid="jupiter-source-photo" width={752} height={417} onError={() => setPhotoFailed(true)}/>
            {photoHighlight && <div className="jm-photo-highlight" data-testid="jupiter-photo-pointer" aria-hidden="true"><span>이오 발자국</span></div>}
          </div>}
        <figcaption>NASA/ESA, John Clarke (University of Michigan)</figcaption>
      </figure>
      <p>{HUBBLE_ALT}</p>
      <button data-testid="jupiter-source-highlight" type="button" aria-pressed={photoHighlight} onClick={() => { setPhotoHighlight(old => !old); if (!photoHighlight) setAnnouncement('허블 사진의 왼쪽 가장자리에서 이오 발자국을 찾을 수 있어요.'); }}>{photoHighlight ? '위치 지시 숨기기' : '실제 사진에서 찾기'}</button>
      <a href={HUBBLE_URL} target="_blank" rel="noreferrer">NASA 실제 관측 원문 열기 ↗</a>
      <div className="jm-source-link"><p>이 자료를 내 기록에 연결할까요? 선택하지 않아도 수업을 끝낼 수 있어요.</p>
        {PHASES.map(id => <button key={id} type="button" data-testid={'jupiter-link-' + id} aria-disabled={busy || !pair[id] || pair[id]?.linked} onClick={() => void link(id)}>{pair[id]?.linked ? '위치 ' + id + ' · 허블 자료 연결됨' : '위치 ' + id + ' 기록에 자료 연결'}</button>)}
      </div>
    </section>}
  </section>;
}
