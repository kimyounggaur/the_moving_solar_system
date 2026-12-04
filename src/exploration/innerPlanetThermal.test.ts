import {describe,it,expect} from 'vitest';
import {BODY_BY_ID,DEFAULT_SETTINGS,SOURCES} from './catalog';
import {measure,thermalSignal,availability} from './instruments';
import {createStaticController} from './staticController';
import {INNER_HEAT_SITES,INNER_HEAT_MISSION,temperatureComparison,equilibriumTemperatureK,innerPlanetThermalRecord} from './innerPlanetThermal';
import {missionEvidence,validateMission} from './missions';
import {JOURNAL_LABELS as T} from './journal-texts';
import {recommendedActivity} from './activity-routing';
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
  it('matches the design table in all three stages, including the Earth control',()=>{
    expect(temperatureComparison(0).map(r=>r.temperatureK)).toEqual([448,328,279]);
    expect(temperatureComparison(1).map(r=>r.temperatureK)).toEqual([440,227,254]);
    expect(temperatureComparison(2).map(r=>r.temperatureK)).toEqual([440,737,288]);
    expect(temperatureComparison(2).map(r=>r.greenhouseK)).toEqual([0,510,34]);
    expect(temperatureComparison(2)[0].surfaceRangeK).toEqual([93,703]);
    expect(temperatureComparison(2).map(r=>r.celsius)).toEqual([167,464,15]);
    expect(temperatureComparison(1).map(r=>r.celsius)).toEqual([167,-46,-19]);
  });
  it('agrees within 2 K of the reference blackbody temperatures and rejects invalid inputs',()=>{
    for(const row of temperatureComparison(1)) {
      expect(Math.abs(row.withReflectionK-row.temperatureK)).toBeLessThan(2);
      expect(row.withReflectionK).toBeLessThan(row.distanceOnlyK);
    }
    for(const [r,a] of [[0,.2],[-1,.2],[NaN,.2],[1,1.5],[1,-.1],[1,NaN]])expect(equilibriumTemperatureK(r,a)).toBeNull();
  });
  it('supports Venus thermal day/night without discarding radar or existing recommended routes',()=>{
    expect(BODY_BY_ID.venus.instruments).toEqual(['optical','radar','thermal']);
    expect(BODY_BY_ID.venus.features.map(f=>f.id)).toEqual(expect.arrayContaining(['radar','radar_reverse','day','night']));
    expect(recommendedActivity('mercury')).toMatchObject({instrument:'thermal',featureId:'day'});
    expect(recommendedActivity('venus')).not.toBeNull();
    expect(SOURCES['venus-facts']).toBeDefined();
    expect(thermalSignal('venus','day',1)).toBe(.95);
    expect(thermalSignal('venus','night',-1)).toBe(.95);
    expect(thermalSignal('venus','radar',1)).toBeNull();
    expect(thermalSignal('venus','day',NaN)).toBeNull();
  });
  it('records the four valid static observations on a common relative scale',()=>{
    const records=INNER_HEAT_SITES.map(site=>fixture(site.bodyId,site.featureId));
    expect(records.map(r=>r.measurement.values[0])).toEqual([.92,.10,.95,.95]);
    expect(records.map(r=>innerPlanetThermalRecord(r)?.siteId)).toEqual(INNER_HEAT_SITES.map(s=>s.siteId));
    for(const r of records) {
      expect(r.measurement).toMatchObject({kind:'education_model',scenario:'thermal-relative-v1',range:[0,1],quality:'valid'});
      expect(r.measurement.unit).toBe('상대 열 신호');
    }
  });
  it('accepts only valid Mercury day + Venus night evidence and the correct conclusion',()=>{
    const md=fixture('mercury','day'),mn=fixture('mercury','night'),vd=fixture('venus','day'),vn=fixture('venus','night');
    for(const pair of [[md,vn],[vn,md]])expect(missionEvidence(INNER_HEAT_MISSION,pair).ok).toBe(true);
    for(const pair of [[md,mn],[md,vd],[mn,vn],[vd,vn],[md,md]])expect(missionEvidence(INNER_HEAT_MISSION,pair).ok).toBe(false);
    for(const partial of [{values:[.92]},{unit:'°C'},{range:[0,2]},{quality:'missing'},{quality:'saturated'},{values:[null]},{values:[NaN]},{kind:'public_observation'}] as const) {
      const forged={...vn,measurement:{...vn.measurement,...partial}} as Observation;
      expect(missionEvidence(INNER_HEAT_MISSION,[md,forged]).ok).toBe(false);
    }
    expect(validateMission(INNER_HEAT_MISSION,[md,vn],0).reason).toBe(T.innerThermalReviewDistance);
    expect(validateMission(INNER_HEAT_MISSION,[md,vn],2).reason).toBe(T.innerThermalReviewAlbedo);
    expect(validateMission(INNER_HEAT_MISSION,[md,vn],1).ok).toBe(true);
  });
});
