import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Quaternion, MathUtils } from 'three';
import { BODIES, K, MOONS_MINOR, SPIN_T, TILTS } from '../src/data.js';
import { createArrokothFlightBody } from '../src/kuiper-data.js';
import { minorMoonConfig, orbitAngularSpeed } from '../src/flight-bodies.js';
import { sampleCometAt } from '../src/comet-system.js';
import { createPlutoSystem } from '../src/pluto-system.js';
import { resolveFraming, travelObstacles, occludingBody, CELESTIAL_PROFILES } from '../src/celestial-framing.js';
import { advanceTravel, cameraMargin, checkTravelSegment, planTravel, sampleTravel, travelDuration } from '../src/celestial-travel-path.js';

const configs = [...BODIES, ...MOONS_MINOR.map(minorMoonConfig)];
const ids = configs.map(b => b.id);
const plutoSystem = createPlutoSystem();
const Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const radians = MathUtils.degToRad;
const tilt = id => Y.clone().applyAxisAngle(Z, radians(TILTS[id]));
function phaseFor(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return ((h >>> 0) / 4294967296) * Math.PI * 2;
}

// Same hierarchy as applySceneTime(). None of these samples modify a renderer,
// the ship or any earlier frame. Model time and camera elapsed time are separate.
function snapshotNodes(t) {
  const comet = sampleCometAt(t), binary = plutoSystem.sample(t);
  const nodes = {};
  for (const cfg of configs) {
    const { id, of, orbitFrame } = cfg;
    const phase = cfg.orbitPhase ?? (cfg.tidallyLocked ? phaseFor(id) : 0);
    const angle = t * orbitAngularSpeed(cfg) + phase;
    const orbitRadius = (cfg.orbitD ?? 0) * K;
    const center = new Vector3(orbitRadius, 0, 0).applyAxisAngle(Y, angle);
    if (id === 'pluto' || id === 'charon') center.copy(binary[id].center);
    else if (id === 'comet') center.copy(comet.center);
    else if (of) {
      if (orbitFrame === 'mars-equator') center.applyAxisAngle(Z, radians(TILTS.mars));
      else {
        if (orbitFrame === 'saturn-ring') center.applyAxisAngle(Z, radians(TILTS.saturn));
        center.applyAxisAngle(Y, nodes[of].angle);
      }
      center.add(nodes[of].center);
    }
    nodes[id] = { id, cfg, center, angle, orbitRadius, radius: cfg.R * K };
  }
  return { nodes, comet };
}
function snapshot(t, rate = 1) {
  const { nodes, comet } = snapshotNodes(t);
  // Match the actual flight sample's tangent velocity. A small deterministic
  // difference uses the same orbital hierarchy without copying its dynamics.
  if (rate !== 0) {
    const delta = 1e-5;
    const after = snapshotNodes(t + delta).nodes;
    for (const node of Object.values(nodes)) node.velocity =
      after[node.id].center.clone().sub(node.center).multiplyScalar(rate / delta);
  }
  nodes.saturn.ringNormal = tilt('saturn').applyAxisAngle(Y, nodes.saturn.angle);
  const rings = { uranusRing: true, jupiterRing: true, neptuneNormal: tilt('neptune'),
    uranusNormal: tilt('uranus').applyAxisAngle(Y, nodes.uranus.angle + t * Math.PI * 2 / (SPIN_T.uranus * 3)) };
  return { bodies: travelObstacles(Object.values(nodes), rings), comet, ...rings, marsAxis: tilt('mars') };
}

// Measured desktop HUD at 1280x800. The other three acceptance sizes use synthetic HUD exclusions.
const layouts = [[390,844,28,120,362,560], [844,390,128,72,696,322],
  [1280,800,458,72.828,1098,788], [1920,1080,84,88,1556,968]]
  .map(([viewportWidth,viewportHeight,left,top,right,bottom]) =>
    ({ viewportWidth,viewportHeight,safeRect:{left,top,right,bottom} }));
