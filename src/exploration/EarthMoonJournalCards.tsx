import React from 'react';
import { moonPhasesOf } from './earthMoonComparison';
import { JOURNAL_LABELS as T } from './journal-texts';
import { moonDisc } from './moonPhases';
import type { Observation } from './types';

const LABELS = ['날짜', '모양', '밝게 보이는 부분', '해와 벌어진 각', '지구 그림자 방향과 벌어진 각', '뜨고 지는 때'] as const;

export function MoonPhaseCard({ record, detail }: { record: Observation; detail?: boolean }) {
  const data = moonPhasesOf(record);
  if (!data) return null;
  const path = moonDisc(44, data.elongationDeg);
  const details = Array.isArray(record.measurement.details) ? record.measurement.details : [];
  return <section className="journal-moon-phase" data-testid="journal-moon-phase" data-detail={detail ? 'true' : undefined}>
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="44" fill="#262c33" stroke="#bde7ff" strokeWidth="1"/>
      {data.phase !== 'new' && <g transform="translate(60 60)">
        <g transform={path.flip ? 'scale(-1, 1)' : undefined}><path d={path.d} fill="#f1ecd9"/></g>
      </g>}
    </svg>
    {data.phase === 'new' && <small className="journal-moon-phase-hidden">{T.moonPhasesHidden}</small>}
    <dl className="journal-values">
      {LABELS.map(label => <div className="journal-kv" key={label}>
        <dt>{label}</dt><dd>{details.find(part => part?.label === label)?.value ?? T.dataUnknown}</dd>
      </div>)}
    </dl>
    <small>{T.moonPhasesCardFooter}</small>
  </section>;
}
