import { stateAt } from '../../src/real-orbits/ephemeris.js';
import { MU } from '../../src/real-orbits/orbit-core.js';
import { epochs, mids, planets, samples, vectors } from './requests.mjs';

export function parseRows(text) {
  if (!text.includes('$$SOE') || !text.includes('$$EOE') ||
      !text.includes('Ecliptic of J2000.0') || !text.includes('Sun (10)')) {
    throw new Error('Unexpected Horizons reference frame');
  }
  return text.split('$$SOE')[1].split('$$EOE')[0].trim().split(/\r?\n/).map(line => {
    const columns = line.split(',').map(x => x.trim());
    if (!columns.at(-1)) columns.pop();
    columns.splice(1,1); // calendar timestamp
    const numbers = columns.map(x => x ? Number(x) : NaN);
    if (!numbers.every(Number.isFinite)) throw new Error('Invalid Horizons value '+line);
    return numbers;
  });
}
export function orbitalElements(id, text) {
  const gm = Number(/Keplerian GM\s*:\s*(\S+) au\^3\/d\^2/.exec(text)?.[1]);
  if (!(gm > 0)) throw new Error('Missing solar GM for '+id);
  const sets = parseRows(text).map(values => {
    if (values.length !== 13) throw new Error('Unexpected Horizons elements columns '+values.length);
    const [jd,e,q,i,om,w,tp] = values;
    return [jd,q,e,i,om,w,tp];
  });
  return planets.includes(id) ? {mu:gm,sets} : {sets};
}

const distance = ({x,y,z},[a,b,c]) => Math.hypot(x-a,y-b,z-c);
const minimize = (n,decimals) => Number(n.toFixed(decimals));

// Keep the JSON compact while checking the propagated *position* of each
// rounded set. Near-parabolic or very distant objects need more digits.
export function compact(el,mu) {
  const exact = stateAt({el,mu},el[0]);
  for (let n=0; n<=5; n++) {
    const precision = [7+n,8+n,6+n,6+n,6+n,5+n];
    const candidate = el.map((d,i) => i ? minimize(d,precision[i-1]) : d);
    if (distance(stateAt({el:candidate,mu},el[0]),[exact.x,exact.y,exact.z]) < 3e-7) return candidate;
  }
  return el;
}

// Recover osculating elements at a close encounter directly from Horizons'
// heliocentric J2000 position and velocity. Only bound, inclined orbits in
// the validation set need these additional epochs.
const cross = ([a,b,c],[d,e,f]) => [b*f-c*e,c*d-a*f,a*e-b*d];
const dot = ([a,b,c],[d,e,f]) => a*d+b*e+c*f;
const degrees = radians => (radians*180/Math.PI+360)%360;
export function fromState(jd,vector,mu=MU) {
  const p=vector.slice(0,3), v=vector.slice(3), h=cross(p,v), hm=Math.hypot(...h);
  const node=[-h[1],h[0],0], r=Math.hypot(...p);
  const ecc=cross(v,h).map((t,i)=>t/mu-p[i]/r);
  const e=Math.hypot(...ecc);
  if (!(e>0 && e<1 && Math.hypot(...node)>0)) throw new Error('Review exceptional osculating orbit');
  const q=hm*hm/mu/(1+e), a=q/(1-e);
  const i=degrees(Math.acos(h[2]/hm));
  const om=degrees(Math.atan2(node[1],node[0]));
  const w=degrees(Math.atan2(dot(cross(node,ecc),h)/hm,dot(node,ecc)));
  const E=Math.atan2(dot(p,v)/Math.sqrt(mu*a),1-r/a);
  const tp=jd-(E-e*Math.sin(E))*Math.sqrt(a**3/mu);
  return [jd,q,e,i,om,w,tp];
}

// A TLIST response may omit a suffix without returning an HTTP error. Keep
// requesting only the absent dates, and stop if the response cannot advance.
async function fill(id, rows, dates) {
  let missing=dates.filter(jd=>!rows.has(jd));
  while (missing.length) {
    const chunk=missing.slice(0,110);
    const text=await vectors(id,chunk);
    for (const [jd,...values] of parseRows(text)) {
      if (!chunk.includes(jd) || values.length!==6) throw new Error('Unexpected vector for '+id+' '+jd);
      rows.set(jd,values);
    }
    const next=missing.filter(jd=>!rows.has(jd));
    if (next.length===missing.length) throw new Error('Incomplete Horizons dates for '+id);
    missing=next;
  }
}

const midpoints = sets => sets.slice(1).map((b,i)=>(b[0]+sets[i][0])/2);
export async function verify(body) {
  if (!epochs.every((jd,i)=>body.sets[i]?.[0]===jd) || body.sets.length !== epochs.length) {
    throw new Error('Incomplete annual table '+body.id);
  }
  const rows=new Map();
  const dates=[...new Set([...epochs,...mids,...samples])].sort((a,b)=>a-b);
  await fill(body.id,rows,dates.slice(0,80));
  await fill(body.id,rows,dates.slice(80));
  const residual=jd=>distance(stateAt(body,jd),rows.get(jd));
  const original=Math.max(...mids.map(residual));
  // Subdivide only the intervals which need it. Independent quarter-point
  // checks replace the midpoint checks used to refine these intervals.
  for (let depth=0; depth<5; depth++) {
    const refine=midpoints(body.sets).filter(day=>residual(day)>.005);
    if (!refine.length) break;
    for (const day of refine) {
      body.sets.push(compact(fromState(day,rows.get(day),body.mu),body.mu));
    }
    body.sets.sort((a,b)=>a[0]-b[0]);
    await fill(body.id,rows,midpoints(body.sets));
  }
  const epoch=Math.max(...body.sets.map(el=>residual(el[0])));
  const midpoint=Math.max(...midpoints(body.sets).map(residual));
  const today=residual(samples[0]);
  const year=Math.max(...samples.slice(1).map(residual));
  if (!(epoch <= 1e-6 && midpoint <= .005)) throw new Error('Residual too large for '+body.id+': '+epoch+', '+midpoint);
  body.midpointError=+midpoint.toPrecision(5);
  body.reference=samples.map(jd=>[jd,...rows.get(jd).slice(0,3).map(x=>minimize(x,10))]);
  if (!planets.includes(body.id)) {
    const annual=epochs.map(jd=>body.sets.find(el=>el[0]===jd));
    const diff=(jd,el)=>distance(stateAt({el},jd),rows.get(jd));
    const half=Math.max(...mids.map((t,i)=>Math.max(diff(t,annual[i]),diff(t,annual[i+1]))));
    const full=Math.max(...epochs.slice(1).map((t,i)=>Math.max(diff(t,annual[i]),diff(epochs[i],annual[i+1]))));
    body.errors=[[0,0],[.5,+half.toPrecision(3)],[1,+full.toPrecision(3)]];
  }
  return {id:body.id,count:body.sets.length,epoch,original,midpoint,today,year};
}
