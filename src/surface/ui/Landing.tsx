import {useEffect,useMemo,useRef,useState,type CSSProperties,type ReactNode} from 'react';
import {listObservations} from '../../exploration/journal';
import {readLandings,readLandingVisits} from '../../landing/landing-journal';
import {siteById} from '../../exploration/venus-probe/atmosphere';
import {SOURCES} from '../../exploration/catalog';
import {getSurfaceCard,SURFACE_CARDS,VEHICLE_LABELS,type SurfaceBodyCard,type SurfaceSite,type VehicleKind} from '../cards';
import {landingFacts,landingMethod,type LandingMethod} from '../core/landing/model';
import {recommendedTools,rehearse,type LandingTool,type Rehearsal} from '../core/landing/plan';
import {createFinal,type LandingView,type FinalSummary} from '../core/landing/final';
import {createTerrain,loadTerrain,type TerrainSource} from '../core/terrain/source';
import {newVehicle} from '../core/vehicles/state';
import {createSurfaceStage,type SurfaceStage} from '../stage/surface-stage';
import {Planet,duration,Sheet} from './Chrome';
import {LandingComparisons} from './LandingComparisons';
import {listProbeLandings,saveProbeLanding} from './landing-journal';
import {METHOD_TEXT,TOOL_TEXT,TOOL_KEYS,FINAL_TEXT,num,speedText,shareText,atmosphereText,highText,finalText} from './landing-texts';
import {createLandingAudio,highLandingCue,finalLandingCue,type LandingAudio} from './landing-audio';
import './landing.css';

type Props={bodyId:string;onExit:()=>void;onStart:()=>void;reduced:boolean;forceFallback:boolean;extra?:ReactNode;returnLabel?:string};
type Phase='plan'|'build'|'high'|'final'|'record';
type Run={plan:Rehearsal;engine:ReturnType<typeof createFinal>;auto:boolean;audio?:LandingAudio};
const labels={plan:'착륙 계획',build:'순서 고르기',high:'높은 곳',final:'마지막 구간',record:'착륙 기록'} as const;
const PUSH_OPTIONS=[{value:0,label:'살짝 놓기'},{value:1,label:'초속 1 m로 밀기'},{value:5,label:'초속 5 m로 던지기'},{value:20,label:'초속 20 m로 던지기'}] as const;

