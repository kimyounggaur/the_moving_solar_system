import { useEffect, useRef, useState } from 'react';
import {
  isSessionConclusion, isSessionObservation, journalReadUnavailable,
  listConclusions, listObservations, saveConclusion, transact, type MissionConclusion,
} from '../../exploration/journal';
import { missionEvidence, validateMission } from '../../exploration/missions';
import type { Observation } from '../../exploration/types';
import { surfaceCandidate, SURFACE_MISSIONS, type SurfaceMissionId } from '../core/records';
import './comparison.css';

type Draft = {
  id: string; bodyId: string; revision: number; observed: string; interpretation: string; question: string;
  picked: string[]; answer: number | null;
};
const emptyDraft = (id:SurfaceMissionId,bodyId:string):Draft => ({
  id:'comparison/'+bodyId+'/'+id, bodyId, revision:0, observed:'', interpretation:'', question:'', picked:[], answer:null,
});

function Photo({blob}:{blob:Blob}) {
  const [url,setUrl]=useState('');
  useEffect(()=>{
    const src=URL.createObjectURL(blob);
    setUrl(src);
    return ()=>URL.revokeObjectURL(src);
  },[blob]);
  return url ? <img src={url} alt="기록한 교육용 탐사 장면"/> : null;
}

function Reading({record}:{record:Observation}) {
  const data=record.measurement.surface;
  if (!data || data.format!=='experiment') return null;
  return <span className="sx-reading">
    <strong>{record.measurement.title}</strong>
    <span>{record.measurement.summary}</span>
    {data.result.terrain&&<small>{data.result.terrain.label}</small>}
    <small>{record.measurement.details[0]?.value} · {data.elapsed.toFixed(1)}초 경과 · {new Date(record.createdAt).toLocaleString('ko-KR')}</small>
  </span>;
}

function Worksheet({id,bodyId,records,previous,onStored}:{
  id:SurfaceMissionId; bodyId:string; records:Observation[]; previous?:MissionConclusion;
  onStored:(row:MissionConclusion)=>void;
}) {
  const mission=SURFACE_MISSIONS.find(m=>m.id===id)!;
  const [draft,setDraft]=useState(()=>emptyDraft(id,bodyId));
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const candidates=records.filter(row=>surfaceCandidate(row,mission.kind));
  const selected=candidates.filter(row=>draft.picked.includes(row.id));
  const evidence=missionEvidence(id,selected);

  useEffect(()=>{
    let active=true;
    const key=emptyDraft(id,bodyId).id;
    void transact<Draft|undefined>(['surfaceDrafts'],'readonly',(tx,receive)=>{
      const req=tx.objectStore('surfaceDrafts').get(key);
      req.onsuccess=()=>receive(req.result);
    }).then(row=>{
      if (!active || !row || row.bodyId!==bodyId || !Array.isArray(row.picked) || typeof row.observed!=='string' ||
        typeof row.interpretation!=='string' || typeof row.question!=='string' || !Number.isInteger(row.revision)) return;
      setDraft(row);
      setMessage('저장한 초안을 불러왔어요.');
    }).catch(()=>{if(active)setMessage('기기의 초안을 읽지 못했어요.');})
      .finally(()=>{if(active)setReady(true);});
    return ()=>{active=false;};
  },[id,bodyId]);

  function edit(changes:Partial<Draft>) {
    setDraft(row=>({...row,...changes}));
    setMessage('');
  }
  async function updateDraft(remove=false) {
    const updated=await transact<boolean>(['surfaceDrafts'],'readwrite',(tx,receive)=>{
      const store=tx.objectStore('surfaceDrafts');
      const req=store.get(draft.id);
      req.onsuccess=()=>{
        if ((req.result?.revision??0)!==draft.revision) {receive(false);return;}
        if (remove) store.delete(draft.id);
        else store.put({...draft,revision:draft.revision+1,updatedAt:new Date().toISOString()});
        receive(true);
      };
    });
    if (updated) setDraft(row=>({...row,revision:remove?0:row.revision+1}));
    return updated;
  }
  async function saveDraft() {
    setBusy(true);
    try {
      setMessage(await updateDraft() ? '이 기기에 초안을 보관했어요.' : '다른 탭에서 초안을 변경했어요. 다시 열어 확인하세요.');
    } catch {setMessage('초안을 저장하지 못했어요. 화면을 닫기 전에 다시 시도하세요.');}
    finally {setBusy(false);}
  }
  async function submit() {
    if (draft.answer===null || !evidence.ok) return;
    const verdict=validateMission(id,selected,draft.answer);
    if (!verdict.ok) {setMessage(verdict.reason);return;}
    if (selected.some(row=>isSessionObservation(row.id))) {setMessage('두 관측을 기기에 저장한 뒤 다시 시도하세요.');return;}
    const explanation=['내가 본 것 · '+draft.observed.trim(),'내 해석 · '+draft.interpretation.trim(),
      ...(draft.question.trim()?['더 확인할 것 · '+draft.question.trim()]:[])].join('\n');
    const row:MissionConclusion={id,recordIds:verdict.recordIds,answer:draft.answer,explanation,completed:true,updatedAt:new Date().toISOString()};
    setBusy(true);
    try {
      const status=await saveConclusion(row);
      onStored(row);
      if (!status.persistent) {setMessage('이 탭에만 남아 있어요. 다시 저장해 주세요.');return;}
      const removed=await updateDraft(true).catch(()=>false);
      setMessage('두 기록과 결론을 저장했어요.'+(removed?'':' 다른 탭의 초안을 유지했어요.'));
    } catch {setMessage('결론을 저장하지 못했어요. 다시 시도하세요.');}
    finally {setBusy(false);}
  }

  return <section aria-busy={!ready || busy}>
    <p>{mission.prompt}</p>
    {previous && <details><summary>이전 결론 · {isSessionConclusion(id)?'이 탭에서만 보관':'저장됨'}</summary>
      <p>{mission.options[previous.answer]}</p><p className="sx-lines">{previous.explanation}</p>
      {previous.recordIds.map(key=>{const record=records.find(r=>r.id===key);return record?<Reading key={key} record={record}/>:null;})}
    </details>}
    <fieldset disabled={!ready || busy}>
      <legend>서로 다른 천체의 기록 두 개</legend>
      {!candidates.length && <p>이 실험을 한 뒤 돌아오면 기록을 선택할 수 있어요.</p>}
      {candidates.map(row=><label key={row.id}>
        <input type="checkbox" checked={draft.picked.includes(row.id)} onChange={({target})=>edit({
          picked:target.checked?[...draft.picked.slice(-1),row.id]:draft.picked.filter(key=>key!==row.id),
        })}/>
        <Reading record={row}/>
      </label>)}
      <p>{evidence.reason}</p>
    </fieldset>
    <fieldset disabled={!ready || busy || !evidence.ok}>
      <legend>두 기록에서 알 수 있는 것</legend>
      {mission.options.map((text,i)=><label key={i}><input type="radio" name={id} checked={draft.answer===i} onChange={()=>edit({answer:i})}/>{text}</label>)}
    </fieldset>
    <fieldset disabled={!ready || busy}>
      <legend>탐구 노트</legend>
      <label className="sx-field">내가 본 것<textarea maxLength={1000} value={draft.observed} onChange={e=>edit({observed:e.target.value})}/></label>
      <label className="sx-field">내 해석<textarea maxLength={1000} value={draft.interpretation} onChange={e=>edit({interpretation:e.target.value})}/></label>
      <label className="sx-field">더 확인할 것 (선택)<textarea maxLength={1000} value={draft.question} onChange={e=>edit({question:e.target.value})}/></label>
    </fieldset>
    <div className="sx-actions">
      <button type="button" disabled={!ready||busy} onClick={()=>void saveDraft()}>초안 저장</button>
      <button type="button" disabled={!ready||busy||!evidence.ok||draft.answer===null||!draft.observed.trim()||!draft.interpretation.trim()}
        onClick={()=>void submit()}>결론 저장</button>
    </div>
    <p role="status">{message}</p>
  </section>;
}

