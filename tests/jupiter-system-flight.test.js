import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { FLIGHT_POLAR_SCALE, flightBandLeadTurns } from '../src/jupiter.js';
import { FLIGHT_MOONS, FLIGHT_ORBIT_U, FLIGHT_RADIUS_U, MOON_IDS, flightAngleRad } from '../src/jupiter-moons.js';
import { FLIGHT_RING } from '../src/jupiter-rings.js';
import { createJupiterSystemFlight } from '../src/jupiter-system-flight.js';

const near = (actual, expected, tolerance, label = '') => assert.ok(Math.abs(actual - expected) <= tolerance, `${label} ${actual} ≠ ${expected} (±${tolerance})`);
const R = 0.75, D = 9.75;

function world(features, seconds = 0) {
  const orbit = new THREE.Group(), holder = new THREE.Group();
  holder.position.x = D; orbit.add(holder);
  const body = new THREE.Mesh(new THREE.SphereGeometry(R, 16, 12), new THREE.MeshStandardMaterial());
  body.rotation.z = THREE.MathUtils.degToRad(3); holder.add(body);
  const moons = MOON_IDS.map(id => {
    const drv = new THREE.Group(); holder.add(drv);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(FLIGHT_RADIUS_U[id], 8, 6), new THREE.MeshStandardMaterial());
    mesh.position.x = FLIGHT_ORBIT_U[id]; mesh.rotation.y = FLIGHT_MOONS[id].mapYaw; drv.add(mesh);
    return { id, mesh, drv, radius: FLIGHT_RADIUS_U[id], mapYaw: FLIGHT_MOONS[id].mapYaw };
  });
  const place = t => { for (const moon of moons) moon.drv.rotation.y = flightAngleRad(moon.id, t); orbit.updateMatrixWorld(true); };
  place(seconds);
  let invalidated = 0;
  const flight = createJupiterSystemFlight({ jupiter: { holder, body }, moons, radius: R, features, invalidate: () => invalidated++ });
  return { orbit, holder, body, moons, flight, place, invalidated: () => invalidated };
}

test('1차: 납작한 모양, 원과 견주기, 목성 쪽 표시', () => {
  const w = world({});
  assert.equal(w.body.scale.y, FLIGHT_POLAR_SCALE); assert.equal(w.body.scale.x, 1);
  assert.deepEqual(w.flight.marks.map(mark => mark.visible), [false, false, false, false]);
  assert.equal(w.flight.ring, null); assert.equal(w.body.material.userData.occluderShadows, undefined);
  w.flight.setFacingMarks(true); w.flight.setCompareCircle(true);
  for (const seconds of [0, 1.7, 9, 40]) {
    w.place(seconds);
    const center = w.holder.getWorldPosition(new THREE.Vector3());
    for (const moon of w.moons) {
      const mark = moon.mesh.children[0].getWorldPosition(new THREE.Vector3()), at = moon.mesh.getWorldPosition(new THREE.Vector3());
      near(mark.clone().sub(at).normalize().dot(center.clone().sub(at).normalize()), 1, 1e-9, `${moon.id} ${seconds}초`);
      near(mark.distanceTo(at), moon.radius, 1e-9);
    }
  }
  const camera = new THREE.PerspectiveCamera(); camera.position.set(3, 4, 5); camera.lookAt(D, 0, 0); camera.updateMatrixWorld(true);
  w.orbit.rotation.y = 0.7; w.orbit.updateMatrixWorld(true);
  w.flight.update({ camera });
  w.orbit.updateMatrixWorld(true);
  const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(w.flight.circle.getWorldQuaternion(new THREE.Quaternion()));
  near(normal.dot(new THREE.Vector3(0, 0, 1).applyQuaternion(camera.quaternion)), 1, 1e-9);
  assert.equal(w.flight.debug().polarScale, FLIGHT_POLAR_SCALE); assert.ok(w.invalidated() >= 2);
  // 유로파 관측 모드(quiet)에서는 원과 점을 감추고, 나오면 켜 둔 대로 돌아온다.
  w.flight.update({ camera, quiet: true });
  assert.deepEqual([w.flight.debug().compareCircle, w.flight.debug().facingMarks], [false, false]);
  w.flight.update({ camera });
  assert.deepEqual([w.flight.debug().compareCircle, w.flight.debug().facingMarks], [true, true]);
  w.flight.setFacingMarks(false); assert.equal(w.flight.debug().facingMarks, false);
  w.flight.dispose(); assert.equal(w.body.scale.y, 1); assert.equal(w.moons[0].mesh.children.length, 0);
});

