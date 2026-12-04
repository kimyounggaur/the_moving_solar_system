import { describe, expect, it } from 'vitest';
import { AU_KM, earthViewKeyDays, earthViewSample } from '../inner-planets.js';
import { PHASE_STEPS, advancePhaseDay, nextPhaseStep, litPath, orbitPoint, telescopeDisc, horizonPoint, buildVenusPhasesMeasurement, isVenusPhasesMeasurement, measureVenusPhases, formatKm, phaseShapeName, phaseGuideKey, phasePairReady, phaseStatus, phaseSpoken, venusPhasesOf, venusPhasesEvidence, venusPhasesBestPair, VENUS_PHASES_SOURCE_IDS, VENUS_PHASE_CONDITIONS, VENUS_PHASE_RATIO, VENUS_PHASE_PAIR } from './venusPhases';
import { VENUS_PHASES_TEXT as P } from './inner-lesson-texts';
import { DEFAULT_SETTINGS } from './catalog';
import type { Observation } from './types';

const d=(day:number)=>buildVenusPhasesMeasurement(day)!;
const row=(day:number,id=String(day)):Observation=>({id, bodyId:'venus',featureId:'day',instrument:'optical',measurement:measureVenusPhases(d(day))!, evidenceIds:[...VENUS_PHASES_SOURCE_IDS],createdAt:'2026-12-04T00:00:00.000Z',settings:DEFAULT_SETTINGS,world:{} as Observation['world']});

