import { JOURNAL_LABELS as T } from './journal-texts';
import { validPlanetDayRecord, type PlanetDayPlanet, type PlanetDayMeasurement } from './planetDay';
import type { Observation } from './types';
export { venusPhasesOf, venusPhasesEvidence, venusPhasesBestPair } from './venusPhases';
export { venusHeatEvidence, heatCardRows } from './innerPlanetThermal';

export function planetDayOf(record:Observation): PlanetDayMeasurement|null {
  return validPlanetDayRecord(record) ? record.measurement.planetDay! : null;
}
function pair(a:Observation,b:Observation,planet:PlanetDayPlanet) {
  const x=planetDayOf(a), y=planetDayOf(b);
  return x?.planet===planet&&y?.planet===planet ? [x,y] as const : null;
}
export function mercuryDayEvidence(a:Observation,b:Observation):string|null {
  const values=pair(a,b,'mercury');
  if(!values)return T.planetDayConditions;
  const [x,y]=values;
  if(x.flag!==y.flag)return T.planetDayFlag;
  const times=new Set([x.localTime,y.localTime]);
  if(!times.has('noon')||!times.has('midnight')||Math.abs(Math.abs(x.day-y.day)-87.969)>2)return T.mercuryDayPair;
  return null;
}
export function venusDayEvidence(a:Observation,b:Observation):string|null {
  const values=pair(a,b,'venus');
  if(!values)return T.planetDayConditions;
  const [x,y]=values;
  return x.localTime==='sunrise'&&y.localTime==='sunrise'&&x.sunSide==='west'&&y.sunSide==='west'&&Math.abs(Math.abs(x.day-y.day)-116.752)<=3?null:T.venusDayPair;
}
export function planetDayBestPair(records:readonly Observation[],planet:PlanetDayPlanet):string[] {
  const candidates=records.filter(r=>planetDayOf(r)?.planet===planet).sort((a,b)=>planetDayOf(a)!.day-planetDayOf(b)!.day);
  const evidence=planet==='mercury'?mercuryDayEvidence:venusDayEvidence;
  for(let i=0;i<candidates.length;i++)for(let j=i+1;j<candidates.length;j++)if(!evidence(candidates[i],candidates[j]))return [candidates[i].id,candidates[j].id];
  return [];
}