function runPath(sourceId, id, layout, at, fps = 60, gap = false, lateVisibility = null) {
  const start = at(0);
  const from = resolveFraming({ ...start, ...layout, id: sourceId });
  if (!from) return 'missing source';
  const framing = resolveFraming({ ...start, ...layout, id, eye: from.eye });
  if (!framing) return 'missing target';
  let plan = planTravel({ from, framing, sourceId, bodies: start.bodies });
  if (!plan?.durationMs) return 'blocked start';
  const durationMs = plan.durationMs;
  let previous = from, previousBodies = start.bodies;
  for (let i = 0; i <= Math.ceil(durationMs * fps / 1000); i++) {
    const elapsed = Math.min(durationMs, 1000 * i / fps + (gap && i > fps / 2 ? 250 : 0));
    const { bodies } = at(elapsed / 1000);
    const result = advanceTravel(plan, elapsed, bodies, previous, previousBodies);
    plan = result.plan;
    const pose = result.pose;
    if (plan.fallbackReason) return 'fallback ' + plan.fallbackReason + ' ' + i;
    if (!pose || !result.safe || !(result.minClearance >= 0)) return 'unsafe ' + result.blocker + ' ' + i;
    if (plan.replans > 2 || plan.durationMs !== durationMs) return 'timing';
    if (Math.abs(pose.quaternion.lengthSq() - 1) > 1e-6 || pose.quaternion.dot(previous.quaternion) < 0) return 'rotation';
    if (lateVisibility && pose.progress >= .62) {
      lateVisibility.samples++;
      const target = bodies.find(b => b.id === id);
      const occultingId = occludingBody(pose.eye, target.center, bodies, id);
      if (occultingId) {
        lateVisibility.center++;
        const blocker = bodies.find(b => b.id === occultingId);
        const targetRelative = target.center.clone().sub(pose.eye);
        const blockerRelative = blocker.center.clone().sub(pose.eye);
        const targetAngular = Math.asin(Math.min(1,target.radius / targetRelative.length()));
        const blockerAngular = Math.asin(Math.min(1,blocker.radius / blockerRelative.length()));
        if (blockerAngular >= targetAngular + targetRelative.angleTo(blockerRelative)) lateVisibility.full++;
      }
    }
    if (pose.done) {
      const target = bodies.find(b => b.id === id);
      if (Math.abs(elapsed - durationMs) > 1e-6) return 'duration';
      if (occludingBody(pose.eye, target.center, bodies, id)) return 'occlusion';
      if (pose.target.distanceTo(target.center) > 1e-6) return 'target';
      if (Math.abs(pose.eye.distanceTo(target.center) - plan.framing.distance) > 1e-6) return 'handoff';
      return null;
    }
    previous = pose; previousBodies = bodies;
  }
  return 'timeout';
}

test('M1 · all 420 directed routes × four screen sizes × four epochs, 60 Hz moving worlds', t => {
  assert.deepEqual([...ids].sort(), Object.keys(CELESTIAL_PROFILES).sort());
  assert.equal(ids.length, 21);
  let count = 0;
  const lateVisibility = {samples:0, center:0, full:0};
  const errors = [];
  for (const t of [0, 45, 90, 135]) {
    const cache = new Map();
    function at(dt) {
      if (!cache.has(dt)) cache.set(dt, snapshot(t + dt));
      return cache.get(dt);
    }
    for (const layout of layouts) {
      for (const source of ids) for (const id of ids) {
        if (source === id) continue;
        const failure = runPath(source, id, layout, at, 60, false, lateVisibility);
        count++;
        if (failure) errors.push([t,layout.viewportWidth,source,id,failure].join(' '));
      }
    }
  }
  assert.equal(count, 6720);
  assert.equal(errors.length, 0, errors.length + ' failed\n' + errors.slice(0, 30).join('\n'));
  assert.ok(lateVisibility.samples > 0);
  assert.equal(lateVisibility.full, 0, 'Full target occultation during final 38%');
  t.diagnostic('Late-phase visibility: ' + JSON.stringify(lateVisibility));
});

test('M2 · 6 routes at three orbit rates × three frame rates and a rate change with a 250ms stall', () => {
  const errors = [];
  for (const [source,id] of [['saturn','titan'],['earth','mars'],['earth','saturn'],
    ['mars','phobos'],['pluto','charon'],['sun','comet']]) {
    for (const fps of [30,60,120]) for (const rate of [0,1,4,'change']) {
      const failure = runPath(source, id, layouts[2],
        dt => snapshot(rate === 'change' ? dt + 3 * Math.max(0, dt - .5) : dt * rate,
          rate === 'change' ? dt > .5 ? 4 : 1 : rate), fps, rate === 'change');
      if (failure) errors.push([source,id,rate,fps,failure].join(' '));
    }
  }
  assert.deepEqual(errors, []);
});

