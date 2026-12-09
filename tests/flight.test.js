import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createFlight, STEP } from '../src/flight.js';

const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const close = (a, b, eps = 1e-8) => assert.ok(Math.abs(a - b) < eps, `${a} should equal ${b} ± ${eps}`);
const staticSystem = () => [
  { id: 'earth', parentId: 'sun', radius: .125, center: v(5.25), velocity: v() },
  { id: 'moon', parentId: 'earth', radius: .03375, orbitRadius: .3, center: v(5.55), velocity: v() },
];

function advance(flight, bodies, seconds, axes = {}) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) flight.update(STEP, bodies, axes);
}

test('spawn is idempotent and zero propulsion inherits the moving Earth', () => {
  const bodies = staticSystem();
  bodies[0].velocity.set(0, 0, -.66);
  bodies[1].velocity.copy(bodies[0].velocity);
  const f = createFlight();
  f.spawn(bodies);
  close(f.position.x, 5.25 + .125 + .009 + .0075 + .04);
  close(f.velocity.z, -.66);
  assert.equal(f.targetId, 'moon');
  const pos = f.position.clone(), vel = f.velocity.clone(), quat = f.quaternion.clone();
  f.setTarget('earth'); f.spawn(bodies);
  assert.equal(f.position.distanceTo(pos), 0);
  assert.equal(f.velocity.distanceTo(vel), 0);
  assert.equal(f.quaternion.angleTo(quat), 0);
});

test('the cockpit keeps pace with its orbital frame between fixed control steps', () => {
  const bodies = staticSystem();
  const moon = bodies[1];
  for (const body of bodies) body.velocity.set(0, 0, -.66);
  const f = createFlight(); f.spawn(bodies);
  const offset = f.position.clone().sub(moon.center);
  const frames = [1 / 144, 1 / 240, .031, 1 / 60, .047];
  for (let i = 0; i < 125; i++) {
    const dt = frames[i % frames.length];
    for (const body of bodies) body.center.addScaledVector(body.velocity, dt);
    f.update(dt, bodies);
    close(f.position.clone().sub(moon.center).distanceTo(offset), 0);
  }
});

test('fixed-step held input is refresh independent and ignored during parking', () => {
  function run(fps) {
    const bodies = staticSystem();
    const f = createFlight(); f.spawn(bodies);
    for (let i = 0; i < fps * 5; i++) f.update(1 / fps, bodies, { forward: 1, lift: 1, turn: .5 });
    return f;
  }
  const a = run(30), b = run(60), c = run(120);
  close(a.position.distanceTo(c.position), 0, 1e-6);
  close(a.position.distanceTo(b.position), 0, 1e-6);
  assert.ok(a.position.y > .1 && a.yawRate < 0);
  const parkedPos = a.position.clone();
  a.setParked(true); advance(a, staticSystem(), 2, { forward: 1, lift: 1 });
  close(a.position.distanceTo(parkedPos), 0);
  a.setParked(false); close(a.velocity.length(), 0);
});

test('retargeting, engagement near the Moon, orbital co-observation and manual release', () => {
  const bodies = staticSystem();
  const f = createFlight(); f.spawn(bodies);
  advance(f, bodies, 2.6, { forward: 1 });
  advance(f, bodies, 1);
  assert.equal(f.canObserve, true);
  const position = f.position.clone();
  assert.equal(f.toggleObserve(), true); assert.equal(f.anchorId, 'moon');
  const offset = f.position.clone().sub(bodies[1].center);
  f.setParked(true);
  for (let i = 0; i < 1200; i++) {
    bodies[0].center.z -= STEP * .66; bodies[1].center.z -= STEP * .66;
    bodies[0].velocity.z = bodies[1].velocity.z = -.66;
    f.update(STEP, bodies);
  }
  close(f.position.clone().sub(bodies[1].center).distanceTo(offset), 0);
  close(f.position.z, position.z - 6.6);
  f.setParked(false); f.update(STEP, bodies, { turn: 1 });
  assert.equal(f.anchorId, null);
  const before = f.position.clone(), speed = f.velocity.clone(), heading = f.heading;
  f.setTarget('earth');
  close(f.position.distanceTo(before), 0); close(f.velocity.distanceTo(speed), 0); close(f.heading, heading);
});

