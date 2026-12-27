import { sweepHazard, type TerrainSource } from '../terrain/source';
import { SITES, sweptWarning, terrainHeight, terrainSlope, trafficWarning } from '../terrain/recipe';
import { MARS_CARD } from '../../cards/mars';
import { envFor } from '../environment';
import { beginFlight, stepBallistic } from './ballistic';
import {
  clampUnit, DRIVE_STEP, heading, locateOnVehicle, newVehicle, NO_INPUT, RAD, recoverDrive, stopDrive,
  WHEEL_GEOMETRY, WHEEL_NAMES, type DriveInput, type DriveTerrain, type MotionCtx, type PilotInput,
  type StepResult, type SurfacePose, type VehicleState, type WheelName, type WheelRotation,
} from './state';
export { DRIVE_STEP, locateOnVehicle, NO_INPUT, WHEEL_GEOMETRY, WHEEL_NAMES } from './state';
export type { DriveInput, DriveTerrain, SurfacePose, WheelName, WheelGeometry, WheelRotation } from './state';

export type DriveState = {
  pose:SurfacePose; safePose:SurfacePose; speed:number; distance:number;
  antenna:{x:number;z:number}; moving:boolean; stationary:boolean; discontinuity:boolean; warning:string|null;
  wheels:Record<WheelName,WheelRotation>;
};

const classroomTerrain:DriveTerrain = {height:terrainHeight, slope:terrainSlope, warning:trafficWarning, sweep:sweptWarning};
export const SPAWN_POSE:SurfacePose = {
  ...SITES.spawn, y:terrainHeight(SITES.spawn.x,SITES.spawn.z), headingDeg:Math.atan2(17,10)*180/Math.PI,
};

type DriveMap = DriveTerrain | TerrainSource;

function driveTerrain(map:DriveMap):DriveTerrain {
  if ('warning' in map) return map;
  return {height:map.height,slope:map.slope,warning:(x,z)=>map.hazard(x,z,1.65),
    sweep:(a,b)=>sweepHazard(map,a,b,1.65)};
}

export function validatePose(pose: SurfacePose|undefined, map: DriveMap = classroomTerrain): SurfacePose {
  const terrain=driveTerrain(map);
  const exit='exitPose' in map?map.exitPose:null;
  const fallback=exit ? {x:exit.x,z:exit.z,headingDeg:exit.headingRad/RAD} : SPAWN_POSE;
  const safe = pose && [pose.x,pose.y,pose.z,pose.headingDeg].every(Number.isFinite) && !terrain.warning(pose.x,pose.z) ? pose : fallback;
  return {...safe,y:terrain.height(safe.x,safe.z),headingDeg:heading(safe.headingDeg)};
}

function approach(current:number,target:number,amount:number) {
  return current<target ? Math.min(current+amount,target) : Math.max(current-amount,target);
}

/** The classroom model's three axles move as a unit. The instrumented test
 * track uses a point contact to measure the radius of the reference bump. */
function support(p:SurfacePose, ctx: MotionCtx, h:number) {
  const height = ctx.terrain.height;
  if (ctx.testTrack) return height(p.x,p.z);
  const halfBase = ctx.geometry?.LF.forward ?? .715;
  const x = Math.sin(h) * halfBase, z = Math.cos(h) * halfBase;
  return (height(p.x+x,p.z-z) + height(p.x,p.z) + height(p.x-x,p.z+z)) / 3;
}

