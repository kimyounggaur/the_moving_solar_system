import React, { useId, useState } from 'react';
import {
  JUPITER_A_AU, JUPITER_SYNODIC_DAYS, JUPITER_EQ_RADIUS_KM,
  JUPITER_POLAR_RADIUS_KM, MOONS, MOON_IDS, MAX_LIGHT_DELAY_SECONDS,
  earthJupiterAU, lightSeconds, lightDelaySeconds, eclipsesSince, shadowAxisOffsetKm, isEclipsed,
} from '../jupiter-moons.js';
import {
  advanceClock, buildJovianLight, formatDuration, JOVIAN_CLOCK,
  JOVIAN_LIGHT_DAY_MAX, JOVIAN_LIGHT_RECORD_DAY_MAX, JOVIAN_LIGHT_PRESET_DAYS,
} from './jupiterSystem';
import { JOVIAN_TEXT } from './jupiter-system-texts';
import { showsFlightNote, type JovianLessonProps } from './jupiter-system-routing';
import { JovianCaseCards } from './JovianCaseCards';
import { JovianScienceCard } from './jupiterSystemSvg';
import { kmNumber, useJovianAnimation } from './jovianViewRuntime';
import './jovianViews.css';

const T = JOVIAN_TEXT.light;
const FRAME = JOVIAN_TEXT.frame;
const NEAR = earthJupiterAU(0);
const SCALE = 46;

function orbitPoint(angle: number, r = SCALE) {
  const radians = angle * Math.PI / 180;
  return { x: 56 + r * Math.cos(radians), y: 100 - r * Math.sin(radians) };
}

function EarthJupiter({day, pathSeconds}: {day:number; pathSeconds:number|null}) {
  const earth = orbitPoint(day * 360 / JUPITER_SYNODIC_DAYS);
  const jupiter = orbitPoint(0, JUPITER_A_AU * SCALE);
  const distance = earthJupiterAU(day);
  const line = (fraction: number) => ({
    x: jupiter.x + fraction * (earth.x - jupiter.x), y: jupiter.y + fraction * (earth.y - jupiter.y),
  });
  const near = line(NEAR / distance);
  const light = pathSeconds === null ? null : line(pathSeconds / lightSeconds(distance));
  const hiddenStart = orbitPoint(136), hiddenEnd = orbitPoint(180);
  const orbitStart = orbitPoint(20, JUPITER_A_AU * SCALE), orbitEnd = orbitPoint(-20, JUPITER_A_AU * SCALE);
  const ux = (earth.x - jupiter.x) / (distance * SCALE), uy = (earth.y - jupiter.y) / (distance * SCALE);
  return <figure className="jovian-card jovian-view-figure jovian-course-orbit">
    <svg className="jovian-chart" viewBox="0 0 360 200" role="img" aria-label={T.aria(day, distance.toFixed(2))}>
      <circle cx="56" cy="100" r="46" fill="none" stroke="#5b8fd9" opacity=".6"/>
      <path d={`M${hiddenStart.x} ${hiddenStart.y} A46 46 0 0 0 ${hiddenEnd.x} ${hiddenEnd.y}`} fill="none" stroke="#c98b8b" strokeDasharray="3 3" strokeWidth="3"/>
      <text x="10" y="40" fontSize="10" fill="#f0b2b2">{T.hiddenArc}</text>
      <path d={`M${orbitStart.x} ${orbitStart.y} A${JUPITER_A_AU*SCALE} ${JUPITER_A_AU*SCALE} 0 0 1 ${orbitEnd.x} ${orbitEnd.y}`} stroke="#8fa0b5" opacity=".4" fill="none"/>
      <path d={`M${jupiter.x} 94 h32 v12 h-32 Z`} fill="#05070d"/>
      <line x1={jupiter.x} y1={jupiter.y} x2={near.x} y2={near.y} stroke="#7fd1ff" strokeWidth="2"/>
      <line x1={near.x} y1={near.y} x2={earth.x} y2={earth.y} stroke="#ffb86b" strokeWidth="3"/>
      <line x1={near.x - uy*5} y1={near.y + ux*5} x2={near.x + uy*5} y2={near.y - ux*5} stroke="#7fd1ff" strokeWidth="2"/>
      <text x={near.x} y={near.y+19} textAnchor="middle" fontSize="11" fill="#a4dcff">{T.oppositionMark}</text>
      <circle cx="56" cy="100" r="7" fill="#ffd36a"/>
      <circle cx={jupiter.x} cy={jupiter.y} r="6" fill="#d9a066"/>
      <circle cx={earth.x} cy={earth.y} r="4" fill="#6fb1ff"/>
      <text x="56" y="119" textAnchor="middle" fontSize="11">{FRAME.names.sun}</text>
      <text x={jupiter.x} y="84" textAnchor="middle" fontSize="11">{FRAME.names.jupiter}</text>
      <text x={Math.max(20, earth.x)} y={earth.y-10} textAnchor="middle" fontSize="11">{FRAME.names.earth}</text>
      {light && <circle cx={light.x} cy={light.y} r="2.5" fill="white"/>}
      <text x="350" y="191" textAnchor="end" fontSize="10">1 AU = 46 px</text>
    </svg>
    <figcaption className="jovian-caption">{T.caption}</figcaption>
  </figure>;
}

