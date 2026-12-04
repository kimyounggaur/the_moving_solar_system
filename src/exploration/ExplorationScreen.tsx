import { measureSunRotation,sunRotationRecordId,type SunRotationMeasurement } from './sunRotation';
import { validSunRotationRecord } from './sunRotationComparison';
import { KuiperScreen } from './KuiperScreen';
import React, { lazy, Suspense } from 'react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { FLIGHT_TEXT as T } from './flight-text';
import { BODIES, BODY_BY_ID, DEFAULT_SETTINGS, getFeature, INSTRUMENTS, SOURCES } from './catalog';
import { availability, dropTime, measure, measureIoVolcano, measureTitanRain, measureParticleAcquisition } from './instruments';
import { InstrumentPanel } from './InstrumentPanel';
import { EarthLessonStatic } from './EarthLessonPanel';
import { JournalPanel } from './JournalPanel';
import { listObservations, saveObservation, linkObservationSource, retryObservation } from './journal';
import { createStaticController, staticImage } from './staticController';
import { SCAN_MS, SITE_INSTRUMENTS, sameAcquisition } from './session';
import type { Axes, CameraMode, FlightController, InstrumentId, Observation, Settings, WorldSample, MissionId, EarthLessonSettings, Measurement } from './types';
import { isMarsSunsetMeasurement, type MarsSunsetMeasurement } from './marsSunset';
import type { IoVolcanoMeasurement } from './ioVolcano';
import { isTitanRainMeasurement, titanRecordId, type TitanRainMeasurement } from './titanRain';
import { isJupiterMagneticMeasurement, jupiterRecordId, measureJupiterFootprint, JUPITER_HUBBLE_SOURCE_ID, type JupiterMagneticMeasurement } from './jupiterMagnetic';
import { recommendedActivity, SUN_ROTATION_ACTIVITY, VENUS_DAY_ACTIVITY, findInnerLessonActivity, innerLessonActivity, type ObservationActivity, type ClassroomId } from './activity-routing';
import { measureVenusDay, venusDayRecordId, incompleteVenusDayComparison, type VenusDayMeasurement } from './venusDay';
import { latestIncompleteJupiterComparison, jupiterMagneticOf } from './jupiterMagneticComparison';
import { validVenusPhaseRecord } from './venusPhases';
import { validMercuryDayRecord } from './mercuryDay';
import { type InnerLesson, innerLessonBody, innerLessonFeature, innerLessonMission, innerLessonMetadata } from './InnerPlanetLessonPanel';
import { createThrusterInstrument } from '../ship-instruments.mjs';
import { createFlightKeyboard } from '../ui-extras.js';
import './exploration.css';

const InnerPlanetLessonPanel=lazy(()=>import('./InnerPlanetLessonPanel').then(m=>({default:m.InnerPlanetLessonPanel})));
const MarsSunsetPanel=lazy(()=>import('./MarsSunsetPanel').then(module=>({default:module.MarsSunsetPanel})));
const IoVolcanoPanel=lazy(()=>import('./IoVolcanoPanel').then(module=>({default:module.IoVolcanoPanel})));
const TitanRainPanel=lazy(()=>import('./TitanRainPanel').then(module=>({default:module.TitanRainPanel})));
const SunRotationPanel=lazy(()=>import('./SunRotationPanel').then(module=>({default:module.SunRotationPanel})));
const VenusDayPanel=lazy(()=>import('./VenusDayPanel').then(module=>({default:module.VenusDayPanel})));
const JupiterMagneticPanel=lazy(()=>import('./JupiterMagneticPanel').then(module=>({default:module.JupiterMagneticPanel})));
const sunsetSources=['mars-sunset-curiosity','mars-sunset-perseverance','mars-sunset-comparison','sunset-scattering'] as const;

type ScanStatus = 'ready' | 'scanning' | 'result' | 'saved';
type JournalActivity = {bodyId:string; comparisonId?:string; phase?:'A'|'B'; view?:'rotation'|'uv'|'connection'};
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

