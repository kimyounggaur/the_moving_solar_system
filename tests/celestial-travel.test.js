import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createCelestialTravel } from '../src/celestial-travel.js';
import { createFlight, STEP } from '../src/flight.js';
import { createKuiperNavigation } from '../src/kuiper-flight-navigation.js';
import { auToU, createArrokothFlightBody } from '../src/kuiper-data.js';

test('one observation session retains its first origin and only the newest request may finish', () => {
  const t = createCelestialTravel(), origin = { mode: 3, targetId: 'mars', observedId: 'earth' };
  assert.equal(t.begin('', origin), null);
  assert.equal(t.begin('earth', null), null);
  assert.equal(t.active, false);
  const first = t.begin('saturn', origin, 'search');
  assert.equal(t.state.phase, 'preparing');
  assert.equal(t.state.source, 'search');
  assert.equal(t.begin('saturn'), null);
  assert.equal(t.start(first, Infinity, 0), false);
  assert.equal(t.start(first, 2600, 0), true);
  assert.equal(t.tick(100), 100);
  assert.equal(t.commit(first), false);
  const later = t.begin('titan', { mode: 4 });
  assert.equal(t.isCurrent(first), false);
  assert.equal(t.start(first, 0, 100), false);
  assert.equal(t.start(later, 1300, 100), true);
  assert.equal(t.skip(first), false);
  assert.equal(t.state.committedId, 'earth');
  assert.equal(t.state.pendingId, 'titan');
  assert.equal(t.state.elapsedMs, 0);
  assert.equal(t.begin('titan'), null);
  assert.equal(t.tick(200), 100);
  const final = t.begin('moon', null, 'next');
  assert.equal(t.start(final, 2100, 200), true);
  assert.equal(t.skip(), true);
  assert.equal(t.commit(later), false);
  assert.equal(t.commit(final), true);
  assert.equal(t.commit(final), false);
  assert.equal(t.state.pendingId, null);
  assert.equal(t.state.committedId, 'moon');
  assert.equal(t.state.trackingKind, 'body');
  assert.equal(t.begin('moon'), null);
  assert.equal(t.state.sessionId, 1);
  assert.equal(t.end('manual'), origin);
  assert.equal(t.end('manual'), null);
  assert.equal(t.isCurrent(final), false);
  assert.equal(t.state.endReason, 'manual');
  const second = t.begin('sun', { mode: 4 });
  assert.equal(t.state.sessionId, 2);
  assert.ok(second > final);
  assert.equal(t.start(second, 0, 450), true);
  assert.equal(t.commit(second), true);
});

test('active elapsed time excludes overlapping pauses and survives non-monotonic samples', () => {
  const t = createCelestialTravel(), id = t.begin('earth', { mode: 1 });
  assert.equal(t.pause('geometry', 0), true);
  assert.equal(t.start(id, 2100, 100), false);
  assert.equal(t.resume('geometry', 100), true);
  assert.equal(t.start(id, 2100, 100), true);
  assert.equal(t.tick(100), 0);
  assert.equal(t.tick(150), 50);
  assert.equal(t.tick(NaN), 50);
  assert.equal(t.tick(120), 50);
  assert.equal(t.pause('panel', 200), true);
  assert.equal(t.pause('hidden', 240), false);
  assert.equal(t.pause('hidden', 241), false);
  assert.equal(t.begin('titan'), null);
  assert.equal(t.tick(60000), 100);
  assert.equal(t.resume('panel', 60100), false);
  assert.equal(t.skip(), false);
  assert.equal(t.commit(id), false);
  assert.equal(t.free(), false);
  assert.equal(t.resume('hidden', 60200), true);
  assert.equal(t.state.pausedMs, 60100);
  assert.equal(t.tick(60200), 100);
  assert.equal(t.tick(62210), 2100);
  assert.equal(t.commit(id), true);
  assert.equal(t.pause('nasa', 62300), true);
  assert.equal(t.resume('nasa', 62350), true);
  assert.equal(t.state.phase, 'tracking');
  assert.equal(t.commit(id), false);
  assert.equal(t.pause('hidden', 62400), true);
  assert.equal(t.end('dispose').mode, 1);
  assert.equal(t.resume('hidden', 62450), false);
  assert.equal(t.active, false);
  assert.equal(t.state.pauseReasons.size, 0);
});

