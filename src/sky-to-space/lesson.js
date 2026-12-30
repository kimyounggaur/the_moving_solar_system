import {sampleAscent,timeAtHeight,sampleSky,adaptExposure,clamp,smooth} from './profile.js';
import {EFFECT_IDS} from './config.js';
export const STEP=1/60;
const CONE_TAU=timeAtHeight(1800);
export const MARKS=Object.freeze([
  ...[.6,2.2,5.4,11,33,63].map((h,i)=>({id:'r'+i,type:'ring',x:[0,-.45,.35,-.2,.5,0][i],hM:h*1000,range:.26})),
  ...[4,7.6].map((h,i)=>({id:'c'+i,type:'cloud',x:[.5,-.35][i],hM:h*1000,range:.22})),
  ...[85,115].map((h,i)=>({id:'m'+i,type:'meteor',x:[-.55,.4][i],hM:h*1000,range:.18})),
].sort((a,b)=>a.hM-b.hM).map(v=>Object.freeze({...v,tau:timeAtHeight(v.hM)})));
function initial(seed){return {seed,phase:'ready',mode:'auto',tau:0,hM:0,x:0,visualTimeS:0,rate:1,remaining:0,
  consumedIds:[],feedback:'',feedbackRemaining:0,coneAgeS:-1,coneConsumed:false,exposureEV:0,marks:MARKS,accumulator:0};}
const copy=s=>({...s,consumedIds:[...s.consumedIds],marks:MARKS});
function markerAt(s){
  if(s.mode!=='manual'||s.phase==='arrived')return null;
  const next=MARKS.find(m=>m.hM>s.hM&&!s.consumedIds.includes(m.id));
  if(!next)return null;
  const secondsAhead=(next.tau-s.tau)/s.rate;
  return secondsAhead<=2.5?{...next,secondsAhead,distance01:clamp(secondsAhead/2.5)}:null;
}
function makeFrame(s,overrides={}){
  const base=sampleSky({hM:s.hM,source:'lesson',visualTimeS:s.visualTimeS,...overrides});
  const effects=overrides.effects??new Set(EFFECT_IDS);
  return {...base,seed:s.seed,x:s.x,phase:s.phase,mode:s.mode,tau:s.tau,rate:s.rate,feedback:s.feedback,
    coneAgeS:s.coneAgeS,throttle01:smooth(0,.6,s.tau)*(1-smooth(88,90,s.tau)),
    marker:markerAt(s),exposureEV:effects.has('E11')?s.exposureEV:0,effects,...overrides};
}
export function createLesson(seed=20261230){
  let s=initial(seed);
  function advance(dt,input){
    let remaining=dt;
    let iterations=0;
    while(remaining>1e-9&&s.phase==='running'&&iterations++<20){
      const rate=s.remaining>1e-9?s.rate:1;
      const mark=s.mode==='manual'?MARKS.find(m=>m.tau>s.tau+1e-9&&!s.consumedIds.includes(m.id)):null;
      const toMark=mark?(mark.tau-s.tau)/rate:Infinity;
      const toCone=s.coneConsumed||s.tau>=CONE_TAU?Infinity:(CONE_TAU-s.tau)/rate;
      const d=Math.min(remaining,s.remaining>1e-9?s.remaining:Infinity,toMark,toCone,(90-s.tau)/rate);
      const axis=Number.isFinite(input.axis)?clamp(input.axis,-1,1):0;
      if(s.mode==='manual')s.x=Number.isFinite(input.targetX)?clamp(input.targetX,-1,1):clamp(s.x+axis*1.8*d,-1,1);
      s.tau=clamp(s.tau+d*rate,0,90);s.hM=sampleAscent(s.tau);
      s.visualTimeS+=d;
      if(s.coneAgeS>=0){s.coneAgeS+=d;if(s.coneAgeS>=1)s.coneAgeS=-1;}
      s.remaining=Math.max(0,s.remaining-d);if(s.remaining<1e-9){s.remaining=0;s.rate=1;}
      s.feedbackRemaining=Math.max(0,s.feedbackRemaining-d);if(!s.feedbackRemaining)s.feedback='';
      if(mark&&Math.abs(toMark-d)<1e-8){
        s.consumedIds.push(mark.id);
        if(Math.abs(s.x-mark.x)<=mark.range+1e-9){
          s.rate=mark.type==='ring'?1.25:.78;s.remaining=mark.type==='ring'?2:1.2;
          s.feedback=mark.type==='ring'?'가속':'감속';s.feedbackRemaining=s.remaining;
        }
      }
      if(Math.abs(toCone-d)<1e-8){s.coneAgeS=0;s.coneConsumed=true;}
      const sky=sampleSky({hM:s.hM,source:'lesson'});s.exposureEV=adaptExposure(s.exposureEV,sky.targetEV,d);
      remaining-=d;
      if(s.tau>=90-1e-9){s.tau=90;s.hM=400000;s.phase='arrived';s.rate=1;s.remaining=0;s.feedback='';s.coneAgeS=-1;}
    }
  }
  return {
    get state(){return copy(s);},
    start(mode='auto'){s=initial(seed);s.mode=mode==='manual'?'manual':'auto';s.phase='running';},
    step(dt,input={}){if(s.phase!=='running'||!Number.isFinite(dt)||dt<=0)return copy(s);
      s.accumulator+=Math.min(dt,.1);
      while(s.accumulator+1e-9>=STEP&&s.phase==='running'){s.accumulator=Math.max(0,s.accumulator-STEP);advance(STEP,input);}return copy(s);},
    pause(){if(s.phase==='running')s.phase='paused';s.accumulator=0;},
    resume(){if(s.phase==='paused')s.phase='running';s.accumulator=0;},
    reset(){s=initial(seed);},
    snapshot(){return copy(s);},
    restore(snapshot){s=copy(snapshot);s.accumulator=0;},
    seekPreview(hM,overrides={}){
      const h=clamp(hM,0,400000),t=timeAtHeight(h),sky=sampleSky({hM:h,source:'heightLab',...overrides});
      return makeFrame({...initial(seed),hM:h,tau:t,visualTimeS:0,phase:'paused',coneAgeS:-1,exposureEV:sky.targetEV},
        {...sky,marker:null,throttle01:.8,...overrides});},
    frame(overrides={}){return makeFrame(s,overrides);}
  };
}
