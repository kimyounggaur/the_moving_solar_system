import React, { lazy, Suspense } from 'react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { FLIGHT_TEXT as T } from './flight-text';
import { BODIES, BODY_BY_ID, DEFAULT_SETTINGS, getFeature, INSTRUMENTS } from './catalog';
import { availability, dropTime, measure, measureIoVolcano, measureTitanRain, measureParticleAcquisition } from './instruments';
import { InstrumentPanel } from './InstrumentPanel';
import { EarthLessonStatic } from './EarthLessonPanel';
import { JournalPanel } from './JournalPanel';
import { listObservations, saveObservation, linkObservationSource, retryObservation } from './journal';
import { createStaticController, staticImage } from './staticController';
import { SCAN_MS, SITE_INSTRUMENTS, sameAcquisition } from './session';
import type { Axes, CameraMode, FlightController, InstrumentId, Observation, Settings, WorldSample, MissionId, EarthLessonSettings } from './types';
import { isMarsSunsetMeasurement, type MarsSunsetMeasurement } from './marsSunset';
import type { IoVolcanoMeasurement } from './ioVolcano';
import { isTitanRainMeasurement, titanRecordId, type TitanRainMeasurement } from './titanRain';
import { isJupiterMagneticMeasurement, jupiterRecordId, measureJupiterFootprint, JUPITER_HUBBLE_SOURCE_ID, type JupiterMagneticMeasurement } from './jupiterMagnetic';
import './exploration.css';

const MarsSunsetPanel=lazy(()=>import('./MarsSunsetPanel').then(module=>({default:module.MarsSunsetPanel})));
const IoVolcanoPanel=lazy(()=>import('./IoVolcanoPanel').then(module=>({default:module.IoVolcanoPanel})));
const TitanRainPanel=lazy(()=>import('./TitanRainPanel').then(module=>({default:module.TitanRainPanel})));
const JupiterMagneticPanel=lazy(()=>import('./JupiterMagneticPanel').then(module=>({default:module.JupiterMagneticPanel})));
const sunsetSources=['mars-sunset-curiosity','mars-sunset-perseverance','mars-sunset-comparison','sunset-scattering'] as const;

type ScanStatus = 'ready' | 'scanning' | 'result' | 'saved';
const moon = BODY_BY_ID.moon;
const initialWorld: WorldSample = {
  bodyId:'moon',featureId:null,ship:[0,0,0],camera:[0,0,0],center:[0,0,0],sun:[0,0,0],
  surfaceDistance:moon.radius*4,radius:moon.radius,time:0,aimed:false,visible:true,mode:1,region:'surface',available:false,
};
const keys: Record<string, keyof Axes> = { ArrowUp:'forward', ArrowDown:'forward', ArrowLeft:'turn', ArrowRight:'turn', Space:'lift', ShiftLeft:'lift', ShiftRight:'lift' };
const negative = new Set(['ArrowDown','ArrowLeft','ShiftLeft','ShiftRight']);
const controls = [
  {code:'ArrowLeft',label:T.left,icon:'↶'}, {code:'ArrowUp',label:T.forward,icon:'↑'}, {code:'ArrowRight',label:T.right,icon:'↷'},
  {code:'ShiftLeft',label:T.down,icon:'−'}, {code:'ArrowDown',label:T.backAxis,icon:'↓'}, {code:'Space',label:T.up,icon:'＋'},
];
const modeValues: CameraMode[] = [1,2,3,4];
const defaultInstrument = (id:string):InstrumentId => BODY_BY_ID[id]?.instruments[0] ?? 'optical';

function TitanStaticPreview({src}:{src:string}) {
  const [failed,setFailed]=useState(false);
  return failed?<div className="exploration-titan-fallback" role="img" aria-label="타이탄 원반 · 간소화 모형">타이탄</div>:<img src={src} alt="타이탄 고정 관측 모형" onError={()=>setFailed(true)}/>;
}

