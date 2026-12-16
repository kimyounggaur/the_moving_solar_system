import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { BODIES, K, MOONS_MINOR } from '../src/data.js';
import { createCometSystem, sampleCometAt } from '../src/comet-system.js';
import { createCometVisuals } from '../src/comet-visuals.js';
import { CELESTIAL_PROFILES, framingRect, occludingBody, resolveFraming, sphereFitDistance, travelObstacles } from '../src/celestial-framing.js';

test('exact tangent sphere fitting reproduces all five reference cases', () => {
  for (const [r, f, w, h, height, d] of [
    [.075,.68,920,600,800,.324164], [.075,.68,334,440,844,.602377],
    [1.5,.82,920,600,800,5.441340], [.045,.62,334,440,844,.395884], [.015,.62,334,440,844,.131961],
  ]) assert.ok(Math.abs(sphereFitDistance(r, f, w, h, height) - d) <= 1e-6);
  for (const g of [NaN, 0, -1, Infinity]) assert.ok(Number.isNaN(sphereFitDistance(g, .6, 10, 10, 10)));
});

test('safe frame avoids visible blockers, clips outside rectangles, breaks ties by previous center', () => {
  const exclusions = [{ left: -4, top: -17, right: 1100, bottom: 80 },
    { left: 450, top: 80, right: 550, bottom: 900 }];
  const left = framingRect(1000, 800, exclusions);
  assert.deepEqual(left, { left: 12, top: 92, right: 438, bottom: 788, width: 426, height: 696 });
  const right = framingRect(1000, 800, exclusions, { left: 600, right: 900, top: 80, bottom: 720 });
  assert.equal(right.left, 562);
  assert.equal(framingRect(0, 0), null);
  assert.equal(framingRect(100, 100, [{left:0, top:0, right:100, bottom:100}]), null);
});

const layouts = [
  { viewportWidth: 390, viewportHeight: 844, safeRect: { left: 28, top: 120, right: 362, bottom: 560 } },
  { viewportWidth: 1280, viewportHeight: 800, safeRect: { left: 38, top: 80, right: 958, bottom: 680 } },
  { viewportWidth: 844, viewportHeight: 390, safeRect: { left: 128, top: 72, right: 696, bottom: 322 } },
  { viewportWidth: 1920, viewportHeight: 1080, safeRect: { left: 84, top: 88, right: 1556, bottom: 968 } },
];

function projectionCamera(pose) {
  const { viewportWidth: w, viewportHeight: h, principalPointPx: [x, y] } = pose;
  const camera = new PerspectiveCamera(pose.fovY, w / h, pose.near, pose.far);
  camera.position.copy(pose.eye);
  camera.quaternion.copy(pose.quaternion);
  camera.setViewOffset(w, h, w / 2 - x, h / 2 - y, w, h);
  camera.updateMatrixWorld();
  return camera;
}

function checkProjection(pose) {
  assert.ok(pose);
  const { viewportWidth: w, viewportHeight: h, principalPointPx: [x, y], safeRect: rect } = pose;
  const camera = projectionCamera(pose);
  const project = world => {
    const v = world.clone().project(camera);
    assert.ok(v.z >= -1 && v.z <= 1);
    return [(1 + v.x) * w / 2, (1 - v.y) * h / 2];
  };
  const [cx, cy] = project(pose.center);
  assert.ok(Math.hypot(cx - x, cy - y) < 1e-4);
  assert.ok(Math.abs(x - (rect.left + rect.right) / 2) <= rect.width * .20 + 1e-5);
  const radius = pose.displayRadius, focal = h / (2 * Math.tan(pose.fovY * Math.PI / 360));
  const pixels = radius * focal / Math.sqrt(pose.distance ** 2 - radius ** 2);
  assert.ok(pixels <= Math.min(x - rect.left, rect.right - x, y - rect.top, rect.bottom - y) + 1e-6);
  for (const point of pose.boundary) {
    const [px, py] = project(point.clone().add(pose.center));
    assert.ok(px >= rect.left && px <= rect.right && py >= rect.top && py <= rect.bottom);
  }
}

