import {it,expect} from 'vitest';
import * as C from './atmosphere';

const checks:[string,number,number,number][]=[];
function add(name:string,value:number|null,target:number,tolerance=.05){
 if(value===null)throw Error(name);
 checks.push([name,value,target,tolerance]);
}
add('1 bar',C.altitudeOfPressure(1),50.5);
add('50 bar',C.altitudeOfPressure(50),9.2);
for(const [t,z] of [[100,46.8],[50,52.8],[0,58.7],[327.5,17.5]])add(t+'°C',C.altitudeWhere(1,t),z);
add('pressure inversion',C.pressBar(C.altitudeOfPressure(1)!),1,.0001);
add('54 T',C.tempC(54),38.8);
add('54 P',C.pressBar(54),.611,.0006);
add('54 rho',C.density(54),1.028,.0006);
add('54 wind',C.wind(54),60.1);
add('50 T',C.tempC(50),77.3);
add('70 P',C.pressBar(70),.0369,.00006);
add('70 lap',C.lapDays(70),4.8);
add('54 lap',C.lapDays(54),7.4);
add('54 fast lap',C.lapDays(54,70),6.3);
add('solar day',C.SOLAR_DAY_H/24,116.8,.051);
add('volume',C.balloonVolume(),23.2);
add('lift',C.balloonLiftKg(54),21.7);
add('float',C.floatAltitude(),54.3);
const p=C.descentProfile();
add('CdA',C.CDA,3.70,.006);
add('47 descent',p.total/60,55.5);
add('50 descent',C.descentProfile(50).total/60,56.7);
for(const [z,v] of [[47,40.5],[40,28.6],[30,18.9],[20,13.3],[10,9.8],[5,8.5],[0,7.5]])add('speed '+z,C.descentSpeed(z),v);
for(const [from,to,min] of [[47,30,10.7],[30,10,25.3],[10,0,19.5]])add('segment '+from,(p.timeAt(to)!-p.timeAt(from)!)/60,min);
add('descent inverse',p.altitudeAt(p.timeAt(20)!),20,.001);
C.dropTable(C.density(0),C.G0).forEach((b,i)=>{
 const times=[[.71,.67,.64],[1,.67,.64],[4.32,.67,.67]][i];
 (['venus','vacuum','earth'] as const).forEach((k,j)=>add(b.id+k,b[k].time,times[j],.006));
 add(b.id+' gravity',b.vacuum.time,Math.sqrt(4/C.G0),.001);
});
C.SITES.forEach((s,i)=>{
 const a=C.siteWeather(s);
 const vals=[[1539,458.1,89,63,54.3,127],[522,465.8,94.9,66.4,56.6,124.7],[2187,453.1,85.4,61,52.9,128.5],[11687,379.9,45.1,36.2,34.8,155.4],[9649,395.4,52.1,40.7,38.3,148.8]][i];
 [s.h,a.T,a.P,a.rho,C.descentProfile(47,a.z).total/60,C.survivalMinutes(s)].forEach((v,j)=>add(s.id+' '+['m','T','P','rho','minutes','thermal'][j],v,vals[j],j?.06:0));
});
add('balloon day',C.balloonSolarDayDays(54),6.95,.01);
add('noon',C.localSolarHour(0,0),12);
add('west',C.localSolarHour(-15,0),13);
const e=C.simulateEntry();
add('orbit',e.v0/1000,7.21,.006);
add('subsonic',e.subsonic!.z,68.4);
add('peak',e.peakG,38.2);
it.each(checks)('%s',(name,value,target,tol)=>expect(Math.abs(value-target),name).toBeLessThanOrEqual(tol));
