import React, { useMemo, useRef, useState } from 'react';
import type { MissionConclusion } from './journal';
import type { SurfaceRun } from './mars-surface/storage';
import type { MissionId, Observation } from './types';
import { DASHBOARD_BODIES, DASHBOARD_OTHER_PLACES, DASHBOARD_HISTORY_DATE, DASHBOARD_PLACES } from './dashboard-history';
import {
  DASHBOARD_KINDS, DASHBOARD_LABELS, DASHBOARD_TASKS, DASHBOARD_WEIGHTS,
  computeDashboard, previewDashboard, type DashboardProgress, type DashboardTask,
} from './dashboard-progress';
import './dashboard.css';

type Place = (typeof DASHBOARD_PLACES)[number];
type Props = {
  records: readonly Observation[];
  conclusions: readonly MissionConclusion[];
  runs: readonly SurfaceRun[];
  readError: boolean;
  onNavigate: (bodyId:string, activityId?:string)=>void;
  onMission: (missionId:MissionId)=>void;
  onMissions: ()=>void;
};

const abbreviations = {watch:'보',measure:'재',compare:'견',explain:'밝'} as const;
const descriptions = {
  watch:'멀리서 관측하고 기록',
  measure:'표면·대기에 내려가 과제를 측정',
  compare:'근거를 견주어 답해 봄',
  explain:'올바른 근거로 밝힘',
} as const;

function BodyIcon({place}:{place:Place}) {
  return <span aria-hidden="true" className={'dashboard-body-icon dashboard-body-icon--'+(place.diagram??'planet')} data-body={place.id}>
    {place.image && <img alt="" src={import.meta.env.BASE_URL+place.image} loading="lazy" decoding="async" draggable="false"/>}
    {!place.image&&<span className="dashboard-body-shape"/>}
  </span>;
}

function bodyState(progress:DashboardProgress,id:string) {
  const count=progress.bodies[id];
  const done=DASHBOARD_KINDS.reduce((s,k)=>s+(count?.[k]?.done??0),0);
  const total=DASHBOARD_KINDS.reduce((s,k)=>s+(count?.[k]?.total??0),0);
  return {count,done,total,level:done===0?0:done===total?3:done/Math.max(1,total)>=.5?2:1};
}

function Stamps({progress,place}:{progress:DashboardProgress;place:Place}) {
  const {count}=bodyState(progress,place.id);
  return <span className="dashboard-stamps">
    {DASHBOARD_KINDS.map(kind=>{
      const done=count?.[kind]?.done??0,total=count?.[kind]?.total??0;
      return <span key={kind} data-kind={kind} data-earned={done>0} aria-label={DASHBOARD_LABELS[kind]+' '+(total?done+'/'+total:'해당 활동 없음')}>
        <b>{abbreviations[kind]}</b><span>{total?done+'/'+total:'–'}</span>
      </span>;
    })}
  </span>;
}

