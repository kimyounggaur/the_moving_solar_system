// Metres, +X east, +Z south. Heading is clockwise from north, like SurfacePose.
const DEG = Math.PI / 180;
const MOUNTS = [[0,-2.8],[-2.3,1.5],[2.3,1.5]];
const FEET = [[0, -3.65], [-3.65, 3.25], [3.65, 3.25]];
const LUNAR_FEET = [[0, -3.31], [-3.6347575, 2.89786], [3.6347575, 2.89786]];
const PAD = [[0, 0], ...Array.from({ length: 8 }, (_, i) =>
  [.65 * Math.cos(i * Math.PI / 4), .65 * Math.sin(i * Math.PI / 4)])];
const CAP = Math.tan(5 * DEG);
export const LANDER_RADIUS = 5.55;
export const HEADINGS = [0, -15, 15, -30, 30];

export function siteTransform(anchor, headingRad) {
  const c = Math.cos(headingRad), s = Math.sin(headingRad);
  return {
    toMap: (x, z) => ({ x: anchor.x + x*c - z*s, z: anchor.z + z*c + x*s }),
    toLocal: (x, z) => ({ x: (x-anchor.x)*c + (z-anchor.z)*s, z: (z-anchor.z)*c - (x-anchor.x)*s }),
    localSampler: height => (x, z) => height(anchor.x + x*c - z*s, anchor.z + z*c + x*s),
  };
}

function up(a,b) {
  const n = Math.hypot(a, 1, b);
  return [-a/n, 1/n, -b/n];
}

// Centring the samples avoids loss of precision on elevated patches.
export function fitPlane(points) {
  let x=0, y=0, z=0;
  for (const p of points) { x+=p.x; y+=p.y; z+=p.z; }
  x/=points.length; y/=points.length; z/=points.length;
  let xx=0, zz=0, xz=0, xy=0, zy=0;
  for (const p of points) {
    const u=p.x-x, v=p.z-z;
    xx+=u*u; zz+=v*v; xz+=u*v; xy+=u*(p.y-y); zy+=v*(p.y-y);
  }
  const det=xx*zz-xz*xz;
  if (!(det>1e-10) || !Number.isFinite(y+xy+zy)) return null;
  const a=(xy*zz-xz*zy)/det, b=(zy*xx-xz*xy)/det;
  return {a,b,c:y-a*x-b*z,normal:up(a,b),slopeDeg:Math.atan(Math.hypot(a,b))/DEG};
}

function stability(points, x, z) {
  let margin=Infinity;
  for (let i=0;i<3;i++) {
    const p=points[i], q=points[(i+1)%3], dx=q.x-p.x, dz=q.z-p.z;
    margin=Math.min(margin, ((x-p.x)*dz-(z-p.z)*dx)/Math.hypot(dx,dz));
  }
  return margin;
}

// Same shortest-arc rotation as Quaternion.setFromUnitVectors(up,n).
function orient(x,y,z,n) {
  const dot=n[0]*x+n[2]*z;
  const side=y-dot/(1+n[1]);
  return {x:x+side*n[0],y:y*n[1]-dot,z:z+side*n[2]};
}

// Fit to the actual rotated circular sole, rather than the horizontal
// projection of a disk. Stop once all nine sample positions have converged.
function fitPad(at,datumY,x,z) {
  let normal=[0,1,0], samples;
  for (let pass=0;pass<6;pass++) {
    let shift=0;
    const previous=samples;
    samples=PAD.map(([dx,dz],i)=>{
      const p=orient(dx,0,dz,normal);
      p.x+=x; p.z+=z;
      p.y=at(p.x,p.z)-datumY;
      if (previous) shift=Math.max(shift,Math.hypot(previous[i].x-p.x,previous[i].z-p.z));
      return p;
    });
    const plane=fitPlane(samples);
    if (!plane) return {reject:'missing'};
    normal=plane.normal;
    if (pass===0||shift>.002) continue;
    const y=samples[0].y;
    let residualM=0;
    for (const p of samples) residualM=Math.max(residualM,Math.abs(y+plane.a*(p.x-x)+plane.b*(p.z-z)-p.y));
    if (residualM>.02) return {reject:'pad-rim'};
    return {samples,pad:{x,y,z,normal,residualM,passes:pass+1}};
  }
  return {reject:'convergence'};
}

function strutAt(p,i,tilt,offsetY,compression) {
  const [x,z]=MOUNTS[i], y=2.6-.65-compression;
  const mount=orient(x,y,z,tilt);
  const length=Math.hypot(mount.x-p.x-.12*p.normal[0],mount.y+offsetY-p.y-.12*p.normal[1],mount.z-p.z-.12*p.normal[2]);
  const nominal=Math.hypot(x-p.x,y-.12,z-p.z);
  return {length,correction:length-nominal};
}

