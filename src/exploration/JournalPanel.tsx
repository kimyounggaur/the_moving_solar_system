import React from 'react';
import { useEffect, useRef, useState } from 'react';
import { BODY_BY_ID, getFeature, SOURCES } from './catalog';
import { JOURNAL_LABELS as T } from './journal-texts';
import { isSessionObservation, linkObservationSource, listConclusions, retryObservation, saveConclusion, updateObservationNote } from './journal';
import type { MissionConclusion } from './journal';
import { MISSIONS, missionEvidence, validateMission } from './missions';
import type { MissionId, Observation } from './types';
import './journal.css';

type Props = { records: Observation[]; onClose: () => void; onSaveNote?: (id: string, note: string) => void | Promise<void>; onReload: () => void | Promise<void> };

function featureName(record: Observation) {
  return getFeature(record.bodyId, record.featureId)?.name ?? record.featureId ?? T.dataUnknown;
}
function place(record: Observation) {
  return [BODY_BY_ID[record.bodyId]?.name ?? record.bodyId, featureName(record)].join(' · ');
}
function date(value: string | undefined) {
  if (!value) return T.dataUnknown;
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? d.toLocaleString('ko-KR') : T.dataUnknown;
}

function Photo({ record }: { record: Observation }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!record.photo?.size || !ref.current) return;
    const url = URL.createObjectURL(record.photo);
    ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [record.photo]);
  return record.photo?.size
    // Blob photographs are local, keep their object URL alive only while displayed.
    ? <img ref={ref} className="journal-photo" alt={place(record)} />
    : <span className="journal-missing">{T.noPhoto}</span>;
}

