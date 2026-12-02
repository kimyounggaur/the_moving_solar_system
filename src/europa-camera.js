import { CatmullRomCurve3, MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { EUROPA_LANDMARKS, europaUVNormal } from './europa-landmarks.js';

export const EUROPA_ROUTE_SECONDS = 10;
const Y = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);
const EPS = 1e-10;
const RAD = Math.PI / 180;

export function createEuropaRoute(landmark = EUROPA_LANDMARKS.route) {
  const normals = landmark.uvs.map(uv => europaUVNormal(...uv));
  const curve = new CatmullRomCurve3(normals, false, 'centripetal');
  const perSegment = 20, last = (normals.length - 1) * perSegment;
  const samples = [], distances = [0];
  for (let i = 0; i <= last; i++) {
    samples.push(curve.getPoint(i / last).normalize());
    if (i) distances.push(distances[i - 1] + samples[i - 1].angleTo(samples[i]));
  }
  const arcLength = distances[last];
  function pointAt(progress, out = new Vector3()) {
    const target = MathUtils.clamp(progress, 0, 1) * arcLength;
    let low = 0, high = last;
    while (high - low > 1) {
      const mid = (low + high) >> 1;
      if (distances[mid] <= target) low = mid;
      else high = mid;
    }
    const a = samples[low], b = samples[high];
    const angle = a.angleTo(b);
    const mix = MathUtils.clamp((target - distances[low]) / Math.max(EPS, distances[high] - distances[low]), 0, 1);
    if (angle < 1e-6) return out.copy(a).lerp(b, mix).normalize();
    return out.copy(a).multiplyScalar(Math.sin((1 - mix) * angle) / Math.sin(angle))
      .addScaledVector(b, Math.sin(mix * angle) / Math.sin(angle)).normalize();
  }
  const a = new Vector3(), b = new Vector3(), n = new Vector3();
  function tangentAt(progress, out = new Vector3()) {
    pointAt(progress, n);
    pointAt(Math.max(0, progress - .002), a);
    pointAt(Math.min(1, progress + .002), b);
    out.subVectors(b, a);
    return out.addScaledVector(n, -out.dot(n)).normalize();
  }
  return { arcLength, pointAt, tangentAt, exampleProgress: distances[landmark.hypothesisPointIndex * perSegment] / arcLength };
}

export function europaSphereHit(origin, direction, center, radius) {
  // Direction is normalized; return the nearest positive intersection distance.
  const ox = origin.x - center.x, oy = origin.y - center.y, oz = origin.z - center.z;
  const b = ox * direction.x + oy * direction.y + oz * direction.z;
  const c = ox * ox + oy * oy + oz * oz - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return Infinity;
  const root = Math.sqrt(disc), first = -b - root, second = -b + root;
  return first > 1e-8 ? first : second > 1e-8 ? second : Infinity;
}
const ZERO = new Vector3();

export function europaPointVisible(eye, point, radius) {
  const direction = new Vector3().subVectors(point, eye);
  const length = direction.length();
  if (!(length > EPS)) return false;
  direction.multiplyScalar(1 / length);
  return europaSphereHit(eye, direction, ZERO, radius) >= length - 1e-6;
}

export function constrainEuropaEye(eye, radius, near, fallback = Z, maxDistance = .16) {
  const min = radius + 2 * near;
  if (!Number.isFinite(eye.lengthSq()) || eye.lengthSq() < EPS) eye.copy(fallback).normalize().multiplyScalar(min);
  return eye.setLength(MathUtils.clamp(eye.length(), min, Math.max(min, maxDistance)));
}

function safeUp(up, direction, out) {
  out.copy(up).addScaledVector(direction, -up.dot(direction));
  if (out.lengthSq() < EPS) {
    out.copy(Math.abs(direction.dot(Y)) < .96 ? Y : X).addScaledVector(direction, -out.dot(direction));
  }
  return out.normalize();
}