export function ExplorationScreen({ gl, reduced, onBack, initialTarget, initialActivityId, onFirstViewReady }: { gl:boolean; reduced:boolean; onBack:()=>void; initialTarget?:string; initialActivityId?:string; onFirstViewReady?:(focusTarget:HTMLElement)=>void }) {
  const firstBody = BODY_BY_ID[initialTarget ?? 'moon'] ?? moon;
  const [kuiperOpen,setKuiperOpen]=useState(false);
  const [kuiperDirect,setKuiperDirect]=useState(false);
  const [kuiperView,setKuiperView]=useState<'end'|'side'>('end');
  const kuiperButton=useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const thrustHost = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLElement>(null);
  const cardHeading = useRef<HTMLElement>(null);
  const firstViewDelivered = useRef(false);
  const toolsButton = useRef<HTMLButtonElement>(null);
  const journalButton = useRef<HTMLButtonElement>(null);
  const journalTrigger = useRef<HTMLElement|null>(null);
  const controller = useRef<FlightController | null>(null);
  const activeKeys = useRef(new Set<string>());
  const [keyboard] = useState(()=>createFlightKeyboard());
  const shiftTimer = useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const [fallback,setFallback] = useState(!gl);
  const [failedPreview,setFailedPreview]=useState<string|null>(null);
  const [controllerReady,setControllerReady]=useState(false);
  const [world,setWorld] = useState<WorldSample>(() => ({...initialWorld, bodyId:firstBody.id, radius:firstBody.radius, surfaceDistance:firstBody.radius*4}));
  const [panel,setPanel] = useState(false);
  const [needsTargetChoice,setNeedsTargetChoice]=useState(Boolean(initialTarget&&!BODY_BY_ID[initialTarget]));
  const [showTargetCard,setShowTargetCard] = useState(true);
  const [cameraOpen,setCameraOpen] = useState(false);
  const [otherActivities,setOtherActivities] = useState(false);
  const recommendationButton=useRef<HTMLButtonElement>(null);
  const restoreCardFocus=useRef(false);
  const restoreInnerCardFocus=useRef(false);
  const cameraButton=useRef<HTMLButtonElement>(null);
  const [pendingActivity,setPendingActivity]=useState<{activity:ObservationActivity; comparisonId?:string; reference?:Observation; enterLesson:boolean; fromCard:boolean; trigger?:HTMLButtonElement}|null>(()=>{
    const activity=initialTarget?(findInnerLessonActivity(initialTarget,initialActivityId)??recommendedActivity(initialTarget)):null;
    return activity&&activity.id===initialActivityId?{activity,enterLesson:Boolean(activity.lesson),fromCard:true}:null;
  });
  const directActivity=useRef(false);
  const [journalActivity,setJournalActivity]=useState<JournalActivity>();
  const [jupiterResumePhase,setJupiterResumePhase]=useState<{phase:'A'|'B';key:number}>();
  const [titanInitialComparison,setTitanInitialComparison]=useState<string|undefined>();
  const [titanResumeChannel,setTitanResumeChannel]=useState<{channel:'optical'|'radar';key:number}>();
  const requestSequence=useRef(0);
  const [instrument,setInstrument] = useState<InstrumentId>(()=>defaultInstrument(firstBody.id));
  const [settings,setSettings] = useState<Settings>({...DEFAULT_SETTINGS});
  const [paused,setPaused] = useState(false);
  const [journal,setJournal] = useState(false);
  const [rulebookOpen,setRulebookOpen]=useState(false);
  const rulebookPending=useRef(false);
  const [classroom,setClassroom] = useState<Exclude<ClassroomId,'earth'>|null>(null);
  const innerPlanetLesson:InnerLesson|null=classroom==='venusPhases'||classroom==='mercuryDay'?classroom:null;
  const innerEntry=useRef<{world:WorldSample;settings:Settings;lesson:InnerLesson;comparisonId?:string}|null>(null);
  const innerTrigger=useRef<HTMLButtonElement|null>(null);
  const [innerRecordsReady,setInnerRecordsReady]=useState(false);
  const [innerResumePhase,setInnerResumePhase]=useState<{phase:'A'|'B';key:number}|undefined>();
  const marsSunset=classroom==='marsSunset';
  const ioVolcano=classroom==='ioVolcano';
  const titanRain=classroom==='titanRain';
  const jupiterMagnetic=classroom==='jupiterMagnetic';
  const sunRotation=classroom==='sunRotation';
  const [sunRotationReady,setSunRotationReady]=useState(false);
  const [sunRotationInitialComparison,setSunRotationInitialComparison]=useState<string|undefined>();
  const venusDay=classroom==='venusDay';
  const venusDayEntry=useRef<{world:WorldSample;settings:Settings}|null>(null);
  const venusDayTrigger=useRef<HTMLButtonElement|null>(null);
  const [venusDayComparison,setVenusDayComparison]=useState<string>();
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
  const sunRotationEntry=useRef<{world:WorldSample;settings:Settings}|null>(null);
  const sunRotationTrigger=useRef<HTMLButtonElement|null>(null);
  const jupiterEntry=useRef<{world:WorldSample;settings:Settings}|null>(null);
  const jupiterTrigger=useRef<HTMLButtonElement|null>(null);
  const restoreClassroomFocus=useRef<HTMLButtonElement|null>(null);
  const [journalComparison,setJournalComparison]=useState<string|undefined>(undefined);
  const [journalRecord,setJournalRecord]=useState<string|undefined>();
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
  const recommended=recommendedActivity(body.id);
  const incompleteJupiter=body.id==='jupiter'?latestIncompleteJupiterComparison(records):undefined;
  const nextJupiterPhase=incompleteJupiter && records.some(r=>{
    const m=jupiterMagneticOf(r);return m?.comparisonId===incompleteJupiter&&m.phaseId==='A';
  })?'B':'A';
  const returnLabel=directActivity.current?body.name+' 관측 카드로 돌아가기':'탐사 장비로 돌아가기';
  const invalidInitialTarget=Boolean(initialTarget&&!BODY_BY_ID[initialTarget]);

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
    activeKeys.current.clear(); keyboard.clear(); clearTimeout(shiftTimer.current);
    shiftTimer.current=undefined;
    controller.current?.setAxes({forward:0,turn:0,lift:0});
  }
  function applyInput() {
    const axes:Axes = keyboard.read();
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
    next.setPaused(paused||journal||rulebookOpen||classroomOpen||kuiperOpen||document.hidden);
    next.setSuspended?.(classroomOpen);
  });

  useEffect(() => {
    let alive=true;
    mounted.current=true;
    const thrustInstrument=!fallback&&gl&&thrustHost.current ? createThrusterInstrument(thrustHost.current) : null;
    thrustInstrument?.update(undefined,false);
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
          attach(createFlightController(target,{reduced,onSample:sample=>{if(alive)onWorld(sample);},onUnavailable:()=>{if(alive)onGLFailed();},onZoom:zoom=>{if(alive)onZoom(zoom);},onHypothesis:playing=>{if(alive)onHypothesis(playing);},onThrust:(output,visible)=>{if(alive)thrustInstrument?.update(output,visible);}}));
        } catch { if(alive)onGLFailed(); }
      }).catch(()=>{if(alive)onGLFailed();});
    }
    return ()=>{
      // This ref is a generation counter, not a React-owned element. Cleanup must invalidate its current generation.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      alive=false; mounted.current=false; token.current++; clearTimeout(timer.current); clearTimeout(hypothesisTimer.current); clearTimeout(shiftTimer.current); keyboard.clear(); activeKeys.current.clear();
      controller.current?.dispose(); controller.current=null;thrustInstrument?.dispose();
    };
  },[fallback,gl,reduced]);

  useEffect(()=>{
    controller.current?.setInstrument(panel?instrument:null,settings);
  },[panel,instrument,settings,fallback]);
  useEffect(()=>{
    controller.current?.setPaused(paused||journal||rulebookOpen||classroomOpen||kuiperOpen||document.hidden);
  },[paused,journal,rulebookOpen,classroomOpen,kuiperOpen,fallback]);
  useLayoutEffect(()=>{
    if(classroomOpen||journal||panel||!restoreCardFocus.current)return;
    let frame=0,attempts=0;
    const restore=()=>{
      const button=restoreInnerCardFocus.current?root.current?.querySelector<HTMLButtonElement>('[data-testid=inner-planet-lesson-card]')??recommendationButton.current:recommendationButton.current;
      if(button?.isConnected&&!button.disabled&&button.getClientRects().length){
        button.focus({preventScroll:true});
        if(document.activeElement===button){restoreCardFocus.current=false;restoreInnerCardFocus.current=false;return;}
      }
      if(++attempts<10)frame=requestAnimationFrame(restore);
      else {restoreCardFocus.current=false;restoreInnerCardFocus.current=false;}
    };
    frame=requestAnimationFrame(restore);
    return()=>cancelAnimationFrame(frame);
  },[classroomOpen,journal,panel,showTargetCard]);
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
      controller.current?.setPaused(paused||journal||rulebookOpen||classroomOpen||kuiperOpen||document.hidden);
    };
    const focusChanged=(event:FocusEvent)=>{
      if(event.target instanceof HTMLElement&&event.target.closest('button,a,summary,input,select,textarea,[contenteditable],[role="dialog"]'))releaseKeys();
    };
    document.addEventListener('visibilitychange',visibility);
    document.addEventListener('focusin',focusChanged);
    window.addEventListener('blur',releaseKeys);window.addEventListener('orientationchange',releaseKeys);
    return()=>{document.removeEventListener('visibilitychange',visibility);document.removeEventListener('focusin',focusChanged);window.removeEventListener('blur',releaseKeys);window.removeEventListener('orientationchange',releaseKeys);};
  // The listeners own only current pause/journal state and refs.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[paused,journal,rulebookOpen,classroomOpen,kuiperOpen]);

  const reloadJournal = async () => {
    const items=await listObservations();
    if(mounted.current)setRecords(items);
  };
  function chooseTarget(id:string) {
    if (!BODY_BY_ID[id] || saving.current || !controller.current) return;
    setPendingActivity(null);directActivity.current=false;setNeedsTargetChoice(false);
    setCameraOpen(false);setShowTargetCard(true);setOtherActivities(false);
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
    if(!controller.current||saving.current||needsTargetChoice)return;
    setPendingActivity(null);setCameraOpen(false);
    setShowTargetCard(false);setPanel(true); setNotice(''); releaseKeys();
    requestAnimationFrame(()=>root.current?.querySelector<HTMLButtonElement>('.inst-mobile-tool-toggle')?.focus());
  }
  function closeTools() {
    if(saving.current)return;
    setPendingActivity(null);setShowTargetCard(true);setCameraOpen(false);directActivity.current=false;
    invalidate(); stopHypothesis(); releaseKeys(); endEarthLesson(); releaseGlobalView(); setPanel(false);
    setSettings(old=>({...old,zoom:1,hypothesis:false,globalField:false,earthLesson:undefined}));
    requestAnimationFrame(()=>toolsButton.current?.focus());
  }
  function selectTool(id:InstrumentId) {
    if(saving.current)return;
    setPendingActivity(null);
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
    if(!settings.earthLesson||saving.current)return;
    invalidate();releaseKeys();
    const entry=lessonEntry.current;
    lessonEntry.current=null;
    borrowedMode.current=entry?.borrowedMode??null;
    const next={...settings,globalField:entry?.globalField??false,earthLesson:undefined};
    controller.current?.setInstrument('magnetometer',next);setSettings(next);
    if(directActivity.current){
      directActivity.current=false;setPanel(false);setShowTargetCard(true);
      restoreCardFocus.current=true;
    }else requestAnimationFrame(()=>root.current?.querySelector<HTMLButtonElement>('[data-testid=earth-lesson-enter]')?.focus());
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
  function beginMarsSunset(trigger?:HTMLButtonElement) {
    const flight=controller.current;
    if(!flight||!controllerReady||classroomOpen||sunsetEntry.current||body.id!=='mars'||flight.sample().bodyId!=='mars'||instrument!=='optical'||saving.current||phase.current==='scanning')return;
    releaseKeys();
    sunsetEntry.current={world:flight.sample(),settings:{...settings}};
    sunsetTrigger.current=trigger??(document.activeElement instanceof HTMLElement?document.activeElement:null);
    flight.setSuspended?.(true);
    setClassroom('marsSunset');
  }
  function endMarsSunset() {
    if(saving.current)return;
    sunsetEntry.current=null;
    setClassroom(null);
    const flight=controller.current;
    flight?.setPaused(paused||document.hidden);
    flight?.setSuspended?.(false);
    restoreAfterLesson(sunsetTrigger.current);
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
  function endIoVolcano() {
    if(saving.current)return;
    ioEntry.current=null;
    setClassroom(null);
    const flight=controller.current;
    flight?.setPaused(paused||document.hidden);
    flight?.setSuspended?.(false);
    restoreAfterLesson(ioTrigger.current);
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
  async function beginTitanRain(trigger:HTMLButtonElement,comparisonId?:string) {
    const flight=controller.current;
    if(!flight||!controllerReady||classroomOpen||titanEntry.current||body.id!=='titan'||instrument!=='optical'||saving.current||phase.current==='scanning')return;
    const sample=flight.sample();
    if(sample.bodyId!=='titan')return;
    releaseKeys();
    titanEntry.current={world:{...sample,viewKind:fallback?'fixed':'flight'},settings:{...settings}};
    titanTrigger.current=trigger;
    setTitanInitialComparison(comparisonId);
    flight.setSuspended?.(true);
    // Resolve stored incomplete comparisons before the panel chooses its session.
    const entry=titanEntry.current;
    setTitanRecordsReady(false);
    setClassroom('titanRain');
    await reloadJournal();
    if(mounted.current&&titanEntry.current===entry)setTitanRecordsReady(true);
  }
  function endTitanRain() {
    if(saving.current)return;
    titanEntry.current=null;
    setTitanInitialComparison(undefined);setTitanResumeChannel(undefined);
    setTitanRecordsReady(false);
    setClassroom(null);
    const flight=controller.current;
    flight?.setPaused(paused||document.hidden);
    flight?.setSuspended?.(false);
    restoreAfterLesson(titanTrigger.current);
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
  async function beginVenusDay(trigger:HTMLButtonElement,comparisonId?:string) {
    const flight=controller.current;
    if(!flight||!controllerReady||classroomOpen||venusDayEntry.current||body.id!=='venus'||instrument!=='optical'||saving.current||phase.current==='scanning')return;
    const sample=flight.sample();
    if(sample.bodyId!=='venus')return;
    releaseKeys(); flight.setPaused(true); flight.setSuspended?.(true);
    const entry={world:{...sample,featureId:'venus_day',viewKind:'fixed' as const},settings:{...settings}};
    venusDayEntry.current=entry;venusDayTrigger.current=trigger;
    setVenusDayComparison(undefined);setClassroom('venusDay');
    const stored=await listObservations();
    if(!mounted.current||venusDayEntry.current!==entry)return;
    setRecords(stored);setVenusDayComparison(comparisonId??incompleteVenusDayComparison(stored)??newComparisonId());
  }
  function endVenusDay() {
    if(saving.current)return;
    venusDayEntry.current=null;setClassroom(null);setVenusDayComparison(undefined);
    controller.current?.setPaused(paused||document.hidden);controller.current?.setSuspended?.(false);
    restoreAfterLesson(venusDayTrigger.current);
  }
  async function saveVenusDay(data:VenusDayMeasurement) {
    const entry=venusDayEntry.current, measurement=measureVenusDay(data);
    if(!entry||!measurement||saving.current)throw new Error('해돋이 시점의 관측을 다시 확인해 주세요.');
    saving.current=true;
    try {
      const record:Observation={id:venusDayRecordId(data),createdAt:new Date().toISOString(),bodyId:'venus',featureId:'venus_day',instrument:'optical',
        world:entry.world,settings:entry.settings,measurement,evidenceIds:measurement.sourceIds};
      const result=await saveObservation(record);await reloadJournal();return result;
    }finally{saving.current=false;}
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
  function endJupiterMagnetic() {
    if(saving.current)return;
    jupiterEntry.current=null;
    setJupiterResumePhase(undefined);
    setJupiterRecordsReady(false);
    setJupiterInitialComparison(undefined);
    setClassroom(null);
    const flight=controller.current;
    flight?.setPaused(paused||document.hidden);
    flight?.setSuspended?.(false);
    restoreAfterLesson(jupiterTrigger.current);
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
  async function beginSunRotation(trigger:HTMLButtonElement,comparisonId?:string) {
    const flight=controller.current;
    if(!flight||!controllerReady||classroomOpen||sunRotationEntry.current||body.id!=='sun'||instrument!=='optical'||saving.current||phase.current==='scanning')return;
    const sample=flight.sample();
    if(sample.bodyId!=='sun')return;
    releaseKeys();
    const entry={world:{...sample,featureId:'rotation',viewKind:fallback?'fixed' as const:'flight' as const},settings:{...settings}};
    sunRotationEntry.current=entry;sunRotationTrigger.current=trigger;
    setSunRotationInitialComparison(comparisonId);setSunRotationReady(false);
    flight.setPaused(true);flight.setSuspended?.(true);setClassroom('sunRotation');
    await reloadJournal();
    if(mounted.current&&sunRotationEntry.current===entry)setSunRotationReady(true);
  }
  function endSunRotation() {
    if(saving.current)return;
    sunRotationEntry.current=null;setSunRotationInitialComparison(undefined);setSunRotationReady(false);setClassroom(null);
    controller.current?.setPaused(paused||document.hidden);controller.current?.setSuspended?.(false);
    restoreAfterLesson(sunRotationTrigger.current);
  }
  async function saveSunRotation(data:SunRotationMeasurement,id:string) {
    const entry=sunRotationEntry.current,measurement=measureSunRotation(data);
    if(!entry||!measurement||id!==sunRotationRecordId(data.comparisonId,data.phaseId)||saving.current)throw new Error('관측 날짜를 다시 확인해 주세요.');
    if(data.phaseId==='B'&&!records.some(record=>validSunRotationRecord(record)&&record.measurement.sunRotation.comparisonId===data.comparisonId&&record.measurement.sunRotation.phaseId==='A'))throw new Error('처음 기록이 필요해요.');
    saving.current=true;
    try{
      const record:Observation={id,createdAt:new Date().toISOString(),bodyId:'sun',featureId:'rotation',instrument:'optical',world:entry.world,settings:entry.settings,measurement,evidenceIds:[]};
      const result=await saveObservation(record);await reloadJournal();return result;
    }finally{saving.current=false;}
  }
  async function retrySunRotationRecord(id:string) {
    if(!sunRotationEntry.current||saving.current||!records.some(r=>r.id===id&&validSunRotationRecord(r)))throw new Error('유효한 관측 기록이 필요해요.');
    saving.current=true;
    try{const response=await retryObservation(id);await reloadJournal();return response;}finally{saving.current=false;}
  }
  async function beginInnerPlanetLesson(lesson:InnerLesson,trigger:HTMLButtonElement,comparisonId?:string) {
    const flight=controller.current,target=innerLessonBody(lesson);
    if(!flight||!controllerReady||classroomOpen||innerEntry.current||body.id!==target||flight.sample().bodyId!==target||instrument!=='optical'||saving.current||phase.current==='scanning')return;
    releaseKeys();
    const entry={world:{...flight.sample(),viewKind:'fixed' as const},settings:{...settings},lesson,comparisonId};
    innerEntry.current=entry;innerTrigger.current=trigger;
    setInnerRecordsReady(false);
    flight.setPaused(true);flight.setSuspended?.(true);setClassroom(lesson);
    await reloadJournal();
    if(mounted.current&&innerEntry.current===entry)setInnerRecordsReady(true);
  }
  function endInnerPlanetLesson() {
    if(saving.current)return;
    restoreInnerCardFocus.current=directActivity.current;
    innerEntry.current=null;setInnerRecordsReady(false);setInnerResumePhase(undefined);setClassroom(null);
    controller.current?.setPaused(paused||document.hidden);controller.current?.setSuspended?.(false);
    restoreAfterLesson(innerTrigger.current);
  }
  async function saveInnerPlanetLesson(measurement:Measurement,id:string) {
    const entry=innerEntry.current;
    if(!entry||saving.current)throw new Error('관측 수업을 먼저 시작하세요.');
    const record:Observation={id,createdAt:new Date().toISOString(),bodyId:innerLessonBody(entry.lesson),featureId:innerLessonFeature(entry.lesson),instrument:'optical',world:entry.world,settings:entry.settings,measurement,evidenceIds:measurement.sourceIds};
    if(entry.lesson==='venusPhases'?!validVenusPhaseRecord(record):!validMercuryDayRecord(record))throw new Error('날짜와 기록 조건을 확인하세요.');
    saving.current=true;
    try{const response=await saveObservation(record);await reloadJournal();return response;}finally{saving.current=false;}
  }
  async function retryInnerPlanetLesson(id:string) {
    if(!innerEntry.current||saving.current||!records.some(r=>r.id===id&&innerLessonMetadata(r,innerEntry.current!.lesson)))throw new Error('기록을 확인하세요.');
    saving.current=true;
    try{const result=await retryObservation(id);await reloadJournal();return result;}finally{saving.current=false;}
  }
  function restoreAfterLesson(trigger:HTMLElement|null) {
    if(directActivity.current){
      directActivity.current=false;setPanel(false);setShowTargetCard(true);
      restoreClassroomFocus.current=null;
      restoreCardFocus.current=true;
    }else if(trigger instanceof HTMLButtonElement)restoreClassroomFocus.current=trigger;
  }

  function prepareActivity(activity:ObservationActivity,options:{comparisonId?:string; reference?:Observation; enterLesson?:boolean; fromCard?:boolean; trigger?:HTMLButtonElement; phase?:'A'|'B'; channel?:'optical'|'radar'}={}) {
    const flight=controller.current;
    if(!flight||!controllerReady||saving.current)return;
    invalidate();stopHypothesis();releaseKeys();endEarthLesson();releaseGlobalView();
    setNeedsTargetChoice(false);setCameraOpen(false);setShowTargetCard(false);setOtherActivities(false);
    setPanel(true);setInstrument(activity.instrument);
    const next={...DEFAULT_SETTINGS,
      ...(options.reference&&activity.instrument==='gravity'?{height:options.reference.measurement?.experiment?.height??options.reference.settings?.height??DEFAULT_SETTINGS.height}:{}),
      ...(options.reference&&activity.instrument==='magnetometer'?{zoom:options.reference.settings?.zoom??DEFAULT_SETTINGS.zoom,globalField:options.reference.settings?.globalField??false}:{})};
    setSettings(next);
    if(flight.sample().bodyId!==activity.bodyId)flight.setTarget(activity.bodyId);
    flight.setInstrument(activity.instrument,next);
    flight.approach(activity.featureId);
    if(options.phase&&(activity.lesson==='venusPhases'||activity.lesson==='mercuryDay'))setInnerResumePhase({phase:options.phase,key:++requestSequence.current});
    if(options.phase&&activity.lesson==='jupiterMagnetic')setJupiterResumePhase({phase:options.phase,key:++requestSequence.current});
    if(options.channel)setTitanResumeChannel({channel:options.channel,key:++requestSequence.current});
    setPendingActivity({activity,comparisonId:options.comparisonId,reference:options.reference,enterLesson:options.enterLesson??Boolean(activity.lesson),fromCard:options.fromCard??false,trigger:options.trigger});
  }
  // Initial native entry shares exactly the same target/tool preparation as a card click.
  const runPendingActivity=useEffectEvent(()=>{
    const request=pendingActivity, flight=controller.current;
    if(!request||!flight||!controllerReady||classroomOpen||journal||saving.current)return;
    const {activity}=request;
    if(!panel||body.id!==activity.bodyId||instrument!==activity.instrument||flight.sample().bodyId!==activity.bodyId){
      prepareActivity(activity,request);return;
    }
    setPendingActivity(null);
    directActivity.current=request.fromCard&&request.enterLesson;
    const triggers={venusPhases:'venus-phases-enter',mercuryDay:'mercury-day-enter',earth:'earth-lesson-enter',marsSunset:'mars-sunset-enter',ioVolcano:'io-volcano-enter',titanRain:'titan-rain-enter',jupiterMagnetic:'jupiter-magnetic-enter',sunRotation:'sun-rotation-enter',venusDay:'venus-day-enter'};
    const entry=activity.lesson&&root.current?.querySelector<HTMLButtonElement>('[data-testid="'+triggers[activity.lesson]+'"]');
    const trigger=request.fromCard?recommendationButton.current??entry:entry??request.trigger;
    if(request.enterLesson&&activity.lesson&&trigger){
      if(activity.lesson==='earth'){beginEarthLesson();flight.approach('mag_equator');}
      else if(activity.lesson==='marsSunset')beginMarsSunset(trigger);
      else if(activity.lesson==='ioVolcano')beginIoVolcano(trigger);
      else if(activity.lesson==='titanRain')void beginTitanRain(trigger,request.comparisonId);
      else if(activity.lesson==='jupiterMagnetic')void beginJupiterMagnetic(trigger,request.comparisonId);
      else if(activity.lesson==='sunRotation')void beginSunRotation(trigger,request.comparisonId);
      else if(activity.lesson==='venusPhases'||activity.lesson==='mercuryDay')void beginInnerPlanetLesson(activity.lesson,trigger,request.comparisonId);
      else if(activity.lesson==='venusDay')void beginVenusDay(trigger,request.comparisonId);
    }else requestAnimationFrame(()=>root.current?.querySelector<HTMLButtonElement>('[data-testid="instrument-scan"]:not([disabled])')?.focus());
  });
  useEffect(()=>{runPendingActivity();},[pendingActivity,controllerReady,panel,body.id,instrument,journal,classroomOpen]);
  useEffect(()=>{if(invalidInitialTarget)setNotice('이 천체는 일반 비행에서 관측할 수 있어요. 탐사할 천체를 선택하세요.');void reloadJournal();},[]);
  const exitJupiterLoading=useEffectEvent(()=>endJupiterMagnetic());
  useEffect(()=>{
    if(!jupiterMagnetic||jupiterRecordsReady)return;
    const key=(event:KeyboardEvent)=>{if(!event.defaultPrevented&&event.key==='Escape'){event.preventDefault();exitJupiterLoading();}};
    window.addEventListener('keydown',key);
    return()=>window.removeEventListener('keydown',key);
  },[jupiterMagnetic,jupiterRecordsReady]);
  const exitSunRotationLoading=useEffectEvent(()=>endSunRotation());
  useEffect(()=>{
    if(!sunRotation||sunRotationReady)return;
    const key=(event:KeyboardEvent)=>{if(!event.defaultPrevented&&event.key==='Escape'){event.preventDefault();exitSunRotationLoading();}};
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[sunRotation,sunRotationReady]);
  async function openGuide(trigger:HTMLButtonElement, sectionId?:string) {
    if(rulebookPending.current||saving.current||phase.current==='scanning')return;
    rulebookPending.current=true;
    releaseKeys();
    controller.current?.setPaused(true);
    setRulebookOpen(true);
    const resume=()=>{
      rulebookPending.current=false;
      if(mounted.current)setRulebookOpen(false);
    };
    try {
      const {openRulebook}=await import('../rulebook/dialog');
      if(!mounted.current){resume();return;}
      if(!openRulebook({returnFocus:trigger,onClose:resume,sectionId}))resume();
    }catch{
      resume();
      if(mounted.current)setNotice('롤북을 준비하지 못했어요. 다시 눌러 주세요.');
    }
  }
  function openJournal(mission:MissionId|null=null,comparisonId?:string,activity?:JournalActivity) {
    if(saving.current)return;
    setCameraOpen(false);setJournalActivity(activity??(classroomOpen?{bodyId:body.id,comparisonId}:undefined));
    setJournalRecord(undefined);setJournalMission(mission);
    setJournalComparison(comparisonId);
    if (phase.current==='scanning') invalidate(T.cancelled);
    stopHypothesis();
    journalTrigger.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
    releaseKeys(); setJournal(true);
    void reloadJournal();
  }
  function closeJournal() {
    setJournal(false);
    if(classroomOpen){requestAnimationFrame(()=>journalTrigger.current?.isConnected&&journalTrigger.current.focus({preventScroll:true}));return;}
    if(journalTrigger.current===innerTrigger.current&&innerTrigger.current){restoreClassroomFocus.current=innerTrigger.current;return;}
    if(journalTrigger.current===venusDayTrigger.current&&venusDayTrigger.current){restoreClassroomFocus.current=venusDayTrigger.current;return;}
    if(journalTrigger.current===sunRotationTrigger.current&&sunRotationTrigger.current){restoreClassroomFocus.current=sunRotationTrigger.current;return;}
    if(journalTrigger.current===jupiterTrigger.current&&jupiterTrigger.current){restoreClassroomFocus.current=jupiterTrigger.current;return;}
    if(journalTrigger.current===titanTrigger.current&&titanTrigger.current){restoreClassroomFocus.current=titanTrigger.current;return;}
    requestAnimationFrame(()=>{if(journalTrigger.current?.isConnected)journalTrigger.current.focus();else journalButton.current?.focus();});
  }
  function observeFromJournal(mission:MissionId,siteId?:string,pressure?:'normal'|'high',comparisonId?:string,reference?:Observation,nextPhase?:'A'|'B') {
    if(saving.current)return;
    if(mission==='arrokoth-shape'){closeJournal();releaseKeys();controller.current?.setSuspended?.(true);setKuiperView(siteId==='arrokoth_side'?'side':'end');setKuiperDirect(true);setKuiperOpen(true);return;}
    const flight=controller.current;
    if(!flight)return;
    if(sunRotation&&mission==='sun-rotation'&&comparisonId&&journalActivity?.comparisonId===comparisonId){closeJournal();return;}
    if(venusDay&&mission==='venus-day'&&(!comparisonId||journalActivity?.comparisonId===comparisonId)){closeJournal();return;}
    if(jupiterMagnetic&&mission==='jupiter-io-footprint'&&comparisonId&&journalActivity?.comparisonId===comparisonId){
      if(nextPhase)setJupiterResumePhase({phase:nextPhase,key:++requestSequence.current});
      closeJournal();return;
    }
    if(titanRain&&mission==='titan-cycle'&&comparisonId&&journalActivity?.comparisonId===comparisonId){
      if(siteId==='optical'||siteId==='radar')setTitanResumeChannel({channel:siteId,key:++requestSequence.current});
      closeJournal();return;
    }
    if(innerPlanetLesson&&mission===innerLessonMission(innerPlanetLesson)&&comparisonId&&journalActivity?.comparisonId===comparisonId){
      if(nextPhase)setInnerResumePhase({phase:nextPhase,key:++requestSequence.current});closeJournal();return;
    }
    closeJournal();
    if(innerPlanetLesson)endInnerPlanetLesson();
    if(marsSunset)endMarsSunset();else if(ioVolcano)endIoVolcano();else if(titanRain)endTitanRain();else if(jupiterMagnetic)endJupiterMagnetic();else if(sunRotation)endSunRotation();else if(venusDay)endVenusDay();
    if(mission==='sun-rotation'){
      prepareActivity(SUN_ROTATION_ACTIVITY,{comparisonId,reference,enterLesson:true});return;
    }
    if(mission==='venus-phases'||mission==='mercury-day'){
      const activity=innerLessonActivity(mission==='venus-phases'?'venus':'mercury');
      if(activity)prepareActivity(activity,{comparisonId,reference,phase:nextPhase});return;
    }
    if(mission==='venus-day'){prepareActivity(VENUS_DAY_ACTIVITY,{comparisonId:comparisonId??reference?.measurement.venusDay?.comparisonId,reference});return;}
    if(mission==='jupiter-io-footprint'||mission==='titan-cycle'){
      const activity=recommendedActivity(mission==='jupiter-io-footprint'?'jupiter':'titan')!;
      prepareActivity(activity,{comparisonId,reference,phase:nextPhase,channel:siteId==='optical'||siteId==='radar'?siteId:undefined});return;
    }
    if(mission==='inner-planet-thermal'){
      const bodyId=siteId?.startsWith('venus-')?'venus':'mercury';
      const featureId=siteId?.endsWith('-night')?'night':'day';
      const target=BODY_BY_ID[bodyId];
      prepareActivity({id:mission,bodyId,instrument:'thermal',featureId,label:target.name},{reference,enterLesson:false});
      return;
    }
    if(mission!=='earth-inclination'&&mission!=='earth-pressure'){
      const bodyId=mission==='rings'?'saturn':mission==='magnetosphere'?'earth':mission==='io'?'io':mission==='ice'?(siteId==='plume'?'enceladus':'europa'):siteId==='earth'?'earth':'moon';
      const target=BODY_BY_ID[bodyId];
      const instrument:InstrumentId=mission==='rings'||mission==='ice'?'optical':mission==='magnetosphere'?'magnetometer':mission==='io'?'thermal':'gravity';
      const featureId=mission==='gravity'?'gravity':siteId??target.features[0].id;
      if(getFeature(bodyId,featureId)&&target.instruments.includes(instrument)){
        prepareActivity({id:mission,bodyId,instrument,featureId,label:target.name},{reference,enterLesson:false});
        if(mission==='magnetosphere'){
          const next={...DEFAULT_SETTINGS,zoom:reference?.settings?.zoom??1,globalField:true};setSettings(next);flight.setInstrument(instrument,next);
        }
      }
      return;
    }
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
    if(saving.current)return;
    setPendingActivity(null);releaseKeys(); invalidate(); stopHypothesis(); onBack();
  }
  function canPilot() {
    return !fallback&&controllerReady&&!paused&&!journal&&!rulebookOpen&&!needsTargetChoice&&!cameraOpen&&!pressureLocked&&
      !venusDayEntry.current&&!innerEntry.current&&!sunsetEntry.current&&!ioEntry.current&&!titanEntry.current&&!jupiterEntry.current&&!sunRotationEntry.current&&world.mode!==4;
  }
  // Pointer/focused control input remains independent from physical keys.
  function setInput(code:string,down:boolean) {
    if (!keys[code])return;
    if(!down){activeKeys.current.delete(code);applyInput();return;}
    if(!canPilot())return;
    if(settings.earthLesson&&phase.current!=='ready')invalidate(T.cancelled);
    activeKeys.current.add(code);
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
        if((sample.earthLesson||scanInstrument==='optical')&&!sameAcquisition(scanInstrument,sample,flight.sample())){invalidate(T.cancelled);return;}
        if(scanInstrument==='optical'&&!photo?.size){invalidate(T.captureFailed);return;}
        const id=globalThis.crypto?.randomUUID?.()??`${Date.now()}-${currentToken}-${Math.random().toString(36).slice(2)}`;
        const record:Observation={id,createdAt:new Date().toISOString(),bodyId:sample.bodyId,featureId:sample.featureId,instrument:scanInstrument,world:{...sample,viewKind:fallback?'fixed':'flight'},settings:scanSettings,measurement:measured,photo,evidenceIds:[]};
        setResult(record); setProgress(1); updateStatus('result');
        // The pod reacts only to an accepted capture, never on selection,
        // failed encoding, replay, or journal save.
        if(scanInstrument==='optical'&&photo?.size)flight.shutter?.();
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
    if(kuiperOpen)return;
    if(event.key==='Tab'||event.ctrlKey||event.metaKey||event.altKey){releaseKeys();return;}
    if (root.current?.closest('[inert]') || event.defaultPrevented || event.isComposing) return;
    if (journal||rulebookOpen||classroomOpen) return;
    const editable=event.target instanceof HTMLElement && (event.target.isContentEditable||event.target.closest('textarea,input,select,[role="textbox"],[role="dialog"]'));
    if(editable)return;
    if(event.key==='Escape'){
      event.preventDefault();if(cameraOpen){setCameraOpen(false);cameraButton.current?.focus();}else if(pendingActivity){setPendingActivity(null);closeTools();}else if(settings.earthLesson)endEarthLesson();else if(panel)closeTools();else if(otherActivities)setOtherActivities(false);else leave();return;
    }
    if(/^Digit[1-4]$/.test(event.code)&&!event.repeat){
      event.preventDefault();
      const n=Number(event.code.at(-1)) as CameraMode;
      if(event.shiftKey) {
        keyboard.press(event);
        releaseKeys();
        chooseTarget(['sun','mercury','venus','earth'][n-1]);
      }else {selectMode(n);if(cameraOpen){setCameraOpen(false);cameraButton.current?.focus();}}
      return;
    }
    if(event.code==='KeyI'&&!event.repeat){event.preventDefault();if(panel)closeTools();else openTools();return;}
    if(cameraOpen)return;
    if(event.code==='KeyR'&&!event.repeat&&panel){event.preventDefault();scan();return;}
    if(event.code==='KeyP'&&!event.repeat&&panel){event.preventDefault();void save();return;}
    if(keys[event.code]&&canPilot()){
      if(event.target instanceof HTMLElement&&event.target.closest('button,a,summary'))return;
      event.preventDefault();
      if(settings.earthLesson&&phase.current!=='ready')invalidate(T.cancelled);
      keyboard.press(event);applyInput();
      // Same 160 ms hold rule as native flight. A timer lets the standalone
      // Shift become a descent input without waiting for a repeated key event.
      if(event.code.startsWith('Shift')&&!event.repeat){
        clearTimeout(shiftTimer.current);
        shiftTimer.current=setTimeout(()=>{shiftTimer.current=undefined;applyInput();},170);
      }
    }
  });
  useEffect(()=>{
    const down=(e:KeyboardEvent)=>handleKey(e);
    const up=(e:KeyboardEvent)=>{if(keys[e.code]){keyboard.release(e.code);applyInput();}};
    window.addEventListener('keydown',down);window.addEventListener('keyup',up);
    return()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);};
  // Inputs are released through the stable ref and unmounted controller.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  useEffect(()=>{if(cameraOpen)root.current?.querySelector<HTMLButtonElement>('.exploration-camera-row button[aria-pressed=true]')?.focus();},[cameraOpen]);
  const preview=hypothesisPlaying&&settings.hypothesis&&body.id==='europa'?'/exploration/previews/europa_hypothesis_plume.webp':staticImage(body,world,settings,panel?instrument:null);
  const isTexture=preview.startsWith('/assets/system/tex/');
  useLayoutEffect(()=>{
    if(!onFirstViewReady||firstViewDelivered.current||!controllerReady||!root.current)return;
    // attach() initializes the chosen view with a synchronous WebGL render. A
    // static view instead needs its image, or its rendered error alternative.
    const heading=cardHeading.current??root.current;
    const image=fallback?root.current.querySelector<HTMLImageElement>('.exploration-static img'):null;
    let active=true;
    let frame=0;
    const ready=()=>{
      frame=requestAnimationFrame(()=>{
        if(firstViewDelivered.current||!heading.isConnected||!heading.getClientRects().length)return;
        firstViewDelivered.current=true;
        onFirstViewReady(heading);
      });
    };
    const prepareImage=()=>{
      if(!image?.decode){ready();return;}
      void image.decode().then(()=>{
        if(active)ready();
      }).catch(()=>{
        if(active)setFailedPreview(preview);
      });
    };
    if(!image)ready();
    else if(image.complete&&image.naturalWidth>0)prepareImage();
    else image.addEventListener('load',prepareImage,{once:true});
    return ()=>{
      active=false;
      image?.removeEventListener('load',prepareImage);
      cancelAnimationFrame(frame);
    };
  },[onFirstViewReady,controllerReady,fallback,preview,failedPreview]);
  return <><main inert={kuiperOpen} className={'exploration-screen'+(settings.earthLesson?' exploration-earth-lesson':'')} ref={root} data-testid="exploration-screen" data-ready={String(controllerReady)} data-static={fallback?'true':'false'} aria-label={T.title}>
    <div className="exploration-flight-content" inert={classroomOpen||journal||rulebookOpen} aria-hidden={classroomOpen||journal||rulebookOpen||undefined} style={{visibility:classroomOpen?'hidden':'visible'}}>
    <canvas ref={canvas} className="exploration-canvas" aria-label="태양계 우주선 비행 화면" tabIndex={fallback?-1:0} hidden={fallback}/>
    {fallback&&<div className="exploration-static" data-testid="static-observation">
      {/* The existing app's textures are equirectangular. A circular CSS mask supplies an explicitly illustrative globe. */}
      {world.earthLesson?<EarthLessonStatic world={world}/>:failedPreview===preview?(
        <div className={body.id==='titan'?'exploration-titan-fallback':'exploration-static-placeholder'} role="img" aria-label={body.name+' 원반 · 간소화 모형'}>{body.name}</div>
      ):(
        <img src={preview} onError={()=>setFailedPreview(preview)} className={isTexture?'exploration-static-globe':''} alt={(body.id==='titan'?body.name:[body.name,feature?.name].filter(Boolean).join(' '))+' 고정 관측 모형'}/>
      )}
      <p>{T.static}<small>{T.staticReason}</small></p>
    </div>}
    <header className="exploration-header">
      <button className="exploration-back" onClick={leave} aria-label={T.back}>‹ <span className="wide-return">{T.back}</span><span className="compact-return" aria-hidden="true">일반 비행</span></button>
      <div className="exploration-location">
        <span>{T.title} / {panel?instrumentName:T.model}</span>
        <strong data-testid="flight-target">{needsTargetChoice?'천체를 선택하세요':body.name}</strong>
        <span data-testid="flight-distance" title={T.labelDistance}>{T.range} {world.surfaceDistance.toFixed(3)} U · {controllerReady?(world.available?T.ready:T.far):T.loading}</span>
      </div>
      <div className="exploration-header-items">
        <label className="exploration-target-picker"><span className="sr-only">{T.target}</span><select aria-label={T.target} disabled={!controllerReady} value={needsTargetChoice?'':body.id} onChange={e=>{if(e.target.value==='arrokoth'){releaseKeys();controller.current?.setSuspended?.(true);setKuiperView('end');setKuiperDirect(true);setKuiperOpen(true);}else chooseTarget(e.target.value);}}>{needsTargetChoice&&<option value="">탐사할 천체 선택</option>}<option value='arrokoth'>아로코스 · 카이퍼 벨트</option>{BODIES.map(item=><option key={item.id} value={item.id}>{item.parentId?'위성 · ':''}{item.name}</option>)}</select></label>
        <button aria-pressed={paused} disabled={!controllerReady} onClick={()=>{releaseKeys();setPaused(value=>!value)}}>{paused?T.resume:T.pause}</button>
        <button type="button" data-testid="exploration-rulebook-open" aria-haspopup="dialog" disabled={busy||status==='scanning'} onClick={event=>void openGuide(event.currentTarget)}>롤북</button>
      </div>
    </header>
    {!panel&&<div className="exploration-center-marker" aria-hidden="true"><span/><span/></div>}
    <nav className="exploration-right-rail" aria-label="탐사 도구">
      <button ref={cameraButton} data-testid="exploration-camera-toggle" data-mode={world.mode} aria-controls="exploration-camera-chooser" aria-expanded={cameraOpen} disabled={!controllerReady||pressureLocked} onClick={()=>{releaseKeys();setCameraOpen(value=>!value);}}><span>시점</span><small>{T.cameraNames[world.mode-1]}</small></button>
      <button ref={toolsButton} data-testid="open-instruments" aria-expanded={panel} disabled={!controllerReady||busy||needsTargetChoice} onClick={()=>panel?closeTools():openTools()}>{T.tools} <kbd>I</kbd></button>
      <button ref={kuiperButton} disabled={busy} onClick={()=>{releaseKeys();controller.current?.setSuspended?.(true);setKuiperDirect(false);setKuiperOpen(true);}}>아로코스·카이퍼 벨트</button>
      <button ref={journalButton} data-testid="exploration-journal-open" disabled={busy} onClick={()=>openJournal()}>{T.journal}</button>
      {!fallback&&<div ref={thrustHost} data-testid="exploration-thruster-instrument" className="exploration-thruster-host" hidden={world.mode!==1||cameraOpen}/>}
    </nav>
    {cameraOpen&&<section className="exploration-camera-chooser" id="exploration-camera-chooser" aria-label="시점 선택">
      <header><strong>시점 선택</strong><button type="button" onClick={()=>{setCameraOpen(false);cameraButton.current?.focus();}}>닫기</button></header>
      <div className="exploration-camera-row" aria-label="카메라 시점">
        {modeValues.map(mode=><button aria-pressed={world.mode===mode} data-testid={`camera-${mode}`} disabled={!controllerReady||pressureLocked} key={mode} onClick={()=>{selectMode(mode);setCameraOpen(false);cameraButton.current?.focus();}}><span>{mode}</span> {T.cameraNames[mode-1]}</button>)}
      </div>
    </section>}
    {!panel&&!cameraOpen&&!needsTargetChoice&&<section className="exploration-target-card" data-collapsed={!showTargetCard} aria-label={body.name+' 관측 카드'}>
      <header><div><strong ref={cardHeading} role="heading" aria-level={2} aria-label={body.name+' 관측 카드'} tabIndex={-1}>{body.name}</strong><small>여기서 해볼 관측</small></div><button type="button" data-testid="exploration-target-toggle" aria-expanded={showTargetCard} onClick={()=>{releaseKeys();setShowTargetCard(value=>!value);}}>{showTargetCard?'접기':'펼치기'}</button></header>
      <div hidden={!showTargetCard}>
      {recommended&&<button type="button" ref={recommendationButton} data-testid="recommend-observation" className="exploration-primary" disabled={!controllerReady||busy||Boolean(pendingActivity)} onClick={event=>prepareActivity(recommended,{fromCard:true,comparisonId:incompleteJupiter,trigger:event.currentTarget})}>{incompleteJupiter?'위치 '+nextJupiterPhase+' 관측 이어하기':recommended.label}</button>}
      {innerLessonActivity(body.id)&&<button type="button" data-testid="inner-planet-lesson-card" disabled={!controllerReady||busy||Boolean(pendingActivity)} onClick={event=>prepareActivity(innerLessonActivity(body.id)!,{fromCard:true,trigger:event.currentTarget})}>{innerLessonActivity(body.id)!.label}</button>}
      <button onClick={()=>approach()} data-testid="approach-target" disabled={!controllerReady}>{T.approach}</button>
      <button type="button" aria-expanded={otherActivities} onClick={()=>setOtherActivities(value=>!value)}>다른 관측 보기</button>
      {otherActivities&&<div className="exploration-other-activities">
        {recommended&&incompleteJupiter&&<button type="button" onClick={event=>prepareActivity(recommended,{fromCard:true,comparisonId:newComparisonId(),trigger:event.currentTarget})}>새 비교 시작</button>}
        {body.instruments.map(id=><button key={id} type="button" disabled={!controllerReady} onClick={()=>{openTools();selectTool(id);}}>{INSTRUMENTS.find(item=>item.id===id)?.name}</button>)}
        <details><summary>천체 자료 보기</summary>{body.features.map(item=><div key={item.id}><strong>{item.name}</strong>{item.sourceIds.map(id=>{const source=SOURCES[id];return source?<p key={id}><a href={source.url} target="_blank" rel="noreferrer">{source.title} · {source.provider}</a></p>:null;})}</div>)}</details>
      </div>}
      </div>
    </section>}
    {panel&&<div className="exploration-instrument-slot" inert={cameraOpen} hidden={cameraOpen}><InstrumentPanel instrument={instrument} body={body} world={world} settings={settings} availability={can} status={status} progress={progress}
      returnLabel={returnLabel} records={records} photo={result?.photo} resultId={result?.id} onOpenRecord={id=>{openJournal();setJournalRecord(id);}} result={result?.measurement??null} onInstrument={selectTool} onSettings={changeSettings} onAim={aim} onApproach={featureId=>approach(featureId ?? world.featureId ?? undefined)} onScan={scan} onSave={()=>void save()} onClose={closeTools} onReplay={replay} onJournal={()=>openJournal()} onInnerPlanetLesson={(lesson,trigger)=>void beginInnerPlanetLesson(lesson,trigger)} onMarsSunset={beginMarsSunset} onIoVolcano={beginIoVolcano} onTitanRain={trigger=>void beginTitanRain(trigger)} onJupiterMagnetic={trigger=>void beginJupiterMagnetic(trigger)} onVenusDay={trigger=>void beginVenusDay(trigger)} onSunRotation={trigger=>void beginSunRotation(trigger)} onEarthEnter={beginEarthLesson} onEarthExit={endEarthLesson} onEarthTrace={traceEarthLesson} onEarthPressure={()=>enterPressure()} onPressureChange={changePressure} onReturnInclination={returnToInclination} onEarthCompare={m=>openJournal(m)} busy={busy||!controllerReady}/></div>}
    {panel&&body.id==='europa'&&instrument==='optical'&&settings.hypothesis&&<span className="exploration-hypothesis" role="status">{hypothesisPlaying?T.hypothesis:'가설 보기 켜짐 · 분출 위치와 빈도 미확인'}</span>}
    {notice&&<div className="exploration-notice" role="status" data-testid="exploration-notice">{notice}</div>}
    <footer className="exploration-controls">
      {!fallback&&<div className="exploration-pilot" aria-label="우주선 비행 조작">{controls.map(item=><button key={item.code} aria-label={item.label} disabled={!canPilot()} onPointerDown={e=>pilotDown(e,item.code)} onPointerUp={()=>setInput(item.code,false)} onLostPointerCapture={()=>setInput(item.code,false)} onPointerCancel={()=>setInput(item.code,false)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setInput(item.code,true);}}} onKeyUp={()=>setInput(item.code,false)} onBlur={()=>setInput(item.code,false)}><span aria-hidden="true">{item.icon}</span></button>)}</div>}
      <details className="exploration-help"><summary>{T.options}</summary><p>{T.instruction}</p></details>
    </footer>
    </div>
    <div className="exploration-classrooms" inert={journal||rulebookOpen} aria-hidden={journal||rulebookOpen||undefined}>
    {innerPlanetLesson&&!innerRecordsReady&&<div className="mars-sunset-loading" role="status"><p>관측일지를 확인하고 있어요.</p><button onClick={endInnerPlanetLesson}>{returnLabel}</button></div>}
    {innerPlanetLesson&&innerRecordsReady&&<Suspense fallback={<div className="mars-sunset-loading" role="status"><p>내행성 궤도를 준비하고 있어요.</p><button onClick={endInnerPlanetLesson}>{returnLabel}</button></div>}>
      <InnerPlanetLessonPanel key={innerPlanetLesson} lesson={innerPlanetLesson} initialComparisonId={innerEntry.current?.comparisonId} resumePhase={innerResumePhase} records={records} onExit={endInnerPlanetLesson} onJournal={id=>openJournal(innerLessonMission(innerPlanetLesson),id,{bodyId:innerLessonBody(innerPlanetLesson),comparisonId:id})} onSave={saveInnerPlanetLesson} onRetry={retryInnerPlanetLesson} reducedMotion={reduced} journalOpen={journal||rulebookOpen} returnLabel={returnLabel}/>
    </Suspense>}
    {marsSunset&&<Suspense fallback={<div className="mars-sunset-loading" role="status"><p>착륙지를 준비하고 있어요.</p><button onClick={()=>endMarsSunset()}>{returnLabel}</button></div>}>
      <MarsSunsetPanel onOpenRulebook={trigger=>void openGuide(trigger,'mars')} onExit={()=>endMarsSunset()} onJournal={id=>{openJournal();setJournalRecord(id);}} onOpenJournal={()=>openJournal()} journalOpen={journal||rulebookOpen} returnLabel={returnLabel} onSave={saveMarsSunset} reducedMotion={reduced} forceFallback={fallback}/>
    </Suspense>}
    {ioVolcano&&<Suspense fallback={<div className="mars-sunset-loading" role="status"><p>이오의 화산 지형을 준비하고 있어요.</p><button onClick={()=>endIoVolcano()}>{returnLabel}</button></div>}>
      <IoVolcanoPanel onOpenRulebook={trigger=>void openGuide(trigger,'io')} onExit={()=>endIoVolcano()} onJournal={()=>openJournal('io')} onOpenJournal={()=>openJournal()} journalOpen={journal||rulebookOpen} returnLabel={returnLabel} onSave={saveIoVolcano} reducedMotion={reduced} forceFallback={fallback}/>
    </Suspense>}
    {titanRain&&!titanRecordsReady&&<div className="mars-sunset-loading" role="status"><p>관측일지를 확인하고 있어요.</p><button onClick={()=>endTitanRain()}>{returnLabel}</button></div>}
    {titanRain&&titanRecordsReady&&<Suspense fallback={<div className="mars-sunset-loading" role="status"><p>타이탄의 유역과 대기를 준비하고 있어요.</p><button onClick={()=>endTitanRain()}>{returnLabel}</button></div>}>
      <TitanRainPanel onOpenRulebook={trigger=>void openGuide(trigger,'titan-lesson')} onExit={()=>endTitanRain()} onJournal={id=>openJournal('titan-cycle',id,{bodyId:'titan',comparisonId:id})} onOpenJournal={id=>openJournal(null,id,{bodyId:'titan',comparisonId:id})} journalOpen={journal||rulebookOpen} returnLabel={returnLabel} initialComparisonId={titanInitialComparison} resumeChannel={titanResumeChannel} onSave={saveTitanRain} onLink={linkTitanSource} onRetry={retryTitanRecord} records={records} reducedMotion={reduced} forceFallback={fallback}/>
    </Suspense>}
    {sunRotation&&!sunRotationReady&&<div className="mars-sunset-loading" role="status"><p>태양 자전 관측일지를 확인하고 있어요.</p><button onClick={()=>endSunRotation()}>{returnLabel}</button></div>}
    {sunRotation&&sunRotationReady&&<Suspense fallback={<div className="mars-sunset-loading" role="status"><p>태양 자전 모형을 준비하고 있어요.</p><button onClick={()=>endSunRotation()}>{returnLabel}</button></div>}>
      <SunRotationPanel onOpenRulebook={trigger=>void openGuide(trigger,'sun-rotation-lesson')} onExit={endSunRotation} onJournal={id=>openJournal('sun-rotation',id,{bodyId:'sun',comparisonId:id})} onSave={saveSunRotation} onRetry={retrySunRotationRecord} records={records} initialComparisonId={sunRotationInitialComparison} journalOpen={journal||rulebookOpen} forceFallback={fallback} reducedMotion={reduced} returnLabel={returnLabel}/>
    </Suspense>}
    {venusDay&&!venusDayComparison&&<div className="mars-sunset-loading" role="status"><p>금성 관측일지를 확인하고 있어요.</p><button onClick={endVenusDay}>{returnLabel}</button></div>}
    {venusDay&&venusDayComparison&&<Suspense fallback={<div className="mars-sunset-loading" role="status"><p>금성의 하루 관측을 준비하고 있어요.</p><button onClick={()=>endVenusDay()}>{returnLabel}</button></div>}>
      <VenusDayPanel onExit={()=>endVenusDay()} onJournal={id=>openJournal('venus-day',id,{bodyId:'venus',comparisonId:id})} onSave={saveVenusDay} records={records} initialComparisonId={venusDayComparison} reducedMotion={reduced} journalOpen={journal||rulebookOpen} returnLabel={returnLabel}/>
    </Suspense>}
    {jupiterMagnetic&&!jupiterRecordsReady&&<div className="mars-sunset-loading" role="status"><p>목성 관측일지를 확인하고 있어요.</p><button onClick={()=>endJupiterMagnetic()}>{returnLabel}</button></div>}
    {jupiterMagnetic&&jupiterRecordsReady&&<Suspense fallback={<div className="mars-sunset-loading" role="status"><p>목성의 자력계와 북극 지도를 준비하고 있어요.</p><button onClick={()=>endJupiterMagnetic()}>{returnLabel}</button></div>}>
      <JupiterMagneticPanel onOpenRulebook={trigger=>void openGuide(trigger,'jupiter-lesson')} onExit={()=>endJupiterMagnetic()} onJournal={id=>openJournal('jupiter-io-footprint',id,{bodyId:'jupiter',comparisonId:id})} onOpenJournal={(id,phase,view)=>openJournal(null,id,{bodyId:'jupiter',comparisonId:id,phase,view})} journalOpen={journal||rulebookOpen} returnLabel={returnLabel} resumePhase={jupiterResumePhase} onSave={saveJupiterMagnetic} onLink={linkJupiterSource} onRetry={retryJupiterRecord} records={records} reducedMotion={reduced} forceFallback={fallback} initialComparisonId={jupiterInitialComparison}/>
    </Suspense>}
    </div>
    {journal&&<JournalPanel records={records} onClose={closeJournal} onReload={reloadJournal} initialMission={journalMission} initialRecordId={journalRecord} comparisonId={journalComparison??(settings.earthLesson?.experiment==='pressure'?settings.earthLesson.comparisonId:undefined)} onObserve={observeFromJournal}
      returnLabel={jupiterMagnetic?(journalActivity?.view==='connection'?'이오와 빛점의 연결로 돌아가기':journalActivity?.phase?'목성 북극 지도로 돌아가기':journalActivity?.view==='rotation'?'목성 자력계로 돌아가기':'목성 관측으로 돌아가기'):classroomOpen?body.name+' 관측으로 돌아가기':panel?'탐사 장비로 돌아가기':'탐사 비행으로 돌아가기'} onReturnToActivity={classroomOpen?closeJournal:undefined} activeActivity={journalActivity} onStartObservation={()=>{closeJournal();if(!classroomOpen&&!needsTargetChoice&&recommended)prepareActivity(recommended,{fromCard:true,comparisonId:incompleteJupiter});}}/>}
  </main>{kuiperOpen&&<KuiperScreen initialObserve={kuiperDirect} initialView={kuiperView} onBack={()=>{setKuiperOpen(false);controller.current?.setSuspended?.(false);void reloadJournal();requestAnimationFrame(()=>kuiperButton.current?.focus());}}/>}</>;
}