export function ExplorationScreen({ gl, reduced, onBack, initialTarget }: { gl:boolean; reduced:boolean; onBack:()=>void; initialTarget?:string }) {
  const firstBody = BODY_BY_ID[initialTarget ?? 'moon'] ?? moon;
  const canvas = useRef<HTMLCanvasElement>(null);
  const root = useRef<HTMLElement>(null);
  const toolsButton = useRef<HTMLButtonElement>(null);
  const journalButton = useRef<HTMLButtonElement>(null);
  const journalTrigger = useRef<HTMLElement|null>(null);
  const controller = useRef<FlightController | null>(null);
  const activeKeys = useRef(new Set<string>());
  const [fallback,setFallback] = useState(!gl);
  const [controllerReady,setControllerReady]=useState(false);
  const [world,setWorld] = useState<WorldSample>(() => ({...initialWorld, bodyId:firstBody.id, radius:firstBody.radius, surfaceDistance:firstBody.radius*4}));
  const [panel,setPanel] = useState(false);
  const [instrument,setInstrument] = useState<InstrumentId>(()=>defaultInstrument(firstBody.id));
  const [settings,setSettings] = useState<Settings>({...DEFAULT_SETTINGS});
  const [paused,setPaused] = useState(false);
  const [journal,setJournal] = useState(false);
  const [classroom,setClassroom] = useState<'marsSunset'|'ioVolcano'|'titanRain'|'jupiterMagnetic'|null>(null);
  const marsSunset=classroom==='marsSunset';
  const ioVolcano=classroom==='ioVolcano';
  const titanRain=classroom==='titanRain';
  const jupiterMagnetic=classroom==='jupiterMagnetic';
  const [jupiterRecordsReady,setJupiterRecordsReady]=useState(false);
  const [jupiterInitialComparison,setJupiterInitialComparison]=useState<string|undefined>();
  const [titanRecordsReady,setTitanRecordsReady]=useState(false);
  const classroomOpen=classroom!==null;
  const sunsetEntry=useRef<{world:WorldSample;settings:Settings}|null>(null);
  const sunsetTrigger=useRef<HTMLElement|null>(null);
  const ioEntry=useRef<{world:WorldSample;settings:Settings}|null>(null);
  const ioTrigger=useRef<HTMLButtonElement|null>(null);
  const titanEntry=useRef<{world:WorldSample;settings:Settings}|null>(null);
  const titanTrigger=useRef<HTMLButtonElement|null>(null);
  const jupiterEntry=useRef<{world:WorldSample;settings:Settings}|null>(null);
  const jupiterTrigger=useRef<HTMLButtonElement|null>(null);
  const jupiterResume=useRef<{comparisonId?:string}|null>(null);
  const restoreClassroomFocus=useRef<HTMLButtonElement|null>(null);
  const [journalComparison,setJournalComparison]=useState<string|undefined>(undefined);
  const [journalMission,setJournalMission] = useState<MissionId|null>(null);
  const lessonEntry = useRef<{globalField:boolean;borrowedMode:CameraMode|null}|null>(null);
  const inclinationBeforePressure=useRef<{globalField:boolean;lesson:EarthLessonSettings}|null>(null);
  const pressureLocked=settings.earthLesson?.experiment==='pressure';
  const [records,setRecords] = useState<Observation[]>([]);
  const [status,setStatus] = useState<ScanStatus>('ready');
  const [result,setResult] = useState<Observation | null>(null);
  const [progress,setProgress] = useState(0);
  const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false);
  const [hypothesisPlaying,setHypothesisPlaying] = useState(false);
  const token = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hypothesisTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saving = useRef(false);
  const borrowedMode=useRef<CameraMode|null>(null);
  const phase = useRef<ScanStatus>('ready');
  const mounted = useRef(false);
  const hasInitialized = useRef(false);
  const body = BODY_BY_ID[world.bodyId] ?? moon;
  const can = availability(instrument,world);
  const feature = getFeature(body.id,world.featureId);
  const instrumentName = INSTRUMENTS.find(item=>item.id===instrument)?.name ?? T.tools;

  function updateStatus(next:ScanStatus) {
    phase.current=next; setStatus(next);
  }
  function invalidate(message='') {
    token.current++;
    controller.current?.cancelGravityExperiment?.();
    if (timer.current) clearTimeout(timer.current);
    timer.current=undefined;
    updateStatus('ready'); setResult(null); setProgress(0); setNotice(message);
  }
  function stopHypothesis() {
    clearTimeout(hypothesisTimer.current);
    hypothesisTimer.current=undefined;
    controller.current?.cancelHypothesis?.();
    setHypothesisPlaying(false);
  }
  function releaseGlobalView() {
    if(borrowedMode.current!==null){controller.current?.setMode(borrowedMode.current);borrowedMode.current=null;}
  }
  function releaseKeys() {
    activeKeys.current.clear();
    controller.current?.setAxes({forward:0,turn:0,lift:0});
  }
  function applyInput() {
    const axes:Axes = {forward:0,turn:0,lift:0};
    for (const key of activeKeys.current) {
      const axis=keys[key];
      if (axis) axes[axis]+=negative.has(key)?-1:1;
    }
    for (const axis of Object.keys(axes) as (keyof Axes)[]) axes[axis]=Math.sign(axes[axis]);
    controller.current?.setAxes(axes);
  }
  const onWorld = useEffectEvent((sample:WorldSample) => {
    if(phase.current==='result'&&result?.world.earthLesson&&!sameAcquisition(result.instrument,result.world,sample))invalidate(T.cancelled);
    setWorld(sample);
  });
  const onZoom = useEffectEvent((zoom:number) => {
    if (phase.current==='scanning'||settings.earthLesson) invalidate(T.cancelled);
    setSettings(old=>({...old,zoom}));
  });
  const onHypothesis = useEffectEvent((playing:boolean) => setHypothesisPlaying(playing));
  const onGLFailed = useEffectEvent(() => {
    if(phase.current==='scanning') invalidate(T.cancelled);
    stopHypothesis();
    releaseKeys();
    setControllerReady(false);
    setFallback(true);
  });
  const initializeController = useEffectEvent((next:FlightController) => {
    if(phase.current==='scanning') invalidate(T.cancelled);
    stopHypothesis();
    if (!hasInitialized.current) {
      if(firstBody.id!=='moon')next.setTarget(firstBody.id);
      next.approach();
      hasInitialized.current=true;
      next.setInstrument(panel?instrument:null,settings);
    } else {
      next.setTarget(world.bodyId);
      const runtime=world.earthLesson;
      if(runtime&&settings.earthLesson){
        const restored={...settings,earthLesson:{...settings.earthLesson,sunDirection:runtime.sunDirection}};
        if(fallback&&runtime.experiment==='pressure'&&runtime.previousPressure&&runtime.previousPressure!==restored.earthLesson.pressure){
          next.setInstrument(panel?instrument:null,{...restored,earthLesson:{...restored.earthLesson,pressure:runtime.previousPressure}});
        }
        next.setInstrument(panel?instrument:null,restored);
        setSettings(restored);
        if(runtime.experiment!=='pressure'&&world.available)next.approach(world.featureId??'mag_equator');
        if(runtime.experiment!=='pressure')next.setMode(world.mode);
      }else{
        if(world.available)next.approach(world.featureId??undefined);
        next.setMode(world.mode);
        next.setInstrument(panel?instrument:null,settings);
      }
    }
    next.setPaused(paused||journal||classroomOpen||document.hidden);
    next.setSuspended?.(classroomOpen);
  });

  useEffect(() => {
    let alive=true;
    mounted.current=true;
    const attach = (next:FlightController) => {
      if(!alive || !Number.isFinite(next.sample().surfaceDistance)){ next.dispose(); return; }
      controller.current=next;
      initializeController(next);
      onWorld(next.sample());
      setControllerReady(true);
    };
    if (fallback || !gl) attach(createStaticController(sample => {if(alive)onWorld(sample);}));
    else if (canvas.current) {
      const target=canvas.current;
      void import('./flightAdapter').then(({createFlightController})=>{
        if(!alive)return;
        try {
          attach(createFlightController(target,{reduced,onSample:sample=>{if(alive)onWorld(sample);},onUnavailable:()=>{if(alive)onGLFailed();},onZoom:zoom=>{if(alive)onZoom(zoom);},onHypothesis:playing=>{if(alive)onHypothesis(playing);}}));
        } catch { if(alive)onGLFailed(); }
      }).catch(()=>{if(alive)onGLFailed();});
    }
    return ()=>{
      // This ref is a generation counter, not a React-owned element. Cleanup must invalidate its current generation.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      alive=false; mounted.current=false; token.current++; clearTimeout(timer.current); clearTimeout(hypothesisTimer.current);
      controller.current?.dispose(); controller.current=null;
    };
  },[fallback,gl,reduced]);

  useEffect(()=>{
    controller.current?.setInstrument(panel?instrument:null,settings);
  },[panel,instrument,settings,fallback]);
  useEffect(()=>{
    controller.current?.setPaused(paused||journal||classroomOpen||document.hidden);
  },[paused,journal,classroomOpen,fallback]);
  useLayoutEffect(()=>{
    if(classroomOpen||journal||!restoreClassroomFocus.current)return;
    // Chromium may retain hidden visibility for a frame after the classroom
    // is removed. Only restore once the entry button is actually focusable.
    let frame=0, attempts=0;
    const restore=()=>{
      const trigger=restoreClassroomFocus.current;
      const active=document.activeElement;
      if(active&&active!==document.body&&active!==document.documentElement&&active!==trigger) {
        restoreClassroomFocus.current=null;
        return;
      }
      if(trigger?.isConnected&&!trigger.disabled&&!trigger.closest('[inert]')&&getComputedStyle(trigger).visibility==='visible') {
        trigger.focus({preventScroll:true});
        if(document.activeElement===trigger){restoreClassroomFocus.current=null;return;}
      }
      if(++attempts<8)frame=requestAnimationFrame(restore);
      else restoreClassroomFocus.current=null;
    };
    frame=requestAnimationFrame(restore);
    return()=>cancelAnimationFrame(frame);
  },[classroomOpen,journal]);
  useEffect(()=>{
    const visibility=()=>{
      releaseKeys();
      if(document.hidden && phase.current==='scanning') invalidate(T.cancelled);
      controller.current?.setPaused(paused||journal||classroomOpen||document.hidden);
    };
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('blur',releaseKeys);
    return()=>{document.removeEventListener('visibilitychange',visibility);window.removeEventListener('blur',releaseKeys);};
  // The listeners own only current pause/journal state and refs.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[paused,journal,classroomOpen]);

  const reloadJournal = async () => {
    const items=await listObservations();
    if(mounted.current)setRecords(items);
  };
  function chooseTarget(id:string) {
    if (!BODY_BY_ID[id] || saving.current || !controller.current) return;
    invalidate(); stopHypothesis(); releaseKeys(); endEarthLesson(); releaseGlobalView();
    setSettings(old=>({...old,hypothesis:false,globalField:false,zoom:1,earthLesson:undefined}));
    controller.current?.setTarget(id);
    if(!BODY_BY_ID[id].instruments.includes(instrument))setInstrument(defaultInstrument(id));
  }
  function selectMode(mode:CameraMode) {
    if(pressureLocked)return;
    // Explicit camera selection supersedes the temporary wide magnetic view.
    borrowedMode.current=null;
    if(mode===world.mode)return;
    if(phase.current==='scanning'||settings.earthLesson)invalidate(T.cancelled);
    releaseKeys(); controller.current?.setMode(mode);
  }
  function approach(featureId?:string) {
    if(pressureLocked)return;
    invalidate(); stopHypothesis(); releaseKeys(); controller.current?.approach(featureId);
  }
  function aim(featureId:string) {
    if(pressureLocked)return;
    invalidate(); stopHypothesis();
    controller.current?.aim(featureId);
  }
  function openTools() {
    if(!controller.current)return;
    setPanel(true); setNotice(''); releaseKeys();
    requestAnimationFrame(()=>root.current?.querySelector<HTMLButtonElement>('.inst-close')?.focus());
  }
  function closeTools() {
    invalidate(); stopHypothesis(); releaseKeys(); endEarthLesson(); releaseGlobalView(); setPanel(false);
    setSettings(old=>({...old,zoom:1,hypothesis:false,globalField:false,earthLesson:undefined}));
    requestAnimationFrame(()=>toolsButton.current?.focus());
  }
  function selectTool(id:InstrumentId) {
    if(id===instrument)return;
    invalidate(); stopHypothesis(); releaseKeys(); endEarthLesson(); releaseGlobalView(); setInstrument(id);
    setSettings(old=>({...old,zoom:1,hypothesis:false,globalField:false,earthLesson:undefined}));
  }
  function changeSettings(patch:Partial<Settings>) {
    const next={...settings,...patch};
    invalidate();
    if (!next.hypothesis) stopHypothesis();
    if (patch.globalField===true&&!settings.globalField){
      if(world.mode!==4)borrowedMode.current=world.mode;
      controller.current?.setMode(4);
    }else if(patch.globalField===false)releaseGlobalView();
    controller.current?.setInstrument(instrument,next);
    setSettings(next);
  }
  function newComparisonId(){return globalThis.crypto?.randomUUID?.()??Date.now()+'-'+Math.random().toString(36).slice(2);}
  function beginEarthLesson() {
    if(saving.current||!controller.current||settings.earthLesson)return;
    invalidate();releaseKeys();
    lessonEntry.current={globalField:settings.globalField,borrowedMode:borrowedMode.current};
    inclinationBeforePressure.current=null;
    borrowedMode.current=null;
    const next={...settings,earthLesson:{experiment:'inclination',trace:false,pressure:'normal',comparisonId:newComparisonId()} as EarthLessonSettings};
    controller.current.setInstrument('magnetometer',next);setSettings(next);
    requestAnimationFrame(()=>root.current?.querySelector<HTMLButtonElement>('[data-testid=earth-lesson-equator]')?.focus());
  }
  function endEarthLesson() {
    if(!settings.earthLesson)return;
    invalidate();releaseKeys();
    const entry=lessonEntry.current;
    lessonEntry.current=null;
    borrowedMode.current=entry?.borrowedMode??null;
    const next={...settings,globalField:entry?.globalField??false,earthLesson:undefined};
    controller.current?.setInstrument('magnetometer',next);setSettings(next);
    requestAnimationFrame(()=>root.current?.querySelector<HTMLButtonElement>('[data-testid=earth-lesson-enter]')?.focus());
  }
  function enterPressure(pressure:'normal'|'high'='normal') {
    if(saving.current||!controller.current||!settings.earthLesson)return;
    invalidate();releaseKeys();
    if(settings.earthLesson.experiment!=='pressure')inclinationBeforePressure.current={globalField:settings.globalField,lesson:settings.earthLesson};
    const next:Settings={...settings,globalField:true,earthLesson:{...settings.earthLesson,experiment:'pressure',trace:false,pressure,comparisonId:newComparisonId(),sunDirection:undefined}};
    controller.current.setInstrument('magnetometer',next);setSettings(next);
  }
  function changePressure(pressure:'normal'|'high') {
    if(!settings.earthLesson||settings.earthLesson.experiment!=='pressure'||settings.earthLesson.pressure===pressure||saving.current)return;
    const next={...settings,earthLesson:{...settings.earthLesson,pressure,sunDirection:controller.current?.sample().earthLesson?.sunDirection}};
    invalidate();controller.current?.setInstrument('magnetometer',next);setSettings(next);
  }
  function returnToInclination() {
    if(!settings.earthLesson||settings.earthLesson.experiment!=='pressure')return;
    invalidate();releaseKeys();
    const previous=inclinationBeforePressure.current;
    const next:Settings={...settings,globalField:previous?.globalField??false,earthLesson:previous?.lesson??{experiment:'inclination',trace:false,pressure:'normal',comparisonId:newComparisonId()}};
    controller.current?.setInstrument('magnetometer',next);setSettings(next);
  }
  function traceEarthLesson() {
    if(!settings.earthLesson||pressureLocked)return;
    changeSettings({earthLesson:{...settings.earthLesson,trace:!settings.earthLesson.trace}});
  }
  function replay() {
    const flight=controller.current;
    if(!flight||!panel||instrument!=='optical'||!settings.hypothesis||saving.current||phase.current==='scanning')return;
    const sample=flight.sample();
    if(sample.bodyId!=='europa'||!sample.available)return;
    invalidate();
    clearTimeout(hypothesisTimer.current);
    flight.replayHypothesis();
    if(fallback){
      setHypothesisPlaying(true);
      hypothesisTimer.current=setTimeout(()=>{hypothesisTimer.current=undefined;setHypothesisPlaying(false);},6000);
    }
  }
  function beginMarsSunset() {
    const flight=controller.current;
    if(!flight||classroomOpen||body.id!=='mars'||instrument!=='optical'||saving.current||phase.current==='scanning')return;
    releaseKeys();
    sunsetEntry.current={world:flight.sample(),settings:{...settings}};
    sunsetTrigger.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
    flight.setSuspended?.(true);
    setClassroom('marsSunset');
  }
  function endMarsSunset(openLog=false) {
    if(saving.current)return;
    sunsetEntry.current=null;
    setClassroom(null);
    const flight=controller.current;
    flight?.setPaused(paused||openLog||document.hidden);
    flight?.setSuspended?.(false);
    if(openLog){openJournal();journalTrigger.current=sunsetTrigger.current;}
    else requestAnimationFrame(()=>sunsetTrigger.current?.focus());
  }
  async function saveMarsSunset(data:MarsSunsetMeasurement,photo:Blob|undefined,id:string,viewKind:'webgl'|'2d') {
    const entry=sunsetEntry.current;
    if(!entry||!isMarsSunsetMeasurement(data)||saving.current)throw new Error('유효한 일몰 관측을 먼저 완료해 주세요.');
    saving.current=true;
    try{
      const record:Observation={
        id,createdAt:new Date().toISOString(),bodyId:'mars',featureId:'sunset',instrument:'optical',
        world:{...entry.world,bodyId:'mars',featureId:'sunset',viewKind:viewKind==='webgl'?'flight':'fixed'},
        settings:entry.settings,photo,evidenceIds:sunsetSources,
        measurement:{kind:'education_model',title:'화성의 푸른 노을',summary:'화성에서 푸른빛이 가장 뚜렷했던 곳은 어디였나요? 두 행성의 같은 높이 하늘색을 비교해 보세요.',unit:'',labels:[],values:[],sourceIds:sunsetSources,
          details:[{label:'태양 중심 고도',value:data.sunAltitudeDeg.toFixed(2)+'°'},{label:'관측 구분',value:'교육용 일몰 재현 · 화면색 sRGB'}],scenario:'mars_sunset_comparison',marsSunset:data}
      };
      const response=await saveObservation(record);
      await reloadJournal();
      return response;
    }finally{saving.current=false;}
  }
  function beginIoVolcano(trigger:HTMLButtonElement) {
    const flight=controller.current;
    if(!flight||!controllerReady||classroomOpen||ioEntry.current||body.id!=='io'||instrument!=='optical'||saving.current||phase.current==='scanning')return;
    const sample=flight.sample();
    if(sample.bodyId!=='io')return;
    releaseKeys();
    ioEntry.current={world:{...sample,viewKind:fallback?'fixed':'flight'},settings:{...settings}};
    ioTrigger.current=trigger;
    flight.setSuspended?.(true);
    setClassroom('ioVolcano');
  }
  function endIoVolcano(openLog=false) {
    if(saving.current)return;
    ioEntry.current=null;
    restoreClassroomFocus.current=openLog?null:ioTrigger.current;
    setClassroom(null);
    const flight=controller.current;
    flight?.setPaused(paused||openLog||document.hidden);
    flight?.setSuspended?.(false);
    if(openLog){openJournal('io');journalTrigger.current=ioTrigger.current;}
  }
  async function saveIoVolcano(data:IoVolcanoMeasurement,id:string) {
    const entry=ioEntry.current;
    const measurement=measureIoVolcano(data);
    if(!entry||!measurement||!id.trim()||saving.current)throw new Error('유효한 이오 열화상 관측을 먼저 완료해 주세요.');
    saving.current=true;
    try{
      // Preserve the original flight snapshot. The measured target and scene time
      // belong to the classroom metadata, not to the spacecraft's location.
      const record:Observation={
        id,createdAt:new Date().toISOString(),bodyId:'io',featureId:data.featureId,instrument:'thermal',
        world:entry.world,settings:entry.settings,measurement,evidenceIds:measurement.sourceIds,
      };
      const response=await saveObservation(record);
      await reloadJournal();
      return response;
    }finally{saving.current=false;}
  }
  async function beginTitanRain(trigger:HTMLButtonElement) {
    const flight=controller.current;
    if(!flight||!controllerReady||classroomOpen||titanEntry.current||body.id!=='titan'||instrument!=='optical'||saving.current||phase.current==='scanning')return;
    const sample=flight.sample();
    if(sample.bodyId!=='titan')return;
    releaseKeys();
    titanEntry.current={world:{...sample,viewKind:fallback?'fixed':'flight'},settings:{...settings}};
    titanTrigger.current=trigger;
    flight.setSuspended?.(true);
    // Resolve stored incomplete comparisons before the panel chooses its session.
    const entry=titanEntry.current;
    setTitanRecordsReady(false);
    setClassroom('titanRain');
    await reloadJournal();
    if(mounted.current&&titanEntry.current===entry)setTitanRecordsReady(true);
  }
  function endTitanRain(comparisonId?:string) {
    if(saving.current)return;
    titanEntry.current=null;
    setTitanRecordsReady(false);
    restoreClassroomFocus.current=comparisonId?null:titanTrigger.current;
    setClassroom(null);
    const flight=controller.current;
    flight?.setPaused(paused||Boolean(comparisonId)||document.hidden);
    flight?.setSuspended?.(false);
    if(comparisonId){openJournal('titan-cycle',comparisonId);journalTrigger.current=titanTrigger.current;}
  }
  async function saveTitanRain(data:TitanRainMeasurement,id:string) {
    const entry=titanEntry.current;
    const measurement=measureTitanRain(data);
    if(!entry||!measurement||id!==titanRecordId(data.comparisonId,data.channel)||saving.current)throw new Error('유효한 타이탄 관측을 먼저 완료해 주세요.');
    saving.current=true;
    try {
      const record:Observation={
        id,createdAt:new Date().toISOString(),bodyId:'titan',featureId:'watershed',instrument:data.channel,
        world:entry.world,settings:entry.settings,measurement,evidenceIds:[],
      };
      const response=await saveObservation(record);
      await reloadJournal();
      return response;
    } finally {saving.current=false;}
  }
  async function linkTitanSource(id:string,sourceId:string) {
    if(!titanEntry.current||saving.current||sourceId!=='titan-ontario-vims'||!records.some(r=>r.id===id&&isTitanRainMeasurement(r.measurement.titanRain)&&r.measurement.titanRain.channel==='radar'))throw new Error('레이더 기록에 연결할 자료를 확인해 주세요.');
    saving.current=true;
    try {
      const response=await linkObservationSource(id,sourceId);
      await reloadJournal();
      return response;
    } finally {saving.current=false;}
  }
  async function retryTitanRecord(id:string) {
    if(!titanEntry.current||saving.current||!records.some(r=>r.id===id&&isTitanRainMeasurement(r.measurement.titanRain)))throw new Error('다시 저장할 관측 기록을 확인해 주세요.');
    saving.current=true;
    try {
      const response=await retryObservation(id);
      await reloadJournal();
      return response;
    } finally {saving.current=false;}
  }
  async function beginJupiterMagnetic(trigger:HTMLButtonElement,comparisonId?:string) {
    const flight=controller.current;
    if(!flight||!controllerReady||classroomOpen||jupiterEntry.current||body.id!=='jupiter'||instrument!=='magnetometer'||saving.current||phase.current==='scanning')return;
    const sample=flight.sample();
    if(sample.bodyId!=='jupiter')return;
    releaseKeys();
    const entry={world:{...sample,viewKind:fallback?'fixed' as const:'flight' as const},settings:{...settings}};
    jupiterEntry.current=entry;
    jupiterTrigger.current=trigger;
    setJupiterInitialComparison(comparisonId);
    setJupiterRecordsReady(false);
    flight.setPaused(true);
    flight.setSuspended?.(true);
    setClassroom('jupiterMagnetic');
    await reloadJournal();
    if(mounted.current&&jupiterEntry.current===entry)setJupiterRecordsReady(true);
  }
  function endJupiterMagnetic(comparisonId?:string) {
    if(saving.current)return;
    jupiterEntry.current=null;
    setJupiterRecordsReady(false);
    setJupiterInitialComparison(undefined);
    restoreClassroomFocus.current=comparisonId?null:jupiterTrigger.current;
    setClassroom(null);
    const flight=controller.current;
    flight?.setPaused(paused||Boolean(comparisonId)||document.hidden);
    flight?.setSuspended?.(false);
    if(comparisonId){openJournal('jupiter-io-footprint',comparisonId);journalTrigger.current=jupiterTrigger.current;}
  }
  async function saveJupiterMagnetic(data:JupiterMagneticMeasurement,id:string) {
    const entry=jupiterEntry.current;
    const measurement=measureJupiterFootprint(data);
    if(!entry||!measurement||id!==jupiterRecordId(data.comparisonId,data.phaseId)||saving.current)throw new Error('발자국의 위치를 다시 확인해 주세요.');
    saving.current=true;
    try {
      const record:Observation={
        id,createdAt:new Date().toISOString(),bodyId:'jupiter',featureId:'magnetic',instrument:'optical',
        world:entry.world,settings:entry.settings,measurement,evidenceIds:[],
      };
      const response=await saveObservation(record);
      await reloadJournal();
      return response;
    } finally {saving.current=false;}
  }
  async function linkJupiterSource(id:string,sourceId:string) {
    if(!jupiterEntry.current||saving.current||sourceId!==JUPITER_HUBBLE_SOURCE_ID||!records.some(r=>r.id===id&&isJupiterMagneticMeasurement(r.measurement.jupiterMagnetic)))
      throw new Error('자료를 연결할 목성 관측을 확인해 주세요.');
    saving.current=true;
    try {
      const response=await linkObservationSource(id,sourceId);
      await reloadJournal();
      return response;
    } finally {saving.current=false;}
  }
  async function retryJupiterRecord(id:string) {
    if(!jupiterEntry.current||saving.current||!records.some(r=>r.id===id&&isJupiterMagneticMeasurement(r.measurement.jupiterMagnetic)))
      throw new Error('다시 저장할 목성 관측을 확인해 주세요.');
    saving.current=true;
    try {
      const response=await retryObservation(id);
      await reloadJournal();
      return response;
    } finally {saving.current=false;}
  }
  const resumeJupiter = useEffectEvent((trigger:HTMLButtonElement,comparisonId?:string)=>{void beginJupiterMagnetic(trigger,comparisonId);});
  useEffect(()=>{
    if(journal||classroomOpen||!controllerReady||!panel||body.id!=='jupiter'||instrument!=='magnetometer'||!jupiterResume.current)return;
    const trigger=root.current?.querySelector<HTMLButtonElement>('[data-testid="jupiter-magnetic-enter"]');
    if(!trigger)return;
    const pending=jupiterResume.current;
    jupiterResume.current=null;
    resumeJupiter(trigger,pending.comparisonId);
  },[journal,classroomOpen,controllerReady,panel,body.id,instrument]);
  const exitJupiterLoading=useEffectEvent(()=>endJupiterMagnetic());
  useEffect(()=>{
    if(!jupiterMagnetic||jupiterRecordsReady)return;
    const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();exitJupiterLoading();}};
    window.addEventListener('keydown',key);
    return()=>window.removeEventListener('keydown',key);
  },[jupiterMagnetic,jupiterRecordsReady]);
  function openJournal(mission:MissionId|null=null,comparisonId?:string) {
    setJournalMission(mission);
    setJournalComparison(comparisonId);
    if (phase.current==='scanning') invalidate(T.cancelled);
    stopHypothesis();
    journalTrigger.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
    releaseKeys(); setJournal(true);
    void reloadJournal();
  }
  function closeJournal() {
    setJournal(false);
    if(journalTrigger.current===jupiterTrigger.current&&jupiterTrigger.current){restoreClassroomFocus.current=jupiterTrigger.current;return;}
    if(journalTrigger.current===titanTrigger.current&&titanTrigger.current){restoreClassroomFocus.current=titanTrigger.current;return;}
    requestAnimationFrame(()=>{if(journalTrigger.current?.isConnected)journalTrigger.current.focus();else journalButton.current?.focus();});
  }
  function observeFromJournal(mission:MissionId,siteId?:string,pressure?:'normal'|'high',comparisonId?:string) {
    closeJournal();
    const flight=controller.current;
    if(!flight)return;
    if(mission==='jupiter-io-footprint'){
      invalidate();stopHypothesis();releaseKeys();endEarthLesson();releaseGlobalView();
      flight.setTarget('jupiter');setInstrument('magnetometer');setPanel(true);
      setSettings({...DEFAULT_SETTINGS});flight.setInstrument('magnetometer',DEFAULT_SETTINGS);
      flight.approach('magnetic');
      jupiterResume.current={comparisonId};
      return;
    }
    if(mission==='titan-cycle'){
      invalidate();stopHypothesis();releaseKeys();endEarthLesson();releaseGlobalView();
      flight.setTarget('titan');setInstrument('optical');setPanel(true);
      setSettings({...DEFAULT_SETTINGS});flight.setInstrument('optical',DEFAULT_SETTINGS);
      flight.approach('watershed');
      requestAnimationFrame(()=>root.current?.querySelector<HTMLButtonElement>('[data-testid=titan-rain-enter]')?.focus());
      return;
    }
    if(mission!=='earth-inclination'&&mission!=='earth-pressure')return;
    if(settings.earthLesson){
      if(mission==='earth-pressure'){
        if(pressureLocked)changePressure(pressure??'normal');else enterPressure(pressure??'normal');
      }else{
        if(pressureLocked){
          returnToInclination();flight.approach(siteId??'mag_equator');
        }else approach(siteId??'mag_equator');
      }
      return;
    }
    invalidate();stopHypothesis();releaseKeys();releaseGlobalView();
    flight.setTarget('earth');setInstrument('magnetometer');setPanel(true);
    lessonEntry.current={globalField:false,borrowedMode:null};inclinationBeforePressure.current=null;
    const next:Settings={...DEFAULT_SETTINGS,globalField:mission==='earth-pressure',earthLesson:{experiment:mission==='earth-pressure'?'pressure':'inclination',pressure:pressure??'normal',trace:false,comparisonId:newComparisonId()}};
    flight.setInstrument('magnetometer',next);setSettings(next);
    if(mission==='earth-inclination')flight.approach(siteId??'mag_equator');
  }
  function leave() {
    releaseKeys(); invalidate(); stopHypothesis(); onBack();
  }
  function setInput(code:string,down:boolean) {
    if (!keys[code]||pressureLocked||sunsetEntry.current||ioEntry.current||titanEntry.current||jupiterEntry.current)return;
    if(down&&settings.earthLesson&&phase.current!=='ready')invalidate(T.cancelled);
    if(down)activeKeys.current.add(code);else activeKeys.current.delete(code);
    applyInput();
  }
  function pilotDown(e:ReactPointerEvent<HTMLButtonElement>,code:string) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setInput(code,true);
  }
  function scan() {
    if (!panel||saving.current||phase.current==='scanning')return;
    const flight=controller.current;
    if(!flight)return;
    const start=flight.sample();
    const allowed=availability(instrument,start);
    if(!allowed.ok){setNotice(allowed.reason);return;}
    if(settings.earthLesson&&(start.earthLesson?.moving||start.earthLesson?.transitioning||!start.earthLesson)){setNotice('관측 조건이 안정되면 다시 스캔해 주세요.');return;}
    const currentToken=++token.current;
    const scanSettings={...settings,hypothesis:hypothesisPlaying,...(start.earthLesson&&settings.earthLesson?{earthLesson:{...settings.earthLesson,sunDirection:start.earthLesson.sunDirection}}:{})};
    const scanInstrument=instrument;
    const modelBody=BODY_BY_ID[start.bodyId];
    const gravityDuration=scanInstrument==='gravity'&&modelBody?.gm&&modelBody.physicalRadius
      ? dropTime(modelBody.gm,modelBody.physicalRadius,scanSettings.height) : null;
    const duration=gravityDuration===null||!gravityDuration ? SCAN_MS[scanInstrument] : gravityDuration*1000;
    const particleWorlds:WorldSample[]=[];
    let lostAimAt:number|null=null;
    // scan is invoked only by a user action or a keyboard event, never during rendering.
    // eslint-disable-next-line react-hooks/purity
    const began=performance.now();
    updateStatus('scanning'); setProgress(0); setNotice(''); setResult(null);
    if(scanInstrument==='gravity')flight.startGravityExperiment?.(duration/1000);
    const valid=()=>mounted.current&&currentToken===token.current;
    const finish=async()=>{
      if(!valid())return;
      const sample=flight.sample();
      if(!sameAcquisition(scanInstrument,start,sample)||!availability(scanInstrument,sample).ok){invalidate(T.cancelled);return;}
      try {
        const measured=scanInstrument==='particle' ? measureParticleAcquisition(sample,particleWorlds) : measure(scanInstrument,sample,scanSettings);
        if(measured.scenario==='unavailable'){invalidate(T.cancelled);return;}
        const photo=sample.earthLesson&&fallback?undefined:await flight.capture();
        if(!valid())return;
        if(sample.earthLesson&&!sameAcquisition(scanInstrument,sample,flight.sample())){invalidate(T.cancelled);return;}
        if(scanInstrument==='optical'&&!photo){invalidate(T.captureFailed);return;}
        const id=globalThis.crypto?.randomUUID?.()??`${Date.now()}-${currentToken}-${Math.random().toString(36).slice(2)}`;
        const record:Observation={id,createdAt:new Date().toISOString(),bodyId:sample.bodyId,featureId:sample.featureId,instrument:scanInstrument,world:{...sample,viewKind:fallback?'fixed':'flight'},settings:scanSettings,measurement:measured,photo,evidenceIds:[]};
        setResult(record); setProgress(1); updateStatus('result');
      }catch(error){
        if(valid())invalidate(error instanceof Error ? error.message : T.cancelled);
      }
    };
    const tick=()=>{
      if(!valid())return;
      const sample=flight.sample();
      const elapsed=performance.now()-began;
      const validCondition=sameAcquisition(scanInstrument,start,sample)&&availability(scanInstrument,sample).ok;
      const transient=SITE_INSTRUMENTS.includes(scanInstrument)&&!sample.aimed&&sample.visible&&sample.available&&start.bodyId===sample.bodyId&&start.featureId===sample.featureId&&start.mode===sample.mode;
      if(!validCondition) {
        if(!transient){invalidate(T.cancelled);return;}
        lostAimAt??=performance.now();
        if(performance.now()-lostAimAt>=150){invalidate(T.cancelled);return;}
        timer.current=setTimeout(tick,50);return;
      }
      lostAimAt=null;
      if(scanInstrument==='particle') {
        const count=Math.min(30,Math.floor(elapsed/100));
        while(particleWorlds.length<count)particleWorlds.push({...sample});
      }
      const fraction=duration===0?1:Math.min(1,elapsed/duration);
      setProgress(fraction);
      if(fraction>=1)void finish();else timer.current=setTimeout(tick,50);
    };
    tick();
  }
  async function save() {
    if(!result||phase.current!=='result'||saving.current)return;
    const record=result;
    if(record.world.earthLesson&&(!controller.current||!sameAcquisition(record.instrument,record.world,controller.current.sample()))){invalidate(T.cancelled);return;}
    const currentToken=token.current;
    saving.current=true;setBusy(true);
    try{
      const response=await saveObservation({...record,evidenceIds:record.measurement.sourceIds});
      if(mounted.current&&currentToken===token.current){
        setNotice(response.persistent?T.saved:T.sessionSaved);updateStatus('saved');
      }
      await reloadJournal();
    }catch{
      if(mounted.current&&currentToken===token.current)setNotice(T.failed);
    }finally{
      saving.current=false;if(mounted.current)setBusy(false);
    }
  }
  const handleKey = useEffectEvent((event:KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (journal||classroomOpen) return;
    const editable=event.target instanceof HTMLElement && (event.target.isContentEditable||event.target.closest('textarea,input,select,[role="textbox"],[role="dialog"]'));
    if(editable)return;
    if(event.key==='Escape'){
      event.preventDefault();if(settings.earthLesson)endEarthLesson();else if(panel)closeTools();else leave();return;
    }
    if(/^Digit[1-4]$/.test(event.code)&&!event.repeat){
      event.preventDefault();
      const n=Number(event.code.at(-1)) as CameraMode;
      if(event.shiftKey) {
        setInput('ShiftLeft',false);setInput('ShiftRight',false);
        chooseTarget(['sun','mercury','venus','earth'][n-1]);
      }else selectMode(n);
      return;
    }
    if(event.code==='KeyI'&&!event.repeat){event.preventDefault();if(panel)closeTools();else openTools();return;}
    if(event.code==='KeyR'&&!event.repeat&&panel){event.preventDefault();scan();return;}
    if(event.code==='KeyP'&&!event.repeat&&panel){event.preventDefault();void save();return;}
    if(keys[event.code]&&!fallback&&!pressureLocked){
      if (event.target instanceof HTMLElement&&event.target.closest('button')&&event.code==='Space')return;
      event.preventDefault();setInput(event.code,true);
    }
  });
  useEffect(()=>{
    const down=(e:KeyboardEvent)=>handleKey(e);
    const up=(e:KeyboardEvent)=>{if(keys[e.code])setInput(e.code,false);};
    window.addEventListener('keydown',down);window.addEventListener('keyup',up);
    return()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);};
  // Inputs are released through the stable ref and unmounted controller.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  const preview=staticImage(body,world,settings,panel?instrument:null);
  const isTexture=preview.startsWith('/assets/system/tex/');
  return <main className={'exploration-screen'+(settings.earthLesson?' exploration-earth-lesson':'')} ref={root} data-testid="exploration-screen" data-ready={String(controllerReady)} data-static={fallback?'true':'false'} aria-label={T.title}>
    <div className="exploration-flight-content" inert={classroomOpen} aria-hidden={classroomOpen||undefined} style={{visibility:classroomOpen?'hidden':'visible'}}>
    <canvas ref={canvas} className="exploration-canvas" aria-label="태양계 우주선 비행 화면" tabIndex={fallback?-1:0} hidden={fallback}/>
    {fallback&&<div className="exploration-static" data-testid="static-observation">
      {/* The existing app's textures are equirectangular. A circular CSS mask supplies an explicitly illustrative globe. */}
      {world.earthLesson?<EarthLessonStatic world={world}/>:body.id==='titan'?<TitanStaticPreview key={preview} src={preview}/>:<img src={hypothesisPlaying&&settings.hypothesis&&body.id==='europa'?'/exploration/previews/europa_hypothesis_plume.webp':preview} className={isTexture?'exploration-static-globe':''} alt={`${body.name} ${feature?.name??''} 고정 관측 모형`}/>}
      <p>{T.static}<small>{T.staticReason}</small></p>
    </div>}
    <header className="exploration-header">
      <button className="exploration-back" onClick={leave} aria-label={T.back}>‹ <span>{T.back}</span></button>
      <div className="exploration-location">
        <span>{T.title} / {panel?instrumentName:T.model}</span>
        <strong data-testid="flight-target">{body.name}</strong>
        <span data-testid="flight-distance" title={T.labelDistance}>{T.range} {world.surfaceDistance.toFixed(3)} U · {controllerReady?(world.available?T.ready:T.far):T.loading}</span>
      </div>
      <div className="exploration-header-items">
        <label className="exploration-target-picker"><span className="sr-only">{T.target}</span><select aria-label={T.target} disabled={!controllerReady} value={body.id} onChange={e=>chooseTarget(e.target.value)}>{BODIES.map(item=><option key={item.id} value={item.id}>{item.parentId?'위성 · ':''}{item.name}</option>)}</select></label>
        <button aria-pressed={paused} disabled={!controllerReady} onClick={()=>{releaseKeys();setPaused(value=>!value)}}>{paused?T.resume:T.pause}</button>
      </div>
    </header>
    {!panel&&<div className="exploration-center-marker" aria-hidden="true"><span/><span/></div>}
    {!panel&&<div className="exploration-view-actions" aria-label="탐사 도구">
      <button ref={toolsButton} className="exploration-primary" data-testid="open-instruments" disabled={!controllerReady} onClick={openTools}>{T.tools} <kbd>I</kbd></button>
      <button onClick={()=>approach()} data-testid="approach-target" disabled={!controllerReady}>{T.approach}</button>
      <button ref={journalButton} onClick={()=>openJournal()}>{T.journal}</button>
    </div>}
    {panel&&<InstrumentPanel instrument={instrument} body={body} world={world} settings={settings} availability={can} status={status} progress={progress}
      result={result?.measurement??null} onInstrument={selectTool} onSettings={changeSettings} onAim={aim} onApproach={featureId=>approach(featureId ?? world.featureId ?? undefined)} onScan={scan} onSave={()=>void save()} onClose={closeTools} onReplay={replay} onJournal={()=>openJournal()} onMarsSunset={beginMarsSunset} onIoVolcano={beginIoVolcano} onTitanRain={trigger=>void beginTitanRain(trigger)} onJupiterMagnetic={trigger=>void beginJupiterMagnetic(trigger)} onEarthEnter={beginEarthLesson} onEarthExit={endEarthLesson} onEarthTrace={traceEarthLesson} onEarthPressure={()=>enterPressure()} onPressureChange={changePressure} onReturnInclination={returnToInclination} onEarthCompare={m=>openJournal(m)} busy={busy||!controllerReady}/>}
    {hypothesisPlaying&&<span className="exploration-hypothesis" role="status">{T.hypothesis}</span>}
    {notice&&<div className="exploration-notice" role="status" data-testid="exploration-notice">{notice}</div>}
    <footer className="exploration-controls">
      <div className="exploration-camera-row" aria-label="카메라 시점">
        {modeValues.map(mode=><button aria-pressed={world.mode===mode} data-testid={`camera-${mode}`} disabled={!controllerReady||pressureLocked} key={mode} onClick={()=>selectMode(mode)}><span>{mode}</span> {T.cameraNames[mode-1]}</button>)}
      </div>
      {!fallback&&<div className="exploration-pilot" aria-label="우주선 비행 조작">{controls.map(item=><button key={item.code} aria-label={item.label} disabled={!controllerReady||pressureLocked} onPointerDown={e=>pilotDown(e,item.code)} onPointerUp={()=>setInput(item.code,false)} onLostPointerCapture={()=>setInput(item.code,false)} onPointerCancel={()=>setInput(item.code,false)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setInput(item.code,true);}}} onKeyUp={()=>setInput(item.code,false)} onBlur={()=>setInput(item.code,false)}><span aria-hidden="true">{item.icon}</span></button>)}</div>}
      <details className="exploration-help"><summary>{T.options}</summary><p>{T.instruction}</p></details>
    </footer>
    {journal&&<JournalPanel records={records} onClose={closeJournal} onReload={reloadJournal} initialMission={journalMission} comparisonId={journalComparison??(settings.earthLesson?.experiment==='pressure'?settings.earthLesson.comparisonId:undefined)} onObserve={observeFromJournal}/>}
    </div>
    {marsSunset&&<Suspense fallback={<div className="mars-sunset-loading" role="status"><p>착륙지를 준비하고 있어요.</p><button onClick={()=>endMarsSunset()}>비행으로 돌아가기</button></div>}>
      <MarsSunsetPanel onExit={()=>endMarsSunset()} onJournal={()=>endMarsSunset(true)} onSave={saveMarsSunset} reducedMotion={reduced} forceFallback={fallback}/>
    </Suspense>}
    {ioVolcano&&<Suspense fallback={<div className="mars-sunset-loading" role="status"><p>이오의 화산 지형을 준비하고 있어요.</p><button onClick={()=>endIoVolcano()}>비행으로 돌아가기</button></div>}>
      <IoVolcanoPanel onExit={()=>endIoVolcano()} onJournal={()=>endIoVolcano(true)} onSave={saveIoVolcano} reducedMotion={reduced} forceFallback={fallback}/>
    </Suspense>}
    {titanRain&&!titanRecordsReady&&<div className="mars-sunset-loading" role="status"><p>관측일지를 확인하고 있어요.</p><button onClick={()=>endTitanRain()}>비행으로 돌아가기</button></div>}
    {titanRain&&titanRecordsReady&&<Suspense fallback={<div className="mars-sunset-loading" role="status"><p>타이탄의 유역과 대기를 준비하고 있어요.</p><button onClick={()=>endTitanRain()}>비행으로 돌아가기</button></div>}>
      <TitanRainPanel onExit={()=>endTitanRain()} onJournal={endTitanRain} onSave={saveTitanRain} onLink={linkTitanSource} onRetry={retryTitanRecord} records={records} reducedMotion={reduced} forceFallback={fallback}/>
    </Suspense>}
    {jupiterMagnetic&&!jupiterRecordsReady&&<div className="mars-sunset-loading" role="status"><p>목성 관측일지를 확인하고 있어요.</p><button onClick={()=>endJupiterMagnetic()}>비행으로 돌아가기</button></div>}
    {jupiterMagnetic&&jupiterRecordsReady&&<Suspense fallback={<div className="mars-sunset-loading" role="status"><p>목성의 자력계와 북극 지도를 준비하고 있어요.</p><button onClick={()=>endJupiterMagnetic()}>비행으로 돌아가기</button></div>}>
      <JupiterMagneticPanel onExit={()=>endJupiterMagnetic()} onJournal={endJupiterMagnetic} onSave={saveJupiterMagnetic} onLink={linkJupiterSource} onRetry={retryJupiterRecord} records={records} reducedMotion={reduced} forceFallback={fallback} initialComparisonId={jupiterInitialComparison}/>
    </Suspense>}
  </main>;
}
