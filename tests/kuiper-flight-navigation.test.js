import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Vector3 } from 'three';
import { BODIES } from '../src/data.js';
import { auToU, uToAU, arrokothPoint, createArrokothFlightBody, KUIPER_INNER_U, KUIPER_OUTER_U,
  ARROKOTH_WORLD_RADIUS, distribution, validArrokothEvidence } from '../src/kuiper-data.js';
import { createFlightBodies } from '../src/flight-bodies.js';
import { segmentSunDistance, calculateWaypoint, createKuiperNavigation } from '../src/kuiper-flight-navigation.js';

const near = (a, b) => Math.abs(a - b) < 1e-10;
const polar = (radius, angle, y = 0) => new Vector3(radius * Math.cos(angle), y, radius * Math.sin(angle));

function record(id, view, sessionId, direct = true) {
  return { id, bodyId: 'arrokoth', instrument: 'optical', featureId: `arrokoth_${view}`, photo: new Blob(['example']),
    world: { mode: 1, aimed: true, visible: true, available: true, surfaceDistance: .03 },
    measurement: { kind: 'education_model', scenario: 'arrokoth-shape-v1', arrokoth: {
      view, axisAlignment: view === 'end' ? .95 : .1, centerSeparationOverWidth: view === 'end' ? .05 : .5,
      frameRatio: .55, margins: [.1, .1, .1, .1], modelVersion: 'arrokoth-v1', frameValid: true,
      captureMode: direct ? 'webgl' : 'preset-image', navigationMode: direct ? 'continuous-flight' : undefined,
      navigationSessionId: sessionId,
    } } };
}
function fixture(radius) {
  const nav = createKuiperNavigation();
  const target = createArrokothFlightBody();
  const neptune = { center: new Vector3(radius, 0, 0), radius: .3 };
  const position = neptune.center.clone().add(new Vector3(0, .32, 0));
  let time = 0;
  function frame(p, { moving = 1, mode = 1, anchorId = null, canObserve = false, brake = false } = {}) {
    return nav.update({ position: p, target, neptune, input: { forward: moving, brake }, mode, anchorId, canObserve, time: ++time });
  }
  return { nav, frame, target, position, neptune };
}

test('common outer scale round trips and the seeded low-detail map is a prefix', () => {
  for (const au of [29.9, 30, 30.1, 39, 44.6, 50, 52]) assert.ok(near(uToAU(auToU(au)), au));
  assert.equal(KUIPER_INNER_U, auToU(30));
  assert.equal(KUIPER_OUTER_U, auToU(50));
  assert.ok(near(uToAU(19), 30.1));
  assert.ok(near(uToAU(24), 39));
  assert.equal(uToAU(new Vector3(...arrokothPoint).length()).toFixed(1), '44.7');
  assert.deepEqual(distribution(1200).slice(0, 400), distribution(400));
});

test('logical outer body is registered independently of GLB and native loops', () => {
  const neptune = BODIES.find(b => b.id === 'neptune');
  const mesh = new Group();
  mesh.position.set(19, 0, 0);
  const nodes = { neptune: { cfg: neptune, body: mesh } };
  const arrokoth = createArrokothFlightBody();
  const registry = createFlightBodies(nodes);
  const originalList = registry.list;
  const logicalCenter = arrokoth.center;
  assert.equal(registry.register(arrokoth), arrokoth);
  assert.equal(registry.register(createArrokothFlightBody()), arrokoth);
  assert.equal(registry.list.length, 2);
  assert.equal(registry.nativeList.length, 1);
  assert.equal(registry.list, originalList);
  for (const rate of [0, 1, 4]) {
    assert.equal(registry.sample(rate), originalList);
    assert.equal(registry.byId.get('arrokoth'), arrokoth);
    assert.equal(arrokoth.center, logicalCenter);
    assert.deepEqual(arrokoth.center.toArray(), arrokothPoint);
    assert.deepEqual(arrokoth.velocity.toArray(), [0, 0, 0]);
    assert.equal(arrokoth.radius, ARROKOTH_WORLD_RADIUS);
  }
  assert.equal(registry.unregister('neptune'), false);
  assert.equal(registry.unregister('arrokoth'), true);
  assert.equal(registry.list.length, 1);
  assert.equal(registry.byId.has('arrokoth'), false);
  const seeded = createFlightBodies(nodes, null, null, [arrokoth]);
  assert.equal(seeded.sample(1).at(-1), arrokoth);
});

