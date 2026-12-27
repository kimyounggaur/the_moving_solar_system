import type {GroundSnapshot} from '../../surface/core/terrain/source';
export type {GroundSnapshot};
export type SurfaceArrival = {
  kind:'surface';
  origin:'observation'|'flight';
  sessionId:string;
  attempt:number;
  ground:GroundSnapshot;
  result:'soft'|'rough';
  speedMps:number;
  locked:boolean;
  touchdownId:string;
  exitPose:{x:number;z:number;headingRad:number};
  view:{landmarkId:string;cameraYawRad:number;cameraPitchRad:number};
};
export type AssetLease = {
  tier:'mobile'|'high';
  mobile:boolean;
  part:(id:string)=>import('three').Group|null;
  borrowed:Set<{dispose():void}>;
  drawn:Set<string>;
  missing:string[];
  dispose:()=>void;
};
