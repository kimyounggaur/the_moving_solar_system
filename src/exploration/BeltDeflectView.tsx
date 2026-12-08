import React, { useEffect, useRef, useState } from 'react';
import {
  EARTH_MEAN_RADIUS_KM, MOON_DISTANCE_KM, aheadDeg, apophisCenterDistanceKm,
  dimorphosAngleDeg, dimorphosPeriodMin, geostationaryRadiusKm,
  lapsAhead, lapsInDays, orbitRadiusRatio,
} from '../asteroid-deflection.js';
import { buildBeltDeflect } from './asteroidBelt';
import { BELT_TEXT } from './asteroid-belt-texts';
import type { BeltLessonProps } from './asteroid-belt-routing';
import { BeltCaseCards } from './BeltCaseCards';

const T = BELT_TEXT.deflect;
type Animation = 'lap' | 'impact' | 'pass';
const STEPS = [0, 0, 24, 720];
const IMPACT_SECONDS = 1.2;
const PASS_SECONDS = 6.8;

function position(radius: number, angleDeg: number) {
  const radians = angleDeg * Math.PI / 180;
  return {x:180+radius*Math.cos(radians), y:180-radius*Math.sin(radians)};
}

function DimorphosChart({ impacted, hours, ghost, impactProgress }: {
  impacted:boolean; hours:number; ghost:boolean; impactProgress:number|null;
}) {
  const radius = impacted ? 110 * orbitRadiusRatio() : 110;
  const actual = position(radius, dimorphosAngleDeg(hours, impacted));
  const hypothetical = position(110, dimorphosAngleDeg(hours,false));
  const spacecraftY = actual.y + (1-(impactProgress ?? 0)) * 50;
  const bodyLabelX = actual.x > 245 ? actual.x - 8 : actual.x + 8;
  return <svg className="belt-chart" viewBox="0 0 360 360" role="img" aria-label={`${T.dimoCaption} ${impacted ? '충돌 뒤' : '충돌 전'}`}>
    <circle cx={180} cy={180} r={radius} fill="none" stroke="#5b6b85"/>
    {ghost && <circle cx={180} cy={180} r={110} fill="none" stroke="#a5b6cb" strokeDasharray="4 4" opacity={0.65}/>}
    <circle cx={180} cy={180} r={30} fill="#9a948c"/>
    <text x={180} y={224} textAnchor="middle" fontSize={10} fill="#dce8f5">{T.dimoLabels[0]}</text>
    {ghost && <g opacity={0.65} stroke="#a5b6cb" fill="none" strokeDasharray="3 2">
      <circle cx={hypothetical.x} cy={hypothetical.y} r={6.2} strokeWidth={1.5}/>
    </g>}
    <circle cx={actual.x} cy={actual.y} r={6.2} fill="#cdbb9d"/>
    <text x={bodyLabelX} y={actual.y-11} textAnchor={actual.x>245?'end':'start'} fontSize={10} fill="#e0d3bb">{T.dimoLabels[1]}</text>
    {impactProgress !== null && <g fill="#fff" aria-hidden="true">
      <path d={`M${actual.x} ${spacecraftY-4} l3 6 h-6 Z`}/>
      <text x={actual.x-8} y={spacecraftY} textAnchor="end" fontSize={10}>DART</text>
    </g>}
    {ghost && <text x={12} y={348} fill="#a5b6cb" fontSize={10}>점선 · {T.ghost}</text>}
  </svg>;
}

function ApophisChart({zoom, passProgress}: {zoom:'far'|'near'; passProgress:number}) {
  const centerDistance = apophisCenterDistanceKm();
  const geoRadius = geostationaryRadiusKm();
  const scale = zoom === 'far' ? 150 / MOON_DISTANCE_KM : 120 / geoRadius;
  const earthRadius = EARTH_MEAN_RADIUS_KM * scale;
  const stationaryRadius = geoRadius * scale;
  const moonRadius = MOON_DISTANCE_KM * scale;
  const nearestX = 180 + centerDistance * scale;
  const passY = passProgress < 3 ? 24 + 156 * passProgress/3 : passProgress <= 3.8 ? 180 : 180 + 156 * (passProgress-3.8)/3;
  return <svg className="belt-chart" viewBox="0 0 360 360" role="img" aria-label={T.apoCaption}>
    <circle cx={180} cy={180} r={moonRadius} fill="none" stroke="#a5b6cb"/>
    <circle cx={180} cy={180} r={stationaryRadius} fill="none" stroke="#7fd1ff" strokeDasharray="4 3"/>
    <circle cx={180} cy={180} r={earthRadius} fill="#4f8fd6"/>
    <text x={180} y={180+earthRadius+13} fontSize={10} textAnchor="middle" fill="#dce8f5">{T.apoLabels[0]}</text>
    <text x={180} y={180-stationaryRadius-8} fontSize={10} fill="#7fd1ff" textAnchor="middle">{T.apoLabels[1]}</text>
    {zoom==='far'? <text x={180} y={20} textAnchor="middle" fontSize={10} fill="#a5b6cb">{T.apoLabels[2]}</text> :
      <text x={14} y={19} fontSize={10} fill="#a5b6cb">달 궤도는 화면 밖에 있어요</text>}
    <line x1={nearestX} x2={nearestX} y1={24} y2={336} stroke="#ff8fa3" strokeWidth={1.5}/>
    <line x1={180} y1={180} x2={nearestX} y2={180} stroke="#ff8fa3" opacity={0.7} strokeDasharray="2 3"/>
    <circle cx={nearestX} cy={180} r={3} stroke="#ff8fa3" fill="none"/>
    <circle cx={nearestX} cy={passY} r={3} fill="#ff8fa3"/>
    <path d={`M${nearestX} 180 L${nearestX+10} 196 L340 196`} stroke="#ff8fa3" fill="none" opacity={0.75}/>
    <text x={345} y={210} textAnchor="end" fontSize={10} fill="#ffb7c9">지구 중심에서</text>
    <text x={345} y={223} textAnchor="end" fontSize={10} fill="#ffb7c9">약 3만 8천 km</text>
    <text x={14} y={348} fontSize={10} fill="#a5b6cb">1 px ≈ {Math.round(1/scale).toLocaleString('ko-KR')} km</text>
  </svg>;
}

