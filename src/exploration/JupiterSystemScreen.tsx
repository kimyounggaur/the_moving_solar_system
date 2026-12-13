import { loadRulebook } from './load-rulebook';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { JovianResonanceView } from './JovianResonanceView';
import { JovianLightView } from './JovianLightView';
import { JovianWindsView } from './JovianWindsView';
import { JovianShapeView } from './JovianShapeView';
import { JovianRingView } from './JovianRingView';
import { JovianJournalView } from './JovianJournalView';
import { JOVIAN_LESSON_VIEWS, JOVIAN_MISSION_VIEW, availableJovianMissions, JOVIAN_ALL_VIEWS, type JovianLessonProps, type JovianView } from './jupiter-system-routing';
import { jovianObservation, type JupiterSystemMeasurement } from './jupiterSystem';
import { listObservations, listConclusions, saveObservation, saveConclusion, retryObservation, isSessionObservation, journalReadUnavailable, type MissionConclusion } from './journal';
import type { Observation, JovianMissionId } from './types';
import { JOVIAN_TEXT } from './jupiter-system-texts';
import './jupiterSystem.css';
export type { JovianLessonView, JovianView } from './jupiter-system-routing';

const F = JOVIAN_TEXT.frame;
const titles = Object.fromEntries([...JOVIAN_ALL_VIEWS,'journal'].map((view,index)=>[view,F.titles[index]]));
const tabNames = Object.fromEntries(JOVIAN_ALL_VIEWS.map((view,index)=>[view,F.tabs[index]]));
const J=JOVIAN_TEXT.journal;
const missionForView = (view: JovianView): JovianMissionId => availableJovianMissions().find(id=>JOVIAN_MISSION_VIEW[id]===view) ?? 'laplace-resonance';

