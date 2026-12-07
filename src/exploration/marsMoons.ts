import type { Measurement } from './types';

export const MARS_EQUATOR_KM = 3396.2;
export const MARS_SPIN_HOURS = 24.6229;
export const MARS_MOONS_VERSION = 'mars-moons-v1';
export const MARS_MOONS_SOURCES = ['nssdc-mars','mars-moons-spirit'] as const;
export const PHOBOS_TRANSIT_SOURCES = ['phobos-nasa','phobos-pds','nssdc-mars','phobos-transit-2024'] as const;
export const MARS_MOONS = {
  phobos: {name:'포보스',orbitKm:9378,periodHours:0.31891*24},
  deimos: {name:'데이모스',orbitKm:23459,periodHours:1.26244*24},
} as const;
export type MarsMoon = keyof typeof MARS_MOONS;
export type SkyDirection = 'east'|'west';
export const MOON_DIRECTION: Record<SkyDirection,string>={east:'동쪽',west:'서쪽'};
const TAU = 2*Math.PI;
const RAD_DEG = 180/Math.PI;
export const relativeRate = (moon:MarsMoon) => TAU*(1/MARS_MOONS[moon].periodHours-1/MARS_SPIN_HOURS);
export const horizonAngle = (moon:MarsMoon) => Math.acos(MARS_EQUATOR_KM/MARS_MOONS[moon].orbitKm);
export const visibilityHours = (moon:MarsMoon) => 2*horizonAngle(moon)/Math.abs(relativeRate(moon));
export const riseDirection = (moon:MarsMoon):SkyDirection => relativeRate(moon)>0?'west':'east';
export const synodicHours = (moon:MarsMoon) => TAU/Math.abs(relativeRate(moon));
export const MARS_SKY_MAX_HOURS=140;

/** Both moons are overhead at t=0, a convenient shared initial phase rather than an ephemeris. */
export function moonEventTime(moon:MarsMoon,t:number,event:'rise'|'zenith'|'set',next=false) {
  const cycle=synodicHours(moon);
  const offset=event==='rise'?-visibilityHours(moon)/2:event==='set'?visibilityHours(moon)/2:0;
  const k=next?Math.ceil((t-offset+1e-8)/cycle):Math.round(t/cycle);
  return k*cycle+offset;
}
export function marsMoonSample(moon:MarsMoon,timeHours:number) {
  const body=MARS_MOONS[moon];
  const observerAngle=timeHours*TAU/MARS_SPIN_HOURS;
  const orbitAngle=timeHours*TAU/body.periodHours;
  const delta=relativeRate(moon)*timeHours;
  const east=body.orbitKm*Math.sin(delta);
  const up=body.orbitKm*Math.cos(delta)-MARS_EQUATOR_KM;
  const altitude=Math.atan2(up,Math.abs(east))*RAD_DEG;
  const visible=up>=-1e-6;
  const direction=Math.abs(east)<1e-6&&up>0?'zenith':east>=0?'east':'west';
  return {moon,timeHours,observerAngle,orbitAngle,east,up,visible,altitude,direction} as const;
}
export type MoonRiseObservation={moon:MarsMoon;prediction:SkyDirection;observed:SkyDirection;timeHours:number};
export type MarsMoonComparison = {
  kind:'rise-comparison';modelVersion:typeof MARS_MOONS_VERSION; phobos:MoonRiseObservation;deimos:MoonRiseObservation;reason:'relative-speed';
};
export type MarsTransitRecord = {
  kind:'solar-transit';modelVersion:typeof MARS_MOONS_VERSION;firstContactSeconds:number;lastContactSeconds:number;maxCoveredFraction:number;photoId?:string;
};
export type MarsMoonsMeasurement=MarsMoonComparison|MarsTransitRecord;

export function moonComparisonMeasurement(data:MarsMoonsMeasurement):Measurement|null {
  if(data.modelVersion!==MARS_MOONS_VERSION)return null;
  if(data.kind==='rise-comparison'){
    const records=[data.phobos,data.deimos];
    if(data.reason!=='relative-speed'||records.some((r,i)=>r.moon!==(['phobos','deimos'] as const)[i]||
      !Number.isFinite(r.timeHours)||r.prediction!==riseDirection(r.moon)||r.observed!==riseDirection(r.moon)||
      Math.abs(marsMoonSample(r.moon,r.timeHours).altitude)>.01||
      marsMoonSample(r.moon,r.timeHours).direction!==r.observed||
      marsMoonSample(r.moon,r.timeHours-.001).visible||
      !marsMoonSample(r.moon,r.timeHours+.001).visible))return null;
    return {kind:'education_model',title:'화성의 두 위성 · 뜨는 방향',summary:'두 위성은 같은 방향으로 공전한다. 포보스가 화성 지표를 추월해 서쪽에서 뜨고, 화성 지표가 데이모스를 추월해 데이모스는 동쪽에서 뜬다.',unit:'시간',labels:['포보스 지평선 위','데이모스 지평선 위'],values:[visibilityHours('phobos'),visibilityHours('deimos')],sourceIds:MARS_MOONS_SOURCES,details:[
      {label:'모형 조건',value:'화성 적도 · 원궤도 · 평탄한 지평선'},
      ...records.map(r=>({label:MARS_MOONS[r.moon].name,value:MOON_DIRECTION[r.prediction]+' 예측 / '+MOON_DIRECTION[r.observed]+' 출현 · 모형 '+r.timeHours.toFixed(3)+'시간'})),
      {label:'이유',value:'포보스가 화성의 자전을 앞지른다.'},
    ],scenario:MARS_MOONS_VERSION,marsMoons:data};
  }
  if(!Number.isFinite(data.firstContactSeconds)||!Number.isFinite(data.lastContactSeconds)||data.lastContactSeconds<=data.firstContactSeconds||
    !Number.isFinite(data.maxCoveredFraction)||data.maxCoveredFraction<=0||data.maxCoveredFraction>=1)return null;
  return {kind:'education_model',title:'태양 앞을 지나는 포보스',summary:'화성 적도에서 바라보는 모형 태양면 통과. 불규칙한 위성 윤곽이 태양의 일부를 가린다.',unit:'초',labels:['통과 지속 시간'],values:[data.lastContactSeconds-data.firstContactSeconds],sourceIds:PHOBOS_TRANSIT_SOURCES,details:[
    {label:'모형 조건',value:'화성 적도 · 원궤도 · 중앙 통과 예시'}, {label:'최대 가림 비율',value:(data.maxCoveredFraction*100).toFixed(1)+'%'},
    {label:'형상 비교',value:data.photoId?'직접 비행 사진 ('+data.photoId+')':'교육용 예시 윤곽'},
  ],scenario:'phobos-transit-v1',marsMoons:data};
}
