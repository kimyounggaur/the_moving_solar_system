import {describe,it,expect} from 'vitest';
import {SURFACE_CARDS,getSurfaceCard} from '../surface/cards';
import {LANDING,landingMethod,landingFacts,orbitSpeed,fuelShare,capsuleSpeed,chuteSpeed,dropFall,bounceSeries,entryCurve,probeSpeedAt} from '../surface/core/landing/model';
import {recommendedTools,finalKind,rehearse,type LandingTool} from '../surface/core/landing/plan';
import {createFinal,displayDuration,legsTouchdown} from '../surface/core/landing/final';
import {envFor} from '../surface/core/environment';
import {probeProfile} from '../surface/core/descent';
import {SOURCES} from './catalog';

const card=(id:string)=>getSurfaceCard(id)!;
const groups={retro:['mercury','moon','io','europa','ganymede','callisto','enceladus','pluto','charon'],aero:['earth','venus','mars','titan'],dock:['phobos','deimos'],probe:['jupiter','saturn','uranus','neptune']};
const destinations=SURFACE_CARDS.filter(c=>!['moon','venus'].includes(c.bodyId));

describe('probe landing method and reference facts',()=>{
  it('classifies all nineteen worlds with the four notebook groups',()=>{
    expect(SURFACE_CARDS).toHaveLength(19);
    for(const [method,ids] of Object.entries(groups)) expect(SURFACE_CARDS.filter(c=>landingMethod(c)===method).map(c=>c.bodyId).sort()).toEqual([...ids].sort());
  });
  it('chooses the expected six final types and recommended tools',()=>{
    expect(recommendedTools(card('mars'))).toEqual(['shield','chute','retro']);
    expect(recommendedTools(card('jupiter'))).toEqual(['shield','chute']);
    expect(recommendedTools(card('phobos'))).toEqual(['drop']);
    expect(recommendedTools(card('mercury'))).toEqual(['retro']);
    expect(['mercury','mars','earth','titan','phobos','jupiter'].map(id=>finalKind(card(id)))).toEqual(['legs','crane','chute','rotor','drop','probe']);
  });
  it('accepts recommended tools for all nineteen worlds (Moon/Venus comparison only)',()=>{
    for(const c of SURFACE_CARDS)expect(rehearse(c,recommendedTools(c)).ok,c.bodyId).toBe(true);
  });
  it('uses the low orbit and common-engine fuel assumptions',()=>{
    const expected=[65,45,47,39,49,45,6,26,14];
    groups.retro.forEach((id,i)=>expect(Math.round(100*fuelShare(orbitSpeed(card(id))))).toBeCloseTo(expected[i],0));
    expect(orbitSpeed(card('mercury'))).toBeCloseTo(3005.3,-1);
    expect(orbitSpeed(card('enceladus'))).toBeCloseTo(169.1,0);
  });
  it('calculates different heat shield and chute terminal speeds',()=>{
    expect(capsuleSpeed(card('mars'))).toBeCloseTo(430,0);
    expect(chuteSpeed(card('mars'))).toBeCloseTo(37.7,1);
    expect(chuteSpeed(card('earth'))).toBeCloseTo(7,5);
    expect(chuteSpeed(card('titan'))).toBeCloseTo(1.27,2);
    expect(chuteSpeed(card('mercury'))).toBeNull();
  });
  it('derives low-gravity fall times and six bounces',()=>{
    for(const [id,seconds,v,bounceSec] of [['phobos',117.72,.68,337],['deimos',180.8,.44,517]] as const){
      const g=envFor(card(id)).g,fall=dropFall(g),b=bounceSeries(g,fall.touchdownMs);
      expect(fall.seconds).toBeCloseTo(seconds,-1);expect(fall.touchdownMs).toBeCloseTo(v,2);
      expect(b.bounces).toHaveLength(6);expect(b.seconds).toBeCloseTo(bounceSec,-1);
    }
  });
  it('models Galileo-like entry, separating calculation and actual data',()=>{
    const c=card('jupiter'),curve=entryCurve(c);
    expect(curve.peakG).toBeCloseTo(243,-1);expect(curve.peakSeconds).toBeCloseTo(53,-1);
    expect(curve.chuteSeconds).toBeCloseTo(129,-1);expect(curve.chuteHeightM/1000).toBeCloseTo(63,-1);
    expect(c.landing?.record?.peakG).toBe(228);
    expect(landingFacts(c).startMs).toBe(47400);
  });
  it('matches existing 1-bar terminal velocity and pressure for all giant planets',()=>{
    for(const id of groups.probe){const c=card(id),profile=probeProfile(c.atmosphere!,envFor(c).gAt);
      expect(probeSpeedAt(c,0)).toBeCloseTo(profile.at(0).speed,8);
      expect(createFinal(c,'probe').finish().pressureBar).toBeCloseTo(1,8);
    }
  });
  it('marks observed entry speeds only on the three historical case studies',()=>{
    const recorded=SURFACE_CARDS.filter(c=>landingFacts(c).recorded);
    expect(recorded.map(c=>c.bodyId).sort()).toEqual(['jupiter','mars','titan']);
    for(const c of recorded){expect(c.landing?.record?.lines.length).toBeGreaterThanOrEqual(3);expect(SOURCES[c.landing!.record!.sourceId]).toBeDefined();}
    expect(landingFacts(card('mars')).startMs).toBeCloseTo(5416.67,2);
  });
});

