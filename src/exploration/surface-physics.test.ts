import { describe, expect, it } from 'vitest';
import { getSurfaceCard, type VehicleKind } from '../surface/cards';
import { siteFrame } from '../surface/core/frame';
import { envFor } from '../surface/core/environment';
import { createDrive } from '../surface/core/vehicles/wheeled';
import { createSimulation, type SurfaceEvent } from '../surface/core/vehicles/simulation';
import { createTestTrack, type TerrainSource } from '../surface/core/terrain/source';
import { descentProfile } from './venus-probe/atmosphere';

const cases = [
  // Independent reference values from the design appendix, in SI.
  {id:'earth', g:9.82, escape:11186, threshold:5.428, dust:.363},
  {id:'moon', g:1.624, escape:2376, threshold:2.207, dust:2.451},
  {id:'mars', g:3.728, escape:5027, threshold:3.344, dust:1.059},
  {id:'phobos', g:.005773, escape:11.31, threshold:.132, dust:0},
  {id:'titan', g:1.354, escape:2641, threshold:2.016, dust:.660},
];
function flat(id:string,kind:VehicleKind,seed=1234) {
  const card=getSurfaceCard(id)!;
  const ground:TerrainSource={...createTestTrack(card),height:()=>0,fast:()=>0,slope:()=>0,hazard:()=>null};
  return createSimulation(card,card.sites[0],ground,kind,{seed,pose:{x:0,y:0,z:0,headingDeg:0}});
}

function cross(id:string,speed:number,legacy=false) {
  const card=getSurfaceCard(id)!;
  const sim=createSimulation(card,card.sites[0],createTestTrack(card),'wheeled',{
    testTrack:true,pose:{x:0,y:0,z:7,headingDeg:0},
  });
  sim.ctx.physics=legacy?'legacy':'gravity';
  sim.ctx.governor=false;
  sim.state.speed=sim.ctx.target=speed;
  const events:SurfaceEvent[]=[];
  for(let i=0;i<Math.ceil(16/speed);i++) {
    events.push(...sim.advance(1,1,{throttle:1}).events);
  }
  return events;
}

describe.each(cases)('surface reference experiment on $id',({id,g,threshold,escape,dust})=>{
  const env=envFor(getSurfaceCard(id)!);
  it('derives gravity, escape velocity and crest speed from GM and radius',()=>{
    expect(env.g/g).toBeCloseTo(1,2);
    expect(env.vEsc/escape).toBeCloseTo(1,2);
    expect(env.liftSpeed()/threshold).toBeCloseTo(1,2);
  });

  it('is still grounded 2.5% below the crest threshold and in flight 2.5% above',()=>{
    expect(cross(id,.975*threshold)).toEqual([]);
    expect(cross(id,1.025*threshold).map(e=>e.type)).toEqual(['liftoff','landed']);
  });

  it.each([1.1,1.4])('takes off only once on a single crest at %d times the limit',(factor)=>{
    const events=cross(id,threshold*factor);
    expect(events.map(e=>e.type)).toEqual(['liftoff','landed']);
    expect(events[1]).toMatchObject({kind:'bump',clear:expect.any(Number)});
  });

  it('matches the constant gravity vertical jump to 1%, including the low gravity case',()=>{
    const sim=flat(id,'hopper');
    const prediction=env.hop(.5);
    expect(sim.hop(.5,90)?.type).toBe('liftoff');
    expect(sim.hop(.5,90)?.type).toBe('blocked');
    let stopped: SurfaceEvent | undefined;
    for(let i=0;i<20&&!stopped;i++) stopped=sim.advance(.1,100).events[0];
    if(stopped?.type!=='landed')throw Error('Missing touchdown');
    expect(Math.abs(stopped.time/prediction.time-1)).toBeLessThan(.01);
    expect(Math.abs(stopped.peak/prediction.peak-1)).toBeLessThan(.01);
    expect(stopped.dist).toBe(0);
  });

  it('keeps airborne grains separate from rear wheel spray and reports off-field grains',()=>{
    const sim=flat(id,'wheeled');
    expect(sim.burst()).toBeNull();
    expect(sim.burst()?.type).toBe('blocked');
    let result:SurfaceEvent | undefined;
    for(let i=0;i<33&&!result;i++)result=sim.advance(.1,100,{throttle:1}).events.find(e=>e.type==='burst');
    if(result?.type!=='burst')throw Error('Missing measurement');
    expect(result.landed+result.lost).toBe(40);
    expect(result.mean).toBeCloseTo(dust,2);
    if(id==='phobos')expect(result.lost).toBe(40);
    if(id==='moon')expect(Math.abs(result.mean/result.predicted-1)).toBeLessThan(.03);
    if(id==='earth')expect(result.mean).toBeLessThan(result.predicted);
    if(id==='titan')expect(result.mean).toBeLessThan(result.predicted*.4);
  });
});

it('retains the legacy Jezero trajectory and all instrument coordinates for forty seconds',()=>{
  const current=createDrive(), legacy=createDrive(undefined,undefined,undefined,undefined,'legacy');
  for(let i=0;i<2400;i++) {
    const input={throttle:i%600<450 ? 1:-1,steer:Math.sin(i*.013)*.42,brake:i%600>550};
    const actual=current.step(input), expected=legacy.step(input);
    if(i%30===0||i===2399)expect(actual).toEqual(expected);
  }
});

it('flags missing lift in legacy mode on Phobos only',()=>{
  expect(cross('phobos',1.2,true).map(e=>e.type)).toEqual(['wouldLift']);
  expect(cross('mars',1.2,true)).toEqual([]);
});

