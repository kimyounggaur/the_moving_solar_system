import { useEffect, useId, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import type { DriveSnapshot } from '../../stage/mars-scene';
import type { SurfaceScene } from '../../stage/mars-scene';
import { TARGETS } from '../../core/terrain/recipe';
import {
  addRockTarget, C_LINE, createPhoto, createRadar, MARS_SURFACE_SOURCES, radarColumnPoint,
  radarProgress, validSurfaceResult
} from '../../core/instruments/mars';
import type { OpticalPhoto, RadarLine, RockPair, SurfaceAnnotation, SurfaceContext, SurfaceInstrument, SurfaceResult } from '../../core/instruments/mars';
import '../../../exploration/mars-surface/instrumentTools.css';

export type SurfaceToolScene = Pick<SurfaceScene, 'setView' | 'setZoom' | 'aimAt' | 'hitTest' | 'capture' | 'snapshot' | 'turnMast'>;
type Props = {
  instrument: SurfaceInstrument;
  context: SurfaceContext;
  scene: SurfaceToolScene;
  snapshot: DriveSnapshot;
  result: SurfaceResult | null;
  photo: Blob | undefined;
  onDraftChange: (result: SurfaceResult | null, photo?: Blob) => void;
  onSave: () => void;
  onClose: () => void;
  radarActive: boolean;
  onRadarActive: (active: boolean) => void;
  collapsed: boolean;
  onCollapse: (collapsed: boolean) => void;
  saving?: boolean;
};

const instrumentNames: Record<SurfaceInstrument,string> = {
  optical: '광학 관측 · Mastcam-Z', spectrometer: '암석 분석 · SuperCam', radar: '지하 탐사 · RIMFAX'
};

function usePhotoUrl(photo?: Blob): string | undefined {
  const [url,setUrl] = useState<string>();
  useEffect(()=>{
    if (!photo) { setUrl(undefined); return; }
    const next = URL.createObjectURL(photo);
    setUrl(next);
    return ()=>URL.revokeObjectURL(next);
  },[photo]);
  return url;
}

async function imageSize(blob: Blob): Promise<readonly [number,number]> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      const size = [bitmap.width,bitmap.height] as const;
      bitmap.close();
      return size;
    } catch { /* HTMLImageElement handles browser-supported alternate image encodings. */ }
  }
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('빈 이미지');
    return [image.naturalWidth,image.naturalHeight];
  } finally { URL.revokeObjectURL(url); }
}

function contextAt(context: SurfaceContext, state: DriveSnapshot): SurfaceContext {
  return {...context,poseM:[state.pose.x,state.pose.y,state.pose.z],headingDeg:state.pose.headingDeg};
}

function ReferenceImage({ type }: {type:'kodiak'|'radar'}) {
  const [failed,setFailed] = useState(false);
  const root = import.meta.env.BASE_URL;
  const isPhoto = type === 'kodiak';
  return <div className="surface-tool-reference">
    <span className="surface-tool-tag">실제 NASA 자료</span>
    {failed ? <p role="status">자료 이미지를 불러오지 못했어요. 아래 원본 페이지에서 다시 볼 수 있습니다.</p> :
      <img src={root+'mars-surface/'+(isPhoto?'kodiak-reference.jpg':'radar-reference.jpg')}
        alt={isPhoto?'코디액 언덕의 여러 겹의 암석층을 보여 주는 실제 Mastcam-Z 관측 이미지':'실제 퍼서비어런스 이동 경로와 그 구간의 지하 레이더 반사 단면을 함께 표시한 자료'}
        onError={()=>setFailed(true)} />}
    <p>{isPhoto
      ? '코디액 언덕 · 2021-04-18 촬영 · 색상 강조 · NASA/JPL-Caltech/ASU/MSSS'
      : 'Artuby 능선·South Séítah의 실제 화성 탐사 경로와 RIMFAX 단면 · 2021-12-15 공개 · NASA/JPL-Caltech/University of Arizona/USGS/FFI. 게임의 C 측선과 위치 및 축척이 다릅니다.'}</p>
    <a target="_blank" rel="noreferrer" href={MARS_SURFACE_SOURCES[type]}>NASA 원본 사진과 설명 열기 ↗</a>
  </div>;
}