function EclipseFigure({clock, completed, reduced}: {clock:number; completed:boolean; reduced:boolean}) {
  const timeX = 30 + 300 * Math.max(0, clock) / MAX_LIGHT_DELAY_SECONDS;
  return <figure className="jovian-card jovian-view-figure jovian-course-eclipse">
    <h3>{T.insetTitle}</h3>
    <svg className="jovian-chart" viewBox="0 0 360 150" role="img"
      aria-label={completed ? `${T.seen}, ${T.late(formatDuration(clock))}` : T.measuring}>
      <g fill="#ffd36a" fontSize="10"><text x="10" y="23">햇빛 →</text></g>
      <path d="M25 36 H105 M25 50 H91 M25 64 H86" stroke="#ffd36a" opacity=".6" strokeDasharray="4 3"/>
      <path d="M20 95 L5 81 M5 81 L18 81 M5 81 L5 94" stroke="#8fa0b5" fill="none"/>
      <text x="7" y="108" fontSize="10" fill="#b4c1d2">{T.toEarth}</text>
      <rect x="120" y="49" width="240" height="52" fill="#05070d" opacity=".85"/>
      <text x="262" y="78" textAnchor="middle" fontSize="10">{T.shadow}</text>
      <circle cx="120" cy="75" r="62" stroke="#f2d34f" opacity=".5" fill="none"/>
      <circle cx="120" cy="75" r="26" fill="#d9a066"/>
      <path d="M99 60 H141 M95 72 H145 M95 84 H145 M100 92 H140" stroke="#8e5837" strokeWidth="2"/>
      <circle cx="176.3" cy="49" r="5" fill="#f2d34f" opacity={completed?1:.25} style={reduced ? undefined : {transition:'opacity .4s'}}/>
      <text x="188" y="44" fontSize="11" fill="#f2d34f">{FRAME.names.io}</text>
      <text x="120" y="80" fontSize="10" textAnchor="middle" fill="#2c1c16">{FRAME.names.jupiter}</text>
    </svg>
    <svg className="jovian-chart" viewBox="0 0 360 60" role="img" aria-label={`${T.forecast}, ${formatDuration(Math.max(0, clock))}`}>
      <rect x="30" y="22" width="300" height="8" rx="4" fill="#2d3848"/>
      <rect x="30" y="22" width={Math.min(300,timeX-30)} height="8" rx="4" fill="#ffb86b"/>
      <path d="M30 16 V36" stroke={clock>=0?'#7fd1ff':'#607287'} strokeWidth="2"/>
      <text x="30" y="12" textAnchor="middle" fontSize="11" fill={clock>=0?'#7fd1ff':'#9aa6b7'}>{T.forecast}</text>
      {completed && <g><path d={`M${timeX} 17 V38`} stroke="#ffb86b" strokeWidth="2"/>
        <text x={Math.max(45,timeX)} y="50" textAnchor="middle" fontSize="11" fill="#ffb86b">{T.seen}</text></g>}
      <text x="330" y="12" textAnchor="end" fontSize="10">{formatDuration(MAX_LIGHT_DELAY_SECONDS)}</text>
    </svg>
    <p className="jovian-caption">{T.forecastNote}</p>
    <figcaption className="jovian-caption">{T.insetCaption}</figcaption>
  </figure>;
}

