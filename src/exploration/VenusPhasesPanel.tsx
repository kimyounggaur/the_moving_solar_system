import React, {useEffect,useRef,useState} from 'react';
import type { Observation } from './types';
import { earthViewSample,type InnerPlanetId } from '../inner-planets.js';
import { PHASE_STEPS, PHASE_DAYS_PER_SECOND, advancePhaseDay, nextPhaseStep, buildVenusPhasesMeasurement, formatKm, phaseGuideKey, phasePairReady, phaseSpoken, phaseStatus, phaseStepText, skyText, venusPhasesOf, type VenusPhasesMeasurement } from './venusPhases';
import { INNER_COMMON_TEXT as C, VENUS_PHASES_TEXT as P } from './inner-lesson-texts';
import { InnerOrbitSvg, TelescopeDisk, VenusHorizon } from './innerOrbitSvg';
import { isSessionObservation } from './journal';
import './innerLessons.css';

type Props = {
  onExit:()=>void;
  onSave:(data:VenusPhasesMeasurement,id:string)=>Promise<{persistent:boolean}>;
  records:readonly Observation[];
  onRetry?:(id:string)=>Promise<{persistent:boolean}>;
  onJournal:()=>void;
  onOpenJournal:()=>void;
  journalOpen:boolean;
  returnLabel:string;
  reducedMotion:boolean;
};
type SaveState='ready'|'saving'|'saved'|'session'|'failed';
const saveText:Record<SaveState,string>={ready:'',saving:C.recordSaving,saved:C.recordSaved,session:C.recordSession,failed:C.recordFailed};
const maxDay=(planet:InnerPlanetId)=>planet==='venus'?584:116;
const recordId=()=>globalThis.crypto?.randomUUID?.()??`venus-phases-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function VenusPhasesPanel({onExit,onSave,records,onJournal,onOpenJournal,journalOpen,returnLabel,reducedMotion,onRetry}:Props) {
  const dialog=useRef<HTMLElement>(null);
  const title=useRef<HTMLHeadingElement>(null);
  const dayRef=useRef(0), saving=useRef(false);
  const [planet,setPlanet]=useState<InnerPlanetId>('venus');
  const [day,setDay]=useState(0), [playing,setPlaying]=useState(false);
  const [saveState,setSaveState]=useState<SaveState>('ready');
  const [localRecords,setLocalRecords]=useState<VenusPhasesMeasurement[]>([]);
  const [localPending,setLocalPending]=useState<Record<number,string>>({});
  const [spoken,setSpoken]=useState('');
  const recorded=records.flatMap(record=>{ const d=venusPhasesOf(record); return d?[d]:[]; });
  for(const d of localRecords) if(!recorded.some(record=>record.day===d.day)) recorded.push(d);
  const pairReady=phasePairReady(recorded);
  const sample=earthViewSample(planet,day);
  const rounded= Math.max(0,Math.min(maxDay(planet),Math.round(day)));
  const current=planet==='venus'?buildVenusPhasesMeasurement(rounded):null;
  const duplicate=recorded.some(record=>record.day===rounded);
  const unavailable=planet==='mercury'?P.recordMercury:!current||sample.apparition==='hidden'?P.recordHidden:duplicate?P.recordDuplicate:'';
  const busy=saveState==='saving';
  const currentRecord=planet==='venus'?records.find(record=>venusPhasesOf(record)?.day===rounded):undefined;
  const pendingId=planet==='venus'?(currentRecord?(isSessionObservation(currentRecord.id)?currentRecord.id:undefined):localPending[rounded]):undefined;

  useEffect(()=>{title.current?.focus({preventScroll:true});},[]);
  function present(n:number){dayRef.current=n;setDay(n);}
  function pause(announce=true){
    const n=Math.max(0,Math.min(maxDay(planet),Math.round(dayRef.current)));
    setPlaying(false);present(n);
    if(announce)setSpoken(phaseSpoken(earthViewSample(planet,n)));
  }
  function seek(n:number){pause(false);n=Math.max(0,Math.min(maxDay(planet),Math.round(n)));present(n);setSpoken(phaseSpoken(earthViewSample(planet,n)));}
  useEffect(()=>{if(journalOpen||reducedMotion)pause(false);},[journalOpen,reducedMotion]);
  useEffect(()=>{
    const check=()=>{if(document.hidden)pause(false);};
    document.addEventListener('visibilitychange',check);return()=>document.removeEventListener('visibilitychange',check);
  },[planet]);
  useEffect(()=>{
    if(!playing||journalOpen||reducedMotion)return;
    let frame=0; let last:number|undefined;
    function tick(now:number){
      if(last!==undefined){
        const next=advancePhaseDay(planet,dayRef.current,(now-last)/1000);
        present(next.day);
        if(next.stopped){setPlaying(false);setSpoken(phaseSpoken(earthViewSample(planet,next.day)));return;}
      }
      last=now;frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(frame);
  },[playing,planet,journalOpen,reducedMotion]);
  function toggle(){
    if(playing){pause();return;}
    if(day>=maxDay(planet))present(0);
    setPlaying(true);
  }
  function switchPlanet(){
    const next=planet==='venus'?'mercury':'venus';
    setPlaying(false);setPlanet(next);present(0);setSpoken(phaseSpoken(earthViewSample(next,0)));setSaveState('ready');
  }
  async function record(){
    if(saving.current||unavailable||!current)return;
    setPlaying(false);present(current.day);setSpoken(phaseSpoken(earthViewSample('venus',current.day)));
    saving.current=true;setSaveState('saving');
    try {
      const id=recordId();
      const response=await onSave(current,id);
      setLocalRecords(previous=>[...previous,current]);setSaveState(response.persistent?'saved':'session');
      if(!response.persistent)setLocalPending(previous=>({...previous,[current.day]:id}));
    } catch {setSaveState('failed');}
    finally{saving.current=false;}
  }
  async function retry(){
    if(saving.current||!onRetry||!pendingId)return;
    pause(false);saving.current=true;setSaveState('saving');
    try {
      const response=await onRetry(pendingId);
      setSaveState(response.persistent?'saved':'session');
      if(response.persistent)setLocalPending(previous=>{const next={...previous};delete next[rounded];return next;});
    } catch {setSaveState('failed');}
    finally{saving.current=false;}
  }
  function jump(callback:()=>void){pause(false);callback();}
  return <section ref={dialog} className="venus-phases-panel" role="dialog" aria-modal="true" aria-label={P.title} tabIndex={-1}
    data-testid="venus-phases-panel" data-planet={planet} data-day={day} data-diameter={sample.diameterArcsec} data-lit={sample.litFraction} data-elongation={sample.elongationDeg} data-apparition={sample.apparition} data-playing={playing}
    onKeyDown={event=>{
      if(journalOpen)return;
      event.stopPropagation();
      if(event.key==='Escape'&&!busy){event.preventDefault();pause(false);onExit();return;}
      if(event.key==='Tab'&&dialog.current){
        const items=Array.from(dialog.current.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),summary,a[href]')).filter(item=>item.getClientRects().length>0);
        const first=items[0],last=items[items.length-1];
        if(event.shiftKey&&(document.activeElement===first||document.activeElement===dialog.current||document.activeElement===title.current)&&last){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&document.activeElement===last&&first){event.preventDefault();first.focus();}
      }
    }} onKeyUp={event=>{if(!journalOpen)event.stopPropagation();}}>
    <div className="venus-phases-content">
      <header className="venus-phases-header"><div><h2 ref={title} tabIndex={-1}>{planet==='venus'?P.title:P.titleMercury}</h2><small>{C.badge}</small></div><button type="button" data-testid="venus-phases-exit" disabled={busy} onClick={()=>jump(onExit)}>{returnLabel}</button></header>
      <p className="venus-phases-guide">{P[phaseGuideKey({planet,day,recorded})]}</p>
      <main className="venus-phases-visuals">
        <figure className="venus-phases-orbit" data-testid="venus-phases-orbit"><InnerOrbitSvg kind="earthView" planet={planet} day={day} label={phaseStatus(sample)}/><figcaption>{P.distance(formatKm(sample.distanceKm))}</figcaption></figure>
        <div className="venus-phases-views">
          <figure data-testid="venus-phases-telescope"><TelescopeDisk sample={sample}/><figcaption><strong>{P.size(sample.diameterArcsec)}</strong><strong>{P.lit(sample.litFraction)}</strong><small>{planet==='venus'?P.windowScale:P.windowScaleMercury}</small><small>{P.windowNote}</small></figcaption></figure>
          <figure data-testid="venus-phases-horizon"><VenusHorizon sample={sample}/><figcaption><strong>{P.elongation(sample.elongationDeg)}</strong><strong>{skyText(sample.apparition)}</strong></figcaption></figure>
          <p className="venus-phases-safety">{P.safety}</p>
        </div>
      </main>
      <div className="venus-phases-controls">
        <p className="venus-phases-status">{phaseStatus(sample)}</p>
        <p className="venus-phases-sr" aria-live="polite" aria-atomic="true">{spoken}</p>
        <div className="venus-phases-time">
          {reducedMotion?<button type="button" data-testid="venus-phases-next" disabled={busy} onClick={()=>seek(nextPhaseStep(planet,day))}>{C.next}</button>:<button type="button" data-testid="venus-phases-play" disabled={busy} onClick={toggle}>{playing?C.pause:day>=maxDay(planet)?C.replay:C.play}</button>}
          <label><span className="venus-phases-sr">날짜</span><input type="range" data-testid="venus-phases-day" min={0} max={maxDay(planet)} step={1} disabled={busy} value={rounded} aria-valuetext={phaseStatus(sample)}
            onPointerDown={()=>pause(false)} onChange={event=>seek(Number(event.currentTarget.value))}
            onKeyDown={event=>{
              const steps:Record<string,number>={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1,PageUp:10,PageDown:-10};
              if(event.key in steps){event.preventDefault();seek(rounded+steps[event.key]);}
              else if(event.key==='Home'||event.key==='End'){event.preventDefault();seek(event.key==='Home'?0:maxDay(planet));}
            }}/></label>
          <small>{P.speed(PHASE_DAYS_PER_SECOND[planet])}</small>
        </div>
        <div className="venus-phases-steps" aria-label="장면 선택" role="group">{PHASE_STEPS[planet].map(value=>{
          const t=phaseStepText(planet,value);return <button type="button" key={value} data-testid={`venus-phases-step-${value}`} aria-label={t.aria} aria-pressed={day===value} disabled={busy} onClick={()=>seek(value)}><span>{t.label}</span><small>{t.subtitle}</small></button>;
        })}</div>
        <div className="venus-phases-actions">
          <button className="venus-phases-primary" type="button" data-testid="venus-phases-record" aria-describedby="venus-phases-record-reason" disabled={busy||!!unavailable} onClick={()=>void record()}>{busy?C.recordSaving:P.record}</button>
          <button type="button" data-testid="venus-phases-planet" disabled={busy} onClick={switchPlanet}>{planet==='venus'?P.toMercury:P.toVenus}</button>
          <button type="button" data-testid="venus-phases-open-journal" disabled={busy} onClick={()=>jump(onOpenJournal)}>{C.journal}</button>
          <button className={pairReady?'venus-phases-primary':undefined} type="button" data-testid="venus-phases-mission" disabled={busy} onClick={()=>jump(onJournal)}>{C.mission}</button>
        </div>
        <div className="venus-phases-record-result"><p id="venus-phases-record-reason">{unavailable}</p><p role="status" data-testid="venus-phases-save-status">{saveText[saveState]}</p>{pendingId&&onRetry&&<button type="button" disabled={busy} onClick={()=>void retry()}>저장 다시 시도</button>}</div>
        <p>{planet==='venus'?P.modelNote:P.modelNoteMercury}</p>
        <details><summary>{C.science}</summary><ol>{P.science.map(line=><li key={line}>{line}</li>)}</ol></details>
      </div>
    </div>
  </section>;
}
export default VenusPhasesPanel;
