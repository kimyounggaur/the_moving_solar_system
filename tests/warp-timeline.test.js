import test from 'node:test';
import assert from 'node:assert/strict';
import { BODIES, K } from '../src/data.js';
import { auToU } from '../src/kuiper-data.js';
import { KUIPER_ENTRY_RADIUS, KUIPER_ENTRY_AU } from '../src/kuiper-warp-destination.js';
import { WARP_TRANSIT_MS } from '../src/kuiper-warp.js';
import { sampleWarp, warpAU, warpGates, WARP_TIMES } from '../src/warp-timeline.js';

const near = (actual, expected, limit = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= limit, `${actual} ≠ ${expected} ± ${limit}`);
const rear = { view: 2, startAU: 1, gates: warpGates(1) };
const cockpit = { ...rear, view: 1 };
const portrait = { ...rear, portrait: true };

test('the clock and the four status transitions agree with the warp controller', () => {
  assert.equal(WARP_TRANSIT_MS, 4000);
  assert.equal(WARP_TIMES.arrival, WARP_TRANSIT_MS / 1000);
  assert.deepEqual([0, 0.899, 0.9, 1.099, 1.1, 3.399, 3.4, 3.999, 4].map(t => sampleWarp(t, rear).label),
    ['방향 정렬', '방향 정렬', '도약 준비', '도약 준비', '워프 중', '워프 중', '감속 중', '감속 중', '도착']);
});

test('a missed frame cannot move the tunnel; distance and velocity match all three legs', () => {
  const distance = t => sampleWarp(t, rear).travel;
  const end = distance(4);
  near(end - distance(3.4), 290);
  near(distance(3.4) - distance(1.5), 1805);
  near(distance(1.5) - distance(1.1), 242);
  near(end, 2355);
  for (let i = 1; i <= 240; i++) {
    const t = i / 60;
    assert.ok(distance(t) >= distance(t - 1 / 60));
    if (t > 1.5 && t <= 3.4) near((distance(t) - distance(t - 1 / 60)) * 60, 950);
  }
  near(distance(4.55), end);
});

test('tail length, opacity and bow light reach their peaks in the tunnel', () => {
  for (const [t, tail, glow] of [[1.1, 0.3, 0.1], [1.5, 48, 0.6], [3.4, 48, 0.42], [4, 0.9, 0]]) {
    near(sampleWarp(t, rear).tail, tail);
    near(sampleWarp(t, rear).glow, glow);
  }
  for (let i = 0; i <= 300; i++) {
    const s = sampleWarp(i / 60, rear);
    assert.ok(s.streaks >= 0 && s.streaks <= 1 && s.glow >= 0 && s.glow <= 0.62);
  }
});

test('the FOV curve respects existing zoom, upper bound and exact restoration', () => {
  for (const [t, fov] of [[0, 50], [1.1, 45], [1.2, 67], [1.5, 86], [3.4, 76], [4, 46], [5.6, 50]]) {
    near(sampleWarp(t, rear).fov, fov);
  }
  for (const baseFov of [22, 50, 58, 86, 100]) {
    const options = { ...cockpit, baseFov };
    near(sampleWarp(1.5, options).fov, Math.min(1.72 * baseFov, Math.max(baseFov, 86)));
    for (let i = 0; i <= 340; i++) {
      const fov = sampleWarp(i / 60, options).fov;
      assert.ok(fov <= Math.max(baseFov, 86) && fov >= 0.9 * baseFov);
    }
    assert.equal(sampleWarp(7.4, options).fov, baseFov);
  }
  assert.equal(sampleWarp(3.4, { view: 3 }).fov, 86);
});

test('the veil is opaque before the world is skipped and until the arrival cut', () => {
  for (const t of [0, 1.1, 4.45, 7.4]) assert.equal(sampleWarp(t, rear).veil, 0);
  for (const t of [1.38, 1.5, 2, 3.85, 4]) assert.equal(sampleWarp(t, rear).veil, 1);
  for (const t of [1.24, 4.225]) near(sampleWarp(t, rear).veil, 0.5);
});

