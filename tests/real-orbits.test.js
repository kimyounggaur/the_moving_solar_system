import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BODIES, K } from '../src/data.js';
import { AU_KM, MU, heliocentric, julianDate, prepare } from '../src/real-orbits/orbit-core.js';
import { nearestSet, stateAt, validateSky } from '../src/real-orbits/ephemeris.js';
import { ANCHOR_AU, scaledDistance, toScene } from '../src/real-orbits/distance-ruler.js';
import { activity, dustParticle, dustTail, ionEnd, orbitPoints } from '../src/real-orbits/comet-look.js';
import { MAX_JD, MIN_JD, dateJD, isVisible, isoDate, recentOpacity, shiftDate, todayJD } from '../src/real-orbits/calendar.js';
import { accuracy, estimateError, grade } from '../src/real-orbits/accuracy.js';

const sky = validateSky(JSON.parse(readFileSync(new URL('../public/real-orbits/sky.json', import.meta.url))));
const body = id => sky.featured.find(b => b.id === id) || sky.planets.find(b => b.id === id);
const distance = (a, b) => Math.hypot(a.x-b.x, a.y-b.y, a.z-b.z);
const close = (x, expected, delta) => assert.ok(Math.abs(x - expected) <= delta, x + ' vs ' + expected);
const reference = dateJD('2026-12-10');

// JPL Horizons 2026-12-13, independent ELEMENTS and VECTORS responses,
// center 500@10, J2000 ecliptic, time scale TDB. Keep this sample fixed
// across future catalog refreshes, which may revise historical solutions.
test('Halley, 3I/ATLAS and the Earth–Moon barycentre reproduce JPL position and velocity', () => {
  const examples = [
    [[2446612.5, .5871333228163065, .9672893301840836, 162.2430112085989,
      58.86243409516686, 111.8706444017883, 2446470.959421401],
     [-2.387170003205220, -.2027054712628976, -.6207564729262377,
      -.01274625200838222, .006293321084475598, -.004535875213471646]],
    [[2458665.5, 1.345061946264688, 6.093867178944747, 175.123118829086,
      322.2148151937311, 128.1605346216242, 2460978.529607852],
     [29.8853445256627, -72.39743143907955, 3.319593164867818,
      -.01342775424575104, .03075723773376479, -.001372060959893304]],
    [[2451726.5, .9832679419508935, .01672471314989324, .0001251147733740226,
      161.9876802504932, 301.0136020077829, 2451547.578377321],
     [.1672692875828322, -1.002829948109313, .000001969573977486481,
      .01668978348730813, .002765840256866846, -1.70132074958185e-8], 2.9591310798525883e-4],
  ];
  for (const [el, vector, mu] of examples) {
    const state = stateAt({sets:[el], mu}, el[0]);
    ['x','y','z','vx','vy','vz'].forEach((axis, i) => close(state[axis], vector[i], i < 3 ? 1e-9 : 1e-11));
  }
});

test('The same propagator matches independent eccentric anomaly, Barker and hyperbolic solutions', () => {
  const q = .83;
  for (const e of [0, .75, 1, 1.25, 6.1]) {
    const orbit = prepare([0, q, e, 0, 0, 0, 0]);
    for (const a of [-2.7, -.05, 0, .31, 1.6]) {
      const axis = q / Math.abs(1-e);
      let time, x, y;
      if (e < 1) {
        time = (a - e * Math.sin(a)) * Math.sqrt(axis**3 / MU);
        x = axis * (Math.cos(a) - e);
        y = axis * Math.sqrt(1 - e*e) * Math.sin(a);
      } else if (e === 1) {
        time = (a + a**3/3) * Math.sqrt(2 * q**3 / MU);
        x = q * (1 - a*a);
        y = 2 * q * a;
      } else {
        time = (e * Math.sinh(a) - a) * Math.sqrt(axis**3 / MU);
        x = axis * (e - Math.cosh(a));
        y = axis * Math.sqrt(e*e - 1) * Math.sinh(a);
      }
      const state = heliocentric(orbit, time);
      close(state.x, x, 1e-12);
      close(state.y, y, 1e-12);
      close(state.speed, Math.sqrt(MU * (2 / state.r - (1-e) / q)) * AU_KM / 86400, 1e-10);
      if (e > 0 && time !== 0) assert.equal(state.inbound, time < 0);
    }
  }
});

