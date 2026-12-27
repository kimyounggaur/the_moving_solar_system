import test from 'node:test';
import assert from 'node:assert/strict';
import { createLandingSession } from '../src/landing/motion/session.js';
import { LANDING_CARDS } from '../src/landing/landing-cards.js';

test('a landing session accepts just one matching successful handoff and freezes its state', () => {
  const card = LANDING_CARDS.mars, session = createLandingSession(card, 'observation', null);
  const payload = {card, sessionId:session.id, attempt:1, kind:'surface', state:{result:'soft',speed:1}};
  for (const wrong of [{sessionId:'old'}, {card:LANDING_CARDS.moon}, {attempt:0}, {kind:'gas-probe'}, {state:{result:'crash'}}]) {
    assert.equal(session.accept({...payload,...wrong}),false);
  }
  assert.equal(session.accept(payload), true);
  payload.state.speed=20;
  assert.equal(session.transfer.state.speed,1);
  assert.ok(Object.isFrozen(session.transfer.state));
  assert.equal(session.transfer.origin,'observation');
  assert.equal(session.accept(payload),false);
});
test('gas release transfers only a probe; cancelled sessions reject late callbacks', () => {
  const card=LANDING_CARDS.jupiter, session=createLandingSession(card,'flight',null);
  const p={card,sessionId:session.id,attempt:1,kind:'gas-probe',state:{result:'released'}};
  assert.equal(session.accept({...p,state:{result:'soft'}}),false);
  assert.equal(session.accept(p),true);
  const cancelled=createLandingSession(card,'flight',null);
  cancelled.cancel();
  assert.equal(cancelled.accept({...p,sessionId:cancelled.id}),false);
});