test('camera and hull respect the tilted annular slab, its hole and sphere', () => {
  const bodies = staticSystem();
  const tilt = 27 * Math.PI / 180;
  const axis = v(-Math.sin(tilt), Math.cos(tilt), 0);
  const saturn = { id: 'saturn', parentId: 'sun', radius: .625, center: v(13), velocity: v(), ringNormal: axis };
  bodies.push(saturn);
  const f = createFlight(); f.spawn(bodies);
  const local = (h, z) => saturn.center.clone().addScaledVector(axis, h).add(v(0, 0, z));
  close(f.cameraArmFraction(local(.25, 1.0), local(-.25, 1.0)), (.25 - .003) / .5);
  close(f.cameraArmFraction(local(.25, .71), local(-.25, .71)), 1);
  close(f.cameraArmFraction(local(.3, -.9), local(.3, -.66)), 1);
  assert.ok(f.cameraArmFraction(local(.2, 2), local(-.5, -1)) < 1);
  f.position.copy(local(.06, 1.1));
  f.velocity.copy(axis).multiplyScalar(-20);
  f.update(STEP, bodies);
  assert.ok(f.position.clone().sub(saturn.center).dot(axis) > .045);
});

test('an anchor uses frame-end centers through jitter and frames shorter than one physics step', () => {
  const bodies = staticSystem();
  const f = createFlight({ reduceMotion: true }); f.spawn(bodies);
  f.position.copy(bodies[1].center).add(v(0, .061, 0));
  advance(f, bodies, .5);
  assert.ok(f.toggleObserve());
  const offset = f.position.clone().sub(bodies[1].center);
  close(v(0, 0, -1).applyQuaternion(f.quaternion).dot(offset.clone().normalize()), -1);
  const lengths = [1/240, 1/165, 1/73, 1/34, 1/144];
  let time = 0, i = 0;
  while (time < 10) {
    const dt = lengths[i++ % lengths.length];
    time += dt;
    for (const body of bodies) {
      body.velocity.set(0, 0, -.66);
      body.center.addScaledVector(body.velocity, dt);
    }
    f.update(dt, bodies);
    close(f.position.clone().sub(bodies[1].center).distanceTo(offset), 0, 1e-8);
  }
  const prior = f.position.clone();
  f.update(0, bodies, { turn: 1 });
  close(f.position.distanceTo(prior), 0);
  close(f.velocity.distanceTo(bodies[1].velocity), 0);
});

test('moving obstacles protect the rendered hull even without an earned thrust step', () => {
  for (const parked of [false, true]) {
    const bodies = staticSystem();
    const f = createFlight(); f.spawn(bodies); f.setParked(parked);
    const moon = bodies[1];
    moon.velocity.set(0, 0, 1);
    const radius = moon.radius + .004 + .009;
    f.position.copy(moon.center).z += radius + .001;
    moon.center.addScaledVector(moon.velocity, STEP / 2);
    f.update(STEP / 2, bodies);
    assert.ok(f.position.distanceTo(moon.center) >= radius);
  }
});

test('parking accounts for a fast moving obstacle whose endpoints both miss the hull', () => {
  const bodies = staticSystem();
  const hazard = { id: 'test', radius: .05, center: v(20), velocity: v() };
  bodies.push(hazard);
  const f = createFlight(); f.spawn(bodies); f.setParked(true);
  f.position.set(20.5, 0, 0);
  hazard.center.x = 21;
  hazard.velocity.x = 120;
  f.update(STEP, bodies);
  assert.ok(f.position.x > 21.06);
  assert.equal(f.position.y, 0);
});

