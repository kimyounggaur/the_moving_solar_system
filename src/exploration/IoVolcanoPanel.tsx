import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { IO_CAMERA_PRESET, IO_MODEL_VERSION, IO_DRAW_ECCENTRICITY, IO_PLUME_KEY_FRAME, IO_PLUME_SECONDS, IO_TARGETS, clampIoTime, ioTarget, ioTidalState, type IoFeatureId, type IoView, type IoRenderMode, type IoVolcanoMeasurement } from './ioVolcano';
import { createIoVolcanoRenderer } from './ioVolcanoRenderer';
import { IO_VOLCANO_SOURCE_IDS, SOURCES } from './catalog';
import { SCAN_MS } from './session';
import './ioVolcano.css';

type Props = {
  onExit: () => void;
  onJournal: () => void;
  onOpenJournal?: () => void;
  onOpenRulebook?: (trigger: HTMLButtonElement) => void;
  onOpenJovian?: (trigger: HTMLButtonElement) => void;
  journalOpen?: boolean;
  returnLabel?: string;
  onSave: (data: IoVolcanoMeasurement, id: string) => Promise<{ persistent: boolean }>;
  reducedMotion: boolean;
  forceFallback: boolean;
};

type Renderer = ReturnType<typeof createIoVolcanoRenderer>;
type Draft = { id: string; data: IoVolcanoMeasurement; status: 'measured' | 'saved' | 'session' };
type Drafts = Partial<Record<IoFeatureId, Draft>>;
type Marker = { id: IoFeatureId; x: number; y: number };
const statusNames = { measured: '측정됨', saved: '저장됨', session: '이 세션에 보관됨', unobserved: '미관측' };
const newId = () => globalThis.crypto?.randomUUID?.() ?? 'io-volcano-' + Date.now() + '-' + Math.random().toString(36).slice(2);

function SourcesPanel({ tidal = false }: { tidal?: boolean }) {
  const ids = tidal ? ['io-tidal-facts', 'io-orbit-elements'] : IO_VOLCANO_SOURCE_IDS;
  return <details className="io-volcano-sources">
    <summary>관측과 원리의 근거</summary>
    {!tidal && <p>여러 관측을 참고한 재현입니다. 분출과 용암호는 서로 다른 지역과 날짜의 자료를 참고했어요.</p>}
    {ids.map(id => {
      const source = SOURCES[id];
      return source && <div key={id}>
        <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a>
        <small>{source.provider}{source.observedAt && ' · ' + source.observedAt}</small>
        <p>{source.description}</p>
      </div>;
    })}
  </details>;
}

