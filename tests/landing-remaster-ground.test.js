import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as T from 'three';
import { prepareGround, findExit } from '../src/landing/remaster/ground.js';
import { buildField } from '../src/landing/remaster/ground-field.js';
import { drawLandingGround, drawExpeditionGround } from '../src/landing/remaster/ground-art.js';
import { evaluateSite, fitPlane, solveSite, siteTransform } from '../src/landing/remaster/site-solver.js';
import { getSurfaceCard, SURFACE_CARDS } from '../src/surface/cards/index.ts';
import { readDem, gridMatches } from '../src/surface/core/terrain/dem.ts';
import { siteFrame } from '../src/surface/core/frame.ts';
import { mulberry32 } from '../src/surface/core/random.ts';
import { LANDING_CARDS } from '../src/landing/landing-core.js';

const close=(p,q,e=1e-7)=>assert.ok(Math.abs(p-q)<=e,p+' != '+q);
const local=path=>readFile(new URL('../public'+path,import.meta.url));
const survey=(t,f=async p=>new Response(await local(p)))=>t.mock.method(globalThis,'fetch',f);
const measured=SURFACE_CARDS.flatMap(c=>c.sites.filter(s=>s.terrain.kind!=='recipe'));

test('all eight original DEM patches decode every signed-centimetre grid sample in east/south order',async t=>{
  survey(t);
  assert.equal(measured.length,8);
  for(const site of measured) {
    const spec=site.terrain;
    const patch=await readDem(spec,site);
    const bin=await local('/surface/terrain/'+spec.patch+'.bin');
    const {cols,rows,origin,cellM,cellXM=cellM}=patch.meta;
    close(patch.height(0,0),0,1e-8);
    for(let j=0;j<rows;j++) for(let i=0;i<cols;i++) {
      const y=patch.height(origin.x+i*cellXM,origin.z+j*cellM);
      close(y,bin.readInt16LE((j*cols+i)*2)/100,1e-8);
    }
    assert.ok(!gridMatches({...patch.meta,origin:{x:0,z:0}},spec));
    if(spec.detail==='regional') assert.ok(!gridMatches({...patch.meta,cellXM:undefined},spec));
  }
});

test('wrong site, missing survey, wrong version, foreign bytes and abort never masquerade as observations',async t=>{
  let fault='version';
  survey(t,async path=>{
    const bytes=await local(path);
    if (fault==='version'&&path.endsWith('.json')) return Response.json({...JSON.parse(bytes),tool:'v99'});
    if (fault==='foreign'&&path.endsWith('.bin')) return new Response(await local('/surface/terrain/io/regional-v1.bin'));
    if (fault==='missing') return new Response(null,{status:404});
    return new Response(bytes);
  });
  for(const kind of ['version','missing','foreign']) {
    fault=kind;
    const g=await prepareGround('europa','europa-field');
    assert.equal(g.snapshot.evidence,'education');
    assert.deepEqual(g.provenance.sourceIds,[]);
    assert.equal(g.provenance.cellM,undefined);
  }
  await assert.rejects(prepareGround('mars','wrong-site'));
  await assert.rejects(prepareGround('jupiter','jupiter-clouds'));
  await assert.rejects(prepareGround('venus','venera13'),/샛별호/);
  await assert.rejects(prepareGround('moon','apollo11',AbortSignal.abort()),{name:'AbortError'});
});

test('the Pluto peak transitions continuously through the centre of the DEM',async t=>{
  survey(t);
  const g=await prepareGround('pluto','pluto-field');
  for (let i=-48;i<=48;i++) for (let j=-48;j<=48;j++) {
    const x=i*.25,z=j*.25,h=g.height(x,z);
    assert.ok(Math.abs(g.height(x+.25,z)-h)<.06);
    assert.ok(Math.abs(g.height(x,z+.25)-h)<.06);
  }
});

test('support envelope checks slopes, holes, swept clearances, missing pads and unstable mass centres',()=>{
  for (const slope of [0,3,5,8,8.01]) {
    const p=evaluateSite({height:x=>Math.tan(slope*Math.PI/180)*x});
    if (slope>8) { assert.equal(p.reject,'slope'); continue; }
    close(p.slopeDeg,slope);
    close(Math.acos(p.tiltNormal[1])*180/Math.PI,Math.min(slope,5),1e-5);
    assert.ok(p.clearanceM>=.25&&p.stabilityM>=.25&&p.correctionM<=.25);
    assert.ok(p.contacts.every(q=>q.ankleDeg<=12&&q.strokeM.length===5&&q.residualM<=.02));
  }
  assert.equal(fitPlane([{x:0,y:1,z:2},{x:0,y:2,z:3},{x:0,y:3,z:4}]),null);
  assert.equal(evaluateSite({height:(x,z)=>Math.hypot(x,z+3.65)<.2?-.24:0}).reject,'pad-rim');
  assert.equal(evaluateSite({height:()=>0,rocks:[{x:2.3,z:1.5,r:.4}]}).reject,'obstacle');
  assert.equal(evaluateSite({height:()=>0,massCenter:{x:0,y:2,z:6}}).reject,'stability');
  assert.equal(solveSite({height:()=>NaN}).reject,'no-site');
  assert.equal(findExit({hazard:()=> 'blocked'},{x:0,z:0},0),null);
});

