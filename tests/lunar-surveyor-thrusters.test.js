import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three';
import { createShipView as nativeView } from '../src/ship-view.js';
import { createShipView as surveyView } from '../src/exploration/ship-view.mjs';
import { THRUSTER_IDS, createThrusterOutput, mixThrusterOutput } from '../src/ship-thruster-output.mjs';

test('the shared normalized port output preserves the signed axis mix and clamps malformed input', () => {
  const output = createThrusterOutput();
  assert.deepEqual(Object.keys(output), THRUSTER_IDS);
  const sample = mixThrusterOutput({ forward: .5, turn: 1, lift: -1 }, output);
  assert.equal(sample, output);
  assert.deepEqual(Object.values(output), [1, 0, 0, 0, 0, 0, 1, 1]);
  mixThrusterOutput({ forward: -2, turn: 1, lift: .3 }, output);
  assert.deepEqual(Object.values(output), [0, 0, 1, 1, .3, .3, 0, 0]);
  mixThrusterOutput({ forward: NaN, turn: Infinity, lift: -Infinity }, output);
  assert.ok(Object.values(output).every(power => power === 0));
});

for (const [name, createView] of [['native', nativeView], ['survey', surveyView]]) {
  test(`${name}: cockpit port values and the eight exterior plumes follow the same effective input`, () => {
    const scene = new Scene();
    const rig = createView({ scene, camera: new PerspectiveCamera(), reduceMotion: true, enabled: false });
    const pose = { position: new Vector3(), quaternion: new Quaternion(), parked: false, anchorId: null };
    const output = rig.thrusterOutput;
    const plumes = rig.ship.getObjectByName('Ship plasma thrusters');
    const verify = active => {
      assert.equal(rig.thrusterOutput, output);
      assert.deepEqual(THRUSTER_IDS.filter(id => output[id] > 0), active);
      assert.deepEqual(plumes.children.filter(jet => jet.visible).map(jet => jet.name), active);
      assert.equal(plumes.visible, active.length > 0);
    };

    rig.setMode(1, 0, true);
    rig.update(0, pose, { lift: 1 });
    verify(['lift-left', 'lift-right']);
    assert.equal(rig.ship.visible, false);
    assert.equal(rig.cockpitReady, false);
    assert.equal(rig.renderCockpit(), false);
    rig.setMode(2, 1, true);
    verify([]);
    rig.update(2, pose, { forward: 1, turn: -.4 });
    assert.equal(output['main-left'], .712);
    assert.equal(output['main-right'], 1);
    verify(['main-left', 'main-right']);
    rig.clearThrust(3);
    verify([]);
    pose.anchorId = 'moon';
    rig.update(4, pose, { lift: -1 });
    verify([]);
    pose.anchorId = null;
    pose.parked = true;
    rig.update(5, pose, { forward: -1 });
    verify([]);
    pose.parked = false;
    rig.setMode(4, 6, true);
    rig.update(7, pose, { lift: 1 });
    verify([]);
    rig.dispose();
    assert.equal(rig.ship.parent, null);
    rig.dispose();
  });
}
