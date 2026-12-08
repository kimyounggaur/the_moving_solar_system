import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import type {Observation} from './types';
import { isSessionObservation } from './journal';
import { phobosPhotoOf } from './phobos-native-capture';
import {
  MARS_MOONS, MARS_SPIN_HOURS, MARS_MOONS_VERSION,
  MARS_SKY_MAX_HOURS, MOON_DIRECTION, marsMoonSample, moonEventTime,
  riseDirection, visibilityHours, type MarsMoon, type SkyDirection,
  MARS_SOL_HOURS, MARS_SOL_MAX_INDEX, sameSolHours, sameSolSample, marsLocalSolarTime, sameSolComparisonRecord,
  type SolVisibilityPrediction, type MarsMoonsMeasurement, type MoonRiseObservation,
} from './marsMoons';
import { buildTransitShape, transitEvents, phobosTransitOffset, coveredFraction, SUN_RADIUS_ARCMIN } from './phobosTransit';
import { OrbitDiagram, SkyDiagram } from './MarsMoonDiagrams';
import './marsMoons.css';

export type MarsMoonsPanelProps={
  lesson:'marsMoons'|'phobosTransit'|'deimosSameSol';
  onExit:()=>void;
  returnLabel:string;
  onOpenRulebook:(trigger:HTMLButtonElement,context?:'mars-moons'|'deimos-sol'|'phobos-transit')=>void;
  onOpenJournal:()=>void;
  onSave:(data:MarsMoonsMeasurement,id:string)=>Promise<{persistent:boolean}>;
  onFlight?:()=>void;
  records:readonly Observation[];
  journalOpen:boolean;
  reducedMotion:boolean;
};

const MOONS=['phobos','deimos'] as const;
const SOURCES=[
  ['화성의 위성 물리량 · NASA','https://nssdc.gsfc.nasa.gov/planetary/factsheet/marsfact.html'],
  ['스피릿 로버가 본 두 위성 · NASA','https://science.nasa.gov/photojournal/two-moons-and-the-pleiades-from-mars-2/'],
] as const;
const TRANSIT_SOURCE='https://www.nasa.gov/missions/mars-2020-perseverance/perseverance-rover/nasas-perseverance-captures-googly-eye-during-solar-eclipse/';
function recordId(){
  return globalThis.crypto?.randomUUID?.()??'mars-moons-'+Date.now()+'-'+Math.random().toString(36).slice(2);
}

