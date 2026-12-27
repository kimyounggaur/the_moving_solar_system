// Offline validation of emitted bytes, including actual Meshopt decoding. No
// fetch from the test suite or the production build, even for broken files.
import {sitesFor} from './model-catalog.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import validator from 'gltf-validator';
import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { catalog, directory, sources } from './model-catalog.mjs';
import { flatten } from './model-kit.mjs';

const read = path=>readFileSync(new URL(path,directory));
const json = path=>JSON.parse(read(path));
const sha = data=>createHash('sha256').update(data).digest('hex');
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const required = {
  'surveyor-hull':['ForeMount','PortMount','StarboardMount','ShieldSocket','ThrusterL','ThrusterR','ThrusterMain'],
  'cockpit-landing':['Eye'], 'gear-strut':['Mount','Barrel','Shock','Ankle','Shoe','Contact'],
  'retro-nozzle':['Exhaust'], 'dock-clamp':['JawL','JawR','Latch'], 'dock-anchor':['AnchorSlide','Contact'],
  'entry-shield':['Shield'], canopy:['Panel'], 'probe-carrier':['Socket','LatchL','LatchR','Pusher'],
  'probe-core':['Capsule','Attach','Shield','Antenna','SensorSocket','CamDown'],
  'sky-crane':['CraneRoot','Bridle1','Bridle2','Bridle3','EngineL','EngineR','Electrical','Cutter'],
  'venus-entry':['shield'],'venus-lander':['plate','armPivot','band'],'venus-balloon':['env','lamp'],
  'stripe-edge':['JetOrigin'],'vent-rim':['Vent'],'titan-chute-pack':['LidL','LidR'],
};
for(let i=1;i<=8;i++) {
  required.canopy.push('Rim0'+i);
  required['probe-core'].push('Line0'+i);
}

function meshTriangles(mesh) {
  const geo=mesh.geometry;
  const {position,normal,color}=geo.attributes;
  assert.equal(position.count,normal.count);
  assert.equal(position.count,color.count);
  assert.equal(geo.index.count%3,0);
  const a=new Vector3(),b=a.clone(),c=a.clone();
  for(let i=0;i<position.count;i++) {
    assert.ok(Math.abs(a.fromBufferAttribute(normal,i).lengthSq()-1)<.0001,'non-unit normal');
    assert.ok(a.fromBufferAttribute(position,i).toArray().every(Number.isFinite),'invalid position');
  }
  for(let i=0;i<geo.index.count;i+=3) {
    a.fromBufferAttribute(position,geo.index.getX(i));
    b.fromBufferAttribute(position,geo.index.getX(i+1)).sub(a);
    c.fromBufferAttribute(position,geo.index.getX(i+2)).sub(a);
    assert.ok(b.cross(c).lengthSq()>1e-20,'invalid face or index');
  }
  return geo.index.count/3;
}

