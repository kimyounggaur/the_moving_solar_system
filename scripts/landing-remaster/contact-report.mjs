// Re-run the full candidate search against the locally shipped survey rasters.
// No browser, renderer, external data server, GPU or stored progress required.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { prepareGround } from '../../src/landing/remaster/ground.js';
import { SURFACE_CARDS } from '../../src/surface/cards/index.ts';
import { readDem } from '../../src/surface/core/terrain/dem.ts';

const root=new URL('../../public/',import.meta.url);
const output=new URL('../../docs/qa/landing-remaster/',import.meta.url);
const prior=globalThis.fetch;
globalThis.fetch=async input=>{
  assert.match(input,/^\/surface\/terrain\/[\w/-]+\.(bin|json)$/);
  return new Response(await readFile(new URL(input.slice(1),root)));
};
const rows=[];
try {
  for (const body of SURFACE_CARDS) {
    const id=body.bodyId;
    if (body.families[0]==='probe'||id==='venus') continue;
    const site=body.sites.find(s=>id!=='mars'||s.id==='jezero-real');
    const g=await prepareGround(id,site.id,undefined,{fullSearch:true});
    const {anchor,headingRad,mapVersion,terrainVersion,evidence,adjustment,seed,siteId,sourceIds}=g.snapshot;
    const {report,contacts,slopeDeg,offsetY,datumY,tiltNormal,residualM,correctionM,clearanceM,stabilityM,exitPose}=g;
    assert.ok(residualM<=.02 && correctionM<=.25 && clearanceM>=.25 && stabilityM>=.25);
    assert.ok(exitPose || body.families[0]==='lander');
    if (site.terrain.kind!=='recipe') assert.equal(evidence,'mixed');
    for (const p of contacts) assert.ok(Math.abs(g.height(p.x,p.z)-p.y)<.00001);
    const raw={};
    if (id==='moon'||id==='mars') {
      const dem=await readDem(site.terrain,site);
      raw.padHeightsM=contacts.map(p=>dem.height(p.x,p.z));
      raw.rangeM=Math.max(...raw.padHeightsM)-Math.min(...raw.padHeightsM);
      assert.ok(Math.abs(raw.rangeM-(id==='moon'?1.001:.104))<.001);
      const [w,n,e,s]=g.snapshot.extentM;
      raw.samples=[0,n,s].flatMap(z=>[0,w,e].map(x=>({x,z,originalM:dem.height(x,z),meshM:g.terrain.height(x,z)})));
    }
    rows.push({bodyId:id,siteId,mapVersion,terrainVersion,sourceIds,evidence,seed,anchor,headingRad,datumY,offsetY,
      slopeDeg,tiltNormal,adjustment,report,residualM,correctionM,clearanceM,stabilityM,contacts,exitPose,
      triangles:g.terrain.remasterField.index.length/3,raw});
  }
} finally {
  globalThis.fetch=prior;
}
const text=JSON.stringify({version:1,units:'metres, clockwise radians from north, slope/ankle degrees',
  compressionFractions:[0,.25,.5,.75,1],rows},(_,value)=>typeof value==='number'?Number(value.toFixed(8)):value,2)+'\n';
const file=new URL('contact-report.json',output);
if (process.argv.includes('--check')) assert.equal(await readFile(file,'utf8'),text);
else {
  await mkdir(output,{recursive:true});
  await writeFile(file,text);
  assert.equal(await readFile(file,'utf8'),text);
}
console.log(rows.length+' solid-body contact solutions verified');
