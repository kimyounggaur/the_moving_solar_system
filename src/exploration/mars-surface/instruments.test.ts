import { describe,expect,it } from 'vitest';
import {
  addRadarSegment, advanceRadar, addRockTarget, clipRadarPath, createPhoto, createRadar,
  C_LINE, radarProgress, radarColumnPoint, validSurfaceResult
} from './instruments';
import type { SurfaceContext } from './instruments';
import type { DriveSnapshot } from './scene';

const context:SurfaceContext={
  runId:'test',mapId:'jezero-classroom',mapVersion:1,origin:'simulation',poseM:[71,0,42],headingDeg:90
};
const x=(m:number,z=42)=>({x:71+m,z});
const point=(m:number):DriveSnapshot=>({
  antenna:x(m),pose:{x:71+m,y:0,z:42,headingDeg:90},
  safePose:{x:71,y:0,z:42,headingDeg:90},speed:.6,moving:true,stationary:false,discontinuity:false,
  distance:Math.abs(m),warning:null,view:'rear',zoom:1,cameraDirection:[1,0,0],cameraFov:45,
  wheels:{LF:{steerRad:0,rollRad:0},LM:{steerRad:0,rollRad:0},LR:{steerRad:0,rollRad:0},
    RF:{steerRad:0,rollRad:0},RM:{steerRad:0,rollRad:0},RR:{steerRad:0,rollRad:0}}
});

describe('T04 optical evidence',()=>{
  const photo=new Blob(['image payload'],{type:'image/png'});
  it('central visible target determines site and a normalized annotation is required for A mission evidence',()=>{
    const raw=createPhoto(context,[100,80],[0,0,-1],45,'A');
    expect(validSurfaceResult(raw,photo)).toBe(true);
    expect(validSurfaceResult(raw,photo,true)).toBe(false);
    const result={...raw,annotation:{start:[.25,.2] as const,end:[.8,.7] as const}};
    expect(validSurfaceResult(result,photo,true)).toBe(true);
    expect(validSurfaceResult({...result,annotation:{start:[-.1,0],end:[.5,.9]}},photo,true)).toBe(false);
    expect(validSurfaceResult(result,new Blob([]),true)).toBe(false);
    expect(validSurfaceResult({...result,captureSize:[0,12]},photo,true)).toBe(false);
  });
  it('non-A and lightweight capture metadata are distinct',()=>{
    const image=createPhoto({...context,origin:'lightweight'},[400,200],[0,0,-1],45,'B-dark');
    expect(image.captureMode).toBe('preset-image');
    expect(image.siteId).toBe('free');
    expect(validSurfaceResult(image,photo)).toBe(true);
    expect(validSurfaceResult(image,photo,true)).toBe(false);
  });
});

describe('T05 paired rock evidence',()=>{
  it('same target replaces one slot, two unique targets are one valid record',()=>{
    const one=addRockTarget(context,null,'B-light',[52,1,45]);
    const again=addRockTarget(context,one,'B-light',[52,1.1,45]);
    expect(again.targets).toHaveLength(1);
    expect(validSurfaceResult(again)).toBe(false);
    const pair=addRockTarget(context,again,'B-dark',[53,1,45]);
    expect(pair.targets.map(t=>t.id)).toEqual(['B-light','B-dark']);
    expect(validSurfaceResult(pair,undefined,true)).toBe(true);
    expect(validSurfaceResult({...pair,targets:[pair.targets[0],pair.targets[0]]})).toBe(false);
    const otherOrder=addRockTarget(context,addRockTarget(context,null,'B-dark',[53,1,45]),'B-light',[52,1.1,45]);
    expect(otherOrder.targets).toEqual(pair.targets);
  });
});

