import { DEFAULT_SETTINGS, SOURCES } from '../../exploration/catalog';
import { listObservations, observationAtCapture, saveObservation } from '../../exploration/journal';
import type { Observation } from '../../exploration/types';
import { getSurfaceCard, type SurfaceBodyCard, type SurfaceSite } from '../cards';
import type { LandingMethod } from '../core/landing/model';
import type { LandingTool, FinalKind } from '../core/landing/plan';
import type { rehearse } from '../core/landing/plan';
import type { createFinal } from '../core/landing/final';

type Rehearsal=ReturnType<typeof rehearse>;
type Summary=ReturnType<typeof createFinal>['summary'];
export type ProbeLandingMeasurement = {
  version:1; bodyId:string; siteId:string; site:string; method:LandingMethod; tools:LandingTool[];
  final:FinalKind; auto:boolean; watched:boolean; touchdownMs:number; seconds:number; fuel:number;
  shares:{shield:number; chute:number; retro:number}; peakG:number; bounces:number; bounceSeconds:number;
  fallSeconds:number; burnSeconds:number; result:'soft'|'rough'|'probe'; gravity:number; at:string;
};
const methods:Record<LandingMethod,string>={retro:'역추진',aero:'대기 제동',dock:'접안',probe:'대기 강하'};
const tools:Record<LandingTool,string>={shield:'열 방패',chute:'낙하산',retro:'역추진',drop:'살짝 놓기'};
const finite=(value:unknown,max=Number.MAX_VALUE)=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=max;
const uid=()=>globalThis.crypto?.randomUUID?.()??'probe-landing-'+Date.now()+'-'+Math.random().toString(36).slice(2);

export function validProbeLanding(record:Observation):boolean {
  const v=record.measurement?.probeLanding;
  if(!v || v.version!==1 || record.measurement.scenario!=='probe-landing-v1' || record.bodyId!==v.bodyId || v.bodyId==='moon'||v.bodyId==='venus')return false;
  const card=getSurfaceCard(v.bodyId);
  if(!card?.sites.some(s=>s.id===v.siteId&&s.name===v.site)||!Object.hasOwn(methods,v.method)||!['legs','crane','chute','rotor','drop','probe'].includes(v.final))return false;
  return Array.isArray(v.tools)&&v.tools.length>0&&v.tools.length<=4&&new Set(v.tools).size===v.tools.length&&v.tools.every(t=>Object.hasOwn(tools,t))&&
    typeof v.auto==='boolean'&&typeof v.watched==='boolean'&&['soft','rough','probe'].includes(v.result)&&
    (v.method==='probe')===(v.result==='probe')&&v.shares!=null&&[v.shares.shield,v.shares.chute,v.shares.retro].every(n=>finite(n,1))&&
    finite(v.fuel,1)&&finite(v.touchdownMs)&&finite(v.seconds)&&finite(v.peakG)&&finite(v.bounces)&&Number.isInteger(v.bounces)&&
    finite(v.bounceSeconds)&&finite(v.fallSeconds)&&finite(v.burnSeconds)&&finite(v.gravity)&&typeof v.at==='string'&&Number.isFinite(Date.parse(v.at));
}

export function makeProbeLandingObservation(card:SurfaceBodyCard,site:SurfaceSite,rehearsal:Rehearsal,summary:Summary,{auto,watched}:{auto:boolean;watched:boolean}):Observation {
  if(!rehearsal.ok || rehearsal.result==='blocked')throw Error('통과한 착륙 순서만 기록할 수 있어요.');
  const at=new Date().toISOString(),featureId='surface-'+site.id;
  const v:ProbeLandingMeasurement={version:1,bodyId:card.bodyId,siteId:site.id,site:site.name,method:rehearsal.method,
    tools:[...rehearsal.tools],final:rehearsal.final,auto,watched,touchdownMs:summary.touchdownMs,seconds:summary.seconds,
    fuel:rehearsal.fuel,shares:{...rehearsal.shares},peakG:rehearsal.peakG??0,bounces:summary.bounces,bounceSeconds:summary.bounceSeconds,
    fallSeconds:summary.fallSeconds,burnSeconds:summary.burnSeconds,result:rehearsal.result,gravity:card.gmM3s2/card.radiusM**2,at};
  const probe=v.method==='probe';
  const title=card.name+(probe?' 대기 강하':' 착륙');
  const sourceIds=[...new Set(['jpl-gm','jpl-parameters',...(card.landing?.record?[card.landing.record.sourceId]:[])])].filter(id=>Object.hasOwn(SOURCES,id));
  const row:Observation=observationAtCapture({id:uid(),createdAt:at,bodyId:card.bodyId,featureId,instrument:'gravity',
    world:{bodyId:card.bodyId,featureId,ship:[0,0,0],camera:[0,0,0],center:[0,0,0],sun:[0,0,0],surfaceDistance:0,radius:card.radiusM,
      time:v.seconds,aimed:true,visible:true,mode:1,region:'surface',available:true,viewKind:'fixed'},settings:{...DEFAULT_SETTINGS},evidenceIds:[],
    measurement:{scenario:'probe-landing-v1',title,kind:'physical_calculation',summary:rehearsal.message,unit:probe?'g':'m/s',
      labels:[probe?'진입 때 최대 감속':'닿은 속도'],values:[probe?v.peakG:v.touchdownMs],sourceIds,
      details:[{label:'탐사지',value:site.name},{label:'방식',value:methods[v.method]},{label:'순서',value:v.tools.map(t=>tools[t]).join(' → ')},
        {label:probe?'1 bar에서의 속도':'닿은 속도',value:v.touchdownMs.toFixed(2)+' m/s'},{label:'마지막 구간',value:v.seconds.toFixed(2)+'초'},
        ...(v.method==='dock'?[{label:'튄 횟수',value:String(v.bounces)},{label:'튀는 시간',value:v.bounceSeconds.toFixed(2)+'초'}]:[]),
        {label:'연료의 몫',value:(v.fuel*100).toFixed(1)+'%'},{label:'선택',value:auto?'추천 순서':'직접 고른 순서'},
        {label:'표면 중력',value:v.gravity.toFixed(3)+' m/s²'},{label:'장면',value:watched?'지켜봄':'장면은 건너뛰었어요'}],probeLanding:v}});
  if(!validProbeLanding(row))throw Error('올바르지 않은 탐사선 착륙 기록');
  return row;
}

export async function saveProbeLanding(card:SurfaceBodyCard,site:SurfaceSite,rehearsal:Rehearsal,summary:Summary,options:{auto:boolean;watched:boolean}) {
  return saveObservation(makeProbeLandingObservation(card,site,rehearsal,summary,options));
}

export async function listProbeLandings(bodyId?:string):Promise<ProbeLandingMeasurement[]> {
  return (await listObservations()).filter(row=>(!bodyId||row.bodyId===bodyId)&&validProbeLanding(row)).map(row=>row.measurement.probeLanding!);
}
