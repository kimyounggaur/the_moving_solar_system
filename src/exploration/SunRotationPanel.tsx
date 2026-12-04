import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {SOLAR_ROTATION,SOLAR_ROTATION_COPY,clampSolarRotationDay,sampleSolarRotation,formatSolarRotation,formatSolarRotationDay,formatSolarRotationLaps,formatSolarRotationSummary,formatSolarRotationSpoken} from '../solar-rotation.js';
import {makeSunRotationMeasurement,sunRotationRecordId,type SunRotationMeasurement,type SunRotationRenderMode} from './sunRotation';
import {latestIncompleteSunRotationComparison,sunRotationOf} from './sunRotationComparison';
import {createSunRotationRenderer,type SunRotationRenderer} from './sunRotationRenderer';
import {isSessionObservation} from './journal';
import type {Observation} from './types';
import './sunRotation.css';

type Props={
  onExit:()=>void; onJournal:(comparisonId:string)=>void;onOpenRulebook:(trigger:HTMLButtonElement)=>void;
  onSave:(data:SunRotationMeasurement,id:string)=>Promise<{persistent:boolean}>;
  onRetry:(id:string)=>Promise<{persistent:boolean}>;records:readonly Observation[];reducedMotion:boolean;
  forceFallback:boolean;initialComparisonId?:string;journalOpen:boolean;returnLabel:string;
};
const id=()=>globalThis.crypto?.randomUUID?.()??Date.now()+'-'+Math.random().toString(36).slice(2);
const symbols={circle:'●',triangle:'▲',square:'■'};
export function SunRotationPanel({onExit,onJournal,onOpenRulebook,onSave,onRetry,records,reducedMotion,forceFallback,initialComparisonId,journalOpen,returnLabel}:Props){
  const [comparisonId,setComparisonId]=useState(()=>initialComparisonId??latestIncompleteSunRotationComparison(records)??id());
  const [day,setDay]=useState(0),[playing,setPlaying]=useState(false),[busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('처음 기록을 남기고 적도 표식이 다시 기준선에 닿는 순간을 찾아보세요.');
  const [mode,setMode]=useState<SunRotationRenderMode>('text');
  const modal=useRef<HTMLElement>(null),host=useRef<HTMLDivElement>(null),exit=useRef<HTMLButtonElement>(null);
  const renderer=useRef<SunRotationRenderer|null>(null),dayRef=useRef(0),lock=useRef(false),mounted=useRef(true);
  const pair=['A','B'].map(phase=>records.find(r=>{let data=sunRotationOf(r);return data?.comparisonId===comparisonId&&data.phaseId===phase;}));
  useLayoutEffect(()=>{
    mounted.current=true;exit.current?.focus();
    if(!host.current)return;
    renderer.current=createSunRotationRenderer(host.current,forceFallback,setMode);renderer.current.render(dayRef.current);
    return ()=>{mounted.current=false;renderer.current?.dispose();renderer.current=null;};
  },[forceFallback]);
  useEffect(()=>{renderer.current?.render(day);},[day,mode]);
  useEffect(()=>{if(reducedMotion||journalOpen){setPlaying(false);}},[reducedMotion,journalOpen]);
  useEffect(()=>{
    if(!playing||journalOpen)return;
    let frame=0,last=performance.now();
    const tick=(now:number)=>{
      const next=clampSolarRotationDay(dayRef.current+(now-last)/1000*SOLAR_ROTATION.daysPerSecond);last=now;dayRef.current=next;setDay(next);
      if(next>=SOLAR_ROTATION.maxDay){setPlaying(false);setNotice(SOLAR_ROTATION_COPY.announce.end);return;}
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
  },[playing,journalOpen]);
  useEffect(()=>{
    if(journalOpen)return;
    function key(e:KeyboardEvent){
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(!lock.current)onExit();return;}
      if(e.key!=='Tab')return;
      const items=Array.from(modal.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),summary')??[]).filter(x=>x.getClientRects().length);
      const index=items.indexOf(document.activeElement as HTMLElement);
      if(index<0||(!e.shiftKey&&index===items.length-1)||(e.shiftKey&&index===0)){e.preventDefault();items[e.shiftKey?items.length-1:0]?.focus();}
    }
    document.addEventListener('keydown',key,true);return()=>document.removeEventListener('keydown',key,true);
  },[journalOpen,onExit]);
  function seek(next:number){setPlaying(false);dayRef.current=clampSolarRotationDay(next);setDay(dayRef.current);}
  async function save(method:'pointer'|'keyboard'){
    if(lock.current)return;
    setPlaying(false);
    const expected=pair[0]?'B':'A';
    const measurement=makeSunRotationMeasurement(comparisonId,dayRef.current,method,mode);
    if(!measurement||measurement.sunRotation.phaseId!==expected){
      setNotice(expected==='A'?'0일째에 처음 기록을 남기세요.':'적도 표식이 흰 점선에 닿았을 때 기록하세요');return;
    }
    lock.current=true;setBusy(true);
    try{
      const data=measurement.sunRotation,response=await onSave(data,sunRotationRecordId(comparisonId,data.phaseId));
      if(mounted.current)setNotice((data.phaseId==='A'?'처음':'적도 한 바퀴 뒤')+' 기록을 '+(response.persistent?'저장했어요.':'이번 탭에 보관했어요. 다시 저장해 주세요.'));
    }catch{if(mounted.current)setNotice('기록하지 못했어요. 다시 시도하세요.');}
    finally{lock.current=false;if(mounted.current)setBusy(false);}
  }
  async function retry(record:Observation){
    if(lock.current)return;lock.current=true;setBusy(true);
    try{const response=await onRetry(record.id);if(mounted.current)setNotice(response.persistent?'기록을 저장했어요.':'이번 탭에만 보관되어 있어요.');}
    finally{lock.current=false;if(mounted.current)setBusy(false);}
  }
  const rows=sampleSolarRotation(day),labels=SOLAR_ROTATION_COPY.labels;
  return <section ref={modal} role="dialog" aria-modal="true" aria-labelledby="sun-rotation-title" inert={journalOpen} className="sr-classroom" data-testid="sun-rotation-panel" data-day={day.toFixed(3)} data-render-mode={mode} data-comparison-id={comparisonId}>
    <header className="sr-lesson-header">
      <div><small>태양 · 광학 카메라</small><h2 id="sun-rotation-title">태양 자전 관측</h2></div>
      <button disabled={busy} onClick={event=>onOpenRulebook(event.currentTarget)}>롤북</button>
      <button disabled={busy} ref={exit} onClick={onExit} data-testid="sun-rotation-exit">{returnLabel}</button>
    </header>
    <div className="sr-lesson-layout">
      <main className="sr-lesson-stage">
        <div ref={host} className="sr-lesson-visual" aria-label="위도에 따라 회전하는 태양의 교육용 모형" data-testid="sun-rotation-visual"/>
        {mode==='text'&&<p className="sr-text">교육용 모형 · 우주에 고정된 기준선은 0°입니다. 아래 세 표식과 뒤처짐 값을 비교하세요.</p>}
        <p className="sr-summary">{formatSolarRotationSummary(day)}</p>
        <div className="sr-samples">
        {rows.map(m=><div key={m.id} aria-label={formatSolarRotationSpoken(m)} className="sr-sample">
          <strong style={{color:m.color}}>{symbols[m.shape]} {m.label}</strong><div className="sr-track"><span style={{width:(m.within/360*100)+'%',background:m.color}}/></div>
          <span>{formatSolarRotation(m)}</span>
        </div>)}
        </div>
        <p className="sr-laps">{formatSolarRotationLaps(day)}</p>
      </main>
      <aside className="sr-lesson-controls">
        <div className="sr-day"><strong>{formatSolarRotationDay(day)}</strong><small>1초 = 3일 · {mode==='webgl'?'3D 관측':mode==='2d'?'간소화 보기':'텍스트 관측'}</small></div>
        <div className="sr-button-row">
          <button data-testid="sun-rotation-play" type="button" aria-pressed={playing} onClick={()=>{if(dayRef.current>=SOLAR_ROTATION.maxDay)seek(0);setPlaying(!playing);}} disabled={busy}>{playing?labels.pause:labels.play}</button>
          <button type="button" onClick={()=>seek(0)} disabled={busy}>처음</button>
        </div>
        <div className="sr-button-row">
          <button aria-label="하루 전으로" onClick={()=>seek(day-1)} disabled={busy}>−1일</button>
          <input aria-label="지난 날수" aria-valuetext={formatSolarRotationDay(day)} type="range" min="0" max={SOLAR_ROTATION.maxDay} step={SOLAR_ROTATION.sliderStep} value={day} onChange={e=>seek(Number(e.target.value))} disabled={busy} data-testid="sun-rotation-day"/>
          <button aria-label="하루 뒤로" onClick={()=>seek(day+1)} disabled={busy}>+1일</button>
        </div>
        <p role="status" data-testid="sun-rotation-notice">{notice}</p>
        <div className="sr-records">{pair.map((r,i)=><div key={i}><strong>{i===0?'A · 처음':'B · 적도 한 바퀴 뒤'}</strong><small>{r?formatSolarRotationDay(sunRotationOf(r)!.day):'아직 기록 없음'} · {r?isSessionObservation(r.id)?'이 탭에 보관':'저장됨':'미완료'}</small>
        {r&&isSessionObservation(r.id)&&<button disabled={busy} onClick={()=>void retry(r)}>저장 다시 시도</button>}</div>)}</div>
        <button className="sr-primary" data-testid="sun-rotation-record" disabled={busy||!!pair[1]} onClick={event=>void save(event.detail===0?'keyboard':'pointer')}>기록</button>
        <button className={pair[1]?'sr-primary':undefined} data-testid="sun-rotation-journal" disabled={busy} onClick={()=>{setPlaying(false);onJournal(comparisonId);}}>관측일지 · 두 기록 비교</button>
        <button disabled={busy} onClick={()=>{setComparisonId(id());seek(0);setNotice('새 비교를 시작했어요.');}}>새 비교 시작</button>
        <details><summary>범례</summary><ol>{SOLAR_ROTATION_COPY.legend.map(text=><li key={text}>{text}</li>)}</ol></details>
      </aside>
    </div>
  </section>;
}
