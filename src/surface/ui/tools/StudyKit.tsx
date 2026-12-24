import { useEffect, useId, useState } from 'react';
import { SOURCES } from '../../../exploration/catalog';
import { SITES, siteById, siteWeather } from '../../../exploration/venus-probe/atmosphere';
import { TASK_LABELS, type SurfaceTaskId, type VehicleKind } from '../../cards';
import { environmentReadings, fallSeconds, spectraFor } from '../../core/instruments/experiments';
import type { createSimulation } from '../../core/vehicles/simulation';
import type { SurfaceStage } from '../../stage/types';
import type { Sample } from '../persistence';
import { duration, Sheet } from '../Chrome';
import { nudgePhotoMarker, pointOnPhoto, type PhotoMarker } from './photo-marker';

export type Tool = 'photo'|'spectra'|'fall'|'environment'|'delay'|'sample'|'descent'|'flight';
export const toolCost:Partial<Record<Tool,number>>={photo:6,sample:26,environment:4,spectra:10,delay:2,fall:3};
type Props = {
  sim:ReturnType<typeof createSimulation>; stage:SurfaceStage; vehicle:VehicleKind;
  initial?:Tool; onClose:()=>void; big:boolean; onSave:(s:Sample)=>Promise<void>;
};

function VenusWeather({siteId}:{siteId:string}) {
  return <details className="sx-weather">
    <summary>금성 착륙 후보지 다섯 곳 견주기</summary>
    <table>
      <thead><tr><th>위치</th><th>고도 m</th><th>온도 °C</th><th>기압 bar</th></tr></thead>
      <tbody>{SITES.map(site=>{
        const weather=siteWeather(site);
        return <tr key={site.id} aria-current={site.id===siteId}>
          <th scope="row">{site.id===siteId?'● ':''}{site.short}</th><td>{site.h.toLocaleString('ko-KR')}</td>
          <td>{weather.T.toFixed(1)}</td><td>{weather.P.toFixed(1)}</td>
        </tr>;
      })}</tbody>
    </table>
    <small>● 현재 탐사지 · 마젤란 기준 고도와 금성 저위도 표준 대기로 계산했어요. 고위도와 저지대에서는 차이가 클 수 있어요.</small>
  </details>;
}

function MarkPhoto({stage,save}:{stage:SurfaceStage;save:(s:Sample)=>void}) {
  const [capture,setCapture] = useState<{blob:Blob; url:string}>();
  const [warning,setWarning] = useState('');
  const [mark,setMark] = useState<PhotoMarker>();
  const [label,setLabel] = useState('');
  const hintId=useId();
  const positionId=useId();
  useEffect(()=>{
    let live=true, url='';
    stage.capture().then(blob=>{
      if(!live)return;
      if(!blob?.size)throw Error();
      url=URL.createObjectURL(blob);
      setCapture({blob,url});
    }).catch(()=>{if(live)setWarning('장면을 촬영하지 못했어요. 시점을 바꾼 뒤 다시 시도해 주세요.');});
    return ()=>{live=false;if(url)URL.revokeObjectURL(url);};
  },[stage]);
  if(!capture)return <p role="status">{warning||'촬영 중…'}</p>;
  return <>
    <p id={hintId}>사진에서 살펴볼 곳을 누르세요. 키보드는 Enter로 가운데를 선택하고 방향키로 표시를 옮겨요. Shift와 방향키를 함께 누르면 1%씩 옮길 수 있어요.</p>
    <button type="button" aria-label="관찰 지점 표시" aria-describedby={hintId+' '+positionId} className="sx-photo" onClick={event=>{
      const r=event.currentTarget.getBoundingClientRect();
      if(event.detail) setMark(pointOnPhoto((event.clientX-r.left)/r.width*100,(event.clientY-r.top)/r.height*100));
      else setMark(previous=>previous??[50,50]);
    }} onKeyDown={event=>{
      if(event.altKey||event.ctrlKey||event.metaKey||!event.key.startsWith('Arrow'))return;
      event.preventDefault();
      setMark(previous=>nudgePhotoMarker(previous,event.key,event.shiftKey)??previous);
    }}>
      <img src={capture.url} alt="현재 시점에서 촬영한 교육용 모형"/>
      {mark&&<i style={{left:mark[0]+'%',top:mark[1]+'%'}}/>}
    </button>
    <small id={positionId} role="status">{mark?'왼쪽 위 기준 · 가로 '+mark[0]+'%, 세로 '+mark[1]+'%':'아직 관찰 지점을 선택하지 않았어요.'}</small>
    <label>관찰한 특징<input maxLength={120} value={label} placeholder="예: 충돌구 가장자리에 밝은 돌이 보여요." onChange={e=>setLabel(e.target.value)}/></label>
    <button className="sx-main" data-testid="surface-save-photo" disabled={!mark} onClick={()=>{
      if(mark)save({kind:'photo',title:'탐사선 카메라',photo:capture.blob,
        summary:'교육용 모형 · 사진 왼쪽 위 기준 가로 '+mark[0]+'%, 세로 '+mark[1]+'% '+label.trim()});
    }}>사진과 표시 기록</button>
  </>;
}

