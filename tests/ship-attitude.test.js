import assert from 'node:assert/strict';
import test from 'node:test';
import { Euler, PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three';
import { createShipView } from '../src/ship-view.js';

function fixture() {
  const scene = new Scene();
  const camera = new PerspectiveCamera(50, 16 / 9, .002, 3000);
  const pose = {
    position: new Vector3(8, .2, -3),
    quaternion: new Quaternion().setFromEuler(new Euler(0, .7, 0, 'YXZ')),
    parked: false,
    anchorId: null,
  };
  const rig = createShipView({ scene, camera, reduceMotion: false });
  rig.update(0, pose);
  rig.setMode(2, 0, true);
  const attitude = rig.ship.getObjectByName('Spacecraft attitude');
  assert.ok(attitude, 'the rendered hull needs a ship-local attitude group');
  let now = 0;
  function advance(seconds, input = {}, fps = 60) {
    const frames = Math.round(seconds * fps);
    for (let i = 0; i < frames; i++) rig.update(now += 1000 / fps, pose, input);
  }
  return { rig, pose, attitude, advance, time: () => now };
}

test('controls pitch and bank toward their movement and release returns to neutral', () => {
  const cases = [
    [{ forward: 1 }, 'x', -1],
    [{ forward: -1 }, 'x', 1],
    [{ lift: 1 }, 'x', 1],
    [{ lift: -1 }, 'x', -1],
    [{ turn: -1 }, 'z', 1],
    [{ turn: 1 }, 'z', -1],
  ];
  for (const [input, axis, sign] of cases) {
    const { attitude, advance } = fixture();
    advance(.5, input);
    assert.ok(attitude.rotation[axis] * sign > .02, JSON.stringify(input));
    assert.ok(Math.abs(attitude.rotation[axis]) < Math.PI / 4);
    assert.equal(attitude.rotation.y, 0, 'steering yaw stays with the flight model');
    advance(1.5);
    assert.ok(Math.abs(attitude.rotation.x) < .003);
    assert.ok(Math.abs(attitude.rotation.z) < .003);
  }
});

test('hull and plasma lean together while the flight pose and chase horizon stay stable', () => {
  const { rig, pose, attitude, advance } = fixture();
  const position = pose.position.clone();
  const quaternion = pose.quaternion.clone();
  const cameraQuaternion = rig.activeCamera.quaternion.clone();
  const cameraPosition = rig.activeCamera.position.clone();
  const flames = rig.ship.getObjectByName('Ship plasma thrusters');
  assert.equal(flames.parent, attitude);
  const jet = flames.getObjectByName('main-left');
  rig.ship.updateMatrixWorld(true);
  const originalJet = jet.getWorldQuaternion(new Quaternion());
  advance(.6, { forward: 1, turn: 1, lift: 1 });
  rig.ship.updateMatrixWorld(true);
  assert.ok(attitude.rotation.x > 0 && attitude.rotation.z < 0);
  assert.ok(jet.getWorldQuaternion(new Quaternion()).angleTo(originalJet) > .02);
  assert.ok(jet.visible, 'the banked ship still fires its active engine');
  assert.deepEqual(pose.position, position);
  assert.ok(pose.quaternion.equals(quaternion));
  assert.deepEqual(rig.ship.position, position);
  assert.ok(rig.ship.quaternion.equals(quaternion));
  assert.ok(rig.activeCamera.position.distanceTo(cameraPosition) < 1e-10);
  assert.ok(rig.activeCamera.quaternion.angleTo(cameraQuaternion) < 1e-7);
});

test('attitude response is consistent at 30, 60 and 120 frames per second', () => {
  const samples = [30, 60, 120].map(fps => {
    const { attitude, advance } = fixture();
    advance(.5, { forward: 1, turn: -.8, lift: .6 }, fps);
    const held = attitude.quaternion.clone();
    advance(.5, {}, fps);
    return { held, released: attitude.quaternion.clone() };
  });
  for (const sample of samples.slice(1)) {
    assert.ok(sample.held.angleTo(samples[0].held) < 1e-5);
    assert.ok(sample.released.angleTo(samples[0].released) < 1e-5);
  }
});

test('view changes preserve the tilt and observation releases it without changing the target pose', () => {
  const { rig, pose, attitude, advance, time } = fixture();
  advance(.5, { turn: -1, lift: 1 });
  const tilt = attitude.quaternion.clone();
  for (const mode of [3, 1, 2]) {
    rig.setMode(mode, time(), true);
    assert.ok(attitude.quaternion.angleTo(tilt) < 1e-7);
  }
  pose.parked = true;
  rig.setMode(4, time(), true);
  advance(.5, { forward: 1 });
  assert.ok(attitude.quaternion.angleTo(tilt) < 1e-7);
  assert.equal(rig.ship.getObjectByName('Ship plasma thrusters').visible, false);
  pose.parked = false;
  pose.anchorId = 'moon';
  pose.quaternion.setFromEuler(new Euler(.35, .7, 0, 'YXZ'));
  rig.setMode(2, time(), true);
  advance(1.5, { turn: 1, lift: -1 });
  assert.ok(Math.abs(attitude.rotation.x) < .003 && Math.abs(attitude.rotation.z) < .003);
  assert.ok(rig.ship.quaternion.equals(pose.quaternion));
  rig.update(time() + 16, pose, { forward: NaN, turn: Infinity, lift: -Infinity });
  assert.ok(Number.isFinite(attitude.quaternion.lengthSq()));
});
