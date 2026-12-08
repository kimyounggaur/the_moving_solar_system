import React, { useEffect, useRef, useState } from 'react';
import { JUPITER_A_AU, jupiterLongitudeDeg, trojanCampOffsetDeg, trojanDistribution, trojanPosition } from '../asteroid-belt.js';
import { advanceYears, buildBeltTrojans } from './asteroidBelt';
import { BELT_TEXT } from './asteroid-belt-texts';
import type { BeltLessonProps } from './asteroid-belt-routing';
import { BeltCaseCards } from './BeltCaseCards';

const POINTS = trojanDistribution();
const FIXED_STOPS = [2.97, 5.93, 8.90, 11.86];
const ROTATING_STOPS = [147.84];
const FIXED_STEPS = [0, 2.97, 5.93, 8.90];
const ROTATING_STEPS = [0, 36.96, 73.92, 110.88];
const T = BELT_TEXT.trojans;
const roundYear = (years: number) => Math.round(years * 100) / 100;
const wrap = (deg: number) => ((deg % 360) + 360) % 360;

function polar(radius: number, angleDeg: number) {
  const theta = angleDeg * Math.PI / 180;
  return { x: 180 + radius * Math.cos(theta), y: 180 - radius * Math.sin(theta) };
}

function pointAt(index: number, years: number, rotating: boolean) {
  const sample = trojanPosition(POINTS[index], years);
  return polar(sample.radiusAU * 30, rotating ? sample.offsetDeg : sample.lonDeg);
}

function TrojanChart({years, rotating, triangle, following, traceStart}: {
  years:number; rotating:boolean; triangle:boolean; following:boolean; traceStart:number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const jupiterAngle = jupiterLongitudeDeg(years);
  const displayAngle = rotating ? 0 : jupiterAngle;
  const jupiter = polar(JUPITER_A_AU * 30, displayAngle);
  const ahead = polar(JUPITER_A_AU * 30, displayAngle + 60);
  const behind = polar(JUPITER_A_AU * 30, displayAngle - 60);
  const l4Label = polar(174, displayAngle + 60);
  const l5Label = polar(174, displayAngle - 60);
  const followed = pointAt(144, years, rotating);
  const trace = rotating && following && years > traceStart ? Array.from({length: 97}, (_, index) => {
    const position = pointAt(144, traceStart + (years - traceStart) * index / 96, true);
    return `${position.x.toFixed(2)},${position.y.toFixed(2)}`;
  }).join(' ') : '';

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, 360, 360);
    context.fillStyle = '#cdbb9d';
    for (const point of POINTS) {
      const position = trojanPosition(point, years);
      const p = polar(position.radiusAU * 30, rotating ? position.offsetDeg : position.lonDeg);
      context.fillRect(p.x - 1, p.y - 1, 2, 2);
    }
  }, [years, rotating]);

  return <div className="belt-map-chart" style={{position:'relative', aspectRatio:'1 / 1', width:'100%'}}>
    <canvas ref={canvas} width={360} height={360} aria-hidden="true" style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'}}/>
    <svg className="belt-chart" viewBox="0 0 360 360" role="img" aria-label={rotating ? T.captionRotating : T.captionFixed}
      style={{position:'relative',display:'block',width:'100%',height:'100%'}}>
      <circle cx={180} cy={180} r={79.5} stroke="#cdbb9d" strokeWidth={33} opacity={0.1} fill="none"/>
      <circle cx={180} cy={180} r={45.6} stroke="#c1583a" opacity={0.6} fill="none"/>
      <circle cx={180} cy={180} r={JUPITER_A_AU * 30} stroke="#c9a36b" strokeWidth={1.2} fill="none"/>
      <circle cx={180} cy={180} r={4} fill="#ffd27a"/>
      <circle cx={jupiter.x} cy={jupiter.y} r={6} fill="#c9a36b"/>
      <text fill="#dce8f5" fontSize={11} x={jupiter.x > 270 ? jupiter.x-9 : jupiter.x+9} y={jupiter.y - 9} textAnchor={jupiter.x > 270 ? 'end':'start'}>목성</text>
      <text fill="#cdbb9d" fontSize={10} textAnchor="middle" x={180} y={272}>소행성대</text>
      {[{p:l4Label,label:T.labels[1]},{p:l5Label,label:T.labels[2]}].map(({p,label}) =>
        <text key={label} fill="#e0d3bb" fontSize={10} textAnchor="middle" x={Math.max(37,Math.min(323,p.x))} y={Math.max(13,Math.min(352,p.y))}>{label}</text>)}
      {triangle && <g stroke="#7fd1ff" fill="none" strokeWidth={1}>
        <path d={`M180 180 L${jupiter.x} ${jupiter.y} L${ahead.x} ${ahead.y} Z`}/>
        <path d={`M180 180 L${behind.x} ${behind.y} L${jupiter.x} ${jupiter.y}`} strokeDasharray="4 4"/>
        {[[{x:180,y:180},jupiter],[jupiter,ahead],[ahead,{x:180,y:180}]].map(([a,b], index) =>
          <text key={index} x={(a.x+b.x)/2} y={(a.y+b.y)/2-5} stroke="none" fill="#7fd1ff" fontSize={10} textAnchor="middle">5.20 AU</text>)}
      </g>}
      {following && <g fill="none" stroke="#ff8fa3">
        {trace && <polyline points={trace} strokeWidth={1.5} opacity={0.8}/>}
        <circle cx={followed.x} cy={followed.y} r={4} strokeWidth={1.5}/>
      </g>}
      {rotating && <g fill="#a5b6cb">
        <text x={10} y={17} fontSize={9}>먼 별의 방향</text>
        <g transform={`rotate(${jupiterAngle} 31 39)`} stroke="#a5b6cb" strokeWidth={1.5} fill="none">
          <path d="M31 39 L50 39 M45 35 L50 39 L45 43"/>
        </g>
      </g>}
    </svg>
  </div>;
}

