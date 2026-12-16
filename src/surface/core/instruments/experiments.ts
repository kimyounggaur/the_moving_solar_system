import { hashString, mulberry32 } from '../random';
import type { SurfaceBodyCard, SurfaceSite } from '../../cards/types';

/** The classroom signal is a comparison of two synthetic references, not a material assay. */
export function spectraFor(bodyId:string, site:SurfaceSite) {
  const rand = mulberry32(hashString(bodyId+'/'+site.id+'/'+site.mapVersion));
  const names = bodyId==='moon' ? ['바다의 현무암 가루','고지의 밝은 흙']
    : bodyId==='titan' ? ['어두운 모래','밝은 얼음']
    : bodyId==='europa' ? ['염이 섞인 얼음','깨끗한 얼음']
    : ['어두운 시료','밝은 시료'];
  const bright = rand() > .5 ? 1 : 0;
  const signals = [0,1].map(index=>[.36,.46,.50,.59,.51,.32,.51,.54].map(
    band => Math.round((band+(rand()-.5)*.11+(index===bright?.2:-.17))*100)));
  return { names, bright, signals };
}

export const fallSeconds = (metres:number,gravity:number) => Math.sqrt(2*metres/gravity);

export function environmentReadings(card:SurfaceBodyCard, pressureBar:number) {
  // Blackbody equilibrium in sunlight, zero albedo and complete heat redistribution.
  const equilibrium = 278.3 / Math.sqrt(card.sunDistanceAu);
  const sun = 100 / (card.sunDistanceAu ** 2);
  return {
    pressure:card.families[0]==='probe'?pressureBar:(card.atmosphere?.pressureBar??0),
    sun, equilibrium, atmosphere:card.atmosphere?.label??'공기가 거의 없음',
  };
}
