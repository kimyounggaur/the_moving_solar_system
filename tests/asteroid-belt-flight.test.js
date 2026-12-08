import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createAsteroidBeltFlight, WORLD_MARK_START_DEG } from '../src/asteroid-belt-flight.js';
import { auToFlightU, flightPeriodSeconds, FLIGHT_ANCHORS } from '../src/asteroid-belt.js';
import { BODIES, K, ORBIT_T } from '../src/data.js';

const near = (actual, expected, tolerance, label = '') =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label} ${actual} ≠ ${expected} (±${tolerance})`);
const radii = mesh => {
  const p = mesh.geometry.attributes.position;
  return Array.from({ length: p.count }, (_, i) => Math.hypot(p.getX(i), p.getZ(i)));
};

test('1. 띠 1,200점, 트로이 160점, 표식 둘을 장면에 붙인다', () => {
  const parent = new THREE.Group();
  const flight = createAsteroidBeltFlight({ parent });
  assert.equal(flight.group.parent, parent);
  assert.deepEqual(flight.debug(), { beltPoints: 1200, trojanPoints: 160, marks: 2, visible: true, simSeconds: 0 });
  assert.equal(flight.belt.geometry.attributes.position.count, 1200);
  assert.equal(flight.trojans.geometry.attributes.position.count, 160);
  assert.ok(flight.belt.material.isPointsMaterial && flight.belt.material.sizeAttenuation === false);
  assert.equal(flight.belt.material.depthWrite, false);
  assert.deepEqual([flight.group.name, flight.belt.name, flight.trojans.name, flight.marks.name], ['asteroid-belt', 'asteroid-belt-points', 'jupiter-trojans', 'ceres-vesta-marks']);
  assert.equal(flight.marks.material.size, 4);
});

test('2. 띠는 화성과 목성 궤도 사이에 있고 틈 세 곳이 비어 있다', () => {
  const flight = createAsteroidBeltFlight({ parent: new THREE.Group() });
  const r = radii(flight.belt);
  assert.ok(Math.min(...r) >= auToFlightU(2.1) - 1e-6 && Math.max(...r) <= auToFlightU(3.2) + 1e-6);
  assert.ok(Math.min(...r) > FLIGHT_ANCHORS.mars.u && Math.max(...r) < FLIGHT_ANCHORS.jupiter.u);
  for (const [from, to] of [[2.47, 2.53], [2.80, 2.85], [2.94, 2.975]]) {
    assert.equal(r.filter(x => x > auToFlightU(from) && x < auToFlightU(to)).length, 0, `${from}~${to} AU`);
  }
  const p = flight.belt.geometry.attributes.position;
  let highest = 0;
  for (let i = 0; i < p.count; i++) highest = Math.max(highest, Math.abs(p.getY(i)));
  assert.ok(highest > 0.3 && highest < 0.9, '두께가 있다');
});

test('3. 시계를 돌리면 안쪽이 더 빨리 돌고, 한 바퀴 뒤 제자리로 온다', () => {
  const flight = createAsteroidBeltFlight({ parent: new THREE.Group() });
  const p = flight.marks.geometry.attributes.position;
  const angle = i => Math.atan2(-p.getZ(i), p.getX(i)) * 180 / Math.PI;
  near((angle(0) + 360) % 360, WORLD_MARK_START_DEG.ceres, 1e-4, '세레스 처음');
  near((angle(1) + 360) % 360, WORLD_MARK_START_DEG.vesta, 1e-4, '베스타 처음');
  near(Math.hypot(p.getX(0), p.getZ(0)), 7.7674, 1e-4); near(Math.hypot(p.getX(1), p.getZ(1)), 7.4364, 1e-4);
  flight.update(10);
  const ceresTurn = ((angle(0) - WORLD_MARK_START_DEG.ceres) % 360 + 360) % 360;
  const vestaTurn = ((angle(1) - WORLD_MARK_START_DEG.vesta) % 360 + 360) % 360;
  near(ceresTurn, 3600 / flightPeriodSeconds(2.768), 1e-3); near(vestaTurn, 3600 / flightPeriodSeconds(2.362), 1e-3);
  assert.ok(vestaTurn > ceresTurn, '안쪽의 베스타가 더 많이 돈다');
  const version = flight.belt.geometry.attributes.position.version;
  flight.update(10);
  assert.equal(flight.belt.geometry.attributes.position.version, version, '같은 시각이면 다시 올리지 않는다');
  flight.update(flightPeriodSeconds(2.768));
  near((angle(0) + 360) % 360, WORLD_MARK_START_DEG.ceres, 1e-3, '세레스 한 바퀴');
});

test('4. 트로이 무리는 목성 앞뒤 60° 둘레에 있고 목성과 함께 돈다', () => {
  const flight = createAsteroidBeltFlight({ parent: new THREE.Group() });
  const p = flight.trojans.geometry.attributes.position;
  const lead = (i, jupiterDeg) => (((Math.atan2(-p.getZ(i), p.getX(i)) * 180 / Math.PI - jupiterDeg) % 360) + 540) % 360 - 180;
  for (const [seconds, jupiterDeg] of [[0, 0], [37.5, 90], [75, 180]]) {
    flight.update(seconds);
    for (let i = 0; i < p.count; i++) {
      assert.ok(Math.abs(lead(i, jupiterDeg) - (i % 2 === 0 ? 60 : -60)) <= 22 + 1e-3, `점 ${i}, ${seconds}초`);
      near(Math.hypot(p.getX(i), p.getZ(i)), 9.75, 0.13);
    }
  }
});

test('5. 보이기와 치우기', () => {
  const parent = new THREE.Group();
  let invalidated = 0;
  const flight = createAsteroidBeltFlight({ parent, invalidate: () => invalidated++ });
  flight.setVisible(false); flight.setVisible(false);
  assert.equal(flight.group.visible, false);
  assert.equal(invalidated, 1);
  flight.setVisible(true);
  assert.equal(invalidated, 2);
  flight.dispose();
  assert.equal(parent.children.length, 0);
});

test('6. 기준점이 비행 장면의 화성·목성 값과 같다', () => {
  for (const id of ['mars', 'jupiter']) {
    const cfg = BODIES.find(body => body.id === id);
    assert.equal(FLIGHT_ANCHORS[id].u, cfg.orbitD * K);
    assert.equal(FLIGHT_ANCHORS[id].periodSeconds, 2.5 * ORBIT_T[id]);
    assert.equal(FLIGHT_ANCHORS[id].au, parseFloat(cfg.au));
  }
});
