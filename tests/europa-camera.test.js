import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { createEuropaRoute, createEuropaCameraSolver, constrainEuropaEye, europaPointVisible } from '../src/europa-camera.js';
import { EUROPA_LANDMARKS, europaUVNormal, europaExampleNormal } from '../src/europa-landmarks.js';
import { applyNeptuneViewOffset } from '../src/neptune-camera.js';

const radius=.0275, jupiterRadius=.75, jupiterLocal=new Vector3(-1.025,0,0);
const near=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<=t,`${a} != ${b}`);
test('surface map UV, cardinal axes, poles, repeat seam and route registration',()=>{
 const checks=[[0,.5,[-1,0,0]],[.25,.5,[0,0,1]],[.5,.5,[1,0,0]],[.75,.5,[0,0,-1]],[.32,0,[0,-1,0]],[.74,1,[0,1,0]]];
 for(const [u,v,xyz] of checks) assert.ok(europaUVNormal(u,v).distanceTo(new Vector3(...xyz))<1e-7);
 assert.ok(europaUVNormal(1,.3).distanceTo(europaUVNormal(0,.3))<1e-7);
 const route=createEuropaRoute();
 assert.ok(route.arcLength*180/Math.PI>20 && route.arcLength*180/Math.PI<45);
 assert.ok(route.pointAt(route.exampleProgress).distanceTo(europaExampleNormal())<1e-6);
 for(let i=0;i<=120;i++){
  near(route.pointAt(i/120).length(),1);near(route.tangentAt(i/120).length(),1);
  near(route.tangentAt(i/120).dot(route.pointAt(i/120)),0,1e-6);
 }
 assert.equal(EUROPA_LANDMARKS.route.hypothesisPointIndex,4);
});
test('route curves across a UV seam without jumping through the moon',()=>{
 const r=createEuropaRoute({uvs:[[.96,.58],[.99,.60],[.01,.61],[.04,.62]],hypothesisPointIndex:1});
 let previous=r.pointAt(0);
 for(let i=1;i<=100;i++){const n=r.pointAt(i/100);assert.ok(previous.angleTo(n)<.03);near(n.length(),1);previous=n;}
});
test('camera fit frames the actual Jupiter sphere and ice, including the finite example plume bounds',()=>{
 const route=createEuropaRoute(), solver=createEuropaCameraSolver();
 for(const [width,height,rect] of [[1440,900,{left:16,top:70,right:1220,bottom:740}],
 [390,844,{left:12,top:65,right:220,bottom:620}],[320,568,{left:12,top:65,right:174,bottom:360}],
 [844,390,{left:12,top:54,right:650,bottom:220}]]){
  const camera=new PerspectiveCamera(50,width/height,.002,3000);
  applyNeptuneViewOffset(camera,rect,width,height);
  for(const [progress,plume] of [[0,false],[.25,false],[.5,false],[.75,false],[1,false],[route.exampleProgress,true]]){
   const normal=route.pointAt(progress);
   const p=solver.fit({normal,tangent:route.tangentAt(progress),radius,jupiterLocal,jupiterRadius,camera,safeRect:rect,width,height,plume});
   assert.ok(p,JSON.stringify({width,height,progress,plume}));
   assert.ok(p.eye.length()>=radius+2*camera.near-1e-8);
   assert.ok(p.hostHits>0 && p.moonHits>0,JSON.stringify({width,height,p}));
   assert.ok(europaPointVisible(p.eye,p.ground,radius));
   camera.position.copy(p.eye);camera.up.copy(p.up);camera.lookAt(p.target);camera.updateMatrixWorld(true);
   const point=p.ground.clone().project(camera);
   assert.ok((1+point.x)*width/2>=rect.left && (1+point.x)*width/2<=rect.right);
   assert.ok((1-point.y)*height/2>=rect.top && (1-point.y)*height/2<=rect.bottom);
  }
 }
});
test('camera guard projects zero/inside/nonfinite/far eye to a safe exterior',()=>{
 for(const input of [new Vector3(),new Vector3(.001,.001,.001),new Vector3(Infinity,0,0),new Vector3(10,0,0)]){
  const v=constrainEuropaEye(input,radius,.002);
  assert.ok(v.length()>=radius+.004-1e-8 && v.length()<=.16+1e-8);
 }
 assert.equal(europaPointVisible(new Vector3(0,0,.1),new Vector3(0,0,-radius*1.006),radius),false);
});
