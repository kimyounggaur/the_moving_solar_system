// Deterministic, renderer-independent observation travel. The planner works on
// frame snapshots. It does not hold a reference to the ship or to any mesh.
import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { occludingBody } from './celestial-framing.js';

const FORECAST_COLLISION_COST = 100, EPS = 1e-8, UP = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0), BACK = new Vector3(0, 0, 1);
const finite = v => !!v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
const clamp01 = x => MathUtils.clamp(x, 0, 1);
const smooth = u => u * u * u * (10 + u * (6 * u - 15));
const mix = MathUtils.lerp;
const tangent = p => Math.tan(MathUtils.degToRad(p.fovY / 2)) / p.zoom;
const byId = (bodies, id) => bodies.find(b => b.id === id);
const group = b => b.cfg?.of || b.id;

function isClose(eye, body, bodies) {
  const system = group(body);
  let farthest = 0;
  for (const b of bodies) if (b.cfg?.of === system) farthest = Math.max(farthest, b.orbitRadius || 0);
  const extent = body.id === 'saturn' ? body.radius * 2.4 : body.ring?.outer ?? body.radius;
  return eye.distanceTo(body.center) <= Math.max(6 * extent, 1.5 * farthest);
}

export function travelDuration({ from, framing, bodies, sourceId, reduceMotion, captureMode }) {
  if (reduceMotion || captureMode || sourceId === framing.id) return 0;
  const source = byId(bodies, sourceId), target = byId(bodies, framing.id);
  if (source && target) {
    if (group(source) === group(target) && isClose(from.eye, source, bodies)) return 1300;
    const orbit = b => {
      const host = byId(bodies, group(b)) || b;
      return host.id === 'comet' ? host.center.length() : host.orbitRadius ?? host.center.length();
    };
    if (Math.abs(orbit(source) - orbit(target)) >= 7) return 2600;
  }
  return from.eye.distanceTo(framing.center) >= 16 ? 2600 : 2100;
}

// Distance of the furthest near-plane corner including off-center projection.
export function cameraMargin(pose, width = pose?.viewportWidth, height = pose?.viewportHeight) {
  if (!pose || ![width, height, pose.near, pose.fovY, pose.zoom].every(x => Number.isFinite(x) && x > 0) ||
      pose.fovY >= 180) return Infinity;
  const [x, y] = pose.principalPointPx ?? [width / 2, height / 2];
  if (!Number.isFinite(x) || !Number.isFinite(y)) return Infinity;
  const k = 2 * tangent(pose) / height;
  return pose.near * Math.max(2, Math.hypot(1, k * Math.max(x, width - x), k * Math.max(y, height - y)));
}

const a = new Vector3(), b = new Vector3(), v = new Vector3();
function closestSq(a, v, start, end) {
  const len2 = v.lengthSq();
  const t = len2 < 1e-24 ? start : MathUtils.clamp(-a.dot(v) / len2, start, end);
  return (a.x + t * v.x) ** 2 + (a.y + t * v.y) ** 2 + (a.z + t * v.z) ** 2;
}

// Clip segment to the ring slab, then solve the radial minimum and maximum
// over that exact interval. Positive is clear, including through the hole.
function ringGap(axis, inner, outer, margin) {
  const h0 = a.dot(axis), h1 = b.dot(axis);
  const planeGap = Math.max(Math.min(h0, h1), -Math.max(h0, h1)) - margin;
  if (planeGap > 0) return planeGap;
  let lo = 0, hi = 1;
  if (Math.abs(h1 - h0) > 1e-14) {
    const t0 = (-margin - h0) / (h1 - h0), t1 = (margin - h0) / (h1 - h0);
    lo = clamp01(Math.min(t0, t1)); hi = clamp01(Math.max(t0, t1));
  }
  a.addScaledVector(axis, -h0); b.addScaledVector(axis, -h1);
  v.subVectors(b, a);
  const minRadius = Math.sqrt(closestSq(a, v, lo, hi));
  const maxRadius = Math.sqrt(Math.max(closestSq(a, v, lo, lo), closestSq(a, v, hi, hi)));
  return Math.max(inner - margin - maxRadius, minRadius - outer - margin);
}

