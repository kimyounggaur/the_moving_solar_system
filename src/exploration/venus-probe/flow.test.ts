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
