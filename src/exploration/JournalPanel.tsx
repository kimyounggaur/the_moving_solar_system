import React from 'react';
import { useEffect, useRef, useState } from 'react';
import { BODY_BY_ID, getFeature, SOURCES } from './catalog';
import { JOURNAL_LABELS as T } from './journal-texts';
import { isSessionObservation, linkObservationSource, listConclusions, retryObservation, saveConclusion, updateObservationNote } from './journal';
import type { MissionConclusion } from './journal';
import { MISSIONS, missionEvidence, validateMission } from './missions';
import { isMagneticMission, magneticObservationAction, orderedMagneticRecords, suggestedMagneticRecords } from './earthMagneticComparison';
import type { BoundaryRegion, MissionId, Observation, PressureLevel, SourceCard } from './types';
import { isMarsSunsetMeasurement } from './marsSunset';
import { isIoVolcanoMeasurement } from './ioVolcano';
import { TITAN_POINTS } from './titanRain';
import { orderedTitanRecords, suggestedTitanRecords, titanRainOf, titanHasCompositionSource, validTitanRecord } from './titanRainComparison';
import './journal.css';

type Observe = (mission: MissionId, siteId: string, pressure?: PressureLevel) => void;
type Props = { records: Observation[]; onClose: () => void; onSaveNote?: (id: string, note: string) => void | Promise<void>; onReload: () => void | Promise<void>;
  initialMission?: MissionId | null; comparisonId?:string; onObserve?: Observe };

