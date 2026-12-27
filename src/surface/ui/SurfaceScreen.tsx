import { useEffect, useRef, useState } from 'react';
import { BODY_BY_ID, DEFAULT_SETTINGS } from '../../exploration/catalog';
import type { Settings, WorldSample } from '../../exploration/types';
import JezeroDrive from './JezeroDrive';
import SurfaceList, { type Filters } from './SurfaceList';
import Expedition from './Expedition';
import Landing from './Landing';
import { getSurfaceCard } from '../cards';

import { matchesGasHandoff, returnToOrigin, type LandingOrigin, type GasLandingHandoff } from './probe-handoff';
import { loadVenus } from '../../exploration/venus-probe/load';
type Probe = Awaited<ReturnType<typeof loadVenus>>['default'];

type Props = {
  destination: string;
  arrival?: boolean;
  landingSurface?: import('../../landing/remaster/contracts').SurfaceArrival;
  landingProbe?: GasLandingHandoff;
  landingOrigin?: LandingOrigin;
  world?: WorldSample;
  settings?: Settings;
  onBack: () => void;
  onProbeJournal?: () => void;
  onBegin?: () => WorldSample;
  reduced: boolean;
  forceLightweight: boolean;
};

/** A list entry may point somewhere other than the pilot's target. Never
 * attach a Moon flight sample to a Jezero observation or vice versa. */
function localWorld(bodyId:string, original?:WorldSample):WorldSample {
  if (original?.bodyId===bodyId) return original;
  return {bodyId, featureId:null, ship:[0,0,0], camera:[0,0,0], center:[0,0,0], sun:[0,0,0],
    surfaceDistance:0, radius:BODY_BY_ID[bodyId]?.radius ?? (getSurfaceCard(bodyId)?.radiusM ?? 0) * (BODY_BY_ID.earth.radius / 6371000), time:0, aimed:false, visible:true,
    mode:1, region:'surface', available:true, viewKind:'fixed'};
}

export default function SurfaceScreen({destination,arrival=false,landingSurface,landingProbe,landingOrigin,world,settings=DEFAULT_SETTINGS,onBack,onBegin,onProbeJournal,reduced,forceLightweight}:Props) {
  const [place,setPlace] = useState((arrival||landingSurface) && destination==='mars' ? 'mars-lab' : destination);
  const [landing,setLanding] = useState(arrival && destination!=='venus' && destination!=='moon' && destination!=='list');
  const [landed,setLanded] = useState(false);
  const [filters,setFilters]=useState<Filters>({vehicle:'',search:''});
  const [probe,setProbe]=useState(arrival && destination==='venus');
  const [Venus,setVenus]=useState<Probe|null>(null);
  const [failed,setFailed]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    if (!probe || Venus) return;
    let live=true;
    setFailed(false);
    void loadVenus().then(module=>{if(live)setVenus(()=>module.default);})
      .catch(()=>{if(live)setFailed(true);});
    return ()=>{live=false;};
  },[probe,attempt,Venus]);
  const lastPlace=useRef('');
  useEffect(()=>{
    if(place!=='list'||!lastPlace.current)return;
    const frame=requestAnimationFrame(()=>{
      const row=document.querySelector<HTMLElement>('[data-testid="surface-place-'+lastPlace.current+'"]');
      row?.focus();
    });
    return ()=>cancelAnimationFrame(frame);
  },[place]);
  function leave() {
    if(destination==='list' && place!=='list') {
      lastPlace.current=place;
      setPlace('list');
      setLanding(false);setLanded(false);
    } else onBack();
  }
  const returnLabel=destination==='list'?'목록으로':returnToOrigin(landingOrigin??landingProbe?.origin);
  if(landingSurface && (landingProbe || landingSurface.ground?.bodyId!==(place==='mars-lab'?'mars':place) ||
    landingSurface.origin!==landingOrigin || !getSurfaceCard(landingSurface.ground.bodyId)?.sites.some(s=>s.id===landingSurface.ground.siteId))) {
    return <section className="exploration-surface-loading" role="alert">착륙 지점이 탐사 목적지와 달라요.<button onClick={onBack}>{returnLabel}</button></section>;
  }
  if(place==='list') return <SurfaceList initialFilters={filters} onExit={onBack}
    onSelect={(id,next)=>{setFilters(next);setPlace(id);}}/>;
  if(place==='mars' && import.meta.env.VITE_MARS_SURFACE_ENABLED!=='0') {
    return <JezeroDrive returnLabel={returnLabel} world={localWorld('mars',world)} settings={settings} onBegin={destination==='mars'?onBegin:undefined}
      onBack={leave} forceLightweight={forceLightweight}/>;
  }
  const bodyId=place==='mars-lab'?'mars':place;
  if(!getSurfaceCard(bodyId) || place==='mars')return <section className="exploration-surface-loading">
    <p role="status">지금은 이 탐사 장소를 열 수 없어요.</p><button onClick={leave}>돌아가기</button></section>;
  if(probe && bodyId==='venus') {
    if (!Venus) return <section className="exploration-surface-loading">
      <p role="status">{failed?'샛별호를 열지 못했어요.':'샛별호를 준비하고 있어요.'}</p>
      {failed&&<button onClick={()=>retry(n=>n+1)}>다시 시도</button>}
      <button onClick={()=>arrival?leave():setProbe(false)}>취소</button>
    </section>;
    return <Venus world={localWorld('venus',world)} settings={settings} reduced={reduced} forceFallback={forceLightweight}
      onExit={()=>arrival?leave():setProbe(false)} onJournal={onProbeJournal} returnLabel={arrival?returnLabel:"금성 탐사로 돌아가기"}/>;
  }
  if(landing) return <Landing key={place} bodyId={bodyId} returnLabel={returnLabel} onExit={leave}
    reduced={reduced} forceFallback={forceLightweight} onStart={()=>{setLanding(false);setLanded(true);}}
    extra={bodyId==='mars'&&import.meta.env.VITE_MARS_SURFACE_ENABLED!=='0'?<button onClick={()=>{setLanding(false);setPlace('mars');}}>퍼서비어런스 운전 수업 열기</button>:undefined}/>;
  return <Expedition landingSurface={landingSurface} autoStart={landed} returnLabel={returnLabel} key={place} bodyId={bodyId} onExit={leave} reduced={reduced} largeText={false}
    forceFallback={forceLightweight} landingProbe={matchesGasHandoff(landingProbe,bodyId) ? landingProbe : undefined} onVenus={()=>setProbe(true)} onLanding={(destination==='list'||landingSurface) && bodyId!=='moon' && bodyId!=='venus' ? ()=>setLanding(true):undefined}/>;
}