export function checkTravelSegment(previousEye, eye, previousBodies, bodies, margin = .004) {
  const invalid = { safe: false, blocker: 'invalid', minClearance: -Infinity };
  if (!finite(previousEye) || !finite(eye) || !(margin >= 0 && Number.isFinite(margin))) return invalid;
  let minClearance = Infinity, blocker = null;
  for (let i = 0; i < bodies.length; i++) {
    const next = bodies[i];
    const prev = previousBodies[i]?.id === next.id ? previousBodies[i] : byId(previousBodies, next.id) || next;
    if (!finite(prev.center) || !finite(next.center) || !(next.radius > 0 && Number.isFinite(next.radius))) return invalid;
    const gap = Math.max(margin, .02 * next.radius);
    a.subVectors(previousEye, prev.center); b.subVectors(eye, next.center); v.subVectors(b, a);
    const bodyClearance = Math.sqrt(closestSq(a, v, 0, 1)) - next.radius - gap;
    if (bodyClearance < minClearance) { minClearance = bodyClearance; blocker = next.id; }
    const ring = next.ring ?? prev.ring;
    if (ring) {
      if (!finite(ring.normal) || !Number.isFinite(ring.inner + ring.outer) ||
          Math.abs(ring.normal.lengthSq() - 1) > 1e-5 || !(ring.inner > 0 && ring.outer > ring.inner)) return invalid;
      const turn = prev.ring && next.ring ? ring.normal.distanceTo(prev.ring.normal) : 0;
      const clearance = ringGap(ring.normal, ring.inner, ring.outer, gap + turn * (ring.outer + gap));
      if (clearance < minClearance) { minClearance = clearance; blocker = next.id + '-ring'; }
    }
  }
  return { safe: minClearance >= 0, minClearance, blocker: minClearance >= 0 ? null : blocker };
}

function bezier(points, s, out) {
  const t = 1 - s;
  return out.copy(points[0]).multiplyScalar(t * t * t).addScaledVector(points[1], 3 * t * t * s)
    .addScaledVector(points[2], 3 * t * s * s).addScaledVector(points[3], s * s * s);
}

function arcTable(points, center, distance) {
  const segments = MathUtils.clamp(Math.ceil(points[0].distanceTo(points[3]) / distance), 64, 256);
  const length = new Float64Array(segments + 1), zoom = new Float64Array(segments + 1);
  let last = points[0].clone(), point = new Vector3(), d0 = Math.max(EPS, last.distanceTo(center));
  for (let i = 1; i <= segments; i++) {
    bezier(points, i / segments, point);
    const d1 = Math.max(EPS, point.distanceTo(center));
    length[i] = length[i - 1] + point.distanceTo(last);
    zoom[i] = zoom[i - 1] + Math.abs(Math.log(d1 / d0));
    d0 = d1;
    const swap = point; point = last; last = swap;
  }
  const total = Math.max(EPS, length[segments]);
  for (let i = 1; i <= segments; i++) length[i] = .55 * length[i] / total + .45 * zoom[i];
  if (length[segments] < EPS) return null;
  for (let i = 1; i <= segments; i++) length[i] /= length[segments];
  return length;
}

function parameterAt(table, progress) {
  if (!table || progress <= 0 || progress >= 1) return progress;
  let low = 0, high = table.length - 1;
  while (high > low + 1) {
    const mid = (high + low) >> 1;
    if (table[mid] < progress) low = mid;
    else high = mid;
  }
  return (low + (progress - table[low]) / Math.max(EPS, table[high] - table[low])) / (table.length - 1);
}

