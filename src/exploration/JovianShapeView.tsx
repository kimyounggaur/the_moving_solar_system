import React, { useId, useState } from 'react';
import {
  DAY_HOURS_REAL,DAY_HOURS_MIN,DAY_HOURS_MAX,DAY_HOURS_STEP,DAY_HOURS_PRESETS,
  JUPITER_EQ_RADIUS_KM,EARTH_DIAMETER_KM,SHAPE_IDS,SHAPES,
  shapeForDay,flattening,equatorSpeedKmH,spinRatio,scaleReading,type DayShape,
} from '../jupiter.js';
import { buildJovianShape } from './jupiterSystem';
import { JOVIAN_TEXT } from './jupiter-system-texts';
import { showsFlightNote,type JovianLessonProps } from './jupiter-system-routing';
import { JovianScienceCard } from './jupiterSystemSvg';
import { kmNumber } from './jovianViewRuntime';
import './jovianViews.css';

const T=JOVIAN_TEXT.shape;
const FRAME=JOVIAN_TEXT.frame;
const formatHours=(hours:number)=>Number(hours.toFixed(1));
const diameterDifference=(shape:DayShape)=>Math.round(shape.eqDiameterKm)-Math.round(shape.polarDiameterKm);

function ShapeFigure({shape,compare,reduced}:{shape:DayShape;compare:boolean;reduced:boolean}) {
  const clip=useId();
  const rx=shape.eqKm*120/JUPITER_EQ_RADIUS_KM, ry=shape.polarKm*120/JUPITER_EQ_RADIUS_KM;
  const left=180-rx,right=180+rx,top=140-ry,bottom=140+ry;
  const transition=reduced?undefined:'jovian-shape-transition';
  const eq=kmNumber(shape.eqDiameterKm), polar=kmNumber(shape.polarDiameterKm);
  return <figure className="jovian-card">
    <svg className="jovian-chart" viewBox="0 0 360 310" role="img" aria-label={T.aria(formatHours(shape.dayHours),eq,polar)}>
      <defs><clipPath id={clip}><ellipse cx="180" cy="140" rx={rx} ry={ry} className={transition}/></clipPath></defs>
      <ellipse cx="180" cy="140" rx={rx} ry={ry} fill="#d9a066" className={transition}/>
      <g clipPath={`url(#${clip})`} fill="#8e5535" opacity=".39">
        {[-.73,-.45,-.22,.2,.49,.77].map((ratio,index)=><rect key={ratio} x="43" y={140+ry*ratio} width="274" height={index%2?8:13}/>)}
      </g>
      <line x1="180" x2="180" y1="4" y2="268" stroke="#d8e3ef" strokeWidth="1.5" strokeDasharray="4 4"/>
      <path d="M166 14 A16 5 0 1 1 193 14 M187 10 L193 14 L187 17" fill="none" stroke="#d8e3ef" strokeWidth="1.5"/>
      {compare&&<circle cx="180" cy="140" r={rx} stroke="#f9db96" fill="none" strokeDasharray="4 3" strokeWidth="1.5" className={transition}/>}
      <g stroke="#7fd1ff" strokeWidth="1.5">
        <line x1={left} x2={right} y1="275" y2="275"/>
        <path d={`M${left} 269 V281 M${right} 269 V281`}/>
        <path d={`M${left} 140 V267 M${right} 140 V267`} strokeDasharray="2 4" opacity=".42"/>
      </g>
      <text x="180" y="294" fontSize="12" fontWeight="600" fill="#7fd1ff" textAnchor="middle">{T.eqRuler(eq)}</text>
      <g stroke="#ffb86b" strokeWidth="1.5">
        <line x1="328" x2="328" y1={top} y2={bottom}/>
        <path d={`M322 ${top} H334 M322 ${bottom} H334`}/>
        <path d={`M180 ${top} H320 M180 ${bottom} H320`} strokeDasharray="2 4" opacity=".42"/>
      </g>
      <text transform="translate(346 140) rotate(-90)" fontSize="12" fontWeight="600" fill="#ffb86b" textAnchor="middle">{T.polarRuler(polar)}</text>
    </svg>
    <figcaption className="jovian-caption">{T.caption}</figcaption>
  </figure>;
}

