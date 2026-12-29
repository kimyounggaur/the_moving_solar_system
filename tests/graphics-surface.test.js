import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as T from 'three';
import { prepareGround } from '../src/landing/remaster/ground.js';
import { drawLandingGround,drawExpeditionGround,decorationBudget } from '../src/landing/remaster/ground-art.js';
import { attachGroundShadow } from '../src/landing/remaster/ground-shadow.js';
import { attachSurfaceDetail,attachSurfaceOcclusion,surfaceDetailPixels,surfaceProfile,
  triplanarWeights,groundDetailMix,nearContactStrength,surfacePatch,addChunk } from '../src/graphics/surface.js';
import { LANDING_CARDS } from '../src/landing/landing-core.js';
import { getSurfaceCard } from '../src/surface/cards/index.ts';

const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<=tol,a+' != '+b);
const source=()=>({...T.ShaderLib.standard,uniforms:T.UniformsUtils.clone(T.ShaderLib.standard.uniforms)});
const normal=angle=>[Math.sin(angle*Math.PI/180),Math.cos(angle*Math.PI/180),0];

test('surface detail uses normalized fourth-power weights, signed faces and bounded distance profiles',()=>{
  for(const a of [0,45,80,90,135,180]){
    const n=normal(a), w=triplanarWeights(n);
    close(w.reduce((a,b)=>a+b),1);
    assert.ok(w.every(Number.isFinite));
    assert.deepEqual(w,triplanarWeights(n.map(x=>-x)));
  }
  close(triplanarWeights(normal(45))[0],.5);
  close(triplanarWeights(normal(80))[0],.999034,.000002);
});

test('distance taper and decoration tiers keep base geometry affordable on mobile',()=>{
  for(const [mobile,near,far] of [[true,12,22],[false,24,45]]){
    close(groundDetailMix(1,near,mobile).near,1);
    close(groundDetailMix(1,(near+far)/2,mobile).near,.5);
    close(groundDetailMix(1,far,mobile).near,0);
    close(groundDetailMix(1,near,mobile).slope,0);
    close(groundDetailMix(.5,near,mobile).slope,1);
  }
  assert.deepEqual([decorationBudget('mars',true,0),decorationBudget('mars',true,1)],[80,40]);
  assert.deepEqual([decorationBudget('moon',true,0),decorationBudget('moon',true,2)],[175,87]);
  assert.deepEqual([decorationBudget('mars',false,0),decorationBudget('mars',false,2)],[460,230]);
});

test('local texture is deterministic without external data and provides a body-dependent roughness profile',()=>{
  for(const n of [128,256]){
    const pixels=surfaceDetailPixels(98,n),again=surfaceDetailPixels(98,n),different=surfaceDetailPixels(99,n);
    assert.deepEqual(again,pixels);
    assert.notDeepEqual(different,pixels);
    assert.equal(pixels.length,n*n*4);
    assert.equal(pixels[3],255);
  }
  assert.ok(surfaceProfile('mars').layer>surfaceProfile('moon').layer);
  assert.equal(surfaceProfile('europa').ice,1);
  assert.equal(surfaceProfile('callisto').ice,1);
});

test('texture decoder failure and optional shader assembly failure leave the projected baseline intact',()=>{
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2), new T.MeshStandardMaterial());
  const pose={datumY:0,contacts:[{x:0,y:0,z:-1},{x:-1,y:0,z:1},{x:1,y:0,z:1}]};
  assert.equal(attachSurfaceDetail(mesh,{bodyId:'moon',seed:1,mobile:true},()=>{throw Error('missing');}),false);
  const keyBefore=mesh.material.customProgramCacheKey();
  surfacePatch(mesh.material,'fake-invalid',shader=>{
    shader.vertexShader='corrupted';
    shader.fragmentShader=addChunk(shader.fragmentShader,'missing_xyz','');
  });
  attachGroundShadow(mesh,pose,{x:0,z:0},0,new T.Vector3(.5,.5,0),{enhanced:false})(0,0,true);
  const shader=source();
  mesh.material.onBeforeCompile(shader,{});
  assert.ok(shader.vertexShader.includes('landingPoint=position-landingOrigin'));
  assert.ok(shader.fragmentShader.includes('outgoingLight*=1.-shade'));
  assert.ok(!shader.vertexShader.includes('corrupted'));
  assert.notEqual(mesh.material.customProgramCacheKey(),keyBefore);
});

