import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {validateAsset,selectAssets,createTicketGate,modelForQuality} from '../src/remaster/registry.js';
import {filterGalleryAssets,galleryBodyLabel,galleryBodyName,galleryBodyOptions} from '../src/remaster/gallery-search.js';
const c=JSON.parse(readFileSync(new URL('../src/remaster/catalog.json',import.meta.url)));
test('NASA manifest references real GLB and keeps local terrain separate',()=>{
  assert.ok(c.length>=100); assert.equal(new Set(c.map(x=>x.id)).size,c.length);
  for(const a of c){assert.ok(validateAsset(a));if(a.kind==='reference')continue;if(a.kind==='image'){const b=readFileSync(new URL('../public'+a.image,import.meta.url));assert.equal(createHash('sha256').update(b).digest('hex'),a.imageSha);continue;}const b=readFileSync(new URL('../public'+a.model,import.meta.url));assert.equal(b.subarray(0,4).toString(),'glTF');assert.equal(b.readUInt32LE(8),b.length);assert.equal(createHash('sha256').update(b).digest('hex'),a.modelSha);assert.equal(a.physicalUnitsVerified,false);const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());assert.ok(j.meshes?.length);if(a.preview)assert.ok(readFileSync(new URL('../public'+a.preview,import.meta.url)).length>1000);}
  assert.equal(c.filter(x=>x.kind==='local-terrain').length,5);
  assert.equal(selectAssets(c,'mars')[0].id,'mars-block-island');
  assert.equal(validateAsset({...c[0],model:'/other.glb'}),false);
});
test('request generation prevents stale async results',()=>{const g=createTicketGate();let x=g.next(),y=g.next();assert.equal(g.valid(x),false);assert.equal(g.valid(y),true);g.cancel();assert.equal(g.valid(y),false);});

test('Perseverance is independently searchable and backed by the validated gallery assets',()=>{
  const rover=c.find(a=>a.id==='mars-2020-perseverance');
  assert.ok(rover);
  assert.equal(rover.bodyId,'mars'); assert.equal(rover.kind,'mission');
  assert.match(rover.title,/퍼서비어런스/); assert.match(rover.description,/Perseverance/);
  assert.equal(rover.source,'https://science.nasa.gov/3d-resources/mars-2020-perseverance-rover/');
  assert.match(rover.sourceSha,/^[a-f0-9]{64}$/);
  const model=readFileSync(new URL('../public'+rover.model,import.meta.url));
  assert.equal(model.length,rover.bytes);
  const j=JSON.parse(model.subarray(20,20+model.readUInt32LE(12)).toString());
  assert.deepEqual(new Set(j.animations.map(a=>a.name)),new Set(['drive_cycle','mast_scan','arm_inspect','suspension_demo']));
  assert.equal(j.images.every(i=>i.bufferView!==undefined && i.uri===undefined),true);
  const png=readFileSync(new URL('../public'+rover.preview,import.meta.url));
  assert.equal(png.subarray(1,4).toString(),'PNG');
  assert.equal(png.readUInt32BE(16),512); assert.equal(png.readUInt32BE(20),512);
  assert.ok(c.some(a=>a.id==='curiosity-static'&&a.bodyId==='mars'));
  assert.equal(modelForQuality(rover,'auto',false).model,rover.model);
  assert.equal(modelForQuality(rover,'auto',true).model,rover.mobileModel);
  assert.equal(modelForQuality(rover,'web',true).model,rover.model);
  assert.equal(modelForQuality(rover,'mobile',false).model,rover.mobileModel);
  assert.equal(validateAsset({...rover,mobileModel:'/other.glb'}),false);
  const mobile=readFileSync(new URL('../public'+rover.mobileModel,import.meta.url));
  assert.equal(mobile.length,rover.mobileBytes);
  assert.equal(createHash('sha256').update(mobile).digest('hex'),rover.mobileModelSha);
  const mobileJson=JSON.parse(mobile.subarray(20,20+mobile.readUInt32LE(12)).toString());
  assert.deepEqual(new Set(mobileJson.animations.map(a=>a.name)),new Set(j.animations.map(a=>a.name)));
});

test('gallery search finds newer moons by Korean and normalized English body names',()=>{
  for (const [body, query] of [['enceladus','엔셀라두스'],['deimos','데이모스'],['triton','트리톤'],['charon','카론'],['dione','디오네'],['iapetus','이아페투스'],['mimas','미마스'],['rhea','레아'],['tethys','테티스'],['ariel','아리엘'],['titania','티타니아'],['umbriel','움브리엘']]) {
    const byBody=filterGalleryAssets(c,{body});
    assert.ok(byBody.length,body);
    const en=filterGalleryAssets(c,{query:body.toUpperCase()});
    const ko=filterGalleryAssets(c,{query});
    for(const entry of byBody){assert.ok(ko.includes(entry),entry.id);assert.ok(en.includes(entry),entry.id);}
    assert.equal(galleryBodyName(body),query);
  }
  assert.ok(filterGalleryAssets(c,{query:'ＥＮＣＥＬＡＤＵＳ'}).some(a=>a.bodyId==='enceladus'));
});

test('multi-body archive is reachable from both existing filters without changing catalogue data',()=>{
  const asset=c.find(a=>a.bodyId==='moon, mars');
  assert.ok(asset);
  assert.equal(galleryBodyLabel(asset),'달 · 화성');
  assert.ok(filterGalleryAssets(c,{body:'moon',kind:'reference'}).includes(asset));
  assert.ok(filterGalleryAssets(c,{body:'mars',kind:'reference'}).includes(asset));
  assert.ok(filterGalleryAssets(c,{body:'moon',query:'Skipping Stones'}).includes(asset));
  assert.ok(!filterGalleryAssets(c,{body:'venus',kind:'reference'}).includes(asset));
  assert.equal(asset.bodyId,'moon, mars');
  assert.ok(!galleryBodyOptions(c).includes('moon, mars'));
  assert.ok(galleryBodyOptions(c).includes('moon')&&galleryBodyOptions(c).includes('mars'));
  assert.ok(galleryBodyOptions(c).every(id=>galleryBodyName(id)!==id),'Every current catalogue body has a Korean label');
  assert.equal(filterGalleryAssets(c,{query:'결과가없는문자열'}).length,0);
});