function PlanetComparison() {
  const colors=['#6fb1ff','#d9a066','#d7c9aa'];
  return <>
    <section className="jovian-card">
      <h3>{T.trioTitle}</h3>
      <svg className="jovian-chart" viewBox="0 0 360 115" role="img" aria-label="같은 가로 지름으로 견준 지구, 목성, 토성의 윤곽">
        {SHAPE_IDS.map((planet,index)=><g key={planet}>
          <ellipse cx={60+120*index} cy="48" rx="40" ry={40*(1-flattening(planet))} fill={colors[index]}/>
          <text x={60+120*index} y="105" textAnchor="middle" fontSize="12">{SHAPES[planet].name}</text>
        </g>)}
      </svg>
      <table>
        <thead><tr><th scope="col">항목</th>{SHAPE_IDS.map(id=><th key={id} scope="col">{SHAPES[id].name}</th>)}</tr></thead>
        <tbody>
          <tr><th scope="row">{T.trioRows[0]}</th>{SHAPE_IDS.map(id=><td key={id}>{formatHours(SHAPES[id].dayHours)}시간</td>)}</tr>
          <tr><th scope="row">{T.trioRows[1]}</th>{SHAPE_IDS.map(id=><td key={id}>{(flattening(id)*100).toFixed(2)}%</td>)}</tr>
          <tr><th scope="row">{T.trioRows[2]}</th>{SHAPE_IDS.map(id=><td key={id}>시속 {kmNumber(equatorSpeedKmH(id))} km</td>)}</tr>
        </tbody>
      </table>
    </section>
    <section className="jovian-card">
      <h3>{T.whyTitle}</h3>
      <div className="jovian-scale-bars">{SHAPE_IDS.map((id,index)=>{
        const ratio=spinRatio(id);
        return <div key={id}>
          <p>{SHAPES[id].name} {(ratio*100).toFixed(id==='earth'?2:1)}%</p>
          <div className="jovian-bar-track" aria-hidden="true"><div style={{width:`${ratio/spinRatio('saturn')*100}%`,background:colors[index]}}/></div>
        </div>;
      })}</div>
      {T.why.map(line=><p key={line}>{line}</p>)}
    </section>
    <section className="jovian-card">
      <h3>{T.scaleTitle}</h3>
      <div className="jovian-scale-bars">{SHAPE_IDS.map((id,index)=><div key={id}>
        <p>{T.scaleRead(SHAPES[id].name,scaleReading(id).toFixed(1))}</p>
        <div className="jovian-bar-track" aria-hidden="true"><div style={{width:`${scaleReading(id)}%`,background:colors[index]}}/></div>
      </div>)}</div>
      <p>{T.scaleNote}</p>
    </section>
  </>;
}

export function JovianShapeView({reduced,suspended,busy,onRecord}:JovianLessonProps) {
  const sliderId=useId();
  const [hours,setHours]=useState(DAY_HOURS_REAL);
  const [compare,setCompare]=useState(false);
  const shape=shapeForDay(hours), isReal=hours===DAY_HOURS_REAL;
  const difference=diameterDifference(shape);
  async function record() {
    const data=buildJovianShape(hours);
    if(data&&!busy&&!suspended) await onRecord(data);
  }
  return <div className="jovian-stack" data-testid="jovian-shape" data-hours={hours}
        data-eq={Math.round(shape.eqDiameterKm)} data-polar={Math.round(shape.polarDiameterKm)} data-compare={String(compare)}>
    <h2>{T.question}</h2>
    <div className="jovian-course-grid">
      <ShapeFigure shape={shape} compare={compare} reduced={reduced}/>
      <section className="jovian-card">
        <button type="button" aria-pressed={compare} onClick={()=>setCompare(v=>!v)}>{T.compare}</button>
        <label htmlFor={sliderId}>{T.slider} · {formatHours(hours)}시간{isReal?' (실제)':''}</label>
        <input id={sliderId} type="range" min={DAY_HOURS_MIN} max={DAY_HOURS_MAX} step={DAY_HOURS_STEP}
          value={isReal?10:hours} aria-valuetext={isReal?T.sliderReal(formatHours(hours)):T.dayRead(formatHours(hours))}
          onChange={event=>setHours(Number(event.currentTarget.value))}/>
        <div className="jovian-controls">{DAY_HOURS_PRESETS.map((preset,index)=>
          <button key={preset} type="button" aria-pressed={hours===preset} onClick={()=>setHours(preset)}>{T.presets[index]}</button>)}</div>
        <div className="jovian-result" aria-live="polite">
          <strong className="jovian-big-number">{T.flattening((shape.flattening*100).toFixed(2))}</strong>
          <p>{T.eqRuler(kmNumber(shape.eqDiameterKm))}</p>
          <p>{T.polarRuler(kmNumber(shape.polarDiameterKm))}</p>
          <strong>{T.difference(kmNumber(difference),Math.round(difference/EARTH_DIAMETER_KM*100))}</strong>
        </div>
        <p className="jovian-caption">{T.thought}</p>
        <p className="jovian-caption">{T.model}</p>
        <button className="primary" type="button" disabled={busy||suspended} onClick={()=>void record()}>{FRAME.record}</button>
        <p className="jovian-caption">{T.recordHint}</p>
      </section>
    </div>
    <PlanetComparison/>
    <JovianScienceCard title={FRAME.science} lines={T.science}/>
    {showsFlightNote('shape')&&<JovianScienceCard title={FRAME.flightTitle} lines={[T.flight]}/>}
  </div>;
}