test('No spurious period subtraction close to a parabola, for inbound or outbound motion', () => {
  for (const day of [-3652, -2.5, .7, 8000]) {
    const at = e => heliocentric(prepare([0, .1, e, 157, 102, 290, 0]), day);
    for (const e of [1 - 1e-13, 1 + 1e-13]) assert.ok(distance(at(e), at(1)) < 1e-8);
  }
});

test('Retrograde orbits retain their sign, repeat, and keep velocity tangent to the path', () => {
  const orbit = prepare([0, .57, .968, 162.2, 58, 111, 0]);
  const t = 54.25;
  const a = heliocentric(orbit, t), b = heliocentric(orbit, t + orbit.period * 12);
  assert.ok(distance(a,b) < 1e-10);
  assert.ok(a.x * a.vy < a.y * a.vx);
  const left = heliocentric(orbit, t - .001), right = heliocentric(orbit, t + .001);
  for (const axis of 'xyz') close(a['v' + axis], (right[axis] - left[axis]) / .002, 1e-10);
});

test('Interpolation uses states on the same date and crosses an epoch continuously', () => {
  const sets = [1, 2, 3].map(i => [100*i, i*.8, .1, 0, i===1 ? 359 : 1, 0, 100*i]);
  const b = { sets };
  for (const el of sets) {
    const t = el[0];
    assert.deepEqual(stateAt(b,t), heliocentric(prepare(el), t));
    assert.ok(distance(stateAt(b,t-1e-6),stateAt(b,t+1e-6)) < 1e-6);
  }
  assert.equal(nearestSet(b, 151), sets[1]);
  const a = heliocentric(prepare(sets[0]), 125), c = heliocentric(prepare(sets[1]), 125);
  for (const axis of 'xyz') close(stateAt(b,125)[axis], .75*a[axis]+.25*c[axis], 1e-12);
  assert.deepEqual(stateAt(b, 0), heliocentric(prepare(sets[0]),0));
  assert.deepEqual(stateAt(b, 310), heliocentric(prepare(sets[2]),310));
});

test('Sun, planet and Pluto anchors coincide with the model, and the ruler always increases', () => {
  const ids = ['sun','mercury','venus','earth','mars','jupiter','saturn','uranus','neptune','pluto'];
  ANCHOR_AU.forEach((au,i) => {
    const b = BODIES.find(b => b.id === ids[i]);
    assert.equal(scaledDistance(au), (b.orbitD ?? b.R) * K);
  });
  let last = 0;
  for (let r=.001; r<400; r*=1.001) {
    const u = scaledDistance(r);
    assert.ok(u > last);
    last = u;
  }
  close(scaledDistance(400) - scaledDistance(200), 200 * 5/8.9, 1e-11);
  close(scaledDistance(0), 0, 0);
});

test('The ion tail stays anti-solar across units and the ecliptic north points up', () => {
  const current = stateAt(body('2P'), reference);
  const a = toScene(current), b = toScene(ionEnd(current));
  const factor = Math.hypot(b.x,b.y,b.z) / Math.hypot(a.x,a.y,a.z);
  assert.ok(factor > 1);
  for (const axis of 'xyz') close(a[axis] * factor, b[axis], 1e-12);
  assert.equal(toScene({x:0,y:0,z:1}).y, 5.25);
  assert.equal(toScene({x:0,y:1,z:0}).z, -5.25);
  assert.deepEqual([.5, 1, 2, 3, 4].map(activity), [1, 1, .5, 0, 0]);
});

test('Dust released by Sun–Gao 30 days before 2026-12-10 is about 0.174 AU from its nucleus', () => {
  const comet = body('C/2026 W1');
  const start = stateAt(comet, reference-30);
  const dust = dustParticle(start, 30, .8);
  close(distance(dust, stateAt(comet, reference)), .174, .001);
  for (const line of dustTail(comet,reference)) {
    assert.equal(line.length,8);
    assert.equal(line.at(-1).alpha,0);
  }
  for (const age of [3,7,12,19,28,40,55]) {
    const source = stateAt(comet, reference-age);
    for (const beta of [.15,.45,.8]) {
      const a = dustParticle(source, age, beta), b = dustParticle(source, age, beta, 400);
      assert.ok(distance(a,b) < .00004);
    }
  }
});