test('each ring appears once and the cockpit has no arrival ripple', () => {
  for (const [name, start, end, peak] of [['launchRing', 1.12, 1.62, 0.6], ['ripple', 3.85, 4.55, 0.55]]) {
    near(sampleWarp(start, rear)[name], peak);
    for (let i = 0; i <= 800; i++) {
      const t = i / 100;
      const v = sampleWarp(t, rear)[name];
      assert.equal(v > 0, t >= start && t < end);
      assert.ok(v <= peak);
      assert.equal(sampleWarp(t, cockpit).ripple, 0);
    }
  }
});

test('hull alignment, surge and thrusters are display-only pulses with neutral endpoints', () => {
  assert.equal(sampleWarp(0.05, rear).alignment, 0);
  assert.equal(sampleWarp(0.9, rear).alignment, 1);
  near(sampleWarp(1.4, rear).jump, 5);
  near(sampleWarp(1.3, rear).stretch, 1.9);
  near(sampleWarp(3.75, rear).reverse, 1);
  for (const [t, force] of [[0, 0], [1, 0.8], [1.5, 1.25], [3.4, 1.25], [4, 0.25], [4.5, 0]]) {
    near(sampleWarp(t, rear).main, force);
  }
  for (const t of [0, 4.55, 7.4, 100]) {
    const s = sampleWarp(t, rear);
    assert.deepEqual([s.jump, s.stretch, s.main, s.reverse, s.shake], [0, 1, 0, 0, 0]);
  }
});

test('both rear cameras reach the design keys and do not overshoot between them', () => {
  const keys = [[0, 0, 1, 1], [1.1, -24, 0.67, 0.76], [1.5, -19, 0.72, 0.88], [3.4, 28, 1.28, 0.6],
    [4, 110, 0.47, 1.18], [4.5, 152, 0.47, 1.18], [6, 146, 0.47, 1.18], [7.4, 0, 1, 1]];
  for (const view of [2, 3]) {
    const options = { ...rear, view };
    for (let i = 1; i < keys.length; i++) {
      const [a, ...from] = keys[i - 1], [b, ...to] = keys[i];
      const { angle, height, distance } = sampleWarp(b, options);
      assert.deepEqual([angle, height, distance], to);
      for (let t = a; t < b; t += 1 / 120) {
        const s = sampleWarp(t, options);
        [s.angle, s.height, s.distance].forEach((v, j) => {
          assert.ok(v >= Math.min(from[j], to[j]) && v <= Math.max(from[j], to[j]));
        });
      }
    }
  }
});

test('portrait orbit stays one-way, and rear camera speeds stay under 200 degrees/second', () => {
  for (const [t, angle] of [[1.1, 7], [3.4, -10], [4, -95], [4.6, -174], [6.6, -222], [8, -360]]) {
    assert.equal(sampleWarp(t, portrait).angle, angle);
  }
  for (const options of [rear, portrait, { ...rear, simple: true }, { ...portrait, simple: true }]) {
    let last = sampleWarp(0, options);
    for (let i = 1; i <= 960; i++) {
      const s = sampleWarp(i / 120, options);
      const speed = (s.angle - last.angle) * 120;
      assert.ok(Math.abs(speed) < 200);
      if (options.portrait && i > 132) assert.ok(speed <= 0);
      last = s;
    }
    near(Math.sin(last.angle * Math.PI / 180), 0);
    near(last.height, 1);
    near(last.distance, 1);
  }
});

test('the cockpit turns under cover and returns over 2.4 seconds', () => {
  for (let i = 0; i <= 240; i++) {
    const s = sampleWarp(i / 60, cockpit);
    if (s.yaw) assert.deepEqual([s.veil, s.streaks, s.glow], [1, 0, 0]);
  }
  for (const [t, angle] of [[4, 180], [5, 180], [5.6, 152], [6.2, 90], [6.8, 28], [7.4, 0]]) {
    near(sampleWarp(t, cockpit).yaw, angle, 0.15);
  }
  near(sampleWarp(5.6, { ...cockpit, portrait: true }).yaw, 148);
});

test('the AU scale matches each game orbit and the outer-system calibration', () => {
  for (const name of ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']) {
    const body = BODIES.find(b => b.id === name);
    near(warpAU(body.orbitD * K), parseFloat(body.au));
  }
  near(warpAU(6), 1.26);
  near(warpAU(KUIPER_ENTRY_RADIUS), KUIPER_ENTRY_AU);
  for (const au of [30.1, 39, 44.6, 51]) near(warpAU(auToU(au)), au);
});

