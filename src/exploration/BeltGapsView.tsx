import { useEffect, useRef, useState } from 'react';
import { BELT_INNER_AU, BELT_OUTER_AU, JUPITER_A_AU, RESONANCES, beltDistribution, histogram, jupiterLongitudeDeg, largestGapDeg, meetingLongitudes, meetingSites, periodYears, resonanceById, snapToResonance, synodicYears } from '../asteroid-belt.js';
import type { ResonanceId } from '../asteroid-belt.js';
import { advanceYears, BELT_MEETINGS, buildBeltGaps, BELT_WIDE_SCALE } from './asteroidBelt';
import type { AsteroidBeltMeasurement } from './asteroidBelt';
import { SOURCES } from './catalog';
import { BELT_TEXT } from './asteroid-belt-texts';
import { ResonanceCounter } from './ResonanceCounter';
const T = BELT_TEXT.gaps;

const dots = beltDistribution({ count:1440 });
const bins = histogram(dots);
const originalBins = histogram(dots, { withGaps:false });
const resonances = RESONANCES.filter(r => r.role !== 'group');
const xAt = (a:number) => 20 + (a - 2) * (320 / 1.4);
const xy = (r:number, degrees:number) => {
  const rad = degrees * Math.PI / 180;
  return [180 + r * Math.cos(rad), 180 - r * Math.sin(rad)] as const;
};

function HistogramView({ onMeet }: {onMeet:(au:number)=>void}) {
  const [overlay, setOverlay] = useState(false);
  const [removed, setRemoved] = useState(false);
  return <div className="belt-stack">
    <p>{T.histIntro}</p>
    <div className="belt-controls">
      <button type="button" aria-pressed={overlay} onClick={() => setOverlay(!overlay)}>{T.histOverlay}</button>
      <button type="button" aria-pressed={removed} onClick={() => setRemoved(!removed)}>{T.histRemoved}</button>
    </div>
    <svg className="belt-chart" style={{width:'100%',maxWidth:520}} data-testid="belt-histogram" data-bars={bins.length} data-total={removed ? 1440 : 1200} data-overlay={overlay ? 'on' : 'off'} viewBox="0 0 360 220" role="img" aria-label={'소행성 거리별 모형 분포 ' + (removed ? '1440점, 제외한 점 포함' : '1200점, 세 공명 틈')}>
      {[0,10,20,30].map(n => <g key={n} fill="#b8c7d9" fontSize={8}>
        <line x1={20} x2={340} y1={180-4*n} y2={180-4*n} stroke="#34465d"/><text x={16} y={183-4*n} textAnchor="end">{n}</text>
      </g>)}
      {bins.map((bar,i) => <g key={bar.fromAU}>
        <rect x={xAt(bar.fromAU)+.5} y={180-bar.count*4} width={3.6} height={bar.count*4} fill="#cdbb9d"/>
        {removed && <rect x={xAt(bar.fromAU)+.5} y={180-originalBins[i].count*4} width={3.6} height={(originalBins[i].count-bar.count)*4} fill="#ff8fa3" opacity={.55}/>}
      </g>)}
      {Array.from({length:8},(_,i)=><text key={i} x={xAt(2+i*.2)} y={194} textAnchor="middle" fill="#b8c7d9" fontSize={9}>{(2+i*.2).toFixed(1)}</text>)}
      <text x={180} y={211} fill="#e2ecfa" fontSize={11} textAnchor="middle">{T.histAxis}</text>
      {overlay && resonances.map(r => {
        const a = resonanceById(r.id).aAU;
        return <g key={r.id}>
          <line x1={xAt(a)} x2={xAt(a)} y1={30} y2={180} stroke={r.role==='edge'?'#8493aa':'#7fd1ff'} strokeWidth={1.5} strokeDasharray={r.role==='edge'?'4 3':undefined}/>
          <text x={xAt(a)} y={24} textAnchor="middle" fontSize={11} fill="#e9f5ff" style={{cursor:'pointer'}} onClick={()=>onMeet(Number(a.toFixed(2)))}>{r.id}</text>
        </g>;
      })}
    </svg>
    {overlay && <>
      <p>{T.histOverlayNote}</p>
      <div className="belt-controls" aria-label="공명 자리로 이동">
        {resonances.map(r=><button type="button" key={r.id} onClick={()=>onMeet(Number(resonanceById(r.id).aAU.toFixed(2)))}>{r.id}{r.id==='4:1'?' · 안쪽 끝':r.id==='2:1'?' · 바깥 끝':''}</button>)}
      </div>
    </>}
    <p className="belt-caption">{T.histCaption}</p>
    <a href={SOURCES['belt-jpl-distribution']?.url} target="_blank" rel="noreferrer">JPL에서 실제 소행성의 분포 그래프 보기</a>
  </div>;
}

