import React, {useEffect,useRef,useState} from 'react';
import { advanceVenusDay, sampleVenusDay, VENUS_DAY, VENUS_DAY_PRESETS } from '../planetary-day.js';
import { makeVenusDayMeasurement, venusDayRecordPair, type VenusDayMeasurement } from './venusDay';
import type { Observation } from './types';
import './venusDay.css';

type Props={
  onExit:()=>void; onJournal:(id:string)=>void; onSave:(data:VenusDayMeasurement)=>Promise<{persistent:boolean}>;
  records:readonly Observation[]; initialComparisonId:string; reducedMotion:boolean; journalOpen:boolean; returnLabel:string;
};
export function VenusDayPanel({onExit,onJournal,onSave,records,initialComparisonId,reducedMotion,journalOpen,returnLabel}:Props){
  const [day,setDay]=useState(0);
  const [playing,setPlaying]=useState(false);
  const [slow,setSlow]=useState(false);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('금성에서 해가 뜨는 방향을 확인하세요.');
  const [comparisonId,setComparisonId]=useState(initialComparisonId);
  const heading=useRef<HTMLHeadingElement>(null);
  const existing=venusDayRecordPair(records,comparisonId);
  const sample=sampleVenusDay(day);
  const flagX=150+86*Math.sin(sample.phase);
  const flagFront=Math.cos(sample.phase)>=0;
  useEffect(()=>{heading.current?.focus();},[]);
  useEffect(()=>{if(reducedMotion||journalOpen)setPlaying(false);},[reducedMotion,journalOpen]);
  useEffect(()=>{
    if(!playing||journalOpen)return;
    let last=performance.now(),id=0;
    const frame=(now:number)=>{
      const seconds=Math.max(0,Math.min(.1,(now-last)/1000));last=now;
      setDay(previous=>advanceVenusDay(previous,seconds,slow));
      id=requestAnimationFrame(frame);
    };
    id=requestAnimationFrame(frame);
    return()=>cancelAnimationFrame(id);
  },[playing,slow,journalOpen]);
  useEffect(()=>{if(day===VENUS_DAY.solarDays)setPlaying(false);},[day]);
  useEffect(()=>{
    const escape=(event:KeyboardEvent)=>{if(!journalOpen&&!busy&&event.key==='Escape'&&!event.defaultPrevented){event.preventDefault();onExit();}};
    window.addEventListener('keydown',escape);return()=>window.removeEventListener('keydown',escape);
  },[journalOpen,busy,onExit]);
  function seek(next:number){setPlaying(false);setDay(next);}
  async function record(){
    const data=makeVenusDayMeasurement(comparisonId,day);
    if(!data){setNotice('해돋이 또는 다음 해돋이에서만 기록할 수 있습니다.');return;}
    if(existing.some(r=>r.measurement.venusDay?.phaseId===data.phaseId)){setNotice('이 시점은 이미 기록했습니다.');return;}
    setPlaying(false);setBusy(true);
    try{const stored=await onSave(data);setNotice(stored.persistent?'관측 기록을 저장했습니다.':'관측 기록은 현재 탭에 보관했습니다.');}
    catch{setNotice('관측 기록을 저장하지 못했습니다. 다시 시도해 주세요.');}
    finally{setBusy(false);}
  }
  function restart(){setComparisonId(globalThis.crypto?.randomUUID?.()??Date.now()+'-'+Math.random().toString(36).slice(2));seek(0);setNotice('새 탐구 묶음을 시작했습니다.');}
  return <section className="venus-day-classroom" data-testid="venus-day-classroom" aria-labelledby="venus-day-classroom-heading">
    <header><h2 ref={heading} tabIndex={-1} id="venus-day-classroom-heading">금성의 하루 · 태양은 어디서 뜰까?</h2><button type="button" onClick={onExit} disabled={busy}>{returnLabel}</button></header>
    <div className="venus-day-classroom-columns">
      <div className="venus-day-classroom-art">
        <svg viewBox="0 0 300 236" role="img" aria-label="해를 기준으로 역방향 회전하는 금성, 반투명한 구름과 적도 깃발">
          <defs><clipPath id="lesson-venus-globe"><circle cx="150" cy="112" r="90"/></clipPath>
            <linearGradient id="lesson-venus-light"><stop stopColor="#08090f" stopOpacity=".82"/><stop offset=".5" stopColor="#08090f" stopOpacity=".4"/><stop offset="1" stopColor="#08090f" stopOpacity="0"/></linearGradient>
          </defs>
          <rect width="300" height="236" rx="12" fill="#080b14"/>
          <g clipPath="url(#lesson-venus-globe)">
            <circle cx="150" cy="112" r="90" fill="#d7af65"/>
            {[0,1,2].map(i=><image key={i} href="./assets/system/tex/venus.webp" x={60-(sample.fraction*180)%180+(i-1)*180} y="22" width="180" height="180" preserveAspectRatio="none"/>)}
            {[0,1,2].map(i=><image key={i} href="./assets/system/tex/venus_atmo.webp" opacity={slow ? .8 : .48} x={60-((sample.fraction+sample.cloudLaps)*180)%180+(i-1)*180} y="22" width="180" height="180" preserveAspectRatio="none"/>)}
            <rect x="60" y="22" width="180" height="180" fill="url(#lesson-venus-light)"/>
            {flagFront&&<g transform={`translate(${flagX},112)`} stroke="#ffed9c" strokeWidth="2"><path d="M0 0 V-17 L16 -15 L0 -8" fill="#ffdf62"/><circle r="3" fill="#fff"/></g>}
          </g>
          <path d="M285 112H250 L258 106 M250 112L258 118" stroke="#ffce65" strokeWidth="3" fill="none"/>
          <text x="294" y="101" textAnchor="end" fontSize="11" fill="#ffe0a8">태양</text>
          <text x="150" y="220" textAnchor="middle" fontSize="11" fill="#ded4bd">표면과 구름은 반투명 교육용 모형</text>
        </svg>
        <svg className="venus-day-sky" viewBox="0 0 300 95" role="img" aria-label={`하늘 보기: ${sample.sunlight||sample.fraction===1?'낮':'밤'}`}>
          <rect width="300" height="95" fill="#2c2935" rx="10"/>
          <path d="M24 63 Q150 -45 276 63" stroke="#d7aa83" strokeDasharray="5 5" fill="none"/>
          <path d="M0 64H300" stroke="#e2c9a1"/>
          {(sample.sunlight||sample.fraction===1)&&<circle cx={24+252*(sample.fraction===1?0:sample.fraction*2)} cy={63-Math.max(0,sample.sunElevation)/90*54} r="9" stroke="#fff7bd" fill="#ffcd71"/>}
          <text x="12" y="82" fill="#f9e5b9" fontSize="13">서쪽</text><text x="288" y="82" textAnchor="end" fill="#f9e5b9" fontSize="13">동쪽</text><text x="150" y="82" textAnchor="middle" fill="#f9e5b9" fontSize="13">깃발의 하늘</text>
        </svg>
      </div>
      <div className="venus-day-classroom-controls">
        <div className="venus-day-classroom-metrics"><div><span>지난 날수</span><strong>{day.toFixed(2)}일</strong></div><div><span>구름 회전 수</span><strong>{sample.cloudLaps.toFixed(1)}바퀴</strong></div></div>
        <p>금성은 역방향으로 자전합니다. 서쪽에서 해가 떠 동쪽으로 지며, 낮과 밤이 각각 약 58일입니다.</p>
        <div className="venus-day-classroom-buttons">{VENUS_DAY_PRESETS.map(p=><button type="button" data-testid={'venus-lesson-'+p.id} key={p.id} onClick={()=>seek(p.day)} aria-pressed={Math.abs(day-p.day)<.01} disabled={busy}>{p.label}</button>)}</div>
        <label>날짜 조절<input data-testid="venus-lesson-slider" aria-label="지난 날수" type="range" min="0" max={VENUS_DAY.solarDays} step=".05" value={day} onChange={e=>seek(Number(e.target.value))} disabled={busy}/></label>
        <div className="venus-day-classroom-buttons"><button type="button" data-testid="venus-lesson-play" aria-pressed={playing} onClick={()=>{if(day===VENUS_DAY.solarDays)setDay(0);setPlaying(!playing);}} disabled={busy}>{playing?'일시정지':'하루 재생'}</button>
          <button type="button" aria-pressed={slow} onClick={()=>setSlow(!slow)} disabled={busy}>구름 보기 · {slow?'1초 = 1일':'1초 = 4일'}</button></div>
        <p>별 기준 자전 약 243일 · 공전 약 225일 · 태양일 116.75일 · 구름 약 4일</p>
        <p>두 해돋이 순간에 기록하세요. 같은 묶음의 기록 {existing.length}/2</p>
        <button type="button" data-testid="venus-lesson-save" onClick={()=>void record()} disabled={busy}>{busy?'기록 중…':'기록 저장'}</button>
        <button type="button" data-testid="venus-lesson-journal" onClick={()=>onJournal(comparisonId)} disabled={busy}>일지에서 두 기록 비교</button>
        <button type="button" onClick={restart} disabled={busy}>새 비교 시작</button>
        <p aria-live="polite" role="status">{notice}</p>
        <small>실제 구름은 가시광에서 표면을 완전히 가립니다. 표면·구름 지도: Solar System Scope (기존 앱 자료, CC BY 4.0).</small>
      </div>
    </div>
  </section>;
}
