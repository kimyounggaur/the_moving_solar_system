import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { arrokothPoint, uToAU } from '../src/kuiper-data.js';
import { ENTRY_ENTER_U, ENTRY_EXIT_U, KUIPER_ENTRY_RADIUS, isAtKuiperEntry,
  isKuiperEntrySafe, resolveKuiperEntry } from '../src/kuiper-warp-destination.js';

const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const target = new Vector3(...arrokothPoint);
const sun = v();
const body = (id, center, radius, velocity = v()) => ({ id, center, radius, velocity });
const baseline = () => resolveKuiperEntry({ sun, target, bodies: [body('sun', sun, .5)] });
const close = (a, b, tolerance = 1e-5) => assert.ok(Math.abs(a - b) <= tolerance, `${a} vs ${b}`);

test('KW02: the 35 AU waypoint uses the actual three-dimensional solar radius', () => {
  const result = baseline();
  assert.equal(result.ready, true);
  assert.equal(result.candidateIndex, 0);
  close(KUIPER_ENTRY_RADIUS, 21.75280899);
  result.position.toArray().forEach((value, index) => close(value, [16.60759918, 1.30282556, 13.98838782][index]));
  close(uToAU(result.position.distanceTo(sun)), 35);
  close(result.position.distanceTo(target), 5.44207745);
  close(result.forward.dot(target.clone().sub(result.position).normalize()), 1);
  const shift = v(11, -2, 3);
  const displaced = resolveKuiperEntry({ sun: shift, target: target.clone().add(shift), bodies: [] });
  close(displaced.position.clone().sub(shift).distanceTo(result.position), 0);
});

test('KW03: each obstruction chooses the first safe +Y-rotated alternative at the same radius', () => {
  const expected = [0, 2, -2, 5, -5, 10, -10];
  const blocked = [];
  for (const [index, degrees] of expected.entries()) {
    const choice = resolveKuiperEntry({ sun, target, bodies: blocked });
    assert.equal(choice.ready, true);
    assert.equal(choice.candidateIndex, index);
    const position = baseline().position.applyAxisAngle(v(0, 1), degrees * Math.PI / 180);
    close(choice.position.distanceTo(position), 0);
    close(uToAU(choice.position.length()), 35);
    blocked.push(body(String(index), position, .05));
  }
  assert.equal(resolveKuiperEntry({ sun, target, bodies: blocked }).ready, false);
});

test('KW04: invalid centers, unsafe final samples and tilted annular collision volumes are rejected', () => {
  const position = baseline().position;
  for (const invalid of [sun, v(NaN), v(Infinity), [1, 2]]) {
    assert.equal(resolveKuiperEntry({ sun, target: invalid, bodies: [] }).ready, false);
  }
  assert.equal(resolveKuiperEntry({ sun, target, bodies: [body('invalid', v(NaN), 1)] }).ready, false);
  assert.equal(isKuiperEntrySafe({ position, bodies: [body('obstacle', position, .1)] }), false);
  const moving = body('moving', position.clone().add(v(.15)), .1);
  assert.equal(isKuiperEntrySafe({ position, bodies: [moving] }), true);
  moving.velocity.x = -3;
  assert.equal(isKuiperEntrySafe({ position, bodies: [moving] }), false);
  const ring = { ...body('ring', position.clone().add(v(0, 0, .36)), .2), ringNormal: v(.25, 1, 0) };
  assert.equal(isKuiperEntrySafe({ position, bodies: [ring] }), false);
  ring.center.addScaledVector(ring.ringNormal.clone().normalize(), .2);
  assert.equal(isKuiperEntrySafe({ position, bodies: [ring] }), true);
});

test('KW11: entry membership uses positional hysteresis and rejects the opposite point', () => {
  const entry = baseline().position;
  close(ENTRY_ENTER_U, .02808989);
  close(ENTRY_EXIT_U, .05617978);
  assert.equal(isAtKuiperEntry(entry.clone().negate(), entry, true), false);
  assert.equal(isAtKuiperEntry(entry, entry), true);
  const middle = entry.clone().add(v((ENTRY_ENTER_U + ENTRY_EXIT_U) / 2));
  assert.equal(isAtKuiperEntry(middle, entry), false);
  assert.equal(isAtKuiperEntry(middle, entry, true), true);
  assert.equal(isAtKuiperEntry(entry.clone().add(v(ENTRY_EXIT_U + .001)), entry, true), false);
});
