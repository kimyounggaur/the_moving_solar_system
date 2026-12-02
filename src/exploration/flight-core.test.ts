import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { createFlight, type FlightBody } from './flight-core.mjs';

function sceneBodies():FlightBody[] {
  const make=(id:string,x:number,radius:number,parentId?:string):FlightBody=>({id,center:new Vector3(x,0,0),radius,orbitRadius:x,parentId,velocity:new Vector3()});
  const saturn=make('saturn',12,.625,'sun');
  saturn.ringNormal=new Vector3(0,1,0);
  saturn.ringOuter=2.31;
  saturn.ringInner=1.24;
  return [make('sun',0,1.5),make('earth',5,.125,'sun'),make('moon',5.43,.034,'earth'),saturn];
}

describe('exploration flight relocation and original collision core',()=>{
  it('relocates outside a collision volume and aims at the actual requested world point',()=>{
    const bodies=sceneBodies(),pose=createFlight();pose.spawn(bodies);
    const earth=bodies[1];
    pose.relocate(earth.center.clone().add(new Vector3(.05,0,0)),earth.center,bodies);
    expect(pose.position.distanceTo(earth.center)).toBeGreaterThan(earth.radius+.009);
    const desired=earth.center.clone().sub(pose.position).normalize();
    expect(new Vector3(0,0,-1).applyQuaternion(pose.quaternion).dot(desired)).toBeCloseTo(1,7);
  });
  it('vertical positive/negative aim obeys the nose convention',()=>{
    const bodies=sceneBodies(),pose=createFlight();pose.spawn(bodies);
    const point=new Vector3(5,2,4),aim=new Vector3(5,2.4,4.1);
    pose.relocate(point,aim,bodies);
    expect(new Vector3(0,0,-1).applyQuaternion(pose.quaternion).angleTo(aim.clone().sub(point))).toBeLessThan(1e-6);
  });
  it('blocks manual forward motion before crossing an opaque body',()=>{
    const bodies=sceneBodies(),pose=createFlight();pose.spawn(bodies);
    const earth=bodies[1];
    pose.relocate(earth.center.clone().add(new Vector3(0,0,.5)),earth.center,bodies);
    for(let step=0;step<420;step++)pose.update(1/60,bodies,{forward:1,turn:0,lift:0});
    expect(pose.position.distanceTo(earth.center)).toBeGreaterThan(earth.radius+.009);
    expect(pose.position.z).toBeLessThan(.5);
  });
  it('uses the authored ring extent for safe relocation and aft-camera obstruction',()=>{
    const bodies=sceneBodies(),pose=createFlight();pose.spawn(bodies);
    const saturn=bodies[3],p=saturn.center.clone().add(new Vector3(saturn.radius*2.30,.0001,0));
    pose.relocate(p,saturn.center,bodies);
    const offset=pose.position.clone().sub(saturn.center);
    // Correction can move in either radial or vertical direction but must leave
    // the guarded plane and not remain inside the ring's collision slab.
    expect(Math.abs(offset.y)>.009 || Math.hypot(offset.x,offset.z)>saturn.radius*2.31).toBe(true);
    const start=saturn.center.clone().add(new Vector3(0,0,2));
    const end=saturn.center.clone().add(new Vector3(0,0,.1));
    expect(pose.cameraArmFraction(start,end)).toBeLessThan(1);
  });
});