test('outer advice uses safe sun clearance for same-side, right-angle and opposing phases', () => {
  const target = new Vector3(...arrokothPoint);
  const angle = Math.atan2(target.z, target.x);
  const same = polar(19, angle);
  assert.equal(calculateWaypoint(same, target), null);
  assert.equal(segmentSunDistance(same, same), same.length());
  for (const difference of [Math.PI / 2, Math.PI, -Math.PI / 2]) {
    let current = polar(19, angle + difference);
    let routeSteps = 0;
    while (true) {
      const next = calculateWaypoint(current, target);
      if (!next) break;
      assert.ok(segmentSunDistance(current, next) >= KUIPER_INNER_U - 1e-9);
      assert.ok(current.distanceTo(next) > 0.01);
      current = next;
      assert.ok(++routeSteps <= 20, 'route should converge to direct advice');
    }
    assert.ok(segmentSunDistance(current, target) >= KUIPER_INNER_U);
  }
  const stepSide = angleOffset => {
    const current = polar(auToU(32), angle + Math.PI + angleOffset);
    const next = calculateWaypoint(current, target);
    return Math.sign(current.clone().cross(next).y);
  };
  assert.equal(stepSide(-.00001), stepSide(.00001), 'advice does not flip at exact opposition');
  const inside = new Vector3(3, .5, -3);
  const out = calculateWaypoint(inside, target);
  assert.ok(out.length() >= KUIPER_INNER_U);
  assert.ok(out.dot(inside) > inside.lengthSq());
});

test('inside departure really crosses boundary; already outside requires positive controlled advance', () => {
  const inner = fixture(auToU(29.7));
  inner.nav.select();
  inner.frame(inner.position);
  assert.equal(inner.nav.state.region, 'inner');
  assert.equal(inner.nav.state.outward, false);
  inner.frame(new Vector3(auToU(30.2), .32, 0));
  assert.equal(inner.nav.state.outward, true);
  assert.equal(inner.nav.state.events.find(event => event.kind === 'outward').label, '카이퍼 벨트 진입');
  inner.frame(new Vector3(auToU(29.7), 0, 0));
  inner.frame(new Vector3(auToU(30.2), 0, 0));
  assert.equal(inner.nav.state.events.filter(event => event.kind === 'outward').length, 1);

  const outer = fixture(19);
  outer.nav.select();
  outer.frame(outer.position);
  assert.equal(outer.nav.state.region, 'belt');
  outer.frame(new Vector3(19.3, .32, 0), { mode: 4 });
  assert.equal(outer.nav.state.outward, false);
  outer.frame(new Vector3(19.35, .32, 0), { brake: true });
  assert.equal(outer.nav.state.outward, false);
  outer.frame(new Vector3(19.4, .32, 0));
  assert.equal(outer.nav.state.outward, true);
  assert.equal(outer.nav.state.events.find(event => event.kind === 'outward').label, '외향 진출');
  outer.frame(new Vector3(auToU(50.2), 0, 0));
  assert.equal(outer.nav.state.region, 'outer');
  outer.frame(new Vector3(auToU(50.02), 0, 0));
  assert.equal(outer.nav.state.region, 'outer');
  outer.frame(new Vector3(auToU(49.8), 0, 0));
  assert.equal(outer.nav.state.region, 'belt');
});

test('suspended route retains session, and only its own post-approach opposite photos complete it', () => {
  const { nav, frame, target, position } = fixture(19);
  nav.select();
  const firstSession = nav.state.sessionId;
  frame(position);
  nav.recordPhoto(record('before-approach', 'end', firstSession), true);
  assert.deepEqual(nav.state.voyageRecordIds, []);
  nav.pause();
  assert.equal(nav.state.active, false);
  nav.select();
  assert.equal(nav.state.sessionId, firstSession);
  frame(position);
  frame(position.clone().add(new Vector3(.2, 0, 0)));
  nav.update({ position: target.center.clone(), target: { ...target, id: 'neptune' }, canObserve: true, mode: 1 });
  assert.equal(nav.state.approached, false);
  frame(target.center.clone().add(new Vector3(.065, 0, 0)), { canObserve: true });
  assert.ok(nav.state.approached && nav.state.outward && nav.state.identified);
  const before = record('before-approach', 'end', firstSession);
  nav.recordPhoto(before, true);
  assert.ok(!nav.state.voyageRecordIds.includes(before.id));
  assert.equal(nav.recordPhoto(record('fixed', 'end', firstSession, false), true), false);
  assert.equal(nav.recordPhoto(record('older', 'end', 'older-session'), true), false);
  const end = record('new-end', 'end', firstSession);
  const side = record('new-side', 'side', firstSession);
  assert.equal(nav.recordPhoto(end, false), true);
  assert.equal(nav.recordPhoto(side, true), true);
  nav.recordPhoto(before, true);
  assert.equal(nav.state.photos.end, end.id);
  assert.equal(nav.complete([before.id, side.id], true), false);
  assert.equal(nav.complete([end.id, end.id], true), false);
  assert.equal(nav.complete([side.id, end.id], true), true);
  assert.equal(nav.state.completed, true);
  assert.equal(nav.state.persistent, false);
  nav.recordPhoto(end, true);
  assert.equal(nav.state.persistent, true);
  assert.equal(nav.state.events.filter(event => event.kind === 'photo-end').length, 1);
  nav.cancel();
  assert.equal(nav.state.completed, false);
  nav.select();
  assert.notEqual(nav.state.sessionId, firstSession);
  assert.equal(nav.complete([end.id, side.id], true), false);
  const malformed = record('bad', 'end');
  delete malformed.measurement;
  assert.equal(Boolean(validArrokothEvidence(malformed)), false);
});

