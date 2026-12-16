import { useEffect, useRef, useState } from 'react';
import { SURFACE_CARDS, VEHICLE_LABELS, type VehicleKind } from '../cards';
import { loadProgress } from './persistence';
import { Planet } from './Chrome';
import './expedition.css';

const places = SURFACE_CARDS.flatMap(card => card.sites.map((site,index) => ({
  card, site, id: card.bodyId==='mars' && index>0 ? 'mars-lab' : card.bodyId,
})));
const filters = ['wheeled','hopper','rotor','lander','probe'] as const;
export type Filters = {vehicle:VehicleKind|''; search:string};
type Props = { initialFilters:Filters; onSelect:(bodyId:string,filters:Filters)=>void; onExit:()=>void };
export default function SurfaceList({onSelect,onExit,initialFilters}:Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [vehicle,setVehicle] = useState<VehicleKind | ''>(initialFilters.vehicle);
  const [search,setSearch] = useState(initialFilters.search);
  const [progress,setProgress] = useState<Record<string,number>>({});
  const [warning,setWarning] = useState('');
  useEffect(()=>{
    const dialog=ref.current!;
    let live=true;
    dialog.showModal();
    loadProgress().then(value=>{if(live)setProgress(value);})
      .catch(()=>{if(live)setWarning('저장된 진행 상황을 읽지 못했어요. 탐사는 시작할 수 있어요.');});
    return ()=>{live=false;dialog.close();};
  },[]);
  const query = search.trim().toLowerCase().replace(/\s+/g,'');
  const visible = places.filter(({card,site,id})=>
    (!vehicle || card.families[0]===vehicle)
    && [id,card.name,card.shortName,site.name,VEHICLE_LABELS[card.families[0]]].join('').toLowerCase().replace(/\s+/g,'').includes(query));
  return <dialog ref={ref} className="sx-app sx-atlas" data-testid="surface-list" aria-label="표면 탐사 목록"
    onCancel={event=>{event.preventDefault();onExit();}}
    onKeyDown={event=>event.stopPropagation()} onKeyUp={event=>event.stopPropagation()}>
    <div className="sx-atlas-inner">
      <header className="sx-header">
        <div><small className="sx-label">탐사 비행 / 목적지 선택</small><h1>표면 탐사 목록</h1></div>
        <button type="button" data-testid="surface-return" onClick={onExit}>‹ 돌아가기</button>
      </header>
      <div className="sx-filters">
        <label><span className="sx-sr">천체 또는 착륙지 검색</span><input type="search" placeholder="천체 또는 착륙지 검색" value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <label><span className="sx-sr">기본 탐사선</span><select value={vehicle} onChange={e=>setVehicle(e.target.value as VehicleKind|'')}>
          <option value="">모든 탐사선</option>
          {filters.map(id=><option key={id} value={id}>{VEHICLE_LABELS[id]}</option>)}
        </select></label>
        <span role="status">{visible.length} / {places.length}곳</span>
      </div>
      {warning && <p role="status">{warning}</p>}
      <div className="sx-places">
        {visible.map(({card,site,id})=>{
          const count = Math.min(3,progress[id]??0);
          const disabled = id==='mars' && import.meta.env.VITE_MARS_SURFACE_ENABLED==='0';
          return <button type="button" key={id} data-testid={'surface-place-'+id} className="sx-place" disabled={disabled}
            onClick={()=>onSelect(id,{search,vehicle})}>
            <Planet card={card}/>
            <span className="sx-place-name">
              <strong>{card.name}{id==='mars-lab'?' 실험장':''}</strong>
              <span>{site.name}</span>
              {!site.visited && <small className="sx-warn">{card.families[0]==='probe'?'고체 표면 없음':'아직 아무도 내려앉지 않은 곳'}</small>}
            </span>
            <span className="sx-kind">{id==='mars'?'퍼서비어런스':VEHICLE_LABELS[card.families[0]]}</span>
            <span className="sx-progress"><span>{disabled?'준비 중':count===3?'완료':'열림'}</span>
              <span aria-label={'과제 '+count+'개 완료, 총 3개'}><span className="sx-steps" aria-hidden="true">{[1,2,3].map(i=><i key={i} data-filled={i<=count}/>)}</span>{count}/3</span>
            </span>
            <span aria-hidden="true" className="sx-chevron">›</span>
          </button>;
        })}
        {!visible.length && <div className="sx-empty"><p>일치하는 탐사 장소가 없어요.</p>
          <button onClick={()=>{setSearch('');setVehicle('');}}>전체 목록 보기</button></div>}
      </div>
    </div>
  </dialog>;
}