test('all 21 profiles, atmospheric shells and ring boundaries project inside an asymmetric CSS frame', () => {
  const configs = [...BODIES, ...MOONS_MINOR];
  assert.deepEqual(Object.keys(CELESTIAL_PROFILES).sort(), configs.map(b => b.id).sort());
  for (const cfg of configs) for (const layout of layouts) {
    const { id } = cfg;
    const body = { cfg, id, center: new Vector3(3, .1, 1), radius: cfg.R * K,
      ringNormal: new Vector3(-.34, .9, .18).normalize() };
    const pose = resolveFraming({ ...layout, id, bodies: [body], uranusRing: true, jupiterRing: true });
    checkProjection(pose);
    if (id === 'saturn') assert.equal(pose.boundary.length, 128);
    if (['neptune','uranus','jupiter'].includes(id)) assert.ok(pose.boundary.length >= 96);
    if (id === 'earth') assert.ok(pose.displayRadius >= body.radius * 1.025);
    if (id === 'uranus') {
      assert.ok(pose.distance >= sphereFitDistance(pose.extentRadius, .78, pose.safeRect.width, pose.safeRect.height, layout.viewportHeight));
      assert.equal(resolveFraming({ ...layout,id,bodies:[body],uranusRing:false }).fill, .66);
    }
  }
});

test('comet uses both tails near perihelion, nucleus at aphelion and hysteresis between modes', () => {
  for (const layout of layouts) for (const t of [0, 90]) {
    const comet = sampleCometAt(t);
    const body = { id: 'comet', radius: .0225, center: comet.center };
    const args = { ...layout, id: body.id, comet, bodies: [body] };
    const pose = resolveFraming(args);
    assert.equal(pose.tail, t === 90);
    assert.equal(pose.boundary.length > 50, t === 90);
    checkProjection(pose);
    const faint = { ...args, comet: { ...comet, activity: .075 } };
    assert.equal(resolveFraming(faint).tail, false);
    assert.equal(resolveFraming({ ...faint, previousTail: true }).tail, true);
  }
});

test('the actual visible ion/dust ribbon vertices and dust grains fit across four displays and orbital phases', () => {
  const visual = createCometVisuals({ parent: new Group(), system: createCometSystem() });
  let count = 0;
  try {
    for (let t = 80; t <= 100; t++) {
      const comet = sampleCometAt(t);
      if (comet.activity < .1) continue;
      const body = { id: 'comet', center: comet.center, radius: comet.radius };
      for (const layout of layouts) for (const mobile of [false, true]) {
        const pose = resolveFraming({ ...layout, id: body.id, bodies: [body], comet });
        assert.ok(pose.tail);
        const camera = projectionCamera(pose);
        visual.update(camera, { active:true, sample:comet, time: t,
          height: layout.viewportHeight, mobile });
        const { left, top, right, bottom } = pose.safeRect;
        for (const mesh of visual.group.children) {
          const { position, pointAlpha, sampleAlpha } = mesh.geometry.attributes;
          const alpha = pointAlpha ?? sampleAlpha;
          if (!mesh.visible || !alpha) continue;
          for (let i = 0; i < position.count; i++) {
            if (alpha.getX(i) < .01) continue;
            const vertex = mesh.localToWorld(new Vector3().fromBufferAttribute(position, i)).project(camera);
            const x = (vertex.x + 1) * layout.viewportWidth / 2;
            const y = (1 - vertex.y) * layout.viewportHeight / 2;
            assert.ok(vertex.z > -1 && vertex.z < 1 && x >= left && x <= right && y >= top && y <= bottom,
              `${mesh.name} at model time ${t} on ${layout.viewportWidth} × ${layout.viewportHeight}`);
            count++;
          }
        }
      }
    }
  } finally { visual.dispose(); }
  assert.ok(count > 1000, 'sample the actual geometry rather than passing on absent effects');
});

