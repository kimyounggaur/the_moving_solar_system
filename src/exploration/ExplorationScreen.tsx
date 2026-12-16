import venusUrl from 'virtual:venus-probe-entry-url';
import surfaceEntryUrl from 'virtual:mars-surface-entry-url';
import {retryableImport,retryEntry} from './retryable-import';
import { loadRulebook } from './load-rulebook';
// Lucian UX/UI Prompt #435 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#435
import { KuiperScreen } from './KuiperScreen';
import { BELT_MISSION_VIEW, type BeltView } from './asteroid-belt-routing';
import { BeltEntry } from './BeltEntry';
import { JupiterSystemEntry } from './JupiterSystemEntry';
import { JOVIAN_MISSION_VIEW, type JovianView } from './jupiter-system-routing';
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
import type { Axes, CameraMode, FlightController, InstrumentId, Observation, Settings, WorldSample, MissionId, EarthLessonSettings } from './types';
import { measureMoonPhases, type MoonPhasesMeasurement } from './moonPhases';
import { isMarsSunsetMeasurement, type MarsSunsetMeasurement } from './marsSunset';
import { measureMarsSeasons, type MarsSeasonsMeasurement } from './marsSeasons';
import { MARS_SEASONS_TEXT } from './mars-seasons-texts';
import { moonComparisonMeasurement, type MarsMoonsMeasurement } from './marsMoons';
import { deimosLightingMeasurement, type DeimosLightingMeasurement } from './deimosLighting';
import type { IoVolcanoMeasurement } from './ioVolcano';
import { isTitanRainMeasurement, titanRecordId, type TitanRainMeasurement } from './titanRain';
import { isJupiterMagneticMeasurement, jupiterRecordId, measureJupiterFootprint, JUPITER_HUBBLE_SOURCE_ID, type JupiterMagneticMeasurement } from './jupiterMagnetic';
import { otherLessons, recommendedActivity, type ObservationActivity } from './activity-routing';
import { latestIncompleteJupiterComparison, jupiterMagneticOf } from './jupiterMagneticComparison';
import { createThrusterInstrument } from '../ship-instruments.mjs';
import { createFlightKeyboard, isManualDirectionKey } from '../ui-extras.js';
import './exploration.css';
import './mars-surface/surface.css';


const MoonPhasesPanel=lazy(()=>import('./MoonPhasesPanel').then(module=>({default:module.MoonPhasesPanel})));
const MarsSunsetPanel=lazy(()=>import('./MarsSunsetPanel').then(module=>({default:module.MarsSunsetPanel})));
const MarsSeasonsPanel=lazy(()=>import('./MarsSeasonsPanel').then(module=>({default:module.MarsSeasonsPanel})));
const DeimosLightingPanel=lazy(()=>import('./DeimosLightingPanel').then(module=>({default:module.DeimosLightingPanel})));
const MarsMoonsPanel=lazy(()=>import('./MarsMoonsPanel').then(module=>({default:module.MarsMoonsPanel})));
const IoVolcanoPanel=lazy(()=>import('./IoVolcanoPanel').then(module=>({default:module.IoVolcanoPanel})));
const TitanRainPanel=lazy(()=>import('./TitanRainPanel').then(module=>({default:module.TitanRainPanel})));
const JupiterMagneticPanel=lazy(()=>import('./JupiterMagneticPanel').then(module=>({default:module.JupiterMagneticPanel})));
const loadVenus=retryableImport(
 ()=>retryEntry<typeof import('./venus-probe/VenusProbeScreen')>(venusUrl,0),
 attempt=>retryEntry<typeof import('./venus-probe/VenusProbeScreen')>(venusUrl,attempt),
);
const loadSurface=retryableImport(
  ()=>retryEntry<typeof import('./mars-surface/SurfaceScreen')>(surfaceEntryUrl,0),
  attempt=>retryEntry<typeof import('./mars-surface/SurfaceScreen')>(surfaceEntryUrl,attempt),
);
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

