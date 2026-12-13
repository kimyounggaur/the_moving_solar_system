import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODIES, K, MOONS_MINOR } from '../src/data.js';
import { auToFlightU } from '../src/asteroid-belt.js';
import { auToU, uToAU } from '../src/kuiper-data.js';
import {
  HZ_ANCHORS, HZ_BOUNDS, HZ_RADII, HZ_FUZZ_RADII,
  auToHabitableU, habitableUToAU, sunlightAt, gaugePosition, zoneStatus,
  boundaryCrossings, planetVicinityRadii, HZ_VICINITY_BLEND, sampleHabitableZone,
  GAUGE_PLANETS, PLANET_MARKERS, RULER_FACTS,
} from '../src/habitable-zone.js';

const close = (actual, expected, eps = 1e-10) =>
  assert.ok(Math.abs(actual - expected) <= eps, `${actual} != ${expected} within ${eps}`);
const point = (x, y = 0, z = 0) => ({ x, y, z });
const planet = (x, y = 0, z = 0) => ({ center: point(x, y, z) });
const nativeBodies = new Map(BODIES.map(b => [b.id, b]));

// Q02: coordinate conversion, drawing boundaries and contact with other
// flight systems all share the same monotone, reversible distance function.
test('HZ distance conversion preserves flight anchors and prescribed band widths', () => {
  for (const [au, u] of HZ_ANCHORS) {
    close(auToHabitableU(au), u);
    close(habitableUToAU(u), au);
  }
  const expected = [4.188, 4.819, 6.872, 6.954];
  Object.values(HZ_RADII).forEach((u, i) => close(u, expected[i], .005));
  for (let i = 0; i <= 368; i++) {
    const au = 1.52 + i / 100;
    close(auToHabitableU(au), auToFlightU(au));
  }
  for (let i = 0; i <= 900; i++) {
    const au = i * .1;
    close(habitableUToAU(auToHabitableU(au)), au);
    assert.ok(auToHabitableU(au + .0001) > auToHabitableU(au));
    if (au >= 30.1) {
      close(auToHabitableU(au), auToU(au));
      close(habitableUToAU(auToU(au)), uToAU(auToU(au)));
    }
  }
  close(HZ_FUZZ_RADII.inner[0], 4.756, .005);
  close(HZ_FUZZ_RADII.inner[1], 5.077, .005);
  close(HZ_FUZZ_RADII.outer[0], 6.823, .005);
  close(HZ_FUZZ_RADII.outer[1], 6.897, .005);
});

// Q03: bound the whole moon disc for every phase and tilt, not just the
// moon's center, by comparing the entire reachable heliocentric envelope.
test('the lunar disc stays inside the dark band and Venus outside the light band', () => {
  const earth = nativeBodies.get('earth');
  const moon = nativeBodies.get('moon');
  const venus = nativeBodies.get('venus');
  const minMoon = (earth.orbitD - moon.orbitD - moon.R) * K;
  const maxMoon = (earth.orbitD + moon.orbitD + moon.R) * K;
  assert.ok(minMoon - HZ_RADII.conservativeInner >= .09);
  assert.ok(maxMoon < HZ_RADII.conservativeOuter);
  const maxVenus = (venus.orbitD + venus.R) * K;
  assert.ok(HZ_RADII.optimisticInner - maxVenus >= .06);
});

test('sunlight and logarithmic gauge match the stated values', () => {
  close(sunlightAt(1), 1);
  close(sunlightAt(2), .25);
  close(gaugePosition(Math.sqrt(1 / 12)), 0);
  close(gaugePosition(10), 1);
  close(gaugePosition(.95), .34, .007);
  close(gaugePosition(1.67), .50, .007);
  close(gaugePosition(.75), .27, .007);
  const expected = [.08, .26, .35, .47, .82, .99];
  GAUGE_PLANETS.forEach((p, i) => close(gaugePosition(p.au), expected[i], .008));
});

