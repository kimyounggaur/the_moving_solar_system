import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { marsSeasonSample, marsToday } from '../mars.js';
import type { Observation } from './types';
import {
  MARS_SOL_MIN, MARS_SOL_MAX, MARS_SOL_STEP, MARS_SEASON_STEPS,
  SEASON_WORDS, advanceMarsSol, buildMarsSeasonsMeasurement, marsEvidenceCount,
  marsGuide, marsSpoken, marsStatus, marsTip, marsValueRows,
  nextMarsStepSol, snapMarsSol, type MarsSeasonsView, type MarsSeasonsMeasurement,
} from './marsSeasons';
import { MARS_SEASONS_TEXT as T } from './mars-seasons-texts';
import { marsSeasonsOf } from './marsSeasonsComparison';
import { MarsOrbitDiagram, MarsSideDiagram, MarsSeasonStrips, marsFigureCaptions } from './marsSeasonsSvg';
import './marsSeasons.css';

export type MarsSeasonsPanelProps = {
  onExit: () => void;
  onSave: (data: MarsSeasonsMeasurement, id: string) => Promise<{ persistent: boolean }>;
  records: readonly Observation[];
  onJournal: () => void;
  onOpenJournal: () => void;
  onOpenRulebook?: (trigger: HTMLButtonElement) => void;
  journalOpen: boolean;
  returnLabel: string;
  reducedMotion: boolean;
  now?: number;
};

type SaveState = 'ready'|'saving'|'saved'|'session'|'failed';
const VIEWS = ['caps', 'length', 'earth'] as const;
const COMPACT_QUERY = '(max-width: 349px) and (orientation: portrait)';
const LABELS = {caps: T.viewCaps, length: T.viewLength, earth: T.viewEarth};

function initialToday(millis: number) {
  const year = new Date(millis).getFullYear();
  return year >= 1900 && year <= 2100 ? marsToday(millis) : null;
}

function recordId() {
  return globalThis.crypto?.randomUUID?.() ?? 'mars-seasons-' + Date.now() + '-' + Math.random().toString(36).slice(2);
}

function recordedMeasurements(records: readonly Observation[]) {
  return records.flatMap(record => {
    const value = marsSeasonsOf(record);
    return value ? [value] : [];
  });
}

