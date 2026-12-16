import {it,expect} from 'vitest';
import {isVenusProbeMeasurement as valid} from './measurement';
import * as C from './atmosphere';
const base={runId:'r',renderMode:'webgl' as const};
const balloon=(z:number)=>C.balloonRecord({...base,z,hours:1,lon:1,subLon:2});
const a=balloon(54),b=C.surfaceRecord({...base,site:C.SITES[0],tasks:[],lastSignalMin:127});
it('rejects mixed flights and missing stages',()=>{
 expect(C.threeLayersEvidence(b,a)).toBeNull();
 expect(C.threeLayersEvidence({...a,runId:'x'},b)).toContain('같은');
 expect(C.threeLayersEvidence(b,b)).toContain('하나씩');
});
it.each([balloon(62),{...balloon(62),earthLike:true},{...a,pressureBar:1},{...b,temperatureC:0},{...b,siteId:'unknown'},{...b,tasks:['drop','drop']},{...a,windMs:NaN},{...b,lastSignalMin:0}])('rejects invalid measurement %#',r=>expect(valid(r)).toBe(false));
