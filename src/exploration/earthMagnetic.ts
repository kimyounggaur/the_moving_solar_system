import type { BoundaryRegion, PressureLevel, Vec3, WorldSample } from './types';

const add=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const scale=(p:Vec3,s:number):Vec3=>[p[0]*s,p[1]*s,p[2]*s];
const dot=(a:Vec3,b:Vec3):number=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=(v:Vec3):number=>Math.hypot(...v);
const unit=(v:Vec3):Vec3=>norm(v)>1e-12?scale(v,1/norm(v)):[0,0,0];
const clamp=(n:number,low:number,high:number)=>Math.min(high,Math.max(low,n));
const finite=(p:Vec3)=>p.every(Number.isFinite);
const degrees=(radians:number)=>radians*180/Math.PI;
const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];

// Keep these axes in the same frame as the original magnetometer, independent
// of the display camera and the spinning planet texture.
const EARTH_MOMENT=unit([-.18,-.98,.07]);
const MAGNETIC_NORTH=scale(EARTH_MOMENT,-1);
function projectEquator(v:Vec3):Vec3 {
  return sub(v,scale(MAGNETIC_NORTH,dot(v,MAGNETIC_NORTH)));
}
const EQUATOR=unit(norm(projectEquator([0,0,1]))>1e-10?projectEquator([0,0,1]):projectEquator([1,0,0]));
const EAST=unit(cross(MAGNETIC_NORTH,EQUATOR));
const TRACE_LIMIT=4;
const STEP=.025;
const STEPS=512;

/** Original classroom dipole calculation, shared by the instrument and the traced curve. */
export function dipoleField(bodyId:string,relative:Vec3,radius:number):{vector:Vec3;direction:Vec3;magnitude:number}|null {
  const r=norm(relative)/radius;
  if(!Number.isFinite(radius)||radius<=0||!finite(relative)||!Number.isFinite(r)||r<=1)return null;
  const axis=bodyId==='jupiter'?unit([.15,.98,.12]):EARTH_MOMENT;
  const radial=unit(relative), influence=3*dot(axis,radial);
  const raw:Vec3=[influence*radial[0]-axis[0],influence*radial[1]-axis[1],influence*radial[2]-axis[2]];
  const strength=bodyId==='jupiter'?10:1;
  const vector=scale(raw,strength/(r*r*r));
  const magnitude=norm(vector);
  if(!Number.isFinite(magnitude)||magnitude<=0)return null;
  return {vector,direction:scale(vector,1/magnitude),magnitude};
}

/** Dimensionless Earth-centered sample position. It never uses the camera. */
export function earthRelativePosition(world:WorldSample):Vec3|null {
  if(world.bodyId!=='earth'||!Number.isFinite(world.radius)||world.radius<=0||!finite(world.ship)||!finite(world.center))return null;
  const p=scale(sub(world.ship,world.center),1/world.radius);
  return finite(p)?p:null;
}

export function earthMagneticSite(siteId:string|null|undefined,sunDirection?:Vec3):Vec3|null {
  if(siteId==='mag_equator')return scale(EQUATOR,1.4);
  if(siteId==='mag_north') {
    const latitude=50*Math.PI/180;
    return scale(add(scale(EQUATOR,Math.cos(latitude)),scale(MAGNETIC_NORTH,Math.sin(latitude))),1.4);
  }
  if(siteId==='mag_pressure'&&sunDirection&&finite(sunDirection)&&norm(sunDirection)>1e-12)return scale(unit(sunDirection),6.5);
  return null;
}

/** Magnetic latitude and true local horizontal/down components of the same dipole vector. */
export function earthInclination(p:Vec3) {
  const radiusRE=norm(p);
  if(!finite(p)||radiusRE>=TRACE_LIMIT)return null;
  const field=dipoleField('earth',p,1);
  if(!field)return null;
  const radial=unit(p),radialComponent=dot(field.vector,radial);
  const horizontal=norm(sub(field.vector,scale(radial,radialComponent)));
  const down=-radialComponent;
  const plane=projectEquator(radial);
  return {
    shipRE:[...p] as Vec3,radiusRE,
    magLatitudeDeg:degrees(Math.asin(clamp(dot(radial,MAGNETIC_NORTH),-1,1))),
    magLongitudeDeg:norm(plane)<1e-10?null:degrees(Math.atan2(dot(radial,EAST),dot(radial,EQUATOR))),
    inclinationDeg:degrees(Math.atan2(down,horizontal)),
    fieldRelative:field.vector,direction:field.direction,horizontal,down,
  };
}

