import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { Observation, Settings, WorldSample } from '../types';
import { listObservations } from '../journal';
import type { DriveSnapshot, SurfaceScene, SurfacePose } from './scene';
import { MAP_ID, MAP_VERSION, MAP_LABEL, ROUTE, SITES, terrainHeight } from './terrain';
import InstrumentTools, { SurfaceEvidence } from './InstrumentTools';
import { advanceRadar, radarColumnPoint, validSurfaceResult } from './instruments';
import type { SurfaceContext, SurfaceInstrument, SurfaceResult } from './instruments';
import {
  createSurfaceRun, listSurfaceRuns, saveSurfaceRun, listSurfaceDrafts,
  saveSurfaceDraft, newSurfaceDraft, discardSurfaceDraft, makeSurfaceObservation,
  commitSurfaceObservation, submitSurfaceConclusion, validateSurfaceConclusion,
} from './storage';
import type { SurfaceRun, SurfaceDraft, SurfaceWriteStatus, SurfaceConclusionInput } from './storage';
import { createLightweightSurfaceScene } from './lightweight';
import './surface.css';

export type SurfaceScreenProps = {
  world: WorldSample;
  settings: Settings;
  onBack: () => void;
  onBegin?: () => WorldSample;
  forceLightweight?: boolean;
};

type View = 'rear' | 'mast' | 'top';
type Tool = SurfaceInstrument | 'journal';
type Goal = 'A' | 'B' | 'C' | 'journal';
type Input = { throttle: number; steer: number; brake: boolean };
type Drafts = Partial<Record<SurfaceInstrument, SurfaceDraft>>;
const INITIAL_POSE: SurfacePose = {
  ...SITES.spawn, y: terrainHeight(SITES.spawn.x, SITES.spawn.z),
  headingDeg: Math.atan2(SITES.A.x - SITES.spawn.x, SITES.spawn.z - SITES.A.z) * 180 / Math.PI,
};
const TOOLS: { id: Tool; icon: string; title: string; sub: string }[] = [
  { id: 'optical', icon: '◎', title: '광학 관측', sub: 'Mastcam-Z' },
  { id: 'spectrometer', icon: '◇', title: '암석 분석', sub: 'SuperCam' },
  { id: 'radar', icon: '≋', title: '지하 탐사', sub: 'RIMFAX' },
  { id: 'journal', icon: '▤', title: '탐사 일지', sub: '관측 증거' },
];
const VIEWS: { id: View; title: string }[] = [
  { id: 'rear', title: '로버 뒤' }, { id: 'mast', title: '마스트' }, { id: 'top', title: '위에서' },
];
const GOALS: Record<Goal, { title: string; site?: { x: number; z: number }; tip: string }> = {
  A: { title: 'A · 층이 드러난 바위', site: SITES.A, tip: '겹겹의 줄을 촬영하고 특징을 표시하세요.' },
  B: { title: 'B · 비교 암석', site: SITES.B, tip: '밝은 표면과 어두운 표면의 신호를 비교하세요.' },
  C: { title: 'C · 레이더 주행로', site: SITES.C0, tip: '측정을 시작하고 두 표식 사이를 천천히 달려요.' },
  journal: { title: '탐사 일지', tip: '서로 다른 두 지점의 증거로 관찰과 해석을 설명하세요.' },
};
const KIND_BY_TOOL = { optical: 'opticalPhoto', spectrometer: 'rockPair', radar: 'radarLine' } as const;
const TOOL_BY_KIND = { opticalPhoto: 'optical', rockPair: 'spectrometer', radarLine: 'radar' } as const;
const neutral: Input = { throttle: 0, steer: 0, brake: false };
const completeForRecord = (r:SurfaceResult,photo?:Blob) => validSurfaceResult(r,photo) && !(r.kind==='opticalPhoto'&&r.siteId==='A'&&!r.annotation);
const isTextControl = (target: EventTarget | null) => target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT', 'A'].includes(target.tagName));
const isButton = (target: EventTarget|null) => target instanceof HTMLButtonElement;

function SurfaceMap({ pose, goal, selectedColumn, antenna, onGoal }: {pose: SurfacePose; goal: Goal; selectedColumn?: number | null; antenna?: {x:number;z:number}; onGoal?: (goal: Goal) => void}) {
  const selected = typeof selectedColumn === 'number' ? radarColumnPoint(selectedColumn) : null;
  const pin = (key: 'A' | 'B' | 'C', x: number, z: number) => <g key={key}>
    <circle cx={x} cy={z} r={goal === key ? 4.8 : 4} fill="#291d19" stroke={goal === key ? '#f9df9d' : '#dbb58a'} strokeWidth="1"/>
    <text x={x} y={z + 1.6} fontSize="4.6" textAnchor="middle" fill="#fff7df" fontWeight="700">{key}</text>
  </g>;
  return <div className="surface-map" data-testid="surface-map">
    <svg role="img" aria-label="예제로 교육용 탐사 지도. A 촬영, B 암석, C 레이더." viewBox="0 0 120 100">
      <rect width="120" height="100" rx="4" fill="#51372a"/>
      <g stroke="#b4946e" opacity=".35" strokeWidth=".7" fill="none">
        {[18, 30, 44, 59, 74, 88].map((y,i) => <path key={y} d={`M0 ${y} C 26 ${y-15}, 55 ${y+10}, 78 ${y-4} S 110 ${y-9+i}, 120 ${y+2}`}/>)}
      </g>
      <polyline points={ROUTE.map(p=>p.x+','+p.z).join(' ')} fill="none" stroke="#f2cc9a" strokeWidth="1.1" strokeDasharray="2.5 2"/>
      <path d={`M${SITES.C0.x} ${SITES.C0.z} H${SITES.C1.x}`} fill="none" stroke="#eae196" strokeWidth="2.5"/>
      <circle cx={SITES.spawn.x} cy={SITES.spawn.z} r="2.7" stroke="#e0e1cf" fill="#302922" strokeWidth=".8"/>
      {pin('A', SITES.A.x, SITES.A.z)}{pin('B', SITES.B.x, SITES.B.z)}{pin('C', SITES.C0.x, SITES.C0.z)}
      {antenna&&<circle cx={antenna.x} cy={antenna.z} r="1.6" fill="#ffe06b" stroke="#1c1b12" strokeWidth=".8"/>}
      {selected && <g><circle cx={selected.x} cy={selected.z} r="3" stroke="#fff" fill="#b6f0ff" strokeWidth="1"/></g>}
      <g transform={`translate(${pose.x},${pose.z}) rotate(${pose.headingDeg})`}><path d="M0 -4.5 L 3.4 3 L 0 1.6 L -3.4 3 Z" fill="#85dfe4" stroke="#08191d" strokeWidth=".8"/></g>
      <text x="110" y="9" fill="#fff4dc" textAnchor="middle" fontSize="5">N↑</text>
      <path d="M95 91 H115 M95 89 V93 M115 89 V93" stroke="#fff4dc" strokeWidth=".8"/>
      <text x="105" y="88" fill="#fff4dc" fontSize="4" textAnchor="middle">20m</text>
    </svg>
    {onGoal && <div className="surface-map-goals">{(['A','B','C'] as const).map(g => <button type="button" key={g} aria-pressed={goal===g} onClick={()=>onGoal(g)}>{g} 목표</button>)}</div>}
  </div>;
}

