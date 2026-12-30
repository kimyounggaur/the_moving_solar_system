import test from 'node:test';
import assert from 'node:assert/strict';
import {EFFECT_IDS,resolveSkyFlags} from '../src/sky-to-space/config.js';
import {createLesson,MARKS} from '../src/sky-to-space/lesson.js';
import {createQuality} from '../src/sky-to-space/quality.js';
import {RADIUS_M,TIME_S,HEIGHT_KM,sampleAscent,phaseHG,sunDiskFraction,horizonDip,deg,rad,airTransmittance,curvatureDropM,nightWeight,adaptExposure,plumeSpread} from '../src/sky-to-space/profile.js';
import {samplePathFrame} from '../src/landing/motion/path.js';
import {LANDING_CARDS} from '../src/landing/landing-core.js';
const near=(a,b,e=1e-7)=>assert.ok(Math.abs(a-b)<=e,`${a} vs ${b}`);
test('S0 fail-closed independent flags',()=>{
  assert.equal(resolveSkyFlags({}).active,false);
  assert.equal(resolveSkyFlags({VITE_SOLAR_SKY_MAIN_EARTH:'1',VITE_SOLAR_SKY_VOLUME:'1'}).volume,false);
  const flags=resolveSkyFlags({VITE_SOLAR_SKY_S:'1',VITE_SOLAR_SKY_MAIN_EARTH:'1',VITE_SOLAR_SKY_VOLUME:'1',VITE_SOLAR_SKY_DISABLE:'E03'});
  assert.equal(flags.active,true);assert.equal(flags.volume,false);assert.ok(flags.disable.has('E04'));assert.equal(flags.mainEarth,true);
  assert.equal(resolveSkyFlags({VITE_SOLAR_SKY_S:'1',VITE_SOLAR_SKY_DISABLE:'invalid'}).active,false);
  assert.equal(EFFECT_IDS.length,12);
});
test('T01 10801 altitude samples and exact knots',()=>{
  TIME_S.forEach((t,i)=>near(sampleAscent(t),HEIGHT_KM[i]*1000,.00001));
  let prior=-1;
  for(let i=0;i<=10800;i++){const h=sampleAscent(i/120);assert.ok(h>prior);prior=h;}
  near(sampleAscent(45),20875.911356,.001);
  assert.throws(()=>sampleAscent(NaN));
});
test('T02 geometric horizon and solar fraction',()=>{
  near(deg(horizonDip(400000)),19.79259653,1e-7);
  const height=a=>RADIUS_M*(1/Math.cos(rad(a))-1);
  for(const [a,b] of [[4.235,0],[4.5,.5],[4.765,1]])near(sunDiskFraction({hM:height(a),sunElevationRad:rad(-4.5)}),b,1e-5);
  near(sunDiskFraction({hM:9000,sunElevationRad:rad(-4.5)}),0);
  near(sunDiskFraction({hM:400000,sunElevationRad:rad(-4.5)}),1);
});
test('S4, S6, S7, S8, S10 analytic conditions',()=>{
  near(phaseHG(1,0),phaseHG(-1,0));
  assert.ok(phaseHG(1)>phaseHG(0)&&phaseHG(0)>phaseHG(-1));
  near(airTransmittance(0),1);assert.ok(airTransmittance(3)<airTransmittance(1));
  near(curvatureDropM(10000),-7.848066,.001);
  assert.ok(plumeSpread(80000)>plumeSpread(20000));near(nightWeight(1),0);near(nightWeight(-1),1);
});
for(const hz of [15,30,60,120])test('T01 T03 clock and 400 km, '+hz+'Hz',()=>{
  const l=createLesson();l.start();
  for(let i=0;i<90*hz;i++)l.step(1/hz);
  assert.equal(l.state.hM,400000);assert.equal(l.state.phase,'arrived');near(l.state.visualTimeS,90,1e-6);
});
test('T03 markers consumed only once, compare is read-only',()=>{
  const l=createLesson();l.start('manual');
  for(let n=0;n<7000&&l.state.phase==='running';n++) {const h=l.state.hM,m=MARKS.find(m=>m.hM>h);l.step(1/60,{targetX:m?.x??0});}
  assert.equal(l.state.phase,'arrived');assert.equal(l.state.consumedIds.length,MARKS.length);assert.equal(new Set(l.state.consumedIds).size,MARKS.length);
  assert.ok(l.state.visualTimeS<90);
  const old=l.snapshot(), f=l.seekPreview(19700.396534);
  near(f.geometricDisk01,.5,.0001);assert.equal(f.source,'heightLab');assert.deepEqual(l.snapshot(),old);
});
test('T03 hidden pause and snapshot recovery',()=>{
  const l=createLesson();l.start();l.step(.1);l.pause();const old=l.snapshot();
  l.step(300);assert.deepEqual(l.snapshot(),old);l.seekPreview(400000);l.restore(old);l.resume();l.step(1/60);
  assert.ok(l.state.tau>old.tau);
});
test('S5 cone one event at 1.8 km',()=>{
  const l=createLesson();l.start();let visibleSteps=0;
  for(let n=0;n<5400;n++){l.step(1/60);if(l.state.coneAgeS>=0)visibleSteps++;}
  assert.ok(visibleSteps>=59&&visibleSteps<=61);assert.equal(l.state.coneConsumed,true);
});
for(const hz of [30,60,120])test('E11 exposure adaptation '+hz+'Hz',()=>{
  let e=0;for(let i=0;i<1.8*hz;i++)e=adaptExposure(e,.5,1/hz);
  near(e,.45,1e-9);for(let i=0;i<hz;i++)e=adaptExposure(e,0,1/hz);near(e,.045,1e-9);
});
test('S15 performance degrades and hard failure stays low',()=>{
  const q=createQuality({volumeAllowed:true});assert.equal(q.settings().viewSteps,16);
  for(let i=0;i<100;i++)q.sample(31,{hM:6000});assert.ok(q.settings().viewSteps<16||q.settings().cloudScale<.5);
  q.downgrade('shader');assert.equal(q.settings().viewSteps,0);
  for(let i=0;i<2000;i++)q.sample(16,{hM:50000});assert.ok(q.settings().quality<=1);
  assert.equal(createQuality({mobile:true,volumeAllowed:true}).settings().viewSteps,0);
});
test('S13 path endpoint and physical height independent for all 19 cards',()=>{
  for(const card of Object.values(LANDING_CARDS)){
    near(samplePathFrame({phase:'approach',time:7},card).heightM,card.entryHeight??card.startHeight);
    const depart=card.mode==='dock'?25:80;
    near(samplePathFrame({phase:'departure',time:0,departureHeight:depart},card).heightM,depart);
    near(samplePathFrame({phase:'descent',height:150,visualHeight:310},card).heightM,310);
  }
});
