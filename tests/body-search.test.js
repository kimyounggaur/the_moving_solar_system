import test from 'node:test';
import assert from 'node:assert/strict';
import { findRegisteredBodies } from '../src/body-search.js';
import { BODIES, MOONS_MINOR } from '../src/data.js';

const bodies = [...BODIES, ...MOONS_MINOR];
const order = bodies.map(body => body.id);
const byId = new Map(bodies.map(cfg => [cfg.id, { id: cfg.id, name: cfg.cn, cfg }]));
const ids = query => findRegisteredBodies(order, byId, query).map(body => body.id);

test('Korean, English IDs and host names use the current body registry', () => {
  assert.deepEqual(ids('  NEPTUNE '), ids('해왕성'));
  assert.deepEqual(ids('토성'), ['saturn', 'titan', 'enceladus']);
  assert.deepEqual(ids('SATURN'), ids('토성'));
  assert.deepEqual(ids('엔셀라두스'), ['enceladus']);
  assert.deepEqual(ids('no such moon'), []);
});

test('search only exposes entries registered in the active navigation order', () => {
  const body = { id: 'arrokoth', name: '아로코스', cfg: { kind: '카이퍼 벨트 천체' } };
  const extended = new Map(byId).set(body.id, body);
  assert.deepEqual(findRegisteredBodies(order, extended, '아로코스'), []);
  assert.deepEqual(findRegisteredBodies([...order, body.id], extended, '카이퍼'), [body]);
});
