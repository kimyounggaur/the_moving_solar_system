import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANDING_CARDS, STEP, advance, createDescent, deployParachute, canDeploy, sampleMotion
} from '../src/landing/landing-core.js';
import { sampleApproach } from '../src/landing/motion/path.js';

test('each motion path reaches the exact physical entry height and leaves at the actual departure height', () => {
  for (const card of Object.values(LANDING_CARDS)) {
    const state = createDescent({ card });
    assert.equal(sampleApproach(1, card).heightM, state.height, card.id);
    let previous = Infinity;
    for (let i = 0; i <= 100; ++i) {
      const h = sampleApproach(i / 100, card).heightM;
      assert.ok(h <= previous, card.id);
      previous = h;
    }
    const exit = card.mode === 'dock' ? 25 : 80;
    assert.equal(sampleApproach(1, card, exit).heightM, exit);
  }
});

test('automatic canopy freeze is one fixed step/event and display animation consumes no model time', () => {
  for (const id of ['earth','mars','titan','jupiter','saturn','uranus','neptune']) {
    const card = LANDING_CARDS[id], s = createDescent({ card, auto: true });
    while (!s.motionEvent) advance(s, .05, false, { stopOnEvent: true });
    const event = s.motionEvent;
    assert.equal(event.seq, 1);
    assert.equal(event.kind, 'chute');
    assert.equal(event.toHeight, card.startHeight);
    assert.equal(event.toSpeed, card.parachuteSpeed);
    const frozen = { elapsed: s.elapsed, speed: s.speed, height: s.height, remainder: s.remainder };
    assert.equal(sampleMotion(event, 0).visualHeight, event.fromHeight);
    assert.equal(sampleMotion(event, .15).canopy01, 0);
    assert.equal(sampleMotion(event, .75).done, false);
    assert.equal(sampleMotion(event, 1.2).visualHeight, s.height);
    assert.equal(sampleMotion(event, 1.2).canopy01, 1);
    assert.equal(sampleMotion(event, 1.2).done, true);
    assert.deepEqual({ elapsed: s.elapsed, speed: s.speed, height:s.height, remainder: s.remainder }, frozen);
    assert.equal(deployParachute(s), false);
    while (!s.result) advance(s, .05, false, { stopOnEvent: true });
    const reference = advance(createDescent({card, auto: true}), 60);
    assert.equal(s.elapsed, reference.elapsed, id);
    assert.equal(s.speed, reference.speed, id);
    assert.equal(s.result, reference.result, id);
    assert.equal(s.motionSeq, 1);
    if (card.mode === 'probe') assert.equal(s.impactMps, null);
    else assert.equal(s.impactMps, s.speed);
  }
});

test('manual canopy command is rejected before safe range and emitted only once', () => {
  const card = LANDING_CARDS.mars, s = createDescent({card});
  assert.equal(deployParachute(s), false);
  assert.equal(s.motionEvent, null);
  while (!canDeploy(s)) advance(s, STEP);
  const h = s.height, v = s.speed;
  assert.equal(deployParachute(s), true);
  assert.equal(s.motionEvent.fromHeight,h);
  assert.equal(s.motionEvent.fromSpeed,v);
  assert.equal(deployParachute(s), false);
  assert.equal(s.motionSeq, 1);
});

test('dock heading uses signed control and distinct bounce-reset and latch events', () => {
  for (const card of [LANDING_CARDS.phobos, LANDING_CARDS.deimos]) {
    const s = createDescent({card});
    advance(s, STEP, {approach: true}); assert.equal(s.dockCommand, 1);
    advance(s, STEP, {burn: true}); assert.equal(s.dockCommand, -1);
    advance(s, STEP, {burn: true, approach: true}); assert.equal(s.dockCommand, 0);
    advance(s, STEP); assert.equal(s.dockCommand, 0);
    Object.assign(s, {height: .001, speed: .8});
    advance(s, STEP); assert.equal(s.safety, 'bounce');
    assert.equal(s.locked, false); assert.equal(s.result, null);
    assert.equal(s.dockCommand, 0); assert.ok(s.impactMps > card.rough);
    while (!s.motionEvent) advance(s,.05,false,{stopOnEvent:true});
    assert.equal(s.motionEvent.kind,'bounce-reset');
    assert.equal(s.rescues,1);
    assert.equal(sampleMotion(s.motionEvent, .4).visualHeight,card.startHeight);
    assert.equal(s.result,null);
    const elapsed=s.elapsed;
    sampleMotion(s.motionEvent,.2); assert.equal(s.elapsed,elapsed);
    s.auto = true;
    advance(s,60);
    assert.equal(s.result,'soft'); assert.equal(s.locked,true);
    assert.ok(s.impactMps <= card.soft);
    assert.equal(s.motionSeq,1);
  }
});
