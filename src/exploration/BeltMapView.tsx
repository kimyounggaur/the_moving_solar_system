import { useEffect, useMemo, useState } from 'react';
import { beltDistribution, lineAngles, LINE_AU, massShares, nearestExpectedKm } from '../asteroid-belt.js';
import { BeltOrbitGuide, BeltPlot, beltPolar } from './asteroidBeltSvg';
import { advanceYears, BELT_MAP_SCALE, BELT_MAP_YEARS_MAX, buildBeltCrossing, formatManKm, type BeltCrossing } from './asteroidBelt';
import { BELT_TEXT } from './asteroid-belt-texts';
import type { BeltLessonProps } from './asteroid-belt-routing';

const T = BELT_TEXT.map;
const F = BELT_TEXT.frame;
const steps = [1, BELT_MAP_YEARS_MAX];
const scale = BELT_MAP_SCALE;
const startX = 180 + 2.1 * scale;
const endX = 180 + 3.2 * scale;
const hundredth = (value: number) => Math.round(value * 100) / 100;

function CrossingStrip() {
  return <figure>
    <svg viewBox="0 0 320 56" className="belt-strip" role="img" aria-label="우주선의 길과 지구–달 거리 안쪽으로 지나는 세 소행성의 모형">
      <rect x="0" y="20.3" width="320" height="15.4" fill="#2c3c4b"/>
      <line x1="0" y1="28" x2="320" y2="28" stroke="#ff8fa3" strokeWidth="1.5"/>
      {[70,186,259].map((x,i) => <circle key={x} cx={x} cy={28 + (i === 1 ? 1 : -1) * nearestExpectedKm(1.5e6, i + 1) / 1e6 * 20} r="2.8" fill="#e3cfb1"/>)}
      <text x="4" y="12">{T.stripPath}</text><text x="4" y="52">{T.stripBand}</text>
    </svg>
    <figcaption>{T.stripCaption}</figcaption>
  </figure>;
}

function MapFacts() {
  const mass = massShares();
  const bars = [
    [T.massBars[0],1], [T.massBars[1],mass.beltOverMoon], [T.massBars[2],mass.ceresOverMoon], [T.massBars[3],mass.vestaOverMoon],
  ] as const;
  return <>
    <section className="belt-card">
      <h2>{T.spacingTitle}</h2>
      <strong className="belt-big-number">{T.spacingBig}</strong>
      <p>{T.spacingSub}</p>
      <p>{T.spacingRange}</p>
      <p>{T.spacingMap}</p>
      <p>{T.spacingOther}</p>
      <p>{T.spacingAssumption}</p>
    </section>
    <section className="belt-card">
      <h2>{T.massTitle}</h2>
      <div className="belt-stack">
        {bars.map(([label, fraction]) => <div key={label}><span>{label}</span><div className="belt-bar-track" aria-hidden="true"><div style={{width: (fraction * 100) + '%'}}/></div></div>)}
      </div>
      <p>{T.massNote}</p>
    </section>
  </>;
}

