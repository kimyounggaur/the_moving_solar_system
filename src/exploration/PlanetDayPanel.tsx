import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {INNER_COMMON_TEXT as common} from './inner-lesson-texts';
import {PLANET_DAY_TEXT as t} from './planet-day-texts';
import {PlanetDayOrbitSvg,PlanetDaySkyStrip,PlanetDayPassage} from './innerOrbitSvg';
import {
  advancePassage,advancePlanetDay,buildPlanetDayMeasurement,daySample,flagLabel,
  nextPlanetDayStep,passageStatus,planetDayGauge,planetDayGuideKey,planetDayGuideText,
  planetDayPairReady,planetDayStatus,planetDayStepLabel,PLANET_DAY_CONFIG,
  validPlanetDayRecord,type PlanetDayFlag,type PlanetDayMeasurement,type PlanetDayPlanet,
} from './planetDay';
import type {Observation} from './types';
import {isSessionObservation} from './journal';
import './innerLessons.css';

type SaveResult={persistent:boolean};
type Props={
  planet:PlanetDayPlanet;
  onExit:()=>void;
  onSave:(data:PlanetDayMeasurement,id:string)=>Promise<SaveResult>;
  records:readonly Observation[];
  onJournal:()=>void;
  onOpenJournal:()=>void;
  onRetry?:(id:string)=>Promise<SaveResult>;
  journalOpen:boolean;
  returnLabel:string;
  reducedMotion:boolean;
};
const passageSteps=[-8,-4,0,4,8] as const;
const newRecordId=()=>globalThis.crypto?.randomUUID?.()??'planet-day-'+Date.now()+'-'+Math.random().toString(36).slice(2);

