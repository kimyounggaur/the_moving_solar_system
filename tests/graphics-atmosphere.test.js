import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {atmosphereProfile,aerialTransmittance,skyColor,skyLookup,makeScatteringDome} from '../src/graphics/atmosphere.js';
import {flowDirection,makeFlowTexture,phaseAt,phaseBlend,pressureMix,cloudHandoff,validCloudHandoff,continuationPhase,opticalTransmittance,venusCloudDensity} from '../src/graphics/clouds.js';
import {aboveTerrainSun} from '../src/graphics/local-sun.js';

test('G03 vacuum, atmospheric fog multipliers, distance transmittance',()=>{
  assert.equal(atmosphereProfile('moon').fogMultiplier,0);
  assert.equal(atmosphereProfile('europa').g,0);
  assert.equal(atmosphereProfile('mars').fogMultiplier,.8);
  assert.equal(atmosphereProfile('titan').g,.7);
  const samples=[10,50,150].map(d=>aerialTransmittance(d,.01));
  assert(samples[0]>samples[1]&&samples[1]>samples[2]);
  assert.equal(aerialTransmittance(150,0),1);
  for(const id of ['earth','mars','titan','venus','jupiter','saturn','uranus','neptune']){
    for(const sy of [-1,-.3,0,.3,1])for(const mu of [-1,0,1]){
      const c=skyColor(.15,mu,sy,atmosphereProfile(id).g,[.2,.3,.6],[.55,.43,.35]);
      assert(c.every(ch=>Number.isFinite(ch)&&ch>=0&&ch<=1),id);
    }
  }
});

test('G03 mobile LUT has linear 64x32 data, cache and cleanup',()=>{
  const top=[.2,.3,.4],horizon=[.55,.4,.3];
  const a=skyLookup(top,horizon,.3,.6);
  assert.equal(a.length,64*32*4);
  assert.equal(a,skyLookup(top,horizon,.3,.6));
  for(let i=3;i<a.length;i+=4)assert.equal(a[i],255);
  const dome=makeScatteringDome({bodyId:'mars',top:0x884422,horizon:0x997755,sun:new T.Vector3(1,1,0),mobile:true});
  assert.equal(dome.mesh.material.uniforms.skyLut.value.colorSpace,T.NoColorSpace);
  assert.equal(dome.mesh.material.depthWrite,false);
  dome.setBlend(.4);assert.equal(dome.mesh.material.uniforms.blend.value,.4);
  let disposed=false;dome.mesh.material.uniforms.skyLut.value.addEventListener('dispose',()=>{disposed=true;});
  dome.mesh.material.dispose();dome.mesh.geometry.dispose();assert(disposed);
});

test('G04 bounded terrain horizon gives 0 / 0.5 / 1 without nonfinite samples',()=>{
  const eye={x:0,y:1,z:0},plane=()=>0;
  assert.equal(aboveTerrainSun(eye,{x:1,y:0,z:0},plane),.5);
  assert.equal(aboveTerrainSun(eye,{x:1,y:.1,z:0},plane),1);
  assert.equal(aboveTerrainSun(eye,{x:1,y:-.1,z:0},plane),0);
  assert.equal(aboveTerrainSun(eye,{x:1,y:.01,z:0},x=>x>4&&x<6?3:0),0);
});

test('G07 periodic map, opposite Jupiter zonal flow and bounded vortex',()=>{
  assert(flowDirection('jupiter',.05,.125)[0]>.4);
  assert(flowDirection('jupiter',.05,.375)[0]<-.4);
  const north=flowDirection('jupiter',.59,.28);
  const south=flowDirection('jupiter',.41,.28);
  assert(north[1]>0&&south[1]<0);
  for(const body of ['jupiter','saturn','uranus','neptune']){
    assert.deepEqual(flowDirection(body,0,.35),flowDirection(body,1,.35));
    const tex=makeFlowTexture(body,true);
    assert.equal(tex.image.width,128);
    assert.equal(tex.colorSpace,T.NoColorSpace);assert.equal(tex.wrapS,T.RepeatWrapping);
    tex.dispose();
  }
});

test('G07 half-cycle fade, long-display time, fresh body and transient 1 bar continuity',()=>{
  const a=phaseBlend(.999999),b=phaseBlend(.000001);
  assert(a.wa<.00001&&b.wa<.00001&&Math.abs(a.wb-b.wb)<.00001);
  assert.equal(phaseBlend(.5).wb,0);
  assert.equal(phaseAt(12012),0);
  for(const [id,seed] of [['jupiter',74131],['saturn',84165],['uranus',95223],['neptune',61138]]){
    const t=89.347,phase=phaseAt(t);
    const snapshot=cloudHandoff(id,phase,seed,t,-.3);
    assert(Object.isFrozen(snapshot));
    assert(validCloudHandoff(snapshot,id,seed));
    assert(Math.abs(continuationPhase(snapshot,id,seed,0)-phase)<1e-9);
    assert.equal(snapshot.clock,t);assert.equal(snapshot.verticalOffset,-.3);
    assert(!validCloudHandoff(snapshot,'other',seed));
    assert(!validCloudHandoff(snapshot,id,seed+1));
    assert.equal(continuationPhase(snapshot,id,seed,4000),phase);
  }
  assert.equal(pressureMix(1),0);assert.equal(pressureMix(20),1);
  const ratios=[1,2,5,10,20].map(pressureMix);
  assert(ratios.every((p,i)=>!i||p>ratios[i-1]));
});

test('G08 optical extinction and Venus visual boundary samples are monotone and continuous',()=>{
  assert.equal(opticalTransmittance(0,100),1);
  assert(opticalTransmittance(.8,100,.005)<opticalTransmittance(.2,100,.005));
  assert(opticalTransmittance(.8,100,.005)<opticalTransmittance(.8,10,.005));
  const d=z=>venusCloudDensity(z,{base:48,top:68,hazeBottom:32});
  for(const z of [32,48,68]){
    const samples=[z-.5,z,z+.5].map(d);
    assert(samples.every(p=>Number.isFinite(p)&&p>=0&&p<=1));
    assert(Math.abs(d(z+.001)-d(z-.001))<.005);
    assert(Math.abs(samples[0]-samples[2])>.01);
  }
  assert(d(31.5)<d(32.5)&&d(47.5)<d(48.5)&&d(67.5)>d(68.5));
  assert(d(54)>d(70));
});
