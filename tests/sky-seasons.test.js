import {test} from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {readTransitions, constellationsAt} from '../src/sky-seasons.js';
const transitions=readTransitions(readFileSync('public/sky/seasons.bin'));
const noon=(iso)=>Date.parse(iso+'T12:00:00+09:00');
test('Sun and antisolar classifications are independent of the stick figures',()=>{
  assert.equal(constellationsAt(transitions,noon('2026-12-10')).sun,'Oph');
  assert.equal(constellationsAt(transitions,noon('2027-07-01')).sun,'Gem');
  const expected = ['01-21 Cap','02-17 Aqr','03-13 Psc','04-20 Ari','05-15 Tau','06-23 Gem','07-22 Cnc',
    '08-12 Leo','09-18 Vir','11-01 Lib','11-24 Sco','12-01 Oph','12-19 Sgr'];
  for (const item of expected) {
    const [iso,id]=item.split(' ');
    const time=noon('2027-'+iso);
    assert.equal(constellationsAt(transitions,time+86400000).sun,id);
    assert.notEqual(constellationsAt(transitions,time-2*86400000).sun,id);
    assert.notEqual(constellationsAt(transitions,time).night,id);
  }
});
