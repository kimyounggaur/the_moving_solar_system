import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera, SphereGeometry, Vector3 } from 'three';
import { ENCELADUS_VENTS } from '../src/enceladus-landmarks.js';
import {
  createEnceladusPlume, ENCELADUS_PLUME_ENVELOPE, enceladusPlumeFocus, enceladusUvNormal,
} from '../src/enceladus-plume.js';

const RADIUS = .015;
const OPTIONS = { active: true, time: 1.5, width: 800, height: 600 };

function fixture() {
  const orbit = new Group();
  const body = new Group();
  const camera = new PerspectiveCamera(50, 4 / 3, .002, 20);
  orbit.add(body);
  const plume = createEnceladusPlume({ body, radius: RADIUS });
  camera.position.set(0, 0, .2);
  camera.lookAt(0, 0, 0);
  return { orbit, body, camera, plume };
}

test('plume UV directions match three sphere vertices and land south of the equator', () => {
  const sphere = new SphereGeometry(1, 24, 16);
  const { position, uv } = sphere.attributes;
  const sampled = new Vector3();
  for (let index = 0; index < position.count; index++) {
    const v = uv.getY(index);
    if (v === 0 || v === 1) continue; // Three shifts the pole rows' seam UVs.
    sampled.fromBufferAttribute(position, index);
    assert.ok(sampled.distanceTo(enceladusUvNormal(uv.getX(index), v)) < 5e-7);
  }
  sphere.dispose();

  assert.ok(ENCELADUS_VENTS.length >= 3 && ENCELADUS_VENTS.length <= 5);
  for (const vent of ENCELADUS_VENTS) {
    assert.ok(vent.u >= 0 && vent.u <= 1 && vent.v > 0 && vent.v < .25, vent.id);
  }
  const focus = enceladusPlumeFocus();
  assert.ok(focus.y < -.75);
  assert.ok(Math.abs(focus.length() - 1) < 1e-10);
});

test('plume samples stay anchored and repeat after orbit motion and time seek', () => {
  const { orbit, body, camera, plume } = fixture();
  plume.update(camera, OPTIONS);
  const initial = plume.getState({ samples: true });
  assert.equal(plume.group.parent, body);
  assert.equal(initial.pointCount, 480);
  for (let i = 0; i < initial.positions.length; i += 3) {
    const distance = Math.hypot(...initial.positions.slice(i, i + 3));
    assert.ok(distance > 1 && distance <= ENCELADUS_PLUME_ENVELOPE);
  }
  const localOrigin = new Vector3().fromArray(initial.origins[0].local);
  assert.ok(Math.abs(localOrigin.length() / RADIUS - 1.005) < 1e-10);
  const previousOrigin = body.localToWorld(localOrigin.clone());
  orbit.position.set(.28, .15, -.32);
  orbit.rotation.z = .47;
  body.rotation.y = 1.4;
  const movedOrigin = body.localToWorld(localOrigin.clone());
  assert.ok(previousOrigin.distanceTo(movedOrigin) > .2);
  const groupOrigin = new Vector3().fromArray(initial.origins[0].normal).multiplyScalar(1.005);
  assert.ok(plume.group.localToWorld(groupOrigin).distanceTo(movedOrigin) < 1e-10);

  camera.position.copy(body.localToWorld(new Vector3(0, 0, .2)));
  camera.lookAt(body.getWorldPosition(new Vector3()));
  plume.update(camera, { ...OPTIONS, time: 2.1 });
  assert.notDeepEqual(plume.getState({ samples: true }).positions, initial.positions);
  plume.update(camera, OPTIONS);
  assert.deepEqual(plume.getState({ samples: true }).positions, initial.positions);
  plume.dispose();
});

test('plume draw budget, distance LOD, and static buffer reuse', () => {
  const { camera, plume } = fixture();
  const [ribbons, points] = plume.group.children;
  plume.update(camera, OPTIONS);
  assert.equal(plume.needsAnimation, true);
  assert.equal(plume.getState().ribbonCount, ENCELADUS_VENTS.length * 2);
  assert.equal(plume.getState().drawCalls, 2);
  for (const mesh of [ribbons, points]) {
    assert.equal(mesh.material.depthTest, true);
    assert.equal(mesh.material.depthWrite, false);
    assert.equal(mesh.material.forceSinglePass, true);
  }
  const version = points.geometry.attributes.windHead.version;
  plume.update(camera, { ...OPTIONS, paused: true });
  assert.equal(plume.needsAnimation, false);
  assert.equal(points.geometry.attributes.windHead.version, version);
  plume.update(camera, { ...OPTIONS, mobile: true });
  assert.equal(plume.getState().pointCount, 200);
  assert.equal(plume.getState().ribbonCount, ENCELADUS_VENTS.length);
  plume.update(camera, { ...OPTIONS, reduceMotion: true });
  assert.equal(plume.getState().pointCount, 80);

  camera.position.z = .65;
  plume.update(camera, OPTIONS);
  assert.equal(plume.getState().lod, 'silhouette');
  assert.equal(plume.getState().drawCalls, 1);
  camera.position.z = 1.8;
  plume.update(camera, OPTIONS);
  assert.equal(plume.getState().lod, 'hidden');
  assert.equal(plume.getState().drawCalls, 0);
  camera.position.z = .2;
  camera.lookAt(3, 0, .2);
  plume.update(camera, OPTIONS);
  assert.equal(plume.getState().visible, false);

  plume.update(camera, { ...OPTIONS, active: false });
  assert.equal(plume.getState().pointCount, 0);
  assert.equal(plume.getState().drawCalls, 0);
  const disposals = [];
  for (const mesh of [ribbons, points]) {
    mesh.geometry.addEventListener('dispose', () => disposals.push(mesh.geometry.id));
    mesh.material.addEventListener('dispose', () => disposals.push(mesh.material.id));
  }
  plume.dispose();
  plume.dispose();
  assert.equal(plume.group.parent, null);
  assert.equal(disposals.length, 4);
});