test('the gate cutoff and interval depend on actual departure radius', () => {
  for (const [start, times] of [[1, [1.8, 2.16, 2.52, 2.88, 3.24]], [1.52, [1.845, 2.295, 2.745, 3.195]],
    [5.2, [1.92, 2.52, 3.12]], [9.58, [2.07, 2.97]], [19.2, [2.52]], [30.1, []], [44.6, []]]) {
    assert.deepEqual(warpGates(start).map(g => g.time), times);
  }
  assert.equal(warpGates(1.52 / 1.15)[0].name, '화성');
  assert.equal(warpGates(1.52 / 1.15 + 0.001)[0].name, '목성');
});

test('the readout touches the gate value at passage and always finishes at 35 AU', () => {
  for (const startAU of [0.39, 1.52, 5.2, 30.1, 44.6]) {
    const gates = warpGates(startAU), options = { startAU, gates };
    assert.equal(sampleWarp(1.1, options).au, startAU);
    for (const gate of gates) {
      const s = sampleWarp(gate.time, options);
      assert.equal(s.au, gate.au);
      assert.equal(s.gate, gate);
      assert.equal(sampleWarp(gate.time - 0.04, options).gate, gate);
    }
    let last = startAU;
    for (let i = 66; i <= 225; i++) {
      const s = sampleWarp(i / 60, options);
      assert.ok(startAU > 35 ? s.au <= last : s.au >= last);
      last = s.au;
    }
    assert.equal(last, 35);
    assert.equal(sampleWarp(4, options).gate, null);
  }
});

test('shorter routes keep the high notes of the ascending gate sequence', () => {
  assert.deepEqual(warpGates(0.39).map(g => g.hz), [392, 440, 493.9, 587.3, 659.3]);
  assert.deepEqual(warpGates(5.2).map(g => g.hz), [493.9, 587.3, 659.3]);
});

test('simple quality removes shake and rear tunnel orbit and shortens the hold', () => {
  for (const [base, end] of [[rear, 6.2], [portrait, 6.6], [cockpit, 7], [{ ...cockpit, portrait: true }, 7.4]]) {
    for (const t of [1.25, 2.12, 3.4]) {
      const s = sampleWarp(t, { ...base, simple: true });
      assert.deepEqual([s.angle, s.shake, s.end], [0, 0, end]);
      assert.ok(s.streaks > 0);
    }
  }
});

test('free observation sends only a single trail, arrives at 1.5 seconds, then clears', () => {
  const at = t => sampleWarp(t, { ...rear, view: 4, baseFov: 42 });
  assert.equal(at(0.59).label, '방향 정렬');
  assert.equal(at(0.6).label, '워프 중');
  assert.equal(at(0.95).jump, 420);
  assert.equal(at(0.95).trail, 1);
  assert.equal(at(1.35).hideShip, true);
  assert.equal(at(1.5).label, '도착');
  assert.equal(at(1.5).hideShip, false);
  assert.equal(at(1.5).veil, 1);
  assert.equal(at(1.5).jump, 0);
  assert.ok(at(1.6).ripple > 0);
  assert.equal(at(2.1).ripple, 0);
  for (const t of [0.5, 1, 1.6, 2.1]) {
    const s = at(t);
    assert.deepEqual([s.end, s.fov, s.au, s.gate, s.streaks, s.angle, s.yaw], [2.1, 42, null, null, 0, 0, 0]);
  }
});

test('lookback replay starts and ends in the ordinary view with no flight effects', () => {
  for (const options of [rear, portrait, cockpit]) {
    const at = t => sampleWarp(t, { ...options, replay: true });
    const end = at(0).end;
    for (const t of [0, end]) assert.deepEqual([at(t).angle, at(t).yaw, at(t).distance], [0, 0, 1]);
    assert.ok(Math.abs(at(1.2).angle || at(1.2).yaw) > 140);
    for (const t of [0, 1.2, 2.5, 4, end]) {
      const s = at(t);
      assert.deepEqual([s.fov, s.jump, s.main, s.streaks, s.launchRing, s.ripple, s.veil, s.gate], [50, 0, 0, 0, 0, 0, 0, null]);
    }
  }
});