function TidalModel({ phase, onPhase }: { phase: number; onPhase: (value: number) => void }) {
  const state = ioTidalState(phase / 100);
  const cx = 145, cy = 109, radius = 96;
  const ix = cx + radius * state.orbitX, iy = cy - radius * state.orbitY;
  const dx = state.facingX, dy = -state.facingY;
  const scale = 61, rx = scale * state.elongation, ry = scale * state.transverseScale;
  const roundedKm = Math.round(state.distanceKm / 100) * 100;
  const position = phase === 0 || phase === 100 ? '목성과 가장 가까워요.' : phase === 50 ? '목성과 가장 멀어요.' : '목성과의 거리가 달라져요.';
  return <div className="io-tide-content">
    <div className="io-tide-diagrams">
      <figure className="io-tide-figure">
        <figcaption><strong>목성을 도는 이오</strong><span>궤도 찌그러짐 확대</span></figcaption>
        <svg viewBox="0 0 290 230" role="img" aria-label="목성과 이오의 궤도 위치, 목성을 향하는 이오의 같은 표면">
          <defs>
            <radialGradient id="io-tide-jupiter" cx="35%" cy="27%" r="80%"><stop stopColor="#f1d4a3"/><stop offset="1" stopColor="#735240"/></radialGradient>
            <clipPath id="io-tide-jupiter-clip"><circle cx={cx} cy={cy} r="33"/></clipPath>
            <radialGradient id="io-tide-moon"><stop stopColor="#f7d785"/><stop offset="1" stopColor="#ad7839"/></radialGradient>
          </defs>
          <ellipse cx={cx - radius * IO_DRAW_ECCENTRICITY} cy={cy} rx={radius} ry={radius * Math.sqrt(1 - IO_DRAW_ECCENTRICITY ** 2)} fill="none" stroke="#526879" strokeWidth="1.5" strokeDasharray="3 5"/>
          <line x1={cx} y1={cy} x2={ix} y2={iy} stroke="#a5dce7" strokeWidth="1.2" strokeDasharray="3 3"/>
          <circle cx={cx} cy={cy} r="33" fill="url(#io-tide-jupiter)"/>
          <g clipPath="url(#io-tide-jupiter-clip)" opacity=".75">
            {[ -23, -12, 0, 10, 22 ].map((v, i) => <path key={v} d={`M ${cx-40} ${cy+v} Q ${cx} ${cy+v+6} ${cx+40} ${cy+v-2}`} fill="none" stroke={i % 2 ? '#9d634a' : '#e2b98b'} strokeWidth={i%2?6:8}/>)}
          </g>
          <text x={cx} y={cy+49} textAnchor="middle" fontSize="12" fill="#e8d4ba">목성</text>
          <circle cx={ix} cy={iy} r="12" fill="url(#io-tide-moon)" stroke="#e9d198" strokeWidth=".8"/>
          <circle cx={ix+dx*9} cy={iy+dy*9} r="2.8" fill="#261c15" stroke="#fff0c8" strokeWidth=".9"/>
          <text x={ix} y={iy>cy?iy-18:iy+26} textAnchor="middle" fontSize="11" fill="#ffe0a6">이오</text>
          <text x="145" y="222" textAnchor="middle" fontSize="10.5" fill="#a5c4ce">● 방향 표지 · 늘 대체로 목성을 향해요</text>
        </svg>
      </figure>
      <figure className="io-tide-figure">
        <figcaption><strong>이오의 반복되는 변형</strong><span>표면 변형 확대</span></figcaption>
        <svg viewBox="0 0 290 230" role="img" aria-label="구형 기준선과 목성 방향으로 길어진 이오의 윤곽">
          <defs>
            <radialGradient id="io-tide-interior"><stop stopColor="#d98c45" stopOpacity=".75"/><stop offset="1" stopColor="#5b422d" stopOpacity=".8"/></radialGradient>
          </defs>
          <text x="22" y="30" fontSize="11" fill="#e7d2ac">← 목성 쪽</text>
          <line x1={cx-95} y1={cy} x2={cx+95} y2={cy} stroke="#afbdca" strokeOpacity=".5" strokeDasharray="2 5"/>
          <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="url(#io-tide-interior)" stroke="#ffd191" strokeWidth="2"/>
          <circle cx={cx} cy={cy} r={scale} fill="none" stroke="#d6e0e7" strokeDasharray="4 4" strokeWidth="1.3"/>
          <circle cx={cx-rx+5} cy={cy} r="3" fill="#2d1f12" stroke="#ffeed0"/>
          <text x={cx} y={cy-6} textAnchor="middle" fill="#ffedcb" fontSize="12">암석의 변형</text>
          <text x={cx} y={cy+12} textAnchor="middle" fill="#ffedcb" fontSize="11">에너지 일부 → 내부 열</text>
          <line x1="50" x2="70" y1="196" y2="196" stroke="#d6e0e7" strokeDasharray="4 4"/>
          <text x="76" y="200" fill="#cbdce0" fontSize="11">점선 기준 구</text>
          <line x1="160" x2="180" y1="196" y2="196" stroke="#ffd191" strokeWidth="2"/>
          <text x="185" y="200" fill="#ffd191" fontSize="11">실선 윤곽</text>
          <text x={cx} y="222" textAnchor="middle" fill="#a5c4ce" fontSize="10.5">목성 방향으로 늘어나는 모형</text>
        </svg>
      </figure>
    </div>
    <div className="io-tide-range">
      <label htmlFor="io-volcano-orbit">공전 위치 <output htmlFor="io-volcano-orbit">{phase}%</output></label>
      <input id="io-volcano-orbit" data-testid="io-volcano-orbit" type="range" min="0" max="100" step="1" value={phase}
        onChange={event=>onPhase(Number(event.currentTarget.value))}/>
      <div className="io-tide-ticks"><span>0%</span><span>50%</span><span>100%</span></div>
    </div>
    <p className="io-tide-position">{position}</p>
    <dl className="io-tide-readings">
      <div><dt>모형 거리 약</dt><dd data-testid="io-volcano-distance" data-km={state.distanceKm}>{roundedKm.toLocaleString('ko-KR')} km</dd></div>
      <div><dt>확대 장축</dt><dd data-testid="io-volcano-elongation" data-scale={state.elongation}>{state.elongation.toFixed(2)} R</dd></div>
    </dl>
    <p className="io-tide-question">한 바퀴를 돌면서 암석에는 어떤 일이 반복됐나요?</p>
  </div>;
}

