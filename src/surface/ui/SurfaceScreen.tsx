import { useEffect, useRef, useState } from 'react';
import { BODY_BY_ID, DEFAULT_SETTINGS } from '../../exploration/catalog';
import type { Settings, WorldSample } from '../../exploration/types';
import JezeroDrive from './JezeroDrive';
import SurfaceList, { type Filters } from './SurfaceList';
import Expedition from './Expedition';
import { getSurfaceCard } from '../cards';

import type { LandingCard } from '../../landing/landing-journal';
import { loadVenus } from '../../exploration/venus-probe/load';
type Probe = Awaited<ReturnType<typeof loadVenus>>['default'];

type Props = {
  destination: string;
  landingProbe?: {card:LandingCard; kind:'gas-probe'; state?:{elapsed:number; speed:number; usedAuto:boolean; rescues:number}};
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

export default function SurfaceScreen({destination,landingProbe,world,settings=DEFAULT_SETTINGS,onBack,onBegin,onProbeJournal,reduced,forceLightweight}:Props) {
  const [place,setPlace] = useState(destination);
  const [filters,setFilters]=useState<Filters>({vehicle:'',search:''});
  const [probe,setProbe]=useState(false);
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
    } else onBack();
  }
  const returnLabel=destination==='list'?'목록으로':'우주선으로 복귀';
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
      <button onClick={()=>setProbe(false)}>취소</button>
    </section>;
    return <Venus world={localWorld('venus',world)} settings={settings} reduced={reduced} forceFallback={forceLightweight}
      onExit={()=>setProbe(false)} onJournal={onProbeJournal} returnLabel="금성 탐사로 돌아가기"/>;
  }
  return <Expedition returnLabel={returnLabel} key={place} bodyId={bodyId} onExit={leave} reduced={reduced} largeText={false}
    forceFallback={forceLightweight} landingProbe={landingProbe?.card.id===bodyId ? landingProbe : undefined} onVenus={()=>setProbe(true)}/>;
}
