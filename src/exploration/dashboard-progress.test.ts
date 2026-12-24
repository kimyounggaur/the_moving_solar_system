import { getSurfaceCard } from '../surface/cards';
import { createFinal } from '../surface/core/landing/final';
import { recommendedTools, rehearse } from '../surface/core/landing/plan';
import { makeProbeLandingObservation } from '../surface/ui/landing-journal';
import { makeRecord, makeSetup } from '../comet-escort/escort-core.js';
import { makeCometEscortObservation } from './cometEscort';
import { describe, expect, it } from 'vitest';
import {
  computeDashboard, DASHBOARD_DEMO_COMPLETED, DASHBOARD_KINDS, DASHBOARD_TASKS,
  DASHBOARD_WEIGHTS, previewDashboard,
} from './dashboard-progress';
import { DEFAULT_SETTINGS } from './catalog';
import { MISSIONS } from './missions';
import type { MissionConclusion } from './journal';
import type { Measurement, Observation, WorldSample } from './types';
import { SURFACE_CARDS } from '../surface/cards';
import { createExpedition, makeExperimentObservation } from '../surface/ui/persistence';
import { addRockTarget, createPhoto, type SurfaceContext } from '../surface/core/instruments/mars';
import { createSurfaceRun, makeSurfaceObservation } from './mars-surface/storage';
import { buildMoonPhasesMeasurement, measureMoonPhases } from './moonPhases';

const date='2026-12-22T00:00:00Z',photo=new Blob(['image'],{type:'image/png'});
function world(bodyId:string,featureId:string):WorldSample {
  return {bodyId,featureId,ship:[0,0,2],camera:[0,0,2],center:[0,0,0],sun:[1,0,0],surfaceDistance:1,
    radius:1,time:1,mode:4,available:true,visible:true,aimed:true,region:'orbit',viewKind:'flight'};
}
function optical(id:string, bodyId='moon',featureId='crater',patch:Partial<Measurement>={}):Observation {
  return {id,bodyId,featureId,instrument:'optical',createdAt:date,world:world(bodyId,featureId),settings:DEFAULT_SETTINGS,photo,
    evidenceIds:[],measurement:{title:'모형 관측',kind:'education_model',summary:'가상 렌즈 기록',unit:'',labels:[],values:[],sourceIds:[],
      details:[],scenario:'optical-v1',...patch}};
}
function phase(id:string,day:number):Observation {
  const m=measureMoonPhases(buildMoonPhasesMeasurement(day)!)!;
  return {...optical(id,'moon','day'),measurement:m};
}
function attempt(recordIds:string[],answer:number,completed:boolean):MissionConclusion {
  return {id:'moon-phases',recordIds,answer,completed,explanation:'달의 밝은 부분 비교',updatedAt:date};
}

