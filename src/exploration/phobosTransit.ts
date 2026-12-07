import { createPhobosGeometry, PHOBOS_MAX_RADIUS_KM } from '../phobos-model.js';
import { MARS_EQUATOR_KM, MARS_MOONS, MARS_SPIN_HOURS, relativeRate } from './marsMoons';

export const MARS_SUN_DISTANCE_KM=228_000_000;
export const SOLAR_RADIUS_KM=696_000;
const ARCMIN_PER_RAD = 180*60/Math.PI;
const SUN_DISTANCE=MARS_SUN_DISTANCE_KM-MARS_EQUATOR_KM;
export const SUN_RADIUS_ARCMIN=Math.asin(SOLAR_RADIUS_KM/SUN_DISTANCE)*ARCMIN_PER_RAD;
const RANGE=MARS_MOONS.phobos.orbitKm-MARS_EQUATOR_KM;
type Row={y:number;left:number;right:number;};
export type TransitShape={rows:readonly Row[];step:number;path:string;width:number;height:number;};
/** Project the native body mesh seen from the Mars-facing side onto an angular plane.
 * A fine scan-line envelope is reused for the 30-second central transit, during
 * which the viewing direction changes by well below one degree.
 */
export function buildTransitShape():TransitShape {
  const geometry=createPhobosGeometry(PHOBOS_MAX_RADIUS_KM,96,64);
  const position=geometry.getAttribute('position');
  const index=geometry.getIndex();
  try {
    const coords=Array.from({length:position.count},(_,i)=>({
      x:Math.atan2(-position.getZ(i),RANGE+position.getX(i))*ARCMIN_PER_RAD,
      y:Math.atan2(-position.getY(i),RANGE+position.getX(i))*ARCMIN_PER_RAD,
    }));
    const lowest=Math.min(...coords.map(v=>v.y)),highest=Math.max(...coords.map(v=>v.y));
    const rowCount=144,step=(highest-lowest)/rowCount;
    const rows=Array.from({length:rowCount},(_,i)=>({y:lowest+(i+.5)*step,left:Infinity,right:-Infinity}));
    const count=index?.count??position.count;
    for(let i=0;i<count;i+=3){
      const points=[coords[index?index.getX(i):i],coords[index?index.getX(i+1):i+1],coords[index?index.getX(i+2):i+2]];
      const start=Math.max(0,Math.floor((Math.min(...points.map(p=>p.y))-lowest)/step));
      const stop=Math.min(rowCount-1,Math.ceil((Math.max(...points.map(p=>p.y))-lowest)/step));
      for(let r=start;r<=stop;r++){
        const row=rows[r];
        for(let j=0;j<3;j++){
          const a=points[j],b=points[(j+1)%3];
          if(a.y===b.y||row.y<Math.min(a.y,b.y)||row.y>Math.max(a.y,b.y))continue;
          const x=a.x+(b.x-a.x)*(row.y-a.y)/(b.y-a.y);
          row.left=Math.min(row.left,x);row.right=Math.max(row.right,x);
        }
      }
    }
    const valid=rows.filter(r=>Number.isFinite(r.left)&&Number.isFinite(r.right));
    const path=valid.map(r=>[r.left,r.y]).concat([...valid].reverse().map(r=>[r.right,r.y])).map(([x,y],i)=>(i?'L':'M')+x.toFixed(4)+' '+y.toFixed(4)).join(' ')+' Z';
    return {rows:valid,step,path,width:Math.max(...valid.map(r=>r.right))-Math.min(...valid.map(r=>r.left)),height:highest-lowest};
  } finally {geometry.dispose();}
}

/** The solar line points toward zenith at t=0. We hold the Sun inertially fixed
 * for this short example and include the rotating observer and finite moon distance.
 */
export function phobosTransitOffset(seconds:number) {
  const t=seconds/3600;
  const delta=relativeRate('phobos')*t;
  const orbit=MARS_MOONS.phobos.orbitKm;
  const moonAngle=Math.atan2(orbit*Math.sin(delta),orbit*Math.cos(delta)-MARS_EQUATOR_KM);
  const spin=2*Math.PI*t/MARS_SPIN_HOURS;
  return (moonAngle+spin)*ARCMIN_PER_RAD;
}
export function coveredFraction(shape:TransitShape,seconds:number) {
  const offset=phobosTransitOffset(seconds);
  const area=shape.rows.reduce((sum,row)=>{
    if(Math.abs(row.y)>=SUN_RADIUS_ARCMIN)return sum;
    const edge=Math.sqrt(SUN_RADIUS_ARCMIN**2-row.y**2);
    return sum+Math.max(0,Math.min(edge,row.right+offset)-Math.max(-edge,row.left+offset))*shape.step;
  },0);
  return area/(Math.PI*SUN_RADIUS_ARCMIN**2);
}
export function transitEvents(shape:TransitShape) {
  const contact=(east:boolean)=>{
    let inside=0,outside=(east?1:-1)*60;
    for(let i=0;i<36;i++){
      const mid=(inside+outside)/2;
      if(coveredFraction(shape,mid)>1e-8)inside=mid;else outside=mid;
    }
    return inside;
  };
  const first=contact(false),last=contact(true);
  const samples: {seconds:number;fraction:number}[]=[];
  let maxCoveredFraction=0;
  for(let seconds=first;seconds<=last;seconds+=.025){
    const fraction=coveredFraction(shape,seconds);
    samples.push({seconds,fraction});
    maxCoveredFraction=Math.max(maxCoveredFraction,fraction);
  }
  // Fully-contained passes have a maximum-coverage plateau. Use its middle.
  const maximums=samples.filter(s=>s.fraction>=maxCoveredFraction-1e-8);
  const maximum=(maximums[0].seconds+maximums[maximums.length-1].seconds)/2;
  return {first,last,maximum,maxCoveredFraction,start:first-4,end:last+4};
}
