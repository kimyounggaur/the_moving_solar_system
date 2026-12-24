import type {LandingMethod} from '../core/landing/model';
import type {LandingTool, FinalKind, Rehearsal} from '../core/landing/plan';
import type {LandingView} from '../core/landing/final';

export const METHOD_TEXT:Record<LandingMethod,{name:string;description:string}>={
  aero:{name:'대기 제동',description:'공기가 있어요. 열 방패와 낙하산이 속도를 거의 다 줄여 줘요.'},
  retro:{name:'역추진',description:'공기가 없어요. 속도를 전부 엔진으로 없애야 해요.'},
  dock:{name:'접안',description:'중력이 아주 약해요. 가까이 가서 살짝 놓기만 하면 돼요.'},
  probe:{name:'대기 강하',description:'닿을 땅이 없어요. 대기 속으로 내려가며 재다가 신호가 끊겨요.'},
};
export const TOOL_TEXT:Record<LandingTool,{name:string;description:string;color:string}>={
  shield:{name:'열 방패',description:'공기와 부딪혀 속도를 열로 바꿔요',color:'#ff9965'},
  chute:{name:'낙하산',description:'공기를 붙잡아 천천히 내려가요',color:'#81cfee'},
  retro:{name:'역추진',description:'엔진을 아래로 뿜어 속도를 없애요',color:'#f5ce6b'},
  drop:{name:'살짝 놓기',description:'우주선에서 살짝 떼어 놓아요',color:'#a5dfb8'},
};
export const TOOL_KEYS:LandingTool[]=['shield','chute','retro','drop'];
export const FINAL_TEXT:Record<FinalKind,string>={
  legs:'다리로 접지',crane:'줄로 내려놓기',chute:'낙하산으로 접지',rotor:'날개를 돌려 착지',drop:'통통 튀다 멈춤',probe:'1 bar부터 탐사',
};
export const num=(n:number,digits=3)=>Number(n.toPrecision(digits)).toLocaleString('ko-KR',{maximumFractionDigits:7});
export function speedText(ms:number){
  const v=Math.abs(ms);
  return '초속 '+(v>=1000?num(v/1000)+' km':num(v)+' m');
}
export function shareText(value:number){
  const p=Math.max(0,value)*100;
  if(p>0&&p<.5)return '1% 미만';
  return Math.round(p).toLocaleString('ko-KR')+'%';
}
export function atmosphereText(ratio:number|null|undefined){
  if(!ratio||ratio<=0)return '공기 없음';
  if(Math.abs(ratio-1)<.015)return '지구와 비슷해요';
  if(ratio<.75)return '지구의 약 1/'+num(1/ratio,2);
  return '지구의 약 '+num(ratio,2)+'배';
}
export function highText(plan:Rehearsal,tool:LandingTool){
  if(tool==='shield'&&plan.method==='probe')return '진입 때 최대 '+num(plan.peakG??0)+' g · 계산값';
  if(tool==='retro')return '이만큼 줄이려면 무게의 '+shareText(plan.fuel)+'가 연료예요';
  return TOOL_TEXT[tool].description;
}
export function finalText(view:LandingView){
  switch(view.phase){
    case 'coast':return '엔진을 끄고 내려가요';
    case 'burn':return '엔진을 뿜어 속도를 줄여요';
    case 'rollout':return view.finished?'내려앉았어요':'받침에서 내려와요';
    case 'crane-brake':return '엔진 8개로 속도를 줄여요';
    case 'crane-lower':return '엔진 4개만 켜고 줄로 내려놓아요';
    case 'flyaway':return '줄을 끊고 강하단이 멀리 날아가요';
    case 'chute':return '낙하산으로 내려가요';
    case 'rotor':return '날개를 돌려 스스로 내려앉아요';
    case 'release':return '40 m 위에서 살짝 놓아요';
    case 'fall':return '아주 천천히 떨어져요';
    case 'bounce':return view.bounceIndex+'번째 튐';
    case 'stopped':return '멈췄어요. 스스로 일어서요';
    case 'probe-chute':return '낙하산을 펴요';
    case 'probe-shield':return view.elapsed<8?'구름 사이로 내려가요':'열 방패를 떼어 내요';
    case 'probe-descent':return '구름 사이로 내려가요';
    case 'probe-arrived':return '1 bar에 닿았어요. 여기서부터 탐사예요';
    default:return '내려앉았어요';
  }
}
