import type { Measurement } from './types';

export const MARS_EQUATOR_KM = 3396.2;
export const MARS_SPIN_HOURS = 24.6229;
/** Mean solar day is intentionally different from the sidereal rotation period above. */
export const MARS_SOL_HOURS = 24.6597;
export const MARS_SOL_START_LOCAL_TIME = '20:00';
export const MARS_SOL_MAX_INDEX = 5;
export const MARS_SAME_SOL_VERSION = 'mars-moons-same-sol-v1';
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
export type SolVisibilityPrediction='visible'|'hidden';
export type MarsSolObservation={moon:MarsMoon;altitudeDegrees:number;visible:boolean};
export type MarsSameSolRecord={
  kind:'same-sol-comparison';modelVersion:typeof MARS_SAME_SOL_VERSION;
  initialPhaseRadians:{phobos:0;deimos:0};observer:{latitudeDegrees:0;longitudeDegrees:0;horizon:'flat'};
  solIndex:2;localMeanSolarTime:typeof MARS_SOL_START_LOCAL_TIME;
  elapsedHours:number;prediction:SolVisibilityPrediction;reason:'relative-speed';
  phobos:MarsSolObservation;deimos:MarsSolObservation;
};
export type MarsMoonsMeasurement=MarsMoonComparison|MarsTransitRecord|MarsSameSolRecord;

export function sameSolHours(index:number){
  return index*MARS_SOL_HOURS;
}
/** A Martian clock has 24 displayed hours over one mean solar day. */
export function marsLocalSolarTime(timeHours:number){
  const minutes=20*60+Math.round(timeHours/MARS_SOL_HOURS*24*60);
  const wrapped=((minutes%1440)+1440)%1440;
  return String(Math.floor(wrapped/60)).padStart(2,'0')+':'+String(wrapped%60).padStart(2,'0');
}
export function sameSolSample(moon:MarsMoon,index:number){
  return marsMoonSample(moon,sameSolHours(index));
}
export function sameSolComparisonRecord(prediction:SolVisibilityPrediction):MarsSameSolRecord{
  const observe=(moon:MarsMoon):MarsSolObservation=>{
    const s=sameSolSample(moon,2);
    return {moon,altitudeDegrees:s.altitude,visible:s.visible};
  };
  return {
    kind:'same-sol-comparison',modelVersion:MARS_SAME_SOL_VERSION,
    initialPhaseRadians:{phobos:0,deimos:0},observer:{latitudeDegrees:0,longitudeDegrees:0,horizon:'flat'},
    solIndex:2,localMeanSolarTime:MARS_SOL_START_LOCAL_TIME,elapsedHours:sameSolHours(2),prediction,reason:'relative-speed',
    phobos:observe('phobos'),deimos:observe('deimos'),
  };
}

export function moonComparisonMeasurement(data:MarsMoonsMeasurement):Measurement|null {
  if(data.kind==='same-sol-comparison'){
    const records=[data.phobos,data.deimos];
    if(data.modelVersion!==MARS_SAME_SOL_VERSION||data.reason!=='relative-speed'||
      data.solIndex!==2||data.localMeanSolarTime!==MARS_SOL_START_LOCAL_TIME||
      !Number.isFinite(data.elapsedHours)||Math.abs(data.elapsedHours-sameSolHours(2))>1e-6||
      data.initialPhaseRadians?.phobos!==0||data.initialPhaseRadians?.deimos!==0||
      data.observer?.latitudeDegrees!==0||data.observer?.longitudeDegrees!==0||data.observer?.horizon!=='flat'||
      !['visible','hidden'].includes(data.prediction)||records.some((r,i)=>{
        const moon=(['phobos','deimos'] as const)[i];
        const actual=sameSolSample(moon,2);
        return !r||r.moon!==moon||!Number.isFinite(r.altitudeDegrees)||
          Math.abs(r.altitudeDegrees-actual.altitude)>1e-6||r.visible!==actual.visible;
      }))return null;
    const predictionLabel=data.prediction==='visible'?'보인다':'지평선 아래';
    return {kind:'education_model',title:'한 솔 뒤, 같은 현지 시각',summary:'화성의 평균 태양일마다 하늘을 표본 관측했다. 데이모스와 화성의 상대적인 공전·자전 속도 때문에 같은 현지 시각의 고도가 달라진다.',unit:'°',
      labels:records.map(r=>MARS_MOONS[r.moon].name+' · 2솔 고도'),values:records.map(r=>r.altitudeDegrees),sourceIds:MARS_MOONS_SOURCES,
      details:[
        {label:'모형 조건',value:'화성 적도 · 원궤도 · 평탄한 지평선 · 0솔 두 위성 천정'},
        {label:'모형 현지 평균 태양시',value:'2솔 '+data.localMeanSolarTime+' · '+data.elapsedHours.toFixed(4)+'시간 경과'},
        {label:'데이모스 예측',value:predictionLabel},
        ...records.map(r=>({label:MARS_MOONS[r.moon].name+' 실제 모형 결과',value:r.altitudeDegrees.toFixed(1)+'° · '+(r.visible?'지평선 위':'지평선 아래')})),
        {label:'이유',value:'데이모스 공전이 화성 자전보다 느려 같은 태양시에도 위치가 달라진다.'},
        {label:'모형 버전',value:data.modelVersion},
      ],scenario:MARS_SAME_SOL_VERSION,marsMoons:data};
  }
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