function SourceLink({id}:{id:string}){
  const source=SOURCES[id];
  return source?<a href={source.url} target="_blank" rel="noopener noreferrer">{source.provider} · {source.title}</a>:null;
}
function Fact({label,value}:{label:string;value:ReactNode}){return <div><small>{label}</small><b>{value}</b></div>}
function Badge({children}:{children:ReactNode}){return <span className="sl-badge">{children}</span>}
function Sequence({tools,final}:{tools:readonly LandingTool[];final?:string}){
  return <div className="sl-sequence" aria-label="착륙 순서">{tools.map((key,index)=><span key={key}>
    {index!==0&&<i aria-hidden="true">→</i>}<b style={{'--sl-tool':TOOL_TEXT[key].color} as CSSProperties}>{TOOL_TEXT[key].name}</b>
  </span>)}{final&&<span><i aria-hidden="true">→</i><b className="sl-finish">{final}</b></span>}</div>;
}
function History({card}:{card:SurfaceBodyCard}){
  const record=card.landing?.record;
  return <section className="sl-history"><div className="sl-section-heading"><h2>실제로는</h2>{record&&<Badge>공개 관측 자료</Badge>}</div>
    {record?<><strong>{record.mission} · {record.year}년</strong><ul>{record.lines.map(line=><li key={line}>{line}</li>)}</ul><small><SourceLink id={record.sourceId}/></small></>:
      card.realMissions.length?<ul>{card.realMissions.map((m,index)=><li key={index}>{m.year?m.year+'년 · ':''}{m.text} <small><SourceLink id={m.sourceId}/></small></li>)}</ul>:
        <p>{card.notes[0]??card.text.description}</p>}
  </section>;
}
function Shares({card,plan,showHistory=false}:{card:SurfaceBodyCard;plan:Rehearsal;showHistory?:boolean}){
  const tools=['shield','chute','retro'] as const;
  if(plan.method==='dock')return null;
  const comparison=card.landing?.record?.shares;
  const air=plan.method==='aero'||plan.method==='probe';
  return <section className="sl-shares" aria-label={air?'누가 얼마나 줄였나':'출발할 때의 무게'}>
    <div className="sl-section-heading"><h2>{air?'누가 얼마나 줄였나':'출발할 때의 무게'}</h2><Badge>물리식 계산</Badge></div>
    {air?<>
      <div className="sl-share-bar" aria-hidden="true">{tools.map(key=><i key={key} style={{width:`${Math.max(0,plan.shares[key])*100}%`,background:TOOL_TEXT[key].color}}/>)}</div>
      <div className="sl-legend">{tools.map(key=><span key={key}><i style={{background:TOOL_TEXT[key].color}}/>{TOOL_TEXT[key].name} <b>{shareText(plan.shares[key])}</b></span>)}</div>
      {showHistory&&comparison&&<div className="sl-history-share"><small>실제 기록 · {card.landing?.record?.mission}</small><div className="sl-share-bar" aria-hidden="true">{tools.map((key,i)=><i key={key} style={{width:`${comparison[i]}%`,background:TOOL_TEXT[key].color}}/>)}</div>
        <div className="sl-legend">{tools.map((key,i)=><span key={key}><i style={{background:TOOL_TEXT[key].color}}/>{TOOL_TEXT[key].name} <b>{comparison[i]}%</b></span>)}</div></div>}
    </>:<>
      <div className="sl-share-bar" aria-hidden="true"><i style={{width:`${plan.fuel*100}%`,background:TOOL_TEXT.retro.color}}/><i style={{flex:1,background:'#496075'}}/></div>
      <div className="sl-legend"><span><i style={{background:TOOL_TEXT.retro.color}}/>연료 <b>{shareText(plan.fuel)}</b></span><span><i style={{background:'#496075'}}/>탐사선과 나머지 <b>{shareText(1-plan.fuel)}</b></span></div>
      <small>같은 엔진으로 낮은 궤도에서 땅까지 내려오는 경우의 계산이에요.</small>
    </>}
  </section>;
}