describe('rehearsal order and feedback',()=>{
  it('rejects chute first on Mars and gas giant, without executing later tools',()=>{
    for(const id of ['mars','jupiter']){const r=rehearse(card(id),['chute','shield','retro']);expect(r.ok).toBe(false);expect(r.message).toContain('찢어');expect(r.steps.slice(1).every(s=>!s.heard)).toBe(true);}
  });
  it('rejects heat shield alone and shield+chute for Mars',()=>{
    for(const tools of [['shield'],['shield','chute']] as const){const r=rehearse(card('mars'),tools);expect(r.ok).toBe(false);expect(r.message).toContain('너무 빨라');}
  });
  it('reports the Mars atmosphere and propulsion contributions and expensive alternative',()=>{
    const standard=rehearse(card('mars'),recommendedTools(card('mars'))),alternative=rehearse(card('mars'),['shield','retro']);
    expect(standard.touchdownMs).toBe(.75);expect(standard.fuel).toBeCloseTo(.013,2);
    expect(standard.shares.shield).toBeCloseTo(.921,2);expect(standard.shares.chute).toBeCloseTo(.072,2);
    expect(alternative.ok).toBe(true);expect(alternative.expensive).toBe(true);expect(alternative.fuel).toBeCloseTo(.14,2);
  });
  it('does not grant benefit to a parachute or shield in vacuum',()=>{
    for(const id of ['mercury','moon']){
      const r=rehearse(card(id),['shield','chute']);expect(r.ok).toBe(false);expect(r.steps.every(s=>!s.heard)).toBe(true);
      expect(rehearse(card(id),['shield','retro']).ok).toBe(true);
    }
  });
  it('rejects fuel-hungry direct retro for Earth, Mars and Titan',()=>{
    for(const id of ['earth','mars','titan']){const r=rehearse(card(id),['retro']);expect(r.ok).toBe(false);expect(r.fuel).toBeGreaterThan(.8);expect(r.message).toContain('연료');}
  });
  it('does not confuse floating next to a small moon with descent',()=>{
    expect(rehearse(card('phobos'),['retro']).message).toContain('곁');
    expect(rehearse(card('mars'),['drop']).ok).toBe(false);
    expect(rehearse(card('mercury'),['drop']).ok).toBe(false);
  });
  it('models gentle or rough small-moon contact and escape after hard pushes',()=>{
    expect(rehearse(card('phobos'),['drop'],0).result).toBe('soft');
    expect(rehearse(card('phobos'),['drop'],5).result).toBe('rough');
    for(const [id,push] of [['phobos',20],['deimos',10]] as const){const r=rehearse(card(id),['drop'],push);expect(r.ok).toBe(false);expect(r.message).toContain('돌아오지');}
  });
  it('permits heat-shield-only atmospheric descent, with less observing time',()=>{
    const c=card('jupiter');expect(rehearse(c,['retro']).ok).toBe(false);
    expect(rehearse(c,['shield']).result).toBe('probe');
    expect(rehearse(c,['shield']).message).toContain('5배');
    expect(createFinal(c,'probe',{chute:false}).summary.seconds*5).toBeCloseTo(createFinal(c,'probe').summary.seconds,5);
  });
});

