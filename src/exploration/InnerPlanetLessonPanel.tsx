import React, { useEffect,useId,useRef,useState } from 'react';
import type { Measurement,MissionId,Observation } from './types';
import { INNER_PLANETS,maxElongation,sampleVenusPhases,makeVenusPhaseMeasurement,venusPhaseTarget,venusPhaseRecordId,validVenusPhaseRecord,type InnerPlanet } from './venusPhases';
import { MERCURY_A,MERCURY_ECCENTRICITY,MERCURY_PRESETS,MERCURY_SOLAR_DAY,MERCURY_SPIN,MERCURY_YEAR,makeMercuryDayMeasurement,mercuryDayTarget,mercuryDayRecordId,validMercuryDayRecord,sampleMercuryDay,type MercuryLongitude } from './mercuryDay';
import { OrbitDiagram } from './InnerOrbitDiagram';
import { isSessionObservation } from './journal';
import './inner-planets.css';

export type InnerLesson='venusPhases'|'mercuryDay';
export const innerLessonMission=(lesson:InnerLesson):MissionId=>lesson==='venusPhases'?'venus-phases':'mercury-day';
export const innerLessonFeature=(lesson:InnerLesson)=>lesson==='venusPhases'?'phases':'solar-day';
export const innerLessonBody=(lesson:InnerLesson)=>lesson==='venusPhases'?'venus':'mercury';
export const innerLessonMetadata=(record:Observation|undefined,lesson:InnerLesson)=>!record?undefined:lesson==='venusPhases'&&validVenusPhaseRecord(record)?record.measurement.venusPhases:lesson==='mercuryDay'&&validMercuryDayRecord(record)?record.measurement.mercuryDay:undefined;
export function innerLessonRecords(records:readonly Observation[],lesson:InnerLesson,comparisonId?:string) {
  const valid=records.filter(r=>{const d=innerLessonMetadata(r,lesson);return d&&(!comparisonId||d.comparisonId===comparisonId);});
  if(!comparisonId&&valid[0])return valid.filter(r=>innerLessonMetadata(r,lesson)?.comparisonId===innerLessonMetadata(valid[0],lesson)?.comparisonId);
  return valid;
}
type Props={lesson:InnerLesson;records:readonly Observation[];initialComparisonId?:string;resumePhase?:{phase:'A'|'B';key:number};reducedMotion:boolean;journalOpen:boolean;returnLabel:string;
  onExit:()=>void;onJournal:(id:string)=>void;onSave:(measurement:Measurement,id:string)=>Promise<{persistent:boolean}>;onRetry:(id:string)=>Promise<{persistent:boolean}>};
const newId=()=>globalThis.crypto?.randomUUID?.()??Date.now()+'-'+Math.random().toString(36).slice(2);

