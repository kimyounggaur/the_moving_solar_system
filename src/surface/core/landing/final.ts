import type {SurfaceBodyCard} from '../../cards/types';
import {createDescent,advance as advanceLegs,STEP,LANDING_CARDS} from '../../../landing/landing-core.js';
import {envFor} from '../environment';
import {descentProfile} from '../descent';
import {LANDING,bounceSeries,chuteSpeed,dropFall,entryCurve,probeSpeedAt,scaleHeight} from './model';
import type {FinalKind} from './plan';

export type LandingPhase='coast'|'burn'|'rollout'|'crane-brake'|'crane-lower'|'flyaway'|'chute'|'landed'|'rotor'|'release'|'fall'|'bounce'|'stopped'|'probe-chute'|'probe-shield'|'probe-descent'|'probe-arrived';
export type LandingView={
  kind:FinalKind; heightM:number; speedMs:number; elapsed:number; phase:LandingPhase; flame:number;
  platform:boolean; rollout:number; craneHeightM:number; craneOffsetM:number; ropeM:number; flyAway:number;
  chute:number; shield:number; dust:number; tiltRad:number; finished:boolean; pace:number; bounceIndex:number; pressureBar:number;
};
export type FinalSummary={touchdownMs:number;seconds:number;burnSeconds:number;bounces:number;bounceSeconds:number;fallSeconds:number};
export type FinalOptions={pushMs?:number;chute?:boolean};
const clamp=(x:number,min=0,max=1)=>Math.min(max,Math.max(min,x));
const blank=(kind:FinalKind):LandingView=>({kind,heightM:0,speedMs:0,elapsed:0,phase:'landed',flame:0,platform:false,rollout:0,craneHeightM:0,craneOffsetM:0,ropeM:0,flyAway:0,chute:0,shield:0,dust:0,tiltRad:0,finished:false,pace:1,bounceIndex:0,pressureBar:0});
const zeros=():FinalSummary=>({touchdownMs:0,seconds:0,burnSeconds:0,bounces:0,bounceSeconds:0,fallSeconds:0});
type Path={duration:number;summary:FinalSummary;at(t:number):Partial<LandingView>};