export default function Comparison({onClose,bodyId='all'}:{onClose:()=>void;bodyId?:string}) {
  const ref=useRef<HTMLDialogElement>(null);
  const [records,setRecords]=useState<Observation[]>([]);
  const [conclusions,setConclusions]=useState<MissionConclusion[]>([]);
  const [mission,setMission]=useState<SurfaceMissionId|null>(null);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    const dialog=ref.current!;
    const previous=document.activeElement;
    dialog.showModal();
    let active=true;
    void Promise.all([listObservations(),listConclusions()]).then(([rows,notes])=>{
      if (!active) return;
      setRecords(rows.filter(row=>row.measurement?.surface?.format==='experiment'));
      setConclusions(notes);
      setReady(true);
    });
    return ()=>{
      active=false;
      dialog.close();
      if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});
    };
  },[]);
  return <dialog ref={ref} aria-label="표면 탐사 기록과 비교" data-testid="surface-comparison" className="sx-comparison"
    onKeyDown={event=>event.stopPropagation()} onKeyUp={event=>event.stopPropagation()} onCancel={event=>{event.preventDefault();onClose();}}>
    <header><h2>탐사 기록표</h2><button type="button" onClick={onClose}>닫기</button></header>
    <main>
      <label className="sx-field">살펴볼 기록
        <select value={mission??''} onChange={e=>setMission((e.target.value || null) as SurfaceMissionId|null)}>
          <option value="">모든 탐사 기록 ({records.length})</option>
          {SURFACE_MISSIONS.map(m=><option key={m.id} value={m.id}>{conclusions.some(row=>row.id===m.id&&row.completed)?'완료 · ':''}{m.title}</option>)}
        </select>
      </label>
      {journalReadUnavailable()&&<p role="status">기기의 전체 기록을 읽지 못했어요. 지금 열 수 있는 기록만 보여 줘요.</p>}
      {!ready?<p>기록을 읽고 있어요.</p>:mission?<Worksheet key={mission} id={mission} bodyId={bodyId} records={records}
        previous={conclusions.find(row=>row.id===mission)} onStored={row=>setConclusions(rows=>[row,...rows.filter(r=>r.id!==row.id)])}/>:
        <>
          <p>두 곳에서 같은 실험을 한 뒤 위 목록에서 비교할 주제를 고르세요.</p>
          {!records.length&&<p>아직 기록이 없어요. 탐사 장비로 첫 관측을 남겨 보세요.</p>}
          {records.map(record=><article key={record.id}><Reading record={record}/>{record.photo&&<Photo blob={record.photo}/>}
            {record.note&&<p className="sx-lines">{record.note}</p>}
            <details><summary>측정 정보와 출처</summary>
              <p>{record.measurement.kind==='education_model'?'교육용 모형':'물리식 계산'}</p>
              {record.sourcesAtCapture?.map(source=><a key={source.id} href={source.url} target="_blank" rel="noreferrer">{source.title} ↗</a>)}
            </details>
          </article>)}
        </>}
    </main>
  </dialog>;
}