export default function Landing(props:Props){
  const card=getSurfaceCard(props.bodyId);
  const selected=card?.sites.find(s=>s.id===(card.bodyId==='mars'?'jezero-real':card.sites[0].id));
  if(!card||!selected)return <section className="exploration-surface-loading" role="alert">이 착륙 장소를 열 수 없어요.<button onClick={props.onExit}>돌아가기</button></section>;
  return <LandingDialog key={card.bodyId} card={card} site={selected} {...props}/>;
}
function LandingDialog({card,site,onExit,onStart,reduced,forceFallback,extra,returnLabel='우주선으로 복귀'}:Props & {card:SurfaceBodyCard;site:SurfaceSite}){
  const dialog=useRef<HTMLDialogElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const [phase,setPhase]=useState<Phase>('plan');
  const [tools,setTools]=useState<LandingTool[]>([]);
  const [push,setPush]=useState(0);
  const [terrain,setTerrain]=useState<TerrainSource>();
  const [prior,setPrior]=useState(false);
  const [run,setRun]=useState<Run>();
  const [summary,setSummary]=useState<FinalSummary>();
  const [watched,setWatched]=useState(true);
  const [saved,setSaved]=useState<'pending'|'saved'|'temporary'>('pending');
  const [notebook,setNotebook]=useState(false);
  const [comparisons,setComparisons]=useState(false);
  const activeRun=useRef<Run|undefined>(undefined);
  const done=useRef(false);
  const alive=useRef(true);
  const facts=useMemo(()=>landingFacts(card),[card]);
  const recommended=useMemo(()=>recommendedTools(card),[card]);
  const expected=useMemo(()=>rehearse(card,recommended),[card,recommended]);
  const trial=useMemo(()=>rehearse(card,tools,push),[card,tools,push]);
  const motionOff=reduced||typeof window!=='undefined'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  useEffect(()=>{
    const el=dialog.current!;
    alive.current=true;el.showModal();
    return ()=>{alive.current=false;activeRun.current?.audio?.dispose();el.close();};
  },[]);
  useEffect(()=>{if(phase==='plan')activeRun.current?.audio?.dispose();heading.current?.focus({preventScroll:true});dialog.current?.querySelector('.sl-scroll')?.scrollTo(0,0);},[phase]);
  useEffect(()=>{
    const abort=new AbortController();
    void loadTerrain(card,site,abort.signal).then(async value=>{
      if(import.meta.env.VITE_LANDING_REMASTER==='1' && card.bodyId==='mars' && !forceFallback){
        const {equip}=await import('../../landing/remaster/recreate');
        await equip('mars',value,abort.signal,'crane');
      }
      if(!abort.signal.aborted)setTerrain(value);
    })
      .catch(()=>{if(!abort.signal.aborted)setTerrain(createTerrain(card,site));});
    void listProbeLandings(card.bodyId).then(rows=>{if(!abort.signal.aborted)setPrior(rows.length>0);}).catch(()=>{});
    return ()=>abort.abort();
  },[card,site]);
  function finish(current:Run,seen:boolean){
    if(activeRun.current!==current||done.current)return;
    done.current=true;
    current.audio?.finish(seen);
    current.engine.finish();
    const result=current.engine.summary;
    setSummary(result);setWatched(seen);setSaved('pending');setPhase('record');setPrior(true);
    void saveProbeLanding(card,site,current.plan,result,{auto:current.auto,watched:seen})
      .then(value=>{if(alive.current&&activeRun.current===current)setSaved(value.persistent?'saved':'temporary');})
      .catch(()=>{if(alive.current&&activeRun.current===current)setSaved('temporary');});
  }
  function begin(plan:Rehearsal,auto:boolean){
    if(!plan.ok)return;
    activeRun.current?.audio?.dispose();
    const current:Run={plan,auto,engine:createFinal(card,plan.final,{pushMs:plan.pushMs,chute:plan.tools.includes('chute')})};
    if(!motionOff){
      const audio=createLandingAudio();
      if(audio.unlockFromGesture())current.audio=audio;else audio.dispose();
    }
    activeRun.current=current;done.current=false;setRun(current);setSummary(undefined);setWatched(true);
    if(motionOff){finish(current,false);return;}
    setPhase(plan.method==='dock'?'final':'high');
  }
  function cancel(){if(phase==='plan')onExit();else if(phase==='build'||phase==='record')setPhase('plan');}
  function build(){setTools([]);setPush(0);setPhase('build');}
  const head=<header className="sx-header sl-header"><strong className="sx-label">{card.name} / {labels[phase]}</strong>
    {phase==='plan'?<button data-testid="surface-return" onClick={onExit}>‹ {returnLabel}</button>:
      phase==='build'?<button onClick={()=>setPhase('plan')}>‹ 착륙 계획</button>:
      phase==='record'?<button data-testid="surface-return" onClick={onExit}>‹ {returnLabel}</button>:
      <button data-testid="landing-skip" onClick={()=>run&&finish(run,false)}>건너뛰기</button>}</header>;
  return <dialog ref={dialog} className="sx-app sx-landing" aria-label={card.name+' 탐사선 착륙'}
    onCancel={e=>{e.preventDefault();if(e.target===e.currentTarget)cancel();}} onKeyDown={e=>e.stopPropagation()} onKeyUp={e=>e.stopPropagation()}
    data-testid="probe-landing" data-phase={phase} data-body={card.bodyId}>
    {phase==='final'&&run?<div className="sl-final">{head}<h1 className="sx-sr" tabIndex={-1} ref={heading}>마지막 구간</h1>
      {terrain?<FinalScene card={card} site={site} terrain={terrain} run={run} forceFallback={forceFallback} onComplete={()=>finish(run,true)}/>:
        <p className="sl-wait" role="status">{card.name}의 탐사 환경을 준비하고 있어요.</p>}
    </div>:<div className="sx-brief sl-scroll"><div className="sx-card sl-card">{head}
      {phase==='plan'&&<>
        <div className="sx-hero"><div><h1 ref={heading} tabIndex={-1}>{VEHICLE_LABELS[card.families[0]]}을 내려보내요</h1><p>{METHOD_TEXT[facts.method].description}</p>
          <small>{METHOD_TEXT[facts.method].name} · {site.name}</small></div><Planet card={card}/></div>
        <div className="sl-section-heading"><Badge>물리식 계산</Badge><Badge>교육용 모형</Badge></div>
        <div className="sx-facts sl-facts"><Fact label="중력" value={num(facts.gravity)+' m/s²'}/><Fact label="공기 밀도" value={atmosphereText(facts.atmosphereRatio)}/>
          <Fact label={facts.method==='dock'?'놓는 높이':facts.recorded?'진입 속도 · 기록':facts.method==='probe'?'진입 속도 · 계산값':'낮은 궤도의 속도 · 계산값'}
            value={facts.method==='dock'?'40 m':speedText(facts.startMs)}/></div>
        <section className="sl-recommend"><h2>추천 순서</h2><Sequence tools={recommended} final={FINAL_TEXT[expected.final]}/></section>
        <p>{card.delaySeconds===0?'지구에서는 바로 지켜보며 도울 수 있어요.':`지구의 명령은 ${duration(card.delaySeconds)} 뒤에야 닿아요. 그래서 탐사선이 혼자 내려가요.`}</p>
        <History card={card}/>
        <footer className="sx-row">
          {prior?<><button className="sx-main" data-testid="landing-reconnect" onClick={onStart}>탐사선에 다시 연결</button><button data-testid="landing-auto" onClick={()=>begin(expected,true)}>새로 내려보내기</button></>:
          <button className="sx-main" data-testid="landing-auto" onClick={()=>begin(expected,true)}>자동으로 내려보내기</button>}
          <button data-testid="landing-build" onClick={build}>순서 직접 고르기</button>{!prior&&<button data-testid="landing-direct" onClick={onStart}>바로 탐사 시작</button>}
          <button data-testid="landing-comparisons" onClick={()=>setComparisons(true)}>견주기 미션</button>
        </footer>
      </>}
      {phase==='build'&&<>
        <h1 ref={heading} tabIndex={-1}>어떤 순서로 내려갈까요?</h1><p>아래 도구를 누르면 순서에 놓여요. 내려보내기 전에 미리 셈해 볼게요.</p>
        <section className="sl-selected"><h2>고른 순서</h2><div className="sl-sequence">{tools.length===0?<small>아직 비어 있어요</small>:tools.map((key,index)=><span key={key}>
          {!!index&&<i aria-hidden="true">→</i>}<button data-testid={'landing-remove-'+key} aria-label={TOOL_TEXT[key].name+' 빼기'} onClick={()=>setTools(old=>old.filter(t=>t!==key))}>{TOOL_TEXT[key].name} ×</button></span>)}</div></section>
        <div className="sl-tools" aria-label="착륙 도구 상자">{TOOL_KEYS.map(key=><button key={key} data-testid={'landing-tool-'+key} style={{'--sl-tool':TOOL_TEXT[key].color} as CSSProperties}
          disabled={tools.includes(key)} onClick={()=>setTools(old=>[...old,key])}><b>{TOOL_TEXT[key].name}</b><small>{TOOL_TEXT[key].description}</small></button>)}</div>
        {facts.method==='dock'&&tools.includes('drop')&&<fieldset className="sl-push"><legend>놓는 세기</legend>{PUSH_OPTIONS.map(item=><button type="button" key={item.value} aria-pressed={push===item.value} data-testid={'landing-push-'+item.value} onClick={()=>setPush(item.value)}>{item.label}</button>)}</fieldset>}
        <section className="sl-trial" data-ok={trial.ok} data-testid="landing-rehearsal" aria-live="polite" aria-atomic="true">
          <h2>예행연습 <Badge>물리식 계산</Badge></h2>{trial.steps.length>0&&<ul>{trial.steps.map(step=><li key={step.tool}><b>{TOOL_TEXT[step.tool].name}</b> · {step.message}</li>)}</ul>}
          <p className={trial.ok?'sl-pass':'sx-warn'}>{trial.message}</p>
        </section>
        <footer className="sx-row"><button className="sx-main" data-testid="landing-send" disabled={!trial.ok} onClick={()=>begin(trial,false)}>이 순서로 내려보내기</button>
          <button onClick={()=>{setTools([...recommended]);setPush(0);}}>추천 순서 보기</button><button onClick={()=>{setTools([]);setPush(0);}}>모두 빼기</button></footer>
      </>}
      {phase==='high'&&run&&<><h1 ref={heading} tabIndex={-1}>속도를 줄여요</h1><HighScene card={card} run={run} onComplete={()=>setPhase('final')}/></>}
      {phase==='record'&&run&&summary&&<>
        <div className="sl-result"><div><h1 ref={heading} tabIndex={-1}>{run.plan.result==='probe'?'1 bar에 닿았어요':run.plan.result==='rough'?'조금 세게 내려앉았어요':'부드럽게 내려앉았어요'}</h1>
          <p>{card.name} · {site.name} · {METHOD_TEXT[run.plan.method].name}</p><small>{run.auto?'추천 순서':'직접 고른 순서'} · <span>{run.plan.tools.map(tool=>TOOL_TEXT[tool].name).join(' → ')}</span></small></div>
          <div className="sl-stamp" data-still={motionOff}><strong aria-hidden="true">✓</strong><b>착륙 수첩</b></div></div>
        <div className="sx-facts sl-facts" data-testid="landing-result" data-touchdown={summary.touchdownMs} data-seconds={summary.seconds} data-fuel={run.plan.fuel} data-bounces={summary.bounces} data-result={run.plan.result}>
          {run.plan.method==='probe'?<><Fact label="진입 때 최대 감속 · 계산값" value={num(run.plan.peakG??0)+' g'}/><Fact label={run.plan.tools.includes('chute')?'낙하산에서 1 bar까지':'1 bar까지'} value={duration(summary.seconds)}/><Fact label="열 방패의 몫" value={shareText(run.plan.shares.shield)}/></>:
          run.plan.method==='dock'?<><Fact label="닿은 속도" value={speedText(summary.touchdownMs)}/><Fact label="떨어진 시간" value={duration(summary.fallSeconds)}/><Fact label="튄 횟수 · 시간" value={summary.bounces+'번 · '+duration(summary.bounceSeconds)}/></>:
          <><Fact label="닿은 속도" value={speedText(summary.touchdownMs)}/><Fact label="마지막 구간" value={duration(summary.seconds)}/><Fact label="연료의 몫" value={shareText(run.plan.fuel)}/></>}
        </div>
        <Shares card={card} plan={run.plan} showHistory/>
        {card.landing?.record?.peakG!=null&&<p>{card.landing.record.mission}의 기록은 최대 {card.landing.record.peakG} g예요. <SourceLink id={card.landing.record.sourceId}/></p>}
        {card.bodyId==='titan'&&run.plan.steps.some(step=>step.tool==='chute'&&step.heard)&&<p>낙하산으로 {speedText(facts.chuteMs??0)}에 도달한 뒤 날개를 돌려 {speedText(summary.touchdownMs)}로 내려앉는 교육용 모형이에요.</p>}
        <div className="sl-record-note"><Badge>물리식 계산</Badge><Badge>교육용 모형</Badge>{!watched&&<small>장면은 건너뛰었어요.</small>}
          <p role="status" data-testid="landing-save-status">{saved==='saved'?'착륙 기록을 저장했어요.':saved==='temporary'?'기록을 저장하지 못해 이번 접속에서만 보관해요.':'착륙 기록을 저장하는 중이에요.'}</p></div>
        <footer className="sx-row"><button className="sx-main" data-testid="landing-start" onClick={onStart}>{run.plan.method==='probe'?'대기 탐사 시작':'탐사 시작'}</button>
          <button data-testid="landing-replay" onClick={()=>setPhase('plan')}>한 번 더 보기</button><button data-testid="landing-notebook" disabled={saved==='pending'} onClick={()=>setNotebook(true)}>착륙 수첩</button><button data-testid="landing-comparisons" disabled={saved==='pending'} onClick={()=>setComparisons(true)}>견주기 미션</button>{extra}</footer>
      </>}
    </div></div>}
    {notebook&&<LandingNotebook onClose={()=>setNotebook(false)} onCompare={()=>{setNotebook(false);setComparisons(true);}}/>}
    {comparisons&&<LandingComparisons onClose={()=>setComparisons(false)}/>}
  </dialog>;
}