export function BeltTrojansView({ reduced, suspended, busy, onRecord }: BeltLessonProps) {
  const [frame, setFrame] = useState<'fixed' | 'rotating'>('fixed');
  const [years, setYears] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [triangle, setTriangle] = useState(false);
  const [following, setFollowing] = useState(false);
  const [traceStart, setTraceStart] = useState(0);
  const time = useRef(0);
  const rotating = frame === 'rotating';
  const stops = rotating ? ROTATING_STOPS : FIXED_STOPS;
  const steps = rotating ? ROTATING_STEPS : FIXED_STEPS;
  const labels = rotating ? T.stepsRotating : T.stepsFixed;
  const jupiter = wrap(jupiterLongitudeDeg(years));
  const offset = trojanCampOffsetDeg(POINTS, years,'l4');
  const camp = wrap(jupiter + offset);

  function seek(next: number) {
    setPlaying(false);
    if (next < time.current) setTraceStart(0);
    time.current = next;
    setYears(next);
  }
  function changeFrame(next: 'fixed' | 'rotating') {
    if (next !== frame) {
      setFrame(next);
      seek(0);
      setTraceStart(0);
    }
  }
  function togglePlay() {
    if (playing) { seek(roundYear(time.current)); return; }
    if (time.current >= stops[stops.length-1] - 1e-9) seek(0);
    setPlaying(true);
  }
  useEffect(() => {
    if (reduced || suspended) {
      const rounded = roundYear(time.current);
      time.current = rounded;
      setYears(rounded);
      setPlaying(false);
    }
  },[reduced,suspended]);
  useEffect(() => {
    if (!playing || reduced || suspended) return;
    let animation = 0;
    let previous = performance.now();
    const pause = () => {
      if (!document.hidden) return;
      cancelAnimationFrame(animation);
      time.current = roundYear(time.current);
      setYears(time.current);
      setPlaying(false);
    };
    const tick = (now: number) => {
      if (document.hidden) { pause(); return; }
      const next = advanceYears(time.current, Math.min(0.1,(now-previous)/1000), rotating?5:1, stops);
      time.current = next.years;
      previous = now;
      setYears(next.years);
      if (next.done) setPlaying(false);
      else animation = requestAnimationFrame(tick);
    };
    animation = requestAnimationFrame(tick);
    document.addEventListener('visibilitychange',pause);
    return () => {cancelAnimationFrame(animation); document.removeEventListener('visibilitychange',pause);};
  }, [playing, reduced, suspended, rotating, stops]);

  async function record() {
    if (busy || playing || suspended) return;
    const data = buildBeltTrojans(frame, roundYear(years));
    if (data) await onRecord(data);
  }

  return <div data-testid="belt-trojans" data-frame={frame} data-years={years.toFixed(2)} data-jupiter={jupiter.toFixed(1)} data-offset={offset.toFixed(1)} className="belt-layout">
    <section className="belt-card">
      <div className="belt-controls" aria-label="트로이 무리 지도 보기">
        <button type="button" aria-pressed={!rotating} disabled={busy} onClick={()=>changeFrame('fixed')}>{T.fixed}</button>
        <button type="button" aria-pressed={rotating} disabled={busy} onClick={()=>changeFrame('rotating')}>{T.rotating}</button>
        <button type="button" aria-pressed={triangle} onClick={()=>setTriangle(value=>!value)}>{T.triangle}</button>
        <button type="button" aria-pressed={following} onClick={()=>{setTraceStart(time.current); setFollowing(value=>!value);}}>{T.follow}</button>
      </div>
      <TrojanChart years={years} rotating={rotating} triangle={triangle} following={following} traceStart={traceStart}/>
      <p className="belt-caption">{rotating ? T.captionRotating : T.captionFixed}</p>
      <div className="belt-controls">
        {!reduced && <button type="button" disabled={busy || suspended} onClick={togglePlay}>{playing?'정지':'재생'}</button>}
        {steps.map((step,index)=><button type="button" key={step} aria-pressed={!playing&&Math.abs(step-years)<0.005} disabled={busy} onClick={()=>seek(step)}>{labels[index]}</button>)}
      </div>
      <p className="belt-caption" aria-live="off">{rotating ? T.clockRotating(years.toFixed(1)) : T.clockFixed(years.toFixed(1))}</p>
      <p className="belt-readout" aria-live={playing?'off':'polite'}>{T.read(jupiter.toFixed(1),camp.toFixed(1),offset.toFixed(1))}</p>
      <div className="belt-controls"><button type="button" disabled={playing||busy||suspended} onClick={()=>void record()}>기록</button></div>
      <p className="belt-caption">{T.recordHint}</p>
      {following && <p>{T.followNote}</p>}
    </section>
    <div className="belt-stack">
      <section className="belt-card"><h3>{T.cardTitle}</h3><p>{T.cardBody}</p><ul>{T.cardRows.map(row=><li key={row}>{row}</li>)}</ul></section>
      <BeltCaseCards view="trojans"/>
      <details className="belt-card"><summary>과학 설명</summary>{T.science.map(line=><p key={line}>{line}</p>)}</details>
    </div>
  </div>;
}
