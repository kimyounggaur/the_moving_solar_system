import { DEFAULT_SETTINGS } from './catalog';
import type { Mission, Observation } from './types';

type Common = {utcMs:number; version:string; mode:'actual' | 'model'};
type Seasonal = Common & {sun:string; night:string; longitudeDeg:number; sunLabel?:string; nightLabel?:string};
type Eclipse = Common & {newMoonUtc:number; axisMissKm:number; earthRadiusKm?:number; calculationVersion?:string;
  globalKind:'none'|'partial'|'annular'|'total'; localVisibility:string; eventId:string};
export const GALILEAN = ['io','europa','ganymede','callisto'] as const;
type MoonPlace = {id:string;xKm:number;yKm:number;zKm:number};
type Jovian = Common & {positions:MoonPlace[];viewpoint:string};
export type SolarTimeInput = Seasonal | Eclipse | Jovian;
export type SolarTimeMeasurement =
  | Seasonal & {id:'seasonal-constellations'}
  | Eclipse & {id:'eclipse-comparison'}
  | Jovian & {id:'galilean-positions'};
export type SolarTimeId=SolarTimeMeasurement['id'];
export const SOLAR_MISSIONS:readonly Mission[]=[
  {id:'seasonal-constellations',title:'계절 별자리',prompt:'세 달 사이에 한밤중 방향의 별자리가 달라진 이유는 무엇일까요?',
    options:['밤마다 별들이 지구와 같은 속도로 공전해요.','지구가 태양 주위를 공전해 밤에 바라보는 방향이 달라져요.','지구가 자전을 멈췄기 때문이에요.'],answer:1},
  {id:'eclipse-comparison',title:'왜 매달 일식이 없을까?',prompt:'두 삭의 그림자 축이 지구 중심에서 얼마나 비켜 갔나요? 두 결과가 다른 까닭을 고르세요.',
    options:['달의 궤도가 약 5° 기울어 대부분의 삭에는 달 그림자가 지구 위나 아래로 지나가요.','달은 매달 지구에서 멀어지기만 해요.','서울이 밤일 때는 지구 어디에도 일식이 없어요.'],answer:0},
  {id:'galilean-positions',title:'목성 위성의 하루',prompt:'하루 차이가 나는 그림에서 네 위성은 왜 서로 다른 위치에 있을까요?',
    options:['모두 목성 표면에 붙어 있어요.','지구가 자전하기 때문에 위성들이 목성에 가까워져요.','네 위성이 서로 다른 주기로 목성 둘레를 돌아요.'],answer:2},
];
const DAY=86400000,KST=9*3600000;
const dayKey=(t:number)=>Math.floor((t+KST)/DAY);
export const kstLabel=(ms:number)=>new Date(ms+KST).toISOString().slice(0,16).replace('T',' ')+' KST';
export function shiftQuarter(ms:number,amount=1) {
  const date=new Date(ms+KST),day=date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth()+amount*3);
  const last=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
  date.setUTCDate(Math.min(day,last));
  return +date-KST;
}
function valid(value:SolarTimeMeasurement) {
  if(!value.version || !Number.isFinite(value.utcMs) || value.utcMs<Date.UTC(1980,0) || value.utcMs>=Date.UTC(2071,0)) return false;
  if(value.id==='seasonal-constellations')return ['actual','model'].includes(value.mode)
    && Boolean(value.sun && value.night && value.sun!==value.night) && Number.isFinite(value.longitudeDeg);
  if(value.mode!=='actual')return false;
  if(value.id==='eclipse-comparison')return Number.isFinite(value.newMoonUtc)
    && Number.isFinite(value.axisMissKm) && value.axisMissKm>=0 && ['none','partial','annular','total'].includes(value.globalKind);
  return value.id==='galilean-positions' && !!value.viewpoint && value.positions?.length===4
    && GALILEAN.every(id=>value.positions.some(p=>p.id===id && [p.xKm,p.yKm,p.zKm].every(Number.isFinite)));
}
export function solarEvidence(id:SolarTimeId,a:Observation,b:Observation) {
  const one=a.measurement?.solarTime,two=b.measurement?.solarTime;
  if(!one||!two||one.id!==id||two.id!==id||!valid(one)||!valid(two))return '같은 수업에서 기록한 관측 두 개를 골라 주세요.';
  if(one.mode!==two.mode || one.version!==two.version)return '같은 관측 방식과 자료 버전으로 두 번 기록하세요.';
  const [early,late]=one.utcMs<two.utcMs?[one,two]:[two,one];
  if(dayKey(early.utcMs)===dayKey(late.utcMs))return '다른 날짜의 관측이 필요해요.';
  if(early.id==='seasonal-constellations'&&late.id===early.id) {
    if(dayKey(shiftQuarter(early.utcMs))!==dayKey(late.utcMs))return '첫 관측에서 세 달 뒤로 이동해 한 번 더 기록하세요.';
    if(early.sun===late.sun || early.night===late.night)return '두 방향의 별자리를 다시 확인하세요.';
  }
  if(early.id==='eclipse-comparison'&&late.id===early.id) {
    if((early.globalKind==='none')===(late.globalKind==='none') || early.newMoonUtc===late.newMoonUtc)
      return '지구 어디에서도 일식이 없는 삭과 일식이 있는 삭을 하나씩 선택하세요.';
  }
  if(early.id==='galilean-positions'&&late.id===early.id) {
    if(early.viewpoint!==late.viewpoint || Math.abs(late.utcMs-early.utcMs-DAY)>60000)
      return '같은 방향에서 하루 차이로 관측한 두 기록을 고르세요.';
    if(early.positions.every(p=>late.positions.some(q=>p.id===q.id && p.xKm===q.xKm && p.yKm===q.yKm && p.zKm===q.zKm)))
      return '네 위성의 위치가 같은 기록이에요. 하루 뒤의 배치를 다시 관측하세요.';
  }
  return null;
}
export const SOLAR_CONDITIONS = {
  'seasonal-constellations':(a:Observation,b:Observation)=>solarEvidence('seasonal-constellations',a,b),
  'eclipse-comparison':(a:Observation,b:Observation)=>solarEvidence('eclipse-comparison',a,b),
  'galilean-positions':(a:Observation,b:Observation)=>solarEvidence('galilean-positions',a,b),
};
export function solarObservation(id:SolarTimeId,input:SolarTimeInput):Observation {
  const sample=structuredClone({...input,id}) as SolarTimeMeasurement;
  if(!valid(sample))throw new TypeError('Invalid solar-time record');
  const title=SOLAR_MISSIONS.find(m=>m.id===id)!.title;
  const summary=[],labels:string[]=[],values:number[]=[];
  let unit='',bodyId:string;
  if(sample.id==='seasonal-constellations'){
    bodyId='earth';unit='°';
    summary.push('태양 쪽 '+(sample.sunLabel??sample.sun),'반대쪽 '+(sample.nightLabel??sample.night));
    labels.push('지구에서 본 태양의 황경');values.push(sample.longitudeDeg);
  }else if(sample.id==='eclipse-comparison'){
    bodyId='moon';unit='km';
    summary.push(({none:'일식 없음',partial:'부분일식',annular:'금환일식',total:'개기일식'})[sample.globalKind],
      '축 거리 '+Math.round(sample.axisMissKm).toLocaleString('ko-KR')+' km');
    labels.push('그림자 축 거리','지구 반지름');values.push(sample.axisMissKm,sample.earthRadiusKm??6371);
  }else{
    bodyId='jupiter';unit='km';
    const names=['이오','유로파','가니메데','칼리스토'];
    GALILEAN.forEach((id,i)=>{
      const row=sample.positions.find(p=>p.id===id)!;
      labels.push(names[i]+' X',names[i]+' Y',names[i]+' Z');
      values.push(row.xKm,row.yKm,row.zKm);
      summary.push(names[i]+' X '+Math.round(row.xKm).toLocaleString('ko-KR')+' km');
    });
  }
  const details=[{label:'관측 시각',value:kstLabel(sample.utcMs)},{label:'시간 기준',value:sample.mode==='actual'?'실제 날짜':'수업용 모형'},
    {label:'자료 버전',value:sample.version}];
  if(sample.id==='galilean-positions')details.push({label:'관측 기준',value:sample.viewpoint});
  if(sample.id==='eclipse-comparison')details.push({label:'서울 가시성',value:({none:'보이지 않음',part:'일부 시간에만 보임',peak:'최대일 때 보임',unknown:'계산 불가'} as Record<string,string>)[sample.localVisibility]??'계산 불가'});
  const zero=[0,0,0] as const;
  const token=sample.id==='eclipse-comparison'?sample.newMoonUtc:sample.utcMs;
  const angle=sample.id==='galilean-positions'?sample.viewpoint:'';
  return {
    id:['st',id,sample.mode,token,sample.version,angle].join(':'),createdAt:new Date().toISOString(),bodyId,featureId:null,
    instrument:'optical',settings:{...DEFAULT_SETTINGS},evidenceIds:[],
    world:{bodyId,featureId:null,ship:zero,camera:zero,center:zero,sun:zero,surfaceDistance:0,radius:0,
      time:sample.utcMs/1000,aimed:false,visible:true,mode:4,region:title,available:true,viewKind:'fixed'},
    measurement:{title,summary:summary.join(' · '),kind:sample.mode==='actual'?'physical_calculation':'education_model',
      unit,labels,values,details,sourceIds:id==='seasonal-constellations'?['st-constellations','st-calculator']:['st-calculator'],
      scenario:'solar-time/'+id+'/'+sample.mode,solarTime:sample},
  };
}