function PhotoMarker({ photo, result, onChange, readonly=false }: {
  photo: Blob; result: OpticalPhoto; onChange?: (annotation: SurfaceAnnotation | null)=>void; readonly?: boolean;
}) {
  const url=usePhotoUrl(photo);
  const [first,setFirst]=useState<readonly [number,number]|null>(null);
  const [keyboard,setKeyboard]=useState(false);
  const a=result.annotation;
  const arrowId=useId();
  useEffect(()=>{setFirst(null);},[photo]);
  function mark(event: PointerEvent<SVGSVGElement>) {
    if(readonly) return;
    const rect=event.currentTarget.getBoundingClientRect();
    const point=[Math.min(1,Math.max(0,(event.clientX-rect.left)/rect.width)),
      Math.min(1,Math.max(0,(event.clientY-rect.top)/rect.height))] as const;
    if(!first) {setFirst(point); onChange?.(null); return;}
    if(Math.hypot(point[0]-first[0],point[1]-first[1])<.002) return;
    onChange?.({start:first,end:point}); setFirst(null);
  }
  const width=result.captureSize[0],height=result.captureSize[1];
  const arrow= a && {x1:a.start[0]*width,y1:a.start[1]*height,x2:a.end[0]*width,y2:a.end[1]*height};
  function setCoordinate(point:'start'|'end', axis:0|1, value:number) {
    const prior=a ?? {start:[.2,.3],end:[.6,.6]};
    const next:[number,number]=[...prior[point]];
    next[axis]=value;
    const other=prior[point==='start'?'end':'start'];
    if(Math.hypot(next[0]-other[0],next[1]-other[1])>.002) onChange?.({...prior,[point]:next});
  }
  return <div className="surface-tool-photo" data-testid="surface-photo">
    <div className="surface-tool-image" style={{aspectRatio: width/height}}>
      {url && <img src={url} alt={result.siteId==='A'?'내 카메라로 촬영한 층이 드러난 바위':'내가 촬영한 화성 풍경'}/>}
      <svg data-testid="surface-annotation" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none"
        aria-label={readonly?'사진에 기록한 관찰 표시':'사진의 관찰 표시를 시작점과 끝점 두 곳을 선택해 그립니다.'}
        onPointerDown={readonly?undefined:mark} className={readonly?'':'surface-photo-editable'}>
        <defs><marker id={arrowId} markerWidth="5" markerHeight="5" refX="4.5" refY="2.5" orient="auto"><path d="M0 0L5 2.5L0 5Z" fill="#ffe588"/></marker></defs>
        {first&&<circle cx={first[0]*width} cy={first[1]*height} r={width*.008} fill="#ffe588" stroke="#19191a" strokeWidth={width*.002}/>}
        {arrow&&<g><line {...arrow} stroke="#231913" strokeWidth={width*.009} strokeLinecap="round"/>
          <line {...arrow} stroke="#ffe588" strokeWidth={width*.004} strokeLinecap="round" markerEnd={`url(#${arrowId})`}/></g>}
      </svg>
    </div>
    {!readonly&&<div className="surface-tool-annotation-controls">
      <span role="status">{first?'관찰 표시의 끝을 선택하세요.':a?'관찰 표시가 기록되었습니다.':'화살표의 시작점과 끝점을 선택하세요.'}</span>
      <button data-testid="surface-annotation-keyboard" type="button" onClick={()=>{
        if(!a) onChange?.({start:[.2,.3],end:[.6,.6]}); setKeyboard(value=>!value);
      }}>{keyboard?'좌표 접기':'키보드로 표시 조절'}</button>
      {keyboard&&<div className="surface-tool-annotation-grid">
        {(['start','end'] as const).flatMap(point=>([0,1] as const).map(axis=>
          <label key={point+axis}>{point==='start'?'시작':'끝'} {axis===0?'가로':'세로'}
            <input data-testid={`surface-annotation-${point}-${axis===0?'x':'y'}`} type="range" min="0" max="1" step=".01"
              value={a?.[point][axis]??(point==='start'?.2:.6)} onChange={event=>setCoordinate(point,axis,Number(event.target.value))}/>
          </label>))}
      </div>}
      {a&&<button type="button" onClick={()=>{setFirst(null);onChange?.(null);}}>표시 지우기</button>}
    </div>}
  </div>;
}

