import { clampUnit, DRIVE_STEP, heading, RAD, type PilotInput, type StepResult, type SurfaceCtx, type VehicleState } from './state';

export function stepRotor(s: VehicleState, input: PilotInput, ctx: SurfaceCtx, dt = DRIVE_STEP): StepResult {
  if (s.air || !(dt > 0 && dt <= DRIVE_STEP)) return null;
  const rotor = ctx.rotor ?? ctx.env.rotor();
  const lift = clampUnit(input.vertical);
  if (!s.flying) {
    if (lift <= 0) { s.warning = null; return null; }
    if (!rotor.canFly || s.battery <= 0) {
      const text = rotor.reason ?? '배터리가 다 닳았어요.';
      if (s.warning === text) return null;
      s.warning = text;
      return {type:'blocked',text};
    }
  }
  const tookOff = !s.flying;
  const old = s.pose;
  const ground = ctx.terrain.height(old.x,old.z);
  const previousBattery = s.battery;
  s.battery = Math.max(0, s.battery - .6 * rotor.power * dt);
  const powered = s.battery > 0 && rotor.canFly;
  const yaw = heading(old.headingDeg + (powered ? clampUnit(input.steer) * 55 * dt : 0));
  s.speed = powered && !input.brake ? 2 * clampUnit(input.throttle) : 0;
  const x = old.x + Math.sin(yaw * RAD) * s.speed * dt;
  const z = old.z - Math.cos(yaw * RAD) * s.speed * dt;
  const warning = Math.abs(s.speed) > 0 ? ctx.terrain.hazard(x,z) : null;
  const blocked = warning && warning !== s.warning;
  s.warning = warning;
  if (warning) s.speed = 0;
  const nextGround = warning ? ground : ctx.terrain.height(x,z);
  const rate = powered ? lift * (lift > 0 ? 1 : .8) : -.8;
  const y = Math.max(nextGround, Math.min(nextGround + 40, old.y + rate * dt));
  s.pose = {x:warning ? old.x : x,z:warning ? old.z : z,y,headingDeg:yaw};
  s.vy = (y - old.y) / dt;
  s.distance += Math.abs(s.speed * dt);
  s.moving = s.flying = y > nextGround;
  if (!s.flying) {
    s.safePose = {...s.pose};
    s.speed = s.vy = 0;
    return {type:'touchdown'};
  }
  if (previousBattery > 0 && s.battery <= 0) return {type:'battery'};
  if (blocked && warning) return {type:'blocked',text:warning};
  return tookOff ? {type:'takeoff'} : null;
}