// The second derivative of a cubic is affine. Its maximum magnitude bounds
// the deviation from any sub-chord by max(|B''|) * (s1 - s0)^2 / 8.
function clearCurve(points, bodies, margin, framing) {
  const p = points;
  const curvature = .75 * Math.max(
    p[0].clone().addScaledVector(p[1], -2).add(p[2]).length(),
    p[1].clone().addScaledVector(p[2], -2).add(p[3]).length());
  const lo = p[0].clone(), hi = lo.clone();
  for (const q of p) { lo.min(q); hi.max(q); }
  const near = bodies.filter(o => {
    const r = (o.ring?.outer ?? o.radius) + Math.max(margin, o.radius * .02);
    const c = o.center;
    return c.x >= lo.x - r && c.x <= hi.x + r && c.y >= lo.y - r && c.y <= hi.y + r && c.z >= lo.z - r && c.z <= hi.z + r;
  });
  const n = MathUtils.clamp(Math.ceil(Math.sqrt(curvature / Math.max(.0001, .5 * margin))), 32, 256);
  let previous = p[0].clone(), eye = new Vector3();
  let obscured = false;
  for (let i = 1; i <= n; i++) {
    bezier(p, i / n, eye);
    if (!checkTravelSegment(previous, eye, near, near, margin + curvature / (n * n)).safe) return 0;
    if (i >= n * .62 && !obscured && occludingBody(eye, framing.center, bodies, framing.id)) obscured = true;
    const swap = previous; previous = eye; eye = swap;
  }
  return obscured ? 1 : 2;
}


// A short look-ahead ranks already collision-free candidates; it never moves
// the live scene and never overrides the actual swept segment check. Circular
// motion is estimated from the shared center/velocity snapshot. Unmodelled
// sources (e.g. the comet) keep a short linear prediction.
function prepareVisibilityForecast(bodies, duration) {
  const validVelocity = body => body.velocity == null || (body.velocity.isVector3 && finite(body.velocity) &&
    Number.isFinite(body.velocity.lengthSq()));
  if (!bodies.every(validVelocity) || !bodies.some(b => b.velocity?.lengthSq() > EPS * EPS)) return null;
  const members = new Map(bodies.map(body => [body.id, body]));
  if (members.size !== bodies.length) return null;
  const predictors = new Map(), visiting = new Set();
  function predictor(body) {
    if (predictors.has(body.id)) return predictors.get(body.id);
    if (visiting.has(body.id) || visiting.size >= 64) return null;
    visiting.add(body.id);
    const velocity = body.velocity ?? new Vector3();
    const parent = members.get(body.cfg?.of ?? (body.id === 'sun' ? null : 'sun'));
    let predict;
    if (parent === body) return null;
    if (parent && body.id !== 'comet' && body.id !== 'pluto') {
      const radial = body.center.clone().sub(parent.center);
      const relativeVelocity = velocity.clone().sub(parent.velocity ?? new Vector3());
      const axis = new Vector3().crossVectors(radial, relativeVelocity);
      const radiusSq = radial.lengthSq();
      const omega = radiusSq > EPS * EPS ? axis.length() / radiusSq : 0;
      const parentPosition = predictor(parent);
      if (!parentPosition) return null;
      if (omega > EPS && Number.isFinite(omega) && Math.abs(radial.dot(relativeVelocity)) <= .25 * radial.length() * relativeVelocity.length()) {
        axis.normalize();
        predict = (seconds, cache) => radial.clone().applyAxisAngle(axis, omega * seconds).add(parentPosition(seconds, cache));
      } else predict = (seconds, cache) => radial.clone().addScaledVector(relativeVelocity, seconds).add(parentPosition(seconds, cache));
    } else predict = seconds => body.center.clone().addScaledVector(velocity, seconds);
    visiting.delete(body.id);
    const cached = (seconds, cache) => {
      if (!cache.has(body.id)) cache.set(body.id, predict(seconds, cache));
      return cache.get(body.id);
    };
    predictors.set(body.id, cached);
    return cached;
  }
  if (!bodies.every(predictor)) return null;
  // 24 samples bound forecast cost. They include 10 samples from the last
  // 38%; the actual collision checks remain continuous per rendered frame.
  const frames = [];
  for (let i = 0; i <= 24; i++) {
    const elapsed = duration * i/24, cache = new Map();
    const world = bodies.map(body => ({
      id:body.id, radius:body.radius, center:predictors.get(body.id)(elapsed/1000, cache)
    }));
    if (!world.every(body => finite(body.center))) return null;
    frames.push({ elapsed, bodies:world });
  }
  return frames;
}

