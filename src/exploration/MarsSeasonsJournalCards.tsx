import React from 'react';
import { marsSeasonsOf } from './marsSeasonsComparison';
import { JOURNAL_LABELS as T } from './journal-texts';
import { capPath, frostPath, latitudeLine } from './marsSeasons';
import type { Observation } from './types';

const LABELS = ['솔', '계절', '해가 수직으로 비추는 곳', '북극관 끝', '남극관 끝', '태양까지'] as const;
const DISC = { cx: 60, cy: 60, r: 44 };

export function MarsSeasonCard({ record, detail }: { record: Observation; detail?: boolean }) {
  const data = marsSeasonsOf(record);
  if (!data) return null;
  const delta = data.subsolarLatDeg;
  const radians = delta * Math.PI / 180;
  const end = DISC.r + 8;
  const axisX = end * -Math.sin(radians), axisY = end * -Math.cos(radians);
  const northFrost = frostPath(data.northCapEdgeDeg, 'north', delta, DISC);
  const southFrost = frostPath(data.southCapEdgeDeg, 'south', delta, DISC);
  const details = Array.isArray(record.measurement.details) ? record.measurement.details : [];

  return <section className="journal-mars-season" data-testid="journal-mars-season" data-sol={data.sol.toFixed(1)} data-detail={detail?'true':undefined}>
    <svg viewBox="0 0 120 120" aria-hidden="true">
      {[43,60,77].map(y=><line x1="2" x2="10" y1={y} y2={y} stroke="#ffd98a" strokeWidth="1.5" key={y}/>)}
      <circle cx="60" cy="60" r="44" fill="#c56a3f"/>
      {northFrost&&<path d={northFrost} fill="#f4f7fb"/>}
      {southFrost&&<path d={southFrost} fill="#f4f7fb"/>}
      <path d={capPath(80,'north',delta,DISC)} fill="#cfe8ff"/>
      <path d={capPath(85,'south',delta,DISC)} fill="#ffffff"/>
      <path d="M60 16 A44 44 0 0 1 60 104 Z" fill="#120c0a" opacity=".6"/>
      <line {...latitudeLine(0, delta, DISC)} stroke="#3a5265" strokeDasharray="3 3"/>
      <line {...latitudeLine(delta, delta, DISC)} stroke="#ffd98a" strokeDasharray="3 3"/>
      <line x1={60+axisX} y1={60+axisY} x2={60-axisX} y2={60-axisY} stroke="#ff9a76" strokeWidth="1.5"/>
      <circle cx="16" cy="60" r="2" fill="#ffd98a"/>
    </svg>
    <dl className="journal-values">
      {LABELS.map(label=><div className="journal-kv" key={label}>
        <dt>{label}</dt><dd>{details.find(part=>part?.label===label)?.value??T.dataUnknown}</dd>
      </div>)}
    </dl>
    <small>{T.marsSeasonsCardFooter}</small>
  </section>;
}
