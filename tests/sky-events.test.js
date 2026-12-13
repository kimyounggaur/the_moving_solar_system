import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { decodeEvents, adjacentEvent } from '../src/real-orbits/events.js';
const raw = readFileSync(new URL('../public/real-orbits/events.json',import.meta.url));
const source = JSON.parse(raw);
const rows = decodeEvents(source);
const by = kind => rows.filter(e=>e.kind===kind);
const at = (kind, iso) => by(kind).find(e=>new Date(e.peakUtcSec*1000).toISOString().startsWith(iso));
test('event manifest has all six base categories, stable IDs and valid comet candidates', () => {
  assert.deepEqual(['solar','lunar','supermoon','opposition','inferior','season'].map(k=>by(k).length),[203,207,362,395,344,364]);
  assert.equal(new Set(rows.map(e=>e.id)).size,rows.length);
  assert.ok(rows.every((e,i)=>Number.isSafeInteger(e.peakUtcSec) && (!i || e.peakUtcSec >= rows[i-1].peakUtcSec)));
  assert.equal(source.fullMoons,1126);
  assert.ok(by('perihelion').length>100);
  assert.equal(by('perihelion').filter(e=>e.bodyId==='1P').length,2);
  assert.equal(by('perihelion').filter(e=>e.bodyId==='C/2024 G3').length,1);
  assert.ok(gzipSync(raw,{level:9}).length<=25000);
  assert.throws(()=>decodeEvents({}));
});
test('global and Seoul contacts are separate',()=>{
  const sun = at('solar','2027-08-02');
  assert.equal(sun.subtype,'total');
  assert.ok(Math.abs(sun.pointDeg.lat-25.5)<.2 && Math.abs(sun.pointDeg.lon-33.2)<.2);
  const {subtype,seoul,peakUtcSec} = at('solar','2035-09-02');
  assert.equal(subtype,'total');
  assert.equal(seoul.subtype,'partial');
  assert.ok(Math.abs(seoul.obscuration01-.965)<.005);
  assert.notEqual(seoul.peakUtcSec,peakUtcSec);
  assert.ok(Math.abs(seoul.peakUtcSec-Date.parse('2035-09-02T09:45+09:00')/1000)<=60);
  const moon=at('lunar','2028-12-31');
  assert.ok(Math.abs(moon.peakUtcSec-Date.parse('2029-01-01T01:51+09:00')/1000)<=60);
  assert.equal(moon.subtype,'total');
  assert.equal(moon.seoul.visibility,'peak');
  assert.ok(Math.abs(moon.totalSec/60-72)<=1);
  assert.equal(at('lunar','2029-06-26').seoul.visibility,'none');
  assert.equal(at('opposition','2027-02-19').bodyId,'mars');
});
test('ordered cursor traverses simultaneous events and respects both limits',()=>{
  const [a,b,c]=['a','b','c'].map((id,i)=>({id,peakUtcSec: i===2?1200:900}));
  const list = [a,b,c];
  assert.equal(adjacentEvent(list,900,1,'a'),b);
  assert.equal(adjacentEvent(list,900,-1,'b'),a);
  assert.equal(adjacentEvent(list,900,1),c);
  assert.equal(adjacentEvent(list,1200,1),null);
  assert.equal(adjacentEvent(list,900,-1),null);
});

test('inner conjunctions and outer oppositions are counted once per planet',()=>{
  const counts = ['mercury','venus','mars','jupiter','saturn','uranus','neptune']
    .map(id=>rows.filter(e=>e.bodyId===id).length);
  assert.deepEqual(counts,[287,57,43,84,88,90,90]);
  assert.ok(by('lunar').every(e=>e.seoul.contactsUtcSec.length>=2));
  assert.ok(by('solar').filter(e=>e.subtype==='partial').every(e=>!e.pointDeg));
});

test('source hash and opposition distances match the original simultaneous vectors', async () => {
  const {createHash}=await import('node:crypto');
  const {createRequire}=await import('node:module');
  const A=createRequire(import.meta.url)('astronomy-engine');
  const sky=readFileSync(new URL('../public/real-orbits/sky.json',import.meta.url));
  assert.equal(source.sourceHash,createHash('sha256').update(sky).digest('hex'));
  for (const event of by('opposition')) {
    const date=new Date(event.peakUtcSec*1000);
    const name=event.bodyId[0].toUpperCase()+event.bodyId.slice(1);
    const p=A.HelioVector(name,date),e=A.HelioVector('Earth',date);
    const distance=Math.hypot(p.x-e.x,p.y-e.y,p.z-e.z)*A.KM_PER_AU;
    // UTC rounding to a second bounds displacement by half a second of motion.
    assert.ok(Math.abs(distance-event.distanceKm)<30, event.id);
  }
});
