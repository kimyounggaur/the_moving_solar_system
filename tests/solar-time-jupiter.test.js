import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from 'astronomy-engine';
import { jupiterAt, MOONS } from '../src/real-orbits/jupiter-today.js';

const dates = [
  ['2026-12-10T08:48Z',[[419713,-20529,420269],[-647699,-151103,665143],[994161,389284,1067660],[790880,1704437,1879478]]],
  ['2026-12-11T08:48Z',[[-381000,182796,422754],[-12811,673542,673974],[933165,-520112,1068843],[1361674,1288093,1874522]]],
  ['2029-01-01T00:00Z',[[-381689,-175603,420147],[-550322,-394900,677351],[694518,-812435,1069631],[1625830,928898,1872493]]],
];

test('Galilean positions are Jupiter-centred J2000 scene vectors and retain moon IDs across conjunctions',()=>{
  for (const [iso,expected] of dates) {
    const sample = jupiterAt(A,Date.parse(iso));
    assert.deepEqual(sample.positions.map(p=>p.id),['io','europa','ganymede','callisto']);
    for (const [i,p] of sample.positions.entries()) {
      assert.equal(p.id,MOONS[i].id);
      const actual = [p.xKm,p.zKm,Math.hypot(p.xKm,p.yKm,p.zKm)];
      assert.deepEqual(actual.map(Math.round),expected[i]);
    }
  }
  const first = Date.parse(dates[0][0]);
  const a = jupiterAt(A,first);
  const b = jupiterAt(A,first+86400000);
  assert.notDeepEqual(a.positions,b.positions);
  assert.deepEqual(a,jupiterAt(A,b.utcMs-86400000));
});
