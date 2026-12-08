import { useEffect, useId, useRef, useState } from 'react';
import { BELT_WORLDS, SPECTRUM_WAVELENGTHS, dropSeconds, spectrumValues, worldFacts } from '../asteroid-belt.js';
import type { SpectrumId } from '../asteroid-belt.js';
import { buildBeltSpectra } from './asteroidBelt';
import type { AsteroidBeltMeasurement } from './asteroidBelt';
import { BELT_TEXT } from './asteroid-belt-texts';
import { BeltCaseCards } from './BeltCaseCards';
import { SCAN_MS } from './session';
import { SOURCES } from './catalog';

const T = BELT_TEXT.worlds;
const ids = ['hed','vesta','ceres'] as const;
const labels:Record<SpectrumId,string> = { hed:'HED 운석', vesta:'베스타', ceres:'세레스' };
const colors:Record<SpectrumId,string> = { hed:'#f0b35a', vesta:'#7fd1ff', ceres:'#c8b6ff' };
const results:Record<SpectrumId,string> = { hed:T.specHed, vesta:T.specVesta, ceres:T.specCeres };
const xAt = (wavelength:number) => 40 + (wavelength-.4)*150;
const yAt = (value:number) => 170 - 300*value;
const paths = Object.fromEntries(ids.map(id => [id,spectrumValues(id).map((value,index)=>[xAt(SPECTRUM_WAVELENGTHS[index]),yAt(value)].join(',')).join(' ')])) as Record<SpectrumId,string>;
const endpoint = Object.fromEntries(ids.map(id=>[id,yAt(spectrumValues(id)[40])])) as Record<SpectrumId,number>;