test('G1 and G2 compose one opaque shader with bounded contact gaps and zero high-altitude ambient contact',()=>{
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshStandardMaterial());
  const pose={datumY:0,height:()=>0,contacts:[{x:0,y:0,z:-1},{x:-1,y:0,z:1},{x:1,y:0,z:1}]};
  assert.equal(attachSurfaceDetail(mesh,{bodyId:'mars',seed:1,mobile:true}),true);
  const updateShade=attachSurfaceOcclusion(mesh,[{x:2,z:1,r:1}],true);
  const update=attachGroundShadow(mesh,pose,{x:0,z:0},0,new T.Vector3(1,.2,0),{enhanced:true});
  const shader=source();
  mesh.material.onBeforeCompile(shader,{});
  const u=shader.uniforms;
  assert.ok(shader.fragmentShader.includes('vec3 w=pow(abs(gn),vec3(4.))'));
  assert.ok(shader.fragmentShader.includes('gPadWeights[gi]'));
  assert.ok(shader.fragmentShader.includes('gAOBound'));
  assert.ok(!shader.fragmentShader.includes('landingPads[i]'));
  assert.ok(mesh.material.customProgramCacheKey().includes('detail-v1,local-ao-v1-9,projected-shadow-v2'));
  update(5,.5,true);
  assert.deepEqual([...u.gPadWeights.value],[0,0,0]);
  update(0,0,true,[{x:0,y:0,z:-1},{x:-1,y:.52,z:1},{x:1,y:.285,z:1}]);
  close(u.gPadWeights.value[0],1);
  close(u.gPadWeights.value[1],0);
  close(u.gPadWeights.value[2],.5);
  update(0,0,true,[]);
  assert.deepEqual([...u.gPadWeights.value],[-1,-1,-1]);
  updateShade([{x:1,z:2,radius:.25,gap:0}]);
  close(u.gAO.value[3].w,.42);
  updateShade();
  close(u.gAO.value[3].w,0);
  close(nearContactStrength(-.1),1);
  close(nearContactStrength(.52),0);
  close(nearContactStrength(NaN),0);
  mesh.material.dispose();
});

test('geometry, 100 sample heights, collision and landing-exploration map coordinates survive visual patch toggles',async t=>{
  t.mock.method(globalThis,'fetch',async path=>new Response(await readFile(new URL('../public'+path,import.meta.url))));
  for(const id of ['moon','mars','europa']){
    const body=getSurfaceCard(id),site=body.sites.at(-1);
    const ground=await prepareGround(id,site.id);
    const state=structuredClone({snapshot:ground.snapshot,contacts:ground.contacts,
      exit:ground.exitPose,rocks:ground.terrain.rocks});
    const raw=ground.terrain.remasterField;
    const before={vertices:raw.position.slice(),indices:raw.index.slice()};
    const samples=Array.from({length:100},(_,i)=>({x:Math.cos(i*2.39996)*(i/10),z:Math.sin(i*2.39996)*(i/10)}));
    const heights=samples.map(p=>ground.height(p.x,p.z));
    const scene=new T.Scene();
    const {mesh}=drawLandingGround(scene,LANDING_CARDS[id],true,{ground,part:()=>null});
    attachSurfaceDetail(mesh,{...ground.snapshot,mobile:true});
    attachSurfaceOcclusion(mesh,[],true);
    const expedition=new T.Scene();
    drawExpeditionGround(expedition,ground.terrain,body.ground,false);
    const stage=expedition.getObjectByName('terrain');
    assert.deepEqual(stage.geometry.attributes.position.array,before.vertices);
    assert.deepEqual(stage.geometry.index.array,before.indices);
    assert.deepEqual(mesh.geometry.attributes.position.array,before.vertices);
    assert.deepEqual(mesh.geometry.index.array,before.indices);
    for(let i=0;i<samples.length;i++) close(ground.height(samples[i].x,samples[i].z),heights[i],.0001);
    assert.deepEqual({snapshot:ground.snapshot,contacts:ground.contacts,exit:ground.exitPose,rocks:ground.terrain.rocks},state);
    for(const mark of ground.snapshot.landmarks.slice(0,3)) {
      const p=ground.toLocal(mark.x,mark.z);
      const same=ground.toMap(p.x,p.z);
      close(mark.x,same.x);close(mark.z,same.z);
    }
    mesh.material.dispose();stage.material.dispose();
  }
});

test('GPU program link failure quarantines the terrain variant and keeps the baseline projected shadow',()=>{
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshStandardMaterial());
  const pose={datumY:0,contacts:[{x:0,y:0,z:-1},{x:-1,y:0,z:1},{x:1,y:0,z:1}]};
  attachSurfaceDetail(mesh,{bodyId:'moon',seed:4,mobile:true});
  attachGroundShadow(mesh,pose,{x:0,z:0},0,new T.Vector3(1,1,0),{enhanced:true})(0,0,true);
  let reports=0;
  const renderer={debug:{onShaderError(){reports++;}}};
  const shader=source();
  mesh.material.onBeforeCompile(shader,renderer);
  assert.ok(shader.vertexShader.includes('// solar-ground:detail-v1,projected-shadow-v2'));
  renderer.debug.onShaderError({getShaderSource:()=>shader.vertexShader},{},{},{});
  assert.equal(reports,1);
  const next=source();
  mesh.material.onBeforeCompile(next,renderer);
  assert.ok(next.fragmentShader.includes('outgoingLight*=1.-shade'));
  assert.ok(!next.fragmentShader.includes('gDetail'));
  assert.ok(mesh.material.customProgramCacheKey().includes('gpu-base'));
  mesh.material.dispose();
});
