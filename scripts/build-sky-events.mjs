// Offline release task. Does not query external services or run at page load.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { MIN_MS, END_MS, DAY_MS, tdbToUtcMs, jdTdb } from '../src/real-orbits/scene-clock.js';
import { stateAt, validateSky } from '../src/real-orbits/ephemeris.js';
import { AU_KM } from '../src/real-orbits/orbit-core.js';
import { isVisible, recentOpacity } from '../src/real-orbits/calendar.js';
import { decodeEvents, TYPES, SEASONS, VISIBILITY, KINDS, eventId } from '../src/real-orbits/events.js';

const A=createRequire(import.meta.url)('astronomy-engine');
const skyFile = readFileSync(new URL('../public/real-orbits/sky.json',import.meta.url));
const sky = validateSky(JSON.parse(skyFile));
const observer = new A.Observer(37.57,126.98,0);
const from = new Date(MIN_MS-40*DAY_MS);
const toSec = t => Math.round(t.date.getTime()/1000);
const events=[];
function add(kind,t,details) {
  const peakUtcSec = toSec(t);
  if (peakUtcSec*1000<MIN_MS || peakUtcSec*1000>=END_MS) return;
  const item = {kind,peakUtcSec,...details};
  item.id=eventId(item);
  events.push(item);
}
function* search(initial, next, moment) {
  let item=initial, previous=-Infinity;
  while(item) {
    const ms=moment(item).date.getTime();
    if (ms>=END_MS+40*DAY_MS) return;
    assert.ok(ms>previous,'non-advancing ephemeris search');
    previous=ms;
    yield item;
    item=next(item);
  }
}
function lunarAltitude(t) {
  const {ra,dec}=A.Equator('Moon',t,observer,true,true);
  return A.Horizon(t,observer,ra,dec,'normal').altitude;
}
const local = [...search(A.SearchLocalSolarEclipse(from,observer),e=>A.NextLocalSolarEclipse(e.peak.time,observer),e=>e.peak.time)];
for (const e of search(A.SearchGlobalSolarEclipse(from),e=>A.NextGlobalSolarEclipse(e.peak),e=>e.peak)) {
  const l = local.find(r=>Math.abs(r.peak.time.ut-e.peak.ut)<.4);
  add('solar',e.peak, {subtype:e.kind,
    pointDeg:Number.isFinite(e.latitude) ? {lat:e.latitude,lon:e.longitude} : null,
    seoul:l ? {visibility:l.peak.altitude>=0 ? 'peak':'part', subtype:l.kind,peakUtcSec:toSec(l.peak.time),
      altitudeDeg:l.peak.altitude,obscuration01:l.obscuration,contactsUtcSec:[toSec(l.partial_begin.time),toSec(l.partial_end.time)]}
      : {visibility:'none'}});
}
for (const e of search(A.SearchLunarEclipse(from),e=>A.NextLunarEclipse(e.peak),e=>e.peak)) {
  const altitudeDeg=lunarAltitude(e.peak);
  const start=e.peak.AddDays(-e.sd_penum/1440);
  const duration=e.sd_penum/720;
  const visible=lunarAltitude(start)>=0 || A.SearchRiseSet('Moon',observer,+1,start,duration);
  add('lunar',e.peak,{subtype:e.kind, duration:[e.sd_penum,e.sd_partial,e.sd_total].map(d=>Math.round(d*60)),
    seoul:{visibility:altitudeDeg>=0 ? 'peak' : visible ? 'part' : 'none',altitudeDeg}});
}
let fullMoons=0;
for (const t of search(A.SearchMoonPhase(180,from,35), t=>A.SearchMoonPhase(180,t.AddDays(1),35),t=>t)) {
  if (t.date < MIN_MS || t.date >= END_MS) continue;
  fullMoons++;
  let prev=A.SearchLunarApsis(t.AddDays(-40)), next=A.NextLunarApsis(prev);
  while (next.time.ut<t.ut) {prev=next;next=A.NextLunarApsis(prev);}
  const P=Math.min(prev.dist_km,next.dist_km), B=Math.max(prev.dist_km,next.dist_km);
  const D=A.GeoMoon(t).Length()*A.KM_PER_AU;
  if ((B-D)/(B-P)>=.90) add('supermoon',t,{distanceKm:Math.round(D)});
}
for (const name of ['Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune']) {
  const inner=['Mercury','Venus'].includes(name);
  for (const t of search(A.SearchRelativeLongitude(name,0,from),
      t=>A.SearchRelativeLongitude(name,0,t.AddDays(1)), t=>t)) {
    // GeoVector accounts for light travel. This field is the simultaneous distance.
    const p=A.HelioVector(name,t), e=A.HelioVector('Earth',t);
    const distanceKm=Math.round(Math.hypot(p.x-e.x,p.y-e.y,p.z-e.z)*AU_KM);
    add(inner?'inferior':'opposition',t,{bodyId:name.toLowerCase(),distanceKm});
  }
}
for(let y=1980;y<=2070;y++) {
  const seasons=A.Seasons(y);
  for(const subtype of SEASONS) add('season',seasons[subtype],{subtype});
}

