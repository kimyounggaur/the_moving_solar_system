import type { SurfaceBodyCard, SurfaceSite } from '../../cards/types';
import type { TerrainSource } from '../terrain/source';
import type { Env, RotorInfo } from '../environment';

export type SurfacePose = { x: number; y: number; z: number; headingDeg: number };
export type DriveInput = { throttle: number; steer: number; brake: boolean };
export type PilotInput = Partial<DriveInput> & { vertical?: number };
export const NO_INPUT: DriveInput = { throttle: 0, steer: 0, brake: false };
export const DRIVE_STEP = 1 / 60;
export const WHEEL_NAMES = ['LF','LM','LR','RF','RM','RR'] as const;
export type WheelName = typeof WHEEL_NAMES[number];
export type WheelGeometry = { right: number; forward: number; radius: number };
export type WheelRotation = { steerRad: number; rollRad: number };
export type WheelLayout = Record<WheelName, WheelGeometry>;
/** Metres from the glTF neutral centres. The rig's +X points to the model's left. */
export const WHEEL_GEOMETRY: WheelLayout = {
  LF:{right:-1.0625,forward:1.1300,radius:.263}, LM:{right:-1.1845,forward:-.0550,radius:.263}, LR:{right:-1.0625,forward:-1.1300,radius:.263},
  RF:{right:1.0625,forward:1.1300,radius:.263}, RM:{right:1.1845,forward:-.0550,radius:.263}, RR:{right:1.0625,forward:-1.1300,radius:.263},
};

export type DriveTerrain = {
  height: (x:number,z:number) => number;
  slope: (x:number,z:number) => number;
  warning: (x:number,z:number) => string | null;
  sweep: (a:SurfacePose,b:SurfacePose) => string | null;
};
export type Air = {
  kind: 'hop' | 'bump'; time: number; peak: number; clear: number; dist: number;
  startY: number; escaped: boolean; canEscape: boolean;
};
export type VehicleState = {
  pose: SurfacePose; safePose: SurfacePose; speed: number; distance: number;
  vy: number; air: Air | null; flying: boolean; battery: number;
  wheels: Record<WheelName, WheelRotation>;
  warning: string | null; moving: boolean; discontinuity: boolean; pendingBreak: boolean;
  stationaryElapsed: number; safeElapsed: number; lifting: boolean;
  remainingMin: number; depthM: number; pressureBar: number;
};
export type SurfaceEvent =
  | {type:'liftoff' | 'wouldLift'; speed:number}
  | {type:'landed'; kind:Air['kind']; time:number; peak:number; clear:number; dist:number; impact:number}
  | {type:'blocked'; text:string}
  | {type:'escaped'; vEsc:number}
  | {type:'takeoff' | 'touchdown' | 'battery' | 'finished'}
  | {type:'task'; minutes:number}
  | {type:'burst'; mean:number; max:number; predicted:number; landed:number; lost:number};
export type StepResult = SurfaceEvent | null;
export type SurfaceCtx = {
  card: SurfaceBodyCard; site: SurfaceSite; env: Env; terrain: TerrainSource;
  physics: 'gravity' | 'legacy'; governor: boolean; target: number; rotor?: RotorInfo;
  testTrack?: boolean;
};
export type MotionCtx = Pick<SurfaceCtx, 'env'|'physics'|'governor'|'target'|'testTrack'> & {
  terrain: Pick<TerrainSource,'height'|'slope'|'hazard'>;
  geometry?: WheelLayout;
  sweep?: DriveTerrain['sweep'];
};

export const RAD = Math.PI / 180;
export const clampUnit = (v = 0) => Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0;
export const heading = (deg:number) => deg >= 0 && deg < 360 ? deg : (deg % 360 + 360) % 360;

export function newVehicle(pose: SurfacePose): VehicleState {
  return {
    pose: {...pose}, safePose: {...pose}, speed: 0, distance: 0,
    vy: 0, air: null, flying: false, battery: 100,
    wheels: Object.fromEntries(WHEEL_NAMES.map(name => [name, {steerRad:0,rollRad:0}])) as VehicleState['wheels'],
    warning: null, moving: false, discontinuity: false, pendingBreak: false,
    stationaryElapsed: .25, safeElapsed: 0, lifting: false,
    remainingMin: 127, depthM: 0, pressureBar: 1,
  };
}
export function locateOnVehicle(pose:SurfacePose, right:number, forward:number) {
  const h=pose.headingDeg*RAD;
  return {x:pose.x+right*Math.cos(h)+forward*Math.sin(h),z:pose.z+right*Math.sin(h)-forward*Math.cos(h)};
}

export function stopDrive(s:VehicleState) {
  if (s.air) return;
  if (Math.abs(s.speed)>=.02 || s.moving) s.stationaryElapsed=0;
  s.speed=0;
  s.vy=0;
  s.moving=s.lifting=false;
  s.discontinuity=s.pendingBreak=true;
}

export function recoverDrive(s:VehicleState) {
  s.pose={...s.safePose};
  s.warning=null;
  s.air=null;
  s.flying=false;
  s.safeElapsed=0;
  stopDrive(s);
}