test('stale RAF timestamps during overlapping pause/resume events never double-count active time', () => {
  const t = createCelestialTravel(), id = t.begin('earth', { mode: 1 });
  t.start(id, 2100, 100);
  assert.equal(t.tick(300), 200);
  // The last presentation sample was newer than this queued event timestamp.
  assert.equal(t.pause('hidden', 250), true);
  assert.equal(t.pause('dialog', 500), false);
  assert.equal(t.resume('hidden', 530), false);
  assert.equal(t.resume('dialog', 400), true);
  assert.equal(t.state.pausedMs, 230);
  assert.equal(t.tick(450), 200);
  assert.equal(t.tick(550), 220);
  // An unknown resume timestamp must restart its baseline on the next frame,
  // rather than treating the entire hidden interval as active motion.
  assert.equal(t.pause('hidden'), true);
  assert.equal(t.resume('hidden', NaN), true);
  assert.equal(t.tick(520), 220);
  assert.equal(t.tick(10000), 220);
  assert.equal(t.tick(10020), 240);
});

test('manual camera takeover invalidates pending completion and can reselect the previous body', () => {
  const t = createCelestialTravel(), origin = { mode: 4, observedId: 'earth' };
  const id = t.begin('mars', origin);
  t.start(id, 2100, 0);
  t.tick(850);
  assert.equal(t.free(), true);
  assert.equal(t.free(), false);
  assert.equal(t.state.trackingKind, 'free');
  assert.equal(t.isCurrent(id), false);
  assert.equal(t.state.pendingId, null);
  assert.equal(t.state.committedId, 'earth');
  assert.equal(t.commit(id), false);
  assert.ok(t.begin('earth') > id);
  assert.equal(t.end('escape'), origin);
});

test('all duration classes finish at the first eligible frame, independent of simulation time', () => {
  for (const duration of [1300, 2100, 2600]) for (const hz of [30, 60, 120]) {
    const t = createCelestialTravel(), id = t.begin('earth', { mode: 1 });
    t.start(id, duration, 0);
    let frame = 0;
    while (t.tick(1000 * frame / hz) < duration) {
      assert.ok(1000 * frame / hz < duration + 1000 / hz);
      frame++;
    }
    assert.equal(t.moving, true);
    assert.equal(t.commit(id), true);
    assert.ok(1000 * frame / hz >= duration && 1000 * frame / hz <= duration + 1000 / hz);
  }
});

const v = (...xyz) => new Vector3(...xyz);
function fixture(extra = []) {
  const bodies = [
    { id: 'earth', radius: .125, center: v(5.25), velocity: v() },
    { id: 'moon', radius: .03375, center: v(5.55), velocity: v(), parentId: 'earth' },
    ...extra,
  ];
  const f = createFlight();
  f.spawn(bodies);
  f.position.set(10, 0, 0);
  f.velocity.set(0, .01, -.04);
  return { f, bodies };
}
function park(f) {
  const token = f.captureTravelMotion();
  assert.ok(token);
  f.setParked(true);
  return token;
}

test('50 consecutive sessions discard late arrivals, clear pauses and restore flight exactly once each', () => {
  const t = createCelestialTravel(), { f, bodies } = fixture();
  const position = f.position.clone(), velocity = f.velocity.clone(), revision = f.navigationRevision;
  let previousRequest = 0, previousMotion = null;
  for (let cycle = 1; cycle <= 50; cycle++) {
    const now = cycle * 1000;
    const origin = { mode: 1, observedId: 'moon', motion: f.captureTravelMotion() };
    assert.ok(origin.motion);
    const first = t.begin('mars', origin);
    assert.ok(first > previousRequest);
    assert.equal(t.state.sessionId, cycle);
    assert.equal(t.state.elapsedMs, 0);
    assert.equal(t.state.pausedMs, 0);
    f.setParked(true);
    assert.equal(t.start(first, 2100, now), true);
    assert.equal(t.tick(now + 100), 100);
    const replaced = t.begin('saturn', { mode: 4 }, 'search');
    assert.ok(replaced > first);
    assert.equal(t.start(replaced, 2100, now + 100), true);
    assert.equal(t.free(), true);
    const last = t.begin('earth', null, 'next');
    assert.ok(last > replaced);
    assert.equal(t.state.origin, origin);
    assert.equal(t.start(last, 1300, now + 150), true);
    assert.equal(t.skip(last), true);
    // Test stale callbacks at the moment a valid arrival could be committed.
    for (const stale of [previousRequest, first, replaced]) assert.equal(t.commit(stale), false);
    assert.equal(t.commit(last), true);
    assert.equal(t.state.committedId, 'earth');
    assert.equal(t.commit(last), false);
    f.update(STEP, bodies);
    assert.equal(f.velocity.lengthSq(), 0);
    t.pause('dialog', now + 200);
    t.pause('hidden', now + 250);
    assert.equal(t.state.pauseReasons.size, 2);
    const saved = t.end('return');
    assert.equal(saved, origin);
    assert.equal(t.state.phase, 'idle');
    assert.equal(t.state.origin, null);
    assert.equal(t.state.pendingId, null);
    assert.equal(t.state.committedId, null);
    assert.equal(t.state.resumePhase, null);
    assert.equal(t.state.pauseReasons.size, 0);
    assert.equal(t.resume('hidden', now + 500), false);
    assert.equal(t.commit(last), false);
    assert.equal(t.end(), null);
    f.setParked(false);
    assert.equal(f.restoreTravelMotion(previousMotion), false);
    assert.equal(f.restoreTravelMotion(saved.motion), true);
    assert.equal(f.restoreTravelMotion(saved.motion), false);
    assert.deepEqual(f.position, position);
    assert.deepEqual(f.velocity, velocity);
    assert.equal(f.navigationRevision, revision);
    assert.equal(f.targetId, 'moon');
    previousRequest = last;
    previousMotion = saved.motion;
  }
});