// Several consecutive element sets can refer to one passage. Bracket the
// minimum in the interpolated state instead of counting one per epoch.
function perihelia(body) {
  const a=jdTdb(MIN_MS), b=jdTdb(END_MS);
  const radius=jd=>stateAt(body,jd).r;
  const candidates=(body.el?[body.el]:body.sets).map(el=>el[6]).filter(t=>t>=a-90&&t<=b+90).sort((x,y)=>x-y);
  while(candidates.length) {
    const seed=candidates.shift();
    let upper=seed;
    while(candidates.length && candidates[0]-upper < 90) upper=candidates.shift();
    let lo=seed-30, hi=upper+30;
    for (let n=0;n<60;n++) {
      const mid1=lo+(hi-lo)/3, mid2=hi-(hi-lo)/3;
      if (radius(mid1)<radius(mid2)) hi=mid2;
      else lo=mid1;
    }
    const jd=(lo+hi)/2;
    if (jd<a || jd>=b || !isVisible(body,jd) || (body.el && !recentOpacity(jd,sky.epochJD))) continue;
    const r=radius(jd);
    if (r>radius(jd-.1)||r>radius(jd+.1)) continue;
    add('perihelion',{date:new Date(tdbToUtcMs(jd))},{bodyId:body.id||body.n,distanceKm:Math.round(r*AU_KM)});
  }
}
for (const body of [...sky.featured,...sky.recent]) perihelia(body);
events.sort((a,b)=>a.peakUtcSec-b.peakUtcSec || (a.id<b.id?-1:1));

const bodies=[...new Set(events.map(e=>e.bodyId).filter(Boolean))].sort();
let last=0;
const rows=events.map(e=>{
  const row=[e.peakUtcSec-last,KINDS.indexOf(e.kind)];
  last=e.peakUtcSec;
  const s=e.seoul;
  switch(e.kind) {
    case 'solar':
      row.push(TYPES.indexOf(e.subtype),e.pointDeg?Math.round(e.pointDeg.lat*1000):null,e.pointDeg?Math.round(e.pointDeg.lon*1000):null);
      if (s.visibility!=='none') row.push(VISIBILITY.indexOf(s.visibility),TYPES.indexOf(s.subtype),
        s.peakUtcSec-last,Math.round(s.altitudeDeg*100),Math.round(s.obscuration01*1e5),...s.contactsUtcSec.map(v=>v-last));
      break;
    case 'lunar':row.push(TYPES.indexOf(e.subtype),e.duration[2],VISIBILITY.indexOf(s.visibility),
      Math.round(s.altitudeDeg*100),e.duration[0],e.duration[1]);break;
    case 'supermoon':row.push(e.distanceKm);break;
    case 'season':row.push(SEASONS.indexOf(e.subtype));break;
    case 'inferior':row.push(bodies.indexOf(e.bodyId));break;
    default:row.push(bodies.indexOf(e.bodyId),e.distanceKm);
  }
  return row;
});
const counts=Object.fromEntries(KINDS.map(k=>[k,events.filter(e=>e.kind===k).length]));
const source = {v:1,time:'UTC',engine:'astronomy-engine@2.1.19',sourceHash:createHash('sha256').update(skyFile).digest('hex'),
  dataDate:sky.dataDate,fullMoons,counts,bodies,rows};
const result=JSON.stringify(source)+'\n';
const bytes=gzipSync(result,{level:9}).length;
console.log({counts,fullMoons,raw:Buffer.byteLength(result),gzip:bytes});
assert.deepEqual(Object.values(counts).slice(0,6),[203,207,362,395,344,364]);
assert.equal(fullMoons,1126);
assert.deepEqual(decodeEvents(JSON.parse(result)).map(r=>r.id),events.map(r=>r.id));
assert.ok(bytes<=25000,'events.json exceeds transfer budget');
writeFileSync(new URL('../public/real-orbits/events.json',import.meta.url),result);
