import type { LandingCard } from '../../landing/landing-journal';
import type { CloudHandoff } from '../../graphics/clouds.js';

export type LandingOrigin = 'observation' | 'flight';
export type GasLandingHandoff = {
  card: LandingCard;
  kind: 'gas-probe';
  state?: {elapsed:number; speed:number; usedAuto:boolean; rescues:number};
  sessionId?: string;
  attempt?: number;
  origin?: LandingOrigin;
  cloudHandoff?: CloudHandoff;
};

export const PRESSURE_STAGES = [1, 2, 5, 10, 20] as const;
export const PRESSURE_CUES: Record<number,string> = {
  1:'1 bar 기준점 · 대기 측정 모형 시작',
  2:'2 bar · 첫 구름층 통과',
  5:'5 bar · 가까운 입자와 먼 구름의 흐름 비교',
  10:'10 bar · 시야 감소, 계기 중심으로 관측',
  20:'20 bar · 마지막 자료 도착',
};

export function matchesGasHandoff(handoff:GasLandingHandoff|undefined,bodyId:string):handoff is GasLandingHandoff {
  return handoff?.kind==='gas-probe' && handoff.card?.id===bodyId && handoff.card.vehicle==='probe' &&
    ['jupiter','saturn','uranus','neptune'].includes(bodyId) &&
    (handoff.sessionId===undefined || typeof handoff.sessionId==='string' && !!handoff.sessionId.trim() && handoff.sessionId.length<=160) &&
    (handoff.attempt===undefined || Number.isSafeInteger(handoff.attempt)&&handoff.attempt>=1);
}
export function crossedPressure(previous:number,next:number) {
  if(!Number.isFinite(previous)||!Number.isFinite(next))return [];
  return PRESSURE_STAGES.filter(bar=>{if(bar===1)return false;const threshold=bar===20?20-1e-6:bar;return previous<threshold && threshold<=next;});
}
export function descentComplete(handoff:GasLandingHandoff|undefined,bodyId:string,pressure:number,finished:boolean,alreadySaved:boolean) {
  return finished && !alreadySaved && matchesGasHandoff(handoff,bodyId) &&
    Number.isFinite(pressure) && pressure>=20-1e-6;
}
export function returnToOrigin(origin?: LandingOrigin) {
  return origin==='observation'?'천체 관측으로 복귀':'우주선으로 복귀';
}