export function RockSignalChart({ result }: {result:RockPair}) {
  return <div className="surface-tool-rock-chart" role="group" aria-label="교육용 모의 신호의 동일 세로축 비교">
    <div className="surface-tool-tag">교육용 모의 신호 · 상대 세기 0~1</div>
    <div className="surface-tool-chart-legend"><span>● ① 밝은 표면</span><span>▨ ② 어두운 표면</span></div>
    <div className="surface-tool-bars">
      {[0,1,2,3].map((channel)=><div key={channel} className="surface-tool-channel">
        <div className="surface-tool-bar-pair">
          {(['B-light','B-dark'] as const).map((id)=>{
            const value=result.targets.find(t=>t.id===id)?.channels[channel];
            return <div className="surface-tool-bar-track" key={id} aria-label={id==='B-light'?'밝은 표면':'어두운 표면'}>
              {value!==undefined&&<span className={'surface-tool-bar '+(id==='B-dark'?'surface-tool-bar-dark':'')} style={{height:`${value*100}%`}}>
                <span>{value.toFixed(2)}</span></span>}
            </div>;
          })}
        </div>
        <span>채널 {channel+1}</span>
      </div>)}
    </div>
    <table><caption className="surface-tool-sr">신호별 수치</caption><thead><tr><th scope="col">채널</th><th scope="col">① 밝음</th><th scope="col">② 어두움</th></tr></thead>
      <tbody>{[0,1,2,3].map(i=><tr key={i}><th scope="row">{i+1}</th><td>{result.targets.find(t=>t.id==='B-light')?.channels[i]?.toFixed(2)??'미측정'}</td><td>{result.targets.find(t=>t.id==='B-dark')?.channels[i]?.toFixed(2)??'미측정'}</td></tr>)}</tbody></table>
    <p>어느 채널에서 차이가 가장 큰가요? 신호 차이는 암석의 조성 차이를 조사할 단서입니다.</p>
  </div>;
}

export function RadarSection({ result,onSelect }: { result:RadarLine; onSelect?: (index:number)=>void }) {
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const ctx=canvas.current?.getContext('2d'); if(!ctx) return;
    const w=ctx.canvas.width,h=ctx.canvas.height, cw=w/C_LINE.count, rh=h/C_LINE.rows;
    ctx.clearRect(0,0,w,h);
    result.columns.forEach((column,i)=>{
      if(column){
        column.forEach((value,j)=>{
          const intensity=Math.round(value*235);
          ctx.fillStyle=`rgb(${intensity},${Math.round(intensity*.96)},${Math.round(intensity*.8)})`;
          ctx.fillRect(i*cw,j*rh,cw,rh);
        });
      }else{
        ctx.save();ctx.beginPath();ctx.rect(i*cw,0,cw,h);ctx.clip();
        ctx.fillStyle='#2c3035';ctx.fillRect(i*cw,0,cw,h);ctx.strokeStyle='#747b80';ctx.lineWidth=1;
        for(let line=-cw;line<h;line+=10){ctx.beginPath();ctx.moveTo(i*cw,line);ctx.lineTo((i+1)*cw,line+cw);ctx.stroke();}
        ctx.restore();
      }
    });
    if(result.selectedColumn!==null){
      ctx.strokeStyle='#ffe588';ctx.lineWidth=2;
      ctx.strokeRect(result.selectedColumn*cw+1,1,cw-2,h-2);
    }
  },[result.columns,result.selectedColumn]);
  const selected=result.selectedColumn===null?null:radarColumnPoint(result.selectedColumn);
  const values=result.selectedColumn===null?null:result.columns[result.selectedColumn];
  return <div className="surface-tool-radar">
    <span className="surface-tool-tag">교육용 모의 레이더 단면</span>
    <span>모형 깊이(m)</span>
    <div className="surface-tool-radar-frame">
      <div className="surface-tool-y-axis"><span>0</span><span>1</span><span>2</span><span>3</span><span>4</span></div>
      <canvas ref={canvas} data-testid="surface-radar-canvas" width={400} height={256} role="img"
          aria-label="주행 구간별 상대 반사 세기, 미측정 구간은 사선 무늬"
          onClick={onSelect?event=>{
            const rect=event.currentTarget.getBoundingClientRect();
            const index=Math.min(79,Math.max(0,Math.floor((event.clientX-rect.left)/rect.width*80)));
            onSelect(index);
          }:undefined}/>
      <div className="surface-tool-x-axis"><span>0</span><span>5</span><span>10</span><span>15</span><span>20</span></div>
      <div className="surface-tool-x-label">측선 거리(m)</div>
    </div>
    <div className="surface-tool-chart-legend"><span><i className="surface-tool-strength"/> 상대 반사 세기 (약함→강함)</span><span><i className="surface-tool-missing"/> 자료 없음</span></div>
    {onSelect&&<label className="surface-tool-radar-select">측선 위치 선택
      <input data-testid="surface-radar-select" type="range" min="0" max="79" step="1" value={result.selectedColumn??0}
        onChange={event=>onSelect(Number(event.target.value))}/></label>}
    {selected&&<p>측선 {(selected.x-C_LINE.x).toFixed(3)}m · 지도 ({selected.x.toFixed(2)}, {selected.z.toFixed(2)}) · {values?`최대 상대 반사 세기 ${Math.max(...values).toFixed(2)}`:'자료 없음'}</p>}
  </div>;
}

