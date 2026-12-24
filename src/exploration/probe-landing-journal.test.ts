import { describe,expect,it } from 'vitest';
import { SURFACE_CARDS } from '../surface/cards';
import { createFinal } from '../surface/core/landing/final';
import { recommendedTools,rehearse } from '../surface/core/landing/plan';
import { makeProbeLandingObservation,validProbeLanding,saveProbeLanding,listProbeLandings } from '../surface/ui/landing-journal';

const places=SURFACE_CARDS.filter(card=>!['moon','venus'].includes(card.bodyId));
function inputs(card:typeof places[number]){
  const site=card.sites[card.bodyId==='mars'?1:0];
  const plan=rehearse(card,recommendedTools(card));
  const end=createFinal(card,plan.final,{pushMs:plan.pushMs,chute:plan.tools.includes('chute')});
  end.finish();
  return [card,site,plan,end.summary,{auto:true,watched:false}] as const;
}
describe('탐사선 착륙 기록',()=>{
  it('카탈로그 밖의 천체도 포함한 열일곱 곳의 판·출처·반지름과 숫자를 보존한다',()=>{
    expect(places).toHaveLength(17);
    for(const card of places){
      const record=makeProbeLandingObservation(...inputs(card));
      expect(validProbeLanding(record),card.bodyId).toBe(true);
      expect(record.world.radius).toBe(card.radiusM);
      expect(record.sourceCatalogVersion).toBe('2026-12-22.probe-landing-v1');
      expect(record.sourcesAtCapture?.length).toBeGreaterThan(0);
      if(card.landing?.record)expect(record.measurement.sourceIds).toContain(card.landing.record.sourceId);
      const measure=record.measurement.probeLanding!;
      expect(record.measurement.values[0]).toBe(measure.method==='probe'?measure.peakG:measure.touchdownMs);
      expect(measure.watched).toBe(false);
      expect(validProbeLanding({...record,measurement:{...record.measurement,probeLanding:{...measure,seconds:NaN}}})).toBe(false);
      expect(validProbeLanding({...record,bodyId:'moon'})).toBe(false);
    }
  });
  it('저장소가 없는 환경에서도 현재 접속에서 기록을 읽을 수 있다',async()=>{
    const card=places.find(c=>c.bodyId==='mars')!;
    const result=await saveProbeLanding(...inputs(card));
    expect(result.persistent).toBe(false);
    expect((await listProbeLandings('mars')).some(row=>row.bodyId==='mars'&&row.watched===false)).toBe(true);
  });
});
