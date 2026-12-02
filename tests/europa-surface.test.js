import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { MeshStandardMaterial, Texture } from 'three';
import { urlFor } from '../src/textures.js';
import { europaEffectiveQuality, createEuropaSurface } from '../src/europa-surface.js';

function dimensions(path) {
  const b=readFileSync(new URL('../public/'+path.replace('./',''), import.meta.url));
  assert.equal(b.toString('ascii',0,4),'RIFF');
  assert.equal(b.toString('ascii',8,12),'WEBP');
  if(b.toString('ascii',12,16)==='VP8X') return [b.readUIntLE(24,3)+1,b.readUIntLE(27,3)+1];
  if(b.toString('ascii',12,16)==='VP8 ') return [b.readUInt16LE(26)&0x3fff,b.readUInt16LE(28)&0x3fff];
  if(b.toString('ascii',12,16)==='VP8L') { const n=b.readUInt32LE(21);return [(n&0x3fff)+1,((n>>14)&0x3fff)+1]; }
  assert.fail('unsupported WebP header');
}
test('Europa has real registered WebP tiers',()=>{
  assert.deepEqual(dimensions(urlFor('europa','standard')),[1024,512]);
  assert.deepEqual(dimensions(urlFor('europa','high')),[2048,1024]);
  assert.deepEqual(dimensions(urlFor('europa','ultra')),[4096,2048]);
  assert.equal(europaEffectiveQuality('ultra',{mobile:true}),'high');
  assert.equal(europaEffectiveQuality('ultra',{maxTextureSize:2048}),'high');
  assert.equal(europaEffectiveQuality('high',{maxTextureSize:1024}),'standard');
});
const wait=()=>new Promise(resolve=>setImmediate(resolve));
test('late detail map does not replace the standard; only current detail is retained',async()=>{
  const material=new MeshStandardMaterial(), maps={standard:new Texture(),high:new Texture(),ultra:new Texture()};
  let highResolve, ultraResolve;
  const released=[];
  const manager=createEuropaSurface({material,load:t=>t==='standard'?Promise.resolve(maps.standard):
    new Promise(resolve=>{if(t==='high')highResolve=resolve;else ultraResolve=resolve;}),
    release:(t,m)=>released.push([t,m])});
  await manager.request('standard');
  const high=manager.request('high');await wait();
  const ultra=manager.request('ultra');await wait();
  await manager.request('standard');
  highResolve(maps.high);ultraResolve(maps.ultra);
  await Promise.all([high,ultra]);
  assert.equal(material.map,maps.standard);
  assert.deepEqual(manager.getState().retained,['standard']);
  assert.deepEqual(released.map(x=>x[0]).sort(),['high','ultra']);
  const fresh=manager.request('high');await wait();const freshMap=new Texture();highResolve(freshMap);await fresh;
  assert.equal(manager.getState().effectiveQuality,'high');
  assert.equal(material.map,freshMap);
  await manager.request('standard');assert.equal(material.map,maps.standard);
  assert.deepEqual(manager.getState().retained,['standard']);
});
test('map failure retains fallback, retries explicitly, and reports actual quality',async()=>{
  const base=new Texture(), detail=new Texture();
  let fail=true; const material=new MeshStandardMaterial();
  const manager=createEuropaSurface({material,load:async t=>{if(t==='standard')return base;if(fail)throw Error('404');return detail;},release:()=>{}});
  await manager.request('high');
  assert.equal(material.map,base);assert.equal(manager.getState().error,'detail');
  assert.equal(manager.getState().effectiveQuality,'standard');
  fail=false;await manager.request('high',{}, {retry:true});
  assert.equal(material.map,detail);assert.equal(manager.getState().error,null);
});
test('standard and detail failure exposes no map; retry can recover',async()=>{
  const material=new MeshStandardMaterial();let fail=true;
  const manager=createEuropaSurface({material,load:async()=>{if(fail)throw Error('404');return new Texture();},release:()=>{}});
  await manager.request('high');assert.equal(manager.getState().error,'standard');assert.equal(manager.getState().ready,false);
  fail=false;await manager.request('high',{}, {retry:true});
  assert.equal(manager.getState().ready,true);
});
