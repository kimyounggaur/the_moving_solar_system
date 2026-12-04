import type { InstrumentId } from './types';

export type ClassroomId = 'earth' | 'marsSunset' | 'ioVolcano' | 'titanRain' | 'jupiterMagnetic' | 'sunRotation' | 'venusPhases' | 'mercuryDay' | 'venusDay';
export interface ObservationActivity {
  id: string;
  bodyId: string;
  label: string;
  instrument: InstrumentId;
  featureId: string;
  lesson?: ClassroomId;
}

export const VENUS_DAY_ACTIVITY:ObservationActivity={id:'venus-day',bodyId:'venus',label:'금성의 하루 관측',instrument:'optical',featureId:'venus_day',lesson:'venusDay'};

const activities: readonly Omit<ObservationActivity, 'id'>[] = [
  {bodyId:'sun',label:'태양풍 입자 측정하기',instrument:'particle',featureId:'wind'},
  {bodyId:'mercury',label:'낮과 밤의 열 신호 비교하기',instrument:'thermal',featureId:'day'},
  {bodyId:'venus',label:'구름 아래 산악 단면 보기',instrument:'radar',featureId:'radar'},
  {bodyId:'earth',label:'지구 자기장 측정하기',instrument:'magnetometer',featureId:'mag_equator',lesson:'earth'},
  {bodyId:'moon',label:'충돌구 촬영하기',instrument:'optical',featureId:'crater'},
  {bodyId:'mars',label:'푸른 노을 보기',instrument:'optical',featureId:'spectral',lesson:'marsSunset'},
  {bodyId:'jupiter',label:'이오의 오로라 발자국 찾기',instrument:'magnetometer',featureId:'magnetic',lesson:'jupiterMagnetic'},
  {bodyId:'io',label:'화산 분출 보기',instrument:'optical',featureId:'hotspot',lesson:'ioVolcano'},
  {bodyId:'europa',label:'얼음 균열 관측하기',instrument:'optical',featureId:'fissure'},
  {bodyId:'saturn',label:'고리를 가까이에서 보기',instrument:'optical',featureId:'ring_overview'},
  {bodyId:'enceladus',label:'남극 분출 관측하기',instrument:'optical',featureId:'plume'},
  {bodyId:'uranus',label:'대기의 흡수 무늬 찾기',instrument:'spectrometer',featureId:'spectral'},
  {bodyId:'arrokoth',label:'아로코스 두 방향 촬영하기',instrument:'optical',featureId:'arrokoth_end'},
  {bodyId:'neptune',label:'희미한 고리 촬영하기',instrument:'optical',featureId:'ring_overview'},
  {bodyId:'titan',label:'메테인 빗물길 따라가기',instrument:'optical',featureId:'watershed',lesson:'titanRain'},
];

export function recommendedActivity(bodyId: string): ObservationActivity | null {
  const activity = activities.find(item => item.bodyId === bodyId);
  return activity ? {...activity, id: bodyId + '-recommended'} : null;
}

export const SUN_ROTATION_ACTIVITY: ObservationActivity = {id:'sun-rotation',bodyId:'sun',label:'태양 자전 관측',instrument:'optical',featureId:'rotation',lesson:'sunRotation'};
export const innerLessonActivities: readonly ObservationActivity[] = [
  {id:'venus-phases',bodyId:'venus',label:'지구에서 본 금성',instrument:'optical',featureId:'phases',lesson:'venusPhases'},
  {id:'mercury-day',bodyId:'mercury',label:'수성의 하루',instrument:'optical',featureId:'solar-day',lesson:'mercuryDay'},
];
export function innerLessonActivity(bodyId:string) {
  return innerLessonActivities.find(item=>item.bodyId===bodyId)??null;
}
export function findInnerLessonActivity(bodyId:string,id?:string) {
  return innerLessonActivities.find(item=>item.bodyId===bodyId&&item.id===id)??null;
}
