import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createQualityGovernor, qualityProfile, createPacer, createCinematicPressure, qaScale } from '../src/quality-governor.js';

function exercise() {
  let now=0;
  const governor=createQualityGovernor();
  function advance(ms,interval,opts) {
    const end=now+ms;
    while(now < end) {
      now = Math.min(now+interval, end);
      governor.sample(now,interval,opts);
    }
    return governor.level;
  }
  return {advance,governor};
}
test('sustained overload steps down only after 3s and then at most once per 2s',()=>{
  const {advance}=exercise();
  assert.equal(advance(5000,40),0);
  assert.equal(advance(1500,25,{idle:true}),0);
  assert.equal(advance(2999,41),0);
  assert.equal(advance(1,41),1);
  assert.equal(advance(1999,41),1);
  assert.equal(advance(1,41),2);
  assert.equal(advance(30000,41),6);
});
test('sustained recovery is slow and locked transitions discard timing history',()=>{
  const {advance,governor:g}=exercise();
  advance(5000,50);
  const release=g.lock(), close=g.lock();
  release();release();
  assert.equal(advance(40000,20),2);
  close();
  assert.equal(advance(19999,30),2);
  assert.equal(advance(1,30),1);
  assert.equal(advance(7999,30),1);
  assert.equal(advance(1,30),0);
  assert.equal(advance(15000,100,{idle:true}),0);
  assert.equal(advance(10000,100,{hidden:true}),0);
});
test('manual preference waits for the last lock, auto resumes without inheriting stale frames',()=>{
  const {advance,governor:g}=exercise();
  const release=g.lock();
  g.setMode('fast');
  assert.equal(g.level,0);
  release();
  assert.equal(g.level,3);
  assert.equal(advance(5000,70),3);
  g.setMode('sharp');
  assert.equal(advance(5000,70),0);
  g.setMode('auto');
  assert.equal(advance(9000,31),0);
});
test('stable profiles, independent DPR multipliers and one downgrade per transition',()=>{
  const profiles=Array.from({length:7},(_,i)=>qualityProfile(i));
  assert.deepEqual(profiles.map(p=>p.dpr),[1,.85,.85,.85,.70,.70,.67]);
  for(let i=1;i<7;i++)assert.equal(Object.keys(profiles[i]).filter(k=>profiles[i-1][k]!==profiles[i][k]).length,1);
});
test('30fps idle pacing does not change integration time, input wakes the next draw',()=>{
  for(const hz of [60,90,120]){
    const c=createPacer();
    let count=0;
    for(let i=0;i<hz*3;i++)if(c.draw(i*1000/hz,true))count++;
    assert.ok(Math.abs(count-90)<=1);
    assert.equal(c.draw(2999,false),true);
    assert.equal(c.draw(3000,true,true),true);
  }
});
test('cinematic pressure changes density only after ten slow samples in twelve',()=>{
  const p=createCinematicPressure();
  for(let i=0;i<11;i++)assert.equal(p(51),false);
  assert.ok(p(50));
  const q=createCinematicPressure();
  for(let i=0;i<20;i++)assert.equal(q(50),false);
});


test('a new shot during a pending mode change cannot discard the change',()=>{
  const g=createQualityGovernor();
  const release=g.lock();
  g.setMode('fast');
  const last=g.lock();
  release();
  last();
  assert.equal(g.level,3);
});

test('QA triple-resolution requests run only inside a safe buffer envelope',()=>{
  assert.equal(qaScale(390,844,1.5,4096,8),3);
  assert.equal(qaScale(390,844,1.5,2048,8),1);
  assert.equal(qaScale(390,844,1.5,4096,2),1);
  assert.equal(qaScale(3840,2160,2,16384,16),1);
  assert.equal(qaScale(0,0,2,4096,8),1);
});
test('comparison logs but does not apply changes and manual choices retain control',()=>{
  const actual=[];
  const g=createQualityGovernor({observe:true,onChange:level=>actual.push(level)});
  for(let t=50;t<=5000;t+=50)g.sample(t,50);
  assert.equal(g.level,2);
  assert.deepEqual(actual,[]);
  g.setMode('fast');
  g.setMode('auto');
  assert.deepEqual(actual,[3,0]);
});
test('a 60 second pause neither steps nor cools down to an immediate next step',()=>{
  const {advance,governor:g}=exercise();
  advance(2950,50);
  advance(60000,60000,{hidden:true});
  assert.equal(advance(2950,50),0);
  assert.equal(advance(50,50),1);
  assert.equal(g.info().nextAllowed,67950);
});
test('an idle draw cap does not consume any simulated time in a held input sequence',()=>{
  for(const hz of [60,90,120]){
    const c=createPacer();
    let elapsed=0, distance=0, count=0;
    for(let i=0;i<hz*10;i++) {
      const moving=i>=3*hz && i<5*hz;
      elapsed+=1/hz;
      if (moving) distance+=8/hz;
      if (c.draw(i*1000/hz,!moving)) count++;
    }
    assert.ok(Math.abs(elapsed-10)<1e-8 && Math.abs(distance-16)<1e-8);
    assert.ok(Math.abs(count-(240+2*hz))<=1);
  }
});