describe('last segment visual path and invariant record',()=>{
  it('runs the same fixed-step autonomous landing on nine airless worlds',()=>{
    const expected=[1.27,.8,.82,.78,.98,.81,.79,.86,.82];
    groups.retro.forEach((id,i)=>{const c=card(id),run=createFinal(c,'legs');expect(run.summary.touchdownMs).toBeCloseTo(expected[i],1);expect(legsTouchdown(c)).toBe(run.summary.touchdownMs);expect(run.summary.seconds).toBeGreaterThan(20);expect(run.summary.touchdownMs).toBeLessThan(2);});
    expect(createFinal(card('mercury'),'legs').summary.burnSeconds).toBeGreaterThan(createFinal(card('enceladus'),'legs').summary.burnSeconds);
  });
  it('extends the sky crane tether to 6.4 m then flies away after contact',()=>{
    const run=createFinal(card('mars'),'crane');expect(run.summary.seconds).toBeCloseTo(24.95,1);
    expect(run.at(17).ropeM).toBeCloseTo(LANDING.ropeM,5);expect(run.at(run.summary.seconds+1).phase).toBe('flyaway');
    expect(run.finish().heightM).toBe(0);expect(run.summary.touchdownMs).toBe(.75);
  });
  it('plays a real release and all rebound arcs before resting',()=>{
    const run=createFinal(card('phobos'),'drop');expect(run.at(1).phase).toBe('release');expect(run.at(3).phase).toBe('fall');
    expect(run.at(2+run.summary.fallSeconds+.1).speedMs).toBeLessThan(0);
    expect(run.finish().bounceIndex).toBe(6);expect(run.view.heightM).toBe(0);
  });
  it('opens probe chute and releases heat shield before reaching 1 bar',()=>{
    const run=createFinal(card('jupiter'),'probe');expect(run.at(1).chute).toBeCloseTo(.5);expect(run.at(10).shield).toBeGreaterThan(1);expect(run.at(15).shield).toBe(0);
    expect(run.summary.seconds).toBeCloseTo(653,-1);expect(run.finish().pressureBar).toBeCloseTo(1,6);
  });
  it('keeps all recommended scene visual durations between 15 and 40 s',()=>{
    for(const c of destinations) {const run=createFinal(c,finalKind(c));expect(displayDuration(finalKind(c),run.duration),c.bodyId).toBeGreaterThanOrEqual(15);expect(run.visualDuration,c.bodyId).toBeLessThanOrEqual(40);}
  });
  it('agrees with rehearsal results for every destination',()=>{
    for(const c of destinations){const result=rehearse(c,recommendedTools(c)),run=createFinal(c,result.final);expect(run.summary.touchdownMs,c.bodyId).toBeCloseTo(result.touchdownMs,8);}
  });
  it('matches skip, regular frame rates and irregular frames on seventeen worlds',()=>{
    for(const c of destinations){
      const kind=finalKind(c),skip=createFinal(c,kind),last=skip.finish();
      for(const dt of [1/120,1/60,1/30,.1,.25,1.37]) {
        const run=createFinal(c,kind);
        let n=0;
        while(!run.view.finished&&n++<10000)run.advanceVisual(dt);
        expect(run.view,c.bodyId).toEqual(last);expect(run.summary,c.bodyId).toEqual(skip.summary);
      }
    }
  });
});