test('safe momentum is private, bound to one unpark, and preserves a null navigation target', () => {
  const { f, bodies } = fixture();
  f.setTarget(null);
  f.setSpeedProfile('precision');
  const position = f.position.clone(), velocity = f.velocity.clone(), rev = f.navigationRevision;
  const token = park(f);
  assert.equal(f.captureTravelMotion(), null);
  f.update(.05, bodies, { turn: 1, forward: 1 });
  assert.equal(f.velocity.lengthSq(), 0);
  f.setParked(false);
  assert.equal(f.restoreTravelMotion(park(fixture().f)), false);
  assert.equal(f.restoreTravelMotion(token), true);
  assert.equal(f.navigationRevision, rev);
  assert.deepEqual(f.position, position);
  assert.deepEqual(f.velocity, velocity);
  assert.equal(f.yawRate, 0);
  assert.equal(f.targetId, null);
  assert.equal(f.speedProfile, 'precision');
  assert.equal(f.canObserve, false);
  f.velocity.setScalar(0);
  assert.equal(f.restoreTravelMotion(token), false);
  assert.equal(f.velocity.lengthSq(), 0);
});

test('recovery, external changes, target loss, transient retargeting, and warp invalidate the token', () => {
  for (const invalidate of [
    f => f.invalidateTravelMotion(),
    f => { f.setTarget('earth'); f.setTarget('moon'); },
    f => { f.setSpeedProfile('rapid'); f.setSpeedProfile(null); },
    (f, bodies) => f.update(STEP, bodies.slice(0, 1)),
    (f, bodies) => { f.position.x = NaN; f.update(STEP, bodies); },
    (f, bodies) => assert.ok(f.arriveAtWaypoint({ position: f.position.clone(), forward: v(1), bodies })),
    (f, bodies) => { bodies[1].center.copy(f.position); f.update(STEP, bodies, {}, true); },
    f => { f.setParked(false); f.setParked(true); },
  ]) {
    const { f, bodies } = fixture();
    const rev = f.navigationRevision, token = park(f);
    invalidate(f, bodies);
    f.setParked(false);
    assert.ok(f.navigationRevision > rev);
    assert.equal(f.restoreTravelMotion(token), false);
    assert.equal(f.velocity.lengthSq(), 0);
  }
});

test('restoration never overwrites a later steering frame and never restores old arrival rights', () => {
  const { f, bodies } = fixture();
  f.position.copy(bodies[1].center).add(v(.065));
  f.velocity.setScalar(0);
  for (let i = 0; i < 60; i++) f.update(STEP, bodies);
  assert.equal(f.canObserve, true);
  const still = park(f);
  f.setParked(false);
  assert.ok(f.restoreTravelMotion(still));
  assert.equal(f.canObserve, false);
  for (let i = 0; i < 47; i++) f.update(STEP, bodies);
  assert.equal(f.canObserve, false);
  f.update(STEP, bodies);
  assert.equal(f.canObserve, true);
  const token = park(f);
  f.setParked(false);
  f.update(STEP, bodies, { forward: 1 });
  const after = f.velocity.clone();
  assert.equal(f.restoreTravelMotion(token), false);
  assert.deepEqual(f.velocity, after);
});