test('invalid samples or pose do not inject stale deltas or propagate NaN', () => {
  const bodies = staticSystem();
  const f = createFlight(); f.spawn(bodies);
  const before = f.position.clone();
  f.position.x = NaN;
  assert.equal(f.update(STEP, bodies), 'recovered');
  close(f.position.distanceTo(before), 0);
  f.setParked(true);
  bodies[0].center.x = 50; bodies[1].center.x = NaN;
  assert.equal(f.update(5, bodies, {}, true), 'recovered');
  assert.equal(f.targetId, null);
  close(f.position.distanceTo(before), 0);
});

function sampleOrbit(body, parent, radius, rate, t) {
  const x = radius * Math.cos(rate * t), z = -radius * Math.sin(rate * t);
  body.center.set(x, 0, z); body.velocity.set(z * rate, 0, -x * rate);
  if (parent) { body.center.add(parent.center); body.velocity.add(parent.velocity); }
}

test('30, 60 and 120 Hz agree over five seconds of flight near 1× and 4× moving bodies', () => {
  function run(fps, multiplier) {
    const bodies = staticSystem();
    const [earth, moon] = bodies;
    const earthRate = multiplier * 2 * Math.PI / 50;
    const moonRate = earthRate + multiplier * 2 * Math.PI / 27;
    const sample = time => {
      sampleOrbit(earth, null, 5.25, earthRate, time);
      sampleOrbit(moon, earth, .3, moonRate, time);
    };
    const f = createFlight();
    sample(0); f.spawn(bodies);
    for (let frame = 1; frame <= 5 * fps; frame++) {
      sample(frame / fps);
      f.update(1 / fps, bodies, { forward: 1, turn: .5, lift: .7 });
      assert.ok(f.position.distanceTo(moon.center) >= moon.radius + .013 - 1e-8);
      assert.ok(f.position.distanceTo(earth.center) >= earth.radius + .0165 - 1e-8);
    }
    return f.position;
  }
  for (const rate of [1, 4]) {
    const expected = run(120, rate);
    for (const fps of [30, 60]) close(run(fps, rate).distanceTo(expected), 0, .001);
  }
});

// Only ordinary control axes are sent to the model; the test pilot turns to face a
// visible target, advances, then lets go near the arrival shell.
function flightAxes(flight, target) {
  const offset = target.center.clone().sub(flight.position);
  const angle = Math.atan2(-offset.x, -offset.z) - flight.heading;
  const error = Math.atan2(Math.sin(angle), Math.cos(angle));
  const gap = offset.length() - target.radius - .009 - Math.max(.004, .06 * target.radius);
  return {
    turn: Math.abs(error) > .12 ? -Math.sign(error) : 0,
    lift: Math.abs(offset.y) > .008 ? Math.sign(offset.y) : 0,
    forward: Math.abs(error) < .5 && gap > .015 ? 1 : 0
  };
}

test('round trip from the normal Earth spawn to the orbiting Moon and back using only thrust and yaw', () => {
  const [earth, moon] = staticSystem(), bodies = [earth, moon];
  const simulate = t => {
    const earthRate = 2 * Math.PI / 50;
    sampleOrbit(earth, null, 5.25, earthRate, t);
    sampleOrbit(moon, earth, .300, earthRate + 2 * Math.PI / 27, t);
  };
  const f = createFlight(); simulate(0); f.spawn(bodies);
  const visits = [];
  for (let i = 1; i <= 3600 && visits.length < 2; i++) {
    simulate(i * STEP);
    const target = f.targetId === 'moon' ? moon : earth;
    f.update(STEP, bodies, flightAxes(f, target));
    if (f.canObserve) {
      visits.push(f.targetId);
      assert.ok(f.clearance > -1e-7 && f.relativeSpeed <= .08);
      assert.equal(f.toggleObserve(), true);
      f.setTarget('earth');
    }
  }
  assert.deepEqual(visits, ['moon', 'earth']);
});

