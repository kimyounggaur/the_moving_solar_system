import {describe,expect,it} from 'vitest';
import { LANDING_CARDS } from '../landing/landing-cards.js';
import { getSurfaceCard } from '../surface/cards';
import { createExpedition } from '../surface/ui/persistence';
import { matchesGasHandoff, crossedPressure, descentComplete, returnToOrigin, type GasLandingHandoff } from '../surface/ui/probe-handoff';
import { probeProfile } from '../surface/core/descent';
import { envFor } from '../surface/core/environment';
import { createSimulation } from '../surface/core/vehicles/simulation';
import { createTestTrack } from '../surface/core/terrain/source';

describe('19-body capsule handoff',()=>{
  const giants=['jupiter','saturn','uranus','neptune'] as const;
  it.each(giants)('starts a distinct %s run at 1 bar and only completes with the terminal event',bodyId=>{
    const card=getSurfaceCard(bodyId)!;
    const site=card.sites[0];
    const old=createExpedition(bodyId,site.id,'probe');
    const continuation=createExpedition(bodyId,site.id,'probe');
    expect(continuation.id).not.toBe(old.id);
    expect(continuation.elapsed).toBe(0);
    const handoff:GasLandingHandoff={kind:'gas-probe',card:LANDING_CARDS[bodyId],sessionId:'test-run',attempt:2,origin:'flight'};
    expect(matchesGasHandoff(handoff,bodyId)).toBe(true);
    const sim=createSimulation(card,site,createTestTrack(card),'probe');
    expect(sim.state.pressureBar).toBeCloseTo(1,10);
    expect(sim.state.depthM).toBeCloseTo(0,10);
    expect(descentComplete(handoff,bodyId,sim.state.pressureBar,sim.finished,false)).toBe(false);
    const profile=probeProfile(card.atmosphere!,envFor(card).gAt);
    // Advance the last physical sample via the actual 60 Hz engine.
    sim.time=profile.total-1/60;
    expect(sim.finished).toBe(false);
    const result=sim.advance(.05,1);
    expect(result.events.filter(e=>e.type==='finished')).toHaveLength(1);
    expect(sim.state.pressureBar).toBeCloseTo(20,6);
    expect(descentComplete(handoff,bodyId,sim.state.pressureBar,sim.finished,false)).toBe(true);
    expect(descentComplete(handoff,bodyId,sim.state.pressureBar,sim.finished,true)).toBe(false);
    expect(sim.advance(.05,1).events.filter(e=>e.type==='finished')).toHaveLength(0);
  });
  it.each(giants)('keeps every pressure cue and terminal signal at 1, 5, 20 and 100x for %s',bodyId=>{
    const card=getSurfaceCard(bodyId)!;
    const profile=probeProfile(card.atmosphere!,envFor(card).gAt);
    const arrival=[2,5,10,20].map(pressure=>{
      // Find the crossing in the unchanged atmosphere integrator; exercise
      // the actual fixed-step engine across it at each classroom time scale.
      let lo=0,hi=profile.total;
      for(let i=0;i<60;i++){
        const mid=(lo+hi)/2;
        if(profile.at(mid).pressureBar<pressure)lo=mid;else hi=mid;
      }
      return pressure===20?profile.total:hi;
    });
    for(const scale of [1,5,20,100]){
      const sim=createSimulation(card,card.sites[0],createTestTrack(card),'probe');
      const cues:number[]=[];
      let signals=0;
      for(const time of arrival){
        sim.time=Math.max(0,time-.02);
        const before=sim.state.pressureBar;
        const result=sim.advance(.05,scale);
        signals+=result.events.filter(e=>e.type==='finished').length;
        cues.push(...crossedPressure(before,sim.state.pressureBar));
      }
      expect(cues).toEqual([2,5,10,20]);
      expect(signals).toBe(1);
      expect(sim.state.pressureBar).toBeCloseTo(20,6);
      expect(sim.advance(.05,scale).events.filter(e=>e.type==='finished')).toHaveLength(0);
    }
  });
  it('does not link an unrelated body, absent handoff, invalid attempt, or non-finite pressure',()=>{
    const handoff:GasLandingHandoff={kind:'gas-probe',card:LANDING_CARDS.jupiter,sessionId:'unique',attempt:1};
    expect(matchesGasHandoff(handoff,'saturn')).toBe(false);
    expect(matchesGasHandoff({...handoff,attempt:0},'jupiter')).toBe(false);
    expect(descentComplete(undefined,'jupiter',20,true,false)).toBe(false);
    expect(descentComplete(handoff,'jupiter',Infinity,true,false)).toBe(false);
    expect(descentComplete(handoff,'jupiter',20,false,false)).toBe(false);
    expect(returnToOrigin('observation')).toBe('천체 관측으로 복귀');
  });
  it('reports all skipped pressure milestones in ascending order, once at an exact boundary',()=>{
    expect(crossedPressure(1,5)).toEqual([2,5]);
    expect(crossedPressure(5,20)).toEqual([10,20]);
    expect(crossedPressure(20,20)).toEqual([]);
    expect(crossedPressure(5,2)).toEqual([]);
    expect(crossedPressure(1,NaN)).toEqual([]);
  });
});
