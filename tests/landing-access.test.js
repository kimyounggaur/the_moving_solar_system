import test from 'node:test';
import assert from 'node:assert/strict';
import { landingCardForFlight } from '../src/landing/landing-access.js';
import { LANDING_CARDS } from '../src/landing/landing-cards.js';

const direct = ['moon','mercury','io','europa','ganymede','callisto','enceladus','pluto','charon','earth','mars','titan'];
const docks = ['phobos','deimos'];
const probes = ['jupiter','saturn','uranus','neptune'];
const all = [...direct,...docks,...probes,'venus'];

test('all 19 targets show exactly their designated action only while followed', () => {
  assert.deepEqual(Object.keys(LANDING_CARDS).sort(), all.sort());
  for (const id of all) {
    const options = {targetId:id, anchorId:id, mode:1};
    const card = landingCardForFlight(options);
    assert.equal(card, LANDING_CARDS[id]);
    assert.equal(card.button, id==='venus'?'샛별호 보내기':docks.includes(id)?'접안하기':probes.includes(id)?'탐사정 내려보내기':'착륙하기');
    for (const mode of [2,3]) assert.equal(landingCardForFlight({...options,mode}),card);
    for (const extra of [{anchorId:null},{anchorId:'sun'},{mode:4},{blocked:true},{opticalOpen:true}]) {
      assert.equal(landingCardForFlight({...options,...extra}),null, id);
    }
    assert.equal(landingCardForFlight({...options,explorationEnabled:false}), [...probes,'venus'].includes(id)?null:card);
  }
  for(const id of ['sun','arrokoth','halley','constructor','__proto__']) assert.equal(landingCardForFlight({targetId:id,anchorId:id,mode:1}),null);
});