function usePlayback(pos:number,setPos:(value:number)=>void,rate:number,playing:boolean,stop:number,onStop:()=>void,blocked:boolean){
  const ref=useRef(pos);
  ref.current=pos;
  const stopRef=useRef(onStop);
  stopRef.current=onStop;
  useEffect(()=>{
    if(!playing||blocked)return;
    let last:number|undefined,frame=0;
    let current=ref.current;
    const tick=(now:number)=>{
      if(last!==undefined){
        current=Math.min(stop,current+Math.min((now-last)/1000,.1)*rate);
        setPos(current);
        if(current===stop){stopRef.current();return;}
      }
      last=now;frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(frame);
  },[playing,blocked,rate,stop,setPos]);
}
function useSave(onSave:MarsMoonsPanelProps['onSave']){
  const [status,setStatus]=useState<'ready'|'saving'|'saved'|'session'|'failed'>('ready');
  const [notice,setNotice]=useState('');
  const pending=useRef<{data:MarsMoonsMeasurement;id:string}|null>(null);
  const busy=useRef(false);
  const save=async(data:MarsMoonsMeasurement)=>{
    if(busy.current)return;
    busy.current=true;setStatus('saving');setNotice('');
    if(!pending.current)pending.current={data,id:recordId()};
    try{
      const reply=await onSave(pending.current.data,pending.current.id);
      setStatus(reply.persistent?'saved':'session');
      setNotice(reply.persistent?'관측일지에 저장했어요.':'이 탭에만 임시 보관했어요. 다시 저장하세요.');
    }catch{
      setStatus('failed');setNotice('관측 저장에 실패했어요. 다시 눌러 주세요.');
    }finally{busy.current=false;}
  };
  return {status,notice,save,busy:busy.current};
}

function SourceLinks({transit=false}:{transit?:boolean}){
  return <details className="mars-moons-sources"><summary>관측 자료와 모형의 출처</summary>
    <ul>{SOURCES.map(([label,url])=><li key={url}><a href={url} target="_blank" rel="noreferrer">{label}</a></li>)}
    {transit&&<>
      <li><a href={TRANSIT_SOURCE} target="_blank" rel="noreferrer">2024년 9월 30일 실제 관측 영상 · NASA/JPL</a></li>
      <li><a href="https://pds.nasa.gov/ds-view/pds/viewProfile.jsp?dsid=EAR-A-5-DDR-SHAPE-MODELS-V2.1" target="_blank" rel="noreferrer">위성의 실제 형상 자료 · NASA PDS</a></li>
    </>}</ul>
    <p>적도 원궤도와 예시 시각을 사용한 교육용 모형입니다. 실제 관측 날짜·지점의 천체력을 의미하지 않습니다.</p>
  </details>;
}

type SkyMode='continuous'|'sol';
function SkyLesson({journalOpen,reducedMotion,onSave,lesson,mode,setMode}:Pick<MarsMoonsPanelProps,'journalOpen'|'reducedMotion'|'onSave'|'lesson'>&{mode:SkyMode;setMode:(mode:SkyMode)=>void}){
  const [selected,setSelected]=useState<MarsMoon>(lesson==='deimosSameSol'?'deimos':'phobos');
  const [time,setTime]=useState(()=>moonEventTime('phobos',0,'rise'));
  const [playing,setPlaying]=useState(false);
  const [enlarge,setEnlarge]=useState(true);
  const [focusView,setFocusView]=useState<'both'|'orbit'|'sky'>('both');
  const [bounds,setBounds]=useState({min:-36,max:MARS_SKY_MAX_HOURS});
  const [predictions,setPredictions]=useState<Partial<Record<MarsMoon,SkyDirection>>>({});
  const [observations,setObservations]=useState<Partial<Record<MarsMoon,MoonRiseObservation>>>({});
  const [reason,setReason]=useState('');
  const [feedback,setFeedback]=useState('먼저 위성이 어느 쪽에서 뜨는지 예측하세요.');
  const [sol,setSol]=useState(0);
  const [solVisited,setSolVisited]=useState<Set<number>>(()=>new Set());
  const [solPrediction,setSolPrediction]=useState<SolVisibilityPrediction|null>(null);
  const [solRevealed,setSolRevealed]=useState(false);
  const [solReason,setSolReason]=useState('');
  const [solFeedback,setSolFeedback]=useState('0솔과 1솔에서 데이모스를 관측하세요.');
  const hasOpenedSol=useRef(lesson==='deimosSameSol');
  const state=useSave(onSave);
  const solState=useSave(onSave);
  const blocked=journalOpen||state.busy||solState.busy;
  const displayedTime=mode==='sol'?sameSolHours(sol):time;
  const sample=marsMoonSample(selected,displayedTime);
  const {min,max}=bounds;
  const complete=Boolean(observations.phobos&&observations.deimos&&reason==='relative-speed');
  usePlayback(time,setTime,selected==='phobos'?600/3600:7200/3600,playing&&mode==='continuous',max,()=>setPlaying(false),blocked);
  useEffect(()=>{if(blocked||document.hidden)setPlaying(false);},[blocked]);
  useEffect(()=>{const change=()=>{if(document.hidden)setPlaying(false);};document.addEventListener('visibilitychange',change);return()=>document.removeEventListener('visibilitychange',change);},[]);
  useEffect(()=>{
    if(mode==='sol'&&selected==='deimos'&&focusView!=='orbit'&&sol<=1){
      setSolVisited(previous=>previous.has(sol)?previous:new Set([...previous,sol]));
    }
  },[mode,selected,focusView,sol]);
  function seek(value:number){
    setPlaying(false);
    setBounds(previous=>value<previous.min||value>previous.max?{min:Math.min(previous.min,Math.floor(value-4)),max:Math.max(previous.max,Math.ceil(value+4))}:previous);
    setTime(value);
  }
  function recordRise(value:number){
    const predicted=predictions[selected];
    if(!predicted){setFeedback('뜰 방향을 먼저 예측하고 다시 뜨는 순간을 확인하세요.');return;}
    const observed=riseDirection(selected);
    if(predicted!==observed){
      setFeedback(MARS_MOONS[selected].name+'는 '+MOON_DIRECTION[observed]+'에서 떠요. 공전과 자전 화살표를 비교하고 다시 예측하세요.');
      return;
    }
    setObservations(previous=>({...previous,[selected]:{moon:selected,prediction:predicted,observed,timeHours:value}}));
    setFeedback(MARS_MOONS[selected].name+' · '+MOON_DIRECTION[observed]+' 지평선 0°. 출현 방향을 확인했어요. 두 위성 모두 확인해 보세요.');
  }
  function event(kind:'rise'|'zenith'|'set',next=false){
    const value=moonEventTime(selected,time,kind,next);
    seek(value);
    if(kind==='rise')recordRise(value);
    else {
      const eventSample=marsMoonSample(selected,value);
      const eventDirection=eventSample.direction==='zenith'?'머리 위':MOON_DIRECTION[eventSample.direction];
      setFeedback(MARS_MOONS[selected].name+' · '+eventDirection+' '+Math.max(0,eventSample.altitude).toFixed(0)+'°. '+(kind==='zenith'?'천정을 지나가요.':'지평선 아래로 사라져요.'));
    }
  }
  function switchMode(next:SkyMode,fromRise=false){
    if(blocked||next===mode)return;
    setPlaying(false);
    if(next==='sol'){
      if(!hasOpenedSol.current){setSelected('deimos');hasOpenedSol.current=true;}
    }else{
      const targetTime=fromRise?moonEventTime(selected,sameSolHours(sol),'rise'):sameSolHours(sol);
      seek(targetTime);
      if(fromRise)recordRise(targetTime);
    }
    setMode(next);
  }
  function advanceSol(){
    if(sol>=MARS_SOL_MAX_INDEX||blocked)return;
    if(sol===1&&!solPrediction){
      setSolFeedback(solVisited.has(0)&&solVisited.has(1)?'2솔의 데이모스가 보일지 먼저 예측하세요.':'0솔과 1솔에서 데이모스를 먼저 관측하세요.');
      return;
    }
    if(sol===1){
      setSolRevealed(true);
      setSolFeedback('2솔의 데이모스는 지평선 아래에 있어요. 예측과 모형 결과를 비교하고 이유를 선택하세요.');
    }
    setSol(Math.min(MARS_SOL_MAX_INDEX,sol+1));
  }
  const direction=sample.direction==='zenith'?'머리 위':MOON_DIRECTION[sample.direction];
  const locked=state.status!=='ready';
  const solLocked=solState.status!=='ready';
  const solComplete=solRevealed&&solPrediction!==null&&solReason==='relative-speed';
  return <>
    <div className="mars-moons-row" aria-label="시간 모형 선택" data-mode={mode}>
      <button type="button" data-testid="mars-moons-continuous-mode" aria-pressed={mode==='continuous'} onClick={()=>switchMode('continuous')} disabled={blocked}>연속 시간 · 뜨는 방향</button>
      <button type="button" data-testid="mars-moons-sol-mode" aria-pressed={mode==='sol'} onClick={()=>switchMode('sol')} disabled={blocked}>같은 시각 비교</button>
    </div>
    <p className="mars-moons-lead">{mode==='sol'?'오늘 머리 위에서 본 데이모스가 내일 같은 시각에도 그 자리에 있을까요?':'같은 방향으로 공전해도 뜨는 쪽이 서로 달라요. 화성의 자전과 위성의 공전 속도를 비교해 보세요.'}</p>
    <div className="mars-moons-row" aria-label="위성 선택">{MOONS.map(id=><button key={id} type="button" data-testid={`mars-moons-select-${id}`} aria-pressed={selected===id} onClick={()=>{setPlaying(false);setSelected(id);}}>{mode==='sol'&&id==='phobos'?'포보스와 비교':MARS_MOONS[id].name+' 비교'}</button>)}
      <button type="button" aria-pressed={enlarge} onClick={()=>setEnlarge(v=>!v)}>위성 표식 확대</button></div>
    <div className="mars-moons-view-buttons" aria-label="그림 선택">{(['both','orbit','sky'] as const).map(view=><button key={view} aria-pressed={focusView===view} onClick={()=>setFocusView(view)}>{view==='both'?'두 그림':view==='orbit'?'궤도':'하늘'}</button>)}</div>
    {mode==='sol'&&<div className="mars-moons-box mars-moons-sol-nav">
        <div className="mars-moons-row">
          <strong data-testid="mars-moons-sol" data-sol-index={sol}>{sol}솔 · 20:00</strong>
          <span>{MARS_MOONS[selected].name} · {sample.visible?direction+' '+sample.altitude.toFixed(1)+'°':'지평선 아래 '+sample.altitude.toFixed(1)+'°'}</span>
        </div>
        <div role="group" aria-label="솔 단위 이동" className="mars-moons-row">
          <button type="button" data-testid="mars-moons-sol-prev" disabled={sol===0||blocked} onClick={()=>setSol(s=>Math.max(0,s-1))}>한 솔 전</button>
          <button type="button" data-testid="mars-moons-sol-next" disabled={sol===MARS_SOL_MAX_INDEX||blocked} onClick={advanceSol}>한 솔 뒤</button>
          <button type="button" data-testid="mars-moons-sol-reset" disabled={blocked} onClick={()=>setSol(0)}>처음</button>
          <button type="button" data-testid="mars-moons-sol-rise" disabled={blocked} onClick={()=>switchMode('continuous',true)}>뜨는 순간부터 보기</button>
        </div>
        {sol===1&&!solPrediction&&<p>2솔의 결과를 보기 전에 아래에서 데이모스가 보일지 예측하세요.</p>}
      </div>}
    <div className="mars-moons-diagrams" data-view={focusView} data-mode={mode}>
      {focusView!=='sky'&&<OrbitDiagram time={displayedTime} selected={selected} enlarge={enlarge}/>}
      {focusView!=='orbit'&&<SkyDiagram time={displayedTime} selected={selected} enlarge={enlarge}/>}
    </div>
    <div className="mars-moons-status" aria-live={mode==='sol'?'polite':'off'}><strong data-testid="mars-moons-readout">{MARS_MOONS[selected].name} · {sample.visible?direction+' '+sample.altitude.toFixed(1)+'°':'지평선 아래'+(mode==='sol'?' · '+sample.altitude.toFixed(1)+'°':'')}</strong>
      <span data-testid="mars-moons-local-solar-time">모형 현지 평균 태양시 {marsLocalSolarTime(displayedTime)}</span>
      <span>모형 시간 {displayedTime.toFixed(2)}시간 · 지평선 위 약 {visibilityHours(selected).toFixed(2)}시간</span>
      <span>화성 자전 {MARS_SPIN_HOURS.toFixed(2)}시간 · {MARS_MOONS[selected].name} 공전 {MARS_MOONS[selected].periodHours.toFixed(2)}시간</span></div>
    {mode==='sol'?<>
      <div className="mars-moons-box">
        <p>0~5솔의 밤에서 밤으로 건너뛰는 표본 관측입니다. 한 솔(평균 태양일)은 {MARS_SOL_HOURS}시간, 항성 자전 주기는 {MARS_SPIN_HOURS}시간이에요. 뜨고 지는 순서는 연속 시간으로 확인하세요.</p>
        <p>기준: 적도 · 평탄한 지평선 · 0솔 20:00에 두 위성이 천정(초기 위상 0°)인 원궤도 모형. 실제 날짜 예측이 아니며, 보임은 밝기가 아닌 기하학적으로 지평선 위라는 뜻입니다.</p>
      </div>
      <div className="mars-moons-box">
        <h3>2솔의 데이모스는 같은 시각에 보일까요?</h3>
        <div className="mars-moons-row">{[0,1].map(n=><span key={n} className="mars-moons-check">{n}솔 · {solVisited.has(n)?'관측 완료':'데이모스 관측 필요'}</span>)}</div>
        <div className="mars-moons-row">{(['visible','hidden'] as const).map(answer=>
          <button type="button" key={answer} data-testid={`mars-moons-sol-predict-${answer}`} aria-pressed={solPrediction===answer}
            disabled={blocked||solLocked||solRevealed||!solVisited.has(0)||!solVisited.has(1)}
            onClick={()=>{setSolPrediction(answer);setSolFeedback('한 솔 뒤 버튼으로 2솔의 모형 결과를 확인하세요.');}}>{answer==='visible'?'보인다':'지평선 아래에 있다'}</button>)}</div>
        {solRevealed&&<p data-testid="mars-moons-sol-result">예측: {solPrediction==='visible'?'보인다':'지평선 아래'} · 실제 모형: {sameSolSample('deimos',2).altitude.toFixed(1)}° (지평선 아래)</p>}
        <h3>같은 시각에도 위치가 달라지는 이유는?</h3>
        <div className="mars-moons-answers">
          <button type="button" data-testid="mars-moons-sol-reason-relative-speed" aria-pressed={solReason==='relative-speed'} disabled={blocked||!solRevealed||solLocked}
            onClick={()=>{setSolReason('relative-speed');setSolFeedback('맞아요. 데이모스의 공전이 화성 자전보다 느리므로 같은 태양시에도 관측자와 위성의 상대 위치가 달라져요.');}}>화성의 자전과 데이모스의 공전 속도가 다르다</button>
          <button type="button" data-testid="mars-moons-sol-reason-opposite" aria-pressed={solReason==='opposite'} disabled={blocked||!solRevealed||solLocked}
            onClick={()=>{setSolReason('opposite');setSolFeedback('한 솔은 평균 태양일이에요. 위성의 공전 주기는 같지 않으니 궤도 그림의 상대 위치를 비교하세요.');}}>두 위성도 한 솔마다 한 바퀴씩 공전한다</button>
        </div>
        <p role="status">{solFeedback}</p>
        <button className="mars-moons-primary" type="button" data-testid="mars-moons-sol-save" disabled={!solComplete||blocked||solState.status==='saved'}
          onClick={()=>{if(solPrediction)void solState.save(sameSolComparisonRecord(solPrediction));}}>{solState.status==='saved'?'저장 완료':solState.status==='saving'?'저장 중':solState.status==='session'||solState.status==='failed'?'다시 저장':'2솔 비교 일지에 저장'}</button>
        {solState.notice&&<p role="status">{solState.notice}</p>}
      </div>
    </>:<>
    <div className="mars-moons-box">
      <div className="mars-moons-row">
        <button type="button" data-testid="mars-moons-rise" onClick={()=>event('rise')}>뜨는 순간</button>
        <button type="button" data-testid="mars-moons-zenith" onClick={()=>event('zenith')}>머리 위</button>
        <button type="button" data-testid="mars-moons-set" onClick={()=>event('set')}>지는 순간</button>
        <button type="button" data-testid="mars-moons-next-rise" onClick={()=>event('rise',true)}>다음 출현</button>
      </div>
      <label htmlFor="mars-moons-time">모형 경과 시간 · {time.toFixed(2)}시간</label>
      <input id="mars-moons-time" data-testid="mars-moons-time" type="range" min={min} max={max} step=".001" value={time} onChange={e=>seek(Number(e.target.value))}/>
      <div className="mars-moons-row"><button type="button" data-testid="mars-moons-play" onClick={()=>{if(time>=max)setTime(min);setPlaying(v=>!v);}} disabled={blocked}>{playing?'일시정지':'재생'}</button><span>재생 {selected==='phobos'?'600':'7,200'}배{reducedMotion?' · 동작 줄이기: 정지 시작':''}</span></div>
    </div>
    <div className="mars-moons-box">
      <h3>{MARS_MOONS[selected].name}는 어느 쪽에서 뜰까요?</h3>
      <div className="mars-moons-row">{(['east','west'] as const).map(answer=><button key={answer} type="button" disabled={locked} data-testid={`mars-moons-predict-${answer}`} aria-pressed={predictions[selected]===answer} onClick={()=>{setPredictions(p=>({...p,[selected]:answer}));setObservations(p=>({...p,[selected]:undefined}));setFeedback('뜨는 순간으로 이동해 예측을 확인하세요.');}}>{MOON_DIRECTION[answer]}에서</button>)}</div>
      <p role="status">{feedback}</p>
      <div className="mars-moons-row">{MOONS.map(id=><span className="mars-moons-check" key={id}>{MARS_MOONS[id].name} · {observations[id]?'확인 완료':'미확인'}</span>)}</div>
      <h3>두 위성의 뜨는 방향이 다른 까닭은?</h3>
      <div className="mars-moons-answers">
        <button type="button" data-testid="mars-moons-answer-correct" aria-pressed={reason==='relative-speed'} disabled={locked} onClick={()=>{setReason('relative-speed');setFeedback('맞아요. 포보스는 화성 자전보다 빨라 관측자를 추월하고, 데이모스는 화성보다 느려 관측자가 따라잡아요.');}}>포보스가 화성의 자전을 앞지른다</button>
        <button type="button" data-testid="mars-moons-answer-wrong" aria-pressed={reason==='opposite'} disabled={locked} onClick={()=>{setReason('opposite');setFeedback('두 위성은 같은 방향으로 공전해요. 위 그림의 궤도를 다시 비교하세요.');}}>두 위성이 반대로 공전한다</button>
      </div>
      <button className="mars-moons-primary" type="button" data-testid="mars-moons-save" disabled={!complete||state.busy||state.status==='saved'} onClick={()=>{setPlaying(false);if(observations.phobos&&observations.deimos)void state.save({kind:'rise-comparison',modelVersion:MARS_MOONS_VERSION,phobos:observations.phobos,deimos:observations.deimos,reason:'relative-speed'});}}>{state.status==='saved'?'저장 완료':state.status==='saving'?'저장 중':state.status==='session'||state.status==='failed'?'다시 저장':'비교 결과 일지에 저장'}</button>
      {state.notice&&<p role="status">{state.notice}</p>}
    </div>
    </>}
    <SourceLinks/>
  </>;
}

function ShapeExample({path}:{path:string}){
  return <figure className="mars-moons-figure"><svg viewBox="-12 -10 24 20" role="img" aria-label="교육용 포보스 예시 윤곽"><rect x="-12" y="-10" width="24" height="20" fill="#0c1822"/><path d={path} fill="#aa9886"/></svg>
    <figcaption>교육용 예시 윤곽 · 포보스 비행에 쓰는 형상 자료</figcaption></figure>;
}
function PhotoComparison({record,path,onReady}:{record:Observation;path:string;onReady:(id:string|null)=>void}){
  const [url,setUrl]=useState('');
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    if(!(record.photo instanceof Blob)||!record.photo.size){setFailed(true);return;}
    const next=URL.createObjectURL(record.photo);
    setUrl(next);setFailed(false);
    return()=>URL.revokeObjectURL(next);
  },[record]);
  return failed?<div><p role="status">저장 사진을 열지 못했어요. 아래 예시 윤곽으로 비교하세요.</p><ShapeExample path={path}/></div>:
    <figure className="mars-moons-figure">{url&&<img src={url} onLoad={()=>onReady(record.id)} onError={()=>{setFailed(true);onReady(null);}} alt="내가 우주선에서 촬영한 포보스 사진"/>}
    <figcaption>내가 찍은 포보스 · 앱 내 교육용 모형 촬영</figcaption></figure>;
}
function TransitLesson({journalOpen,onSave,records,onFlight,reducedMotion}:Pick<MarsMoonsPanelProps,'journalOpen'|'onSave'|'records'|'onFlight'|'reducedMotion'>) {
  const shape=useMemo(buildTransitShape,[]);
  const events=useMemo(()=>transitEvents(shape),[shape]);
  const [time,setTime]=useState(events.start);
  const [playing,setPlaying]=useState(false);
  const [rate,setRate]=useState(1);
  const [visited,setVisited]=useState(new Set<string>());
  const [compare,setCompare]=useState(false);
  const [loadedPhotoId,setLoadedPhotoId]=useState<string|null>(null);
  const state=useSave(onSave);
  const photo=records.find(r=>phobosPhotoOf(r)?.stage==='rim'&&!isSessionObservation(r.id));
  const clip=useId();
  const fraction=coveredFraction(shape,time);
  const offset=phobosTransitOffset(time);
  const diameter=SUN_RADIUS_ARCMIN*2;
  const atEvent=time<=events.first?'진입 직전':time>=events.last?'이탈':'태양면 통과 중';
  const blocked=journalOpen||state.busy;
  usePlayback(time,setTime,rate,playing,events.end,()=>{setPlaying(false);setCompare(true);},blocked);
  const lastPlayedTime=useRef(time);
  useEffect(()=>{
    const prior=lastPlayedTime.current;
    lastPlayedTime.current=time;
    if(!playing)return;
    setVisited(previous=>{
      const next=new Set(previous);
      for(const step of ['first','maximum','last'] as const)if(prior<=events[step]&&time>=events[step])next.add(step);
      return next.size===previous.size?previous:next;
    });
  },[playing,time,events]);
  useEffect(()=>{if(blocked||document.hidden)setPlaying(false);},[blocked]);
  useEffect(()=>{const change=()=>{if(document.hidden)setPlaying(false);};document.addEventListener('visibilitychange',change);return()=>document.removeEventListener('visibilitychange',change);},[]);
  function seek(t:number){
    setPlaying(false);setTime(t);
    if(t>=events.last){setCompare(true);}
  }
  function jump(name:'first'|'maximum'|'last'){
    seek(events[name]);setVisited(v=>new Set([...v,name]));
  }
  return <>
    <p className="mars-moons-lead">화성 적도에서 본 중앙 통과 교육용 모형입니다. 태양과 포보스 모두 1각분을 같은 길이로 표시합니다.</p>
    <figure className="mars-moons-transit">
      <svg viewBox="-18 -14 36 28" role="img" aria-label={`태양면 통과 · ${(fraction*100).toFixed(1)}퍼센트가 가려짐`} data-testid="phobos-transit-figure">
        <defs><clipPath id={clip}><circle r={SUN_RADIUS_ARCMIN}/></clipPath><radialGradient id={clip+'-sun'}><stop offset="0" stopColor="#ffebad"/><stop offset=".9" stopColor="#facd70"/><stop offset="1" stopColor="#f4ae42"/></radialGradient></defs>
        <rect x="-18" y="-14" width="36" height="28" rx="1" fill="#060b12"/>
        <circle r={SUN_RADIUS_ARCMIN} fill={`url(#${clip}-sun)`} stroke="#f6ca6f" strokeWidth=".09"/>
        <g clipPath={`url(#${clip})`}><path data-testid="phobos-transit-shadow" d={shape.path} transform={`translate(${offset} 0)`} fill="#09090a"/></g>
        <path d="M13 11H14 M13 10.8V11.2 M14 10.8V11.2" stroke="#deebf0" strokeWidth=".07"/><text x="13.5" y="12" fill="#deebf0" fontSize=".7" textAnchor="middle">1각분</text>
      </svg>
      <figcaption>태양 지름 {diameter.toFixed(1)}각분 · 포보스 윤곽 약 {shape.width.toFixed(1)} × {shape.height.toFixed(1)}각분</figcaption>
    </figure>
    <div className="mars-moons-status"><strong data-testid="phobos-transit-status">{atEvent} · 가림 {(fraction*100).toFixed(1)}%</strong>
      <span>중앙 통과 약 {(events.last-events.first).toFixed(1)}초 · 모형 {time.toFixed(1)}초</span></div>
    <div className="mars-moons-box">
      <div className="mars-moons-row">
        <button type="button" data-testid="phobos-transit-first" onClick={()=>jump('first')}>진입</button>
        <button type="button" data-testid="phobos-transit-max" onClick={()=>jump('maximum')}>최대 가림</button>
        <button type="button" data-testid="phobos-transit-last" onClick={()=>jump('last')}>이탈</button>
      </div>
      <label htmlFor="phobos-transit-time">통과 시각 · {time.toFixed(1)}초</label>
      <input type="range" id="phobos-transit-time" data-testid="phobos-transit-time" min={events.start} max={events.end} step=".025" value={time} onChange={e=>seek(Number(e.target.value))}/>
      <div className="mars-moons-row">
        <button type="button" data-testid="phobos-transit-normal" aria-pressed={rate===1} onClick={()=>setRate(1)}>실시간 1배</button>
        <button type="button" data-testid="phobos-transit-slow" aria-pressed={rate===.25} onClick={()=>setRate(.25)}>느리게 0.25배</button>
        <button type="button" data-testid="phobos-transit-play" onClick={()=>{if(time>=events.end)setTime(events.start);setPlaying(v=>!v);}} disabled={blocked}>{playing?'일시정지':'재생'}</button>
        <button type="button" data-testid="phobos-transit-reset" onClick={()=>seek(events.start)}>다시보기</button>
      </div>
      {reducedMotion&&<p>동작 줄이기 · 처음에는 정지로 시작합니다. 단계 버튼으로 관측할 수 있어요.</p>}
    </div>
    <div className="mars-moons-box">
      <button type="button" aria-expanded={compare} data-testid="phobos-transit-compare" onClick={()=>setCompare(v=>!v)}>포보스 윤곽과 사진 비교</button>
      {compare&&<div className="mars-moons-diagrams">
        {photo?<PhotoComparison key={photo.id} record={photo} path={shape.path} onReady={setLoadedPhotoId}/>:<ShapeExample path={shape.path}/>}
        <figure className="mars-moons-figure"><svg viewBox="-12 -12 24 24" role="img" aria-label="태양이 밝고 포보스가 검은 최대 가림 순간"><circle r={SUN_RADIUS_ARCMIN} fill="#f7cf75"/><path d={shape.path} transform={`translate(${phobosTransitOffset(events.maximum)} 0)`} fill="#0b0b0d"/></svg><figcaption>태양면 통과 실루엣 · 충돌구 세부는 가려질 수 있어요.</figcaption></figure>
      </div>}
      {(!photo||compare&&loadedPhotoId!==photo.id)&&onFlight&&<button type="button" data-testid="phobos-transit-flight" onClick={onFlight}>직접 촬영하기</button>}
      <button className="mars-moons-primary" type="button" data-testid="phobos-transit-save" disabled={!compare||visited.size<3||state.busy||state.status==='saved'} onClick={()=>{setPlaying(false);void state.save({kind:'solar-transit',modelVersion:MARS_MOONS_VERSION,firstContactSeconds:events.first,lastContactSeconds:events.last,maxCoveredFraction:events.maxCoveredFraction,photoId:photo&&photo.id===loadedPhotoId?photo.id:undefined});}}>{state.status==='saved'?'저장 완료':state.status==='saving'?'저장 중':state.status==='session'||state.status==='failed'?'다시 저장':'통과 관측 일지에 저장'}</button>
      {state.notice&&<p role="status">{state.notice}</p>}
      <p>가장 많이 가렸을 때에도 태양의 밝은 일부가 남아요. 예시 최대 가림 {(events.maxCoveredFraction*100).toFixed(1)}% · 단계 {visited.size}/3<br/>세 단계(진입·최대 가림·이탈)를 확인하고 결과를 남겨요.</p>
    </div>
    <SourceLinks transit/>
  </>;
}

