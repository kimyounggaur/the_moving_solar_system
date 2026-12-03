import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { SOURCES } from './catalog';
import { isSessionObservation } from './journal';
import {
  TITAN_CAMERA_PRESET, TITAN_COMPARE_TIME, TITAN_DESCENT_SECONDS, TITAN_EVENT_SECONDS, TITAN_MODEL_VERSION, TITAN_POINTS,
  TITAN_SCENARIO, TITAN_TERRAIN_ID, isTitanPath, isTitanRainMeasurement, titanDescentState, titanRadarSamples, titanRecordId,
  type TitanPointId, type TitanRainMeasurement, type TitanRenderMode,
} from './titanRain';
import { createTitanRainRenderer } from './titanRainRenderer';
import type { Observation } from './types';
import './titanRain.css';

type Props = {
  onExit: () => void;
  onOpenJournal?: (comparisonId: string) => void;
  onOpenRulebook?: (trigger: HTMLButtonElement) => void;
  journalOpen?: boolean;
  returnLabel?: string;
  initialComparisonId?: string;
  resumeChannel?: { channel: Channel; key: number };
  onJournal: (comparisonId:string) => void;
  onSave: (data:TitanRainMeasurement,id:string) => Promise<{persistent:boolean}>;
  onLink: (id:string,sourceId:string) => Promise<{persistent:boolean}>;
  onRetry: (id:string) => Promise<{persistent:boolean}>;
  records: readonly Observation[];
  reducedMotion: boolean;
  forceFallback: boolean;
};
type Scene = 'descent'|'shore'|'basin';
type View = Scene|'earth';
type Channel = 'optical'|'radar';
type Playback = 'descent'|'rain'|'none';
type RadarPoint = 'lake'|'upland';
type Marker = {id:TitanPointId; x:number; y:number};
type LocalRecord = {data:TitanRainMeasurement; persistent:boolean; linked:boolean};
type Pair = Partial<Record<Channel, LocalRecord>>;
const COMPOSITION = 'titan-ontario-vims';
const ROUTE_POINTS: readonly TitanPointId[] = ['headWest','headEast','junction','mouth','lake'];
const RADAR_POINTS: readonly RadarPoint[] = ['lake','upland'];
const SOURCE_IDS = ['titan-environment','titan-huygens-drainage','titan-huygens-pebbles','titan-river-radar','titan-cassini-radar','titan-rain-wetting',COMPOSITION,'earth-water-cycle'];
const DESCENT_STOPS = [
  { id:'orbit', time:0, label:'원경', caption:'토성의 위성 타이탄이에요.' },
  { id:'haze', time:8, label:'연무층', caption:'주황빛 연무 아래에 무엇이 있을까요?' },
  { id:'junction', time:16, label:'합류점', caption:'두 골짜기가 만나는 곳을 찾아보세요.' },
  { id:'shore', time:24, label:'호숫가', caption:'비가 오면 액체가 어디로 모일까요?' },
] as const;
const RAIN_STOPS = [
  { id:'before', time:0, name:'비 오기 전' },
  { id:'peak', time:5, name:'강우 정점 · 5초' },
  { id:'arrival', time:12, name:'하구 도달 · 12초' },
  { id:'after', time:16, name:'비가 그친 뒤 · 16초' },
] as const;
const CYCLE = [
  {id:'evaporation', name:'증발', earth:'호수의 액체 물(H₂O) 일부가 수증기가 되어 올라가요.', titan:'표면의 액체 메테인(CH₄) 일부가 기체가 되어 대기로 돌아가요.'},
  {id:'cloud', name:'구름', earth:'수증기가 식으며 물방울이나 얼음 결정이 모여 구름을 이뤄요.', titan:'대기 속 메테인이 응결해 구름을 만들 수 있어요.'},
  {id:'rain', name:'비', earth:'이 장면에서는 액체 물(H₂O)이 비로 내려요.', titan:'타이탄에 내리는 비의 주된 성분은 메테인(CH₄)이에요.'},
  {id:'lake', name:'하천·호수', earth:'물은 낮은 곳을 따라 흘러 강과 호수에 모여요.', titan:'강과 호수에는 액체 메테인과 에테인(C₂H₆) 같은 탄화수소가 있어요.'},
] as const;
type CycleId = (typeof CYCLE)[number]['id'];
const newComparison = ():string => globalThis.crypto?.randomUUID?.() ?? 'titan-'+Date.now()+'-'+Math.random().toString(36).slice(2);
const clampTime = (value:number,end:number) => Math.max(0,Math.min(end,value));
const rainCaption = (time:number) => time===0 ? '마른 하상과 호수가 보입니다. 두 물길이 어디에서 만날까요?' : time<2 ? '연무 아래 국소 구름이 발달하고 있어요.' : time<8 ? '메테인 비가 내려 지면과 수면을 적셔요.' : time<11 ? '비는 그쳤고, 합류점에서 본류를 따라 액체가 움직여요.' : time<16 ? '비는 그쳤고, 본류의 흐름이 호수 입구에 닿았어요.' : '비가 그친 뒤에도 젖은 지면과 기존 호수가 남아요.';
const pointName = (id:TitanPointId) => TITAN_POINTS[id].name;

function titanRecord(record:Observation):TitanRainMeasurement|null {
  const value=record.measurement?.titanRain;
  if(record.bodyId!=='titan'||record.featureId!=='watershed'||record.measurement?.scenario!==TITAN_SCENARIO||
      record.measurement?.quality!=='valid'||!isTitanRainMeasurement(value)||record.instrument!==value.channel||
      record.id!==titanRecordId(value.comparisonId,value.channel)) return null;
  return value;
}
function recentIncomplete(records:readonly Observation[],exclude:string):Observation|null {
  const byId=new Map<string,Observation[]>();
  for(const r of records) {
    const data=titanRecord(r);
    if(!data||data.comparisonId===exclude)continue;
    const group=byId.get(data.comparisonId)??[];
    group.push(r);
    byId.set(data.comparisonId,group);
  }
  return [...byId.values()].filter(group=>group.length===1).map(group=>group[0])
    .sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0]??null;
}

