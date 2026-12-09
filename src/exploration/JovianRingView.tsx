import React,{ useId,useState } from 'react';
import {
  dustBrightness,iceBrightness,scatterDeg,PHASE_MIN_DEG,PHASE_MAX_DEG,PHASE_PRESETS_DEG,
  REFERENCE_PHASE_DEG,RING_PARTS,RING_MOONS,JUPITER_EQ_RADIUS_KM,synchronousOrbitKm,maxEarthPhaseDeg,
} from '../jupiter-rings.js';
import { buildJovianRing,formatBrightness,JOVIAN_PHASE_STEP_DEG,JOVIAN_BACK_PHASE_MAX_DEG,JOVIAN_FORWARD_PHASE_MIN_DEG } from './jupiterSystem';
import { JOVIAN_TEXT } from './jupiter-system-texts';
import { showsFlightNote,type JovianLessonProps } from './jupiter-system-routing';
import { JovianCaseCards } from './JovianCaseCards';
import { JovianScienceCard } from './jupiterSystemSvg';
import { kmNumber } from './jovianViewRuntime';
import './jovianViews.css';

const T=JOVIAN_TEXT.ring;
const FRAME=JOVIAN_TEXT.frame;
const positionLabel=(angle:number)=>T.presets[angle<=JOVIAN_BACK_PHASE_MAX_DEG?0:angle>=JOVIAN_FORWARD_PHASE_MIN_DEG?2:1];
function point(angle:number,r=92) {
  return {x:180-r*Math.cos(angle*Math.PI/180),y:110-r*Math.sin(angle*Math.PI/180)};
}
function RingOrbit({angle,dust,ice}:{angle:number;dust:number;ice:number}) {
  const observer=point(angle),start=point(0),edge=point(maxEarthPhaseDeg()),arc=point(angle,40);
  const arrowId=useId();
  return <figure className="jovian-card jovian-course-orbit">
    <svg className="jovian-chart" viewBox="0 0 360 220" role="img"
      aria-label={T.aria(angle,positionLabel(angle),formatBrightness(dust),formatBrightness(ice))}>
      <defs><marker id={arrowId} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto">
        <path d="M0 0 L5 2.5 L0 5 Z" fill="#ffd36a"/>
      </marker></defs>
      <text x="16" y="151" fill="#ffd36a" fontSize="11">{T.sunlight}</text>
      {[128,142,156].map(y=><line key={y} x1="13" y1={y} x2="129" y2={y} opacity=".65" stroke="#ffd36a"
        markerEnd={`url(#${arrowId})`}/>)}
      <circle cx="180" cy="110" r="92" stroke="#8fa0b5" fill="none" opacity=".65"/>
      <path d={`M${start.x} ${start.y} A92 92 0 0 1 ${edge.x} ${edge.y}`} stroke="#6fb1ff" strokeWidth="6" fill="none"/>
      <path d="M88 110 L58 190 H12" stroke="#6fb1ff" fill="none"/>
      <text x="12" y="203" fontSize="10" fill="#7fd1ff">{T.earthRange}</text>
      <circle cx="180" cy="110" r="24.5" stroke="#d8b89a" strokeWidth="1.5" fill="none"/>
      <circle cx="180" cy="110" r="14" fill="#3a2c20"/>
      <path d="M180 96 A14 14 0 0 0 180 124 Z" fill="#d9a066"/>
      <text x="180" y="114" textAnchor="middle" fill="#f8e3c9" fontSize="8">{FRAME.names.jupiter}</text>
      {angle>0&&<path d={`M140 110 A40 40 0 0 1 ${arc.x} ${arc.y}`} stroke="#7fd1ff" strokeWidth="1.5" fill="none" strokeDasharray="2 2"/>}
      <path d={`M15 85.5 H180 L${observer.x} ${observer.y}`} fill="none" stroke="#ffb86b" strokeWidth="1.5"/>
      <circle cx="180" cy="85.5" r="3" fill="#ffb86b"/>
      <text x="205" y="77" fontSize="10" fill="#ffb86b">산란각 {scatterDeg(angle)}°</text>
      <g transform={`translate(${observer.x} ${observer.y}) rotate(${angle})`}>
        <path d="M7 0 L-5 -6 L-5 6 Z" fill="#ffffff" stroke="#455b7b"/>
      </g>
      <text x={Math.min(312,Math.max(49,observer.x))} y={Math.max(12,observer.y-12)} textAnchor="middle" fontSize="11">{T.viewer}</text>
      <text x="350" y="189" textAnchor="end" fontSize="12" fill="#7fd1ff">보는 각 {angle}°</text>
    </svg>
    <figcaption className="jovian-caption">{T.caption}</figcaption>
  </figure>;
}