function Spectrometer({sim,save}:{sim:Props['sim'];save:Props['onSave']}) {
  const {names,bright,signals}=spectraFor(sim.ctx.card.bodyId,sim.ctx.site);
  const [targets,setTargets]=useState<number[]>([]);
  const [retry,setRetry]=useState(false);
  return <>
    <p>두 표적을 차례로 측정해 보세요. 그래프가 높을수록 반사 신호가 강해요.</p>
    <div className="sx-row">{['A','B'].map((name,i)=>
      <button key={i} aria-pressed={targets.includes(i)} onClick={()=>setTargets(prev=>[...new Set([...prev,i])])}>표적 {name} 측정 {targets.includes(i)&&'✓'}</button>)}</div>
    <svg viewBox="0 0 300 116" className="sx-graph" aria-label="8개 파장대의 반사 신호 비교" role="img">
      {[10,35,60,85,110].map(y=><path key={y} d={'M8 '+y+' H292'} stroke="#364653"/>)}
      {targets.map(i=><polyline key={i} fill="none" stroke={i?'#ffc373':'#87e8f8'} strokeWidth="3"
        strokeDasharray={i?'7 4':undefined} points={signals[i].map((v,x)=>(x*40+10)+','+(110-v)).join(' ')}/>)}
    </svg>
    {targets.map(i=><small key={i}>{i?'B 점선':'A 실선'} · {signals[i].join('  /  ')}</small>)}
    {targets.length===2&&<><p>‘{names[0]}’와 ‘{names[1]}’ 중 밝은 쪽에 가까운 표적은 어느 쪽인가요?</p>
      <div className="sx-row">{['A','B'].map((name,i)=><button key={name} onClick={()=>{
        if(i!==bright){setRetry(true);return;}
        void save({kind:'spectra',title:'두 표적 분광',summary:'교육용 모의 신호 · '+name+'가 더 밝아요. '+names[1]+' 후보 · A '+signals[0].join('/')+' · B '+signals[1].join('/')});
      }}>{name} 선택</button>)}</div>
      {retry&&<p className="sx-warn" role="status">그래프의 높이를 다시 비교해 보세요.</p>}</>}
  </>;
}

