import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createModelClock, planetComparison, C_KM_S, flightSeparation, lightSeconds, pulseAt, interceptSeconds, arrivalPlan, cardDistance, enlargement } from '../src/real-orbits/light-pulse.js';
import { julianDate, AU_KM } from '../src/real-orbits/orbit-core.js';
import { jdTdb, parseKst } from '../src/real-orbits/scene-clock.js';
import { stateAt } from '../src/real-orbits/ephemeris.js';
import { BODIES } from '../src/data.js';
const {planets} = JSON.parse(readFileSync(new URL('../public/real-orbits/sky.json', import.meta.url)));
const jd = julianDate(Date.parse('2026-12-10T08:48:00Z'));
const expected = [219.561,358.741,491.458,814.132,2659.343,4697.252,9694.807,14908.745];
const origin = {x:0,y:0,z:0};
const near = (a,b,e=1e-6) => assert.ok(Math.abs(a-b) <= e, a+' vs '+b);

test('propagation reaches moving targets at the reference instant and obeys ephemeris bounds', () => {
  const solution = arrivalPlan({planets,jd,maxSeconds:18000});
  assert.equal(solution.length,8);
  solution.forEach(({id, seconds},i) => {
    near(seconds, expected[i], 2);
    const target = planets.find(p=>p.id===id);
    near(seconds, lightSeconds(stateAt(target,jd+seconds/86400).r),.01);
  });
  const end = arrivalPlan({planets,jd,maxSeconds:500});
  assert.deepEqual(end.map(e=>e.id), ['mercury','venus','earth']);
  assert.equal(arrivalPlan({planets,jd,maxSeconds:0}).length,0);
});

test('emitter is stationary at emission, positive root follows the moving receiver', () => {
  const speed = C_KM_S/AU_KM;
  const emitter = {x:1,y:0,z:0};
  const t = interceptSeconds(emitter, seconds => ({x:2+.1*speed*seconds,y:0,z:0}),1000);
  near(t,1/(.9*speed),.01);
  assert.equal(interceptSeconds(origin,()=>({x:1,y:0,z:0}),200),null);
});

test('arrival notifications are ordered, never replayed on pause, at 20/60 fps or after a large jump', () => {
  const plan=arrivalPlan();
  near(plan.find(p=>p.id==='earth').seconds,499.004784,.0001);
  for (const step of [1000/20,1000/60,15000]) {
    let before=0, notified=[];
    while (before<16000) {
      notified.push(...pulseAt(plan,before,before+step).crossed.map(e=>e.id));
      before+=step;
      assert.equal(pulseAt(plan,before,before).crossed.length,0);
    }
    assert.deepEqual(notified,plan.map(e=>e.id));
  }
  near(pulseAt(plan,0,200).au,2*pulseAt(plan,0,100).au);
});

test('two distinct heliocentric endpoints must be inverted separately', () => {
  near(flightSeparation({x:5.25,y:0,z:0},{x:6.75,y:0,z:0}),.52);
  near(flightSeparation({x:5.25,y:0,z:0},{x:0,y:0,z:6.75}),Math.hypot(1,1.52));
  near(flightSeparation(origin,{x:19,y:0,z:0}),30.1);
  assert.equal(flightSeparation({x:NaN,y:0,z:0},origin),null);
});

test('real cards use Earth as origin except for Earth itself and live model scales use the drawn geometry', () => {
  const states = planets.map(p=>({id:p.id,state:stateAt(p,jd)}));
  for(const [id,t] of [['earth',491.46],['mars',546.74],['jupiter',2441.15]]) {
    const d = cardDistance(states,id);
    assert.equal(d.origin,id==='earth'?'태양':'지구');
    near(lightSeconds(d.au),t,2);
  }
  const earth=BODIES.find(p=>p.id==='earth');
  near(enlargement(earth),560,5);
  near(enlargement(BODIES.find(p=>p.id==='sun')),61,1);
  assert.equal(enlargement(BODIES.find(p=>p.id==='moon')),null);
  assert.equal(enlargement({...earth,R:2}),enlargement(earth)*2);
});

test('model demonstration rebases on a new rate, pause, visibility loss and restart', () => {
  let now = 900;
  const clock = createModelClock(() => now);
  clock.seek(0);
  clock.play(100);
  now += 500;
  assert.equal(clock.snapshot().utcMs,50000);
  clock.play(1000);
  now += 1500;
  assert.equal(clock.snapshot().utcMs,1550000);
  clock.pause();
  now += 60000;
  assert.deepEqual(clock.snapshot(),{utcMs:1550000,mode:'paused'});
  clock.seek(0);
  assert.equal(clock.snapshot().utcMs,0);
});

test('Earth comparisons use real spin periods, retrograde labels and giant reference level', () => {
  assert.match(planetComparison('mars'),/지름 0.53배 · 중력 0.38배 · 자전 24시간 37분/);
  assert.match(planetComparison('jupiter'),/1기압/);
  assert.match(planetComparison('venus'),/역행/);
  assert.equal(planetComparison('unavailable'),null);
});


test('the integrated TDB clock agrees with V6 and cannot overrun the final Korean calendar day', () => {
  const timestamp = parseKst('2026-12-10','17:48');
  const plan = arrivalPlan({planets,jd:jdTdb(timestamp)});
  assert.equal(plan.length,8);
  plan.forEach(({seconds},i) => near(seconds,expected[i],2));
  const last = parseKst('2071-01-01') - 1;
  const start = parseKst('2070-12-31','23:59:59');
  assert.equal(arrivalPlan({planets,jd:jdTdb(start),maxSeconds:(last-start)/1000}).length,0);
});