export function BeltMapView({ reduced, suspended, busy, onRecord }: BeltLessonProps) {
  const [side, setSide] = useState(false);
  const [view, setView] = useState<BeltCrossing['view']>('exaggerated');
  const [count, setCount] = useState<720 | 1440>(() => matchMedia('(max-width:600px)').matches ? 720 : 1440);
  const [years, setYears] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [lineup, setLineup] = useState(false);
  const [crossProgress, setCrossProgress] = useState<number | null>(null);
  const [result, setResult] = useState<BeltCrossing | null>(null);
  const [recorded, setRecorded] = useState(false);
  const points = useMemo(() => beltDistribution({ count }), [count]);
  const shownCount = view === 'true' ? 0 : points.filter(point => point.gap === null).length;
  const crossing = crossProgress !== null;
  const locked = busy || crossing;
  const angles = useMemo(() => lineup ? lineAngles(years) : [], [lineup, years]);
  const linePoints = LINE_AU.map((a, index) => beltPolar(a, angles[index] ?? 0, scale));
  const lineText = years === 0 ? T.lineStart : years === BELT_MAP_YEARS_MAX ? T.lineLap(Math.round(angles.at(-1) ?? 0))
    : T.lineRead(Math.round(angles[0] ?? 0), Math.round(angles.at(-1) ?? 0), Math.round((angles[0] ?? 0) - (angles.at(-1) ?? 0)));

  function clearResult() { setResult(null); setRecorded(false); }
  function pause() { setPlaying(false); setYears(old => hundredth(old)); }
  function step(time: number) { pause(); setYears(time); clearResult(); }
  function togglePlay() {
    if (playing) { pause(); return; }
    clearResult();
    if (years >= BELT_MAP_YEARS_MAX) setYears(0);
    setPlaying(true);
  }
  function finishCross(time: number) {
    setCrossProgress(null);
    setResult(buildBeltCrossing(view, hundredth(time), count));
  }
  function startCross() {
    const time = hundredth(years);
    pause(); clearResult();
    if (reduced) { finishCross(time); return; }
    setCrossProgress(0);
  }
  useEffect(() => {
    if (!playing || suspended || reduced || crossing) return;
    let raf = 0, last = performance.now();
    let clock = years;
    function tick(now: number) {
      const next = advanceYears(clock, Math.min(.1, Math.max(0, (now-last)/1000)), .1, steps);
      last = now; clock = next.years; setYears(clock);
      if (next.done) { setPlaying(false); return; }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // The clock is captured once and updated locally for this playback.
  }, [playing, suspended, reduced, crossing]);
  useEffect(() => {
    if (!crossing || suspended) return;
    if (reduced) { finishCross(years); return; }
    let raf = 0, last = performance.now(), elapsed = (crossProgress ?? 0)*6;
    function tick(now: number) {
      elapsed += Math.min(.1, Math.max(0, (now-last)/1000));
      last = now;
      if (elapsed >= 6) { finishCross(years); return; }
      setCrossProgress(elapsed/6);
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [crossing, suspended, reduced, view, count, years]);
  useEffect(() => {
    function stop() { if (document.hidden) { pause(); setCrossProgress(null); } }
    document.addEventListener('visibilitychange', stop);
    return () => document.removeEventListener('visibilitychange', stop);
  }, []);
  useEffect(() => { if (suspended || reduced) pause(); if (suspended) setCrossProgress(null); }, [suspended, reduced]);

  const caption = view === 'true' ? T.captionTrue
    : side ? T.captionSide
      : T.captionTop;
  const pathX = startX + (endX-startX) * (crossProgress ?? (result ? 1 : 0));

  return <div className="belt-layout">
    <div className="belt-stack">
      <div className="belt-controls" aria-label="지도 보기">
        <button type="button" aria-pressed={!side} disabled={locked} onClick={() => {setSide(false);clearResult();}}>{T.top}</button>
        <button type="button" aria-pressed={side} disabled={locked} onClick={() => {setSide(true);clearResult();}}>{T.side}</button>
        <button type="button" aria-pressed={view==='exaggerated'} disabled={locked} onClick={() => {setView('exaggerated');clearResult();}}>{T.exaggerated}</button>
        <button type="button" aria-pressed={view==='true'} disabled={locked} onClick={() => {setView('true');clearResult();}}>{T.trueScale}</button>
        <button type="button" disabled={locked} onClick={() => {setCount(c => c===1440?720:1440);clearResult();}}>{count===1440?T.detailed:T.simple}</button>
      </div>
      <BeltPlot points={points} years={years} scale={scale} side={side} visible={view==='exaggerated'} data-testid="belt-chart"
        data-side={side?'side':'top'} data-scale={view} data-years={years.toFixed(2)} data-points={shownCount} data-lineup={lineup?'on':'off'}
        aria-label={`소행성대를 ${side?'옆에서':'위에서'} 본 지도. ${years.toFixed(2)}년째. ${lineup && !side ? lineText : caption}`}>
        <BeltOrbitGuide scale={scale} side={side}/>
        {!side && lineup && <g stroke="#7fd1ff" fill="#7fd1ff"><polyline points={linePoints.map(xy=>xy.join(',')).join(' ')} strokeWidth="1.5" fill="none"/>{linePoints.map(([x,y], i)=><circle key={i} cx={x} cy={y} r="3"/>)}</g>}
        {!side && <g><line x1={startX} y1="180" x2={endX} y2="180" stroke="#ff8fa3" strokeWidth="2"/><path d={`M${pathX+4} 180 L${pathX-4} 176 L${pathX-4} 184 Z`} fill="#fff"/></g>}
      </BeltPlot>
      <p className="belt-caption">{caption}</p>
      <div className="belt-controls" aria-label="지도 시계">
        {!reduced && <button type="button" disabled={locked} onClick={togglePlay}>{playing?F.pause:F.play}</button>}
        <button type="button" disabled={locked} onClick={() => step(0)}>{T.stepNow}</button>
        <button type="button" disabled={locked} onClick={() => step(1)}>{T.stepYear}</button>
        <button type="button" disabled={locked} onClick={() => step(BELT_MAP_YEARS_MAX)}>{T.stepLap}</button>
        <button type="button" disabled={locked || side} aria-pressed={lineup} onClick={() => {setLineup(!lineup); if(!lineup)step(0);}}>{T.lineup}</button>
      </div>
      <p className="belt-readout" role="status" aria-live={playing?'off':'polite'}>{T.clock(years.toFixed(2))}</p>
      {!side && lineup && <><p>{T.lineupHint}</p><p className="belt-readout" role="status" aria-live={playing?'off':'polite'}>{lineText}</p></>}
    </div>
    <div className="belt-stack">
      <section className="belt-card">
        <h2>소행성대는 정말 빽빽할까?</h2>
        <p>{T.recordHint}</p>
        <div className="belt-controls">
          <button type="button" disabled={side || locked} onClick={startCross}>{T.cross}</button>
          <button type="button" disabled={!result || recorded || busy || crossing || playing} onClick={async () => {if (result && await onRecord(result)) setRecorded(true);}}>{F.record}</button>
        </div>
        {side && <p>{T.crossSideOnly}</p>}
        {crossing && <p role="status">{T.crossing}</p>}
        {result && <section className="belt-result" data-testid="belt-cross-result">
          <h3>{T.resultTitle}</h3>
          <dl>
            <div><dt>{T.resultRows[0]}</dt><dd>{result.view==='true'?T.resultNoDots:result.dotsOnPath+'개'}</dd></div>
            <div><dt>{T.resultRows[1]}</dt><dd>{T.resultModel(Math.round(result.encounters))}</dd></div>
            <div><dt>{T.resultRows[2]}</dt><dd>{formatManKm(result.nearestKm)}</dd></div>
            <div><dt>{T.resultRows[3]}</dt><dd>{formatManKm(result.spacingKm)} (지구–달 거리의 7.6배)</dd></div>
          </dl>
          <p>{result.view==='true'?T.resultNoteTrue:T.resultNoteExaggerated}</p>
          <CrossingStrip/>
        </section>}
      </section>
      <MapFacts/>
    </div>
    <details className="belt-card belt-full-width"><summary>{F.science}</summary>
      {T.science.map(paragraph=><p key={paragraph}>{paragraph}</p>)}
    </details>
  </div>;
}
