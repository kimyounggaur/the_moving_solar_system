import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MOON_NEAR_SIDE_YAW } from '../src/earth-moon.js';

// src/app.js와 같은 부모-자식 순서: 지구 공전 틀 → moonDrive(지구 자리) → 달 자리 → 달 몸체
function build(earthDistance, moonDistance) {
  const orbit = new THREE.Group(), drive = new THREE.Group(), holder = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6));
  drive.position.x = earthDistance; holder.position.x = moonDistance;
  orbit.add(drive); drive.add(holder); holder.add(body);
  return { orbit, drive, holder, body };
}

// 달 무늬의 한가운데(몸체의 +x)가 향하는 방향과 달에서 지구를 보는 방향 사이의 각(도)
function facingDeg(rig) {
  rig.orbit.updateMatrixWorld(true);
  const moon = rig.body.getWorldPosition(new THREE.Vector3());
  const earth = rig.drive.getWorldPosition(new THREE.Vector3());
  const front = new THREE.Vector3(1, 0, 0).transformDirection(rig.body.matrixWorld);
  return THREE.MathUtils.radToDeg(front.angleTo(earth.sub(moon).normalize()));
}

test('1. 구 무늬의 한가운데(u = 0.5, v = 0.5)는 몸체의 +x를 향한다', () => {
  const geometry = new THREE.SphereGeometry(1, 64, 32);
  const p = geometry.attributes.position, uv = geometry.attributes.uv;
  let best = -1, bestError = Infinity;
  for (let i = 0; i < p.count; i++) {
    const error = Math.abs(uv.getX(i) - 0.5) + Math.abs(uv.getY(i) - 0.5);
    if (error < bestError) { bestError = error; best = i; }
  }
  assert.ok(Math.abs(p.getX(best) - 1) < 1e-6 && Math.abs(p.getY(best)) < 1e-6 && Math.abs(p.getZ(best)) < 1e-6);
});

test('2. 고정 회전을 주면 앞면 한가운데가 언제나 지구를 향한다', () => {
  const rig = build(5.25, 0.3);
  rig.body.rotation.y = MOON_NEAR_SIDE_YAW;
  for (let t = 0; t <= 200; t += 1.7) {
    rig.orbit.rotation.y = t * 2 * Math.PI / 50;   // 지구 공전: 50초에 한 바퀴
    rig.drive.rotation.y = t * 2 * Math.PI / 27;   // 달 공전: 27초에 한 바퀴
    assert.ok(facingDeg(rig) < 1e-4, 't=' + t + ': ' + facingDeg(rig));
  }
});

test('3. 고치기 전의 식은 한 달 동안 모든 면을 지구로 돌린다', () => {
  const rig = build(5.25, 0.3), seen = [];
  for (const t of [0, 6.75, 13.5, 20.25, 27]) {
    rig.orbit.rotation.y = t * 2 * Math.PI / 50;
    rig.drive.rotation.y = t * 2 * Math.PI / 27;
    rig.body.rotation.y = t * 2 * Math.PI / 27;    // 고치기 전: SPIN_T.moon × 3 = 27초에 한 바퀴
    seen.push(Math.round(facingDeg(rig)));
  }
  assert.deepEqual(seen, [180, 90, 0, 90, 180]);
});