function SourceCard({id}:{id:string}) {
  const source=SOURCES[id];
  if(!source)return null;
  return <div className="tr-source-card">
    <strong>{source.title}</strong>
    <small>{source.provider}{source.observedAt&&' · '+source.observedAt}</small>
    <p>{source.description}</p>
    <a href={source.url} target="_blank" rel="noreferrer">원자료 열기 <span aria-hidden="true">↗</span></a>
  </div>;
}

function CycleDiagram({titan,step}:{titan:boolean;step:CycleId}) {
  const item=CYCLE.find(part=>part.id===step)!;
  const id=titan?'tr-titan':'tr-earth';
  const liquid=titan?'#b8956b':'#659cbd';
  const sky=titan?'#bc8859':'#677f9b';
  const rock=titan?'#b1a195':'#748772';
  const cloud=titan?'#ebc396':'#e2e9eb';
  const highlight=titan?'#fff0c9':'#d4f8ff';
  const active=(key:CycleId)=>step===key?1:.28;
  return <figure className="tr-cycle-figure" data-testid={id+'-cycle-figure'}>
    <figcaption><strong>{titan?'타이탄':'지구'}</strong><span>{titan?(step==='lake'?'메테인 · 에테인':'메테인 CH₄'):'물 H₂O'}</span></figcaption>
    <svg viewBox="0 0 310 188" role="img" aria-label={(titan?'타이탄: ':'지구: ')+item.name+' · '+(titan?item.titan:item.earth)}>
      <defs>
        <linearGradient id={id+'-sky'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#273744"/><stop offset="1" stopColor={sky}/></linearGradient>
        <linearGradient id={id+'-land'} x1="0" y1="0" x2="0" y2="1"><stop stopColor={rock}/><stop offset="1" stopColor={titan?'#524234':'#314c3c'}/></linearGradient>
        <marker id={id+'-arrow'} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill={highlight}/></marker>
      </defs>
      <rect width="310" height="188" rx="8" fill={'url(#'+id+'-sky)'}/>
      <path d="M 0 123 L 34 94 L 65 102 L 101 59 L 147 118 L 178 92 L 208 136 L 238 145 L 310 137 V 188 H 0 Z" fill={'url(#'+id+'-land)'}/>
      <path d="M 104 85 Q 143 115 176 130 Q 204 136 229 151" fill="none" stroke="#2d3336" strokeOpacity=".8" strokeWidth="11" strokeLinecap="round"/>
      <path d="M 104 85 Q 143 115 176 130 Q 204 136 229 151" fill="none" stroke={liquid} strokeWidth="5.5" strokeLinecap="round"/>
      <path d="M 206 151 Q 218 141 244 143 Q 271 129 310 137 V 188 H 201 Q 182 164 206 151Z" fill={liquid}/>
      {titan&&[[61,151,7,3],[84,164,4,2],[124,153,6,3]].map(([cx,cy,rx,ry])=><ellipse key={cx} cx={cx} cy={cy} rx={rx} ry={ry} fill="#c1a997" stroke="#4e4136"/>)}
      <g opacity={active('cloud')}>
        <path d="M 50 52 Q 40 34 63 28 Q 66 10 88 14 Q 108 7 119 24 Q 144 20 145 38 Q 159 51 138 57 H 70 Q 54 56 50 52Z" fill={cloud}/>
        <path d="M 68 54 Q 96 65 138 55" fill="none" stroke={highlight} strokeWidth="2"/>
      </g>
      <g opacity={active('evaporation')} stroke={highlight} strokeWidth="2" strokeDasharray="3 5" fill="none">
        {[235,255,275].map((x,i)=><path key={x} d={`M ${x} 142 Q ${x+6} 123 ${x-4} 106 Q ${x-15-i*2} 84 ${x-6-i*3} 70`} markerEnd={'url(#'+id+'-arrow)'}/>)}
      </g>
      <g opacity={active('rain')} stroke={highlight} strokeWidth="2" strokeLinecap="round">
        {[65,78,91,104,117,130].map((x,i)=><path key={x} d={`M ${x} ${65+i%2*6} l -6 16 m 6 5 l -6 16`}/>)}
      </g>
      <g opacity={active('lake')} fill="none" stroke={highlight} strokeWidth="2">
        <path d="M 115 94 Q 143 113 174 129 Q 199 133 224 149" markerEnd={'url(#'+id+'-arrow)'}/>
        <path d="M 226 162 h 25 m 14 10 h 20" strokeLinecap="round"/>
      </g>
    </svg>
    <p>{titan?item.titan:item.earth}</p>
    {step==='lake'&&titan&&<small>자갈과 지표 일부를 이루는 단단한 물얼음 H₂O</small>}
  </figure>;
}

export function TitanRainPanel({onExit,onJournal,onSave,onLink,onRetry,records,reducedMotion,forceFallback,onOpenJournal,onOpenRulebook,journalOpen=false,returnLabel='탐사 장비로 돌아가기',initialComparisonId,resumeChannel}:Props) {
  const dialog=useRef<HTMLElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const host=useRef<HTMLDivElement>(null);
  const renderer=useRef<ReturnType<typeof createTitanRainRenderer>|null>(null);
  const mounted=useRef(false);
  const busyRef=useRef(false);
  const [view,setView]=useState<View>(initialComparisonId ? 'basin' : 'descent');
  const [afterEarth,setAfterEarth]=useState<Scene>('descent');
  const [afterBasin,setAfterBasin]=useState<'descent'|'shore'>('descent');
  const [mode,setMode]=useState<TitanRenderMode>(forceFallback?'2d':'webgl');
  const [descent,setDescent]=useState(0);
  const [rain,setRain]=useState(0);
  const [playing,setPlaying]=useState<Playback>('none');
  const playback=useRef<Playback>('none');
  const visitedBasin=useRef(Boolean(initialComparisonId));
  const clocks=useRef({descent:0,rain:0});
  const [channel,setChannel]=useState<Channel>(() => {
    if (!initialComparisonId) return 'optical';
    const group = records.map(titanRecord).filter(record => record?.comparisonId === initialComparisonId);
    return group.some(record => record?.channel === 'optical') ? 'radar' : 'optical';
  });
  const [path,setPath]=useState<TitanPointId[]>([]);
  const [radar,setRadar]=useState<RadarPoint[]>([]);
  const [selected,setSelected]=useState<TitanPointId>();
  const [markers,setMarkers]=useState<Marker[]>([]);
  const [comparisonId,setComparisonId]=useState(() => initialComparisonId ?? newComparison());
  const [local,setLocal]=useState<Pair>({});
  const [busy,setBusy]=useState(false);
  const [step,setStep]=useState<CycleId>('evaporation');
  const [composition,setComposition]=useState(false);
  const [notice,setNotice]=useState('');
  const [announcement,setAnnouncement]=useState('');
  const [pebbles,setPebbles]=useState(false);
  const [collapsed,setCollapsed]=useState(false);
  const railRef=useRef<HTMLElement>(null);
  const compositionTrigger=useRef<HTMLButtonElement>(null);
  const samples=useMemo(()=>titanRadarSamples(),[]);
  const currentPair=useMemo(()=>{
    const found:Pair={...local};
    for(const r of records){
      const data=titanRecord(r);
      if(data?.comparisonId===comparisonId)found[data.channel]={data,persistent:!isSessionObservation(r.id),linked:(r.evidenceIds??[]).includes(COMPOSITION)};
    }
    return found;
  },[local,records,comparisonId]);
  const resumable=useMemo(()=>recentIncomplete(records,comparisonId),[records,comparisonId]);
  const stage=titanDescentState(descent).stage;
  const stageInfo=DESCENT_STOPS.find(stop=>stop.id===stage)??DESCENT_STOPS[0];
  const existingPath:readonly TitanPointId[]=currentPair.optical?.data.channel==='optical'?currentPair.optical.data.tracedPath:path;
  const existingSamples=currentPair.radar?RADAR_POINTS:radar;
  const bothStored=Boolean(currentPair.optical&&currentPair.radar);

  function message(value:string){
    setNotice(value);
    setAnnouncement(value);
  }
  function pause(){
    playback.current='none';
    setPlaying('none');
  }
  function seekDescent(time:number){
    const value=clampTime(time,TITAN_DESCENT_SECONDS);
    clocks.current.descent=value;
    setDescent(value);
    setView(value>=TITAN_DESCENT_SECONDS?'shore':'descent');
  }
  function seekRain(time:number){
    const value=clampTime(time,TITAN_EVENT_SECONDS);
    clocks.current.rain=value;
    setRain(value);
  }
  function setPlay(next:Playback){
    playback.current=next;
    setPlaying(next);
  }
  function jumpDescent(time:number){
    if(busyRef.current)return;
    pause();seekDescent(time);setNotice('');
  }
  function jumpRain(time:number){
    if(busyRef.current)return;
    pause();seekRain(time);
    setAnnouncement(rainCaption(time));
  }
  function toggleDescent(){
    if(busyRef.current)return;
    if(playing==='descent'){pause();return;}
    if(reducedMotion){
      const next=DESCENT_STOPS.find(stop=>stop.time>descent);
      jumpDescent(next?.time??0);return;
    }
    if(descent===TITAN_DESCENT_SECONDS)seekDescent(0);
    setPlay('descent');
  }
  function toggleRain(){
    if(busyRef.current)return;
    if(playing==='rain'){pause();return;}
    if(reducedMotion){
      const next=RAIN_STOPS.find(stop=>stop.time>rain);
      jumpRain(next?.time??0);return;
    }
    if(rain>=TITAN_EVENT_SECONDS)seekRain(0);
    setPlay('rain');
  }

  useLayoutEffect(()=>{
    mounted.current=true;
    heading.current?.focus({preventScroll:true});
    return()=>{mounted.current=false;};
  },[]);

  const refreshMarkers=useEffectEvent(()=>{
    const next=renderer.current&&view==='basin'&&mode!=='text'
      ? [...new Set<TitanPointId>(ROUTE_POINTS.concat(RADAR_POINTS))].flatMap(id=>{
          const pos=renderer.current?.project(id);
          return pos?[{id,...pos}]:[];
        }):[];
    setMarkers(old=>JSON.stringify(old)===JSON.stringify(next)?old:next);
  });
  const modeChanged=useEffectEvent((next:TitanRenderMode)=>{
    setMode(next);
    if(next!=='webgl'){
      pause();
      setAnnouncement(next==='text'?'텍스트 관측으로 전환했어요. 표적 목록과 상대 신호 표에서 계속할 수 있어요.':'간소화 보기로 전환했어요. 현재 관측을 계속할 수 있어요.');
    }
  });
  useLayoutEffect(()=>{
    if(!host.current)return;
    const instance=createTitanRainRenderer(host.current, {
      forceFallback,
      onMode:modeChanged,
      onLayout:refreshMarkers,
    });
    renderer.current=instance;
    setMode(instance.mode);
    return()=>{renderer.current=null;instance.dispose();};
  },[forceFallback]);
  useLayoutEffect(()=>{
    if(view==='earth' || journalOpen)return;
    renderer.current?.render({
      view,
      descentTimeSec:descent,
      eventTimeSec:view==='basin'?TITAN_COMPARE_TIME:rain,
      channel:view==='basin'?channel:'optical',
      playing:playing!=='none',
      selected,
      tracedPath:channel==='optical'&&view==='basin'?existingPath:[],
    });
    refreshMarkers();
  },[view,descent,rain,channel,playing,mode,selected,existingPath,journalOpen]);

  useEffect(()=>{
    if(playing==='none'||journalOpen)return;
    let frame=0;
    let last:number|null=null;
    const tick=(now:number)=>{
      if(document.hidden||playback.current!==playing){pause();return;}
      const elapsed=last===null?0:Math.max(0,Math.min(.1,(now-last)/1000));
      last=now;
      if(playing==='descent'){
        const next=clampTime(clocks.current.descent+elapsed,TITAN_DESCENT_SECONDS);
        seekDescent(next);
        if(next===TITAN_DESCENT_SECONDS){pause();return;}
      }else{
        const next=clampTime(clocks.current.rain+elapsed,TITAN_EVENT_SECONDS);
        seekRain(next);
        if(next===TITAN_EVENT_SECONDS){pause();return;}
      }
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(frame);
  },[playing,journalOpen]);
  useEffect(()=>{
    function hidden(){if(document.hidden)pause();}
    document.addEventListener('visibilitychange',hidden);
    return()=>document.removeEventListener('visibilitychange',hidden);
  },[]);
  useEffect(()=>{if(reducedMotion)pause();},[reducedMotion]);

  function openBasin(){
    if(busyRef.current)return;
    pause();
    if(view==='descent'||view==='shore')setAfterBasin(view);
    setView('basin');
    if(!visitedBasin.current)setChannel('optical');
    visitedBasin.current=true;
    setNotice('');
    setComposition(false);
  }
  function openEarth(){
    if(view==='earth'||busyRef.current)return;
    pause();
    setAfterEarth(view);
    setComposition(false);
    setView('earth');
    setStep('evaporation');
  }
  function back(){
    if(busyRef.current)return;
    pause();
    if(composition){closeComposition();return;}
    if(view==='earth')setView(afterEarth);
    else if(view==='basin')setView(afterBasin);
    else jumpDescent(0);
    setNotice('');
  }
  function exit(){
    if(busyRef.current)return;
    pause();onExit();
  }
  function journal(){
    if(!bothStored||busyRef.current)return;
    onJournal(comparisonId);
  }
  function changeChannel(next:Channel){
    if(busyRef.current)return;
    setChannel(next);setNotice('');
  }

  function point(id:TitanPointId){
    if(busyRef.current||view!=='basin')return;
    if(channel==='radar'){
      if(id!=='lake'&&id!=='upland'){
        message('호수 안쪽과 거친 고지를 각각 선택하세요.');return;
      }
      setSelected(id);
      if(!currentPair.radar)setRadar(old=>old.includes(id)?old:[...old,id]);
      message(pointName(id)+' · 상대 반사 신호 '+samples[id].toFixed(2));
      return;
    }
    if(currentPair.optical)return;
    const next=path.length;
    const valid=next===0?(id==='headWest'||id==='headEast'):id===['','junction','mouth','lake'][next];
    if(!valid){
      const target=next===0?'왼쪽 또는 오른쪽 상류에서 시작하세요.':next===1?'두 지류가 만나는 합류점을 먼저 찾아보세요.':next===2?'본류와 호안이 닿는 하구를 찾아보세요.':next===3?'호수 안쪽을 찾아보세요.':'경로를 모두 찾았어요.';
      message(target);return;
    }
    setSelected(id);
    setPath([...path,id]);
    message(pointName(id)+' · '+(next===3?'호수까지 물길을 모두 찾았어요.':'다음 지점을 찾아보세요.'));
  }
  function pointOnScene(event:MouseEvent<HTMLDivElement>){
    if(view!=='basin'||mode==='text')return;
    const id=renderer.current?.hitTest(event.clientX,event.clientY);
    if(id)point(id);
    else if(channel==='radar')message('호안 경계의 신호는 여러 표면이 섞일 수 있어요. 호수 안쪽 또는 거친 고지를 선택하세요.');
  }
  function pointFromMarker(event:MouseEvent<HTMLButtonElement>,id:TitanPointId){
    event.stopPropagation();
    if(event.detail===0){point(id);return;}
    const box=host.current;
    const rect=box?.getBoundingClientRect();
    if(!box||!rect){point(id);return;}
    const left=rect.left+box.clientLeft, top=rect.top+box.clientTop;
    const allowed=channel==='optical'?ROUTE_POINTS:RADAR_POINTS;
    const nearest=markers.filter(p=>(allowed as readonly TitanPointId[]).includes(p.id)&&Math.hypot(p.x-(event.clientX-left),p.y-(event.clientY-top))<=28)
      .sort((a,b)=>Math.hypot(a.x-(event.clientX-left),a.y-(event.clientY-top))-Math.hypot(b.x-(event.clientX-left),b.y-(event.clientY-top)))[0];
    point(nearest?.id??id);
  }

  // The activated button is disabled while saving. Move only that focus before
  // the browser drops it to the document body; another active control keeps focus.
  function retainActionFocus(testId:string){
    const active=document.activeElement;
    if(active?.getAttribute('data-testid')===testId)heading.current?.focus({preventScroll:true});
  }
  async function runSave(target:Channel){
    if(currentPair[target]||busyRef.current||view!=='basin'||channel!==target)return;
    const common={comparisonId,modelVersion:TITAN_MODEL_VERSION,terrainId:TITAN_TERRAIN_ID,cameraPreset:TITAN_CAMERA_PRESET,eventTimeSec:TITAN_COMPARE_TIME,renderMode:mode} as const;
    let data:TitanRainMeasurement;
    if(target==='optical'){
      if(!isTitanPath(path))return;
      data={...common,channel:'optical',tracedPath:path};
    }else{
      if(!RADAR_POINTS.every(id=>radar.includes(id)))return;
      data={...common,channel:'radar',samples,scale:'relative-return-0-1'};
    }
    if(!isTitanRainMeasurement(data))return;
    retainActionFocus('titan-save-'+target);
    busyRef.current=true;setBusy(true);pause();
    message('관측일지에 저장 중…');
    try {
      const outcome=await onSave(data,titanRecordId(comparisonId,target));
      if(!mounted.current)return;
      setLocal(previous=>({...previous,[target]:{data,persistent:outcome.persistent,linked:false}}));
      message(outcome.persistent?'일지에 저장했어요.':'이번 수업 동안만 보관. 저장을 다시 시도할 수 있어요.');
    }catch{
      if(mounted.current)message('저장하지 못했어요. 같은 관측으로 다시 저장해 주세요.');
    }finally{
      busyRef.current=false;
      if(mounted.current)setBusy(false);
    }
  }
  async function retry(target:Channel){
    const previous=currentPair[target];
    if(!previous||previous.persistent||busyRef.current)return;
    retainActionFocus('titan-retry-'+target);
    busyRef.current=true;setBusy(true);
    try{
      const saved=await onRetry(titanRecordId(comparisonId,target));
      if(!mounted.current)return;
      setLocal(old=>({...old,[target]:{...previous,persistent:saved.persistent}}));
      message(saved.persistent?'일지에 저장했어요.':'이번 수업 동안만 보관. 저장을 다시 시도할 수 있어요.');
    }catch{if(mounted.current)message('저장하지 못했어요. 다시 시도해 주세요.');}
    finally{busyRef.current=false;if(mounted.current)setBusy(false);}
  }
  async function link(){
    const previous=currentPair.radar;
    if(!previous||previous.linked||busyRef.current)return;
    retainActionFocus('titan-link');
    busyRef.current=true;setBusy(true);
    try{
      const saved=await onLink(titanRecordId(comparisonId,'radar'),COMPOSITION);
      if(!mounted.current)return;
      setLocal(old=>({...old,radar:{...previous,persistent:saved.persistent,linked:true}}));
      message(saved.persistent?'온타리오 호수 분광 자료를 레이더 기록의 근거로 연결했어요.':'분광 자료가 이번 수업 동안 연결됐어요. 저장을 다시 시도할 수 있어요.');
    }catch{if(mounted.current)message('근거를 연결하지 못했어요. 다시 시도하세요.');}
    finally{busyRef.current=false;if(mounted.current)setBusy(false);}
  }
  function resetComparison(id?:string){
    if(busyRef.current)return;
    pause();
    if(view==='shore'||view==='descent')setAfterBasin(view);
    const prior=id?records.find(r=>titanRecord(r)?.comparisonId===id):undefined;
    visitedBasin.current=true;
    setComparisonId(id??newComparison());
    setLocal({});setPath([]);setRadar([]);setSelected(undefined);setComposition(false);
    setChannel(prior?.instrument==='optical'?'radar':'optical');
    setView('basin');
    message(id?'이전 묶음을 이어서 비교합니다.':'새 비교를 시작했어요.');
  }
  function showComposition(event: MouseEvent<HTMLButtonElement>){
    if(busyRef.current)return;
    compositionTrigger.current=event.currentTarget;
    setComposition(open => !open);
  }
  function closeComposition(){
    setComposition(false);
    requestAnimationFrame(()=>compositionTrigger.current?.focus({preventScroll:true}));
  }

  const applyResume = useEffectEvent((requested: Channel) => {
    pause();
    if(view==='descent'||view==='shore')setAfterBasin(view);
    visitedBasin.current=true;
    setView('basin');setChannel(requested);setCollapsed(false);setComposition(false);
    message(requested==='radar'?'같은 유역에서 호수와 고지의 레이더 신호를 살펴보세요.':'같은 유역에서 상류부터 호수까지 물길을 살펴보세요.');
    heading.current?.focus({preventScroll:true});
  });
  const lastResumeKey = useRef<number|undefined>(undefined);
  useLayoutEffect(()=>{
    if(!journalOpen && resumeChannel && resumeChannel.key!==lastResumeKey.current){
      lastResumeKey.current=resumeChannel.key;applyResume(resumeChannel.channel);
    }
  },[journalOpen,resumeChannel]);

  const closeInner=useEffectEvent(()=>{
    if(busyRef.current)return;
    if(composition){closeComposition();return;}
    const details=[...(dialog.current?.querySelectorAll<HTMLDetailsElement>('details[open]')??[])].filter(el=>el.getClientRects().length);
    const last=details.at(-1);
    if(last){last.open=false;last.querySelector('summary')?.focus();return;}
    if(view==='basin'||view==='earth')back();else exit();
  });
  useLayoutEffect(()=>{
    if(journalOpen)return;
    const trap=(event:KeyboardEvent)=>{
      if(!dialog.current||event.ctrlKey||event.metaKey||event.altKey||event.isComposing)return;
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeInner();return;}
      if(event.key!=='Tab')return;
      const focusable=[...dialog.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), summary, a[href]')]
        .filter(el=>el.tabIndex>=0&&!el.closest('[hidden],[inert]')&&el.getClientRects().length&&getComputedStyle(el).visibility==='visible')
        .filter(el=>{const closed=el.closest('details:not([open])');return !closed||closed.querySelector(':scope > summary')===el;});
      if(!focusable.length){event.preventDefault();heading.current?.focus();return;}
      const active=document.activeElement as HTMLElement;
      const i=focusable.indexOf(active);
      if(i<0||(!event.shiftKey&&i===focusable.length-1)||(event.shiftKey&&i===0)){
        event.preventDefault();event.stopPropagation();focusable[event.shiftKey?focusable.length-1:0].focus();
      }
    };
    document.addEventListener('keydown',trap,true);
    return()=>document.removeEventListener('keydown',trap,true);
  },[journalOpen]);
  const previousView=useRef<View>(view);
  useLayoutEffect(()=>{
    if(previousView.current!==view){
      previousView.current=view;
      setCollapsed(false);
      if(railRef.current)railRef.current.scrollTop=0;
      if(playing==='none')heading.current?.focus({preventScroll:true});
    }
  },[view,playing]);

  useLayoutEffect(()=>{
    // Channel controls, source cards and saved records may change the DOM around
    // the current focus. Keep an already focused visible control undisturbed.
    const active=document.activeElement as HTMLElement|null;
    const root=dialog.current;
    if(journalOpen||!root||!document.hasFocus())return;
    if(!active||!root.contains(active)||active.matches(':disabled')||
        active.closest('[hidden],[inert]')||!active.getClientRects().length)heading.current?.focus({preventScroll:true});
  });

  const recordStatus=(key:Channel)=>{
    const record=currentPair[key];
    return <div className="tr-record-status" data-testid={'titan-record-'+key} data-state={record?(record.persistent?'saved':'session'):'missing'}>
      <span>{key==='optical'?'A · 광학 경로':'B · 레이더 비교'}</span><strong>{record?(record.persistent?'저장됨':'이번 수업 동안만 보관'):'미기록'}</strong>
      {record&&!record.persistent&&<button type="button" data-testid={'titan-retry-'+key} disabled={busy} onClick={()=>void retry(key)}>저장 다시 시도</button>}
    </div>;
  };

  function nextAction(){
    if(view==='descent')return 'descent';
    if(view==='shore')return rain===TITAN_EVENT_SECONDS?'basin':'rain';
    if(view==='earth' || bothStored){
      if(currentPair.radar?.linked && bothStored)return 'journal';
      if(!composition)return 'source';
      if(!currentPair.radar)return 'return-radar';
      return currentPair.radar.linked ? 'return-basin':'link';
    }
    if(currentPair[channel])return channel==='optical'?'radar':'optical';
    if(channel==='radar' && existingSamples.length===2)return 'save-radar';
    if(channel==='optical' && isTitanPath(path))return 'save-optical';
    return null;
  }
  const next=nextAction();
  const primary=(action:string)=>next===action?'tr-primary':undefined;
  const viewTitle=view==='earth'?'지구와 나란히':view==='basin'?'유역 비교':view==='shore'?'호숫가':stageInfo.label;

  return <section ref={dialog} className="titan-rain-panel" role="dialog" inert={journalOpen} aria-hidden={journalOpen||undefined} aria-modal="true" aria-labelledby="titan-rain-title"
      data-testid="titan-rain-panel" data-view={view} data-channel={channel} data-render-mode={mode} data-descent-time={descent.toFixed(3)}
      data-event-time={(view==='basin'?TITAN_COMPARE_TIME:rain).toFixed(3)} data-playing={journalOpen?'none':playing} data-comparison-id={comparisonId}>
    <header className="tr-header">
      <div><h2 ref={heading} id="titan-rain-title" tabIndex={-1}>타이탄 <span> / {viewTitle}</span></h2><p>여러 지역의 관측을 한 경로로 구성한 교육용 장면입니다.</p></div>
      <span className="tr-mode">{mode==='text'?'텍스트 관측':mode==='2d'?'간소화 보기':'3D 관측'}</span>
      {onOpenJournal && <button type="button" data-testid="titan-open-journal" disabled={busy} onClick={()=>onOpenJournal(comparisonId)}>관측일지</button>}
      {onOpenRulebook&&<button type="button" data-rulebook-entry data-testid="titan-rulebook-open" aria-haspopup="dialog" disabled={busy} onClick={event=>onOpenRulebook(event.currentTarget)}>롤북</button>}
        <button type="button" data-testid="titan-exit" disabled={busy} onClick={exit}>{returnLabel}</button>
    </header>
    <div className={'tr-observation'+(collapsed?' tr-collapsed':'')} hidden={view==='earth'}>
      <div className={'tr-main'+(view==='basin'?' tr-basin-main':'')}>
        <div ref={host} className="tr-scene" role="group" aria-label={viewTitle+' · 타이탄 교육 재현'} data-testid="titan-scene" onClick={pointOnScene}
          {...Object.fromEntries(markers.map(m=>['data-point-'+m.id.toLowerCase(),m.x+','+m.y]))}>
          {mode==='text'&&<div className="tr-text-scene" data-testid="titan-text-scene">
            <strong>{viewTitle}</strong><p>{view==='basin'?(channel==='optical'?'두 상류는 합류점에서 만나 본류를 이루고 하구에서 호수로 이어져요.':'호수 안쪽과 거친 고지에서 반사된 신호를 비교해 보세요.'):view==='shore'?rainCaption(rain):stageInfo.caption}</p>
            {view==='basin'&&channel==='radar'&&<p>어두운 쪽은 상대 신호가 약하고, 밝은 쪽은 강해요.</p>}
          </div>}
          <div className="tr-scene-label">{view==='basin'?(channel==='optical'?'광학 · 유역 대표 장면':'교육용 합성 레이더'):viewTitle}</div>
          {view==='basin'&&mode!=='text'&&markers.filter(m=>(channel==='optical'?ROUTE_POINTS:RADAR_POINTS as readonly TitanPointId[]).includes(m.id)).map(marker=>{
            const active=channel==='optical'?existingPath.includes(marker.id):existingSamples.includes(marker.id as RadarPoint);
            return <button type="button" key={marker.id} className="tr-marker" data-testid={'titan-marker-'+marker.id}
              style={{left:marker.x,top:marker.y}} aria-label={pointName(marker.id)} title={pointName(marker.id)} aria-pressed={active} data-selected={selected===marker.id}
              onClick={event=>pointFromMarker(event,marker.id)} disabled={busy}><i/><span>{pointName(marker.id)}</span></button>;
          })}
        </div>
        {view==='descent'&&<div className="tr-caption"><strong>{stageInfo.caption}</strong><span>강하 진행 · 수업용 연출</span></div>}
        {view==='shore'&&<div className="tr-caption"><strong>{rainCaption(rain)}</strong><span>16초 교육 재현 · 실제 강수 기간과 빈도는 지역과 계절에 따라 달라요.</span></div>}
        {view==='basin'&&<div className="tr-caption">
          <strong>비 재현 12초의 대표 장면</strong>
          {channel==='radar'?<div className="tr-legend"><span>0 약함</span><i/><span>1 강함</span></div>:<span>광학과 레이더의 같은 시점</span>}
          <span className="tr-basin-status" data-testid="titan-basin-status">{notice||(channel==='optical'?'상류 하나에서 시작해 합류점, 하구, 호수를 짚어 보세요.':'호수 안쪽과 거친 고지에서 상대 신호를 비교하세요.')}</span>
        </div>}
      </div>
      <button type="button" className="tr-rail-toggle" data-testid="titan-toggle-controls" aria-controls="titan-observation-controls" aria-expanded={!collapsed} onClick={()=>setCollapsed(open=>!open)}>{collapsed?'관측 조작 펼치기':'관측 조작 접기'}</button>
      <aside ref={railRef} id="titan-observation-controls" className="tr-rail" aria-label="타이탄 관측 조작">
        {view==='descent'&&<>
          <div className="tr-range">
            <label htmlFor="tr-descent">강하 진행 <output>{descent.toFixed(1)}초</output></label>
            <input id="tr-descent" data-testid="titan-descent-time" type="range" min={0} max={TITAN_DESCENT_SECONDS} step={.1} value={descent}
              disabled={busy} onChange={event=>jumpDescent(Number(event.currentTarget.value))}/>
          </div>
          <button data-testid="titan-descent-start" className={primary('descent')} onClick={toggleDescent} disabled={busy}>{playing==='descent'?'강하 일시정지':reducedMotion?'다음 강하 지점':'안개 아래로 내려가기'}</button>
          <div className="tr-action-set" aria-label="강하 지점">
            {DESCENT_STOPS.map(stop=><button type="button" key={stop.id} data-testid={'titan-descent-'+stop.id} aria-pressed={stage===stop.id} disabled={busy} onClick={()=>jumpDescent(stop.time)}>{stop.label}</button>)}
          </div>
          {resumable&&<button type="button" data-testid="titan-resume" disabled={busy} onClick={()=>resetComparison(titanRecord(resumable)!.comparisonId)}>이어서 비교 <small>{resumable.instrument==='optical'?'A 광학 저장됨':'B 레이더 저장됨'} · {new Date(resumable.createdAt).toLocaleString('ko-KR')}</small></button>}
        </>}
        {view==='shore'&&<>
          <button className="tr-primary" data-testid="titan-rain-start" type="button" disabled={busy} onClick={toggleRain}>
            {playing==='rain'?'메테인 비 일시정지':rain===0?'메테인 비 재현':rain===TITAN_EVENT_SECONDS?'메테인 비 다시 재생':reducedMotion?'강우의 다음 시점':'메테인 비 이어서 재생'}
          </button>
          <div className="tr-range">
            <label htmlFor="tr-rain-time">강우 재현 <output>{rain.toFixed(1)}초</output></label>
            <input id="tr-rain-time" data-testid="titan-rain-time" type="range" min={0} max={TITAN_EVENT_SECONDS} step={.1} value={rain} disabled={busy}
              onChange={e=>jumpRain(Number(e.currentTarget.value))}/>
          </div>
          <div className="tr-action-set" aria-label="강우 시점">
            {RAIN_STOPS.map(stop=><button type="button" key={stop.id} data-testid={'titan-rain-'+stop.id} onClick={()=>jumpRain(stop.time)} aria-pressed={rain===stop.time} disabled={busy}>{stop.name}</button>)}
          </div>
          <button data-testid="titan-pebbles" type="button" aria-expanded={pebbles} onClick={()=>setPebbles(open=>!open)}>둥근 자갈</button>
          {pebbles&&<p className="tr-notice">대표 환경값 약 −179 °C. 물얼음이 단단한 자갈처럼 지형을 이룰 수 있어요.</p>}
          <button data-testid="titan-return-descent" type="button" disabled={busy} onClick={()=>jumpDescent(16)}>강하 경로 다시 보기</button>
        </>}
        {view==='basin'&&<>
          <div className="tr-action-set" aria-label="관측 채널">
            {(['optical','radar'] as const).map(value=><button type="button" key={value} data-testid={'titan-channel-'+value} className={primary(value)} disabled={busy}
                aria-pressed={channel===value} onClick={()=>changeChannel(value)}>{value==='optical'?'광학':'레이더'}</button>)}
          </div>
          {channel==='optical'?<>
            <p className="tr-instructions">왼쪽 또는 오른쪽 상류에서 출발해 호수까지 짚어 보세요.</p>
            <div className="tr-route" aria-label="찾은 물길">
              {['상류','합류점','하구','호수'].map((name,i)=><span key={name} className={existingPath.length>i?'tr-complete':''}>{existingPath[i]?pointName(existingPath[i]):name}</span>)}
            </div>
            <div className="tr-action-set" aria-label="물길 표적">
              {ROUTE_POINTS.map(id=><button type="button" key={id} data-testid={'titan-point-'+id} aria-pressed={existingPath.includes(id)}
                disabled={busy||Boolean(currentPair.optical)} onClick={()=>point(id)}>{pointName(id)}</button>)}
            </div>
            <button type="button" data-testid="titan-reset-path" disabled={busy||Boolean(currentPair.optical)||path.length===0}
              onClick={()=>{setPath([]);setSelected(undefined);message('물길을 처음부터 짚어 보세요.');}}>경로 다시 짚기</button>
            <button type="button" data-testid="titan-save-optical" className={primary('save-optical')} disabled={busy||Boolean(currentPair.optical)||!isTitanPath(path)}
              onClick={()=>void runSave('optical')}>광학 경로 기록</button>
          </>:<>
            <p className="tr-instructions">호수와 고지를 눌러 되돌아온 신호를 비교하세요.</p>
            <div className="tr-radar-samples">
              {RADAR_POINTS.map(id=><div key={id}>
                <button type="button" data-testid={'titan-point-'+id} disabled={busy} aria-pressed={existingSamples.includes(id)} onClick={()=>point(id)}>{pointName(id)}</button>
                <span data-testid={'titan-sample-'+id} data-value={existingSamples.includes(id)?samples[id]:undefined}>{existingSamples.includes(id)?samples[id].toFixed(2):'미측정'}</span>
                {existingSamples.includes(id)&&<div className="tr-sample-track"><i style={{width:(samples[id]*100)+'%'}}/></div>}
              </div>)}
            </div>
            <p className="tr-instructions">매끈한 호수 표면은 레이더파를 다른 방향으로 보내 신호가 약할 수 있어요. 어두운 지형의 성분은 분광 자료에서도 확인해야 해요.</p>
            <button type="button" data-testid="titan-save-radar" className={primary('save-radar')} disabled={busy||Boolean(currentPair.radar)||radar.length!==2}
              onClick={()=>void runSave('radar')}>레이더 비교 기록</button>
          </>}
          {recordStatus('optical')}{recordStatus('radar')}
          <button type="button" data-testid="titan-composition" className={primary('source')} onClick={showComposition} aria-expanded={composition} disabled={busy}>{composition ? '분광 자료 접기' : '온타리오 호수 분광 자료 보기'}</button>
          {composition&&<div className="tr-composition"><SourceCard id={COMPOSITION}/>
            <p>지금 탐사한 유역은 여러 장소의 자료로 구성한 학습 지형이에요.</p>
            <button type="button" data-testid="titan-link" className={primary('link')} disabled={busy||!currentPair.radar||currentPair.radar.linked} onClick={()=>void link()}>{currentPair.radar?.linked?'레이더 기록에 근거 연결됨':'이 자료를 레이더 기록의 근거로 연결'}</button>
            {!currentPair.radar&&<button type="button" className={primary('return-radar')} onClick={()=>{setComposition(false);changeChannel('radar');}}>레이더 관측으로 이동</button>}
            <button type="button" data-testid="titan-close-composition" disabled={busy} onClick={closeComposition}>자료 카드 닫기</button>
          </div>}
          <button type="button" data-testid="titan-journal" className={primary('journal')} disabled={busy||!bothStored} onClick={journal}>관측일지에서 결론 쓰기</button>
          <button type="button" data-testid="titan-new-comparison" disabled={busy} onClick={()=>resetComparison()}>새 비교</button>
          {resumable&&<button type="button" data-testid="titan-resume" disabled={busy} onClick={()=>resetComparison(titanRecord(resumable)!.comparisonId)}>이어서 비교 <small>{resumable.instrument==='optical'?'A 광학 저장됨':'B 레이더 저장됨'} · {new Date(resumable.createdAt).toLocaleString('ko-KR')}</small></button>}
          <button type="button" data-testid="titan-back" disabled={busy} onClick={back}>이전 강하 장면으로</button>
        </>}
        {notice&&<p className="tr-notice" data-testid="titan-notice">{notice}</p>}
        {view!=='basin'&&<button type="button" data-testid="titan-basin" className={primary('basin')} disabled={busy} onClick={openBasin}>유역 비교</button>}
        <button type="button" data-testid="titan-earth" disabled={busy} onClick={openEarth}>지구와 나란히 보기</button>
        <details className="tr-sources">
          <summary>관측과 원리의 근거</summary>
          {SOURCE_IDS.map(id=><SourceCard key={id} id={id}/>)}
        </details>
      </aside>
    </div>

    {view==='earth'&&<div className="tr-earth-view">
      <div className="tr-cycle-content">
        <div className="tr-cycle-steps" aria-label="순환 단계">{CYCLE.map(item=><button type="button" key={item.id} aria-pressed={step===item.id}
          data-testid={'titan-cycle-'+item.id} disabled={busy} onClick={()=>setStep(item.id)}>{item.name}</button>)}</div>
        <div className="tr-cycle-pair" data-testid="titan-cycle-pair" data-stage={step}>
          <CycleDiagram titan={false} step={step}/>
          <CycleDiagram titan step={step}/>
        </div>
        <p className="tr-caption">같은 단계의 이동을 비교한 도식이에요. 타이탄의 대표 표면 온도는 약 −179 °C입니다.</p>
      </div>
      <aside className="tr-rail" aria-label="지구 비교 조작">
        <p className="tr-instructions">지구와 타이탄 모두 액체가 순환해요. 어떤 물질이 순환하는지 네 단계에서 찾아보세요.</p>
        <button type="button" data-testid="titan-composition" className={primary('source')} aria-expanded={composition} disabled={busy} onClick={showComposition}>{composition ? '분광 자료 접기' : '온타리오 호수 분광 자료 보기'}</button>
        {composition&&<div className="tr-composition"><SourceCard id={COMPOSITION}/>
          <p>카시니의 가시광·적외선 분광기(VIMS)가 타이탄 남쪽의 온타리오 호수에서 에테인을 검출했어요. 지금 탐사한 유역은 여러 장소의 자료로 구성한 학습 지형이에요.</p>
          {currentPair.radar?<button type="button" data-testid="titan-link" className={primary('link')} disabled={busy||currentPair.radar.linked} onClick={()=>void link()}>{currentPair.radar.linked?'레이더 기록에 근거 연결됨':'이 자료를 레이더 기록의 근거로 연결'}</button>
            :<button type="button" data-testid="titan-basin-return" className={primary('return-radar')} disabled={busy} onClick={()=>{setComposition(false); if(afterEarth!=='basin')setAfterBasin(afterEarth);visitedBasin.current=true;setView('basin');setChannel('radar');}}>레이더 관측으로 이동</button>}
          <button type="button" data-testid="titan-close-composition" disabled={busy} onClick={closeComposition}>자료 카드 닫기</button>
        </div>}
        {notice&&<p className="tr-notice">{notice}</p>}
        {recordStatus('radar')}
        {bothStored&&<button type="button" data-testid="titan-journal" className={primary('journal')} disabled={busy} onClick={journal}>관측일지에서 결론 쓰기</button>}
        <button type="button" data-testid="titan-back" className={primary('return-basin')} disabled={busy} onClick={()=>{setComposition(false);setView(afterEarth);}}>이전 관측으로</button>
        <details className="tr-sources"><summary>순환의 관측 근거</summary><SourceCard id="titan-environment"/><SourceCard id="earth-water-cycle"/><SourceCard id="titan-rain-wetting"/></details>
      </aside>
    </div>}
    <p className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</p>
  </section>;
}
