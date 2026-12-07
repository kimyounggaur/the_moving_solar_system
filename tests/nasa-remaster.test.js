import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {validateAsset,selectAssets,createTicketGate} from '../src/remaster/registry.js';
const c=JSON.parse(readFileSync(new URL('../src/remaster/catalog.json',import.meta.url)));
test('NASA manifest references real GLB and keeps local terrain separate',()=>{
  assert.ok(c.length>=100); assert.equal(new Set(c.map(x=>x.id)).size,c.length);
  for(const a of c){assert.ok(validateAsset(a));if(a.kind==='reference')continue;if(a.kind==='image'){const b=readFileSync(new URL('../public'+a.image,import.meta.url));assert.equal(createHash('sha256').update(b).digest('hex'),a.imageSha);continue;}const b=readFileSync(new URL('../public'+a.model,import.meta.url));assert.equal(b.subarray(0,4).toString(),'glTF');assert.equal(b.readUInt32LE(8),b.length);assert.equal(createHash('sha256').update(b).digest('hex'),a.modelSha);assert.equal(a.physicalUnitsVerified,false);const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());assert.ok(j.meshes?.length);if(a.preview)assert.ok(readFileSync(new URL('../public'+a.preview,import.meta.url)).length>1000);}
  assert.equal(c.filter(x=>x.kind==='local-terrain').length,5);
  assert.equal(selectAssets(c,'mars')[0].id,'mars-block-island');
  assert.equal(validateAsset({...c[0],model:'/other.glb'}),false);
});
test('request generation prevents stale async results',()=>{const g=createTicketGate();let x=g.next(),y=g.next();assert.equal(g.valid(x),false);assert.equal(g.valid(y),true);g.cancel();assert.equal(g.valid(y),false);});