export function PlanetDayPanel({planet,onExit,onSave,records,onJournal,onOpenJournal,onRetry,journalOpen,returnLabel,reducedMotion}:Props) {
  const config=PLANET_DAY_CONFIG[planet],text=t[planet],venus=planet==='venus';
  const dialog=useRef<HTMLElement>(null);
  const focusAfterJournal=useRef<HTMLButtonElement|null>(null);
  const dateRef=useRef(0),tauRef=useRef(-8),playingRef=useRef(false),saveBusy=useRef(false);
  const [day,setDay]=useState(0),[tau,setTau]=useState(-8),[flag,setFlag]=useState<PlanetDayFlag>('A');
  const [view,setView]=useState<'day'|'passage'>('day'),[playing,setPlaying]=useState(false),[busy,setBusy]=useState(false);
  const [notice,setNotice]=useState(''),[announcement,setAnnouncement]=useState('');
  const [flagFoldOpen,setFlagFoldOpen]=useState(()=>!window.matchMedia('(orientation: portrait) and (max-width: 360px)').matches);
  const [pendingRecord,setPendingRecord]=useState<PlanetDayMeasurement|null>(null);
  const sample=daySample(planet,day,flag),passageSample=daySample('mercury',tau,flag);
  const saved=records.filter(r=>validPlanetDayRecord(r)&&r.bodyId===planet);
  const recorded=saved.map(r=>r.measurement.planetDay!);
  // The journal reload normally updates records before the save promise resolves.
  // Keep the in-flight record in this panel as well so a quick double press cannot duplicate it.
  const localRecords=pendingRecord&&!recorded.some(d=>d.flag===pendingRecord.flag&&d.day===pendingRecord.day)
    ?[...recorded,pendingRecord]:recorded;
  const guide=planetDayGuideKey({planet,flag,day,recorded:localRecords});
  const ready=planetDayPairReady(planet,flag,localRecords);
  const duplicate=localRecords.some(data=>data.flag===flag&&data.day===Math.round(day));
  const savedRecord=saved.find(r=>r.measurement.planetDay?.flag===flag&&r.measurement.planetDay.day===Math.round(day));
  const moment=view==='day'?sample:passageSample;

  function writeDay(value:number){dateRef.current=value;setDay(value);}
  function writeTau(value:number){tauRef.current=value;setTau(value);}
  function writePlaying(value:boolean){playingRef.current=value;setPlaying(value);}
  function pause(speak=true){
    writePlaying(false);
    if(view==='day'){
      const next=Math.round(dateRef.current);
      writeDay(next);
      if(speak)setAnnouncement(planetDayStatus(planet,daySample(planet,next,flag)));
    }else{
      const next=Math.round(tauRef.current*20)/20;writeTau(next);
      if(speak)setAnnouncement(passageStatus(next,daySample('mercury',next,flag)));
    }
  }
  function seek(value:number){
    writePlaying(false);writeDay(value);setNotice('');
    setAnnouncement(planetDayStatus(planet,daySample(planet,value,flag)));
  }
  function seekTau(value:number){
    writePlaying(false);writeTau(value);
    setAnnouncement(passageStatus(value,daySample('mercury',value,flag)));
  }
  function toggle(){
    if(playingRef.current){pause();return;}
    if(view==='day'&&dateRef.current>=config.rangeDays)writeDay(0);
    if(view==='passage'&&tauRef.current>=8)writeTau(-8);
    writePlaying(true);setNotice('');
  }
  useLayoutEffect(()=>{dialog.current?.focus();},[]);
  useEffect(()=>{
    const query=window.matchMedia('(orientation: portrait) and (max-width: 360px)');
    const change=()=>setFlagFoldOpen(!query.matches);
    query.addEventListener('change',change);return()=>query.removeEventListener('change',change);
  },[]);
  useLayoutEffect(()=>{
    if(!journalOpen&&focusAfterJournal.current?.isConnected){
      focusAfterJournal.current.focus();focusAfterJournal.current=null;
    }
  },[journalOpen]);
  useEffect(()=>{
    if(journalOpen||reducedMotion){if(playingRef.current)pause(false);}
  },[journalOpen,reducedMotion]);
  useEffect(()=>{
    const onVisibility=()=>{if(document.hidden&&playingRef.current)pause(false);};
    document.addEventListener('visibilitychange',onVisibility);
    return()=>document.removeEventListener('visibilitychange',onVisibility);
  },[view,flag,planet]);
  useEffect(()=>{
    if(!playing||journalOpen||reducedMotion)return;
    let frame=0,last:number|null=null;
    let lastPassageStage='';
    const tick=(now:number)=>{
      if(document.hidden||!playingRef.current){pause(false);return;}
      if(last!==null){
        const dt=(now-last)/1000;
        if(view==='day'){
          const next=advancePlanetDay(planet,dateRef.current,dt);
          writeDay(next.day);
          if(next.stopped){writePlaying(false);setAnnouncement(planetDayStatus(planet,daySample(planet,next.day,flag)));return;}
        }else{
          const next=advancePassage(tauRef.current,dt);
          writeTau(next.tau);
          const sample=daySample('mercury',next.tau,flag);
          const stage=Math.abs(next.tau)<=.05?'perihelion':next.tau<0?(sample.retrograde?'before-reverse':'before'):(sample.retrograde?'after-reverse':'after');
          if(stage!==lastPassageStage){lastPassageStage=stage;setAnnouncement(passageStatus(next.tau,sample));}
          if(next.stopped){writePlaying(false);return;}
        }
      }
      last=now;frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
  },[playing,journalOpen,reducedMotion,view,flag,planet]);
  useEffect(()=>{
    const key=(event:KeyboardEvent)=>{
      if(event.defaultPrevented||journalOpen)return;
      if(event.key==='Escape'){
        event.preventDefault();if(!saveBusy.current){pause(false);onExit();}return;
      }
      if(event.key==='Tab'){
        const root=dialog.current;
        if(!root)return;
        const focusable=Array.from(root.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),summary,a[href],[tabindex="0"]'))
          .filter(el=>el.getClientRects().length>0);
        if(!focusable.length){event.preventDefault();return;}
        const first=focusable[0],last=focusable[focusable.length-1],active=document.activeElement;
        if(!root.contains(active)||active===root){event.preventDefault();(event.shiftKey?last:first).focus();}
        else if(event.shiftKey&&active===first){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&active===last){event.preventDefault();first.focus();}
      }
    };
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[journalOpen,onExit,view,flag,planet]);
  function chooseFlag(next:PlanetDayFlag){
    if(playingRef.current)pause(false);
    setFlag(next);setNotice('');
    setAnnouncement(view==='day'?planetDayStatus(planet,daySample(planet,dateRef.current,next)):passageStatus(tauRef.current,daySample('mercury',tauRef.current,next)));
  }
  function openPassage(){
    pause(false);writeTau(-8);setView('passage');setNotice('');
    setAnnouncement(passageStatus(-8,daySample('mercury',-8,flag)));
  }
  function closePassage(){
    writePlaying(false);setView('day');
    setAnnouncement(planetDayStatus(planet,daySample(planet,dateRef.current,flag)));
  }
  function toJournal(event:React.MouseEvent<HTMLButtonElement>,mission:boolean){
    pause(false);focusAfterJournal.current=event.currentTarget;
    (mission?onJournal:onOpenJournal)();
  }
  async function record(){
    if(saveBusy.current||view!=='day')return;
    pause(false);
    const data=buildPlanetDayMeasurement(planet,dateRef.current,flag);
    if(!data||localRecords.some(r=>r.flag===flag&&r.day===data.day))return;
    saveBusy.current=true;setBusy(true);setNotice(common.recordSaving);
    try{
      const result=await onSave(data,newRecordId());
      setPendingRecord(data);
      setNotice(result.persistent?common.recordSaved:common.recordSession);
    }catch{setNotice(common.recordFailed);}
    finally{saveBusy.current=false;setBusy(false);}
  }
  async function retry(id:string){
    if(saveBusy.current||!onRetry)return;
    saveBusy.current=true;setBusy(true);setNotice(common.recordSaving);
    try{const result=await onRetry(id);setNotice(result.persistent?common.recordSaved:common.recordSession);}
    catch{setNotice(common.recordFailed);}
    finally{saveBusy.current=false;setBusy(false);}
  }
  const flags=(<div className="planet-day-flags" role="radiogroup" aria-label={t.flagGroup}>
    {(['A','B','C'] as const).map(name=><label key={name}><input type="radio" name="planet-day-flag" checked={name===flag} data-testid={'planet-day-flag-'+name} disabled={busy} onChange={()=>chooseFlag(name)}/>{flagLabel(name)}</label>)}
  </div>);
  return <section ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label={text.title} className="planet-day-lesson" data-testid="planet-day-panel"
      data-planet={planet} data-day={day} data-flag={flag} data-hour-angle={moment.hourAngleDeg} data-local-time={moment.localTime} data-view={view} data-tau={tau} data-playing={playing}>
    <div className="planet-day-container">
      <header className="planet-day-header">
        <div><small>{common.badge}</small><h2>{text.title}</h2></div>
        <button type="button" data-testid="planet-day-exit" disabled={busy} onClick={()=>{pause(false);onExit();}}>{returnLabel}</button>
      </header>
      {view==='day'&&<p className="planet-day-guide" data-guide={guide.key}>{planetDayGuideText(guide)}</p>}
      <div className="planet-day-stage">
        <div className="planet-day-orbit-box">
          <PlanetDayOrbitSvg planet={planet} day={view==='day'?day:tau} flag={flag}/>
        </div>
        <div className="planet-day-companion">
          {view==='day'?<>
            <PlanetDaySkyStrip planet={planet} sample={sample}/>
            <p className="planet-day-gauge" data-testid="planet-day-gauge">{planetDayGauge(planet,sample)}</p>
            <p className="planet-day-status" data-testid="planet-day-status">{planetDayStatus(planet,sample)}</p>
            {day===config.rangeDays&&<p className="planet-day-summary" data-testid="planet-day-summary">{text.summaryLine}</p>}
            {venus&&<><p className="planet-day-clouds">{t.venusClouds(sample.cloudLaps)}</p><p className="planet-day-note">{t.venusCloudsLink}</p><p className="planet-day-note">{t.venusHaze}</p></>}
            <div className="planet-day-clock">
              <div className="planet-day-buttons">
                {reducedMotion?<button type="button" data-testid="planet-day-next" onClick={()=>seek(nextPlanetDayStep(planet,day))} disabled={busy}>{common.next}</button>:
                <button type="button" data-testid="planet-day-play" onClick={toggle} disabled={busy} aria-pressed={playing}>{playing?common.pause:day===config.rangeDays?common.replay:common.play}</button>}
                <span>{text.speed}</span>
              </div>
              <label className="planet-day-range"><span>날짜</span>
                <input type="range" data-testid="planet-day-day" min="0" max={config.rangeDays} step="1" value={Math.round(day)} aria-label="날짜" aria-valuetext={planetDayStatus(planet,sample)} disabled={busy} onChange={event=>seek(Number(event.currentTarget.value))}/>
                <output>{Math.round(day)}일</output></label>
              <div className="planet-day-buttons planet-day-steps">
                {config.steps.map(value=><button key={value} type="button" data-testid={'planet-day-step-'+value} aria-pressed={day===value} disabled={busy} onClick={()=>seek(value)}>{planetDayStepLabel(planet,flag,value)}</button>)}
              </div>
            </div>
          </>:<>
            <p className="planet-day-status" data-testid="planet-day-passage-status">{passageStatus(tau,passageSample)}</p>
            <PlanetDayPassage flag={flag} tau={tau}/>
            <p className="planet-day-note">{t[`passageFlag${flag}`]}</p>
            <div className="planet-day-buttons">
              {reducedMotion?passageSteps.map((value,i)=><button type="button" key={value} data-testid={'planet-day-passage-step-'+value} aria-pressed={tau===value} onClick={()=>seekTau(value)}>{t.passageSteps[i]}</button>):
                <button type="button" data-testid="planet-day-passage-play" onClick={toggle} aria-pressed={playing}>{playing?common.pause:tau===8?common.replay:common.play}</button>}
              <span>{t.passageSpeed}</span>
            </div>
            <label className="planet-day-range"><span>날짜</span>
              <input type="range" data-testid="planet-day-passage-tau" min="-8" max="8" step=".05" value={Math.round(tau*20)/20} aria-label="근일점 통과 날짜" aria-valuetext={passageStatus(tau,passageSample)} onChange={event=>seekTau(Number(event.currentTarget.value))}/>
              <output>{tau.toFixed(2)}일</output></label>
            <button type="button" data-testid="planet-day-passage-close" onClick={closePassage}>{t.passageClose}</button>
          </>}
          {!venus&&<details className="planet-day-flag-details" open={flagFoldOpen} onToggle={event=>setFlagFoldOpen(event.currentTarget.open)}><summary>{t.flagFold}</summary>{flags}</details>}
          {view==='day'&&<div className="planet-day-buttons">
            <button type="button" data-testid="planet-day-record" className="planet-day-primary" disabled={busy||duplicate} onClick={()=>void record()}>{busy?common.recordSaving:t.record}</button>
            {!venus&&<button type="button" data-testid="planet-day-passage" disabled={busy} onClick={openPassage}>{t.passage}</button>}
            <button type="button" data-testid="planet-day-mission" className={ready?'planet-day-primary':''} disabled={busy} onClick={event=>toJournal(event,true)}>{common.mission}</button>
            <button type="button" data-testid="planet-day-open-journal" disabled={busy} onClick={event=>toJournal(event,false)}>{common.journal}</button>
          </div>}
          {view==='day'&&duplicate&&<p className="planet-day-note">{t.recordDuplicate}</p>}
          {view==='day'&&savedRecord&&isSessionObservation(savedRecord.id)&&onRetry&&<button type="button" onClick={()=>void retry(savedRecord.id)} disabled={busy}>저장 다시 시도</button>}
          <p className="planet-day-notice" role="status">{notice}</p>
          <p className="planet-day-note">{text.modelNote}</p>
          <details className="planet-day-science"><summary>{common.science}</summary><ol>{text.science.map(line=><li key={line}>{line}</li>)}</ol></details>
        </div>
      </div>
      <span className="planet-day-sr" aria-live="polite" aria-atomic="true">{announcement}</span>
    </div>
  </section>;
}