export function ExplorationScreen({ gl, reduced, onBack, initialTarget, initialActivityId, initialReferenceRecordId, onFirstViewReady, onKuiperFlightTarget }: { gl:boolean; reduced:boolean; onBack:()=>void; initialTarget?:string; initialActivityId?:string; initialReferenceRecordId?:string; onFirstViewReady?:(focusTarget:HTMLElement)=>void; onKuiperFlightTarget?:()=>void }) {
  const firstBody = BODY_BY_ID[initialTarget ?? 'moon'] ?? moon;
  const [kuiperOpen,setKuiperOpen]=useState(false);
  const [kuiperDirect,setKuiperDirect]=useState(false);
  const [kuiperView,setKuiperView]=useState<'end'|'side'>('end');
  const kuiperButton=useRef<HTMLButtonElement>(null);
  const [beltOpen,setBeltOpen]=useState(false);
  const [beltView,setBeltView]=useState<BeltView>('map');
  const beltButton=useRef<HTMLButtonElement>(null);
  const [jovianOpen,setJovianOpen]=useState(false);
  const [jovianView,setJovianView]=useState<JovianView>('resonance');
  const jovianTrigger=useRef<HTMLElement|null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const thrustHost = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLElement>(null);
  const cardHeading = useRef<HTMLElement>(null);
  const firstViewDelivered = useRef(false);
  const toolsButton = useRef<HTMLButtonElement>(null);
  const journalButton = useRef<HTMLButtonElement>(null);
  const journalTrigger = useRef<HTMLElement|null>(null);
  const controller = useRef<FlightController | null>(null);
  const lastPilotMode=useRef<CameraMode>(1);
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
  const cardLessonFocus=useRef<string|null>(null);
  const restoreCardFocus=useRef(false);
  const cameraButton=useRef<HTMLButtonElement>(null);
  const [pendingActivity,setPendingActivity]=useState<{activity:ObservationActivity; comparisonId?:string; reference?:Observation; enterLesson:boolean; fromCard:boolean; trigger?:HTMLButtonElement}|null>(()=>{
    const activity=initialTarget?otherLessons(initialTarget).find(item=>item.id===initialActivityId)??recommendedActivity(initialTarget):null;
    return activity&&activity.id===initialActivityId?{activity,enterLesson:Boolean(activity.lesson),fromCard:true}:null;
  });
  const directActivity=useRef(false);
  const nativeLightingEntry=useRef(initialActivityId==='deimos-lighting');
  const [journalLightingRequest,setJournalLightingRequest]=useState(false);
  const [lightingReference,setLightingReference]=useState<string|undefined>(initialReferenceRecordId);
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
  const [roverOpen,setRoverOpen]=useState(false);
  const [surfaceEntry,setSurfaceEntry]=useState<{world:WorldSample;settings:Settings}|null>(null);
  const [surfaceApproach,setSurfaceApproach]=useState<'prompt'|'approaching'|null>(null);
  const [surfaceFrozen,setSurfaceFrozen]=useState(false);
  const [surfaceError,setSurfaceError]=useState(false);
  const [SurfaceView,setSurfaceView]=useState<typeof import('./mars-surface/SurfaceScreen').default|null>(null);
  const surfaceTrigger=useRef<HTMLButtonElement|null>(null);
  const surfaceActive=useRef(false);
  const surfaceFrozenRef=useRef(false);
  const surfaceGeneration=useRef(0);
  const surfaceOpen=surfaceEntry!==null;
  const roverPending=useRef(false);
  const roverDialog=useRef<HTMLDialogElement|null>(null);
  const roverTrigger=useRef<HTMLButtonElement|null>(null);
  const [classroom,setClassroom] = useState<'venusProbe'|'moonPhases'|'marsSunset'|'marsSeasons'|'marsMoons'|'phobosTransit'|'deimosSameSol'|'deimosLighting'|'ioVolcano'|'titanRain'|'jupiterMagnetic'|null>(null);
  const moonPhases=classroom==='moonPhases';
  const marsSunset=classroom==='marsSunset';
  const marsSeasons=classroom==='marsSeasons';
  const marsMoonLesson=classroom==='marsMoons'||classroom==='phobosTransit'||classroom==='deimosSameSol';
  const deimosLighting=classroom==='deimosLighting';
  const marsSatelliteLesson=marsMoonLesson||deimosLighting;
  const ioVolcano=classroom==='ioVolcano';
  const titanRain=classroom==='titanRain';
  const jupiterMagnetic=classroom==='jupiterMagnetic';
  const [jupiterRecordsReady,setJupiterRecordsReady]=useState(false);
  const [jupiterInitialComparison,setJupiterInitialComparison]=useState<string|undefined>();
  const [titanRecordsReady,setTitanRecordsReady]=useState(false);
  const classroomOpen=classroom!==null;
  const moonEntry=useRef<{world:WorldSample;settings:Settings}|null>(null);
  const moonTrigger=useRef<HTMLButtonElement|null>(null);
  const sunsetEntry=useRef<{world:WorldSample;settings:Settings}|null>(null);
  const sunsetTrigger=useRef<HTMLElement|null>(null);
  const marsSeasonsEntry=useRef<{world:WorldSample;settings:Settings}|null>(null);
  const marsSeasonsTrigger=useRef<HTMLButtonElement|null>(null);
  const marsMoonsEntry=useRef<{world:WorldSample;settings:Settings}|null>(null);
  const marsMoonsTrigger=useRef<HTMLButtonElement|null>(null);
  const ioEntry=useRef<{world:WorldSample;settings:Settings}|null>(null);
  const ioTrigger=useRef<HTMLButtonElement|null>(null);
  const titanEntry=useRef<{world:WorldSample;settings:Settings}|null>(null);
  const titanTrigger=useRef<HTMLButtonElement|null>(null);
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
  const additionalLessons=otherLessons(body.id);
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
    if(sample.mode!==4)lastPilotMode.current=sample.mode;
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
    next.setPaused(paused||journal||rulebookOpen||roverOpen||surfaceFrozen||classroomOpen||kuiperOpen||beltOpen||jovianOpen||document.hidden);
    next.setSuspended?.(classroomOpen||beltOpen||jovianOpen||roverOpen||surfaceFrozen);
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
      alive=false; mounted.current=false; roverDialog.current?.close(); roverDialog.current=null; token.current++; clearTimeout(timer.current); clearTimeout(hypothesisTimer.current); clearTimeout(shiftTimer.current); keyboard.clear(); activeKeys.current.clear();
      controller.current?.dispose(); controller.current=null;thrustInstrument?.dispose();
    };
  },[fallback,gl,reduced]);

  useEffect(()=>{
    controller.current?.setInstrument(panel?instrument:null,settings);
  },[panel,instrument,settings,fallback]);
  useEffect(()=>{
    controller.current?.setPaused(paused||journal||rulebookOpen||roverOpen||surfaceFrozen||classroomOpen||kuiperOpen||beltOpen||jovianOpen||document.hidden);
  },[paused,journal,rulebookOpen,roverOpen,surfaceFrozen,classroomOpen,kuiperOpen,beltOpen,jovianOpen,fallback]);
  useLayoutEffect(()=>{
    if(!roverOpen&&roverTrigger.current){
      roverTrigger.current.focus({preventScroll:true});
      roverTrigger.current=null;
    }
  },[roverOpen]);
  useLayoutEffect(()=>{
    if(classroomOpen||journal||panel||!restoreCardFocus.current)return;
    let frame=0,attempts=0;
    const restore=()=>{
      if(!restoreCardFocus.current)return;
      const button=cardLessonFocus.current?root.current?.querySelector<HTMLButtonElement>(`[data-testid="lesson-${cardLessonFocus.current}"]`):recommendationButton.current;
      if(button?.isConnected&&!button.disabled&&button.getClientRects().length){
        button.focus({preventScroll:true});
        if(document.activeElement===button){restoreCardFocus.current=false;cardLessonFocus.current=null;return;}
      }
      if(++attempts<10)frame=requestAnimationFrame(restore);
      else {restoreCardFocus.current=false;cardLessonFocus.current=null;}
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
      controller.current?.setPaused(paused||journal||rulebookOpen||roverOpen||surfaceFrozen||classroomOpen||kuiperOpen||beltOpen||jovianOpen||document.hidden);
    };
    const focusChanged=(event:FocusEvent)=>{
      if(event.target instanceof HTMLElement&&event.target.closest('button,a,summary,input,select,textarea,[contenteditable],[role="slider"],[role="dialog"]'))releaseKeys();
    };
    document.addEventListener('visibilitychange',visibility);
    document.addEventListener('focusin',focusChanged);
    window.addEventListener('blur',releaseKeys);window.addEventListener('orientationchange',releaseKeys);
    return()=>{document.removeEventListener('visibilitychange',visibility);document.removeEventListener('focusin',focusChanged);window.removeEventListener('blur',releaseKeys);window.removeEventListener('orientationchange',releaseKeys);};
  // The listeners own only current pause/journal state and refs.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[paused,journal,rulebookOpen,roverOpen,surfaceFrozen,classroomOpen,kuiperOpen,beltOpen,jovianOpen]);

  const reloadJournal = async () => {
    const items=await listObservations();
    if(mounted.current)setRecords(items);
  };
  function chooseTarget(id:string) {
    if (!BODY_BY_ID[id] || saving.current || !controller.current) return;
    setSurfaceApproach(null);setPendingActivity(null);directActivity.current=false;cardLessonFocus.current=null;setNeedsTargetChoice(false);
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
    setSurfaceApproach(null);
    if(!controller.current||saving.current||needsTargetChoice)return;
    setPendingActivity(null);setCameraOpen(false);
    setShowTargetCard(false);setPanel(true); setNotice(''); releaseKeys();
    requestAnimationFrame(()=>root.current?.querySelector<HTMLButtonElement>('.inst-mobile-tool-toggle')?.focus());
  }
  function closeTools(restoreFocus=true) {
    if(saving.current)return;
    setPendingActivity(null);setShowTargetCard(true);setCameraOpen(false);directActivity.current=false;cardLessonFocus.current=null;
    invalidate(); stopHypothesis(); releaseKeys(); endEarthLesson(); releaseGlobalView(); setPanel(false);
    setSettings(old=>({...old,zoom:1,hypothesis:false,globalField:false,earthLesson:undefined}));
    if(restoreFocus)requestAnimationFrame(()=>toolsButton.current?.focus());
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
  function beginMoonPhases(trigger:HTMLButtonElement) {
    const flight=controller.current;
    if(!flight||!controllerReady||classroomOpen||moonEntry.current||body.id!=='moon'||instrument!=='optical'||saving.current||phase.current==='scanning')return;
    const sample=flight.sample();
    if(sample.bodyId!=='moon')return;
    releaseKeys();
    moonEntry.current={world:sample,settings:{...settings}};
    moonTrigger.current=trigger;
    flight.setSuspended?.(true);
    setClassroom('moonPhases');
  }
  function endMoonPhases() {
    if(saving.current)return;
    moonEntry.current=null;
    setClassroom(null);
    const flight=controller.current;
    flight?.setPaused(paused||document.hidden);
    flight?.setSuspended?.(false);
    restoreAfterLesson(moonTrigger.current);
  }
  async function saveMoonPhases(data:MoonPhasesMeasurement,id:string) {
    const entry=moonEntry.current;
    const measurement=measureMoonPhases(data);
    if(!entry||!measurement||!id.trim()||saving.current)throw new Error('유효한 달 관측을 먼저 완료해 주세요.');
    saving.current=true;
    try {
      const record:Observation={id,createdAt:new Date().toISOString(),bodyId:'moon',featureId:'day',instrument:'optical',
        world:{...entry.world,viewKind:'fixed'},settings:entry.settings,measurement,evidenceIds:measurement.sourceIds};
      const response=await saveObservation(record);
      await reloadJournal();
      return response;
    } finally {saving.current=false;}
  }
  function beginMarsSeasons(trigger:HTMLButtonElement) {
    const flight=controller.current;
    if(!flight||!controllerReady||classroomOpen||marsSeasonsEntry.current||body.id!=='mars'||instrument!=='optical'||saving.current||phase.current==='scanning')return;
    const sample=flight.sample();
    if(sample.bodyId!=='mars')return;
    releaseKeys();
    marsSeasonsEntry.current={world:sample,settings:{...settings}};
    marsSeasonsTrigger.current=trigger;
    flight.setPaused(true);
    flight.setSuspended?.(true);
    setClassroom('marsSeasons');
  }
  function endMarsSeasons() {
    if(saving.current)return;
    marsSeasonsEntry.current=null;
    setClassroom(null);
    const flight=controller.current;
    flight?.setPaused(paused||journal||rulebookOpen||document.hidden);
    flight?.setSuspended?.(false);
    restoreAfterLesson(marsSeasonsTrigger.current);
    marsSeasonsTrigger.current=null;
  }
  async function saveMarsSeasons(data:MarsSeasonsMeasurement,id:string) {
    const entry=marsSeasonsEntry.current;
    const measurement=measureMarsSeasons(data);
    if(!entry||!measurement||!id.trim()||saving.current)throw new Error('유효한 화성 계절 관측을 먼저 완료해 주세요.');
    saving.current=true;
    try {
      const record:Observation={
        id,createdAt:new Date().toISOString(),bodyId:'mars',featureId:'seasons',instrument:'optical',
        world:{...entry.world,bodyId:'mars',featureId:'seasons',viewKind:'fixed'},settings:entry.settings,
        measurement,evidenceIds:measurement.sourceIds,
      };
      const response=await saveObservation(record);
      await reloadJournal();
      return response;
    } finally {saving.current=false;}
  }
  function beginMarsMoonLesson(lesson:'marsMoons'|'phobosTransit'|'deimosSameSol'|'deimosLighting',trigger:HTMLButtonElement) {
    const flight=controller.current;
    if(!flight||!controllerReady||classroomOpen||marsMoonsEntry.current||(lesson!=='deimosLighting'&&body.id!=='mars')||saving.current||phase.current==='scanning')return;
    const sample=flight.sample();
    if(lesson!=='deimosLighting'&&sample.bodyId!=='mars')return;
    releaseKeys();
    marsMoonsEntry.current={world:sample,settings:{...settings}};
    marsMoonsTrigger.current=trigger;
    flight.setPaused(true);
    flight.setSuspended?.(true);
    setClassroom(lesson);
  }
  function endMarsMoonLesson() {
    if(saving.current)return;
    if(deimosLighting&&nativeLightingEntry.current){nativeLightingEntry.current=false;leave();return;}
    marsMoonsEntry.current=null;
    setClassroom(null);
    controller.current?.setPaused(paused||journal||rulebookOpen||document.hidden);
    controller.current?.setSuspended?.(false);
    restoreAfterLesson(marsMoonsTrigger.current);
    marsMoonsTrigger.current=null;
  }
  async function saveMarsMoonLesson(data:MarsMoonsMeasurement,id:string) {
    const entry=marsMoonsEntry.current;
    const measurement=moonComparisonMeasurement(data);
    if(!entry||!measurement||!id.trim()||saving.current)throw new Error('유효한 화성 위성 관측을 먼저 완료해 주세요.');
    saving.current=true;
    try {
      const featureId=data.kind==='rise-comparison'?'mars-moons':data.kind==='same-sol-comparison'?'deimos-same-sol':'phobos-transit';
      const record:Observation={
        id,createdAt:new Date().toISOString(),bodyId:'mars',featureId,instrument:'optical',
        world:{...entry.world,bodyId:'mars',featureId,viewKind:'fixed'},settings:entry.settings,
        measurement,evidenceIds:measurement.sourceIds,
      };
      const response=await saveObservation(record);
      await reloadJournal();
      return response;
    } finally {saving.current=false;}
  }
  async function saveDeimosLighting(data:DeimosLightingMeasurement,id:string) {
    const entry=marsMoonsEntry.current;
    const measurement=deimosLightingMeasurement(data);
    if(!entry||!measurement||!id.trim()||saving.current)throw new Error('두 조명에서 같은 지형을 먼저 찾고 근거를 기록해 주세요.');
    saving.current=true;
    try {
      const record:Observation={
        id,createdAt:new Date().toISOString(),bodyId:'mars',featureId:'deimos-lighting',instrument:'optical',
        world:{...entry.world,bodyId:'mars',featureId:'deimos-lighting',viewKind:'fixed'},settings:entry.settings,
        measurement,evidenceIds:measurement.sourceIds,
      };
      const response=await saveObservation(record);
      await reloadJournal();
      return response;
    } finally {saving.current=false;}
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
  const [Venus,setVenus]=useState<typeof import('./venus-probe/VenusProbeScreen').default|null>(null);
  const [venusFailed,setVenusFailed]=useState(false);
  const probe=useRef<{world:WorldSample;settings:Settings;trigger:HTMLButtonElement}|null>(null);
  function requestProbe(){
    const entry=probe.current;
    setVenusFailed(false);
    void loadVenus().then(module=>{if(mounted.current&&entry===probe.current)setVenus(()=>module.default)})
      .catch(()=>{if(mounted.current&&entry===probe.current)setVenusFailed(true)});
  }
  function beginVenusProbe(trigger:HTMLButtonElement){
    const flight=controller.current;
    if(!flight||classroomOpen||probe.current||saving.current||phase.current==='scanning'||flight.sample().bodyId!=='venus')return;
    releaseKeys();
    probe.current={world:{...flight.sample()},settings:{...settings},trigger};
    flight.setPaused(true);flight.setSuspended?.(true);
    setClassroom('venusProbe');
    if(!Venus)requestProbe();
  }
  function endProbe(){
    const entry=probe.current;
    if(!entry)return;
    probe.current=null;setClassroom(null);
    controller.current?.setPaused(paused||document.hidden);controller.current?.setSuspended?.(false);
    restoreAfterLesson(entry.trigger);
    void reloadJournal();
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
  function restoreAfterLesson(trigger:HTMLElement|null) {
    if(directActivity.current){
      directActivity.current=false;setPanel(false);setShowTargetCard(true);
      restoreClassroomFocus.current=null;
      restoreCardFocus.current=true;
    }else if(trigger instanceof HTMLButtonElement)restoreClassroomFocus.current=trigger;
  }

  function prepareActivity(activity:ObservationActivity,options:{comparisonId?:string; reference?:Observation; enterLesson?:boolean; fromCard?:boolean; trigger?:HTMLButtonElement; phase?:'A'|'B'; channel?:'optical'|'radar'}={}) {
    setSurfaceApproach(null);
    const flight=controller.current;
    if(!flight||!controllerReady||saving.current)return;
    if((activity.lesson==='marsMoons'||activity.lesson==='phobosTransit'||activity.lesson==='deimosSameSol'||activity.lesson==='deimosLighting')&&activity.bodyId===body.id&&flight.sample().bodyId===body.id&&options.trigger){
      // This classroom owns a separate clock. Preserve the survey's current
      // ship/tool/card state before entering, instead of using the auto-approach path.
      directActivity.current=false;
      beginMarsMoonLesson(activity.lesson,options.trigger);
      return;
    }
    if(!options.fromCard||activity.lesson!=='marsSeasons')cardLessonFocus.current=null;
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
    if(options.phase)setJupiterResumePhase({phase:options.phase,key:++requestSequence.current});
    if(options.channel)setTitanResumeChannel({channel:options.channel,key:++requestSequence.current});
    setPendingActivity({activity,comparisonId:options.comparisonId,reference:options.reference,enterLesson:options.enterLesson??Boolean(activity.lesson),fromCard:options.fromCard??false,trigger:options.trigger});
  }
  // Initial native entry shares exactly the same target/tool preparation as a card click.
  const runPendingActivity=useEffectEvent(()=>{
    const request=pendingActivity, flight=controller.current;
    if(!request||!flight||!controllerReady||classroomOpen||journal||saving.current)return;
    const {activity}=request;
    if((activity.lesson==='marsMoons'||activity.lesson==='phobosTransit'||activity.lesson==='deimosSameSol'||activity.lesson==='deimosLighting')&&body.id==='mars'&&flight.sample().bodyId==='mars'){
      const trigger=root.current?.querySelector<HTMLButtonElement>('[data-testid="lesson-'+activity.id+'"]')??root.current?.querySelector<HTMLButtonElement>('[data-testid="'+activity.id+'-enter"]');
      if(!trigger)return;
      setPendingActivity(null);directActivity.current=false;
      beginMarsMoonLesson(activity.lesson,trigger);return;
    }
    if(!panel||body.id!==activity.bodyId||instrument!==activity.instrument||flight.sample().bodyId!==activity.bodyId){
      prepareActivity(activity,request);return;
    }
    setPendingActivity(null);
    directActivity.current=request.fromCard&&request.enterLesson;
    const triggers={venusProbe:'venus-probe-enter',earth:'earth-lesson-enter',moonPhases:'moon-phases-enter',marsSunset:'mars-sunset-enter',marsSeasons:'mars-seasons-enter',marsMoons:'mars-moons-enter',phobosTransit:'phobos-transit-enter',deimosSameSol:'deimos-same-sol-enter',deimosLighting:'deimos-lighting-enter',ioVolcano:'io-volcano-enter',titanRain:'titan-rain-enter',jupiterMagnetic:'jupiter-magnetic-enter'};
    const entry=activity.lesson&&root.current?.querySelector<HTMLButtonElement>('[data-testid="'+triggers[activity.lesson]+'"]');
    const trigger=request.fromCard?recommendationButton.current??entry:entry??request.trigger;
    if(request.enterLesson&&activity.lesson&&trigger){
      if(activity.lesson==='earth'){beginEarthLesson();flight.approach('mag_equator');}
      else if(activity.lesson==='moonPhases')beginMoonPhases(trigger);
      else if(activity.lesson==='marsSunset')beginMarsSunset(trigger);
      else if(activity.lesson==='marsSeasons')beginMarsSeasons(trigger);
      else if(activity.lesson==='marsMoons'||activity.lesson==='phobosTransit'||activity.lesson==='deimosSameSol'||activity.lesson==='deimosLighting')beginMarsMoonLesson(activity.lesson,trigger);
      else if(activity.lesson==='ioVolcano')beginIoVolcano(trigger);
      else if(activity.lesson==='venusProbe')beginVenusProbe(trigger);
      else if(activity.lesson==='titanRain')void beginTitanRain(trigger,request.comparisonId);
      else if(activity.lesson==='jupiterMagnetic')void beginJupiterMagnetic(trigger,request.comparisonId);
    }else requestAnimationFrame(()=>root.current?.querySelector<HTMLButtonElement>('[data-testid="instrument-scan"]:not([disabled])')?.focus());
  });
  useEffect(()=>{runPendingActivity();},[pendingActivity,controllerReady,panel,body.id,instrument,journal,classroomOpen]);
  useEffect(()=>{if(invalidInitialTarget)setNotice('이 천체는 일반 비행에서 관측할 수 있어요. 탐사할 천체를 선택하세요.');void reloadJournal();},[]);
  useEffect(() => {
    if (notice !== T.saved) return;
    const timeout = window.setTimeout(() => setNotice(''), 4000);
    return () => window.clearTimeout(timeout);
  }, [notice]);
  const exitMarsMoonLoading=useEffectEvent(()=>endMarsMoonLesson());
  useEffect(()=>{
    if(!marsSatelliteLesson)return;
    const key=(event:KeyboardEvent)=>{
      if(!event.defaultPrevented&&event.key==='Escape'&&!root.current?.querySelector('[data-testid="mars-moons-panel"],[data-testid="phobos-transit-panel"],[data-testid="deimos-lighting-panel"]')){
        event.preventDefault();exitMarsMoonLoading();
      }
    };
    window.addEventListener('keydown',key);
    return()=>window.removeEventListener('keydown',key);
  },[marsSatelliteLesson]);
  const exitMarsSeasonsLoading=useEffectEvent(()=>endMarsSeasons());
  useEffect(()=>{
    if(!marsSeasons)return;
    const key=(event:KeyboardEvent)=>{
      if(!event.defaultPrevented&&event.key==='Escape'&&!root.current?.querySelector('[data-testid="mars-seasons-panel"]')){
        event.preventDefault();exitMarsSeasonsLoading();
      }
    };
    window.addEventListener('keydown',key);
    return()=>window.removeEventListener('keydown',key);
  },[marsSeasons]);
  const exitJupiterLoading=useEffectEvent(()=>endJupiterMagnetic());
  useEffect(()=>{
    if(!jupiterMagnetic||jupiterRecordsReady)return;
    const key=(event:KeyboardEvent)=>{if(!event.defaultPrevented&&event.key==='Escape'){event.preventDefault();exitJupiterLoading();}};
    window.addEventListener('keydown',key);
    return()=>window.removeEventListener('keydown',key);
  },[jupiterMagnetic,jupiterRecordsReady]);
  async function openGuide(trigger:HTMLButtonElement, sectionId?:string) {
    if(rulebookPending.current||saving.current||phase.current==='scanning')return;
    setSurfaceApproach(null);
    rulebookPending.current=true;
    releaseKeys();
    controller.current?.setPaused(true);
    setRulebookOpen(true);
    const resume=()=>{
      rulebookPending.current=false;
      if(mounted.current)setRulebookOpen(false);
    };
    try {
      const {openRulebook}=await loadRulebook();
      if(!mounted.current){resume();return;}
      if(!openRulebook({returnFocus:trigger,onClose:resume,sectionId}))resume();
    }catch{
      resume();
      if(mounted.current)setNotice('롤북을 준비하지 못했어요. 다시 눌러 주세요.');
    }
  }
  function loadSurfaceView() {
    const generation=++surfaceGeneration.current;
    setSurfaceError(false);
    void loadSurface().then(module=>{
      if(mounted.current&&surfaceActive.current&&generation===surfaceGeneration.current)setSurfaceView(()=>module.default);
    }).catch(()=>{
      if(mounted.current&&surfaceActive.current&&generation===surfaceGeneration.current)setSurfaceError(true);
    });
  }
  function openSurface(sample:WorldSample) {
    if(surfaceActive.current||!controller.current||sample.bodyId!=='mars'||saving.current||roverPending.current||journal||rulebookOpen||classroomOpen||kuiperOpen||beltOpen||jovianOpen||panel||cameraOpen)return;
    surfaceActive.current=true;
    setSurfaceApproach(null);
    releaseKeys();
    setSurfaceEntry({world:sample,settings:{...settings}});
    if(!SurfaceView)loadSurfaceView();
  }
  function requestSurface(trigger:HTMLButtonElement) {
    if(!controller.current||surfaceActive.current||saving.current||phase.current==='scanning')return;
    const sample=controller.current.sample();
    if(sample.bodyId!=='mars')return;
    surfaceTrigger.current=trigger;
    releaseKeys();
    if(fallback||sample.available)openSurface(sample);
    else setSurfaceApproach('prompt');
  }
  function confirmSurfaceApproach() {
    if(controller.current?.sample().bodyId!=='mars'){setSurfaceApproach(null);return;}
    setSurfaceApproach('approaching');
    approach();
  }
  useEffect(()=>{
    if(!surfaceApproach||world.bodyId==='mars')return;
    setSurfaceApproach(null);
  },[world.bodyId,surfaceApproach]);
  const finishSurfaceApproach=useEffectEvent(()=>{
    if(surfaceApproach!=='approaching')return;
    const sample=controller.current?.sample();
    if(sample?.bodyId==='mars'&&sample.available)openSurface(sample);
  });
  useEffect(()=>{finishSurfaceApproach();},[world,surfaceApproach]);
  function beginSurface():WorldSample {
    const sample=controller.current?.sample()??surfaceEntry!.world;
    releaseKeys();
    surfaceFrozenRef.current=true;
    controller.current?.setPaused(true);
    controller.current?.setSuspended?.(true);
    setSurfaceFrozen(true);
    return sample;
  }
  function closeSurface() {
    if(!surfaceActive.current)return;
    releaseKeys();
    surfaceActive.current=false;
    ++surfaceGeneration.current;
    if(surfaceFrozenRef.current){
      surfaceFrozenRef.current=false;
      controller.current?.setSuspended?.(classroomOpen||beltOpen||roverOpen||jovianOpen);
      controller.current?.setPaused(paused||journal||rulebookOpen||classroomOpen||kuiperOpen||beltOpen||jovianOpen||roverOpen||document.hidden);
    }
    setSurfaceFrozen(false);
    setSurfaceEntry(null);
    void reloadJournal();
  }
  useLayoutEffect(()=>{
    if(!surfaceOpen&&!surfaceApproach&&surfaceTrigger.current){
      if(!journal&&!rulebookOpen&&!classroomOpen&&!kuiperOpen&&!beltOpen&&!jovianOpen&&!panel&&!cameraOpen)surfaceTrigger.current.focus({preventScroll:true});
      surfaceTrigger.current=null;
    }
  },[surfaceOpen,surfaceApproach]);
  const surfaceLoadingRef=useRef<HTMLButtonElement>(null);
  useLayoutEffect(()=>{
    if(surfaceOpen&&!SurfaceView)surfaceLoadingRef.current?.focus({preventScroll:true});
  },[surfaceOpen,SurfaceView,surfaceError]);
  async function openRover(trigger:HTMLButtonElement) {
    if(roverPending.current||surfaceActive.current||saving.current||phase.current==='scanning')return;
    setSurfaceApproach(null);
    roverPending.current=true;
    releaseKeys();
    controller.current?.setPaused(true);
    controller.current?.setSuspended?.(true);
    setRoverOpen(true);
    const resume=()=>{
      roverPending.current=false;
      roverDialog.current=null;
      if(mounted.current){
        controller.current?.setSuspended?.(classroomOpen||beltOpen||jovianOpen);
        roverTrigger.current=trigger;setRoverOpen(false);
      }
    };
    try {
      const {openRemaster}=await import('../remaster/panel.js');
      if(!mounted.current){resume();return;}
      roverDialog.current=openRemaster({bodyId:'mars',trigger,onClose:resume,initialAssetId:'mars-2020-perseverance'});
    }catch{
      resume();
      if(mounted.current){
        setNotice('퍼서비어런스 전시를 열지 못했어요. 다시 눌러 주세요.');
        trigger.focus({preventScroll:true});
      }
    }
  }
  function openJournal(mission:MissionId|null=null,comparisonId?:string,activity?:JournalActivity) {
    if(saving.current)return;
    setSurfaceApproach(null);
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
    if(journalTrigger.current===moonTrigger.current&&moonTrigger.current){restoreClassroomFocus.current=moonTrigger.current;return;}
    if(journalTrigger.current===jupiterTrigger.current&&jupiterTrigger.current){restoreClassroomFocus.current=jupiterTrigger.current;return;}
    if(journalTrigger.current===titanTrigger.current&&titanTrigger.current){restoreClassroomFocus.current=titanTrigger.current;return;}
    requestAnimationFrame(()=>{if(journalTrigger.current?.isConnected)journalTrigger.current.focus();else journalButton.current?.focus();});
  }
  function openLightingFromJournal(recordId?:string) {
    if(saving.current)return;
    setLightingReference(recordId);closeJournal();
    if(deimosLighting)return;
    if(moonPhases)endMoonPhases();else if(marsSunset)endMarsSunset();else if(marsSeasons)endMarsSeasons();
    else if(marsMoonLesson)endMarsMoonLesson();else if(ioVolcano)endIoVolcano();
    else if(titanRain)endTitanRain();else if(jupiterMagnetic)endJupiterMagnetic();
    setJournalLightingRequest(true);
  }
  const startLightingFromJournal=useEffectEvent(()=>{
    if(!journalLightingRequest||journal||classroomOpen||!controllerReady)return;
    const trigger=journalTrigger.current instanceof HTMLButtonElement&&journalTrigger.current.isConnected
      ?journalTrigger.current:journalButton.current;
    if(!trigger)return;
    setJournalLightingRequest(false);directActivity.current=false;
    beginMarsMoonLesson('deimosLighting',trigger);
  });
  useEffect(()=>{startLightingFromJournal();},[journalLightingRequest,journal,classroomOpen,controllerReady]);
  function openJovian(view:JovianView,trigger:HTMLElement|null) {
    if(jovianOpen||surfaceActive.current||beltOpen||kuiperOpen||roverOpen||saving.current||phase.current==='scanning')return;
    releaseKeys();
    controller.current?.setPaused(true);
    controller.current?.setSuspended?.(true);
    jovianTrigger.current=trigger;
    setJovianView(view);
    setJovianOpen(true);
  }
  function closeJovian() {
    setJovianOpen(false);
    controller.current?.setSuspended?.(classroomOpen||beltOpen||roverOpen||kuiperOpen||surfaceFrozen);
    void reloadJournal();
    requestAnimationFrame(()=>{
      const trigger=jovianTrigger.current?.isConnected?jovianTrigger.current:cardHeading.current;
      trigger?.focus({preventScroll:true});
      jovianTrigger.current=null;
    });
  }
  function closeBelt() {
    setBeltOpen(false);
    controller.current?.setSuspended?.(classroomOpen);
    void reloadJournal();
    requestAnimationFrame(()=>{
      const trigger=classroomOpen&&journalTrigger.current?.isConnected?journalTrigger.current:beltButton.current;
      trigger?.focus({preventScroll:true});
    });
  }
  function observeFromJournal(mission:MissionId,siteId?:string,pressure?:'normal'|'high',comparisonId?:string,reference?:Observation,nextPhase?:'A'|'B') {
    if(saving.current)return;
    if(Object.hasOwn(JOVIAN_MISSION_VIEW,mission)){
      setJournal(false);
      const trigger=classroomOpen&&journalTrigger.current?.isConnected?journalTrigger.current:journalButton.current;
      openJovian(JOVIAN_MISSION_VIEW[mission as keyof typeof JOVIAN_MISSION_VIEW],trigger);
      return;
    }
    if(Object.hasOwn(BELT_MISSION_VIEW,mission)){
      setJournal(false);releaseKeys();controller.current?.setSuspended?.(true);
      setBeltView(BELT_MISSION_VIEW[mission as keyof typeof BELT_MISSION_VIEW]);setBeltOpen(true);return;
    }
    if(mission==='arrokoth-shape'){closeJournal();releaseKeys();controller.current?.setSuspended?.(true);setKuiperView(siteId==='arrokoth_side'?'side':'end');setKuiperDirect(true);setKuiperOpen(true);return;}
    const flight=controller.current;
    if(!flight)return;
    if(jupiterMagnetic&&mission==='jupiter-io-footprint'&&comparisonId&&journalActivity?.comparisonId===comparisonId){
      if(nextPhase)setJupiterResumePhase({phase:nextPhase,key:++requestSequence.current});
      closeJournal();return;
    }
    if(titanRain&&mission==='titan-cycle'&&comparisonId&&journalActivity?.comparisonId===comparisonId){
      if(siteId==='optical'||siteId==='radar')setTitanResumeChannel({channel:siteId,key:++requestSequence.current});
      closeJournal();return;
    }
    if(moonPhases&&mission==='moon-phases'){closeJournal();return;}
    if(marsSeasons&&mission==='mars-seasons'){closeJournal();return;}
    closeJournal();
    if(moonPhases)endMoonPhases();else if(marsSunset)endMarsSunset();else if(marsSeasons)endMarsSeasons();else if(marsSatelliteLesson)endMarsMoonLesson();else if(ioVolcano)endIoVolcano();else if(titanRain)endTitanRain();else if(jupiterMagnetic)endJupiterMagnetic();
    if(mission==='moon-phases'){prepareActivity(recommendedActivity('moon')!,{});return;}
    if(mission==='mars-seasons'){prepareActivity(otherLessons('mars')[0],{});return;}
    if(mission==='jupiter-io-footprint'||mission==='titan-cycle'){
      const activity=recommendedActivity(mission==='jupiter-io-footprint'?'jupiter':'titan')!;
      prepareActivity(activity,{comparisonId,reference,phase:nextPhase,channel:siteId==='optical'||siteId==='radar'?siteId:undefined});return;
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
    return !fallback&&controllerReady&&!paused&&!journal&&!rulebookOpen&&!roverOpen&&!surfaceOpen&&!surfaceApproach&&!needsTargetChoice&&!cameraOpen&&!pressureLocked&&
      !moonEntry.current&&!sunsetEntry.current&&!marsSeasonsEntry.current&&!marsMoonsEntry.current&&!ioEntry.current&&!titanEntry.current&&!jupiterEntry.current&&world.mode!==4;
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
    if(kuiperOpen||beltOpen||jovianOpen||surfaceActive.current)return;
    if(event.key==='Tab'||event.ctrlKey||event.metaKey||event.altKey){releaseKeys();return;}
    if (root.current?.closest('[inert]') || event.defaultPrevented || event.isComposing) return;
    if (journal||rulebookOpen||roverOpen||surfaceOpen||classroomOpen||marsSeasonsEntry.current) return;
    if(surfaceApproach){if(event.key==='Escape'){event.preventDefault();setSurfaceApproach(null);surfaceTrigger.current?.focus();}return;}
    const editable=event.target instanceof HTMLElement && (event.target.isContentEditable||event.target.closest('textarea,input,select,[role="textbox"],[role="slider"],[role="dialog"]'));
    if(editable)return;
    if(event.code.startsWith('Arrow')){
      const flight=controller.current;
      if(!isManualDirectionKey(event)||!flight||!controllerReady||fallback||needsTargetChoice||pressureLocked||
        saving.current||document.hidden||moonEntry.current||sunsetEntry.current||marsSeasonsEntry.current||marsMoonsEntry.current||ioEntry.current||titanEntry.current||jupiterEntry.current)return;
      const focusedControl=event.target instanceof HTMLElement&&Boolean(event.target.closest('button,a,summary'));
      // Preserve a completed, unsaved acquisition; movement from the canvas
      // was already supported when a normal (non-lesson) result was visible.
      if(phase.current==='result'&&(settings.earthLesson||focusedControl||!canPilot()))return;
      event.preventDefault();
      if(event.repeat){
        if(canPilot()){keyboard.press(event);applyInput();}
        return;
      }
      const leavingView=flight.sample().mode===4;
      // Keep a live instrument when the pilot is already steering from the
      // canvas, and preserve the inclination lesson's measurement controls.
      if(panel&&!settings.earthLesson&&phase.current!=='result'&&
        (focusedControl||leavingView||cameraOpen||paused||pendingActivity)){
        closeTools(false);
        flight.setInstrument(null,{...settings,zoom:1,hypothesis:false,globalField:false,earthLesson:undefined});
      }else{
        setPendingActivity(null);setCameraOpen(false);
        if(leavingView&&settings.globalField)changeSettings({globalField:false});
        if(settings.earthLesson&&phase.current!=='ready')invalidate(T.cancelled);
      }
      setOtherActivities(false);
      const help=root.current?.querySelector<HTMLDetailsElement>('.exploration-help[open]');
      if(help)help.open=false;
      if(paused){releaseKeys();setPaused(false);flight.setPaused(false);}
      if(flight.sample().mode===4){
        releaseKeys();borrowedMode.current=null;
        if(phase.current==='scanning')invalidate(T.cancelled);
        flight.setMode(lastPilotMode.current);
      }
      if(flight.sample().mode===4)return;
      restoreCardFocus.current=false;cardLessonFocus.current=null;restoreClassroomFocus.current=null;
      canvas.current?.focus({preventScroll:true});
      keyboard.press(event);applyInput();
      return;
    }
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
  return <><main inert={kuiperOpen||beltOpen||jovianOpen||surfaceOpen} className={'exploration-screen'+(settings.earthLesson?' exploration-earth-lesson':'')} ref={root} data-testid="exploration-screen" data-ready={String(controllerReady)} data-static={fallback?'true':'false'} aria-label={T.title}>
    <div className="exploration-flight-content" inert={classroomOpen||journal||rulebookOpen||roverOpen||surfaceOpen} aria-hidden={classroomOpen||journal||rulebookOpen||roverOpen||surfaceOpen||undefined} style={{visibility:classroomOpen?'hidden':'visible'}}>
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
      <button ref={cameraButton} data-testid="exploration-camera-toggle" data-mode={world.mode} aria-controls="exploration-camera-chooser" aria-expanded={cameraOpen} disabled={!controllerReady||pressureLocked} onClick={()=>{releaseKeys();setSurfaceApproach(null);setCameraOpen(value=>!value);}}><span>시점</span><small>{T.cameraNames[world.mode-1]}</small></button>
      <button ref={toolsButton} data-testid="open-instruments" aria-expanded={panel} disabled={!controllerReady||busy||needsTargetChoice} onClick={()=>panel?closeTools():openTools()}>{T.tools} <kbd>I</kbd></button>
      <button ref={kuiperButton} disabled={busy} onClick={()=>{releaseKeys();controller.current?.setSuspended?.(true);setSurfaceApproach(null);setKuiperDirect(false);setKuiperOpen(true);}}>아로코스·카이퍼 벨트</button>
      <button ref={beltButton} data-testid="exploration-belt-open" disabled={busy} onClick={()=>{releaseKeys();controller.current?.setSuspended?.(true);setSurfaceApproach(null);setBeltView('map');setBeltOpen(true);}}>소행성대</button>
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
      {recommended&&<button type="button" ref={recommendationButton} data-testid="recommend-observation" className="exploration-primary" disabled={!controllerReady||busy||Boolean(pendingActivity)} onClick={event=>{cardLessonFocus.current=null;prepareActivity(recommended,{fromCard:true,comparisonId:incompleteJupiter,trigger:event.currentTarget});}}>{incompleteJupiter?'위치 '+nextJupiterPhase+' 관측 이어하기':recommended.label}</button>}
      {['jupiter','io','europa'].includes(body.id)&&<button type="button" data-testid="exploration-jovian-open" disabled={!controllerReady||busy||Boolean(pendingActivity)} onClick={event=>openJovian('resonance',event.currentTarget)}>목성계 수업 보기</button>}
      {body.id==='mars'&&import.meta.env.VITE_MARS_SURFACE_ENABLED!=='0'&&<div className="exploration-surface-entry">
        <button type="button" data-testid="mars-surface-entry" disabled={!controllerReady||busy||Boolean(pendingActivity)} onClick={event=>requestSurface(event.currentTarget)}>{fallback?'경량 예제로 수업 열기':'화성 표면 주행'}</button>
        <small>예제로 분화구에서 퍼서비어런스를 직접 운전해요.</small>
        {surfaceApproach&&<div className="exploration-surface-approach" role="group" aria-label="화성으로 접근"><p role="status">{surfaceApproach==='approaching'?'관측 지점으로 접근하는 중…':'먼 곳이에요. 예제로 탐사 전에 화성으로 접근하세요.'}</p><button data-testid="mars-surface-approach" disabled={surfaceApproach==='approaching'} onClick={confirmSurfaceApproach}>화성으로 접근</button><button onClick={()=>setSurfaceApproach(null)}>취소</button></div>}
      </div>}
      {body.id==='mars'&&import.meta.env.VITE_NASA_REMASTER_ENABLED!=='0'&&<button type="button" data-testid="mars-rover-exhibit" className="exploration-rover-exhibit" disabled={!controllerReady||busy||Boolean(pendingActivity)} onClick={event=>void openRover(event.currentTarget)}>퍼서비어런스 3D 보기</button>}
      {additionalLessons.length>0&&<div className="exploration-secondary-lessons">
        <small>{MARS_SEASONS_TEXT.otherLessonsLabel}</small>
        {additionalLessons.map(lesson=><button key={lesson.id} type="button" data-testid={`lesson-${lesson.id}`} disabled={!controllerReady||busy||Boolean(pendingActivity)} onClick={event=>{cardLessonFocus.current=lesson.id;prepareActivity(lesson,{fromCard:true,trigger:event.currentTarget});}}>{lesson.label}</button>)}
      </div>}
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
      returnLabel={returnLabel} saving={busy} records={records} photo={result?.photo} resultId={result?.id} onOpenRecord={id=>{openJournal();setJournalRecord(id);}} result={result?.measurement??null} onInstrument={selectTool} onSettings={changeSettings} onAim={aim} onApproach={featureId=>approach(featureId ?? world.featureId ?? undefined)} onScan={scan} onSave={()=>void save()} onClose={()=>closeTools()} onReplay={replay} onJournal={()=>openJournal()} onMarsSunset={beginMarsSunset} onMarsSeasons={beginMarsSeasons} onMarsMoons={trigger=>beginMarsMoonLesson('marsMoons',trigger)} onPhobosTransit={trigger=>beginMarsMoonLesson('phobosTransit',trigger)} onDeimosLighting={trigger=>beginMarsMoonLesson('deimosLighting',trigger)} onDeimosSameSol={trigger=>beginMarsMoonLesson('deimosSameSol',trigger)} onMoonPhases={beginMoonPhases} onIoVolcano={beginIoVolcano} onVenusProbe={beginVenusProbe} onTitanRain={trigger=>void beginTitanRain(trigger)} onJupiterMagnetic={trigger=>void beginJupiterMagnetic(trigger)} onEarthEnter={beginEarthLesson} onEarthExit={endEarthLesson} onEarthTrace={traceEarthLesson} onEarthPressure={()=>enterPressure()} onPressureChange={changePressure} onReturnInclination={returnToInclination} onEarthCompare={m=>openJournal(m)} busy={busy||!controllerReady}/></div>}
    {panel&&body.id==='europa'&&instrument==='optical'&&settings.hypothesis&&<span className="exploration-hypothesis" role="status">{hypothesisPlaying?T.hypothesis:'가설 보기 켜짐 · 분출 위치와 빈도 미확인'}</span>}
    {notice&&<div className="exploration-notice" data-tone={notice===T.saved?'success':notice===T.sessionSaved?'warning':notice===T.failed?'error':undefined} role="status" data-testid="exploration-notice">{notice}</div>}
    <footer className="exploration-controls">
      {!fallback&&<div className="exploration-pilot" aria-label="우주선 비행 조작">{controls.map(item=><button key={item.code} aria-label={item.label} disabled={!canPilot()} onPointerDown={e=>pilotDown(e,item.code)} onPointerUp={()=>setInput(item.code,false)} onLostPointerCapture={()=>setInput(item.code,false)} onPointerCancel={()=>setInput(item.code,false)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setInput(item.code,true);}}} onKeyUp={()=>setInput(item.code,false)} onBlur={()=>setInput(item.code,false)}><span aria-hidden="true">{item.icon}</span></button>)}</div>}
      <details className="exploration-help"><summary>{T.options}</summary><p>{T.instruction}</p></details>
    </footer>
    </div>
    <div className="exploration-classrooms" inert={journal||rulebookOpen} aria-hidden={journal||rulebookOpen||undefined}>
    {marsSunset&&<Suspense fallback={<div className="mars-sunset-loading" role="status"><p>착륙지를 준비하고 있어요.</p><button onClick={()=>endMarsSunset()}>{returnLabel}</button></div>}>
      <MarsSunsetPanel onOpenRulebook={trigger=>void openGuide(trigger,'mars')} onExit={()=>endMarsSunset()} onJournal={id=>{openJournal();setJournalRecord(id);}} onOpenJournal={()=>openJournal()} journalOpen={journal||rulebookOpen} returnLabel={returnLabel} onSave={saveMarsSunset} reducedMotion={reduced} forceFallback={fallback}/>
    </Suspense>}
    {marsSeasons&&<Suspense fallback={<div className="mars-sunset-loading" role="status"><p>{MARS_SEASONS_TEXT.loading}</p><button onClick={()=>endMarsSeasons()}>{returnLabel}</button></div>}>
      <MarsSeasonsPanel onOpenRulebook={trigger=>void openGuide(trigger,'mars-seasons')} onExit={endMarsSeasons} onSave={saveMarsSeasons} records={records} onJournal={()=>openJournal('mars-seasons')} onOpenJournal={()=>openJournal()} journalOpen={journal||rulebookOpen} returnLabel={returnLabel} reducedMotion={reduced}/>
    </Suspense>}
    {marsMoonLesson&&<Suspense fallback={<div className="mars-sunset-loading" role="status"><p>화성의 위성과 하늘을 준비하고 있어요.</p><button onClick={endMarsMoonLesson}>{returnLabel}</button></div>}>
      <MarsMoonsPanel lesson={classroom==='phobosTransit'?'phobosTransit':classroom==='deimosSameSol'?'deimosSameSol':'marsMoons'} onExit={endMarsMoonLesson}
        onOpenRulebook={(trigger,context)=>void openGuide(trigger,context??(classroom==='phobosTransit'?'phobos-transit':classroom==='deimosSameSol'?'deimos-sol':'mars-moons'))}
        onOpenJournal={()=>openJournal()} onFlight={()=>{if(saving.current)return;leave();document.dispatchEvent(new Event('solar:phobos-target'));}}
        onSave={saveMarsMoonLesson} records={records} journalOpen={journal||rulebookOpen} returnLabel={panel?'탐사 장비로 돌아가기':'화성 관측 카드로 돌아가기'} reducedMotion={reduced}/>
    </Suspense>}
    {deimosLighting&&<Suspense fallback={<div className="mars-sunset-loading" role="status"><p>데이모스의 지형을 준비하고 있어요.</p><button onClick={endMarsMoonLesson}>{returnLabel}</button></div>}>
      <DeimosLightingPanel onExit={endMarsMoonLesson} onOpenRulebook={trigger=>void openGuide(trigger,'deimos-light')}
        onOpenJournal={id=>{openJournal();if(id)setJournalRecord(id);}} onSave={saveDeimosLighting} records={records} journalOpen={journal||rulebookOpen}
        referenceRecordId={lightingReference} returnLabel={nativeLightingEntry.current?'비행으로 돌아가기':panel?'탐사 장비로 돌아가기':body.name+' 관측 카드로 돌아가기'} />
    </Suspense>}
    {moonPhases&&<Suspense fallback={<div className="mars-sunset-loading" role="status"><p>지구와 달의 자리를 준비하고 있어요.</p><button onClick={()=>endMoonPhases()}>{returnLabel}</button></div>}>
      <MoonPhasesPanel onOpenRulebook={trigger=>void openGuide(trigger,'moon-phases')} onExit={()=>endMoonPhases()} onSave={saveMoonPhases} records={records} onJournal={()=>openJournal('moon-phases')} onOpenJournal={()=>openJournal()} journalOpen={journal||rulebookOpen} returnLabel={returnLabel} reducedMotion={reduced}/>
    </Suspense>}
    {ioVolcano&&<Suspense fallback={<div className="mars-sunset-loading" role="status"><p>이오의 화산 지형을 준비하고 있어요.</p><button onClick={()=>endIoVolcano()}>{returnLabel}</button></div>}>
      <IoVolcanoPanel onOpenJovian={trigger=>openJovian('resonance',trigger)} onOpenRulebook={trigger=>void openGuide(trigger,'io')} onExit={()=>endIoVolcano()} onJournal={()=>openJournal('io')} onOpenJournal={()=>openJournal()} journalOpen={journal||rulebookOpen||jovianOpen} returnLabel={returnLabel} onSave={saveIoVolcano} reducedMotion={reduced} forceFallback={fallback}/>
    </Suspense>}
    {classroom==='venusProbe'&&probe.current&&(Venus?
      <Venus world={probe.current.world} settings={probe.current.settings} returnLabel={returnLabel} onExit={endProbe} reduced={reduced} forceFallback={fallback}
        onJournal={()=>{endProbe();openJournal('venus-three-layers')}}/>:
      <div className="mars-sunset-loading" role="status">{venusFailed?<button onClick={requestProbe}>샛별호 다시 불러오기</button>:'샛별호를 준비하고 있어요.'}<button onClick={endProbe}>{returnLabel}</button></div>)}
    {titanRain&&!titanRecordsReady&&<div className="mars-sunset-loading" role="status"><p>관측일지를 확인하고 있어요.</p><button onClick={()=>endTitanRain()}>{returnLabel}</button></div>}
    {titanRain&&titanRecordsReady&&<Suspense fallback={<div className="mars-sunset-loading" role="status"><p>타이탄의 유역과 대기를 준비하고 있어요.</p><button onClick={()=>endTitanRain()}>{returnLabel}</button></div>}>
      <TitanRainPanel onOpenRulebook={trigger=>void openGuide(trigger,'titan-lesson')} onExit={()=>endTitanRain()} onJournal={id=>openJournal('titan-cycle',id,{bodyId:'titan',comparisonId:id})} onOpenJournal={id=>openJournal(null,id,{bodyId:'titan',comparisonId:id})} journalOpen={journal||rulebookOpen} returnLabel={returnLabel} initialComparisonId={titanInitialComparison} resumeChannel={titanResumeChannel} onSave={saveTitanRain} onLink={linkTitanSource} onRetry={retryTitanRecord} records={records} reducedMotion={reduced} forceFallback={fallback}/>
    </Suspense>}
    {jupiterMagnetic&&!jupiterRecordsReady&&<div className="mars-sunset-loading" role="status"><p>목성 관측일지를 확인하고 있어요.</p><button onClick={()=>endJupiterMagnetic()}>{returnLabel}</button></div>}
    {jupiterMagnetic&&jupiterRecordsReady&&<Suspense fallback={<div className="mars-sunset-loading" role="status"><p>목성의 자력계와 북극 지도를 준비하고 있어요.</p><button onClick={()=>endJupiterMagnetic()}>{returnLabel}</button></div>}>
      <JupiterMagneticPanel onOpenJovian={trigger=>openJovian('winds',trigger)} onOpenRulebook={trigger=>void openGuide(trigger,'jupiter-lesson')} onExit={()=>endJupiterMagnetic()} onJournal={id=>openJournal('jupiter-io-footprint',id,{bodyId:'jupiter',comparisonId:id})} onOpenJournal={(id,phase,view)=>openJournal(null,id,{bodyId:'jupiter',comparisonId:id,phase,view})} journalOpen={journal||rulebookOpen||jovianOpen} returnLabel={returnLabel} resumePhase={jupiterResumePhase} onSave={saveJupiterMagnetic} onLink={linkJupiterSource} onRetry={retryJupiterRecord} records={records} reducedMotion={reduced} forceFallback={fallback} initialComparisonId={jupiterInitialComparison}/>
    </Suspense>}
    </div>
    {journal&&<JournalPanel records={records} onClose={closeJournal} onReload={reloadJournal} initialMission={journalMission} initialRecordId={journalRecord} onDeimosLighting={openLightingFromJournal} comparisonId={journalComparison??(settings.earthLesson?.experiment==='pressure'?settings.earthLesson.comparisonId:undefined)} onObserve={observeFromJournal}
      returnLabel={jupiterMagnetic?(journalActivity?.view==='connection'?'이오와 빛점의 연결로 돌아가기':journalActivity?.phase?'목성 북극 지도로 돌아가기':journalActivity?.view==='rotation'?'목성 자력계로 돌아가기':'목성 관측으로 돌아가기'):classroomOpen?body.name+' 관측으로 돌아가기':panel?'탐사 장비로 돌아가기':'탐사 비행으로 돌아가기'} onReturnToActivity={classroomOpen?closeJournal:undefined} activeActivity={journalActivity} onStartObservation={()=>{closeJournal();if(!classroomOpen&&!needsTargetChoice&&recommended)prepareActivity(recommended,{fromCard:true,comparisonId:incompleteJupiter});}}/>}
  </main>{surfaceEntry&&(SurfaceView?<SurfaceView world={surfaceEntry.world} settings={surfaceEntry.settings} onBegin={beginSurface} onBack={closeSurface} forceLightweight={fallback}/>:<section className="exploration-surface-loading" role="dialog" aria-modal="true" aria-label="화성 표면 주행"><h2>예제로 분화구</h2><p role="status">{surfaceError?'화성 표면 화면을 열지 못했어요.':'탐사 안내를 불러오는 중…'}</p>{surfaceError&&<button onClick={loadSurfaceView}>다시 시도</button>}<button ref={surfaceLoadingRef} onClick={closeSurface}>우주선으로 복귀</button></section>)}{kuiperOpen&&<KuiperScreen onFlightTarget={onKuiperFlightTarget} initialObserve={kuiperDirect} initialView={kuiperView} onBack={()=>{setKuiperOpen(false);controller.current?.setSuspended?.(false);void reloadJournal();requestAnimationFrame(()=>kuiperButton.current?.focus());}}/>}{beltOpen&&<BeltEntry initialView={beltView} onBack={closeBelt}/>}{jovianOpen&&<JupiterSystemEntry initialView={jovianView} onBack={closeJovian}/> }</>;
}