test('status follows exact boundaries for both two layers and conservative-only', () => {
  const cases = [
    [.7499, 'hot', 'hot'], [.75, 'marginal', 'hot'],
    [.9499, 'marginal', 'hot'], [.95, 'suitable', 'suitable'],
    [1.67, 'suitable', 'suitable'], [1.67001, 'marginal', 'cold'],
    [1.77, 'marginal', 'cold'], [1.77001, 'cold', 'cold'],
  ];
  for (const [au, two, one] of cases) {
    assert.equal(zoneStatus(au).id, two);
    assert.equal(zoneStatus(au, false).id, one);
  }
});

// Q04: use the real scene's configured moon orbits and radii, but rotate the
// hosts and satellite offsets in three dimensions to exercise live positions.
test('each satellite disc in the four inflated planetary systems reads its host distance', () => {
  const moonConfigs = [...BODIES, ...MOONS_MINOR].filter(b => b.of in planetVicinityRadii);
  const distances = { earth: 1, mars: 1.52, jupiter: 5.2, saturn: 9.58 };
  for (const m of moonConfigs) {
    const host = nativeBodies.get(m.of);
    const maxOrbit = ((m.orbitD ?? m.D) + m.R) * K;
    assert.ok(planetVicinityRadii[m.of] >= maxOrbit * 1.1 - 1e-12);
    for (let i = 0; i < 360; i++) {
      const a = i * Math.PI / 180;
      // Non-origin Sun, moving host and a tilted moon system.
      const sun = planet(4, -2, 3);
      const c = sun.center;
      const r = host.orbitD * K;
      const center = point(c.x + r * Math.cos(a), c.y, c.z + r * Math.sin(a));
      const position = point(center.x + maxOrbit * Math.cos(a * 3) * Math.cos(.4),
        center.y + maxOrbit * Math.cos(a * 3) * Math.sin(.4), center.z + maxOrbit * Math.sin(a * 3));
      const reading = sampleHabitableZone(position, new Map([['sun', sun], [host.id, { center }]]));
      close(reading.au, distances[m.of]);
      close(reading.flux, sunlightAt(distances[m.of]));
      assert.equal(reading.near, host.id);
      if (['earth', 'mars'].includes(host.id)) assert.equal(reading.status.label, '알맞아요');
    }
  }
});

test('Mars margin blends smoothly through exterior boundaries and then uses free-flight distance', () => {
  const radius = planetVicinityRadii.mars;
  const bodies = new Map([['mars', planet(6.75)]]);
  let previous = 1.52, events = [];
  for (let i = 0; i <= 800; i++) {
    const x = 6.75 + radius + HZ_VICINITY_BLEND * i / 800;
    const reading = sampleHabitableZone(point(x), bodies);
    assert.ok(reading.au >= previous - 1e-10);
    assert.ok(reading.au - previous < .003);
    events.push(...boundaryCrossings(previous, reading.au));
    previous = reading.au;
  }
  assert.deepEqual(events.map(e => e.au), [1.67, 1.77]);
  const x = 6.75 + radius + HZ_VICINITY_BLEND + .02;
  const outside = sampleHabitableZone(point(x), bodies);
  close(outside.au, habitableUToAU(x));
  assert.equal(outside.near, null);
});

test('Jupiter/Saturn margins do not introduce discontinuous distances at conjunction', () => {
  const bodies = new Map([['jupiter', planet(9.75)], ['saturn', planet(13)]]);
  const envelopeJ = planetVicinityRadii.jupiter / 1.1;
  const envelopeS = planetVicinityRadii.saturn / 1.1;
  const start = 9.75 + envelopeJ, end = 13 - envelopeS;
  let last = sampleHabitableZone(point(start), bodies);
  close(last.au, 5.20);
  for (let i = 1; i <= 10_000; i++) {
    const current = sampleHabitableZone(point(start + (end - start) * i / 10_000), bodies);
    assert.ok(Math.abs(current.au - last.au) < .015, `${last.au} → ${current.au}`);
    last = current;
  }
  close(last.au, 9.58);
});