test('M3 · swept sphere and annulus test includes both moving endpoints, annular holes and parallel rays', () => {
  const planet = { id: 'a', center: new Vector3(), radius: .4,
    ring: { inner: 1, outer: 2, normal: Y.clone() } };
  const world = [planet];
  const sweep = (a,b) => checkTravelSegment(new Vector3(...a), new Vector3(...b), world, world);
  assert.equal(sweep([0,-3,0],[0,3,0]).blocker, 'a');
  assert.equal(sweep([1.5,-1,0],[1.5,1,0]).blocker, 'a-ring');
  assert.equal(sweep([.7,-1,0],[.7,1,0]).safe, true);
  assert.equal(sweep([.7,0,0],[3,0,0]).safe, false);
  assert.equal(sweep([.7,.1,0],[3,.1,0]).safe, true);
  assert.equal(sweep([2.1,0,0],[2.1,0,0]).safe, true);
  assert.equal(sweep([.401,0,0],[.401,0,0]).safe, false);
  assert.equal(sweep([NaN,0,0],[0,0,0]).safe, false);
  const stationary = new Vector3();
  assert.equal(checkTravelSegment(stationary, stationary, [{ ...planet, center: new Vector3(0,3,0) }],
    [{ ...planet, center: new Vector3(0,-3,0) }]).safe, false);
});

test('M3 · opposite bodies, pole views, coincident endpoints and unavailable targets', () => {
  const start = snapshot(0);
  const { bodies } = start;
  const framing = resolveFraming({ ...start, ...layouts[2], id: 'earth' });
  const from = { ...framing, eye: new Vector3(-5,0,0), quaternion: new Quaternion(), fovY: 67,
    zoom: 1.2, principalPointPx: [510,380] };
  const plan = planTravel({ from, framing, bodies });
  assert.ok(plan.durationMs > 0);
  assert.ok(plan.table.length >= 65 && plan.table.length <= 257);
  for (let i = 1; i < plan.table.length; i++) assert.ok(plan.table[i] >= plan.table[i - 1]);
  const first = sampleTravel(plan, 0, framing.center);
  assert.deepEqual(first.eye, from.eye);
  assert.deepEqual(first.quaternion, from.quaternion);
  assert.deepEqual(first.principalPointPx, from.principalPointPx);
  assert.equal(first.fovY, 67);
  assert.equal(first.zoom, 1.2);
  const equal = planTravel({ from: framing, framing, bodies });
  assert.equal(sampleTravel(equal, 900, framing.center).eye.distanceTo(framing.eye) < 1e-7, true);
  for (const pole of [-1,1]) {
    const raised = { ...from, eye: framing.center.clone().addScaledVector(Y, pole * 3) };
    const polar = planTravel({ from: raised, framing, bodies });
    const pose = sampleTravel(polar, 1, framing.center);
    assert.ok(Math.abs(pose.quaternion.lengthSq() - 1) < 1e-7);
  }
  assert.equal(advanceTravel(plan, 100, [], first, bodies).pose, null);
  assert.equal(planTravel({ from: { ...from, eye: new Vector3(Infinity,0,0) }, framing, bodies }), null);
  assert.ok(cameraMargin({ ...from, principalPointPx: [20,30], near:.05 }, 1600,400) > .1);
});