function forecastPose(points, from, framing, source, host, duration, frames) {
  const plan = {
    from, framing, points, durationMs:duration, startMs:0,
    table:arcTable(points, framing.center, framing.distance),
    hostCenter:host?.center,
    initialRadial:host && framing.center.clone().sub(host.center).normalize(),
    sourceCenter:source?.center
  };
  return frames.map(frame => {
    const current = byId(frame.bodies, framing.id);
    const currentHost = host && byId(frame.bodies, host.id);
    const currentSource = source && byId(frame.bodies, source.id);
    let goal = framing;
    if (currentHost && plan.initialRadial) {
      const radial = current.center.clone().sub(currentHost.center);
      const orbitRadius = Math.max(EPS, radial.length());
      const turn = new Quaternion().setFromUnitVectors(plan.initialRadial, radial.normalize());
      goal = { ...framing, direction:framing.direction.clone().applyQuaternion(turn),
        orbitalTurn:turn, hostCenter:currentHost.center, orbitRadius };
    }
    const {eye} = sampleTravelEye(plan, frame.elapsed, current.center, currentSource?.center, goal);
    return { ...frame, current, eye };
  });
}

function forecastScore(frames, targetId, margin, duration) {
  if (!frames.every(frame => finite(frame.eye))) return Infinity;
  let score = 0;
  for (let i=1;i<frames.length;i++) {
    const frame=frames[i], previous=frames[i-1];
    const sweep = checkTravelSegment(previous.eye, frame.eye, previous.bodies, frame.bodies, margin);
    if (!sweep.safe) score += FORECAST_COLLISION_COST;
    if (frame.elapsed < duration*.62) continue;
    const blockerId = occludingBody(frame.eye, frame.current.center, frame.bodies, targetId);
    if (!blockerId) continue;
    const blocker = byId(frame.bodies, blockerId);
    const targetDirection = frame.current.center.clone().sub(frame.eye);
    const blockerDirection = blocker.center.clone().sub(frame.eye);
    const targetRadius = Math.asin(Math.min(1,frame.current.radius / Math.max(EPS,targetDirection.length())));
    const blockerRadius = Math.asin(Math.min(1,blocker.radius / Math.max(EPS,blockerDirection.length())));
    if (blockerRadius >= targetRadius + targetDirection.angleTo(blockerDirection)) score++;
  }
  return score;
}

