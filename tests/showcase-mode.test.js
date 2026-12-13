import test from 'node:test';
import assert from 'node:assert/strict';
import { showcaseOffset, isShowcaseActive } from '../src/showcase-mode.js';

test('showcase completes an orbit in three minutes without changing height or radius', () => {
  assert.equal(isShowcaseActive(), false);
  const offset = { x: 3, y: 2, z: 4 };
  for (const time of [0, 3000, 45_000, 180_000, 600_000]) {
    const out = showcaseOffset({}, offset, time);
    assert.ok(Math.abs(Math.hypot(out.x, out.z) - 5) < 1e-8);
    assert.equal(out.y, 2);
    if (time === 45_000) assert.ok(Math.abs(out.x - 4) < 1e-8);
    if (time === 180_000) assert.deepEqual(out, offset);
  }
});
