import {
  INNER_PLANETS, INNER_PLANETS_MODEL, planetDaySample,
  type PlanetDaySample, type LocalTime,
} from '../inner-planets.js';
import { PLANET_DAY_TEXT } from './planet-day-texts';
import type { Measurement, Observation } from './types';

export type PlanetDayPlanet = 'mercury' | 'venus';
export type PlanetDayFlag = 'A' | 'B' | 'C';

export const PLANET_DAY_CONFIG = {
  mercury: {
    rangeDays: 176, daysPerSecond: 4, steps: [0,44,88,132,176],
    flags: { A:0, B:90, C:-90 }, defaultFlag:'A',
    passage: {from:-8, to:8, daysPerSecond:1},
    sourceIds: ['mercury-rotation', 'mercury-hot-poles', 'nssdc-mercury'],
  },
  venus: {
    rangeDays:117, daysPerSecond:4, steps:[0,29,58,88,117],
    flags:{ A:90 }, defaultFlag:'A',
    sourceIds:['venus-facts','venus-superrotation','nssdc-venus'],
  },
} as const;
export const PLANET_DAY_SCENARIO = 'planet-day-v1';
export type PlanetDayMeasurement = {
  version:1;
  modelVersion:typeof INNER_PLANETS_MODEL;
  planet: PlanetDayPlanet;
  flag: PlanetDayFlag;
  flagLongitudeDeg:number;
  day:number;
  hourAngleDeg:number;
  localTime:LocalTime;
  sunSide:'east'|'west';
  orbits:number;
  rotations:number;
};

export const isDayPlanet = (v:unknown):v is PlanetDayPlanet => v==='mercury'||v==='venus';
export function flagLongitude(planet:PlanetDayPlanet, flag:PlanetDayFlag):number {
  const flags:Partial<Record<PlanetDayFlag,number>> = PLANET_DAY_CONFIG[planet].flags;
  return flags[flag] ?? NaN;
}
export function daySample(planet:PlanetDayPlanet, day:number, flag:PlanetDayFlag='A'):PlanetDaySample {
  return planetDaySample(planet,day,flagLongitude(planet,flag));
}
const safeDt=(dt:number)=>Number.isFinite(dt)?Math.min(.1,Math.max(0,dt)):0;
export function nextPlanetDayStep(planet:PlanetDayPlanet,day:number) {
  return PLANET_DAY_CONFIG[planet].steps.find(n=>n>day+1e-9) ?? 0;
}
export function advancePlanetDay(planet:PlanetDayPlanet, day:number,dtSeconds:number):{day:number;stopped:boolean} {
  const {rangeDays,daysPerSecond}=PLANET_DAY_CONFIG[planet];
  if(day>=rangeDays)return {day:rangeDays,stopped:true};
  const target=nextPlanetDayStep(planet,day);
  const next=day+safeDt(dtSeconds)*daysPerSecond;
  return next>=target-1e-9?{day:target,stopped:true}:{day:next,stopped:false};
}
export function advancePassage(tau:number,dtSeconds:number):{tau:number;stopped:boolean} {
  const next=tau+safeDt(dtSeconds);
  return next>=8-1e-9?{tau:8,stopped:true}:{tau:next,stopped:false};
}

