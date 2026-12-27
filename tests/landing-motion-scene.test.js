import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LANDING_CARDS, approach } from '../src/landing/landing-core.js';
import { sampleApproach, gearExtension, impactCompression } from '../src/landing/motion/path.js';
import { makeLandingRig, makeParachute } from '../src/landing/motion/rig.js';
import { makeGlobe } from '../src/landing/motion/sky.js';
import { terrainSample } from '../src/landing/motion/terrain.js';
import { makeOrbitPoseApplier, surfacePose, sunDirection, shadowOffset } from '../src/landing/motion/camera.js';
import { createPlanetLandingScene, createLandingScene } from '../src/landing/landing-scene.js';

const cards=Object.values(LANDING_CARDS);
const dock=LANDING_CARDS.deimos;
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
const base={phase:'descent',time:4,height:0,power:0,shot:6,dt:1/60,reduced:false,canopy01:0};

test('every card uses monotonic display altitude and exact descent and departure join',()=>{
  for(const card of cards){
    const end=card.entryHeight??card.startHeight;
    const depart=card.mode==='dock'?25:80;
    assert.equal(sampleApproach(1,card).heightM,end);
    assert.equal(sampleApproach(1,card,depart).heightM,depart);
    assert.equal(sampleApproach(0,card).heightM,approach(0,card).altitude*card.radius);
    let h=Infinity;
    for(let i=0;i<=1000;i++){
      const p=sampleApproach(i/1000,card);
      assert.ok(p.heightM<=h+1e-8);h=p.heightM;
      close(p.altitude*card.radius,p.heightM,.00001);
    }
  }
});

test('three support feet touch the plane through impact compression; dock claws unlock first',()=>{
  const group=new THREE.Group(),rig=makeLandingRig(group,dock);
  rig.update({...base,phase:'touchdown',time:.28,impactMps:.6,lock01:0});
  assert.ok(impactCompression({...base,phase:'touchdown',time:.28,impactMps:.6},dock)>0);
  for(const leg of rig.legs){
    group.updateMatrixWorld(true);
    const mesh=leg.pad;
    mesh.geometry.computeBoundingBox();
    close(new THREE.Vector3(0,mesh.geometry.boundingBox.min.y,0).applyMatrix4(mesh.matrixWorld).y,0,.02);
  }
  const open=rig.legs[0].claws[0].pivot.rotation.z;
  rig.update({...base,phase:'touchdown',time:.58,impactMps:.6,lock01:1});
  assert.ok(Math.abs(rig.legs[0].claws[0].pivot.rotation.z)<Math.abs(open));
  rig.update({...base,phase:'takeoff',time:.3,lock01:.2,unlocked01:.8,height:0});
  assert.ok(rig.legs[0].claws[0].pivot.rotation.z>open*.2);
  assert.equal(gearExtension({...base,phase:'takeoff',height:23,unlocked01:1,departureHeight:25},true),0);
  assert.equal(gearExtension({...base,phase:'approach'}),0);
});

test('parachute expands from its pack and collapses away from the vessel',()=>{
  const rig=makeParachute(new THREE.Group());
  rig.update({...base,canopy01:.05});
  const fabric=rig.group.getObjectByName('parachute fabric');
  const packed=fabric.scale.x;
  rig.update({...base,canopy01:1});
  assert.ok(fabric.scale.x>packed*10);
  assert.ok(fabric.position.y>15);
  rig.update({...base,phase:'touchdown',time:1.15,canopy01:1});
  assert.ok(fabric.position.x>5);assert.ok(fabric.position.y<2);
});

test('terrain preserves distinct worlds, level contact, and no direct shadows below horizon',()=>{
  const patterns=new Set();
  for(const card of cards.filter(c=>c.mode!=='probe')){
    close(terrainSample(card,0,0).height,0);
    close(terrainSample(card,5,5).height,0);
    const p=terrainSample(card,103,91);
    assert.ok(Number.isFinite(p.height)&&Number.isFinite(p.tone));
    patterns.add(p.height.toFixed(4)+':'+p.tone.toFixed(4));
    const s=sunDirection(card);
    const off=shadowOffset(1,s);
    if(s.y>0)assert.ok(off.x*s.x+off.z*s.z<=0);
  }
  assert.ok(patterns.size>=13);
  assert.equal(shadowOffset(3,new THREE.Vector3(1,-.1,0)),null);
});

test('irregular globe uses borrowed geometry clone and a finite outward normal',()=>{
  const borrowed=new THREE.IcosahedronGeometry(2,3);
  let disposed=0;borrowed.addEventListener('dispose',()=>disposed++);
  const globe=makeGlobe(dock,null,borrowed,true);
  assert.notEqual(globe.globe.geometry,borrowed);
  const p=globe.sampleSurface(0);
  close(p.point.y,globe.contactY);
  close(p.normal.length(),1);
  assert.ok(p.normal.dot(p.point)>0);
  globe.globe.geometry.dispose();
  assert.equal(disposed,0);
  borrowed.dispose();
});