function TimerExperiment({kind,sim,save}:{kind:'fall'|'delay';sim:Props['sim'];save:Props['onSave']}) {
  const fall = kind==='fall';
  const [height,setHeight]=useState(2);
  const [rate,setRate]=useState(1);
  const [time,setTime]=useState<number>();
  const seconds=fall ? fallSeconds(height,sim.ctx.env.g) : sim.ctx.card.delaySeconds;
  const factor=fall || seconds<60 ? 1 : 60;
  const total=seconds/factor;
  const started=time!==undefined;
  const done=started&&time>=total;
  useEffect(()=>{
    if(!started||done)return;
    let frame=0, last=performance.now();
    function tick(now:number) {
      const dt = Math.min(.25,(now-last)/1000);
      last=now;
      if(!document.hidden)setTime(prev=>Math.min(total,(prev??0)+dt*rate));
      frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[started,done,rate,total]);
  const part=total ? (time??0)/total : Number(started);
  return <>
    {fall ? <><p>공기 저항을 제외한 자유 낙하 시간이에요. 높이를 바꾸고 결과를 견줘 보세요.</p>
      <div className="sx-row">{[1,2,5,10].map(m=><button key={m} disabled={started&&!done} aria-pressed={height===m} onClick={()=>{setHeight(m);setTime(undefined);}}>{m} m</button>)}</div></>
      : <p>지구에서 탐사선으로 보낸 신호가 한 번 이동하는 시간이에요. 2026년 12월 11일 거리 기준{factor===60?' · 수업 시간은 60분의 1로 단축':''}.</p>}
    <div className={'sx-track '+(fall?'sx-fall':'')} aria-hidden="true">
      <i style={fall?{top:(part*part*100)+'%'}:{left:(part*100)+'%'}}/>
    </div>
    <b>{done?(fall?'도착':'명령 수신')+' · '+duration(seconds):started?duration((time??0)*factor)+' 경과':'준비'}</b>
    <div className="sx-row">{[1,5,20,100].map(speed=><button key={speed} aria-pressed={rate===speed} onClick={()=>setRate(speed)}>×{speed}</button>)}</div>
    {done ? <button className="sx-main" onClick={()=>void save({kind,title:TASK_LABELS[kind],value:seconds,unit:'s',condition:fall?height:undefined,
      summary:(fall?height+' m 자유 낙하 · 공기 저항 제외':'지구에서 한 방향 · 2026-12-11')+' · '+duration(seconds)})}>결과 기록</button>:
      <button className="sx-main" data-testid={'surface-run-'+kind} disabled={started} onClick={()=>setTime(0)}>{fall?'공 놓기':'명령 보내기'}</button>}
  </>;
}

export function StudyKit({sim,stage,vehicle,initial,onClose,onSave,big}:Props) {
  const [tool,select]=useState<Tool|undefined>(initial);
  const [busy,setBusy]=useState(false);
  const {card,site,env}=sim.ctx;
  const lander=vehicle==='lander', probe=vehicle==='probe';
  const options:Tool[] = probe ? ['descent','environment','delay'] : ['photo','spectra','fall','environment','delay',...(lander?['sample'] as const:['flight'] as const)];
  const data = environmentReadings(card,sim.state.pressureBar);
  const air = env.rotor(big);
  const depth = sim.state.depthM;
  const venus=card.bodyId==='venus'?siteWeather(siteById(site.id)):null;
  if(venus)data.pressure=venus.P;
  const reference=card.realMissions.map(m=>SOURCES[m.sourceId]).find(source=>source?.kind==='public_observation');
  const cost = lander&&tool?toolCost[tool]??0:0;
  const sampleText = card.bodyId==='venus'?'판처럼 갈라진 암석의 표면을 긁어 가루를 모았어요.':
    card.bodyId==='io'?'화산 지대의 표면을 긁어 퇴적물을 채취했어요.':'얼음 표면을 뚫고 고운 얼음 알갱이를 채취했어요.';
  async function save(sample:Sample) {
    if(busy)return;
    setBusy(true);
    try {
      await onSave({...sample,taskId:site.tasks.includes(sample.kind as SurfaceTaskId) && (sample.kind !== 'descent' || sim.state.pressureBar >= 20 - 1e-6) ? sample.kind : undefined});
    } finally { setBusy(false); }
  }
  return <Sheet title={tool?TASK_LABELS[tool]:'탐사 도구'} onClose={onClose}>
    {tool&&<small className="sx-label">{['photo','sample','spectra'].includes(tool)?'교육용 모형':'물리식 계산 · 교육용 환경'}{cost>0?' · '+cost+'분 사용':''}</small>}
    {!tool ? <div className="sx-tool-grid">{options.map(id=>
      <button key={id} data-testid={'surface-tool-'+id} onClick={()=>select(id)}>
        {TASK_LABELS[id]}{lander&&<small>{toolCost[id]}분</small>}
      </button>)}</div>:
      <fieldset disabled={busy || (lander&&sim.state.remainingMin<cost)} className="sx-controls">
        {tool==='photo'&&<><MarkPhoto stage={stage} save={save}/>
          {reference&&<details><summary>실제 관측과 견주기</summary><p>{reference.description}</p>
            <a href={reference.url} target="_blank" rel="noreferrer">{reference.title} · {reference.provider} ↗</a></details>}</>}
        {tool==='spectra'&&<Spectrometer sim={sim} save={save}/>}
        {(tool==='fall'||tool==='delay')&&<TimerExperiment kind={tool} sim={sim} save={save}/>}
        {tool==='sample'&&<><p>시추 팔로 표면을 긁어 시료를 채취합니다. 채취한 시료의 성분은 분광 도구에서 비교할 수 있어요.</p>
          <button className="sx-main" onClick={()=>void save({kind:tool,title:'시료 분석',summary:'교육용 모형 · '+sampleText})}>시료 채취 및 기록</button></>}
        {tool==='descent'&&<><p>고체 지표가 없는 대기 속을 내려가요. 아래로 갈수록 기압이 높아지는 모습을 관찰하세요. 1 bar에서 시작해 20 bar에서 멈추는 수업용 모형이에요.{card.bodyId==='jupiter'&&' 실제 갈릴레오 탐사정과 약 58분의 신호 수신 시간을 비교해 보세요.'}</p>
          <b>강하 {(depth/1000).toFixed(2)} km · 기압 {data.pressure.toFixed(3)} bar</b><p>{data.pressure >= 20 - 1e-6 ? '목표 압력에 도달했어요.' : '20 bar에 도달하면 강하 과제가 완료돼요.'}</p>
          <button className="sx-main" disabled={depth<=0} onClick={()=>void save({kind:tool,title:'대기 강하',value:depth,unit:'m',condition:data.pressure,
            summary:'교육용 대기 · '+duration(sim.time)+' 동안 '+depth.toFixed(1)+' m 강하 · '+data.pressure.toFixed(3)+' bar'})}>현재 깊이 기록</button></>}
        {tool==='environment'&&<><div className="sx-facts">
          <div><small>햇빛 · 지구 기준</small><b>{data.sun.toFixed(3)}%</b></div>
          <div><small>기압</small><b>{data.pressure.toFixed(4)} bar</b></div>
          {venus?<div><small>지표 온도</small><b>{venus.T.toFixed(1)} °C</b></div>:<div><small>흑체 평형 온도</small><b>{data.equilibrium.toFixed(1)} K</b></div>}
        </div><p>{data.atmosphere} · 햇빛은 대기 바깥의 값입니다. {venus?'마젤란 고도와 금성 표준 대기에서 계산한 지표 바람은 '+venus.u.toFixed(1)+' m/s입니다.':'평형 온도는 대기와 반사를 제외한 단순 계산으로 실제 기온과 달라요.'}</p>
          {venus&&<VenusWeather siteId={site.id}/>}
          <button className="sx-main" onClick={()=>void save({kind:tool,title:'환경 측정',value:data.sun,unit:'%',
            summary:'대기 바깥 햇빛 '+data.sun.toFixed(3)+'% · 기압 '+data.pressure.toFixed(4)+' bar · '+(venus?'금성 표준 대기 '+venus.T.toFixed(1)+' °C · 바람 '+venus.u.toFixed(1)+' m/s':'흑체 평형 온도 '+data.equilibrium.toFixed(1)+' K')})}>환경 기록</button></>}
        {tool==='flight'&&<>
          <p>{air.reason??'지금 날개로 뜰 수 있어요.'}</p><p>지구 기본 날개를 1로 두면 필요한 힘은 {Number.isFinite(air.power)?air.power.toFixed(3):'계산 불가'} · 탐사선 한계 1.5</p>
          <button className="sx-main" onClick={()=>void save({kind:'flight',title:'날개 시험',value:Number.isFinite(air.power)?air.power:undefined,
            unit:'배',condition:big?4:1,summary:(big?'큰 날개':'기본 날개')+' · '+(air.reason??'이륙 가능')+(Number.isFinite(air.power)?' · 힘 '+air.power.toFixed(3):'')})}>날개 시험 기록</button>
        </>}
      </fieldset>}
    {lander&&sim.state.remainingMin<cost&&<p role="alert">남은 임무 시간이 부족해요.</p>}
    {tool&&<button disabled={busy} onClick={()=>select(undefined)}>다른 도구 보기</button>}
  </Sheet>;
}