function RingLook({phase,brightness,index}:{phase:number;brightness:number;index:number}) {
  const cosine=Math.cos(phase*Math.PI/180);
  const terminator=`A${Math.abs(cosine)*30} 30 0 0 ${cosine>0?0:1} 85 30`;
  const alpha=index===0?Math.min(1,.04*brightness**.6):Math.min(1,.6*brightness**.5);
  return <figure>
    <svg viewBox="0 0 170 120" role="img" aria-label={`${T.viewLabels[index]}, ${T.meterRead(formatBrightness(brightness))}`}>
      <path d="M32.5 60 A52.5 3 0 0 1 137.5 60" stroke="#d8b89a" strokeWidth="1.5" opacity={alpha} fill="none"/>
      <circle cx="85" cy="60" r="30" fill="#1a1410"/>
      <path d={`M85 30 A30 30 0 0 0 85 90 ${terminator} Z`} fill="#d9a066"/>
      <path d="M32.5 60 A52.5 3 0 0 0 137.5 60" stroke="#d8b89a" strokeWidth="1.5" opacity={alpha} fill="none"/>
      <text x="85" y="108" textAnchor="middle" fontSize="11" fill="#f9db96">{T.meterRead(formatBrightness(brightness))}</text>
    </svg>
    <figcaption>{T.viewLabels[index]}</figcaption>
  </figure>;
}

function BrightnessMeter({label,brightness,color}:{label:string; brightness:number; color:string}) {
  const percent=Math.max(0,Math.min(100,(Math.log10(brightness)+4)/7*100));
  return <div className="jovian-stack">
    <div><p>{label}</p><strong className="jovian-big-number" aria-live="polite">{T.meterRead(formatBrightness(brightness))}</strong></div>
    <div className="jovian-bar-track" aria-hidden="true"><div style={{width:`${percent}%`,minWidth:0,background:color}}/></div>
    <div className="jovian-log-ticks" aria-hidden="true">{[.001,.01,.1,1,10,100].map(value=>
      <span key={value} style={{left:`${(Math.log10(value)+4)/7*100}%`}}>{value}</span>)}</div>
  </div>;
}

function RingMaterialsCard() {
  const x=(radius:number)=>20+radius*97/JUPITER_EQ_RADIUS_KM;
  const moonValues=Object.values(RING_MOONS);
  const ringColors=['#7b789c','#f1c887','#bba98d','#857f95'];
  // The labels for the close inner pair use a different line so both points remain visible.
  const labelY=[25,13,25,25], labelX=[165,217,272,321];
  return <section className="jovian-card">
    <h3>{T.sourceTitle}</h3>
    <svg className="jovian-chart" viewBox="0 0 360 110" role="img" aria-label="목성 안쪽 네 위성의 궤도와 먼지 고리의 바깥 끝 위치를 실제 비율로 비교">
      <path d="M20 2 A97 97 0 0 1 117 99 H20 Z" fill="#a87448" opacity=".86"/>
      <text x="32" y="94" fontSize="11">{FRAME.names.jupiter}</text>
      {RING_PARTS.map((ring,index)=><g key={ring.id}>
        <rect x={x(ring.innerKm)} y={45+index*12} width={x(ring.outerKm)-x(ring.innerKm)} height="9" fill={ringColors[index]}/>
      </g>)}
      <line x1={x(synchronousOrbitKm())} x2={x(synchronousOrbitKm())} y1="28" y2="103" stroke="#7fd1ff" strokeDasharray="3 3"/>
      <text x={x(synchronousOrbitKm())} y="108" textAnchor="middle" fontSize="9" fill="#7fd1ff">동기 궤도</text>
      {moonValues.map((moon,index)=><g key={moon.id}>
        <path d={`M${x(moon.aKm)} 40 L${labelX[index]} ${labelY[index]+4}`} stroke="#d8e3ef" opacity=".7"/>
        <circle cx={x(moon.aKm)} cy="40" r="2" fill={index%2?'#ffb86b':'#ffd36a'}/>
        <text x={labelX[index]} y={labelY[index]} textAnchor="middle" fontSize="9.2">{moon.name}</text>
      </g>)}
    </svg>
    <p className="jovian-caption">{T.sourceScale}</p>
    <table>
      <thead><tr><th scope="col">고리</th><th scope="col">거리 (km)</th><th scope="col">두께 (km)</th></tr></thead>
      <tbody>{RING_PARTS.map((ring,index)=><tr key={ring.id}><th scope="row"><span style={{color:ringColors[index]}}>■</span> {ring.name}</th>
        <td>{kmNumber(ring.innerKm)}–{kmNumber(ring.outerKm)}</td><td>{kmNumber(ring.thicknessKm)}</td></tr>)}</tbody>
    </table>
    <table>
      <thead><tr><th scope="col">위성</th><th scope="col">궤도 반지름 (km)</th><th scope="col">한 바퀴 (시간)</th></tr></thead>
      <tbody>{moonValues.map(moon=><tr key={moon.id}><th scope="row">{moon.name}</th><td>{kmNumber(moon.aKm)}</td><td>{(moon.periodDays*24).toFixed(2)}</td></tr>)}</tbody>
    </table>
    <p>{T.sourceSync}</p>
    {T.source.map(line=><p key={line}>{line}</p>)}
  </section>;
}