function chooseCurve(from, framing, bodies, source, short, margin, duration, escape = false) {
  const p0 = from.eye.clone(), p3 = framing.eye.clone();
  const length = p3.distanceTo(p0);
  if (length < EPS) return [p0, p0, p3, p3];
  const delta = p3.clone().sub(p0).normalize();
  const away = source ? p0.clone().sub(source.center) : BACK.clone().applyQuaternion(from.quaternion);
  if (away.lengthSq() < EPS * EPS) away.copy(BACK);
  away.normalize();
  const right = new Vector3().crossVectors(delta, Math.abs(delta.y) < .99 ? UP : X).normalize();
  const above = new Vector3().crossVectors(right, delta).normalize();
  const extent = source?.ring?.outer ?? source?.radius ?? 0;
  const p1 = p0.clone().addScaledVector(away, Math.min(.22 * length, Math.max(.08 * length, .8 * extent)));
  const p2 = p3.clone().addScaledVector(framing.direction, Math.min(.32 * length, Math.max(.12 * length, 1.5 * framing.distance)));
  const directions = [above, right, right.clone().negate()];
  // A sibling transfer or Titan's sunward approach can rotate through
  // the host's tilted bands. Reserve their whole swept volume. Uranus also
  // spins its bands independently of its orbit, so add half a ring radius.
  // Cameras already inside a swept volume retain the exact slab/hole test.
  const target = byId(bodies, framing.id);
  const sharedHost = source?.cfg?.of === target.cfg?.of ? target.cfg?.of : null;
  const titanTransfer = source?.id === 'titan' || target.id === 'titan';
  const obstacles = bodies.map(body => {
    const reserve = body.id === 'uranus' || body.id === sharedHost || (titanTransfer && body.id === 'saturn');
    if (!reserve || !body.ring) return body;
    const radius = body.ring.outer * (body.id === 'uranus' ? 1.5 : 1);
    return Math.min(p0.distanceTo(body.center), p3.distanceTo(body.center)) > radius * 1.03
      ? { ...body, radius, ring: null } : body;
  });
  let obscured = null, obscuredScore = Infinity, preferred = null, preferredScore = Infinity;
  let originalObscured = null, originalPreferred = null;
  let forecast;
  const host = byId(bodies, target.cfg?.of);
  // The primary 7/10 candidates cannot bridge opposite satellites when the
  // parent fills most of the chord. Permit a bounded, high-clearance replan.
  const heights = escape ? [.5, .9, 1.5] : short ? [0, .04, .10] : [0, .10, .22, .36];
  if (escape && away.y + framing.direction.y < 0) above.negate();
  for (const ratio of heights) {
    for (const w of directions) {
      const points = [p0, p1.clone().addScaledVector(w, ratio * length), p2.clone().addScaledVector(w, ratio * length), p3];
      const grade = clearCurve(points, obstacles, margin, framing);
      if (grade) {
        if (grade === 2) originalPreferred ??= points;
        else originalObscured ??= points;
        forecast ??= prepareVisibilityForecast(bodies, duration) || false;
        if (!forecast) {
          if (grade === 2) return originalPreferred;
          obscured ??= points;
        } else {
          const score = forecastScore(forecastPose(points, from, framing, source, host, duration, forecast), framing.id, margin, duration);
          if (!Number.isFinite(score)) {
            // Malformed forecasts are advisory only. Fall back to the
            // original static-safe ordering instead of rejecting a route.
            forecast = false;
            if (originalPreferred) return originalPreferred;
            obscured = originalObscured;
          } else if (grade === 2 && score < preferredScore) {
            preferred = points; preferredScore = score;
            if (!score) return points;
          } else if (grade === 1 && score < obscuredScore) {
            obscured = points; obscuredScore = score;
          }
        }
      }
      if (!ratio) break;
    }
  }
  if (!forecast) return originalPreferred ?? originalObscured;
  if (preferred && preferredScore < FORECAST_COLLISION_COST) return preferred;
  return obscured && obscuredScore < preferredScore ? obscured : preferred ?? obscured;
}

function validPose(p) {
  return p?.eye?.isVector3 === true && finite(p.eye) && p.quaternion?.isQuaternion === true &&
    finite(p.quaternion) && Number.isFinite(p.quaternion.w) &&
    Math.abs(p.quaternion.lengthSq() - 1) < 1e-4 && p.fovY > 0 && p.fovY < 180 && p.zoom > 0 &&
    p.near > 0 && p.far > p.near && p.principalPointPx?.length === 2 &&
    [...p.principalPointPx, p.fovY, p.zoom, p.near, p.far].every(Number.isFinite) &&
    Number.isFinite(p.focusDistance) && p.focusDistance > 0;
}

export function planTravel({ from, framing, bodies, sourceId = null, reduceMotion = false, captureMode = false,
  velocity = null, durationMs, replans = 0 }) {
  if (!validPose(from) || !validPose(framing) || framing.center?.isVector3 !== true || !finite(framing.center) ||
      framing.direction?.isVector3 !== true || !finite(framing.direction) ||
      !(framing.distance > 0 && Number.isFinite(framing.distance)) ||
      !(Math.abs(framing.direction.lengthSq() - 1) < 1e-4) ||
      !Array.isArray(bodies) || bodies.some(body => !body?.id || body.center?.isVector3 !== true ||
        !finite(body.center) || !(body.radius > 0 && Number.isFinite(body.radius))) ||
      !byId(bodies, framing.id)) return null;
  const duration = reduceMotion || captureMode ? 0 : durationMs ?? travelDuration({ from, framing, bodies, sourceId });
  if (!(duration >= 0 && Number.isFinite(duration))) return null;
  const margin = Math.max(cameraMargin(from, framing.viewportWidth, framing.viewportHeight), cameraMargin(framing));
  if (!Number.isFinite(margin)) return null;
  const source = byId(bodies, sourceId);
  let points = duration ? chooseCurve(from, framing, bodies, source, duration <= 1300, margin, duration) : null;
  if (duration && !points && replans < 2) {
    points = chooseCurve(from, framing, bodies, source, false, margin, duration, true);
    replans++;
  }
  const host = byId(bodies, byId(bodies, framing.id).cfg?.of);
  const plan = {
    hostId: host?.id, hostCenter: host?.center.clone(),
    initialRadial: host && framing.center.clone().sub(host.center).normalize(),
    from: { ...from, eye: from.eye.clone(), quaternion: from.quaternion.clone(), principalPointPx: [...from.principalPointPx] },
    framing, sourceId, startMs: 0, durationMs: points ? duration : 0, replans, margin, points,
    sourceCenter: source?.center.clone(), fallbackReason: duration && !points ? 'blocked-path' : null,
    table: points && arcTable(points, framing.center, framing.distance),
    velocity: points && finite(velocity) && velocity.dot(framing.eye.clone().sub(from.eye)) > 0 ? velocity.clone() : null,
  };
  return plan;
}

