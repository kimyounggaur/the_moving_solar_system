import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSceneClock, MIN_MS, END_MS, kstParts, moveCalendar, parseKst, jdTdb, tdbToUtcMs } from '../src/real-orbits/scene-clock.js';
import { stateAt } from '../src/real-orbits/ephemeris.js';
const sky = JSON.parse(readFileSync(new URL('../public/real-orbits/sky.json', import.meta.url)));
const a = Date.parse('2029-01-01T01:51:54+09:00');
function setup() {
  let wall = a, mono = 0;
  const c = createSceneClock({ nowUtcMs: () => wall, monotonicMs: () => mono });
  return {c, tick(ms){ wall += ms; mono += ms; }, jump(ms){ wall += ms; }};
}
test('C01. The same instant gives the same positions, including a cross-year eclipse', () => {
  const {c} = setup();
  const states = () => sky.planets.map(body => stateAt(body, jdTdb(c.read())));
  const initial = states();
  c.seek(a + 1e11);
  assert.notDeepEqual(states(), initial);
  c.seek(a);
  assert.deepEqual(states(), initial);
  assert.equal(new Date(c.read()).toISOString(), '2028-12-31T16:51:54.000Z');
  assert.equal(kstParts(c.read()).date, '2029-01-01');
  assert.ok(Math.abs(tdbToUtcMs(jdTdb(a))-a)<.1);
});
test('C02. Frame count never changes the clock', () => {
  for (const fps of [20,60]) {
    const {c,tick} = setup();
    c.play(86400*365);
    for(let i=0;i<fps;i++){ tick(1000/fps); c.read(); }
    assert.ok(Math.abs(c.read()-a-365*86400000)<100);
  }
});
test('C03–04. Real time follows the wall, hidden travel waits for explicit resume', () => {
  const {c,tick,jump} = setup();
  c.visibilityChanged(true); tick(60000); jump(-15000); c.visibilityChanged(false);
  assert.equal(c.read(), a+45000);
  c.play(60); tick(2000); c.visibilityChanged(true); tick(60000); c.visibilityChanged(false);
  assert.equal(c.read(), a+165000);
  assert.equal(c.snapshot().mode,'paused');
  c.visibilityChanged(true); tick(60000); c.visibilityChanged(false);
  assert.equal(c.read(), a+165000);
});
test('C05. Rebase exactly once, including speed changes while paused', () => {
  const {c,tick} = setup();
  c.play(3600); tick(1500); c.setRate(60); tick(500); c.pause(); c.pause();
  c.setRate(2); tick(1000); assert.equal(c.read(),a+5430000);
  c.play(); tick(50); assert.equal(c.read(),a+5430100);
  assert.throws(()=>c.setRate(Infinity)); assert.throws(()=>c.seek(NaN));
});
test('C06. KST months, leap days, invalid days and end of 2070', () => {
  const jan = parseKst('2024-01-31','01:51:54.120');
  assert.equal(moveCalendar(jan,'month',1),parseKst('2024-02-29','01:51:54.120'));
  assert.equal(moveCalendar(moveCalendar(jan,'month',1),'year',1),parseKst('2025-02-28','01:51:54.120'));
  assert.throws(()=>parseKst('2027-02-29','00:00'));
  const {c,tick} = setup();
  c.seek(MIN_MS-1); assert.equal(c.read(),MIN_MS);
  c.seek(END_MS-1000); assert.equal(c.read(),END_MS-1000);
  c.play(60); tick(1000); assert.equal(c.read(), END_MS-1);
  assert.ok(c.snapshot().atEnd); assert.equal(c.snapshot().mode,'paused');
});
test('C07. Go live clears acceleration and pause', () => {
  const {c,tick} = setup();
  c.seek(a+1e6); c.play(700); tick(1000); c.goLive();
  assert.equal(c.snapshot().mode,'live'); assert.equal(c.snapshot().rate,1);
  c.pause(); tick(1000); c.goLive(); assert.equal(c.read(),a+2000);
});

import { planetaryDirectionSample } from '../src/real-orbits/accuracy.js';
test('C08. Independent Horizons vectors measure angular separation rather than AU', () => {
  const result = planetaryDirectionSample(sky.planets, stateAt);
  assert.equal(result.count,24);
  assert.ok(result.maximum.degrees < .1 && result.maximum.degrees > 0);
  const near = planetaryDirectionSample([{reference:[[0,0,2,0]]}], () => ({x:3,y:0,z:0}));
  assert.equal(near.maximum.degrees,90);
});

test('3-b. Horizons audit records the sample span and heliocentric angular extrema in TDB', () => {
  const audit=planetaryDirectionSample(sky.planets,stateAt);
  assert.equal(audit.center,'Sun (10)');
  assert.equal(audit.frame,'Ecliptic of J2000.0');
  assert.equal(audit.timeScale,'TDB');
  assert.equal(audit.years.reduce((n,row)=>n+row.count,0),audit.count);
  assert.equal(Math.max(...audit.years.map(row=>row.maximum.degrees)),audit.maximum.degrees);
  if (sky.dataDate==='2026-12-13') {
    assert.deepEqual(audit.years.map(({year,count,maximum:m})=>[year,count,m.id,m.date]),[
      [2025,8,'earth','2025-12-13'],[2026,8,'venus','2026-12-13'],[2027,8,'earth','2027-12-13'],
    ]);
    assert.equal(audit.maximum.jd,2461387.5);
    assert.ok(Math.abs(audit.maximum.degrees-.0044021495474)<1e-10);
  }
  const opposite=planetaryDirectionSample([{reference:[[2461387.5,0,2,0]]}],()=>({x:0,y:-3,z:0}));
  assert.equal(opposite.maximum.degrees,180);
  assert.equal(planetaryDirectionSample([],stateAt).maximum,null);
});
