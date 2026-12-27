import {useRef,useEffect,useState} from 'react';
import html from './panel.html?raw';
import {mountProbe} from './panel.js';
import {probeId,probeMeasurement} from './measurement';
import {saveObservation,saveConclusion} from '../journal';
import type {Settings,WorldSample,Observation} from '../types';
import type {VenusProbeState} from './flow';
import {validateMission} from '../missions';

type Props={world:WorldSample;settings:Settings;forceFallback:boolean;reduced:boolean;onExit:()=>void;onJournal?:()=>void;returnLabel:string};
export default function VenusProbeScreen(props:Props){
 const session=useRef<AbortController|null>(null);
 const [failure,setFailure]=useState(false);
 const [attempt,retry]=useState(0);
 const [busy,setBusy]=useState(false);
 const queue=useRef(Promise.resolve(true));
 useEffect(()=>()=>session.current?.abort(),[]);
 async function persist(s:VenusProbeState){
   const pair:Observation[]=[];
   let persistent=true;
   for(const data of [s.records.A,s.records.B]){
     if(!data)continue;
     const record:Observation={id:probeId(data),bodyId:'venus',instrument:'radar',featureId:'radar',createdAt:new Date().toISOString(),
       world:props.world,settings:props.settings,measurement:probeMeasurement(data),evidenceIds:[]};
     pair.push(record);
     if(!(await saveObservation(record)).persistent)persistent=false;
   }
   if(s.verdict?.ok&&s.answer!==null){
     const result=validateMission('venus-three-layers',pair,s.answer);
     if(!result.ok)throw Error(result.reason);
     const saved=await saveConclusion({id:'venus-three-layers',recordIds:result.recordIds,answer:s.answer,
       explanation:s.note.trim()||'구름 속과 땅의 온도와 기압을 비교했어요.',completed:true,updatedAt:new Date().toISOString()});
     persistent=persistent&&saved.persistent;
   }
   return persistent;
 }
 function save(s:VenusProbeState){
   setBusy(true);
   const next=queue.current.catch(()=>false).then(()=>persist(s));
   queue.current=next;
   return next.finally(()=>{if(queue.current===next)setBusy(false)});
 }
 return <section data-testid="venus-probe" aria-label="금성 탐사선 샛별호" style={{position:'absolute',inset:0,zIndex:100,background:'#05070c',color:'#eef2fa',display:'flex',flexDirection:'column'}}>
  <div style={{display:'flex',gap:6,padding:'max(4px,env(safe-area-inset-top)) 8px 4px',alignItems:'center',justifyContent:'space-between'}}>
   <button style={{minHeight:44,minWidth:44}} disabled={busy} onClick={props.onExit}>‹ {props.returnLabel}</button>
   {props.onJournal?<button style={{minHeight:44,minWidth:44}} disabled={busy} onClick={props.onJournal}>{busy?'저장 중…':'탐사 종료 후 전체 관측일지'}</button>:
     <small role="status">{busy?'저장 중…':'전체 관측일지는 장비 관측에서 열 수 있어요.'}</small>}
  </div>
  {failure?<p role="alert">탐사 화면을 불러오지 못했어요. <button onClick={()=>{setFailure(false);retry(n=>n+1)}}>다시 시도</button></p>:
   <iframe key={attempt} title="샛별호 — 구름에서 땅까지" style={{width:'100%',border:0,flex:1,minHeight:0}} srcDoc={html}
    onLoad={e=>{
      session.current?.abort();
      const sessionNow=session.current=new AbortController();
      void mountProbe(e.currentTarget.contentWindow!,{signal:sessionNow.signal,reduced:props.reduced,forceFallback:props.forceFallback,save})
       .catch(error=>{if(!sessionNow.signal.aborted){console.error(error);sessionNow.abort();setFailure(true)}});
    }}/>}
 </section>;
}
