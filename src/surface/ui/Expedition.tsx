import { useCallback, useEffect, useRef, useState } from 'react';
import { SOURCES } from '../../exploration/catalog';
import { getSurfaceCard, VEHICLE_LABELS, type SurfaceBodyCard, type SurfaceSite, type VehicleKind } from '../cards';
import { createTestTrack, loadTerrain, type TerrainSource } from '../core/terrain/source';
import { envFor } from '../core/environment';
import { createSimulation, TIME_SCALES, type Simulation, type SurfaceEvent } from '../core/vehicles/simulation';
import { createSurfaceStage, type SurfaceStage, type StageCamera } from '../stage/surface-stage';
import { createExpedition, loadExpedition, saveExpedition, type ExpeditionRun, type Sample } from './persistence';
import Comparison from './Comparison';
import { Pad, usePilot } from './controls/Pad';
import { StudyKit, toolCost, type Tool } from './tools/StudyKit';
import { Planet, duration, Sheet } from './Chrome';
import './expedition.css';
import { graphicsEnabled } from '../../graphics/config.js';
import { recordDescent } from '../../landing/landing-journal';

import { matchesGasHandoff, crossedPressure, descentComplete, PRESSURE_STAGES, PRESSURE_CUES, type GasLandingHandoff } from './probe-handoff';

type Props={landingSurface?:import('../../landing/remaster/contracts').SurfaceArrival; autoStart?:boolean; landingProbe?:GasLandingHandoff; returnLabel?:string; bodyId:string; onExit:()=>void; reduced:boolean; largeText:boolean; forceFallback:boolean; onVenus:()=>void;onLanding?:()=>void};
type Options={card:SurfaceBodyCard; site:SurfaceSite; terrain:TerrainSource; initial:ExpeditionRun};
type Panel='tools'|'settings'|'journal'|'conflict'|'goals'|'views'|'storage'|null;
const views = {chase:'뒤에서',side:'옆에서',sky:'하늘 보기',flat:'평면 보기'} as const;
const viewKeys = Object.keys(views) as StageCamera[];
const lab = new Set(['earth','moon','mars','titan','phobos']);
const labKinds:VehicleKind[]=['wheeled','hopper','rotor'];
const fmt = (n:number) => Number(n.toPrecision(3)).toLocaleString('ko-KR',{maximumFractionDigits:5});
const relativeHeight=(sim:Simulation)=>Math.max(0,sim.state.pose.y-sim.ctx.terrain.height(sim.state.pose.x,sim.state.pose.z));
const flightFacts=(sim:Simulation,big:boolean)=>{
  const rotor=sim.ctx.env.rotor(big);
  return rotor.reason??'필요한 힘 '+fmt(rotor.power)+'배 · 배터리 '+sim.state.battery.toFixed(1)+'% · 이동 '+fmt(sim.state.distance)+' m';
};

