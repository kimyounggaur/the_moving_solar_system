import { Euler, MathUtils, Quaternion, Vector3 } from 'three';

export const SHIP_LENGTH = 0.012;
export const STEP = 1 / 120;
const STEP_EPSILON = 1e-10;
const HULL = 0.009;
const SKIN = 1e-7;
const RESUME_STEPS = 15; // Check 125 ms ahead at the existing 120 Hz cadence.
const UP = new Vector3(0, 1, 0);
const finite = (v) => v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
const padding = (body) => Math.max(0.004, body.radius * 0.06);
const safetyRadius = (body) => body.radius + padding(body) + HULL;
const smooth = (v) => MathUtils.smoothstep(v, 0, 1);
const clampAxis = (v) => Number.isFinite(v) ? MathUtils.clamp(v, -1, 1) : 0;
const moveTowards = (v, goal, limit) => v + MathUtils.clamp(goal - v, -limit, limit);
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const FLIGHT_SPEED_PROFILES = Object.freeze({
  precision: Object.freeze({forward: 0.06, reverse: 0.04, lift: 0.04}),
  explore: Object.freeze({forward: 1, reverse: 0.3, lift: 0.4}),
  rapid: Object.freeze({forward: 2.4, reverse: 0.65, lift: 0.8}),
});
const cruiseAtGap = gap => smooth((Math.max(0, gap) - 0.06) / (1.2 - 0.06));
const brakeAtCruise = cruise => MathUtils.lerp(0.30, 2.4, cruise);

// Samples must come from the same physical frame as the target's body record.
export function measureApproach(position, velocity, target, availableBrake, latency = .125) {
  if (!finite(position) || !finite(velocity) || !finite(target?.center) ||
      !finite(target.speed) || !(target.radius > 0) || !Number.isFinite(target.radius) ||
      !(availableBrake > 0) || !Number.isFinite(availableBrake)) return null;
  const offset = position.clone().sub(target.center);
  const distance = offset.length();
  if (!(distance > 0) || !Number.isFinite(distance)) return null;
  const relative = velocity.clone().sub(target.speed);
  const relativeSpeed = relative.length();
  const signedClosing = -relative.dot(offset.multiplyScalar(1 / distance));
  if (!Number.isFinite(relativeSpeed) || !Number.isFinite(signedClosing)) return null;
  const clearance = distance - safetyRadius(target);
  const closing = Math.max(0, signedClosing);
  const brakeDistance = closing * closing / (2 * availableBrake);
  const warning = clearance < 0 ? 'collision' :
    closing > .01 && brakeDistance + closing * latency + .004 >= clearance ? 'brake' :
    clearance <= Math.max(.03, .5 * target.radius) && relativeSpeed > .08 && closing < .08 ? 'lateral' : null;
  return { surfaceDistance: Math.max(0, distance - target.radius), clearance, relativeSpeed,
    signedClosing, brakeDistance, availableBrake, warning };
}

// Distance to the boundary of a sphere or a finite, tilted annular slab. The
// radial/axial coordinates are in the ring frame; spin about its normal is immaterial.
function surface(relative, body, isRing, margin, normal) {
  if (!isRing) {
    const length = relative.length();
    if (length > 1e-12) normal.copy(relative).divideScalar(length);
    else normal.copy(UP);
    return length - body.radius - margin;
  }
  const axis = body.normal;
  const height = relative.dot(axis);
  normal.copy(relative).addScaledVector(axis, -height);
  const radius = normal.length();
  if (radius > 1e-12) normal.divideScalar(radius);
  else {
    normal.set(1, 0, 0).addScaledVector(axis, -axis.x);
    if (normal.lengthSq() < 1e-12) normal.set(0, 0, 1);
    normal.normalize();
  }
  const inner = body.radius * 1.24 - margin;
  const outer = body.radius * 2.27 + margin;
  const radial = Math.max(inner - radius, radius - outer);
  const axial = Math.abs(height) - margin;
  const radialSign = inner - radius > radius - outer ? -1 : 1;
  const heightSign = height < 0 ? -1 : 1;
  if (radial > 0 && axial > 0) {
    normal.multiplyScalar(radialSign * radial).addScaledVector(axis, heightSign * axial).normalize();
    return Math.hypot(radial, axial);
  }
  if (axial > radial) normal.copy(axis).multiplyScalar(heightSign);
  else normal.multiplyScalar(radialSign);
  return Math.max(radial, axial);
}

