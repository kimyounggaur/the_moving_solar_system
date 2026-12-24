import { useEffect, useRef, useState } from 'react';
import type { Observation } from '../../exploration/types';
import { isSessionConclusion,isSessionObservation,listConclusions,listObservations,retryObservation,saveConclusion,journalReadUnavailable,type MissionConclusion } from '../../exploration/journal';
import { PROBE_LANDING_MISSIONS,probeLandingCandidates,probeLandingMetrics,probeLandingPair,previousProbeLandingConclusion } from '../../exploration/probeLandingComparison';
import { validateMission } from '../../exploration/missions';
import { Sheet } from './Chrome';
import { TOOL_TEXT } from './landing-texts';
import './landing-comparisons.css';

type Comparison = typeof PROBE_LANDING_MISSIONS[number];
type Rows={records:Observation[];conclusions:MissionConclusion[];unavailable:boolean};
const stamp=(record:Observation)=>new Date(record.createdAt).toLocaleString('ko-KR',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});

export function LandingComparisons({onClose}:{onClose:()=>void}) {
  const [rows,setRows]=useState<Rows>();
  const [selected,setSelected]=useState<Comparison>();
  const [failed,setFailed]=useState(false);
  const [reload,setReload]=useState(0);
  const alive=useRef(true);
  const listHeading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    alive.current=true;
    let active=true;
    void Promise.all([listObservations(),listConclusions()]).then(([records,conclusions])=>{
      if(active){setRows({records,conclusions,unavailable:journalReadUnavailable()});setFailed(false);}
    }).catch(()=>{if(active)setFailed(true);});
    return ()=>{active=false;alive.current=false;};
  },[reload]);
  useEffect(()=>{if(!selected)listHeading.current?.focus();},[selected,rows!==undefined]);
  function updated(conclusion:MissionConclusion) {
    if(alive.current)setRows(old=>old&&({...old,conclusions:[...old.conclusions.filter(c=>c.id!==conclusion.id),conclusion]}));
  }
  return <Sheet title="견주기 미션" onClose={onClose} wide>
    <div className="sl-comparisons" data-testid="landing-comparison-sheet">
      {failed?<div role="alert">기록을 불러오지 못했어요. <button type="button" onClick={()=>setReload(n=>n+1)}>다시 읽기</button></div>
        :!rows?<p role="status">착륙 기록을 불러오는 중이에요.</p>
        :<>
          {rows.unavailable&&<p className="sl-compare-warning" role="status">기기 저장소를 읽지 못했어요. 이번 접속에서 보관한 기록은 사용할 수 있어요.</p>}
          {selected?<ComparisonWork key={selected.id} mission={selected} records={rows.records}
            previous={rows.conclusions.find(c=>c.id===selected.id)} onSaved={updated} onBack={()=>setSelected(undefined)}/>
          :<>
            <h3 ref={listHeading} tabIndex={-1}>착륙 기록 두 개를 견줘요</h3>
            <p>표시된 두 천체를 방문해 같은 조건의 기록을 모으세요. 표면 탐사 목록에서 천체를 고른 뒤 착륙 장면 보기를 열 수 있어요. 견주기에는 추천 순서를 사용하고, 접안은 밀지 않고 가만히 놓아요.</p>
            <strong className="sl-compare-total" data-testid="landing-comparison-progress">완료 {PROBE_LANDING_MISSIONS.filter(m=>previousProbeLandingConclusion(m.id,rows.records,rows.conclusions.find(c=>c.id===m.id))&&!isSessionConclusion(m.id)).length} / {PROBE_LANDING_MISSIONS.length}</strong>
            {PROBE_LANDING_MISSIONS.map(m=>{
              const pair=probeLandingPair(m.id,rows.records);
              const completed=previousProbeLandingConclusion(m.id,rows.records,rows.conclusions.find(c=>c.id===m.id));
              const state=completed?(isSessionConclusion(m.id)?'temporary':'completed'):pair.every(Boolean)?'ready':'missing';
              const status=state==='completed'?'완료':state==='temporary'?'이번 접속에서 보관':state==='ready'?'비교할 기록 준비됨':'기록 모으는 중';
              return <section className="sl-compare-card" key={m.id} data-testid={'landing-comparison-card-'+m.key} data-status={state}>
                <h4>{m.title}</h4><p>{status} · 기록 {pair.filter(Boolean).length} / 2</p>
                <ul>{m.names.map((name,index)=><li key={name}>{name}: {pair[index]?(isSessionObservation(pair[index]!.id)?'임시 기록':'기록 있음'):'아직 기록 없음'}</li>)}</ul>
                <button type="button" data-testid={'landing-comparison-open-'+m.key} onClick={()=>setSelected(m)}>{completed?'결론 다시 보기':pair.every(Boolean)?'기록 견주기':'필요한 기록 보기'}</button>
              </section>;
            })}
          </>}
        </>}
    </div>
  </Sheet>;
}
function ComparisonWork({mission,records,previous,onSaved,onBack}:{mission:Comparison;records:Observation[];previous?:MissionConclusion;onSaved:(conclusion:MissionConclusion)=>void;onBack:()=>void}) {
  const candidates=probeLandingCandidates(mission.id,records);
  const priorValid=previousProbeLandingConclusion(mission.id,records,previous);
  const suggested=probeLandingPair(mission.id,records);
  const initial=mission.bodies.map((body,index)=>priorValid?candidates.find(r=>r.bodyId===body&&previous!.recordIds.includes(r.id))?.id??'':suggested[index]?.id??'');
  const [picked,setPicked]=useState(initial);
  const [answer,setAnswer]=useState<number|null>(priorValid?previous!.answer:null);
  const [explanation,setExplanation]=useState(priorValid?previous!.explanation:'');
  const [saving,setSaving]=useState(false);
  const [feedback,setFeedback]=useState('');
  const [complete,setComplete]=useState(priorValid);
  const [temporary,setTemporary]=useState(priorValid&&isSessionConclusion(mission.id));
  const h=useRef<HTMLHeadingElement>(null), mounted=useRef(true);
  const running=useRef(false);
  useEffect(()=>{mounted.current=true;h.current?.focus();return ()=>{mounted.current=false;};},[]);
  const pair=picked.map(key=>candidates.find(r=>key===r.id));
  const ready=pair.every((record):record is Observation=>Boolean(record));
  function changed() {setFeedback('');setComplete(false);setTemporary(false);}
  async function submit(row?:MissionConclusion) {
    if(running.current||(!row&&(!ready||answer===null||!explanation.trim())))return;
    running.current=true;setSaving(true);
    try{
      const evidence=row?row.recordIds.map(key=>candidates.find(r=>r.id===key)).filter((r):r is Observation=>!!r):pair as Observation[];
      const verdict=validateMission(mission.id,evidence,row?.answer??answer!);
      if(!verdict.ok){if(mounted.current)setFeedback(verdict.reason);return;}
      const conclusion=row??{id:mission.id,recordIds:verdict.recordIds,answer:answer!,explanation:explanation.trim(),completed:true,updatedAt:new Date().toISOString()};
      // Temporary observations are eligible, but first attempt to persist them;
      // saveConclusion will retain a clearly labelled temporary conclusion if unavailable.
      for(const key of conclusion.recordIds)if(isSessionObservation(key))await retryObservation(key);
      const status=await saveConclusion(conclusion);
      onSaved(conclusion);
      if(mounted.current){setComplete(true);setTemporary(!status.persistent);setFeedback(status.persistent?verdict.reason:'이번 접속에서만 결론을 보관해요. '+mission.explanation);}
    }catch{if(mounted.current)setFeedback('결론을 저장하지 못했어요. 다시 시도해 주세요.');}
    finally{running.current=false;if(mounted.current)setSaving(false);}
  }
  return <div className="sl-compare-work">
    <button type="button" data-testid="landing-comparison-back" onClick={onBack} disabled={saving}>‹ 네 미션으로</button>
    <h3 ref={h} tabIndex={-1}>{mission.title}</h3><p>{mission.prompt}</p>
    <div className="sl-compare-pair">
      {mission.bodies.map((body,index)=>{
        const current=pair[index],available=candidates.filter(r=>r.bodyId===body);
        return <section className="sl-compare-evidence" key={body} data-testid={'landing-comparison-evidence-'+body} data-present={!!current}>
          <h4>{mission.names[index]}</h4>
          {current?<><label>착륙 기록
            <select disabled={saving} aria-label={mission.names[index]+' 착륙 기록'} value={picked[index]} onChange={e=>{setPicked(old=>old.map((value,i)=>i===index?e.target.value:value));changed();}}>
              {available.map(row=><option key={row.id} value={row.id}>{stamp(row)} · {row.measurement.probeLanding!.site}</option>)}
            </select>
          </label>
          {isSessionObservation(current.id)&&<small>이번 접속에서 보관한 기록</small>}
          <small>{current.measurement.probeLanding!.tools.map(tool=>TOOL_TEXT[tool].name).join(' → ')}</small>
          <dl>{probeLandingMetrics(mission.id,current).map(m=><div key={m.label}><dt>{m.label}</dt><dd>{m.value}</dd></div>)}</dl>
          </>:<p role="status">필요한 기록이 아직 없어요. 천체를 방문해 추천 순서로 내려보내세요.</p>}
        </section>;
      })}
    </div>
    <small>물리식 계산 · 교육용 모형의 기록이에요. 실제 착륙 관측값과는 다를 수 있어요.</small>
    <fieldset disabled={!ready||saving}>
      <legend>두 근거에 알맞은 해석</legend>
      {mission.options.map((option,i)=><label className="sl-compare-option" key={option}>
        <input data-testid={'landing-comparison-answer-'+i} type="radio" name={'landing-comparison-'+mission.key} checked={answer===i} onChange={()=>{setAnswer(i);changed();}}/>
        <span>{option}</span>
      </label>)}
      <label>내가 관측한 근거로 설명하기<textarea data-testid="landing-comparison-explanation" value={explanation} maxLength={4000}
        placeholder="두 기록의 숫자나 차이를 써 보세요." onChange={e=>{setExplanation(e.target.value);changed();}}/></label>
    </fieldset>
    {!ready&&<p role="status">두 천체의 착륙 기록이 있어야 결론을 쓸 수 있어요.</p>}
    <button className="sx-main" type="button" data-testid="landing-comparison-submit" disabled={!ready||saving||answer===null||!explanation.trim()} onClick={()=>void submit()}>
      {saving?'결론을 저장하는 중':'결론 저장'}
    </button>
    <p role="status" className="sl-compare-feedback" data-testid="landing-comparison-feedback" data-completed={complete}>{feedback|| (complete?(temporary?'이번 접속에서만 결론을 보관해요.':'저장한 결론이에요.'):'')}</p>
    {complete&&temporary&&previous&&<button type="button" disabled={saving} onClick={()=>void submit(previous)}>저장 다시 시도</button>}
  </div>;
}