async function checkVariant(part,bodyId,tier) {
  const v=part[tier];
  assert.equal(v.url,bodyId+'/'+part.id+'/'+tier+'.glb');
  const bytes=read(v.url);
  assert.equal(bytes.length,v.bytes); assert.equal(sha(bytes),v.sha256);
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(4),2); assert.equal(bytes.readUInt32LE(8),bytes.length);
  assert.equal(bytes.toString('ascii',16,20),'JSON');
  const end=20+bytes.readUInt32LE(12);
  assert.equal(end+8+bytes.readUInt32LE(end),bytes.length);
  assert.equal(bytes.readUInt32LE(end+4),0x004e4942);
  const doc=JSON.parse(bytes.subarray(20,end));
  assert.ok(!doc.images && !doc.textures && !doc.buffers.some(buffer=>'uri' in buffer),'external reference');
  assert.deepEqual(doc.extensionsRequired,['EXT_meshopt_compression']);
  assert.deepEqual(doc.nodes.map(n=>n.name),part.nodes);
  assert.equal(doc.materials.length,v.materials);
  // Khronos validates the glTF envelope. EXT_meshopt_compression is an
  // informational notice there, so also inspect every decoded triangle below.
  const report=await validator.validateBytes(bytes);
  const issues=report.issues;
  if(issues.numErrors || issues.numWarnings)
    throw Error(JSON.stringify(issues.messages.filter(item=>item.severity<=1)));
  const gltf=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const scene=gltf.scene, root=scene.children[0];
  assert.deepEqual(root.scale.toArray(),[1,1,1]);
  assert.deepEqual(root.quaternion.toArray(),[0,0,0,1]);
  scene.updateMatrixWorld(true);
  for(const name of part.nodes) {
    const node=scene.getObjectByName(name);
    assert.ok(node,'missing '+name);
    const target=new Vector3(...part.sockets[name]);
    assert.ok(node.getWorldPosition(new Vector3()).distanceTo(target)<=.005,'pivot drift '+name);
  }
  if(part.id==='canopy') assert.deepEqual(scene.getObjectByName('Panel').morphTargetDictionary,{folded:0,collapsed:1});
  const contactY=part.id==='gear-strut' ? -2 : part.id==='venus-lander' ? 0
    : /-(foot|pad)$/.test(part.id) ? -.12 : null;
  if(contactY!==null) assert.ok(Math.abs(new Box3().setFromObject(scene,true).min.y-contactY)<.001,'contact height');
  let triangles=0;
  scene.traverse(n=>{ if(n.isMesh) triangles+=meshTriangles(n); });
  assert.ok(triangles>0);
  assert.equal(triangles,v.triangles);
  if(tier==='mobile' && part.id==='perseverance-deploy') assert.ok(triangles<=26000);
  if(tier==='mobile' && part.id==='sky-crane') assert.ok(triangles<=14000);
}

async function checkPart(bodyId,part,spec) {
  const folder=bodyId+'/'+spec.id+'/';
  const card=json(folder+'asset.json');
  assert.deepEqual(card.sources,[sources[spec.source]]);
  assert.deepEqual(card.sourceIds,[spec.source]);
  assert.equal(part.role,spec.role);
  assert.equal(card.bodyId,bodyId);
  assert.equal(card.version,1);
  for(const [key,value] of Object.entries(part)) assert.deepEqual(card[key],value);
  const png=read(folder+'preview.png');
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16),1024); assert.equal(png.readUInt32BE(20),1024);
  assert.equal(png[25],6); // RGBA
  const names=flatten(spec.make(false,bodyId)).map(n=>n.name);
  assert.deepEqual(part.nodes,names);
  for(const name of required[part.id]??[]) assert.ok(names.includes(name),'missing '+name);
  if(part.id==='perseverance-deploy') {
    for(const [key,count] of [['wheel_',6],['steer_',4],['rocker_',2],['bogie_',2]])
      assert.equal(names.filter(name=>name.startsWith(key)).length,count);
  }
  for(const tier of ['mobile','high']) await checkVariant(part,bodyId,tier);
}

const index=json('index.json');
assert.equal(index.version,1);
assert.equal(Object.keys(index.bodies).length,19);
assert.equal(sha(readFileSync(new URL('../../'+sources.perseverance.parent,import.meta.url))),sources.perseverance.parentSha256);
let count=0;
const common=json('common/manifest.json');
for(const [bodyId,specs] of Object.entries(catalog)){
  const url=bodyId+'/manifest.json';
  if(bodyId!=='common') assert.deepEqual(index.bodies[bodyId],{enabled:true,url,sites:sitesFor(bodyId)});
  const manifest=json(url);
  assert.deepEqual(manifest.sites,sitesFor(bodyId));
  assert.equal(manifest.version,1); assert.equal(manifest.bodyId,bodyId);
  assert.deepEqual(manifest.parts.map(p=>p.id),specs.map(s=>s.id));
  for(const tier of ['high','mobile']){
    const all=bodyId==='common'?common.parts:[...common.parts,...manifest.parts];
    assert.ok(all.reduce((sum,p)=>sum+p[tier].bytes,0)<=(tier==='high'?25:8)*1e6,'asset budget');
  }
  for(const [i,part] of manifest.parts.entries()){
    try {
      const spec=specs[i];
      assert.deepEqual(manifest.sources[spec.source],sources[spec.source]);
      await checkPart(bodyId,part,spec);
      count+=2;
    } catch(error) { throw new Error('Invalid '+bodyId+'/'+part.id,{cause:error}); }
  }
}
console.log('Validated '+count+' GLBs, '+count/2+' previews and '+Object.keys(index.bodies).length+' body manifests.');
