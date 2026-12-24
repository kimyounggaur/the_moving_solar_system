import type {SurfaceBodyCard} from '../../cards/types';
import {LANDING,landingFacts,landingMethod,fuelShare,dropFall,bounceSeries,probeSpeedAt,chuteSpeed, type LandingMethod} from './model';
import {legsTouchdown} from './final';

export type LandingTool='shield'|'chute'|'retro'|'drop';
export type FinalKind='legs'|'crane'|'chute'|'rotor'|'drop'|'probe';
export type LandingResult='soft'|'rough'|'probe'|'blocked';
export type ToolStep={tool:LandingTool;heard:boolean;beforeMs:number;afterMs:number;message:string};
export type Rehearsal={
  ok:boolean; result:LandingResult; method:LandingMethod; tools:readonly LandingTool[];final:FinalKind;
  touchdownMs:number;fuel:number;shares:{shield:number;chute:number;retro:number};peakG:number|null;
  steps:ToolStep[];message:string;expensive:boolean;pushMs:number;bounces:number;bounceSeconds:number;fallSeconds:number;
};
export function recommendedTools(card:SurfaceBodyCard):LandingTool[] {
  const method=landingMethod(card);
  if(method==='retro')return ['retro'];
  if(method==='dock')return ['drop'];
  if(method==='probe')return ['shield','chute'];
  return (chuteSpeed(card)??Infinity)>LANDING.roughMs?['shield','chute','retro']:['shield','chute'];
}
export function finalKind(card:SurfaceBodyCard,_tools?:readonly LandingTool[]):FinalKind {
  const method=landingMethod(card);
  if(method==='retro')return 'legs';
  if(method==='dock')return 'drop';
  if(method==='probe')return 'probe';
  return (chuteSpeed(card)??Infinity)>LANDING.roughMs?'crane':card.families[0]==='rotor'?'rotor':'chute';
}
function speedText(v:number){
  const ms=Math.abs(v);
  const shown=ms>=1000?(ms/1000).toFixed(ms>=10000?1:2):ms>=100?ms.toFixed(0):ms>=10?ms.toFixed(1):ms.toFixed(2);
  return `초속 ${+shown} ${ms>=1000?'km':'m'}`;
}
const pct=(f:number)=>`${Math.round(100*f)}%`;
function compute(card:SurfaceBodyCard,tools:readonly LandingTool[],requestedPushMs:number):Rehearsal {
  const facts=landingFacts(card), {method,startMs,gravity,escapeMs}=facts, final=finalKind(card,tools);
  const steps:ToolStep[]=[], effective=new Set<LandingTool>(), shares={shield:0,chute:0,retro:0};
  const pushMs=Number.isFinite(requestedPushMs)?Math.max(0,requestedPushMs):0;
  let speed=startMs,fuel=0,blocked='',fallSeconds=0,bounces=0,bounceSeconds=0;
  let state:'fast'|'near'|'fall'|'chute'|'settled'=method==='dock'?'near':'fast';
  for(const tool of tools) {
    const beforeMs=speed;
    let heard=false,message='';
    if(blocked)message='앞 도구의 문제를 먼저 해결해 보세요.';
    else if(effective.has(tool))message='이미 사용했어요.';
    else if(tool==='shield') {
      if(!card.atmosphere)message='공기가 없어 열 방패가 할 일이 없어요.';
      else if(state!=='fast')message='이미 느려져서 열 방패를 더 쓸 필요가 없어요.';
      else {
        speed=Math.min(speed,facts.capsuleMs!); heard=true;state='fall';
        message=`열 방패가 ${speedText(beforeMs)}에서 ${speedText(speed)}까지 줄여요.`;
      }
    }else if(tool==='chute') {
      if(!card.atmosphere)message='공기가 없어 펴지지 않아요.';
      else if(speed>LANDING.maxChuteMs){
        message=`${speedText(speed)}에서는 낙하산이 찢어져요. 먼저 열 방패로 줄여요.`;
        blocked='낙하산이 찢어져요. 순서를 바꿔 보세요.';
      } else if(state==='settled')message='이미 내려앉아서 낙하산을 펼 일이 없어요.';
      else {speed=Math.min(speed,facts.chuteMs!);heard=true;state='chute';message=`낙하산이 ${speedText(speed)}까지 줄여요.`;}
    }else if(tool==='retro') {
      if(method==='probe')message='닿을 땅이 없어요. 대기 속으로 내려가며 재요.';
      else if(method==='dock')message=`필요 없어요. 살짝 놓기만 해도 ${speedText(dropFall(gravity).touchdownMs)}예요.`;
      else if(state==='settled')message='이미 내려앉았어요.';
      else {
        fuel=fuelShare(speed);heard=true;
        message=`엔진이 남은 속도 ${speedText(beforeMs)}를 없애요.`;
        if(fuel>LANDING.maxFuel)blocked=`연료가 무게의 ${pct(fuel)}나 돼요. 탐사선을 실을 자리가 없어요.`;
        else if(final==='chute'){
          // This classroom capsule is designed to land by parachute, not with the 6 m/s² vacuum lander.
          heard=false;fuel=0;
          message='이 탐사선은 마지막에 낙하산을 써야 해요. 지금은 공기로 감속해 보세요.';
        } else {
          speed=final==='legs'?legsTouchdown(card):final==='crane'?LANDING.craneTouchMs:LANDING.rotorTouchMs;
          state='settled';
        }
      }
    }else if(tool==='drop') {
      if(state!=='near')message='여기서는 놓아도 떨어지지 않아요. 우주선과 나란히 날 뿐이에요.';
      else {
        const fall=dropFall(gravity,LANDING.dropHeightM,pushMs);
        speed=fall.touchdownMs; fallSeconds=fall.seconds;heard=true;
        if(speed*LANDING.restitution>escapeMs){
          message=`${speedText(speed)}로 부딪혀 튕겨 나가요. 탈출 속도(${speedText(escapeMs)})를 넘어요.`;
          blocked='튕겨 나가 돌아오지 않아요. 더 살짝 놓아 보세요.';
        } else {const bounce=bounceSeries(gravity,speed);bounces=bounce.bounces.length;bounceSeconds=bounce.seconds;state='settled';message=`40 m 위에서 놓으면 ${Number(fallSeconds.toFixed(2))}초 뒤 ${speedText(speed)}로 닿아요.`;}
      }
    }
    if(heard) {
      effective.add(tool);
      if(tool!=='drop')shares[tool]+=Math.max(0,beforeMs-speed);
    }
    steps.push({tool,heard,beforeMs,afterMs:speed,message});
  }
  let result:LandingResult='blocked',message=blocked;
  if(!blocked) {
    if(method==='probe') {
      if(!effective.has('shield'))message=`${speedText(startMs)}로 들어가면 타 버려요. 열 방패가 먼저예요.`;
      else {result='probe';const hasChute=effective.has('chute');speed=probeSpeedAt(card,0,hasChute);
        if(!hasChute) {shares.shield=startMs-speed;message='내려갈 수는 있어요. 하지만 낙하산이 없어 약 5배 빨리 가라앉아요. 잴 시간이 그만큼 줄어요.';}
        else message='좋아요. 단단한 땅에 닿지 않고 1 bar부터 대기를 탐사해요.';
      }
    }else if(state==='near')message='아직 우주선 곁에 있어요. 살짝 놓아 보세요.';
    else if(state==='fast')message=`속도가 그대로예요. ${speedText(speed)}로 부딪혀요.`;
    else if(speed>LANDING.roughMs)message=`${speedText(speed)}로 닿아요. 너무 빨라요. 무엇을 더할까요?`;
    else if(final==='chute'&&!effective.has('chute'))message='이 탐사선은 마지막에 낙하산을 써야 해요. 낙하산을 더해 보세요.';
    else if(final==='rotor'&&state==='chute') {
      result='soft';message=`좋아요. 낙하산으로 ${speedText(speed)}까지 줄인 뒤 회전익으로 ${speedText(LANDING.rotorTouchMs)}에 닿아요.`;speed=LANDING.rotorTouchMs;
    }else if(speed<=LANDING.softMs){result='soft';message=`좋아요. ${speedText(speed)}로 부드럽게 닿아요.`;}
    else {result='rough';message=`${speedText(speed)}로 닿아요. 조금 세지만 견뎌요.`;}
  }
  const total=shares.shield+shares.chute+shares.retro;
  if(total>0) {shares.shield/=total;shares.chute/=total;shares.retro/=total;}
  if(result!=='blocked'&&fuel>0)message+=` 연료는 무게의 ${pct(fuel)}.`;
  return {ok:result!=='blocked',result,method,tools:[...tools],final,touchdownMs:speed,fuel,shares,peakG:facts.peakG,steps,message,expensive:false,pushMs,bounces,bounceSeconds,fallSeconds};
}
export function rehearse(card:SurfaceBodyCard,tools:readonly LandingTool[],pushMs=0):Rehearsal {
  const result=compute(card,tools,pushMs);
  const reference=compute(card,recommendedTools(card),0);
  result.expensive=result.ok&&result.fuel>.05&&result.fuel>3*reference.fuel;
  if(result.expensive)result.message+=' 되긴 하지만 연료가 많이 들어요.';
  return result;
}
