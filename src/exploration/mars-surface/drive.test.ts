import { describe, expect, it } from 'vitest';
import { createDrive, DRIVE_STEP, locateOnVehicle, NO_INPUT, SPAWN_POSE, type DriveInput, type DriveTerrain, type SurfacePose, WHEEL_NAMES } from './drive';
import { MAP_LABEL, OBSTACLES, ROUTE, SITES, sweptWarning, terrainHeight, terrainNormal, terrainSlope, trafficWarning } from './terrain';

const flat:DriveTerrain={height:()=>0,slope:()=>0,warning:()=>null,sweep:()=>null};
const at:SurfacePose={x:50,y:0,z:50,headingDeg:0};
function steps(drive:ReturnType<typeof createDrive>, input:DriveInput, count:number, radar=false) {
  for(let i=0;i<count;i++)drive.step(input,radar);
  return drive.snapshot();
}
describe('Jezero T02 drive',()=>{
  it('rolls six wheels forward 5m then back 5m with reverse spin',()=>{
    const drive=createDrive(at,flat);
    const forward={throttle:.5,steer:0,brake:false},reverse={throttle:-1,steer:0,brake:false};
    steps(drive,forward,515);const end=steps(drive,NO_INPUT,45);
    expect(end.pose.z).toBeCloseTo(45,6);expect(end.distance).toBeCloseTo(5,6);expect(end.stationary).toBe(true);
    expect(WHEEL_NAMES.every(name=>end.wheels[name].rollRad>18)).toBe(true);
    steps(drive,reverse,515);const restored=steps(drive,NO_INPUT,45);
    expect(restored.pose.z).toBeCloseTo(50,6);expect(restored.distance).toBeCloseTo(10,6);
    expect(WHEEL_NAMES.every(name=>Math.abs(restored.wheels[name].rollRad)<1e-6)).toBe(true);
  });
  it('has oppositely steered front/back and shorter inside wheel travel',()=>{
    const drive=createDrive(at,flat);
    const out=steps(drive,{throttle:1,steer:1,brake:false},120);
    expect(out.pose.headingDeg).toBeGreaterThan(0);expect(out.wheels.LF.steerRad).toBeGreaterThan(0);expect(out.wheels.LR.steerRad).toBeLessThan(0);
    expect(out.wheels.LM.steerRad).toBe(0);expect(out.wheels.RM.steerRad).toBe(0);
    expect(out.wheels.RF.rollRad).toBeLessThan(out.wheels.LF.rollRad);expect(out.wheels.RR.rollRad).toBeLessThan(out.wheels.LR.rollRad);
  });
  it('fixed 60Hz state is equivalent in 30/60 fps frame groups',()=>{
    const replay=(group:number)=>{const d=createDrive(at,flat);for(let i=0;i<360;i+=group)for(let k=i;k<i+group;k++)d.step({throttle:k<240?1:-1,steer:k<120?.7:-.4,brake:false});return d.snapshot();};
    expect(replay(1)).toEqual(replay(2));expect(replay(1)).toEqual(replay(5));
  });
  it('limits radar to .6 m/s, stops and emits discontinuity markers',()=>{
    const drive=createDrive(at,flat);
    steps(drive,{throttle:1,steer:0,brake:false},240);expect(drive.snapshot().speed).toBe(1.2);
    steps(drive,{throttle:1,steer:0,brake:false},180,true);expect(drive.snapshot().speed).toBe(.6);
    drive.stop();expect(drive.snapshot().speed).toBe(0);expect(drive.step().discontinuity).toBe(true);expect(drive.step().discontinuity).toBe(false);
    steps(drive,NO_INPUT,20);expect(drive.snapshot().stationary).toBe(true);
    expect(drive.recover().discontinuity).toBe(true);
  });
  it('projects actual rear-mounted antenna towards the rear of the heading',()=>{
    const north=locateOnVehicle(at,0,-1.021);expect(north).toEqual({x:50,z:51.021});
    const east=locateOnVehicle({...at,headingDeg:90},0,-1.021);expect(east.x).toBeCloseTo(48.979);expect(east.z).toBeCloseTo(50);
  });
});
describe('Jezero T03 terrain',()=>{
  it('uses a declared local classroom reconstruction and continuous deterministic terrain',()=>{
    expect(MAP_LABEL).toContain('교육용');expect(terrainHeight(24.9,23.7)).toBe(terrainHeight(24.9,23.7));
    for(const point of ROUTE){expect(Number.isFinite(terrainHeight(point.x,point.z))).toBe(true);expect(terrainSlope(point.x,point.z)).toBeLessThan(12);expect(trafficWarning(point.x,point.z)).toBeNull();}
    expect(Math.hypot(...terrainNormal(28.3,26))).toBeCloseTo(1);
  });
  it('the entire suggested route is traversable with footprint and slope guard',()=>{
    for(let i=1;i<ROUTE.length;i++)expect(sweptWarning(ROUTE[i-1],ROUTE[i])).toBeNull();
  });
  it('blocks thin obstacle crossings and invalid starting positions',()=>{
    const obstacle=OBSTACLES[2];expect(sweptWarning({x:obstacle.x-6,z:obstacle.z},{x:obstacle.x+6,z:obstacle.z})).toContain('암석');
    expect(trafficWarning(.5,50)).toContain('경계');
    expect(createDrive({x:obstacle.x,y:99,z:obstacle.z,headingDeg:10}).snapshot().pose).toEqual(SPAWN_POSE);
    expect(createDrive({x:Infinity,y:0,z:0,headingDeg:0}).snapshot().pose).toEqual(SPAWN_POSE);
  });
  it('refuses steep hills and stops on collision without increasing distance',()=>{
    let steep: {x:number,z:number}|undefined;
    for(let x=2;x<45&&!steep;x++)for(let z=2;z<40&&!steep;z++)if(terrainSlope(x,z)>18)steep={x,z};
    expect(steep).toBeDefined();expect(trafficWarning(steep!.x,steep!.z)).toContain('급경사');
    const drive=createDrive({x:SITES.A.x,y:0,z:SITES.A.z,headingDeg:Math.atan2(3,4)*180/Math.PI});
    let collision=false;
    for(let i=0;i<420;i++){const a=drive.snapshot(),b=drive.step({throttle:1,steer:0,brake:false});if(b.warning?.includes('암석')){expect(b.distance).toEqual(a.distance);expect(b.discontinuity).toBe(true);expect(b.speed).toBe(0);collision=true;break;}}
    expect(collision).toBe(true);expect(drive.recover().warning).toBeNull();expect(trafficWarning(drive.snapshot().pose.x,drive.snapshot().pose.z)).toBeNull();
    expect(drive.step(NO_INPUT,false,DRIVE_STEP*60).discontinuity).toBe(true);
  });
});