function renderer(){
  return {domElement:{width:1100,height:720},world:null,camera:null,render(world,camera){
    this.world=world;this.camera=camera;
    assert.ok(camera.position.toArray().every(Number.isFinite));
    assert.ok(camera.quaternion.toArray().every(Number.isFinite));
  }};
}

test('physical projected endpoint matches local scene in all non-Moon worlds',()=>{
  const r=renderer();
  for(const card of cards.filter(c=>c.id!=='moon'&&c.mode!=='probe')){
    const scene=createPlanetLandingScene({renderer:r,card,mobile:true});
    const h=card.entryHeight??card.startHeight;
    const a=scene.render({...base,phase:'approach',time:7,height:h,dt:0});
    const aShip=r.world.getObjectByName('landing vessel');
    const pa=aShip.getWorldPosition(new THREE.Vector3()).project(r.camera);
    const b=scene.render({...base,phase:'descent',time:0,height:h,dt:0});
    const pb=r.world.getObjectByName('landing vessel').getWorldPosition(new THREE.Vector3()).project(r.camera);
    close(pa.x,pb.x,.01);close(pa.y,pb.y,.01);
    close(a.site.x,b.site.x,2);close(a.site.y,b.site.y,2);
    scene.dispose();
  }
});

test('all worlds render every phase and shot with finite poses, including true probe-only scenes',()=>{
  const r=renderer();
  const borrowedShip=new THREE.Group(),geo=new THREE.BoxGeometry(.8,.2,1),mat=new THREE.MeshStandardMaterial();
  borrowedShip.add(new THREE.Mesh(geo,mat));
  let disposed=0;geo.addEventListener('dispose',()=>disposed++);mat.addEventListener('dispose',()=>disposed++);
  for(const card of cards){
    const opts={renderer:r,card,mobile:true,ship:borrowedShip};
    const scene=card.id==='moon'?createLandingScene(opts):createPlanetLandingScene(opts);
    for(const phase of ['approach','descent','touchdown','surface','takeoff','departure','released']){
      for(let shot=1;shot<=6;shot++){
        const height=phase==='descent'?6:phase==='takeoff'?10:0;
        const points=scene.render({...base,phase,shot,time:phase==='approach'?2:.2,height,power:.4,parachute:!!card.atmosphere,canopy01:.9});
        for(const point of Object.values(points))assert.ok(Number.isFinite(point.x)&&Number.isFinite(point.y));
        if(card.mode==='probe'){
          assert.equal(r.world.getObjectByName('landing hardware'),undefined);
          assert.equal(r.world.getObjectByName('projected contact silhouette'),undefined);
          assert.equal(r.world.getObjectByName('landing pad guide'),undefined);
          assert.equal(r.world.getObjectByName('surface ejecta'),undefined);
          if(phase==='approach')assert.ok(r.world.getObjectByName('mothership releasing probe'));
          if(phase==='descent')assert.ok(r.world.getObjectByName('Atmospheric research probe'));
        }
      }
    }
    scene.dispose();
  }
  assert.equal(disposed,0);
  geo.dispose();mat.dispose();
});

test('manual cameras keep a finite near ground height and respond to zoom',()=>{
  const card=LANDING_CARDS.phobos;
  const p1=surfacePose({...base,shot:4,pitch:-9,zoom:.65},card,1.6);
  const p2=surfacePose({...base,shot:4,pitch:-9,zoom:2},card,1.6);
  assert.ok(p2.position.length()>p1.position.length()*1.5);
  assert.ok(p2.position.y>=.25);
  const p5=surfacePose({...base,shot:5},card,.6);
  assert.ok(p5.position.y>.7);
});

test('orbital shot changes follow an arc outside the hull and finish within 0.45 seconds',()=>{
  const apply=makeOrbitPoseApplier(), vessel=new THREE.Group(), camera=new THREE.PerspectiveCamera();
  vessel.position.set(0,1,0);vessel.scale.setScalar(.001);
  const put=(x,shot,dt)=>{camera.position.copy(vessel.position).add(new THREE.Vector3(x,0,0));camera.quaternion.identity();camera.fov=60;apply(camera,vessel,{phase:'approach',shot,dt});};
  put(.03,2,0);put(-.03,4,.05);
  assert.ok(camera.position.x>0);
  for(let i=0;i<8;i++){put(-.03,4,.05);close(camera.position.distanceTo(vessel.position),.03,1e-8);}
  close(camera.position.x,-.03);
  put(.03,2,.05);put(0.03,3,.05);
  close(camera.position.distanceTo(vessel.position),.03);
});
