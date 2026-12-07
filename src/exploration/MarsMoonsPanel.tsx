import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import type {Observation} from './types';
import { isSessionObservation } from './journal';
import { phobosPhotoOf } from './phobos-native-capture';
import {
  MARS_MOONS, MARS_EQUATOR_KM, MARS_SPIN_HOURS, MARS_MOONS_VERSION,
  MARS_SKY_MAX_HOURS, MOON_DIRECTION, marsMoonSample, moonEventTime,
  riseDirection, visibilityHours, type MarsMoon, type SkyDirection,
  type MarsMoonsMeasurement, type MoonRiseObservation,
} from './marsMoons';
import { buildTransitShape, transitEvents, phobosTransitOffset, coveredFraction, SUN_RADIUS_ARCMIN } from './phobosTransit';
import './marsMoons.css';

export type MarsMoonsPanelProps={
  lesson:'marsMoons'|'phobosTransit';
  onExit:()=>void;
  returnLabel:string;
  onOpenRulebook:(trigger:HTMLButtonElement)=>void;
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

function OrbitDiagram({time,selected,enlarge}:{time:number;selected:MarsMoon;enlarge:boolean}){
  const cx=160,cy=126,R=105;
  const scale=R/MARS_MOONS.deimos.orbitKm;
  const sample=marsMoonSample(selected,time);
  const point=(angle:number,r:number)=>[cx+Math.cos(angle)*r,cy-Math.sin(angle)*r] as const;
  const observer=point(sample.observerAngle,MARS_EQUATOR_KM*scale);
  const chosen=point(sample.orbitAngle,MARS_MOONS[selected].orbitKm*scale);
  return <figure className="mars-moons-figure">
    <svg viewBox="0 0 320 253" role="img" aria-label="화성 북극 위에서 바라본 두 위성의 순행 궤도와 적도 관측자의 위치" data-testid="mars-moons-orbit">
      <rect x="0" y="0" width="320" height="253" rx="12" fill="#081019"/>

      <circle cx={cx} cy={cy} r={MARS_EQUATOR_KM*scale} fill="#b75e3d" stroke="#f3b98e"/>
      <circle cx={cx} cy={cy} r={MARS_MOONS.phobos.orbitKm*scale} fill="none" stroke="#f0d4a9" strokeWidth="1.5"/>
      <circle cx={cx} cy={cy} r={R} fill="none" stroke="#94c7ef" strokeWidth="1.5" strokeDasharray="5 4"/>
      {[R,MARS_MOONS.phobos.orbitKm*scale].map(r=><path key={r} d={`M${cx+5} ${cy-r-3} L${cx-2} ${cy-r} L${cx+5} ${cy-r+3}`} stroke="#f5f6f8" fill="none" strokeWidth="1.6"/>)}

      <line x1={observer[0]} y1={observer[1]} x2={chosen[0]} y2={chosen[1]} stroke={sample.visible?'#f7efc7':'#7b8a95'} strokeDasharray={sample.visible?'none':'3 4'} />
      <circle cx={observer[0]} cy={observer[1]} r="3" fill="#ffdf89" stroke="#704c29"/>
      <line x1={observer[0]} y1={observer[1]} x2={observer[0]} y2={observer[1]-14} stroke="#fce6ab" strokeWidth="1.5"/>
      <path d={`M${observer[0]} ${observer[1]-14} l10 4 -10 4 Z`} fill="#fce6ab"/>
      {MOONS.map(id=>{
        const s=marsMoonSample(id,time);
        const [x,y]=point(s.orbitAngle,MARS_MOONS[id].orbitKm*scale);
        const size=enlarge?7:4;
        return <g key={id} data-moon={id} data-selected={selected===id}>
          {selected===id&&<circle cx={x} cy={y} r={size+4} fill="none" stroke="#f5f6f8" strokeWidth="1"/>}
          {id==='phobos'?<circle cx={x} cy={y} r={size} fill="#f0d4a9"/>:<path d={`M${x} ${y-size} L${x+size} ${y} L${x} ${y+size} L${x-size} ${y} Z`} fill="#94c7ef"/>}
        </g>
      })}
      <text x="12" y="15" fill="#cfd9e5" fontSize="10">북극에서 본 순행 방향 ↺</text>
      <text x="160" y="150" fill="#f6cbad" fontSize="10" textAnchor="middle">화성</text>
      <g fontSize="10.5" fill="#d6e2ed"><circle cx="15" cy="237" r="4" fill="#f0d4a9"/><text x="23" y="241">포보스</text>
      <path d="M86 233l4 4 -4 4 -4 -4Z" fill="#94c7ef"/><text x="93" y="241">데이모스</text>
      <path d="M158 244v-12l9 4 -9 4" fill="#fce6ab"/><text x="176" y="241">적도 관측자</text></g>
    </svg>
    <figcaption>북극 위에서 본 공전과 자전 · 위성 표식 크기는 가독성을 위해 늘렸습니다.</figcaption>
  </figure>;
}
function SkyDiagram({time,selected,enlarge}:{time:number;selected:MarsMoon;enlarge:boolean}){
  const s=marsMoonSample(selected,time);
  const rad=s.altitude*Math.PI/180;
  const x=160+(s.direction==='west'?-1:s.direction==='east'?1:0)*139*Math.cos(rad);
  const y=141-115*Math.sin(rad);
  const r=enlarge?9:5;
  return <figure className="mars-moons-figure">
    <svg viewBox="0 0 320 176" role="img" aria-label={`화성 적도 하늘 · ${MARS_MOONS[selected].name} ${s.visible?s.altitude.toFixed(1)+'도':'지평선 아래'}`} data-testid="mars-moons-sky" data-altitude={s.altitude.toFixed(4)} data-visible={s.visible}>
      <rect width="320" height="176" rx="12" fill="#081019"/>
      <path d="M21 141 A139 115 0 0 1 299 141" fill="none" stroke="#668598" strokeDasharray="4 5"/>
      <path d="M15 142 Q57 135 100 142 T177 142 T250 140 T305 142 v18 H15Z" fill="#8b482f"/>
      <line x1="160" y1="26" x2="160" y2="142" stroke="#6b889a" strokeDasharray="3 5"/>
      <line x1="9" x2="311" y1="142" y2="142" stroke="#f4baa0"/>
      {s.visible&&(selected==='phobos'?<circle data-testid="mars-moons-visible-marker" cx={x} cy={y} r={r} fill="#f0d4a9"/>:<path data-testid="mars-moons-visible-marker" d={`M${x} ${y-r}l${r} ${r} -${r} ${r} -${r} -${r}Z`} fill="#94c7ef"/>)}
      {!s.visible&&<text x="160" y="95" textAnchor="middle" fill="#d4e1ea" fontSize="15">지평선 아래</text>}
      <g fill="#dce7ed" fontSize="10.5"><text x="160" y="17" textAnchor="middle">머리 위 · 90°</text><text x="14" y="169">서쪽</text><text x="306" y="169" textAnchor="end">동쪽</text></g>
    </svg>
    <figcaption>같은 모형 시각에 적도 관측자가 보는 하늘 · 위성 표식 확대</figcaption>
  </figure>;
}

function SkyLesson({journalOpen,reducedMotion,onSave}:Pick<MarsMoonsPanelProps,'journalOpen'|'reducedMotion'|'onSave'>){
  const [selected,setSelected]=useState<MarsMoon>('phobos');
  const [time,setTime]=useState(()=>moonEventTime('phobos',0,'rise'));
  const [playing,setPlaying]=useState(false);
  const [enlarge,setEnlarge]=useState(true);
  const [focusView,setFocusView]=useState<'both'|'orbit'|'sky'>('both');
  const [bounds,setBounds]=useState({min:-36,max:MARS_SKY_MAX_HOURS});
  const [predictions,setPredictions]=useState<Partial<Record<MarsMoon,SkyDirection>>>({});
  const [observations,setObservations]=useState<Partial<Record<MarsMoon,MoonRiseObservation>>>({});
  const [reason,setReason]=useState('');
  const [feedback,setFeedback]=useState('먼저 위성이 어느 쪽에서 뜨는지 예측하세요.');
  const state=useSave(onSave);
  const blocked=journalOpen||state.busy;
  const sample=marsMoonSample(selected,time);
  const {min,max}=bounds;
  const complete=Boolean(observations.phobos&&observations.deimos&&reason==='relative-speed');
  usePlayback(time,setTime,selected==='phobos'?600/3600:7200/3600,playing,max,()=>setPlaying(false),blocked);
  useEffect(()=>{if(blocked||document.hidden)setPlaying(false);},[blocked]);
  useEffect(()=>{const change=()=>{if(document.hidden)setPlaying(false);};document.addEventListener('visibilitychange',change);return()=>document.removeEventListener('visibilitychange',change);},[]);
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
  const direction=sample.direction==='zenith'?'머리 위':MOON_DIRECTION[sample.direction];
  const locked=state.status!=='ready';
  return <>
    <p className="mars-moons-lead">같은 방향으로 공전해도 뜨는 쪽이 서로 달라요. 화성의 자전과 위성의 공전 속도를 비교해 보세요.</p>
    <div className="mars-moons-row" aria-label="위성 선택">{MOONS.map(id=><button key={id} type="button" data-testid={`mars-moons-select-${id}`} aria-pressed={selected===id} onClick={()=>{setPlaying(false);setSelected(id);}}>{MARS_MOONS[id].name} 비교</button>)}
      <button type="button" aria-pressed={enlarge} onClick={()=>setEnlarge(v=>!v)}>위성 표식 확대</button></div>
    <div className="mars-moons-view-buttons" aria-label="그림 선택">{(['both','orbit','sky'] as const).map(view=><button key={view} aria-pressed={focusView===view} onClick={()=>setFocusView(view)}>{view==='both'?'두 그림':view==='orbit'?'궤도':'하늘'}</button>)}</div>
    <div className="mars-moons-diagrams" data-view={focusView}>
      {focusView!=='sky'&&<OrbitDiagram time={time} selected={selected} enlarge={enlarge}/>}
      {focusView!=='orbit'&&<SkyDiagram time={time} selected={selected} enlarge={enlarge}/>}
    </div>
    <div className="mars-moons-status"><strong data-testid="mars-moons-readout">{MARS_MOONS[selected].name} · {sample.visible?direction+' '+sample.altitude.toFixed(1)+'°':'지평선 아래'}</strong>
      <span>모형 시간 {time.toFixed(2)}시간 · 지평선 위 약 {visibilityHours(selected).toFixed(2)}시간</span>
      <span>화성 자전 {MARS_SPIN_HOURS.toFixed(2)}시간 · {MARS_MOONS[selected].name} 공전 {MARS_MOONS[selected].periodHours.toFixed(2)}시간</span></div>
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
  const title=transit?'태양 앞을 지나는 포보스':'포보스는 왜 서쪽에서 뜰까?';
  useEffect(()=>{exit.current?.focus();},[]);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(props.journalOpen||e.defaultPrevented||e.key!=='Escape')return;
      e.preventDefault();e.stopPropagation();props.onExit();
    };
    document.addEventListener('keydown',key);
    return()=>document.removeEventListener('keydown',key);
  },[props.journalOpen,props.onExit]);
  return <section ref={root} className="mars-moons-panel" aria-label={title} data-testid={transit?'phobos-transit-panel':'mars-moons-panel'}>
    <header className="mars-moons-head"><div><strong>{title}</strong><small>화성 적도 관측 · 교육용 재현</small></div>
      <button type="button" data-testid="mars-moons-guide" onClick={e=>props.onOpenRulebook(e.currentTarget)}>롤북</button>
      <button type="button" data-testid="mars-moons-journal" onClick={props.onOpenJournal}>일지</button>
      <button type="button" ref={exit} data-testid="mars-moons-close" aria-label={props.returnLabel} onClick={props.onExit}>닫기</button>
    </header>
    <div className="mars-moons-scroll">{transit?<TransitLesson {...props}/>:<SkyLesson {...props}/>}</div>
  </section>;
}