type LegSample={height:number;speed:number;power:number};
const legsCache=new WeakMap<SurfaceBodyCard,{samples:LegSample[];seconds:number;burnSeconds:number;touchdownMs:number}>();
/** Reuse the existing lunar autopilot at exactly one 1/120 s step, independent of render timing. */
function legsData(card:SurfaceBodyCard) {
  const cached=legsCache.get(card);
  if(cached)return cached;
  if(envFor(card).g>=LANDING.legsThrust) throw new RangeError('이 착륙선의 분사력이 중력보다 작아요.');
  const state=createDescent({auto:true,card:{...LANDING_CARDS[card.bodyId],mode:'retro',atmosphere:null,entryHeight:undefined,entrySpeed:undefined,gm:card.gmM3s2,radius:card.radiusM,startHeight:LANDING.legsHeightM,startSpeed:LANDING.legsSpeedMs,thrust:LANDING.legsThrust,soft:LANDING.softMs,rough:LANDING.roughMs}});
  const samples:LegSample[]=[{height:state.height,speed:state.speed,power:state.power}];
  let burnSeconds=0;
  for(let i=0;i<120*180&&!state.result;i++) {
    advanceLegs(state,STEP);
    burnSeconds+=state.power*STEP;
    samples.push({height:state.height,speed:state.speed,power:state.power});
  }
  if(!state.result)throw new Error('마지막 역추진 모형이 접지를 끝내지 못했어요.');
  const value={samples,seconds:(samples.length-1)*STEP,burnSeconds,touchdownMs:state.speed};
  legsCache.set(card,value);return value;
}
export function legsTouchdown(card:SurfaceBodyCard) {return legsData(card).touchdownMs;}
function legsPath(card:SurfaceBodyCard):Path {
  const d=legsData(card),platform=card.families[0]==='wheeled';
  return {duration:d.seconds+(platform?3:0),summary:{...zeros(),touchdownMs:d.touchdownMs,seconds:d.seconds,burnSeconds:d.burnSeconds},
    at(t){
      if(t>=d.seconds) {
        const after=t-d.seconds;
        return {phase:platform?'rollout':'landed',heightM:0,speedMs:0,platform,rollout:platform?clamp(after/3):0,dust:.65*(1-clamp(after/1.2))};
      }
      // Interpolation is visual only. Contact and recorded time remain exact step results.
      const i=Math.floor(t/STEP),a=d.samples[i],b=d.samples[i+1]??a,f=(t-i*STEP)/STEP;
      const heightM=a.height+(b.height-a.height)*f,speedMs=a.speed+(b.speed-a.speed)*f,flame=a.power+(b.power-a.power)*f;
      return {heightM,speedMs,flame,platform,phase:flame>.08?'burn':'coast',dust:flame*clamp(1-heightM/12)};
    }};
}
function cranePath():Path {
  const d=LANDING.craneHeightM-LANDING.craneLowerHeightM;
  const brakeSeconds=2*d/(LANDING.craneSpeedMs+LANDING.craneTouchMs);
  const decel=(LANDING.craneSpeedMs-LANDING.craneTouchMs)/brakeSeconds;
  // Attachment height is part of the classroom rig, not an extra length of tether.
  const attachmentM=2.12,lowerSeconds=(LANDING.craneLowerHeightM-LANDING.ropeM-attachmentM)/LANDING.craneTouchMs;
  const contact=brakeSeconds+lowerSeconds;
  return {duration:contact+3,summary:{...zeros(),touchdownMs:LANDING.craneTouchMs,seconds:contact,burnSeconds:contact},
    at(t){
      if(t<brakeSeconds) {
        const h=LANDING.craneHeightM-LANDING.craneSpeedMs*t+.5*decel*t*t;
        return {phase:'crane-brake',heightM:h,craneHeightM:h,speedMs:LANDING.craneSpeedMs-decel*t,flame:1};
      }
      if(t<contact) {
        const u=t-brakeSeconds,extension=clamp(u/LANDING.ropeSeconds), craneHeightM=LANDING.craneLowerHeightM-LANDING.craneTouchMs*u;
        const ropeM=LANDING.ropeM*extension,heightM=Math.max(0,craneHeightM-ropeM-attachmentM*extension);
        return {phase:'crane-lower',heightM,speedMs:LANDING.craneTouchMs+(extension<1?(LANDING.ropeM+attachmentM)/LANDING.ropeSeconds:0),craneHeightM,ropeM,flame:.5,dust:.25*clamp(1-heightM/6)};
      }
      const flyAway=clamp((t-contact)/3);
      return {phase:'flyaway',heightM:0,speedMs:0,craneHeightM:LANDING.ropeM+attachmentM+30*flyAway**2,craneOffsetM:48*flyAway,flyAway,flame:.7,dust:.4*(1-flyAway)};
    }};
}
function chutePath(card:SurfaceBodyCard):Path {
  const speed=chuteSpeed(card);
  if(speed===null)throw new RangeError('공기가 없어요.');
  // Start height 150 m in Earth classroom scene; avoid unduly long scene for Venus comparison.
  const top=card.bodyId==='earth'?150:Math.min(150,23*speed),seconds=top/speed;
  return {duration:seconds+2,summary:{...zeros(),touchdownMs:speed,seconds},
    at(t){return t<seconds?{phase:'chute',heightM:Math.max(0,top-t*speed),speedMs:speed,chute:1}:{phase:'landed',heightM:0,speedMs:0,chute:1-clamp((t-seconds)/2)};}};
}
function rotorPath():Path {
  const top=LANDING.rotorHeightM,vTop=LANDING.rotorStartMs,vMin=LANDING.rotorTouchMs;
  const threshold=top*(vMin/vTop)**2,transition=2*top/vTop*(1-vMin/vTop),seconds=transition+threshold/vMin;
  return {duration:seconds,summary:{...zeros(),touchdownMs:vMin,seconds},
    at(t){
      const heightM=t<transition?top*(1-vTop*t/(2*top))**2:Math.max(0,threshold-vMin*(t-transition));
      return {phase:t>=seconds?'landed':'rotor',heightM,speedMs:t>=seconds?0:Math.max(vMin,vTop*Math.sqrt(heightM/top))};
    }};
}
function dropPath(card:SurfaceBodyCard,requestedPush=0):Path {
  const {g}=envFor(card), push=Number.isFinite(requestedPush)?Math.max(0,requestedPush):0;
  const {touchdownMs,seconds:fallSeconds}=dropFall(g,LANDING.dropHeightM,push);
  const bounces=bounceSeries(g,touchdownMs),releaseSeconds=2,settleSeconds=1;
  const duration=releaseSeconds+fallSeconds+bounces.seconds+settleSeconds;
  return {duration,summary:{...zeros(),touchdownMs,seconds:fallSeconds+bounces.seconds,fallSeconds,bounces:bounces.bounces.length,bounceSeconds:bounces.seconds},
    at(t){
      const u=t-releaseSeconds;
      if(u<0)return {phase:'release',heightM:LANDING.dropHeightM,speedMs:0};
      if(u<fallSeconds)return {phase:'fall',heightM:Math.max(0,LANDING.dropHeightM-push*u-.5*g*u*u),speedMs:push+g*u};
      const bounceTime=u-fallSeconds,index=bounces.bounces.findIndex(b=>bounceTime<b.end);
      if(index>=0){
        const b=bounces.bounces[index],v=bounceTime-b.start,heightM=Math.max(0,b.speedMs*v-.5*g*v*v);
        return {phase:'bounce',heightM,speedMs:g*v-b.speedMs,bounceIndex:index+1,dust:1-clamp(v/.7),tiltRad:.35*Math.sin(v*6)*(.6**index)};
      }
      const settle=clamp((bounceTime-bounces.seconds)/settleSeconds);
      return {phase:'stopped',heightM:0,speedMs:0,bounceIndex:bounces.bounces.length,tiltRad:.12*(1-settle)};
    }};
}
function probePath(card:SurfaceBodyCard,hasChute:boolean):Path {
  const H=scaleHeight(card),a=card.atmosphere;
  if(!H||!a)throw new RangeError('대기가 없는 곳이에요.');
  const top=entryCurve(card).chuteHeightM;
  // Build one height-time lookup, then interpolate by absolute simulation time.
  // 5 m quadrature samples make results independent of frame cadence and skip.
  const path=descentProfile(top/1000,0,5,z=>probeSpeedAt(card,z*1000,hasChute));
  const seconds=path.total;
  return {duration:seconds,summary:{...zeros(),touchdownMs:probeSpeedAt(card,0,hasChute),seconds},
    at(t){
      const heightM=Math.max(0,path.altitudeAt(t)*1000),speedMs=probeSpeedAt(card,heightM,hasChute);
      const phase:LandingPhase=t>=seconds?'probe-arrived':t<2&&hasChute?'probe-chute':t<14?'probe-shield':'probe-descent';
      return {phase,heightM,speedMs,chute:hasChute?clamp(t/2):0,shield:t<8?1:t<14?1+clamp((t-8)/6):0,pressureBar:a.pressureBar*Math.exp(-heightM/H)};
    }};
}
const realStart=(kind:FinalKind)=>kind==='drop'?3:kind==='probe'?14:0;
function paceMultiplier(kind:FinalKind,total:number){
  const start=realStart(kind);
  if(!start||total<=start)return 1;
  const target=kind==='drop'?24:30;
  return Math.max(1,Math.round((total-start)/(target-start)));
}
export function finalPace(kind:FinalKind,total:number,elapsed:number){return elapsed<realStart(kind)?1:paceMultiplier(kind,total);}
export function displayDuration(kind:FinalKind,total:number){
  const start=Math.min(total,realStart(kind));
  return start+(total-start)/paceMultiplier(kind,total);
}
/** Absolute time sampler means any watched/fast-forwarded/reduced-motion route gets the exact same summary. */
export function createFinal(card:SurfaceBodyCard,kind:FinalKind,options:FinalOptions={}) {
  const path=kind==='legs'?legsPath(card):kind==='crane'?cranePath():kind==='rotor'?rotorPath():kind==='chute'?chutePath(card):kind==='drop'?dropPath(card,options.pushMs):probePath(card,options.chute!==false);
  const duration=path.duration,start=Math.min(duration,realStart(kind)),pace=paceMultiplier(kind,duration);
  const visualDuration=displayDuration(kind,duration);
  let elapsed=0;
  function at(seconds:number):LandingView{
    const t=clamp(Number.isFinite(seconds)?seconds:0,0,duration);
    return {...blank(kind),...path.at(t),elapsed:t,finished:t>=duration,pace:finalPace(kind,duration,t)};
  }
  function advance(dt:number) {
    if(Number.isFinite(dt)&&dt>0)elapsed=Math.min(duration,elapsed+dt);
    if(duration-elapsed<1e-9)elapsed=duration;
    return at(elapsed);
  }
  function advanceVisual(dt:number){
    if(!Number.isFinite(dt)||dt<=0)return at(elapsed);
    const visual=elapsed<=start?elapsed:start+(elapsed-start)/pace;
    const next=Math.min(visualDuration,visual+dt);
    elapsed=next<=start?next:start+(next-start)*pace;
    if(duration-elapsed<1e-9)elapsed=duration;
    return at(elapsed);
  }
  function finish(){elapsed=duration;return at(elapsed);}
  return {at,advance,advanceVisual,finish,summary:Object.freeze({...path.summary}),duration,visualDuration,get view(){return at(elapsed);}};
}