type NotebookEntry={count:number;latest:string;at:string};
const NOTEBOOK_GROUPS:readonly LandingMethod[]=['retro','aero','dock','probe'];
function LandingNotebook({onClose,onCompare}:{onClose:()=>void;onCompare:()=>void}){
  const [entries,setEntries]=useState<Map<string,NotebookEntry>>();
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    let live=true;
    void Promise.all([listProbeLandings(),readLandings(),listObservations(),readLandingVisits()]).then(([probe,moon,observations,visits])=>{
      const rows=new Map<string,NotebookEntry>();
      for(const record of probe){
        if (record.method==='probe') continue; // 1 bar starts the gas survey; only 20 bar counts.
        const old=rows.get(record.bodyId);
        if(old&&old.at>=record.at){old.count++;continue;}
        rows.set(record.bodyId,{count:(old?.count??0)+1,at:record.at,latest:speedText(record.touchdownMs)+'로 닿음'});
      }
      // The manual landing expansion stores a separate observation format.
      // Count each visit once and retain whichever kind of record is newest.
      for(const row of visits.filter(record=>record.bodyId!=='moon'&&record.bodyId!=='venus')) {
        if(!getSurfaceCard(row.bodyId))continue;
        const old=rows.get(row.bodyId), landing=row.measurement.landing, descent=row.measurement.landingDescent;
        const latest=landing?speedText(landing.speed)+'로 직접 착륙':descent?descent.pressureBar.toFixed(0)+' bar까지 강하':'탐사 완료';
        if(old&&old.at>=row.createdAt){old.count++;continue;}
        rows.set(row.bodyId,{count:(old?.count??0)+1,at:row.createdAt,latest});
      }
      if(moon.length){const recent=moon[0];rows.set('moon',{count:moon.length,at:recent.date,latest:speedText(recent.speed)+'로 직접 착륙'});}
      const venus=observations.filter(row=>row.measurement.venusProbe?.stage==='surface');
      if(venus.length){const row=venus[0],sample=row.measurement.venusProbe;if(sample?.stage==='surface')rows.set('venus',{count:venus.length,at:row.createdAt,latest:`샛별호 · ${siteById(sample.siteId).name} · ${sample.temperatureC}°C · ${sample.lastSignalMin}분`});}
      if(live)setEntries(rows);
    }).catch(()=>{if(live)setFailed(true);});
    return ()=>{live=false;};
  },[]);
  return <Sheet title="착륙 수첩" onClose={onClose} wide><div className="sl-notebook" data-testid="landing-notebook-sheet">
    {failed?<p role="alert">기록을 불러오지 못했어요. 다시 수첩을 열어 보세요.</p>:!entries?<p role="status">착륙 수첩을 불러오는 중이에요.</p>:<>
      <div className="sl-notebook-total"><strong data-testid="landing-notebook-visits">방문 {entries.size} / {SURFACE_CARDS.length}</strong><Badge>관측일지</Badge></div>
      <p>달의 직접 착륙, 금성의 샛별호 지표 도달, 가스 행성의 20 bar 도달을 기록해요.</p>
      <button type="button" data-testid="landing-notebook-comparisons" onClick={onCompare}>견주기 미션</button>
      {NOTEBOOK_GROUPS.map(method=><section className="sl-notebook-group" key={method}><h3>{METHOD_TEXT[method].name}</h3><ul>
        {SURFACE_CARDS.filter(c=>landingMethod(c)===method).map(c=>{const entry=entries.get(c.bodyId);return <li key={c.bodyId} data-testid={'landing-notebook-body-'+c.bodyId} data-visited={!!entry}>
          <div><strong>{entry&&<span aria-hidden="true">✓ </span>}{c.name}</strong><small>{entry?entry.count+'회':'방문 전'}</small></div>{entry&&<small>최근 · {entry.latest}</small>}
        </li>;})}
      </ul></section>)}
    </>}
  </div></Sheet>;
}