function CallistoCard() {
  const [angle,setAngle] = useState(0);
  const points = MOON_IDS.map(id => ({id, x:30+MOONS[id].aKm / JUPITER_EQ_RADIUS_KM*11.4}));
  const shadowY = (x:number) => 60 + (x-30)*Math.sin(angle*Math.PI/180);
  const halfShadow = 11.4*JUPITER_POLAR_RADIUS_KM/JUPITER_EQ_RADIUS_KM;
  const caught = isEclipsed('callisto', angle);
  return <section className="jovian-card">
    <h3>{T.callistoTitle}</h3>
    <svg className="jovian-chart" viewBox="0 0 360 120" role="img" aria-label={T.callistoRead(angle, kmNumber(shadowAxisOffsetKm('callisto',angle)))}>
      <path d={`M30 ${60-halfShadow} L350 ${shadowY(350)-halfShadow} L350 ${shadowY(350)+halfShadow} L30 ${60+halfShadow} Z`} fill="#695779" opacity=".65"/>
      <line x1="30" y1="60" x2="350" y2="60" stroke="#9aaabc" strokeDasharray="3 3"/>
      <ellipse cx="30" cy="60" rx="11.4" ry={halfShadow} fill="#d9a066"/>
      {points.map(({id,x}) => <g key={id}>
        <line x1={x} x2={x} y1="54" y2="66" stroke="#b8c9da"/>
        <circle cx={x} cy="60" r="3" fill={isEclipsed(id,angle)?'#8da2b8':'#ffd36a'}/>
        <text x={x} y="48" fontSize="10" textAnchor="middle">{MOONS[id].name}</text>
      </g>)}
      <text x="30" y="80" textAnchor="middle" fontSize="10">{FRAME.names.jupiter}</text>
      <text x="348" y="110" textAnchor="end" fontSize="11" fill="#ffb86b">{angle}°</text>
    </svg>
    <div className="jovian-controls" aria-label={T.callistoTitle}>
      {[0,2,3.13].map((step,index)=><button type="button" key={step} aria-pressed={angle===step} onClick={()=>setAngle(step)}>{T.callistoSteps[index]}</button>)}
    </div>
    <p>{T.callistoRead(angle,kmNumber(shadowAxisOffsetKm('callisto',angle)))}</p>
    <p className="jovian-readout" aria-live="polite">{caught?T.callistoIn:T.callistoOut}</p>
    <p>{T.callistoNote}</p>
  </section>;
}

type LightState = { phase: 'idle'|'running'|'done'; clock:number; pathClock:number|null };
const INITIAL: LightState = { phase:'idle', clock:-240, pathClock:null };