describe('T06 radar distance and gaps',()=>{
  it('0→10→5→10 remains 10m then 10→20 completes; reverse does not duplicate',()=>{
    let r=createRadar(context);
    for (const [a,b] of [[0,10],[10,5],[5,10]]) r=addRadarSegment(r,x(a),x(b));
    expect(r.distanceM).toBeCloseTo(10);
    expect(r.columns.filter(Boolean)).toHaveLength(40);
    expect(radarProgress(r)).toBe(50);
    const original=r.columns.slice(0,40);
    r=addRadarSegment(r,x(10),x(20));
    expect(r.distanceM).toBeCloseTo(20);
    expect(r.columns.filter(Boolean)).toHaveLength(80);
    expect(r.columns.slice(0,40)).toEqual(original);
    expect(r.complete).toBe(true);
    expect(validSurfaceResult(r,undefined,true)).toBe(true);
    const reverse=addRadarSegment(r,x(20),x(0));
    expect(reverse.columns).toEqual(r.columns);
    expect(reverse.distanceM).toBeCloseTo(20);
    expect(radarProgress(reverse)).toBe(100);
    expect(addRadarSegment(createRadar(context),x(20),x(0)).columns).toEqual(r.columns);
  });
  it('outside corridor detour preserves missing interval until normal path fills it',()=>{
    let r=addRadarSegment(createRadar(context),x(0),x(8));
    r=addRadarSegment(r,x(8),x(8,44));
    r=addRadarSegment(r,x(8,44),x(12,44));
    r=addRadarSegment(r,x(12,44),x(12));
    r=addRadarSegment(r,x(12),x(20));
    expect(r.distanceM).toBeCloseTo(16);
    expect(r.columns.slice(32,48)).toEqual(Array(16).fill(null));
    expect(r.complete).toBe(false);
    expect(validSurfaceResult(r)).toBe(true);
    expect(validSurfaceResult(r,undefined,true)).toBe(false);
    expect(addRadarSegment(r,x(12),x(8)).complete).toBe(true);
  });
  it('does not sample stopped, turning, reset, overspeed or large discontinuous steps',()=>{
    const r=createRadar(context);
    const prev=point(5), next=point(5.01);
    expect(advanceRadar(r,null,next)).toBe(r);
    expect(advanceRadar(r,prev,{...next,speed:0,moving:false})).toBe(r);
    expect(advanceRadar(r,prev,{...next,pose:prev.pose})).toBe(r);
    expect(advanceRadar(r,prev,{...next,discontinuity:true})).toBe(r);
    expect(advanceRadar(r,prev,{...next,speed:.9})).toBe(r);
    expect(advanceRadar(r,prev,point(18))).toBe(r);
    expect(advanceRadar(r,prev,next).distanceM).toBeCloseTo(.01);
  });
  it('equivalent subdivided drive paths produce the same unique coverage and deterministic columns',()=>{
    function collect(step:number){
      let r=createRadar(context);
      for(let m=0;m<20;m+=step)r=advanceRadar(r,point(m),point(Math.min(m+step,20)));
      return r;
    }
    const a=collect(.02), b=collect(.01);
    expect(a.distanceM).toBeCloseTo(b.distanceM,7);
    expect(a.columns).toEqual(b.columns);
    expect(a.complete).toBe(true);
  });
  it('clips to corridor edges; internal gap cannot be excused by endpoint tolerance',()=>{
    expect(clipRadarPath(x(-1),x(21))).toEqual([x(0),x(20)]);
    expect(clipRadarPath(x(0,44),x(20,44))).toBeNull();
    let r=addRadarSegment(createRadar(context),x(.005),x(10));
    r=addRadarSegment(r,x(10.001),x(20));
    expect(r.distanceM).toBeCloseTo(19.994);
    expect(r.complete).toBe(false);
    expect(radarProgress(r)).toBe(99);
    expect(radarColumnPoint(0)).toEqual(x(.125));
    expect(radarColumnPoint(C_LINE.count-1)).toEqual(x(19.875));
    expect(radarColumnPoint(C_LINE.count)).toBeNull();
  });
});