/** Camera fitting occurs in surface coordinates; the host is sampled from the real scene. */
export function createEuropaCameraSolver() {
  const probe = new PerspectiveCamera();
  const earthDir = new Vector3(), routeDir = new Vector3(), heading = new Vector3();
  const eyeDirection = new Vector3(), ground = new Vector3(), groundDir = new Vector3();
  const up = new Vector3(), sky = new Vector3(), aim = new Vector3(), rayDir = new Vector3(), projected = new Vector3();
  const plumeDir = new Vector3();
  const eye = new Vector3(), target = new Vector3(), plumeTop = new Vector3();
  // Candidate parameters are deterministic. First is the preferred low pass.
  // Search other elevations/separations only when the preferred framing fails.
  const candidates = [
    [.17, 17, .33, .65], [.17, 19, .42, .2], [.22, 22, .42, .55],
    [.25, 29, .62, .35], [.30, 32, .58, .35], [.38, 36, .56, .1],
    [.17, 24, .56, 0], [.25, 31, .55, 0], [.40, 39, .62, 0],
    [.30, 29, .70, 0], [.44, 40, .73, .25],
    [.55, 43, .62, .4], [.75, 49, .60, .5], [.95, 53, .60, .4],
    [1.18, 57, .60, .45], [1.45, 60, .60, .4],
  ];
  function fit({ normal, tangent, radius, jupiterLocal, jupiterRadius, camera, safeRect, width, height, plume = false }) {
    ground.copy(normal).multiplyScalar(radius * 1.006);
    plumeTop.copy(normal).multiplyScalar(radius * 1.25);
    earthDir.copy(jupiterLocal).addScaledVector(normal, -jupiterLocal.dot(normal));
    if (earthDir.lengthSq() < EPS) earthDir.copy(tangent);
    earthDir.normalize();
    routeDir.copy(tangent).addScaledVector(normal, -tangent.dot(normal)).normalize();
    if (routeDir.dot(earthDir) < 0) routeDir.negate();
    const rect = safeRect;
    const halfVertical = Math.atan(Math.tan(camera.getEffectiveFOV() * RAD / 2) * (rect.bottom - rect.top) / height);
    // Copy the actual off-axis projection. The probe is in local space.
    probe.projectionMatrix.copy(camera.projectionMatrix);
    probe.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    probe.near = camera.near;
    let best = null, bestScore = -Infinity;
    for (let ci = 0; ci < candidates.length; ci++) {
      const [alt, separation, bias, routeBias] = candidates[ci];
      heading.copy(earthDir).multiplyScalar(1 - routeBias).addScaledVector(routeDir, routeBias).normalize();
      eyeDirection.copy(normal).multiplyScalar(Math.cos(separation*RAD)).addScaledVector(heading, -Math.sin(separation*RAD)).normalize();
      eye.copy(eyeDirection).multiplyScalar(radius + Math.max(2 * camera.near, alt * radius));
      // Ground must be on the visible hemisphere (including the small root lift).
      if (eye.dot(normal) < radius + .00002) continue;
      groundDir.subVectors(ground, eye).normalize();
      safeUp(eyeDirection, groundDir, sky);
      // Place the stripe in the lower half of the safe frame, leaving sky/Jupiter above it.
      const plumeAngle = plume ? plumeDir.subVectors(plumeTop, eye).normalize().angleTo(groundDir) : 0;
      const lift = plume
        ? Math.min(halfVertical * .82, Math.max(halfVertical * .36, plumeAngle * .49))
        : halfVertical * bias;
      aim.copy(groundDir).multiplyScalar(Math.cos(lift)).addScaledVector(sky, Math.sin(lift)).normalize();
      target.copy(eye).addScaledVector(aim, Math.max(.009, eye.distanceTo(ground)));
      safeUp(eyeDirection, aim, up);
      probe.position.copy(eye); probe.up.copy(up); probe.lookAt(target); probe.updateMatrixWorld(true);
      function projects(point, padding = 3) {
        projected.copy(point).project(probe);
        const x = (1+projected.x)*width/2, y = (1-projected.y)*height/2;
        return projected.z > -1 && projected.z < 1 &&
          x >= rect.left+padding && x <= rect.right-padding && y >= rect.top+padding && y <= rect.bottom-padding;
      }
      if (!projects(ground) || (plume && !projects(plumeTop))) continue;
      let hostHits = 0, moonHits = 0;
      for (const y of [.12,.30,.50,.70,.88]) for (const x of [.18,.5,.82]) {
        rayDir.set(2*(rect.left+x*(rect.right-rect.left))/width-1,
          1-2*(rect.top+y*(rect.bottom-rect.top))/height, .5).unproject(probe).sub(eye).normalize();
        const moonHit = europaSphereHit(eye, rayDir, ZERO, radius);
        const hostHit = europaSphereHit(eye, rayDir, jupiterLocal, jupiterRadius);
        if (moonHit < hostHit) moonHits++;
        else if (hostHit < moonHit) hostHits++;
      }
      const score = (hostHits > 0 ? 100 : 0) + Math.min(hostHits, 4) * 4 + Math.min(moonHits, 8) * 4 - ci * .12;
      if (score > bestScore) {
        bestScore = score;
        best = { eye: eye.clone(), target: target.clone(), up: up.clone(), ground: ground.clone(), hostHits, moonHits, candidate: ci };
      }
      if (hostHits >= 2 && moonHits >= 5) break;
    }
    return best;
  }
  return { fit };
}

export function europaCameraUp(up, eye, target, out = new Vector3()) {
  const direction = new Vector3().subVectors(target, eye).normalize();
  return safeUp(up, direction, out);
}
