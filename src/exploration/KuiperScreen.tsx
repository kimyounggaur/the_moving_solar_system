import { loadRulebook } from './load-rulebook';
import { useState,useEffect,useRef } from 'react';
import * as THREE from 'three';
import { distribution, NEPTUNE, auToU, plutoLine, arrokothPoint, evidencePair } from '../kuiper-data.js';
import { ASSET,ArrokothCamera, type GeometryEvidence } from './kuiper-render';
import { DEFAULT_SETTINGS } from './catalog';
import { listObservations,listConclusions,saveObservation,saveConclusion,isSessionObservation,isSessionConclusion,retryObservation, type MissionConclusion } from './journal';
import type { Observation } from './types';
import './kuiper.css';
type View='end'|'side';
type Screen='map'|'observe'|'journal'|'resonance'|'gallery';
const files=['rock-dark-rubble','rock-fractured-ice','rock-layered-fragment','rock-reddish-organic','dust-cloud','dust-stream'];
const names=['어두운 암석','깨진 얼음','층상 조각','적갈색 유기물 암석','먼지 구름','먼지 띠'];
const label=(v:View)=>v==='end'?'끝에서 촬영':'옆에서 촬영';
export function arrokothPhotoLabel(r:Observation) {
  const evidence=r.measurement.arrokoth;
  return evidence?.navigationMode==='continuous-flight'?(evidence.travelMode==='warp'?'워프 후 직접 비행 · 교육용 확대 모형':'직접 비행 · 교육용 확대 모형'):
    evidence?.captureMode==='webgl'?'3D 모형 촬영':'고정 관측점 · 모형 이미지';
}
export type KuiperFlightJournal = {
  photoIds: readonly string[];
  travelMode?: 'direct' | 'warp';
  completed?: boolean;
  persistent?: boolean;
  onConclusion: (recordIds: readonly string[], persistent: boolean)=>boolean|void;
  onRecordRetry: (observation: Observation, persistent: boolean)=>void;
};
function Photo({blob,alt}:{blob:Blob;alt:string}){const [url,setUrl]=useState('');useEffect(()=>{const u=URL.createObjectURL(blob);setUrl(u);return()=>URL.revokeObjectURL(u);},[blob]);return <img src={url} alt={alt}/>;}
function MapChart({side,pluto,low}:{side:boolean;pluto:boolean;low:boolean}){
  const ref=useRef<HTMLDivElement>(null),gl=useRef<HTMLCanvasElement>(null),overlay=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{const host=ref.current!,c=overlay.current!,g=gl.current!;let renderer:THREE.WebGLRenderer|undefined,geo:THREE.BufferGeometry|undefined,mat:THREE.PointsMaterial|undefined;const points=distribution(low?400:1200);let scene:THREE.Scene|undefined;let camera:THREE.OrthographicCamera|undefined;
    try{renderer=new THREE.WebGLRenderer({canvas:g,alpha:true,antialias:true});scene=new THREE.Scene();geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));mat=new THREE.PointsMaterial({color:0x9bbad1,size:2.2,sizeAttenuation:false,transparent:true,opacity:.65});scene.add(new THREE.Points(geo,mat));camera=new THREE.OrthographicCamera();}catch{renderer=undefined;}
    function draw(){const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;const dpr=Math.min(devicePixelRatio,2),s=Math.min(w,h)/(2*auToU(53)),ctx=c.getContext('2d')!;c.width=w*dpr;c.height=h*dpr;ctx.scale(dpr,dpr);
      const xy=([x,y,z]:number[])=>[w/2+x*s,h/2+(side?-y:z)*s];const line=(p:number[][],color:string)=>{ctx.strokeStyle=color;ctx.lineWidth=1.3;ctx.beginPath();p.forEach((v,i)=>{const [x,y]=xy(v);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();};
      if(renderer&&camera&&scene){renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);camera.left=-w/(2*s);camera.right=w/(2*s);camera.top=h/(2*s);camera.bottom=-h/(2*s);camera.near=.1;camera.far=300;camera.position.set(0,side?0:100,side?100:0);camera.up.set(0,side?1:0,side?0:-1);camera.lookAt(0,0,0);camera.updateProjectionMatrix();renderer.render(scene,camera);}else{ctx.fillStyle='#8299ba';for(const p of points){const [x,y]=xy(p);ctx.fillRect(x,y,1.6,1.6);}}
      line(Array.from({length:257},(_,i)=>[NEPTUNE*Math.cos(i/256*Math.PI*2),0,NEPTUNE*Math.sin(i/256*Math.PI*2)]),'#61d7f2');if(pluto)line(plutoLine(),'#e2b58a');
      const mark=(p:number[],t:string,color:string)=>{const [x,y]=xy(p);ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill();ctx.font='13px system-ui';ctx.fillText(t,Math.min(w-93,x+8),Math.max(15,y-8));};mark([0,0,0],'태양','#ffd783');mark([NEPTUNE,0,0],'해왕성 궤도','#61d7f2');if(pluto)mark(plutoLine()[35],'명왕성 궤도','#e2b58a');mark(arrokothPoint,'아로코스','#ffc0b6');
    }
    const loss=(e:Event)=>{e.preventDefault();renderer?.dispose();renderer=undefined;draw();};g.addEventListener('webglcontextlost',loss);const observer=new ResizeObserver(draw);observer.observe(host);draw();return()=>{observer.disconnect();g.removeEventListener('webglcontextlost',loss);geo?.dispose();mat?.dispose();renderer?.dispose();renderer?.forceContextLoss();};
  },[side,pluto,low]);return <div className="kuiper-chart" ref={ref} role="img" aria-label={side?'카이퍼 벨트 옆면 분포':'카이퍼 벨트 위에서 본 분포'}><canvas ref={gl}/><canvas ref={overlay}/></div>;
}
export function KuiperScreen({onBack,canObserve=true,initialObserve=false,initialView='end',initialJournal=false,onFlightTarget,kuiperFlight}:{
 onBack:()=>void;canObserve?:boolean;initialObserve?:boolean;initialView?:View;initialJournal?:boolean;
 onFlightTarget?:()=>void;kuiperFlight?:KuiperFlightJournal;
}){
 const [screen,setScreen]=useState<Screen>(initialJournal?'journal':initialObserve?'observe':'map'),[side,setSide]=useState(false),[pluto,setPluto]=useState(true),[low,setLow]=useState(()=>matchMedia('(max-width:600px)').matches);
 const [fixed,setFixed]=useState(false),[view,setView]=useState<View>(initialView),[angle,setAngle]=useState(initialView==='end'?0:90),[elev,setElev]=useState(0),[zoom,setZoom]=useState(1.45),[ready,setReady]=useState(false),[valid,setValid]=useState(false),[notice,setNotice]=useState(''),[pending,setPending]=useState<Observation|null>(null),[busy,setBusy]=useState(false),[records,setRecords]=useState<Observation[]>([]),[picks,setPicks]=useState<string[]>([]),[answer,setAnswer]=useState(-1),[explanation,setExplanation]=useState(''),[done,setDone]=useState(false),[steps,setSteps]=useState(0),[playing,setPlaying]=useState(false),[sound,setSound]=useState(false),[gallery,setGallery]=useState(0),[mode,setMode]=useState(1),[resAnswer,setResAnswer]=useState(-1);
 const [conclusion,setConclusion]=useState<MissionConclusion|null>(null);
 const [voyageCompleted,setVoyageCompleted]=useState(kuiperFlight?.completed ?? false);
 const [voyagePersistent,setVoyagePersistent]=useState(kuiperFlight?.persistent ?? false);
 const heading=useRef<HTMLHeadingElement>(null);
 const [guideOpen,setGuideOpen]=useState(false);
 const guidePending=useRef(false),guideClose=useRef<(()=>void)|null>(null);
 useEffect(()=>{heading.current?.focus({preventScroll:true});},[screen]);
 const canvas=useRef<HTMLCanvasElement>(null),viewer=useRef<ArrokothCamera|null>(null),audio=useRef<AudioContext|null>(null),live=useRef(true),lock=useRef(false),epoch=useRef(0);
 const refresh=async()=>{
   const [observations,conclusions]=await Promise.all([listObservations(),listConclusions()]);
   if(!live.current)return;
   const entries=observations.filter(x=>x.bodyId==='arrokoth'&&x.photo?.size&&x.measurement.arrokoth?.modelVersion==='arrokoth-v1');
   setRecords(entries);
   const stored=conclusions.find(x=>x.id==='arrokoth-shape') ?? null;
   setConclusion(stored);
   setDone(Boolean(stored?.completed));
   if(stored?.completed){setAnswer(stored.answer);setExplanation(stored.explanation);}
   const candidates=kuiperFlight?entries.filter(r=>kuiperFlight.photoIds.includes(r.id)):entries;
   setPicks(prev=>prev.length===2?prev:[candidates.find(r=>r.measurement.arrokoth?.view==='end')?.id,candidates.find(r=>r.measurement.arrokoth?.view==='side')?.id].filter((x):x is string=>Boolean(x)));
 };
 useEffect(()=>{live.current=true;void refresh();return()=>{live.current=false;guideClose.current?.();audio.current?.close().catch(()=>{});};},[]);
 useEffect(()=>{if(screen!=='observe'&&screen!=='gallery')return;setReady(false);setValid(false);if(fixed&&screen==='observe'){setReady(true);setValid(true);return;}let v:ArrokothCamera|undefined;try{v=new ArrokothCamera(canvas.current!,()=>{setFixed(true);setNotice('WebGL 연결이 끊겨 고정 관측점으로 전환했어요.');});viewer.current=v;v.angle=angle;v.elevation=elev;v.zoom=zoom;v.mode=mode;v.load(screen==='gallery'?files[gallery]+'.glb':low?'arrokoth-low.glb':'arrokoth-high.glb').then(()=>{if(v?.alive){setReady(true);setValid(Boolean(v.evidence()));}}).catch(()=>{if(v?.alive){setFixed(true);setNotice('모형을 불러오지 못했어요. 고정 관측점으로 계속할 수 있어요.');}});}catch{setFixed(true);setReady(true);setValid(true);}return()=>{v?.dispose();if(viewer.current===v)viewer.current=null;};},[screen,fixed,low,gallery]);
 useEffect(()=>{const v=viewer.current;if(!v)return;v.angle=angle;v.elevation=elev;v.zoom=zoom;void v.setMode(mode);setValid(Boolean(v.evidence()));},[angle,elev,zoom,ready,mode]);
 async function openGuide(trigger:HTMLButtonElement){
   if(lock.current||guidePending.current)return;
   guidePending.current=true;
   setPlaying(false);
   setGuideOpen(true);
   const resume=()=>{
     guidePending.current=false;
     guideClose.current=null;
     if(live.current)setGuideOpen(false);
   };
   try{
     const {openRulebook,closeRulebook}=await loadRulebook();
     if(!live.current){resume();return;}
     if(openRulebook({returnFocus:trigger,onClose:resume,sectionId:'kuiper-navigation'}))guideClose.current=closeRulebook;
     else resume();
   }catch{
     resume();
     if(live.current)setNotice('롤북을 준비하지 못했어요. 다시 눌러 주세요.');
   }
 }
 const preset=(v:View)=>{setMode(1);setView(v);setAngle(v==='end'?0:90);setElev(0);setZoom(1.45);setNotice('');};
 function go(s:Screen){if(lock.current)return;if(pending&&!confirm('저장하지 않은 사진을 버릴까요?'))return;setPending(null);setNotice('');setPlaying(false);epoch.current++;setScreen(s);if(s==='journal')void refresh();}
 const back=()=>{if(lock.current)return;if(screen==='map'||initialJournal){onBack();return;}go('map');};
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(guidePending.current)return;if(screen==='observe'&&!fixed&&!pending&&!lock.current&&e.target instanceof HTMLElement&&!e.target.closest('input,textarea,select,button')&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();if(e.key==='ArrowRight'||e.key==='ArrowLeft')setAngle(x=>(x+(e.key==='ArrowRight'?5:355))%360);else setElev(x=>Math.max(-70,Math.min(70,x+(e.key==='ArrowUp'?5:-5))));return;}if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();back();}};window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true);});
 async function capture(){if(lock.current||!ready||pending)return;if(mode!==1&&!fixed){setMode(1);setNotice('광학 시야로 돌아왔어요. 다시 촬영하세요.');return;}lock.current=true;setBusy(true);const tick=epoch.current;try{
   let photo:Blob,e:GeometryEvidence,hash:string|undefined;
   if(fixed){const m=await fetch(ASSET+'metadata/arrokoth.json').then(r=>{if(!r.ok)throw Error();return r.json();});const d=m.staticObservations['arrokoth_'+view];const response=await fetch(ASSET+d.file);if(!response.ok)throw Error();photo=await response.blob();hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await photo.arrayBuffer()))).map(x=>x.toString(16).padStart(2,'0')).join('');if(hash!==d.sha256||!d.frameValid)throw Error();e={view,axisAlignment:d.q,centerSeparationOverWidth:d.projectedCenterGapOverSilhouetteWidth,frameValid:d.frameValid,cameraPosition:d.cameraPosition,frameRatio:d.silhouetteSizeRatio,margins:d.safetyMarginsPx.map((x:number,i:number)=>x/d.size[i%2])};}
   else {const captured=await viewer.current?.capture();if(!captured)throw Error();photo=captured.photo;e=captured.evidence;}
   if(!live.current||tick!==epoch.current)return;const pos=e.cameraPosition as [number,number,number];const id=crypto.randomUUID();setPending({id,createdAt:new Date().toISOString(),bodyId:'arrokoth',featureId:'arrokoth_'+e.view,instrument:'optical',world:{bodyId:'arrokoth',featureId:'arrokoth_'+e.view,ship:pos,camera:pos,center:[0,0,0],sun:[2,3,4],surfaceDistance:Math.hypot(...pos)-.5,radius:.5,time:performance.now()/1000,aimed:true,visible:true,mode:1,region:e.view,available:true,viewKind:fixed?'fixed':'flight'},settings:{...DEFAULT_SETTINGS,zoom},measurement:{title:label(e.view),kind:'education_model',summary:fixed?'고정 관측점 · 모형 이미지':'3D 모형 촬영',unit:'',labels:[],values:[],sourceIds:['arrokoth-nh'],details:[{label:'방향',value:label(e.view)}],scenario:'arrokoth-shape-v1',quality:'valid',arrokoth:{...e,modelVersion:'arrokoth-v1',captureMode:fixed?'preset-image':'webgl',imageSha256:hash}},photo,evidenceIds:[]});
   }catch{setNotice('유효한 사진을 얻지 못했어요. 관측점과 구도를 확인하고 다시 촬영하세요.');}finally{lock.current=false;setBusy(false);}}
 async function save(){if(!pending||lock.current)return;lock.current=true;setBusy(true);try{const s=await saveObservation(pending);setPending(null);setNotice(s.persistent?'일지에 저장됨':'이 탭에 임시 보관 · 일지에서 저장 다시 시도');setPicks([]);await refresh();}finally{lock.current=false;setBusy(false);}}
 async function persistConclusion(row: MissionConclusion) {
   const result=await saveConclusion(row);
   if(!live.current)return;
   setDone(true);
   setConclusion(row);
   const flightPair=kuiperFlight&&kuiperFlight.travelMode!=='warp'&&row.recordIds.length===2&&row.recordIds.every(id=>kuiperFlight.photoIds.includes(id));
   if(flightPair){
     const accepted=kuiperFlight.onConclusion(row.recordIds,result.persistent);
     if(accepted!==false){setVoyageCompleted(true);setVoyagePersistent(result.persistent);}
   }
   setNotice(result.persistent?'미션 완료 · 근거와 결론 저장됨':'미션 완료 · 이 탭에 임시 보관');
 }
 async function submit(){
   if(lock.current)return;
   const a=records.find(r=>r.id===picks[0]),b=records.find(r=>r.id===picks[1]);
   if(!a||!b){setNotice('서로 다른 사진 두 장을 선택하세요.');return;}
   const problem=evidencePair(a,b);if(problem){setNotice(problem);return;}
   if(answer!==1){setNotice(answer===0?'앞뒤가 겹치면 목이 가려질 수 있어요. 두 사진을 비교해 보세요.':'옆 사진에서 두 덩이 사이의 연결부를 살펴보세요.');return;}
   lock.current=true;setBusy(true);
   try{
     await persistConclusion({id:'arrokoth-shape',recordIds:[a.id,b.id],answer,explanation,completed:true,updatedAt:new Date().toISOString()});
   }finally{lock.current=false;if(live.current)setBusy(false);}
 }
 async function retryRecord(record:Observation){
   if(lock.current)return;
   lock.current=true;setBusy(true);
   try{
     const status=await retryObservation(record.id);
     if(!live.current)return;
     kuiperFlight?.onRecordRetry(record,status.persistent);
     setNotice(status.persistent?'사진이 일지에 저장됐어요.':'이 탭에 임시 보관 중이에요.');
     if(status.persistent && conclusion && isSessionConclusion(conclusion.id) &&
        conclusion.recordIds.includes(record.id) && conclusion.recordIds.every(id=>!isSessionObservation(id))) {
       await persistConclusion(conclusion);
     }
     await refresh();
   }finally{lock.current=false;if(live.current)setBusy(false);}
 }
 async function retrySavedConclusion(){
   if(lock.current||!conclusion)return;
   if(conclusion.recordIds.some(isSessionObservation)){setNotice('근거 사진을 먼저 저장해 주세요.');return;}
   lock.current=true;setBusy(true);
   try{await persistConclusion(conclusion);}finally{lock.current=false;if(live.current)setBusy(false);}
 }
 const tickStep=()=>setSteps(x=>Math.min(6,x+1));
 useEffect(()=>{if(!playing||steps>=6){if(steps>=6)setPlaying(false);return;}const timer=setTimeout(tickStep,750);return()=>clearTimeout(timer);},[playing,steps]);
 useEffect(()=>{if(!sound||!steps||!audio.current)return;const c=audio.current;for(const f of [steps%2===0?440:0,steps%3===0?660:0].filter(Boolean)){const o=c.createOscillator(),g=c.createGain();o.frequency.value=f;g.gain.setValueAtTime(.05,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+.18);o.connect(g).connect(c.destination);o.start();o.stop(c.currentTime+.2);}},[steps,sound]);
 const progress=new Set(records.map(r=>r.measurement.arrokoth?.view)).size;
 const voyageProgress=new Set(records.filter(r=>kuiperFlight?.photoIds.includes(r.id)).map(r=>r.measurement.arrokoth?.view)).size;
 return <main className="kuiper-screen" aria-label="카이퍼 벨트 탐사" inert={guideOpen}><header><button onClick={back} disabled={busy}>{initialJournal?'비행으로 돌아가기':'‹ 뒤로'}</button><div><small>해왕성 너머 · 교육용 탐사</small><h1 ref={heading} tabIndex={-1}>{screen==='map'?'카이퍼 벨트':screen==='observe'?'아로코스 관측':screen==='journal'?'관측일지 · 점 하나의 정체':screen==='gallery'?'암석과 먼지':'귀로 듣는 3:2 공명'}</h1></div><div className="kuiper-header-actions"><button type="button" data-testid="kuiper-rulebook-open" aria-haspopup="dialog" disabled={busy||guideOpen} onClick={event=>void openGuide(event.currentTarget)}>롤북</button><button onClick={()=>go('journal')} disabled={busy||initialJournal}>일지 · 사진 {progress}/2</button></div></header>
 <div className="kuiper-content">
 {screen==='map'&&<><div className="kuiper-toolbar"><button aria-pressed={!side} onClick={()=>setSide(false)}>위에서 보기</button><button aria-pressed={side} onClick={()=>setSide(true)}>옆에서 보기</button><button aria-pressed={pluto} onClick={()=>setPluto(!pluto)}>명왕성 궤도</button><button aria-pressed={low} onClick={()=>setLow(!low)}>{low?'간소화 400점':'상세 1200점'}</button></div><MapChart key={String(side)+String(pluto)+String(low)} side={side} pluto={pluto} low={low}/><p>주 영역 약 30~50 AU · 거리 축척 압축 · 점은 분포 모형입니다. 아로코스는 평균 거리 44.6 AU 기준 위치 예시입니다.</p><div className="kuiper-toolbar"><button className="primary" disabled={!canObserve} onClick={()=>{preset('end');go('observe');}}>아로코스 관측</button>{onFlightTarget&&<button className="primary" onClick={onFlightTarget}>아로코스 목표 지정</button>}<button onClick={()=>go('gallery')}>암석·먼지 에셋</button><button onClick={()=>go('resonance')}>3:2 공명 체험</button></div></>}
 {screen==='observe'&&<><p>가장 긴 방향을 따라 바라보고, 옆에서 두 덩이와 좁은 목을 찾아보세요. 실제 크기가 아닌 근접 확대 모형입니다.</p><div className="kuiper-visual">{fixed?<img src={ASSET+'previews/arrokoth-'+view+'.png'} alt={label(view)+' 고정 관측점'}/>:<canvas key={String(low)} ref={canvas}/>}{mode===1&&<><span className="kuiper-reticle" aria-hidden="true">＋</span><span className="kuiper-console" aria-hidden="true">광학 · 표적 아로코스</span></>}<span className="kuiper-tag">{fixed?'고정 관측점 · 모형 이미지':ready?(mode===1?'조종석 · 광학 카메라 · 3D 모형':'외부 관측 · 교육용 근접 확대'):'모형 준비 중'}</span></div><div className="kuiper-toolbar"><button disabled={!!pending||busy} onClick={()=>preset('end')}>끝에서 보기</button><button disabled={!!pending||busy} onClick={()=>preset('side')}>옆에서 보기</button><button disabled={!!pending||busy} onClick={()=>{setFixed(!fixed);preset(view);}}>{fixed?'3D 관측 다시 시도':'고정 관측점으로'}</button></div>{!fixed&&<div className="kuiper-toolbar">{[1,2,3,4].map((m,i)=><button key={m} disabled={busy||!!pending} aria-pressed={mode===m} onClick={()=>setMode(m)}>{['1 조종석','2 근거리','3 원거리','4 자유 관측'][i]}</button>)}</div>}{!fixed&&<div className="kuiper-toolbar"><label>방위 <input disabled={busy||!!pending} type="range" min="0" max="359" value={angle} onChange={e=>setAngle(+e.target.value)}/></label><label>높이 <input disabled={busy||!!pending} type="range" min="-70" max="70" value={elev} onChange={e=>setElev(+e.target.value)}/></label><label>배율 <input disabled={busy||!!pending} type="range" min=".7" max="2.5" step=".05" value={zoom} onChange={e=>setZoom(+e.target.value)}/></label></div>}<p>{valid?'촬영 가능한 구도':'관측점을 조정하거나 기본 관측점으로 이동하세요.'}</p><button className="primary" disabled={busy||!ready||(mode===1&&!valid)||!!pending} onClick={()=>void capture()}>{mode!==1&&!fixed?'광학 시야로':'촬영'}</button>{pending&&<section className="kuiper-preview"><h2>촬영됨 · 저장 전</h2><Photo blob={pending.photo!} alt={label(pending.measurement.arrokoth!.view)}/><div className="kuiper-toolbar"><button className="primary" disabled={busy} onClick={()=>void save()}>일지에 저장</button><button disabled={busy} onClick={()=>setPending(null)}>다시 촬영</button></div></section>}<button onClick={()=>go('journal')} disabled={busy}>두 사진 비교하기 · {progress}/2</button></>}
 {screen==='gallery'&&<><p>실제 밀도·표면 관측 자료가 아닌 교육용 확대 에셋입니다.</p><div className="kuiper-visual"><canvas key={gallery} ref={canvas}/>{!ready&&<img src={ASSET+'previews/'+files[gallery]+'.png'} alt={names[gallery]}/>}</div><div className="kuiper-gallery">{files.map((f,i)=><button key={f} aria-pressed={i===gallery} onClick={()=>{setGallery(i);setAngle(35);setElev(18);setZoom(1.4);}}><img src={ASSET+'previews/'+f+'.png'} loading="lazy" alt=""/>{names[i]}</button>)}</div></>}
 {screen==='journal'&&<><h2>두 덩이가 좁은 목으로 이어져 있다는 근거는 어느 사진에 있나요?</h2>
 {kuiperFlight&&kuiperFlight.travelMode==='warp'&&<p className="kuiper-voyage-progress">워프 후 관측 · {voyageProgress}/2 방향<br/>직접 촬영한 사진 두 장으로 과학 미션을 완료할 수 있어요. 해왕성부터의 연속 항해는 별도로 평가합니다.</p>}
 {kuiperFlight&&kuiperFlight.travelMode!=='warp'&&<p className="kuiper-voyage-progress">이번 비행 · {voyageProgress}/2 방향{voyageCompleted?(voyagePersistent?' · 이번 비행 완료':' · 이번 탭에서 완료 · 저장 재시도'):''}<br/>이번 비행 사진 두 장을 골라 결론을 저장하세요. 이전 사진도 과학 미션에는 사용할 수 있어요.</p>}
 <div className="kuiper-gallery">{records.map(r=><div key={r.id} className="kuiper-record"><button disabled={busy} aria-pressed={picks.includes(r.id)} onClick={()=>setPicks(p=>p.includes(r.id)?p.filter(x=>x!==r.id):[...p.slice(-1),r.id])}><Photo blob={r.photo!} alt={label(r.measurement.arrokoth!.view)}/>{label(r.measurement.arrokoth!.view)}<small>{arrokothPhotoLabel(r)}</small>{kuiperFlight?.photoIds.includes(r.id)&&<span className="kuiper-this-voyage">{kuiperFlight.travelMode==='warp'?'워프 후 관측':'이번 비행'}</span>}</button>{isSessionObservation(r.id)&&<button disabled={busy} onClick={()=>void retryRecord(r)}>임시 보관 · 저장 다시 시도</button>}</div>)}</div><div className="kuiper-options">{['끝에서 찍은 사진. 하나로 겹쳐 보여요.','옆에서 찍은 사진. 두 불룩한 부분 사이가 잘록하게 이어져 있어요.','두 덩이가 완전히 떨어져 있어요.'].map((t,i)=><button key={t} disabled={busy} aria-pressed={answer===i} onClick={()=>setAnswer(i)}>{t}</button>)}</div><textarea disabled={busy} value={explanation} onChange={e=>setExplanation(e.target.value)} placeholder="내가 관측한 근거를 적어 보세요"/><button className="primary" onClick={()=>void submit()} disabled={busy||answer<0||picks.length!==2}>결론 저장</button>{done&&<p>미션 완료 {isSessionConclusion('arrokoth-shape')?'· 임시 보관':''}</p>}{done&&isSessionConclusion('arrokoth-shape')&&<button disabled={busy} onClick={()=>void retrySavedConclusion()}>결론 저장 다시 시도</button>}<button onClick={initialJournal?onBack:()=>go('observe')} disabled={busy||!canObserve}>{initialJournal?'아로코스 비행 이어하기':'아로코스 관측 이어하기'}</button><aside><h3>뉴허라이즌스 · 실제 탐사 자료 · 색 강조 합성</h3><p>관측일 2019-01-01 · 게시일 2019-05-17<br/>NASA/Johns Hopkins University Applied Physics Laboratory/Southwest Research Institute/Roman Tkachenko</p><a href="https://science.nasa.gov/resource/enhanced-color-composite-image-of-kuiper-belt-object-arrokoth-2014-mu69/" target="_blank" rel="noreferrer">원본 사진 보기</a></aside></>}
 {screen==='resonance'&&<><p>시간을 압축한 교육용 모형 · 같은 시간 동안 해왕성과 명왕성의 공전 횟수를 비교하세요.</p><div className="kuiper-orbits"><div className="orbit-a"><i style={{transform:'rotate('+steps*180+'deg)'}}/></div><div className="orbit-b"><i style={{transform:'rotate('+steps*120+'deg)'}}/></div><b>☀</b></div><h2>해왕성 {Math.floor(steps/2)}회 · 명왕성 {Math.floor(steps/3)}회</h2><div className="kuiper-toolbar"><button onClick={()=>{if(steps===6)setSteps(0);setPlaying(!playing);}}>{playing?'정지':'재생'}</button><button disabled={steps===6} onClick={tickStep}>한 단계</button><button onClick={()=>{setPlaying(false);setSteps(0);setResAnswer(-1);}}>처음부터</button><button aria-pressed={sound} onClick={()=>{if(!sound){audio.current??=new AudioContext();void audio.current.resume();}setSound(!sound);}}>{sound?'소리 끄기':'소리 켜기'}</button></div>{steps===6&&<><h3>같은 시간 동안 몇 번 돌았나요?</h3><div className="kuiper-toolbar">{['해왕성 세 번, 명왕성 두 번','해왕성 두 번, 명왕성 세 번'].map((t,i)=><button key={i} aria-pressed={resAnswer===i} onClick={()=>setResAnswer(i)}>{t}</button>)}</div>{resAnswer!==-1&&<p role="status">{resAnswer===0?'정답! 해왕성이 3회 공전하는 동안 명왕성은 2회 공전해요.':'공전 완료 횟수를 다시 세어 보세요.'}</p>}</>}</>}
 <p role="status" className="kuiper-notice">{notice}</p></div></main>;
}
