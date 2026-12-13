import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { HZ_RADII } from '../src/habitable-zone.js';
import { createHabitableZoneVisuals } from '../src/habitable-zone-flight.js';

function setup() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1.6, .0001, 200);
  const visuals = createHabitableZoneVisuals({ scene });
  const view = (position, target = [0, 0, 0]) => {
    camera.position.set(...position);
    camera.lookAt(...target);
    camera.updateMatrixWorld();
    return camera;
  };
  return { camera, scene, visuals, view };
}

test('habitable-zone band fades edge-on and uses only one transparent depth-tested draw in overview', () => {
  const { scene, visuals, view } = setup();
  assert.equal(visuals.getState().visible, false);
  for (const angle of [0, 1.5, 5, 10, 80]) {
    const a = angle * Math.PI / 180;
    visuals.update(view([0, 20 * Math.sin(a), 20 * Math.cos(a)]), { enabled: true, overview: true });
    const { bandOpacity, drawCalls } = visuals.getState();
    if (angle <= 1.5) assert.equal(bandOpacity, 0);
    else if (angle === 5) assert.ok(bandOpacity > 0 && bandOpacity < 1);
    else assert.equal(bandOpacity, 1);
    assert.equal(drawCalls, bandOpacity > 0 ? 1 : 0);
  }
  const material = scene.getObjectByName('habitable-zone-band').material;
  assert.equal(material.depthTest, true);
  assert.equal(material.depthWrite, false);
  assert.equal(material.forceSinglePass, true);
  visuals.hide();
  assert.equal(visuals.getState().drawCalls, 0);
  visuals.dispose();
  visuals.dispose();
  assert.equal(scene.children.length, 0);
});

test('boundary walls are world-centered, only near conservative boundaries, and hidden in a planetary system', () => {
  const { visuals, view, scene } = setup();
  const sun = new THREE.Vector3(2, 3, -4);
  const radius = HZ_RADII.conservativeInner;
  const where = d => [sun.x + radius + d, sun.y, sun.z];
  const update = (d, nearPlanet = false, lookingInward = true) => {
    const position = where(d);
    const camera = view(position, lookingInward ? sun.toArray() : [sun.x + radius + 10, sun.y, sun.z]);
    visuals.update(camera, { enabled: true, shipPosition: camera.position, sunPosition:sun, nearPlanet, pixelRatio:2 });
    return visuals.getState();
  };
  assert.equal(update(.7).drawCalls, 0);
  assert.ok(update(.45).wallOpacities[0] < .72);
  const near = update(.12);
  assert.equal(near.wallOpacities[0], .72);
  assert.equal(near.wallLabels.length, 1);
  assert.equal(near.wallLabels[0].side, 'inner');
  assert.ok(Math.abs(near.wallLabels[0].position.clone().sub(sun).length() - radius) < 1e-12);
  assert.equal(update(.12, false, false).wallLabels.length, 0);
  assert.equal(update(.12, true).drawCalls, 0);
  const wall = scene.getObjectByName('habitable-zone-wall-inner');
  assert.equal(wall.geometry.parameters.radius, radius);
  const position = where(.1), camera = view(position, sun.toArray());
  visuals.update(camera, { enabled:true, overview:true, shipPosition:camera.position, sunPosition:sun });
  assert.deepEqual(visuals.getState().wallOpacities, [0, 0]);
  visuals.dispose();
});

test('shell opens toward camera, costs three draws, and disappears with the ordinary overview band', () => {
  const { scene, visuals, view } = setup();
  const shell = scene.getObjectByName('habitable-zone-shell');
  for (const position of [[0,18,5],[11,5,10],[1,-12,-17]]) {
    visuals.update(view(position), { enabled:true, overview:true, shell:true });
    assert.equal(visuals.getState().shell, true);
    assert.equal(visuals.getState().bandOpacity, 0);
    assert.equal(visuals.getState().drawCalls, 3);
    const cap = new THREE.Vector3(0, 1, 0).applyQuaternion(shell.quaternion);
    assert.ok(cap.dot(new THREE.Vector3(...position).normalize()) < -.81);
  }
  visuals.update(view([0,10,10]), { enabled:true, overview:false, shell:true });
  assert.equal(visuals.getState().shell, false);
  assert.equal(visuals.getState().drawCalls, 0);
  visuals.dispose();
});