function useRecordPhoto(blob: Blob | undefined) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!blob?.size) { setUrl(''); return; }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

function RunRecord({ record, checked, cited, onCheck, onCite, guided }: {record: Observation; checked: boolean; cited: boolean; onCheck:()=>void; onCite:()=>void; guided:boolean}) {
  const image = useRecordPhoto(record.photo);
  const result = record.measurement.marsSurface;
  if (!result) return null;
  return <article className="surface-record">
    {image && <img src={image} alt="기록한 모의 관측 이미지"/>}
    <div><strong>{record.measurement.title}</strong><p>{record.measurement.summary}</p><small>{result.siteId} · {result.origin === 'lightweight' ? '경량 모의 관측' : '교육용 모의 관측'}</small></div>
    <details><summary>관측 자료 펼치기</summary><SurfaceEvidence result={result} photo={record.photo}/></details>
    {guided && <div className="surface-record-select">
      <label><input type="checkbox" checked={checked} onChange={onCheck}/> 근거 선택</label>
      <label><input type="radio" name="surface-cited" checked={cited} disabled={!checked} onChange={onCite}/> 설명에 연결</label>
    </div>}
  </article>;
}

function SurfaceJournalPane({ run, records, onClose, onSubmit, busy }: {run:SurfaceRun; records:Observation[]; onClose:()=>void; onSubmit:(conclusion:SurfaceConclusionInput)=>Promise<boolean>; busy:boolean}) {
  const prior = run.conclusion;
  const [recordIds,setRecordIds] = useState<string[]>(prior?.recordIds ?? []);
  const [cited,setCited] = useState(prior?.citedRecordId ?? '');
  const [observed,setObserved] = useState(prior?.observed ?? '');
  const [interpretation,setInterpretation] = useState(prior?.interpretation ?? '');
  const [question,setQuestion] = useState(prior?.question ?? '');
  const [feedback,setFeedback] = useState('');
  const completed = !!run.conclusion;
  const guided = run.mode==='guided';
  function toggle(id:string) {
    if(recordIds.includes(id)) { setRecordIds(recordIds.filter(r=>r!==id)); if(cited===id)setCited(''); }
    else { setRecordIds([...recordIds,id]); if(!cited)setCited(id); }
  }
  return <section className="surface-journal" aria-label="표면 탐사 일지" data-testid="surface-journal">
    <header><div><span className="surface-kicker">탐사 증거</span><h2>나의 탐사 일지</h2></div><button onClick={onClose}>닫기</button></header>
    {records.length ? records.map(r=><RunRecord key={r.id} record={r} checked={recordIds.includes(r.id)} cited={cited===r.id} onCheck={()=>toggle(r.id)} onCite={()=>setCited(r.id)} guided={guided}/>) : <p className="surface-note">광학 관측·암석 분석·지하 탐사에서 기록하기를 선택하면 여기에 표시돼요.</p>}
    {guided && <form className="surface-conclusion" onSubmit={async e=>{ e.preventDefault(); const input={recordIds,citedRecordId:cited,observed,interpretation,question};const verdict=validateSurfaceConclusion(input,records,run);if(!verdict.ok){setFeedback(verdict.reason);return;}setFeedback('기록을 확인하는 중…');if(await onSubmit(input))setFeedback('탐구 설명이 관측일지에 저장되었습니다.');else setFeedback('저장 상태를 확인한 뒤 다시 제출하세요.'); }}>
      <h3>관찰에서 해석으로</h3>
      <p>서로 다른 두 지점의 관측 자료를 선택하고 설명할 근거 하나에 연결하세요.</p>
      <label>내가 본 것<textarea data-testid="surface-observed" required value={observed} onChange={e=>setObserved(e.target.value)} placeholder="예: A 사진에서 겹겹의 줄을 관찰했다."/></label>
      <label>내 해석<textarea data-testid="surface-interpretation" required value={interpretation} onChange={e=>setInterpretation(e.target.value)} placeholder="예: 여러 시기에 물질이 쌓였을 가능성이 있다."/></label>
      <label>더 확인할 것 (선택)<textarea value={question} onChange={e=>setQuestion(e.target.value)} placeholder="다른 방향에서 측정하면 어떤 결과가 나올까?"/></label>
      <button type="submit" className="surface-primary" data-testid="surface-submit" disabled={busy || !observed.trim() || !interpretation.trim() || recordIds.length<2 || !cited}>{completed?'설명 다시 저장':'탐구 설명 저장'}</button>
      <p role="status">{feedback || (completed ? '탐구 완료 · 관측일지에 기록했습니다.' : '')}</p>
    </form>}
  </section>;
}

