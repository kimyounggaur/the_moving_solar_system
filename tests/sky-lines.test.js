import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeLines, zodiac, koNames } from '../src/sky-constellations.js';
const bytes=readFileSync(new URL('../public/sky/lines.bin',import.meta.url));
test('89 groups represent 88 IAU constellations with Serpens split',()=>{
  const groups=decodeLines(bytes);
  assert.equal(groups.length,89);
  assert.equal(Object.keys(koNames).length,88);
  assert.equal(groups.filter(g=>g.id==='Ser').length,2);
  assert.equal(groups.filter(g=>zodiac.includes(g.id)).length,13);
  assert.equal(groups.flatMap(g=>g.paths).length,150);
  assert.equal(groups.flatMap(g=>g.paths).flat().length,893);
  assert.ok(groups.every(g=>g.name&&g.paths.length&&g.paths.every(p=>p.length>=2)));
  assert.equal(koNames.Crv,'까마귀자리');
  assert.equal(koNames.Oph,'뱀주인자리');
  assert.equal(koNames.Sgr,'궁수자리');
  assert.throws(()=>decodeLines(bytes.subarray(0,bytes.byteLength-1)));
});
