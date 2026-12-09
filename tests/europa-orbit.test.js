import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, Object3D, Vector3 } from 'three';
import { MOONS_MINOR,K,BODIES } from '../src/data.js';
import { minorMoonConfig, orbitAngularSpeed } from '../src/flight-bodies.js';
import { applyMinorMoonMotion } from '../src/minor-moon-motion.js';

test('actual minor-moon motion helper maintains the Europa map facing Jupiter at all phases',()=>{
 const data=MOONS_MINOR.find(m=>m.id==='europa'), cfg=minorMoonConfig(data);
 assert.equal(cfg.tidallyLocked,true);assert.equal(cfg.orbitPhase,0);
 assert.equal(cfg.R*K,.0275);assert.ok(Math.abs(cfg.orbitD*K-1.025)<1e-12);
 assert.equal(2*Math.PI/orbitAngularSpeed(cfg),12);
 const parent=new Group(), host=new Group(), drv=new Group(), mo=new Object3D();
 parent.add(host);host.add(drv);drv.add(mo);host.position.x=BODIES.find(x=>x.id==='jupiter').orbitD*K;mo.position.x=cfg.orbitD*K;
 const fixture={cfg,drv,mo,initialPhase:cfg.orbitPhase};
 const centers=[];
 for(let i=0;i<=8;i++){
  const t=i*12/8;parent.rotation.y=t*.04;applyMinorMoonMotion(fixture,t);parent.updateMatrixWorld(true);
  const center=mo.getWorldPosition(new Vector3()), jupiter=host.getWorldPosition(new Vector3());
  assert.ok(Math.abs(center.distanceTo(jupiter)-1.025)<1e-9);
  assert.ok(mo.worldToLocal(jupiter.clone()).normalize().dot(new Vector3(-1,0,0))>.999999);
  centers.push(mo.position.clone());
 }
 assert.ok(centers.every(v=>v.distanceTo(centers[0])<1e-8));
 // Same orbit timestamp (pause/independent spin control) must not alter the pose.
 applyMinorMoonMotion(fixture,3);const angle=drv.rotation.y;
 applyMinorMoonMotion(fixture,3);assert.equal(drv.rotation.y,angle);assert.equal(mo.rotation.y,0);
});
test('other unlocked moons retain their original additional spin',()=>{
 const cfg=minorMoonConfig(MOONS_MINOR.find(m=>m.id==='titan'));
 const drv=new Group(), mo=new Object3D();
 applyMinorMoonMotion({cfg,drv,mo,initialPhase:0},1.25);
 assert.equal(drv.rotation.y,mo.rotation.y);
});
