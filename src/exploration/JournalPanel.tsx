import {sunRotationOf,orderedSunRotationRecords,suggestedSunRotationRecords} from './sunRotationComparison';
import {sampleSolarRotation,formatSolarRotation,formatSolarRotationDay} from '../solar-rotation.js';
import React from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BODY_BY_ID, getFeature, SOURCES } from './catalog';
import { JOURNAL_LABELS as T } from './journal-texts';
import { isSessionConclusion, isSessionObservation, journalReadUnavailable, linkObservationSource, listConclusions, retryObservation, saveConclusion, updateObservationNote } from './journal';
import type { MissionConclusion } from './journal';
import { MISSIONS, missionEvidence, validateMission } from './missions';
import { isMagneticMission, magneticObservationAction, orderedMagneticRecords, suggestedMagneticRecords } from './earthMagneticComparison';
import type { BoundaryRegion, MissionId, Observation, PressureLevel, SourceCard } from './types';
import { isMarsSunsetMeasurement } from './marsSunset';
import { isIoVolcanoMeasurement } from './ioVolcano';
import { TITAN_POINTS } from './titanRain';
import { orderedTitanRecords, suggestedTitanRecords, titanRainOf, titanHasCompositionSource, validTitanRecord } from './titanRainComparison';
import { jupiterLonLatToVector, jupiterOval, projectJupiterNorth, JUPITER_HUBBLE_SOURCE_ID, type JupiterUV } from './jupiterMagnetic';
import { jupiterMagneticOf, jupiterHasHubbleSource, orderedJupiterRecords, suggestedJupiterRecords } from './jupiterMagneticComparison';
import { validVenusPhaseRecord, sampleVenusPhases } from './venusPhases';
import { validMercuryDayRecord, sampleMercuryDay } from './mercuryDay';
import { PhaseDisk } from './InnerPlanetLessonPanel';
import { InnerPlanetThermalCard } from './InnerPlanetThermalCard';
import { innerPlanetThermalRecord } from './innerPlanetThermal';
import './journal.css';
import { venusDayRecordPair, validVenusDayRecord } from './venusDay';

type Observe = (mission: MissionId, siteId: string, pressure?: PressureLevel, comparisonId?: string, reference?: Observation, phase?: 'A'|'B') => void;
type Props = { records: Observation[]; onClose: () => void; onSaveNote?: (id: string, note: string) => void | Promise<void>; onReload: () => void | Promise<void>;
  initialMission?: MissionId | null; initialRecordId?:string; comparisonId?:string; onObserve?: Observe;
  returnLabel?: string; onReturnToActivity?: () => void; onStartObservation?: () => void;
  activeActivity?: { bodyId:string; comparisonId?:string; phase?:'A'|'B' } };

type MissionDraft = { picked:string[]; answer:number|null; explanation:string };
// Text not yet submitted stays in this tab when a student briefly returns to the scene.
const missionDrafts = new Map<string, MissionDraft>();
const noteDrafts = new Map<string, string>();


function innerMissionOf(record:Observation):'venus-phases'|'mercury-day'|undefined {
  return validVenusPhaseRecord(record)?'venus-phases':validMercuryDayRecord(record)?'mercury-day':undefined;
}
function innerRecordData(record:Observation){
  return validVenusPhaseRecord(record)?record.measurement.venusPhases:validMercuryDayRecord(record)?record.measurement.mercuryDay:undefined;
}
function innerNextPhase(record:Observation,records:Observation[]){
  const data=innerRecordData(record);
  if(!data)return undefined;
  const other=data.phaseId==='A'?'B':'A';
  return records.some(r=>innerMissionOf(r)===innerMissionOf(record)&&innerRecordData(r)?.comparisonId===data.comparisonId&&innerRecordData(r)?.phaseId===other)?undefined:other;
}
function suggestedInnerRecords(records:Observation[],id:MissionId,group?:string):string[] {
  const matching=records.filter(r=>innerMissionOf(r)===id&&(!group||innerRecordData(r)?.comparisonId===group));
  if(!matching.length)return [];
  const comparison=group??innerRecordData(matching[0])?.comparisonId;
  return matching.filter(r=>innerRecordData(r)?.comparisonId===comparison).slice(0,2).map(r=>r.id);
}
function InnerPlanetCard({record}:{record:Observation}) {
  const data=innerRecordData(record);
  if(!data)return null;
  if(innerMissionOf(record)==='venus-phases'){
    const s=sampleVenusPhases(data.day);
    return <section className="magnetic-card-data" aria-label="금성 위상 관측" data-testid={'journal-venus-phases-'+data.phaseId}>
      <strong>금성 · {data.day.toFixed(1)}일 · 위치 {data.phaseId}</strong>
      <div style={{maxWidth:120}}><PhaseDisk illuminated={s.illuminated} diameter={s.angularDiameter} elongation={s.elongation}/></div>
      <small>겉보기 지름 {s.angularDiameter.toFixed(1)}″ · 밝은 부분 {(s.illuminated*100).toFixed(1)}%</small>
      <small>교육용 원 궤도 모형 · 묶음 {data.comparisonId.slice(-8)}</small>
    </section>;
  }
  const s=sampleMercuryDay(data.day,0);
  return <section className="magnetic-card-data" aria-label="수성 깃발 관측" data-testid={'journal-mercury-day-'+data.phaseId}>
    <strong>수성 · {data.day.toFixed(1)}일 · 위치 {data.phaseId}</strong><small>경도 0° · 태양 고도 {s.altitude.toFixed(1)}° ({s.altitude>0?'한낮':'한밤'})</small>
    <small>자전 {s.spins.toFixed(2)}바퀴 · 공전 {s.orbits.toFixed(2)}바퀴</small><small>교육용 타원 궤도 모형 · 묶음 {data.comparisonId.slice(-8)}</small>
  </section>;
}

function missingPhase(record:Observation, records:Observation[]) {
  const jupiter=jupiterMagneticOf(record);
  if (!jupiter) return undefined;
  const phase = jupiter.phaseId==='A'?'B':'A';
  const hasOther = records.some(item=>{
    const other=jupiterMagneticOf(item);
    return other?.comparisonId===jupiter.comparisonId && other.phaseId===phase;
  });
  return hasOther?undefined:phase;
}

function missingSunPhase(record:Observation,records:readonly Observation[]){
  const data=sunRotationOf(record);
  if(!data)return undefined;
  const phase=data.phaseId==='A'?'B':'A';
  return records.some(r=>{const other=sunRotationOf(r);return other?.comparisonId===data.comparisonId&&other.phaseId===phase;})?undefined:phase;
}
function missingTitanChannel(record:Observation, records:Observation[]) {
  if (!validTitanRecord(record)) return undefined;
  const data=record.measurement.titanRain;
  const channel = data.channel==='optical'?'radar':'optical';
  return records.some(item=>validTitanRecord(item) && item.measurement.titanRain.comparisonId===data.comparisonId
    && item.measurement.titanRain.channel===channel)?undefined:channel;
}