type TraceEnd='surface'|'limit'|'step-limit';
type TraceHalf={points:Vec3[];end:TraceEnd};
export type EarthFieldTrace={points:Vec3[];seedIndex:number;backwardEnd:TraceEnd;forwardEnd:TraceEnd};

function clipSegment(from:Vec3,to:Vec3,radius:number):Vec3 {
  // The segment has one endpoint in range and one on the other side of the
  // enclosing surface. Solve for that crossing along the actual last segment.
  const difference=sub(to,from),a=dot(difference,difference),b=2*dot(from,difference),c=dot(from,from)-radius*radius;
  const d=Math.sqrt(Math.max(0,b*b-4*a*c));
  const candidates=[(-b-d)/(2*a),(-b+d)/(2*a)].filter(t=>t>=0&&t<=1);
  const t=candidates.length?Math.min(...candidates):1;
  return scale(unit(add(from,scale(difference,t))),radius);
}

function stopAtRadius(from:Vec3,to:Vec3):{point:Vec3;end:'surface'|'limit'}|null {
  const r=norm(to);
  if(r<=1)return {point:clipSegment(from,to,1),end:'surface'};
  if(r>=TRACE_LIMIT)return {point:clipSegment(from,to,TRACE_LIMIT),end:'limit'};
  return null;
}

function traceHalf(seed:Vec3,sign:number):TraceHalf {
  const points:Vec3[]=[];
  let from=seed;
  function advance(direction:Vec3,h=STEP) { return add(from,scale(direction,h*sign)); }
  for(let i=0;i<STEPS;i++) {
    const k1=dipoleField('earth',from,1)!.direction;
    const second=advance(k1,STEP/2);
    const secondEnd=stopAtRadius(from,second);
    if(secondEnd)return {points:[...points,secondEnd.point],end:secondEnd.end};
    const k2=dipoleField('earth',second,1)!.direction;
    const third=advance(k2,STEP/2);
    const thirdEnd=stopAtRadius(from,third);
    if(thirdEnd)return {points:[...points,thirdEnd.point],end:thirdEnd.end};
    const k3=dipoleField('earth',third,1)!.direction;
    const fourth=advance(k3);
    const fourthEnd=stopAtRadius(from,fourth);
    if(fourthEnd)return {points:[...points,fourthEnd.point],end:fourthEnd.end};
    const k4=dipoleField('earth',fourth,1)!.direction;
    const next=advance(scale(add(add(k1,k4),scale(add(k2,k3),2)),1/6));
    const end=stopAtRadius(from,next);
    if(end)return {points:[...points,end.point],end:end.end};
    points.push(next);from=next;
  }
  return {points,end:'step-limit'};
}

/** Ordered in positive B direction, with the actual sample included exactly once. */
export function traceEarthField(p:Vec3):EarthFieldTrace|null {
  if(!earthInclination(p))return null;
  const backward=traceHalf(p,-1),forward=traceHalf(p,1);
  return {points:[...backward.points.reverse(),[...p] as Vec3,...forward.points],seedIndex:backward.points.length,backwardEnd:backward.end,forwardEnd:forward.end};
}

export function pressureNose(pressure:PressureLevel):number {
  return pressure==='high'?6:7;
}

/** Schematic extent (body radii), including interpolated Earth pressure values. */
export function magnetopauseRadius(bodyId:string,cosine:number,noseRE=7):number {
  const sunward=bodyId==='jupiter'?30:clamp(noseRE,6,7);
  const tail=bodyId==='jupiter'?80:25;
  return sunward+(tail-sunward)*(1-clamp(cosine,-1,1))/2;
}

export function earthBoundary(p:Vec3,sunDirection:Vec3,noseRE=7):{radiusRE:number;boundaryRE:number;boundaryRegion:BoundaryRegion;deltaRE:number}|null {
  const radiusRE=norm(p);
  if(!finite(p)||!finite(sunDirection)||!Number.isFinite(noseRE)||!(radiusRE>1)||!Number.isFinite(radiusRE)||norm(sunDirection)<1e-12)return null;
  const boundaryRE=magnetopauseRadius('earth',dot(unit(p),unit(sunDirection)),noseRE);
  const deltaRE=boundaryRE-radiusRE;
  const boundaryRegion=deltaRE>.02?'inside':deltaRE<-.02?'outside':'edge';
  return {radiusRE,boundaryRE,boundaryRegion,deltaRE};
}

export function pressureRegionName(region:BoundaryRegion):string {
  return region==='inside'?'경계 안쪽':region==='outside'?'경계 바깥쪽':'경계 부근';
}
