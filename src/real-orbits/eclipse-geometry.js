import { AU_KM } from './orbit-core.js';
import { add, sub, dot, mul, unit, norm, earthMoonAt, EARTH_RADIUS_KM as RE, MOON_RADIUS_KM as RM } from './earth-moon.js';
import { earthFixed } from './earth-today.js';

const RS = 695700;
const solarKinds = {total:'개기일식',annular:'금환일식',partial:'부분일식'};
const lunarKinds = {total:'개기월식',partial:'부분월식',penumbral:'반그림자 월식'};
const hm = sec => new Date(sec*1000 + 32400000).toISOString().slice(11,16);

// Full three-dimensional cone in km. The axis from the occulter toward
// the target is distinct from the edges of its finite penumbra.
function cone(sun,occulter,targetRadius,occulterRadius) {
  const d = sub(occulter,sun);
  const ray = unit(d);
  const distance = -dot(occulter,ray);
  const closest = add(occulter,mul(ray,distance));
  const axisMissKm = norm(closest);
  const umbraSlope = (RS-occulterRadius)/norm(d);
  const penumbraSlope = (RS+occulterRadius)/norm(d);
  const outerKm = occulterRadius+distance*penumbraSlope;
  const center = distance > 0 && axisMissKm < targetRadius
    ? sub(closest,mul(ray,Math.sqrt(targetRadius**2-axisMissKm**2))) : null;
  const column = center ? dot(sub(center,occulter),ray) : distance;
  return { ray,closest,center,axisMissKm,outerKm,
    coreKm:occulterRadius-column*umbraSlope,
    hits: distance>0 && axisMissKm < targetRadius + outerKm };
}

export function solarCone(A,state,axes) {
  const moon = A.GeoVector('Moon',state.sun.t,true);
  const c = cone(mul(state.sun,AU_KM),mul(moon,AU_KM),RE,RM);
  const project = v => {
    const p = A.RotateVector(axes.rotation,{...v,t:state.sun.t});
    return {x:dot(p,axes.right),y:p.z,z:dot(p,axes.front)};
  };
  return { ...c, center:c.center && earthFixed(A,axes,c.center,state.sun.t),
    surfaceRay:project(c.ray), surfaceOffset:project(c.closest) };
}

export function lunarCone(state) {
  const moon = mul(state.geoMoon,AU_KM);
  // A slightly enlarged terrestrial umbra represents atmospheric refraction.
  return cone(sub(mul(state.sun,AU_KM),moon),mul(moon,-1),RM,RE*1.01);
}

export function earthShadowShader(cone) {
  if (!cone.hits) return null;
  const {surfaceRay:r,surfaceOffset:a,outerKm,center,coreKm} = cone;
  return p => {
    const incidence = dot(p,r);
    if (incidence >= 0) return 1;
    const dx = p.x*RE-a.x, dy = p.y*RE-a.y, dz = p.z*RE-a.z;
    const distance = Math.sqrt(Math.max(0,dx*dx+dy*dy+dz*dz-(incidence*RE)**2));
    if (distance > outerKm) return 1;
    // The visual spot is enlarged only on central eclipses.
    if (center && distance < Math.max(280,Math.abs(coreKm))) return coreKm>0 ? .06 : .25;
    return .36+.64*distance/outerKm;
  };
}

export function newMoons2027(A,events) {
  const rows = [], end = Date.parse('2028-01-01T00:00:00+09:00');
  let start = new Date('2027-01-01T00:00:00+09:00');
  while (start.getTime() < end) {
    const next = A.SearchMoonPhase(0,start,35);
    if (!next || next.date.getTime() >= end) break;
    const utcMs = next.date.getTime();
    const state = earthMoonAt(A,utcMs);
    const c = cone(mul(state.sun,AU_KM),mul(A.GeoVector('Moon',next,true),AU_KM),RE,RM);
    const event = events.find(e=>e.kind==='solar' && Math.abs(e.peakUtcSec*1000-utcMs)<86400000/2);
    rows.push({
      utcMs, newMoonUtc:utcMs, axisMissKm:c.axisMissKm, earthRadiusKm:RE,
      globalKind:event?.subtype ?? 'none', localVisibility:event?.seoul?.visibility ?? 'none',
      eventId:event?.id ?? 'new-moon-'+utcMs, version:'astronomy-engine@2.1.19',
      calculationVersion:'eclipse-axis-v1',mode:'actual',
    });
    start = new Date(utcMs + 86400000);
  }
  if (rows.length!==13 || rows.filter(row=>row.globalKind!=='none').length!==2)
    throw new Error('Incomplete 2027 eclipse catalogue');
  return rows;
}

export function eclipseContact(event,utcMs) {
  const contacts = event?.seoul?.contactsUtcSec;
  return !!contacts?.length && utcMs >= contacts[0]*1000 && utcMs <= contacts.at(-1)*1000;
}

export function eclipseInfo(event) {
  if (!event) return '';
  const {kind,subtype,seoul:s} = event;
  const label = kind==='solar' ? solarKinds[subtype] : lunarKinds[subtype];
  const lines = [label+' · 최대 '+hm(event.peakUtcSec)+' KST'];
  if (event.totalSec) lines.push('개기 '+Math.round(event.totalSec/60)+'분');
  if (s?.visibility==='none') lines.push('서울에서는 안 보여요');
  else if (s?.visibility==='part' || s?.visibility==='peak') {
    lines.push('서울 '+(kind==='solar' ? solarKinds[s.subtype] ?? '일식' :
      s.visibility==='part' ? '일부 시간만 보임' : '최대 때 보임'));
    if (s.peakUtcSec && kind==='solar') lines.push('서울 최대 '+hm(s.peakUtcSec));
    if (Number.isFinite(s.obscuration01)) lines.push('가려지는 넓이 '+(s.obscuration01*100).toFixed(1)+'%');
    if (Number.isFinite(s.altitudeDeg)) lines.push((kind==='solar'?'태양':'달')+' 높이 '+s.altitudeDeg.toFixed(1)+'°');
    if (s.contactsUtcSec?.length) lines.push('접촉 '+hm(s.contactsUtcSec[0])+'~'+hm(s.contactsUtcSec.at(-1)));
  } else lines.push('서울 가시성 미확인');
  return lines.join(' · ');
}

export function lunarShadowShader(state,cone,event) {
  if (!cone.hits) return null;
  const contacts = event?.seoul?.contactsUtcSec;
  if (contacts?.length && !eclipseContact(event,state.utcMs)) return null;
  const front = state.visibleNormal;
  const r = unit({x:-front.y,y:front.x,z:0});
  const n = {x:-front.z*r.y,y:front.z*r.x,z:front.x*r.y-front.y*r.x};
  // Orthographically project the Earth's shadow at the Moon along the
  // Earth→Moon sight line. A total-phase tint is an educational model.
  const cx = dot(cone.closest,r), cy = dot(cone.closest,n);
  const noUmbra = event?.subtype==='penumbral' ||
    (contacts?.length>=4 && (state.utcMs<contacts[1]*1000 || state.utcMs>contacts.at(-2)*1000));
  return (p,out) => {
    const d = Math.hypot(p.x*RM-cx,p.y*RM-cy);
    const shade = Math.max(0,Math.min(1,(cone.outerKm-d)/(cone.outerKm-cone.coreKm)));
    const red = !noUmbra && d<cone.coreKm;
    out[p.i] *= red ? .68 : 1-.36*shade;
    out[p.i+1] *= red ? .26 : 1-.36*shade;
    out[p.i+2] *= red ? .15 : 1-.36*shade;
  };
}