describe('exploration dashboard counts',()=>{
  it('derives the exact 456 point budget from unique observation groups, catalog tasks and 36 live missions',()=>{
    const progress=computeDashboard([],[]);
    expect(progress.counts).toEqual({watch:{done:0,total:37},measure:{done:0,total:63},compare:{done:0,total:36},explain:{done:0,total:37}});
    expect(progress.score).toBe(0);expect(progress.maxScore).toBe(456);
    expect(DASHBOARD_TASKS).toHaveLength(173);
    expect(new Set(DASHBOARD_TASKS.map(t=>t.id)).size).toBe(173);
    expect(MISSIONS).toHaveLength(36);
    expect(SURFACE_CARDS).toHaveLength(19);
    expect(SURFACE_CARDS.flatMap(c=>c.sites)).toHaveLength(20);
    for(const kind of DASHBOARD_KINDS)expect(Object.values(progress.bodies).reduce((sum,b)=>sum+b[kind].total,0)).toBe(progress.counts[kind].total);
    expect(progress.next).toHaveLength(3);
    expect(progress.next[0].bodyId).toBe('moon');
    expect(progress.bodies['cross-body'].compare.total).toBe(9);
    expect(progress.bodies.comet.compare.total).toBe(1);
    expect(progress.bodies.comet.explain.total).toBe(1);
  });
  it('counts repeated captures of a topic only once and excludes missing/saturated samples',()=>{
    const first=optical('first'),sameTopic=optical('next','moon','rim_a');
    const invalid=optical('bad','mercury','day',{quality:'missing'});
    const old=optical('legacy','neptune','spectral',{scenario:'unavailable'});
    const p=computeDashboard([first,sameTopic,first,invalid,old],[]);
    expect(p.score).toBe(1);
    expect(p.counts.watch.done).toBe(1);
    expect(p.bodies.moon.watch.done).toBe(1);
    expect(p.bodies.mercury.watch.done).toBe(0);
  });
  it('counts saved guided surface evidence by site and task, not saves or generic experiment names',()=>{
    const moon=createExpedition('moon','apollo11','wheeled');
    const mercury=createExpedition('mercury','mercury-field','wheeled');
    const m=makeExperimentObservation(moon,{kind:'photo',taskId:'photo',photo,title:'사진',summary:'지점 표시'});
    const m2=makeExperimentObservation(moon,{kind:'dust',taskId:'dust',title:'흙',summary:'평균 거리',value:4});
    const m3=makeExperimentObservation(mercury,{kind:'photo',taskId:'photo',photo,title:'사진',summary:'지점 표시'});
    const incomplete=makeExperimentObservation(mercury,{kind:'delay',title:'지연',summary:'미완료'});
    const p=computeDashboard([m,{...m,id:'repeated'},m2,m3,incomplete],[]);
    expect(p.counts.measure.done).toBe(3);expect(p.counts.watch.done).toBe(0);
    expect(p.bodies.moon.measure.done).toBe(2);expect(p.bodies.mercury.measure.done).toBe(1);
    expect(p.score).toBe(6);
  });
  it('checks an actual lunar phases evidence pair and answer before awarding comparison or explanation',()=>{
    const a=phase('near-new',0),b=phase('full',14.8);
    expect(computeDashboard([a,b],[]).score).toBe(1);
    const wrong=computeDashboard([a,b],[attempt([a.id,b.id],0,false)]);
    expect(wrong.counts.compare.done).toBe(1);expect(wrong.counts.explain.done).toBe(0);
    expect(wrong.score).toBe(4);
    expect(wrong.next[0].id).toBe('explain:moon-phases');
    const correct=attempt([a.id,b.id],1,true);
    const p=computeDashboard([a,b],[correct,correct]);
    expect(p.score).toBe(9);expect(p.bodies.moon.explain.done).toBe(1);
    expect(computeDashboard([a,b],[attempt([a.id,a.id],1,true)]).score).toBe(1);
    expect(computeDashboard([a],[correct]).score).toBe(1);
    expect(computeDashboard([a,b],[attempt([a.id,b.id],2,true)]).counts.explain.done).toBe(0);
  });
  it('awards exactly 8 new comet points only from replayable paired observations and the correct conclusion',()=>{
    const a=makeCometEscortObservation(makeRecord(makeSetup(1,0),['weigh','watch','back','back']),'informed',date)!;
    const b=makeCometEscortObservation(makeRecord(makeSetup(1,1),['back','watch','watch','watch']),'blind',date)!;
    const row:MissionConclusion={id:'comet-measure-first',recordIds:[a.id,b.id],answer:1,completed:true,explanation:'관측으로 띠가 줄었어요.',updatedAt:date};
    expect(computeDashboard([a,b],[]).score).toBe(0);
    expect(computeDashboard([a,b],[{...row,answer:0,completed:false}]).score).toBe(3);
    const p=computeDashboard([a,b],[row,row]);
    expect(p.score).toBe(8);expect(p.maxScore).toBe(456);
    expect(p.bodies.comet.compare.done).toBe(1);expect(p.bodies.comet.explain.done).toBe(1);
    expect(computeDashboard([a,{...b,measurement:{...b.measurement,cometEscort:{...b.measurement.cometEscort!,finalOffsetMin:999}}}],[row]).score).toBe(0);
  });
  it('awards Jezero tasks and its separate explanation only from the actual surface and guided-run validators',()=>{
    const run=createSurfaceRun({mapId:'jezero-classroom',mapVersion:1,mode:'guided',poseM:[50,0,40],headingDeg:0,camera:'rear',goal:'journal'});
    const ctx:SurfaceContext={runId:run.id,mapId:run.mapId,mapVersion:run.mapVersion,origin:'simulation',poseM:run.poseM,headingDeg:0};
    const p={...createPhoto(ctx,[100,80],[0,0,-1],45,'A'),annotation:{start:[.2,.2] as const,end:[.8,.7] as const}};
    const pair=addRockTarget(ctx,addRockTarget(ctx,null,'B-light',[52,1,45]),'B-dark',[53,1,45]);
    const a=makeSurfaceObservation({id:'surface-photo',world:world('mars','surface-A'),settings:DEFAULT_SETTINGS,result:p,photo});
    const b=makeSurfaceObservation({id:'surface-pair',world:world('mars','surface-B'),settings:DEFAULT_SETTINGS,result:pair});
    const conclusion={recordIds:[a.id,b.id],citedRecordId:a.id,observed:'층의 무늬를 보았어요.',interpretation:'서로 다른 신호를 확인했어요.',completedAt:date};
    const guided={...run,conclusion};
    expect(computeDashboard([a,b],[],[guided]).score).toBe(9);
    expect(computeDashboard([a,b],[],[{...guided,mode:'free'}]).score).toBe(4);
    expect(computeDashboard([a],[],[guided]).score).toBe(2);
    expect(computeDashboard([{...a,photo:undefined},b],[],[guided]).score).toBe(2);
  });
  it('awards a new landing comparison only when both valid records and a correct conclusion exist',()=>{
    const record=(id:string)=>{
      const card=getSurfaceCard(id)!;
      const plan=rehearse(card,recommendedTools(card));
      const summary=createFinal(card,plan.final,{chute:plan.tools.includes('chute')}).summary;
      return makeProbeLandingObservation(card,card.sites[0],plan,summary,{auto:true,watched:false});
    };
    const mercury=record('mercury'),enceladus=record('enceladus');
    const conclusion:MissionConclusion={id:'landing-fuel',recordIds:[mercury.id,enceladus.id],answer:0,explanation:'수성에서 더 많은 연료가 필요해요.',completed:true,updatedAt:date};
    const progress=computeDashboard([mercury,enceladus],[conclusion]);
    expect(progress.score).toBe(8);
    expect(progress.completed.has('compare:landing-fuel')).toBe(true);
    expect(progress.completed.has('explain:landing-fuel')).toBe(true);
    expect(computeDashboard([mercury],[conclusion]).score).toBe(0);
  });
  it('keeps the sample lesson exactly 12/456 and independent of real rows or storage',()=>{
    const preview=previewDashboard();
    expect(preview.score).toBe(12);expect(preview.maxScore).toBe(456);
    expect(DASHBOARD_KINDS.map(k=>preview.counts[k].done)).toEqual([3,3,1,0]);
    const next=preview.next[0];
    const after=previewDashboard(new Set([...preview.completed,next.id,'unknown']));
    expect(after.score).toBe(12+DASHBOARD_WEIGHTS[next.kind]);
    expect(after.completed.has('unknown')).toBe(false);
    expect(previewDashboard().score).toBe(12);
    expect(DASHBOARD_DEMO_COMPLETED.size).toBe(7);
    expect(computeDashboard([],[]).score).toBe(0);
    const full=previewDashboard(new Set(DASHBOARD_TASKS.map(task=>task.id)));
    expect(full.score).toBe(456);expect(full.next).toEqual([]);
  });
});