type FollowUp = {label:string; siteId:string; reference?:Observation; detailId?:string};
function nextMissionObservation(id:MissionId, selected:Observation[], reason:string):FollowUp | undefined {
  const sourceAction = (record:Observation|undefined, sourceId:string, label:string) => record?.measurement?.sourceIds?.includes(sourceId)
    && !record.evidenceIds?.includes(sourceId) ? {label,siteId:record.featureId??'',detailId:record.id} : undefined;
  switch(id) {
    case 'venus-day': return {siteId:'venus_day',label:'금성의 하루 관측 이어하기',reference:selected.find(validVenusDayRecord)};
    case 'arrokoth-shape': return selected.some(r=>r.measurement.arrokoth?.view==='end')?{siteId:'arrokoth_side',label:'아로코스 옆에서 촬영'}:{siteId:'arrokoth_end',label:'아로코스 끝에서 촬영'};
    case 'rings': {
      const photos=selected.filter(r=>r.bodyId==='saturn' && r.instrument==='optical' && r.photo?.size);
      if (reason===T.ringSource) return sourceAction(photos[0],'saturn-rings','물얼음 구성 자료 연결하기');
      return photos.some(r=>r.featureId==='ring_overview') ?
        {siteId:'ring_particle',label:'고리 입자 촬영하기'}:{siteId:'ring_overview',label:'고리 전체 촬영하기'};
    }
    case 'magnetosphere': {
      const day=selected.find(r=>r.bodyId==='earth' && r.instrument==='magnetometer' && r.settings?.globalField && r.measurement?.boundarySide==='day');
      return day?{siteId:'night',label:'같은 배율로 밤 쪽 관측',reference:day}:{siteId:'day',label:'낮 쪽 자기권 경계 관측'};
    }
    case 'io': {
      const hotspot=selected.find(r=>r.bodyId==='io' && r.instrument==='thermal' && r.featureId==='hotspot');
      return hotspot?{siteId:'control',label:'같은 범례로 주변 지형 측정',reference:hotspot}:{siteId:'hotspot',label:'화산 열점 측정하기'};
    }
    case 'ice': {
      const enceladus=selected.find(r=>r.bodyId==='enceladus' && r.measurement?.sourceIds?.includes('enceladus-cassini'));
      const europa=selected.find(r=>r.bodyId==='europa' && r.measurement?.sourceIds?.includes('europa-vapor'));
      if(enceladus && europa) return sourceAction(enceladus,'enceladus-cassini','카시니 분출 자료 연결하기')
        ?? sourceAction(europa,'europa-vapor','유로파 수증기 자료 연결하기');
      return enceladus?{siteId:'fissure',label:'유로파 얼음 균열 관측하기'}:{siteId:'plume',label:'엔셀라두스 남극 분출 관측하기'};
    }
    case 'gravity': {
      const earth=selected.find(r=>r.bodyId==='earth' && r.instrument==='gravity' && r.measurement?.experiment?.height);
      const moon=selected.find(r=>r.bodyId==='moon' && r.instrument==='gravity' && r.measurement?.experiment?.height);
      return earth?{siteId:'moon',label:'같은 높이로 달에서 물체 놓기',reference:earth}:
        {siteId:'earth',label:moon?'같은 높이로 지구에서 물체 놓기':'지구에서 물체 놓기',reference:moon};
    }
  }
}

function ioVolcanoOf(record:Observation) {
  const data=record.measurement?.ioVolcano;
  return record.bodyId==='io'&&record.instrument==='thermal'&&isIoVolcanoMeasurement(data)&&data.featureId===record.featureId?data:null;
}
function featureName(record: Observation) {
  const inner=innerRecordData(record);
  if(inner)return (innerMissionOf(record)==='venus-phases'?'금성 위상':'수성의 하루')+' · '+inner.day.toFixed(1)+'일 · '+inner.phaseId;
  if(validVenusDayRecord(record))return '하루 비교 · '+(record.measurement.venusDay?.phaseId==='A'?'해돋이':'다음 해돋이');
  if(record.bodyId==='arrokoth'&&record.measurement.arrokoth)return (record.measurement.arrokoth.view==='end'?'끝에서 촬영':'옆에서 촬영')+' · '+(record.measurement.arrokoth.captureMode==='webgl'?'3D 모형 촬영':'고정 관측점 · 모형 이미지');
  const solar=sunRotationOf(record);
  if(solar)return '자전 관측 · '+(solar.phaseId==='A'?'처음':'적도 한 바퀴 뒤');
  const jupiter=jupiterMagneticOf(record);
  if(jupiter)return '북극 자외선 재현 · 위치 '+jupiter.phaseId;
  if(isJupiterClassroomRecord(record))return '북극 자외선 재현 · 저장된 장면';
  const titan=titanRainOf(record);
  if(titan)return titan.channel==='optical'?'유역 비교 · 광학 경로':'유역 비교 · 레이더';
  if(isMarsSunsetMeasurement(record.measurement?.marsSunset))return "푸른 노을 · 지구 비교";
  if (record.measurement?.earthMagnetic && record.measurement.earthMagnetic.siteId===null) return '자유 관측';
  return getFeature(record.bodyId, record.featureId)?.name ?? record.featureId ?? T.dataUnknown;
}
function place(record: Observation) {
  return [BODY_BY_ID[record.bodyId]?.name ?? (record.bodyId==='arrokoth'?'아로코스':record.bodyId), featureName(record)].join(' · ');
}
function isJupiterClassroomRecord(record: Observation) {
  return record.bodyId==='jupiter'&&record.measurement?.jupiterMagnetic!==undefined;
}
function instrumentName(record: Observation) {
  return isJupiterClassroomRecord(record)?'북극 자외선 재현':T.instrumentNames[record.instrument]??T.dataUnknown;
}
function date(value: string | undefined) {
  if (!value) return T.dataUnknown;
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? d.toLocaleString('ko-KR') : T.dataUnknown;
}

function Photo({ record }: { record: Observation }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!record.photo?.size || !ref.current) return;
    const url = URL.createObjectURL(record.photo);
    ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [record.photo]);
  return record.photo?.size
    // Blob photographs are local, keep their object URL alive only while displayed.
    ? <img ref={ref} className="journal-photo" alt={place(record)} />
    : <span className="journal-missing">{T.noPhoto}</span>;
}

const regionNames: Record<BoundaryRegion,string> = {inside:'경계 안쪽',edge:'경계 부근',outside:'경계 바깥쪽'};
function fixed(value: number, places:number) {
  return Number.isFinite(value) ? (Math.abs(value)<.5*10**(-places)?0:value).toFixed(places) : T.dataUnknown;
}

