import test from 'node:test';
import assert from 'node:assert/strict';
import { BODIES, MOONS_MINOR } from '../src/data.js';
import { findRegisteredBodies } from '../src/body-search.js';
import { createArrokothFlightBody } from '../src/kuiper-data.js';

test('flight body labels include unambiguous English names beside Korean', () => {
  const all = [...BODIES, ...MOONS_MINOR, createArrokothFlightBody().cfg];
  for (const b of all) {
    assert.match(b.en, /^[A-Z][a-z]+$/);
    assert.equal(b.en.toLowerCase(), b.id);
    assert.notEqual(b.cn, b.en);
  }
});
test('English, Korean and initial-sound queries keep host and satellite search intact', () => {
  const order = [...BODIES,...MOONS_MINOR].map(b => b.id);
  const byId = new Map([...BODIES, ...MOONS_MINOR].map(cfg => [cfg.id, { id:cfg.id, name:cfg.cn, cfg }]));
  const ids = q => findRegisteredBodies(order, byId, q).map(b => b.id);
  assert.deepEqual(ids('화성'), ids('Mars'));
  assert.deepEqual(ids('ㅎㅅ'), ['mars', 'comet', 'phobos', 'deimos']);
  assert.deepEqual(ids('ㅇㅅㄹㄷㅅ'), ['enceladus']);
});
