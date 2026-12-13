import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { stateAt, validateSky } from '../src/real-orbits/ephemeris.js';
import { dateJD } from '../src/real-orbits/calendar.js';
import { select, unpackCatalog } from '../scripts/real-orbits/catalog.mjs';
import { epochs, features } from '../scripts/real-orbits/requests.mjs';
import { fromState, parseRows } from '../scripts/real-orbits/parse.mjs';

const raw = readFileSync(new URL('../public/real-orbits/sky.json',import.meta.url));
const sky = validateSky(JSON.parse(raw));

test('Every named comet and planetary barycentre has a checked orbit across 1980–2070', () => {
  assert.deepEqual(sky.featured.map(b=>b.id),features);
  assert.equal(sky.featured.filter(b=>b.head).length,6);
  assert.equal(sky.planets.length,8);
  for (const body of [...sky.featured,...sky.planets]) {
    const actual=new Set(body.sets.map(el=>el[0]));
    assert.ok(epochs.every(jd=>actual.has(jd)),body.id);
    assert.deepEqual(body.reference.map(v=>v[0]), [sky.epochJD,sky.epochJD-365,sky.epochJD+365]);
    for (const [jd,x,y,z] of body.reference) {
      const p=stateAt(body,jd);
      assert.ok(Math.hypot(x-p.x,y-p.y,z-p.z) <= .005, body.id+' '+jd);
    }
  }
  assert.ok(gzipSync(raw,{level:9}).length<=150000);
});

test('SBDB / Horizons dates agree, both sources are credited and the recent set is disjoint', () => {
  assert.deepEqual(sky.sources.map(s=>s.id),['jpl-sbdb','jpl-horizons']);
  assert.ok(sky.sources.every(s=>s.retrieved===sky.dataDate));
  assert.match(readFileSync(new URL('../src/real-orbits/source-date.ts',import.meta.url),'utf8'),new RegExp(sky.dataDate));
  const names=new Set(sky.featured.map(body=>body.name));
  assert.ok(sky.recent.length>0);
  for(const body of sky.recent) {
    assert.ok(!names.has(body.n));
    assert.ok(!/^\d*D\//.test(body.n));
    assert.ok(!body.id.includes('-'));
    assert.ok(dateJD(body.lo)>=sky.epochJD-731);
    if(body.src==='horizons') assert.equal(body.el[0],sky.epochJD);
    else assert.equal(body.src,'sbdb');
  }
  assert.ok(sky.recent.every(b=>!b.n.includes('C/2026 A1 ')));
  assert.equal(sky.featured.find(b=>b.id==='C/2024 G3').gone.jd,dateJD('2025-01-19'));
});

test('Filter order retains a sungrazer seen after perihelion and rejects a missing breakup date', () => {
  const seed=features.map(id=>({
    id:id==='2I'?'2019 Q4':id==='3I'?'2025 N1':id.replace(/^C\//,''),
    n:id, lo:'2026-12-10', el:[2461387.5,1,.7,20,50,80,2461300],
  }));
  const row={lo:'2026-12-10', el:[2461387.5,.05,.7,20,50,80,2461300]};
  const mock=[
    {...row,id:'1D-A',n:'1D/Example-A'},
    {...row,id:'600P-B',n:'600P/Example-B'},
    {...row,id:'601P',n:'601P/Old',lo:'2024-12-01'},
    {...row,id:'602P',n:'602P/Lost',lo:'2026-03-01'},
    {...row,id:'603P',n:'603P/Survivor'},
    {...row,id:'604P',n:'604P/Manual'},
  ];
  const out=select([...seed,...mock],'2026-12-13',new Map([['604P','review']]));
  assert.deepEqual(out.recent.map(b=>b.id),['603P']);
  assert.deepEqual(out.counts,{lost:1,fragment:1,old:1,overlap:features.length,sungrazer:1,manual:1});
  assert.throws(()=>select(seed.slice(1),'2026-12-13'), /Missing featured/);
  seed[0]={...seed[0],el:row.el,lo:'2026-03-01'};
  assert.throws(()=>select(seed,'2026-12-13'),/breakup/);
});

test('Refinement converts an independent 67P state to an osculating orbit and back', () => {
  // Horizons, 2018-12-30 12:00 TDB. The adjacent annual sets miss this point by 0.014 AU.
  const jd=2458483;
  const vector=[-2.407711490857415,-5.099346704029618,-0.1683463217371625,0.004010584280707734,-0.001139278597043884,-0.0003272850982322392];
  const state=stateAt({el:fromState(jd,vector)},jd);
  ['x','y','z','vx','vy','vz'].forEach((k,i)=>assert.ok(Math.abs(state[k]-vector[i])<1e-10));
  const p=stateAt(sky.featured.find(b=>b.id==='67P'),jd);
  assert.ok(Math.hypot(p.x-vector[0],p.y-vector[1],p.z-vector[2]) < .005);
});

test('An API format change or truncated state response cannot silently replace the catalog', () => {
  assert.throws(()=>unpackCatalog({signature:{version:'9.9'},data:[]}),/format/);
  assert.throws(()=>parseRows('Sun (10) Ecliptic of J2000.0 $$SOE\n123,January,1,2'),/reference frame/);
  assert.throws(()=>parseRows('Sun (10) Ecliptic of J2000.0 $$SOE\n123,January,1,,2\n$$EOE'),/Invalid/);
});
