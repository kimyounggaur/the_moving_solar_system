import type { Observation } from './types';
import type { MissionConclusion } from './journal';
import { getSurfaceCard } from '../surface/cards';
import { LANDING, chuteSpeed } from '../surface/core/landing/model';
import { createFinal } from '../surface/core/landing/final';
import { rehearse, recommendedTools } from '../surface/core/landing/plan';
import { validProbeLanding } from '../surface/ui/landing-journal';

import { PROBE_LANDING_MISSIONS,type ProbeLandingMissionId } from './probe-landing-mission-copy';
export { PROBE_LANDING_MISSIONS,type ProbeLandingMissionId } from './probe-landing-mission-copy';

export function probeLandingMission(id:unknown) { return PROBE_LANDING_MISSIONS.find(m=>m.id===id); }
export function isProbeLandingMissionId(id:unknown):id is ProbeLandingMissionId {return Boolean(probeLandingMission(id));}

const referenceCache = new Map<string, {plan:ReturnType<typeof rehearse>; summary:ReturnType<typeof createFinal>['summary']; gravity:number}>();
function reference(bodyId:string) {
  const cached=referenceCache.get(bodyId);
  if(cached) return cached;
  const card=getSurfaceCard(bodyId);
  if(!card)return;
  const plan=rehearse(card,recommendedTools(card),0);
  const engine=createFinal(card,plan.final,{pushMs:0,chute:plan.tools.includes('chute')});
  const ref={plan,summary:engine.summary,gravity:card.gmM3s2/card.radiusM**2};
  referenceCache.set(bodyId,ref);
  return ref;
}
const near=(a:number,b:number)=>Math.abs(a-b)<= Math.max(1e-8,Math.abs(b)*1e-8);

/** Only completed, compatible records under the common classroom conditions are evidence.
 * A manually ordered recommended plan is as valid as an automatic or skipped scene.
 * Old dock records lack a push field: a zero-push run is unambiguously identified
 * by its 40 m fall time and contact speed under the recorded gravity. */
export function probeLandingCandidate(id:ProbeLandingMissionId,row:Observation) {
  const mission=probeLandingMission(id);
  if(!mission || !row.id || typeof row.createdAt!=='string' || !Number.isFinite(Date.parse(row.createdAt)) || !mission.bodies.includes(row.bodyId) || !validProbeLanding(row))return false;
  const ref=reference(row.bodyId),v=row.measurement.probeLanding!;
  if(!ref)return false;
  const {plan,summary,gravity}=ref;
  if(!plan.ok || v.method!==plan.method || v.result!==plan.result || v.final!==plan.final ||
      v.tools.length!==plan.tools.length || !v.tools.every((tool,index)=>tool===plan.tools[index]))return false;
  if(!near(v.gravity,gravity)|| !near(v.fuel,plan.fuel) || !near(v.peakG,plan.peakG??0) ||
      !near(v.shares.shield,plan.shares.shield) || !near(v.shares.chute,plan.shares.chute) || !near(v.shares.retro,plan.shares.retro))return false;
  return near(v.touchdownMs,summary.touchdownMs) && near(v.seconds,summary.seconds) &&
    near(v.fallSeconds,summary.fallSeconds) && near(v.bounceSeconds,summary.bounceSeconds) &&
    v.bounces===summary.bounces && near(v.burnSeconds,summary.burnSeconds);
}
export function probeLandingCandidates(id:ProbeLandingMissionId,records:readonly Observation[]) {
  return records.filter(row=>probeLandingCandidate(id,row)).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||a.id.localeCompare(b.id));
}
export function probeLandingPair(id:ProbeLandingMissionId,records:readonly Observation[]) {
  const mission=probeLandingMission(id);
  const candidates=probeLandingCandidates(id,records);
  return mission?.bodies.map(bodyId=>candidates.find(r=>r.bodyId===bodyId))??[];
}
export function probeLandingEvidence(id:ProbeLandingMissionId,a:Observation,b:Observation):string|null {
  const mission=probeLandingMission(id);
  if(!mission || a.id===b.id || a.bodyId===b.bodyId || ![a,b].every(row=>probeLandingCandidate(id,row)))
    return mission ? mission.names.join(' · ')+'의 추천 순서로 완료한 서로 다른 두 착륙 기록이 필요해요. 접안은 밀지 않고 놓은 기록을 사용해요.' : '착륙 견주기 미션을 찾을 수 없어요.';
  return null;
}
export function previousProbeLandingConclusion(id:ProbeLandingMissionId,records:readonly Observation[],previous?:MissionConclusion) {
  const mission=probeLandingMission(id);
  if(!mission || !previous?.completed || previous.id!==id || previous.answer!==mission.answer ||
    typeof previous.explanation!=='string' || !previous.explanation.trim() || !Array.isArray(previous.recordIds) || previous.recordIds.length!==2)return false;
  const selected=previous.recordIds.map(key=>records.find(r=>key===r.id));
  return !!selected[0] && !!selected[1] && probeLandingEvidence(id,selected[0],selected[1])===null;
}
const pct=(value:number)=> (value*100).toFixed(1)+'%';
export function probeLandingMetrics(id:ProbeLandingMissionId,record:Observation):{label:string;value:string}[] {
  const v=record.measurement.probeLanding,card=getSurfaceCard(record.bodyId);
  if(!v||!card)return [];
  const seconds=(n:number)=>n.toFixed(1)+'초';
  if(id==='landing-fuel')return [
    {label:'표면 중력',value:v.gravity.toFixed(3)+' m/s²'},
    {label:'연료의 몫',value:pct(v.fuel)},{label:'마지막 구간 분사 시간',value:seconds(v.burnSeconds)}];
  if(id==='landing-atmosphere') {
    // Same classroom parachute and the recorded gravity; this is derived, not a measured real-world speed.
    const density=card.atmosphere?.densityKgM3??0;
    const ratio=density/LANDING.earthDensity;
    const chute=chuteSpeed(card)!;
    return [
      {label:'공기 밀도 (지구 대비)',value:ratio.toFixed(3)+'배'},
      {label:'낙하산 뒤 속도 · 계산',value:chute.toFixed(2)+' m/s'},
      {label:'역추진 사용',value:v.tools.includes('retro')?'사용함':'사용하지 않음'},
      {label:'역추진의 감속 몫',value:pct(v.shares.retro)}];
  }
  if(id==='landing-dock')return [
    {label:'표면 중력',value:v.gravity.toFixed(5)+' m/s²'},{label:'떨어진 시간',value:seconds(v.fallSeconds)},
    {label:'튀는 시간',value:seconds(v.bounceSeconds)},{label:'닿은 속도',value:v.touchdownMs.toFixed(2)+' m/s'}];
  return [{label:'최대 감속',value:v.peakG.toFixed(1)+' g'},{label:'낙하산에서 1 bar까지',value:seconds(v.seconds)},{label:'1 bar에서의 속도',value:v.touchdownMs.toFixed(2)+' m/s'}];
}
