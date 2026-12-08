import { loadRulebook } from './load-rulebook';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { BeltMapView } from './BeltMapView';
import { BeltGapsView } from './BeltGapsView';
import { BeltWorldsView } from './BeltWorldsView';
import { BeltTrojansView } from './BeltTrojansView';
import { BeltDeflectView } from './BeltDeflectView';
import { BeltJournalView } from './BeltJournalView';
import { BELT_LESSON_VIEWS, BELT_MISSION_VIEW, availableBeltMissions, type BeltLessonProps, type BeltView } from './asteroid-belt-routing';
import { beltObservation, type AsteroidBeltMeasurement } from './asteroidBelt';
import { listObservations, listConclusions, saveObservation, saveConclusion, retryObservation, isSessionObservation, type MissionConclusion } from './journal';
import type { Observation, BeltMissionId } from './types';
import { BELT_TEXT } from './asteroid-belt-texts';
import './asteroidBelt.css';
export type { BeltLessonView, BeltView } from './asteroid-belt-routing';

const F = BELT_TEXT.frame;
const titles = Object.fromEntries([...BELT_LESSON_VIEWS,'journal'].map((view,index)=>[view,F.titles[index]]));
const tabNames = Object.fromEntries(BELT_LESSON_VIEWS.map((view,index)=>[view,F.tabs[index]]));
const missionForView = (view: BeltView): BeltMissionId => availableBeltMissions().find(id=>BELT_MISSION_VIEW[id]===view) ?? 'belt-crossing';

