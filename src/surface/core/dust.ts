import { mulberry32 } from './random';
import { DRIVE_STEP, locateOnVehicle, RAD, type StepResult, type SurfaceCtx, type SurfacePose, type VehicleState } from './vehicles/state';

export type DustParticle = {
  x:number; y:number; z:number; vx:number; vy:number; vz:number;
  x0:number; z0:number; age:number; experiment:boolean;
};

/** One stream of wheel ejecta and one isolated measurement. Only the
 * experiment contributes to measured distance; leaving the field is not a zero. */
export function createDust(ctx: SurfaceCtx, seed: number, reduced = false, lightweight = false) {
  const particles: DustParticle[] = [];
  const random = mulberry32(seed);
  const {env, terrain} = ctx;
  const terminal = ctx.card.atmosphere?.grainTerminalMs ?? Infinity;
  const drag = terminal > 0 ? env.g / terminal ** 2 : 0;
  const limit = lightweight ? 220 : 420;
  const count = reduced ? 20 : 40;
  let pending = 0, landed = 0, lost = 0, sum = 0, max = 0, emission = 0;

  function emit(pose:SurfacePose, experiment:boolean, v:number) {
    const {x,z} = locateOnVehicle(pose, experiment ? 0 : random() > .5 ? .7 : -.7, experiment ? 1.1 : -.78);
    const h = (pose.headingDeg + (experiment ? 0 : 180) + (random()-.5)*36) * RAD;
    const sideSpeed = v * Math.SQRT1_2;
    particles.push({x,z,y:terrain.fast(x,z),x0:x,z0:z,vx:Math.sin(h)*sideSpeed,vy:sideSpeed,
      vz:-Math.cos(h)*sideSpeed,experiment,age:0});
  }

  function burst(pose:SurfacePose):StepResult {
    if (pending) return {type:'blocked',text:'흙 알갱이가 모두 내려앉을 때까지 기다려 주세요.'};
    if (particles.length + count > limit) particles.splice(0,particles.length + count - limit);
    pending = count;
    landed = lost = sum = max = 0;
    for (let i=0;i<count;i++) emit(pose,true,2);
    return null;
  }

  function step(s:VehicleState, rolling:boolean, dt = DRIVE_STEP):StepResult {
    if (!(dt>0 && dt<=DRIVE_STEP)) return null;
    if (rolling && !s.air && Math.abs(s.speed)>.01) {
      emission += Math.min(36,30*Math.abs(s.speed)) * dt * (reduced ? .5 : 1);
      while (emission >= 1) {
        if (particles.length < limit) emit(s.pose,false,(.4 + random()) * Math.min(1.8,Math.abs(s.speed)));
        emission--;
      }
    }
    if (!particles.length) return null;
    const measuring = pending > 0;
    for (let i=particles.length-1;i>=0;i--) {
      const p = particles[i];
      const {vx,vy,vz} = p;
      const d = drag * Math.hypot(vx,vy,vz);
      // Keep the same 60 Hz, velocity-first grain sampling as the classroom
      // reference. A distance is measured at the first ground contact tick.
      p.vx -= d*vx*dt;
      p.vy -= (env.g + d*vy)*dt;
      p.vz -= d*vz*dt;
      p.x += p.vx*dt;
      p.y += p.vy*dt;
      p.z += p.vz*dt;
      p.age += dt;
      const distance = Math.hypot(p.x-p.x0,p.z-p.z0);
      const out = p.age > 900 || distance > 400;
      const clear = p.y - terrain.fast(p.x,p.z);
      if (!out && clear > 0) continue;
      if (p.experiment) {
        pending--;
        if (out) lost++;
        else {
          sum += distance;
          max = Math.max(max,distance);
          landed++;
        }
      }
      particles[i] = particles[particles.length-1];
      particles.pop();
    }
    return measuring && !pending ? {type:'burst',mean:landed ? sum/landed : 0,max,predicted:env.dustRange(2),landed,lost} : null;
  }
  return {particles,burst,step,clear(){particles.length=0;pending=emission=0;}};
}