function MeetingView({ slider, setSlider, reduced, suspended, busy, onRecord }: {
  slider:number; setSlider:(a:number)=>void; reduced:boolean; suspended:boolean; busy:boolean;
  onRecord:(data:AsteroidBeltMeasurement)=>Promise<boolean>;
}) {
  const [years,setYears] = useState(0);
  const [playing,setPlaying] = useState(false);
  const yearRef = useRef(0);
  const { aAU, resonance } = snapToResonance(slider);
  const synodic = synodicYears(aAU), max = BELT_MEETINGS * synodic, period = periodYears(aAU);
  const meetings = Math.min(BELT_MEETINGS,Math.floor(years/synodic + 1e-9));
  const longitudes = meetings ? meetingLongitudes(aAU, meetings) : [];
  const sites = meetingSites(longitudes), gap = meetings ? largestGapDeg(longitudes) : 0;
  const [planetX,planetY] = xy(BELT_WIDE_SCALE * JUPITER_A_AU,jupiterLongitudeDeg(years));
  const [rockX,rockY] = xy(BELT_WIDE_SCALE * aAU,360 * years / period);
  const flash = longitudes.length>0 && years-meetings*synodic<1.2 && playing && !reduced;
  const jump = (next:number) => { setPlaying(false); yearRef.current=next; setYears(next); };
  const changeSlider = (next:number) => { jump(0); setSlider(next); };

  useEffect(() => { jump(0); }, [slider]);
  useEffect(() => { if (suspended || reduced) setPlaying(false); }, [suspended,reduced]);
  useEffect(() => {
    const hide = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange',hide);
    return () => document.removeEventListener('visibilitychange',hide);
  },[]);
  useEffect(() => {
    if (!playing || suspended || reduced) return;
    let frame = 0, last = performance.now();
    const tick = (now:number) => {
      const moved = advanceYears(yearRef.current,Math.min(.1,(now-last)/1000),2,[max]);
      last=now; yearRef.current=moved.years; setYears(moved.years);
      if (moved.done) setPlaying(false); else frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[playing,max,suspended,reduced]);
  const finish = meetings===BELT_MEETINGS;
  return <div className="belt-stack" data-testid="belt-meeting" data-au={aAU.toFixed(4)} data-resonance={resonance??'none'} data-meetings={meetings} data-sites={sites} data-gap={Math.round(gap)}>
    <p>{T.meetIntro}</p>
    <label className="belt-stack">소행성의 자리
      <input aria-label="소행성의 자리" type="range" min={2} max={3.4} step={.01} value={slider} disabled={busy} onChange={event=>changeSlider(Number(event.currentTarget.value))}/>
    </label>
    <p className="belt-readout">{resonance?T.meetSiteResonant(aAU.toFixed(2),resonance):T.meetSitePlain(aAU.toFixed(2))}</p>
    <div className="belt-controls">
      {[2.5,2.74,2.83,2.96,3.28].map(a=><button key={a} type="button" disabled={busy} aria-pressed={a===slider} onClick={()=>changeSlider(a)}>{a.toFixed(2)} AU{snapToResonance(a).resonance?' · '+snapToResonance(a).resonance:''}</button>)}
    </div>
    <svg className="belt-chart" style={{width:'100%',maxWidth:520}} viewBox="0 0 360 360" role="img" aria-label={'목성과 소행성의 원 궤도와 만난 자리 '+sites+'곳'}>
      <circle cx={180} cy={180} r={BELT_WIDE_SCALE*(BELT_OUTER_AU+BELT_INNER_AU)/2} stroke="#cdbb9d" strokeOpacity={.1} strokeWidth={BELT_WIDE_SCALE*(BELT_OUTER_AU-BELT_INNER_AU)} fill="none"/>
      <circle cx={180} cy={180} r={4} fill="#ffd27a"/>
      <circle cx={180} cy={180} r={BELT_WIDE_SCALE*aAU} stroke="#7fd1ff" fill="none"/>
      <circle cx={180} cy={180} r={BELT_WIDE_SCALE*JUPITER_A_AU} stroke="#c9a36b" strokeWidth={1.2} fill="none"/>
      <text x={180} y={39} fontSize={10} textAnchor="middle" fill="#c9a36b">목성 궤도 5.2 AU</text>
      <circle cx={rockX} cy={rockY} r={3.5} fill="#7fd1ff"/>
      <text x={rockX} y={rockY-7} fontSize={10} textAnchor="middle" fill="#7fd1ff">소행성</text>
      <circle cx={planetX} cy={planetY} r={6} fill="#c9a36b"/>
      <text x={planetX+(planetX>300?-8:planetX<60?8:0)} y={planetY-10} textAnchor={planetX>300?'end':planetX<60?'start':'middle'} fontSize={10} fill="#c9a36b">목성</text>
      {flash && <line x1={180} y1={180} x2={xy(170,longitudes[longitudes.length-1])[0]} y2={xy(170,longitudes[longitudes.length-1])[1]} stroke="#ff8fa3"/>}
      {longitudes.map((angle,index)=>{
        const [x,y]=xy(170,angle);
        return <g key={index}><circle cx={x} cy={y} r={4} fill="#ff8fa3"/>{index<3&&<text x={xy(157,angle)[0]} y={xy(157,angle)[1]} textAnchor="middle" fontSize={9} fill="#ffb4c6">{index+1}</text>}</g>;
      })}
    </svg>
    <p className="belt-caption">{T.meetPeriods(period.toFixed(2),synodic.toFixed(2))}</p>
    <p className="belt-readout" aria-live={playing?'off':'polite'}>{T.meetCount(meetings,sites,Math.round(gap))}</p>
    <p>1초 = 2년 · {years.toFixed(1)}년째</p>
    <div className="belt-controls">
      {!reduced&&<button type="button" disabled={busy||suspended} onClick={()=>{if(playing){setPlaying(false);return;} if(finish){yearRef.current=0;setYears(0);}setPlaying(true);}}>{playing?'정지':'재생'}</button>}
      {[1,2,3,10].map(n=><button key={n} type="button" disabled={busy||suspended} onClick={()=>jump(n*synodic)}>만남 {n}</button>)}
    </div>
    <p role="status">{finish ? resonance ? T.meetDoneResonant : gap<=90 ? T.meetDonePlain : T.meetDoneClustered : T.meetRecordHint}</p>
    <button type="button" disabled={!finish||busy||suspended} onClick={()=>{ const data=buildBeltGaps(slider);if(data)void onRecord(data); }}>기록</button>
  </div>;
}

export function BeltGapsView({reduced,suspended,busy,onRecord,go}:{
  reduced:boolean; suspended:boolean; busy:boolean;
  onRecord:(data:AsteroidBeltMeasurement)=>Promise<boolean>; go:(view:'trojans')=>void;
}) {
  const [tab,setTab]=useState<'histogram'|'meeting'|'counter'>('histogram');
  const [slider,setSlider]=useState(2.74);
  const [ratio,setRatio]=useState<ResonanceId>('3:1');
  const tabs=[['histogram','거리별 개수'],['meeting','만나는 자리'],['counter','공명 세기']] as const;
  function openCounter(){setRatio(snapToResonance(slider).resonance??'3:1');setTab('counter');}
  const current = resonanceById(ratio);
  return <div className="belt-stack">
    <div className="belt-controls">
      {tabs.map(([id,label])=><button type="button" key={id} aria-pressed={tab===id} disabled={busy} onClick={()=>id==='counter'?openCounter():setTab(id)}>{label}</button>)}
    </div>
    <section className="belt-card">
      {tab==='histogram'&&<HistogramView onMeet={a=>{setSlider(a);setTab('meeting');}}/>}
      {tab==='meeting'&&<MeetingView slider={slider} setSlider={setSlider} reduced={reduced} suspended={suspended} busy={busy} onRecord={onRecord}/>}
      {tab==='counter'&&<>
        <p>{T.countIntro}</p>
        <div className="belt-controls">{(['3:1','5:2','7:3','2:1',...(ratio==='4:1'?['4:1']:[])] as ResonanceId[]).map(id=><button key={id} type="button" aria-pressed={ratio===id} onClick={()=>setRatio(id)}>{id}</button>)}</div>
        <ResonanceCounter key={ratio} p={current.p} q={current.q} innerName="소행성" outerName="목성" reduced={reduced} suspended={suspended}/>
      </>}
    </section>
    <section className="belt-card">
      <h2>{T.cardTitle}</h2>
      <p>{T.cardBody}</p>
      <button type="button" disabled={busy} onClick={()=>go('trojans')}>{T.cardButton}</button>
    </section>
    <details className="belt-card"><summary>과학 설명</summary>
      {T.science.map(line=><p key={line}>{line}</p>)}
      <a href="https://en.wikipedia.org/wiki/Kirkwood_gap" rel="noreferrer" target="_blank">커크우드 틈 참고 자료</a>
    </details>
  </div>;
}
