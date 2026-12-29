import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { visibleSolarDisk, solarScreenWeight } from '../src/graphics/sun.js';
import { createTrailBuffer, createFlightTrail } from '../src/graphics/trail.js';
import { warpBlurAmount } from '../src/graphics/speed.js';
import { nozzlePower,createNozzleBounce } from '../src/graphics/nozzle.js';
import { gradeColor, createGradeLut } from '../src/graphics/grade.js';
import { graphicsEnabled } from '../src/graphics/config.js';
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
test('G04 far/near/behind/partial occultation',()=>{
  const sun={id:'sun',center:v(0,0,20),radius:2};
  const obs=v();
  assert.equal(visibleSolarDisk(obs,sun,[]),1);
  assert.equal(visibleSolarDisk(obs,sun,[{center:v(0,0,8),radius:2}]),0);
  assert.equal(visibleSolarDisk(obs,sun,[{center:v(0,0,30),radius:3}]),1);
  const half=visibleSolarDisk(obs,sun,[{center:v(4,0,8),radius:4}]);
  assert.ok(half>.3&&half<.7,half);
  const b={center:v(.4,0,8),radius:.6};
  assert.equal(visibleSolarDisk(obs,sun,[b,b]),visibleSolarDisk(obs,sun,[b]));
});
test('G04 ring plane transmits by sample and leaves hole',()=>{
  const sun={id:'sun',center:v(0,0,20),radius:.01};
  const ring={center:v(1.6,0,5),normal:v(0,0,1),radius:1,sample:()=>.75};
  assert.equal(visibleSolarDisk(v(),sun,[],ring),.25);
  assert.equal(visibleSolarDisk(v(),sun,[],{...ring,center:v(.5,0,5)}),1);
  const cam=new T.PerspectiveCamera();cam.updateMatrixWorld();
  assert.equal(solarScreenWeight(cam,v(0,0,1)),0);
  assert.equal(solarScreenWeight(cam,v(0,0,-1)),1);
});
test('G05 travel samples are bounded, aged and broken on reference change',()=>{
  const b=createTrailBuffer({mobile:true});
  for(let i=0;i<200;i++)b.update({time:i*.05,position:v(i*.025),reference:v(.5),epoch:'e',allowed:true});
  assert.ok(b.points.length<=1);
  b.clear();
  for(let i=0;i<200;i++)b.update({time:i*.05,position:v(i*.002),reference:v(),epoch:'e',allowed:true});
  assert.ok(b.points.length<=25 && b.points.length>5);
  assert.ok(b.points.at(-1).position.distanceTo(v(199*.002))<=.00201);
  b.update({time:10,position:v(12),reference:v(),epoch:'m',allowed:true});
  assert.equal(b.points.length,1);
  b.update({time:10.05,position:v(12),reference:v(),epoch:'m',allowed:false});
  assert.equal(b.points.length,0);
  const scene=new T.Scene(), path=createFlightTrail(scene,{mobile:true});
  path.update({time:0,position:v(),reference:v(),epoch:'e',allowed:true});
  path.update({time:.06,position:v(.002),reference:v(),epoch:'e',allowed:true});
  assert.ok(path.visible);path.clear();assert.equal(path.visible,false);path.dispose();assert.equal(scene.children.length,0);
});
test('G05 port mapping is independent and restores safely',()=>{
  const out=nozzlePower({'reverse-right':.5,'main-left':2,'lift-left':-1});
  assert.deepEqual(out,[1,0,0,.5,0,0,0,0]);
  const ship=new T.Group(), m=new T.MeshStandardMaterial(), mesh=new T.Mesh(new T.BoxGeometry(),m);ship.add(mesh);
  const original=m.onBeforeCompile, patch=createNozzleBounce(ship);patch.sync();patch.update({'main-left':1});
  const shader={vertexShader:'#include <project_vertex>',fragmentShader:'#include <opaque_fragment>',uniforms:{}};
  m.onBeforeCompile(shader);assert.equal(shader.uniforms.gfxPortPower.value[0],1);
  patch.update({});assert.equal(shader.uniforms.gfxPortPower.value[0],0);
  patch.dispose();assert.equal(m.onBeforeCompile,original);m.dispose();mesh.geometry.dispose();
});
test('G06 blur respects native timeline boundaries',()=>{
  for(const t of [-1,.9,1.1,4,5])assert.equal(warpBlurAmount(t),0);
  assert.equal(warpBlurAmount(1.5),1);
  assert.ok(warpBlurAmount(3.7)>.4&&warpBlurAmount(3.7)<.6);
});
test('G09 identity and conservative LUT use one color conversion',()=>{
  assert.deepEqual(gradeColor([.25,.5,1],'unlisted'),[.25,.5,1]);
  const a=createGradeLut('unlisted');
  assert.equal(a.image.data.length,16384);
  assert.deepEqual([...a.image.data.slice(0,8)],[0,0,0,255,17,0,0,255]);a.dispose();
  for(const body of ['mars','moon','titan','jupiter','europa']) {
    let prev=[0,0,0];for(let i=0;i<=255;i++){
      const next=gradeColor(Array(3).fill(i/255),body);
      assert.ok(next.every((c,k)=>c>=prev[k]&&c<=1));prev=next;
    }
  }
  assert.equal(graphicsEnabled('unknown'),false);
});
