import type { SurfaceBodyCard, SurfaceSite, VehicleKind } from '../../cards/types';
import type { TerrainSource } from '../terrain/source';
import { createDust } from '../dust';
import { envFor } from '../environment';
import { probeProfile } from '../descent';
import { hashString } from '../random';
import { stepBallistic } from './ballistic';
import { startHop } from './hopper';
import { spendTime } from './lander';
import { stepRotor } from './rotor';
import { stepWheeled } from './wheeled';
import {
  DRIVE_STEP, newVehicle, recoverDrive, stopDrive,
  type PilotInput, type StepResult, type SurfaceCtx, type SurfaceEvent, type SurfacePose,
  type WheelLayout,
} from './state';

export type { VehicleState, SurfaceEvent, PilotInput, SurfaceCtx, SurfacePose } from './state';
export const TIME_SCALES = [1,5,20,100] as const;
const MAX_STEPS = 720;
const CLASSROOM_WHEELS: WheelLayout = {
  LF:{right:-.704,forward:.715,radius:.238}, LM:{right:-.704,forward:0,radius:.238}, LR:{right:-.704,forward:-.715,radius:.238},
  RF:{right:.704,forward:.715,radius:.238}, RM:{right:.704,forward:0,radius:.238}, RR:{right:.704,forward:-.715,radius:.238},
};
type SimulationOptions = {
  pose?: SurfacePose; seed?:number; reduced?:boolean; lightweight?:boolean; testTrack?:boolean;
  remainingMin?:number;
};

export function createSimulation(card:SurfaceBodyCard,site:SurfaceSite,terrain:TerrainSource,
  vehicle:VehicleKind,options:SimulationOptions={}) {
  const env = envFor(card);
  const standardRotor = env.rotor(false), largeRotor = env.rotor(true);
  const ctx:SurfaceCtx & {geometry:WheelLayout} = {
    card,site,terrain,env,physics:'gravity',governor:true,target:1.2,rotor:standardRotor,
    testTrack:options.testTrack,geometry:CLASSROOM_WHEELS,
  };
  const exit=terrain.exitPose, arrival=terrain.remasterSnapshot;
  const spawn=exit ? {x:exit.x,z:exit.z,headingDeg:exit.headingRad*180/Math.PI} :
    arrival ? {...arrival.anchor,headingDeg:arrival.headingRad*180/Math.PI} : site.spawn;
  const candidate = options.pose ?? spawn;
  const start = [candidate.x,candidate.z,candidate.headingDeg].every(Number.isFinite)
    && !terrain.hazard(candidate.x,candidate.z) ? candidate : spawn;
  const state = newVehicle({...start,y:terrain.height(start.x,start.z)});
  state.pressureBar = card.atmosphere?.pressureBar ?? 0;
  state.remainingMin = options.remainingMin ?? (card.bodyId === 'venus' ? 127 : 60);
  const dust = createDust(ctx, options.seed ?? hashString(card.bodyId + '/' + site.id), options.reduced, options.lightweight);
  const probe = vehicle === 'probe' && card.atmosphere ? probeProfile(card.atmosphere,env.gAt) : null;
  let remainder = 0;
  let time = 0;
  let finished = false;
  function positionProbe() {
    if (!probe) return;
    const sample = probe.at(time);
    state.depthM = sample.depthM;
    state.pressureBar = sample.pressureBar;
    state.speed = sample.speed;
    finished = sample.finished;
  }
  positionProbe();
  function tick(input:PilotInput):StepResult {
    if (finished) return null;
    time += DRIVE_STEP;
    switch (vehicle) {
      case 'wheeled': return stepWheeled(state,input,ctx);
      case 'rotor': return stepRotor(state,input,ctx);
      case 'hopper': return stepBallistic(state,ctx);
      case 'lander': {
        const clock = spendTime(state.remainingMin,DRIVE_STEP/60);
        state.remainingMin = clock.remaining;
        finished = clock.finished;
        break;
      }
      case 'probe': positionProbe(); break;
    }
    return finished ? {type:'finished'} : null;
  }

  return {
    state, ctx, dust,
    get time(){return time;},
    set time(value:number){
      time=Number.isFinite(value) && value>0 ? value : 0;
      positionProbe();
    },
    get finished(){return finished;},
    advance(deltaSeconds:number, scale:number, input:PilotInput={}) {
      const events:SurfaceEvent[]=[];
      if (!(Number.isFinite(deltaSeconds) && deltaSeconds>0 && Number.isFinite(scale) && scale>0)) return {events,slow:false};
      remainder += deltaSeconds * scale;
      const requested = Math.floor((remainder+1e-12) / DRIVE_STEP);
      const steps = Math.min(requested, MAX_STEPS);
      remainder = Math.max(0,remainder - requested * DRIVE_STEP);
      for(let i=0;i<steps;i++) {
        const event = tick(input);
        if(event) events.push(event);
        const result = dust.step(state,vehicle==='wheeled');
        if(result) events.push(result);
      }
      return {events,slow:requested>MAX_STEPS};
    },
    setBigWing(big:boolean) { ctx.rotor = big ? largeRotor : standardRotor; },
    hop(speed:number,angleDeg:number):StepResult {
      return vehicle === 'hopper' ? startHop(state,speed,angleDeg,ctx) : {type:'blocked',text:'도약 탐사선으로 바꿔 보세요.'};
    },
    burst():StepResult {
      if (vehicle === 'probe' || state.air || state.flying) return {type:'blocked',text:'땅에 내려앉은 뒤 흙을 던져 보세요.'};
      return dust.burst(state.pose);
    },
    task(minutes:number):StepResult {
      if (vehicle !== 'lander') return null;
      if (finished) return {type:'blocked',text:'마지막 신호를 받았어요.'};
      const clock = spendTime(state.remainingMin,minutes);
      time += clock.used * 60;
      state.remainingMin = clock.remaining;
      finished = clock.finished;
      return finished ? {type:'finished'} : {type:'task',minutes:clock.used};
    },
    stop() { remainder=0; stopDrive(state); },
    recover() {
      remainder=0;
      recoverDrive(state);
      dust.clear();
    },
  };
}
export type Simulation = ReturnType<typeof createSimulation>;