test('Halley is inbound beyond Neptune and its complete orbit closes. Interstellar paths stay open', () => {
  const halley = body('1P'), state = stateAt(halley, reference);
  close(state.r, 35, .01);
  close(state.speed, 1, .03);
  assert.equal(state.inbound, true);
  const ellipse = orbitPoints(halley, reference);
  assert.deepEqual(ellipse[0], ellipse.at(-1));
  const flyby = orbitPoints(body('3I'), reference);
  assert.ok(distance(flyby[0],flyby.at(-1)) > 50);
  for (const p of [flyby[0], flyby.at(-1)]) close(Math.hypot(p.x,p.y,p.z),60,1e-10);
});

test('Gregorian stepping preserves month ends, leap years, local dates and range limits', () => {
  assert.equal(julianDate(Date.UTC(2000,0,1,12)),2451545);
  assert.equal(todayJD(new Date(2026,11,10,0,1)), reference);
  const move = (date, unit, amount) => isoDate(shiftDate(dateJD(date),unit,amount));
  assert.equal(move('2024-01-31','month',1),'2024-02-29');
  assert.equal(move('2025-03-31','month',-1),'2025-02-28');
  assert.equal(move('2024-02-29','year',-1),'2023-02-28');
  assert.equal(move('2024-03-01','day',-1),'2024-02-29');
  assert.equal(shiftDate(MIN_JD,'year',-1), MIN_JD);
  assert.equal(shiftDate(MAX_JD,'month',1), MAX_JD);
  assert.throws(()=>dateJD('2026-02-29'));
});

test('Recent points fade symmetrically and a disrupted comet disappears after its final day', () => {
  for (const sign of [-1,1]) {
    assert.equal(recentOpacity(reference + sign*300,reference),1);
    close(recentOpacity(reference + sign*332.5,reference),.5,1e-10);
    assert.equal(recentOpacity(reference + sign*365,reference),0);
  }
  const g3=body('C/2024 G3');
  assert.ok(isVisible(g3,dateJD('2025-01-12')));
  assert.ok(!isVisible(g3,dateJD('2025-01-20')));
  assert.ok(!sky.recent.some(c=>c.n.includes('C/2026 A1 ')));
});

test('Accuracy interpolation and colour thresholds report approximations beyond coverage', () => {
  close(estimateError(1.5,[[1,.001],[2,.009]]),.005,1e-12);
  assert.deepEqual([.01,.0101,.1,.101].map(x=>grade(x).level), ['green','yellow','yellow','red']);
  assert.equal(accuracy(body('1P'),reference).level,'green');
  const comet = { ...body('67P'), errors: [[0, 0], [.5, 1]], midpointError: .004 };
  const interpolated = accuracy(comet, (comet.sets[0][0] + comet.sets[1][0]) / 2);
  assert.equal(interpolated.level, 'green');
  assert.equal(interpolated.error, .004);
  assert.equal(accuracy(body('1P'),MIN_JD).level,'yellow');
  assert.equal(accuracy({el: [reference-700], src:'sbdb'}, reference).level,'yellow');
  assert.equal(accuracy({el: [reference-700], src:'horizons'}, reference).level,'green');
});

test('Bad catalog data is rejected before the renderer consumes it', () => {
  assert.throws(()=>validateSky({...sky, epochJD: 0}));
  assert.throws(()=>validateSky({...sky, recent: [sky.featured[0]]}));
  assert.throws(()=>validateSky({...sky, planets: sky.planets.slice(1)}));
  assert.throws(()=>validateSky({...sky, featured: [{id:'bad',sets:[]}]}));
  assert.throws(()=>validateSky({...sky, featured: [{id:'bad',sets:[[0,-1,1,0,0,0,0]]}]}));
  assert.throws(()=>validateSky({...sky, featured: [{id:'bad',sets:body('1P').sets.slice().reverse()}]}));
});
