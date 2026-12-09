import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DAY_MARKERS, DAY_MARKER_IDS, EARTH_DIAMETER_KM, FLIGHT_POLAR_SCALE, GREAT_RED_SPOT_SIZES,
  discToLatLon, latLonToDisc, mapSample, rotationSeconds, returnLeadSeconds, leadDeg, earthDiameters,
  type DayMarkerId,
} from '../jupiter.js';
import { buildJovianWinds, advanceClock, formatDuration, JOVIAN_CLOCK } from './jupiterSystem';
import { JOVIAN_TEXT } from './jupiter-system-texts';
import { showsFlightNote, type JovianLessonProps } from './jupiter-system-routing';
import { JovianCaseCards } from './JovianCaseCards';
import { JovianScienceCard } from './jupiterSystemSvg';
import { kmNumber, useJovianAnimation } from './jovianViewRuntime';
import './jovianViews.css';

const T = JOVIAN_TEXT.winds;
const FRAME = JOVIAN_TEXT.frame;
const I = rotationSeconds('I');
const II = rotationSeconds('II');
const MAP_WIDTH=1024, MAP_HEIGHT=512;
type MapStatus = 'loading' | 'ok' | 'fallback';

function wrap(value:number) { return value - Math.floor(value); }

function fallbackMap() {
  const pixels = new Uint8ClampedArray(MAP_WIDTH*MAP_HEIGHT*4);
  for(let y=0;y<MAP_HEIGHT;y++) for(let x=0;x<MAP_WIDTH;x++){
    const latitude=90-180*y/MAP_HEIGHT;
    const light=Math.floor((latitude+90)/10)%2===0;
    const tick=x%Math.round(MAP_WIDTH/12)<4;
    const index=(y*MAP_WIDTH+x)*4;
    const base=light?[216,195,165]:[169,130,94];
    for(let c=0;c<3;c++) pixels[index+c]=base[c]*(tick?.68:1);
    pixels[index+3]=255;
  }
  return pixels;
}

/** Cache the geometry once for each backing canvas size. The two sampled longitudes alone change with the clock. */
function makeProjection(size:number) {
  const rows:Array<{index:number; row:number; u:number; weight:number; light:number}> = [];
  const radius=size/2;
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const nx=(x+0.5-radius)/radius, ny=(radius-y-0.5)/radius;
    const coordinates=discToLatLon(nx,ny,FLIGHT_POLAR_SCALE);
    if(!coordinates) continue;
    const uv=mapSample(coordinates.latDeg,coordinates.lonDeg,0,0);
    rows.push({index:(y*size+x)*4, row:Math.min(MAP_HEIGHT-1,Math.floor(uv.v*MAP_HEIGHT))*MAP_WIDTH,
      u:uv.uBody,weight:uv.weight,light:.35+.65*Math.sqrt(Math.max(0,1-nx*nx-(ny/FLIGHT_POLAR_SCALE)**2))});
  }
  return rows;
}

function markerDescription(marker:DayMarkerId,time:number) {
  const angle=wrap(time/rotationSeconds(DAY_MARKERS[marker].system)+.5)*360-180;
  const p=latLonToDisc(DAY_MARKERS[marker].latDeg,angle,FLIGHT_POLAR_SCALE);
  if(!p.visible) return T.ariaBehind;
  if(Math.abs(angle)<.5) return '가운데에 있어요';
  return angle<0?`가운데에서 왼쪽으로 ${Math.round(-angle)}°에 있어요`:T.ariaAt(Math.round(angle));
}