function RecordDetail({ record, onReload, onSaveNote }: Pick<Props,'onReload'|'onSaveNote'> & {record: Observation}) {
  const [note, setNote] = useState(record.note ?? '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const m = record.measurement;
  const sourceIds = [...new Set([...(m?.sourceIds ?? []), ...(record.evidenceIds ?? [])])];
  async function save(change: () => Promise<{persistent:boolean} | void>) {
    setBusy(true);
    try {
      const status = await change();
      await onReload();
      setMessage((status && !status.persistent) || isSessionObservation(record.id) ? T.memory : T.saved);
    } catch { setMessage(T.saveError); }
    finally { setBusy(false); }
  }
  return <article className="journal-detail">
    <h3>{place(record)}</h3>
    <p className="journal-meta">{T.instrumentNames[record.instrument]} · {T.kinds[m?.kind] ?? T.dataUnknown}</p>
    {(record.photo || record.instrument === 'optical') && <Photo record={record}/>}
    <dl className="journal-values">
      <dt>{T.viewKind}</dt><dd>{record.world?.viewKind === 'fixed' ? T.fixedView : record.world?.viewKind === 'flight' ? T.flightView : T.dataUnknown}</dd>
      <dt>{T.recorded}</dt><dd>{date(record.createdAt)}</dd>
      <dt>{T.distance}</dt><dd>{Number.isFinite(record.world?.surfaceDistance) ? record.world.surfaceDistance.toFixed(3)+' U' : T.dataUnknown}</dd>
      <dt>{T.zoom}</dt><dd>{record.settings?.zoom ? record.settings.zoom+'×' : T.dataUnknown}</dd>
      <dt>{T.time}</dt><dd>{Number.isFinite(record.world?.time) ? record.world.time.toFixed(1)+' s' : T.dataUnknown}</dd>
      {m?.details?.map((d,i) => <div className="journal-kv" key={i}><dt>{d.label}</dt><dd>{d.value}</dd></div>)}
    </dl>
    {m?.summary && <p>{m.summary}</p>}
    {Boolean(m?.values?.length) && <details><summary>{T.result}</summary>
      <dl className="journal-values">{m.values.map((v,i) => <div className="journal-kv" key={i}><dt>{m.labels?.[i] ?? i+1}</dt><dd>{v ?? T.dataUnknown} {m.unit}</dd></div>)}</dl>
    </details>}
    <h4>{T.source}</h4>
    {sourceIds.length ? sourceIds.map(id => {
      const source = record.sourcesAtCapture?.find(card => card.id === id) ?? SOURCES[id];
      const linked = record.evidenceIds?.includes(id);
      return <div className="journal-source" key={id}>
        <strong>{source?.title ?? id}</strong>
        <small>{[source?.provider,source?.observedAt,source && T.kinds[source.kind]].filter(Boolean).join(' · ')}</small>
        <p>{source?.description ?? T.sourceUnavailable}</p>
        {source && <a href={source.url} target="_blank" rel="noreferrer">{T.sourcePage}</a>}
        {linked ? <span className="journal-tag">{T.linked}</span>
          : <button type="button" disabled={busy || !source} onClick={() => void save(() => linkObservationSource(record.id,id))}>{T.link}</button>}
      </div>;
    }) : <p>{T.noSources}</p>}
    <label>{T.note}<textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={4000} placeholder={T.noteHint}/></label>
    <button type="button" disabled={busy} onClick={() => void save(async () => onSaveNote ? onSaveNote(record.id,note) : updateObservationNote(record.id,note))}>{T.saveNote}</button>
    {isSessionObservation(record.id) && <div className="journal-storage"><strong>{T.memory}</strong>
      <button type="button" disabled={busy} onClick={() => void save(() => retryObservation(record.id))}>{T.retry}</button>
      {record.photo && <button type="button" disabled={busy} onClick={() => void save(() => retryObservation(record.id,true))}>{T.metadataOnly}</button>}
    </div>}
    <p role="status">{message}</p>
  </article>;
}

function MissionWork({ records, id, previous, onSubmitted, onDetail }: {
  records: Observation[]; id: MissionId; previous?: MissionConclusion;
  onSubmitted: (result: MissionConclusion) => void; onDetail: (id:string) => void;
}) {
  const mission = MISSIONS.find(m=>m.id===id)!;
  const [picked, setPicked] = useState<string[]>(previous?.recordIds ?? []);
  const [answer, setAnswer] = useState<number|null>(previous?.answer ?? null);
  const [explanation, setExplanation] = useState(previous?.explanation ?? '');
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const selected = picked.map(key => records.find(r => r.id===key)).filter((r):r is Observation => Boolean(r));
  const evidence = missionEvidence(id,selected);
  function select(recordId: string) {
    setStatus('');
    setPicked(list => list.includes(recordId) ? list.filter(k=>k!==recordId) : [...list,recordId]);
  }
  async function submit() {
    if (!evidence.ok || answer === null || !explanation.trim() || saving) return;
    setSaving(true);
    try {
      const result = validateMission(id,selected,answer);
      const row: MissionConclusion = {id,recordIds:evidence.recordIds,answer,explanation:explanation.trim(),completed:result.ok,updatedAt:new Date().toISOString()};
      const saved = await saveConclusion(row);
      onSubmitted(row);
      setStatus([result.reason, !saved.persistent ? T.volatileConclusion : ''].filter(Boolean).join(' '));
    } finally { setSaving(false); }
  }
  return <section className="journal-mission">
    <h3>{mission.title}</h3><p>{mission.prompt}</p>
    {previous && <details className="journal-prior"><summary>{T.prior} · {previous.completed ? T.completed : T.revisit}</summary>
      <p>{mission.options[previous.answer]}</p><p className="journal-free-text">{previous.explanation}</p>
      <ul>{previous.recordIds.map(recordId => { const r=records.find(item=>item.id===recordId); return <li key={recordId}>{r ? <button type="button" onClick={()=>onDetail(recordId)}>{place(r)}</button> : T.dataUnknown}</li>; })}</ul>
    </details>}
    <fieldset><legend>{T.choose}</legend>
      {records.length===0 && <p>{T.noRecords}</p>}
      <div className="journal-picks">{records.map(r=><label key={r.id}>
        <input data-testid={'mission-pick-'+r.id} type="checkbox" checked={picked.includes(r.id)} disabled={saving || (!picked.includes(r.id) && selected.length>=2)} onChange={()=>select(r.id)}/>
        <span>{place(r)}<small>{T.instrumentNames[r.instrument]} · {date(r.createdAt)}</small></span>
      </label>)}</div>
    </fieldset>
    {selected.length>0 && <div className="journal-comparison" aria-label={T.observationPair}>{selected.map(r=><div key={r.id}>
      <strong>{place(r)}</strong>
      {r.photo?.size ? <Photo record={r}/> : null}
      <p>{r.measurement?.summary ?? T.dataUnknown}</p>
      {r.measurement?.details?.map((part,i)=><small key={i}>{part.label} · {part.value}</small>)}
      <button type="button" onClick={()=>onDetail(r.id)}>{T.view}</button>
    </div>)}</div>}
    <p className="journal-verdict" aria-live="polite">{evidence.reason}</p>
    <fieldset disabled={!evidence.ok || saving}><legend>{T.chooseAnswer}</legend>
      {mission.options.map((option,i)=><label className="journal-option" key={option}>
        <input data-testid={'mission-answer-'+i} type="radio" name={'exploration-answer-'+id} checked={answer===i} onChange={()=>{setAnswer(i);setStatus('');}}/>{option}
      </label>)}
      <label>{T.explanation}<textarea value={explanation} maxLength={4000} onChange={e=>setExplanation(e.target.value)} placeholder={T.noteHint}/></label>
      <small>{T.teacherPrompts}</small>
    </fieldset>
    <button data-testid="mission-submit" type="button" disabled={!evidence.ok || answer===null || !explanation.trim() || saving} onClick={()=>void submit()}>{T.submit}</button>
    <p role="status">{status}</p>
  </section>;
}

export function JournalPanel({ records, onClose, onSaveNote, onReload }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [detailId,setDetailId] = useState<string|null>(null);
  const [missionId,setMissionId] = useState<MissionId|null>(null);
  const [missionView,setMissionView] = useState(false);
  const [conclusions,setConclusions] = useState<MissionConclusion[]>([]);
  const [ready,setReady] = useState(false);
  const detail = records.find(r=>r.id===detailId);
  useEffect(() => {
    const el = dialog.current;
    const launcher = document.activeElement;
    if (el && !el.open) el.showModal();
    let alive = true;
    void listConclusions().then(items=>{if(alive){setConclusions(items);setReady(true);}});
    return () => { alive=false; el?.close(); if(launcher instanceof HTMLElement && launcher.isConnected) launcher.focus(); };
  }, []);
  function showDetail(id:string) {
    opener.current=document.activeElement as HTMLElement;
    setDetailId(id);
    requestAnimationFrame(()=>back.current?.focus());
  }
  function closeDetail() {
    setDetailId(null);
    requestAnimationFrame(()=>{if(opener.current?.isConnected)opener.current.focus();else back.current?.focus();});
  }
  function goBack() {
    if(detailId) closeDetail();
    else if(missionId) setMissionId(null);
    else onClose();
  }
  return <dialog ref={dialog} className="discovery-journal" data-testid="journal-dialog" aria-labelledby="journal-heading"
    onCancel={e=>{e.preventDefault();goBack();}} onKeyDown={e=>e.stopPropagation()}>
    <header><h2 id="journal-heading">{T.title}</h2><button type="button" ref={back} onClick={goBack}>{detailId || missionId ? T.back : T.dismiss}</button></header>
    {!detailId && <nav aria-label={T.title}>
      <button type="button" aria-pressed={!missionView} onClick={()=>{setMissionView(false);setMissionId(null);}}>{T.observations} ({records.length})</button>
      <button type="button" aria-pressed={missionView} onClick={()=>{setMissionView(true);setMissionId(null);}}>{T.missions}</button>
    </nav>}
    {detail && <RecordDetail key={detail.id} record={detail} onSaveNote={onSaveNote} onReload={onReload}/>}
    <div hidden={Boolean(detail)}>
      {!missionView ? <div className="journal-records">
        {!records.length && <p>{T.noRecords}</p>}
        {records.map(r=><button data-testid={'journal-record-'+r.id} key={r.id} type="button" onClick={()=>showDetail(r.id)}>
          <strong>{place(r)}</strong><small>{T.instrumentNames[r.instrument]} · {date(r.createdAt)}</small>
          <span className="journal-tag">{T.kinds[r.measurement?.kind] ?? T.dataUnknown}</span>
          {isSessionObservation(r.id) && <small>{T.memory}</small>}
        </button>)}
      </div> : missionId && ready ? <MissionWork key={missionId} id={missionId} records={records} previous={conclusions.find(c=>c.id===missionId)}
        onDetail={showDetail} onSubmitted={c=>setConclusions(items=>[...items.filter(item=>item.id!==c.id),c])}/>
        : <div className="journal-records">{MISSIONS.map(m=><button key={m.id} type="button" data-testid={'mission-'+m.id} onClick={()=>setMissionId(m.id)}>
          <strong>{m.title}</strong>{conclusions.some(c=>c.id===m.id&&c.completed) && <span className="journal-tag">{T.completed}</span>}
        </button>)}</div>}
    </div>
  </dialog>;
}

export default JournalPanel;
