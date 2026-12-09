import { useMemo, useState } from 'react';
import { JOVIAN_MISSION_COPY, JOVIAN_TEXT } from './jupiter-system-texts';
import { jovianMissionRecords, suggestedJovianRecords } from './jupiterSystemComparison';
import { jovianRecordName, measureJupiterSystem } from './jupiterSystem';
import { availableJovianMissions, JOVIAN_ALL_VIEWS, JOVIAN_MISSION_VIEW, type JovianView } from './jupiter-system-routing';
import { missionEvidence, validateMission } from './missions';
import { isSessionObservation, isSessionConclusion, type MissionConclusion } from './journal';
import { JOURNAL_LABELS as J } from './journal-texts';
import type { JovianMissionId, Observation } from './types';

const T=JOVIAN_TEXT.journal;

type Props = {
  initialMission: JovianMissionId; records: readonly Observation[]; conclusions: readonly MissionConclusion[];
  busy: boolean; go: (view: JovianView) => void; onNotice: (notice: string) => void;
  onSubmit: (row: MissionConclusion, successMessage: string) => Promise<void>;
  onRetryRecord: (record: Observation) => Promise<void>;
  onRetryConclusion: (row: MissionConclusion) => Promise<void>;
};

export function JovianJournalView(props: Props) {
  const ids = availableJovianMissions();
  const [missionId, setMissionId] = useState<JovianMissionId>(() => ids.includes(props.initialMission) ? props.initialMission : ids[0]);
  return <div className="jovian-journal">
    {ids.length > 1 && <div className="jovian-controls" aria-label={T.choose}>
      {ids.map(id => <button type="button" key={id} data-testid={`jovian-mission-${id}`} aria-pressed={missionId === id} disabled={props.busy} onClick={() => {setMissionId(id); props.onNotice('');}}>
        {JOVIAN_MISSION_COPY.find(m=>m.id===id)?.title}{props.conclusions.some(c=>c.id===id && c.completed) ? ' · ✓ 완료' : ''}
      </button>)}
    </div>}
    <JovianMissionEditor key={missionId} {...props} missionId={missionId}/>
  </div>;
}

function JovianMissionEditor({ missionId, records, conclusions, busy, go, onNotice, onSubmit, onRetryRecord, onRetryConclusion }: Props & { missionId: JovianMissionId }) {
  const mission = JOVIAN_MISSION_COPY.find(item => item.id===missionId)!;
  const stored = conclusions.find(row=>row.id === missionId && row.completed);
  const candidates = useMemo(() => jovianMissionRecords(missionId, records), [missionId, records]);
  const [picks, setPicks] = useState<string[]>(() => stored?.recordIds.filter(id=>candidates.some(r=>r.id===id)) ?? suggestedJovianRecords(missionId, records) ?? []);
  const [answer, setAnswer] = useState(stored?.answer ?? -1);
  const [explanation, setExplanation] = useState(stored?.explanation ?? '');
  const selected = picks.map(id => candidates.find(r=>r.id===id)).filter((r):r is Observation=>Boolean(r));
  const evidence = missionEvidence(missionId, selected);
  const problem = evidence.ok ? null : evidence.reason;
  const pendingEvidence = selected.some(record=>isSessionObservation(record.id));
  function toggle(id: string) {
    setPicks(prev=>prev.includes(id) ? prev.filter(x=>x!==id) : [...prev.slice(-1), id]);
    onNotice('');
  }
  async function submit() {
    if (busy) return;
    const verdict = validateMission(missionId, selected, answer);
    if (!verdict.ok) { onNotice(verdict.reason); return; }
    if (!explanation.trim()) { onNotice(J.explanationNeeded); return; }
    if (pendingEvidence) { onNotice(T.pending); return; }
    await onSubmit({ id: missionId, recordIds: verdict.recordIds, answer, explanation: explanation.trim(), completed: true, updatedAt: new Date().toISOString() }, verdict.reason);
  }
  return <div className="jovian-stack">
    <section className="jovian-card" data-testid="jovian-mission">
      <h2>{mission.title}</h2>
      <p>{mission.prompt}</p>
      <h3>{T.evidence}</h3>
      {candidates.length === 0 && <p>{T.empty}</p>}
      <div className="jovian-record-grid">
        {candidates.map(record=>{
          const data = record.measurement.jupiterSystem!;
          const details = measureJupiterSystem(data)?.details ?? [];
          const summary = data.lesson === 'resonance' ? [details[0],details[4],details[6]]
            : data.lesson === 'light' ? [details[0],details[1],details[3]]
            : data.lesson === 'shape' ? [details[0],details[1],details[2]]
            : details.slice(0,3);
          return <div className="jovian-record" key={record.id} data-testid="jovian-record-card">
            <button type="button" className="jovian-record-choice" data-testid="jovian-record-pick" data-record-id={record.id} disabled={busy} aria-pressed={picks.includes(record.id)} onClick={()=>toggle(record.id)}>
              <strong>{jovianRecordName(data)}</strong>
              {summary.filter(Boolean).map(detail=><span key={detail.label}>{detail.label} · {detail.value}</span>)}
              <small>{new Date(record.createdAt).toLocaleString('ko-KR')}</small>
            </button>
            {isSessionObservation(record.id) && <><p>{T.temporary}</p><button disabled={busy} type="button" onClick={()=>void onRetryRecord(record)}>{T.retry}</button></>}
          </div>;
        })}
      </div>
      <button type="button" disabled={busy} onClick={()=>go(JOVIAN_MISSION_VIEW[missionId])}>{T.recordAt(JOVIAN_TEXT.frame.tabs[JOVIAN_ALL_VIEWS.indexOf(JOVIAN_MISSION_VIEW[missionId])])}</button>
      <p data-testid="jovian-evidence-status" role="status" className="jovian-readout">{pendingEvidence ? T.pending : problem ?? J.valid}</p>
    </section>
    <section className="jovian-card">
      <fieldset className="jovian-answers" disabled={busy}>
        <legend>{J.chooseAnswer}</legend>
        {mission.options.map((option,index)=><label key={option}><input type="radio" name="jovian-answer" checked={answer===index} data-testid={`jovian-answer-${index}`} onChange={()=>{setAnswer(index);onNotice('');}}/>{option}</label>)}
      </fieldset>
      <label className="jovian-stack">{T.explanation}
        <textarea data-testid="jovian-explanation" value={explanation} onChange={event=>setExplanation(event.target.value)} disabled={busy} rows={3}/>
      </label>
      <div className="jovian-controls">
        <button type="button" data-testid="jovian-save-conclusion" disabled={busy || selected.length!==2 || answer<0 || !explanation.trim()} onClick={()=>void submit()}>{T.save}</button>
      </div>
      {stored && <div role="status" className="jovian-result" data-testid="jovian-conclusion">
        <strong>{isSessionConclusion(missionId)?T.doneInTab:T.done}</strong>
        {isSessionConclusion(missionId) && <button type="button" disabled={busy} onClick={()=>void onRetryConclusion(stored)}>{T.retry}</button>}
      </div>}
    </section>
  </div>;
}
