import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { buildSunsetMeasurement, canSample, collectSample, SUNSET_CAPTURE_VIEW, SUNSET_DURATION, SUNSET_REFERENCE_T, sunAltitudeDeg, type MarsSunsetMeasurement, type SunsetPlanet, type SunsetSample, type SunsetSlot } from './marsSunset';
import { createMarsSunsetRenderer } from './marsSunsetRenderer';
import './marsSunset.css';

type Samples = Partial<Record<SunsetSlot,SunsetSample>>;
type SaveResult = {persistent:boolean};
type ViewKind = 'webgl'|'2d';
type SaveState = 'ready'|'saving'|'saved'|'session'|'photo-failed'|'failed';
type Renderer = ReturnType<typeof createMarsSunsetRenderer>;
type Geometry = {
  layout: ReturnType<Renderer['getLayout']>;
  markers: {planet:SunsetPlanet;slot:SunsetSlot;x:number;y:number}[];
};
type Props = {
  onExit:()=>void;
  onSave:(data:MarsSunsetMeasurement,photo:Blob|undefined,id:string,viewKind:ViewKind)=>Promise<SaveResult>;
  onJournal?:(recordId:string)=>void;
  onOpenJournal?:()=>void;
  onOpenRulebook?: (trigger: HTMLButtonElement) => void;
  journalOpen?:boolean;
  returnLabel?:string;
  reducedMotion?:boolean;
  forceFallback?:boolean;
};

const slots: readonly SunsetSlot[] = ['near','far'];
const names = {near:'태양 바로 옆',far:'옆으로 먼 하늘'};
const planets = {mars:'화성',earth:'지구'};
const noGeometry:Geometry = {layout:[],markers:[]};
const newDraftId = ()=>globalThis.crypto?.randomUUID?.() ?? 'mars-sunset-'+Date.now()+'-'+Math.random().toString(36).slice(2);
const signedAngle = (value:number)=> value>=0 ? '+'+value.toFixed(2)+'°' : value.toFixed(2)+'°';
const wrapAngle = (angle:number)=>((angle+180)%360+360)%360-180;

function Swatch({sample,planet}:{sample?:SunsetSample;planet:SunsetPlanet}) {
  const color=sample?.[planet];
  return color?<span className="mars-sunset-swatch" data-srgb={color.srgb8.join(',')}>
    <i style={{backgroundColor:'rgb('+color.srgb8.join(',')+')'}} aria-hidden="true"/>
    <span>{color.colorName}</span>
  </span>:<span className="mars-sunset-unsampled">—</span>;
}

export function MarsSunsetSwatches({samples}:{samples:Samples}) {
  return <table className="mars-sunset-swatches">
    <thead><tr><th scope="col">관측 지점</th><th scope="col">화성</th><th scope="col">지구</th></tr></thead>
    <tbody>{slots.map(slot=><tr key={slot} data-testid={'mars-sunset-sample-'+slot}>
      <th scope="row">{slot==='near'?'○':'◇'} {names[slot]}</th>
      <td><Swatch sample={samples[slot]} planet="mars"/></td>
      <td><Swatch sample={samples[slot]} planet="earth"/></td>
    </tr>)}</tbody>
  </table>;
}

