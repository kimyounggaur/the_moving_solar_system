import { describe, expect, it } from 'vitest';
import { MARS_MOONS_VERSION, MARS_SAME_SOL_VERSION, MARS_SOL_HOURS, MARS_SPIN_HOURS, marsMoonSample, moonComparisonMeasurement, moonEventTime, riseDirection, visibilityHours, synodicHours, sameSolHours, sameSolSample, marsLocalSolarTime, sameSolComparisonRecord, type MarsMoonComparison } from './marsMoons';
import { buildTransitShape, coveredFraction, phobosTransitOffset, transitEvents, SUN_RADIUS_ARCMIN } from './phobosTransit';

describe('Mars equatorial sky and orbit use one clock',()=>{
  it('calculates Phobos and Deimos visibility intervals',()=>{
    expect(visibilityHours('phobos')).toBeCloseTo(4.24,1);
    expect(visibilityHours('deimos')).toBeCloseTo(59.64,1);
  });
  it('Phobos rises west and Deimos rises east, despite prograde orbital motion',()=>{
    for(const moon of ['phobos','deimos'] as const){
      const rise=moonEventTime(moon,0,'rise');
      const set=moonEventTime(moon,0,'set');
      expect(marsMoonSample(moon,rise-.001).visible).toBe(false);
      expect(marsMoonSample(moon,rise+.001).visible).toBe(true);
      expect(marsMoonSample(moon,rise).direction).toBe(riseDirection(moon));
      expect(marsMoonSample(moon,0)).toMatchObject({altitude:90,direction:'zenith',visible:true});
      expect(marsMoonSample(moon,set+.001).visible).toBe(false);
      expect(marsMoonSample(moon,set).direction).not.toBe(riseDirection(moon));
      expect(marsMoonSample(moon,1).orbitAngle).toBeGreaterThan(0);
    }
    expect(riseDirection('phobos')).toBe('west');
    expect(riseDirection('deimos')).toBe('east');
  });
  it('finds the next event after an arbitrary time',()=>{
    for(const moon of ['phobos','deimos'] as const){
      const first=moonEventTime(moon,300,'rise',true);
      expect(first).toBeGreaterThan(300);
      expect(moonEventTime(moon,first,'rise',true)-first).toBeCloseTo(synodicHours(moon));
      expect(marsMoonSample(moon,first).altitude).toBeCloseTo(0);
    }
  });
  it('rejects a guessed direction, false rise event, or unsupported observation',()=>{
    const valid:MarsMoonComparison={
      kind:'rise-comparison',modelVersion:MARS_MOONS_VERSION,reason:'relative-speed',
      phobos:{moon:'phobos',prediction:'west',observed:'west',timeHours:moonEventTime('phobos',0,'rise')},
      deimos:{moon:'deimos',prediction:'east',observed:'east',timeHours:moonEventTime('deimos',0,'rise')},
    };
    expect(moonComparisonMeasurement(valid)?.values[1]).toBeCloseTo(59.64,1);
    expect(moonComparisonMeasurement({...valid,phobos:{...valid.phobos,prediction:'east'}})).toBeNull();
    expect(moonComparisonMeasurement({...valid,phobos:{...valid.phobos,timeHours:moonEventTime('phobos',0,'set')}})).toBeNull();
    expect(moonComparisonMeasurement({...valid,phobos:{...valid.phobos,timeHours:0}})).toBeNull();
  });
});

