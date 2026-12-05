import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { moonPhaseSample } from '../earth-moon.js';
import type { Observation } from './types';
import {
  MOON_DAY_MIN, MOON_DAY_MAX, MOON_DAY_STEP, MOON_START_DAY, MOON_PHASE_STEPS,
  MOON_PHASE_NAMES, advanceMoonDay, buildMoonPhasesMeasurement, evidenceCount,
  moonGuideKey, moonSpoken, moonStatus, moonTipText, moonValueRows, nextMoonStepDay, snapMoonDay,
  type MoonPhaseView, type MoonPhasesMeasurement,
} from './moonPhases';
import { MOON_PHASES_TEXT as T } from './moon-phases-texts';
import { moonPhasesOf } from './earthMoonComparison';
import { EarthFromMoon, MoonFromEarth, MoonOrbitDiagram, MoonSkyStrip } from './earthMoonSvg';
import './moonPhases.css';

export type MoonPhasesPanelProps = {
  onExit:()=>void;
  onSave:(data:MoonPhasesMeasurement,id:string)=>Promise<{persistent:boolean}>;
  records:readonly Observation[];
  onJournal:()=>void;
  onOpenJournal:()=>void;
  onOpenRulebook?:(trigger:HTMLButtonElement)=>void;
  journalOpen:boolean;
  returnLabel:string;
  reducedMotion:boolean;
};

type SaveState = 'ready'|'saving'|'saved'|'session'|'failed';
const VIEWS = ['shape','sky','face'] as const;
const COMPACT_ACTIONS_QUERY = '(max-width: 349px) and (orientation: portrait)';
const captions = {shape:T.auxShape,sky:T.auxSky,face:T.auxFace};
const viewLabels = {shape:T.viewShape,sky:T.viewSky,face:T.viewFace};

function recordId() {
  return globalThis.crypto?.randomUUID?.()??'moon-phases-'+Date.now()+'-'+Math.random().toString(36).slice(2);
}

function recordedMeasurements(records:readonly Observation[]):MoonPhasesMeasurement[] {
  return records.flatMap(record=>{
    const data=moonPhasesOf(record);
    return data?[data]:[];
  });
}

