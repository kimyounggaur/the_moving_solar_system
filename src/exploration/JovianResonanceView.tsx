import { useEffect, useMemo, useRef, useState } from 'react';
import {
  TEMPOS, beatLongitudes, laplaceAngleDeg, largestGapDeg, meetingSpreadDeg,
  meetings, orbitRadii, tightestGathering, type BeatMoonId, type PairId, type Meeting, type TempoId,
} from '../jupiter-moons.js';
import { JOVIAN_CLOCK, JOVIAN_LINED_ARC_MAX_DEG, JOVIAN_MEETINGS, advanceClock, buildJovianResonance } from './jupiterSystem';
import { showsFlightNote, type JovianLessonProps } from './jupiter-system-routing';
import { JOVIAN_TEXT } from './jupiter-system-texts';
import { JovianCaseCards } from './JovianCaseCards';
import { MoonBeatCounter } from './MoonBeatCounter';
import { JovianScienceCard, orbitPoint } from './jupiterSystemSvg';

const T=JOVIAN_TEXT.resonance;
const F=JOVIAN_TEXT.frame;
const tempos:readonly TempoId[]=['locked','real','disturbed'];
const moonIds:readonly BeatMoonId[]=['io','europa','ganymede'];
const moonColors={io:'#f2d34f',europa:'#dfe7ee',ganymede:'#b9a78c'};
const moonRadii={io:5,europa:4.5,ganymede:6.5};
const orbitRadius=(moon:BeatMoonId)=>orbitRadii(moon)*10;
const pairIds:readonly PairId[]=['io-europa','europa-ganymede','io-ganymede'];
const pairNames=Object.fromEntries(pairIds.map((pair,index)=>[pair,T.pairs[index]])) as Record<PairId,string>;
const pairColors={'io-europa':'#7fd1ff','europa-ganymede':'#c9a36b','io-ganymede':'#9aa7b8'};
const pairMoons:Record<PairId,readonly [BeatMoonId,BeatMoonId,BeatMoonId]>={
  'io-europa':['io','europa','ganymede'],
  'europa-ganymede':['europa','ganymede','io'],
  'io-ganymede':['io','ganymede','europa'],
};
type MeetingMarker=Meeting & {pair:PairId};

function meetingSchedule(tempo:TempoId) {
  const ioEuropa=meetings('io-europa',tempo,JOVIAN_MEETINGS);
  const end=ioEuropa[ioEuropa.length-1].days;
  const events:MeetingMarker[]=pairIds.flatMap(pair=>{
    const list=pair==='io-europa'?ioEuropa:meetings(pair,tempo,40);
    return list.filter(item=>item.days<=end+1e-8).map(item=>({...item,pair}));
  }).sort((a,b)=>a.days-b.days||pairIds.indexOf(a.pair)-pairIds.indexOf(b.pair));
  return {ioEuropa,end,events};
}
function MeetingDiagram({longitudes,events,days,count}:{
  longitudes:Record<BeatMoonId,number>;events:readonly MeetingMarker[];days:number;count:number;
}) {
  const repeatedLocations=new Map<string,MeetingMarker[]>();
  for(const event of events.filter(marker=>marker.pair==='io-europa')){
    const key=event.lonDeg.toFixed(4);
    const list=repeatedLocations.get(key)??[];
    list.push(event);repeatedLocations.set(key,list);
  }
  return <figure className="jovian-stack">
    <svg className="jovian-chart jovian-orbit" viewBox="0 0 360 360" role="img"
      aria-label={T.aria(days.toFixed(1),Math.round(longitudes.io),Math.round(longitudes.europa),Math.round(longitudes.ganymede),count)}>
      <circle cx={180} cy={180} r={10} fill="#d9a066"/>
      <path d="M20 180H340" stroke="#8fa0b5" strokeOpacity={.35} strokeDasharray="3 5"/>
      <text x={347} y={174} textAnchor="end" fontSize={10} fill="#8fa0b5">0°</text>
      <text x={13} y={174} fontSize={10} fill="#8fa0b5">180°</text>
      {moonIds.map(id=><circle key={id} cx={180} cy={180} r={orbitRadius(id)} fill="none" stroke={moonColors[id]} strokeOpacity={.5}/>)}
      {events.map(event=>{
        const [inner,outer]=pairMoons[event.pair], angle=event.lonDeg, a=orbitPoint(180,180,orbitRadius(inner),angle), b=orbitPoint(180,180,orbitRadius(outer),angle);
        return <g key={event.pair+'-'+event.index} stroke={pairColors[event.pair]} fill={pairColors[event.pair]}>
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={1.5} strokeOpacity={.78}
            strokeDasharray={event.pair==='io-ganymede'?'4 3':undefined}/>
        </g>;
      })}
      {[...repeatedLocations.values()].map((list,index)=>{
        const event=list[0];
        const label=list.length===1?String(event.index):`${event.index}–${list.at(-1)!.index}`;
        const point=orbitPoint(180,180,52+16*(index%4),event.lonDeg);
        return <text key={event.lonDeg} x={point.x} y={point.y-4} fill={pairColors['io-europa']} fontSize={10} textAnchor="middle"
          paintOrder="stroke" stroke="#060911" strokeWidth={2}>{label}</text>;
      })}
      {moonIds.map(id=>{
        const {x,y}=orbitPoint(180,180,orbitRadius(id),longitudes[id]);
        return <g key={id}>
          <circle cx={x} cy={y} r={moonRadii[id]} fill={moonColors[id]}/>
          <text x={Math.max(36,Math.min(324,x))} y={y-10} fill={moonColors[id]} fontSize={11} textAnchor="middle"
            paintOrder="stroke" stroke="#060911" strokeWidth={3}>{F.names[id]}</text>
        </g>;
      })}
      <text x={180} y={198} fontSize={10} textAnchor="middle">목성</text>
    </svg>
    <figcaption className="jovian-caption">{T.caption}</figcaption>
    {events.some(event=>event.pair==='io-europa')&&<p className="jovian-caption"><strong>이오와 유로파가 만난 방향</strong>{' '}
      {events.filter(event=>event.pair==='io-europa').map(event=>`${event.index}번째 ${event.lonDeg.toFixed(1)}°`).join(' · ')}
    </p>}
  </figure>;
}

