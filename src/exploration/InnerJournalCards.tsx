import type { Observation } from './types';
import { planetDayOf } from './innerComparison';
import './innerLessons.css';
export { VenusPhaseCard } from './VenusPhaseCard';
export { InnerHeatCard } from './InnerPlanetThermalCard';
const localNames={noon:'한낮 · 해는 머리 위',midnight:'한밤 · 해는 땅 아래',sunrise:'해돋이',sunset:'해넘이',day:'낮',night:'밤'} as const;
export function PlanetDayCard({record}:{record:Observation}) {
  const d=planetDayOf(record);if(!d)return null;
  const sky = d.localTime==='sunrise'||d.localTime==='sunset' ? `${localNames[d.localTime]} · ${d.sunSide==='east'?'동쪽':'서쪽'} 지평선` : localNames[d.localTime];
  const angle=(180+d.hourAngleDeg)*Math.PI/180;
  const x=60+34*Math.cos(angle),y=60+34*Math.sin(angle),headX=60+44*Math.cos(angle),headY=60+44*Math.sin(angle);
  return <section className="magnetic-card-data" data-testid="journal-planet-day-card" aria-label={`${d.planet==='mercury'?'수성':'금성'} ${d.day}일째 깃발 ${d.flag}`}>
    <svg viewBox="0 0 120 120" role="img" aria-label={`${d.flag} 깃발 위치, ${sky}`} style={{maxWidth:120,width:'100%'}}>
      <text x="2" y="8" fill="#ffe4a0" fontSize="8">해 쪽</text><path d="M3 17 H23 M17 13 L23 17 L17 21" stroke="#ffe4a0" fill="none"/>
      <circle cx="60" cy="60" r="34" fill="#292d40" stroke="#a2a6b7"/>
      <path d="M60 26 A34 34 0 0 0 60 94Z" fill="#d5ad69"/><path d={`M${x} ${y} L${headX} ${headY}`} stroke="#f9ebbe" strokeWidth="1.8"/><circle cx={headX} cy={headY} r="3.5" fill="#f3b653"/>
    </svg>
    <small>날짜 · {d.day}일째</small><small>깃발 · {d.flag} ({d.flagLongitudeDeg}°)</small><small>깃발의 하늘 · {sky}</small><small>공전 · {d.orbits.toFixed(2)}바퀴</small><small>자전 · {d.rotations.toFixed(2)}바퀴</small><small>교육용 궤도·자전 모형</small>
  </section>;
}