test('off-center near-plane corner clearance and the complete tail depth are included in framing', () => {
  const viewportWidth = 3840, viewportHeight = 720;
  const layout = { viewportWidth, viewportHeight, near: .09, far: 3000,
    safeRect: { left: 12, top: 80, right: 512, bottom: 640 } };
  const body = { id: 'enceladus', radius: .015, center: new Vector3() };
  const pose = resolveFraming({ ...layout, id:body.id, bodies:[body] });
  const [px, py] = pose.principalPointPx;
  const focal = viewportHeight / (2 * Math.tan(pose.fovY * Math.PI / 360));
  const nearCorner = pose.near * Math.hypot(1,
    Math.max(px, viewportWidth - px) / focal, Math.max(py, viewportHeight - py) / focal);
  assert.ok(nearCorner > 2 * pose.near);
  assert.ok(pose.distance - body.radius >= nearCorner - 1e-9);
  checkProjection(pose);
  const comet = sampleCometAt(90);
  const active = { id:'comet', center:comet.center, radius:comet.radius };
  const tailPose = resolveFraming({ ...layouts[0], id:active.id, bodies:[active], comet });
  assert.ok(tailPose.extentRadius > tailPose.displayRadius);
  assert.ok(tailPose.boundary.every(v => v.length() <= tailPose.extentRadius));
});

test('mutable source vectors are copied by value, occlusion excludes only the target and invalid views are deferred', () => {
  const body = { id: 'mars', radius: .075, center: new Vector3(1,0,0) };
  const before = travelObstacles([body]);
  body.center.x = 3;
  const after = travelObstacles([body]);
  assert.equal(before[0].center.x, 1);
  assert.equal(after[0].center.x, 3);
  assert.equal(travelObstacles([body], {}, before), before);
  assert.equal(before[0].center.x, 3);
  assert.equal(occludingBody(new Vector3(4,0,0), new Vector3(), after, 'sun'), 'mars');
  assert.equal(occludingBody(new Vector3(4,0,0), new Vector3(), after, 'mars'), null);
  const args = { ...layouts[0], id: 'mars', bodies: after };
  assert.equal(resolveFraming({ ...args, viewportWidth: 0 }), null);
  assert.equal(resolveFraming({ ...args, safeRect: null }), null);
  assert.equal(resolveFraming({ ...args, id: 'unknown' }), null);
  after[0].center.y = NaN;
  assert.equal(resolveFraming(args), null);
});

test('Titan remains lit at opposition without crossing Saturn’s rings, even from the unlit ring face', () => {
  const sun = { id:'sun', radius:1.5, center:new Vector3() };
  const saturn = { id:'saturn', radius:.625, center:new Vector3(13,0,0),
    ringNormal:new Vector3(-.454,.891,0).normalize() };
  const titan = { id:'titan', cfg:{ of:'saturn' }, radius:.045, center:new Vector3() };
  const eye = new Vector3(14,-2,0);
  for (const layout of layouts) {
    const params = { ...layout, bodies:[sun,saturn,titan], eye };
    titan.center.set(14.625,0,0);
    const ringView = resolveFraming({ ...params, id:'saturn' });
    assert.ok(ringView.direction.dot(saturn.ringNormal) > 0);
    for (let step = 0; step < 90; step++) {
      const phase = step * Math.PI * 2 / 90;
      const outward = new Vector3(Math.cos(phase), 0, -Math.sin(phase));
      titan.center.copy(saturn.center).addScaledVector(outward, 1.625);
      const view = resolveFraming({ ...params, id:'titan' });
      const light = sun.center.clone().sub(titan.center).normalize();
      assert.ok(view.direction.dot(light) >= .35);
      const inward = Math.min(0, view.direction.dot(outward));
      assert.ok(1.625 * Math.sqrt(1 - inward ** 2) > saturn.radius * (2.27 + .02));
    }
  }
});