function MeetingView({ reduced,suspended,busy,onRecord }:JovianLessonProps) {
  const [tempo,setTempo]=useState<TempoId>('locked');
  const [days,setDays]=useState(0);
  const [target,setTarget]=useState<number|null>(null);
  const [showThird,setShowThird]=useState(false);
  const current=useRef(0);
  const playing=target!==null;
  const schedule=useMemo(()=>meetingSchedule(tempo),[tempo]);
  const longitudes=beatLongitudes(days,tempo);
  const visibleEvents=schedule.events.filter(item=>item.pair!=='io-ganymede'||showThird);
  const shownEvents=visibleEvents.filter(event=>event.days<=days+1e-8);
  const ioEuropa=schedule.ioEuropa.filter(event=>event.days<=days+1e-8);
  const angles=ioEuropa.map(event=>event.lonDeg);
  const spread=angles.length?meetingSpreadDeg(angles):0;
  const gap=angles.length?largestGapDeg(angles):360;
  const tight=tightestGathering(tempo,days);
  const finish=ioEuropa.length===JOVIAN_MEETINGS;
  const previous=shownEvents.at(-1);
  const third=previous?pairMoons[previous.pair][2]:null;
  const periods=TEMPOS[tempo];
  const disabled=busy||suspended;

  function jump(time:number) {
    setTarget(null);current.current=time;setDays(time);
  }
  function changeTempo(next:TempoId) {
    setTempo(next);jump(0);
  }
  function nextMeeting() {
    const next=visibleEvents.find(event=>event.days>current.current+1e-8);
    if(!next) return;
    if(reduced) jump(next.days); else setTarget(next.days);
  }
  useEffect(()=>{
    if(disabled||reduced)setTarget(null);
  },[disabled,reduced]);
  useEffect(()=>{
    const hide=()=>{ if(document.hidden)setTarget(null); };
    document.addEventListener('visibilitychange',hide);
    return()=>document.removeEventListener('visibilitychange',hide);
  },[]);
  useEffect(()=>{
    if(target===null||disabled||reduced) return;
    let frame=0,last=performance.now();
    function tick(now:number){
      if(document.hidden){setTarget(null);return;}
      const moved=advanceClock(current.current,Math.min(.1,Math.max(0,(now-last)/1000)),JOVIAN_CLOCK.resonanceDaysPerSecond,[target!]);
      last=now;current.current=moved.value;setDays(moved.value);
      if(moved.done)setTarget(null);else frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(frame);
  },[target,disabled,reduced]);

  return <section className="jovian-card" data-testid="jovian-resonance" data-tempo={tempo}
    data-days={days.toFixed(2)} data-meetings={ioEuropa.length} data-spread={Math.round(spread)}
    data-gap={Math.round(gap)} data-tight={tight.arcDeg.toFixed(1)}>
    <div className="jovian-layout">
      <MeetingDiagram longitudes={longitudes} events={shownEvents} days={days} count={ioEuropa.length}/>
      <div className="jovian-stack">
        <div className="jovian-controls" aria-label="박자 고르기">
          {tempos.map((item,index)=><button type="button" key={item} aria-pressed={tempo===item} disabled={disabled} onClick={()=>changeTempo(item)}>{T.tempos[index]}</button>)}
        </div>
        <p>{T.tempoNotes[tempos.indexOf(tempo)]}</p>
        <div className="jovian-controls">
          <button type="button" disabled={disabled||playing||finish} onClick={nextMeeting}>{T.next}</button>
          {!reduced&&<button type="button" disabled={disabled||playing||finish} onClick={()=>setTarget(schedule.end)}>{T.toTenth}</button>}
          {playing&&<button type="button" disabled={disabled} onClick={()=>setTarget(null)}>{F.pause}</button>}
          <button type="button" disabled={disabled} onClick={()=>jump(0)}>{F.reset}</button>
        </div>
        <div className="jovian-controls">
          {[1,2,3,10].map((step,index)=><button type="button" key={step} disabled={disabled} onClick={()=>jump(schedule.ioEuropa[step-1].days)}>{T.steps[index]}</button>)}
        </div>
        <button type="button" aria-pressed={showThird} disabled={disabled} onClick={()=>{
          setTarget(null);setShowThird(value=>!value);
        }}>{T.thirdPair}</button>
        <div className="jovian-result" aria-live={playing?'off':'polite'}>
          <p className="jovian-readout">{reduced?days.toFixed(1)+'일째':T.clock(days.toFixed(1))}</p>
          <p>{T.periods(periods.io.toFixed(2),periods.europa.toFixed(2),periods.ganymede.toFixed(2))}</p>
          {days===0?<p>{T.start}</p>:previous&&<p>{T.met(pairNames[previous.pair],Math.round(previous.lonDeg))}</p>}
          {days!==0&&previous&&third&&<p>{previous.thirdSeparationDeg>=175?T.thirdOpposite(F.names[third]):T.thirdAway(F.names[third],Math.round(previous.thirdSeparationDeg))}</p>}
          <strong>{T.count(ioEuropa.length)}</strong>
          {ioEuropa.length>=2&&<p>{finish&&spread===0?T.sameSpot:T.spread(Math.round(spread),Math.round(gap))}</p>}
          <p>{T.tight(Math.round(tight.arcDeg))}</p>
          {tight.arcDeg<JOVIAN_LINED_ARC_MAX_DEG?<p>{T.tightLined(tight.days.toFixed(1))}</p>:finish&&<p>{T.tightNever}</p>}
          <p>{T.formula} · {T.formulaNow(Math.round(laplaceAngleDeg(longitudes.io,longitudes.europa,longitudes.ganymede)))}</p>
          <p>{tempo==='disturbed'?T.formulaBroken:tempo==='real'?'실제 평균 주기에서도 이 값은 180°에 아주 가까워요.':T.formulaKept}</p>
        </div>
        <p>{finish?T.recordHint:T.recordWait}</p>
        <button className="primary" type="button" disabled={disabled||!finish} onClick={()=>{
          const data=buildJovianResonance(tempo);if(data)void onRecord(data);
        }}>{F.record}</button>
      </div>
    </div>
  </section>;
}

export function JovianResonanceView(props:JovianLessonProps) {
  const [mode,setMode]=useState<'meeting'|'beat'>('meeting');
  return <div className="jovian-stack">
    <h2>{T.question}</h2>
    <div className="jovian-controls jovian-lesson-modes" aria-label="실험 고르기">
      {(['meeting','beat'] as const).map((item,index)=><button type="button" key={item} disabled={props.suspended||props.busy} aria-pressed={mode===item} onClick={()=>setMode(item)}>{T.modes[index]}</button>)}
    </div>
    <div hidden={mode!=='meeting'}><MeetingView {...props} suspended={props.suspended||mode!=='meeting'}/></div>
    {mode==='beat'&&<MoonBeatCounter reduced={props.reduced} suspended={props.suspended} busy={props.busy}/>}
    <JovianScienceCard title={T.tideTitle} lines={T.tide}/>
    <JovianScienceCard title={F.science} lines={T.science}/>
    {showsFlightNote('resonance')&&<JovianScienceCard title={F.flightTitle} lines={[T.flight]}/>}
    <JovianCaseCards view="resonance"/>
  </div>;
}
