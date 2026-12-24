import { describe, expect, it } from 'vitest';
import { getSurfaceCard } from '../surface/cards';
import { createFinal } from '../surface/core/landing/final';
import { rehearse,recommendedTools,type LandingTool } from '../surface/core/landing/plan';
import { makeProbeLandingObservation } from '../surface/ui/landing-journal';
import { missionEvidence,validateMission,MISSIONS } from './missions';
import { isSessionConclusion,listConclusions,saveConclusion,saveObservation,listObservations } from './journal';
import { PROBE_LANDING_MISSIONS,probeLandingCandidate,probeLandingCandidates,probeLandingPair,probeLandingMetrics,previousProbeLandingConclusion } from './probeLandingComparison';
import type { Observation } from './types';

function record(bodyId:string,options:{tools?:LandingTool[];push?:number;auto?:boolean;watched?:boolean}={}):Observation {
  const card=getSurfaceCard(bodyId)!;
  const plan=rehearse(card,options.tools??recommendedTools(card),options.push??0);
  const engine=createFinal(card,plan.final,{pushMs:plan.pushMs,chute:plan.tools.includes('chute')});
  engine.finish();
  return makeProbeLandingObservation(card,card.sites[bodyId==='mars'?1:0],plan,engine.summary,{auto:options.auto??true,watched:options.watched??false});
}
describe('착륙 견주기 미션',()=>{
  for(const mission of PROBE_LANDING_MISSIONS) {
    it(mission.title+' · 실제 모형 기록 두 개, 순서와 장면 여부 독립, 정답/오답 판정',()=>{
      const [a,b]=mission.bodies.map((body,index)=>record(body,{auto:index===0,watched:index!==0}));
      expect(MISSIONS.some(m=>m.id===mission.id)).toBe(true);
      expect(probeLandingPair(mission.id,[b,a])).toEqual([a,b]);
      expect(missionEvidence(mission.id,[a,b]).recordIds).toEqual([a.id,b.id]);
      expect(missionEvidence(mission.id,[b,a]).ok).toBe(true);
      expect(missionEvidence(mission.id,[a]).ok).toBe(false);
      expect(missionEvidence(mission.id,[a,a]).ok).toBe(false);
      expect(missionEvidence(mission.id,[a,{...a,id:'other-'+a.id}]).ok).toBe(false);
      expect(validateMission(mission.id,[a,b],mission.answer).ok).toBe(true);
      expect(validateMission(mission.id,[a,b],(mission.answer+1)%3)).toMatchObject({ok:false,reason:mission.review});
      expect(probeLandingMetrics(mission.id,a).length).toBeGreaterThan(2);
      expect(probeLandingMetrics(mission.id,b).every(m=>m.value.length>0)).toBe(true);
      const another=record('earth');
      expect(probeLandingCandidate(mission.id,another)).toBe(false);
      const altered={...a,measurement:{...a.measurement,probeLanding:{...a.measurement.probeLanding!,seconds:0}}};
      expect(probeLandingCandidate(mission.id,altered)).toBe(false);
      const prior={id:mission.id,recordIds:[a.id,b.id],answer:mission.answer,explanation:'기록의 숫자를 비교했어요.',completed:true,updatedAt:a.createdAt};
      expect(previousProbeLandingConclusion(mission.id,[a,b],prior)).toBe(true);
      expect(previousProbeLandingConclusion(mission.id,[a],prior)).toBe(false);
      expect(previousProbeLandingConclusion(mission.id,[a,b],{...prior,answer:2})).toBe(false);
    });
  }
  it('접안은 같은 40 m 높이에서 가만히 놓은 기록만 사용하고 강하·대기 제동은 추천 도구 순서를 검증한다',()=>{
    expect(probeLandingCandidate('landing-dock',record('phobos',{tools:['drop'],push:1}))).toBe(false);
    expect(probeLandingCandidate('landing-dock',record('deimos',{tools:['drop'],push:1}))).toBe(false);
    expect(probeLandingCandidate('landing-entry',record('jupiter',{tools:['shield']}))).toBe(false);
    expect(probeLandingCandidate('landing-atmosphere',record('mars',{tools:['shield','retro']}))).toBe(false);
    expect(probeLandingCandidate('landing-fuel',record('mercury',{tools:['shield','retro']}))).toBe(false);
  });
  it('가장 최근의 유효한 기록을 제안하되 예전 유효 기록도 남겨 둔다',()=>{
    const earliest={...record('mercury'),createdAt:'2026-12-22T01:00:00Z'};
    const recent={...record('mercury'),createdAt:'2026-12-23T01:00:00Z'};
    const invalid={...record('mercury',{tools:['shield','retro']}),createdAt:'2026-12-24T01:00:00Z'};
    const other=record('enceladus');
    expect(probeLandingCandidates('landing-fuel',[earliest,invalid,recent]).map(r=>r.id)).toEqual([recent.id,earliest.id]);
    expect(probeLandingPair('landing-fuel',[earliest,invalid,recent,other])).toEqual([recent,other]);
  });
  it('실제 기록의 근거 ID와 결론을 공용 관측일지에 보관하고 저장소 없으면 임시라고 표시한다',async()=>{
    const a=record('mercury'),b=record('enceladus');
    await saveObservation(a);await saveObservation(b);
    const evidence=missionEvidence('landing-fuel',[a,b]);
    expect(evidence.ok).toBe(true);
    const row={id:'landing-fuel' as const,recordIds:evidence.recordIds,answer:0,explanation:'수성에서 분사 시간이 길어요.',completed:true,updatedAt:new Date().toISOString()};
    expect((await saveConclusion(row)).persistent).toBe(false);
    expect(isSessionConclusion(row.id)).toBe(true);
    const saved=(await listConclusions()).find(c=>c.id===row.id);
    expect(saved).toEqual(row);
    expect(previousProbeLandingConclusion(row.id,await listObservations(),saved)).toBe(true);
  });
});