function WindsDisk({time, onStatus}: {time:number; onStatus:(status:MapStatus)=>void}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const [size,setSize]=useState(280);
  const [map,setMap]=useState<Uint8ClampedArray>(fallbackMap);
  const projection=useMemo(()=>makeProjection(size),[size]);
  const imageData=useMemo(()=>new ImageData(size,size),[size]);

  useEffect(()=>{
    const target=canvas.current;
    if(!target) return;
    const resize=()=>{
      const displayWidth=target.clientWidth||280;
      setSize(Math.max(1,Math.round(Math.min(280,displayWidth)*Math.min(devicePixelRatio||1,2))));
    };
    resize();
    const observer=new ResizeObserver(resize);
    observer.observe(target);
    window.addEventListener('resize',resize);
    return()=>{observer.disconnect();window.removeEventListener('resize',resize);};
  },[]);
  useEffect(()=>{
    const image=new Image();
    let live=true;
    const fail=()=>{if(live)onStatus('fallback');};
    image.onload=()=>{
      if(!live) return;
      try {
        const source=document.createElement('canvas');
        source.width=MAP_WIDTH; source.height=MAP_HEIGHT;
        const context=source.getContext('2d',{willReadFrequently:true});
        if(!context) throw new Error('No canvas context');
        context.drawImage(image,0,0,MAP_WIDTH,MAP_HEIGHT);
        setMap(context.getImageData(0,0,MAP_WIDTH,MAP_HEIGHT).data);
        onStatus('ok');
      } catch { fail(); }
    };
    image.onerror=fail;
    image.src='./assets/system/tex/jupiter.webp';
    return()=>{live=false; image.onload=null;image.onerror=null;};
  },[onStatus]);

  useEffect(()=>{
    const context=canvas.current?.getContext('2d');
    if(!context) return;
    const pixelData=imageData.data;
    const centralU=.283-time/II, lead=time*(1/I-1/II);
    for(const item of projection){
      const body=(item.row+Math.floor(wrap(centralU+item.u)*MAP_WIDTH))*4;
      const band=(item.row+Math.floor(wrap(centralU+item.u-lead)*MAP_WIDTH))*4;
      for(let rgb=0;rgb<3;rgb++){
        pixelData[item.index+rgb]=(map[body+rgb]*(1-item.weight)+map[band+rgb]*item.weight)*item.light;
      }
      pixelData[item.index+3]=255;
    }
    context.putImageData(imageData,0,0);
    const radius=size/2, zoom=size/280;
    context.strokeStyle='#ffffff80'; context.lineWidth=Math.max(1,zoom);
    context.setLineDash([4*zoom,4*zoom]);
    context.beginPath();context.moveTo(radius,radius*(1-FLIGHT_POLAR_SCALE));context.lineTo(radius,radius*(1+FLIGHT_POLAR_SCALE));context.stroke();
    context.setLineDash([]);
    DAY_MARKER_IDS.forEach((marker,index)=>{
      const definition=DAY_MARKERS[marker];
      const coord=latLonToDisc(definition.latDeg,360*wrap(time/rotationSeconds(definition.system)),FLIGHT_POLAR_SCALE);
      if(!coord.visible) return;
      const x=radius*(1+coord.x),y=radius*(1-coord.y);
      const c=index===0?'#ffd36a':'#7fd1ff';
      context.fillStyle=c;context.strokeStyle='#1b2028';context.lineWidth=zoom;
      context.beginPath();context.moveTo(x,y-6*zoom);context.lineTo(x-5*zoom,y+4*zoom);context.lineTo(x+5*zoom,y+4*zoom);context.closePath();
      context.fill();context.stroke();
      context.font=`${12*zoom}px system-ui`;
      const label=T.markerLabels[index];
      const labelWidth=context.measureText(label).width;
      const tx=Math.max(2*zoom,Math.min(size-labelWidth-2*zoom,x+8*zoom));
      context.fillStyle='#07101bdd'; context.fillRect(tx-2*zoom,y-12*zoom,labelWidth+4*zoom,16*zoom);
      context.fillStyle=c;context.fillText(label,tx,y);
    });
  },[imageData,map,projection,size,time]);

  return <canvas className="jovian-wind-disk" width={size} height={size} ref={canvas} role="img"
    aria-label={T.aria(formatDuration(time),markerDescription('equator',time),markerDescription('midlat',time))}/>;
}

type WindsState = {
  time:number;
  phase:'idle'|'fast'|'slow'|'done';
  hold:number;
  measured:Record<DayMarkerId,boolean>;
  jump:number|null;
};
const INITIAL: WindsState = {time:0,phase:'idle',hold:0,measured:{equator:false,midlat:false},jump:null};

function SpotCard() {
  return <section className="jovian-card">
    <h3>{T.spotTitle}</h3>
    <div className="jovian-scale-bars">
      {GREAT_RED_SPOT_SIZES.map(spot=><div key={spot.id} className="jovian-stack">
        <p>{T.spotRead(spot.label,kmNumber(spot.widthKm),earthDiameters(spot.widthKm).toFixed(1))}</p>
        <div className="jovian-bar-track" aria-hidden="true"><div style={{width:`${spot.widthKm/41000*100}%`,background:'#d99a80'}}/></div>
      </div>)}
      <div className="jovian-stack">
        <p>{T.spotEarth(kmNumber(EARTH_DIAMETER_KM))}</p>
        <div className="jovian-bar-track" aria-hidden="true"><div style={{width:`${EARTH_DIAMETER_KM/41000*100}%`,background:'#7fd1ff'}}/></div>
      </div>
    </div>
    {T.spotNotes.map(line=><p key={line}>{line}</p>)}
  </section>;
}

