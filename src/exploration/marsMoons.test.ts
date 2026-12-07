import { describe, expect, it } from 'vitest';
import { MARS_MOONS_VERSION, marsMoonSample, moonComparisonMeasurement, moonEventTime, riseDirection, visibilityHours, synodicHours, type MarsMoonComparison } from './marsMoons';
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
