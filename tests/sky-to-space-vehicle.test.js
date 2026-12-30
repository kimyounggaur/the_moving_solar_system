import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {plumeDimensions,coneEnvelope,createLessonVehicle} from '../src/sky-to-space/render/vehicle.js';
import {flareStrength} from '../src/sky-to-space/render/optics.js';
import {createShipModel} from '../src/ship-model.js';

test('E08 plume width expands monotonically and zero command turns it off',()=>{
  const samples=[0,20e3,80e3,400e3].map(hM=>plumeDimensions({hM,throttle01:.8,width:10}));
  assert.ok(samples.every((s,i)=>i===0||s.radius>=samples[i-1].radius));
  assert.ok(samples.every((s,i)=>i===0||s.length<=samples[i-1].length));
  assert.equal(plumeDimensions({hM:400e3,throttle01:0}).active,false);
  assert.equal(plumeDimensions({hM:400e3,throttle01:.8,expand:false}).spread01,0);
});
test('E05 cone envelope stays within opacity bounds and lasts one teaching second',()=>{
  assert.equal(coneEnvelope(-1).visible,false);
  assert.equal(coneEnvelope(1).visible,false);
  assert.equal(coneEnvelope(.4,false).visible,false);
  assert.equal(coneEnvelope(.18).opacity,.38);
  assert.equal(coneEnvelope(.55).opacity,.38);
  assert.ok(coneEnvelope(.9).opacity<.05);
  assert.equal(coneEnvelope(.0).opacity,0);
});
test('E12 flare is limited to the reappearance window and honors occlusion',()=>{
  const f={hM:19700.4,geometricDisk01:.5,transmittanceToSun01:1,screenWeight:1,unblocked01:1};
  assert.ok(flareStrength(f)>.04 && flareStrength(f)<=.12);
  for(const hM of [17000,27000,400000])assert.equal(flareStrength({...f,hM}),0);
  for(const k of ['geometricDisk01','transmittanceToSun01','screenWeight','unblocked01'])assert.equal(flareStrength({...f,[k]:0}),0);
  assert.equal(flareStrength({...f,allowed:false}),0);
});
test('S-8 borrows hull geometry and never modifies or disposes original material',()=>{
  const source=createShipModel();
  const mesh=source.children[0], material=mesh.material;
  let sourceDisposals=0;
  mesh.geometry.addEventListener('dispose',()=>sourceDisposals++);
  material.addEventListener('dispose',()=>sourceDisposals++);
  const vehicle=createLessonVehicle(source,{mobile:true});
  vehicle.update({hM:2000,throttle01:.8,coneAgeS:.35,geometricDisk01:0,visualTimeS:1,effects:new Set(['E05','E08'])});
  assert.equal(vehicle.diagnostics().coneVisible,true);
  assert.equal(vehicle.diagnostics().portCount,2);
  assert.equal(vehicle.diagnostics().plumeActive,true);
  vehicle.update({hM:400000,throttle01:0,coneAgeS:.35,geometricDisk01:1,visualTimeS:1,effects:new Set(['E05','E08'])});
  assert.equal(vehicle.diagnostics().coneVisible,false);
  assert.equal(vehicle.diagnostics().plumeActive,false);
  vehicle.dispose();vehicle.dispose();
  assert.equal(sourceDisposals,0);
  assert.equal(material.toneMapped,false);
  assert.equal(mesh.material,material);
  assert.equal(source.children[0],mesh);
  mesh.geometry.dispose();material.dispose();
});
test('S-8 uses named main nozzle sockets on a borrowed exterior',()=>{
  const hull=createShipModel();
  for(const [name,x] of [['NozzleMainL',-.27],['NozzleMainR',.27]]){
    const p=new THREE.Object3D();p.name=name;p.position.set(x,-.01,.502);hull.add(p);
  }
  const vehicle=createLessonVehicle(hull);
  const sockets=vehicle.object.children.filter(c=>c.name==='Sky lesson · plume socket');
  assert.equal(sockets.length,2);
  assert.ok(sockets.every(c=>Math.abs(c.position.z-.502)<1e-5));vehicle.dispose();
  hull.children[0].geometry.dispose();hull.children[0].material.dispose();
});