export default function Expedition(props:Props) {
  const card = getSurfaceCard(props.bodyId);
  const arrival=props.landingSurface;
  const site = card?.sites.find(s=>s.id===(arrival?.ground.siteId??(props.bodyId==='mars'?'jezero-real':card.sites[0].id)));
  const host = useRef<HTMLDialogElement>(null);
  const [ready,setReady]=useState<{terrain:TerrainSource;resume?:ExpeditionRun;prior?:TerrainSource}>();
  const [session,setSession]=useState<ExpeditionRun>();
  const [activeHandoff,setActiveHandoff]=useState<GasLandingHandoff>();
  const [handoffUsed,setHandoffUsed]=useState(false);
  const handoff=matchesGasHandoff(props.landingProbe,props.bodyId)&&!handoffUsed?props.landingProbe:undefined;
  const [failed,setFailed]=useState(false);
  const [attempt,retry]=useState(0);
  const [flat,setFlat]=useState(props.forceFallback);
  const [large,setLarge]=useState(props.largeText);
  const [free,setFree]=useState(false);
  useEffect(()=>{
    const dialog=host.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  useEffect(()=>{
    if(!card||!site)return;
    const abort = new AbortController();
    setReady(undefined);setFailed(false);
    const {signal}=abort;
    const restore=async (a?:typeof arrival)=>{
      if(a){
        const {recreate}=await import('../../landing/remaster/recreate');
        return recreate(card.bodyId,site.id,a,signal);
      }
      const value=await loadTerrain(card,site,signal);
      if(import.meta.env.VITE_LANDING_REMASTER==='1' && card.families[0]==='probe' && !props.forceFallback){
        const {equip}=await import('../../landing/remaster/recreate');
        return equip(card.bodyId,value,signal,'surface');
      }
      return value;
    };
    void Promise.all([restore(arrival),loadExpedition(card.bodyId,site.id)])
      .then(async ([terrain,resume])=>{
        if(signal.aborted)return;
        let prior=terrain;
        if(resume && arrival?.touchdownId!==resume.landingSurface?.touchdownId){
          try{prior=await restore(resume.landingSurface);}catch{resume=undefined;}
        }
        if(!signal.aborted)setReady({terrain,resume,prior});
      }).catch(()=>{if(!signal.aborted)setFailed(true);});
    return ()=>abort.abort();
  },[card,site,attempt,arrival,props.forceFallback]);
  const [priorMap,setPriorMap]=useState(false);
  function start(previous?:ExpeditionRun,forceFlat=props.forceFallback,linked?:GasLandingHandoff) {
    if(!ready||!card||!site)return;
    setFlat(forceFlat);
    // The prior saved run is never assigned the new capsule release.
    setActiveHandoff(!previous&&linked?linked:undefined);
    if (handoff) setHandoffUsed(true);
    setPriorMap(!!previous);
    if(previous){setSession(previous);return;}
    const run=createExpedition(card.bodyId,site.id,card.families[0]);
    run.mode=free?'free':'guided';
    if(arrival){
      const {x,z,headingRad}=arrival.exitPose;
      run.landingSurface=arrival;
      run.mapVersion=arrival.ground.mapVersion;
      run.poseM=[x,ready.terrain.height(x,z),z];
      run.headingDeg=headingRad*180/Math.PI;
    }
    setSession(run);
  }
  const autoStarted=useRef(false);
  useEffect(()=>{
    if(!ready||autoStarted.current)return;
    if(handoff){
      // No prior expedition: begin at the 1 bar reference, paused for the model notice.
      if(!ready.resume){autoStarted.current=true;start(undefined,props.forceFallback,handoff);}
    }else if(props.autoStart && !arrival){autoStarted.current=true;start(ready.resume);}
  },[props.autoStart,ready,handoff,arrival]);
  function reopen(){
    setSession(undefined);
    setActiveHandoff(undefined);
    setReady(undefined);
    retry(n=>n+1);
  }
  const mars=card?.bodyId==='mars';
  const env=card&&envFor(card);
  return <dialog ref={host} className={'sx-app sx-expedition'+(large?' sx-large':'')} aria-label={(card?.name??'')+' 표면 탐사'}
    onCancel={e=>{e.preventDefault();if(!session)props.onExit();}}
    onKeyDown={e=>e.stopPropagation()} onKeyUp={e=>e.stopPropagation()}>
    {!card||!site||!env ? <div className="sx-empty" role="alert">탐사할 곳을 찾을 수 없어요.<button onClick={props.onExit}>돌아가기</button></div> :
      !session||!ready ? <div className="sx-brief" data-testid="expedition" data-phase="brief" data-body={card.bodyId}>
        <div className="sx-card">
          <header className="sx-header"><strong className="sx-label">{card.name} / {site.name}</strong><button data-testid="surface-return" onClick={props.onExit}>‹ {props.returnLabel??'우주선으로 복귀'}</button></header>
          <div className="sx-hero">
            <div><h1>{mars?'예제로에서 중력을 시험해요':card.text.briefTitle}</h1>
              <p>{mars?'교실 탐사선의 부품을 바꿔 둔덕 넘기와 도약, 비행을 비교해 보세요.':card.text.description}</p>
              <small>{mars?'약 6~8분':card.text.duration} · {VEHICLE_LABELS[card.families[0]]}</small></div>
            <Planet card={card}/>
          </div>
          <div className="sx-facts">
            <div><small>중력 · 계산값</small><b>{fmt(env.g)} m/s²</b></div>
            <div><small>햇빛 · 지구 기준</small><b>{fmt(env.sunPct)}%</b></div>
            <div><small>탈출 속도 · 계산값</small><b>{env.vEsc>1000?fmt(env.vEsc/1000)+' km/s':fmt(env.vEsc)+' m/s'}</b></div>
          </div>
          <div className="sx-brief-body">
            <div><h2>현장 과제</h2><ol>{site.taskLabels.map((label,i)=><li key={i}>{label}</li>)}</ol></div>
            <div><h2>탐사 환경</h2>
              <p>{ready?.terrain.provenance.label??(failed?'지형을 불러오지 못했거나 착륙 당시의 지도와 달라요.':'탐사 환경을 불러오는 중…')}</p>
              {!site.visited&&<p className="sx-warn">{card.families[0]==='probe'?'고체 표면이 없어 대기 속을 탐사해요.':'아직 아무도 내려앉지 않은 곳'}</p>}
              <small>{site.assumed?'가정한 탐사지 · ':''}탐사선과 화면 밝기는 교육용 모형입니다.</small>
            </div>
          </div>
          {handoff&&<div className="sx-probe-brief" data-testid="gas-handoff-model">
            <div><b>1 bar 탐사정 인계</b><p>기압 측정 모형으로 전환합니다. 같은 고도에서 질량·저항 설정이 달라 속도가 바뀝니다. 최종 성공은 20 bar 자료 수신입니다.</p>
            {ready?.resume&&<small>이전 회차는 남겨 두고 이번 탐사정으로 별도 새 회차를 준비합니다. 기존 탐사를 이어도 이번 인계에는 연결되지 않습니다.</small>}</div>
          </div>}
          <div className="sx-row">
            <button aria-pressed={!free} onClick={()=>setFree(false)}>안내 수업</button>
            <button aria-pressed={free} onClick={()=>setFree(true)}>자유 탐사</button>
            {card.bodyId==='venus'&&<button onClick={props.onVenus}>샛별호로 구름부터 탐사</button>}
            {props.onLanding&&<button onClick={props.onLanding}>착륙 장면 보기</button>}
          </div>
          {ready?.resume&&<p className="sx-label">저장된 회차 · {ready.resume.mode==='guided'?'안내 수업':'자유 탐사'} · 과제 {ready.resume.completed.length}/3</p>}
          <footer className="sx-row">
            {failed?<button onClick={()=>retry(n=>n+1)}>다시 시도</button>:<>
              {ready?.resume&&<button data-testid="surface-resume" className={handoff?'':'sx-main'} onClick={()=>start(ready.resume)}>{handoff?'기존 탐사 이어서':'이어서 탐사'}</button>}
              <button data-testid="surface-start" className={ready?.resume&&!handoff&&!arrival?'':'sx-main'} disabled={!ready} onClick={()=>start(undefined,props.forceFallback,handoff)}>{arrival?'이번 착륙지에서 시작':handoff?'이번 탐사정으로 시작':ready?.resume?'새 회차 시작':mars?'화성 실험 시작':card.text.start}</button>
              {!props.forceFallback&&<button data-testid="surface-lightweight" disabled={!ready} onClick={()=>handoff||arrival?start(undefined,true,handoff):start(ready?.resume,true)}>경량 보기</button>}
            </>}
          </footer>
        </div>
      </div>:<Field key={session.id} {...props} landingProbe={activeHandoff} forceFallback={flat} largeText={large} setLarge={setLarge}
        card={card} site={site} terrain={priorMap&&ready.prior?ready.prior:ready.terrain} initial={session} reopen={reopen}/>}
  </dialog>;
}

function Field({card,site,terrain,initial,reduced,forceFallback,onExit,returnLabel,reopen,largeText,setLarge,landingProbe}:Props & Options & {
  reopen:()=>void; setLarge:(v:boolean)=>void;
}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const root=useRef<HTMLDivElement>(null);
  const stage=useRef<SurfaceStage|null>(null);
  const [run,updateRun]=useState(initial);
  const runRef=useRef(initial);
  const queue=useRef(Promise.resolve());
  const [storage,setStorage]=useState('');
  const conflict=useRef(false);
  const [leaving,setLeaving]=useState(false);
  const vehicles=initial.landingSurface?card.families:lab.has(card.bodyId)?labKinds:card.families;
  const [vehicle,changeVehicle]=useState(vehicles.includes(initial.vehicle)?initial.vehicle:vehicles[0]);
  const [view,chooseView]=useState<StageCamera>(forceFallback?'flat':viewKeys.find(id=>id===initial.camera)??'chase');
  const [panel,show]=useState<Panel>(null);
  const [tool,setTool]=useState<Tool>();
  const [notice,notify]=useState('');
  const [flat,setFlat]=useState(forceFallback);
  const [paused,pause]=useState(Boolean(landingProbe));
  const [hasStarted,setHasStarted]=useState(!landingProbe);
  const [pressureStages,setPressureStages]=useState<number[]>([1]);
  const [descentRecord,setDescentRecord]=useState<'saving'|'saved'|'unsaved'|null>(null);
  const [scale,setScale]=useState<number>(1);
  const [slow,setSlow]=useState(false);
  const [oneHand,setOneHand]=useState(false);
  const [swap,setSwap]=useState(false);
  const [velocity,setVelocity]=useState(.5);
  const [big,setBig]=useState(false);
  const [legacy,setLegacy]=useState(false);
  const [limit,setLimit]=useState(true);
  const [testSpeed,setTestSpeed]=useState(1.2);
  const [track,setTrack]=useState(false);
  const [generation,rebuild]=useState(0);
  const [error,setError]=useState('');
  const [status,refresh]=useState(0);
  const descentSaved=useRef(false);
  const descentPending=useRef<Promise<void>|null>(null);
  const flight=useRef({at:0,distance:0,maxHeight:0});
  const hop=useRef({angle:90,velocity:.5});
  const trackResult=useRef({auto:false,lifted:false,legacy:false,speed:1.2});
  const [sim,setSim]=useState<Simulation|null>(null);
  const live=useRef<Simulation|null>(null);
  const mount=useRef(true);
  const actual=useRef({vehicle,view,scale,big,panel,paused,legacy,limit,leaving});
  actual.current={vehicle,view,scale,big,panel,paused,legacy,limit,leaving};
  const env=sim?.ctx.env??envFor(card);
  const task=site.tasks.find(id=>!run.completed.includes(id));
  const isLander=vehicle==='lander', isProbe=vehicle==='probe';
  const close=()=>{show(null);setTool(undefined);};
  function tools(id?:Tool){setTool(id);show('tools');}

  // Snapshot the pose now. Resolve revisions inside the queue, even for back-to-back captures.
  const persist=useCallback((sample?:Sample)=>{
    const engine=live.current;
    if(!engine||conflict.current)return Promise.resolve(false);
    const {state,ctx}=engine;
    const p=ctx.testTrack?site.spawn:state.air||state.flying?state.safePose:state.pose;
    const fields={
      vehicle:actual.current.vehicle,camera:actual.current.view,elapsed:engine.time,headingDeg:p.headingDeg,
      poseM:[p.x,terrain.height(p.x,p.z),p.z] as [number,number,number],
      state:{remainingMin:state.remainingMin,battery:state.battery,distance:ctx.testTrack?0:state.distance},
    };
    let ok=false;
    const pending=queue.current.then(async()=>{
      if(conflict.current)return;
      const result=await saveExpedition({...runRef.current,...fields},
        sample ? {...sample,terrain:ctx.terrain.provenance} : undefined);
      if(result.conflict){conflict.current=true;show('conflict');return;}
      runRef.current=result.run;
      ok=result.persistent;
      updateRun(result.run);
      setStorage(ok?'':result.reason??'기록을 저장하지 못했어요.');
      if(sample)notify((ok?'기록 완료 · ':'임시 보관 · ')+sample.summary);
    }).catch(()=>setStorage('저장 공간을 확인하고 다시 시도해 주세요.'));
    queue.current=pending;
    return pending.then(()=>ok);
  },[site,terrain]);

  async function leave() {
    if(leaving||descentPending.current)return;
    setLeaving(true);
    if(await persist()||!live.current)onExit();
    else {setLeaving(false);if(!conflict.current)show('storage');}
  }
  const leaveRef=useRef(leave);
  leaveRef.current=leave;

  function jump(angle:number) {
    const engine=live.current;
    if(!engine||engine.state.air)return;
    const event=engine.hop(velocity,angle);
    if(event?.type==='blocked'){notify(event.text);return;}
    hop.current={angle,velocity};
    notify('도약 중 · '+fmt(velocity)+' m/s');
  }
  const pilot=usePilot(!panel&&!paused&&!leaving&&!!sim,vehicle,()=>jump(90));
  const events=useRef<(e:SurfaceEvent,engine:Simulation)=>void>(()=>{});
  events.current=(event,engine)=>{
    const {state,ctx}=engine;
    switch(event.type){
      case 'liftoff':trackResult.current.lifted=true;notify('바퀴가 땅에서 떴어요.');break;
      case 'wouldLift':trackResult.current.legacy=true;notify('중력이 적용됐다면 이곳에서 떠올랐을 거예요.');break;
      case 'blocked':notify(event.text);break;
      case 'battery':notify('배터리가 다 닳아 내려가요.');break;
      case 'finished':
        notify('마지막 신호를 받았어요.');
        if (landingProbe && descentComplete(landingProbe,card.bodyId,state.pressureBar,engine.finished,descentSaved.current)) {
          descentSaved.current=true;
          setDescentRecord('saving');
          descentPending.current=recordDescent(landingProbe.card,{pressureBar:state.pressureBar,elapsed:engine.time,release:landingProbe.state,
            sessionId:landingProbe.sessionId??initial.id,attempt:landingProbe.attempt??1}).then(result=>{
              setDescentRecord(result.saved?'saved':'unsaved');
            }).catch(()=>setDescentRecord('unsaved')).finally(()=>{descentPending.current=null;});
        }
        void persist();break;
      case 'escaped':notify('탈출 속도 '+fmt(event.vEsc)+' m/s를 넘어섰어요.');break;
      case 'landed':
        if(event.kind==='hop'){
          const straight=hop.current.angle===90;
          void persist({kind:straight?'hop':'hop-forward',taskId:straight?'hop':undefined,title:straight?'제자리 도약':'앞으로 도약',
            value:event.time,condition:hop.current.velocity,unit:'s',summary:'체공 '+duration(event.time)+' · 최고 높이 '+fmt(event.peak)+' m · 거리 '+fmt(event.dist)+' m'
              +(straight&&event.time>0?' · 추정 중력 '+fmt(2*hop.current.velocity/event.time)+' m/s²':'')});
        } else notify('착지 · 체공 '+duration(event.time));
        break;
      case 'takeoff':flight.current={at:engine.time,distance:state.distance,maxHeight:0}; notify('이륙 · 앞으로 이동한 뒤 내려앉아 비행을 기록하세요.');break;
      case 'touchdown':{
        const span=state.distance-flight.current.distance;
        const seconds=engine.time-flight.current.at;
        if(span<1){notify('두 지점을 비교하려면 1 m 이상 날아가서 내려앉으세요.');break;}
        void persist({kind:'flight',taskId:'flight',title:'회전익 비행',value:ctx.env.rotor(big).power,condition:big?4:1,unit:'배',
          summary:'비행 '+duration(seconds)+' · 이동 '+fmt(span)+' m · 최고 고도 '+fmt(flight.current.maxHeight)+' m · 필요한 힘 '+fmt(ctx.env.rotor(big).power)+'배'});
        break;
      }
      case 'burst':
        void persist({kind:'dust',taskId:'dust',title:'흙 던지기',value:event.landed?event.mean:undefined,condition:2,unit:'m',
          summary:event.landed?'평균 '+fmt(event.mean)+' m · 가장 멀리 '+fmt(event.max)+' m · 진공 예상 '+fmt(event.predicted)+' m':'모든 알갱이가 시험장 밖으로 나갔어요.'});
        break;
    }
  };

  useEffect(()=>{
    const el=root.current!;
    const dialog=el.closest('dialog')!;
    const cancel=(e:Event)=>{e.preventDefault();if(!actual.current.panel)void leaveRef.current();};
    dialog.addEventListener('cancel',cancel);
    el.focus({preventScroll:true});
    const hide=()=>{if(document.hidden)void persist();};
    document.addEventListener('visibilitychange',hide);
    const timer=window.setInterval(()=>{if(!document.hidden&&!actual.current.panel&&!actual.current.paused)void persist();},20000);
    return ()=>{window.clearInterval(timer);dialog.removeEventListener('cancel',cancel);document.removeEventListener('visibilitychange',hide);};
  },[persist]);

  useEffect(()=>{
    let screen:SurfaceStage;
    const test=trackResult.current;
    const map=track?createTestTrack(card):terrain;
    const prior=live.current;
    const saved=initial.state as {remainingMin?:number;battery?:number;distance?:number}|undefined;
    const pose=track?{x:0,y:map.height(0,7),z:7,headingDeg:0}:mount.current?
      {x:initial.poseM[0],y:initial.poseM[1],z:initial.poseM[2],headingDeg:initial.headingDeg}:undefined;
    try {
      screen=createSurfaceStage(canvas.current!,{reducedMotion:reduced,forceFlat:flat,cloudHandoff:landingProbe?.cloudHandoff,onFallback:reason=>{notify(reason);chooseView('flat');}});
      stage.current=screen;
      screen.mount(card,site,map,vehicle);
    } catch {
      stage.current?.dispose();stage.current=null;
      if(flat)setError('탐사 장면을 시작하지 못했어요.');
      else {setFlat(true);chooseView('flat');}
      return;
    }
    const engine=createSimulation(card,site,map,vehicle,{pose,reduced,lightweight:screen.quality!=='standard',testTrack:track});
    engine.time=prior?.time??initial.elapsed;
    if(mount.current){
      if(Number.isFinite(saved?.remainingMin))engine.state.remainingMin=saved!.remainingMin!;
      if(Number.isFinite(saved?.battery))engine.state.battery=saved!.battery!;
      if(Number.isFinite(saved?.distance))engine.state.distance=saved!.distance!;
    }
    if(track&&test.auto){
      engine.state.speed=test.speed;
      engine.ctx.target=test.speed;
    }
    mount.current=false;
    live.current=engine;
    setSim(engine);setError('');
    let frame=0,last=performance.now(),lastHud=0,slowUntil=0;
    function animate(now:number) {
      const dt=Math.max(0,(now-last)/1000);last=now;
      const flags=actual.current, s=engine.state;
      if(!document.hidden&&!flags.panel&&!flags.paused&&!flags.leaving){
        engine.ctx.physics=flags.legacy?'legacy':'gravity';
        engine.ctx.governor=!track&&flags.limit;
        engine.setBigWing(flags.big);
        const previousPressure=s.pressureBar;
        const result=engine.advance(dt,flags.scale,test.auto?{throttle:1}:pilot.input.current);
        if(result.slow)slowUntil=now+2000;
        if(vehicle==='probe'&&!engine.ctx.testTrack){
          const crossed=crossedPressure(previousPressure,s.pressureBar);
          if(crossed.length){
            setPressureStages(previous=>Array.from(new Set([...previous,...crossed])));
            notify(PRESSURE_CUES[crossed[crossed.length-1]]);
          }
        }
        for(const e of result.events)events.current(e,engine);
        if(s.flying)flight.current.maxHeight=Math.max(flight.current.maxHeight,relativeHeight(engine));
        if(track&&test.auto&&(s.pose.z<=-5||s.warning)){
          test.auto=false;engine.stop();
          void persist({kind:flags.legacy?'legacy-bump':'bump',taskId:flags.legacy?undefined:'bump',title:'둔덕 통과 시험',
            condition:test.speed,value:Number(test.lifted),unit:'',summary:fmt(test.speed)+' m/s · '+(test.legacy?'중력 끄기 · 실제라면 뜰 자리':test.lifted?'바퀴가 떴어요.':'바퀴가 땅을 따라갔어요.')});
        }
      }
      if(!document.hidden&&!flags.panel)screen.frame(flags.paused?0:dt,{state:s,view:flags.view,dust:engine.dust.particles,big:flags.big,testTrack:track,depthM:s.depthM});
      if(now-lastHud>115&&!flags.panel){refresh(n=>n+1);setSlow(now<slowUntil);lastHud=now;}
      frame=requestAnimationFrame(animate);
    }
    const resetTime=()=>{last=performance.now();};
    document.addEventListener('visibilitychange',resetTime);
    frame=requestAnimationFrame(animate);
    return ()=>{document.removeEventListener('visibilitychange',resetTime);cancelAnimationFrame(frame);screen.dispose();stage.current=null;};
  },[card,site,terrain,vehicle,reduced,flat,initial,generation,track,persist,pilot.input]);

  function configure(kind:VehicleKind,trackMode=false) {
    trackResult.current={auto:trackMode,lifted:false,legacy:false,speed:testSpeed};
    if(kind!=='wheeled')setLegacy(false);
    changeVehicle(kind);setTrack(trackMode);setBig(false);
    if(trackMode){chooseView('side');setScale(testSpeed<.5?20:1);}
    else setScale(1);
    pause(false);close();notify('');setSim(null);rebuild(n=>n+1);
  }
  function doTask(index:number) {
    const next=site.tasks[index];
    switch(next){
      case 'dust':if(vehicle!=='wheeled')configure('wheeled');else{close();dust();}break;
      case 'hop':if(vehicle!=='hopper')configure('hopper');else{close();jump(90);}break;
      case 'flight':if(vehicle!=='rotor')configure('rotor');else{close();notify('오르기 → 1 m 이상 전진 → 내리기로 비행을 기록해요.');}break;
      case 'bump':show('settings');break;
      case 'radar':break; // Perseverance's dedicated measurement screen handles radar.
      default:tools(next);
    }
  }
  function dust(){
    const event=live.current?.burst();
    notify(event?.type==='blocked'?event.text:'흙 던지기 · 초속 2 m, 각도 45°');
  }
  const state=sim?.state;
  const pose=state?.pose;
  const speed=Math.hypot(state?.speed??0,state?.air||state?.flying?state.vy:0);
  const jumpEstimate=env.hop(velocity);
  const facts=state?.air&&sim?
    '체공 '+duration(state.air.time)+' · 높이 '+fmt(relativeHeight(sim))+' m · 거리 '+fmt(state.air.dist)+' m':
    vehicle==='rotor'&&sim?flightFacts(sim,big):vehicle==='hopper'?
    velocity>env.vEsc?'탈출 속도 '+fmt(env.vEsc)+' m/s':'제자리 예상 '+duration(jumpEstimate.time)+' · 높이 '+fmt(jumpEstimate.peak)+' m · 45° 거리 '+fmt(env.hop(velocity,45).range)+' m':
    isLander?'교육용 시계 · 남은 시간 '+(state?.remainingMin??0).toFixed(1)+'분 · 중력 '+fmt(env.g)+' m/s²':
    isProbe?'강하 '+((state?.depthM??0)/1000).toFixed(2)+' km · '+fmt(state?.pressureBar??0)+' bar · 경과 '+duration(sim?.time??0):
    '주행 '+fmt(state?.distance??0)+' m · 안전 속도 '+fmt(env.safeSpeed)+' m/s · 중력 '+fmt(env.g)+' m/s²';
  const motion=state?.air?'공중':state?.flying?'비행 중':isProbe?'강하 중':state?.moving?'이동 중':'정지';
  return <div className={'sx-cockpit'+(swap?' sx-swap':'')} ref={root} tabIndex={-1} data-testid="expedition" data-site={site.id} data-terrain-version={terrain.remasterSnapshot?.terrainVersion} data-touchdown-id={initial.landingSurface?.touchdownId} data-phase={sim?'active':'loading'}
    data-body={card.bodyId} data-vehicle={vehicle} data-speed={speed.toFixed(4)} data-view={view} data-x={pose?.x} data-z={pose?.z} data-tick={status} data-pressure={isProbe?state?.pressureBar:undefined} data-landing-handoff={landingProbe?'gas-probe':undefined}>
    <canvas key={generation+'-'+flat} ref={canvas} className="sx-canvas" data-testid="surface-canvas" aria-label={card.name+' '+VEHICLE_LABELS[vehicle]+' 탐사 장면'}/>
    <div className="sx-top">
      <header className="sx-header">
        <button data-testid="surface-return" disabled={leaving||descentRecord==='saving'} onClick={()=>void leave()}>‹ {returnLabel??'우주선으로 복귀'}</button>
        <div className="sx-title"><b>{card.name}<span> · {VEHICLE_LABELS[vehicle]}</span></b><small>{track?'교실 시험로':site.name}</small></div>
        <button data-testid="surface-time" onClick={()=>setScale(TIME_SCALES[(TIME_SCALES.indexOf(scale as typeof TIME_SCALES[number])+1)%TIME_SCALES.length])}>시간 ×{scale}</button>
        <button data-testid="surface-settings" onClick={()=>show('settings')}>설정<span> · 실험</span></button>
      </header>
      <div className="sx-hud">
        <div className={'sx-meter'+(state?.air?' sx-lofted':'')}>
          <div>{!isLander&&<><b>{speed.toFixed(2)}</b> m/s · </>}{paused?'일시정지':sim?.finished?'종료':motion} {state?.flying&&sim&&'· '+relativeHeight(sim).toFixed(1)+' m'}</div>
          <small>{facts}</small>
          {run.mode==='guided'&&task&&<small className="sx-guide">다음 과제 · {site.taskLabels[site.tasks.indexOf(task)]}</small>}
          {legacy&&<strong className="sx-warn">중력을 모르는 탐사선</strong>}
          {slow&&<small className="sx-warn">계산이 느려요. 시간 배율을 줄여 보세요.</small>}
        </div>
        <div className="sx-top-actions">
          <button onClick={()=>show('goals')}>{run.mode==='guided'&&task&&<span>{site.taskLabels[site.tasks.indexOf(task)]} · </span>}과제 {run.completed.length}/3</button>
          <button disabled={!!sim?.finished} onClick={()=>{if(!hasStarted)setHasStarted(true);pause(v=>!v);}} aria-pressed={paused}>{!hasStarted?'대기 측정 시작':paused?'계속':'멈춤'}</button>
        </div>
      </div>
    </div>
    {isProbe&&landingProbe&&<aside className="sx-probe-model" data-testid="gas-pressure-progress" aria-label="대기 강하 진행">
      {!hasStarted?<div data-testid="gas-handoff-model"><strong>1 bar에 도착했어요 · 기압 측정 모형으로 전환</strong><small>
        인계 직전 {landingProbe.state?fmt(landingProbe.state.speed)+' m/s':'속도 자료 없음'} → 측정 시작 {state?fmt(state.speed):'—'} m/s. 측정 구간은 질량 300 kg · 유효 저항 면적 34 m²의 교육용 모형입니다. 20 bar에서 마지막 신호를 받습니다.
      </small></div>:<div><strong>{sim?.finished?'20 bar에서 마지막 자료를 받았어요':'기압 측정 · 고체 지표 없음'}</strong>
        <small>{sim?.finished?'탐사정은 상승하지 않아요. 복귀하면 모선의 자료 수신 시점에서 원래 화면으로 전환해요.':PRESSURE_CUES[pressureStages.at(-1)??1]}</small></div>}
      {card.bodyId==='jupiter'&&graphicsEnabled('cloudFlow',card.bodyId)&&<small>대적점 흐름 모형 · 실제 풍속이나 통과 경로를 뜻하지 않아요.</small>}
      <div className="sx-pressure-steps">{PRESSURE_STAGES.map(bar=><span key={bar} data-reached={pressureStages.includes(bar)}>{bar} bar</span>)}</div>
      {sim?.finished&&<small role="status">{descentRecord==='saving'?'자료 기록 중…':descentRecord==='saved'?'강하 기록 저장 완료':descentRecord==='unsaved'?'자료 수신 완료 · 기록은 이번 접속에서만 확인할 수 있어요.':'자료 요약'} · {fmt((state?.depthM??0)/1000)} km · {duration(sim.time)}</small>}
    </aside>}
    {error&&<div className="sx-error" role="alert">{error}<button onClick={()=>rebuild(n=>n+1)}>다시 시도</button></div>}
    {sim&&<>
      <div className="sx-foot">
        <div className="sx-updates" role="status" aria-live="polite">
          {storage&&<button className="sx-warn" onClick={()=>void persist()}>{storage} · 재시도</button>}
          {(state?.warning||notice)&&<span>{state?.warning||notice}</span>}
          {track&&<button onClick={()=>configure('wheeled')}>탐사지로 돌아가기</button>}
        </div>
        <div className="sx-dock">
          <fieldset disabled={paused||!!panel||trackResult.current.auto||!!state?.air} className="sx-pad-wrap">
            <Pad pilot={pilot} vehicle={vehicle} oneHand={oneHand} env={env} velocity={velocity} onVelocity={setVelocity}
              onJump={jump} onDust={dust} big={big} toggleWing={()=>setBig(v=>!v)} wingLocked={!card.atmosphere||!!state?.flying}
              onTool={()=>tools(isLander?'sample':'descent')}/>
          </fieldset>
          <nav className="sx-command" aria-label="탐사 기능">
            <button data-testid="surface-views" onClick={()=>show('views')}>시점 · {views[view]}</button>
            <button data-testid="surface-tools" onClick={()=>tools()}>탐사 도구</button>
            <button data-testid="surface-journal" onClick={()=>show('journal')}>일지<span> · 견주기</span></button>
          </nav>
        </div>
      </div>
      {panel==='views'&&<Sheet title="카메라 시점" onClose={close}>
        <div className="sx-tool-grid">{viewKeys.filter(key=>!landingProbe||key!=='sky').map(key=><button key={key} data-testid={'surface-view-'+key} aria-pressed={view===key}
          onClick={()=>{chooseView(key);close();}}>{views[key]}</button>)}</div>
        <p>{flat?'경량 평면 무대에서 관측합니다.':'장면을 좌우로 끌어 둘러보고 두 번 눌러 원래 방향으로 돌아가세요.'}</p>
        {site.skyFeature&&<small>{site.assumed?'가정한 하늘 위치':'계산한 하늘 위치'} · {site.skyFeature.name} 고도 {fmt(site.skyFeature.altitudeDeg)}° · 지름 {fmt(site.skyFeature.diameterDeg)}°</small>}
      </Sheet>}
      {panel==='goals'&&<Sheet title="현장 과제" onClose={close}>
        <p>{site.name} · {sim.ctx.terrain.provenance.label}</p>
        {site.tasks.map((id,i)=><button key={id} onClick={()=>doTask(i)}>{run.completed.includes(id)?'✓ 완료':(i+1)+'번'} · {site.taskLabels[i]}</button>)}
        <p>과제를 누르면 해당 도구나 탐사선을 사용할 수 있어요. 세 가지 관측을 마치면 일지에 해석을 적어 보세요.</p>
        <button onClick={()=>show('journal')}>탐사 일지 열기</button>
      </Sheet>}
      {panel==='tools'&&stage.current&&<StudyKit vehicle={vehicle} stage={stage.current} sim={sim} big={big} initial={tool} onClose={close}
        onSave={async sample=>{
          if(isLander&&sim.task(toolCost[sample.kind as Tool]??0)?.type==='blocked'){notify('마지막 신호를 받았어요.');return;}
          await persist(sample.kind==='flight'?{...sample,taskId:undefined}:sample);
          if(!conflict.current)close();
        }}/>}
      {panel==='journal'&&<Comparison bodyId={card.bodyId} onClose={close}/>}
      {panel==='settings'&&<Sheet title="탐사 설정과 실험" onClose={close}>
        <h3>탐사선 부품</h3>
        <div className="sx-row">{vehicles.map(kind=><button key={kind} data-testid={'surface-vehicle-'+kind} disabled={vehicle===kind&&!track} aria-pressed={vehicle===kind&&!track}
          onClick={()=>configure(kind)}>{VEHICLE_LABELS[kind]}</button>)}</div>
        <small>부품을 바꾸면 출발 위치에서 다시 시작해요. 관측 기록은 유지됩니다.</small>
        {vehicles.includes('wheeled')&&<>
          <h3>교사용 실험 · 같은 둔덕 넘기</h3>
          <p>반지름 3 m인 둔덕에서 {fmt(env.liftSpeed())} m/s를 넘으면 바퀴가 떠요. 시험로에서 선택한 속도로 출발합니다.</p>
          <div className="sx-row"><select aria-label="둔덕 시험 속도" value={testSpeed} onChange={e=>setTestSpeed(Number(e.target.value))}>
            {[.1,.3,1.2,2.5,4,6].map(v=><option key={v} value={v}>{v} m/s</option>)}
          </select><button className="sx-main" data-testid="surface-bump" onClick={()=>configure('wheeled',true)}>둔덕 시험 시작</button></div>
          <div className="sx-row"><button aria-pressed={legacy} onClick={()=>setLegacy(v=>!v)}>중력 끄기 {legacy?'켜짐':'꺼짐'}</button>
            <button aria-pressed={limit} onClick={()=>setLimit(v=>!v)}>일반 주행 안전 속도 {limit?'켜짐':'꺼짐'}</button></div>
          <small>중력을 끄면 바퀴가 땅에 붙어 있는 옛 주행 규칙을 재현해요. 둔덕 시험에서는 안전 속도 제한을 풀어요.</small>
        </>}
        <h3>조작과 화면</h3>
        <div className="sx-row">
          <button aria-pressed={oneHand} onClick={()=>setOneHand(v=>!v)}>한 손 조작</button>
          <button aria-pressed={swap} onClick={()=>setSwap(v=>!v)}>좌우 바꾸기</button>
          <button aria-pressed={largeText} onClick={()=>setLarge(!largeText)}>큰글자</button>
          {!isLander&&!isProbe&&<button onClick={()=>{sim.recover();trackResult.current.auto=false;notify('안전한 위치로 복구했어요.');close();}}>안전 위치 복구</button>}
        </div>
        <small>방향키 또는 WASD로 이동 · R 상승 · F 하강 · Space 도약 또는 제동 · Esc 복귀</small>
        <h3>{card.name} 탐사 자료</h3>
        <p>{sim.ctx.terrain.provenance.label} · 교육용 모형</p>
        {sim.ctx.terrain.provenance.kind!=='education_model'&&sim.ctx.terrain.provenance.sourceIds.map(id=>{
          const source=SOURCES[id];
          return source&&<p key={id}><a href={source.url} target="_blank" rel="noreferrer">{source.title} ↗</a> · {source.provider}</p>;
        })}
        <small>화면 밝기는 관찰하기 좋게 조절했어요. 태양에서 오는 빛의 세기는 지구의 {fmt(env.sunPct)}%예요.</small>
        {card.notes.map(text=><p key={text}>{text}</p>)}
        {card.realMissions.map(m=><small key={m.text}>{m.year&&m.year+'년 · '}{m.text}</small>)}
        <button onClick={()=>{void persist().then(ok=>{if(ok)reopen();});}}>기록하고 시작 화면으로</button>
      </Sheet>}
      {panel==='storage'&&<Sheet title="탐사 기록 임시 보관" onClose={close}>
        <p>{storage}</p><button onClick={()=>void leave()}>저장 다시 시도</button><button onClick={onExit}>임시 보관하고 복귀</button>
      </Sheet>}
      {panel==='conflict'&&<Sheet title="다른 탭에서 기록을 변경했어요" onClose={reopen}>
        <button onClick={reopen}>최신 회차 다시 열기</button>
        <button onClick={()=>{runRef.current={...runRef.current,id:createExpedition(card.bodyId,site.id,vehicle).id,revision:0};conflict.current=false;close();void persist();}}>새 회차에서 계속</button>
      </Sheet>}
    </>}
  </div>;
}