export function MarsSunsetPanel({onExit,onSave,onJournal,onOpenJournal,onOpenRulebook,journalOpen=false,returnLabel='탐사 장비로 돌아가기',forceFallback=false}:Props) {
  const host = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLElement>(null);
  const view = useRef<Renderer|null>(null);
  const mounted = useRef(false);
  const saveBusy = useRef(false);
  const id = useRef<string|null>(null);
  if(id.current===null) id.current=newDraftId();
  const photoSkipped=useRef(false);
  const photoKind=useRef<ViewKind|undefined>(undefined);
  const nextFocus=useRef<string|null>(null);
  const savedPhoto = useRef<Blob|undefined>(undefined);
  const [geometry,setGeometry] = useState<Geometry>(noGeometry);
  const [fallback,setFallback] = useState(forceFallback);
  const [t,setT] = useState(0);
  const timeRef = useRef(0);
  const [playing,setPlaying] = useState(false);
  const playingRef=useRef(false);
  const [compare,setCompare] = useState(false);
  const [collecting,setCollecting] = useState(false);
  const [movePrompt,setMovePrompt] = useState(false);
  const [samples,setSamples] = useState<Samples>({});
  const [saveState,setSaveState] = useState<SaveState>('ready');
  const [azimuthDeg,setAzimuth] = useState(0);
  const [elevationDeg,setElevation] = useState(8);
  const [stacked,setStacked] = useState(()=>window.matchMedia('(orientation: portrait)').matches);
  const [announcement,setAnnouncement] = useState('');
  const point = useRef<{id:number;x:number;y:number;azimuth:number;elevation:number}|null>(null);
  const count=Number(Boolean(samples.near))+Number(Boolean(samples.far));
  const complete=count===2;
  const busy=saveState==='saving';
  const saved=saveState==='saved'||saveState==='session';
  const altitude=sunAltitudeDeg(t);
  const selected=slots.filter(slot=>samples[slot]!==undefined);

  const setTime=useCallback((next:number)=>{
    timeRef.current=Math.max(0,Math.min(1,next));
    setT(timeRef.current);
  },[]);

  const setPlayback=useCallback((active:boolean)=>{playingRef.current=active;setPlaying(active);},[]);

  const readGeometry=useCallback(()=>{
    const current=view.current;
    if(!current) return;
    const layout=current.getLayout();
    const markers=layout.flatMap(({planet})=>slots.flatMap(slot=>{
      const projected=current.project(slot,planet);
      return projected?[{planet,slot,...projected}]:[];
    }));
    const next={layout,markers};
    setGeometry(previous=>JSON.stringify(previous)===JSON.stringify(next)?previous:next);
  },[]);

  useLayoutEffect(()=>{
    if(!host.current) return;
    mounted.current=true;
    const instance=createMarsSunsetRenderer(host.current,{
      forceFallback,
      onFallback:(value)=>{
        setFallback(value);
        if(value) setPlayback(false);
      },
      onLayout:readGeometry,
    });
    view.current=instance;
    setFallback(instance.mode==='2d');
    dialog.current?.focus();
    return ()=>{
      mounted.current=false;
      view.current=null;
      instance.dispose();
    };
  },[forceFallback,readGeometry,setPlayback]);

  useLayoutEffect(()=>{
    if(!view.current||journalOpen) return;
    view.current.render({t,azimuthDeg,elevationDeg,compare,stacked,collecting,selected,playing});
    readGeometry();
  },[t,azimuthDeg,elevationDeg,compare,stacked,collecting,samples,fallback,readGeometry,playing,journalOpen]);

  useLayoutEffect(()=>{
    if(!journalOpen&&nextFocus.current){
      dialog.current?.querySelector<HTMLElement>('[data-testid="'+nextFocus.current+'"]')?.focus();
      nextFocus.current=null;
    }
  });

  useEffect(()=>{
    const query=window.matchMedia('(orientation: portrait)');
    const update=()=>setStacked(query.matches);
    query.addEventListener('change',update);
    const onVisibility=()=>{if(document.hidden) setPlayback(false);};
    document.addEventListener('visibilitychange',onVisibility);
    return ()=>{
      query.removeEventListener('change',update);
      document.removeEventListener('visibilitychange',onVisibility);
    };
  },[setPlayback]);

  useEffect(()=>{
    if(!playing||journalOpen) return;
    let frame=0;
    let previous:number|null=null;
    const tick=(now:number)=>{
      if(!playingRef.current||document.hidden){setPlayback(false);return;}
      if(previous!==null) setTime(timeRef.current+Math.max(0,(now-previous)/1000)/SUNSET_DURATION);
      previous=now;
      if(timeRef.current>=1) setPlayback(false);
      else frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[playing,journalOpen,setTime,setPlayback]);

  function setLook(azimuth:number,elevation=altitude) {
    setAzimuth(wrapAngle(azimuth)); setElevation(elevation);
  }
  function seek(next:number) {
    if(count||busy) return;
    setPlayback(false);
    if(collecting) setCollecting(false);
    setMovePrompt(false);
    setTime(next);
  }
  function togglePlay() {
    if(count||busy) return;
    if(playing) { setPlayback(false);return; }
    if(collecting) setCollecting(false);
    setMovePrompt(false);
    if(timeRef.current>=1) setTime(0);
    setPlayback(true);
  }
  function resetDraft() {
    if(saveBusy.current) return;
    id.current=newDraftId();
    savedPhoto.current=undefined;
    photoSkipped.current=false;
    photoKind.current=undefined;
    setSamples({});
    setSaveState('ready');
    setAnnouncement('');
  }
  function toggleCompare() {
    if(busy) return;
    setPlayback(false);
    if(compare) {
      setCollecting(false);
      setMovePrompt(false);
      resetDraft();
    }
    setCompare(!compare);
  }
  function prepareCollection(next=t) {
    setTime(next);
    setLook(SUNSET_CAPTURE_VIEW.azimuthDeg,SUNSET_CAPTURE_VIEW.elevationDeg);
    setMovePrompt(false);
    nextFocus.current='mars-sunset-near';
    setCollecting(true);
    setAnnouncement('같은 높이의 하늘 두 곳을 골라 보세요.');
  }
  function startCollection() {
    if(!compare||count||busy) return;
    setPlayback(false);
    if(!canSample(t)) {
      nextFocus.current='mars-sunset-move';
      setMovePrompt(true);
      setCollecting(false);
      return;
    }
    prepareCollection();
  }
  function choose(slot:SunsetSlot) {
    if(!collecting||busy||samples[slot]) return;
    const sample=collectSample(slot,t);
    if(!sample) {
      setAnnouncement('능선에 가리지 않은 관측 구도로 이동하세요.');
      setMovePrompt(true);
      return;
    }
    if(!view.current?.project(slot,'mars')||!view.current?.project(slot,'earth'))setLook(SUNSET_CAPTURE_VIEW.azimuthDeg,SUNSET_CAPTURE_VIEW.elevationDeg);
    setSamples(previous=>previous[slot]?previous:{...previous,[slot]:sample});
    setAnnouncement(names[slot]+', 화성 '+sample.mars.colorName+', 지구 '+sample.earth.colorName);
  }
  async function save(samplesOnly=false) {
    if(saveBusy.current||saveState==='saved') return;
    const data=buildSunsetMeasurement(t,samples);
    if(!data) return;
    saveBusy.current=true;
    setSaveState('saving');
    setPlayback(false);
    try {
      let photo=savedPhoto.current;
      if(samplesOnly) photoSkipped.current=true;
      if(!photo&&!photoSkipped.current){
        try { photo=await view.current?.capture(data.t); } catch { photo=undefined; }
        if(!photo) {
          if(mounted.current){nextFocus.current='mars-sunset-save-samples';setSaveState('photo-failed');}
          return;
        }
        savedPhoto.current=photo;
        photoKind.current=view.current?.mode;
      }
      const outcome=await onSave(data,photo,id.current!,photoKind.current??view.current?.mode??(fallback?'2d':'webgl'));
      if(mounted.current) {
        if(outcome.persistent&&onJournal)nextFocus.current='mars-sunset-journal';
        setSaveState(outcome.persistent?'saved':'session');
        setAnnouncement(outcome.persistent?'관측 일지에 저장했어요.':'이 탭에서만 보관 중이에요.');
      }
    } catch {
      if(mounted.current) setSaveState('failed');
    } finally {
      saveBusy.current=false;
    }
  }

  function beginDrag(event:ReactPointerEvent<HTMLDivElement>) {
    if(busy||event.button!==0||!event.isPrimary) return;
    point.current={id:event.pointerId,x:event.clientX,y:event.clientY,azimuth:azimuthDeg,elevation:elevationDeg};
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function drag(event:ReactPointerEvent<HTMLDivElement>) {
    const start=point.current;
    if(!start||event.pointerId!==start.id||!host.current) return;
    const active=geometry.layout[0]?.width??host.current.clientWidth;
    const scale=64/Math.max(1,active);
    setAzimuth(wrapAngle(start.azimuth-(event.clientX-start.x)*scale));
    setElevation(Math.max(-45,Math.min(75,start.elevation+(event.clientY-start.y)*scale)));
  }
  function endDrag(event:ReactPointerEvent<HTMLDivElement>) {
    if(point.current?.id===event.pointerId) point.current=null;
    if(event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  const nextAction = saveState==='photo-failed'?'samplesOnly':saved?'journal':complete?'save':movePrompt?'relocate':
    collecting ? (samples.near?'far':'near') : compare?'collect':t===0&&!playing?'play':'compare';
  const priority=(id:string)=>nextAction===id?'mars-sunset-accent':undefined;

  return <section ref={dialog} className="mars-sunset-panel" role="dialog" aria-modal="true" aria-label="화성의 푸른 노을" tabIndex={-1}
    data-testid="mars-sunset-panel" data-time={t} data-sun-altitude={altitude} data-azimuth={azimuthDeg} data-elevation={elevationDeg} data-view={fallback?'2d':'webgl'} data-compare={compare?'true':'false'}
    onKeyDown={event=>{
      if(journalOpen) return;
      event.stopPropagation();
      if(event.key==='Escape'&&!busy){event.preventDefault();onExit();return;}
      if(event.key==='Tab'&&dialog.current){
        const focusable=Array.from(dialog.current.querySelectorAll<HTMLElement>('button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), summary, a[href]')).filter(el=>el.getClientRects().length>0);
        const first=focusable[0],last=focusable[focusable.length-1];
        const active=document.activeElement;
        if(event.shiftKey&&(active===first||active===dialog.current)&&last){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&active===last&&first){event.preventDefault();first.focus();}
      }
    }} onKeyUp={event=>event.stopPropagation()}>
    <header className="mars-sunset-header">
      <div className="mars-sunset-title"><h2>화성의 푸른 노을</h2><span>교육용 일몰 재현</span>{fallback&&<span className="mars-sunset-fallback" data-testid="mars-sunset-fallback">간소화 보기</span>}</div>
      <div className="rulebook-lesson-actions">{onOpenRulebook&&<button type="button" data-rulebook-entry data-testid="mars-rulebook-open" aria-haspopup="dialog" disabled={busy} onClick={event=>onOpenRulebook(event.currentTarget)}>롤북</button>}<button className="mars-sunset-return" data-testid="mars-sunset-exit" onClick={onExit} disabled={busy}>{returnLabel}</button></div>
      <p>{complete?'화성의 해 옆과 먼 하늘이 어떻게 달랐나요?':collecting?'같은 높이의 하늘 두 곳을 골라 보세요.':'해 가까운 하늘을 본 뒤 옆으로 고개를 돌려 보세요.'}</p>
    </header>
    <div className="mars-sunset-timeline">
      <label htmlFor="mars-sunset-time">해의 높이</label>
      <input id="mars-sunset-time" data-testid="mars-sunset-time" type="range" min={0} max={1} step={0.001} value={t} disabled={Boolean(count)||busy}
        aria-valuetext={signedAngle(altitude)} onPointerDown={()=>setPlayback(false)} onChange={event=>seek(Number(event.currentTarget.value))}
        onKeyDown={event=>{
          const change=event.key==='ArrowRight'||event.key==='ArrowUp'?0.01:event.key==='ArrowLeft'||event.key==='ArrowDown'?-0.01:0;
          if(change){event.preventDefault();seek(t+change);}
        }}/>
      <output data-testid="mars-sunset-altitude" htmlFor="mars-sunset-time">{signedAngle(altitude)}</output>
    </div>
    <div className="mars-sunset-body">
      <div className="mars-sunset-main">
        <div ref={host} className="mars-sunset-scene" data-testid="mars-sunset-scene" aria-label={compare?'같은 방향의 화성·지구 일몰':'화성 착륙지 일몰'}
          onPointerDown={beginDrag} onPointerMove={drag} onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={()=>{point.current=null;}}>
          {geometry.layout.map(p=><span key={p.planet} className="mars-sunset-planet" style={{left:p.x+6,top:p.y+6}} data-testid={'mars-sunset-view-'+p.planet}>{planets[p.planet]}</span>)}
          {collecting&&geometry.markers.map(marker=><button key={marker.planet+'-'+marker.slot} className={'mars-sunset-marker mars-sunset-marker-'+marker.slot}
            style={{left:marker.x,top:marker.y} as CSSProperties} data-testid={'mars-sunset-marker-'+marker.planet+'-'+marker.slot} aria-label={planets[marker.planet]+' '+names[marker.slot]}
            aria-pressed={Boolean(samples[marker.slot])} tabIndex={-1} disabled={busy} onPointerDown={event=>event.stopPropagation()} onClick={()=>choose(marker.slot)}><i aria-hidden="true"/><span aria-hidden="true">{samples[marker.slot]?'✓':''}</span></button>)}
        </div>
        {(collecting||count>0)&&<div className="mars-sunset-readout">
          <div className="mars-sunset-readout-head"><strong>하늘색 채집 · 위치 <span data-testid="mars-sunset-count">{count}/2</span> · 색 표본 {2*count}개</strong><small>화면색 sRGB</small></div>
          <MarsSunsetSwatches samples={samples}/>
          {complete&&<p className="mars-sunset-question">화성에서 푸른빛이 가장 뚜렷했던 곳은?</p>}
        </div>}
      </div>
      <aside className="mars-sunset-rail" aria-label="일몰 관측 조작">
        <button data-testid="mars-sunset-play" className={priority('play')} onClick={togglePlay} aria-pressed={playing} disabled={Boolean(count)||busy}>{playing?'노을 일시정지':t>=1?'노을 다시 재생':'노을 재생'}</button>
        <button data-testid="mars-sunset-sun" onClick={()=>setLook(0)} disabled={busy}>해 쪽 보기</button>
        <button data-testid="mars-sunset-side" onClick={()=>setLook(55)} disabled={busy}>옆 하늘 보기</button>
        <button data-testid="mars-sunset-compare" className={priority('compare')} onClick={toggleCompare} aria-pressed={compare} disabled={busy}>{compare?'비교 닫기':'지구와 나란히 보기'}</button>
        {compare&&!collecting&&!movePrompt&&<button data-testid="mars-sunset-collect" className={priority('collect')} onClick={startCollection} disabled={busy}>하늘색 채집</button>}
        {movePrompt&&<div className="mars-sunset-rail-notice" role="status">
          <p>해가 능선 위에 있을 때 채집할 수 있어요.</p>
          <button data-testid="mars-sunset-move" className={priority('relocate')} onClick={()=>{resetDraft();prepareCollection(SUNSET_REFERENCE_T);}} disabled={busy}>관측하기 좋은 높이로 이동</button>
          <button onClick={()=>{nextFocus.current='mars-sunset-collect';setMovePrompt(false);}}>현재 시각 유지</button>
        </div>}
        {collecting&&<>
          <button data-testid="mars-sunset-sample-view" onClick={()=>setLook(SUNSET_CAPTURE_VIEW.azimuthDeg,SUNSET_CAPTURE_VIEW.elevationDeg)} disabled={busy}>채집 구도</button>
          <button data-testid="mars-sunset-near" className={priority('near')} aria-pressed={Boolean(samples.near)} onClick={()=>choose('near')} disabled={busy}>○ 태양 바로 옆</button>
          <button data-testid="mars-sunset-far" className={priority('far')} aria-pressed={Boolean(samples.far)} onClick={()=>choose('far')} disabled={busy}>◇ 옆으로 먼 하늘</button>
          <button data-testid="mars-sunset-reset" onClick={resetDraft} disabled={busy}>다시 고르기</button>
          <button data-testid="mars-sunset-close-collect" onClick={()=>{resetDraft();nextFocus.current='mars-sunset-collect';setCollecting(false);}} disabled={busy}>채집 닫기</button>
        </>}
        {complete&&<button className="mars-sunset-accent" data-testid="mars-sunset-save" disabled={busy||saveState==='saved'} onClick={()=>void save()}>{busy?'저장 중…':saveState==='saved'?'저장 완료':saveState==='session'?'영구 저장 재시도':'관측 일지에 저장'}</button>}
        {saveState==='photo-failed'&&<div className="mars-sunset-rail-notice" role="status"><p>사진을 만들 수 없어요. 표본 네 개를 저장할 수 있어요.</p><button data-testid="mars-sunset-save-samples" className={priority('samplesOnly')} onClick={()=>void save(true)}>색 표본 4개만 저장</button></div>}
        {saveState==='failed'&&<p className="mars-sunset-rail-notice" role="alert">저장하지 못했어요. 표본을 유지한 채 다시 시도하세요.</p>}
        {onOpenJournal&&!saved&&<button type="button" disabled={busy} data-testid="mars-sunset-open-journal" onClick={onOpenJournal}>관측일지 열기</button>}
        {saved&&<div className="mars-sunset-rail-notice" data-testid="mars-sunset-save-status" role="status">
          <p>{saveState==='saved'?'관측 일지에 저장했어요.':'이 탭에서만 보관 중'}</p>
          {onJournal&&<button data-testid="mars-sunset-journal" className={priority('journal')} onClick={()=>id.current&&onJournal(id.current)}>저장한 기록 보기</button>}
          <details className="mars-sunset-sources"><summary>실제 관측 사진</summary>
            <a href="https://science.nasa.gov/resource/sunset-sequence-in-mars-gale-crater/" target="_blank" rel="noreferrer">NASA 큐리오시티 일몰 연속사진 ↗</a>
            <a href="https://science.nasa.gov/resource/mastcam-zs-first-martian-sunset/" target="_blank" rel="noreferrer">NASA 퍼서비어런스의 옅은 일몰 ↗</a>
            <a href="https://science.nasa.gov/image-article/apod-2025-june-15-two-worlds-one-sun/" target="_blank" rel="noreferrer">NASA 지구·화성 비교 ↗</a>
          </details>
        </div>}
        <details className="mars-sunset-sources"><summary>과학 설명 보기</summary>
          <p>화성의 미세 먼지가 빛을 방향과 파장에 따라 다르게 산란시켜 낮은 해 가까이에 푸른빛이 두드러질 수 있어요. 지구에서는 해가 낮을 때 짧은 파장의 빛이 시선 밖으로 많이 산란해 노랑·주황·빨강이 두드러져요.</p>
          <a href="https://spaceplace.nasa.gov/blue-sky/en/" target="_blank" rel="noreferrer">NASA 하늘과 일몰의 색 ↗</a>
        </details>
      </aside>
    </div>
    <span className="mars-sunset-sr" role="status" aria-live="polite">{announcement}</span>
  </section>;
}

export default MarsSunsetPanel;