export function PhaseDisk({illuminated,diameter,elongation,color='#ebc991',compact=false}:{illuminated:number;diameter:number;elongation:number;color?:string;compact?:boolean}){
  const id=useId(),r=compact?30:Math.min(52,Math.max(8,diameter/61*52)),term=Math.abs(2*illuminated-1)*r;
  return <svg viewBox="0 0 150 130" role="img" aria-label={`겉보기 지름 ${diameter.toFixed(1)}초각, 밝은 부분 ${(illuminated*100).toFixed(1)}퍼센트`}>
    <defs><clipPath id={id}><circle cx="0" cy="0" r={r}/></clipPath></defs>
    <g transform={`translate(75 64) scale(${elongation<0?-1:1} 1)`}>
      <circle r={r} fill="#252d36"/>
      <g clipPath={`url(#${id})`}><path d={`M0 ${-r} A${r} ${r} 0 0 1 0 ${r} A${term||.0001} ${r} 0 0 ${illuminated>=.5?1:0} 0 ${-r}Z`} fill={color}/></g>
      <circle r={r} fill="none" stroke="#d0c4aa" strokeWidth=".8"/>
    </g>
    {!compact&&<text x="75" y="124" textAnchor="middle" fill="#dbe4ea">{diameter.toFixed(1)}″ · {(illuminated*100).toFixed(0)}%</text>}
  </svg>;
}
function VenusHorizon({elongation,name,color}:{elongation:number;name:string;color:string}){
  const morning=elongation<0,visible=Math.abs(elongation)>=2,y=105-Math.min(46.4,Math.abs(elongation))*1.6;
  return <svg viewBox="0 0 340 145" role="img" aria-label={visible?`${morning?'새벽 동쪽':'저녁 서쪽'} 하늘, 태양과 ${Math.abs(elongation).toFixed(1)}도 떨어진 ${name}`:'태양에 가까워 관측할 수 없음'}>
    <rect width="340" height="105" rx="10" fill={morning?'#314e6d':'#433b61'}/>
    <path d="M0 105H340V145H0Z" fill="#222d38"/>
    <path d="M0 105H340" stroke="#d89c70" strokeWidth="2"/>
    <circle cx="170" cy="118" r="13" fill="#f3b353"/>
    {visible&&<><line x1="170" y1="104" x2="170" y2={y} stroke="#d6edf5" strokeDasharray="3 3"/><circle cx="170" cy={y} r="5" fill={color}/><text x="180" y={y+4} fill="#fff">{name} {Math.abs(elongation).toFixed(1)}°</text></>}
    {!visible&&<text x="170" y="53" textAnchor="middle" fill="#ffd399">태양 가까이 · 관측 불가</text>}
    <text x="12" y="19" fill="#fff">{morning?'해 뜨기 전 · 동쪽 하늘':'해 진 뒤 · 서쪽 하늘'}</text>
    <text x="12" y="132" fill="#c9d8e6">지평선</text>
  </svg>
}
function MercuryHorizon({day,longitude}:{day:number;longitude:MercuryLongitude}){
  const s=sampleMercuryDay(day,longitude),x=170+Math.max(-1,Math.min(1,s.solarHourAngle/90))*142;
  const y=s.altitude>=0?108-s.altitude*.87:108+Math.min(35,-s.altitude*.4);
  return <svg viewBox="0 0 340 166" role="img" aria-label={`깃발에서 본 태양 고도 ${s.altitude.toFixed(1)}도, ${s.retrograde?'태양이 일시적으로 거꾸로 이동':'일반 이동'}`}>
    <rect width="340" height="108" rx="10" fill={s.altitude>=-3?'#37445e':'#111b2c'}/>
    <path d="M0 108H340V166H0Z" fill="#555253"/>
    <path d="M0 108H340" stroke="#dac9aa" strokeWidth="2"/>
    <path d="M28 108Q170 -62 312 108" fill="none" stroke="#aeb9cf" strokeDasharray="4 5"/>
    <circle cx={x} cy={y} r={5+s.sunDiameter*4.5} fill={s.altitude>=0?'#ffdf8d':'#897950'} stroke="#fff1ce" strokeDasharray={s.altitude<0?'3 3':undefined}/>
    <text x="12" y="20" fill="#fff">{s.retrograde?'근일점 · 태양이 역행 중':'깃발에서 본 하늘'}</text>
    {s.retrograde&&<text x="328" y="20" textAnchor="end" fill="#ffc989">↶ {s.reverseRate.toFixed(2)}°/일</text>}
    <text x="12" y="130" fill="#e9dbc7">동쪽</text><text x="328" y="130" textAnchor="end" fill="#e9dbc7">서쪽</text>
    <text x="170" y="152" textAnchor="middle" fill="#fff">{s.altitude<0?'지평선 아래':s.altitude>85?'한낮':'태양 고도'} · {s.altitude.toFixed(1)}°</text>
  </svg>;
}
export function InnerPlanetLessonPanel({lesson,records,initialComparisonId,resumePhase,reducedMotion,journalOpen,returnLabel,onExit,onJournal,onSave,onRetry}:Props){
  const isVenus=lesson==='venusPhases',heading=useRef<HTMLHeadingElement>(null);
  const [comparisonId,setComparisonId]=useState(()=>initialComparisonId??innerLessonMetadata(innerLessonRecords(records,lesson)[0],lesson)?.comparisonId??newId());
  const group=innerLessonRecords(records,lesson,comparisonId);
  const stored=(phase:'A'|'B')=>group.find(r=>innerLessonMetadata(r,lesson)?.phaseId===phase);
  const [planet,setPlanet]=useState<InnerPlanet>('venus'),[longitude,setLongitude]=useState<MercuryLongitude>(0);
  const [day,setDay]=useState(()=>group.some(r=>innerLessonMetadata(r,lesson)?.phaseId==='A')&&!group.some(r=>innerLessonMetadata(r,lesson)?.phaseId==='B')?(isVenus?271:88):0);
  const [playing,setPlaying]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
  const max=isVenus?INNER_PLANETS[planet].days:176;
  const presets=isVenus?INNER_PLANETS[planet].presets:MERCURY_PRESETS;
  const target=(phase:'A'|'B')=>isVenus?venusPhaseTarget(phase):mercuryDayTarget(phase);
  useEffect(()=>{heading.current?.focus();},[]);
  useEffect(()=>{if(reducedMotion||journalOpen)setPlaying(false);},[reducedMotion,journalOpen]);
  useEffect(()=>{if(resumePhase){setDay(target(resumePhase.phase));setPlaying(false);setPlanet('venus');setLongitude(0);}},[resumePhase]);
  useEffect(()=>{
    if(!playing||reducedMotion||journalOpen)return;
    let frame=0,last:number|undefined,position=day;
    const tick=(now:number)=>{
      if(last!==undefined){
        const rate=isVenus?10:sampleMercuryDay(position,longitude).retrograde?1:4;
        position=Math.min(max,position+Math.min(.1,(now-last)/1000)*rate);
        setDay(position);
        if(position>=max){setPlaying(false);return;}
      }
      last=now;frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(frame);
  },[playing,reducedMotion,journalOpen,max,isVenus,longitude]);
  useEffect(()=>{
    const key=(event:KeyboardEvent)=>{if(!event.defaultPrevented&&event.key==='Escape'&&!journalOpen&&!busy){event.preventDefault();onExit();}};
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[journalOpen,busy,onExit]);
  function seek(n:number){setPlaying(false);setDay(Math.max(0,Math.min(max,n)));setNotice('');}
  function switchPlanet(){setPlaying(false);setPlanet(p=>p==='venus'?'mercury':'venus');setDay(0);setNotice('');}
  function toggle(){if(reducedMotion)return;if(day>=max)setDay(0);setPlaying(!playing);}
  function fresh(){setComparisonId(newId());seek(0);setPlanet('venus');setLongitude(0);}
  async function record(phase:'A'|'B'){
    setPlaying(false);if(busy)return;
    const measurement=isVenus?makeVenusPhaseMeasurement(comparisonId,day,phase,planet):makeMercuryDayMeasurement(comparisonId,day,phase,longitude);
    if(!measurement){setNotice(isVenus?`금성의 ${target(phase)}일째에 기록하세요.`:`경도 0°에서 ${target(phase)}일째를 기록하세요.`);return;}
    setBusy(true);
    try{const saved=await onSave(measurement,isVenus?venusPhaseRecordId(comparisonId,phase):mercuryDayRecordId(comparisonId,phase));setNotice(saved.persistent?'관측일지에 기록했습니다.':'이 탭에만 보관됨 · 저장을 다시 시도하세요.');}
    catch{setNotice('기록하지 못했어요. 다시 시도해 주세요.');}finally{setBusy(false);}
  }
  async function retry(id:string){setBusy(true);try{const result=await onRetry(id);setNotice(result.persistent?'이 기기에 저장했습니다.':'이 탭에만 보관됨');}catch{setNotice('다시 저장하지 못했어요.');}finally{setBusy(false);}}
  const p=INNER_PLANETS[planet],venus=sampleVenusPhases(day,planet),mercury=sampleMercuryDay(day,longitude);
  return <section className="inner-lesson" aria-label={isVenus?'지구에서 본 금성':'수성의 3:2 하루'} data-testid={isVenus?'venus-phases-panel':'mercury-day-panel'}>
    <header><div><small>탐사 수업 · 교육용 모형</small><h2 ref={heading} tabIndex={-1}>{isVenus?'지구에서 본 금성':'수성의 3:2 하루'}</h2><p>{isVenus?'금성은 왜 새벽과 저녁에만 보이고, 모양과 크기가 달라질까요?':'수성의 하루는 왜 1년보다 길까요?'}</p></div><button type="button" disabled={busy} onClick={onExit}>{returnLabel}</button></header>
    <div className="inner-lesson-clock">
      <label><span>외합 / 근일점 기준 지난 날짜</span><input type="range" min="0" max={max} step=".1" value={day} onChange={event=>seek(Number(event.currentTarget.value))} aria-label="지난 날짜"/><output>{day.toFixed(1)}일째</output></label>
      <div className="inner-lesson-row"><button onClick={toggle} disabled={reducedMotion} aria-label={playing?'일시정지':'재생'}>{playing?'Ⅱ 일시정지':'▶ 재생'}</button><button onClick={()=>seek(day-1)}>−1일</button><button onClick={()=>seek(day+1)}>+1일</button><span>{reducedMotion?'동작 줄이기 · 시점 버튼 사용':`1초 = ${isVenus?10:mercury.retrograde?1:4}일`}</span></div>
      <div className="inner-lesson-presets">
        {presets.map((value,i)=><button key={value} aria-pressed={Math.abs(day-value)<.1} onClick={()=>seek(value)}>{isVenus?['외합','동쪽 최대 이각','가장 밝음(저녁)','내합','가장 밝음(새벽)','서쪽 최대 이각','다음 외합'][i]:`${value}일`}</button>)}
      </div>
    </div>
    <div className="inner-lesson-grid">
      <article className="inner-lesson-view">
        <h3>{isVenus?'위에서 본 지구와 '+p.name:'위에서 본 수성 타원 궤도'}</h3>
        {isVenus?<OrbitDiagram orbits={[{a:1,stroke:'#528eb5',label:'지구'},{a:p.radiusAU,stroke:p.color,label:p.name}]} bodies={[{position:venus.earth,name:'지구',color:'#74baf0',size:7},{position:venus.position,name:p.name,color:p.color,size:6}]} eyeRay/>:
          <OrbitDiagram scale={220} orbits={[{a:MERCURY_A,e:MERCURY_ECCENTRICITY,stroke:'#cdb395'}]} bodies={[{position:mercury.position,name:'수성',color:'#d3c5b2',size:27,flagAngle:mercury.flagAngle}]}/>}
        {isVenus?<button onClick={switchPlanet}>{planet==='venus'?'수성으로 바꾸기':'금성으로 돌아가기'}</button>:
          <div className="inner-lesson-row"><span>깃발 경도</span>{([0,90,180,270] as const).map(l=><button key={l} aria-pressed={longitude===l} onClick={()=>{setLongitude(l);setPlaying(false);}}>{l}°</button>)}</div>}
      </article>
      <article className="inner-lesson-view">
        <h3>{isVenus?'망원경 창과 지평선':'깃발에서 보는 태양'}</h3>
        {isVenus?<div className="inner-optics"><PhaseDisk illuminated={venus.illuminated} diameter={venus.angularDiameter} elongation={venus.elongation} color={p.color}/><VenusHorizon elongation={venus.elongation} color={p.color} name={p.name}/></div>:<MercuryHorizon day={day} longitude={longitude}/>}
        <div className="inner-readouts">{(isVenus?[['거리', (venus.distanceKm/1e6).toFixed(2)+'백만 km'],['겉보기 지름',venus.angularDiameter.toFixed(1)+'″'],['밝은 부분',(venus.illuminated*100).toFixed(1)+'%'],['이각',Math.abs(venus.elongation).toFixed(1)+'°']]:
          [['자전',mercury.spins.toFixed(2)+'바퀴'],['공전',mercury.orbits.toFixed(2)+'바퀴'],['태양 지름',mercury.sunDiameter.toFixed(2)+'°'],['태양 고도',mercury.altitude.toFixed(1)+'°']]).map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
        {isVenus&&<p>실제 관측 범위 · {p.observed}</p>}
        <p>{isVenus?`${venus.sky} · 원 궤도 모형 최대 이각 ${maxElongation(planet).toFixed(1)}°`:`별 기준 자전 ${MERCURY_SPIN.toFixed(2)}일 · 공전 ${MERCURY_YEAR.toFixed(2)}일 · 태양일 ${MERCURY_SOLAR_DAY.toFixed(2)}일`}</p>
      </article>
    </div>
    <section className="inner-lesson-records">
      <h3>관측 기록 · 같은 탐구 묶음</h3>
      <p>{isVenus?'동쪽 최대 이각(221일)과 내합 약 3주 전(271일)의 두 모습을 비교합니다.':'경도 0° 깃발을 같은 조건에서 0일과 88일에 기록합니다.'}</p>
      <div className="inner-lesson-row">
        {(['A','B'] as const).map(phase=>{const saved=stored(phase);return <div key={phase} className="inner-record-slot">
          <button onClick={()=>{if(isVenus)setPlanet('venus');else setLongitude(0);setDay(target(phase));setPlaying(false);setNotice('');}}> {phase} · {target(phase)}일 보기</button>
          <button className="inner-record" disabled={busy||Boolean(saved)} onClick={()=>void record(phase)}>{saved?'✓ 기록 완료':`${phase} 기록`}</button>
          {saved&&isSessionObservation(saved.id)&&<button disabled={busy} onClick={()=>void retry(saved.id)}>저장 다시 시도</button>}
        </div>})}
      </div>
      <div className="inner-lesson-row"><button disabled={busy} onClick={fresh}>새 비교 시작</button><button className="inner-record" disabled={busy} onClick={()=>{setPlaying(false);onJournal(comparisonId);}}>일지에서 미션 비교 {group.length}/2</button></div>
      <p role="status" aria-live="polite">{notice}</p>
    </section>
    {isVenus&&<p className="inner-safety">안전 안내 · 해 근처를 망원경이나 쌍안경으로 직접 관측하지 마세요.</p>}
    <details className="inner-lesson-sources"><summary>모형의 한계와 자료</summary>
      {isVenus?<><p>원 궤도 모형입니다. 실제 {p.name}의 {p.observed}. 지평선 그림은 황도가 지평선에 수직이라고 가정합니다. 가장 밝은 날은 밝은 면적/거리²로 계산합니다.</p><p>안전: 해 근처를 망원경이나 쌍안경으로 관측하지 마세요. 화면은 교육용 모형이며 실제 관측 사진이 아닙니다.</p><a href="https://science.nasa.gov/venus/venus-facts/" target="_blank" rel="noreferrer">NASA 금성 자료</a><a href="https://nssdc.gsfc.nasa.gov/planetary/factsheet/venusfact.html" target="_blank" rel="noreferrer">NSSDC 금성 물리값</a></>:<><p>수성의 이심률은 0.2056입니다. 근일점에서는 공전 각속도가 자전보다 커지므로 해가 잠시 거꾸로 이동합니다. 근일점 기준 약 8일 동안 1초=1일로 느려집니다. 깃발 경도 90°와 270°의 지평선 변화를 확인하세요.</p><a href="https://science.nasa.gov/mercury/facts/" target="_blank" rel="noreferrer">NASA 수성 자료</a><a href="https://nssdc.gsfc.nasa.gov/planetary/factsheet/mercuryfact.html" target="_blank" rel="noreferrer">NSSDC 수성 물리값</a></>}
    </details>
  </section>;
}