function HighScene({card,run,onComplete}:{card:SurfaceBodyCard;run:Run;onComplete:()=>void}){
  const [elapsed,setElapsed]=useState(0);
  const peakSeconds=useMemo(()=>landingFacts(card).peakSeconds,[card]);
  const complete=useRef(onComplete);complete.current=onComplete;
  const steps=run.plan.steps.filter(step=>step.heard&&step.tool!=='drop'&&!(run.plan.method==='probe'&&step.tool==='chute'));
  const total=steps.length*2.3+1.3;
  useEffect(()=>{
    let frame=0,last=performance.now(),time=0;
    function animate(now:number){
      const dt=Math.max(0,(now-last)/1000);last=now;
      if(!document.hidden){
        time=Math.min(total,time+dt);
        run.audio?.setCue(highLandingCue(steps,time,run.plan.method));
      }
      setElapsed(time);
      if(time>=total){run.audio?.setCue(null);complete.current();return;}
      frame=requestAnimationFrame(animate);
    }
    const reset=()=>{last=performance.now();};
    document.addEventListener('visibilitychange',reset);frame=requestAnimationFrame(animate);
    return ()=>{document.removeEventListener('visibilitychange',reset);cancelAnimationFrame(frame);};
  },[run,total]);
  const index=Math.max(0,Math.min(steps.length-1,Math.floor((elapsed-.65)/2.3)));
  const step=steps[index];
  const f=Math.min(1,Math.max(0,(elapsed-.65-index*2.3)/2.3));
  const last=steps.at(-1);
  const target=step===last&&step?.tool==='retro'?(run.plan.final==='crane'?20:run.plan.final==='rotor'?3:8):step?.afterMs??0;
  const speed=step?Math.exp(Math.log(Math.max(.0001,step.beforeMs))*(1-f)+Math.log(Math.max(.0001,target))*f):run.plan.touchdownMs;
  const progress=Math.min(1,Math.max(0,(elapsed-.65)/Math.max(.01,steps.length*2.3)));
  const x=48+504*progress;
  const y=30+160*progress**1.72;
  const start=run.plan.method==='retro'?'낮은 궤도':'대기 진입';
  const finish=run.plan.final==='crane'?'마지막 120 m부터는 장면으로':run.plan.final==='legs'?'마지막 150 m부터는 장면으로':run.plan.final==='probe'?(run.plan.tools.includes('chute')?'낙하산을 펴는 높이부터는 장면으로':'대기 강하 장면으로'):'마지막 구간은 장면으로';
  return <>
    <div className="sl-high" style={{'--sl-sky':card.atmosphere?.sky.horizon??'#101621','--sl-ground':card.ground.dark} as CSSProperties}>
      <svg className="sl-path" viewBox="0 0 600 240" preserveAspectRatio="none" aria-hidden="true">
        {Array.from({length:27},(_,i)=><circle key={i} cx={(i*173+37)%600} cy={(i*71+7)%124} r={i%4===0?1.35:.75} fill="#fff" opacity={.22+i%4*.15}/>)}
        {steps.map((s,i)=>{
          const n=steps.length,points=Array.from({length:15},(_,j)=>{const t=(i+j/14)/n;return `${48+504*t},${30+160*t**1.72}`;}).join(' ');
          return <polyline key={s.tool} points={points} fill="none" stroke={TOOL_TEXT[s.tool].color} strokeWidth="3.5" strokeLinecap="round" opacity={i<=index ? .85 : .25}/>;
        })}
        <g transform={`translate(${x} ${y}) rotate(21)`}>
          {step?.tool==='shield'&&<ellipse cx="5" cy="0" rx="22" ry="11" stroke="#ffad66" strokeWidth="7" opacity=".65"/>}
          {step?.tool==='chute'&&<g fill="none" stroke="#a6d8ff" strokeWidth="2"><path d="M-9 -12Q-40 -38 -35 -2Q-28 -16 -9 -12 Z" fill="#82bddb"/><path d="M-35 -2L-5 4M-38 -16L-5 4"/></g>}
          {step?.tool==='retro'&&<path d="M-11 -4L-34 0L-11 4Z" fill="#ffd17a"/>}
          <rect x="-10" y="-5" rx="2" width="20" height="10" fill="#d5ddeb" stroke="#fff" strokeWidth="1.2"/>
          <path d="M-7 -5V-10H4V-5M-7 5V10H4V5" fill="#738ba5" stroke="#cbd7e8"/>
        </g></svg>
      <small className="sl-path-start">{start} · {speedText(run.plan.steps[0]?.beforeMs??speed)}</small><small className="sl-path-end">{finish}</small>
    </div>
    <div className="sx-meter sl-high-meter"><small>{step?TOOL_TEXT[step.tool].name:'감속'}</small><b data-testid="landing-high-speed">{speedText(speed)}</b><small>{step?.tool==='shield'&&run.plan.method==='probe'?`진입 ${Math.round(peakSeconds??0)}초 뒤 최대 ${num(run.plan.peakG??0)} g · 계산값`:step?highText(run.plan,step.tool):'마지막 구간을 준비해요'}</small></div>
    <Shares card={card} plan={run.plan} showHistory={elapsed>=total-.7}/>
    <small>교육용 모형 · 실제 진입에서는 양력과 대기의 여러 층도 고려해요.</small>
  </>;
}

