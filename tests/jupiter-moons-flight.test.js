import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, Object3D, Vector3 } from 'three';
import { BODIES, K, MOONS_MINOR } from '../src/data.js';
import { minorMoonConfig, orbitAngularSpeed } from '../src/flight-bodies.js';
import { applyMinorMoonMotion } from '../src/minor-moon-motion.js';
import {
  FLIGHT_JUPITER_ORBIT_U, FLIGHT_JUPITER_RADIUS_U, FLIGHT_MOONS, FLIGHT_ORBIT_U, FLIGHT_RADIUS_U, MOON_IDS, flightPeriodSeconds, laplaceAngleDeg,
} from '../src/jupiter-moons.js';

const near = (actual, expected, tolerance, label = '') => assert.ok(Math.abs(actual - expected) <= tolerance, `${label} ${actual} ≠ ${expected} (±${tolerance})`);
const configOf = id => minorMoonConfig(MOONS_MINOR.find(moon => moon.id === id));
function fixture(id) {
  const cfg = configOf(id), parent = new Group(), host = new Group(), drv = new Group(), mo = new Object3D();
  parent.add(host); host.add(drv); drv.add(mo);
  host.position.x = BODIES.find(body => body.id === 'jupiter').orbitD * K; mo.position.x = cfg.orbitD * K;
  return { parent, host, moon: { cfg, drv, mo, initialPhase: cfg.orbitPhase } };
}

test('장면의 네 위성이 공통 모형의 값과 같다', () => {
  const jupiter = BODIES.find(body => body.id === 'jupiter');
  near(jupiter.R * K, FLIGHT_JUPITER_RADIUS_U, 1e-12); near(jupiter.orbitD * K, FLIGHT_JUPITER_ORBIT_U, 1e-12);
  for (const id of MOON_IDS) {
    const cfg = configOf(id);
    assert.equal(cfg.T, FLIGHT_MOONS[id].T, id); assert.equal(cfg.tidallyLocked, true, id);
    assert.equal(cfg.orbitPhase, FLIGHT_MOONS[id].phaseRad, id); assert.equal(cfg.mapYaw, FLIGHT_MOONS[id].mapYaw, id);
    near(2 * Math.PI / orbitAngularSpeed(cfg), flightPeriodSeconds(id), 1e-9, id);
    near(cfg.orbitD * K, FLIGHT_ORBIT_U[id], 1e-12, id); near(cfg.R * K, FLIGHT_RADIUS_U[id], 1e-12, id);
  }
  assert.deepEqual(MOON_IDS.map(id => Number(flightPeriodSeconds(id).toFixed(2))), [6, 12, 24, 56.61]);
});

test('네 위성 모두 어느 때에도 같은 면을 목성으로 향한다', () => {
  for (const id of MOON_IDS) {
    const { parent, host, moon } = fixture(id);
    for (let i = 0; i <= 16; i++) {
      const t = i * flightPeriodSeconds(id) / 8;
      parent.rotation.y = t * 0.04; applyMinorMoonMotion(moon, t); parent.updateMatrixWorld(true);
      const center = moon.mo.getWorldPosition(new Vector3()), jupiter = host.getWorldPosition(new Vector3());
      near(center.distanceTo(jupiter), FLIGHT_ORBIT_U[id], 1e-9, id);
      assert.ok(moon.mo.worldToLocal(jupiter.clone()).normalize().dot(new Vector3(-1, 0, 0)) > 0.999999, `${id} ${t}초`);
    }
  }
});

test('세 위성의 각이 어느 때에도 180°를 지키고, 한 줄로 출발하지 않는다', () => {
  const moons = Object.fromEntries(MOON_IDS.map(id => [id, fixture(id).moon]));
  const deg = id => moons[id].drv.rotation.y * 180 / Math.PI;
  for (const t of [0, 0.5, 3, 6, 7.25, 12, 24, 1000.125]) {
    for (const id of MOON_IDS) applyMinorMoonMotion(moons[id], t);
    near(laplaceAngleDeg(deg('io'), deg('europa'), deg('ganymede')), 180, 1e-6, `${t}초`);
  }
  for (const id of MOON_IDS) applyMinorMoonMotion(moons[id], 0);
  assert.deepEqual(MOON_IDS.map(id => Math.round(deg(id))), [180, 0, 0, 90]);
});
