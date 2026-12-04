import {describe,it,expect} from 'vitest';
import {BODY_BY_ID,DEFAULT_SETTINGS,SOURCES} from './catalog';
import {measure,availability} from './instruments';
import {createStaticController} from './staticController';
import {heatCardRows, INNER_HEAT_SITES, INNER_HEAT_MISSION, innerPlanetThermalRecord, venusHeatEvidence} from './innerPlanetThermal';
import {missionEvidence,validateMission} from './missions';
import {JOURNAL_LABELS as T} from './journal-texts';
import type {Observation} from './types';

function fixture(bodyId:'mercury'|'venus',featureId:'day'|'night'):Observation {
  const flight=createStaticController(()=>{});
  flight.setTarget(bodyId); flight.setInstrument('thermal',DEFAULT_SETTINGS); flight.approach(featureId);
  const world=flight.sample();
  expect(availability('thermal',world).ok).toBe(true);
  const measurement=measure('thermal',world,DEFAULT_SETTINGS);
  flight.dispose();
  return {id:bodyId+'-'+featureId,bodyId,featureId,instrument:'thermal',createdAt:'2026-12-04T00:00:00.000Z',measurement,evidenceIds:measurement.sourceIds,world,settings:DEFAULT_SETTINGS};
}

describe('Mercury–Venus thermal lesson',()=>{
  it('matches the exact W41 table in all three stages, using unrounded Kelvin for Celsius conversion',()=>{
    expect(heatCardRows(1).map(r=>[r.kelvin,r.celsius])).toEqual([[447,174],[327,54],[278,5]]);
    expect(heatCardRows(2).map(r=>[r.kelvin,r.celsius])).toEqual([[440,166],[227,-47],[254,-19]]);
    expect(heatCardRows(3).map(r=>[r.kelvin,r.celsius])).toEqual([[440,167],[737,464],[288,15]]);
    expect(heatCardRows(3)[0].range).toEqual({nightK:93,dayK:703,nightC:-180,dayC:430});
    expect(heatCardRows(2)[1].barLength).toBeLessThan(heatCardRows(2)[0].barLength);
    expect(heatCardRows(2)[1].barLength).toBeLessThan(heatCardRows(2)[2].barLength);
    expect(heatCardRows(3)[1].barLength).toBeGreaterThan(heatCardRows(3)[0].barLength);
    expect(heatCardRows(3)[1].barLength).toBeGreaterThan(heatCardRows(3)[2].barLength);
    for(const row of heatCardRows(3))expect(row.barLength).toBe(row.kelvin/800);
  });
  it('supports Venus thermal day/night and registers all three comparison-card sources',()=>{
    expect(BODY_BY_ID.venus.instruments).toEqual(['optical','radar','thermal']);
    expect(BODY_BY_ID.venus.features.map(f=>f.id)).toEqual(expect.arrayContaining(['radar','radar_reverse','day','night']));
    for(const id of ['nssdc-mercury','nssdc-venus','nssdc-earth','venus-nightside-glow'])expect(SOURCES[id]).toBeDefined();
  });
  it('records the four valid static observations with the same relative legend',()=>{
    const records=INNER_HEAT_SITES.map(site=>fixture(site.bodyId,site.featureId));
    expect(records.map(r=>r.measurement.values[0])).toEqual([.92,.10,.95,.95]);
    expect(records.map(r=>innerPlanetThermalRecord(r)?.siteId)).toEqual(INNER_HEAT_SITES.map(s=>s.siteId));
    for(const r of records)expect(r.measurement).toMatchObject({kind:'education_model',scenario:'thermal-relative-v1',range:[0,1],quality:'valid',unit:'상대 열 신호'});
    expect(records[3].measurement.sourceIds).toEqual(['venus-facts','venus-nightside-glow','nssdc-venus']);
  });
  it('checks pair, legend, and signal in the specified order and accepts either record order',()=>{
    const md=fixture('mercury','day'),mn=fixture('mercury','night'),vd=fixture('venus','day'),vn=fixture('venus','night');
    for(const [a,b] of [[md,vn],[vn,md]])expect(venusHeatEvidence(a,b)).toBeNull();
    for(const [a,b] of [[md,mn],[md,vd],[mn,vn],[vd,vn]])expect(venusHeatEvidence(a,b)).toBe(T.heatPair);
    for(const partial of [{range:[0,2]},{unit:'°C'}] as const){
      expect(venusHeatEvidence(md,{...vn,measurement:{...vn.measurement,...partial}} as Observation)).toBe(T.ioRange);
    }
    for(const partial of [{values:[.92]},{quality:'missing'},{quality:'saturated'},{values:[null]},{values:[NaN]},{kind:'public_observation'}] as const) {
      expect(venusHeatEvidence(md,{...vn,measurement:{...vn.measurement,...partial}} as Observation)).toBe(T.heatSignal);
    }
  });
  it('integrates the evidence and provides the exact conclusion and wrong-answer guidance',()=>{
    const md=fixture('mercury','day'),vn=fixture('venus','night');
    expect(missionEvidence(INNER_HEAT_MISSION,[md,vn]).ok).toBe(true);
    expect(validateMission(INNER_HEAT_MISSION,[md,vn],0).reason).toBe(T.venusHeatReviewDistance);
    expect(validateMission(INNER_HEAT_MISSION,[md,vn],2).reason).toBe(T.venusHeatReviewAbsorb);
    expect(validateMission(INNER_HEAT_MISSION,[md,vn],1)).toMatchObject({ok:true,reason:T.submitted+' '+T.venusHeatInsight});
  });
});