test('moving anchors retain live offset and velocity until the first manual direction', () => {
  const { f, bodies } = fixture(), moon = bodies[1];
  const offset = v(.06, 0, 0);
  f.position.copy(moon.center).add(offset);
  f.velocity.setScalar(0);
  for (let i = 0; i < 50; i++) f.update(STEP, bodies);
  assert.ok(f.toggleObserve());
  assert.equal(f.captureTravelMotion(), null);
  f.setParked(true);
  moon.velocity.set(0, .2, .1);
  moon.center.addScaledVector(moon.velocity, STEP);
  f.update(STEP, bodies);
  f.setParked(false);
  assert.equal(f.restoreTravelMotion(null), false);
  assert.deepEqual(f.velocity, moon.velocity);
  assert.ok(f.position.distanceTo(moon.center.clone().add(offset)) < 1e-9);
  assert.equal(f.anchorId, 'moon');
  f.update(STEP, bodies, { forward: 1 });
  assert.equal(f.anchorId, null);
});

test('resume rejects moving obstacles, braking within 125 ms and an annular slab, while allowing co-motion', () => {
  for (const [body, velocity, expected] of [
    [{ center: v(10, -.2, 0), velocity: v(0, 2, 0) }, v(0, .1, 0), false],
    // Gap .05 initially permits .15 U/s, but braking will be needed within .125 s.
    [{ center: v(10, -.16, 0) }, v(0, -.15, 0), false],
    [{ center: v(9.83, -.03, 0), ringNormal: v(0, 1, 0) }, v(0, -.20, 0), false],
    [{ center: v(9.83, -.03, 0) }, v(0, -.20, 0), true],
    [{ center: v(10, -.2, 0), velocity: v(0, 1, 0) }, v(0, 1, 0), true],
  ]) {
    const { f } = fixture([{ id: 'test', radius: .1, velocity: v(), ...body }]);
    f.velocity.copy(velocity);
    const token = park(f);
    f.setParked(false);
    assert.equal(f.restoreTravelMotion(token), expected);
    assert.deepEqual(f.velocity, expected ? velocity : v());
  }
});

test('momentum restoration rejects non-finite snapshots and overflow in the swept contact calculation', () => {
  for (const nonfinite of [Infinity, NaN]) {
    const { f } = fixture();
    f.velocity.x = nonfinite;
    assert.equal(f.captureTravelMotion(), null);
  }
  const hugeVelocity = fixture().f;
  hugeVelocity.velocity.x = 1e200; // finite components, nonfinite speed squared
  const hugeToken = park(hugeVelocity);
  hugeVelocity.setParked(false);
  assert.equal(hugeVelocity.restoreTravelMotion(hugeToken), false);
  assert.deepEqual(hugeVelocity.velocity, v());

  // The moving body's position and velocity components are finite, but the
  // old quadratic discriminant would overflow and miss the crossing between
  // samples at 0.100 and 0.10833... seconds.
  const { f } = fixture([{ id: 'invalid-body', radius: .1,
    center: v(1e200), velocity: v(-1e200 / .105) }]);
  const token = park(f);
  f.setParked(false);
  assert.equal(f.restoreTravelMotion(token), false);
  assert.deepEqual(f.velocity, v());
});

test('Kuiper baseline handoff updates motion samples only, without false crossings or segment resets', () => {
  const nav = createKuiperNavigation(), target = createArrokothFlightBody();
  const position = v(auToU(29.7), .32, 0), neptune = { center: v(auToU(29.7)), radius: .3 };
  assert.equal(nav.resetMotionBaseline(position), false);
  nav.select();
  nav.update({ position, target, neptune, mode: 1 });
  const saved = structuredClone(nav.state);
  position.x = auToU(30.2);
  assert.ok(nav.resetMotionBaseline(position, v()));
  assert.equal(nav.resetMotionBaseline(v(NaN)), false);
  assert.deepEqual(structuredClone(nav.state), saved);
  nav.update({ position, target, neptune, mode: 1, input: { forward: 1 } });
  assert.equal(nav.state.outward, false);
  assert.ok(nav.warpArrival({ position, requestId: 31, active: true }));
  const history = structuredClone(nav.state);
  assert.ok(nav.resetMotionBaseline(neptune.center));
  assert.deepEqual(structuredClone(nav.state), history);
});