test('warp closes the direct segment, archives its history and cannot grant continuous voyage completion', () => {
  const { nav, frame, position, target, neptune } = fixture(19);
  const approach = target.center.clone().add(new Vector3(.065, 0, 0));
  const entry = target.center.clone().normalize().multiplyScalar(auToU(35));
  nav.select();
  const previousSession = nav.state.sessionId;
  frame(position);
  frame(position.clone().add(new Vector3(.2, 0, 0)));
  frame(approach, { canObserve: true });
  const previousEnd = record('previous-end', 'end', previousSession);
  const previousSide = record('previous-side', 'side', previousSession);
  nav.recordPhoto(previousEnd, true);
  nav.recordPhoto(previousSide, true);
  assert.ok(nav.complete([previousEnd.id, previousSide.id], true));

  assert.equal(nav.warpArrival({ requestId: 'warp-1', position: entry, active: true }), true);
  const warpSession = nav.state.sessionId;
  assert.notEqual(warpSession, previousSession);
  assert.equal(nav.state.travelMode, 'warp');
  assert.ok(near(nav.state.heliocentricAU, 35));
  assert.equal(nav.state.completed, false);
  assert.ok(nav.state.history.some(event => event.kind === 'completed' && event.travelMode === 'direct'));
  assert.deepEqual(nav.state.events.map(event => event.kind), ['warp']);
  assert.equal(nav.state.departure, null);
  assert.equal(nav.state.outward, false);
  assert.equal(nav.state.approached, false);
  assert.equal(nav.warpArrival({ requestId: 'warp-1', position: entry, active: true }), false);
  assert.equal(nav.state.sessionId, warpSession);
  frame(entry);
  frame(entry.clone().add(new Vector3(.2, 0, 0)));
  assert.equal(nav.state.outward, false);
  assert.equal(nav.state.approached, false);
  assert.equal(nav.recordPhoto(previousEnd, true), false);

  frame(approach, { canObserve: true });
  const end = record('warp-end', 'end', warpSession);
  const side = record('warp-side', 'side', warpSession);
  for (const photo of [end, side]) photo.measurement.arrokoth.travelMode = 'warp';
  assert.ok(validArrokothEvidence(end) && validArrokothEvidence(side));
  assert.equal(nav.recordPhoto(end, true), true);
  assert.equal(nav.recordPhoto(side, true), true);
  assert.deepEqual(nav.state.observationRecordIds, [end.id, side.id]);
  assert.deepEqual(nav.state.voyageRecordIds, []);
  assert.equal(nav.complete([end.id, side.id], true), false);
  assert.equal(nav.state.completed, false);

  // Pausing and choosing the same target outside Neptune is still a warp segment.
  nav.pause();
  nav.select({ position: entry, neptune });
  assert.equal(nav.state.sessionId, warpSession);
  // A new physical departure near Neptune can earn a fresh continuous voyage.
  nav.pause();
  nav.select({ position, neptune });
  assert.notEqual(nav.state.sessionId, warpSession);
  assert.equal(nav.state.travelMode, 'direct');
  assert.equal(nav.state.history.filter(event => event.kind === 'warp').length, 1);
  assert.deepEqual(nav.state.entryPosition.toArray(), entry.toArray());
  frame(position);
  frame(position.clone().add(new Vector3(.2, 0, 0)));
  frame(approach, { canObserve: true });
  const freshEnd = record('fresh-end', 'end', nav.state.sessionId);
  const freshSide = record('fresh-side', 'side', nav.state.sessionId);
  nav.recordPhoto(freshEnd, true);
  nav.recordPhoto(freshSide, true);
  assert.ok(nav.complete([freshEnd.id, freshSide.id], true));
});

test('warp can arrive before selecting Arrokoth and keeps an independent entry marker', () => {
  const { nav, frame, target, neptune } = fixture(19);
  const position = target.center.clone().normalize().multiplyScalar(auToU(35));
  const entry = position.toArray();
  assert.ok(nav.warpArrival({ requestId: 1, position }));
  assert.equal(nav.state.active, false);
  const id = nav.state.sessionId;
  position.addScalar(.2);
  assert.deepEqual(nav.state.entryPosition.toArray(), entry);
  nav.select({ position, neptune });
  assert.equal(nav.state.sessionId, id);
  frame(position);
  assert.equal(nav.state.departure, null);
  assert.equal(nav.state.outward, false);
  assert.equal(nav.state.history.length, 0);
  assert.equal(nav.state.events.length, 1);
  assert.ok(nav.warpArrival({ requestId: 2, position: new Vector3(...entry) }));
  assert.equal(nav.state.history.filter(event => event.kind === 'warp').length, 1);
  assert.equal(nav.state.events.filter(event => event.kind === 'warp').length, 1);
});