export function JovianRingView({suspended,busy,onRecord}:JovianLessonProps) {
  const slider=useId();
  const [phase,setPhase]=useState(REFERENCE_PHASE_DEG);
  const dust=dustBrightness(phase),ice=iceBrightness(phase);
  async function record(){
    if(busy||suspended) return;
    const data=buildJovianRing(phase);
    if(data) await onRecord(data);
  }
  return <div className="jovian-stack" data-testid="jovian-ring" data-phase={phase} data-dust={dust.toFixed(3)} data-ice={ice.toFixed(4)}>
    <h2>{T.question}</h2>
    <div className="jovian-course-grid jovian-ring-grid">
      <RingOrbit angle={phase} dust={dust} ice={ice}/>
      <section className="jovian-card jovian-course-settings">
        <label htmlFor={slider}>{T.slider} · {phase}°</label>
        <input id={slider} type="range" min={PHASE_MIN_DEG} max={PHASE_MAX_DEG} step={JOVIAN_PHASE_STEP_DEG}
          value={phase} aria-valuetext={`${T.slider} ${phase}°, ${positionLabel(phase)}`} onChange={event=>setPhase(Number(event.currentTarget.value))}/>
        <div className="jovian-controls">{PHASE_PRESETS_DEG.map((preset,index)=>
          <button key={preset} type="button" aria-pressed={phase===preset} onClick={()=>setPhase(preset)}>{T.presets[index]}</button>)}</div>
        <p className="jovian-readout">{T.angle(phase,scatterDeg(phase))}</p>
        <BrightnessMeter label={T.meters[0]} brightness={dust} color="#d8b89a"/>
        <BrightnessMeter label={T.meters[1]} brightness={ice} color="#7fd1ff"/>
        <p className="jovian-caption">{T.meterBase}</p>
        <p className="jovian-caption">로그 눈금 · 관측에 맞춘 값이 아니에요.</p>
      </section>
      <section className="jovian-card jovian-course-comparison">
        <h3>{T.viewTitle}</h3>
        <div className="jovian-figure-pair">
          <RingLook phase={phase} brightness={dust} index={0}/>
          <RingLook phase={phase} brightness={ice} index={1}/>
        </div>
        <p className="jovian-caption">{T.viewCaption}</p>
      </section>
      <section className="jovian-card jovian-course-record">
        <button className="primary" type="button" disabled={busy||suspended} onClick={()=>void record()}>{FRAME.record}</button>
        <p className="jovian-caption">{T.recordHint}</p>
      </section>
    </div>
    <JovianScienceCard title={T.earthTitle} lines={T.earth}/>
    <RingMaterialsCard/>
    <JovianScienceCard title={FRAME.science} lines={[...T.science,'얼음 쪽도 고루 빛을 되비추는 큰 공의 학습용 모형이에요. 실제 토성 고리의 밝기를 잰 값은 아니에요.']}/>
    {showsFlightNote('ring')&&<JovianScienceCard title={FRAME.flightTitle} lines={[T.flight]}/>}
    <JovianCaseCards view="ring"/>
  </div>;
}