describe('Deimos same-local-solar-time samples',()=>{
  it('uses the mean solar day for samples but sidereal spin for the observer',()=>{
    expect(MARS_SOL_HOURS).toBe(24.6597);
    expect(MARS_SPIN_HOURS).toBe(24.6229);
    const expected=[90,14.4,-50.4,-70.2,-8.1,64.1];
    const visible=[true,true,false,false,false,true];
    for(let sol=0;sol<=5;sol++){
      const sample=sameSolSample('deimos',sol);
      expect(Math.abs(sample.altitude-expected[sol])).toBeLessThanOrEqual(.2);
      expect(sample.visible).toBe(visible[sol]);
      expect(sample.observerAngle).toBeCloseTo(sameSolHours(sol)*2*Math.PI/MARS_SPIN_HOURS,8);
      expect(marsLocalSolarTime(sameSolHours(sol))).toBe('20:00');
      expect(sameSolSample('phobos',sol).observerAngle).toBe(sample.observerAngle);
    }
    expect(sameSolSample('deimos',0).direction).toBe('zenith');
    expect(sameSolSample('deimos',1).direction).toBe('west');
    expect(sameSolSample('deimos',5).direction).toBe('east');
    // Hidden from the observer does not mean the moon's orbit stops.
    expect(sameSolSample('deimos',3).orbitAngle).toBeGreaterThan(sameSolSample('deimos',2).orbitAngle);
    expect(sameSolSample('deimos',4).orbitAngle).toBeGreaterThan(sameSolSample('deimos',3).orbitAngle);
  });
  it('keeps the mean local solar clock on the continuous timeline, including negative rise times',()=>{
    expect(marsLocalSolarTime(MARS_SOL_HOURS/6)).toBe('00:00');
    expect(marsLocalSolarTime(-MARS_SOL_HOURS/24)).toBe('19:00');
    expect(marsLocalSolarTime(moonEventTime('deimos',0,'rise'))).not.toBe('20:00');
    expect(Math.abs(visibilityHours('deimos')-59.64)).toBeLessThanOrEqual(.1);
  });
  it('records a prediction honestly even when wrong, with both moons and reproducible initial phase',()=>{
    for(const prediction of ['visible','hidden'] as const){
      const data=sameSolComparisonRecord(prediction);
      expect(data).toMatchObject({
        kind:'same-sol-comparison',modelVersion:MARS_SAME_SOL_VERSION,
        initialPhaseRadians:{phobos:0,deimos:0},observer:{latitudeDegrees:0,longitudeDegrees:0,horizon:'flat'},
        solIndex:2,localMeanSolarTime:'20:00',elapsedHours:49.3194,prediction,
        deimos:{moon:'deimos',visible:false},
      });
      expect(data.deimos.altitudeDegrees).toBeCloseTo(-50.4,0);
      const measurement=moonComparisonMeasurement(data);
      expect(measurement?.marsMoons).toEqual(data);
      expect(measurement?.scenario).toBe(MARS_SAME_SOL_VERSION);
      expect(measurement?.values).toEqual([data.phobos.altitudeDegrees,data.deimos.altitudeDegrees]);
    }
  });
  it('rejects altered initial conditions, false elapsed time, altitude, and visibility',()=>{
    const data=sameSolComparisonRecord('hidden');
    expect(moonComparisonMeasurement({...data,elapsedHours:24})).toBeNull();
    expect(moonComparisonMeasurement({...data,deimos:{...data.deimos,visible:true}})).toBeNull();
    expect(moonComparisonMeasurement({...data,deimos:{...data.deimos,altitudeDegrees:12}})).toBeNull();
    expect(moonComparisonMeasurement({...data,phobos:{...data.phobos,altitudeDegrees:0}})).toBeNull();
    expect(moonComparisonMeasurement({...data,elapsedHours:2*MARS_SPIN_HOURS})).toBeNull();
  });
});

describe('central Phobos transit uses actual native shape',()=>{
  const shape=buildTransitShape();
  const events=transitEvents(shape);
  it('uses real angular diameter and partial occultation',()=>{
    expect(SUN_RADIUS_ARCMIN*2).toBeCloseTo(21,0);
    expect(shape.width).toBeGreaterThan(10);
    expect(shape.width).toBeLessThan(15);
    expect(shape.height).toBeGreaterThan(8);
    expect(shape.rows.length).toBeGreaterThan(100);
    expect(coveredFraction(shape,events.maximum)).toBeCloseTo(events.maxCoveredFraction,7);
    expect(events.maxCoveredFraction).toBeGreaterThan(.15);
    expect(events.maxCoveredFraction).toBeLessThan(.6);
  });
  it('gets contacts from overlap rather than fixed offsets',()=>{
    expect(events.last-events.first).toBeGreaterThanOrEqual(25);
    expect(events.last-events.first).toBeLessThanOrEqual(40);
    expect(coveredFraction(shape,events.first-.1)).toBe(0);
    expect(coveredFraction(shape,events.first+.1)).toBeGreaterThan(0);
    expect(coveredFraction(shape,events.last+.1)).toBe(0);
    expect(coveredFraction(shape,events.last-.1)).toBeGreaterThan(0);
    expect(phobosTransitOffset(1)).toBeGreaterThan(phobosTransitOffset(0));
    expect(phobosTransitOffset(-1)).toBeLessThan(phobosTransitOffset(0));
    expect(phobosTransitOffset(0)).toBe(0);
  });
});