export function orbitPoint(planet:PlanetDayPlanet,day:number) {
  const p=INNER_PLANETS[planet], sample=planetDaySample(planet,day);
  const scale=112/p.a;
  return {cx:150+112*p.dayModelE+scale*sample.x,cy:150-scale*sample.y};
}
export function orbitLayout(planet:PlanetDayPlanet) {
  const p=INNER_PLANETS[planet];
  return {cx:150,cy:150,rx:112,ry:112*Math.sqrt(1-p.dayModelE**2),
    sunX:150+112*p.dayModelE,sunY:150,yearDays:p.yearDays};
}
export function orbitTrace(planet:PlanetDayPlanet,day:number) {
  const duration=Math.min(INNER_PLANETS[planet].yearDays,Math.abs(day));
  return Array.from({length:65},(_,i)=>orbitPoint(planet,(day<0?-1:1)*duration*i/64));
}
export function surfaceAngleDeg(planet:PlanetDayPlanet,day:number,longitude:number) {
  const angle=180+longitude+planetDaySample(planet,day).spinDeg;
  return ((angle%360)+360)%360;
}
export function flagAngleDeg(planet:PlanetDayPlanet,day:number,flag:PlanetDayFlag) {
  return surfaceAngleDeg(planet,day,flagLongitude(planet,flag));
}
export function skyStripSun(sample:PlanetDaySample) {
  const h=sample.hourAngleDeg*Math.PI/180;
  const night=sample.localTime==='night'||sample.localTime==='midnight';
  return {cx:150+120*Math.sin(h),cy:92-(night?14:70)*Math.cos(h),r:5.25*sample.sunDiameterDeg,night};
}
export function passageSun(flag:PlanetDayFlag,sample:PlanetDaySample) {
  return {
    cx:flag==='A'?120+30*sample.hourAngleDeg:60,
    cy:flag==='A'?40:90-30*sample.altitudeDeg,
    r:15*sample.sunDiameterDeg,
  };
}
export function passageTrace(flag:PlanetDayFlag) {
  return Array.from({length:65},(_,i)=>{
    const tau=-8+i*.25,sample=daySample('mercury',tau,flag);
    return {
      cx:flag==='A'?120+30*sample.hourAngleDeg:110+7.5*(tau+8),
      cy:flag==='A'?114-2.5*(tau+8):90-30*sample.altitudeDeg,
    };
  });
}
const t=PLANET_DAY_TEXT;
const side=(sample:PlanetDaySample)=>sample.sunSide==='east'?'동':'서';
export const planetDayStatus=(_planet:PlanetDayPlanet,sample:PlanetDaySample)=>{
  let position:string;
  switch(sample.localTime) {
    case 'noon':position=t.skyNoon;break;
    case 'day':position=sample.rising?t.skyDayRising(side(sample)):t.skyDaySetting(side(sample));break;
    case 'sunrise':case 'sunset':position=t.skyHorizon(side(sample));break;
    default:position=t.skyNight;
  }
  return t.status(sample.day,t.localTimes[sample.localTime],position);
};
export function planetDaySkyDetail(sample:PlanetDaySample) {
  const position=sample.localTime==='noon'?t.detailNoon:sample.localTime==='day'?t.detailDay(side(sample))
    :sample.localTime==='sunrise'||sample.localTime==='sunset'?t.detailHorizon(side(sample)):t.detailNight;
  return t.localTimes[sample.localTime]+' · '+position;
}
export function planetDayStepLabel(planet:PlanetDayPlanet,flag:PlanetDayFlag,day:number) {
  return t.stepLabel(day,t.localTimes[daySample(planet,day,flag).localTime]);
}
export function passageStatus(tau:number,sample:PlanetDaySample) {
  if(Math.abs(tau)<=.05)return t.passagePerihelion;
  const absolute=Math.abs(tau),display=absolute<1?absolute.toFixed(1):Math.round(absolute);
  const stage=sample.retrograde?t.passageReversing:tau<0?t.passageDecelerating:t.passageForward;
  return t.passageMoment(display,tau<0?'전':'뒤',stage);
}
export function planetDayGauge(planet:PlanetDayPlanet,sample:PlanetDaySample) {
  return t[planet].gauge(sample.day,sample.rotations,sample.orbits);
}