function SpectraView({ reduced,suspended,busy,onRecord }:{
  reduced:boolean; suspended:boolean; busy:boolean; onRecord:(data:AsteroidBeltMeasurement)=>Promise<boolean>;
}) {
  const [measured,setMeasured] = useState<SpectrumId[]>(['hed']);
  const [active,setActive] = useState<SpectrumId|null>(null);
  const [fraction,setFraction] = useState(0);
  const [latest,setLatest] = useState<SpectrumId>('hed');
  const clip = useId();
  function finish(target:SpectrumId) {
    setMeasured(previous=>previous.includes(target)?previous:[...previous,target]);
    setActive(null);
    setLatest(target);
    setFraction(0);
  }
  function measure(target:SpectrumId) {
    if (active || busy || suspended) return;
    if (reduced) finish(target);
    else {setFraction(0);setActive(target);}
  }
  useEffect(()=>{
    if(!active)return;
    if(suspended){setActive(null);setFraction(0);return;}
    if(reduced){finish(active);return;}
    let elapsed=0, last=performance.now(), frame=0;
    const tick=(now:number)=>{
      elapsed+=Math.min(100,Math.max(0,now-last));
      last=now;
      const progress=Math.min(1,elapsed/SCAN_MS.spectrometer);
      if(progress>=1)finish(active);
      else {setFraction(progress);frame=requestAnimationFrame(tick);}
    };
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[active,reduced,suspended]);
  useEffect(()=>{
    const hide=()=>{if(document.hidden){setActive(null);setFraction(0);}};
    document.addEventListener('visibilitychange',hide);
    return()=>document.removeEventListener('visibilitychange',hide);
  },[]);
  return <section className="belt-card belt-stack" data-testid="belt-spectrum" data-measured={ids.filter(id=>measured.includes(id)).join(',')}>
    <h2>{T.specTitle}</h2><p>{T.specIntro}</p>
    <svg className="belt-chart" style={{width:'100%',maxWidth:520}} viewBox="0 0 360 200" role="img" aria-label={'교육용 스펙트럼 곡선 · '+measured.map(id=>labels[id]+': '+results[id]).join(' · ')}>
      <defs><clipPath id={clip}><rect x={39} y={16} width={301*fraction} height={157}/></clipPath></defs>
      {Array.from({length:6},(_,i)=>i/10).map(v=><g key={v}>
        <line x1={40} x2={340} y1={yAt(v)} y2={yAt(v)} stroke="#34465d"/>
        <text x={35} y={yAt(v)+3} textAnchor="end" fill="#bdcddd" fontSize={9}>{v.toFixed(1)}</text>
      </g>)}
      {[.4,.8,1.2,1.6,2,2.4].map(v=><text key={v} x={xAt(v)} y={183} textAnchor="middle" fill="#bdcddd" fontSize={9}>{v.toFixed(1)}</text>)}
      <text x={190} y={197} textAnchor="middle" fill="#dbe7f4" fontSize={10}>{T.specAxes[0]}</text>
      <text x={8} y={10} fill="#dbe7f4" fontSize={10}>{T.specAxes[1]}</text>
      {measured.includes('vesta')&&[.9,1.9].map(v=><g key={v}>
        <line x1={xAt(v)} x2={xAt(v)} y1={20} y2={170} strokeDasharray="3 3" stroke="#8493aa"/>
        <text x={xAt(v)+3} y={29} fontSize={8} fill="#dbe7f4">{v.toFixed(1)} μm</text>
      </g>)}
      {ids.filter(id=>measured.includes(id)||active===id).map(id=><g key={id}>
        <polyline points={paths[id]} fill="none" stroke={colors[id]} strokeWidth={2} strokeDasharray={id==='vesta'?'6 3':id==='ceres'?'2 3':undefined} clipPath={active===id&&!measured.includes(id)?'url(#'+clip+')':undefined}/>
        {measured.includes(id)&&<text x={339} y={endpoint[id]+(id==='hed'?-5:id==='vesta'?12:-4)} textAnchor="end" fontSize={10} fill={colors[id]}>{labels[id]}</text>}
      </g>)}
    </svg>
    <p className="belt-caption">{T.specCaption}</p>
    {ids.map((id,index)=><div key={id} className="belt-stack">
      <strong style={{color:colors[id]}}>{T.specRows[index]}</strong>
      <div className="belt-controls">
        {id!=='hed'&&<button type="button" disabled={Boolean(active)||busy||suspended} onClick={()=>measure(id)}>{T.specMeasure(labels[id])}</button>}
        <button type="button" disabled={!measured.includes(id)||Boolean(active)||busy||suspended} aria-label={labels[id]+' 기록'} onClick={()=>{
          const result=buildBeltSpectra(id); if(result)void onRecord(result);
        }}>기록</button>
      </div>
    </div>)}
    <p className="belt-readout" role="status">{active?T.specMeasuring:results[latest]}</p>
    <p>{T.specTerms}</p>
  </section>;
}

function ShapeView() {
  const worlds = ['ceres','vesta'] as const;
  const [ceres,vesta]=worlds.map(id=>worldFacts(id));
  const facts=worlds.map((id,index)=>{
    const body=BELT_WORLDS[id], f=index===0?ceres:vesta;
    return [body.dimsKm.join(' × ')+' km',f.flattening.toFixed(2),f.meanRadiusKm.toFixed(1)+' km',(f.densityKgM3/1000).toFixed(2)+' g/cm³', f.gravityMS2.toFixed(3)+' m/s² · 지구의 '+(100*f.gravityOverEarth).toFixed(1)+'%', f.escapeSpeedMS.toFixed(0)+' m/s',body.aAU.toFixed(3)+' AU',f.periodYears.toFixed(2)+'년',body.rotationHours.toFixed(2)+'시간',id==='ceres'?'35%':'9% 가까이',id==='ceres'?'2015년 3월~2018년 11월 1일':'2011년 7월 16일~2012년 9월 5일'];
  });
  const rowNames=[...T.shapeRows.slice(0,2),'평균 반지름',...T.shapeRows.slice(2),'띠 질량에서 차지하는 몫','Dawn이 머문 때'];
  return <section className="belt-card belt-stack">
    <h2>{T.shapeTitle}</h2>
    <svg className="belt-chart" style={{width:'100%',maxWidth:520}} viewBox="0 0 360 160" role="img" aria-label="같은 축척의 세레스와 베스타. 세레스 965 × 891 km, 베스타 569 × 453 km와 남쪽 레아실비아 분지">
      <ellipse cx={100} cy={80} rx={57.9} ry={53.5} fill="#77716a"/>
      <path d="M216 80 C216 65 229 53 250 53 C271 53 284 66 284 80 C284 91 272 107 250 107 C228 107 216 91 216 80Z" fill="#aaa39a"/>
      <path d="M220 93 Q235 106 246 103 L250 100 L254 103 Q268 106 280 93" stroke="#ff8fa3" fill="none" strokeWidth={2.5}/>
      <text x={100} y={16} textAnchor="middle" fontSize={10} fill="#e0e8f3">{T.shapeLabels[0]}</text>
      <text x={250} y={44} textAnchor="middle" fontSize={10} fill="#e0e8f3">{T.shapeLabels[1]}</text>
      <text x={250} y={125} textAnchor="middle" fontSize={10} fill="#ffb4c6">{T.shapeLabels[2]}</text>
      <line x1={20} x2={80} y1={148} y2={148} stroke="#e0e8f3" strokeWidth={2}/>
      <text x={50} y={144} textAnchor="middle" fontSize={9} fill="#e0e8f3">{T.shapeLabels[3]}</text>
    </svg>
    <table style={{tableLayout:'fixed',width:'100%',borderCollapse:'collapse',fontSize:'.86em',overflowWrap:'anywhere'}}>
      <thead><tr><th scope="col">비교</th><th scope="col">세레스</th><th scope="col">베스타</th></tr></thead>
      <tbody>{rowNames.map((name,index)=><tr key={name}><th scope="row" style={{textAlign:'left',padding:'.35em'}}>{name}</th><td style={{padding:'.35em'}}>{facts[0][index]}</td><td style={{padding:'.35em'}}>{facts[1][index]}</td></tr>)}</tbody>
    </table>
    <p>{T.shapeCeres}</p><p>{T.shapeVesta}</p>
  </section>;
}

const gravities=[9.82,1.62,worldFacts('ceres').gravityMS2,worldFacts('vesta').gravityMS2];
const dropTimes=gravities.map(g=>dropSeconds(g));
const lastDrop=Math.max(...dropTimes);
function DropView({reduced,suspended}:{reduced:boolean;suspended:boolean}) {
  const [state,setState]=useState<'ready'|'falling'|'done'>(reduced?'done':'ready');
  const [elapsed,setElapsed]=useState(reduced?lastDrop:0);
  const elapsedRef=useRef(elapsed);
  useEffect(()=>{
    if(reduced){elapsedRef.current=lastDrop;setElapsed(lastDrop);setState('done');}
    else if(suspended&&state==='falling')setState('ready');
  },[reduced,suspended,state]);
  useEffect(()=>{
    const hide=()=>{if(document.hidden)setState(state=>state==='falling'?'ready':state);};
    document.addEventListener('visibilitychange',hide);
    return()=>document.removeEventListener('visibilitychange',hide);
  },[]);
  useEffect(()=>{
    if(state!=='falling'||suspended||reduced)return;
    let frame=0,last=performance.now();
    const tick=(now:number)=>{
      const time=Math.min(lastDrop,elapsedRef.current+Math.min(.1,Math.max(0,(now-last)/1000)));last=now;elapsedRef.current=time;setElapsed(time);
      if(time>=lastDrop)setState('done');else frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(frame);
  },[state,reduced,suspended]);
  const time=state==='ready'?0:state==='done'?lastDrop:elapsed;
  return <section className="belt-card belt-stack" data-testid="belt-drop" data-state={state}>
    <h2>{T.dropTitle}</h2>
    <svg className="belt-chart" style={{width:'100%',maxWidth:520}} viewBox="0 0 360 180" role="img" aria-label={'2 m 낙하 · '+dropTimes.map((t,i)=>T.dropColumns[i]+' '+t.toFixed(2)+'초').join(' · ')}>
      {gravities.map((g,i)=>{
        const x=60+80*i;
        return <g key={i}>
          <text x={x} y={16} fill="#e0e8f3" textAnchor="middle" fontSize={12}>{T.dropColumns[i]}</text>
          <line x1={x} x2={x} y1={30} y2={150} stroke="#60738b" strokeDasharray="4 3"/>
          <line x1={x-24} x2={x+24} y1={156} y2={156} stroke="#93a8bf"/>
          <circle cx={x} cy={Math.min(150,30+30*g*time*time)} r={6} fill="#f0b35a"/>
          {time>=dropTimes[i]&&<text x={x} y={173} fill="#e0e8f3" textAnchor="middle" fontSize={11}>{T.dropTime(dropTimes[i].toFixed(2))}</text>}
        </g>;
      })}
    </svg>
    <button type="button" disabled={suspended||state==='falling'} onClick={()=>{
      elapsedRef.current=reduced?lastDrop:0;
      setElapsed(elapsedRef.current);
      setState(reduced?'done':'falling');
    }}>{state==='done'&&!reduced?T.dropAgain:T.dropButton}</button>
    <p role="status">{state==='done'?dropTimes.map((seconds,i)=>T.dropColumns[i]+' '+T.dropTime(seconds.toFixed(2))).join(' · '):''}</p>
    <p className="belt-caption">{T.dropNote}</p>
  </section>;
}

export function BeltWorldsView({reduced,suspended,busy,onRecord,onOpenArchive}:{
  reduced:boolean; suspended:boolean; busy:boolean; onRecord:(data:AsteroidBeltMeasurement)=>Promise<boolean>;
  onOpenArchive?:(bodyId:'vesta')=>void;
}) {
  return <div className="belt-stack">
    <SpectraView reduced={reduced} suspended={suspended} busy={busy} onRecord={onRecord}/>
    <div className="belt-layout"><ShapeView/><DropView reduced={reduced} suspended={suspended}/></div>
    <section className="belt-card belt-stack">
      <h2>{T.basinTitle}</h2>
      <p>{T.basinBody}</p>
      <p>가운데 봉우리는 약 19~26 km예요. 아래에는 약 20억 년 전에 생긴 폭 400 km의 베네네이아 분지도 있어요.</p>
      <a href={SOURCES['vesta-dawn']?.url} target="_blank" rel="noreferrer">Dawn의 베스타 관측 자료</a>
      {onOpenArchive&&<>
        <button type="button" disabled={busy||suspended} onClick={()=>onOpenArchive('vesta')}>{T.archiveButton}</button>
        <p>{T.archiveHint}</p><p className="belt-caption">{T.archiveNote}</p>
      </>}
    </section>
    <section className="belt-card belt-stack"><h2>{T.typesTitle}</h2>
      {T.typesLines.map(line=><p key={line}>{line}</p>)}
      <BeltCaseCards view="worlds"/>
    </section>
    <details className="belt-card"><summary>{BELT_TEXT.frame.science}</summary>
      {T.science.map(line=><p key={line}>{line}</p>)}
      <p><a href={SOURCES['ceres-dawn']?.url} target="_blank" rel="noreferrer">Dawn의 세레스 관측 자료</a> · <a href={SOURCES['vesta-desanctis-2012']?.url} target="_blank" rel="noreferrer">베스타의 스펙트럼 관측 자료</a></p>
    </details>
  </div>;
}