test('M4 · 7 U and 16 U are inclusive, same-system proximity is required and reduced motion wins', () => {
  const start = snapshot(0);
  const { bodies } = start;
  const from = resolveFraming({ ...start, ...layouts[2], id: 'earth' });
  const mars = resolveFraming({ ...start, ...layouts[2], id: 'mars' });
  const args = { from, framing:mars, sourceId:'earth', bodies };
  const orbit = bodies.find(b => b.id === 'earth').orbitRadius;
  const target = bodies.find(b => b.id === 'mars');
  for (const delta of [-1e-6,0,1e-6]) {
    target.orbitRadius = orbit + 7 + delta;
    assert.equal(travelDuration(args), delta < 0 ? 2100 : 2600);
    const eye = mars.center.clone().addScaledVector(Y, 16 + delta);
    assert.equal(travelDuration({ ...args, sourceId:null, from:{eye} }), delta < 0 ? 2100 : 2600);
  }
  const moon = resolveFraming({ ...start, ...layouts[2], id:'moon' });
  assert.equal(travelDuration({ ...args, framing:moon }), 1300);
  assert.equal(travelDuration({ ...args, framing:moon, from:{eye:new Vector3()} }), 2100);
  assert.equal(travelDuration({ ...args, reduceMotion:true }), 0);
  assert.equal(travelDuration({ ...args, captureMode:true }), 0);
  for (const id of ids) assert.equal(travelDuration({ ...args, sourceId:id, framing:{id} }), 0);
});

test('Arrokoth · 42 extra directed routes when registered, and cancellation if the target goes away', () => {
  const extra = createArrokothFlightBody();
  const cache = new Map();
  function at(dt) {
    if (!cache.has(dt)) {
      const state = snapshot(dt);
      state.bodies.push(extra);
      cache.set(dt, state);
    }
    return cache.get(dt);
  }
  for (const id of ids) {
    assert.equal(runPath(id, extra.id, layouts[2], at), null, id + ' outbound');
    assert.equal(runPath(extra.id, id, layouts[2], at), null, id + ' inbound');
  }
  const start = at(0);
  const from = resolveFraming({ ...start, ...layouts[2], id: 'mars' });
  const framing = resolveFraming({ ...start, ...layouts[2], id: extra.id });
  const plan = planTravel({ from, framing, bodies:start.bodies });
  const removed = snapshot(.05).bodies;
  assert.equal(resolveFraming({ ...layouts[2], id: extra.id, bodies:removed }), null);
  assert.equal(advanceTravel(plan, 50, removed, from, start.bodies).pose, null);
});

test('motion reduction, logarithmic lens interpolation, bounded velocity carry and blocked-path fallback', () => {
  const start = snapshot(45);
  const { bodies } = start;
  const from = { ...resolveFraming({ ...start, ...layouts[2], id: 'earth' }), fovY: 60, zoom: 1.25 };
  const framing = resolveFraming({ ...start, ...layouts[2], id: 'mars' });
  const params = { from, framing, bodies, sourceId:'earth' };
  const velocity = framing.eye.clone().sub(from.eye).multiplyScalar(1e5);
  const plan = planTravel({ ...params, velocity });
  const reference = planTravel(params);
  const carried = sampleTravel(plan, 50, framing.center);
  const still = sampleTravel(reference, 50, framing.center);
  assert.ok(carried.eye.distanceTo(still.eye) <= from.eye.distanceTo(framing.eye) * .03 + 1e-8);
  assert.equal(planTravel({ ...params, velocity:velocity.clone().negate() }).velocity, null);
  const mid = sampleTravel(plan, plan.durationMs * .5, framing.center);
  const tan = pose => Math.tan(radians(pose.fovY * .5)) / pose.zoom;
  assert.ok(Math.abs(tan(mid) - Math.sqrt(tan(from) * tan(framing))) < 1e-8);
  const instant = planTravel({ ...params, reduceMotion:true });
  const direct = advanceTravel(instant, 0, bodies, from, bodies);
  assert.equal(direct.plan.durationMs, 0);
  assert.equal(direct.pose.done, true);
  assert.ok(direct.pose.eye.distanceTo(framing.eye) < 1e-8);
  const trapped = { ...from, eye:from.center.clone() };
  const fallback = planTravel({ ...params, from:trapped });
  assert.equal(fallback.fallbackReason, 'blocked-path');
  assert.equal(advanceTravel(fallback, 0, bodies, trapped, bodies).pose.done, true);
  const blocked = [...bodies, { id:'blocker', center:framing.eye, radius:.1 }];
  assert.equal(advanceTravel(fallback, 0, blocked, trapped, bodies).pose, null);
});

