import type { InstrumentId } from './types';
import { MARS_SEASONS_TEXT } from './mars-seasons-texts';

export type ClassroomId = 'venusProbe' | 'earth' | 'moonPhases' | 'marsSunset' | 'marsSeasons' | 'marsMoons' | 'phobosTransit' | 'deimosLighting' | 'deimosSameSol' | 'ioVolcano' | 'titanRain' | 'jupiterMagnetic';
export interface ObservationActivity {
  id: string;
  bodyId: string;
  label: string;
  instrument: InstrumentId;
  featureId: string;
  lesson?: ClassroomId;
}

const activities: readonly Omit<ObservationActivity, 'id'>[] = [
  {bodyId:'sun',label:'태양풍 입자 측정하기',instrument:'particle',featureId:'wind'},
  {bodyId:'mercury',label:'낮과 밤의 열 신호 비교하기',instrument:'thermal',featureId:'day'},
  {bodyId:'venus',label:'샛별호 보내기',lesson:'venusProbe',instrument:'radar',featureId:'radar'},
  {bodyId:'earth',label:'지구 자기장 측정하기',instrument:'magnetometer',featureId:'mag_equator',lesson:'earth'},
  {bodyId:'moon',label:'달의 모양이 바뀌는 까닭 보기',instrument:'optical',featureId:'day',lesson:'moonPhases'},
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

/** Additional classroom lessons, shown alongside the representative activity. */
export function otherLessons(bodyId: string): ObservationActivity[] {
  if(bodyId==='venus') return [{id:'venus-profile',bodyId,label:'구름 아래 산악 단면 보기',instrument:'radar',featureId:'radar'}];
  return bodyId==='mars' ? [
    {id:'mars-seasons',bodyId:'mars',label:MARS_SEASONS_TEXT.entry,instrument:'optical',featureId:'spectral',lesson:'marsSeasons'},
    {id:'mars-moons',bodyId:'mars',label:'포보스는 왜 서쪽에서 뜰까?',instrument:'optical',featureId:'spectral',lesson:'marsMoons'},
    {id:'phobos-transit',bodyId:'mars',label:'태양 앞을 지나는 포보스',instrument:'optical',featureId:'spectral',lesson:'phobosTransit'},
    {id:'deimos-lighting',bodyId:'mars',label:'같은 지형, 다른 빛',instrument:'optical',featureId:'spectral',lesson:'deimosLighting'},
    {id:'deimos-same-sol',bodyId:'mars',label:'한 솔 뒤, 같은 현지 시각',instrument:'optical',featureId:'spectral',lesson:'deimosSameSol'},
  ] : [];
}