test('2차: 처음 자리에서 이오는 그림자를 드리우고 유로파와 가니메데는 식에 든다', () => {
  const w = world({ shadows: true, bandFlow: true, ring: true });
  w.flight.update({ spinSeconds: 0 });
  const debug = w.flight.debug();
  assert.deepEqual(debug.casting, ['io']); assert.deepEqual(debug.eclipsed, ['europa', 'ganymede']);
  assert.equal(debug.shadowCount, 4); assert.equal(debug.bandLead, 0); assert.equal(debug.ring, true);
  const shadow = w.body.material.userData.occluderShadows.uniforms;
  near(shadow.jovOccluders.value[0], D - FLIGHT_ORBIT_U.io, 1e-6); near(shadow.jovOccluders.value[3], FLIGHT_RADIUS_U.io, 1e-7);
  near(shadow.jovSoft.value[0], 0.172, 0.001); near(shadow.jovSoft.value[3], 0.672, 0.001);
  for (const moon of w.moons) {
    const own = moon.mesh.material.userData.occluderShadows.uniforms;
    assert.equal(own.jovCount.value, 1); near(own.jovOccluders.value[0], D, 1e-6); near(own.jovOccluders.value[3], R, 1e-7);
  }
  assert.equal(w.body.material.customProgramCacheKey().endsWith('|occluder-shadows-v1:4|jupiter-band-flow-v1'), true);
  near(w.flight.ring.geometry.boundingSphere?.radius ?? (w.flight.ring.geometry.computeBoundingSphere(), w.flight.ring.geometry.boundingSphere.radius), R * FLIGHT_RING.outerR, 1e-6);
});

test('2차: 시간이 가면 식과 그림자가 바뀌고, 적도 띠는 한 바퀴에 31.6°씩 앞선다', () => {
  const w = world({ shadows: true, bandFlow: true, ring: true });
  const at = seconds => { w.place(seconds); w.flight.update({ spinSeconds: seconds }); return w.flight.debug(); };
  assert.deepEqual(at(3).eclipsed, ['io']); assert.deepEqual(at(3).casting, []);
  assert.deepEqual(at(6).casting, ['io', 'europa']); assert.deepEqual(at(6).eclipsed, []);     // 두 그림자가 함께 지나간다
  assert.deepEqual(at(12).casting, ['io', 'ganymede', 'callisto']); assert.deepEqual(at(12).eclipsed, ['europa']);
  assert.deepEqual(w.flight.status(), { active: true, casting: ['io', 'ganymede', 'callisto'], eclipsed: ['europa'] });
  assert.equal(w.flight.status(), w.flight.status());
  near(360 * at(12).bandLead, 31.56, 0.005);
  near(at(12 * 200).bandLead, flightBandLeadTurns(2400) % 1, 1e-9); assert.ok(at(1e6).bandLead >= 0 && at(1e6).bandLead < 1);
  // 숨긴 위성은 그림자를 드리우지 않는다. 유로파 관측 모드(quiet)에서는 모두 쉰다.
  w.place(6); w.moons[0].mesh.visible = false; w.flight.update({ spinSeconds: 6 });
  assert.equal(w.flight.debug().shadowCount, 3);
  assert.deepEqual(w.flight.debug().casting, ['europa']);
  w.moons[0].mesh.visible = true;
  w.moons[1].drv.visible = false;
  w.flight.setShadowGuides(true);
  w.flight.update({ spinSeconds: 6 });
  assert.deepEqual(w.flight.debug().casting, ['io']);
  assert.equal(w.flight.guides.geometry.drawRange.count, 2);
  w.moons[1].drv.visible = true;
  w.moons[0].mesh.visible = true; w.flight.update({ spinSeconds: 6, quiet: true });
  const quiet = w.flight.debug();
  assert.deepEqual([quiet.shadows, quiet.shadowCount, quiet.bandFlow, quiet.bandLead, quiet.ring], [false, 0, false, 0, false]);
  assert.equal(w.moons[1].mesh.material.userData.occluderShadows.uniforms.jovCount.value, 0);
  assert.deepEqual(quiet.casting, []);
  assert.deepEqual(quiet.eclipsed, []);
  w.flight.update({ spinSeconds: 6 }); assert.equal(w.flight.debug().ring, true);
});