export function JupiterSystemScreen({onBack,initialView='resonance'}:{
  onBack:()=>void; initialView?:JovianView;
}) {
  const [view,setView] = useState<JovianView>(() => initialView==='journal'||JOVIAN_LESSON_VIEWS.includes(initialView) ? initialView : 'resonance');
  const [notice,setNotice] = useState('');
  const [records,setRecords] = useState<Observation[]>([]);
  const [conclusions,setConclusions] = useState<MissionConclusion[]>([]);
  const [ready,setReady] = useState(false);
  const [busy,setBusy] = useState(false);
  const [guideOpen,setGuideOpen] = useState(false);
  const [reduced,setReduced] = useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [initialMission,setInitialMission] = useState<JovianMissionId>(()=>missionForView(initialView));
  const heading = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLElement>(null);
  const lock = useRef(false);
  const live = useRef(true);
  const refreshGeneration=useRef(0);
  const guideGeneration=useRef(0);
  const guidePending = useRef(false);
  const todayGeneration=useRef(0);
  const today = useRef<(()=>void)|null>(null);
  const [todayOpen,setTodayOpen] = useState(false);
  const closeGuide = useRef<(()=>void)|null>(null);
  const guideRetryFocus = useRef<HTMLButtonElement|null>(null);
  useLayoutEffect(()=>{
    if(!guideOpen && guideRetryFocus.current){
      guideRetryFocus.current.focus({preventScroll:true});
      guideRetryFocus.current=null;
    }
  },[guideOpen]);

  async function refresh() {
    const generation=++refreshGeneration.current;
    const [savedRecords,savedConclusions] = await Promise.all([listObservations(), listConclusions()]);
    if(live.current&&generation===refreshGeneration.current){
      setRecords(savedRecords);setConclusions(savedConclusions);setReady(true);
    }
  }
  useEffect(()=>{
    live.current=true;
    void refresh();
    return()=>{live.current=false;today.current?.();++guideGeneration.current;closeGuide.current?.();closeGuide.current=null;};
  },[]);
  useEffect(()=>{
    const query=matchMedia('(prefers-reduced-motion: reduce)');
    const change=()=>setReduced(query.matches);
    query.addEventListener('change',change);
    return()=>query.removeEventListener('change',change);
  },[]);
  useEffect(()=>{
    root.current?.scrollTo({top:0});
    content.current?.scrollTo({top:0});
    heading.current?.focus({preventScroll:true});
  },[view]);

  async function withLock<T>(callback:()=>Promise<T>):Promise<T|undefined> {
    if(lock.current || guidePending.current)return;
    lock.current=true;setBusy(true);
    try{return await callback();}
    catch{if(live.current)setNotice(F.saveFailed);}
    finally{lock.current=false;if(live.current)setBusy(false);}
  }
  function go(next: JovianView) {
    if(lock.current || guidePending.current)return;
    if(next===view)return;
    setNotice('');
    if(next==='journal'){
      setInitialMission(missionForView(view));
      setReady(false);
      setView(next);
      void refresh();
    }else setView(next);
  }
  function back() {
    if(lock.current||guidePending.current)return;
    if(view==='resonance'||(view==='journal'&&initialView==='journal'))onBack();
    else go('resonance');
  }
  useEffect(()=>{
    const listener=(event:KeyboardEvent)=>{
      if(today.current)return;
      if(todayOpen){
        if(event.key==='Escape'){
          event.preventDefault();event.stopImmediatePropagation();
          todayGeneration.current++;setTodayOpen(false);
        }
        return;
      }
      if(guidePending.current){
        if(event.key==='Escape'&&!closeGuide.current){
          event.preventDefault();event.stopImmediatePropagation();
          ++guideGeneration.current;
          guidePending.current=false;
          guideRetryFocus.current=root.current?.querySelector<HTMLButtonElement>('[data-testid=jovian-rulebook-open]')??null;
          setGuideOpen(false);
        }
        return;
      }
      if(event.key==='Escape'){
        event.preventDefault();event.stopImmediatePropagation();back();
      }
    };
    window.addEventListener('keydown',listener,true);
    return()=>window.removeEventListener('keydown',listener,true);
  });

  async function showToday() {
    if(lock.current||guidePending.current||todayOpen)return;
    const generation=++todayGeneration.current;
    setTodayOpen(true);
    try {
      const {openJupiterToday} = await import('../real-orbits/jupiter-today-dialog.js');
      if (!live.current||generation!==todayGeneration.current) return;
      today.current = openJupiterToday(()=>{
        today.current=null;
        if(live.current) {
          setTodayOpen(false);
          requestAnimationFrame(()=>root.current?.querySelector<HTMLButtonElement>('[data-testid=jovian-today-open]')?.focus({preventScroll:true}));
        }
      });
    } catch {
      if(live.current&&generation===todayGeneration.current) {
        setTodayOpen(false);
        setNotice('오늘의 배치를 열지 못했어요. 다시 시도해 주세요.');
      }
    }
  }
  async function openGuide(trigger:HTMLButtonElement) {
    if(lock.current||guidePending.current)return;
    const generation=++guideGeneration.current;
    guidePending.current=true;setGuideOpen(true);
    setNotice(current=>current===F.rulebookFailed?'':current);
    const resume=()=>{
      if(generation!==guideGeneration.current)return;
      guideRetryFocus.current=trigger;
      guidePending.current=false;closeGuide.current=null;
      if(live.current)setGuideOpen(false);
    };
    try{
      const {openRulebook,closeRulebook}=await loadRulebook();
      if(!live.current||generation!==guideGeneration.current)return;
      if(openRulebook({returnFocus:trigger,onClose:resume,sectionId:'jupiter-system'}))closeGuide.current=closeRulebook;
      else resume();
    }catch{
      if(generation!==guideGeneration.current)return;
      if(live.current)guideRetryFocus.current=trigger;
      resume();
      if(live.current)setNotice(F.rulebookFailed);
    }
  }
  async function record(data:JupiterSystemMeasurement) {
    const ok=await withLock(async ()=>{
      const observation=jovianObservation(data,globalThis.crypto?.randomUUID?.() ?? (Date.now()+'-'+Math.random().toString(36).slice(2)),new Date().toISOString());
      if(!observation){setNotice(F.invalid);return false;}
      const status=await saveObservation(observation);
      if(live.current)setNotice(status.persistent?F.saved:F.savedInTab);
      await refresh();
      return true;
    });
    return ok === true;
  }
  async function persist(row:MissionConclusion,successMessage:string) {
    await withLock(async ()=>{
      if(row.recordIds.some(isSessionObservation)){
        if(live.current)setNotice(J.pending);
        return;
      }
      const status=await saveConclusion(row);
      if(live.current)setNotice(status.persistent?successMessage:J.doneInTab);
      await refresh();
    });
  }
  async function retryRecord(record:Observation){
    await withLock(async()=>{
      const status=await retryObservation(record.id);
      if(live.current)setNotice(status.persistent?F.saved:F.savedInTab);
      await refresh();
    });
  }
  function onTabs(event:ReactKeyboardEvent<HTMLButtonElement>,tab:JovianView) {
    if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
    event.preventDefault();event.stopPropagation();
    const index=JOVIAN_LESSON_VIEWS.findIndex(x=>x===tab);
    const next=JOVIAN_LESSON_VIEWS[(index+(event.key==='ArrowRight'?1:-1)+JOVIAN_LESSON_VIEWS.length)%JOVIAN_LESSON_VIEWS.length];
    go(next);
    root.current?.querySelector<HTMLElement>(`[data-testid=jovian-tab-${next}]`)?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  const count=availableJovianMissions();
  const completed=conclusions.filter(row=>count.some(id=>id===row.id)&&row.completed).length;
  const lessonProps:JovianLessonProps={reduced,suspended:guideOpen||todayOpen,busy,onRecord:record,go};
  return <main ref={root} className="jovian-screen" data-testid="jovian-screen" data-view={view} aria-label={F.aria} inert={guideOpen||todayOpen}>
    <header>
      <button type="button" data-testid="jovian-back" disabled={busy} onClick={back}>{F.back}</button>
      <div className="jovian-heading"><small>{F.kicker}</small><h1 tabIndex={-1} ref={heading}>{titles[view]}</h1></div>
      <div className="jovian-header-actions">
        <button type="button" data-testid="jovian-today-open" aria-haspopup="dialog" disabled={busy||guideOpen||todayOpen} onClick={()=>void showToday()}>오늘의 배치</button>
        <button type="button" data-testid="jovian-rulebook-open" aria-haspopup="dialog" disabled={busy||guideOpen} onClick={event=>void openGuide(event.currentTarget)}>{F.rulebook}</button>
        <button type="button" data-testid="jovian-journal-open" aria-pressed={view==='journal'} disabled={busy} onClick={()=>go('journal')}>{F.journalButton(completed,count.length)}</button>
      </div>
    </header>
    {JOVIAN_LESSON_VIEWS.length>1 && <nav className="jovian-tabs" role="tablist" aria-label={F.tabsAria}>
      {JOVIAN_LESSON_VIEWS.map(tab=><button type="button" role="tab" key={tab} data-testid={`jovian-tab-${tab}`} id={`jovian-tab-${tab}`} aria-selected={view===tab} tabIndex={view===tab||(view==='journal'&&tab===JOVIAN_LESSON_VIEWS[0])?0:-1} aria-controls="jovian-panel" disabled={busy} onKeyDown={event=>onTabs(event,tab)} onClick={()=>go(tab)}>{tabNames[tab]}</button>)}
    </nav>}
    <div className="jovian-content" id="jovian-panel" ref={content} role={view==='journal'?'region':'tabpanel'} aria-labelledby={view==='journal'||JOVIAN_LESSON_VIEWS.length<2?undefined:`jovian-tab-${view}`}>
      {view==='resonance'&&<JovianResonanceView {...lessonProps}/>}
      {view==='light'&&<JovianLightView {...lessonProps}/>}
      {view==='winds'&&<JovianWindsView {...lessonProps}/>}
      {view==='shape'&&<JovianShapeView {...lessonProps}/>}
      {view==='ring'&&<JovianRingView {...lessonProps}/>}
      {view==='journal'&&ready&&journalReadUnavailable()&&<section className="jovian-card" role="status"><p>저장한 기록을 불러오지 못했어요. 이 탭의 기록은 계속 볼 수 있어요.</p><button type="button" disabled={busy} onClick={()=>{setReady(false);void refresh();}}>기록 불러오기 다시 시도</button></section>}
      {view==='journal'&&(ready?<JovianJournalView initialMission={initialMission} records={records} conclusions={conclusions} busy={busy} go={go} onNotice={setNotice}
        onSubmit={persist} onRetryRecord={retryRecord} onRetryConclusion={row=>persist(row,J.saved)}/>:<p role="status">관측일지를 여는 중</p>)}
    </div>
    <p className="jovian-notice" role="status" data-testid="jovian-notice">{notice}</p>
  </main>;
}
