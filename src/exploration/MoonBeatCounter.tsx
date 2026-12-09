import { useEffect, useRef, useState } from 'react';
import { BEAT_STEP_MS, BEAT_TONES_HZ, beatCounts, type BeatMoonId } from '../jupiter-moons.js';
import { JOVIAN_TEXT } from './jupiter-system-texts';

const T = JOVIAN_TEXT.resonance;
const F = JOVIAN_TEXT.frame;
const moonIds = ['io','europa','ganymede'] as const;
const rings = { io:34, europa:62, ganymede:99 };
const radius = { io:5, europa:4.5, ganymede:6.5 };
const color = { io:'#f2d34f', europa:'#dfe7ee', ganymede:'#b9a78c' };

export function MoonBeatCounter({reduced,suspended,busy=false}: {reduced:boolean; suspended:boolean; busy?:boolean}) {
  const [step,setStep] = useState(0);
  const [playing,setPlaying] = useState(false);
  const [sound,setSound] = useState(false);
  const [answer,setAnswer] = useState<number|null>(null);
  const stepRef = useRef(0);
  const audio = useRef<AudioContext|null>(null);
  const soundEnabled = useRef(false);
  const tones = useRef(new Set<OscillatorNode>());
  const counts = beatCounts(step);
  const disabled = suspended||busy;

  function beep(id:BeatMoonId) {
    const context=audio.current;
    if (!soundEnabled.current||context?.state!=='running') return;
    const oscillator=context.createOscillator();
    const gain=context.createGain();
    const time=context.currentTime;
    oscillator.frequency.value=BEAT_TONES_HZ[id];
    gain.gain.setValueAtTime(.05,time);
    gain.gain.exponentialRampToValueAtTime(.001,time+.18);
    oscillator.connect(gain);
    gain.connect(context.destination);
    tones.current.add(oscillator);
    oscillator.onended=()=>{
      tones.current.delete(oscillator);
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(time);
    oscillator.stop(time+.2);
  }

  function stopTones() {
    for (const oscillator of tones.current) {
      try { oscillator.stop(); } catch { /* already ended */ }
    }
    tones.current.clear();
  }

  function advance() {
    const next=beatCounts(stepRef.current+1);
    if (next.step===stepRef.current) return;
    stepRef.current=next.step;
    setStep(next.step);
    for (const moon of ['ganymede','europa','io'] as const) if (next.beep[moon]) beep(moon);
    if (next.done) setPlaying(false);
  }
  function reset() {
    stepRef.current=0;setStep(0);setPlaying(false);setAnswer(null);
    stopTones();
  }
  async function toggleSound() {
    if (soundEnabled.current) {
      soundEnabled.current=false;setSound(false);stopTones();return;
    }
    try {
      const context=audio.current??new AudioContext();
      audio.current=context;
      soundEnabled.current=true;
      await context.resume();
      if (audio.current===context&&soundEnabled.current) setSound(true);
    } catch { soundEnabled.current=false;setSound(false); }
  }

  useEffect(()=>{
    if (disabled||reduced) {setPlaying(false);stopTones();}
  },[disabled,reduced]);
  useEffect(()=>{
    if (!playing||disabled||reduced) return;
    const timer=window.setInterval(advance,BEAT_STEP_MS);
    return ()=>window.clearInterval(timer);
  },[playing,disabled,reduced]);
  useEffect(()=>{
    const hide=()=>{if(document.hidden){setPlaying(false);stopTones();}};
    document.addEventListener('visibilitychange',hide);
    return ()=>{
      document.removeEventListener('visibilitychange',hide);
      soundEnabled.current=false;stopTones();
      const context=audio.current;audio.current=null;
      if(context&&context.state!=='closed')void context.close().catch(()=>{});
    };
  },[]);

  const countText=T.beatTitle(counts.laps.io,counts.laps.europa,counts.laps.ganymede);
  return <section className="jovian-card" data-testid="jovian-beat" data-step={step}
    data-counts={moonIds.map(id=>counts.laps[id]).join(',')}>
    <h2 aria-live="polite">{countText}</h2>
    <svg className="jovian-chart" viewBox="0 0 360 235" role="img" aria-label={countText}>
      <circle cx={180} cy={117.5} r={9} fill="#d9a066"/>
      {moonIds.map((id,index)=><g key={id}>
        <circle cx={180} cy={117.5} r={rings[id]} fill="none" stroke={color[id]} strokeOpacity={.7}/>
        <g style={{transformOrigin:'180px 117.5px',transform:`rotate(${-counts.deg[id]}deg)`,transition:reduced?'none':'transform .4s'}}>
          <circle cx={180+rings[id]} cy={117.5} r={radius[id]} fill={color[id]}/>
        </g>
        <text x={10} y={19+index*18} fontSize={12} fill={color[id]}>{F.names[id]}</text>
      </g>)}
    </svg>
    <div className="jovian-controls">
      {!reduced&&<button type="button" disabled={disabled} onClick={()=>{
        if (playing){setPlaying(false);return;}
        if (counts.done) reset();
        setPlaying(true);
      }}>{playing?F.pause:F.play}</button>}
      <button type="button" disabled={disabled||counts.done||playing} onClick={advance}>{T.beatStep}</button>
      <button type="button" disabled={disabled} onClick={reset}>{F.reset}</button>
      <button type="button" disabled={disabled} aria-pressed={sound} onClick={()=>void toggleSound()}>{sound?T.soundOff:T.soundOn}</button>
    </div>
    <p>{T.beatTones}</p>
    <p className="jovian-caption">{T.beatCaption}</p>
    {counts.done&&<section className="jovian-stack">
      <h3>{T.beatQuestion}</h3>
      <div className="jovian-controls">{T.beatOptions.map((option,index)=><button type="button" key={option} aria-pressed={answer===index} disabled={disabled} onClick={()=>setAnswer(index)}>{option}</button>)}</div>
      <p role="status">{answer===0?T.beatRight:answer===1?T.beatWrong:''}</p>
    </section>}
  </section>;
}