// Q05: every edge in each direction; exact-edge membership, leaps over three
// or four boundaries in one frame, initial readings, and single-layer mode.
test('crossings give all eight directional messages in travel order', () => {
  const inward = boundaryCrossings(2, .5);
  assert.deepEqual(inward.map(e => e.message), [
    '옅은 띠에 들어왔어요 · 바깥 끝 · 햇빛 0.32배',
    '진한 띠에 들어왔어요 · 바깥 끝 · 햇빛 0.36배',
    '진한 띠를 벗어났어요 · 안쪽 끝 · 햇빛 1.11배',
    '옅은 띠도 벗어났어요 · 너무 뜨거운 쪽 · 햇빛 1.78배',
  ]);
  const outward = boundaryCrossings(.5, 2);
  assert.deepEqual(outward.map(e => e.message), [
    '옅은 띠에 들어왔어요 · 안쪽 끝 · 햇빛 1.78배',
    '진한 띠에 들어왔어요 · 안쪽 끝 · 햇빛 1.11배',
    '진한 띠를 벗어났어요 · 바깥 끝 · 햇빛 0.36배',
    '옅은 띠도 벗어났어요 · 너무 추운 쪽 · 햇빛 0.32배',
  ]);
  assert.deepEqual(outward.map(e => e.entering), [true, true, false, false]);
  assert.deepEqual(inward.map(e => e.entering), [true, true, false, false]);
  for (const [name, au] of Object.entries(HZ_BOUNDS)) {
    const inner = name.endsWith('Inner');
    const a = au - .0001, b = au + .0001;
    const sequence = [...boundaryCrossings(a, au), ...boundaryCrossings(au, au), ...boundaryCrossings(au, b)];
    const reverse = [...boundaryCrossings(b, au), ...boundaryCrossings(au, au), ...boundaryCrossings(au, a)];
    assert.equal(sequence.length, 1);
    assert.equal(reverse.length, 1);
    assert.equal(sequence[0].entering, inner);
    assert.equal(reverse[0].entering, !inner);
  }
  assert.deepEqual(boundaryCrossings(undefined, 1), []);
  assert.deepEqual(boundaryCrossings(1, 1.03), []);
  assert.deepEqual(boundaryCrossings(.5, 2, false).map(e => e.message), [
    '띠에 들어왔어요 · 안쪽 끝 · 햇빛 1.11배',
    '띠를 벗어났어요 · 바깥 끝 · 햇빛 0.36배',
  ]);
});

// Q06: the band represents a spherical layer. Changing inclination at the
// same Sun distance must leave the reading unchanged even at high altitude.
test('free-flight heliocentric radius drives the gauge well above the orbital plane', () => {
  for (let i = 0; i < 360; i++) {
    const a = i / 180 * Math.PI;
    const radius = auToHabitableU(1.3);
    const p = point(radius * Math.cos(a), radius * Math.sin(a), 0);
    const reading = sampleHabitableZone(p, new Map());
    close(reading.au, 1.3);
    close(reading.flux, 1 / 1.3 ** 2);
  }
  const raised = sampleHabitableZone(point(5.25, 1.5), new Map());
  assert.ok(raised.au > 1);
  close(raised.au, habitableUToAU(Math.hypot(5.25, 1.5)));
});

test('marker classifications and physical ruler stay independent of inflated visual distances', () => {
  const inside = ['earth', 'moon', 'mars', 'phobos', 'deimos'];
  const outside = ['venus', 'europa', 'ganymede', 'callisto', 'enceladus', 'titan'];
  for (const [ids, expected] of [[inside, true], [outside, false]]) {
    for (const id of ids) {
      const marker = PLANET_MARKERS[id];
      assert.equal(marker.inside, expected);
      assert.equal(marker.symbol, expected ? '●' : '○');
      assert.match(marker.label, expected ? /^● 띠 안/ : /^○ 띠 밖/);
    }
  }
  close(RULER_FACTS.venusGapKm / 1e6, 3.3, .02);
  close(RULER_FACTS.earthMarginKm / 1e6, 5, .03);
  close(RULER_FACTS.conservativeWidthPercent, 2.4, .01);
  assert.equal(Math.round(RULER_FACTS.venusGapMoonDistances), 9);
  assert.equal(Math.round(RULER_FACTS.earthMarginMoonDistances), 13);
});