export function MoonPhasesPanel({onExit,onSave,records,onJournal,onOpenJournal,onOpenRulebook,journalOpen,returnLabel,reducedMotion}:MoonPhasesPanelProps) {
  const dialog=useRef<HTMLElement>(null);
  const firstControl=useRef<HTMLButtonElement>(null);
  const mounted=useRef(false);
  const busyRef=useRef(false);
  const frame=useRef<number|null>(null);
  const dayRef=useRef(MOON_START_DAY);
  const playingRef=useRef(false);
  const [day,setDay]=useState(MOON_START_DAY);
  const [view,setView]=useState<MoonPhaseView>('shape');
  const [shadow,setShadow]=useState(false);
  const [playing,setPlaying]=useState(false);
  const [explaining,setExplaining]=useState(false);
  const [saveState,setSaveState]=useState<SaveState>('ready');
  const [notice,setNotice]=useState('');
  const [sessionMeasurements,setSessionMeasurements]=useState<MoonPhasesMeasurement[]>([]);
  const [compactActions,setCompactActions]=useState(()=>typeof window!=='undefined'&&window.matchMedia(COMPACT_ACTIONS_QUERY).matches);
  const busy=saveState==='saving';

  const setDate=useCallback((value:number)=>{
    dayRef.current=value;
    setDay(value);
  },[]);
  const stopPlayback=useCallback(()=>{
    if(frame.current!==null){cancelAnimationFrame(frame.current);frame.current=null;}
    playingRef.current=false;
    setPlaying(false);
    const rounded=snapMoonDay(dayRef.current);
    setDate(rounded);
    return rounded;
  },[setDate]);

  function seek(value:number){
    stopPlayback();
    setDate(snapMoonDay(value));
    if(!busyRef.current){setNotice('');setSaveState('ready');}
  }

  function togglePlayback(){
    if(playingRef.current){stopPlayback();return;}
    if(busyRef.current||journalOpen||reducedMotion)return;
    const start=dayRef.current>=MOON_DAY_MAX?MOON_DAY_MIN:dayRef.current;
    const stop=nextMoonStepDay(start);
    setNotice('');
    setDate(start);
    playingRef.current=true;
    setPlaying(true);
    let last=performance.now();
    const tick=(now:number)=>{
      if(!playingRef.current)return;
      const {day:next,done}=advanceMoonDay(dayRef.current,(now-last)/1000,stop);
      last=now;
      setDate(next);
      if(done){playingRef.current=false;setPlaying(false);frame.current=null;return;}
      frame.current=requestAnimationFrame(tick);
    };
    frame.current=requestAnimationFrame(tick);
  }

  useLayoutEffect(()=>{
    mounted.current=true;
    firstControl.current?.focus({preventScroll:true});
    return ()=>{
      mounted.current=false;
      playingRef.current=false;
      if(frame.current!==null)cancelAnimationFrame(frame.current);
    };
  },[]);
  useEffect(()=>{
    const query=window.matchMedia(COMPACT_ACTIONS_QUERY);
    const change=()=>setCompactActions(query.matches);
    query.addEventListener('change',change);
    return ()=>query.removeEventListener('change',change);
  },[]);
  useEffect(()=>{
    if(journalOpen||reducedMotion)stopPlayback();
  },[journalOpen,reducedMotion,stopPlayback]);
  useEffect(()=>{
    const onVisibility=()=>{if(document.hidden)stopPlayback();};
    document.addEventListener('visibilitychange',onVisibility);
    return ()=>document.removeEventListener('visibilitychange',onVisibility);
  },[stopPlayback]);

  const journalMeasurements=useMemo(()=>recordedMeasurements(records),[records]);
  // Retain the successful save only until the journal props catch up. Later
  // edits/deletions in the real journal must be reflected in this classroom.
  useEffect(()=>{
    setSessionMeasurements(prior=>{
      const remaining=prior.filter(data=>!journalMeasurements.some(r=>r.day===data.day));
      return remaining.length===prior.length?prior:remaining;
    });
  },[journalMeasurements,sessionMeasurements]);
  const recorded=useMemo(()=>[
    ...journalMeasurements,...sessionMeasurements.filter(data=>!journalMeasurements.some(r=>r.day===data.day)),
  ],[journalMeasurements,sessionMeasurements]);
  const evidence=evidenceCount(recorded);

  async function save(){
    if(busyRef.current)return;
    const currentDay=stopPlayback();
    if(recorded.some(data=>data.day===currentDay)){setNotice(T.noticeDuplicate);return;}
    const data=buildMoonPhasesMeasurement(currentDay);
    if(!data){setNotice(T.noticeFailed);setSaveState('failed');return;}
    busyRef.current=true;
    setSaveState('saving');
    setNotice('');
    try {
      const response=await onSave(data,recordId());
      if(!mounted.current)return;
      const combined=[...recorded,data];
      setSessionMeasurements(prior=>prior.some(r=>r.day===data.day)?prior:[...prior,data]);
      setSaveState(response.persistent?'saved':'session');
      setNotice(!response.persistent?T.noticeSession:evidenceCount(combined)===2?T.noticeReady:combined.length===1?T.noticeFirst:T.noticeMore);
    }catch{
      if(mounted.current){setSaveState('failed');setNotice(T.noticeFailed);}
    }finally{busyRef.current=false;}
  }

  function mission(){
    if(busyRef.current)return;
    stopPlayback();
    if(evidence<2){setNotice(recorded.length<2?T.noticeNeedTwo:T.noticeNeedContrast);return;}
    setNotice('');
    onJournal();
  }

  function openJournal(){
    stopPlayback();
    onOpenJournal();
  }
  function exit(){
    if(busyRef.current)return;
    stopPlayback();
    onExit();
  }

  const sample=moonPhaseSample(day);
  const status=moonStatus(sample,view);
  const spoken=moonSpoken(sample,view);
  const key=moonGuideKey({view,phase:sample.phase,shadow});
  const guide=key==='guideShadow'?T.guideShadow(Math.round(sample.antiSolarDeg)):T[key];
  const tip=moonTipText(sample,view,shadow);
  const rows=moonValueRows(sample,view,shadow);
  const actions=<div className="moon-phases-actions-wrap">
    <div className="moon-phases-actions">
      <button type="button" className="moon-phases-primary" data-testid="moon-phases-record" disabled={busy} onClick={()=>void save()}>{busy?T.recordSaving:T.record}</button>
      <button type="button" className={evidence===2?'moon-phases-primary':undefined} data-testid="moon-phases-mission" disabled={busy} onClick={mission}>{evidence===2?T.mission:T.missionProgress(evidence)}</button>
      <button type="button" data-testid="moon-phases-open-journal" onClick={openJournal}>{T.journal}</button>
      <button type="button" data-testid="moon-phases-exit" onClick={exit} disabled={busy}>{returnLabel}</button>
    </div>
    <p className="moon-phases-notice" data-testid="moon-phases-save-status" data-state={saveState} role="status" aria-live="polite">{notice}</p>
  </div>;

  return <section ref={dialog} className="moon-phases-panel" role="dialog" aria-modal="true" aria-label={T.title} tabIndex={-1}
    data-testid="moon-phases-panel" data-view={view} data-day={day.toFixed(1)}
    data-elongation={sample.elongationDeg} data-lit={sample.litFraction.toFixed(4)}
    data-phase={sample.phase} data-rise={sample.riseHour} data-shadow={String(shadow)}
    data-playing={String(playing)} data-records={recorded.length}
    onKeyDown={event=>{
      if(journalOpen)return;
      event.stopPropagation();
      if(event.key==='Escape'){event.preventDefault();exit();return;}
      if(event.key==='Tab'&&dialog.current){
        const focusable=Array.from(dialog.current.querySelectorAll<HTMLElement>('button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), summary, a[href]')).filter(el=>el.getClientRects().length>0);
        const first=focusable[0],last=focusable[focusable.length-1];
        const active=document.activeElement;
        if(event.shiftKey&&(active===first||active===dialog.current)&&last){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&active===last&&first){event.preventDefault();first.focus();}
      }
    }}
    onKeyUp={event=>{if(!journalOpen)event.stopPropagation();}}>
    <div className="moon-phases-shell">
      <header className="moon-phases-head">
        <h2>{T.title}<small>{T.badge} · {T.subtitle}</small></h2>
        <button ref={firstControl} type="button" data-testid="moon-phases-explain" aria-expanded={explaining} aria-controls="moon-phases-science" onClick={()=>setExplaining(open=>!open)}>{T.explain}</button>
        {onOpenRulebook&&<button type="button" className="moon-phases-rulebook" data-rulebook-entry data-testid="moon-phases-rulebook-open" aria-haspopup="dialog" disabled={busy} onClick={event=>{if(!busyRef.current){stopPlayback();onOpenRulebook(event.currentTarget);}}}>롤북</button>}
        <button type="button" className="moon-phases-close" data-testid="moon-phases-close" aria-label={returnLabel} disabled={busy} onClick={exit}>×</button>
      </header>
      <nav className="moon-phases-views" aria-label="보기 고르기">
        {VIEWS.map(id=><button key={id} type="button" data-testid={'moon-phases-view-'+id} aria-pressed={view===id} onClick={()=>setView(id)}>{viewLabels[id]}</button>)}
      </nav>
      <div className="moon-phases-lesson">
        <div className="moon-phases-body">
          <div className="moon-phases-intro">
            <section id="moon-phases-science" className="moon-phases-explain" hidden={!explaining}>
              {T.science.map(p=><p key={p.title}><strong>{p.title}</strong> {p.text}</p>)}
            </section>
            <p className="moon-phases-guide">{guide}</p>
          </div>
          <div className="moon-phases-orbit-area">
            <div className="moon-phases-orbit-wrap">
              <MoonOrbitDiagram sample={sample} view={view} shadow={shadow}/>
            </div>
            <div className="moon-phases-legend" aria-label="범례">
              <span><i className="moon-phases-legend-sun"/>{T.legendSunlight}</span>
              {view==='face'?<span><i className="moon-phases-legend-flag"/>{T.legendFlag}</span>:<span><i/>{T.legendSeen}</span>}
              {view==='sky'&&<span><i className="moon-phases-legend-observer"/>{T.legendObserver}</span>}
              {view==='shape'&&shadow&&<span><i className="moon-phases-legend-shadow"/>{T.legendShadow}</span>}
            </div>
          </div>
          <div className="moon-phases-readout">
            <div className={'moon-phases-aux '+(view==='sky'?'moon-phases-aux-wide':'')} data-testid="moon-phases-aux">
              <figure>
                {view==='shape'?<MoonFromEarth sample={sample}/>:view==='sky'?<MoonSkyStrip sample={sample}/>:<EarthFromMoon sample={sample}/>}
                <figcaption>{captions[view]}</figcaption>
              </figure>
              <div className="moon-phases-data">
                <dl className="moon-phases-values">
                  {rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                </dl>
                {view==='shape'&&<button type="button" className="moon-phases-shadow" data-testid="moon-phases-shadow" aria-pressed={shadow} onClick={()=>setShadow(v=>!v)}>{shadow?T.hideShadow:T.showShadow}</button>}
                {tip&&<p className="moon-phases-tip">{tip}</p>}
              </div>
            </div>
            <p className="moon-phases-status" data-testid="moon-phases-status" role="status" aria-live={playing?'off':'polite'} aria-atomic="true" aria-label={spoken}>{status}</p>
            {compactActions&&actions}
          </div>
        </div>
        <footer className="moon-phases-dock">
          <div className="moon-phases-time">
            <output htmlFor="moon-phases-day">{T.date(day)}</output>
            <input type="range" id="moon-phases-day" data-testid="moon-phases-day"
              min={MOON_DAY_MIN} max={MOON_DAY_MAX} step={MOON_DAY_STEP}
              value={day} aria-label="삭에서 센 날짜" aria-valuetext={status}
              onPointerDown={()=>stopPlayback()} onChange={e=>seek(Number(e.currentTarget.value))}
              onKeyDown={e=>{
                const change=e.key==='ArrowRight'||e.key==='ArrowUp'?MOON_DAY_STEP:e.key==='ArrowLeft'||e.key==='ArrowDown'?-MOON_DAY_STEP:e.key==='PageUp'?1:e.key==='PageDown'?-1:0;
                if(change){e.preventDefault();seek(snapMoonDay(dayRef.current)+change);}
              }}/>
            {reducedMotion?<button type="button" data-testid="moon-phases-next" onClick={()=>seek(dayRef.current>=MOON_DAY_MAX?MOON_DAY_MIN:nextMoonStepDay(dayRef.current))}>{T.next}</button>:
              <button type="button" data-testid="moon-phases-play" disabled={busy} aria-pressed={playing} onClick={togglePlayback}>{playing?T.pause:day>=MOON_DAY_MAX?T.replay:T.play}</button>}
          </div>
          <div className="moon-phases-steps" role="group" aria-label="장면 고르기">
            {MOON_PHASE_STEPS.map(step=><button type="button" key={step.id} data-testid={'moon-phases-step-'+step.id} aria-pressed={Math.abs(day-step.day)<1e-9} onClick={()=>seek(step.day)}>{MOON_PHASE_NAMES[step.id]}</button>)}
          </div>
          {!compactActions&&actions}
        </footer>
      </div>
    </div>
  </section>;
}