function RadarTrackMap({result}:{result:RadarLine}) {
  const x = (v:number)=>(v-C_LINE.x)*14+20;
  const z = (v:number)=>(v-C_LINE.z)*14+54;
  const marker=result.selectedColumn===null?null:radarColumnPoint(result.selectedColumn);
  return <div className="surface-tool-track-map">
    <span>측선 지도 · 실제 모형 이동 경로</span>
    <svg viewBox="0 0 320 108" role="img" aria-label="C0부터 C1까지의 측선과 저장된 로버 측정 경로, 선택 위치">
      <rect x="20" y="33" width="280" height="42" fill="#424649" stroke="#c0bfb8" strokeDasharray="4 3"/>
      <line x1="20" y1="54" x2="300" y2="54" stroke="#c0bfb8" strokeDasharray="3 3"/>
      {result.intervals.flat().map(([start,end],i)=><line key={i} x1={20+start*14} y1="54" x2={20+end*14} y2="54" stroke="#9addca" strokeWidth="3"/>)}
      {result.track.map((part,i)=><polyline key={i} points={part.map(p=>x(p.x)+','+z(p.z)).join(' ')} stroke="#efb964" strokeWidth="1.75" fill="none"/>)}
      {marker&&<g><line x1={x(marker.x)} y1="29" x2={x(marker.x)} y2="80" stroke="#ffe588"/>
        <circle cx={x(marker.x)} cy="54" r="4" fill="#ffe588" stroke="black"/></g>}
      <text x="20" y="22" fontSize="13" fill="currentColor">C0</text>
      <text x="300" y="22" fontSize="13" textAnchor="end" fill="currentColor">C1</text>
      <text x="20" y="93" fontSize="10" fill="currentColor">0m</text>
      <text x="300" y="93" fontSize="10" textAnchor="end" fill="currentColor">20m</text>
    </svg>
  </div>;
}

/** Shared read-only visualization for already saved evidence. */
export function SurfaceEvidence({ result, photo }: {result:SurfaceResult;photo?:Blob}) {
  const [selected,setSelected]=useState<number|null>(null);
  return result.kind==='opticalPhoto'
    ? photo ? <PhotoMarker photo={photo} result={result} readonly/> : <p>촬영 이미지를 열 수 없습니다.</p>
    : result.kind==='rockPair' ? <RockSignalChart result={result}/>
    : <>
      <RadarSection result={{...result,selectedColumn:selected??result.selectedColumn}} onSelect={setSelected}/>
      <RadarTrackMap result={{...result,selectedColumn:selected??result.selectedColumn}}/>
    </>;
}

