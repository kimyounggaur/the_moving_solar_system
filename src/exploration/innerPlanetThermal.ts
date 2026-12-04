import type { Observation } from './types';

/** Three steps separate an idealized radiative calculation from empirical fact-sheet values. */
export type ThermalPlanetId = 'mercury' | 'venus' | 'earth';
export type TemperatureStage = 0 | 1 | 2;
export const TEMPERATURE_STAGES = [
  { title: '① 거리만', description: '태양까지 거리만 고려한 모형입니다. 반사율은 0, 열은 행성 전체에 고르게 퍼진다고 가정합니다.' },
  { title: '② 햇빛 반사 포함', description: '반사율을 고려한 흑체(유효 복사) 온도입니다. 금성은 햇빛을 약 77% 반사해 가장 차갑게 계산됩니다.' },
  { title: '③ 실제 평균', description: '실제 대표 평균 온도입니다. 금성은 두꺼운 이산화탄소 대기의 온실 효과로 가장 뜨겁고, 대기는 밤 쪽으로 열을 나릅니다.' },
] as const;
export const INNER_PLANET_FACTS = [
  {id:'mercury',label:'수성',distanceAU:.387,bondAlbedo:.068,blackbodyK:440,meanK:440,surfaceRangeK:[93,703] as const},
  {id:'venus',label:'금성',distanceAU:.723,bondAlbedo:.77,blackbodyK:227,meanK:737,surfaceRangeK:null},
  {id:'earth',label:'지구',distanceAU:1,bondAlbedo:.294,blackbodyK:254,meanK:288,surfaceRangeK:null},
] as const;

/** Uniform reradiation, zero greenhouse effect: T = 278.6K × (1−A)^¼/√r. */
export function equilibriumTemperatureK(distanceAU:number, bondAlbedo=0):number|null {
  if (!Number.isFinite(distanceAU)||distanceAU<=0||!Number.isFinite(bondAlbedo)||bondAlbedo<0||bondAlbedo>1)return null;
  return 278.6*Math.pow(1-bondAlbedo,.25)/Math.sqrt(distanceAU);
}
export const kelvinToCelsius=(value:number)=>Math.round(value-273.15);
export function temperatureComparison(stage:TemperatureStage) {
  return INNER_PLANET_FACTS.map(fact=>{
    const distanceOnlyK=Math.round(equilibriumTemperatureK(fact.distanceAU)!);
    const withReflectionK=equilibriumTemperatureK(fact.distanceAU,fact.bondAlbedo)!;
    const greenhouseK=fact.meanK-fact.blackbodyK;
    // Stages 1–2 display the reference fact-sheet rounded values. The simplified formula
    // agrees within 2 K, so the reference is not represented as a sensor reading.
    const temperatureK=[distanceOnlyK,fact.blackbodyK,fact.meanK][stage];
    return {...fact,distanceOnlyK,withReflectionK,greenhouseK,temperatureK,celsius:kelvinToCelsius(temperatureK)};
  });
}

export const INNER_HEAT_MISSION = 'inner-planet-thermal' as const;
export const INNER_HEAT_SITES = [
  {siteId:'mercury-day',bodyId:'mercury',featureId:'day',label:'수성 낮면',expectedSignal:.92},
  {siteId:'mercury-night',bodyId:'mercury',featureId:'night',label:'수성 밤면',expectedSignal:.10},
  {siteId:'venus-day',bodyId:'venus',featureId:'day',label:'금성 낮면',expectedSignal:.95},
  {siteId:'venus-night',bodyId:'venus',featureId:'night',label:'금성 밤면',expectedSignal:.95},
] as const;

/** Existing flight thermal records and new Venus records deliberately share the same measurement method and scale. */
export function innerPlanetThermalRecord(record:Observation) {
  const target=INNER_HEAT_SITES.find(site=>record.bodyId===site.bodyId&&record.featureId===site.featureId);
  const m=record.measurement;
  if(!target||record.instrument!=='thermal'||m?.scenario!=='thermal-relative-v1'||m.kind!=='education_model'||m.quality!=='valid'||m.unit!=='상대 열 신호'
    ||m.range?.length!==2||m.range[0]!==0||m.range[1]!==1||m.values?.length!==1)return null;
  const value=m.values[0];
  if(typeof value!=='number'||!Number.isFinite(value)||Math.abs(value-target.expectedSignal)>1e-4)return null;
  return target;
}
export function innerPlanetThermalEvidence(a:Observation,b:Observation):boolean {
  const sites=[innerPlanetThermalRecord(a)?.siteId,innerPlanetThermalRecord(b)?.siteId];
  return sites.includes('mercury-day')&&sites.includes('venus-night');
}