export function ExplorationDashboard({records,conclusions,runs,readError,onNavigate,onMission,onMissions}:Props) {
  const real=useMemo(()=>computeDashboard(records,conclusions,runs),[records,conclusions,runs]);
  const [demo,setDemo]=useState(false);
  const [demoCompleted,setDemoCompleted]=useState<ReadonlySet<string>>(()=>previewDashboard().completed);
  const [selected,setSelected]=useState<string|null>(null);
  const details=useRef<HTMLElement>(null);
  const progress=useMemo(()=>demo?previewDashboard(demoCompleted):real,[demo,demoCompleted,real]);
  const location=DASHBOARD_PLACES.find(place=>place.id===selected);
  const selectedTasks=location?DASHBOARD_TASKS.filter(task=>task.bodyId===location.id):[];
  const count=location?bodyState(progress,location.id):null;
  const missionCount=DASHBOARD_TASKS.filter(task=>task.kind==='compare').length;
  const sharedTasks=DASHBOARD_TASKS.filter(task=>task.bodyId==='cross-body');
  const mapOrder=['sun','mercury','venus','earth','moon','mars','phobos','deimos','asteroid-belt','jupiter','io','europa','ganymede','callisto','saturn','titan','enceladus','uranus','neptune','pluto','charon','arrokoth','comet'];
  const mapPlaces=mapOrder.map(id=>DASHBOARD_PLACES.find(place=>place.id===id)).filter((p):p is Place=>!!p);
  const navigate=(place:Place)=>{
    if(demo){showPlace(place.id);return;}
    onNavigate(place.id);
  };
  function showPlace(id:string) {
    setSelected(id);
    requestAnimationFrame(()=>{
      details.current?.focus({preventScroll:true});
      details.current?.scrollIntoView({block:'nearest'});
    });
  }
  function chooseTask(task:DashboardTask) {
    if(demo){
      setDemoCompleted(ids=>new Set([...ids,task.id]));
      return;
    }
    if(task.missionId)onMission(task.missionId);
    else onNavigate(task.bodyId,task.activityId);
  }
  function toggleDemo(){
    if(!demo)setDemoCompleted(previewDashboard().completed);
    setDemo(!demo);
  }
  return <section className="exploration-dashboard" data-testid="exploration-dashboard" aria-label="탐사 현황판">
    <div className="dashboard-topline">
      <h3>태양계 탐사 지수</h3>
      <button type="button" className="dashboard-demo-toggle" data-testid="dashboard-demo-toggle" aria-pressed={demo} onClick={toggleDemo}>
        {demo?'실제 기록으로 돌아가기':'예시 기록으로 보기'}
      </button>
    </div>
    {demo?<div className="dashboard-notice dashboard-notice-demo" role="status" data-testid="dashboard-demo-notice">
      <strong>예시 기록 · 한 시간</strong>
      <span>가짜 기록이에요. 달을 보고, 표면에서 과제를 하고, 미션에 답해 본 예시입니다. 이 화면에서 한 일은 저장되지 않아요.</span>
    </div>:<p className="dashboard-caption" data-testid="dashboard-real-notice">{readError?'현재 읽을 수 있는 기록만 반영했어요.':'내 관측일지에서 계산한 현재 기록이에요.'}</p>}
    <section className="dashboard-score" aria-label="탐사 점수">
      <div className="dashboard-score-value" aria-live="polite" aria-atomic="true">
        <strong data-testid="dashboard-score">{progress.score}</strong><span>/ {progress.maxScore}점</span>
      </div>
      <progress className="dashboard-overall-progress" aria-label="전체 탐사 지수" value={progress.score} max={Math.max(1,progress.maxScore)}/>
      <div className="dashboard-kind-grid">
        {DASHBOARD_KINDS.map(kind=>{
          const c=progress.counts[kind];
          return <div key={kind} className="dashboard-kind" data-kind={kind} data-testid={'dashboard-kind-'+kind}>
            <span className="dashboard-kind-heading"><span className="dashboard-stamp-icon">{abbreviations[kind]}</span>{DASHBOARD_LABELS[kind]}</span>
            <strong>{c.done}<span> / {c.total}</span></strong>
            <progress aria-label={DASHBOARD_LABELS[kind]+' 활동'} max={Math.max(1,c.total)} value={c.done}/>
            <small>{descriptions[kind]}</small>
          </div>;
        })}
      </div>
      <p className="dashboard-caption">지수는 과학 값이 아니에요. 내가 한 일을 종류별로 세어 더한 점수예요.</p>
    </section>
    <section className="dashboard-section" aria-labelledby="dashboard-next-title">
      <h3 id="dashboard-next-title">다음 할 일</h3>
      {demo&&<small>예시에서 누르면 한 것으로 쳐요. 실제 관측일지에는 영향이 없어요.</small>}
      {progress.next.length?<div className="dashboard-next-list">
        {progress.next.slice(0,3).map(task=>{
          const target=DASHBOARD_PLACES.find(place=>place.id===task.bodyId);
          return <button key={task.id} type="button" className="dashboard-next-task" data-testid={'dashboard-next-'+task.id} onClick={()=>chooseTask(task)}>
            <span className="dashboard-stamp-icon" data-kind={task.kind}>{abbreviations[task.kind]}</span>
            <span><small>{target?.name??'태양계'} · {DASHBOARD_LABELS[task.kind]}</small><strong>{task.label}</strong></span>
            <span aria-hidden="true">→</span>
          </button>;
        })}
      </div>:<p role="status">모든 현황판 활동에 도장을 모았어요. 탐사와 수업은 계속 자유롭게 할 수 있어요.</p>}
    </section>
    <section className="dashboard-section" aria-labelledby="dashboard-map-title">
      <h3 id="dashboard-map-title">태양계 탐사 지도</h3>
      <p className="dashboard-caption">밝을수록 모은 도장 비율이 높은 곳이에요. {demo?'누르면 예시 상세를 봐요.':'누르면 해당 천체로 이동해요.'} 거리는 실제 비율이 아니에요.</p>
      <div className="dashboard-map" role="group" aria-label="탐사 대상 지도">
        {mapPlaces.map(place=>{
          const {done,total,level}=bodyState(progress,place.id);
          return <button type="button" key={place.id} data-testid={'dashboard-map-'+place.id} data-level={level}
            className="dashboard-map-node" aria-label={place.name+' '+done+'/'+total+' 활동, '+(demo?'상세 보기':'이동')} onClick={()=>navigate(place)}>
            <BodyIcon place={place}/><span>{place.name}</span><small>{done}/{total}</small>
          </button>;
        })}
      </div>
    </section>
    <section className="dashboard-section" aria-labelledby="dashboard-worlds-title">
      <h3 id="dashboard-worlds-title">천체 열아홉 곳</h3>
      <p className="dashboard-caption">천체를 누르면 내 활동과 인류의 실제 탐사 기록을 자세히 볼 수 있어요.</p>
      <div className="dashboard-body-grid">
        {DASHBOARD_BODIES.map(place=><button type="button" key={place.id} className="dashboard-place" aria-pressed={selected===place.id} data-level={bodyState(progress,place.id).level} data-testid={'dashboard-body-'+place.id} onClick={()=>showPlace(place.id)}>
          <span className="dashboard-place-heading"><BodyIcon place={place}/><span><strong>{place.name}</strong><small>{place.mode==='atmosphere'?'대기 강하':'표면 탐사'}</small></span><span aria-hidden="true">›</span></span>
          <Stamps progress={progress} place={place}/>
        </button>)}
      </div>
      <h3>그 밖의 곳</h3>
      <p className="dashboard-caption">내려가지 않는 곳 · 궤도와 원거리 관측</p>
      <div className="dashboard-body-grid">
        {DASHBOARD_OTHER_PLACES.map(place=><button type="button" key={place.id} className="dashboard-place" aria-pressed={selected===place.id} data-level={bodyState(progress,place.id).level} data-testid={'dashboard-body-'+place.id} onClick={()=>showPlace(place.id)}>
          <span className="dashboard-place-heading"><BodyIcon place={place}/><strong>{place.name}</strong><span aria-hidden="true">›</span></span>
          <Stamps progress={progress} place={place}/>
        </button>)}
      </div>
      <p className="dashboard-caption">보 보기 · 재 재기 · 견 견주기 · 밝 밝히기 · – 해당 활동 없음</p>
    </section>
    {location&&count&&<section className="dashboard-detail" ref={details} tabIndex={-1} data-testid="dashboard-body-detail" aria-labelledby="dashboard-body-detail-title">
      <div className="dashboard-topline">
        <h3 id="dashboard-body-detail-title">{location.name} 탐사 현황</h3>
        <button type="button" onClick={()=>{setSelected(null);document.querySelector<HTMLElement>('[data-testid="dashboard-body-'+location.id+'"]')?.focus();}}>상세 닫기</button>
      </div>
      <Stamps place={location} progress={progress}/>
      <div className="dashboard-history">
        <strong>인류의 실제 탐사 · {location.history.label}</strong>
        <p>{location.history.summary}</p>
        <small>{DASHBOARD_HISTORY_DATE} 기준 · 게임 속 탐사 활동과 별개예요.</small>
        <a href={location.history.url} target="_blank" rel="noopener noreferrer">{location.history.source} 자료 보기 ↗</a>
      </div>
      {!demo&&<button type="button" className="journal-next" data-testid={'dashboard-travel-'+location.id} onClick={()=>onNavigate(location.id,location.id==='comet'?'comet-escort':undefined)}>{location.id==='comet'?'혜성 곁 임무 하러 가기':location.name+'로 이동'}</button>}
      {location.id==='comet'&&<p className="dashboard-caption">혜성 곁 임무는 일반 비행에서 학습용 혜성을 따라갈 때 열려요. 같은 판에서 재고 나서 밀기와 모르는 채 밀기 기록을 모은 뒤 미션에 답해 보세요.</p>}
      <ul className="dashboard-task-list">
        {selectedTasks.map(task=><li key={task.id}>
          <span className="dashboard-stamp-icon" data-kind={task.kind}>{abbreviations[task.kind]}</span>
          <span>{task.label}</span>
          {progress.completed.has(task.id)?<strong className="dashboard-done">완료</strong>:
            <button type="button" onClick={()=>chooseTask(task)}>{demo?'예시 완료':'시작'}</button>}
        </li>)}
        {!selectedTasks.length&&<li>이곳은 현재 자유 탐사만 할 수 있어요.</li>}
      </ul>
    </section>}
    {sharedTasks.length>0&&<section className="dashboard-section" aria-labelledby="dashboard-shared-title">
      <h3 id="dashboard-shared-title">공통 탐구 미션</h3>
      <p className="dashboard-caption">여러 천체를 함께 비교하는 활동으로, 한 천체에 중복해서 점수를 더하지 않아요.</p>
      <details className="dashboard-shared">
        <summary>공통 활동 {sharedTasks.filter(t=>progress.completed.has(t.id)).length}/{sharedTasks.length}개</summary>
        <ul className="dashboard-task-list">{sharedTasks.map(task=><li key={task.id}>
          <span className="dashboard-stamp-icon" data-kind={task.kind}>{abbreviations[task.kind]}</span>
          <span>{task.label}</span>
          {progress.completed.has(task.id)?<strong className="dashboard-done">완료</strong>:<button type="button" onClick={()=>chooseTask(task)}>{demo?'예시 완료':'시작'}</button>}
        </li>)}</ul>
      </details>
    </section>}
    <section className="dashboard-section dashboard-rules" aria-labelledby="dashboard-rules-title">
      <h3 id="dashboard-rules-title">점수 규칙과 미션</h3>
      <details>
        <summary>탐사 지수 계산 방법</summary>
        <ul>{DASHBOARD_KINDS.map(kind=><li key={kind}>{DASHBOARD_LABELS[kind]}: 활동 1개마다 {DASHBOARD_WEIGHTS[kind]}점</li>)}</ul>
        <p>같은 활동을 반복해도 도장은 한 번만 받습니다. 관측·측정 기록과 미션 결론을 읽어 계산하고 새 점수 데이터는 저장하지 않아요.</p>
      </details>
      <button type="button" data-testid="dashboard-missions" onClick={onMissions}>관측 미션 {missionCount}가지 보기 →</button>
      <p className="dashboard-caption">수업과 탐사지는 지수와 상관없이 처음부터 모두 열려 있어요. 지수는 한 일을 비춰 주기만 해요.</p>
      <p className="dashboard-caption">천체 그림은 앱에 있는 자료를 작게 표시한 것이며 일부는 도식이에요. 기존 3D 화면은 변경하지 않았어요.</p>
    </section>
  </section>;
}