function aligned(q, reference) {
  if (q.dot(reference) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
  return q;
}

// Start from the last rendered pose. Account for both moving endpoints so a
// rapidly orbiting departure moon cannot sweep through the camera on takeoff.
function sampleTravelEye(plan, elapsedMs, center, sourceCenter, goal) {
  const { from, framing, startMs, durationMs, points } = plan;
  const u = durationMs <= startMs ? 1 : clamp01((elapsedMs - startMs) / (durationMs - startMs));
  const k = clamp01(smooth(u)), s = parameterAt(plan.table, k);
  const eye = goal.direction.clone().multiplyScalar(goal.distance).add(center);
  if (u === 0) eye.copy(from.eye);
  else if (u !== 1) {
    const shift = eye.clone().sub(framing.eye);
    const follow = smooth(s);
    bezier(points, s, eye);
    if (goal.orbitalTurn) {
      // A translation alone would swing the landing curve through the host
      // when a moon moves by half an orbit. Transport the approach in its
      // orbital frame and preserve distances to the host at all angles.
      const offset = eye.sub(plan.hostCenter);
      const influence = smooth(clamp01((8 - offset.length() / goal.orbitRadius) / 5));
      const rotation = new Quaternion().slerp(goal.orbitalTurn, Math.min(influence, follow));
      offset.applyQuaternion(rotation).add(plan.hostCenter);
      shift.subVectors(goal.hostCenter, plan.hostCenter);
    }
    eye.addScaledVector(shift, follow);
    if (sourceCenter && plan.sourceCenter) eye.addScaledVector(sourceCenter.clone().sub(plan.sourceCenter), 1 - follow);
    if (plan.velocity && elapsedMs - startMs < 100) {
      const dt = (elapsedMs - startMs) / 1000;
      eye.add(plan.velocity.clone().multiplyScalar(dt * (1 - smooth(dt * 10))).clampLength(0, .03 * points[0].distanceTo(points[3])));
    }
  }
  return {eye, u, k};
}

export function sampleTravel(plan, elapsedMs, center, previousPose = null, sourceCenter = null, liveFraming = null) {
  const { from, framing, durationMs } = plan;
  const goal = liveFraming ?? framing;
  const {eye,u,k} = sampleTravelEye(plan, elapsedMs, center, sourceCenter, goal);
  const direction = eye.clone().sub(center);
  const length = Math.max(EPS, direction.length());
  const prev = previousPose?.quaternion ?? from.quaternion;
  const look = new Quaternion();
  if (direction.lengthSq() < EPS * EPS) look.copy(prev);
  else {
    direction.normalize();
    const right = new Vector3().crossVectors(UP, direction);
    if (right.lengthSq() < 1e-6) {
      right.copy(X).applyQuaternion(prev).projectOnPlane(direction);
      if (right.lengthSq() < 1e-8) right.copy(X).projectOnPlane(direction);
    }
    right.normalize();
    look.setFromRotationMatrix(new Matrix4().makeBasis(right, new Vector3().crossVectors(direction, right), direction)).normalize();
  }
  const quaternion = aligned(from.quaternion.clone().slerp(look, smooth(clamp01(u / .62))), prev);
  const fovY = u === 0 ? from.fovY : u === 1 ? goal.fovY :
    MathUtils.radToDeg(2 * Math.atan(goal.zoom * Math.exp(mix(Math.log(tangent(from)), Math.log(tangent(goal)), k))));
  const focusDistance = mix(from.focusDistance || length, length, k);
  const target = u >= .62 ? center.clone() : new Vector3(0, 0, -focusDistance).applyQuaternion(quaternion).add(eye);
  return { eye, quaternion, fovY, zoom: u === 0 ? from.zoom : goal.zoom, focusDistance, target,
    principalPointPx: from.principalPointPx.map((p, i) => mix(p, goal.principalPointPx[i], k)),
    near: mix(from.near, goal.near, k), far: mix(from.far, goal.far, k),
    progress: durationMs ? clamp01(elapsedMs / durationMs) : 1, done: u === 1 };
}

export function advanceTravel(plan, elapsedMs, bodies, previousPose, previousBodies, liveFraming = null) {
  const fail = blocker => ({ plan, pose: null, safe: false, minClearance: -Infinity, blocker });
  let goal = liveFraming ?? plan.framing;
  const current = byId(bodies, goal.id);
  if (!current || !finite(current.center) || !Number.isFinite(elapsedMs)) return fail('invalid-target');
  // A close satellite view must follow its parent-relative orbital frame,
  // otherwise a fast moon (Io) can pass behind its own host on the way in.
  const host = byId(bodies, plan.hostId);
  if (host && plan.initialRadial && !liveFraming) {
    const radial = current.center.clone().sub(host.center).normalize();
    const turn = new Quaternion().setFromUnitVectors(plan.initialRadial, radial);
    goal = { ...goal, direction: goal.direction.clone().applyQuaternion(turn), orbitalTurn: turn,
      hostCenter: host.center, orbitRadius: Math.max(EPS, current.center.distanceTo(host.center)) };
    liveFraming = goal;
  }
  const source = byId(bodies, plan.sourceId);
  const previous = previousPose ?? plan.from;
  const pose = sampleTravel(plan, elapsedMs, current.center, previous, source?.center, liveFraming);
  const result = !plan.durationMs ? checkTravelSegment(pose.eye, pose.eye, bodies, bodies, plan.margin)
    : checkTravelSegment(previous.eye, pose.eye, previousBodies ?? bodies, bodies, plan.margin);
  if (!validPose(pose)) return fail('invalid-pose');
  if (result.safe && (!pose.done || !occludingBody(pose.eye, current.center, bodies, goal.id))) {
    return { plan, pose, ...result };
  }
  const next = { ...goal, center: current.center.clone(), eye: current.center.clone().addScaledVector(goal.direction, goal.distance) };
  const end = checkTravelSegment(next.eye, next.eye, bodies, bodies, cameraMargin(next));
  if (!end.safe || occludingBody(next.eye, current.center, bodies, next.id)) return fail(end.blocker ?? 'occluded-target');
  if (!pose.done && plan.replans < 2) {
    // Holding a world-space point still can itself intersect a moving planet.
    // Keep the last safe camera offset in the blocking body's local frame.
    const blockedId = result.blocker?.replace(/-ring$/, '');
    const obstacle = byId(bodies, blockedId), old = byId(previousBodies ?? bodies, blockedId);
    const eye = previous.eye.clone();
    if (obstacle && old) eye.add(obstacle.center).sub(old.center);
    const held = checkTravelSegment(previous.eye, eye, previousBodies ?? bodies, bodies, plan.margin);
    if (held.safe) {
      const replacement = planTravel({ from: { ...previous, eye }, framing: next, bodies, sourceId: blockedId,
        durationMs: plan.durationMs - elapsedMs, replans: plan.replans + 1 });
      if (replacement?.durationMs) {
        replacement.startMs = elapsedMs; replacement.durationMs = plan.durationMs;
        return { plan: replacement, pose: sampleTravel(replacement, elapsedMs, current.center, previous), ...held };
      }
    }
  }
  const fallback = { ...plan, durationMs: 0, startMs: 0, fallbackReason: result.blocker ?? 'occluded-path' };
  return { plan: fallback, pose: sampleTravel(fallback, 0, current.center, previous, null, liveFraming), ...end };
}