export function JovianLightView({ reduced, suspended, busy, onRecord }: JovianLessonProps) {
  const sliderId = useId();
  const [day,setDay] = useState<number>(0);
  const [state,setState] = useState<LightState>(INITIAL);
  const {phase,clock,pathClock}=state;
  const distance=earthJupiterAU(day), delay=lightDelaySeconds(day), travel=lightSeconds(distance);
  const extra=distance-NEAR, unavailable=day>JOVIAN_LIGHT_RECORD_DAY_MAX;
  const measuring=phase==='running', pathMoving=pathClock!==null&&pathClock<travel;
  useJovianAnimation((measuring||pathMoving)&&!reduced,suspended,dt=>{
    setState(current=>{
      const result=current.phase==='running'?advanceClock(current.clock,dt,JOVIAN_CLOCK.eclipseSecondsPerSecond,[delay]):null;
      const pathResult=current.pathClock!==null&&current.pathClock<travel?advanceClock(current.pathClock,dt,JOVIAN_CLOCK.lightSecondsPerSecond,[travel]):null;
      return {...current, clock:result?.value??current.clock, phase:result?.done?'done':current.phase,
        pathClock:pathResult?.value??current.pathClock};
    });
  });
  React.useEffect(()=>{
    if (!reduced) return;
    setState(current=>({...current,phase:current.phase==='running'?'done':current.phase,
      clock:current.phase==='running'?delay:current.clock,pathClock:current.pathClock===null?null:travel}));
  },[reduced,delay,travel]);

  function changeDay(next:number) {
    setDay(next);
    setState(INITIAL);
  }
  function measure() {
    if (unavailable) return;
    setState(current=>({...current,phase:reduced?'done':'running',clock:reduced?delay:-240}));
  }
  async function record() {
    if (phase!=='done'||unavailable||busy) return;
    const measurement=buildJovianLight(day);
    if (measurement) await onRecord(measurement);
  }

  return <div className="jovian-stack" data-testid="jovian-light" data-day={day} data-distance={distance.toFixed(2)}
    data-phase={phase} data-delay={Math.round(delay)}>
    <h2>{T.question}</h2>
    <div className="jovian-course-grid jovian-light-grid">
      <EarthJupiter day={day} pathSeconds={pathClock}/>
      <section className="jovian-card jovian-course-settings">
        <label htmlFor={sliderId}>{T.slider} · {day===0?T.presets[0]:T.day(day)}</label>
        <input id={sliderId} type="range" min="0" max={JOVIAN_LIGHT_DAY_MAX} step="1" value={day}
          aria-valuetext={T.day(day)} onChange={e=>changeDay(Number(e.currentTarget.value))}/>
        <div className="jovian-controls">{JOVIAN_LIGHT_PRESET_DAYS.map((preset,i)=>
          <button key={preset} type="button" aria-pressed={day===preset} onClick={()=>changeDay(preset)}>{T.presets[i]}</button>)}</div>
        <div className="jovian-readout"><p>{T.distance(distance.toFixed(2))}</p><strong className="jovian-big-number">{T.lightTime(formatDuration(travel))}</strong></div>
      </section>
      <EclipseFigure clock={clock} completed={phase==='done'} reduced={reduced}/>
      <section className="jovian-card jovian-course-measure">
        {unavailable && <p className="jovian-readout" role="status">{T.hidden}</p>}
        {day===JOVIAN_LIGHT_DAY_MAX && <p>{T.max}</p>}
        <div className="jovian-controls"><button type="button" disabled={unavailable||measuring||suspended} className="primary" onClick={measure}>{T.measure}</button></div>
        <div className="jovian-readout" aria-live="polite">
          {phase==='done'?<>
            <p>{day===0?T.onTime:T.late(formatDuration(delay))}</p>
            {day>0&&<p>{T.eclipses(eclipsesSince(day))}</p>}
          </>:<p>{measuring?T.measuring:T.recordWait}</p>}
        </div>
        <button type="button" disabled={pathMoving||suspended} onClick={()=>setState(current=>({...current,pathClock:reduced?travel:0}))}>{T.path}</button>
        <p className="jovian-caption">{T.pathNote}</p>
        <p>{T.pathRead(NEAR.toFixed(2),distance.toFixed(2),extra.toFixed(2))}</p>
        <h3>{T.divide}</h3>
        {day>=30&&phase==='done'?
          <p className="jovian-readout">{T.divideRead(formatDuration(delay),extra.toFixed(2),formatDuration(delay/extra))}</p>:
          <p>{day<30?T.divideWait:T.recordWait}</p>}
        <button type="button" disabled={phase!=='done'||unavailable||busy||suspended} onClick={()=>void record()}>{FRAME.record}</button>
        <p className="jovian-caption">{T.recordHint}</p>
      </section>
    </div>
    <JovianScienceCard title={T.roemerTitle} lines={T.roemer}/>
    <CallistoCard/>
    <JovianScienceCard title={FRAME.science} lines={T.science}/>
    {showsFlightNote('light')&&<JovianScienceCard title={FRAME.flightTitle} lines={[T.flight]}/>}
    <JovianCaseCards view="light"/>
  </div>;
}
