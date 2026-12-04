import React from 'react';
import type { Observation } from './types';
import { AU_KM, earthViewSample } from '../inner-planets.js';
import { formatKm, formatPhaseElongation, venusPhasesOf } from './venusPhases';
import { TelescopeDisk } from './innerOrbitSvg';
import { VENUS_PHASES_TEXT as P } from './inner-lesson-texts';

export function VenusPhaseCard({record}:{record:Observation}) {
  const d=venusPhasesOf(record);
  if (!d) return null;
  const items=[['날짜',`${d.day}일째`],['지구까지',formatKm(d.distanceAU*AU_KM)],['보이는 크기',`${d.diameterArcsec.toFixed(1)}″`],['밝은 부분',`${Math.round(d.litFraction*100)}%`],['해와 벌어진 각',formatPhaseElongation(d.elongationDeg)]];
  return <section className="magnetic-card-data inner-phase-journal-card" aria-label={`지구에서 본 모습 · ${d.day}일째`} data-testid="venus-phase-card" data-day={d.day} data-diameter={d.diameterArcsec}>
    <div style={{width:'min(100%, 120px)',margin:'auto'}}><TelescopeDisk sample={earthViewSample('venus',d.day)} card/></div>
    <dl>{items.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
    <small>{P.modelKind}</small>
  </section>;
}
