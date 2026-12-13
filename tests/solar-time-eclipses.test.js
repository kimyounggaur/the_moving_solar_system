import assert from 'node:assert/strict';
import test from 'node:test';
import * as A from 'astronomy-engine';
import { newMoons2027, solarCone, lunarCone, eclipseInfo, eclipseContact, earthShadowShader } from '../src/real-orbits/eclipse-geometry.js';
import { earthMoonAt } from '../src/real-orbits/earth-moon.js';
import { earthAxes } from '../src/real-orbits/earth-today.js';

const sample = iso => earthMoonAt(A,Date.parse(iso));
const near = (actual,expected,tol) => assert.ok(Math.abs(actual-expected)<=tol,actual+' vs '+expected);

test('2027 KST has 13 new moons, two central eclipses and two September dates',() => {
  const events = [
    {kind:'solar',id:'a',peakUtcSec:Date.parse('2027-02-06T15:59Z')/1000,subtype:'annular',seoul:{visibility:'none'}},
    {kind:'solar',id:'b',peakUtcSec:Date.parse('2027-08-02T10:06Z')/1000,subtype:'total',seoul:{visibility:'none'}},
  ];
  const data = newMoons2027(A,events);
  const expected=[20300,1900,16400,28900,32600,27800,16200,900,14800,27300,33000,29300,16300];
  assert.equal(data.length,13);
  for (const [i,row] of data.entries()) near(row.axisMissKm,expected[i],200);
  assert.deepEqual(data.filter(x=>x.axisMissKm<x.earthRadiusKm).map(x=>x.globalKind),['annular','total']);
  assert.equal(data.filter(x=>new Date(x.utcMs+32400000).getUTCMonth()===8).length,2);
  assert.ok(data[1].newMoonUtc !== events[0].peakUtcSec*1000);
  assert.equal(data[7].localVisibility,'none');
});

test('solar shadow has a real surface centre, partial eclipses do not fake one', () => {
  const total = sample('2027-08-02T10:06:34Z');
  const axes = earthAxes(A,total,'sun');
  const cone = solarCone(A,total,axes);
  near(cone.center.lat,25.49,.4);
  near(cone.center.lon,33.19,.4);
  assert.ok(cone.coreKm>0);
  const ring = sample('2027-02-06T15:59Z');
  assert.ok(solarCone(A,ring,earthAxes(A,ring,'sun')).coreKm<0);
  const partial = sample('2029-01-14T17:12Z');
  const shadow = solarCone(A,partial,earthAxes(A,partial,'sun'));
  assert.ok(shadow.hits && !shadow.center);
  assert.equal(earthShadowShader(shadow)({x:0,y:0,z:-1}),1);
  assert.equal(solarCone(A,total,axes).axisMissKm,cone.axisMissKm);
});

test('lunar eclipses, visual model and KST contact intervals are separate calculations', () => {
  const total = sample('2029-01-01T01:51:54+09:00');
  const cone = lunarCone(total);
  assert.ok(cone.axisMissKm+1737.4 < cone.coreKm);
  assert.equal(lunarCone(sample('2026-12-10T08:48Z')).hits,false);
  const solar = {id:'z',kind:'solar',subtype:'total',peakUtcSec:Date.parse('2035-09-02T01:00Z')/1000,
    seoul:{subtype:'partial',visibility:'peak',obscuration01:.96466,peakUtcSec:Date.parse('2035-09-02T00:45:53Z')/1000,
      contactsUtcSec:[Date.parse('2035-09-02T08:30+09:00')/1000,Date.parse('2035-09-02T11:09+09:00')/1000]}};
  assert.match(eclipseInfo(solar),/96.5%/);
  assert.match(eclipseInfo(solar),/부분일식/);
  assert.match(eclipseInfo(solar),/개기일식/);
  assert.equal(eclipseContact(solar,solar.seoul.peakUtcSec*1000),true);
  assert.equal(eclipseContact(solar,solar.seoul.peakUtcSec*1000+86400000),false);
});