function MagneticCard({record}:{record:Observation}) {
  const m=record.measurement?.earthMagnetic;
  if (!m || !Number.isFinite(m.radiusRE)) return null;
  if (m.experiment==='inclination') {
    const theta=m.inclinationDeg*Math.PI/180;
    if (!Number.isFinite(theta)) return null;
    const dx=46*Math.cos(theta), dy=46*Math.sin(theta);
    const endX=80+dx,endY=68+dy;
    const backX=endX-8*Math.cos(theta),backY=endY-8*Math.sin(theta);
    const title=m.siteId==='mag_north'?'북반구 고위도':m.siteId==='mag_equator'?'자기 적도':'자유 관측';
    return <div className="magnetic-card-data" data-testid={'magnetic-card-'+(m.siteId??'free')}>
      <svg viewBox="0 0 160 126" aria-label={title+'의 현지 수평과 바늘'}>
        <line x1="18" x2="142" y1="68" y2="68" stroke="#d3dce4" strokeWidth="1.5"/>
        <text x="18" y="57" fill="#d3dce4">이 지점의 수평</text>
        <line x1="80" x2={endX} y1="68" y2={endY} stroke="#9ce7ff" strokeWidth="2.5" strokeLinecap="round"/>
        <polygon points={`${endX},${endY} ${backX-4*Math.sin(theta)},${backY+4*Math.cos(theta)} ${backX+4*Math.sin(theta)},${backY-4*Math.cos(theta)}`} fill="#9ce7ff"/>
        <circle cx="80" cy="68" r="3" fill="#eff6fb"/>
        <text x="18" y="113" fill="#b8c6d4">↓ 지구 중심</text>
      </svg>
      <dl className="journal-values">
        <dt>자기위도</dt><dd>{fixed(m.magLatitudeDeg,1)}°</dd>
        <dt>중심 거리</dt><dd>{fixed(m.radiusRE,2)} R_E</dd>
        <dt>복각</dt><dd>{m.inclinationDeg>0.05?'아래 ':m.inclinationDeg<-.05?'위 ':''}{fixed(Math.abs(m.inclinationDeg),1)}°</dd>
      </dl>
      <small>교육용 자기장 모형 · {record.world?.viewKind==='fixed'?T.fixedView:record.world?T.flightView:T.dataUnknown}</small>
    </div>;
  }
  if (!Number.isFinite(m.boundaryRE)) return null;
  const unit=14, earthX=142, markerX=earthX-m.radiusRE*unit, edgeX=earthX-m.boundaryRE*unit;
  return <div className="magnetic-card-data" data-testid={'magnetic-card-'+m.pressureLevel}>
    <svg viewBox="0 0 160 126" aria-label={(m.pressureLevel==='normal'?'보통':'높은')+' 압력의 경계와 우주선 위치'}>
      <text x="8" y="18" fill="#f1cc83">태양 쪽 →</text>
      <path d={`M ${edgeX+14} 24 Q ${edgeX} 40 ${edgeX} 64 Q ${edgeX} 88 ${edgeX+14} 104`} fill="none" stroke="#9ce7ff" strokeWidth="2"/>
      <path d="M 10 44 h 10 m -4 -3 l 4 3 -4 3 M 10 84 h 10 m -4 -3 l 4 3 -4 3" fill="none" stroke="#f1cc83" strokeWidth="1.5"/>
      <circle cx={earthX} cy="64" r={unit*.9} fill="#467da7"/>
      <text x={earthX} y="92" textAnchor="middle" fill="#d3dce4">지구</text>
      <path d={`M ${markerX} 59 l 5 5 -5 5 -5 -5 z`} fill="#fff" stroke="#172b38" strokeWidth=".8"/>
      <text x="78" y="119" textAnchor="middle" fill="#d3dce4">{regionNames[m.boundaryRegion]}</text>
    </svg>
    <dl className="journal-values">
      <dt>압력</dt><dd>{m.pressureLevel==='normal'?'보통':'높음'}</dd>
      <dt>우주선 중심 거리</dt><dd>{fixed(m.radiusRE,2)} R_E</dd>
      <dt>경계 중심 거리</dt><dd>{fixed(m.boundaryRE,2)} R_E</dd>
      <dt>상태</dt><dd>{regionNames[m.boundaryRegion]}</dd>
    </dl>
    <small>교육용 경계 모형 · {record.world?.viewKind==='fixed'?T.fixedView:record.world?T.flightView:T.dataUnknown}</small>
  </div>;
}

function TitanCard({record,detail=false}:{record:Observation;detail?:boolean}) {
  const data=titanRainOf(record);
  if(!data)return null;
  return <section className="magnetic-card-data" aria-label="타이탄 유역 비교" data-testid={detail?'journal-titan-'+data.channel:undefined}>
    <strong>{data.channel==='optical'?'광학에서 추적한 경로':'교육용 합성 레이더 · 상대 반사 신호'}</strong>
    {data.channel==='optical' ? <p>{data.tracedPath.map(id=>TITAN_POINTS[id].name).join(' → ')}</p> : <>
      <dl className="journal-values">
        <dt>호수 안쪽</dt><dd>{fixed(data.samples.lake,2)}</dd>
        <dt>거친 고지</dt><dd>{fixed(data.samples.upland,2)}</dd>
      </dl>
      <small>0 (약함) ~ 1 (강함) · 표면의 상대 반사값</small>
    </>}
    <small>여러 지역의 관측을 한 경로로 구성한 교육용 장면입니다.</small>
    <small>대표 장면 · {data.eventTimeSec}초 · 비교 묶음 {data.comparisonId}</small>
    {data.channel==='radar' && <small>{titanHasCompositionSource(record)?'성분 근거 · 온타리오 호수의 분광 자료 연결됨':'성분 근거 · 온타리오 호수의 분광 자료 연결 필요'}</small>}
    {!validTitanRecord(record)&&<p>{T.titanConditions}</p>}
  </section>;
}

function SunRotationCard({record}:{record:Observation}){
  const data=sunRotationOf(record);
  if(!data)return <p>{T.sunRotationConditions}</p>;
  return <section className="magnetic-card-data" data-testid={'journal-sun-rotation-'+data.phaseId}>
    <strong>{data.phaseId==='A'?'A · 처음':'B · 적도 한 바퀴 뒤'} · {formatSolarRotationDay(data.day)}</strong>
    <small>흰 점선 기준 · 교육용 모형</small>
    {sampleSolarRotation(data.day).map(m=><div key={m.id}><span style={{color:m.color}}>{m.shape==='circle'?'●':m.shape==='triangle'?'▲':'■'}</span> {m.label} · {formatSolarRotation(m)}</div>)}
    <small>탐구 묶음 {data.comparisonId.slice(-8)}</small>
  </section>;
}

function JupiterCard({record,detail=false}:{record:Observation;detail?:boolean}) {
  const data=jupiterMagneticOf(record);
  if(!data)return null;
  const center=100,radius=78;
  const point=([u,v]:JupiterUV)=>[center+radius*u, center-radius*v];
  const selected=projectJupiterNorth(jupiterLonLatToVector(data.selectedLonLatDeg));
  const target=projectJupiterNorth(jupiterLonLatToVector(data.targetLonLatDeg));
  if(!selected||!target)return null;
  const [x,y]=point(selected),[tx,ty]=point(target);
  const outline=jupiterOval().map(uv=>point(uv).join(',')).join(' ');
  const markerColor=data.phaseId==='A'?'#aff5e7':'#ffdf9b';
  return <section className="magnetic-card-data jupiter-journal-card" aria-label={`북극 자외선 재현 위치 ${data.phaseId}`}
    data-testid={detail?'journal-jupiter-'+data.phaseId:undefined}>
    <strong>교육용 모형 · 위치 {data.phaseId}</strong>
    <svg viewBox="0 0 200 200" role="img" aria-label={`고정 북극 지도, 위치 ${data.phaseId}, 학생이 선택한 모형 경도 ${fixed(data.selectedLonLatDeg[0],2)}도·위도 ${fixed(data.selectedLonLatDeg[1],2)}도`}>
      <circle cx={center} cy={center} r={radius} fill="#101f39" stroke="#6888a0"/>
      {[.2,.4,.6,.8].map(scale=><circle key={scale} cx={center} cy={center} r={scale*radius} fill="none" stroke="#33576d" strokeWidth=".65"/>)}
      <path d={`M ${center-radius} ${center} H ${center+radius} M ${center} ${center-radius} V ${center+radius}`} stroke="#61809b" strokeWidth=".7"/>
      <text x="100" y="17" fill="#adbece" textAnchor="middle">90°</text>
      <text x="191" y="103" fill="#adbece" textAnchor="middle">0°</text>
      <text x="100" y="110" fill="#c4d9eb" textAnchor="middle">북</text>
      <polygon points={outline} fill="none" stroke="#3c789b" strokeWidth="5" opacity=".7"/>
      <polygon points={outline} fill="none" stroke="#8ce4ff" strokeWidth="2"/>
      <circle cx={tx} cy={ty} r="5" fill="#bbd5fd" opacity=".45"/>
      <circle cx={tx} cy={ty} r="2.7" fill="#fff5dc"/>
      {data.phaseId==='A'?<circle cx={x} cy={y} r="9" fill="none" stroke={markerColor} strokeWidth="1.8"/>:
        <path d={`M ${x} ${y-9} l9 9 -9 9 -9 -9 z`} fill="none" stroke={markerColor} strokeWidth="1.8"/>}
      <text x={x+10} y={y-10} fill={markerColor} fontWeight="bold" fontSize="12">{data.phaseId}</text>
      <text x="100" y="194" fill="#adbece" textAnchor="middle">북위 40° · 외곽</text>
    </svg>
    <dl className="journal-values">
      <dt>이오 상대 위치</dt><dd>{fixed(data.ioLongitudeDeg,0)}°</dd>
      <dt>선택 경도</dt><dd>{fixed(data.selectedLonLatDeg[0],2)}°</dd>
      <dt>선택 위도</dt><dd>{fixed(data.selectedLonLatDeg[1],2)}°</dd>
    </dl>
    <small>표식은 내가 짚은 곳에 표시돼요. 작은 빛점은 모형 중심입니다.</small>
    <small>탐구 묶음 {data.comparisonId}</small>
    {jupiterHasHubbleSource(record)&&<small>허블 자료 연결됨</small>}
  </section>;
}

