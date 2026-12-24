// Observation geometry only. All distances in this module are world units,
// all visible bounds in CSS pixels. No writes to ship, controls or scene.
import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { FLIGHT_RING } from './jupiter-rings.js';
import { NEPTUNE_RING_CONFIG } from './neptune-rings.js';
import { URANUS_RING_CONFIG } from './uranus-rings.js';
import { cometTailLength } from './comet-visuals.js';
import { COMET_CONFIG } from './comet-system.js';
import { COMET_DUST_CONFIG, sampleDustPoint } from './comet-dust-model.js';

const UP = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);
const EPS = 1e-8;
export const CELESTIAL_PROFILES = Object.freeze({
  sun: .48, mercury: .70, venus: .66, earth: .66, moon: .72, mars: .68,
  phobos: .60, deimos: .60, jupiter: .64, io: .62, europa: .62, ganymede: .62,
  callisto: .62, saturn: .82, titan: .62, enceladus: .62, uranus: .78,
  neptune: .80, pluto: .65, charon: .62, comet: .58,
});
const valid = v => !!v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
const unit = (v, fallback = UP) => valid(v) && v.lengthSq() > EPS * EPS ? v.clone().normalize() : fallback.clone();
const midpoint = r => [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
const radians = MathUtils.degToRad;

function rectangle(left, top, right, bottom) {
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

// A maximal empty rectangle touches a vertical edge of the viewport or a
// blocker on each side. Enumerate these edges only when the layout changes.
export function framingRect(width, height, exclusions = [], previous = null, padding = 12) {
  if (!(width > 0 && height > 0) || !Number.isFinite(width + height + padding) || padding < 0) return null;
  const regions = exclusions.map(r => rectangle(Math.max(0, r.left), Math.max(0, r.top),
    Math.min(width, r.right), Math.min(height, r.bottom))).filter(r => r.width > 0 && r.height > 0);
  regions.sort((a, b) => a.top - b.top);
  const edges = [...new Set([0, width, ...regions.flatMap(r => [r.left, r.right])])].sort((a, b) => a - b);
  const [cx, cy] = previous ? midpoint(previous) : [width / 2, height / 2];
  let best = null, size = 0, delta = Infinity;
  function consider(x0, y0, x1, y1) {
    const short = Math.min(x1 - x0, y1 - y0) - 2 * padding;
    if (short <= 0 || short < size) return;
    const score = (x0 + x1 - 2 * cx) ** 2 + (y0 + y1 - 2 * cy) ** 2;
    if (short === size && score >= delta) return;
    best = rectangle(x0 + padding, y0 + padding, x1 - padding, y1 - padding);
    size = short; delta = score;
  }
  for (let i = 0; i < edges.length; i++) {
    for (let j = i + 1; j < edges.length; j++) {
      let top = 0;
      for (const r of regions) {
        if (r.right <= edges[i] || r.left >= edges[j]) continue;
        consider(edges[i], top, edges[j], r.top);
        top = Math.max(top, r.bottom);
      }
      consider(edges[i], top, edges[j], height);
    }
  }
  return best;
}

export function sphereFitDistance(radius, fill, width, height, viewportHeight, fovY = 50, zoom = 1) {
  if (![radius, fill, width, height, viewportHeight, fovY, zoom].every(x => Number.isFinite(x) && x > 0) ||
      fill > 1 || fovY >= 180) return NaN;
  const tangent = Math.tan(radians(fovY) / 2) / zoom;
  return radius / Math.sin(Math.atan(fill * Math.min(width, height) * tangent / viewportHeight));
}

function bodyAxis(body, fallback = UP) {
  if (body.mesh?.matrixWorld) return unit(new Vector3().setFromMatrixColumn(body.mesh.matrixWorld, 1), fallback);
  return unit(body.axis, fallback);
}
function ringFor(body, options) {
  const { id, radius } = body;
  let inner, outer, normal;
  if (id === 'saturn') {
    inner = 1.24; outer = 2.27; normal = body.ringNormal ?? body.ring?.normal;
  } else if (id === 'neptune') {
    inner = NEPTUNE_RING_CONFIG.innerRadiusR; outer = NEPTUNE_RING_CONFIG.outerRadiusR;
    normal = options.neptuneNormal ?? body.ring?.normal ?? bodyAxis(body);
  } else if (id === 'uranus' && options.uranusRing) {
    inner = URANUS_RING_CONFIG.innerRadiusR; outer = URANUS_RING_CONFIG.outerRadiusR;
    normal = options.uranusNormal ?? body.ring?.normal ?? bodyAxis(body, UP.clone().applyAxisAngle(Z, radians(82)));
  } else if (id === 'jupiter' && options.jupiterRing) {
    inner = FLIGHT_RING.innerR; outer = FLIGHT_RING.outerR; normal = UP;
  } else return null;
  return { inner: inner * radius, outer: outer * radius, normal: unit(normal) };
}

// flightBodies.list stores mutable vectors. Retain the previous frame by value.
// A caller may recycle two buffers in turn, never the active previous buffer.
export function travelObstacles(bodies, options = {}, out = []) {
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    const record = out[i] ??= { center: new Vector3(), velocity: new Vector3() };
    record.id = b.id; record.cfg = b.cfg;
    record.center.copy(b.center); record.radius = b.radius; record.orbitRadius = b.orbitRadius;
    record.velocity.copy(b.velocity ?? { x: 0, y: 0, z: 0 });
    record.ring = ringFor(b, options);
  }
  out.length = bodies.length;
  return out;
}

// Every vector here is relative to the tracked center. Derive the minimum
// perspective depth for each required point without modifying the live eye.
function ringSamples(ring, count) {
  const first = unit(new Vector3().crossVectors(ring.normal, Math.abs(ring.normal.y) < .95 ? UP : X));
  const other = new Vector3().crossVectors(ring.normal, first);
  return Array.from({ length: count }, (_, i) => {
    const a = i * 2 * Math.PI / count;
    return first.clone().multiplyScalar(ring.outer * Math.cos(a)).addScaledVector(other, ring.outer * Math.sin(a));
  });
}

function tailSamples(comet, radius) {
  const points = [], length = cometTailLength(comet);
  const side = unit(new Vector3().crossVectors(comet.normal, comet.out));
  const fade = 1 - MathUtils.smoothstep(comet.distance, 2.9 * COMET_CONFIG.perihelion, 3.6 * COMET_CONFIG.perihelion);
  // Ribbons are billboarded relative to the actual eye, not fixed to the
  // orbital plane. Enclose each centerline cross-section in an octahedron
  // that contains its whole uncertainty sphere. Every view direction then
  // sees the ribbon and scattered grains inside these conservative samples.
  const include = (center, thickness) => {
    const reach = thickness * Math.sqrt(3);
    for (const axis of [X, UP, Z]) for (const sign of [-1, 1]) {
      points.push(center.clone().addScaledVector(axis, reach * sign));
    }
  };
  for (let n = 0; n <= 24; n++) {
    const t = n / 24;
    const ion = comet.out.clone().multiplyScalar(t * length);
    const sine = Math.sin(t * Math.PI);
    // Same cross-section scale as createCometVisuals.fillIon; include the
    // maximum six-strand lateral spread and wave in addition to ribbon width.
    const width = radius * .95 * (.30 + 1.5 * sine) * (1 - .72 * t);
    const spread = (radius * .75 + .004 * length) * sine;
    for (const sign of [-1, 1]) include(ion.clone().addScaledVector(side, sign * spread), width);
    if (!Number.isFinite(comet.time) || fade < .001) continue;
    for (const [lane, beta] of COMET_DUST_CONFIG.betas.entries()) {
      const dust = sampleDustPoint(comet.time, t * COMET_DUST_CONFIG.maxAge, beta,
        new Vector3(), { seed: lane + 1 }).sub(comet.center);
      const ribbonWidth = t * (.025 + .16 * t) * fade;
      const grainScatter = Math.hypot(1, .4) * (.008 + .085 * t);
      include(dust, Math.max(ribbonWidth, grainScatter));
    }
  }
  return points;
}

function extentDistance(points, direction, right, up, focal, rect, principal, fill) {
  let distance = 0;
  for (const offset of points) {
    const x = offset.dot(right), y = offset.dot(up);
    const w = x < 0 ? principal[0] - rect.left : rect.right - principal[0];
    const h = y < 0 ? rect.bottom - principal[1] : principal[1] - rect.top;
    const depth = offset.dot(direction);
    distance = Math.max(distance, depth + focal * Math.max(Math.abs(x) / w, Math.abs(y) / h) / fill);
  }
  return distance;
}

function directions(body, bodies, options, ring, tail) {
  const { id, center, cfg } = body;
  const previous = unit(options.eye?.clone().sub(center), unit(new Vector3(.55, .38, .74)));
  const sun = bodies.find(b => b.id === 'sun');
  const light = unit((sun?.center.clone() ?? new Vector3()).sub(center), previous);
  const axis = id === 'mars' ? unit(options.marsAxis) : UP;
  const side = unit(new Vector3().crossVectors(axis, light), X);
  const result = [];
  if (options.preserveDirection && !tail && !ring && options.eye) result.push(previous);
  if (id === 'sun') {
    const rise = Math.abs(previous.y) < .24 ? (previous.y < 0 ? -.34 : .34) : 0;
    result.push(unit(previous.clone().addScaledVector(UP, rise)));
  }
  if (tail) result.push(unit(options.comet.normal), unit(options.comet.normal).negate());
  if (ring && id !== 'jupiter') {
    const normal = ring.normal;
    const plane = unit(light.clone().projectOnPlane(normal), unit(side.clone().projectOnPlane(normal), Z));
    // Saturn's two-sided ring material is much dimmer from its unlit face.
    // Prefer the lit side even if a narrow viewport starts below the plane.
    const sideReference = id === 'saturn' ? light : previous;
    const sign = sideReference.dot(normal) < 0 ? -1 : 1;
    for (const yaw of [30, -30, 0, 70, -70, 145, -145]) {
      for (const s of [sign, -sign]) {
        result.push(plane.clone().applyAxisAngle(normal, radians(yaw)).addScaledVector(normal, s * Math.tan(radians(25))).normalize());
      }
    }
  }
  if (cfg?.of) {
    const parent = bodies.find(b => b.id === cfg.of);
    if (parent) {
      const outward = unit(center.clone().sub(parent.center), previous);
      const yawAxis = Math.abs(outward.y) < .95 ? UP : Z;
      // Titan's default orbital phase puts it directly behind Saturn from
      // the Sun. An outward view there would see only a thin crescent. At
      // most .40 of the unit direction points inwards, so the entire sight
      // line stays beyond 1.625 * sqrt(1 - .40²) U, outside Saturn's bands.
      if (id === 'titan' && outward.dot(light) < .5) {
        const tangent = unit(new Vector3().crossVectors(UP, outward), X);
        if (tangent.dot(light) < -.04) tangent.negate();
        const radial = Math.max(-.40, outward.dot(light));
        const elevation = .32;
        const horizontal = Math.sqrt(1 - elevation ** 2 - radial ** 2);
        for (const rise of [elevation, -elevation]) {
          const view = outward.clone().multiplyScalar(radial).addScaledVector(tangent, horizontal)
            .addScaledVector(UP, rise).normalize();
          if (view.dot(light) >= .35) result.push(view);
        }
      }
      const oblique = [];
      for (const angle of [0, 15, -15, 30, -30, 50, -50]) {
        const away = outward.clone().applyAxisAngle(yawAxis, radians(angle));
        // A dark silhouette is useful on occasion, but should not be the
        // default close-up merely to make the parent visible.
        const view = unit(away.addScaledVector(UP, outward.y < -.05 ? -.52 : .52));
        if (view.dot(light) > .12) result.push(view);
        else oblique.push(view);
      }
      // On the night side, keep a nearly tangential view of the terminator
      // and remain on the host's outward hemisphere throughout the orbit.
      result.push(...oblique.sort((a, b) => b.dot(light) - a.dot(light)));
    }
  }
  const yaw = id === 'mercury' ? .34 : id === 'venus' ? .92 : .68;
  const rise = id === 'mars' ? (axis.dot(light) < 0 ? -.65 : .65) : id === 'jupiter' ? -.26 : .28;
  for (const sign of [1, -1]) {
    result.push(unit(light.clone().multiplyScalar(yaw).addScaledVector(side, sign * (1 - yaw + .26)).addScaledVector(axis, rise)));
  }
  result.push(previous, unit(light.clone().addScaledVector(UP, .56)), unit(light.clone().addScaledVector(UP, -.56)));
  for (const sign of [1, -1]) result.push(unit(side.clone().multiplyScalar(sign).addScaledVector(UP, .72)));
  return result;
}

// Does the line of sight end inside another body's silhouette? The tiny
// margin on the eye is independent of the ship's generous hull clearance.
export function occludingBody(eye, center, bodies, id, margin = 0) {
  const dx = eye.x - center.x, dy = eye.y - center.y, dz = eye.z - center.z;
  const lengthSq = dx * dx + dy * dy + dz * dz;
  for (const b of bodies) {
    if (b.id === id) continue;
    const x = b.center.x - center.x, y = b.center.y - center.y, z = b.center.z - center.z;
    const t = lengthSq > 0 ? MathUtils.clamp((x * dx + y * dy + z * dz) / lengthSq, 0, 1) : 0;
    const r = b.radius + margin;
    if ((x - t * dx) ** 2 + (y - t * dy) ** 2 + (z - t * dz) ** 2 < r * r) return b.id;
  }
  return null;
}

export function resolveFraming(options) {
  const { id, bodies, viewportWidth: w, viewportHeight: h, near = .002, far = 3000,
    safeRect = { left: 0, top: 0, right: w, bottom: h }, comet, previousTail = false } = options;
  const body = bodies?.find(b => b.id === id);
  if (!body || !valid(body.center) || !(body.radius > 0) || !Number.isFinite(body.radius) ||
      !safeRect || !(w > 0 && h > 0 && near > 0 && far > near) || !Number.isFinite(w + h + near + far)) return null;
  const rect = rectangle(Math.max(0, safeRect.left), Math.max(0, safeRect.top),
    Math.min(w, safeRect.right), Math.min(h, safeRect.bottom));
  if (!(rect.width > 0 && rect.height > 0)) return null;
  const ring = ringFor(body, { uranusRing: true, ...options });
  const tail = id === 'comet' && valid(comet?.out) && valid(comet?.normal) &&
    (previousTail ? comet.activity > .05 : comet.activity >= .10);
  const { radius } = body, center = body.center.clone(), fovY = 50;
  const ringPriority = !!ring && id !== 'jupiter';
  const fill = tail ? .78 : id === 'uranus' && !ring ? .66 : CELESTIAL_PROFILES[id] ?? .60;
  const boundary = ring ? ringSamples(ring, id === 'saturn' ? 128 : 96) : tail ? tailSamples(comet, radius) : [];
  const focal = h / (2 * Math.tan(radians(fovY / 2)));
  const displayRadius = id === 'earth' ? radius * 1.03 : tail ? radius * (1 + 3 * comet.activity) : radius;
  const extentRadius = id === 'saturn' ? radius * 2.4 : ring ? ring.outer
    : boundary.reduce((r, point) => Math.max(r, point.length()), displayRadius);
  const bodyFill = ringPriority ? .92 : fill;
  const bodyFit = sphereFitDistance(displayRadius, bodyFill, rect.width, rect.height, h);
  for (const direction of directions(body, bodies, options, ring, tail)) {
    if (!valid(direction) || Math.abs(direction.y) > .998) continue;
    const right = new Vector3().crossVectors(UP, direction).normalize();
    const up = new Vector3().crossVectors(direction, right);
    const principalPointPx = midpoint(rect);
    if (tail) {
      principalPointPx[0] -= .20 * rect.width * MathUtils.clamp(comet.out.dot(right) * 2, -1, 1);
    }
    // An asymmetric projection can put the nearest frustum corner much
    // farther from the eye than the nominal near plane. Use the same
    // conservative clearance as the travel-segment guard. Also account for
    // the narrower half of the safe rectangle after a tail center offset.
    const [px, py] = principalPointPx;
    const cameraMargin = near * Math.max(2, Math.hypot(1,
      Math.max(px, w - px) / focal, Math.max(py, h - py) / focal));
    const sphereClearance = sphereFitDistance(displayRadius, 1,
      2 * Math.min(px - rect.left, rect.right - px),
      2 * Math.min(py - rect.top, rect.bottom - py), h);
    const minDistance = Math.max(bodyFit, sphereClearance,
      displayRadius + Math.max(cameraMargin, radius * .02));
    const fit = extentDistance(boundary, direction, right, up, focal, rect, principalPointPx,
      ring && !ringPriority ? .97 : fill);
    // The Uranus display plane follows the body's rotating Y axis. Enclose
    // its full swept sphere even if it turns edge-on during the approach.
    const swept = id === 'uranus' && ring ? sphereFitDistance(ring.outer, fill, rect.width, rect.height, h) : 0;
    const distance = Math.max(minDistance, fit, swept, ...boundary.map(p => p.dot(direction) + near * 2));
    if (!Number.isFinite(distance) || distance + extentRadius >= far) continue;
    const eye = center.clone().addScaledVector(direction, distance);
    if (occludingBody(eye, center, bodies, id, cameraMargin)) continue;
    const quaternion = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, direction)).normalize();
    return { id, center, eye, quaternion, direction, distance, focusDistance: distance,
      principalPointPx, fovY, zoom: 1, near, far, tail, viewportWidth: w, viewportHeight: h,
      safeRect: rect, boundary, radius, displayRadius, extentRadius, fill };
  }
  return null;
}
