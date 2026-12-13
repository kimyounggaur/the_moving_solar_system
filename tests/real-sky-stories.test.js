import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { stories } from '../src/real-sky-stories.js';
import { dateJD, MIN_JD, MAX_JD } from '../src/real-orbits/calendar.js';
import { stateAt, nearestSet } from '../src/real-orbits/ephemeris.js';
import { ionEnd, dustTail, activity } from '../src/real-orbits/comet-look.js';

const { featured } = JSON.parse(readFileSync(new URL('../public/real-orbits/sky.json', import.meta.url)));
const byId = id => featured.find(body => body.id === id);

test('the five lesson scenes have playable dates and reproduce the Halley return', () => {
  assert.deepEqual(stories.map(s => s.id), ['today', 'halley', 'encke', 'atlas', 'bopp']);
  const [,halley,encke,atlas,bopp] = stories;
  for (const story of [halley,encke,atlas,bopp]) {
    const body = byId(story.comet);
    const start = dateJD(story.start), end = dateJD(story.end);
    assert.ok(start >= MIN_JD && end <= MAX_JD);
    const seconds = (end - start) / story.speed;
    assert.ok(seconds > 10 && seconds < 26);
    if (story.id === 'halley') {
      assert.ok(Math.abs(seconds - 25) < 1);
      assert.ok(stateAt(body, start).r < .6 && stateAt(body, end).r < .6);
      assert.ok(stateAt(body, (start + end) / 2).r > 34);
    } else {
      assert.ok(stateAt(body, start).inbound);
      assert.equal(stateAt(body, end).inbound, false);
      assert.equal(nearestSet(body, start)[2] > 1, story.id === 'atlas');
    }
  }
});

test('ion tails stay radial through perihelion, with three distinct dust tracks', () => {
  const encke = byId('2P');
  for (const day of ['2026-12-01', '2027-02-15', '2027-04-01']) {
    const jd = dateJD(day), head = stateAt(encke, jd), end = ionEnd(head);
    const { x, y, z } = head;
    assert.ok(activity(head.r) > 0);
    assert.ok((end.x - x) * x + (end.y - y) * y + (end.z - z) * z > 0);
    assert.ok(Math.hypot(end.x*y-end.y*x, end.y*z-end.z*y, end.z*x-end.x*z) < 1e-12);
    const fan = dustTail(encke, jd);
    assert.equal(fan.length, 3);
    assert.equal(new Set(fan.map(row => row[5].x)).size, 3);
    for (const row of fan) {
      assert.equal(row.length, 8);
      assert.equal(row[0].age, 0);
      assert.equal(row.at(-1).alpha, 0);
      assert.ok(row.every(p => Number.isFinite(p.x + p.y + p.z)));
    }
  }
});