function VenusDayCard({record}:{record:Observation}) {
  if(!validVenusDayRecord(record))return null;
  const data=record.measurement.venusDay!;
  return <section className="magnetic-card-data" aria-label="금성의 해돋이 관측" data-testid={'journal-venus-day-'+data.phaseId}>
    <strong>{data.phaseId==='A'?'처음 해돋이':'다음 해돋이'}</strong>
    <svg viewBox="0 0 160 90" role="img" aria-label="금성의 해가 서쪽 지평선 위로 떠오름">
      <rect width="160" height="90" rx="8" fill="#2c2935"/>
      <path d="M16 58 Q80 -30 144 58" stroke="#e6c6a4" strokeDasharray="4 4" fill="none"/>
      <circle cx="16" cy="58" r="8" fill="#ffcc69" stroke="#fff2b4"/>
      <path d="M0 58H160" stroke="#f4d1a4"/>
      <text x="6" y="80" fill="#f7d9ab">서쪽</text><text x="154" y="80" textAnchor="end" fill="#f7d9ab">동쪽</text>
    </svg>
    <dl className="journal-values"><dt>지난 날수</dt><dd>{data.day.toFixed(2)}일</dd><dt>해돋이 방향</dt><dd>서쪽</dd><dt>구름 회전 수</dt><dd>{(data.day/4).toFixed(2)}바퀴</dd></dl>
    <small>교육용 모형 · 탐구 묶음 {data.comparisonId.slice(-8)}</small>
  </section>;
}