export function IoVolcanoPanel({ onExit, onJournal, onOpenJournal, onOpenRulebook, onOpenJovian, journalOpen=false, returnLabel='탐사 장비로 돌아가기', onSave, reducedMotion, forceFallback }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const observationRail = useRef<HTMLElement>(null);
  const tidalBody = useRef<HTMLDivElement>(null);
  const railScroll = useRef(0);
  const view = useRef<Renderer|null>(null);
  const mounted = useRef(false);
  const mountedMode = useRef<IoRenderMode>(forceFallback ? '2d' : 'webgl');
  const timeRef = useRef(0);
  const playingRef = useRef(false);
  const saveBusy = useRef(false);
  const scanTimer = useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const scanGeneration = useRef(0);
  const scanTarget = useRef<IoFeatureId|null>(null);
  const comparisonFrame = useRef<number|null>(null);
  const comparisonId = useRef<string|null>(null);
  if (comparisonId.current === null) comparisonId.current = newId();
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [channel, setChannel] = useState<IoView>('optical');
  const [displayMode, setDisplayMode] = useState<IoRenderMode>(mountedMode.current);
  const [markers, setMarkers] = useState<Marker[]>([]);
  const [renderReady, setRenderReady] = useState(false);
  const [feature, setFeature] = useState<IoFeatureId|null>(null);
  const [drafts, setDrafts] = useState<Drafts>({});
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tide, setTide] = useState(false);
  const [orbit, setOrbit] = useState(0);
  const [notice, setNotice] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const selected = feature === null ? undefined : drafts[feature];
  const locked = IO_TARGETS.some(target => drafts[target.id] !== undefined);
  const bothStored = IO_TARGETS.every(target => drafts[target.id] && drafts[target.id]?.status !== 'measured');

  const pause = useCallback(() => {
    playingRef.current = false;
    setPlaying(false);
  }, []);

  const seek = useCallback((next: number) => {
    timeRef.current = clampIoTime(next);
    setTime(timeRef.current);
  }, []);

  const cancelScan = useCallback((message?: string) => {
    scanGeneration.current++;
    if (scanTimer.current === undefined) return false;
    clearTimeout(scanTimer.current);
    scanTimer.current = undefined;
    scanTarget.current = null;
    setScanning(false);
    if (message) setNotice(message);
    return true;
  }, []);

  const readMarkers = useCallback(() => {
    if (!view.current) return;
    setRenderReady(view.current.ready);
    const next = IO_TARGETS.flatMap(({ id }) => {
      const point = view.current?.project(id);
      return point ? [{ id, ...point }] : [];
    });
    setMarkers(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
    if (scanTarget.current && !next.some(marker => marker.id === scanTarget.current)) cancelScan('표적이 가려져 스캔을 취소했어요.');
  }, [cancelScan]);

  useLayoutEffect(() => {
    mounted.current = true;
    heading.current?.focus({ preventScroll: true });
    return () => {
      mounted.current = false;
      scanGeneration.current++;
      clearTimeout(scanTimer.current);
      scanTimer.current = undefined;
    };
  }, []);

  useLayoutEffect(() => {
    if (!host.current) return;
    const renderer = createIoVolcanoRenderer(host.current, {
      forceFallback,
      onFallback: (isFallback) => {
        mountedMode.current = isFallback ? '2d' : 'webgl';
        setDisplayMode(mountedMode.current);
        if (isFallback) {
          pause();
          cancelScan('간소화 보기로 전환했어요. 스캔을 다시 시작할 수 있어요.');
        }
      },
      onLayout: readMarkers,
    });
    view.current = renderer;
    setRenderReady(renderer.ready);
    mountedMode.current = renderer.mode;
    setDisplayMode(renderer.mode);
    return () => {
      view.current = null;
      renderer.dispose();
    };
  }, [forceFallback, pause, cancelScan, readMarkers]);

  useLayoutEffect(() => {
    if (tide||journalOpen) return;
    view.current?.render({ plumeTimeSec: time, channel, playing });
    readMarkers();
  }, [time, channel, playing, tide, displayMode, renderReady, readMarkers, journalOpen]);

  useEffect(() => {
    if (!playing||journalOpen) return;
    let frame = 0;
    let previous: number | null = null;
    function tick(now: number) {
      if (!playingRef.current || document.hidden) {
        pause();
        return;
      }
      if (previous !== null) seek(timeRef.current + Math.max(0, (now - previous) / 1000));
      previous = now;
      if (timeRef.current >= IO_PLUME_SECONDS) pause();
      else frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, journalOpen, pause, seek]);

  useEffect(() => {
    function onVisibility() {
      if (document.hidden) {
        pause();
        cancelScan('스캔을 취소했어요. 같은 지점을 다시 스캔할 수 있어요.');
      }
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [pause, cancelScan]);

  function changeTime(next: number) {
    if (!view.current?.ready || comparisonFrame.current !== null || scanTimer.current !== undefined || saveBusy.current || tide) return;
    pause();
    seek(next);
  }

  function togglePlay() {
    if (!view.current?.ready || comparisonFrame.current !== null || scanTimer.current !== undefined || saveBusy.current || tide) return;
    if (playingRef.current) pause();
    else {
      if (timeRef.current >= IO_PLUME_SECONDS) seek(0);
      playingRef.current = true;
      setPlaying(true);
    }
  }

  function changeChannel(next: IoView) {
    if (saveBusy.current || tide) return;
    pause();
    if (channel !== next) {
      const cancelled = cancelScan('장비를 바꿔 스캔을 취소했어요.');
      setChannel(next);
      if (!cancelled) setNotice('');
    }
  }

  function selectTarget(next: IoFeatureId | null) {
    if (saveBusy.current || tide) return;
    const visible = next !== null && Boolean(view.current?.project(next));
    const target = visible ? next : null;
    const cancelled = target !== feature && cancelScan();
    setFeature(target);
    setNotice(target === null ? '지표의 열점 또는 대조 지형을 선택하세요.' : cancelled ? '표적을 바꿔 스캔을 취소했어요.' : '');
  }

  function selectFromScene(event: MouseEvent<HTMLDivElement>) {
    if (!view.current) return;
    selectTarget(view.current.hitTest(event.clientX, event.clientY));
  }

  function selectFromMarker(event: MouseEvent<HTMLButtonElement>, id: IoFeatureId) {
    event.stopPropagation();
    if (event.detail === 0) { selectTarget(id); return; }
    // Resolve overlapping 44 px targets by the closest visible marker.
    const rect = host.current?.getBoundingClientRect();
    if (!rect) return;
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    const nearest = markers.filter(marker => Math.abs(x-marker.x)<=22 && Math.abs(y-marker.y)<=22)
      .sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];
    selectTarget(nearest?.id ?? null);
  }

  function beginScan() {
    if (!view.current?.ready || channel !== 'thermal' || !feature || selected || saveBusy.current || scanTimer.current !== undefined || tide) return;
    if (!view.current?.project(feature)) {
      selectTarget(null);
      return;
    }
    pause();
    const sampledFeature = feature;
    const sampledTime = comparisonFrame.current ?? timeRef.current;
    const generation = ++scanGeneration.current;
    const renderMode = mountedMode.current;
    scanTarget.current = sampledFeature;
    setScanning(true);
    setNotice('스캔 중…');
    scanTimer.current = setTimeout(() => {
      if (!mounted.current || generation !== scanGeneration.current) return;
      scanTimer.current = undefined;
      scanTarget.current = null;
      setScanning(false);
      if (document.hidden) return;
      if (!view.current?.project(sampledFeature)) {
        setNotice('가려진 지점을 스캔할 수 없어요.');
        return;
      }
      if (comparisonFrame.current === null) comparisonFrame.current = sampledTime;
      const data: IoVolcanoMeasurement = {
        modelVersion: IO_MODEL_VERSION, comparisonId: comparisonId.current!, featureId: sampledFeature,
        plumeTimeSec: sampledTime, cameraPreset: IO_CAMERA_PRESET, renderMode,
      };
      const draft: Draft = { id: newId(), data, status: 'measured' };
      setDrafts(previous => previous[sampledFeature] ? previous : { ...previous, [sampledFeature]: draft });
      const target = ioTarget(sampledFeature);
      const result = target.name + ' · 상대 열 신호 ' + target.signal.toFixed(2);
      setNotice(result);
      setAnnouncement('측정 완료. ' + result);
    }, SCAN_MS.thermal);
  }

  async function save() {
    if (channel !== 'thermal' || !feature || !selected || selected.status !== 'measured' || saveBusy.current || scanTimer.current !== undefined) return;
    const sampledFeature = feature;
    const draft = selected;
    saveBusy.current = true;
    setSaving(true);
    setNotice('일지에 저장 중…');
    try {
      const outcome = await onSave(draft.data, draft.id);
      if (!mounted.current) return;
      const status = outcome.persistent ? 'saved' : 'session';
      const message = ioTarget(sampledFeature).name + ' · ' + (outcome.persistent ? '일지에 저장했어요.' : '이 세션에 보관됨. 일지에서 다시 저장할 수 있어요.');
      setDrafts(previous => ({ ...previous, [sampledFeature]: { ...draft, status } }));
      setNotice(message);
      setAnnouncement(message);
    } catch {
      if (mounted.current) {
        setNotice('저장하지 못했어요. 같은 측정값으로 다시 저장하세요.');
        setAnnouncement('저장하지 못했어요. 다시 시도하세요.');
      }
    } finally {
      saveBusy.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  function resetComparison() {
    if (!bothStored || saveBusy.current) return;
    cancelScan();
    pause();
    comparisonId.current = newId();
    comparisonFrame.current = null;
    setDrafts({});
    setFeature(null);
    setNotice('새 비교를 시작합니다.');
    setAnnouncement('');
  }

  function showTide() {
    if (saveBusy.current) return;
    pause();
    cancelScan();
    railScroll.current = observationRail.current?.scrollTop ?? 0;
    setOrbit(0);
    setTide(true);
  }

  useLayoutEffect(() => {
    if (tide && tidalBody.current) tidalBody.current.scrollTop = 0;
    else if (observationRail.current) observationRail.current.scrollTop = railScroll.current;
    heading.current?.focus({ preventScroll: true });
  }, [tide]);

  function exit() {
    if (saveBusy.current) return;
    pause();
    cancelScan();
    onExit();
  }

  function openJournal() {
    if (!bothStored || saveBusy.current) return;
    pause();
    cancelScan();
    onJournal();
  }

  const escapeLesson = useEffectEvent(() => {
    if (tide) setTide(false);
    else exit();
  });

  useLayoutEffect(() => {
    function trapKeys(event: KeyboardEvent) {
      const root = dialog.current;
      if (!root || (event.key !== 'Tab' && event.key !== 'Escape')) return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') {
        escapeLesson();
        return;
      }
      const focusable = Array.from(root.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), summary, a[href]'))
        .filter(element => {
          if (element.tabIndex < 0 || element.closest('[hidden],[inert]') || !element.getClientRects().length) return false;
          // Browsers can expose geometry for collapsed details children even
          // though those descendants are outside the keyboard focus order.
          const closed = element.closest('details:not([open])');
          return !closed || closed.querySelector(':scope > summary') === element;
        });
      if (!focusable.length) {
        heading.current?.focus({ preventScroll: true });
        return;
      }
      const active = document.activeElement as HTMLElement|null;
      const index = active ? focusable.indexOf(active) : -1;
      if (index >= 0) {
        const next = (index + (event.shiftKey ? -1 : 1) + focusable.length) % focusable.length;
        focusable[next].focus();
      } else {
        // A just-disabled scan/save button or the title can still own focus.
        // Move from its former DOM position and wrap at the boundaries.
        const candidates = event.shiftKey ? [...focusable].reverse() : focusable;
        const relative = event.shiftKey ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING;
        const next = active && root.contains(active) ? candidates.find(element => active.compareDocumentPosition(element) & relative) : undefined;
        (next ?? candidates[0]).focus();
      }
    }
    if (journalOpen) return;
    document.addEventListener('keydown', trapKeys, true);
    return () => document.removeEventListener('keydown', trapKeys, true);
  }, [journalOpen]);

  const nextTarget = IO_TARGETS.find(target=>!drafts[target.id])?.id ?? 'hotspot';
  const nextAction = tide?'return':bothStored?'journal':channel==='optical'?(time===0&&!playing?'play':'thermal'):
    !feature||selected?.status==='saved'||selected?.status==='session'?nextTarget:selected?.status==='measured'?'save':'scan';
  const priority=(action:string)=>nextAction===action?'io-volcano-primary':undefined;
  const recordedCount=IO_TARGETS.filter(target=>drafts[target.id] && drafts[target.id]?.status!=='measured').length;
  const timelineDisabled = !renderReady || locked || scanning || saving;
  return <section ref={dialog} role="dialog" aria-modal="true" aria-labelledby="io-volcano-title" className="io-volcano-panel" data-testid="io-volcano-panel"
      data-time={time} data-channel={channel} data-view={displayMode} data-tide={String(tide)} data-locked={String(locked)} data-feature={feature??''}
      data-scanning={String(scanning)} data-ready={String(renderReady)} data-reduced-motion={String(reducedMotion)} onKeyDown={event=>event.stopPropagation()} onKeyUp={event=>event.stopPropagation()}>
    <header className="io-volcano-header">
      <h2 id="io-volcano-title" ref={heading} tabIndex={-1}>{tide ? '이오의 조석 가열' : '이오 화산 분출 관측'}</h2>
      <span>{tide ? '조석 가열 · 원리 모형' : '여러 관측을 참고한 재현'}</span>
      <div className="rulebook-lesson-actions">{onOpenRulebook&&<button type="button" data-rulebook-entry data-testid="io-rulebook-open" aria-haspopup="dialog" disabled={saving||scanning} onClick={event=>onOpenRulebook(event.currentTarget)}>롤북</button>}<button type="button" data-testid={tide?'io-volcano-tide-exit':'io-volcano-exit'} className="io-volcano-return" disabled={saving} onClick={exit}>{returnLabel}</button></div>
      {!tide && displayMode === '2d' && <span className="io-volcano-fallback">간소화 보기</span>}
    </header>
    <div className="io-volcano-observation" hidden={tide}>
      <div className="io-volcano-stage">
        <div className="io-volcano-scene" ref={host} data-testid="io-volcano-scene" onClick={selectFromScene}
          role="group" aria-label={channel === 'optical' ? '가시광: 노란 평원과 붉은 퇴적 지형 위로 솟는 분출물' : '열화상: 어두운 지표에서 드러난 용암 가장자리와 주변 지형'}>
          {!renderReady && <div className="io-volcano-loading" role="status">이오의 관측 지형을 준비하고 있어요.</div>}
          <span className="io-volcano-channel-badge">{channel === 'optical' ? '가시광' : '열화상'}</span>
          {markers.map(marker => <button key={marker.id} type="button" tabIndex={-1} data-testid={'io-volcano-marker-'+marker.id}
            className={'io-volcano-marker io-volcano-marker-'+marker.id} aria-label={ioTarget(marker.id).name} aria-pressed={feature===marker.id}
            style={{ left: marker.x, top: marker.y }} disabled={saving} onClick={event=>selectFromMarker(event, marker.id)}><i aria-hidden="true"/></button>)}
        </div>
        <div className="io-volcano-caption">
          {channel === 'thermal' ? <div className="io-volcano-legend">
            <span>상대 열 신호</span>
            <div><img src="/exploration/textures/thermal_relative_lut.png" alt="" width={256} height={16}/><span>0 낮음</span><span>1 높음</span></div>
            <small>수업용 상대값 · 실제 온도 측정값 아님</small>
          </div> : <p>중심에서 솟는 입자와 우산 가장자리에서 떨어지는 입자를 따라가 보세요.</p>}
        </div>
      </div>
      <aside ref={observationRail} className="io-volcano-rail" aria-label="이오 관측 조작">
        <p className="io-volcano-lock">가시광 분출 · 열화상 표적 {recordedCount}/2 기록</p>
        <div className="io-volcano-modes lc-mode" data-channel={channel} onKeyDown={e=>{
          if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)||!renderReady||saving)return;
          e.preventDefault();e.stopPropagation();
          const next=e.key==='Home'?'optical':e.key==='End'?'thermal':channel==='optical'?'thermal':'optical';
          changeChannel(next);e.currentTarget.querySelector<HTMLButtonElement>('[data-testid="io-volcano-'+next+'"]')?.focus();
        }} role="group" aria-label="영상 방식">
          <button type="button" data-testid="io-volcano-optical" aria-pressed={channel==='optical'} onClick={()=>changeChannel('optical')} disabled={!renderReady||saving}>가시광</button>
          <button type="button" data-testid="io-volcano-thermal" className={priority('thermal')} aria-pressed={channel==='thermal'} onClick={()=>changeChannel('thermal')} disabled={!renderReady||saving}>열화상으로 보기</button>
        </div>
        <button data-testid="io-volcano-play" className={priority('play')} type="button" aria-pressed={playing} disabled={timelineDisabled} onClick={togglePlay}>
          {playing?'일시정지':time>=IO_PLUME_SECONDS?'분출 다시 재생':'분출 재생'}
        </button>
        <button data-testid="io-volcano-keyframe" type="button" disabled={timelineDisabled} onClick={()=>changeTime(IO_PLUME_KEY_FRAME)}>우산이 펼쳐진 순간</button>
        <div className="io-volcano-range">
          <label htmlFor="io-volcano-time">재생 시각 <output aria-live="off" htmlFor="io-volcano-time">{time.toFixed(1)}초</output></label>
          <input id="io-volcano-time" data-testid="io-volcano-time" type="range" min="0" max={IO_PLUME_SECONDS} step="0.1" value={time}
            disabled={timelineDisabled} aria-valuetext={time.toFixed(1)+'초'} onChange={event=>changeTime(Number(event.currentTarget.value))} onPointerDown={pause}/>
        </div>
        {locked && <p className="io-volcano-lock">두 지점을 같은 순간에 비교하고 있어요.</p>}
        <div className="io-volcano-targets">
          <h3>표적과 관측값</h3>
          {IO_TARGETS.map(target => {
            const draft = drafts[target.id];
            const status = draft?.status ?? 'unobserved';
            return <div key={target.id} data-testid={'io-volcano-result-'+target.id} data-status={status} className="io-volcano-target-row">
              <button type="button" data-testid={'io-volcano-'+target.id} className={priority(target.id)} aria-pressed={feature===target.id} disabled={!renderReady||saving} onClick={()=>selectTarget(target.id)}>{target.id==='hotspot'?'○':'□'} {target.name}</button>
              <div><span>{statusNames[status]}</span>{draft && <strong>{target.signal.toFixed(2)}</strong>}</div>
            </div>;
          })}
        </div>
        <button type="button" data-testid="io-volcano-scan" className={priority('scan')} disabled={!renderReady||channel!=='thermal'||feature===null||Boolean(selected)||scanning||saving} onClick={beginScan}>
          {scanning ? '열 신호 측정 중…' : '열 신호 측정'}
        </button>
        <button type="button" data-testid="io-volcano-save" className={priority('save')} disabled={channel!=='thermal'||selected?.status!=='measured'||scanning||saving} onClick={()=>void save()}>{saving?'저장 중…':'이 지점 기록 저장'}</button>
        <p className="io-volcano-notice">{notice || (channel==='optical'?'열화상으로 바꿔 두 지표를 비교해 보세요.':'열점이나 대조 지형을 선택하고 스캔하세요.')}</p>
        <button type="button" data-testid="io-volcano-tide" disabled={saving} onClick={showTide}>왜 이렇게 뜨거울까?</button>
        <button type="button" data-testid="io-volcano-journal" className={priority('journal')} disabled={!bothStored||saving} onClick={openJournal}>일지에서 두 지점 비교</button>
        {bothStored && <button type="button" data-testid="io-volcano-new-comparison" disabled={saving} onClick={resetComparison}>새 비교</button>}
        {onOpenJournal&&<button type="button" data-testid="io-volcano-open-journal" disabled={saving||scanning} onClick={onOpenJournal}>관측일지 열기</button>}
        <SourcesPanel/>
      </aside>
    </div>
    {tide && <div ref={tidalBody} className="io-tide-body">
      <TidalModel phase={orbit} onPhase={setOrbit}/>
      <aside className="io-volcano-rail io-tide-rail">
        <p>가니메데가 한 바퀴 도는 동안 유로파는 약 두 바퀴, 이오는 약 네 바퀴 돌아요.</p>
        <p>이 규칙적인 중력 작용으로 이오의 궤도는 조금 찌그러져 있어요. 목성과의 거리가 달라지면 이오의 양쪽을 잡아당기는 힘의 차이도 변해요.</p>
        <p>암석이 반복해서 변형되며 에너지 일부가 내부의 열이 되고, 화산 활동을 이어가게 해요.</p>
        <p className="io-tide-note">궤도와 표면은 변형을 보기 쉽게 확대했어요. 공전 위치와 개별 분출 시각은 독립된 모형이에요.</p>
        {onOpenJovian&&<button type="button" data-testid="io-tide-open-jovian" onClick={event=>onOpenJovian(event.currentTarget)}>세 위성의 박자 보기</button>}
        <button type="button" data-testid="io-volcano-return" className="io-volcano-primary" onClick={()=>setTide(false)}>분출 관측으로</button>
        {onOpenJournal&&<button type="button" data-testid="io-tide-open-journal" onClick={onOpenJournal}>관측일지 열기</button>}
        <SourcesPanel tidal/>
      </aside>
    </div>}
    <div className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
  </section>;
}
