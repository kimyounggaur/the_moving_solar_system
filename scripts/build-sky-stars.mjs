// Offline generator. Extract npm pack d3-celestial@0.7.35 first. No catalogue fetch at build or runtime.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const input = process.argv[2];
if (!input) throw Error('node scripts/build-sky-stars.mjs <extracted d3-celestial@0.7.35 package>');
const output = 'public/sky';
mkdirSync(output,{recursive:true});
const hash = b => createHash('sha256').update(b).digest('hex');
const sources = {}, files = {};
function read(name, expected) {
  const bytes = readFileSync(join(input,'data',name));
  assert.equal(hash(bytes),expected,name+' source changed');
  sources[name]=expected;
  return JSON.parse(bytes).features;
}
function save(name, bytes) {
  writeFileSync(join(output,name),bytes);
  files[name]={bytes:Buffer.byteLength(bytes),sha256:hash(bytes)};
}
function packPoint(buffer, offset, [ra,dec]) {
  assert.ok(Number.isFinite(ra) && Number.isFinite(dec) && Math.abs(dec) <= 90);
  buffer.writeUInt16LE(Math.round(((ra % 360)+360)%360/360*65536)%65536,offset);
  buffer.writeUInt16LE(Math.round((dec+90)/180*65535),offset+2);
}
const stars=read('stars.6.json','0297b8fa3adfbce1dc26566f61c4abcc1df4f29c6a28729ca06b56d1c6d25602')
  .sort((a,b)=> a.properties.mag - b.properties.mag || a.id-b.id);
const counts=[4,5,6].map(m=>stars.filter(s=>s.properties.mag<=m).length);
assert.deepEqual(counts,[519,1627,5044]);
const out=Buffer.alloc(stars.length*6);
const quant = (value,lo,hi)=>Math.round(Math.max(0,Math.min(1,(value-lo)/(hi-lo)))*254);
let neutral=0,clipped=0;
stars.forEach(({geometry,properties:{mag,bv}},index)=>{
  const offset=index*6;
  assert.ok(Number.isFinite(mag) && mag>=-2 && mag<=6);
  packPoint(out,offset,geometry.coordinates);
  out[offset+4]=quant(mag,-2,6);
  if(bv == null || bv==='' || !Number.isFinite(+bv)) {
    neutral++;
    out[offset+5]=255;
  } else {
    if (+bv<-.5 || +bv>2.5) clipped++;
    out[offset+5]=quant(+bv,-.5,2.5);
  }
});
save('stars.bin',out);
save('stars-mobile.bin',out.subarray(0,counts[1]*6));
const lines = read('constellations.lines.json','294f66bef5d5cf50b1e17f16d2efa1d97a15131612c68dd935adef6e7373e13c');
const lineOut=Buffer.alloc(3900);
let cursor=0;
const ids=[...new Set(lines.map(row=>row.id))].sort();
assert.equal(ids.length,88);
for(const group of lines){
  lineOut[cursor++]=ids.indexOf(group.id);
  lineOut[cursor++]=group.geometry.coordinates.length;
  for(const path of group.geometry.coordinates){
    assert.ok(path.length>=2 && path.length<256);
    lineOut[cursor++]=path.length;
    for(const point of path) {
      packPoint(lineOut,cursor,point);
      cursor+=4;
    }
  }
}
assert.equal(cursor,lineOut.length);
save('lines.bin',lineOut);
const metadata={
  lineFormat:'89 groups: uint8 sorted IAU id index, uint8 path count; each path: uint8 point count, packed RA and Dec pairs', ids,
  schema:1,source:'https://registry.npmjs.org/d3-celestial/-/d3-celestial-0.7.35.tgz',sources,files,
  counts,firstHip:stars.slice(0,5).map(s=>s.id),polaris:stars.findIndex(s=>s.id===11767),neutral,clipped,
  format:'LE J2000 uint16 RA 0..360 circular /65536, uint16 Dec -90..90 /65535, uint8 mag -2..6 /254, uint8 B-V -0.5..2.5 /254 (255 unknown). Round to nearest.',
};
writeFileSync(join(output,'catalog.json'), JSON.stringify(metadata,null,2)+'\n');
writeFileSync(join(output,'CREDITS.txt'),[
  '하늘 자료 출처 · 2026-12-13',
  'XHIP Extended Hipparcos Compilation (Anderson & Francis, 2012), VizieR V/137D. 적경·적위·등급·색지수 일부를 반올림해 사용했습니다.',
  'https://vizier.cds.unistra.fr/viz-bin/VizieR?-source=V/137D',
  'This research has made use of the VizieR catalogue access tool, CDS, Strasbourg, France (DOI: 10.26093/cds/vizier).',
  'Constellation outlines and asterisms · IAU / Olaf Frohn (d3-celestial). 별자리 선은 교육용 모형입니다.',
  'https://www.iau.org/IAU/Astronomy-FAQs/Constellations.aspx',
  'd3-celestial 0.7.35 · https://github.com/ofrohn/d3-celestial',
  readFileSync(join(input,'LICENSE'),'utf8').replaceAll('\r','').trim(),'',
].join('\n'));
