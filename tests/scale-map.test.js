import test from 'node:test';
import assert from 'node:assert/strict';
import { BODIES, K } from '../src/data.js';
import { auToU, uToAu, fromScene } from '../src/scale-map.js';
import { toScene } from '../src/real-orbits/distance-ruler.js';
import { auToFlightU } from '../src/asteroid-belt.js';
import { HZ_ANCHORS, auToHabitableU } from '../src/habitable-zone.js';
import { warpAU } from '../src/warp-timeline.js';
import { KUIPER_ENTRY_RADIUS } from '../src/kuiper-warp-destination.js';

const pairs = [['mercury', .39], ['venus', .72], ['earth', 1], ['mars', 1.52],
  ['jupiter', 5.2], ['saturn', 9.58], ['uranus', 19.2], ['neptune', 30.1], ['pluto', 39]];
for (const mode of ['linear', 'smooth']) {
  test(mode + ' maps the planets exactly in both directions and rejects nonphysical inputs', () => {
    for (const [id, au] of pairs) {
      const radius = BODIES.find(body => body.id === id).orbitD * K;
      assert.equal(auToU(au, mode), radius);
      assert.equal(uToAu(radius, mode), au);
    }
    for (const fn of [auToU, uToAu]) {
      assert.equal(fn(0, mode), 0);
      for (const n of [-1, Infinity, -Infinity, NaN, null, '3']) assert.throws(() => fn(n, mode), RangeError);
      assert.throws(() => fn(3, 'invalid'), RangeError);
    }
  });
  test(mode + ' remains monotone and invertible through boundaries and outside the solar system', () => {
    const values = new Set([0, 201, 300, 1e5]);
    for (let i=0; i<=20000; i++) values.add(i/100);
    for (const au of [...HZ_ANCHORS.map(([a]) => a), 60, 200]) {
      if (au > 0) for (const epsilon of [-1e-9, 0, 1e-9]) values.add(au + epsilon);
    }
    let last = -1;
    for (const au of [...values].sort((a,b) => a-b)) {
      const u = auToU(au, mode);
      assert.ok(u > last);
      assert.ok(Math.abs(uToAu(u, mode) - au) <= 1e-6);
      last = u;
    }
  });
}
test('scene axes and radius restore J2000 vectors, including the origin and nonplanar orbits', () => {
  for (const xyz of [[0,0,0],[.1,.2,-.3],[-1,1,0],[30,-77,23],[600,1000,-1]]) {
    const [x,y,z] = xyz, v = fromScene(toScene({x,y,z}));
    assert.ok(Math.hypot(v.x-x, v.y-y, v.z-z) < 1e-8);
  }
});
test('preserves all existing asteroid extrapolations, Goldilocks margins and 35 AU warp entry', () => {
  for (let i = 0; i <= 10000; i++) {
    const a = i/1000;
    assert.equal(auToFlightU(a), 6.75 + (a-1.52)*(9.75-6.75)/(5.2-1.52));
    assert.equal(auToU(a,'linear'), auToHabitableU(a));
  }
  for (const [au,u] of [[.728,4.119],[.9807,4.916],[1.0193,5.584]]) assert.equal(auToU(au,'linear'),u);
  assert.ok(Math.abs(warpAU(KUIPER_ENTRY_RADIUS) - 35) < 1e-12);
});
