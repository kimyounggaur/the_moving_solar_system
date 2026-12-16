import { RAD, type StepResult, type SurfaceCtx, type VehicleState } from './state';
import { beginFlight } from './ballistic';

export function startHop(s: VehicleState, v: number, angleDeg: number, ctx: SurfaceCtx): StepResult {
  if (s.air || s.flying) return {type:'blocked',text:'내려앉은 뒤 다시 뛰어 보세요.'};
  if (!(Number.isFinite(v) && v > 0 && angleDeg > 0 && angleDeg <= 90)) {
    return {type:'blocked',text:'도약 속도와 각도를 확인하세요.'};
  }
  if (ctx.env.hop(v,angleDeg).range > 90) return {type:'blocked',text:'시험장을 벗어나요. 속도를 낮춰 보세요.'};
  s.warning = null;
  s.vy = v * Math.sin(angleDeg * RAD);
  s.speed = angleDeg === 90 ? 0 : v * Math.cos(angleDeg * RAD);
  const canEscape = .5 * v ** 2 >= ctx.card.gmM3s2 / (ctx.card.radiusM + s.pose.y);
  beginFlight(s, 'hop', canEscape);
  return {type:'liftoff',speed:v};
}
