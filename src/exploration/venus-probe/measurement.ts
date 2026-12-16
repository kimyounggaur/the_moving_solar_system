import * as C from './atmosphere';
import type {Observation,Measurement} from '../types';
export type VenusProbeMeasurement=C.Probe;
export const probeId=(r:C.Probe)=>'venus:'+r.runId+':'+r.stage;
const near=(x:number,y:number,t:number)=>Number.isFinite(x)&&Math.abs(x-y)<=t;
export function isVenusProbeMeasurement(value:unknown):value is C.Probe {
 const r=value as C.Probe;
 if (!r||r.modelVersion!==C.MODEL_VERSION||r.table!=='vira-balint-2008'||typeof r.runId!=='string'||!/^[\w-]{1,90}$/.test(r.runId)||!['webgl','2d','text'].includes(r.renderMode))return false;
 const z=r.altitudeKm;
 if(!Number.isFinite(z)||!near(r.temperatureC,C.tempC(z),.6))return false;
 if(r.stage==='balloon')return r.earthLike===true&&r.temperatureC>=0&&r.temperatureC<=50&&C.tempC(z)>=-.001&&C.tempC(z)<=50.001
 &&near(r.pressureBar,C.pressBar(z),.001)&&near(r.windMs,C.wind(z),.06)&&near(r.lapDays,C.lapDays(z),.06)
 &&Number.isFinite(r.hoursAloft)&&r.hoursAloft>=0&&Number.isFinite(r.localHour)&&r.localHour>=0&&r.localHour<=24&&r.day===C.isDay(r.localHour);
 if(r.stage!=='surface')return false;
 const site=C.SITES.find(s=>s.id===r.siteId);
 if(!site)return false;
 const w=C.siteWeather(site);
 return r.heightM===site.h&&near(z,w.z,.0051)&&near(r.temperatureC,w.T,.6)&&near(r.pressureBar,w.P,.6)
 &&r.survivalMin===Math.round(C.survivalMinutes(site))&&r.lastSignalMin===r.survivalMin
 &&Array.isArray(r.tasks)&&new Set(r.tasks).size===r.tasks.length&&r.tasks.every(id=>C.TASKS.some(t=>t.id===id));
}
export function validProbe(o:Observation){
 const r=o?.measurement?.venusProbe;
 return o?.bodyId==='venus'&&o.instrument==='radar'&&o.featureId==='radar'&&isVenusProbeMeasurement(r)&&probeId(r)===o.id;
}
export function venusProbeEvidence(a:Observation,b:Observation){
 if(!validProbe(a)||!validProbe(b))return '샛별호 풍선 기록과 땅 기록을 하나씩 고르세요.';
 return C.threeLayersEvidence(a.measurement.venusProbe,b.measurement.venusProbe);
}
export function probeMeasurement(r:C.Probe):Measurement {
 if(!isVenusProbeMeasurement(r))throw Error('금성 관측값을 다시 확인해 주세요.');
 const title='금성 · '+(r.stage==='balloon'?'풍선 '+r.altitudeKm.toFixed(1)+' km':C.siteById(r.siteId).short+' 자리');
 return {venusProbe:r,title,kind:'education_model',scenario:C.MODEL_VERSION,quality:'valid',unit:'°C',labels:['온도'],values:[r.temperatureC],
 summary:'샛별호는 실제로 간 적 없는 가상 탐사선입니다. '+r.temperatureC+'°C · '+r.pressureBar+' bar',
 sourceIds:['venus-vira','venus-mdir','venus-gtdr','venus-vega','venus-venera','venus-pioneer'],
 details:[{label:'높이',value:r.altitudeKm.toFixed(2)+' km'},{label:'탐사',value:r.runId},...(r.stage==='balloon'?
 [{label:'바람',value:r.windMs+' m/s · 한 바퀴 '+r.lapDays+'일'},{label:'비행',value:r.hoursAloft+'시간 · '+(r.day?'낮':'밤')}]:
 [{label:'마지막 신호 (교육용 모형)',value:r.lastSignalMin+'분'},{label:'완료',value:r.tasks.map(id=>C.TASKS.find(t=>t.id===id)?.name).join(', ')||'없음'}])]};
}
