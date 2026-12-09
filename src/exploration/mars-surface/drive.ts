import { SITES, sweptWarning, terrainHeight, terrainSlope, trafficWarning } from './terrain';

export type SurfacePose = { x:number; y:number; z:number; headingDeg:number };
export type DriveInput = { throttle:number; steer:number; brake:boolean };
export const NO_INPUT:DriveInput = { throttle:0, steer:0, brake:false };
export const DRIVE_STEP = 1/60;
export const SPAWN_POSE:SurfacePose = { ...SITES.spawn, y:terrainHeight(SITES.spawn.x,SITES.spawn.z), headingDeg:Math.atan2(17,10)*180/Math.PI };
export const WHEEL_NAMES = ['LF','LM','LR','RF','RM','RR'] as const;
export type WheelName = typeof WHEEL_NAMES[number];
export type WheelGeometry = { right:number; forward:number; radius:number };
export type WheelRotation = { steerRad:number; rollRad:number };
/** Default GLB neutral centres, obtained by summing glTF node translations in metres.
 * +X is model-left and +Z is forward, hence the sign change for vehicle-right. */
export const WHEEL_GEOMETRY:Record<WheelName,WheelGeometry> = {
  LF:{right:-1.0625,forward:1.1300,radius:.263}, LM:{right:-1.1845,forward:-.0550,radius:.263}, LR:{right:-1.0625,forward:-1.1300,radius:.263},
  RF:{right:1.0625,forward:1.1300,radius:.263}, RM:{right:1.1845,forward:-.0550,radius:.263}, RR:{right:1.0625,forward:-1.1300,radius:.263},
};
export type DriveState = {
  pose:SurfacePose; safePose:SurfacePose; speed:number; distance:number;
  antenna:{x:number;z:number}; moving:boolean; stationary:boolean; discontinuity:boolean; warning:string|null;
  wheels:Record<WheelName,WheelRotation>;
};
export type DriveTerrain = {
  height:(x:number,z:number)=>number;
  slope:(x:number,z:number)=>number;
  warning:(x:number,z:number)=>string|null;
  sweep:(a:SurfacePose,b:SurfacePose)=>string|null;
};
const classroomTerrain:DriveTerrain = { height:terrainHeight, slope:terrainSlope, warning:trafficWarning, sweep:sweptWarning };
const radians=Math.PI/180;
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
const normHeading=(degrees:number)=>degrees>=0&&degrees<360?degrees:(degrees%360+360)%360;
export function locateOnVehicle(pose:SurfacePose,right:number,forward:number) {
  const h=pose.headingDeg*radians;
  return {x:pose.x+right*Math.cos(h)+forward*Math.sin(h),z:pose.z+right*Math.sin(h)-forward*Math.cos(h)};
}
export function validatePose(pose:SurfacePose|undefined, terrain:DriveTerrain=classroomTerrain):SurfacePose {
  const safe=pose&&[pose.x,pose.y,pose.z,pose.headingDeg].every(Number.isFinite)&&!terrain.warning(pose.x,pose.z)?pose:SPAWN_POSE;
  return { ...safe, y:terrain.height(safe.x,safe.z),headingDeg:normHeading(safe.headingDeg) };
}
function approach(current:number,target:number,amount:number) {
  return current<target?Math.min(current+amount,target):Math.max(current-amount,target);
}
export function createDrive(initialPose?:SurfacePose,terrain:DriveTerrain=classroomTerrain,geometry=WHEEL_GEOMETRY,antennaOffset={right:0,forward:-1.021}) {
  let pose=validatePose(initialPose,terrain), safePose={...pose}, speed=0,distance=0,stationaryElapsed=.25,safeElapsed=0;
  let moving=false,discontinuity=false,pendingBreak=false,warning:string|null=null;
  const wheels=Object.fromEntries(WHEEL_NAMES.map(name=>[name,{steerRad:0,rollRad:0}])) as Record<WheelName,WheelRotation>;
  function snapshot():DriveState {
    return {pose:{...pose},safePose:{...safePose},speed,distance,antenna:locateOnVehicle(pose,antennaOffset.right,antennaOffset.forward),moving,stationary:stationaryElapsed>=.25,discontinuity,warning,
      wheels:Object.fromEntries(WHEEL_NAMES.map(name=>[name,{...wheels[name]}])) as Record<WheelName,WheelRotation>};
  }
  function stop(){if(Math.abs(speed)>=.02||moving)stationaryElapsed=0;speed=0;moving=false;discontinuity=pendingBreak=true;}
  function recover() {
    pose=validatePose(safePose,terrain);safePose={...pose};warning=null;safeElapsed=0;stop();return snapshot();
  }
  function step(input:DriveInput=NO_INPUT,radarLimit=false,dt=DRIVE_STEP):DriveState {
    if(!(dt>0)||dt>DRIVE_STEP*1.01)return snapshot();
    discontinuity=pendingBreak;pendingBreak=false;
    const throttle=clamp(Number.isFinite(input.throttle)?input.throttle:0,-1,1);
    const curvature=clamp(Number.isFinite(input.steer)?input.steer:0,-1,1)*.32;
    const target=input.brake?0:throttle*(throttle>0&&!radarLimit?1.2:.6);
    const slowing=Math.abs(target)<Math.abs(speed)||speed*target<0;
    const acceleration=input.brake?2.4:slowing?1.2:.6;
    const nextSpeed=approach(speed,target,acceleration*dt);
    // Midpoint integration for deterministic, continuous forward and reverse paths.
    const travel=(speed+nextSpeed)*.5*dt;
    const oldPose=pose;
    const headingChange=travel*curvature;
    const midHeading=pose.headingDeg*radians+headingChange*.5;
    const nextPose={ x:pose.x+Math.sin(midHeading)*travel, z:pose.z-Math.cos(midHeading)*travel, y:pose.y, headingDeg:normHeading(pose.headingDeg+headingChange/radians) };
    const blocked=Math.abs(travel)>1e-9?terrain.sweep(pose,nextPose):null;
    for(const name of WHEEL_NAMES) {
      const g=geometry[name];
      wheels[name].steerRad=name.endsWith('M')?0:Math.atan2(curvature*g.forward,1-curvature*g.right);
    }
    if(blocked){warning=blocked;safeElapsed=0;stop();return snapshot();}
    pose={...nextPose,y:terrain.height(nextPose.x,nextPose.z)};
    speed=nextSpeed; moving=Math.abs(travel)>1e-8;
    distance+=Math.abs(travel);
    for(const name of WHEEL_NAMES) {
      const g=geometry[name], wheel=wheels[name];
      const a=locateOnVehicle(oldPose,g.right,g.forward), b=locateOnVehicle(pose,g.right,g.forward);
      const direction=midHeading+wheel.steerRad;
      const wheelTravel=(b.x-a.x)*Math.sin(direction)-(b.z-a.z)*Math.cos(direction);
      if(Number.isFinite(g.radius)&&g.radius>0)wheel.rollRad+=wheelTravel/g.radius;
    }
    stationaryElapsed=Math.abs(speed)<.02?stationaryElapsed+dt:0;
    const slope=terrain.slope(pose.x,pose.z);
    if(moving||!warning)warning=slope>=12?'경사가 있습니다. 평탄한 길로 우회하세요.':null;
    // A checkpoint must stay clear of collisions and high slopes for at least a second.
    if(slope<12&&!terrain.warning(pose.x,pose.z)) {
      safeElapsed+=dt;
      if(safeElapsed>=1)safePose={...pose};
    } else safeElapsed=0;
    return snapshot();
  }
  return {snapshot,step,stop,recover};
}