export function MarsSeasonsPanel({
  onExit, onSave, records, onJournal, onOpenJournal, onOpenRulebook, journalOpen, returnLabel, reducedMotion, now,
}: MarsSeasonsPanelProps) {
  // This is a session snapshot; the classroom has its own sol clock.
  const [today] = useState(() => initialToday(now ?? Date.now()));
  const todaySol = today ? snapMarsSol(today.sol) : null;
  const [sol, setSol] = useState(todaySol ?? MARS_SOL_MIN);
  const solRef = useRef(sol);
  const dialog = useRef<HTMLElement>(null);
  const firstControl = useRef<HTMLButtonElement>(null);
  const playingRef = useRef(false);
  const busyRef = useRef(false);
  const mounted = useRef(false);
  const frame = useRef<number|null>(null);
  const retries = useRef(new Map<number, string>());
  const [view, setView] = useState<MarsSeasonsView>('caps');
  const [playing, setPlaying] = useState(false);
  const [explaining, setExplaining] = useState(false);
  const [viewAnnouncement, setViewAnnouncement] = useState('');
  const [saveState, setSaveState] = useState<SaveState>('ready');
  const [notice, setNotice] = useState('');
  const [sessionMeasurements, setSessionMeasurements] = useState<MarsSeasonsMeasurement[]>([]);
  const [compact, setCompact] = useState(() => window.matchMedia(COMPACT_QUERY).matches);
  const busy = saveState === 'saving';

  const setDate = useCallback((value: number) => {
    solRef.current = value;
    setSol(value);
  }, []);
  const stopPlayback = useCallback(() => {
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
    playingRef.current = false;
    setPlaying(false);
    setViewAnnouncement('');
    const rounded = snapMarsSol(solRef.current);
    setDate(rounded);
    return rounded;
  }, [setDate]);

  function seek(value: number) {
    stopPlayback();
    setDate(snapMarsSol(value));
    if (!busyRef.current) {
      setNotice('');
      setSaveState('ready');
    }
  }

  function changeView(next: MarsSeasonsView) {
    setView(next);
    // Deliberate view changes may be announced during replay without making
    // the continuously updating numerical status itself a live region.
    setViewAnnouncement(playingRef.current ? marsSpoken({
      ...marsSeasonSample(solRef.current), sol: solRef.current,
    }, next) : '');
  }

  function togglePlayback() {
    if (playingRef.current) {
      stopPlayback();
      return;
    }
    if (busyRef.current || journalOpen || reducedMotion) return;
    const start = solRef.current >= MARS_SOL_MAX ? MARS_SOL_MIN : solRef.current;
    const stop = nextMarsStepSol(start);
    setNotice('');
    setDate(start);
    playingRef.current = true;
    setPlaying(true);
    let last = performance.now();
    const tick = (timestamp: number) => {
      if (!playingRef.current) return;
      const next = advanceMarsSol(solRef.current, (timestamp - last) / 1000, stop);
      last = timestamp;
      setDate(next.sol);
      if (next.done) {
        playingRef.current = false;
        setPlaying(false);
        setViewAnnouncement('');
        frame.current = null;
        return;
      }
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }

  useLayoutEffect(() => {
    mounted.current = true;
    firstControl.current?.focus({ preventScroll: true });
    return () => {
      mounted.current = false;
      playingRef.current = false;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, []);

  useEffect(() => {
    const query = window.matchMedia(COMPACT_QUERY);
    const change = () => setCompact(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    if (journalOpen || reducedMotion) stopPlayback();
  }, [journalOpen, reducedMotion, stopPlayback]);
  useEffect(() => {
    const visibility = () => { if (document.hidden) stopPlayback(); };
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, [stopPlayback]);

  const journalMeasurements = useMemo(() => recordedMeasurements(records), [records]);
  // Remove temporary confirmations when the real journal catches up so that
  // a later deletion from the journal is reflected in the classroom as well.
  useEffect(() => {
    setSessionMeasurements(prior => {
      const remaining = prior.filter(value => !journalMeasurements.some(record => record.sol === value.sol));
      return remaining.length === prior.length ? prior : remaining;
    });
  }, [journalMeasurements, sessionMeasurements]);
  const recorded = useMemo(() => [
    ...journalMeasurements,
    ...sessionMeasurements.filter(value => !journalMeasurements.some(record => record.sol === value.sol)),
  ], [journalMeasurements, sessionMeasurements]);
  const evidence = marsEvidenceCount(recorded);

  async function save() {
    if (busyRef.current) return;
    const currentSol = stopPlayback();
    if (recorded.some(value => value.sol === currentSol)) {
      setNotice(T.noticeDuplicate);
      return;
    }
    const data = buildMarsSeasonsMeasurement(currentSol);
    if (!data) {
      setSaveState('failed');
      setNotice(T.noticeFailed);
      return;
    }
    // A retry of this same observation keeps its ID if a response was lost.
    const id = retries.current.get(currentSol) ?? recordId();
    retries.current.set(currentSol, id);
    busyRef.current = true;
    setSaveState('saving');
    setNotice('');
    try {
      const response = await onSave(data, id);
      retries.current.delete(currentSol);
      if (!mounted.current) return;
      const combined = [...recorded, data];
      setSessionMeasurements(prior => prior.some(value => value.sol === data.sol) ? prior : [...prior, data]);
      setSaveState(response.persistent ? 'saved' : 'session');
      setNotice(!response.persistent ? T.noticeSession : marsEvidenceCount(combined) === 2 ? T.noticeReady : combined.length === 1 ? T.noticeFirst : T.noticeMore);
    } catch {
      if (mounted.current) {
        setSaveState('failed');
        setNotice(T.noticeFailed);
      }
    } finally {
      busyRef.current = false;
    }
  }

  function mission() {
    if (busyRef.current) return;
    stopPlayback();
    if (evidence < 2) {
      setNotice(recorded.length < 2 ? T.noticeNeedTwo : T.noticeNeedContrast);
      return;
    }
    setNotice('');
    onJournal();
  }

  function openJournal() {
    stopPlayback();
    onOpenJournal();
  }

  function exit() {
    if (busyRef.current) return;
    stopPlayback();
    onExit();
  }

  const computed = marsSeasonSample(sol);
  // The right endpoint is physically the next equinox, but the slider continues
  // to display the chosen endpoint and may record it as a distinct sol.
  const sample = { ...computed, sol };
  const status = marsStatus(sample, view);
  const spoken = marsSpoken(sample, view);
  const todayText = today ? T.today(
    '북반구의 ' + SEASON_WORDS[today.season],
    new Intl.DateTimeFormat('ko-KR', {year:'numeric', month:'long', day:'numeric'}).format(today.next.millis),
    SEASON_WORDS[today.next.season],
  ) : '';
  const actions = <div className="mars-seasons-actions-wrap">
    <div className="mars-seasons-actions">
      <button type="button" className="mars-seasons-primary" data-testid="mars-seasons-record" disabled={busy} onClick={() => void save()}>{busy ? T.recordSaving : T.record}</button>
      <button type="button" className={evidence === 2 ? 'mars-seasons-primary' : undefined} data-testid="mars-seasons-mission" disabled={busy} onClick={mission}>{evidence === 2 ? T.mission : T.missionProgress(evidence)}</button>
      <button type="button" data-testid="mars-seasons-open-journal" onClick={openJournal}>{T.journal}</button>
      <button type="button" data-testid="mars-seasons-exit" disabled={busy} onClick={exit}>{returnLabel}</button>
    </div>
    <p className="mars-seasons-notice" data-testid="mars-seasons-save-status" data-state={saveState} role="status" aria-live="polite">{notice}</p>
  </div>;

  return <section ref={dialog} className="mars-seasons-panel" role="dialog" aria-modal="true" aria-label={T.title} tabIndex={-1}
    data-testid="mars-seasons-panel" data-view={view}
    data-sol={sol.toFixed(1)} data-ls={sample.ls.toFixed(4)} data-season={sample.seasonId}
    data-north={sample.northCapEdgeDeg.toFixed(4)} data-south={sample.southCapEdgeDeg.toFixed(4)}
    data-subsolar={sample.subsolarLatDeg.toFixed(4)} data-distance={sample.sunDistanceKm.toFixed(4)}
    data-today={todaySol?.toFixed(1) ?? ''} data-playing={String(playing)} data-records={recorded.length}
    onKeyDown={event => {
      if (journalOpen) return;
      event.stopPropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        exit();
        return;
      }
      if (event.key === 'Tab' && dialog.current) {
        const focusable = Array.from(dialog.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), summary, a[href]',
        )).filter(element => element.getClientRects().length > 0);
        const first = focusable[0], last = focusable[focusable.length - 1];
        const active = document.activeElement;
        if (event.shiftKey && (active === first || active === dialog.current) && last) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && active === last && first) {
          event.preventDefault();
          first.focus();
        }
      }
    }}
    onKeyUp={event => { if (!journalOpen) event.stopPropagation(); }}>
    <div className="mars-seasons-sr-only" aria-live="polite" aria-atomic="true">{viewAnnouncement}</div>
    <div className="mars-seasons-shell">
      <header className="mars-seasons-head">
        <h2>{T.title}<small>{T.badge} · {T.subtitle}</small></h2>
        <button ref={firstControl} type="button" data-testid="mars-seasons-explain" aria-controls="mars-seasons-science" aria-expanded={explaining} onClick={() => setExplaining(open => !open)}>{T.explain}</button>
        {onOpenRulebook && <button type="button" className="mars-seasons-rulebook" data-rulebook-entry data-testid="mars-seasons-rulebook-open" aria-haspopup="dialog" disabled={busy} onClick={event => { if (!busyRef.current) { stopPlayback(); onOpenRulebook(event.currentTarget); } }}>롤북</button>}
        <button type="button" className="mars-seasons-close" data-testid="mars-seasons-close" aria-label={returnLabel} disabled={busy} onClick={exit}>×</button>
      </header>
      <nav className="mars-seasons-views" aria-label="보기 고르기">
        {VIEWS.map(id => <button key={id} type="button" data-testid={'mars-seasons-view-' + id} aria-pressed={view === id} onClick={() => changeView(id)}>{LABELS[id]}</button>)}
      </nav>
      <div className="mars-seasons-lesson">
        <div className="mars-seasons-body">
          <div className="mars-seasons-intro">
            {todaySol !== null && <div className="mars-seasons-today-row">
              <p data-testid="mars-seasons-today">{todayText}</p>
              <button type="button" data-testid="mars-seasons-today-go" aria-pressed={Math.abs(sol - todaySol) < 1e-9} onClick={() => seek(todaySol)}>{T.todayGo}</button>
            </div>}
            <section className="mars-seasons-explain" id="mars-seasons-science" hidden={!explaining}>
              {T.science.map(paragraph => <p key={paragraph.title}><strong>{paragraph.title}</strong> {paragraph.text}</p>)}
            </section>
            <p className="mars-seasons-guide">{marsGuide(sample, view)}</p>
          </div>
          <figure className="mars-seasons-orbit-area">
            <div className="mars-seasons-orbit-wrap"><MarsOrbitDiagram sample={sample} view={view}/></div>
            <figcaption>{T.orbitCaption}</figcaption>
          </figure>
          <div className="mars-seasons-readout">
            <div className={'mars-seasons-aux' + (view !== 'caps' ? ' mars-seasons-aux-wide' : '')} data-testid="mars-seasons-aux">
              <figure>
                {view === 'caps' ? <MarsSideDiagram sample={sample}/> : <MarsSeasonStrips sample={sample} sol={sol} compareEarth={view === 'earth'}/>}
                <figcaption>{marsFigureCaptions[view]}</figcaption>
              </figure>
              <div className="mars-seasons-data">
                <dl className="mars-seasons-values">
                  {marsValueRows(sample, view).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                </dl>
                <p className="mars-seasons-tip">{marsTip(view)}</p>
              </div>
            </div>
            {view === 'caps' && <div className="mars-seasons-legend" aria-label="범례">
              <span><i className="mars-seasons-legend-frost"/>{T.legendFrost}</span>
              <span><i className="mars-seasons-legend-residual"/>{T.legendResidual}</span>
              <span><i className="mars-seasons-legend-sun"/>{T.legendSubsolar}</span>
              <span><i className="mars-seasons-legend-axis"/>{T.legendAxis}</span>
            </div>}
            <p className="mars-seasons-status" data-testid="mars-seasons-status" role="status" aria-live={playing ? 'off' : 'polite'} aria-atomic="true" aria-label={spoken}>{status}</p>
            {compact && actions}
          </div>
        </div>
        <footer className="mars-seasons-dock">
          <div className="mars-seasons-time">
            <output htmlFor="mars-seasons-sol">{sol.toFixed(1)}솔째</output>
            <input type="range" id="mars-seasons-sol" data-testid="mars-seasons-sol" min={MARS_SOL_MIN} max={MARS_SOL_MAX} step={MARS_SOL_STEP}
              value={sol} aria-label="북반구 춘분에서 센 솔" aria-valuetext={status}
              onPointerDown={() => stopPlayback()}
              onChange={event => seek(Number(event.currentTarget.value))}
              onKeyDown={event => {
                const current = snapMarsSol(solRef.current);
                const targets: Record<string, number> = {
                  ArrowRight: current + 1, ArrowUp: current + 1,
                  ArrowLeft: current - 1, ArrowDown: current - 1,
                  PageUp: current + 30, PageDown: current - 30,
                  Home: MARS_SOL_MIN, End: MARS_SOL_MAX,
                };
                if (Object.prototype.hasOwnProperty.call(targets, event.key)) {
                  event.preventDefault();
                  seek(targets[event.key]);
                }
              }}/>
            {reducedMotion ? <button type="button" data-testid="mars-seasons-next" disabled={busy} onClick={() => seek(solRef.current >= MARS_SOL_MAX ? MARS_SOL_MIN : nextMarsStepSol(solRef.current))}>{T.next}</button> :
              <button type="button" data-testid="mars-seasons-play" disabled={busy} aria-pressed={playing} onClick={togglePlayback}>{playing ? T.pause : sol >= MARS_SOL_MAX ? T.replay : T.play}</button>}
          </div>
          <div className="mars-seasons-steps" role="group" aria-label="장면 고르기">
            {MARS_SEASON_STEPS.map(step => <button type="button" key={step.id} data-testid={'mars-seasons-step-' + step.id} aria-pressed={Math.abs(sol - step.sol) < 1e-9} onClick={() => seek(step.sol)}>{step.label}</button>)}
          </div>
          {!compact && actions}
        </footer>
      </div>
    </div>
  </section>;
}
