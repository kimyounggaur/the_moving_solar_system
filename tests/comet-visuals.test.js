import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { createCometSystem } from '../src/comet-system.js';
import { createCometNucleus } from '../src/comet-nucleus.js';
import { createCometVisuals, cometTailLength } from '../src/comet-visuals.js';

const near = (value, expected, epsilon = 1e-7) => assert.ok(Math.abs(value - expected) <= epsilon, `${value} vs ${expected}`);
function setup() {
  const system = createCometSystem();
  const parent = new Group();
  const effects = createCometVisuals({ parent, radius: .0225, system });
  const camera = new PerspectiveCamera(50, 4 / 3, .002, 3000);
  function update(time = 93.343, opts = {}) {
    const sample = system.sampleAt(time);
    camera.position.copy(sample.center).add(new Vector3(0, 1.2, 4));
    camera.lookAt(sample.center);
    effects.update(camera, { sample, time, width: 800, height: 600, ...opts });
    return effects.getState({ samples: true });
  }
  return { effects, parent, camera, system, update };
}

test('procedural nucleus is deterministic and physically contained', () => {
  const first = createCometNucleus(), second = createCometNucleus();
  const { position, color } = first.mesh.geometry.attributes;
  let max = 0;
  for (let i = 0; i < position.count; i++) {
    max = Math.max(max, Math.hypot(position.getX(i), position.getY(i), position.getZ(i)));
    assert.ok(Number.isFinite(color.getX(i)));
  }
  near(max, .0225, 2e-9);
  assert.deepEqual(position.array, second.mesh.geometry.attributes.position.array);
  assert.equal(first.mesh.material.roughness, .96);
  assert.equal(first.mesh.material.metalness, 0);
  assert.equal(first.mesh.userData.bodyId, 'comet');
  first.dispose(); second.dispose();
});

test('comet ion axis, dust origins, and sample history repeat independently of core spin', () => {
  const { effects, parent, system, update } = setup();
  for (const time of [85.316, 90, 93.343, 94.684]) {
    const initial = update(time);
    const sample = system.sampleAt(time);
    const axis = new Vector3().fromArray(initial.ionEnd).sub(new Vector3().fromArray(initial.ionStart));
    assert.ok(axis.normalize().dot(sample.out) > .9999999);
    near(initial.ionLength, cometTailLength(sample));
    for (const lane of initial.dustCenterlines) {
      assert.ok(new Vector3().fromArray(lane[0]).distanceTo(sample.center) < 1e-12);
      assert.ok(lane.flat().every(Number.isFinite));
      assert.ok(new Vector3().fromArray(lane.at(-1)).distanceTo(sample.center) > .01);
    }
    update(time + 2);
    const repeat = update(time);
    assert.deepEqual(repeat.dustCenterlines, initial.dustCenterlines);
    assert.deepEqual(repeat.positions, initial.positions);
    const nextPeriod = update(time + 180);
    for (let i = 0; i < initial.positions.length; i++) near(nextPeriod.positions[i], initial.positions[i], 1e-6);
  }
  // A rotated/scaled parent must not rotate the tail's physical world axis.
  parent.position.set(1, 2, -3); parent.rotation.y = 1.1; parent.scale.setScalar(1.3);
  const at = update(90);
  const worldCenter = effects.group.getWorldPosition(new Vector3());
  assert.ok(worldCenter.distanceTo(new Vector3().fromArray(at.ionStart)) < 1e-10);
  effects.dispose();
});

test('effect budgets, static update caching, bounds and disposal', () => {
  const { effects, camera, system, update } = setup();
  const desktop = update();
  assert.equal(desktop.drawCalls, 4);
  assert.equal(desktop.pointCount, 192);
  assert.equal(effects.needsAnimation, true);
  const versions = effects.group.children.map(child => child.geometry.attributes.position.version);
  update(93.343, { paused: true });
  assert.equal(effects.needsAnimation, false);
  assert.deepEqual(effects.group.children.map(child => child.geometry.attributes.position.version), versions);
  const mobile = update(93.343, { mobile: true });
  assert.equal(mobile.drawCalls, 3);
  assert.equal(mobile.pointCount, 0);
  assert.equal(mobile.ribbonCount, 3);
  assert.equal(mobile.ionSegments, 16);
  assert.ok(mobile.envelopeRadius > mobile.ionLength);
  for (const mesh of effects.group.children) {
    assert.equal(mesh.material.depthTest, true);
    assert.equal(mesh.material.depthWrite, false);
  }
  const far = update(0);
  assert.equal(far.drawCalls, 0);
  assert.equal(far.visible, false);
  effects.update(camera, { sample: system.sampleAt(90), time: 90, active: false });
  assert.equal(effects.getState().drawCalls, 0);
  const disposals = [];
  for (const mesh of effects.group.children) {
    mesh.geometry.addEventListener('dispose', () => disposals.push(mesh.geometry.id));
    mesh.material.addEventListener('dispose', () => disposals.push(mesh.material.id));
  }
  effects.dispose(); effects.dispose();
  assert.equal(disposals.length, 8);
  assert.equal(effects.group.parent, null);
});