describe('Venus phases design values and playback',()=>{
 it('reconciles reference steps with analytic key days',()=>{
   const v=earthViewKeyDays('venus'), m=earthViewKeyDays('mercury');
   expect(PHASE_STEPS.venus).toEqual([0,v.greatestEast,v.brightestEast!,v.inferior,v.brightestWest!,v.greatestWest,v.periodDays].map(Math.round));
   expect(PHASE_STEPS.mercury).toEqual([0,m.greatestEast,m.inferior,m.greatestWest,m.periodDays].map(Math.round));
 });
 it('stops exactly at the next scene at 30/60/120 Hz, clamps long stalls, restarts on explicit step',()=>{
   for(const hz of [30,60,120]) {
     let advanced={day:0,stopped:false}, frames=0;
     while(!advanced.stopped&&frames++<30*hz)advanced=advancePhaseDay('venus',advanced.day,1/hz);
     expect(advanced).toEqual({day:221,stopped:true}); expect(frames/hz).toBeCloseTo(22.1,1);
   }
   expect(advancePhaseDay('venus',0,5)).toEqual({day:1,stopped:false});
   expect(advancePhaseDay('venus',220.95,1/60)).toEqual({day:221,stopped:true});
   expect(advancePhaseDay('venus',221,.05)).toEqual({day:221.5,stopped:false});
   expect(advancePhaseDay('venus',584,1/60)).toEqual({day:584,stopped:true});
   expect(advancePhaseDay('mercury',0,.1)).toEqual({day:.2,stopped:false});
   expect(nextPhaseStep('venus',584)).toBe(0); expect(nextPhaseStep('mercury',36)).toBe(58);
 });
 it('renders a physically correct bright area and phase flip at a fixed scale',()=>{
   expect(litPath(10,0)).toBe('M 0 -10 A 10 10 0 0 1 0 10 A 10 10 0 0 1 0 -10 Z');
   expect(litPath(10,180)).toBe('M 0 -10 A 10 10 0 0 1 0 10 A 10 10 0 0 0 0 -10 Z');
   for(const angle of [0,36.3,89.9,118.2,138.3,180]){
     const parts=litPath(10,angle).split(' '); const rx=Number(parts[12]), sign=Number(parts[16])===1?1:-1;
     expect((.5+sign*rx/20)).toBeCloseTo((1+Math.cos(angle*Math.PI/180))/2,9);
   }
   const orbits=[['venus',0,150,54.5],['venus',221,84,219],['venus',363,216.1,218.9],['mercury',36,102.6,169]] as const;
   for(const [p,day,x,y] of orbits){const pt=orbitPoint(p,day);expect(Math.abs(pt.cx-x)).toBeLessThan(.11);expect(Math.abs(pt.cy-y)).toBeLessThan(.11);}
   for(const [p,day,r,flip] of [['venus',221,24.13,false],['venus',363,24.1,true],['venus',292,60.32,true],['venus',0,9.68,false],['mercury',36,28.99,false]] as const){
     const result=telescopeDisc(p,earthViewSample(p,day)); expect(Math.abs(result.r-r)).toBeLessThan(.06); if(day!==292)expect(result.flip).toBe(flip);
   }
   expect(horizonPoint(earthViewSample('venus',221)).cy).toBeCloseTo(16.8,1);
   expect(horizonPoint(earthViewSample('venus',292)).dim).toBe(true);
 });
});
describe('Venus phases date validation and record envelope',()=>{
 it('rejects hidden, fractional or out of range dates and tampered measurements',()=>{
   expect(d(221).apparition).toBe('evening');expect(d(363).apparition).toBe('morning');
   expect(isVenusPhasesMeasurement(d(221))).toBe(true);
   expect(isVenusPhasesMeasurement({...d(221),diameterArcsec:d(221).diameterArcsec+.001})).toBe(false);
   expect(isVenusPhasesMeasurement({...d(221),distanceAU:NaN})).toBe(false);
   for(const day of [0,20,292,584,221.5,-1,600,Infinity])expect(buildVenusPhasesMeasurement(day)).toBeNull();
   expect(buildVenusPhasesMeasurement(39)).not.toBeNull();expect(buildVenusPhasesMeasurement(285)).not.toBeNull();
   expect(buildVenusPhasesMeasurement(299)).not.toBeNull();expect(buildVenusPhasesMeasurement(545)).not.toBeNull();
 });
 it('preserves the full precision and prints exactly the model record text',()=>{
   const data=d(221), m=measureVenusPhases(data)!;
   expect(m).toMatchObject({title:'지구에서 본 금성',kind:'education_model',scenario:'venus-phases-v1',quality:'valid',unit:'″',labels:['보이는 크기'],values:[24.1],sourceIds:[...VENUS_PHASES_SOURCE_IDS],venusPhases:data});
   expect(m.venusPhases).not.toBe(data);
   const values=m.details?.map(x=>x.value);
   for(const value of ['해 뒤쪽을 지난 뒤 221일','1억 340만 km','24.1″','50%','동쪽 46.3°','해 진 뒤 서쪽 하늘','교육용 원 궤도 모형'])expect(values).toContain(value);
   expect(measureVenusPhases({...data,day:292})).toBeNull();
 });
 it('formats large Korean distances and all shape thresholds',()=>{
   for(const [day,value] of [[0,'2억 5,780만 km'],[221,'1억 340만 km'],[256,'6,410만 km'],[292,'4,140만 km']] as const)expect(formatKm(earthViewSample('venus',day).distanceAU*AU_KM)).toBe(value);
   expect(formatKm(100000000)).toBe('1억 km');
   for(const [v,shape] of [[.97,'둥근 모양'],[.903,'볼록한 모양'],[.55,'볼록한 모양'],[.5007,'반달 모양'],[.45,'반달 모양'],[.2634,'초승달 모양'],[.03,'초승달 모양'],[.02,'아주 가는 모양']] as const)expect(phaseShapeName(v)).toBe(shape);
 });
 it('provides deterministic scene, announcement and guidance text',()=>{
   expect(phaseStatus(earthViewSample('venus',221))).toBe('221일째 · 해에서 가장 멀리 벌어짐 · 해 진 뒤 서쪽 하늘');
   expect(phaseStatus(earthViewSample('venus',100))).toBe('100일째 · 볼록한 모양 · 해 진 뒤 서쪽 하늘');
   expect(phaseStatus(earthViewSample('venus',292))).toBe('292일째 · 해 앞쪽 · 해에 가까워 보이지 않아요');
   expect(phaseSpoken(earthViewSample('venus',221))).toBe('221일째. 금성이 해에서 가장 멀리 벌어졌어요. 반달 모양이고 보이는 크기는 24.1각초, 밝은 부분은 50퍼센트예요.');
   expect(phaseSpoken(earthViewSample('venus',100))).toBe('100일째. 볼록한 모양이고 보이는 크기는 11.2각초, 밝은 부분은 90퍼센트예요.');
   expect(phaseSpoken(earthViewSample('venus',292))).toBe('292일째. 금성이 해 앞쪽을 지나고 있어요. 해에 가까워 보이지 않아요.');
   const cases=[['venus',0,[],'guideStart'],['venus',221,[],'guideFirst'],['venus',292,[],'guideHidden'],['venus',100,[],'guideStart'],['venus',256,[221],'guideSecond'],['venus',100,[256],'guideSecond'],['venus',100,[257],'guideSecondFar'],['venus',100,[221,230],'guideSecond'],['venus',100,[221,271],'guideCompare'],['mercury',36,[],'guideMercury']] as const;
   for(const [planet,day,recorded,expected] of cases)expect(phaseGuideKey({planet,day,recorded:recorded.map(d)})).toBe(expected);
   expect(P.guideFirst).toBe('금성이 해에서 가장 멀리 벌어졌어요. 이 모습을 기록해 보세요.');
   expect(P.safety).toBe('해 근처를 망원경이나 쌍안경으로 보지 마세요. 금성은 해가 진 뒤나 뜨기 전에 찾아요.');
 });
 it('qualifies arbitrary distinct visible days by 1.5 angular-diameter ratio',()=>{
   expect(phasePairReady([d(221),d(271)])).toBe(true);expect(phasePairReady([d(221),d(256)])).toBe(true);
   expect(phasePairReady([d(221),d(230)])).toBe(false);expect(phasePairReady([d(221)])).toBe(false);
   expect(venusPhasesEvidence(row(221),row(271))).toBeNull();expect(venusPhasesEvidence(row(221),row(256))).toBeNull();
   expect(venusPhasesEvidence(row(221),row(230))).toBe(VENUS_PHASE_RATIO);
   expect(venusPhasesEvidence(row(221,'a'),row(221,'b'))).toBe(VENUS_PHASE_PAIR);
   expect(venusPhasesEvidence(row(221),{...row(271),bodyId:'mars'})).toBe(VENUS_PHASE_CONDITIONS);
   expect(venusPhasesEvidence(row(221),{...row(271),instrument:'radar'})).toBe(VENUS_PHASE_CONDITIONS);
   expect(venusPhasesEvidence(row(221),{...row(271),measurement:{...row(271).measurement,venusPhases:{...d(271),diameterArcsec:1}}})).toBe(VENUS_PHASE_CONDITIONS);
   expect(venusPhasesOf(row(221))).toEqual(d(221));
   expect(venusPhasesBestPair([row(271),row(256),row(221)])).toEqual(['221','271']);
   expect(venusPhasesBestPair([row(221),row(230)])).toBeNull();
 });
});