export function AsteroidBeltScreen({onBack,initialView='map',onOpenArchive}:{
  onBack:()=>void; initialView?:BeltView; onOpenArchive?:(bodyId:'vesta')=>void;
}) {
  const [view,setView] = useState<BeltView>(initialView);
  const [notice,setNotice] = useState('');
  const [records,setRecords] = useState<Observation[]>([]);
  const [conclusions,setConclusions] = useState<MissionConclusion[]>([]);
  const [ready,setReady] = useState(false);
  const [busy,setBusy] = useState(false);
  const [guideOpen,setGuideOpen] = useState(false);
  const [reduced,setReduced] = useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [initialMission,setInitialMission] = useState<BeltMissionId>(()=>missionForView(initialView));
  const heading = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLElement>(null);
  const lock = useRef(false);
  const live = useRef(true);
  const guidePending = useRef(false);
  const closeGuide = useRef<(()=>void)|null>(null);
  const guideRetryFocus = useRef<HTMLButtonElement|null>(null);
  useLayoutEffect(()=>{
    if(!guideOpen && guideRetryFocus.current){
      guideRetryFocus.current.focus({preventScroll:true});
      guideRetryFocus.current=null;
    }
  },[guideOpen]);

  async function refresh() {
    const [savedRecords,savedConclusions] = await Promise.all([listObservations(), listConclusions()]);
    if(live.current){setRecords(savedRecords);setConclusions(savedConclusions);setReady(true);}
  }
  useEffect(()=>{
    live.current=true;
    void refresh();
    return()=>{live.current=false;closeGuide.current?.();closeGuide.current=null;};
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
    catch{if(live.current)setNotice('기록을 처리하지 못했어요. 다시 눌러 주세요.');}
    finally{lock.current=false;if(live.current)setBusy(false);}
  }
  function go(next: BeltView) {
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
    if(view==='map'||(view==='journal'&&initialView==='journal'))onBack();
    else go('map');
  }
  useEffect(()=>{
    const listener=(event:KeyboardEvent)=>{
      if(guidePending.current)return;
      if(event.key==='Escape'){
        event.preventDefault();event.stopImmediatePropagation();back();
      }
    };
    window.addEventListener('keydown',listener,true);
    return()=>window.removeEventListener('keydown',listener,true);
  });

  async function openGuide(trigger:HTMLButtonElement) {
    if(lock.current||guidePending.current)return;
    guidePending.current=true;setGuideOpen(true);
    setNotice(current=>current===F.rulebookFailed?'':current);
    const resume=()=>{
      guidePending.current=false;closeGuide.current=null;
      if(live.current)setGuideOpen(false);
    };
    try{
      const {openRulebook,closeRulebook}=await loadRulebook();
      if(!live.current){resume();return;}
      if(openRulebook({returnFocus:trigger,onClose:resume,sectionId:'asteroid-belt'}))closeGuide.current=closeRulebook;
      else resume();
    }catch{
      if(live.current)guideRetryFocus.current=trigger;
      resume();
      if(live.current)setNotice(F.rulebookFailed);
    }
  }
  async function record(data:AsteroidBeltMeasurement) {
    const ok=await withLock(async ()=>{
      const observation=beltObservation(data,crypto.randomUUID(),new Date().toISOString());
      if(!observation){setNotice('측정값을 다시 확인해 주세요.');return false;}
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
        if(live.current)setNotice('근거 기록을 먼저 저장해 주세요.');
        return;
      }
      const status=await saveConclusion(row);
      if(live.current)setNotice(status.persistent?successMessage:'미션 완료 · 이 탭에 임시 보관');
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
  function onTabs(event:ReactKeyboardEvent<HTMLButtonElement>,tab:BeltView) {
    if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
    event.preventDefault();event.stopPropagation();
    const index=BELT_LESSON_VIEWS.findIndex(x=>x===tab);
    go(BELT_LESSON_VIEWS[(index+(event.key==='ArrowRight'?1:-1)+BELT_LESSON_VIEWS.length)%BELT_LESSON_VIEWS.length]);
  }
  const count=availableBeltMissions();
  const completed=conclusions.filter(row=>count.some(id=>id===row.id)&&row.completed).length;
  const lessonProps:BeltLessonProps={reduced,suspended:guideOpen,busy,onRecord:record,go,onOpenArchive};
  return <main ref={root} className="belt-screen" data-testid="belt-screen" data-view={view} aria-label={F.aria} inert={guideOpen}>
    <header>
      <button type="button" data-testid="belt-back" disabled={busy} onClick={back}>{F.back}</button>
      <div className="belt-heading"><small>{F.kicker}</small><h1 tabIndex={-1} ref={heading}>{titles[view]}</h1></div>
      <div className="belt-header-actions">
        <button type="button" data-testid="belt-rulebook-open" aria-haspopup="dialog" disabled={busy||guideOpen} onClick={event=>void openGuide(event.currentTarget)}>{F.rulebook}</button>
        <button type="button" data-testid="belt-journal-open" aria-pressed={view==='journal'} disabled={busy} onClick={()=>go('journal')}>{F.journalButton(completed,count.length)}</button>
      </div>
    </header>
    {BELT_LESSON_VIEWS.length>1 && <nav className="belt-tabs" role="tablist" aria-label={F.tabsAria}>
      {BELT_LESSON_VIEWS.map(tab=><button type="button" role="tab" key={tab} data-testid={`belt-tab-${tab}`} id={`belt-tab-${tab}`} aria-selected={view===tab} aria-controls="belt-panel" disabled={busy} onKeyDown={event=>onTabs(event,tab)} onClick={()=>go(tab)}>{tabNames[tab]}</button>)}
    </nav>}
    <div className="belt-content" id="belt-panel" ref={content} role={view==='journal'?'region':'tabpanel'} aria-labelledby={view==='journal'?undefined:`belt-tab-${view}`}>
      {view==='map'&&<BeltMapView {...lessonProps}/>}
      {view==='gaps'&&<BeltGapsView {...lessonProps}/>}
      {view==='worlds'&&<BeltWorldsView {...lessonProps}/>}
      {view==='trojans'&&<BeltTrojansView {...lessonProps}/>}
      {view==='deflect'&&<BeltDeflectView {...lessonProps}/>}
      {view==='journal'&&(ready?<BeltJournalView initialMission={initialMission} records={records} conclusions={conclusions} busy={busy} go={go} onNotice={setNotice}
        onSubmit={persist} onRetryRecord={retryRecord} onRetryConclusion={row=>persist(row,'근거와 결론을 저장했어요.')}/>:<p role="status">관측일지를 여는 중</p>)}
    </div>
    <p className="belt-notice" role="status" data-testid="belt-notice">{notice}</p>
  </main>;
}