export function stepWheeled(s:VehicleState, input:PilotInput, ctx:MotionCtx, dt=DRIVE_STEP): StepResult {
  if (!(dt>0 && dt<=DRIVE_STEP)) return null;
  if (s.air) return stepBallistic(s,ctx,dt);
  const {env,terrain} = ctx;
  const geometry = ctx.geometry ?? WHEEL_GEOMETRY;
  s.discontinuity=s.pendingBreak;
  s.pendingBreak=false;
  const throttle=clampUnit(input.throttle);
  const curvature=clampUnit(input.steer)*.32;
  const requested=input.brake ? 0 : throttle * (throttle>0 ? ctx.target : .6);
  const gravity=ctx.physics==='gravity';
  const target = gravity && ctx.governor ? Math.sign(requested) * Math.min(Math.abs(requested), env.safeSpeed) : requested;
  const slowing=Math.abs(target)<Math.abs(s.speed)||s.speed*target<0;
  const acceleration=input.brake ? 2.4 : slowing ? 1.2 : .6;
  const nextSpeed=approach(s.speed,target,(gravity ? Math.min(env.traction,acceleration) : acceleration)*dt);
  // The slope warning is only for open terrain. A laboratory run is meant
  // to traverse the complete 15° ramp; its 18° obstacle guard remains active.
  const warnSlope = !ctx.testTrack;
  const travel=(s.speed+nextSpeed)*.5*dt;
  const old=s.pose;
  const headingChange=travel*curvature;
  const midHeading=old.headingDeg*RAD+headingChange*.5;
  const next={x:old.x+Math.sin(midHeading)*travel,z:old.z-Math.cos(midHeading)*travel,y:old.y,headingDeg:heading(old.headingDeg+headingChange/RAD)};
  const moved = Math.abs(travel)>1e-9;
  // A normal step is at most 6.7 cm, below the 18 cm hazard sampling interval.
  const blocked = moved ? (ctx.sweep ? ctx.sweep(old,next) : terrain.hazard(next.x,next.z)) : null;
  for(const name of WHEEL_NAMES) {
    const g=geometry[name];
    s.wheels[name].steerRad=name.endsWith('M') ? 0 : Math.atan2(curvature*g.forward,1-curvature*g.right);
  }
  if (blocked) {
    const announce = s.warning !== blocked;
    s.warning=blocked;
    s.safeElapsed=0;
    stopDrive(s);
    return announce ? {type:'blocked',text:blocked} : null;
  }
  const delta = moved ? support(next,ctx,midHeading) - support(old,ctx,midHeading) : 0;
  const lift = moved && s.moving && (s.vy-env.g*dt)*dt > delta+1e-10;
  const notify = lift && !s.lifting;
  s.lifting=lift;
  if (lift && gravity) {
    // Centre height is used for rendering. Launch tangent follows the centre
    // with the half-step correction for the previous finite difference.
    const current = terrain.height(old.x,old.z);
    const previous = terrain.height(2*old.x-next.x,2*old.z-next.z);
    s.vy=(current-previous)/dt-.5*env.g*dt;
    beginFlight(s,'bump');
    stepBallistic(s,ctx,dt);
    return {type:'liftoff',speed:s.speed};
  }
  s.vy=delta/dt;
  s.pose={...next,y:terrain.height(next.x,next.z)};
  s.speed=nextSpeed;
  s.moving=Math.abs(travel)>1e-8;
  s.distance+=Math.abs(travel);
  for(const name of WHEEL_NAMES) {
    const g=geometry[name], wheel=s.wheels[name];
    const a=locateOnVehicle(old,g.right,g.forward), b=locateOnVehicle(s.pose,g.right,g.forward);
    const direction=midHeading+wheel.steerRad;
    const wheelTravel=(b.x-a.x)*Math.sin(direction)-(b.z-a.z)*Math.cos(direction);
    if(Number.isFinite(g.radius)&&g.radius>0)wheel.rollRad+=wheelTravel/g.radius;
  }
  s.stationaryElapsed=Math.abs(s.speed)<.02 ? s.stationaryElapsed+dt : 0;
  const slope=terrain.slope(s.pose.x,s.pose.z);
  if(s.moving||!s.warning)s.warning=warnSlope && slope>=12 ? '경사가 있습니다. 평탄한 길로 우회하세요.' : null;
  if(slope<12&&!terrain.hazard(s.pose.x,s.pose.z)) {
    s.safeElapsed+=dt;
    if(s.safeElapsed>=1)s.safePose={...s.pose};
  } else s.safeElapsed=0;
  return notify ? {type:'wouldLift',speed:s.speed} : null;
}

/** Backwards-compatible adapter for Perseverance, including its sensor offset. */
export function createDrive(initialPose?:SurfacePose,map:DriveMap=classroomTerrain,geometry=WHEEL_GEOMETRY,
  antennaOffset={right:0,forward:-1.021}, physics:MotionCtx['physics']='gravity') {
  const terrain=driveTerrain(map);
  const s = newVehicle(validatePose(initialPose,map));
  const ctx:MotionCtx = {
    env:envFor(MARS_CARD),target:1.2,governor:true,physics,geometry,
    terrain:{height:terrain.height,slope:terrain.slope,hazard:terrain.warning},sweep:terrain.sweep,
  };
  function snapshot():DriveState {
    return {
      pose:{...s.pose},safePose:{...s.safePose},speed:s.speed,distance:s.distance,
      antenna:locateOnVehicle(s.pose,antennaOffset.right,antennaOffset.forward),
      moving:s.moving,stationary:s.stationaryElapsed>=.25,discontinuity:s.discontinuity,warning:s.warning,
      wheels:Object.fromEntries(WHEEL_NAMES.map(name=>[name,{...s.wheels[name]}])) as DriveState['wheels'],
    };
  }
  return {
    snapshot,
    step(input:DriveInput=NO_INPUT,radarLimit=false,dt=DRIVE_STEP) {
      ctx.target=radarLimit ? .6 : 1.2;
      stepWheeled(s,input,ctx,dt);
      return snapshot();
    },
    stop() { stopDrive(s); },
    recover() { s.safePose=validatePose(s.safePose,map); recoverDrive(s); return snapshot(); },
  };
}
