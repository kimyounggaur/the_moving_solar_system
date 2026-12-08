import scene from './deimos-lighting-scene.json';
import type { Measurement, Observation } from './types';
import { isSessionObservation } from './journal';

export const DEIMOS_LIGHTING_SCENE = scene;
export const DEIMOS_LIGHTING_VERSION = scene.version;
export const DEIMOS_LIGHTING_SOURCES = ['deimos-pds','deimos-voltaire','deimos-hirise'] as const;
export const DEIMOS_LIGHTING_PRODUCTS = ['ESP_012065_9000','ESP_012068_9000'] as const;
export const DEIMOS_LIGHTING_REFERENCE = scene.candidates.find(candidate=>candidate.reference)!;
export type LightSide = 'A'|'B';
export type TerrainPoint = readonly [number,number];
export type TerrainChoice = {
  terrainId:string;
  point:TerrainPoint;
  method:'image'|'named';
  toleranceUV:number;
};
export const DEIMOS_LIGHTING_REASONS = {
  outline:'충돌구 테두리의 위치와 모양이 같고, 밝은 면과 그림자 방향만 바뀌었어요.',
  brightness:'두 화면의 가장 밝은 곳은 언제나 같은 지형점이에요.',
  changed:'빛이 바뀌면서 충돌구가 실제로 다른 위치로 이동했어요.',
} as const;
export type LightingReason = keyof typeof DEIMOS_LIGHTING_REASONS;
export type DeimosLightingMeasurement = {
  kind:'same-terrain-lighting';
  modelVersion:string;
  nativeShapeVersion:string;
  terrainId:string;
  bodyFixedKm:readonly number[];
  checkedLights:readonly ['A','B'];
  selectionA:TerrainChoice;
  selectionB:TerrainChoice;
  matched:true;
  attemptsB:number;
  reason:'outline';
  actualComparisonOpened:true;
  productIds:readonly string[];
  originalRecordId?:string;
};

export function matchLightingTerrain(point:TerrainPoint,toleranceUV=0) {
  if(point.some(value=>!Number.isFinite(value)||value<0||value>1))return null;
  const tolerance=Math.max(0,Math.min(.08,Number.isFinite(toleranceUV)?toleranceUV:0));
  return scene.candidates.map(candidate=>({
    candidate,
    distance:Math.hypot(point[0]-candidate.screenUV[0],point[1]-candidate.screenUV[1]),
  })).filter(item=>item.distance<=item.candidate.radiusUV+tolerance)
    .sort((a,b)=>a.distance-b.distance)[0]?.candidate??null;
}
export function namedLightingChoice(terrainId:string):TerrainChoice|null {
  const candidate=scene.candidates.find(item=>item.id===terrainId);
  return candidate ? {terrainId,point:[candidate.screenUV[0],candidate.screenUV[1]],method:'named',toleranceUV:0} : null;
}
export function imageLightingChoice(point:TerrainPoint,displayWidth:number):TerrainChoice|null {
  const toleranceUV=Math.min(.08,14/Math.max(1,displayWidth));
  const terrain=matchLightingTerrain(point,toleranceUV);
  return terrain?{terrainId:terrain.id,point,method:'image',toleranceUV}:null;
}
export function validLightingChoice(choice:TerrainChoice) {
  return choice?.terrainId===DEIMOS_LIGHTING_REFERENCE.id && Array.isArray(choice.point) && choice.point.length===2
    && (choice.method==='image'||choice.method==='named') && Number.isFinite(choice.toleranceUV) && choice.toleranceUV>=0&&choice.toleranceUV<=.08
    && matchLightingTerrain(choice.point,choice.toleranceUV)?.id===choice.terrainId;
}
export function deimosLightingMeasurement(data:DeimosLightingMeasurement):Measurement|null {
  if(data?.kind!=='same-terrain-lighting'||data.modelVersion!==scene.version||data.nativeShapeVersion!==scene.nativeShapeVersion
      ||data.terrainId!==DEIMOS_LIGHTING_REFERENCE.id||!Array.isArray(data.bodyFixedKm)
      ||data.bodyFixedKm.length!==3||data.bodyFixedKm.some((v,i)=>!Number.isFinite(v)||Math.abs(v-DEIMOS_LIGHTING_REFERENCE.bodyFixedKm[i])>1e-6)
      ||data.checkedLights?.join(',')!=='A,B'||!data.matched||!validLightingChoice(data.selectionA)||!validLightingChoice(data.selectionB)
      ||!Number.isSafeInteger(data.attemptsB)||data.attemptsB<1||data.reason!=='outline'||!data.actualComparisonOpened
      ||data.productIds?.join(',')!==DEIMOS_LIGHTING_PRODUCTS.join(',')) return null;
  const xy=(choice:TerrainChoice)=>choice.point.map(v=>(v*100).toFixed(1)+'%').join(', ');
  return {
    title:'같은 지형, 다른 빛', kind:'education_model', scenario:'deimos-lighting',
    summary:'카메라와 지형을 고정한 교육용 비교에서 두 조명으로 같은 충돌구를 찾았어요. 실제 HiRISE 사진은 조명 변화의 사례이며 정밀 대응 점수는 모형에서만 계산합니다.',
    unit:'', labels:[], values:[], sourceIds:DEIMOS_LIGHTING_SOURCES,
    details:[
      {label:'지형',value:'볼테르 지역의 설명용 충돌구 · '+data.terrainId},
      {label:'모형 지형 좌표',value:data.bodyFixedKm.map(v=>v.toFixed(4)).join(', ')+' km (body-fixed XYZ)'},
      {label:'조명 A / B',value:'확인 / 확인'},
      {label:'A 선택 위치',value:xy(data.selectionA)},
      {label:'B 선택 위치',value:xy(data.selectionB)},
      {label:'같은 지형 찾기',value:'성공 · B 시도 '+data.attemptsB+'회'},
      {label:'관측 근거',value:DEIMOS_LIGHTING_REASONS[data.reason]},
      {label:'모형 버전',value:data.modelVersion},
      {label:'실제 관측 제품',value:data.productIds.join(' / ')},
      {label:'참고 비행 사진',value:data.originalRecordId?'별도로 저장한 원본 사진 · '+data.originalRecordId:'대표 지형으로 시작'},
    ],
    deimosLighting:data,
  };
}

/** Keep an original flight photograph separate; never use a lesson render as a capture. */
export function latestDeimosFlightPhoto(records:readonly Observation[],preferredRecordId?:string) {
  const photos=records.filter(record=>record.bodyId==='deimos'&&record.featureId==='mars-limb'&&record.instrument==='optical'
      &&record.world?.viewKind!=='fixed'&&record.measurement?.scenario==='deimos-mars-limb-v1'
      &&record.measurement?.quality==='valid'&&!!record.photo?.size&&!isSessionObservation(record.id))
    .sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  return photos.find(record=>record.id===preferredRecordId)??photos[0]??null;
}