// Warp candidates and the actual arrival use the same hull/ring clearance as
// normal flight, plus a two-ship-length buffer and one fixed step of motion.
export function isFlightWaypointSafe(position, bodies) {
  if (!finite(position) || !Array.isArray(bodies)) return false;
  const offset = new Vector3(), normal = new Vector3(), ringAxis = new Vector3();
  for (const body of bodies) {
    if (!finite(body?.center) || !(body.radius > 0) || !Number.isFinite(body.radius) ||
        (body.velocity != null && !finite(body.velocity))) return false;
    const speed = body.velocity ? Math.hypot(body.velocity.x, body.velocity.y, body.velocity.z) : 0;
    const margin = HULL + padding(body) + SHIP_LENGTH * 2 + speed * STEP;
    offset.subVectors(position, body.center);
    if (!Number.isFinite(margin) || surface(offset, body, false, margin, normal) <= 0) return false;
    if (body.ringNormal != null) {
      if (!finite(body.ringNormal) || ringAxis.copy(body.ringNormal).lengthSq() <= 0.5) return false;
      if (surface(offset, { radius: body.radius, normal: ringAxis.normalize() }, true, margin, normal) <= 0) return false;
    }
  }
  return true;
}

function firstContact(start, delta, body, margin) {
  const a = delta.lengthSq();
  if (a < 1e-20) return Infinity;
  const b = start.dot(delta);
  const c = start.lengthSq();
  const sphere = body.radius + margin;
  const disc = b * b - a * (c - sphere * sphere);
  let first = Infinity;
  if (disc > 0 && b < 0) {
    const t = (-b - Math.sqrt(disc)) / a;
    if (t >= -1e-10 && t <= 1) first = Math.max(0, t);
  }
  if (!body.ring) return first;

  const h = start.dot(body.normal);
  const dh = delta.dot(body.normal);
  const rr = Math.max(0, c - h * h);
  const rd = b - h * dh;
  const dd = Math.max(0, a - dh * dh);
  const inner2 = (body.radius * 1.24 - margin) ** 2;
  const outer2 = (body.radius * 2.27 + margin) ** 2;
  if (Math.abs(dh) > 1e-12) {
    const t = (-Math.sign(dh) * margin - h) / dh;
    const radial2 = rr + 2 * rd * t + dd * t * t;
    if (t >= -1e-10 && t <= 1 && radial2 >= inner2 && radial2 <= outer2) first = Math.min(first, Math.max(0, t));
  }
  if (dd > 1e-20) {
    for (const [r2, side] of [[outer2, -1], [inner2, 1]]) {
      const discriminant = rd * rd - dd * (rr - r2);
      if (discriminant <= 0) continue;
      const t = (-rd + side * Math.sqrt(discriminant)) / dd;
      if (t >= -1e-10 && t <= 1 && Math.abs(h + dh * t) <= margin) first = Math.min(first, Math.max(0, t));
    }
  }
  return first;
}

