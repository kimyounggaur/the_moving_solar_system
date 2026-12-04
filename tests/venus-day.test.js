import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { solarDayPeriod, VENUS_DAY, sampleVenusDay, advanceVenusDay, clampVenusDay } from '../src/planetary-day.js';
import { fitVenusDayView } from '../src/venus-day-observation.js';

test('sidereal retrograde and prograde rotations give Venus 116.75 and Mercury 175.94 solar days',()=>{
  assert.ok(Math.abs(solarDayPeriod(-243,224.7)-116.75)<.01);
  assert.ok(Math.abs(solarDayPeriod(87.97*2/3,87.97)-175.94)<1e-8);
});
test('Venus sunrise west, noon, sunset east, midnight and next sunrise in fixed geometry',()=>{
  const states=Array.from({length:5},(_,i)=>sampleVenusDay(i*VENUS_DAY.solarDays/4));
  assert.deepEqual(states.map(s=>Math.round(s.sunElevation)),[0,90,0,-90,0]);
  assert.deepEqual(states.map(s=>s.sunOnWest),[true,true,false,true,true]);
  assert.ok(states[1].surfaceRotation<0);
  assert.ok(Math.abs(states[4].surfaceRotation+2*Math.PI)<1e-9);
  assert.equal(states[4].cloudLaps,29.1875);
});
test('cloud shell runs west relative to solid surface once every four days and 29.19 times in a solar day',()=>{
  const sample=sampleVenusDay(4);
  assert.ok(Math.abs(sample.cloudRotation-sample.surfaceRotation+2*Math.PI)<1e-9);
  const end=sampleVenusDay(VENUS_DAY.solarDays);
  assert.ok(Math.abs((end.surfaceRotation-end.cloudRotation)/(2*Math.PI)-29.1875)<1e-9);
});
test('day clock clamps, uses independent speed and gives deterministic results at common refresh rates',()=>{
  assert.equal(clampVenusDay(NaN),0);
  assert.equal(clampVenusDay(-10),0);
  assert.equal(clampVenusDay(200),116.75);
  for(const rate of [30,60,120]) {
    let normal=0,cloud=0;
    for(let i=0;i<rate*5;i++){normal=advanceVenusDay(normal,1/rate);cloud=advanceVenusDay(cloud,1/rate,true);}
    assert.ok(Math.abs(normal-20)<1e-9);
    assert.ok(Math.abs(cloud-5)<1e-9);
  }
});
test('the Venus disc fits safe viewport areas at mobile portrait, landscape and desktop',()=>{
  for(const [width,height,rect] of [
    [360,640,{left:12,right:348,top:60,bottom:285}],
    [844,390,{left:12,right:494,top:65,bottom:378}],
    [1200,800,{left:12,right:650,top:68,bottom:788}],
  ]) {
    const camera=new PerspectiveCamera(24,width/height,.002,3000);
    const center=new Vector3(4,0,0), radius=.11875;
    const pose=fitVenusDayView({camera,center,radius,safeRect:rect,width,height});
    camera.position.copy(pose.position);camera.lookAt(pose.target);camera.updateMatrixWorld(true);
    for(let az=0;az<=Math.PI*2;az+=.1)for(let el=-Math.PI/2;el<=Math.PI/2;el+=.12){
      const p=new Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)).multiplyScalar(radius*1.02).add(center).project(camera);
      const x=(p.x+1)*width/2,y=(1-p.y)*height/2;
      assert.ok(x>=rect.left&&x<=rect.right&&y>=rect.top&&y<=rect.bottom,
        `projected sphere exceeds safe area ${width}×${height} at ${x}, ${y}`);
    }
  }
});