it('reaches the opposite side of the lunar experiment track before the automatic stop',()=>{
  const card=getSurfaceCard('moon')!;
  const sim=createSimulation(card,card.sites[0],createTestTrack(card),'wheeled',{
    testTrack:true,pose:{x:0,y:0,z:7,headingDeg:0},
  });
  sim.ctx.governor=false;
  sim.ctx.target=sim.state.speed=2.5;
  const events:SurfaceEvent[]=[];
  for(let i=0;i<360 && !sim.state.warning && sim.state.pose.z>-5;i++){
    events.push(...sim.advance(1/60,1,{throttle:1}).events);
  }
  expect(sim.state.pose.z).toBeLessThanOrEqual(-5);
  expect(events.map(e=>e.type)).toEqual(['liftoff','landed']);
  const arrival=events[1];
  if(arrival.type==='landed')expect(arrival.time).toBeCloseTo(.9,1);
});

it('regulates both traction and top speed on Phobos',()=>{
  const sim=flat('phobos','wheeled');
  let steps=0;
  while(sim.state.speed<.1 && steps<2400) {
    sim.advance(1/60,1,{throttle:1});
    steps++;
  }
  expect(Math.abs(steps/60/(.1/(.65*sim.ctx.env.g))-1)).toBeLessThan(.02);
  sim.advance(.1,100,{throttle:1});
  expect(sim.state.speed).toBeCloseTo(.105,3);
});

it('declares escape above 50 metres only for positive energy and refuses excessively long forward hops',()=>{
  const sim=flat('phobos','hopper');
  expect(sim.hop(2,45)?.type).toBe('blocked');
  sim.hop(11,90);
  expect(sim.advance(6,1).events).toEqual([]);
  expect(sim.state.air?.canEscape).toBe(false);
  sim.recover();
  sim.hop(12,90);
  expect(sim.advance(4,1).events).toEqual([]);
  expect(sim.advance(2,1).events[0].type).toBe('escaped');
  expect(sim.advance(2,1).events).toEqual([]);
});

it('only lifts where the atmosphere and rotor size permit and lands after battery loss',()=>{
  for(const {id} of cases) {
    const sim=flat(id,'rotor');
    const takeoff=sim.advance(.05,1,{vertical:1}).events[0];
    expect(takeoff.type).toBe(['earth','titan'].includes(id)?'takeoff':'blocked');
    if(id==='mars'){
      sim.setBigWing(true);
      expect(sim.advance(.5,1,{vertical:1}).events[0].type).toBe('takeoff');
      sim.state.battery=.001;
      expect(sim.advance(1,1).events.map(e=>e.type)).toEqual(['battery','touchdown']);
    }
  }
});

it('keeps the seeded plume and time identical across frame rates and caps excessive catch-up',()=>{
  const a=flat('moon','wheeled'), b=flat('moon','wheeled'), c=flat('moon','wheeled',1235);
  for(const sim of [a,b,c])sim.burst();
  a.advance(.5,1);
  for(let i=0;i<15;i++)b.advance(1/30,1);
  c.advance(.5,1);
  expect(a.dust.particles).toEqual(b.dust.particles);
  expect(c.dust.particles).not.toEqual(a.dust.particles);
  expect(a.advance(1,100).slow).toBe(true);
  expect(a.time).toBeCloseTo(12.5,5);
});

it('models exhaustion of the fixed lander and descent through pressure levels without a solid floor',()=>{
  const lander=flat('venus','lander');
  expect(lander.state.remainingMin).toBe(127);
  lander.task(30);
  expect(lander.state.remainingMin).toBe(97);
  expect(lander.task(100)?.type).toBe('finished');
  expect(lander.task(1)?.type).toBe('blocked');
  const probe=flat('jupiter','probe');
  probe.advance(.1,100);
  expect(probe.state.depthM).toBeGreaterThan(0);
  expect(probe.state.pressureBar).toBeGreaterThan(1);
  const resumed=flat('jupiter','probe');
  resumed.time=probe.time;
  expect(resumed.state.depthM).toBe(probe.state.depthM);
  for(let i=0;i<600&&!probe.finished;i++)probe.advance(.1,100);
  expect(probe.finished).toBe(true);
  expect(probe.state.pressureBar).toBeCloseTo(20);
  expect(descentProfile().total/60).toBeCloseTo(55.5,1);
});

it('uses a flat approach to the 60 cm bump and averages the axial contacts outside the test track',()=>{
  const moon=getSurfaceCard('moon')!;
  const track=createTestTrack(moon);
  expect(track.height(0,0)).toBeCloseTo(.6,4);
  expect(track.height(0,15)).toBeCloseTo(0,3);
  const sim=flat('moon','wheeled');
  // The three axles span exactly one period. With a single point contact
  // this ripple exceeds lunar gravity at 1.2 m/s.
  sim.ctx.terrain.height=(_x,z)=>.02*Math.cos(2*Math.PI*z/(.715*1.5));
  expect(sim.advance(10,1,{throttle:1}).events).toEqual([]);
});

it('crosses the longitude seam and returns to the same coordinates',()=>{
  const frame=siteFrame(15,179.99,11080);
  const point=frame.toLocal(15.01,-179.99);
  expect(point.x).toBeGreaterThan(0);
  expect(point.x).toBeLessThan(5);
  expect(point.z).toBeLessThan(0);
  expect(point.y).toBeLessThan(0);
  const restored=frame.toGeographic(point.x,point.z);
  expect(restored.latDeg).toBeCloseTo(15.01,8);
  expect(restored.lonDeg).toBeCloseTo(-179.99,8);
});