// Foot centres are fixed targets of independently telescoping legs. Tilting
// the body changes the upper mounts, never the XZ of an already planted pad.
export function evaluateSite({height, rocks=[], moon=false, massCenter={x:0,z:0,y:3},
  anchor={x:0,z:0}, headingRad=0, headingChange=0, maxCompression=.19}) {
  for (const r of rocks) {
    if ((r.x-anchor.x)**2+(r.z-anchor.z)**2 < (LANDER_RADIUS+.5+r.r)**2)
      return {reject:'obstacle'};
  }
  const at=siteTransform(anchor,headingRad).localSampler(height);
  const datumY=at(0,0);
  if (!Number.isFinite(datumY)) return {reject:'missing'};
  const support=[], contacts=[];
  for (const [x,z] of moon ? LUNAR_FEET : FEET) {
    const fit=fitPad(at,datumY,x,z);
    if (fit.reject) return {reject:fit.reject};
    support.push(...fit.samples);
    contacts.push(fit.pad);
  }
  const plane=fitPlane(support);
  if (!plane || plane.slopeDeg>8+1e-9) return {reject:'slope'};
  const scale=Math.min(1,CAP/Math.hypot(plane.a,plane.b));
  const a=plane.a*scale, b=plane.b*scale, tiltNormal=up(a,b);
  const offsetY=contacts.reduce((v,p)=>v+(p.y-a*p.x-b*p.z)/3,0);
  for (const [i,p] of contacts.entries()) {
    const lengths=[];
    for (let k=0;k<=4;k++) {
      const axis=strutAt(p,i,tiltNormal,offsetY,k*.25*maxCompression);
      if (Math.abs(axis.correction)>.25) return {reject:'stroke'};
      lengths.push(axis.length);
      if (k===0) p.correctionM=axis.correction;
    }
    p.strokeM=lengths;
    p.ankleDeg=Math.acos(Math.min(1,p.normal.reduce((v,c,i)=>v+c*tiltNormal[i],0)))/DEG;
    if (p.ankleDeg>12) return {reject:'ankle'};
  }
  let clearanceM=Infinity, stabilityM=Infinity;
  // Lowest non-contact hardware at full extension is conservatively bounded
  // by the underside envelope. The clearance decreases monotonically.
  for (let k=0;k<=4;k++) {
    const compression=k*.25*maxCompression;
    stabilityM=Math.min(stabilityM,stability(contacts,massCenter.x+(massCenter.y-compression)*tiltNormal[0],
      massCenter.z+(massCenter.y-compression)*tiltNormal[2]));
  }
  if (stabilityM<.25) return {reject:'stability'};
  for (const x of [-2.74,0,2.74]) for (const z of [-1.65,0,1.65]) {
    const v=orient(x,.78-maxCompression,z,tiltNormal);
    const gap=datumY+offsetY+v.y-at(v.x,v.z);
    if (!(gap>=.25)) return {reject:'hull'};
    clearanceM=Math.min(clearanceM,gap);
  }
  const distance=Math.hypot(anchor.x,anchor.z);
  const correctionM=Math.max(...contacts.map(p=>Math.abs(p.correctionM)));
  const residualM=Math.max(...contacts.map(p=>p.residualM));
  const cost=.30*plane.slopeDeg/8+.25*correctionM/.25+.20*residualM/.02+.15*distance/20+.10*Math.abs(headingChange)/30;
  return {anchor,headingRad,headingChange,datumY,contacts,tiltNormal,offsetY,cost,distance,
    slopeDeg:plane.slopeDeg,correctionM,residualM,stabilityM,clearanceM};
}

const compare=(p,q)=>p.cost-q.cost||p.distance-q.distance||Math.abs(p.headingChange)-Math.abs(q.headingChange)
  ||p.anchor.x-q.anchor.x||p.anchor.z-q.anchor.z||p.headingRad-q.headingRad;

export function solveSite(options) {
  const {headingDeg=0, fixed=false, canExit}=options;
  const report={tested:0,rejected:{},valid:0};
  const seen=new Set(), candidates=[];
  function test(x,z,change) {
    const key=(x*4+80)*161*61+(z*4+80)*61+change;
    if (seen.has(key)) return;
    seen.add(key);
    report.tested++;
    const result=evaluateSite({...options,anchor:{x,z},headingRad:(headingDeg+change)*DEG,headingChange:change});
    const reject=result.reject || (canExit && !canExit(result) && 'exit');
    if (reject) {
      report.rejected[reject]=(report.rejected[reject]||0)+1;
      return;
    }
    report.valid++;
    candidates.push(result);
    return result;
  }
  const origin=test(0,0,0);
  if (origin) return {...origin,report:{...report,reason:'origin'}};
  if (!fixed && options.hint) {
    const verified=test(...options.hint);
    if (verified) return {...verified,report:{...report,reason:'verified'}};
  }
  if (!fixed) {
    for (let x=-20;x<=20;x+=2) for (let z=-20;z<=20;z+=2) {
      if (x*x+z*z<=400) for (const a of HEADINGS) test(x,z,a);
    }
    candidates.sort(compare);
    for (const {anchor} of candidates.slice(0,3)) {
      for (let i=-4;i<=4;i++) for (let j=-4;j<=4;j++) {
        const x=anchor.x+i*.25, z=anchor.z+j*.25;
        if (i*i+j*j<=16 && x*x+z*z<=400) for (const a of HEADINGS) test(x,z,a);
      }
    }
    candidates.sort(compare);
  }
  if (!candidates.length) return {reject:'no-site',report};
  return {...candidates[0],report:{...report,reason:'lowest-cost'}};
}