export function JovianWindsView({reduced,suspended,busy,onRecord}:JovianLessonProps) {
  const [state,setState]=useState<WindsState>(INITIAL);
  const [mapStatus,setMapStatus]=useState<MapStatus>('loading');
  const {time,phase,hold,measured,jump}=state;
  const running=phase==='fast'||phase==='slow';
  const lead=jump===null?time/II*leadDeg(1):leadDeg(jump);
  useJovianAnimation(running&&!reduced,suspended,dt=>{
    setState(current=>{
      if(current.phase==='fast'){
        const advanced=advanceClock(current.time,dt,JOVIAN_CLOCK.windsSecondsPerSecond,[I]);
        return advanced.done?
          {...current,time:I,phase:'slow',hold:JOVIAN_CLOCK.windsPauseSeconds,measured:{...current.measured,equator:true}}:
          {...current,time:advanced.value};
      }
      if(current.phase!=='slow') return current;
      const remaining=Math.max(0,dt-current.hold);
      if(remaining===0) return {...current,hold:Math.max(0,current.hold-dt)};
      const advanced=advanceClock(current.time,remaining,JOVIAN_CLOCK.windsSlowSecondsPerSecond,[II]);
      return {...current,time:advanced.value,hold:0,phase:advanced.done?'done':'slow',
        measured:advanced.done?{equator:true,midlat:true}:current.measured};
    });
  });
  useEffect(()=>{
    if(!reduced) return;
    setState(current=>current.phase==='fast'||current.phase==='slow'?
      {...current,time:II,phase:'done',hold:0,measured:{equator:true,midlat:true}}:current);
  },[reduced]);

  function measure() {
    setState(current=>({...current,time:reduced?II:0,phase:reduced?'done':'fast',hold:0,jump:null,
      measured:reduced?{equator:true,midlat:true}:current.measured}));
  }
  function seek(rotations:number|null) {
    setState(current=>({...current,time:rotations===null?0:rotations*II,phase:'idle',hold:0,jump:rotations}));
  }
  async function record(marker:DayMarkerId) {
    if(!measured[marker]||busy||suspended) return;
    const data=buildJovianWinds(marker);
    if(data) await onRecord(data);
  }

  return <div className="jovian-stack" data-testid="jovian-winds" data-phase={phase}
    data-seconds={Math.round(time)} data-lead={lead.toFixed(1)} data-map={mapStatus}>
    <h2>{T.question}</h2>
    <div className="jovian-course-grid">
      <figure className="jovian-card">
        <WindsDisk time={time} onStatus={setMapStatus}/>
        <figcaption className="jovian-caption">{mapStatus==='fallback'?T.captionFallback:T.caption}</figcaption>
        <div className="jovian-figure-pair">
          <p><span style={{color:'#ffd36a'}}>▲</span> {T.markerLabels[0]}</p>
          <p><span style={{color:'#7fd1ff'}}>▲</span> {T.markerLabels[1]}</p>
        </div>
      </figure>
      <section className="jovian-card">
        <button type="button" className="primary" onClick={measure} disabled={running||suspended}>{T.measure}</button>
        <div className="jovian-controls">
          {!reduced&&<button type="button" onClick={()=>setState(current=>({...current,phase:'idle',hold:0}))} disabled={!running}>{FRAME.pause}</button>}
          <button type="button" onClick={()=>seek(null)}>{FRAME.reset}</button>
        </div>
        <div className="jovian-readout"><strong className="jovian-big-number">{formatDuration(time)}</strong>
          <p>{running?(phase==='slow'?hold>0?'잠시 멈춤':T.clockSlow(formatDuration(time)):T.clock(formatDuration(time))):FRAME.model}</p></div>
        <div className="jovian-measure-readouts" aria-live="polite">
          {measured.equator&&<p className="jovian-readout">{T.returned(T.markers[0],formatDuration(I))}</p>}
          {measured.midlat&&<p className="jovian-readout">{T.returned('중위도의 표시',formatDuration(II))}</p>}
          {measured.midlat&&measured.equator&&<p className="jovian-readout">{T.lead(formatDuration(returnLeadSeconds()))}</p>}
        </div>
        <div className="jovian-controls">
          {DAY_MARKER_IDS.map((marker,index)=><button key={marker} type="button" disabled={!measured[marker]||busy||suspended}
            onClick={()=>void record(marker)}>{T.recordButtons[index]}</button>)}
        </div>
        <p className="jovian-caption">{measured.equator&&measured.midlat?T.recordHint:T.recordWait}</p>
        <div className="jovian-controls">{[1,10,100].map((count,index)=><button type="button" key={count} aria-pressed={jump===count}
          onClick={()=>seek(count)}>{T.jumps[index]}</button>)}</div>
        {jump!==null&&<p className="jovian-readout" role="status">{T.jumpRead(jump,Math.round(leadDeg(jump)))}</p>}
        <p>{T.lap}</p>
      </section>
    </div>
    <JovianScienceCard title={T.magneticTitle} lines={T.magnetic}/>
    <SpotCard/>
    <JovianScienceCard title={FRAME.science} lines={T.science}/>
    {showsFlightNote('winds')&&<JovianScienceCard title={FRAME.flightTitle} lines={[T.flight]}/>}
    <JovianCaseCards view="winds"/>
  </div>;
}
