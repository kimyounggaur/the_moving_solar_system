import type { SurfaceBodyCard, SurfaceSite } from '../../cards/types';
import { curvature } from '../frame.ts';
import { hashString, mulberry32 } from '../random.ts';
import type { ElevationPatch } from './dem';

export type Rock = {x:number;z:number;r:number};

export function scatterRocks(card:SurfaceBodyCard, site:SurfaceSite):Rock[] {
  if(card.families[0]==='probe')return [];
  const rand=mulberry32(hashString(site.id));
  const rocks:Rock[]=card.bodyId==='moon' ? [{x:2.7,z:-6,r:.6}] : [];
  for(let i=0;i<68;i++){
    const x=rand()*224-112,z=rand()*188-94;
    // Keep a clear starting lane in both directions.
    if(Math.abs(x)<4 || Math.hypot(x,z)<8)continue;
    rocks.push({x,z,r:.35+rand()**2*(card.bodyId==='titan'?.36:1.35)});
  }
  return rocks;
}

function crater(x:number,z:number,scale:number) {
  const rr=(x*x+z*z)/(scale*scale);
  return scale*(.024*Math.exp(-8*(rr-1)**2)-.09*Math.exp(-3*rr));
}
function smallFeatures(kind:string,x:number,z:number) {
  const gravel=.003*Math.sin(x*2.8+z*1.7)*Math.sin(z*1.6-x*.55);
  if(kind==='mare-microcraters')return gravel+crater(x-2,z+6,.75)+crater(x+3.3,z+11,.85)+crater(x+6,z+5,.66);
  return gravel*.65;
}

/** The small rocks and craters are teaching models, never DEM samples. */
export function compositeHeight(patch:ElevationPatch, detail?:string) {
  return (x:number,z:number)=>patch.height(x,z)+(detail ? smallFeatures(detail,x,z) : 0);
}

export function modelHeight(card:SurfaceBodyCard, site:SurfaceSite) {
  if(card.families[0]==='probe')return ()=>0;
  const seed=site.terrain.kind==='recipe'?site.terrain.seed:hashString(site.id);
  const phase=mulberry32(seed)()*2*Math.PI;
  return (x:number,z:number) => {
    const relief=.38*Math.sin(x*.107+phase)*Math.sin(z*.095)+.7*Math.sin(x*.064)*Math.cos(z*.033+phase);
    let feature=0;
    switch(card.bodyId) {
      case 'phobos': case 'ganymede': case 'enceladus':
        feature=-.26*Math.sin(.29*x+.068*z)**8;
        break;
      case 'europa': case 'charon':
        feature=-.5*Math.exp(-((x-8*Math.sin(z*.084)-7)**2)/5);
        break;
      case 'titan':
        feature=.13*Math.sin(.28*x)*Math.sin(z*.31);
        break;
      case 'io': case 'venus':
        feature=.11*Math.tanh(2*Math.sin(.27*x-.06*z));
        break;
      case 'pluto':
        feature=.15*Math.cos(x*.31)*Math.sin(z*.26);
        break;
      case 'earth':
        feature=.25*Math.sin(x*.31)*Math.sin(z*.26);
        break;
      default:
        feature=crater(x-16,z+26,9)+crater(x+12,z+9,5)+crater(x-30,z-22,13);
    }
    return relief+feature+curvature(x,z,card.radiusM);
  };
}