function FinalScene({card,site,terrain,run,forceFallback,onComplete}:{card:SurfaceBodyCard;site:SurfaceSite;terrain:TerrainSource;run:Run;forceFallback:boolean;onComplete:()=>void}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const complete=useRef(onComplete);complete.current=onComplete;
  const [view,setView]=useState<LandingView>(run.engine.view);
  const [fallback,setFallback]=useState(forceFallback);
  const [notice,setNotice]=useState('');
  useEffect(()=>{
    let stage:SurfaceStage|undefined;
    const rig:VehicleKind=run.plan.final==='rotor'?'rotor':card.families[0];
    const s=newVehicle({...site.spawn,y:terrain.height(site.spawn.x,site.spawn.z)});
    try{
      stage=createSurfaceStage(canvas.current!,{reducedMotion:false,forceFlat:fallback,onFallback:setNotice});
      stage.mount(card,site,terrain,rig);
    }catch{stage?.dispose();stage=undefined;setNotice('장면을 표시할 수 없어 계기로 이어갑니다.');}
    let frame=0,last=performance.now(),hudAt=0;
    const reset=()=>{last=performance.now();};
    function animate(now:number){
      const dt=Math.max(0,(now-last)/1000);last=now;
      if(!document.hidden){
        run.engine.advanceVisual(dt);
        const next=run.engine.view;
        run.audio?.setCue(finalLandingCue(run.plan,next));
        s.pose.y=next.kind==='probe'?12:terrain.height(s.pose.x,s.pose.z)+Math.max(0,next.heightM);
        s.vy=-next.speedMs;s.flying=next.kind==='rotor'&&!next.finished;s.speed=0;
        s.pressureBar=next.pressureBar;
        s.depthM=next.kind==='probe'?-next.heightM:0;
        try{stage?.frame(dt,{state:s,view:'ground',landing:next,depthM:s.depthM});}catch{stage?.dispose();stage=undefined;setNotice('장면을 표시할 수 없어 계기로 이어갑니다.');}
        if(now-hudAt>=80||next.finished){setView({...next});hudAt=now;}
        if(next.finished){complete.current();return;}
      }
      frame=requestAnimationFrame(animate);
    }
    document.addEventListener('visibilitychange',reset);frame=requestAnimationFrame(animate);
    return ()=>{document.removeEventListener('visibilitychange',reset);cancelAnimationFrame(frame);stage?.dispose();};
  },[card,site,terrain,run,fallback]);
  return <div className="sl-final-field" data-testid="landing-final" data-kind={view.kind} data-height={view.heightM} data-speed={view.speedMs} data-pace={view.pace}>
    <canvas key={String(fallback)} ref={canvas} className="sx-canvas" data-testid="landing-canvas" aria-label={card.name+' '+FINAL_TEXT[view.kind]+' 장면'}/>
    <div className="sl-final-hud"><div className="sx-meter"><small>{view.kind==='probe'?'기압':'높이'}</small><b>{view.kind==='probe'?num(view.pressureBar)+' bar':num(Math.max(0,view.heightM))+' m'}</b><small>{speedText(view.speedMs)}{view.speedMs<0?' · 위로':''}</small></div>
      {view.pace>1.01&&<div className="sx-meter sl-pace"><small>시간</small><b>×{Math.round(view.pace)}</b></div>}</div>
    <div className="sl-final-foot"><p className="sx-meter" role="status" aria-live="polite">{view.kind==='probe'&&!run.plan.tools.includes('chute')&&view.elapsed<8?'낙하산 없이 가라앉아요':finalText(view)}</p><div className="sx-row"><Badge>교육용 모형</Badge>{!fallback&&!notice&&<button onClick={()=>setFallback(true)}>3D 없이 보기</button>}</div>{notice&&<p role="status">{notice}</p>}</div>
  </div>;
}
