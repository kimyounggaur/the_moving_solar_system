import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {TIME_S,HEIGHT_KM,RADIUS_M,sampleAscent,timeAtHeight,horizonDip,sunDiskFraction,lessonElevation,sampleSky,adaptExposure,rad,deg} from '../../src/sky-to-space/profile.js';

const out=resolve(process.env.QA_OUTPUT_DIR??'/tmp/sky-profile-qa');
await mkdir(out,{recursive:true});
const checks=[], samples=[], solar=[], exposures=[];
function check(id,fn){
  try{fn();checks.push({id,status:'passed'});}
  catch(err){checks.push({id,status:'failed',reason:err.message});}
}
check('T01 trajectory at 120Hz',()=>{
  let last=-1,previousDip=-1,previousDisk=-1;
  for(let i=0;i<=90*120;i++){
    const timeS=i/120,hM=sampleAscent(timeS);
    const sky=sampleSky({source:'heightLab',hM});
    samples.push({timeS,hM,dipDeg:deg(sky.dipRad),geometricDisk01:sky.geometricDisk01});
    assert.ok(Number.isFinite(hM)&&hM>=0&&hM<=400000);
    assert.ok(hM>=last&&sky.dipRad>=previousDip&&sky.geometricDisk01>=previousDisk-1e-13);
    last=hM;previousDip=sky.dipRad;previousDisk=sky.geometricDisk01;
  }
  assert.equal(samples[0].hM,0);assert.equal(samples.at(-1).hM,400000);
});
check('T01 all profile waypoints',()=>{
  TIME_S.forEach((t,i)=>{
    const hM=HEIGHT_KM[i]*1000;
    assert.ok(Math.abs(sampleAscent(t)-hM)<=.001);
    assert.ok(Math.abs(timeAtHeight(hM)-t)<1e-6);
  });
  assert.ok(Math.abs(sampleAscent(45)-20875.91)<.02);
});
check('T02 fixed sun disk heights',()=>{
  const elevations=[4.235,4.5,4.765];
  const crossing=elevations.map(e=>RADIUS_M*(1/Math.cos(rad(e))-1));
  const heights=[0,3000,9000,...crossing,100000,400000];
  const expected=[0,0,0,0,.5,1,1,1];
  for(let i=0;i<heights.length;i++){
    const hM=heights[i],fraction=sunDiskFraction({hM,sunElevationRad:rad(-4.5)});
    const row={hM,timeS:timeAtHeight(hM),dipDeg:deg(horizonDip(hM)),fraction,expected:expected[i]};
    solar.push(row);
    assert.ok(Math.abs(fraction-expected[i])<=.002);
  }
  assert.ok(Math.abs(deg(horizonDip(400000))-19.7926)<.0002);
  assert.ok(Math.abs(crossing[1]-19700.4)<.1);
});
check('T02 sunset versus fixed laboratory',()=>{
  assert.equal(lessonElevation(0),1.2);
  assert.ok(Math.abs(lessonElevation(2000)+4.5)<1e-12);
  assert.equal(lessonElevation(0,true),-4.5);
  const plain=sampleSky({hM:19700.4,source:'heightLab'});
  const hidden=sampleSky({hM:19700.4,source:'heightLab',cloudCover:true});
  assert.equal(plain.geometricDisk01,hidden.geometricDisk01);
  assert.equal(hidden.transmittanceToSun01,0);
});
check('E11 exposure time constants at 30, 60 and 120 Hz',()=>{
  for(const fps of [30,60,120]){
    let up=0,down=.5;
    for(let i=0;i<Math.round(1.8*fps);i++)up=adaptExposure(up,.5,1/fps);
    for(let i=0;i<fps;i++)down=adaptExposure(down,0,1/fps);
    exposures.push({fps,up,down});
    assert.ok(Math.abs(up-.45)<.01 && Math.abs(down-.05)<.01);
  }
  assert.ok(Math.max(...exposures.map(v=>v.up))-Math.min(...exposures.map(v=>v.up))<=.01);
});
const report={method:'deterministic pure profile at 120Hz, no GPU or hardware measurements',checks,sampleCount:samples.length,solar,exposures};
await writeFile(resolve(out,'profile-report.json'),JSON.stringify(report,null,2));
await writeFile(resolve(out,'frames.csv'),'timeS,hM,dipDeg,geometricDisk01\n'+samples.map(r=>[r.timeS,r.hM,r.dipDeg,r.geometricDisk01].join(',')).join('\n')+'\n');
console.log(JSON.stringify(report,null,2));
if(checks.some(v=>v.status!=='passed'))process.exitCode=1;