export function BeltDeflectView({reduced,suspended,busy,onRecord}: BeltLessonProps) {
  const [tab,setTab] = useState<'dimo'|'apo'>('dimo');
  const [impacted,setImpacted] = useState(false);
  const [timedLaps,setTimedLaps] = useState(0);
  const [hours,setHours] = useState(0);
  const [ghost,setGhost] = useState(false);
  const [animation,setAnimation] = useState<Animation|null>(null);
  const [elapsed,setElapsed] = useState(0);
  const [zoom,setZoom] = useState<'far'|'near'>('far');
  const [passProgress,setPassProgress] = useState(3.4);
  const animationId = useRef(0);
  const period = dimorphosPeriodMin(impacted);
  const measureHours = period / 60;
  const disabled = busy || suspended;

  function cancelAnimation() {
    cancelAnimationFrame(animationId.current);
    setAnimation(null);
  }
  function completeLap() {
    setHours(measureHours);
    setTimedLaps(count=>Math.min(99,count+1));
    setAnimation(null);
  }
  function startLap() {
    if (disabled || animation) return;
    setHours(0);
    setElapsed(0);
    if (reduced) completeLap();
    else setAnimation('lap');
  }
  function finishImpact() {
    setImpacted(true);
    setHours(0);
    setTimedLaps(0);
    setAnimation(null);
  }
  function startImpact() {
    if (disabled || impacted || animation) return;
    setHours(0);
    setElapsed(0);
    if (reduced) finishImpact();
    else setAnimation('impact');
  }
  function chooseStep(index:number) {
    cancelAnimation();
    const nextImpacted = index !== 0;
    if (nextImpacted !== impacted) setTimedLaps(0);
    setImpacted(nextImpacted);
    setHours(STEPS[index]);
    setGhost(index >= 2);
  }
  function selectTab(next:'dimo'|'apo') {
    cancelAnimation();
    setTab(next);
  }
  function startPass() {
    if (disabled || animation) return;
    setElapsed(0);
    if (reduced) setPassProgress(3.4);
    else {setPassProgress(0);setAnimation('pass');}
  }
  useEffect(() => {
    if (!animation) return;
    if (suspended) { setAnimation(null); return; }
    // If motion preferences change while an experiment is running,
    // reach its equivalent static result rather than leave a partial measurement.
    if (reduced) {
      if (animation==='lap') completeLap();
      else if (animation==='impact') finishImpact();
      else { setPassProgress(3.4); setAnimation(null); }
      return;
    }
    let timer = 0;
    let previous = performance.now();
    let passed = 0;
    const limit = animation==='lap' ? measureHours : animation==='impact' ? IMPACT_SECONDS : PASS_SECONDS;
    const stopOnHidden = ()=>{
      if (document.hidden) {
        cancelAnimationFrame(timer);
        setAnimation(null);
      }
    };
    const tick=(now:number)=>{
      if (document.hidden) {stopOnHidden();return;}
      passed = Math.min(limit, passed + Math.min(.1, Math.max(0,(now-previous)/1000)));
      previous=now;
      if (animation==='lap') setHours(passed);
      else if (animation==='pass') setPassProgress(passed);
      else setElapsed(passed);
      if (passed >= limit) {
        if (animation==='lap') {setTimedLaps(count=>Math.min(99,count+1));setHours(measureHours);}
        if (animation==='impact') {setImpacted(true);setHours(0);setTimedLaps(0);}
        setAnimation(null);
      } else { timer=requestAnimationFrame(tick); animationId.current=timer; }
    };
    timer=requestAnimationFrame(tick);
    animationId.current=timer;
    document.addEventListener('visibilitychange',stopOnHidden);
    return()=>{cancelAnimationFrame(timer);document.removeEventListener('visibilitychange',stopOnHidden);};
  },[animation,measureHours,reduced,suspended]);

  async function record() {
    if(disabled || animation || timedLaps===0)return;
    const data=buildBeltDeflect(impacted,timedLaps);
    if(data) await onRecord(data);
  }
  const mins = Math.round(hours*60);
  const days=hours/24;
  let comparison: string=T.readSide;
  if (impacted && hours !== 0) comparison=hours < 48
    ? T.readDay(lapsInDays(days,true).toFixed(2),lapsInDays(days,false).toFixed(2),aheadDeg(days).toFixed(1))
    : T.readMonth(lapsInDays(days,true).toFixed(1),lapsInDays(days,false).toFixed(1),lapsAhead(days).toFixed(1));
  const phase=impacted ? hours===24?2:hours===720?3:hours===0?1:-1 : hours===0?0:-1;

  return <div className="belt-stack">
    <div className="belt-controls" role="group" aria-label="길 바꾸기 관측 대상">
      <button type="button" aria-pressed={tab==='dimo'} disabled={busy} onClick={()=>selectTab('dimo')}>{T.subTabs[0]}</button>
      <button type="button" aria-pressed={tab==='apo'} disabled={busy} onClick={()=>selectTab('apo')}>{T.subTabs[1]}</button>
    </div>
    <div className="belt-layout">
      {tab==='dimo' ? <section className="belt-card" data-testid="belt-dimorphos" data-impacted={String(impacted)} data-period={period} data-laps={timedLaps} data-hours={Number(hours.toFixed(3))} data-ahead={impacted?aheadDeg(days).toFixed(1):'0.0'}>
        <DimorphosChart impacted={impacted} hours={hours} ghost={ghost} impactProgress={animation==='impact'?elapsed/IMPACT_SECONDS:null}/>
        <p className="belt-caption">{T.dimoCaption}</p>
        <div className="belt-controls">
          <button type="button" disabled={disabled||animation!==null} onClick={startLap}>{T.timeLap}</button>
          <button type="button" disabled={disabled||animation!==null} onClick={impacted ? ()=>chooseStep(0) : startImpact}>{impacted?T.undo:T.impact}</button>
          <button type="button" aria-pressed={ghost} disabled={disabled} onClick={()=>setGhost(value=>!value)}>{T.ghost}</button>
        </div>
        <div className="belt-controls">{T.steps.map((label,index)=><button type="button" key={label} aria-pressed={phase===index} disabled={disabled} onClick={()=>chooseStep(index)}>{label}</button>)}</div>
        <p className="belt-caption">{T.clock(Math.floor(mins/60),String(mins%60).padStart(2,'0'))}</p>
        {timedLaps>0 && <p className="belt-readout" aria-live={animation?'off':'polite'}>{T.lapResult(Math.floor(period/60),period%60,period)}</p>}
        {impacted && ghost && <p className="belt-readout" aria-live={animation?'off':'polite'}>{comparison}</p>}
        {impacted && hours>=720 && <p>{T.monthNote}</p>}
        <div className="belt-controls"><button type="button" disabled={disabled||animation!==null||timedLaps===0} onClick={()=>void record()}>기록</button></div>
        <p className="belt-caption">{T.recordHint}</p>
      </section> : <section className="belt-card" data-testid="belt-apophis" data-zoom={zoom}>
        <div className="belt-controls">
          <button type="button" aria-pressed={zoom==='far'} onClick={()=>setZoom('far')}>{T.zoomFar}</button>
          <button type="button" aria-pressed={zoom==='near'} onClick={()=>setZoom('near')}>{T.zoomNear}</button>
          <button type="button" disabled={disabled||animation!==null} onClick={startPass}>{T.pass}</button>
        </div>
        <ApophisChart zoom={zoom} passProgress={passProgress}/>
        <p className="belt-caption">{T.apoCaption}</p>
        <ul className="belt-readout">{T.apoReads.map(line=><li key={line}>{line}</li>)}</ul>
        <p>{T.apoLabels[3]}</p><p className="belt-readout">{T.apoSafe}</p><p>{T.apoNaked}</p>
      </section>}
      <div className="belt-stack">
        {tab==='dimo'&& <section className="belt-card"><h3>예상과 실제</h3>
          <svg viewBox="0 0 300 76" role="img" aria-label={T.bars.join(' · ')} style={{width:'100%',maxWidth:'300px'}}>
            <text x={8} y={15} fontSize={11} fill="#dce8f5">{T.bars[0]}</text><rect x={8} y={20} width={30} height={10} rx={2} fill="#77849e"/>
            <text x={8} y={49} fontSize={11} fill="#dce8f5">{T.bars[1]}</text><rect x={8} y={54} width={99} height={10} rx={2} fill="#7fd1ff"/>
          </svg><p>{T.shrink}</p><p>{T.gravity}</p>
        </section>}
        <BeltCaseCards view="deflect"/>
        <details className="belt-card"><summary>과학 설명</summary>{T.science.map(line=><p key={line}>{line}</p>)}</details>
      </div>
    </div>
  </div>;
}
