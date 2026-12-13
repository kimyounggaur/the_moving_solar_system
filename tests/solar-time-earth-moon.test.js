import test from 'node:test';
import assert from 'node:assert/strict';
import * as astro from 'astronomy-engine';
import { earthMoonAt, toSceneKm, EARTH_RADIUS_KM, lunarDisc } from '../src/real-orbits/earth-moon.js';

const utc = Date.parse('2026-12-10T17:48:00+09:00');
const near = (actual, expected, tolerance) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + ' vs ' + expected);

test('Earth–Moon snapshot is geocentric and recovers EMB without a second offset', () => {
  const emb = {x:-.25,y:.98,z:.001};
  const a = earthMoonAt(astro, utc, emb);
  near(a.distanceKm,406102,5);
  near(a.diameters,31.87,.01);
  near(a.litFraction,.0171,.0001);
  for (const k of ['x','y','z']) {
    near((81.30056 * a.earthAu[k]+a.moonAu[k])/82.30056,emb[k],1e-14);
    near(a.moonAu[k] - a.earthAu[k],a.offsetAu[k],1e-14);
  }
  near(Math.hypot(...Object.values(toSceneKm(a.offsetAu))),a.distanceKm,1e-6);
  assert.equal(EARTH_RADIUS_KM,6371);
  assert.deepEqual(a,earthMoonAt(astro,utc,emb));
});

test('projected phase is drawn from real illumination and preserves orientation', () => {
  for (const angle of [0,90,180,270]) {
    const t = astro.SearchMoonPhase(angle,new Date(utc),31);
    const state = earthMoonAt(astro,t.date.getTime());
    const light = lunarDisc(state);
    near(Math.hypot(light.x,light.y,light.z),1,1e-9);
    near((light.z+1)/2,state.litFraction,1e-10);
    if (angle === 90) assert.ok(light.x > 0);
    if (angle === 270) assert.ok(light.x < 0);
  }
});

import { createSeoulObserver, greenwichMeanDeg, earthAxes, groundPoint, SEOUL } from '../src/real-orbits/earth-today.js';

test('Seoul sunrise and sunset use the KST calendar and geometric altitude', () => {
  const observe = createSeoulObserver(astro);
  for (const [date,minutes] of [['2026-12-10',578.1],['2026-12-22',574.06],['2027-03-21',728.98],['2027-06-21',885.65]]) {
    const day = Date.parse(date + 'T00:00:00+09:00');
    const a = observe(day);
    assert.ok(a.riseMs < a.setMs && a.riseMs > day && a.setMs < day+86400000);
    near(a.minutes,minutes,.04);
    assert.equal(a.state,'밤');
    assert.equal(observe(day+12*3600000).state,'낮');
    assert.equal(observe(a.riseMs).state,'일출');
  }
  for (const time of ['07:35','17:13']) {
    near(observe(Date.parse('2026-12-10T'+time+':00+09:00')).altitudeDeg,-.8,.5);
  }
});

test('mean sidereal angle, eastward motion and true Earth-fixed Seoul pin', () => {
  for (const year of [1980,2026,2070]) {
    const ms = Date.UTC(year,0,1,0,0);
    const jd = ms/86400000+2440587.5;
    const T = (jd-2451545)/36525;
    const ref = (280.46061837 + 360.98564736629*(jd-2451545)+.000387933*T*T-T*T*T/38710000)%360;
    near(greenwichMeanDeg(ms),(ref+360)%360,.003);
    const axes=earthAxes(astro,earthMoonAt(astro,ms),'seoul');
    const marker=groundPoint(axes,SEOUL);
    near(marker.x,0,1e-9);
    near(marker.y,Math.sin(37.57*Math.PI/180),1e-9);
    assert.ok(marker.z>0);
    assert.ok(groundPoint(axes,{lat:0,lon:179}).x > 0);
    assert.ok(groundPoint(axes,{lat:0,lon:-53.02}).z < 0);
  }
});
