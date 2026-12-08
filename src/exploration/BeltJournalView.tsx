import { useMemo, useState } from 'react';
import { BELT_MISSION_COPY, BELT_TEXT } from './asteroid-belt-texts';
import { BELT_EVIDENCE, beltMissionRecords, beltMissionVerdict, suggestedBeltRecords } from './asteroidBeltComparison';
import { beltRecordName, measureAsteroidBelt } from './asteroidBelt';
import { availableBeltMissions, BELT_LESSON_VIEWS, BELT_MISSION_VIEW, type BeltView } from './asteroid-belt-routing';
import { isSessionObservation, isSessionConclusion, type MissionConclusion } from './journal';
import { JOURNAL_LABELS as J } from './journal-texts';
import type { BeltMissionId, Observation } from './types';

type Props = {
  initialMission: BeltMissionId; records: readonly Observation[]; conclusions: readonly MissionConclusion[];
  busy: boolean; go: (view: BeltView) => void; onNotice: (notice: string) => void;
  onSubmit: (row: MissionConclusion, successMessage: string) => Promise<void>;
  onRetryRecord: (record: Observation) => Promise<void>;
  onRetryConclusion: (row: MissionConclusion) => Promise<void>;
};

export function BeltJournalView(props: Props) {
  const ids = availableBeltMissions();
  const [missionId, setMissionId] = useState<BeltMissionId>(() => ids.includes(props.initialMission) ? props.initialMission : ids[0]);
  return <div className="belt-journal">
    {ids.length > 1 && <div className="belt-controls" aria-label="미션 고르기">
      {ids.map(id => <button type="button" key={id} data-testid={`belt-mission-${id}`} aria-pressed={missionId === id} disabled={props.busy} onClick={() => {setMissionId(id); props.onNotice('');}}>
        {BELT_MISSION_COPY.find(m=>m.id===id)?.title}{props.conclusions.some(c=>c.id===id && c.completed) ? ' · ✓ 완료' : ''}
      </button>)}
    </div>}
    <BeltMissionEditor key={missionId} {...props} missionId={missionId}/>
  </div>;
}

function BeltMissionEditor({ missionId, records, conclusions, busy, go, onNotice, onSubmit, onRetryRecord, onRetryConclusion }: Props & { missionId: BeltMissionId }) {
  const mission = BELT_MISSION_COPY.find(item => item.id===missionId)!;
  const stored = conclusions.find(row=>row.id === missionId && row.completed);
  const candidates = useMemo(() => beltMissionRecords(missionId, records), [missionId, records]);
  const [picks, setPicks] = useState<string[]>(() => stored?.recordIds.filter(id=>candidates.some(r=>r.id===id)) ?? suggestedBeltRecords(missionId, records) ?? []);
  const [answer, setAnswer] = useState(stored?.answer ?? -1);
  const [explanation, setExplanation] = useState(stored?.explanation ?? '');
  const selected = picks.map(id => candidates.find(r=>r.id===id)).filter((r):r is Observation=>Boolean(r));
  const problem = selected.length === 2 ? BELT_EVIDENCE[missionId](selected[0],selected[1]) : J.chooseTwo;
  const pendingEvidence = selected.some(record=>isSessionObservation(record.id));
  function toggle(id: string) {
    setPicks(prev=>prev.includes(id) ? prev.filter(x=>x!==id) : [...prev.slice(-1), id]);
    onNotice('');
  }
  async function submit() {
    if (busy) return;
    const verdict = beltMissionVerdict(missionId, selected, answer);
    if (!verdict.ok) { onNotice(verdict.reason); return; }
    if (!explanation.trim()) { onNotice(J.explanationNeeded); return; }
    if (pendingEvidence) { onNotice('근거 기록을 먼저 저장해 주세요.'); return; }
    await onSubmit({ id: missionId, recordIds: verdict.recordIds, answer, explanation: explanation.trim(), completed: true, updatedAt: new Date().toISOString() }, verdict.reason);
  }
  return <div className="belt-stack">
    <section className="belt-card" data-testid="belt-mission">
      <h2>{mission.title}</h2>
      <p>{mission.prompt}</p>
      <h3>근거 기록 (두 개를 고르세요)</h3>
      {candidates.length === 0 && <p>아직 기록이 없어요.</p>}
      <div className="belt-record-grid">
        {candidates.map(record=>{
          const data = record.measurement.asteroidBelt!;
          const details = measureAsteroidBelt(data)?.details ?? [];
          const summary = data.lesson === 'trojans' ? [details[0],details[1],details[4]]
            : data.lesson === 'gaps' ? [details[0], details[4], details[5]]
              : details.slice(0,3);
          return <div className="belt-record" key={record.id} data-testid="belt-record-card">
            <button type="button" className="belt-record-choice" data-testid="belt-record-pick" data-record-id={record.id} disabled={busy} aria-pressed={picks.includes(record.id)} onClick={()=>toggle(record.id)}>
              <strong>{beltRecordName(data)}</strong>
              {summary.filter(Boolean).map(detail=><span key={detail.label}>{detail.label} · {detail.value}</span>)}
              <small>{new Date(record.createdAt).toLocaleString('ko-KR')}</small>
            </button>
            {isSessionObservation(record.id) && <><p>임시 보관 · 저장 다시 시도</p><button disabled={busy} type="button" onClick={()=>void onRetryRecord(record)}>저장 다시 시도</button></>}
          </div>;
        })}
      </div>
      <button type="button" disabled={busy} onClick={()=>go(BELT_MISSION_VIEW[missionId])}>{BELT_TEXT.frame.tabs[BELT_LESSON_VIEWS.indexOf(BELT_MISSION_VIEW[missionId])]}에서 기록하기</button>
      <p data-testid="belt-evidence-status" role="status" className="belt-readout">{pendingEvidence ? '근거 기록을 먼저 저장해 주세요.' : problem ?? J.valid}</p>
    </section>
    <section className="belt-card">
      <fieldset className="belt-answers" disabled={busy}>
        <legend>{J.chooseAnswer}</legend>
        {mission.options.map((option,index)=><label key={option}><input type="radio" name="belt-answer" checked={answer===index} data-testid={`belt-answer-${index}`} onChange={()=>{setAnswer(index);onNotice('');}}/>{option}</label>)}
      </fieldset>
      <label className="belt-stack">두 기록에서 직접 본 것을 적어 보세요
        <textarea data-testid="belt-explanation" value={explanation} onChange={event=>setExplanation(event.target.value)} disabled={busy} rows={3}/>
      </label>
      <div className="belt-controls">
        <button type="button" data-testid="belt-save-conclusion" disabled={busy || selected.length!==2 || answer<0 || !explanation.trim()} onClick={()=>void submit()}>결론 저장</button>
      </div>
      {stored && <div role="status" className="belt-result" data-testid="belt-conclusion">
        <strong>{isSessionConclusion(missionId)?'미션 완료 · 이 탭에 임시 보관':'미션 완료'}</strong>
        {isSessionConclusion(missionId) && <button type="button" disabled={busy} onClick={()=>void onRetryConclusion(stored)}>저장 다시 시도</button>}
      </div>}
    </section>
  </div>;
}
