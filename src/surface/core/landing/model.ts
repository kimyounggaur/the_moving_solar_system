import type {SurfaceBodyCard} from '../../cards/types';
import {envFor} from '../environment';
import {terminalSpeed} from '../descent';

/** SI units. Classroom approximations, not a spacecraft mission planner. */
export const LANDING = Object.freeze({
  exhaustMs: 3138, loss: 1.1, earthChuteMs: 7, earthDensity: 1.225,
  capsuleBeta: 146, maxChuteMs: 900, softMs: 2, roughMs: 8, maxFuel: .8,
  dockEscapeMs: 50, dropHeightM: 40, restitution: .6, bounceStopMs: .02,
  entryAngleRad: 8 * Math.PI / 180, entryBeta: 250, entryHeightM: 450_000,
  entryChuteMs: 800, probeMassKg: 300, probeAreaM2: 34, standardG: 9.80665,
  legsHeightM: 150, legsSpeedMs: 8, legsThrust: 6,
  craneHeightM: 120, craneSpeedMs: 20, craneLowerHeightM: 20, craneTouchMs: .75,
  ropeM: 6.4, ropeSeconds: 6, rotorHeightM: 40, rotorStartMs: 3, rotorTouchMs: .3,
});
export type LandingMethod = 'retro'|'aero'|'dock'|'probe';
const earthG = 398600.44e9 / 6371000 ** 2;

export function landingMethod(card:SurfaceBodyCard):LandingMethod {
  if (card.families.every(f=>f==='probe')) return 'probe';
  if (envFor(card).vEsc < LANDING.dockEscapeMs) return 'dock';
  return card.atmosphere ? 'aero' : 'retro';
}
export function orbitSpeed(card:SurfaceBodyCard) {
  return Math.sqrt(card.gmM3s2/card.radiusM);
}
export function fuelShare(deltaV:number) {
  return -Math.expm1(-LANDING.loss * Math.max(0,deltaV) / LANDING.exhaustMs);
}
export function chuteSpeed(card:SurfaceBodyCard):number|null {
  const a=card.atmosphere;
  return a ? LANDING.earthChuteMs * Math.sqrt((envFor(card).g/earthG) / (a.densityKgM3/LANDING.earthDensity)) : null;
}
export function capsuleSpeed(card:SurfaceBodyCard):number|null {
  const a=card.atmosphere;
  return a ? Math.sqrt(2*LANDING.capsuleBeta*envFor(card).g*Math.E/a.densityKgM3) : null;
}
export function scaleHeight(card:SurfaceBodyCard):number|null {
  const a=card.atmosphere;
  return a ? a.pressureBar*1e5/(a.densityKgM3*envFor(card).g) : null;
}
export function entrySpeed(card:SurfaceBodyCard) {
  return envFor(card).vEsc - 2*Math.PI*card.radiusM/(card.solarDayHours*3600);
}
export function startSpeed(card:SurfaceBodyCard) {
  if (card.landing?.entryMs !== undefined) return card.landing.entryMs;
  const method=landingMethod(card);
  return method==='probe'?entrySpeed(card):method==='dock'?0:orbitSpeed(card);
}
export function entryPeakG(card:SurfaceBodyCard) {
  const h=scaleHeight(card);
  return h ? startSpeed(card)**2*Math.sin(LANDING.entryAngleRad)/(2*Math.E*h*LANDING.standardG):null;
}
/** Isothermal atmosphere and constant flight path angle. h is measured above the 1 bar level. */
export function entryCurve(card:SurfaceBodyCard) {
  const a=card.atmosphere, H=scaleHeight(card);
  if (!a || !H) throw new RangeError('대기 진입 조건을 확인하세요.');
  const v0=startSpeed(card), sine=Math.sin(LANDING.entryAngleRad);
  const B=a.densityKgM3*H/(2*LANDING.entryBeta*sine);
  const speedAt=(heightM:number)=>v0*Math.exp(-B*Math.exp(-heightM/H));
  const chuteHeightM=Math.max(0,H*Math.log(B/Math.log(v0/LANDING.entryChuteMs)));
  const peakHeightM=Math.max(0,H*Math.log(2*B));
  function timeAt(heightM:number) {
    const h=Math.max(0,Math.min(LANDING.entryHeightM,heightM));
    const n=Math.ceil((LANDING.entryHeightM-h)/100);
    if (!n) return 0;
    const step=(LANDING.entryHeightM-h)/n;
    let total=0,prev=speedAt(LANDING.entryHeightM);
    for(let i=1;i<=n;i++) {
      const next=speedAt(LANDING.entryHeightM-step*i);
      total+=step/(2*sine)*(1/prev+1/next); prev=next;
    }
    return total;
  }
  return {speedAt,timeAt,chuteHeightM,peakHeightM,chuteSeconds:timeAt(chuteHeightM),peakSeconds:timeAt(peakHeightM),
    chutePressureBar:a.pressureBar*Math.exp(-chuteHeightM/H),peakG:entryPeakG(card)!};
}
export function probeSpeedAt(card:SurfaceBodyCard, heightM:number, chute=true) {
  const a=card.atmosphere, H=scaleHeight(card);
  if (!a || !H) throw new RangeError('대기 강하 조건을 확인하세요.');
  return terminalSpeed(LANDING.probeMassKg,envFor(card).gAt(heightM),a.densityKgM3*Math.exp(-heightM/H),LANDING.probeAreaM2)*(chute?1:5);
}
export function dropFall(g:number,heightM=LANDING.dropHeightM,pushMs=0) {
  const touchdownMs=Math.sqrt(pushMs**2+2*g*heightM);
  return {touchdownMs,seconds:(touchdownMs-pushMs)/g};
}
export type Bounce={speedMs:number;seconds:number;start:number;end:number};
export function bounceSeries(g:number,touchdownMs:number) {
  const bounces:Bounce[]=[];
  let seconds=0;
  for(let speed=touchdownMs*LANDING.restitution;speed>=LANDING.bounceStopMs;speed*=LANDING.restitution) {
    const t=2*speed/g; bounces.push({speedMs:speed,seconds:t,start:seconds,end:seconds+t}); seconds+=t;
  }
  return {bounces,seconds};
}
export function landingFacts(card:SurfaceBodyCard) {
  const method=landingMethod(card), env=envFor(card), entry=method==='probe'?entryCurve(card):null;
  return {
    method, gravity:env.g, escapeMs:env.vEsc, orbitMs:orbitSpeed(card), startMs:startSpeed(card),
    recorded:card.landing?.entryMs!==undefined, atmosphereRatio:(card.atmosphere?.densityKgM3??0)/LANDING.earthDensity,
    chuteMs:method==='probe'?probeSpeedAt(card,0):chuteSpeed(card), capsuleMs:method==='probe'?LANDING.entryChuteMs:capsuleSpeed(card),
    peakG:entry?.peakG??null, scaleHeightM:scaleHeight(card), peakSeconds:entry?.peakSeconds??null,
    chuteHeightM:entry?.chuteHeightM??null, chutePressureBar:entry?.chutePressureBar??null, chuteSeconds:entry?.chuteSeconds??null,
  };
}