export function createFlight({ reduceMotion = false } = {}) {
  const position = new Vector3(), velocity = new Vector3(), quaternion = new Quaternion();
  const records = new Map();
  const systems = new Map();
  const euler = new Euler(0, 0, 0, 'YXZ');
  const headingVector = new Vector3(), desired = new Vector3(), reference = new Vector3();
  const relative = new Vector3(), normal = new Vector3(), delta = new Vector3();
  const proposed = new Vector3(), start = new Vector3(), anchorOffset = new Vector3();
  const obstacleMotion = new Vector3(), hitNormal = new Vector3(), remainder = new Vector3();
  const frameVelocity = new Vector3(), previousReference = new Vector3();
  let hasReference = false;
  let heading = 0, pitch = 0, yawRate = 0, targetId = null, anchorId = null;
  let parked = false, canObserve = false, dwell = 0, relativeSpeed = 0, clearance = Infinity;
  let stepRemaining = 0, systemId = null, resample = true, spawned = false;
  let speedProfile = null;
  let navigationRevision = 0, travelMotion = null;
  const lastPosition = new Vector3();
  let lastHeading = 0, lastPitch = 0;

  function recoverPose() {
    invalidateTravelMotion();
    position.copy(lastPosition);
    velocity.set(0, 0, 0);
    heading = lastHeading; pitch = lastPitch; yawRate = 0;
    quaternion.setFromEuler(euler.set(pitch, heading, 0, 'YXZ'));
    anchorId = null; clearArrival();
    resample = true; stepRemaining = 0; hasReference = false;
    return 'recovered';
  }

  function cacheBodies(bodies, dt) {
    for (const r of records.values()) r.valid = false;
    for (const system of systems.values()) system.valid = false;
    for (const source of bodies) {
      if (!source || !finite(source.center) || !(source.radius > 0) || !Number.isFinite(source.radius)) continue;
      let r = records.get(source.id);
      const fresh = !r || resample;
      if (!r) {
        r = { id: source.id, sample: source.center.clone(), prev: source.center.clone(), center: source.center.clone(),
          from: source.center.clone(), speed: new Vector3(), sampledSpeed: new Vector3(),
          previousSpeed: new Vector3(), normal: UP.clone() };
        records.set(source.id, r);
      }
      r.valid = true;
      r.parentId = source.parentId;
      r.systemId = null;
      const systemSource = source.system;
      if (systemSource && finite(systemSource.center) && finite(systemSource.velocity) &&
          Number.isFinite(systemSource.innerRadius) && Number.isFinite(systemSource.outerRadius) &&
          systemSource.outerRadius > systemSource.innerRadius && systemSource.innerRadius >= 0) {
        r.systemId = systemSource.id;
        let system = systems.get(systemSource.id);
        const freshSystem = !system || resample;
        if (!system) {
          system = { sample: systemSource.center.clone(), prev: systemSource.center.clone(),
            center: systemSource.center.clone(), from: systemSource.center.clone(),
            speed: systemSource.velocity.clone(), sampledSpeed: systemSource.velocity.clone(),
            previousSpeed: systemSource.velocity.clone(), valid: false };
          systems.set(systemSource.id, system);
        }
        if (!system.valid) {
          system.valid = true;
          system.innerRadius = systemSource.innerRadius;
          system.outerRadius = systemSource.outerRadius;
          system.prev.copy(system.sample);
          system.sample.copy(systemSource.center);
          system.previousSpeed.copy(system.sampledSpeed);
          system.sampledSpeed.copy(systemSource.velocity);
          system.interpolateOrbit = !freshSystem;
          if (freshSystem) {
            system.prev.copy(system.sample);
            system.center.copy(system.sample);
            system.previousSpeed.copy(system.sampledSpeed);
            system.speed.copy(system.sampledSpeed);
          }
        }
      }
      r.radius = source.radius;
      r.orbitRadius = source.orbitRadius;
      r.ring = finite(source.ringNormal) && source.ringNormal.lengthSq() > 0.5;
      if (r.ring) r.normal.copy(source.ringNormal).normalize();
      r.prev.copy(r.sample);
      r.sample.copy(source.center);
      r.interpolateOrbit = !fresh && finite(source.velocity);
      r.previousSpeed.copy(r.sampledSpeed);
      if (finite(source.velocity)) r.sampledSpeed.copy(source.velocity);
      else if (!resample && dt > 0) r.sampledSpeed.subVectors(r.sample, r.prev).divideScalar(dt);
      else r.sampledSpeed.set(0, 0, 0);
      if (fresh) {
        r.prev.copy(r.sample);
        r.from.copy(r.sample);
        r.center.copy(r.sample);
        r.previousSpeed.copy(r.sampledSpeed);
        r.speed.copy(r.sampledSpeed);
      }
      r.zone = r.radius * 4;
    }
    for (const [id, r] of records) {
      if (!r.valid) { records.delete(id); continue; }
      if (r.parentId && r.parentId !== 'sun') {
        const parent = records.get(r.parentId);
        if (parent) parent.zone = Math.max(parent.zone, (r.orbitRadius || r.sample.distanceTo(parent.sample)) * 1.5);
      }
    }
    for (const [id, system] of systems) if (!system.valid) systems.delete(id);
    resample = false;
  }

  function nearestGap(point, ahead = 0) {
    let gap = Infinity;
    for (const body of records.values()) {
      relative.subVectors(point, body.center);
      if (ahead) relative.addScaledVector(body.speed, -ahead);
      const margin = HULL + padding(body);
      gap = Math.min(gap, surface(relative, body, false, margin, normal));
      if (body.ring) gap = Math.min(gap, surface(relative, body, true, margin, normal));
    }
    return gap;
  }

  function referenceVelocity() {
    reference.set(0, 0, 0);
    for (const [id, system] of systems) {
      const distance = position.distanceTo(system.center);
      if (distance >= system.outerRadius) continue;
      const influence = smooth((system.outerRadius - distance) / (system.outerRadius - system.innerRadius));
      reference.copy(system.speed);
      let totalWeight = 0;
      for (const body of records.values()) {
        if (body.systemId !== id) continue;
        const inner = 2 * body.radius + HULL + padding(body);
        const outer = 6 * body.radius + HULL + padding(body);
        body.referenceWeight = smooth((outer - position.distanceTo(body.center)) / (outer - inner));
        totalWeight += body.referenceWeight;
      }
      for (const body of records.values()) {
        if (body.systemId !== id) continue;
        reference.addScaledVector(delta.subVectors(body.speed, system.speed), body.referenceWeight / Math.max(1, totalWeight));
      }
      reference.multiplyScalar(influence);
      systemId = null;
      return reference;
    }
    let system = records.get(systemId);
    if (!system || position.distanceTo(system.center) > system.zone * 1.1) {
      system = undefined;
      let nearest = 1;
      for (const r of records.values()) {
        if (r.systemId || r.id === 'sun' || (r.parentId && r.parentId !== 'sun')) continue;
        const distance = position.distanceTo(r.center) / r.zone;
        if (distance < nearest) { system = r; nearest = distance; }
      }
    }
    systemId = system?.id ?? null;
    if (!system) return reference;
    const ratio = position.distanceTo(system.center) / system.zone;
    reference.copy(system.speed).multiplyScalar(smooth((1 - ratio) / 0.2));
    let moon = null, bestWeight = 0;
    for (const r of records.values()) {
      if (r.parentId !== system.id) continue;
      const weight = smooth((6 - position.distanceTo(r.center) / r.radius) / 4);
      if (weight > bestWeight) { moon = r; bestWeight = weight; }
    }
    if (moon) reference.lerp(moon.speed, bestWeight);
    return reference;
  }

  function clearArrival() { dwell = 0; canObserve = false; }
  function releaseAnchor() {
    invalidateTravelMotion();
    const anchor = records.get(anchorId);
    if (anchor && !parked) velocity.copy(anchor.speed);
    if (parked) velocity.set(0, 0, 0);
    if (anchorId) hasReference = false;
    anchorId = null;
    clearArrival();
  }

  function approachExcess(body, isRing, decel, point, speed, ahead = 0) {
    relative.subVectors(point, body.center);
    if (ahead) relative.addScaledVector(body.speed, -ahead);
    const gap = surface(relative, body, isRing, HULL + padding(body), normal);
    const inward = (speed.x - body.speed.x) * -normal.x +
      (speed.y - body.speed.y) * -normal.y + (speed.z - body.speed.z) * -normal.z;
    return inward - Math.sqrt(2 * decel * Math.max(0, gap));
  }

  function limitApproach(body, isRing, decel) {
    const excess = approachExcess(body, isRing, decel, position, velocity);
    if (excess > 0) velocity.addScaledVector(normal, excess);
  }

  function invalidateTravelMotion() {
    navigationRevision++;
    travelMotion = null;
  }

  // Keep the snapshot private to this flight instance. Anchored ships always
  // use the live body's speed, and ordinary mode 4 starts without momentum.
  function captureTravelMotion() {
    if (!spawned || parked || anchorId || !finite(position) || !finite(velocity)) return null;
    travelMotion = {
      token: {}, parkedOnce: false, targetId, speedProfile, navigationRevision,
      position: position.clone(), velocity: velocity.clone(),
    };
    return travelMotion.token;
  }

  function safeToResume(speed) {
    // Sweep relative to every moving hull and annulus. A small obstacle may
    // cross the entire path between two of the discrete braking checks.
    if (!records.size || !Number.isFinite(speed.lengthSq())) return false;
    for (const body of records.values()) {
      relative.subVectors(position, body.center);
      delta.subVectors(speed, body.speed).multiplyScalar(RESUME_STEPS * STEP);
      // Components can be finite even when the contact discriminant would
      // overflow. Treat such a sample as unsafe, not as a clear sweep.
      const distanceSq = relative.lengthSq(), displacementSq = delta.lengthSq();
      if (!finite(relative) || !finite(delta) || !Number.isFinite(distanceSq) ||
          !Number.isFinite(displacementSq) || !Number.isFinite(distanceSq * displacementSq) ||
          firstContact(relative, delta, body, HULL + padding(body)) <= 1) return false;
    }
    for (let i = 0; i <= RESUME_STEPS; i++) {
      const ahead = i * STEP;
      proposed.copy(position).addScaledVector(speed, ahead);
      const gap = nearestGap(proposed, ahead);
      if (!Number.isFinite(gap) || gap <= SKIN) return false;
      const brake = brakeAtCruise(cruiseAtGap(gap));
      for (const body of records.values()) {
        const hullExcess = approachExcess(body, false, brake, proposed, speed, ahead);
        if (!Number.isFinite(hullExcess) || hullExcess > 0) return false;
        if (body.ring) {
          const ringExcess = approachExcess(body, true, brake, proposed, speed, ahead);
          if (!Number.isFinite(ringExcess) || ringExcess > 0) return false;
        }
      }
    }
    return true;
  }

  function restoreTravelMotion(token) {
    if (!travelMotion || travelMotion.token !== token) return false;
    const saved = travelMotion;
    travelMotion = null;
    if (parked || !saved.parkedOnce || anchorId || navigationRevision !== saved.navigationRevision ||
        targetId !== saved.targetId || (targetId && !records.has(targetId)) || speedProfile !== saved.speedProfile ||
        !position.equals(saved.position) || velocity.lengthSq() !== 0 || !safeToResume(saved.velocity)) return false;
    velocity.copy(saved.velocity);
    return true;
  }

  function pushOut(point, finish) {
    for (let pass = 0; pass < 3; pass++) {
      let corrected = false;
      for (const body of records.values()) {
        const center = finish ? body.center : body.from;
        const count = body.ring ? 2 : 1;
        for (let i = 0; i < count; i++) {
          relative.subVectors(point, center);
          const gap = surface(relative, body, i === 1, HULL + padding(body), normal);
          if (gap >= 0) continue;
          point.addScaledVector(normal, SKIN - gap);
          corrected = true;
        }
      }
      if (!corrected) break;
    }
  }

  function resolveMotion(end) {
    start.copy(position);
    pushOut(start, false);
    let elapsed = 0;
    for (let contact = 0; contact < 4; contact++) {
      let earliest = Infinity, hit;
      for (const body of records.values()) {
        obstacleMotion.subVectors(body.center, body.from);
        relative.subVectors(start, body.from).addScaledVector(obstacleMotion, -elapsed);
        delta.subVectors(end, start).addScaledVector(obstacleMotion, elapsed - 1);
        const t = firstContact(relative, delta, body, HULL + padding(body));
        if (t >= earliest) continue;
        earliest = t; hit = body;
        relative.addScaledVector(delta, t);
        const sphereGap = surface(relative, body, false, HULL + padding(body), hitNormal);
        if (body.ring && Math.abs(sphereGap) > 1e-6) surface(relative, body, true, HULL + padding(body), hitNormal);
      }
      if (!hit) break;
      elapsed += (1 - elapsed) * earliest;
      start.lerp(end, earliest).addScaledVector(hitNormal, SKIN);
      obstacleMotion.subVectors(hit.center, hit.from);
      remainder.subVectors(end, start).addScaledVector(obstacleMotion, elapsed - 1);
      const inward = Math.min(0, remainder.dot(hitNormal));
      remainder.addScaledVector(hitNormal, -inward);
      end.copy(start).addScaledVector(obstacleMotion, 1 - elapsed).add(remainder);
      const speedIn = Math.min(0, delta.subVectors(velocity, hit.speed).dot(hitNormal));
      velocity.addScaledVector(hitNormal, -speedIn);
    }
    pushOut(end, true);
    if (travelMotion && parked && !position.equals(end)) invalidateTravelMotion();
    position.copy(end);
  }

  function steer(axes) {
    const turn = axes.brake ? 0 : clampAxis(axes.turn), forward = axes.brake ? 0 : clampAxis(axes.forward);
    const lift = axes.brake ? 0 : clampAxis(axes.lift);
    yawRate = moveTowards(yawRate, -turn * Math.PI / 2, STEP * Math.PI / 2 / 0.15);
    const steeringHeading = heading + yawRate * STEP;
    const gap = Math.max(0, nearestGap(position));
    const cruise = cruiseAtGap(gap);
    const nearSpeed = MathUtils.lerp(0.04, 0.12, smooth(gap / 0.06));
    const thrust = MathUtils.lerp(0.18, 1.2, cruise), brake = brakeAtCruise(cruise);
    const profile = FLIGHT_SPEED_PROFILES[speedProfile];
    const horizontal = forward * Math.min(MathUtils.lerp(nearSpeed, forward < 0 ? 0.65 : 2.4, cruise),
      profile ? (forward < 0 ? profile.reverse : profile.forward) : Infinity);
    const vertical = lift * Math.min(MathUtils.lerp(nearSpeed, 0.8, cruise), profile?.lift ?? Infinity);
    const scale = 1 / Math.max(1, Math.hypot(forward, lift));
    headingVector.set(-Math.sin(steeringHeading), 0, -Math.cos(steeringHeading));
    referenceVelocity();
    // Locally the pilot accelerates relative to the moving system. Carry the
    // smooth change of that frame's velocity separately from engine thrust.
    // The cap also avoids an impulse if two influence regions exchange priority.
    if (!hasReference) previousReference.copy(velocity);
    hasReference = true;
    delta.subVectors(reference, previousReference).multiplyScalar(1 - Math.exp(-STEP / 0.045)).clampLength(0, 8 * STEP);
    previousReference.add(delta);
    velocity.add(delta);
    desired.copy(headingVector).multiplyScalar(horizontal * scale);
    desired.y = vertical * scale;
    frameVelocity.subVectors(velocity, previousReference);
    const braking = desired.dot(frameVelocity) < frameVelocity.lengthSq();
    delta.copy(desired).sub(frameVelocity).clampLength(0, (braking ? brake : thrust) * STEP);
    velocity.add(delta);
    for (const body of records.values()) {
      limitApproach(body, false, brake);
      if (body.ring) limitApproach(body, true, brake);
    }
  }

  function arrival(dt) {
    const target = records.get(targetId);
    if (!target) { clearance = Infinity; relativeSpeed = 0; clearArrival(); return; }
    clearance = position.distanceTo(target.center) - safetyRadius(target);
    relativeSpeed = delta.subVectors(velocity, target.speed).length();
    const range = ['phobos', 'deimos'].includes(target.id) ? .12 : Math.max(0.03, 0.5 * target.radius);
    if (parked || anchorId || clearance > 1.35 * range || relativeSpeed > 1.35 * 0.08) clearArrival();
    else if (clearance <= range && relativeSpeed <= 0.08) {
      dwell += dt;
      if (dwell >= 0.4 - STEP_EPSILON) canObserve = true;
    } else dwell = 0;
  }

  function faceAnchor(rotationLimit) {
    const targetHeading = Math.atan2(anchorOffset.x, anchorOffset.z);
    const targetPitch = Math.atan2(-anchorOffset.y, Math.hypot(anchorOffset.x, anchorOffset.z));
    heading = wrapAngle(heading + MathUtils.clamp(wrapAngle(targetHeading - heading), -rotationLimit, rotationLimit));
    pitch = moveTowards(pitch, targetPitch, rotationLimit);
    yawRate = 0;
  }

  function advanceMotion(dt) {
    const anchor = records.get(anchorId);
    if (anchor) {
      proposed.copy(anchor.center).add(anchorOffset);
      velocity.copy(anchor.speed);
      faceAnchor(Math.PI * dt);
    } else if (parked) {
      velocity.set(0, 0, 0);
      proposed.copy(position);
    } else {
      heading = wrapAngle(heading + yawRate * dt);
      pitch = moveTowards(pitch, 0, Math.PI * dt);
      proposed.copy(position).addScaledVector(velocity, dt);
    }
    resolveMotion(proposed);
    if (anchor && proposed.distanceToSquared(relative.copy(anchor.center).add(anchorOffset)) > 1e-12) releaseAnchor();
    if (parked && !anchorId) velocity.set(0, 0, 0);
    quaternion.setFromEuler(euler.set(pitch, heading, 0, 'YXZ'));
    arrival(dt);
  }

  function advanceBodies(t, dt) {
    for (const r of records.values()) advanceSample(r, t, dt);
    for (const system of systems.values()) advanceSample(system, t, dt);
  }

  function advanceSample(r, t, dt) {
    r.from.copy(r.center);
    if (t === 1 || !r.interpolateOrbit) {
      r.center.lerpVectors(r.prev, r.sample, t);
      r.speed.lerpVectors(r.previousSpeed, r.sampledSpeed, t);
    } else {
      // Interpolate the orbit using its position and velocity at both endpoints.
      const rest = 1 - t;
      r.center.lerpVectors(r.prev, r.sample, t * t * (3 - 2 * t))
        .addScaledVector(r.previousSpeed, dt * t * rest * rest)
        .addScaledVector(r.sampledSpeed, -dt * t * t * rest);
      r.speed.subVectors(r.sample, r.prev).multiplyScalar(6 * t * rest / dt)
        .addScaledVector(r.previousSpeed, rest * (1 - 3 * t))
        .addScaledVector(r.sampledSpeed, t * (3 * t - 2));
    }
  }

  return {
    position, velocity, quaternion,
    // Visual-only copy, isolated from the motion integrator.
    copyVisualReference(out) {
      if (!hasReference || parked || anchorId) return false;
      out.copy(previousReference); return finite(out);
    },
    get visualReferenceId() { return systemId; },
    captureTravelMotion, restoreTravelMotion, invalidateTravelMotion,
    get navigationRevision() { return navigationRevision; },
    get heading() { return heading; }, get pitch() { return pitch; }, get yawRate() { return yawRate; },
    get targetId() { return targetId; }, get anchorId() { return anchorId; },
    get parked() { return parked; }, get canObserve() { return canObserve; },
    get relativeSpeed() { return relativeSpeed; }, get clearance() { return clearance; },
    get speedProfile() { return speedProfile; },
    get approachMetrics() {
      return measureApproach(position, velocity, records.get(targetId), brakeAtCruise(cruiseAtGap(nearestGap(position))));
    },
    setSpeedProfile(profile) {
      const next = Object.hasOwn(FLIGHT_SPEED_PROFILES, profile) ? profile : null;
      if (speedProfile !== next) invalidateTravelMotion();
      speedProfile = next;
    },
    arriveAtWaypoint(pose) {
      if (!spawned || !finite(pose?.position) || !finite(pose.forward) ||
          !isFlightWaypointSafe(pose.position, pose.bodies)) return false;
      const length = Math.hypot(pose.forward.x, pose.forward.y, pose.forward.z);
      if (!(length > 0) || !Number.isFinite(length)) return false;
      // All validation precedes the mutation. Do not release the old anchor
      // through its usual path: that would inherit the departure body's speed.
      invalidateTravelMotion();
      heading = Math.atan2(-pose.forward.x, -pose.forward.z);
      pitch = Math.atan2(pose.forward.y, Math.hypot(pose.forward.x, pose.forward.z));
      position.copy(pose.position);
      velocity.set(0, 0, 0);
      quaternion.setFromEuler(euler.set(pitch, heading, 0, 'YXZ'));
      anchorId = null; anchorOffset.set(0, 0, 0);
      yawRate = 0; clearArrival();
      systemId = null; hasReference = false;
      previousReference.set(0, 0, 0);
      reference.set(0, 0, 0);
      stepRemaining = 0; resample = true;
      cacheBodies(pose.bodies, 0);
      // Recompute the HUD metrics from the new pose and the same fresh sample.
      arrival(0);
      lastPosition.copy(position); lastHeading = heading; lastPitch = pitch;
      return true;
    },
    spawn(bodies) {
      if (spawned) return;
      cacheBodies(bodies, 0);
      const earth = records.get('earth'), moon = records.get('moon');
      if (!earth || !moon) throw new Error('지구와 달의 출발 좌표를 확인할 수 없습니다.');
      headingVector.subVectors(moon.center, earth.center);
      headingVector.y = 0;
      if (headingVector.lengthSq() < 1e-12) headingVector.set(0, 0, -1);
      headingVector.normalize();
      position.copy(earth.center).addScaledVector(headingVector, safetyRadius(earth) + 0.04);
      for (let i = 0; nearestGap(position) < 0 && i < 4096; i++) position.y += 0.005;
      if (nearestGap(position) < 0) throw new Error('안전한 출발 지점을 확보할 수 없습니다.');
      heading = Math.atan2(position.x - moon.center.x, position.z - moon.center.z);
      velocity.copy(earth.speed);
      quaternion.setFromEuler(euler.set(0, heading, 0, 'YXZ'));
      lastPosition.copy(position); lastHeading = heading;
      targetId = 'moon';
      spawned = true;
    },
    setTarget(id) {
      if (targetId === id) return;
      releaseAnchor(); targetId = id; relativeSpeed = 0; clearance = Infinity;
    },
    setParked(next) {
      if (parked === next) return;
      if (next && travelMotion) {
        if (travelMotion.parkedOnce) invalidateTravelMotion();
        else travelMotion.parkedOnce = true;
      }
      parked = next; hasReference = false;
      yawRate = 0;
      if (!anchorId) velocity.set(0, 0, 0);
      clearArrival();
    },
    toggleObserve() {
      if (anchorId) { releaseAnchor(); return false; }
      const target = records.get(targetId);
      if (!canObserve || !target || parked) return false;
      invalidateTravelMotion();
      anchorId = targetId; anchorOffset.subVectors(position, target.center);
      velocity.copy(target.speed); yawRate = 0; clearArrival();
      if (reduceMotion) {
        faceAnchor(Math.PI);
        quaternion.setFromEuler(euler.set(pitch, heading, 0, 'YXZ'));
      }
      return true;
    },
    resetSamples() { stepRemaining = 0; resample = true; hasReference = false; },
    cameraArmFraction(eye, end) {
      let t = 1;
      delta.subVectors(end, eye);
      for (const r of records.values()) {
        relative.subVectors(eye, r.sample);
        t = Math.min(t, firstContact(relative, delta, r, 0.003));
      }
      return t;
    },
    update(dt, bodies, axes = {}, resetSamples = false) {
      if (!spawned) return;
      // No delayed restoration after the pilot has begun a new physics step.
      if (travelMotion && !parked) invalidateTravelMotion();
      if (!finite(position) || !finite(velocity) || !finite(quaternion) || !Number.isFinite(quaternion.w) ||
          !Number.isFinite(dt) || dt < 0) {
        return recoverPose();
      }
      if (resetSamples || dt > 0.25) { resample = true; stepRemaining = 0; }
      dt = Math.min(dt, 0.05);
      cacheBodies(bodies, dt);
      const lostTarget = targetId && !records.has(targetId);
      if (lostTarget) {
        releaseAnchor(); targetId = null; velocity.set(0, 0, 0); yawRate = 0;
        clearance = Infinity; relativeSpeed = 0; hasReference = false;
      }
      if (!parked && anchorId && !axes.brake && (axes.forward || axes.turn || axes.lift)) releaseAnchor();
      // Recompute thrust and yaw rate at 120 Hz. Between those ticks, move the
      // ship and the celestial bodies through the same elapsed time.
      let remaining = dt;
      do {
        if (remaining > 0 && stepRemaining === 0) {
          stepRemaining = STEP;
          if (!parked && !anchorId && !lostTarget) steer(axes);
        }
        const travelTime = Math.min(remaining, stepRemaining);
        remaining -= travelTime;
        stepRemaining -= travelTime;
        if (stepRemaining < STEP_EPSILON) stepRemaining = 0;
        advanceBodies(remaining < STEP_EPSILON ? 1 : 1 - remaining / dt, dt);
        advanceMotion(travelTime);
      } while (remaining >= STEP_EPSILON);
      if (!finite(position) || !finite(velocity)) return recoverPose();
      lastPosition.copy(position); lastHeading = heading; lastPitch = pitch;
      if (lostTarget) return 'recovered';
    },
  };
}