function RecordDetail({ record, records, onReload, onSaveNote, onObserve }: Pick<Props,'records'|'onReload'|'onSaveNote'|'onObserve'> & {record: Observation}) {
  const [note, setNote] = useState(()=>noteDrafts.get(record.id) ?? record.note ?? '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const m = record.measurement;
  const sunset=isMarsSunsetMeasurement(m?.marsSunset)?m.marsSunset:null;
  const ioVolcano=ioVolcanoOf(record);
  const titan=titanRainOf(record);
  const jupiter=jupiterMagneticOf(record);
  const solar=sunRotationOf(record);
  const sunClassroomRecord=record.bodyId==='sun'&&m?.sunRotation!==undefined;
  const nextSunPhase=missingSunPhase(record,records);
  const remainingPhase=missingPhase(record, records);
  const remainingChannel=missingTitanChannel(record,records);
  const inner=innerRecordData(record);
  const innerMission=innerMissionOf(record);
  const venus=validVenusDayRecord(record)?record.measurement.venusDay:undefined;
  const jupiterClassroomRecord=isJupiterClassroomRecord(record);
  const titanClassroomRecord=record.bodyId==='titan'&&m?.titanRain!==undefined;
  const ioClassroomRecord=record.bodyId==='io'&&record.instrument==='thermal'&&m?.ioVolcano!==undefined;
  let viewLabel=record.world?.viewKind==='fixed'?T.fixedView:record.world?.viewKind==='flight'?T.flightView:T.dataUnknown;
  if(inner)viewLabel='SVG 궤도 교육용 모형';
  if(venus)viewLabel='금성 하루 · SVG 교육용 모형';
  if(sunset)viewLabel=record.world?.viewKind==='fixed'?'착륙지 비교 · 간소화 보기':'착륙지 3D 비교 관측';
  if(ioClassroomRecord)viewLabel=ioVolcano?(ioVolcano.renderMode==='2d'?'화산 재현 · 간소화 보기':'화산 재현 · 3D 관측'):T.dataUnknown;
  if(titanClassroomRecord)viewLabel=titan?(titan.renderMode==='webgl'?'타이탄 유역 · 3D 관측':titan.renderMode==='2d'?'타이탄 유역 · 간소화 보기':'타이탄 유역 · 텍스트 관측'):T.dataUnknown;
  if(jupiterClassroomRecord)viewLabel=jupiter?('북극 자외선 재현 · '+(jupiter.renderMode==='webgl'?'3D 관측':jupiter.renderMode==='2d'?'간소화 보기':'텍스트 관측')):T.dataUnknown;
  if(sunClassroomRecord)viewLabel=solar?('태양 자전 관측 · '+(solar.renderMode==='webgl'?'3D 관측':solar.renderMode==='2d'?'간소화 보기':'텍스트 관측')):T.dataUnknown;
  const providedSources=Array.isArray(m?.sourceIds)?m.sourceIds:[];
  const evidenceIds=Array.isArray(record.evidenceIds)?record.evidenceIds:[];
  const sourceIds=[...new Set([...providedSources,...evidenceIds])].filter(id=>typeof id==='string');
  const details=Array.isArray(m?.details)?m.details.filter(d=>typeof d?.label==='string'&&typeof d?.value==='string'):[];
  const values=Array.isArray(m?.values)?m.values:[];
  async function save(change: () => Promise<{persistent:boolean} | void>) {
    if(busy)return;
    setBusy(true);
    setMessage('기록 저장 중');
    try {
      const status = await change();
      await onReload();
      setMessage(isSessionObservation(record.id)?T.memory:status && !status.persistent?T.saveError:T.saved);
    } catch { setMessage(T.saveError); }
    finally { setBusy(false); }
  }
  return <article className="journal-detail">
    <h3>{place(record)}</h3>
    <p className="journal-meta">{instrumentName(record)} · {T.kinds[m?.kind] ?? T.dataUnknown} · {isSessionObservation(record.id)?T.memory:T.saved}</p>
    {!venus&&!inner&&!titanClassroomRecord&&!jupiterClassroomRecord&&!sunClassroomRecord && (record.photo || record.instrument === 'optical') && <Photo record={record}/>}
    {titanClassroomRecord && (titan?<TitanCard record={record} detail/>:<p>{T.titanConditions}</p>)}
    {jupiterClassroomRecord && (jupiter?<JupiterCard record={record} detail/>:<p>{T.jupiterConditions}</p>)}
    {sunClassroomRecord&&<SunRotationCard record={record}/>}
    {solar&&onObserve&&<button type="button" data-testid="sun-rotation-record-observe"
      onClick={()=>onObserve('sun-rotation','rotation',undefined,solar.comparisonId,record,nextSunPhase)}>
      {nextSunPhase==='B'?'적도 한 바퀴 뒤 관측 이어하기':nextSunPhase==='A'?'처음 관측 이어하기':'이 묶음의 태양 자전 보기'}</button>}
    {venus&&<VenusDayCard record={record}/>}
    {venus&&onObserve&&<button type="button" data-testid="venus-day-record-observe" onClick={()=>onObserve('venus-day','venus_day',undefined,venus.comparisonId,record)}>이 탐구 묶음 보기</button>}
    {inner&&<InnerPlanetCard record={record}/>}
    {inner&&innerMission&&onObserve&&<button data-testid="inner-record-observe" onClick={()=>onObserve(innerMission,record.featureId??'',undefined,inner.comparisonId,record,innerNextPhase(record,records))}>{innerNextPhase(record,records)?'다음 날짜 관측 이어하기':'이 탐구 묶음 보기'}</button>}
    {jupiter&&onObserve&&<button type="button" className={remainingPhase?'journal-next':undefined} data-testid="jupiter-record-observe"
      onClick={()=>onObserve('jupiter-io-footprint','magnetic',undefined,jupiter.comparisonId,record,remainingPhase)}>
      {remainingPhase?'위치 '+remainingPhase+' 관측 이어하기':'이 묶음의 북극 지도 보기'}</button>}
    {titan&&onObserve&&<button type="button" data-testid="titan-record-observe"
      onClick={()=>onObserve('titan-cycle',remainingChannel??'watershed',undefined,titan.comparisonId,record)}>
      {remainingChannel==='radar'?'레이더 비교 이어하기':remainingChannel==='optical'?'광학 경로 관측 이어하기':'이 묶음의 타이탄 유역 보기'}</button>}
    {m?.earthMagnetic && <MagneticCard record={record}/>}
    {sunset&&<section className="journal-sunset" data-testid="journal-mars-sunset">
      <h4>교육용 일몰 재현 · 화면색 sRGB</h4>
      <table>
        <thead><tr><th>관측 지점</th><th>화성</th><th>지구</th></tr></thead>
        <tbody>{(['near','far'] as const).map(slot=><tr key={slot}><th scope="row">{slot==='near'?'○ 태양 바로 옆':'◇ 옆으로 먼 하늘'}</th>{(['mars','earth'] as const).map(planet=>{
          const color=sunset.samples[slot][planet];
          return <td key={planet} data-testid={`journal-sunset-${slot}-${planet}`}><span className="journal-sunset-chip" style={{background:`rgb(${color.srgb8.join(',')})`}} aria-hidden="true"/>{color.colorName}<small>{color.srgb8.join(', ')}</small></td>;
        })}</tr>)}</tbody>
      </table>
      <p>화성에서 푸른빛이 가장 뚜렷했던 곳은 어디였나요?</p>
    </section>}
    <dl className="journal-values">
      <dt>{T.viewKind}</dt><dd>{viewLabel}</dd>
      <dt>{T.recorded}</dt><dd>{date(record.createdAt)}</dd>
      {!venus&&!inner&&!sunset&&!ioClassroomRecord&&!titanClassroomRecord&&!jupiterClassroomRecord&&!sunClassroomRecord&&<><dt>{T.distance}</dt><dd>{Number.isFinite(record.world?.surfaceDistance) ? record.world.surfaceDistance.toFixed(3)+' U' : T.dataUnknown}</dd>
      <dt>{T.zoom}</dt><dd>{record.settings?.zoom ? record.settings.zoom+'×' : T.dataUnknown}</dd>
      <dt>{T.time}</dt><dd>{Number.isFinite(record.world?.time) ? record.world.time.toFixed(1)+' s' : T.dataUnknown}</dd></>}
      {ioVolcano&&<div className="journal-kv"><dt>비교 묶음</dt><dd data-testid="journal-io-volcano">{ioVolcano.comparisonId}</dd></div>}
      {!titan&&!jupiter&&details.map((d,i) => <div className="journal-kv" key={i}><dt>{d.label}</dt><dd>{d.value}</dd></div>)}
    </dl>
    {m?.summary && <p>{m.summary}</p>}
    {!titan&&Boolean(values.length) && <details><summary>{T.result}</summary>
      <dl className="journal-values">{values.map((v,i) => <div className="journal-kv" key={i}><dt>{m.labels?.[i] ?? i+1}</dt><dd>{Number.isFinite(v)?v:T.dataUnknown} {m.unit}</dd></div>)}</dl>
    </details>}
    <h4>{T.source}</h4>
    {sourceIds.length ? sourceIds.map(id => {
      const source:SourceCard|undefined = (Array.isArray(record.sourcesAtCapture)?record.sourcesAtCapture.find(card=>card?.id===id):undefined)??SOURCES[id];
      const linked = evidenceIds.includes(id);
      return <div className="journal-source" key={id}>
        <strong>{source?.title ?? id}</strong>
        <small>{[source?.provider,source?.observedAt,source && T.kinds[source.kind]].filter(Boolean).join(' · ')}</small>
        <p>{source?.description ?? T.sourceUnavailable}</p>
        {source && <a href={source.url} target="_blank" rel="noreferrer">{T.sourcePage}</a>}
        {linked ? <span className="journal-tag" data-testid={titan&&id==='titan-ontario-vims'?'journal-titan-source-linked':jupiter&&id===JUPITER_HUBBLE_SOURCE_ID?'journal-jupiter-source-linked':undefined}>{T.linked}</span>
          : <button type="button" data-testid={titan&&id==='titan-ontario-vims'?'journal-titan-source-link':jupiter&&id===JUPITER_HUBBLE_SOURCE_ID?'journal-jupiter-source-link':undefined} disabled={busy || !source || (jupiterClassroomRecord&&!jupiter)} onClick={() => void save(() => linkObservationSource(record.id,id))}>{T.link}</button>}
      </div>;
    }) : <p>{T.noSources}</p>}
    <label>{T.note}<textarea value={note} onChange={e=>{setNote(e.target.value);noteDrafts.set(record.id,e.target.value);}} maxLength={4000} placeholder={T.noteHint}/></label>
    <button type="button" disabled={busy} onClick={() => void save(async () => {
      const result=await (onSaveNote ? onSaveNote(record.id,note) : updateObservationNote(record.id,note));
      if(noteDrafts.get(record.id)===note)noteDrafts.delete(record.id);
      return result;
    })}>{T.saveNote}</button>
    {isSessionObservation(record.id) && <div className="journal-storage"><strong>{T.memory}</strong>
      <p>새로고침 전에 이 기기에 저장을 다시 시도하세요.</p>
      <button type="button" disabled={busy} onClick={() => void save(() => retryObservation(record.id))}>{T.retry}</button>
      {record.photo && <><button type="button" disabled={busy} onClick={() => void save(() => retryObservation(record.id,true))}>{T.metadataOnly}</button>
        {record.bodyId==='saturn'&&record.instrument==='optical'&&<small>토성 고리 미션에는 사진이 필요해요.</small>}</>}
    </div>}
    <p role="status">{message}</p>
  </article>;
}

function MissionWork({ records, id, previous, onSubmitted, onDetail, onObserve, onReload, comparisonId, direct }: {
  records: Observation[]; id: MissionId; previous?: MissionConclusion;
  onSubmitted: (result: MissionConclusion) => void; onDetail: (id:string) => void;
  onReload: Props['onReload'];
  onObserve?: Observe; comparisonId?: string; direct?: boolean;
}) {
  const mission = MISSIONS.find(m=>m.id===id)!;
  const magnetic = isMagneticMission(id);
  const titan = id==='titan-cycle';
  const jupiter=id==='jupiter-io-footprint';
  const innerThermal=id==='inner-planet-thermal';
  const venusDay=id==='venus-day';
  const inner=id==='venus-phases'||id==='mercury-day';
  const solar=id==='sun-rotation';
  const previousPair = previous && (!direct || (!magnetic && id!=='io' && !titan && !jupiter && !solar && !inner && !venusDay));
  const priorRecordIds=Array.isArray(previous?.recordIds)?previous.recordIds.filter(key=>typeof key==='string'):[];
  const draftKey = id+'/'+(direct?comparisonId??'activity':'journal');
  const [draft,setDraft] = useState<MissionDraft>(()=>missionDrafts.get(draftKey)??{
    picked:previousPair ? priorRecordIds : [],
    answer:previousPair && Number.isInteger(previous.answer) ? previous.answer : null,
    explanation:previousPair && typeof previous.explanation==='string' ? previous.explanation : ''
  });
  const {picked,answer,explanation}=draft;
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const edited = useRef(missionDrafts.has(draftKey));
  useEffect(()=>{
    if(previousPair || edited.current)return;
    const suggested=magnetic?suggestedMagneticRecords(id,records,comparisonId):
      titan&&direct?suggestedTitanRecords(records,comparisonId):jupiter&&direct?suggestedJupiterRecords(records,comparisonId):solar&&direct?suggestedSunRotationRecords(records,comparisonId):inner&&direct?suggestedInnerRecords(records,id,comparisonId):venusDay&&direct?venusDayRecordPair(records,comparisonId).map(r=>r.id):null;
    if(suggested)setDraft(current=>({...current,picked:suggested}));
  },[id,magnetic,titan,jupiter,solar,inner,venusDay,direct,previousPair,records,comparisonId]);
  const selected = picked.map(key => records.find(r => r.id===key)).filter((r):r is Observation => Boolean(r));
  const evidence = missionEvidence(id,selected);
  const displayed = venusDay ? [...selected].sort((a,b)=>(a.measurement.venusDay?.phaseId??'').localeCompare(b.measurement.venusDay?.phaseId??'')) : inner ? [...selected].sort((a,b)=>(innerRecordData(a)?.phaseId??'').localeCompare(innerRecordData(b)?.phaseId??'')) : magnetic ? orderedMagneticRecords(selected) : titan ? orderedTitanRecords(selected) : jupiter ? orderedJupiterRecords(selected) : solar?orderedSunRotationRecords(selected):selected;
  const candidates = innerThermal ? records.filter(r=>Boolean(innerPlanetThermalRecord(r))) : venusDay?records.filter(validVenusDayRecord):inner?records.filter(r=>innerMissionOf(r)===id):magnetic ? records.filter(r => r.measurement?.earthMagnetic?.experiment===(id==='earth-inclination'?'inclination':'pressure')) : titan ? records.filter(r=>r.bodyId==='titan') : jupiter ? records.filter(r=>r.bodyId==='jupiter') : solar?records.filter(r=>r.bodyId==='sun'&&r.featureId==='rotation'): id==='arrokoth-shape'?records.filter(r=>r.bodyId==='arrokoth'):records;
  const currentSessionRecords=magnetic&&id==='earth-pressure'
    ? selected.filter(r=>r.measurement.earthMagnetic?.experiment==='pressure'&&r.measurement.earthMagnetic.comparisonId===comparisonId)
    : selected;
  const action = magnetic && !evidence.ok ? magneticObservationAction(id,currentSessionRecords) : null;
  const next = !evidence.ok?nextMissionObservation(id,selected,evidence.reason):undefined;
  const radarEvidence = titan ? selected.find(r=>titanRainOf(r)?.channel==='radar') : undefined;
  const titanReference=titan?selected.find(validTitanRecord):undefined;
  const titanNext=titanReference?missingTitanChannel(titanReference,records):undefined;
  const jupiterReference=jupiter?selected.find(r=>jupiterMagneticOf(r)):undefined;
  const jupiterGroup = (jupiterReference&&jupiterMagneticOf(jupiterReference)?.comparisonId) ?? comparisonId;
  const jupiterNext=jupiterReference?missingPhase(jupiterReference,records):undefined;
  const solarReference=solar?selected.find(r=>sunRotationOf(r)):undefined;
  const solarGroup=(solarReference&&sunRotationOf(solarReference)?.comparisonId)??comparisonId;
  const solarNext=solarReference?missingSunPhase(solarReference,records):undefined;
  function edit(changes:Partial<MissionDraft>) {
    const nextDraft={...draft,...changes};
    missionDrafts.set(draftKey,nextDraft);
    edited.current=true;
    setDraft(nextDraft);
    setStatus('');
  }
  function select(recordId: string) {
    edit({picked:picked.includes(recordId)?picked.filter(key=>key!==recordId):[...picked,recordId]});
  }
  async function submit() {
    if (!evidence.ok || answer === null || !explanation.trim() || saving) return;
    setSaving(true);
    try {
      const result = validateMission(id,selected,answer);
      if((jupiter||solar||inner||venusDay)&&!result.ok) {
        setStatus(result.reason);
        return;
      }
      const row: MissionConclusion = {id,recordIds:evidence.recordIds,answer,explanation:explanation.trim(),completed:result.ok,updatedAt:new Date().toISOString()};
      const saved = await saveConclusion(row);
      if(result.ok)missionDrafts.delete(draftKey);
      onSubmitted(row);
      setStatus([result.reason, !saved.persistent ? T.volatileConclusion : ''].filter(Boolean).join(' '));
    } catch { setStatus(T.saveError); } finally { setSaving(false); }
  }
  async function retryPendingConclusion() {
    if(!previous || saving)return;
    setSaving(true);
    try {
      for(const recordId of previous.recordIds) if(isSessionObservation(recordId)) await retryObservation(recordId);
      const saved=await saveConclusion(previous);
      await onReload();
      setStatus(saved.persistent?T.saved:T.volatileConclusion);
      onSubmitted({...previous});
    } catch {setStatus(T.saveError);} finally {setSaving(false);}
  }
  return <section className="journal-mission">
    <h3>{mission.title}</h3><p>{mission.prompt}</p>
    {previous && <details className="journal-prior"><summary>{T.prior} · {previous.completed ? T.completed : T.revisit}</summary>
      <p>{mission.options[previous.answer]??T.dataUnknown}</p><p className="journal-free-text">{previous.explanation??T.dataUnknown}</p>
      {priorRecordIds.length?<ul>{priorRecordIds.map(recordId => { const r=records.find(item=>item.id===recordId); return <li key={recordId}>{r ? <button type="button" onClick={()=>onDetail(recordId)}>{place(r)}</button> : T.dataUnknown}</li>; })}</ul>:<p>{T.dataUnknown}</p>}
      {isSessionConclusion(id)&&<div className="journal-storage"><small>{T.volatileConclusion}</small>
        <button type="button" disabled={saving} onClick={()=>void retryPendingConclusion()}>{T.retry}</button>
      </div>}
    </details>}
    <fieldset><legend>{T.choose}</legend>
      {candidates.length===0 && <p>{T.noRecords}</p>}
      <div className="journal-picks">{candidates.map(r=>{
        const ioVolcano=id==='io'?ioVolcanoOf(r):null;
        const titanData=titan?titanRainOf(r):null;
        const jupiterData=jupiter?jupiterMagneticOf(r):null;
        const solarData=solar?sunRotationOf(r):null;
        return <label key={r.id}>
        <input data-testid={'mission-pick-'+r.id} type="checkbox" checked={picked.includes(r.id)} disabled={saving || (!picked.includes(r.id) && selected.length>=2)} onChange={()=>select(r.id)}/>
        <span>{place(r)}<small>{instrumentName(r)} · {date(r.createdAt)}</small>
          {ioVolcano&&<small>화산 재현 · {ioVolcano.plumeTimeSec.toFixed(1)}초 · {r.measurement.values[0]} {r.measurement.unit} · 묶음 {ioVolcano.comparisonId.slice(-8)}</small>}
          {titanData&&<small>{titanData.eventTimeSec}초 · 묶음 {titanData.comparisonId.slice(-8)}</small>}
          {titan&&!titanData&&<small>{T.titanConditions}</small>}
          {jupiterData&&<small>이오 위치 {jupiterData.ioLongitudeDeg}° · 묶음 {jupiterData.comparisonId.slice(-8)}</small>}
          {jupiter&&!jupiterData&&<small>{T.jupiterConditions}</small>}
          {solarData&&<small>{formatSolarRotationDay(solarData.day)} · 묶음 {solarData.comparisonId.slice(-8)}</small>}
          {solar&&!solarData&&<small>{T.sunRotationConditions}</small>}
        </span>
      </label>})}</div>
    </fieldset>
    {displayed.length>0 && <div className="journal-comparison" aria-label={T.observationPair}>{displayed.map(r=><div key={r.id}>
      <strong>{place(r)}</strong>
      <small>{date(r.createdAt)}</small>
      {magnetic && <MagneticCard record={r}/>}
      {titan && <TitanCard record={r}/>}
      {jupiter && <JupiterCard record={r}/>}
      {solar&&<SunRotationCard record={r}/>}
      {inner && <InnerPlanetCard record={r}/>}
      {venusDay&&<VenusDayCard record={r}/>}
      {r.photo?.size&&!isJupiterClassroomRecord(r) ? <Photo record={r}/> : null}
      {!magnetic && <><p>{r.measurement?.summary ?? T.dataUnknown}</p>
        {!titanRainOf(r)&&!jupiterMagneticOf(r)&&Array.isArray(r.measurement?.details)&&r.measurement.details.map((part,i)=>typeof part?.label==='string'&&typeof part?.value==='string'?<small key={i}>{part.label} · {part.value}</small>:null)}</>}
      <button type="button" onClick={()=>onDetail(r.id)}>{T.view}</button>
    </div>)}</div>}
    {innerThermal&&<InnerPlanetThermalCard records={records} onObserve={onObserve?(siteId)=>onObserve(id,siteId):undefined}/>}
    <p className="journal-verdict" aria-live="polite">{evidence.reason}</p>
    {next&&(onObserve||next.detailId)&&<button className="journal-next" type="button" data-testid="journal-mission-observe"
      onClick={()=>next.detailId?onDetail(next.detailId):onObserve?.(id,next.siteId,undefined,undefined,next.reference)}>{next.label}</button>}
    {action && onObserve && <button type="button" data-testid="magnetic-observe" onClick={()=>onObserve(id,action.siteId,action.pressure)}>{
      id==='earth-pressure'&&!comparisonId?'새 고정 관측에서 두 압력 기록 시작':action.label
    }</button>}
    {titan && !evidence.ok && evidence.reason===T.titanSource && radarEvidence && <button type="button" data-testid="titan-mission-source" onClick={()=>onDetail(radarEvidence.id)}>온타리오 호수 분광 자료 연결하기</button>}
    {titan && !evidence.ok && evidence.reason!==T.titanSource && onObserve && <button type="button" data-testid="titan-mission-observe"
      onClick={()=>onObserve(id,titanNext??'watershed',undefined,(titanReference && titanRainOf(titanReference)?.comparisonId)??comparisonId,titanReference)}>
      {titanNext==='radar'?'레이더 비교 이어하기':titanNext==='optical'?'광학 경로 관측 이어하기':'타이탄 유역으로 돌아가기'}</button>}
    {inner&&onObserve&&<button type="button" data-testid="inner-mission-observe" onClick={()=>{const ref=selected.find(r=>innerMissionOf(r)===id);onObserve(id,id==='venus-phases'?'phases':'solar-day',undefined,(ref&&innerRecordData(ref)?.comparisonId)??comparisonId,ref,ref?innerNextPhase(ref,records):undefined);}}>수업에서 관측 이어하기</button>}
    {jupiter&&onObserve&&<button type="button" data-testid="jupiter-mission-observe"
      onClick={()=>onObserve(id,'magnetic',undefined,jupiterGroup,jupiterReference,jupiterNext)}>
      {jupiterNext?'위치 '+jupiterNext+' 관측 이어하기':jupiterGroup?'이 묶음의 북극 지도 보기':'목성 자기장 수업 열기'}</button>}
    {solar&&onObserve&&<button type="button" data-testid="sun-rotation-mission-observe" onClick={()=>onObserve(id,'rotation',undefined,solarGroup,solarReference,solarNext)}>
      {solarNext==='B'?'적도 한 바퀴 뒤 관측 이어하기':solarGroup?'이 묶음의 태양 자전 보기':'태양 자전 관측 열기'}</button>}
    <fieldset disabled={!evidence.ok || saving}><legend>{T.chooseAnswer}</legend>
      {mission.options.map((option,i)=><label className="journal-option" key={option}>
        <input data-testid={'mission-answer-'+i} type="radio" name={'exploration-answer-'+id} checked={answer===i} onChange={()=>edit({answer:i})}/>{option}
      </label>)}
      <label>{T.explanation}<textarea value={explanation} maxLength={4000} onChange={e=>edit({explanation:e.target.value})} placeholder={T.noteHint}/></label>
      <small>{magnetic?T.magneticPrompts:titan?T.titanPrompts:jupiter?T.jupiterPrompts:T.teacherPrompts}</small>
      {jupiter&&evidence.ok&&!explanation.trim()&&<small role="status">{T.explanationNeeded}</small>}
    </fieldset>
    <button className={evidence.ok?'journal-next':undefined} data-testid="mission-submit" type="button" disabled={!evidence.ok || answer===null || !explanation.trim() || saving} onClick={()=>void submit()}>{saving?'기록 저장 중':T.submit}</button>
    <p role="status">{status}</p>
    {titan && status.startsWith(T.titanReviewRadar) && radarEvidence && <button type="button" onClick={()=>onDetail(radarEvidence.id)}>레이더 기록과 분광 자료 함께 보기</button>}
  </section>;
}

function unfinishedRecord(records:Observation[], active:Props['activeActivity']) {
  const groups=new Map<string,{first:Observation; parts:Set<string>}>();
  for(const record of records) {
    if(active && record.bodyId!==active.bodyId)continue;
    const data=jupiterMagneticOf(record)??sunRotationOf(record)??(validTitanRecord(record)?record.measurement.titanRain:null);
    if(!data || (active?.comparisonId && data.comparisonId!==active.comparisonId))continue;
    const key=record.bodyId+'/'+data.comparisonId;
    const group=groups.get(key)??{first:record,parts:new Set<string>()};
    group.parts.add('phaseId' in data?data.phaseId:data.channel);
    groups.set(key,group);
  }
  for(const group of groups.values())if(group.parts.size===1)return group.first;
}

export function JournalPanel({ records, onClose, onSaveNote, onReload, initialMission, initialRecordId, comparisonId, onObserve,
  returnLabel=T.dismiss,onReturnToActivity,onStartObservation,activeActivity }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const visits=useRef(new Map<string,{scroll:number;focus:HTMLElement|null;testId:string|undefined}>());
  const restore=useRef(false);
  const [detailId,setDetailId] = useState<string|null>(initialRecordId??null);
  const [missionId,setMissionId] = useState<MissionId|null>(initialMission??null);
  const [missionView,setMissionView] = useState(Boolean(initialMission));
  const [conclusions,setConclusions] = useState<MissionConclusion[]>([]);
  const [ready,setReady] = useState(false);
  const [readAttempt,setReadAttempt]=useState(0);
  const [readError,setReadError]=useState(false);
  const reloadRef=useRef(onReload);
  useLayoutEffect(()=>{reloadRef.current=onReload;},[onReload]);
  const detail = records.find(r=>r.id===detailId);
  const screen=detailId?'record/'+detailId:missionId?'mission/'+missionId:missionView?'missions':'records';
  const partial=React.useMemo(()=>unfinishedRecord(records,activeActivity),[records,activeActivity]);
  const jupiter=partial&&jupiterMagneticOf(partial);
  const titan=partial&&titanRainOf(partial);
  const solar=partial&&sunRotationOf(partial);
  useEffect(() => {
    const el = dialog.current;
    const launcher = document.activeElement;
    if (el && !el.open) el.showModal();
    return () => { el?.close(); if(launcher instanceof HTMLElement && launcher.isConnected && !launcher.closest('[inert]')) launcher.focus({preventScroll:true}); };
  }, []);
  useEffect(()=>{
    let current=true;
    void Promise.all([listConclusions(),reloadRef.current()]).then(([items])=>{
      if(!current)return;
      setConclusions(items);
      setReadError(journalReadUnavailable());
    }).catch(()=>{if(current)setReadError(true);}).finally(()=>{if(current)setReady(true);});
    return ()=>{current=false;};
  },[readAttempt]);
  useLayoutEffect(()=>{
    if(!restore.current || !dialog.current)return;
    restore.current=false;
    const old=visits.current.get(screen);
    const oldFocus=old?.focus?.isConnected?old.focus:old?.testId?
      dialog.current.querySelector<HTMLElement>('[data-testid="'+CSS.escape(old.testId)+'"]'):null;
    (oldFocus??back.current)?.focus({preventScroll:true});
    dialog.current.scrollTop=old?.scroll??0;
  },[screen]);
  function remember() {
    const focus=document.activeElement instanceof HTMLElement?document.activeElement:null;
    visits.current.set(screen,{scroll:dialog.current?.scrollTop??0,focus,testId:focus?.dataset.testid});
    restore.current=true;
  }
  function showDetail(id:string) {
    remember();setDetailId(id);
  }
  function goBack() {
    remember();
    if(detailId)setDetailId(null);
    else if(missionId)setMissionId(null);
    else (onReturnToActivity??onClose)();
  }
  function switchTab(missions:boolean) {
    remember();setMissionView(missions);setMissionId(null);
  }
  const backLabel=detailId?(missionId?'비교 중인 미션으로':'관측 기록으로'):missionId?'관측 미션 목록으로':returnLabel;
  return <dialog ref={dialog} className="discovery-journal" data-testid="journal-dialog" aria-labelledby="journal-heading"
    onCancel={e=>{e.preventDefault();goBack();}} onKeyDown={e=>e.stopPropagation()}>
    <header><h2 id="journal-heading">{T.title}</h2>
      <button type="button" ref={back} data-testid="journal-back" onClick={goBack}>{backLabel}</button></header>
    {(detailId||missionId)&&onReturnToActivity&&<button className="journal-origin" type="button" data-testid="journal-return-activity" onClick={onReturnToActivity}>{returnLabel}</button>}
    {!detailId && <nav aria-label={T.title}>
      <button type="button" aria-pressed={!missionView} onClick={()=>switchTab(false)}>{T.observations} ({records.length})</button>
      <button type="button" aria-pressed={missionView} onClick={()=>switchTab(true)}>{T.missions}</button>
    </nav>}
    {!ready&&<p role="status">{T.loading}</p>}
    {ready&&readError&&<div className="journal-storage" data-testid="journal-storage-unavailable">
      <p>기기에 저장된 일지를 읽을 수 없어요. 지금 확인할 수 있는 기록을 표시해요.</p>
      <button type="button" onClick={()=>{setReady(false);setReadAttempt(n=>n+1);}}>일지 다시 읽기</button></div>}
    {detail && <RecordDetail key={detail.id} record={detail} records={records} onSaveNote={onSaveNote} onReload={onReload} onObserve={onObserve}/>}
    {ready&&detailId&&!detail&&<p role="status">이 기록을 찾을 수 없어요. 관측 기록에서 다시 선택하세요.</p>}
    <div hidden={Boolean(detailId)||!ready}>
      {!missionView ? <div className="journal-records">
        {!records.length && <div className="journal-empty"><p>{readError?'이 탭에서 확인할 수 있는 기록이 없어요.':T.noRecords}</p>
          {onStartObservation&&<button className="journal-next" type="button" data-testid="journal-start-observation" onClick={onStartObservation}>첫 관측 시작</button>}</div>}
        {records.map(r=><article className="journal-row" key={r.id}><button data-testid={'journal-record-'+r.id} type="button" onClick={()=>showDetail(r.id)}>
          <strong>{place(r)}</strong><small>{instrumentName(r)} · {date(r.createdAt)}</small>
          <span className="journal-tag">{T.kinds[r.measurement?.kind] ?? T.dataUnknown}</span>
          <small>{isSessionObservation(r.id)?T.memory:T.saved}</small>
        </button>{onObserve && partial?.id===r.id && jupiter && <button type="button" data-testid="journal-resume-incomplete"
          onClick={()=>onObserve('jupiter-io-footprint','magnetic',undefined,jupiter.comparisonId,r,jupiter.phaseId==='A'?'B':'A')}>
          위치 {jupiter.phaseId==='A'?'B':'A'} 관측 이어하기</button>}
        {onObserve&&partial?.id===r.id&&solar&&<button type="button" data-testid="journal-resume-incomplete"
          onClick={()=>onObserve('sun-rotation','rotation',undefined,solar.comparisonId,r,solar.phaseId==='A'?'B':'A')}>태양 자전 관측 이어하기</button>}
        {onObserve && partial?.id===r.id && titan && <button type="button" data-testid="journal-resume-incomplete"
          onClick={()=>onObserve('titan-cycle',titan.channel==='optical'?'radar':'optical',undefined,titan.comparisonId,r)}>
          {titan.channel==='optical'?'레이더 비교 이어하기':'광학 경로 관측 이어하기'}</button>}</article>)}
      </div> : missionId && ready ? <MissionWork key={missionId+'/'+(comparisonId??'')} id={missionId} records={records} previous={conclusions.find(c=>c.id===missionId)} direct={initialMission===missionId} comparisonId={comparisonId} onObserve={onObserve}
        onDetail={showDetail} onReload={onReload} onSubmitted={c=>setConclusions(items=>[...items.filter(item=>item.id!==c.id),c])}/>
        : <div className="journal-records">{MISSIONS.map(m=>{
          const conclusion=conclusions.find(c=>c.id===m.id);
          return <button key={m.id} type="button" data-testid={'mission-'+m.id} onClick={()=>{remember();setMissionId(m.id);}}>
            <strong>{m.title}</strong><small>{isSessionConclusion(m.id)?T.volatileConclusion:conclusion?.completed?T.completed:conclusion?T.revisit:'결론 작성 전'}</small>
          </button>;
        })}</div>}
    </div>
  </dialog>;
}

export default JournalPanel;
