import { DRIVE_STEP, RAD, recoverDrive, type Air, type MotionCtx, type StepResult, type VehicleState } from './state';

export function beginFlight(s: VehicleState, kind: Air['kind'], canEscape = false) {
  s.air = {kind, time:0, peak:0, clear:0, dist:0, startY:s.pose.y, escaped:false, canEscape};
  s.moving = true;
  s.stationaryElapsed = s.safeElapsed = 0;
}

export function stepBallistic(s: VehicleState, ctx: MotionCtx, dt = DRIVE_STEP): StepResult {
  const a = s.air;
  if (!a || !(dt > 0 && dt <= DRIVE_STEP)) return null;
  const {terrain, env} = ctx;
  const old = s.pose;
  const h = old.headingDeg * RAD;
  const dx = Math.sin(h) * s.speed * dt, dz = -Math.cos(h) * s.speed * dt;
  const x = old.x + dx, z = old.z + dz;
  // Velocity Verlet, with gravity evaluated at both altitudes.
  const g0 = env.gAt(old.y);
  const y = old.y + (s.vy - .5 * g0 * dt) * dt;
  const vy = s.vy - .5 * (g0 + env.gAt(y)) * dt;
  const ground = terrain.height(x,z);
  const clear = y - ground;
  const oldGround = terrain.height(old.x,old.z);
  const prevClear = Math.max(0,old.y - oldGround);
  const landed = clear <= 0 && vy <= (ground-oldGround) / dt;
  const fraction = landed ? prevClear / Math.max(1e-16, prevClear - clear) : 1;
  const travel = Math.abs(s.speed * dt * fraction);
  a.time += dt * fraction;
  a.dist += travel;
  s.distance += travel;
  const peak = s.vy > 0 && vy <= 0 ? old.y + s.vy ** 2 / (2 * g0) : y;
  a.peak = Math.max(a.peak, peak - a.startY);
  a.clear = Math.max(a.clear, clear);
  if (landed) {
    const lx = old.x + dx * fraction, lz = old.z + dz * fraction;
    const warning = terrain.hazard(lx,lz);
    if (warning) {
      recoverDrive(s);
      s.warning = warning;
      return {type:'blocked',text:warning};
    }
    s.pose = {...old,x:lx,z:lz,y:terrain.height(lx,lz)};
    s.air = null;
    const impact = Math.abs(s.vy + (vy - s.vy) * fraction);
    if (a.kind === 'hop') {
      s.speed = s.vy = 0;
      s.moving = false;
      s.safePose = {...s.pose};
    } else {
      // Rejoin the slope with matching vertical velocity. Resetting to zero
      // would cause another takeoff on the next downhill tick.
      s.vy = (s.pose.y - terrain.height(lx - dx,lz - dz)) / dt;
    }
    return {type:'landed',kind:a.kind,time:a.time,peak:a.peak,clear:a.clear,dist:a.dist,impact};
  }
  s.vy = vy;
  s.pose = {...old,x,y,z};
  if (a.canEscape && clear > 50 && !a.escaped) {
    a.escaped = true;
    return {type:'escaped',vEsc:env.vEsc};
  }
  if (clear > 3000) {
    recoverDrive(s);
    return {type:'blocked',text:'시험 높이 3 km를 넘어 처음 자리로 돌아왔어요.'};
  }
  return null;
}
