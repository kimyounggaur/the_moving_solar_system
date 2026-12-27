import {LANDING_CARDS,cardForSite} from '../landing-cards.js';
import type {SurfaceArrival} from './contracts';
import type {TerrainSource} from '../../surface/core/terrain/source';
import {validArrival,sameMap} from './arrival.js';
import {loadAssets,limitedLoad,mobileTier} from './assets.js';

export async function equip(id:string,terrain:TerrainSource,signal:AbortSignal,mode:'surface'|'crane') {
  const lease=await limitedLoad(signal,active=>loadAssets(id,mobileTier(),active,mode));
  if(lease){
    terrain.remasterPart=lease.part;
    terrain.remasterBorrowed=lease.borrowed;
  }
  return terrain;
}

export async function recreate(id:string,siteId:string,arrival:SurfaceArrival,signal:AbortSignal) {
  const card=cardForSite(LANDING_CARDS[id],siteId);
  const mismatch=()=>Error('착륙 당시의 지형과 일치하지 않아요.');
  if(!validArrival(arrival,card))throw mismatch();
  const {prepareGround}=await import('./ground.js');
  const ground=await prepareGround(id,siteId,signal);
  if(!sameMap(arrival.ground,ground.snapshot))throw mismatch();
  const expected=ground.exitPose??{...ground.snapshot.anchor,headingRad:ground.snapshot.headingRad};
  if(expected.x!==arrival.exitPose.x||expected.z!==arrival.exitPose.z||expected.headingRad!==arrival.exitPose.headingRad)throw mismatch();
  const terrain=await equip(id,ground.terrain,signal,'surface');
  terrain.remasterView=arrival.view;
  return terrain;
}