test('a pilot near Jupiter or Saturn can match and observe their moving moons', () => {
  for (const [parentId, id, parentR, radius, orbit, hostOrbit, hostPeriod, period] of [
    ['jupiter','europa',.75,.0275,1.025,9.75,150,12],
    ['saturn','titan',.625,.045,1.625,13,200,30]
  ]) {
    const parent = { id: parentId, parentId:'sun', radius:parentR, center:v(), velocity:v() };
    const satellite = { id, parentId, radius, orbitRadius:orbit, center:v(), velocity:v() };
    const bodies = [...staticSystem(), parent, satellite];
    const update = t => {
      sampleOrbit(parent, null, hostOrbit, 2*Math.PI/hostPeriod, t);
      sampleOrbit(satellite, parent, orbit, 2*Math.PI/hostPeriod + 2*Math.PI/period, t);
    };
    const f = createFlight(); update(0); f.spawn(bodies); f.setTarget(id);
    // Enter from inside the orbital track, ahead of the moon, with only the
    // host's velocity. Both moons start beyond their local reference zone.
    f.position.copy(satellite.center).add(v(-.10, .03, -.40));
    f.velocity.copy(parent.velocity);
    let anchorStep = 0;
    const offset = v();
    for (let i = 1; i <= 3600; i++) {
      update(i * STEP);
      f.update(STEP, bodies, anchorStep ? {} : flightAxes(f, satellite));
      if (!anchorStep && f.canObserve) {
        assert.equal(f.toggleObserve(), true);
        anchorStep = i; offset.subVectors(f.position, satellite.center);
      }
      if (anchorStep && i - anchorStep >= 1200) {
        close(f.position.clone().sub(satellite.center).distanceTo(offset), 0, 1e-4); break;
      }
    }
    assert.ok(anchorStep && anchorStep <= 2400, id + ' must acquire a ten-second observation');
  }
});


// At the faster 6-second period Io is harder to intercept at 1× from
// outside its local velocity reference. The existing user-controlled time
// slider permits a real approach at 0.5× and restoration of 1× after arrival.
test('a pilot can approach Io at half time and keep its 6-second orbit at normal time after observing', () => {
  const parent = { id:'jupiter', parentId:'sun', radius:.75, center:v(), velocity:v() };
  const satellite = { id:'io', parentId:'jupiter', radius:.0325, orbitRadius:.9125, center:v(), velocity:v() };
  const bodies = [...staticSystem(), parent, satellite];
  let simTime=0, speed=.5;
  const hostRate=2*Math.PI/150, moonRate=hostRate+2*Math.PI/6;
  // Real initial Io phase is π (on Jupiter's Sun side).
  const sample = () => {
    sampleOrbit(parent,null,9.75,hostRate,simTime);
    sampleOrbit(satellite,parent,.9125,moonRate,simTime+Math.PI/moonRate);
    parent.velocity.multiplyScalar(speed);
    satellite.velocity.multiplyScalar(speed);
  };
  const f=createFlight();
  sample(); f.spawn(bodies); f.setTarget('io');
  f.position.copy(satellite.center).add(v(.10,.03,.40));
  f.velocity.copy(parent.velocity);
  assert.ok(f.position.distanceTo(satellite.center)>6*satellite.radius);
  let acquireStep=0;
  const offset=v();
  for(let i=1;i<=3600;i++){
    simTime+=STEP*speed;
    sample();
    f.update(STEP,bodies,acquireStep?{}:flightAxes(f,satellite));
    assert.ok(f.position.distanceTo(satellite.center)>=satellite.radius+.013-1e-7);
    if(!acquireStep&&f.canObserve){
      assert.equal(f.toggleObserve(),true);
      acquireStep=i;
      offset.subVectors(f.position,satellite.center);
      speed=1;
    }
    if(acquireStep&&i-acquireStep>=1200){
      close(f.position.clone().sub(satellite.center).distanceTo(offset),0,1e-4);
      assert.equal(f.anchorId,'io');
      break;
    }
  }
  assert.ok(acquireStep&&acquireStep<=2400, 'Io must acquire a ten-second observation');
});