test('malformed viewport, focus, target radius and direction are rejected before planning', () => {
  const start = snapshot(0);
  const from = resolveFraming({ ...start, ...layouts[2], id:'earth' });
  const framing = resolveFraming({ ...start, ...layouts[2], id:'moon' });
  const params = { from, framing, bodies:start.bodies, sourceId:'earth' };
  for (const invalid of [
    { viewportWidth: 0 }, { viewportHeight: Infinity }, { focusDistance: NaN },
    { focusDistance: -1 }, { distance: 0 }, { direction:new Vector3() },
    { principalPointPx: [0, NaN] },
  ]) assert.equal(planTravel({ ...params, framing:{ ...framing, ...invalid } }), null);
  assert.equal(planTravel({ ...params, from:{ ...from, focusDistance:NaN } }), null);
  assert.equal(planTravel({ ...params, bodies:null }), null);
  assert.equal(planTravel({ ...params, bodies:start.bodies.map(body => body.id === framing.id
    ? { ...body, radius: NaN } : body) }), null);
  assert.equal(planTravel({ ...params, framing:{ ...framing, direction:{x:0,y:1,z:0} } }), null);
  assert.equal(cameraMargin({ ...framing, viewportHeight:0 }), Infinity);
});

test('zero-time travel preserves the last drawn pose even after the world has advanced', () => {
  const start = snapshot(0), later = snapshot(.25);
  const from = resolveFraming({ ...start, ...layouts[2], id:'earth' });
  const framing = resolveFraming({ ...start, ...layouts[2], id:'moon' });
  const plan = planTravel({ from, framing, bodies:start.bodies, sourceId:'earth' });
  const moon = later.bodies.find(b => b.id === 'moon');
  const earth = later.bodies.find(b => b.id === 'earth');
  const first = sampleTravel(plan, 0, moon.center, from, earth.center);
  assert.deepEqual(first.eye, from.eye);
  assert.ok(first.quaternion.angleTo(from.quaternion) < 1e-7);
  assert.equal(first.fovY, from.fovY);
  assert.equal(first.zoom, from.zoom);
  assert.deepEqual(first.principalPointPx, from.principalPointPx);
});

test('effective lens interpolation also works when the goal lens retains a non-unit zoom', () => {
  const start = snapshot(0);
  const from = { ...resolveFraming({ ...start, ...layouts[2], id:'earth' }), fovY:64, zoom:1.4 };
  const framing = { ...resolveFraming({ ...start, ...layouts[2], id:'mars' }), fovY:50, zoom:1.6 };
  const plan = planTravel({ from, framing, bodies:start.bodies, sourceId:'earth' });
  const tan = pose => Math.tan(radians(pose.fovY * .5)) / pose.zoom;
  const mid = sampleTravel(plan, plan.durationMs * .5, framing.center);
  const last = sampleTravel(plan, plan.durationMs, framing.center);
  assert.ok(Math.abs(tan(mid) - Math.sqrt(tan(from) * tan(framing))) < 1e-8);
  assert.equal(last.zoom, 1.6);
  assert.equal(last.fovY, 50);
});

test('advisory forecast falls back safely for malformed velocities and cyclical body parents', () => {
  const start = snapshot(0, 0);
  const from = resolveFraming({ ...start, ...layouts[2], id:'earth' });
  const framing = resolveFraming({ ...start, ...layouts[2], id:'mars' });
  const params = { from, framing, bodies:start.bodies, sourceId:'earth' };
  const staticPlan = planTravel(params);
  assert.ok(staticPlan.durationMs > 0);
  const variants = [
    start.bodies.map(b => b.id === 'mercury' ? { ...b, velocity: new Vector3(NaN,0,0) } : b),
    start.bodies.map(b => b.id === 'mercury' ? { ...b, velocity: new Vector3(Number.MAX_VALUE,0,0) } : b),
    start.bodies.map(b => b.id === 'mercury' ? { ...b, cfg:{ ...b.cfg, of:'venus' }, velocity:new Vector3(.1,0,0) }
      : b.id === 'venus' ? { ...b, cfg:{ ...b.cfg, of:'mercury' } } : b),
    start.bodies.map(b => b.id === 'mercury' ? { ...b, cfg:{ ...b.cfg, of:'mercury' }, velocity:new Vector3(.1,0,0) } : b)
  ];
  for (const bodies of variants) {
    const result = planTravel({ ...params, bodies });
    assert.ok(result);
    assert.equal(result.durationMs, staticPlan.durationMs);
    assert.deepEqual(result.points, staticPlan.points);
  }
});