export function InstrumentTools(props: Props) {
  const {
    instrument,context,scene,snapshot,result,photo,onDraftChange,onSave,onClose,radarActive,onRadarActive,
    collapsed,onCollapse,saving=false
  }=props;
  const [message,setMessage]=useState('');
  const [captureBusy,setCaptureBusy]=useState(false);
  const [reference,setReference]=useState(false);
  const [referenceTab,setReferenceTab]=useState<'mine'|'nasa'>('nasa');
  const [zoom,setZoom]=useState<1|2|4>(1);
  const epoch=useRef(0);
  useEffect(()=>{setReference(false);setMessage('');return()=>{epoch.current++;};},[instrument]);
  const optical=result?.kind==='opticalPhoto'?result:null;
  const rocks=result?.kind==='rockPair'?result:null;
  const radar=result?.kind==='radarLine'?result:null;
  function aim(id:keyof typeof TARGETS){
    const target=TARGETS[id];scene.aimAt(target.x,target.z,target.y);
    setMessage('조준선을 중앙 표적에 맞췄습니다.');
  }
  async function capture() {
    const current=scene.snapshot();
    if(captureBusy||!current.stationary) {setMessage('정지한 뒤 촬영하세요.');return;}
    const request=++epoch.current;
    setCaptureBusy(true);setMessage('촬영 중…');
    try{
      const hit=scene.hitTest(.5,.5);
      const frame=await scene.capture();
      if(!frame?.size) throw new Error('empty capture');
      const size=await imageSize(frame);
      if(request!==epoch.current)return;
      onDraftChange(createPhoto(contextAt(context,current),size,current.cameraDirection,current.cameraFov,hit?.id??null),frame);
      setMessage(hit?.id==='A'?'A 노두 사진을 촬영했습니다. 층의 경계를 표시하세요.':'자유 관측 사진입니다. A를 기록하려면 노두를 중앙에 맞추세요.');
    }catch {if(request===epoch.current)setMessage('촬영에 실패했습니다. 다시 찍어 주세요.');}
    finally {if(request===epoch.current)setCaptureBusy(false);}
  }
  function measureRock(){
    const current=scene.snapshot(),hit=scene.hitTest(.5,.5);
    if(!current.stationary){setMessage('정지한 뒤 분석하세요.');return;}
    if(!hit||!(hit.id==='B-light'||hit.id==='B-dark')){setMessage('암석의 밝은 면 또는 어두운 면을 조준하세요.');return;}
    if(hit.distanceM<2||hit.distanceM>7){
      const distance=hit.distanceM<2?2-hit.distanceM:hit.distanceM-7;
      setMessage(`약 ${Math.max(.1,distance).toFixed(1)}m 더 ${hit.distanceM<2?'멀리':'가까이'} 이동하세요.`);return;
    }
    const next=addRockTarget(contextAt(context,current),rocks,hit.id,hit.pointM);
    onDraftChange(next);
    setMessage(next.targets.length===2?'두 고유 표적을 분석했습니다. 결과를 비교하세요.':'첫 표적 분석 완료 · 다른 표면을 조준하세요.');
  }
  function toggleRadar(){
    if(!radarActive&&!radar)onDraftChange(createRadar(contextAt(context,scene.snapshot())));
    onRadarActive(!radarActive);
    setMessage(radarActive?'측정 중지 · 이어서 수집할 수 있습니다.':'0.6m/s 이하로 주행하며 C 측선을 측정합니다.');
  }
  const ready=validSurfaceResult(result,photo) && !(optical?.siteId==='A'&&!optical.annotation);
  return <section className={'surface-tool-panel'+(instrument==='radar'?' surface-tool-radar-panel':'')} aria-label={instrumentNames[instrument]}>
    <header className="surface-tool-header"><strong>{instrumentNames[instrument]}</strong><div>
      {instrument==='radar'&&<button type="button" onClick={()=>onCollapse(!collapsed)}>{collapsed?'단면 펴기':'단면 접기'}</button>}
      <button type="button" data-testid="surface-instrument-close" disabled={saving||captureBusy} onClick={onClose}>돌아가기</button>
    </div></header>
    {instrument==='radar'&&<div className="surface-tool-radar-controls">
      <button type="button" data-testid="surface-radar-start" onClick={toggleRadar} disabled={saving}>{radarActive?'측정 중지':'측정 시작'}</button>
      <div data-testid="surface-radar-progress"><strong>{radar?.distanceM.toFixed(2)??'0.00'} / 20m</strong> · {radar?radarProgress(radar):0}%</div>
      <progress max="100" aria-label="측선 진행률" value={radar?radarProgress(radar):0}/>
      {radar?.complete&&<span className="surface-tool-tag">측선 완료</span>}
    </div>}
    {!collapsed&&<>
      {instrument==='optical'&&<>
        {!optical&&<div className="surface-tool-controls">
          <button data-testid="surface-aim-A" disabled={captureBusy} onClick={()=>aim('A')}>A 노두 조준</button>
          <div className="surface-tool-zoom" aria-label="카메라 확대">{([1,2,4] as const).map(z=><button key={z} disabled={captureBusy}
            aria-pressed={zoom===z} onClick={()=>{setZoom(z);scene.setZoom(z);}}>{z}×</button>)}</div>
          <div className="surface-tool-aim-controls" aria-label="카메라 각도 조절">
            <button disabled={captureBusy} aria-label="카메라 왼쪽" onClick={()=>scene.turnMast(-5,0)}>←</button>
            <button disabled={captureBusy} aria-label="카메라 위" onClick={()=>scene.turnMast(0,5)}>↑</button>
            <button disabled={captureBusy} aria-label="카메라 아래" onClick={()=>scene.turnMast(0,-5)}>↓</button>
            <button disabled={captureBusy} aria-label="카메라 오른쪽" onClick={()=>scene.turnMast(5,0)}>→</button>
          </div>
          <button data-testid="surface-capture" disabled={captureBusy||!snapshot.stationary} onClick={()=>void capture()}>촬영</button>
          {!snapshot.stationary&&<p>로버가 완전히 정지하면 촬영할 수 있어요.</p>}
        </div>}
        {optical&&photo&&<>
          {reference&&<div className="surface-tool-photo-tabs">
            <button aria-pressed={referenceTab==='mine'} onClick={()=>setReferenceTab('mine')}>내 촬영</button>
            <button aria-pressed={referenceTab==='nasa'} onClick={()=>setReferenceTab('nasa')}>NASA 원본</button>
          </div>}
          <div className="surface-tool-photo-compare" data-compare={reference?referenceTab:undefined}>
          <div className="surface-tool-mine"><span className="surface-tool-tag">{optical.captureMode==='webgl'?'시뮬레이션 촬영':'경량 모의 관측'}</span>
            <PhotoMarker photo={photo} result={optical} onChange={annotation=>onDraftChange({...optical,annotation},photo)}/>
            <button onClick={()=>{onDraftChange(null);setMessage('다시 조준하고 촬영하세요.');}}>다시 찍기</button>
          </div>
          {reference&&<div className="surface-tool-nasa"><ReferenceImage type="kodiak"/></div>}
        </div></>}
        <button type="button" aria-expanded={reference} onClick={()=>{setReferenceTab('nasa');setReference(value=>!value);}}>{reference?'NASA 비교 닫기':'NASA 사진과 비교'}</button>
        {reference&&!optical&&<ReferenceImage type="kodiak"/>}
      </>}
      {instrument==='spectrometer'&&<>
        <div className="surface-tool-controls">
          <button data-testid="surface-aim-B-light" onClick={()=>aim('B-light')}>① 밝은 표면 조준</button>
          <button data-testid="surface-aim-B-dark" onClick={()=>aim('B-dark')}>② 어두운 표면 조준</button>
          <button data-testid="surface-rock-measure" onClick={measureRock} disabled={!snapshot.stationary}>측정</button>
        </div>
        <p>정지 후 중앙 표적을 선택하세요. 교육용 측정 거리 2~7m.</p>
        {rocks&&<RockSignalChart result={rocks}/>}
        <a href={MARS_SURFACE_SOURCES.instruments} target="_blank" rel="noreferrer">NASA SuperCam 실제 장비 설명 ↗</a>
      </>}
      {instrument==='radar'&&<>
        <p>회랑 안에서 주행할 때 신규 측정 거리만 누적됩니다. 후방 레이더 안테나가 두 끝 표식을 모두 지나도록 주행하세요.</p>
        {radar&&<RadarSection result={radar} onSelect={selectedColumn=>onDraftChange({...radar,selectedColumn})}/>}
        {radar?.selectedColumn!==null&&radar?.selectedColumn!==undefined&&radar.columns[radar.selectedColumn]&&<p>밝은 띠는 아래 물질의 성질이 달라지는 경계일 수 있어요. 같은 경계가 어디까지 이어지나요?</p>}
        {radar?.complete===false&&radar.distanceM>0&&<p>부분 관측 · 측선을 모두 통과하면 수업 증거로 쓸 수 있습니다.</p>}
        <button type="button" aria-expanded={reference} onClick={()=>setReference(value=>!value)}>{reference?'실제 자료 닫기':'실제 자료 보기'}</button>
        {reference&&<ReferenceImage type="radar"/>}
      </>}
    </>}
    {message&&<p className="surface-tool-message" role="status">{message}</p>}
    {!collapsed&&<button type="button" data-testid="surface-instrument-save" disabled={!ready||saving||radarActive||captureBusy} onClick={onSave}>
      {instrument==='spectrometer'?'비교 결과 기록':instrument==='radar'&&radar&&!radar.complete?'부분 관측 기록':'기록하기'}
    </button>}
  </section>;
}

export default InstrumentTools;
