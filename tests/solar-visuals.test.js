import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, SphereGeometry, Sprite, SpriteMaterial } from 'three';
import { createSolarActivity } from '../src/solar-activity.js';
import { createSolarVisuals } from '../src/solar-visuals.js';

function fixture(reduceMotion = false) {
  const scene = new Scene();
  const sun = new Mesh(new SphereGeometry(1.5, 64, 48), new MeshBasicMaterial());
  const glow = new Sprite(new SpriteMaterial({ opacity: .5 }));
  scene.add(sun, glow);
  const activity = createSolarActivity();
  const compile = sun.material.onBeforeCompile;
  const visuals = createSolarVisuals({ sunMesh: sun, sunGlow: glow, activity, reduceMotion });
  const camera = new PerspectiveCamera(50, 1.6, .002, 3000);
  camera.position.set(3, 2, 4);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return { sun, glow, compile, activity, visuals, camera };
}

test('solar layers follow visibility and options without reallocating scene objects', () => {
  const { sun, glow, compile, activity, visuals, camera } = fixture();
  const objects = [...visuals.root.children];
  visuals.update(camera, 760);
  assert.ok(visuals.projectedDiameter > 144);
  assert.equal(visuals.needsAnimation, true);
  assert.equal(objects.filter(x => x.name.startsWith('Solar prominence') && x.visible).length, 2);
  activity.setOptions({ intensity: 'active' });
  visuals.update(camera, 760);
  assert.equal(objects.filter(x => x.name.startsWith('Solar prominence') && x.visible).length, 4);
  activity.setOptions({ quality: 'standard' });
  visuals.update(camera, 760);
  assert.equal(objects.filter(x => x.name.startsWith('Solar prominence') && x.visible).length, 2);
  const corona = objects.find(x => x.name === 'Solar corona');
  assert.equal(corona.material.uniforms.strandDetail.value, 0);
  activity.setOptions({ quality: 'high' });
  visuals.update(camera, 760);
  assert.equal(corona.material.uniforms.strandDetail.value, 1);
  activity.setOptions({ enabled: false });
  visuals.update(camera, 760);
  assert.equal(visuals.root.visible, false);
  assert.equal(visuals.needsAnimation, false);
  assert.equal(glow.material.opacity, .5);
  activity.setOptions({ enabled: true });
  sun.visible = false;
  visuals.update(camera, 760);
  assert.equal(visuals.root.visible, false);
  assert.equal(visuals.needsAnimation, false);
  assert.deepEqual(visuals.root.children, objects);
  visuals.dispose();
  assert.equal(sun.children.length, 0);
  assert.equal(sun.material.onBeforeCompile, compile);
});

test('an ended demo and a hidden solar disk do not keep an otherwise static observer rendering', () => {
  const { activity, visuals, camera } = fixture(true);
  activity.setOptions({ surface: false, corona: false, prominences: false });
  activity.startDemo('flare');
  visuals.update(camera, 760);
  assert.equal(visuals.needsAnimation, true);
  for (let i = 0; i < 100; i++) activity.advance(.05, { playing: true, timeScale: 1 });
  visuals.update(camera, 760);
  assert.equal(activity.sample().demo.phase, 'ended');
  assert.equal(visuals.needsAnimation, false);
  activity.startDemo('cme');
  camera.lookAt(camera.position.clone().multiplyScalar(2));
  camera.updateMatrixWorld();
  visuals.update(camera, 760);
  assert.equal(visuals.needsAnimation, false);
  assert.equal(visuals.root.visible, false);
  visuals.dispose();
});

test('the rendered prominence curves use the shared solar-local footpoints', () => {
  const { sun, activity, visuals } = fixture();
  const loops = visuals.root.children.filter(x => x.name.startsWith('Solar prominence'));
  for (let i = 0; i < loops.length; i++) {
    const curve = loops[i].geometry.parameters.path;
    const radius = sun.geometry.boundingSphere.radius;
    const region = activity.regions[i];
    for (const [s, point] of [[0, region.footpointDirs[0]], [1, region.footpointDirs[1]]]) {
      assert.ok(curve.getPoint(s).distanceTo(point.clone().multiplyScalar(radius)) < .005 * radius);
    }
    assert.ok(curve.getPoint(.5).length() > radius);
  }
  visuals.dispose();
});
