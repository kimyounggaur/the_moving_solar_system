import { heatSteps, INNER_PLANETS, type PlanetId } from '../inner-planets.js';
import { getFeature } from './catalog';
import { JOURNAL_LABELS as T } from './journal-texts';
import type { Observation } from './types';

export type HeatCardStep = 1 | 2 | 3;

export const INNER_HEAT_TEXT = {
  title:'온도 비교',
  steps:['① 거리만','② 햇빛 반사까지','③ 실제 온도'],
  stepNames:['거리만 따진 온도','햇빛 반사까지 넣은 온도','실제 평균 온도'],
  planets:['수성','금성','지구'],
  range:['밤 −180 °C','낮 430 °C'],
  captions:[
    '태양까지의 거리만 따지면 수성이 가장 뜨겁고, 금성은 54 °C쯤이에요.',
    '금성의 구름은 햇빛의 77%를 되돌려 보내요. 그래서 셋 중 가장 차가워야 해요(−47 °C). 궤도에서 열로 본 금성이 바로 이 온도예요.',
    '실제 금성 표면은 464 °C예요. ②와의 차이 510 °C가 두꺼운 이산화탄소 대기의 온실 효과예요. 지구의 온실 효과는 34 °C예요.',
  ],
  footer:'NSSDC 자료와 식으로 계산한 값 · 교육용 비교',
} as const;

export const kelvinToCelsius = (kelvin:number) => Math.round(kelvin-273.15);

export function heatCardRows(step:HeatCardStep) {
  const planets:PlanetId[]=['mercury','venus','earth'];
  return planets.map(planetId=>{
    const heat=heatSteps(planetId);
    const actualKelvin=step===1?heat.distanceOnlyK:step===2?heat.blackBodyK:heat.meanK;
    const kelvin=Math.round(actualKelvin);
    const nightK=heat.nightK,dayK=heat.dayK;
    return {
      planetId, name:INNER_PLANETS[planetId].name, kelvin, celsius:kelvinToCelsius(actualKelvin), barLength:kelvin/800,
      ...(step===3&&nightK!==null&&dayK!==null?{range:{nightK,dayK,nightC:kelvinToCelsius(nightK),dayC:kelvinToCelsius(dayK)}}:{}),
    };
  });
}

export const INNER_HEAT_MISSION = 'venus-heat' as const;
export const INNER_HEAT_SITES = [
  {siteId:'mercury-day',bodyId:'mercury',featureId:'day',label:'수성 낮면',expectedSignal:.92},
  {siteId:'mercury-night',bodyId:'mercury',featureId:'night',label:'수성 밤면',expectedSignal:.10},
  {siteId:'venus-day',bodyId:'venus',featureId:'day',label:'금성 낮면',expectedSignal:.95},
  {siteId:'venus-night',bodyId:'venus',featureId:'night',label:'금성 밤면',expectedSignal:.95},
] as const;

function validSignal(record:Observation):number|null {
  const m=record.measurement;
  const v=m?.values?.[0],range=m?.range;
  if(m?.scenario!=='thermal-relative-v1'||m.kind!=='education_model'||m.quality!=='valid'||!range||range.length!==2||!range.every(Number.isFinite)||range[0]>=range[1]
    || m.values?.length!==1 || typeof v!=='number'||!Number.isFinite(v)||v<range[0]||v>range[1])return null;
  return v;
}

export function innerPlanetThermalRecord(record:Observation) {
  if(record.instrument!=='thermal'||validSignal(record)===null)return null;
  const feature=getFeature(record.bodyId,record.featureId);
  return INNER_HEAT_SITES.find(site=>record.bodyId===site.bodyId&&feature?.tags.includes(site.featureId))??null;
}

/** Both records need the same relative thermal method, legend, and units. */
export function venusHeatEvidence(a:Observation,b:Observation):string|null {
  const mercury=a.bodyId==='mercury'?a:b,venus=mercury===a?b:a;
  if(mercury.bodyId!=='mercury'||venus.bodyId!=='venus'||mercury.instrument!=='thermal'||venus.instrument!=='thermal'
    ||!getFeature('mercury',mercury.featureId)?.tags.includes('day')||!getFeature('venus',venus.featureId)?.tags.includes('night'))return T.heatPair;
  const m=mercury.measurement,v=venus.measurement;
  const range=m?.range, other=v?.range;
  if(!range||!other||range.length!==2||other.length!==2||!range.every(Number.isFinite)||range[0]>=range[1]
    ||range[0]!==other[0]||range[1]!==other[1]||m.unit!==v.unit)return T.ioRange;
  const low=validSignal(mercury),high=validSignal(venus);
  if(low===null||high===null||high<=low)return T.heatSignal;
  return null;
}

export function innerPlanetThermalEvidence(a:Observation,b:Observation) {
  return venusHeatEvidence(a,b)===null;
}