function ioVolcanoOf(record:Observation) {
  const data=record.measurement?.ioVolcano;
  return record.bodyId==='io'&&record.instrument==='thermal'&&isIoVolcanoMeasurement(data)&&data.featureId===record.featureId?data:null;
}
function featureName(record: Observation) {
  const titan=titanRainOf(record);
  if(titan)return titan.channel==='optical'?'유역 비교 · 광학 경로':'유역 비교 · 레이더';
  if(isMarsSunsetMeasurement(record.measurement?.marsSunset))return "푸른 노을 · 지구 비교";
  if (record.measurement?.earthMagnetic && record.measurement.earthMagnetic.siteId===null) return '자유 관측';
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

const regionNames: Record<BoundaryRegion,string> = {inside:'경계 안쪽',edge:'경계 부근',outside:'경계 바깥쪽'};
function fixed(value: number, places:number) {
  return Number.isFinite(value) ? (Math.abs(value)<.5*10**(-places)?0:value).toFixed(places) : T.dataUnknown;
}

function MagneticCard({record}:{record:Observation}) {
  const m=record.measurement?.earthMagnetic;
  if (!m || !Number.isFinite(m.radiusRE)) return null;
  if (m.experiment==='inclination') {
    const theta=m.inclinationDeg*Math.PI/180;
    if (!Number.isFinite(theta)) return null;
    const dx=46*Math.cos(theta), dy=46*Math.sin(theta);
    const endX=80+dx,endY=68+dy;
    const backX=endX-8*Math.cos(theta),backY=endY-8*Math.sin(theta);
    const title=m.siteId==='mag_north'?'북반구 고위도':m.siteId==='mag_equator'?'자기 적도':'자유 관측';
    return <div className="magnetic-card-data" data-testid={'magnetic-card-'+(m.siteId??'free')}>
      <svg viewBox="0 0 160 126" aria-label={title+'의 현지 수평과 바늘'}>
        <line x1="18" x2="142" y1="68" y2="68" stroke="#d3dce4" strokeWidth="1.5"/>
        <text x="18" y="57" fill="#d3dce4">이 지점의 수평</text>
        <line x1="80" x2={endX} y1="68" y2={endY} stroke="#9ce7ff" strokeWidth="2.5" strokeLinecap="round"/>
        <polygon points={`${endX},${endY} ${backX-4*Math.sin(theta)},${backY+4*Math.cos(theta)} ${backX+4*Math.sin(theta)},${backY-4*Math.cos(theta)}`} fill="#9ce7ff"/>
        <circle cx="80" cy="68" r="3" fill="#eff6fb"/>
        <text x="18" y="113" fill="#b8c6d4">↓ 지구 중심</text>
      </svg>
      <dl className="journal-values">
        <dt>자기위도</dt><dd>{fixed(m.magLatitudeDeg,1)}°</dd>
        <dt>중심 거리</dt><dd>{fixed(m.radiusRE,2)} R_E</dd>
        <dt>복각</dt><dd>{m.inclinationDeg>0.05?'아래 ':m.inclinationDeg<-.05?'위 ':''}{fixed(Math.abs(m.inclinationDeg),1)}°</dd>
      </dl>
      <small>교육용 자기장 모형 · {record.world.viewKind==='fixed'?T.fixedView:T.flightView}</small>
    </div>;
  }
  if (!Number.isFinite(m.boundaryRE)) return null;
  const unit=14, earthX=142, markerX=earthX-m.radiusRE*unit, edgeX=earthX-m.boundaryRE*unit;
  return <div className="magnetic-card-data" data-testid={'magnetic-card-'+m.pressureLevel}>
    <svg viewBox="0 0 160 126" aria-label={(m.pressureLevel==='normal'?'보통':'높은')+' 압력의 경계와 우주선 위치'}>
      <text x="8" y="18" fill="#f1cc83">태양 쪽 →</text>
      <path d={`M ${edgeX+14} 24 Q ${edgeX} 40 ${edgeX} 64 Q ${edgeX} 88 ${edgeX+14} 104`} fill="none" stroke="#9ce7ff" strokeWidth="2"/>
      <path d="M 10 44 h 10 m -4 -3 l 4 3 -4 3 M 10 84 h 10 m -4 -3 l 4 3 -4 3" fill="none" stroke="#f1cc83" strokeWidth="1.5"/>
      <circle cx={earthX} cy="64" r={unit*.9} fill="#467da7"/>
      <text x={earthX} y="92" textAnchor="middle" fill="#d3dce4">지구</text>
      <path d={`M ${markerX} 59 l 5 5 -5 5 -5 -5 z`} fill="#fff" stroke="#172b38" strokeWidth=".8"/>
      <text x="78" y="119" textAnchor="middle" fill="#d3dce4">{regionNames[m.boundaryRegion]}</text>
    </svg>
    <dl className="journal-values">
      <dt>압력</dt><dd>{m.pressureLevel==='normal'?'보통':'높음'}</dd>
      <dt>우주선 중심 거리</dt><dd>{fixed(m.radiusRE,2)} R_E</dd>
      <dt>경계 중심 거리</dt><dd>{fixed(m.boundaryRE,2)} R_E</dd>
      <dt>상태</dt><dd>{regionNames[m.boundaryRegion]}</dd>
    </dl>
    <small>교육용 경계 모형 · {record.world.viewKind==='fixed'?T.fixedView:T.flightView}</small>
  </div>;
}

function TitanCard({record,detail=false}:{record:Observation;detail?:boolean}) {
  const data=titanRainOf(record);
  if(!data)return null;
  return <section className="magnetic-card-data" aria-label="타이탄 유역 비교" data-testid={detail?'journal-titan-'+data.channel:undefined}>
    <strong>{data.channel==='optical'?'광학에서 추적한 경로':'교육용 합성 레이더 · 상대 반사 신호'}</strong>
    {data.channel==='optical' ? <p>{data.tracedPath.map(id=>TITAN_POINTS[id].name).join(' → ')}</p> : <>
      <dl className="journal-values">
        <dt>호수 안쪽</dt><dd>{fixed(data.samples.lake,2)}</dd>
        <dt>거친 고지</dt><dd>{fixed(data.samples.upland,2)}</dd>
      </dl>
      <small>0 (약함) ~ 1 (강함) · 표면의 상대 반사값</small>
    </>}
    <small>여러 지역의 관측을 한 경로로 구성한 교육용 장면입니다.</small>
    <small>대표 장면 · {data.eventTimeSec}초 · 비교 묶음 {data.comparisonId}</small>
    {data.channel==='radar' && <small>{titanHasCompositionSource(record)?'성분 근거 · 온타리오 호수의 분광 자료 연결됨':'성분 근거 · 온타리오 호수의 분광 자료 연결 필요'}</small>}
    {!validTitanRecord(record)&&<p>{T.titanConditions}</p>}
  </section>;
}

function RecordDetail({ record, onReload, onSaveNote }: Pick<Props,'onReload'|'onSaveNote'> & {record: Observation}) {
  const [note, setNote] = useState(record.note ?? '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const m = record.measurement;
  const sunset=isMarsSunsetMeasurement(m?.marsSunset)?m.marsSunset:null;
  const ioVolcano=ioVolcanoOf(record);
  const titan=titanRainOf(record);
  const titanClassroomRecord=record.bodyId==='titan'&&m?.titanRain!==undefined;
  const ioClassroomRecord=record.bodyId==='io'&&record.instrument==='thermal'&&m?.ioVolcano!==undefined;
  let viewLabel=record.world?.viewKind==='fixed'?T.fixedView:record.world?.viewKind==='flight'?T.flightView:T.dataUnknown;
  if(sunset)viewLabel=record.world?.viewKind==='fixed'?'착륙지 비교 · 간소화 보기':'착륙지 3D 비교 관측';
  if(ioClassroomRecord)viewLabel=ioVolcano?(ioVolcano.renderMode==='2d'?'화산 재현 · 간소화 보기':'화산 재현 · 3D 관측'):T.dataUnknown;
  if(titanClassroomRecord)viewLabel=titan?(titan.renderMode==='webgl'?'타이탄 유역 · 3D 관측':titan.renderMode==='2d'?'타이탄 유역 · 간소화 보기':'타이탄 유역 · 텍스트 관측'):T.dataUnknown;
  const providedSources=Array.isArray(m?.sourceIds)?m.sourceIds:[];
  const evidenceIds=Array.isArray(record.evidenceIds)?record.evidenceIds:[];
  const sourceIds=[...new Set([...providedSources,...evidenceIds])].filter(id=>typeof id==='string');
  const details=Array.isArray(m?.details)?m.details.filter(d=>typeof d?.label==='string'&&typeof d?.value==='string'):[];
  const values=Array.isArray(m?.values)?m.values:[];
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
    {!titanClassroomRecord && (record.photo || record.instrument === 'optical') && <Photo record={record}/>}
    {titanClassroomRecord && (titan?<TitanCard record={record} detail/>:<p>{T.titanConditions}</p>)}
    {m?.earthMagnetic && <MagneticCard record={record}/>}
    {sunset&&<section className="journal-sunset" data-testid="journal-mars-sunset">
      <h4>교육용 일몰 재현 · 화면색 sRGB</h4>
      <table>
        <thead><tr><th>관측 지점</th><th>화성</th><th>지구</th></tr></thead>
        <tbody>{(['near','far'] as const).map(slot=><tr key={slot}><th scope="row">{slot==='near'?'○ 태양 바로 옆':'◇ 옆으로 먼 하늘'}</th>{(['mars','earth'] as const).map(planet=>{
          const color=sunset.samples[slot][planet];
          return <td key={planet} data-testid={`journal-sunset-${slot}-${planet}`}><span className="journal-sunset-chip" style={{background:`rgb(${color.srgb8.join(',')})`}} aria-hidden="true"/>{color.colorName}<small>{color.srgb8.join(', ')}</small></td>;
        })}</tr>)}</tbody>
      </table>
      <p>화성에서 푸른빛이 가장 뚜렷했던 곳은 어디였나요?</p>
    </section>}
    <dl className="journal-values">
      <dt>{T.viewKind}</dt><dd>{viewLabel}</dd>
      <dt>{T.recorded}</dt><dd>{date(record.createdAt)}</dd>
      {!sunset&&!ioClassroomRecord&&!titanClassroomRecord&&<><dt>{T.distance}</dt><dd>{Number.isFinite(record.world?.surfaceDistance) ? record.world.surfaceDistance.toFixed(3)+' U' : T.dataUnknown}</dd>
      <dt>{T.zoom}</dt><dd>{record.settings?.zoom ? record.settings.zoom+'×' : T.dataUnknown}</dd>
      <dt>{T.time}</dt><dd>{Number.isFinite(record.world?.time) ? record.world.time.toFixed(1)+' s' : T.dataUnknown}</dd></>}
      {ioVolcano&&<div className="journal-kv"><dt>비교 묶음</dt><dd data-testid="journal-io-volcano">{ioVolcano.comparisonId}</dd></div>}
      {!titan&&details.map((d,i) => <div className="journal-kv" key={i}><dt>{d.label}</dt><dd>{d.value}</dd></div>)}
    </dl>
    {m?.summary && <p>{m.summary}</p>}
    {!titan&&Boolean(values.length) && <details><summary>{T.result}</summary>
      <dl className="journal-values">{values.map((v,i) => <div className="journal-kv" key={i}><dt>{m.labels?.[i] ?? i+1}</dt><dd>{Number.isFinite(v)?v:T.dataUnknown} {m.unit}</dd></div>)}</dl>
    </details>}
    <h4>{T.source}</h4>
    {sourceIds.length ? sourceIds.map(id => {
      const source:SourceCard|undefined = (Array.isArray(record.sourcesAtCapture)?record.sourcesAtCapture.find(card=>card?.id===id):undefined)??SOURCES[id];
      const linked = evidenceIds.includes(id);
      return <div className="journal-source" key={id}>
        <strong>{source?.title ?? id}</strong>
        <small>{[source?.provider,source?.observedAt,source && T.kinds[source.kind]].filter(Boolean).join(' · ')}</small>
        <p>{source?.description ?? T.sourceUnavailable}</p>
        {source && <a href={source.url} target="_blank" rel="noreferrer">{T.sourcePage}</a>}
        {linked ? <span className="journal-tag" data-testid={titan&&id==='titan-ontario-vims'?'journal-titan-source-linked':undefined}>{T.linked}</span>
          : <button type="button" data-testid={titan&&id==='titan-ontario-vims'?'journal-titan-source-link':undefined} disabled={busy || !source} onClick={() => void save(() => linkObservationSource(record.id,id))}>{T.link}</button>}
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

function MissionWork({ records, id, previous, onSubmitted, onDetail, onObserve, comparisonId, direct }: {
  records: Observation[]; id: MissionId; previous?: MissionConclusion;
  onSubmitted: (result: MissionConclusion) => void; onDetail: (id:string) => void;
  onObserve?: Observe; comparisonId?: string; direct?: boolean;
}) {
  const mission = MISSIONS.find(m=>m.id===id)!;
  const magnetic = isMagneticMission(id);
  const titan = id==='titan-cycle';
  const previousPair = previous && (!direct || (!magnetic && id!=='io' && !titan));
  const [picked, setPicked] = useState<string[]>(previousPair ? previous.recordIds : magnetic ? suggestedMagneticRecords(id,records,comparisonId) : titan&&direct?suggestedTitanRecords(records,comparisonId):[]);
  const [answer, setAnswer] = useState<number|null>(previousPair ? previous.answer : null);
  const [explanation, setExplanation] = useState(previousPair ? previous.explanation : '');
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const edited = useRef(false);
  useEffect(()=>{
    // A fresh page may load observations after the journal itself opens.
    if (magnetic && !previousPair && !edited.current) setPicked(suggestedMagneticRecords(id,records,comparisonId));
    if (titan && direct && !previousPair && !edited.current) setPicked(suggestedTitanRecords(records,comparisonId));
  },[id,magnetic,titan,direct,previousPair,records,comparisonId]);
  const selected = picked.map(key => records.find(r => r.id===key)).filter((r):r is Observation => Boolean(r));
  const evidence = missionEvidence(id,selected);
  const displayed = magnetic ? orderedMagneticRecords(selected) : titan ? orderedTitanRecords(selected) : selected;
  const candidates = magnetic ? records.filter(r => r.measurement?.earthMagnetic?.experiment===(id==='earth-inclination'?'inclination':'pressure')) : titan ? records.filter(r=>r.bodyId==='titan') : records;
  const currentSessionRecords=magnetic&&id==='earth-pressure'
    ? selected.filter(r=>r.measurement.earthMagnetic?.experiment==='pressure'&&r.measurement.earthMagnetic.comparisonId===comparisonId)
    : selected;
  const action = magnetic && !evidence.ok ? magneticObservationAction(id,currentSessionRecords) : null;
  const radarEvidence = titan ? selected.find(r=>titanRainOf(r)?.channel==='radar') : undefined;
  function select(recordId: string) {
    edited.current=true;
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
      {candidates.length===0 && <p>{T.noRecords}</p>}
      <div className="journal-picks">{candidates.map(r=>{
        const ioVolcano=id==='io'?ioVolcanoOf(r):null;
        const titanData=titan?titanRainOf(r):null;
        return <label key={r.id}>
        <input data-testid={'mission-pick-'+r.id} type="checkbox" checked={picked.includes(r.id)} disabled={saving || (!picked.includes(r.id) && selected.length>=2)} onChange={()=>select(r.id)}/>
        <span>{place(r)}<small>{T.instrumentNames[r.instrument]} · {date(r.createdAt)}</small>
          {ioVolcano&&<small>화산 재현 · {ioVolcano.plumeTimeSec.toFixed(1)}초 · {r.measurement.values[0]} {r.measurement.unit} · 묶음 {ioVolcano.comparisonId.slice(-8)}</small>}
          {titanData&&<small>{titanData.eventTimeSec}초 · 묶음 {titanData.comparisonId.slice(-8)}</small>}
          {titan&&!titanData&&<small>{T.titanConditions}</small>}
        </span>
      </label>})}</div>
    </fieldset>
    {displayed.length>0 && <div className="journal-comparison" aria-label={T.observationPair}>{displayed.map(r=><div key={r.id}>
      <strong>{place(r)}</strong>
      <small>{date(r.createdAt)}</small>
      {magnetic && <MagneticCard record={r}/>}
      {titan && <TitanCard record={r}/>}
      {r.photo?.size ? <Photo record={r}/> : null}
      {!magnetic && <><p>{r.measurement?.summary ?? T.dataUnknown}</p>
        {!titanRainOf(r)&&Array.isArray(r.measurement?.details)&&r.measurement.details.map((part,i)=>typeof part?.label==='string'&&typeof part?.value==='string'?<small key={i}>{part.label} · {part.value}</small>:null)}</>}
      <button type="button" onClick={()=>onDetail(r.id)}>{T.view}</button>
    </div>)}</div>}
    <p className="journal-verdict" aria-live="polite">{evidence.reason}</p>
    {action && onObserve && <button type="button" data-testid="magnetic-observe" onClick={()=>onObserve(id,action.siteId,action.pressure)}>{
      id==='earth-pressure'&&!comparisonId?'새 고정 관측에서 두 압력 기록 시작':action.label
    }</button>}
    {titan && !evidence.ok && evidence.reason===T.titanSource && radarEvidence && <button type="button" data-testid="titan-mission-source" onClick={()=>onDetail(radarEvidence.id)}>온타리오 호수 분광 자료 연결하기</button>}
    {titan && !evidence.ok && evidence.reason!==T.titanSource && onObserve && <button type="button" data-testid="titan-mission-observe" onClick={()=>onObserve(id,'watershed')}>타이탄 유역으로 돌아가기</button>}
    <fieldset disabled={!evidence.ok || saving}><legend>{T.chooseAnswer}</legend>
      {mission.options.map((option,i)=><label className="journal-option" key={option}>
        <input data-testid={'mission-answer-'+i} type="radio" name={'exploration-answer-'+id} checked={answer===i} onChange={()=>{edited.current=true;setAnswer(i);setStatus('');}}/>{option}
      </label>)}
      <label>{T.explanation}<textarea value={explanation} maxLength={4000} onChange={e=>{edited.current=true;setExplanation(e.target.value)}} placeholder={T.noteHint}/></label>
      <small>{magnetic?T.magneticPrompts:titan?T.titanPrompts:T.teacherPrompts}</small>
    </fieldset>
    <button data-testid="mission-submit" type="button" disabled={!evidence.ok || answer===null || !explanation.trim() || saving} onClick={()=>void submit()}>{T.submit}</button>
    <p role="status">{status}</p>
    {titan && status.startsWith(T.titanReviewRadar) && radarEvidence && <button type="button" onClick={()=>onDetail(radarEvidence.id)}>레이더 기록과 분광 자료 함께 보기</button>}
  </section>;
}

export function JournalPanel({ records, onClose, onSaveNote, onReload, initialMission, comparisonId, onObserve }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [detailId,setDetailId] = useState<string|null>(null);
  const [missionId,setMissionId] = useState<MissionId|null>(initialMission??null);
  const [missionView,setMissionView] = useState(Boolean(initialMission));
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
      </div> : missionId && ready ? <MissionWork key={missionId} id={missionId} records={records} previous={conclusions.find(c=>c.id===missionId)} direct={initialMission===missionId} comparisonId={comparisonId} onObserve={onObserve}
        onDetail={showDetail} onSubmitted={c=>setConclusions(items=>[...items.filter(item=>item.id!==c.id),c])}/>
        : <div className="journal-records">{MISSIONS.map(m=><button key={m.id} type="button" data-testid={'mission-'+m.id} onClick={()=>setMissionId(m.id)}>
          <strong>{m.title}</strong>{conclusions.some(c=>c.id===m.id&&c.completed) && <span className="journal-tag">{T.completed}</span>}
        </button>)}</div>}
    </div>
  </dialog>;
}

export default JournalPanel;
