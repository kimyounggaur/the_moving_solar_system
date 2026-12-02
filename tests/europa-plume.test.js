import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Mesh, PerspectiveCamera, Group, Vector3 } from 'three';
import { createHypothesisState,setHypothesis,activateHypothesisReplay,pauseHypothesisReplay,advanceHypothesis,
 hypothesisEnvelope,createEuropaSamples,sampleEuropaParticle,europaParticleBudget,EUROPA_HYPOTHESIS_SECONDS } from '../src/europa-plume-model.js';
import { createEuropaHypothesisPlume } from '../src/europa-hypothesis-plume.js';
import { europaExampleNormal } from '../src/europa-landmarks.js';

test('a fresh hypothesis is OFF and ON alone does not create a replay',()=>{
 const s=createHypothesisState();
 assert.deepEqual(s,{enabled:false,replay:'idle',time:0});
 assert.equal(activateHypothesisReplay(s),false);
 advanceHypothesis(s,300);assert.equal(s.time,0);
 setHypothesis(s,true);advanceHypothesis(s,60);
 assert.equal(s.replay,'idle');assert.equal(s.time,0);
});
test('finite replay lasts six seconds and never restarts without input',()=>{
 const s=createHypothesisState();setHypothesis(s,true);
 assert.equal(activateHypothesisReplay(s),true);assert.equal(activateHypothesisReplay(s),false);
 for(let i=0;i<360;i++)advanceHypothesis(s,1/60);
 assert.equal(s.time,EUROPA_HYPOTHESIS_SECONDS);assert.equal(s.replay,'complete');
 advanceHypothesis(s,120);assert.equal(s.replay,'complete');assert.equal(s.time,6);
 assert.equal(activateHypothesisReplay(s),true);assert.equal(s.time,0);
 advanceHypothesis(s,2);setHypothesis(s,false);
 assert.deepEqual(s,createHypothesisState());
});
test('pause, resume, and freeze preserve the exact phase',()=>{
 const s=createHypothesisState();setHypothesis(s,true);activateHypothesisReplay(s);
 advanceHypothesis(s,1.75);pauseHypothesisReplay(s);advanceHypothesis(s,10);assert.equal(s.time,1.75);
 activateHypothesisReplay(s);assert.equal(s.time,1.75);advanceHypothesis(s,1,true);assert.equal(s.time,1.75);
 advanceHypothesis(s,.25);assert.equal(s.time,2);
});
test('the finite seeded particles are stable, bounded, and have no renewed birth after 3s',()=>{
 const samples=createEuropaSamples();assert.deepEqual(samples,createEuropaSamples());
 for(let i=0;i<=240;i++){
  const t=i/40,env=hypothesisEnvelope(t);
  assert.ok(env>=0&&env<=1);
  for(const s of samples){
   assert.ok(s.birth>=0&&s.birth<3&&s.life>=1.2&&s.life<=2.8);
   const p=sampleEuropaParticle(s,t);
   assert.ok(Object.values(p).every(Number.isFinite));
   assert.ok(p.opacity>=0&&p.opacity<=1&&p.height>=0&&p.height<=.24);
   if(t<=s.birth||t>=s.birth+s.life||t>=6)assert.equal(p.opacity,0);
  }
 }
 assert.equal(hypothesisEnvelope(0),0);assert.equal(hypothesisEnvelope(6),0);assert.equal(hypothesisEnvelope(25),0);
 assert.ok(europaParticleBudget({mobile:true,quality:'ultra'})<=120);
});
test('the single body-local plume uses two bounded depth-tested batches and reuses geometry',()=>{
 const body=new Group(), normal=europaExampleNormal(), r=.0275;
 body.position.set(3,1,-5);body.rotation.y=1.25;
 const plume=createEuropaHypothesisPlume({body,radius:r,originNormal:normal});
 const camera=new PerspectiveCamera(50,1,.002,3000);
 const center=body.getWorldPosition(new Vector3());
 camera.position.copy(center).add(new Vector3(.1,.04,.05));camera.lookAt(center);camera.updateMatrixWorld(true);
 assert.equal(body.children.length,1);
 assert.equal(plume.group.visible,false);
 const [ribbon,points]=plume.group.children;
 for(const mesh of [ribbon,points]) {
  assert.equal(mesh.material.depthTest,true);assert.equal(mesh.material.depthWrite,false);assert.equal(mesh.material.transparent,true);
 }
 const geometryIds=plume.group.children.map(x=>x.geometry.id);
 for(let i=0;i<20;i++){
  plume.update(camera,{active:true,time:2.2,mobile:true,quality:'high',pixelRatio:1.5});
  assert.ok(plume.getState().visible);assert.ok(plume.getState().activeCount>0&&plume.getState().activeCount<=120);
  assert.equal(plume.getState().drawBatches,2);
  const pos=points.geometry.attributes.position;
  for(let k=0;k<plume.getState().activeCount;k++){
   assert.ok(new Vector3().fromBufferAttribute(pos,k).length()>1);
  }
  plume.update(camera,{active:false,time:3});assert.equal(plume.getState().visible,false);
  assert.equal(plume.getState().drawBatches,0);
  assert.equal(points.geometry.drawRange.count,0);
 }
 assert.deepEqual(plume.group.children.map(x=>x.geometry.id),geometryIds);
 plume.update(camera,{active:true,time:6});assert.equal(plume.getState().drawBatches,0);
 plume.dispose();plume.dispose();assert.equal(body.children.length,0);
});