export function SurfaceScreen({world, settings, onBack, onBegin, forceLightweight=false}:SurfaceScreenProps) {
  const [phase,setPhase] = useState<'brief'|'loading'|'active'|'error'>('brief');
  const [lightweight,setLightweight] = useState(forceLightweight);
  const [mode,setMode] = useState<'guided'|'free'>('guided');
  const [existing,setExisting] = useState<SurfaceRun[]>([]);
  const [briefReady,setBriefReady] = useState(false);
  const [run,setRun] = useState<SurfaceRun|null>(null);
  const [drafts,setDrafts] = useState<Drafts>({});
  const [records,setRecords] = useState<Observation[]>([]);
  const [tool,setTool] = useState<Tool|null>(null);
  const [view,setView] = useState<View>('rear');
  const [snapshot,setSnapshot] = useState<DriveSnapshot|null>(null);
  const [goal,setGoal] = useState<Goal>('A');
  const [radarActive,setRadarActive] = useState(false);
  const [collapsed,setCollapsed] = useState(false);
  const [showTools,setShowTools] = useState(false);
  const [showMap,setShowMap] = useState(true);
  const [oneHand,setOneHand] = useState(false);
  const [rightHand,setRightHand] = useState(false);
  const [large,setLarge] = useState(false);
  const [busy,setBusy] = useState(false);
  const [returnPrompt,setReturnPrompt] = useState(false);
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  const [generation,setGeneration] = useState(0);
  const [conflict,setConflict] = useState(false);
  const conflictRef=useRef(false);
  const host=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null),heading=useRef<HTMLHeadingElement>(null);
  const toolTrigger=useRef<HTMLButtonElement|null>(null);
  const scene=useRef<SurfaceScene|null>(null);
  const sceneInitialPose=useRef<SurfacePose>(INITIAL_POSE);
  const snapshotRef=useRef<DriveSnapshot|null>(null);
  const returnView=useRef<View>('rear');
  const beginRef=useRef(false);
  const worldRef=useRef(world);
  const runRef=useRef<SurfaceRun|null>(null);
  const draftsRef=useRef<Drafts>({});
  const toolRef=useRef<Tool|null>(null);
  const radarRef=useRef(false);
  const phaseRef=useRef(phase);
  const busyRef=useRef(false);
  const promptRef=useRef(false);
  const selectedGoalRef=useRef<Goal>('A');
  const selectedViewRef=useRef<View>('rear');
  const mounted=useRef(true);
  const queue=useRef<Promise<unknown>>(Promise.resolve());
  const heldKeys=useRef(new Set<string>());
  const heldPointers=useRef(new Map<number,string>());
  const prevRadarStep=useRef<DriveSnapshot|null>(null);
  const pendingInput=useRef<Input>(neutral);
  const uiTick=useRef(0),lastRadarSave=useRef(0),lastRunSave=useRef(0);
  const radarDirty=useRef(false);
  const lastCheckpoint=useRef('');
  const [activeControls,setActiveControls] = useState<string[]>([]);

  function enqueue<T>(task:()=>Promise<T>):Promise<T>{
    const next = queue.current.then(task,task);
    queue.current = next.catch(()=>undefined);
    return next;
  }

  function updateRun(next:SurfaceRun) {runRef.current=next;if(mounted.current)setRun(next);}
  function publishDrafts(){if(mounted.current)setDrafts({...draftsRef.current});}
  function setPhaseNow(next:typeof phase){phaseRef.current=next;setPhase(next);}
  function setBusyNow(next:boolean){busyRef.current=next;setBusy(next);}
  function setPrompt(next:boolean){promptRef.current=next;setReturnPrompt(next);}
  function setGoalNow(next:Goal){selectedGoalRef.current=next;setGoal(next);}
  function setViewNow(next:View){selectedViewRef.current=next;setView(next);scene.current?.setView(next);}
  function setToolNow(next:Tool|null){toolRef.current=next;setTool(next);}
  function reportStatus(status:SurfaceWriteStatus, message:string) {
    if (!mounted.current) return;
    if(status.conflict){conflictRef.current=true;setConflict(true);releaseInputs(true);setNotice('다른 탭에서 먼저 저장했습니다. 최신 회차를 불러오거나 새 회차를 시작하세요.');}
    else if(!status.persistent)setNotice(status.reason||'이번 탭에 임시 보관 중 · 저장 공간과 브라우저 상태를 확인하고 다시 저장하세요.');
    else if(message)setNotice(message);
  }
  function checkpoint(current:SurfaceRun):SurfaceRun{
    const safe = snapshotRef.current?.safePose;
    return {...current, poseM:safe?[safe.x,safe.y,safe.z]:current.poseM, headingDeg:safe?.headingDeg??current.headingDeg, camera:selectedViewRef.current, goal:selectedGoalRef.current};
  }
  function applyRunStatus(current:SurfaceRun,status:SurfaceWriteStatus) {
    if(runRef.current?.id!==current.id)return;
    updateRun({...current,revision:status.persistent ? (status.revision??current.revision):current.revision,updatedAt:new Date().toISOString()});
  }
  function persistRun(message=''):Promise<SurfaceWriteStatus|undefined>{
    return enqueue(async()=>{const current=runRef.current;
      if(!current)return undefined;
      const next=checkpoint(current);
      const status=await saveSurfaceRun(next); applyRunStatus(next,status); reportStatus(status,message);
      if(status.persistent)lastCheckpoint.current=JSON.stringify([next.id,next.poseM,next.headingDeg,next.camera,next.goal]);
      return status;
    });
  }
  function persistDraft(id:SurfaceInstrument,message=''):Promise<SurfaceWriteStatus|undefined>{
    const queuedDraftId=draftsRef.current[id]?.id;
    return enqueue(async()=>{const draft=draftsRef.current[id];if(!draft||draft.id!==queuedDraftId)return undefined;
      const status=await saveSurfaceDraft(draft);
      const latest=draftsRef.current[id];
      if(status.persistent&&latest?.id===draft.id)draftsRef.current[id]={...latest,revision:status.revision??draft.revision};
      publishDrafts();reportStatus(status,message);
      return status;
    });
  }

  const releaseInputs=useCallback((hard=false)=>{
    const hadInput=heldKeys.current.size>0||heldPointers.current.size>0||pendingInput.current.throttle!==0||pendingInput.current.steer!==0||pendingInput.current.brake;
    heldKeys.current.clear();heldPointers.current.clear();pendingInput.current=neutral;
    if(mounted.current)setActiveControls([]);
    const current=scene.current;
    current?.setInput(neutral);
    if(hard){
      prevRadarStep.current=null;
      if(current){
        const before=current.snapshot();
        // Focusing an observation button must not restart the stationary timer.
        if(hadInput||before.moving||Math.abs(before.speed)>=.02)current.stop();
        snapshotRef.current=current.snapshot();
        if(mounted.current)setSnapshot(snapshotRef.current);
      }
    }
  },[]);
  function canDrive(){
    return phaseRef.current==='active' && !promptRef.current && !conflictRef.current && !busyRef.current && (!toolRef.current || toolRef.current==='radar');
  }
  function updateInputs(){
    const codes = new Set([...heldKeys.current,...heldPointers.current.values()]);
    if(!canDrive()){releaseInputs();return;}
    const f=codes.has('forward')||codes.has('forwardLeft')||codes.has('forwardRight');
    const b=codes.has('back');
    const l=codes.has('left')||codes.has('forwardLeft');
    const r=codes.has('right')||codes.has('forwardRight');
    const input={throttle:Number(f)-Number(b),steer:Number(r)-Number(l),brake:codes.has('brake')||(f&&b)};
    pendingInput.current=input;scene.current?.setInput(input);setActiveControls([...codes]);
  }
  function drivePress(e:ReactPointerEvent<HTMLButtonElement>,code:string){
    if(!canDrive())return;
    e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
    heldPointers.current.set(e.pointerId,code);updateInputs();
  }
  function driveRelease(e:ReactPointerEvent<HTMLButtonElement>){
    heldPointers.current.delete(e.pointerId);updateInputs();
  }
  function setRadarNow(active:boolean){
    radarRef.current=active;setRadarActive(active);prevRadarStep.current=null;
    const draft=draftsRef.current.radar;
    if(active&&lightweight&&draft?.result?.kind==='radarLine'&&draft.result.origin==='simulation'){draftsRef.current.radar={...draft,result:{...draft.result,origin:'lightweight'}};publishDrafts();radarDirty.current=true;}
    scene.current?.setRadarLimit(active);
    if(!active && radarDirty.current){radarDirty.current=false;void persistDraft('radar');}
  }

  function currentContext(snap=snapshotRef.current):SurfaceContext{
    const p=snap?.pose??sceneInitialPose.current,r=runRef.current;
    return {runId:r?.id??'',mapId:r?.mapId??MAP_ID,mapVersion:r?.mapVersion??MAP_VERSION,origin:lightweight?'lightweight':'simulation',poseM:[p.x,p.y,p.z],headingDeg:p.headingDeg};
  }

  function onStep(next:DriveSnapshot){
    snapshotRef.current=next;
    const draft=draftsRef.current.radar;
    if(radarRef.current && draft?.result?.kind==='radarLine' && prevRadarStep.current){
      const result=advanceRadar(draft.result,prevRadarStep.current,next);
      if(result!==draft.result){draftsRef.current.radar={...draft,result};radarDirty.current=true;}
    }
    prevRadarStep.current=radarRef.current?next:null;
    const now=performance.now();
    if(now-uiTick.current>=120){uiTick.current=now;setSnapshot(next);if(radarDirty.current)publishDrafts();}
    if(radarDirty.current && now-lastRadarSave.current>=1250){
      lastRadarSave.current=now;radarDirty.current=false;void persistDraft('radar');
    }
    if(now-lastRunSave.current>=5000 && runRef.current && phaseRef.current==='active' && !conflictRef.current && !busyRef.current && !promptRef.current){
      lastRunSave.current=now;const c=checkpoint(runRef.current);
      if(lastCheckpoint.current!==JSON.stringify([c.id,c.poseM,c.headingDeg,c.camera,c.goal]))void persistRun();
    }
  }

  async function refreshRecords(runId:string){
    const list=(await listObservations()).filter(r=>r.measurement.marsSurface?.runId===runId);
    if(mounted.current && runRef.current?.id===runId)setRecords(list);
    return list;
  }
  async function begin(resume?:SurfaceRun,light=forceLightweight){
    if(phaseRef.current!=='brief' || !briefReady || busyRef.current)return;
    setBusyNow(true);setNotice('');setError('');setConflict(false);conflictRef.current=false;
    if(!beginRef.current){worldRef.current=onBegin?.()??world;beginRef.current=true;}
    setLightweight(light);setPhaseNow('loading');
    const validResume=resume?.mapId===MAP_ID && resume.mapVersion===MAP_VERSION;
    const initial=validResume ? resume : createSurfaceRun({mapId:MAP_ID,mapVersion:MAP_VERSION,mode,poseM:[INITIAL_POSE.x,INITIAL_POSE.y,INITIAL_POSE.z],headingDeg:INITIAL_POSE.headingDeg,camera:'rear',goal:'A'});
    updateRun(initial);setGoalNow(initial.goal);setViewNow(initial.camera);
    sceneInitialPose.current={x:initial.poseM[0],y:initial.poseM[1],z:initial.poseM[2],headingDeg:initial.headingDeg};
    const loaded=validResume?await listSurfaceDrafts(initial.id):[];
    if(!mounted.current)return;
    draftsRef.current={};
    for(const draft of loaded){
      if(draft.result?.mapVersion===MAP_VERSION || !draft.result)draftsRef.current[TOOL_BY_KIND[draft.kind]]=draft;
    }
    publishDrafts();
    await refreshRecords(initial.id);
    if(!mounted.current)return;
    if(!validResume){
      await persistRun();
      if(!mounted.current)return;
    }
    setBusyNow(false);
    setGeneration(x=>x+1);
  }

  function openTool(next:Tool,trigger?:HTMLButtonElement){
    if(phaseRef.current!=='active'||busyRef.current||promptRef.current)return;
    if(trigger)toolTrigger.current=trigger;
    if(toolRef.current===next && next==='radar'){setCollapsed(c=>!c);return;}
    if(radarRef.current){setRadarNow(false);}
    releaseInputs(true);
    if(!toolRef.current||toolRef.current==='radar')returnView.current=selectedViewRef.current;
    if(next==='optical'||next==='spectrometer')setViewNow('mast');
    else if(toolRef.current==='optical'||toolRef.current==='spectrometer')setViewNow(returnView.current);
    setToolNow(next);setCollapsed(false);
    if(next==='journal'){if(runRef.current)void refreshRecords(runRef.current.id);}
    else if(draftsRef.current[next])setNotice('작성 중인 관측을 이어서 할 수 있어요.');
    setTimeout(()=>{const panel=host.current?.querySelector<HTMLElement>('.surface-panel-wrapper');panel?.focus();},0);
  }
  function closeTool(){
    const current=toolRef.current;
    if(current==='radar' && radarRef.current) {setCollapsed(true);return;}
    releaseInputs(true);
    if(current==='optical'||current==='spectrometer')setViewNow(returnView.current);
    if(current==='radar')setRadarNow(false);
    setToolNow(null);setCollapsed(false);
    const control=toolTrigger.current;
    requestAnimationFrame(()=>control?.focus({preventScroll:true}));
  }
  function draftChange(result:SurfaceResult|null,photo?:Blob){
    const current=toolRef.current;
    const activeRun=runRef.current;
    if(!current || current==='journal'||!activeRun)return;
    const previous=draftsRef.current[current];
    if(!result){
      if(previous){
        void enqueue(async()=>{
          const latest=draftsRef.current[current];
          if(!latest||latest.id!==previous.id)return;
          const status=await discardSurfaceDraft(latest);reportStatus(status,'');
          if(status.persistent&&draftsRef.current[current]?.id===latest.id){delete draftsRef.current[current];publishDrafts();}
        });
      }
      return;
    }
    const draft=previous??newSurfaceDraft(activeRun.id,result.kind);
    if(result.kind==='radarLine'&&previous?.result?.kind==='radarLine'&&radarRef.current)result={...previous.result,selectedColumn:result.selectedColumn};
    draftsRef.current[current]={...draft,result,photo,updatedAt:new Date().toISOString()};
    publishDrafts();
    void persistDraft(current);
  }

  async function commitTool(id:SurfaceInstrument, announce=true):Promise<boolean>{
    const currentDraft=draftsRef.current[id];
    if(!currentDraft?.result || !completeForRecord(currentDraft.result,currentDraft.photo))return false;
    return enqueue(async()=>{
      const d=draftsRef.current[id],r=runRef.current;
      if(!d?.result||d.id!==currentDraft.id||!r)return false;
      const observation=makeSurfaceObservation({id:d.id,world:worldRef.current,settings,result:d.result,photo:d.photo});
      const next=checkpoint(r);
      const status=await commitSurfaceObservation(d,observation,next);
      reportStatus(status,announce?'관측일지에 기록했습니다.':'');
      if(!status.persistent)return false;
      if(draftsRef.current[id]?.id===d.id)delete draftsRef.current[id];
      publishDrafts();applyRunStatus(next,status);
      const nextRecords=await refreshRecords(r.id);
      if(next.mode==='guided'){
        const completed=new Set(nextRecords.filter(o=>o.measurement.marsSurface && validSurfaceResult(o.measurement.marsSurface,o.photo,true)).map(o=>o.measurement.marsSurface?.siteId));
        setGoalNow(!completed.has('A')?'A':!completed.has('B')?'B':!completed.has('C')?'C':'journal');
      }
      return true;
    });
  }

  async function saveSelected(){
    const current=toolRef.current;
    if(!current||current==='journal'||busyRef.current)return;
    setBusyNow(true);setRadarNow(false);releaseInputs(true);
    try{if(await commitTool(current)){closeTool();await persistRun();}}
    finally{if(mounted.current)setBusyNow(false);}
  }

  async function submitConclusion(conclusion:SurfaceConclusionInput){
    if(busyRef.current||!runRef.current)return false;
    setBusyNow(true);releaseInputs(true);
    try {
      return await enqueue(async()=>{
        const current=runRef.current;if(!current)return false;
        const status=await submitSurfaceConclusion(checkpoint(current),conclusion);
        reportStatus(status,'탐구 완료 · 관측일지에 저장했습니다.');
        if(status.persistent) {
          const latest=(await listSurfaceRuns()).find(r=>r.id===current.id);
          if(latest)updateRun(latest);else await refreshRecords(current.id);
        }
        return status.persistent;
      });
    } finally {if(mounted.current)setBusyNow(false);}
  }

  function tryReturn(){
    if(promptRef.current){setPrompt(false);return;}
    if(busyRef.current&&phaseRef.current!=='loading')return;
    releaseInputs(true);setRadarNow(false);
    if(Object.keys(draftsRef.current).length && phaseRef.current==='active'){setPrompt(true);return;}
    if(phaseRef.current==='active'){
      setBusyNow(true);
      void persistRun().then(()=>{if(mounted.current)onBack();});
    }else onBack();
  }

  async function confirmReturn(discard:boolean){
    if(busyRef.current)return;
    setBusyNow(true);releaseInputs(true);setRadarNow(false);
    let success=true;
    for(const id of Object.keys(draftsRef.current) as SurfaceInstrument[]){
      const d=draftsRef.current[id];if(!d)continue;
      if(discard){
        const status=await enqueue(()=>discardSurfaceDraft(draftsRef.current[id]??d));
        reportStatus(status,'');
        if(status.persistent){delete draftsRef.current[id];publishDrafts();}
        else success=false;
      }else if(d.result && completeForRecord(d.result,d.photo)){
        if(!await commitTool(id,false))success=false;
      }else if(!(await persistDraft(id))?.persistent)success=false;
    }
    const status=await persistRun();
    if(!status?.persistent&&!discard)success=false;
    if(success){onBack();return;}
    setBusyNow(false);
    setNotice('저장하지 못한 관측이 있어 복귀하지 않았습니다. 다시 저장하거나 계속 관측하세요.');
  }

  async function recoverConflict(copy:boolean){
    releaseInputs(true);setRadarNow(false);setBusyNow(true);
    try{
      const current=runRef.current;
      if(!current)return;
      const latest=(await listSurfaceRuns()).find(x=>x.id===current.id);
      if(!copy && latest){
        sceneInitialPose.current={x:latest.poseM[0],y:latest.poseM[1],z:latest.poseM[2],headingDeg:latest.headingDeg};
        updateRun(latest);setGoalNow(latest.goal);setViewNow(latest.camera);
        const stored=await listSurfaceDrafts(latest.id);draftsRef.current={};
        for(const d of stored)draftsRef.current[TOOL_BY_KIND[d.kind]]=d;
        publishDrafts();await refreshRecords(latest.id);
      }else{
        const pose=checkpoint(current);
        const next=createSurfaceRun({mapId:MAP_ID,mapVersion:MAP_VERSION,mode:current.mode,poseM:pose.poseM,headingDeg:pose.headingDeg,camera:pose.camera,goal:pose.goal});
        updateRun(next);draftsRef.current={};publishDrafts();setRecords([]);
        sceneInitialPose.current={x:next.poseM[0],y:next.poseM[1],z:next.poseM[2],headingDeg:next.headingDeg};
        await persistRun();
      }
      setConflict(false);conflictRef.current=false;setToolNow(null);setPhaseNow('loading');setGeneration(n=>n+1);
    }finally{if(mounted.current)setBusyNow(false);}
  }

  useEffect(()=>{
    mounted.current=true;
    let active=true;
    heading.current?.focus({preventScroll:true});
    void listSurfaceRuns().then(r=>{if(active){setExisting(r.filter(x=>x.mapId===MAP_ID&&x.mapVersion===MAP_VERSION));setBriefReady(true);}}).catch(()=>{if(active)setBriefReady(true);});
    return ()=>{active=false;mounted.current=false;releaseInputs(true);};
  },[releaseInputs]);

  useEffect(()=>{
    if(generation===0||!canvas.current)return;
    const abort=new AbortController();
    let opened:SurfaceScene|null=null,done=false;
    const initialPose=sceneInitialPose.current;
    const options={mobile:window.matchMedia('(max-width: 900px), (pointer: coarse)').matches,initialPose,onStep,onError:(e:unknown)=>{
      if(!done&&mounted.current){setError(e instanceof Error?e.message:'렌더링 실패');setPhaseNow('error');releaseInputs(true);}
    },signal:abort.signal};
    const node=canvas.current;
    const create=lightweight?Promise.resolve().then(()=>createLightweightSurfaceScene(node,options)):import('./scene').then(m=>m.createSurfaceScene(node,options));
    void create.then(controller=>{
      if(done||!mounted.current||abort.signal.aborted){controller.dispose();return;}
      opened=controller;scene.current=controller;controller.setView(selectedViewRef.current);
      snapshotRef.current=controller.snapshot();setSnapshot(snapshotRef.current);
      setPhaseNow('active');setError('');setBusyNow(false);
      heading.current?.focus({preventScroll:true});
    }).catch(e=>{if(!done&&mounted.current){setError(e instanceof Error?e.message:'표면 자료를 불러오지 못했습니다.');setPhaseNow('error');setBusyNow(false);}});
    return ()=>{done=true;abort.abort();if(opened){opened.dispose();if(scene.current===opened)scene.current=null;}prevRadarStep.current=null;};
  },[generation]);

  useEffect(()=>{
    const keyMap:Record<string,string>={ArrowUp:'forward',ArrowDown:'back',ArrowLeft:'left',ArrowRight:'right',Space:'brake'};
    const controlled=new Set([...Object.keys(keyMap),'Digit1','Digit2','Digit3','Digit4']);
    function keydown(e:KeyboardEvent){
      if(e.code==='Tab'){
        const scope=host.current?.querySelector<HTMLElement>('.surface-return-dialog')??host.current;
        if(!scope)return;
        const controls=Array.from(scope.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled), summary, [tabindex="0"]')).filter(node=>node.getClientRects().length>0 && !node.closest('[hidden]'));
        if(!controls.length)return;
        if(!scope.contains(document.activeElement) || (!e.shiftKey&&document.activeElement===controls.at(-1)) || (e.shiftKey&&document.activeElement===controls[0])){
          e.preventDefault();controls[e.shiftKey?controls.length-1:0].focus();
        }
        return;
      }
      if(e.code==='Escape'){
        e.stopPropagation();
        if(e.repeat||busyRef.current||conflictRef.current)return;
        if(promptRef.current){setPrompt(false);return;}
        if(toolRef.current){closeTool();return;}
        tryReturn();return;
      }
      if(!controlled.has(e.code))return;
      if(isTextControl(e.target)||(e.code==='Space'&&isButton(e.target)))return;
      e.stopPropagation();
      e.preventDefault();
      const code=keyMap[e.code];
      if(!code||!canDrive())return;
      heldKeys.current.add(code);updateInputs();
    }
    function keyup(e:KeyboardEvent){
      if(!controlled.has(e.code))return;
      if(isTextControl(e.target)||(e.code==='Space'&&isButton(e.target))){const code=keyMap[e.code];if(code){heldKeys.current.delete(code);updateInputs();}return;}
      e.stopPropagation();
      e.preventDefault();
      const code=keyMap[e.code];if(code)heldKeys.current.delete(code);
      updateInputs();
    }
    function onBlur(){releaseInputs(true);}
    function onHidden(){if(document.hidden){releaseInputs(true);if(radarDirty.current){radarDirty.current=false;void persistDraft('radar');}if(phaseRef.current==='active')void persistRun();}}
    function focusIn(e:FocusEvent){if(!host.current?.contains(e.target as Node)||isTextControl(e.target)||isButton(e.target)){const held=heldKeys.current.size>0||heldPointers.current.size>0;const moving=scene.current?.snapshot().moving;releaseInputs(held||!!moving||!host.current?.contains(e.target as Node));}}
    window.addEventListener('keydown',keydown,true);window.addEventListener('keyup',keyup,true);
    window.addEventListener('blur',onBlur);window.addEventListener('orientationchange',onBlur);
    document.addEventListener('visibilitychange',onHidden);document.addEventListener('focusin',focusIn);
    return()=>{window.removeEventListener('keydown',keydown,true);window.removeEventListener('keyup',keyup,true);window.removeEventListener('blur',onBlur);window.removeEventListener('orientationchange',onBlur);document.removeEventListener('visibilitychange',onHidden);document.removeEventListener('focusin',focusIn);};
  });

  useEffect(()=>{
    if(returnPrompt||conflict)host.current?.querySelector<HTMLElement>('.surface-return-dialog button:not(:disabled)')?.focus();
  },[returnPrompt,conflict]);

  const currentPose=snapshot?.pose??sceneInitialPose.current;
  const currentGoal=GOALS[goal];
  const goalDistance=currentGoal.site?Math.hypot(currentGoal.site.x-currentPose.x,currentGoal.site.z-currentPose.z):null;
  const goalBearing=currentGoal.site?(Math.atan2(currentGoal.site.x-currentPose.x,currentPose.z-currentGoal.site.z)*180/Math.PI-currentPose.headingDeg+720)%360:null;
  const draft=tool&&tool!=='journal'?drafts[tool]:undefined;
  const radarData=drafts.radar?.result?.kind==='radarLine'?drafts.radar.result:null;
  const partialRadar=records.find(r=>r.measurement.marsSurface?.kind==='radarLine'&&!r.measurement.marsSurface.complete);
  const resume=existing[0];
  const canDriveNow=phase==='active'&&!busy&&!returnPrompt&&!conflict&&(!tool||tool==='radar');
  const renderDriveButton=(code:string,name:string,symbol:string)=><button key={code} type="button" className="surface-drive-button"
    data-testid={`surface-drive-${code}`} aria-label={name} aria-pressed={activeControls.includes(code)}
    disabled={!canDriveNow}
    onPointerDown={e=>drivePress(e,code)} onPointerUp={driveRelease} onPointerCancel={driveRelease} onLostPointerCapture={driveRelease}
    onKeyDown={e=>{if((e.key===' '||e.key==='Enter')&&!e.repeat){e.preventDefault();heldKeys.current.add(code);updateInputs();}}}
    onKeyUp={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();heldKeys.current.delete(code);updateInputs();}}}
    onBlur={()=>{heldKeys.current.delete(code);updateInputs();}}><span aria-hidden="true">{symbol}</span><small>{name}</small></button>;
  return <div ref={host} className={`mars-surface-screen ${large?'surface-large':''} ${rightHand?'surface-right-hand':''} ${oneHand?'surface-one-hand':''}`}
    role="dialog" aria-modal="true" aria-label="화성 표면 주행"
    data-testid="surface-screen" data-phase={phase} data-ready={phase==='active'} data-mode={lightweight?'lightweight':'3d'}
    data-pose-x={currentPose.x.toFixed(3)} data-pose-y={currentPose.y.toFixed(3)} data-pose-z={currentPose.z.toFixed(3)} data-heading-deg={currentPose.headingDeg.toFixed(2)} data-speed={snapshot?.speed.toFixed(3)??'0'} data-view={view}>
    {phase==='brief' ? <div className="surface-brief"><div className="surface-brief-card"><header><span className="surface-kicker">화성 / 예제로 분화구</span><button type="button" data-testid="surface-return" onClick={tryReturn}>우주선으로 복귀</button></header>
      <div className="surface-brief-hero"><div><h1 ref={heading} tabIndex={-1}>퍼서비어런스를<br/>직접 운전해요</h1><p>120 × 100m 표면을 탐사하며 암석의 층, 표면 신호, 지나온 길 아래 단면을 관측하세요.</p><span className="surface-tag">교육용 재구성 · 약 8~10분</span></div><img src={import.meta.env.BASE_URL+'remaster/mars-2020-perseverance/preview.png'} alt="퍼서비어런스 탐사 로버"/></div>
      <div className="surface-brief-grid"><SurfaceMap pose={INITIAL_POSE} goal="A"/><div className="surface-brief-content"><strong>출발지 → A → B → C</strong><p>A에서 촬영하고 B에서 비교 분석, C에서 레이더 단면을 수집해요.</p><div className="surface-brief-mode" role="group" aria-label="탐사 방식"><button aria-pressed={mode==='guided'} onClick={()=>setMode('guided')}>안내 수업</button><button aria-pressed={mode==='free'} onClick={()=>setMode('free')}>자유 주행</button></div><small>{MAP_LABEL}</small></div></div>
      {resume&&<p className="surface-note">저장된 회차가 있습니다. {resume.conclusion?'탐구 완료':'탐사 진행 중'} · {resume.mode==='guided'?'안내 수업':'자유 주행'}</p>}
      <div className="surface-brief-actions">{resume?<><button type="button" className="surface-primary" data-testid="surface-resume" onClick={()=>void begin(resume)} disabled={!briefReady||busy}>이어서 주행</button><button type="button" data-testid="surface-start" onClick={()=>void begin()} disabled={!briefReady||busy}>출발지로</button></>:<button type="button" className="surface-primary" data-testid="surface-start" onClick={()=>void begin()} disabled={!briefReady||busy}>예제로 탐사 시작</button>}
      {!forceLightweight&&<button type="button" data-testid="surface-lightweight" onClick={()=>void begin(resume,true)} disabled={!briefReady||busy}>경량 보기</button>}</div>
      </div></div>:
      <>
        <div className="surface-scene"><canvas key={generation} ref={canvas} tabIndex={-1} onPointerDown={()=>heading.current?.focus({preventScroll:true})} data-testid="surface-canvas" aria-label="화성 표면 로버 주행 장면" style={{visibility:phase==='active'?'visible':'hidden'}}/></div>
        <header className="surface-hud">
          <div className="surface-objective"><span className="surface-kicker">{lightweight?'경량 모의 관측':'화성 / 예제로 분화구'} · {run?.mode==='free'?'자유 주행':'안내 수업'}</span><h1 ref={heading} tabIndex={-1}>{run?.mode==='free'?'화성 표면 주행':currentGoal.title} {goalDistance!==null&&run?.mode==='guided'&&<span className="surface-distance">{goalDistance.toFixed(0)}m</span>}</h1>{run?.mode!=='free'&&<p>{currentGoal.tip}</p>}{goalBearing!==null&&run?.mode==='guided'&&<span className="surface-bearing"><span style={{transform:`rotate(${goalBearing}deg)`}}>↑</span> 목표 방향</span>}<span className="surface-speed">수업용 주행 속도 · {Math.abs(snapshot?.speed??0).toFixed(2)} m/s</span>{!lightweight&&canvas.current?.dataset.surfaceQuality==='software-low'&&<small className="surface-quality" data-testid="surface-software-quality">경량 렌더링 · Mobile 모델</small>}</div>
          <div className="surface-hud-actions"><button type="button" aria-pressed={large} onClick={()=>setLarge(v=>!v)}>큰글자</button><button type="button" aria-pressed={showMap} onClick={()=>setShowMap(v=>!v)}>지도</button><button type="button" data-testid="surface-return" onClick={tryReturn}>우주선으로 복귀</button></div>
        </header>
        {phase==='loading'&&<div className="surface-loading" role="status"><div><img src={import.meta.env.BASE_URL+'remaster/mars-2020-perseverance/preview.png'} alt=""/><h2>표면 주행 준비 중</h2><p>{lightweight?'위치 지도와 관측 자료':'퍼서비어런스 모델 · 표면 지형'}</p><button onClick={tryReturn}>복귀</button></div></div>}
        {phase==='error'&&<div className="surface-loading" role="alert"><div><h2>표면 자료를 불러오지 못했어요</h2><p>{error}</p><div className="surface-inline-buttons"><button onClick={()=>{setPhaseNow('loading');setGeneration(n=>n+1);}}>다시 시도</button><button data-testid="surface-lightweight" onClick={()=>{setLightweight(true);setPhaseNow('loading');setGeneration(n=>n+1);}}>경량 보기</button><button onClick={tryReturn}>복귀</button></div></div></div>}
        {phase==='active'&&<>
          <aside className="surface-map-overlay" hidden={!showMap}><SurfaceMap pose={currentPose} goal={goal} selectedColumn={radarData?.selectedColumn} antenna={snapshot?.antenna} onGoal={g=>{setGoalNow(g);void persistRun();}}/><span className="surface-map-label">{MAP_LABEL}</span>{lightweight&& !tool && <div className="surface-light-route"><strong>지점으로 이동</strong>{(['A','B','C0','C1'] as const).map(id=><button key={id} data-testid={`surface-light-site-${id}`} onClick={()=>{releaseInputs(true);const c=scene.current;if('goToSite' in (c??{}))(c as ReturnType<typeof createLightweightSurfaceScene>).goToSite(id);}}>{id}</button>)}</div>}</aside>
          <div className="surface-cameras" role="group" aria-label="카메라 시점">{VIEWS.map(v=><button key={v.id} type="button" data-testid={`surface-view-${v.id}`} aria-pressed={view===v.id} onClick={()=>{setViewNow(v.id);void persistRun();}} disabled={tool==='optical'||tool==='spectrometer'||tool==='journal'}>{v.title}</button>)}</div>
          {view==='mast'&&(!tool||tool==='radar')&&<span aria-hidden="true" className="surface-crosshair">+</span>}
          <div className="surface-status" role="status">{notice}</div>
          {snapshot?.warning&&<div className="surface-warning" role="status">{snapshot.warning}</div>}
          {radarActive&&<div className="surface-radar-hud" role="status">RIMFAX 측정 중 · {radarData?.distanceM.toFixed(2)??'0.00'} / 20m <small>후방 안테나 {((snapshot?.antenna.x??71)-71).toFixed(1)}m · C 끝을 통과할 때까지 주행</small></div>}
          <div className="surface-bottom">
            <div className="surface-drive-area"><div className="surface-drive-options"><button type="button" aria-pressed={oneHand} onClick={()=>{releaseInputs(true);setOneHand(v=>!v);}}>한 손 조작</button><button type="button" aria-pressed={rightHand} onClick={()=>{releaseInputs(true);setRightHand(v=>!v);}}>좌우 바꾸기</button></div>
              <div className="surface-drive-pad" role="group" aria-label="로버 운전 패드">
                {oneHand?<>
                  {renderDriveButton('forwardLeft','좌전진','↖')}{renderDriveButton('forward','전진','↑')}{renderDriveButton('forwardRight','우전진','↗')}{renderDriveButton('back','후진','↓')}{renderDriveButton('brake','제동','■')}
                </>:<>
                  {renderDriveButton('left','좌회전','←')}{renderDriveButton('forward','전진','↑')}{renderDriveButton('right','우회전','→')}{renderDriveButton('back','후진','↓')}{renderDriveButton('brake','제동','■')}
                </>}
              </div>
              <small className="surface-key-hint">방향키 · Space 제동</small>
            </div>
            <div className="surface-tool-area">
              <div className="surface-tool-options"><button type="button" onClick={()=>{releaseInputs(true);scene.current?.recover();setNotice('마지막 안전 위치로 복구했어요.');}} disabled={!!returnPrompt||busy}>안전 위치 복구</button><button type="button" className="surface-tool-drawer-toggle" aria-expanded={showTools} onClick={()=>setShowTools(v=>!v)}>탐사 도구 {showTools?'−':'+'}</button></div>
              <div className={`surface-tools ${showTools?'surface-tools-open':''}`}>{TOOLS.map(t=><button key={t.id} type="button" data-testid={`surface-tool-${t.id}`} aria-pressed={tool===t.id} onClick={e=>openTool(t.id,e.currentTarget)} disabled={busy||returnPrompt}><span aria-hidden="true">{t.icon}</span><strong>{t.title}</strong><small>{t.sub}</small></button>)}</div>
            </div>
          </div>
          {tool&&run&&snapshot&&scene.current&&<div className={`surface-panel-wrapper surface-tool-${tool} ${collapsed?'surface-tool-collapsed':''}`} tabIndex={-1}>
            {tool==='radar'&&!radarData&&partialRadar&&<button className="surface-primary" data-testid="surface-continue-radar" onClick={()=>{const result=partialRadar.measurement.marsSurface;if(result?.kind==='radarLine')draftChange({...result,origin:lightweight?'lightweight':'simulation'});}}>저장한 부분 단면 이어서 관측</button>}
            {tool==='journal'?<SurfaceJournalPane run={run} records={records} onClose={closeTool} busy={busy} onSubmit={submitConclusion}/>:<InstrumentTools instrument={tool} context={currentContext(snapshot)} scene={scene.current} snapshot={snapshot} result={draft?.result??null} photo={draft?.photo} onDraftChange={draftChange} onSave={()=>void saveSelected()} onClose={closeTool} radarActive={radarActive} onRadarActive={setRadarNow} collapsed={collapsed} onCollapse={setCollapsed} saving={busy}/>}
          </div>}
          {returnPrompt&&<div className="surface-modal-shade"><section className="surface-return-dialog" role="alertdialog" aria-modal="true" aria-label="관측 초안 복귀">
            <h2>작성 중인 관측이 있어요</h2><p>완성한 자료는 관측일지에, 미완성 자료는 초안에 기록합니다. 임시 보관을 지우면 이번 관측은 복구할 수 없습니다.</p><div className="surface-modal-actions"><button className="surface-primary" data-testid="surface-save-return" disabled={busy} onClick={()=>void confirmReturn(false)}>기록하고 복귀</button><button data-testid="surface-discard-return" disabled={busy} onClick={()=>void confirmReturn(true)}>초안 버리고 복귀</button><button disabled={busy} onClick={()=>setPrompt(false)}>계속 관측</button></div>{notice&&<p role="status">{notice}</p>}
          </section></div>}
          {conflict&&!returnPrompt&&<div className="surface-modal-shade"><section className="surface-return-dialog" role="alertdialog" aria-modal="true" aria-label="저장 충돌"><h2>다른 탭에서 기록을 변경했어요</h2><p>최신 회차를 불러오거나 현재 위치에서 새 회차를 시작하세요.</p><button disabled={busy} onClick={()=>void recoverConflict(false)}>최신 회차 불러오기</button><button disabled={busy} onClick={()=>void recoverConflict(true)}>새 회차에서 계속</button></section></div>}
        </>}
      </>}
  </div>;
}
export default SurfaceScreen;
