import {it,expect} from 'vitest';
import {act,initial,step} from './flow';
import * as C from './atmosphere';
import {isVenusProbeMeasurement as valid} from './measurement';

function launch(site:string){
 return act(act(act(initial('run',true),'start'),'site',site),'launch');
}
it('auto keeps the original state and completes the full mission',()=>{
 const start=initial('run');
 let s=act(start,'auto');
 const stages=new Set<string>();
 for(let i=0;i<2500&&!s.verdict;i++){stages.add(s.stage);s=step(s,.1)}
 expect([...stages]).toEqual(['intro','orbit','entry','balloon','descent','surface','end','journal']);
 expect(start.auto).toBe(false);
 expect(s.verdict?.ok).toBe(true);
 expect(valid(s.records.A)&&valid(s.records.B)).toBe(true);
 expect(s.records.B).toMatchObject({temperatureC:458.1,pressureBar:89,siteId:'venera13'});
 expect(s.records.B!.tasks).toHaveLength(5);
});
it.each(C.SITES)('lands at $id without A but cannot submit',site=>{
 const s=launch(site.id);
 expect(s.stage).toBe('balloon');
 let d=act(s,'lander');
 d=step(d,5);
 d=act(d,'rewind');
 expect(d.descent.t).toBe(0);
 for(let i=0;i<800&&d.stage==='descent';i++)d=step(d,.1);
 expect(d.stage).toBe('surface');
 expect(d.descent.z).toBeCloseTo(C.siteWeather(site).z,3);
 const b=act(d,'end-now').records.B!;
 expect(valid(b)).toBe(true);
 expect(C.threeLayersEvidence(undefined,b)).toContain('하나씩');
});
it('only records in the temperate band',()=>{
 let s=launch('maxwell');
 for(let i=0;i<8;i++){
  s=step(act(s,'up'),1);
  if(i===2)expect(act(s,'recA').records.A?.altitudeKm).toBe(57);
 }
 expect(C.tempC(s.balloon.z)).toBeLessThan(0);
 expect(act(s,'recA').records.A).toBeNull();
});

it.each(C.SITES)('reuses one surface lander from descent through the last signal at $id',site=>{
  const descent=act(launch(site.id),'lander');
  const landing=descent.landing!;
  expect(landing.card.bodyId).toBe('venus');
  expect(landing.card.families[0]).toBe('lander');
  expect(landing.site.id).toBe(site.id);
  expect(landing.site.latDeg).toBe(site.lat);
  expect(landing.vehicle.pressureBar).toBeCloseTo(C.siteWeather(site).P,6);
  expect(landing.height(0,0)).toBeCloseTo(landing.vehicle.pose.y,6);
  const landed=step(act(descent,'skip-descent'),.1);
  expect(landed.landing).toBe(landing);
  const drilling=step(act(landed,'task','drill'),30.01);
  expect(drilling.surface.tasks).toEqual(['drill']);
  expect(drilling.landing!.vehicle.remainingMin).toBeCloseTo(C.survivalMinutes(site)-30.01,6);
  expect(landed.landing!.vehicle.remainingMin).toBeCloseTo(C.survivalMinutes(site),6);
  const end=act(drilling,'end-now');
  expect(end.landing!.vehicle.remainingMin).toBe(0);
  expect(end.records.B?.siteId).toBe(site.id);
  expect(end.records.B?.tasks).toEqual(['drill']);
  expect(end.effects.filter(effect=>effect.name==='save')).toHaveLength(1);
  expect(step(end,5).effects.filter(effect=>effect.name==='save')).toHaveLength(0);
});

it.each(C.SITES)('settles the 3D lander at $id without using its surface clock',site=>{
  let s=act(act(act(initial('contact-'+site.id,false,'webgl'),'start'),'site',site.id),'launch');
  s=act(s,'skip-entry');
  s=act(s,'lander');
  const body=s.landing!;
  s=step(s,s.profile!.total/56+.01);
  expect(s.stage).toBe('surface');
  expect(s.descent.z).toBeCloseTo(C.siteWeather(site).z,6);
  expect(s.surface.contactRemaining).toBeGreaterThan(0);
  const duration=s.surface.contactRemaining;
  s=step(s,duration/2);
  expect(s.landing!.vehicle.remainingMin).toBe(body.vehicle.remainingMin);
  expect(act(s,'task','drill').surface.running).toBeNull();
  s=step(s,duration/2+.5);
  expect(s.landing!.vehicle.remainingMin).toBeCloseTo(body.vehicle.remainingMin-.5,5);
  expect(s.records.B).toBeNull();
  expect(act(s,'end-now').records.B?.siteId).toBe(site.id);
});
it('skipping a 3D descent advances directly to the final contact pose',()=>{
  let s=act(act(act(initial('skip',false,'webgl'),'start'),'site','venera13'),'launch');
  s=act(act(s,'skip-entry'),'lander');
  s=step(act(s,'skip-descent'),.1);
  expect(s.stage).toBe('surface');
  expect(s.surface.contactRemaining).toBe(0);
  expect(s.surface.min).toBe(0);
});

it.each(C.SITES)('remaster keeps $id touchdown and record timing stable with or without skipping',site=>{
 for(const skip of [false,true]){
   let s=act(act(act(initial('venus-'+site.id), 'start'),'site',site.id),'launch');
   if(skip)s=act(s,'skip-entry');
   for(let i=0;i<300&&s.stage==='entry';i++)s=step(s,.1);
   expect(s.stage).toBe('balloon');
   s=act(s,'lander');
   if(skip)s=act(s,'skip-descent');
   for(let i=0;i<1200&&s.stage==='descent';i++)s=step(s,.1);
   expect(s.stage).toBe('surface');
   expect(s.descent.z).toBeCloseTo(C.siteWeather(site).z,5);
   expect(s.records.B).toBeFalsy();
   const complete=act(s,'end-now');
   expect(complete.records.B?.siteId).toBe(site.id);
   expect(act(complete,'end-now').records.B).toEqual(complete.records.B);
 }
});