it('drives from spawn to all three actual sites through the safe detour without changing pose directly',()=>{
  const drive=createDrive();
  const angleError=(target:number,heading:number)=>(target-heading+540)%360-180;
  const waypoint=(target:{x:number;z:number},reverse=false,tolerance=.8)=>{
    for(let t=0;t<7200;t++) {
      const state=drive.snapshot(),dx=target.x-state.pose.x,dz=target.z-state.pose.z;
      if(Math.hypot(dx,dz)<=tolerance){
        const stopped=steps(drive,{throttle:0,steer:0,brake:true},90);
        expect(Math.hypot(target.x-stopped.pose.x,target.z-stopped.pose.z)).toBeLessThan(tolerance+.4);
        expect(stopped.stationary).toBe(true);return;
      }
      const heading=Math.atan2(dx,-dz)*180/Math.PI+(reverse?180:0);
      const error=angleError(heading,state.pose.headingDeg),direction=reverse?-1:1;
      const next=drive.step({throttle:direction*.68,steer:Math.max(-1,Math.min(1,error*direction/20)),brake:false});
      expect(next.warning?.includes('암석')||next.warning?.includes('급경사')||next.warning?.includes('경계'), JSON.stringify({target,pose:next.pose,warning:next.warning})).not.toBe(true);
    }
    throw new Error('Could not reach waypoint '+JSON.stringify({target,pose:drive.snapshot().pose}));
  };
  waypoint(SITES.A);
  waypoint({x:36,z:66});waypoint({x:43,z:63});waypoint({x:45,z:56});
  waypoint(SITES.B);
  waypoint({x:46,z:54},true);waypoint({x:55,z:52});waypoint({x:62,z:51});
  waypoint({x:67,z:43.5});waypoint(SITES.C0);waypoint(SITES.C1);
  expect(drive.snapshot().distance).toBeGreaterThan(80);
});
