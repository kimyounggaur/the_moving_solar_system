import test from 'node:test';
import assert from 'node:assert/strict';
import { SURFACE_CARDS } from '../src/surface/cards/index.ts';
import {
  LANDING_CARDS, STEP, advance, approach, createDescent, gravity, siteSky,
  canDeploy, deployParachute, speedBand, recommended,
} from '../src/landing/landing-core.js';

const cards = Object.values(LANDING_CARDS);
const near = (actual, target, delta) => assert.ok(Math.abs(actual-target) <= delta, String(actual));
test('19 destinations retain surface physics, terrain, solar angles and coordinates', () => {
  assert.equal(cards.length, 19);
  assert.equal(cards.filter(c => c.vehicle === 'ship').length, 14);
  assert.equal(LANDING_CARDS.venus.button, '샛별호 보내기');
  for (const body of SURFACE_CARDS) {
    const c = LANDING_CARDS[body.bodyId], site = body.sites[0];
    assert.equal(gravity(0, c), body.gmM3s2 / body.radiusM ** 2);
    assert.equal(c.siteId, site.id);
    assert.equal(c.surfaceTerrain, site.terrain);
    assert.equal(c.ground, body.ground);
    assert.equal(c.sunElevation, site.sun.altitudeDeg);
    assert.equal(approach(1, c).latitude, site.latDeg ?? 0);
    assert.equal(approach(1, c).longitude, site.lonDeg ?? 0);
    assert.ok(Math.abs(approach(0, c).latitude) <= 90);
    near(siteSky(c).dropTime, Math.sqrt(4 / gravity(2, c)), 1e-9);
  }
  assert.equal(siteSky(LANDING_CARDS.titan).visible, false);
  assert.equal(siteSky(LANDING_CARDS.io).diameter, 19.2);
  assert.ok(siteSky(LANDING_CARDS.enceladus).elevation < 10);
});

test('all approaches finish identically at 24, 60 and 144 Hz without rescue', () => {
  for (const card of cards) {
    const reference = advance(createDescent({card, auto:true}), 60);
    assert.equal(reference.result, card.mode === 'probe' ? 'released' : 'soft', card.id);
    assert.equal(reference.rescues, 0);
    if (card.vehicle === 'ship') assert.ok(reference.speed <= card.soft);
    for (const fps of [24,60,144]) {
      const s = createDescent({card, auto:true});
      for (let i=0; i<fps*60 && !s.result; i++) advance(s, 1/fps);
      assert.equal(s.elapsed, reference.elapsed, card.id);
      assert.equal(s.speed, reference.speed, card.id);
      assert.equal(s.result, reference.result);
    }
  }
});

test('nine vacuum profiles agree with the lesson timings and contact speeds', () => {
  for (const [id,t,v] of [
    ['moon',26.2,.80], ['mercury',25.7,.87], ['io',26.1,.82], ['europa',26.4,.78],
    ['ganymede',26.3,.98], ['callisto',26.5,.81], ['enceladus',23.7,.88],
    ['pluto',25.1,.85], ['charon',24.4,.90],
  ]) {
    const s = advance(createDescent({card:LANDING_CARDS[id], auto:true}), 35);
    near(s.elapsed,t,.06);
    near(s.speed,v,.01);
  }
});

test('no input triggers safe intervention, bounce or assisted deployment on every body', () => {
  for (const card of cards) {
    const s = advance(createDescent({card}), 68);
    assert.ok(s.rescues > 0,card.id);
    assert.equal(s.usedAuto, false);
    if (card.atmosphere) assert.ok(s.parachute);
    s.auto = true;
    advance(s,100);
    if (card.mode === 'probe') assert.equal(s.result, 'released');
    else {
      assert.ok(s.result && s.speed <= card.rough, card.id);
      assert.equal(s.locked, card.mode === 'dock');
    }
  }
});

test('atmospheric entry rejects early and duplicate deployments, then uses a common canopy', () => {
  for (const [id,bare,open] of [['earth',52,6],['mars',279,32],['titan',9,1.1],['venus',7,.8]]) {
    const card = LANDING_CARDS[id], s = createDescent({card});
    near(card.terminalSpeed,bare,.6);
    near(card.parachuteSpeed,open,.2);
    assert.equal(deployParachute(s),false);
    advance(s,2);
    assert.ok(canDeploy(s));
    assert.equal(speedBand(s),'green');
    assert.ok(deployParachute(s));
    assert.equal(deployParachute(s),false);
    assert.equal(s.speed,card.parachuteSpeed);
    assert.equal(s.stage,card.thrust ? 'burn' : 'coast');
    assert.equal(s.rescues,0);
    s.auto = true;
    advance(s,50);
    assert.equal(s.result,'soft');
  }
});

test('docking has opposite controls, a rebound, a retry and distinct latching thresholds', () => {
  for (const card of [LANDING_CARDS.phobos,LANDING_CARDS.deimos]) {
    assert.ok(advance(createDescent({card}),1,{approach:true}).speed > 1);
    assert.ok(advance(createDescent({card}),1,{burn:true}).speed < 1);
    near(recommended(0,card),.2,0);
    const s = createDescent({card});
    while (!s.safety && s.elapsed < 30) advance(s,STEP);
    assert.equal(s.safety,'bounce');
    assert.ok(s.speed < 0 && !s.locked && !s.result);
    advance(s,1.6);
    assert.ok(s.height > 24 && s.speed > 0);
    s.auto = true;
    advance(s,50);
    assert.ok(s.locked);
    near(s.speed,.2,.01);
    for (const [speed,result] of [[.29,'soft'],[.31,'rough'],[.61,null]]) {
      const contact = Object.assign(createDescent({card}),{height:.001,speed});
      advance(contact,STEP);
      assert.equal(contact.result,result);
      assert.equal(contact.locked,!!result);
    }
  }
});

test('gas probes hand off at the cloud reference, never registering a surface contact', () => {
  for (const id of ['jupiter','saturn','uranus','neptune']) {
    const card = LANDING_CARDS[id], s = createDescent({card});
    advance(s,2);
    assert.ok(deployParachute(s));
    assert.equal(s.stage,'coast');
    advance(s,3);
    assert.equal(s.result,'released');
    assert.equal(s.rescues,0);
    assert.equal(s.height,0);
    assert.equal(s.locked,false);
    assert.equal(s.usedAuto,false);
  }
});