test('2차: 단추와 정리', () => {
  const w = world({ shadows: true, bandFlow: true, ring: true }, 6);
  // 목성의 지도 텍스처는 인트로가 함께 쓴다. 층은 텍스처의 설정을 바꾸지도, 치우지도 않는다.
  const map = new THREE.Texture(); let mapDisposed = 0;
  map.addEventListener('dispose', () => mapDisposed++); w.body.material.map = map;
  const mapState = () => [map.wrapS, map.wrapT, map.minFilter, map.magFilter, map.version];
  const mapBefore = mapState();
  w.flight.setShadowGuides(true); w.flight.update({ spinSeconds: 6 });
  assert.equal(w.flight.guides.visible, true); assert.equal(w.flight.guides.geometry.drawRange.count, 4);
  const p = w.flight.guides.geometry.attributes.position.array;
  near(p[0], -FLIGHT_ORBIT_U.io, 1e-6); near(p[3], -R, 1e-6);          // 이오에서 태양 바로 아래 점까지(holder 좌표)
  w.flight.setRingEmphasis(true);
  assert.equal(w.flight.ring.material.uniforms.ringFloor.value, 0.16); assert.equal(w.flight.debug().ringEmphasis, true);
  w.flight.setShadows(false); w.flight.setBandFlow(false); w.flight.setRing(false); w.flight.update({ spinSeconds: 6 });
  const off = w.flight.debug();
  assert.deepEqual([off.shadows, off.shadowCount, off.bandFlow, off.bandLead, off.ring, off.guides], [false, 0, false, 0, false, false]);
  w.flight.dispose();
  assert.equal(w.body.material.userData.occluderShadows, undefined); assert.equal(w.body.material.userData.bandFlow, undefined);
  assert.equal(w.holder.getObjectByName('jupiter-ring'), undefined); assert.equal(w.body.scale.y, 1);
  assert.equal(w.body.material.map, map); assert.deepEqual(mapState(), mapBefore); assert.equal(mapDisposed, 0);
  assert.throws(() => createJupiterSystemFlight({ jupiter: {}, moons: [], radius: 1 }), Error);
});


test('disposing in reverse restores original material hooks and allows reinstallation', () => {
  const w = world({});
  w.flight.dispose();
  const compile = () => {};
  const key = () => 'original-key';
  w.body.material.onBeforeCompile = compile;
  w.body.material.customProgramCacheKey = key;
  for (let i = 0; i < 2; i++) {
    const flight = createJupiterSystemFlight({ jupiter: { holder: w.holder, body: w.body }, moons: w.moons, radius: R, features: { shadows: true, bandFlow: true, ring: true } });
    assert.equal(w.body.material.customProgramCacheKey(), 'original-key|occluder-shadows-v1:4|jupiter-band-flow-v1');
    flight.update();
    flight.dispose();
    flight.dispose();
    assert.equal(w.body.material.onBeforeCompile, compile);
    assert.equal(w.body.material.customProgramCacheKey, key);
    assert.equal(w.body.material.userData.occluderShadows, undefined);
    assert.equal(w.body.material.userData.bandFlow, undefined);
    assert.equal(w.body.scale.y, 1);
  }
});