export function MarsMoonsPanel(props:MarsMoonsPanelProps) {
  const root=useRef<HTMLElement>(null);
  const exit=useRef<HTMLButtonElement>(null);
  const transit=props.lesson==='phobosTransit';
  const [mode,setMode]=useState<SkyMode>(props.lesson==='deimosSameSol'?'sol':'continuous');
  const title=transit?'태양 앞을 지나는 포보스':mode==='sol'?'한 솔 뒤, 같은 현지 시각':'포보스는 왜 서쪽에서 뜰까?';
  useEffect(()=>{exit.current?.focus();},[]);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(props.journalOpen||e.defaultPrevented||e.key!=='Escape')return;
      e.preventDefault();e.stopPropagation();props.onExit();
    };
    document.addEventListener('keydown',key);
    return()=>document.removeEventListener('keydown',key);
  },[props.journalOpen,props.onExit]);
  return <section ref={root} className="mars-moons-panel" aria-label={title} data-testid={transit?'phobos-transit-panel':'mars-moons-panel'} data-lesson={props.lesson}>
    <header className="mars-moons-head"><div><strong>{title}</strong><small>화성 적도 관측 · 교육용 재현</small></div>
      <button type="button" data-testid="mars-moons-guide" onClick={e=>props.onOpenRulebook(e.currentTarget,transit?'phobos-transit':mode==='sol'?'deimos-sol':'mars-moons')}>롤북</button>
      <button type="button" data-testid="mars-moons-journal" onClick={props.onOpenJournal}>일지</button>
      <button type="button" ref={exit} data-testid="mars-moons-close" aria-label={props.returnLabel} onClick={props.onExit}>닫기</button>
    </header>
    <div className="mars-moons-scroll">{transit?<TransitLesson {...props}/>:<SkyLesson {...props} mode={mode} setMode={setMode}/>}</div>
  </section>;
}