export function buildPlanetDayMeasurement(planet:PlanetDayPlanet,day:number,flag:PlanetDayFlag):PlanetDayMeasurement|null {
  if(!isDayPlanet(planet)||!Number.isInteger(day)||day<0||day>PLANET_DAY_CONFIG[planet].rangeDays||!Object.hasOwn(PLANET_DAY_CONFIG[planet].flags,flag))return null;
  const sample=daySample(planet,day,flag);
  return {version:1,modelVersion:INNER_PLANETS_MODEL,planet,flag,flagLongitudeDeg:sample.flagLongitudeDeg,
    day,hourAngleDeg:sample.hourAngleDeg,localTime:sample.localTime,sunSide:sample.sunSide,orbits:sample.orbits,rotations:sample.rotations};
}
export function isPlanetDayMeasurement(value:unknown):value is PlanetDayMeasurement {
  if(typeof value!=='object'||value===null)return false;
  const candidate=value as Partial<PlanetDayMeasurement>;
  if(candidate.version!==1||candidate.modelVersion!==INNER_PLANETS_MODEL||!isDayPlanet(candidate.planet)||typeof candidate.day!=='number'||!candidate.flag)return false;
  const correct=buildPlanetDayMeasurement(candidate.planet,candidate.day,candidate.flag);
  if(!correct||candidate.flagLongitudeDeg!==correct.flagLongitudeDeg||candidate.localTime!==correct.localTime||candidate.sunSide!==correct.sunSide)return false;
  return (['hourAngleDeg','orbits','rotations'] as const).every(key=>typeof candidate[key]==='number'&&Number.isFinite(candidate[key])&&Math.abs(candidate[key]!-correct[key])<=1e-9);
}
export const flagLabel=(flag:PlanetDayFlag)=>t[`flag${flag}`];
export function measurePlanetDay(data:PlanetDayMeasurement):Measurement|null {
  if(!isPlanetDayMeasurement(data))return null;
  const {planet,day,flag}=data,sample=daySample(planet,day,flag),venus=planet==='venus';
  return {title:t[planet].title,kind:'education_model',scenario:PLANET_DAY_SCENARIO,quality:'valid',summary:t.summary,unit:'°',labels:['해의 시간각'],values:[Number(sample.hourAngleDeg.toFixed(1))],
    sourceIds:PLANET_DAY_CONFIG[planet].sourceIds,
    details:[{label:'날짜',value:t[planet].dateDetail(day)},
      {label:'깃발',value:venus?t.venusFlag:flagLabel(flag)},
      {label:'깃발의 하늘',value:planetDaySkyDetail(sample)},
      {label:'공전',value:`${sample.orbits.toFixed(2)}바퀴`},
      {label:'자전',value:`${sample.rotations.toFixed(2)}바퀴${venus?'(거꾸로)':''}`},
      {label:'자료 유형',value:t.material}],
    planetDay:{...data}};
}
export function validPlanetDayRecord(record:Observation):boolean {
  const data=record.measurement?.planetDay;
  return isPlanetDayMeasurement(data)&&record.bodyId===data.planet&&record.featureId==='day'&&record.instrument==='optical'&&
    record.measurement.kind==='education_model'&&record.measurement.scenario===PLANET_DAY_SCENARIO&&record.measurement.quality==='valid';
}

export type PlanetDayGuideKey='guideCompare'|'guideSecond'|'guideSecondVenus'|'guideSecondBack'|'guideNoon'|'guideSunrise'|'guideFind'|'guideFindVenus';
const relevant=(planet:PlanetDayPlanet,flag:PlanetDayFlag,recorded:readonly PlanetDayMeasurement[])=>recorded.filter(r=>isPlanetDayMeasurement(r)&&r.planet===planet&&r.flag===flag);
export function planetDayPairReady(planet:PlanetDayPlanet,flag:PlanetDayFlag,recorded:readonly PlanetDayMeasurement[]) {
  const samples=relevant(planet,flag,recorded);
  return samples.some(a=>samples.some(b=>{
    if(planet==='venus')return a.localTime==='sunrise'&&b.localTime==='sunrise'&&a.sunSide==='west'&&b.sunSide==='west'&&Math.abs(Math.abs(a.day-b.day)-116.752)<=3;
    return a.localTime==='noon'&&b.localTime==='midnight'&&Math.abs(Math.abs(a.day-b.day)-87.969)<=2;
  }));
}
export function planetDayGuideKey({planet,flag,day,recorded}:{planet:PlanetDayPlanet;flag:PlanetDayFlag;day:number;recorded:readonly PlanetDayMeasurement[]}):{key:PlanetDayGuideKey;targetDay?:number} {
  if(planetDayPairReady(planet,flag,recorded))return {key:'guideCompare'};
  const venus=planet==='venus';
  const samples=relevant(planet,flag,recorded);
  const usable=samples.find(r=>venus?r.localTime==='sunrise'&&r.sunSide==='west':r.localTime==='noon'||r.localTime==='midnight');
  if(usable) {
    const targetDay=venus?(usable.day<58?117:0):usable.day+88<=176?usable.day+88:usable.day-88;
    if(targetDay>=usable.day)return {key:venus?'guideSecondVenus':'guideSecond',targetDay};
    return {key:'guideSecondBack',targetDay};
  }
  const localTime=daySample(planet,day,flag).localTime;
  return {key:venus?(localTime==='sunrise'?'guideSunrise':'guideFindVenus'):(localTime==='noon'?'guideNoon':'guideFind')};
}
export function planetDayGuideText(guide:ReturnType<typeof planetDayGuideKey>) {
  const content=t[guide.key];return typeof content==='function'?content(guide.targetDay!):content;
}