test('stitched LOD fans use the same triangles for height queries and drawing, including the mobile contact lattice',()=>{
  const f=buildField((x,z)=>Math.sin(x*.7)*Math.cos(z*.3),{x:-5.5,z:1.75},'moon');
  const {position,index}=f;
  let twiceArea=0;
  for(let k=0;k<index.length;k+=3) {
    const a=index[k]*3,b=index[k+1]*3,c=index[k+2]*3;
    const area=(position[c]-position[a])*(position[b+2]-position[a+2])-(position[b]-position[a])*(position[c+2]-position[a+2]);
    assert.ok(area>0);
    twiceArea+=area;
    const center=j=>(position[a+j]+position[b+j]+position[c+j])/3;
    close(f.height(center(0),center(2)),center(1),.00001);
  }
  assert.equal(twiceArea,2*51200**2);
});

test('map, vessel and longitude seam transforms round-trip without writing placeholder coordinates',()=>{
  for(const angle of [-.43,.13,2.1]) {
    const transform=siteTransform({x:6,z:-11},angle), p=transform.toMap(1,4), q=transform.toLocal(p.x,p.z);
    close(q.x,1); close(q.z,4);
  }
  for(const lat of [.67,18.4,-74.98]) {
    const frame=siteFrame(lat,179.98,1737400);
    const a=frame.toLocal(lat+.003,-179.99);
    const q=frame.toGeographic(a.x,a.z);
    close(q.latDeg,lat+.003); close(q.lonDeg,-179.99);
  }
  for(const id of ['phobos','deimos','earth']) assert.equal(getSurfaceCard(id).sites[0].latDeg,null);
});

test('landing and expedition reuse the same measured mesh, obstacles, pose and contact heights',async t=>{
  survey(t);
  for(const id of ['moon','mars','enceladus','deimos']) {
    const body=getSurfaceCard(id),site=body.sites.at(-1);
    const a=await prepareGround(id,site.id), b=await prepareGround(id,site.id,undefined,{fullSearch:true});
    assert.deepEqual(a.snapshot,structuredClone(b.snapshot));
    assert.deepEqual(a.terrain.rocks,b.terrain.rocks);
    if (id==='moon') {
      assert.ok(a.report.tested<3);
      assert.ok(b.report.tested>1500);
      assert.notDeepEqual(a.anchor,{x:0,z:0});
    }
    if (id==='deimos') {
      assert.equal(a.snapshot.adjustment.innerM,6);
      assert.equal(a.evidenceAt(0,0),'education');
    }
    if (id==='enceladus') {
      assert.equal(a.terrain.evidenceAt(-450,-260),'education');
      assert.equal(a.exitPose,null);
    } else {
      assert.ok(a.terrain.hazard(a.anchor.x,a.anchor.z));
      assert.equal(a.terrain.hazard(a.exitPose.x,a.exitPose.z),null);
    }
    const random=mulberry32(a.snapshot.seed);
    for(let i=0;i<100;i++) {
      const x=(random()-.5)*21,z=(random()-.5)*21,p=a.toMap(x,z);
      close(a.height(x,z)+a.datumY,b.terrain.height(p.x,p.z));
      close(Math.hypot(...a.normal(x,z)),1);
    }
    for(const p of a.contacts) close(a.height(p.x,p.z),p.y,.0001);
    const scene=new T.Scene();
    const landing=drawLandingGround(scene,LANDING_CARDS[id],true,{ground:a,part:()=>null});
    const stage=new T.Scene();
    drawExpeditionGround(stage,b.terrain,body.ground,false);
    const mesh=stage.getObjectByName('terrain');
    assert.deepEqual(mesh.geometry.index.array,landing.mesh.geometry.index.array);
    assert.deepEqual(mesh.geometry.attributes.position.array,landing.mesh.geometry.attributes.position.array);
    assert.equal(!!stage.getObjectByName('landed surveyor'),!!a.exitPose);
  }
});
