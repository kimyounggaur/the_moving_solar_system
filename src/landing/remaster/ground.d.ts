import type {GroundSnapshot, TerrainSource} from '../../surface/core/terrain/source';
export function prepareGround(bodyId:string,siteId:string,signal:AbortSignal):Promise<{
  snapshot:GroundSnapshot;
  terrain:TerrainSource;
  exitPose:{x:number;z:number;headingRad:number}|null;
}>;
