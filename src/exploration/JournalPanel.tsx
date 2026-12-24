import { isProbeLandingMissionId, probeLandingCandidates, probeLandingMetrics, probeLandingPair } from './probeLandingComparison';
import { cometEscortOf, isLegacyCometEscortObservation, cometEscortRecordName, cometEscortMissionRecords, suggestedCometEscortRecords } from './cometEscort';
import { COMET_ESCORT_JOURNAL } from './comet-escort-texts';
import { surfaceCandidate, surfaceMission } from '../surface/core/records';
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
import { moonPhasesOf, orderedMoonRecords, suggestedMoonRecords } from './earthMoonComparison';
import { MOON_PHASE_NAMES } from './moonPhases';
import { MoonPhaseCard } from './EarthMoonJournalCards';
import { marsSeasonsOf, orderedMarsSeasonRecords, suggestedMarsSeasonRecords } from './marsSeasonsComparison';
import { MARS_SEASON_NAMES, MARS_SEASONS_SCENARIO } from './marsSeasons';
import { MarsSeasonCard } from './MarsSeasonsJournalCards';
import { phobosPhotoOf } from './phobos-native-capture';
import { MarsSameSolRecordPreview } from './MarsMoonDiagrams';
import { BELT_BODY_ID, beltRecordName } from './asteroidBelt';
import { anyAsteroidBeltOf, beltMissionRecords, suggestedBeltRecords, isBeltMissionId } from './asteroidBeltComparison';
import { BELT_JOURNAL } from './asteroid-belt-texts';
import { JOVIAN_BODY_ID, jovianRecordName } from './jupiterSystem';
import { anyJupiterSystemOf, isJovianMissionId, jovianMissionRecords, suggestedJovianRecords } from './jupiterSystemComparison';
import { JOVIAN_MISSION_VIEW } from './jupiter-system-routing';
import { JOVIAN_TEXT, JOVIAN_JOURNAL } from './jupiter-system-texts';
import { SurfaceRecordDetail, surfaceInstrumentName, surfaceRecordName } from './mars-surface/SurfaceRecordDetail';
import { listSurfaceRuns, type SurfaceRun } from './mars-surface/storage';
import { navigateFromDashboard } from './dashboard-navigation';
import './journal.css';

const ExplorationDashboard = React.lazy(()=>import('./ExplorationDashboard').then(module=>({default:module.ExplorationDashboard})));

type Observe = (mission: MissionId, siteId: string, pressure?: PressureLevel, comparisonId?: string, reference?: Observation, phase?: 'A'|'B') => void;
type Props = { records: Observation[]; onClose: () => void; onSaveNote?: (id: string, note: string) => void | Promise<void>; onReload: () => void | Promise<void>;
  onDeimosLighting?:(recordId?:string)=>void;
  onNavigateBody?: (bodyId:string,activityId?:string)=>void;
  initialMission?: MissionId | null; initialRecordId?:string; comparisonId?:string; onObserve?: Observe;
  returnLabel?: string; onReturnToActivity?: () => void; onStartObservation?: () => void;
  activeActivity?: { bodyId:string; comparisonId?:string; phase?:'A'|'B' } };

type MissionDraft = { picked:string[]; answer:number|null; explanation:string };
// Text not yet submitted stays in this tab when a student briefly returns to the scene.
const missionDrafts = new Map<string, MissionDraft>();
const noteDrafts = new Map<string, string>();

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

function missingTitanChannel(record:Observation, records:Observation[]) {
  if (!validTitanRecord(record)) return undefined;
  const data=record.measurement.titanRain;
  const channel = data.channel==='optical'?'radar':'optical';
  return records.some(item=>validTitanRecord(item) && item.measurement.titanRain.comparisonId===data.comparisonId
    && item.measurement.titanRain.channel===channel)?undefined:channel;
}

type FollowUp = {label:string; siteId:string; reference?:Observation; detailId?:string};
function nextMissionObservation(id:MissionId, selected:Observation[], reason:string):FollowUp | undefined {
  if (surfaceMission(id)) return {siteId:'surface-list',label:'표면 탐사 목록 열기'};
  const sourceAction = (record:Observation|undefined, sourceId:string, label:string) => record?.measurement?.sourceIds?.includes(sourceId)
    && !record.evidenceIds?.includes(sourceId) ? {label,siteId:record.featureId??'',detailId:record.id} : undefined;
  switch(id) {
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
    case 'moon-phases': return {siteId:'day',label:T.moonPhasesObserve};
    case 'mars-seasons': return {siteId:'seasons',label:T.marsSeasonsObserve};
    case 'belt-crossing': return {siteId:'map',label:'소행성대에서 기록하기'};
    case 'kirkwood-gap': return {siteId:'gaps',label:'소행성대에서 기록하기'};
    case 'vesta-meteorite': return {siteId:'worlds',label:'소행성대에서 기록하기'};
    case 'jupiter-trojans': return {siteId:'trojans',label:'소행성대에서 기록하기'};
    case 'dimorphos-deflection': return {siteId:'deflect',label:'소행성대에서 기록하기'};
    case 'laplace-resonance': case 'light-travel-time': case 'jupiter-cloud-day': case 'jupiter-oblate': case 'jupiter-ring-glow':
      return {siteId:JOVIAN_MISSION_VIEW[id],label:JOVIAN_TEXT.journal.fromCommon};
  }
}

function ioVolcanoOf(record:Observation) {
  const data=record.measurement?.ioVolcano;
  return record.bodyId==='io'&&record.instrument==='thermal'&&isIoVolcanoMeasurement(data)&&data.featureId===record.featureId?data:null;
}
function featureName(record: Observation) {
  if(record.measurement?.cometEscort) { const data = cometEscortOf(record); return data ? cometEscortRecordName(data) : isLegacyCometEscortObservation(record) ? record.measurement.title : COMET_ESCORT_JOURNAL.invalid; }
  if (record.measurement?.surface?.format === 'experiment') return record.measurement.title;
  if (record.measurement?.landing) return record.measurement.landing.site + ' 착륙';
  if(record.bodyId===JOVIAN_BODY_ID){const data=anyJupiterSystemOf(record);return data?jovianRecordName(data):T.dataUnknown;}
  if(record.bodyId===BELT_BODY_ID){const data=anyAsteroidBeltOf(record);return data?beltRecordName(data):T.dataUnknown;}
  if(record.bodyId==='arrokoth'&&record.measurement.arrokoth)return (record.measurement.arrokoth.view==='end'?'끝에서 촬영':'옆에서 촬영')+' · '+(record.measurement.arrokoth.navigationMode==='continuous-flight'?(record.measurement.arrokoth.travelMode==='warp'?'워프 후 직접 비행 · 교육용 확대 모형':'직접 비행 · 교육용 확대 모형'):record.measurement.arrokoth.captureMode==='webgl'?'3D 모형 촬영':'고정 관측점 · 모형 이미지');
  if(record.bodyId==='deimos'&&record.featureId==='mars-limb')return '화성 가장자리와 데이모스';
  if(record.bodyId==='mars'&&record.measurement?.deimosLighting!==undefined)return '같은 지형, 다른 빛';
  if(record.bodyId==='phobos'&&record.measurement?.phobos)return record.measurement.phobos.stage==='floor'?'다른 위치에서 본 바닥':'테두리 전체';
  if(record.bodyId==='mars'&&record.measurement?.marsMoons!==undefined)return record.measurement.marsMoons.kind==='same-sol-comparison'?'한 솔 뒤, 같은 현지 시각':record.measurement.marsMoons.kind==='solar-transit'?'태양 앞을 지나는 포보스':'두 위성의 뜨는 방향';
  const jupiter=jupiterMagneticOf(record);
  if(jupiter)return '북극 자외선 재현 · 위치 '+jupiter.phaseId;
  if(isJupiterClassroomRecord(record))return '북극 자외선 재현 · 저장된 장면';
  const titan=titanRainOf(record);
  if(titan)return titan.channel==='optical'?'유역 비교 · 광학 경로':'유역 비교 · 레이더';
  if(isMarsSunsetMeasurement(record.measurement?.marsSunset))return "푸른 노을 · 지구 비교";
  if (record.measurement?.earthMagnetic && record.measurement.earthMagnetic.siteId===null) return '자유 관측';
  const moon=moonPhasesOf(record);
  if(moon)return `${T.moonPhasesRecord} · ${moon.day.toFixed(1)}일째 ${MOON_PHASE_NAMES[moon.phase]}`;
  if(record.bodyId==='moon'&&record.measurement?.moonPhases!==undefined)return T.moonPhasesRecord;
  const marsSeasons=marsSeasonsOf(record);
  if(marsSeasons)return `${T.marsSeasonsRecord} · ${marsSeasons.sol.toFixed(1)}솔째 ${MARS_SEASON_NAMES[marsSeasons.season]}`;
  if(isMarsSeasonsClassroomRecord(record))return T.marsSeasonsRecord;
  return getFeature(record.bodyId, record.featureId)?.name ?? record.featureId ?? T.dataUnknown;
}
function place(record: Observation) {
  if(record.measurement?.cometEscort) return COMET_ESCORT_JOURNAL.place+' · '+featureName(record);
  if(record.measurement?.solarTime)return record.measurement.title+' · '+(record.measurement.details?.[0]?.value??'');
  if(record.bodyId===JOVIAN_BODY_ID)return JOVIAN_JOURNAL.place+' · '+featureName(record);
  if(record.measurement?.venusProbe)return record.measurement.title;
  if(record.measurement?.probeLanding)return record.measurement.title+' · '+record.measurement.probeLanding.site;
  if(record.measurement?.surface?.format === 'experiment')return record.measurement.title;
  if(record.measurement?.marsSurface)return '화성 표면 · '+surfaceRecordName(record);
  if(record.bodyId===BELT_BODY_ID)return BELT_JOURNAL.place+' · '+featureName(record);
  return [BODY_BY_ID[record.bodyId]?.name ?? (record.bodyId==='arrokoth'?'아로코스':record.bodyId==='phobos'?'포보스':record.bodyId==='deimos'?'데이모스':record.bodyId), featureName(record)].join(' · ');
}
function isJupiterClassroomRecord(record: Observation) {
  return record.bodyId==='jupiter'&&record.measurement?.jupiterMagnetic!==undefined;
}
function isMarsSeasonsClassroomRecord(record: Observation) {
  return record.bodyId==='mars' && (record.featureId==='seasons'
    || record.measurement?.scenario===MARS_SEASONS_SCENARIO || record.measurement?.marsSeasons!==undefined);
}
function instrumentName(record: Observation) {
  if(record.measurement?.cometEscort) return COMET_ESCORT_JOURNAL.instrument;
  if(record.measurement?.solarTime)return record.measurement.solarTime.mode==='model'?'모형 비교':'실제 날짜 계산';
  if (record.measurement?.landing || record.measurement?.probeLanding) return '착륙 기록';
  if(record.measurement?.surface?.format === 'experiment')return '표면 탐사';
  if(record.measurement?.marsSurface)return surfaceInstrumentName(record);
  return isJupiterClassroomRecord(record)?'북극 자외선 재현':T.instrumentNames[record.instrument]??T.dataUnknown;
}
function date(value: string | undefined) {
  if (!value) return T.dataUnknown;
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? d.toLocaleString('ko-KR') : T.dataUnknown;
}

function PhobosPair({record,records}:{record:Observation;records:Observation[]}) {
  const e=record.measurement?.phobos;
  if(record.bodyId!=='phobos'||!e)return null;
  const first=e.stage==='rim'?record:records.find(r=>r.id===e.baselineId&&phobosPhotoOf(r)?.stage==='rim');
  const second=e.stage==='floor'?record:records.find(r=>phobosPhotoOf(r)?.stage==='floor'&&r.measurement.phobos?.baselineId===record.id);
  if(!record.photo?.size)return <p role="status">사진 참조가 끊겼어요. 다시 직접 비행해 촬영할 수 있어요.</p>;
  if(!first?.photo?.size||!second?.photo?.size)return e.stage==='floor'?<p>기준 사진이 없어요. 보관된 현재 사진은 계속 볼 수 있어요.</p>:null;
  return <section aria-label="스틱니 두 촬영 구도 비교" data-testid="journal-phobos-pair">
    <h4>스틱니 관측 사진 비교</h4>
    <div className="phobos-photo-pair">
      <figure><Photo record={first}/><figcaption>테두리 전체</figcaption></figure>
      <figure><Photo record={second}/><figcaption>다른 위치에서 본 바닥</figcaption></figure>
    </div><p>우주선을 이동하면서 테두리에 가린 지형이 어떻게 달라졌는지 비교해 보세요.</p>
  </section>;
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

function RecordDetail({ record, records, onReload, onSaveNote, onObserve, onDeimosLighting }: Pick<Props,'records'|'onReload'|'onSaveNote'|'onObserve'> & {record: Observation;onDeimosLighting?:(recordId?:string)=>void}) {
  const [note, setNote] = useState(()=>noteDrafts.get(record.id) ?? record.note ?? '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const m = record.measurement;
  const lunarSite = record.world?.region === 'mare-tranquillitatis';
  const surfaceRecord=record.bodyId==='mars'&&m?.marsSurface!==undefined;
  const sunset=isMarsSunsetMeasurement(m?.marsSunset)?m.marsSunset:null;
  const ioVolcano=ioVolcanoOf(record);
  const titan=titanRainOf(record);
  const jupiter=jupiterMagneticOf(record);
  const moon=moonPhasesOf(record);
  const marsSeasons=marsSeasonsOf(record);
  const marsSeasonsClassroomRecord=isMarsSeasonsClassroomRecord(record);
  const marsMoonsClassroomRecord=record.bodyId==='mars'&&m?.marsMoons!==undefined;
  const deimosLightingRecord=record.bodyId==='mars'&&m?.deimosLighting!==undefined;
  const beltRecord=record.bodyId===BELT_BODY_ID;
  const jovianRecord=record.bodyId===JOVIAN_BODY_ID;
  const cometRecord=record.bodyId==='comet' && m?.cometEscort!==undefined;
  const remainingPhase=missingPhase(record, records);
  const remainingChannel=missingTitanChannel(record,records);
  const jupiterClassroomRecord=isJupiterClassroomRecord(record);
  const titanClassroomRecord=record.bodyId==='titan'&&m?.titanRain!==undefined;
  const moonClassroomRecord=record.bodyId==='moon'&&m?.moonPhases!==undefined;
  const ioClassroomRecord=record.bodyId==='io'&&record.instrument==='thermal'&&m?.ioVolcano!==undefined;
  let viewLabel=record.world?.viewKind==='fixed'?T.fixedView:record.world?.viewKind==='flight'?T.flightView:T.dataUnknown;
  if(marsMoonsClassroomRecord)viewLabel=m?.marsMoons?.kind==='same-sol-comparison'?'화성 현지 시각 비교 · 모형':'화성 적도 관측 · 모형';
  if(beltRecord)viewLabel=BELT_JOURNAL.viewKind;
  if(jovianRecord)viewLabel=JOVIAN_JOURNAL.viewKind;
  if(cometRecord)viewLabel=COMET_ESCORT_JOURNAL.viewKind;
  if(deimosLightingRecord)viewLabel='데이모스 고정 구도 · 교육 모형';
  if(sunset)viewLabel=record.world?.viewKind==='fixed'?'착륙지 비교 · 간소화 보기':'착륙지 3D 비교 관측';
  if(ioClassroomRecord)viewLabel=ioVolcano?(ioVolcano.renderMode==='2d'?'화산 재현 · 간소화 보기':'화산 재현 · 3D 관측'):T.dataUnknown;
  if(titanClassroomRecord)viewLabel=titan?(titan.renderMode==='webgl'?'타이탄 유역 · 3D 관측':titan.renderMode==='2d'?'타이탄 유역 · 간소화 보기':'타이탄 유역 · 텍스트 관측'):T.dataUnknown;
  if(jupiterClassroomRecord)viewLabel=jupiter?('북극 자외선 재현 · '+(jupiter.renderMode==='webgl'?'3D 관측':jupiter.renderMode==='2d'?'간소화 보기':'텍스트 관측')):T.dataUnknown;
  if(m?.surface?.format === 'experiment')viewLabel='표면 탐사 · 교육용 모형';
  if(surfaceRecord)viewLabel='예제로 분화구 · 교육용 표면 관측';
  if(lunarSite)viewLabel='고요의 바다 · 달 표면';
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
    {m?.landing && record.photo?.size ? <p className="journal-meta">풍경 사진 · 교육용 모형</p> : null}
    {!surfaceRecord&&!titanClassroomRecord&&!jupiterClassroomRecord&&!moonClassroomRecord&&!marsSeasonsClassroomRecord&&!marsMoonsClassroomRecord&&!deimosLightingRecord&&!beltRecord&&!jovianRecord&&!cometRecord && (record.photo || record.instrument === 'optical') && <Photo record={record}/>}
    {surfaceRecord&&<SurfaceRecordDetail record={record}/>}
    <PhobosPair record={record} records={records}/>
    {marsMoonsClassroomRecord&&m?.marsMoons?.kind==='same-sol-comparison'&&<MarsSameSolRecordPreview record={m.marsMoons}/>}
    {record.bodyId==='deimos'&&record.photo?.size&&!isSessionObservation(record.id)&&onDeimosLighting&&<button className="journal-next" type="button" data-testid="journal-deimos-lighting" onClick={()=>onDeimosLighting(record.id)}>같은 지형, 다른 빛</button>}
    {titanClassroomRecord && (titan?<TitanCard record={record} detail/>:<p>{T.titanConditions}</p>)}
    {jupiterClassroomRecord && (jupiter?<JupiterCard record={record} detail/>:<p>{T.jupiterConditions}</p>)}
    {moonClassroomRecord && (moon?<MoonPhaseCard record={record} detail/>:<p>{T.moonPhasesConditions}</p>)}
    {marsSeasonsClassroomRecord && (marsSeasons?<MarsSeasonCard record={record} detail/>:<p>{T.marsSeasonsConditions}</p>)}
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
      {!lunarSite&&!surfaceRecord&&!sunset&&!ioClassroomRecord&&!titanClassroomRecord&&!jupiterClassroomRecord&&!moonClassroomRecord&&!marsSeasonsClassroomRecord&&!marsMoonsClassroomRecord&&!deimosLightingRecord&&!beltRecord&&!jovianRecord&&!cometRecord&&<><dt>{['phobos','deimos'].includes(record.bodyId)?'안전 경계까지':T.distance}</dt><dd>{Number.isFinite(record.world?.surfaceDistance) ? record.world.surfaceDistance.toFixed(3)+' U' : T.dataUnknown}</dd>
      <dt>{T.zoom}</dt><dd>{record.settings?.zoom ? record.settings.zoom+'×' : T.dataUnknown}</dd>
      <dt>{T.time}</dt><dd>{Number.isFinite(record.world?.time) ? record.world.time.toFixed(1)+' s' : T.dataUnknown}</dd></>}
      {ioVolcano&&<div className="journal-kv"><dt>비교 묶음</dt><dd data-testid="journal-io-volcano">{ioVolcano.comparisonId}</dd></div>}
      {!titan&&!jupiter&&!moon&&!marsSeasonsClassroomRecord&&details.map((d,i) => <div className="journal-kv" key={i}><dt>{d.label}</dt><dd>{d.value}</dd></div>)}
    </dl>
    {cometRecord&&!cometEscortOf(record)&&<p role="status">{isLegacyCometEscortObservation(record)?COMET_ESCORT_JOURNAL.legacy:COMET_ESCORT_JOURNAL.invalid}</p>}
    {m?.summary && <p>{m.summary}</p>}
    {!titan&&!moon&&!marsSeasonsClassroomRecord&&Boolean(values.length) && <details><summary>{T.result}</summary>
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
      {record.photo && ((['arrokoth','phobos','deimos'].includes(record.bodyId)||surfaceRecord)&&record.instrument==='optical'
        ? <small>{surfaceRecord?'화성 표면 관측에는 원본 사진이 필요해요.':record.bodyId==='deimos'?'데이모스 촬영 미션에는 사진이 필요해요.':record.bodyId==='phobos'?'스틱니 촬영 미션에는 사진이 필요해요.':'아로코스 모양 미션에는 사진이 필요해요.'}</small>
        : <><button type="button" disabled={busy} onClick={() => void save(() => retryObservation(record.id,true))}>{T.metadataOnly}</button>
          {record.bodyId==='saturn'&&record.instrument==='optical'&&<small>토성 고리 미션에는 사진이 필요해요.</small>}</>)}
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
  const moon=id==='moon-phases';
  const marsSeasons=id==='mars-seasons';
  const belt=isBeltMissionId(id);
  const jovian=isJovianMissionId(id);
  const probeLanding=isProbeLandingMissionId(id);
  const comet=id==='comet-measure-first';
  const priorRecordIds=Array.isArray(previous?.recordIds)?previous.recordIds.filter(key=>typeof key==='string'):[];
  const previousPair = previous && (!direct || (!magnetic && id!=='io' && !titan && !jupiter && !moon && !marsSeasons)) &&
    (!comet || priorRecordIds.length === 2 && priorRecordIds.every(key=>records.some(r=>r.id===key && cometEscortOf(r))));
  const draftKey = id+'/'+(direct?comparisonId??'activity':'journal');
  const [draft,setDraft] = useState<MissionDraft>(()=>{
    const initial=missionDrafts.get(draftKey)??{
      picked:previousPair ? priorRecordIds : [],
      answer:previousPair && Number.isInteger(previous.answer) ? previous.answer : null,
      explanation:previousPair && typeof previous.explanation==='string' ? previous.explanation : ''
    };
    if(probeLanding&&!previousPair&&!missionDrafts.has(draftKey))return {...initial,picked:probeLandingPair(id,records).flatMap(r=>r?[r.id]:[])};
    if(comet&&!previousPair&&!missionDrafts.has(draftKey))return {...initial,picked:suggestedCometEscortRecords(records)??[]};
    if(jovian&&!previousPair&&!missionDrafts.has(draftKey))return {...initial,picked:suggestedJovianRecords(id,records)??[]};
    if(belt&&!previousPair&&!missionDrafts.has(draftKey))return {...initial,picked:suggestedBeltRecords(id,records)??[]};
    if(moon&&direct)return {...initial,picked:suggestedMoonRecords(records)??[]};
    if(marsSeasons&&direct)return {...initial,picked:suggestedMarsSeasonRecords(records)??[]};
    return initial;
  });
  const {picked,answer,explanation}=draft;
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const edited = useRef(missionDrafts.has(draftKey)&&!((moon||marsSeasons)&&direct));
  useEffect(()=>{
    if(previousPair || edited.current)return;
    const suggested=comet?suggestedCometEscortRecords(records):jovian?suggestedJovianRecords(id,records):belt?suggestedBeltRecords(id,records):magnetic?suggestedMagneticRecords(id,records,comparisonId):
      titan&&direct?suggestedTitanRecords(records,comparisonId):jupiter&&direct?suggestedJupiterRecords(records,comparisonId):moon&&direct?suggestedMoonRecords(records):marsSeasons&&direct?suggestedMarsSeasonRecords(records):null;
    if(suggested)setDraft(current=>({...current,picked:suggested}));
  },[id,magnetic,titan,jupiter,moon,marsSeasons,belt,jovian,comet,direct,previousPair,records,comparisonId]);
  const selected = picked.map(key => records.find(r => r.id===key)).filter((r):r is Observation => Boolean(r));
  const evidence = missionEvidence(id,selected);
  const displayed = magnetic ? orderedMagneticRecords(selected) : titan ? orderedTitanRecords(selected) : jupiter ? orderedJupiterRecords(selected) : moon ? orderedMoonRecords(selected) : marsSeasons ? orderedMarsSeasonRecords(selected) : selected;
  const surface=surfaceMission(id);
  const candidates = probeLanding ? probeLandingCandidates(id,records) : surface ? records.filter(r=>surfaceCandidate(r,surface.kind)) : ['seasonal-constellations','eclipse-comparison','galilean-positions'].includes(id)
    ? records.filter(r=>r.measurement?.solarTime?.id===id) : comet ? cometEscortMissionRecords(records) : jovian ? jovianMissionRecords(id,records) : belt ? beltMissionRecords(id,records) : magnetic ? records.filter(r => r.measurement?.earthMagnetic?.experiment===(id==='earth-inclination'?'inclination':'pressure')) : titan ? records.filter(r=>r.bodyId==='titan') : jupiter ? records.filter(r=>r.bodyId==='jupiter') : moon ? orderedMoonRecords(records.filter(r=>moonPhasesOf(r))) : marsSeasons ? orderedMarsSeasonRecords(records.filter(r=>marsSeasonsOf(r))) : id==='arrokoth-shape'?records.filter(r=>r.bodyId==='arrokoth'):records;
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
  function edit(changes:Partial<MissionDraft>) {
    const nextDraft={...draft,...changes};
    missionDrafts.set(draftKey,nextDraft);
    edited.current=true;
    setDraft(nextDraft);
    setStatus('');
  }
  function select(recordId: string) {
    edit({picked:picked.includes(recordId)?picked.filter(key=>key!==recordId):(belt||jovian||comet)?[...picked.slice(-1),recordId]:[...picked,recordId]});
  }
  async function submit() {
    if (!evidence.ok || answer === null || !explanation.trim() || saving) return;
    setSaving(true);
    try {
      const result = validateMission(id,selected,answer);
      if((surface||jupiter||moon||marsSeasons||belt||jovian||probeLanding||id==='venus-three-layers')&&!result.ok) {
        setStatus(result.reason);
        return;
      }
      if((jovian||surface)&&selected.some(record=>isSessionObservation(record.id))){setStatus('근거 기록을 먼저 저장해 주세요.');return;}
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
    <h3>{mission.title}</h3>{mission.bigQuestion&&<p><strong className="journal-tag">큰 질문</strong> · {mission.bigQuestion}</p>}<p>{mission.prompt}</p>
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
        return <label key={r.id}>
        <input data-testid={'mission-pick-'+r.id} type="checkbox" checked={picked.includes(r.id)} disabled={saving || (!belt && !jovian && !comet && !picked.includes(r.id) && selected.length>=2)} onChange={()=>select(r.id)}/>
        <span>{place(r)}<small>{instrumentName(r)} · {date(r.createdAt)}</small>
          {surface&&<small>{r.measurement.summary}</small>}
          {probeLanding&&<small>{probeLandingMetrics(id,r).map(part=>part.label+' '+part.value).join(' · ')}</small>}
          {ioVolcano&&<small>화산 재현 · {ioVolcano.plumeTimeSec.toFixed(1)}초 · {r.measurement.values[0]} {r.measurement.unit} · 묶음 {ioVolcano.comparisonId.slice(-8)}</small>}
          {titanData&&<small>{titanData.eventTimeSec}초 · 묶음 {titanData.comparisonId.slice(-8)}</small>}
          {titan&&!titanData&&<small>{T.titanConditions}</small>}
          {jupiterData&&<small>이오 위치 {jupiterData.ioLongitudeDeg}° · 묶음 {jupiterData.comparisonId.slice(-8)}</small>}
          {jupiter&&!jupiterData&&<small>{T.jupiterConditions}</small>}
        </span>
      </label>})}</div>
    </fieldset>
    {displayed.length>0 && <div className="journal-comparison" aria-label={T.observationPair}>{displayed.map(r=><div key={r.id}>
      <strong>{place(r)}</strong>
      <small>{date(r.createdAt)}</small>
      {magnetic && <MagneticCard record={r}/>}
      {titan && <TitanCard record={r}/>}
      {jupiter && <JupiterCard record={r}/>}
      {moon && <MoonPhaseCard record={r}/>}
      {marsSeasons && <MarsSeasonCard record={r}/>}
      {probeLanding&&probeLandingMetrics(id,r).map(part=><small key={part.label}>{part.label} · {part.value}</small>)}
      {r.photo?.size&&!isJupiterClassroomRecord(r)&&!moon&&!marsSeasons ? <Photo record={r}/> : null}
      {!magnetic && <><p>{r.measurement?.summary ?? T.dataUnknown}</p>
        {!titanRainOf(r)&&!jupiterMagneticOf(r)&&!moon&&!marsSeasons&&Array.isArray(r.measurement?.details)&&r.measurement.details.map((part,i)=>typeof part?.label==='string'&&typeof part?.value==='string'?<small key={i}>{part.label} · {part.value}</small>:null)}</>}
      <button type="button" onClick={()=>onDetail(r.id)}>{T.view}</button>
    </div>)}</div>}
    <p className="journal-verdict" aria-live="polite">{evidence.reason}</p>
    {comet&&!evidence.ok&&<p>{COMET_ESCORT_JOURNAL.observe}</p>}
    {jovian&&evidence.ok&&onObserve&&<button type="button" data-testid="jovian-mission-observe" onClick={()=>onObserve(id,JOVIAN_MISSION_VIEW[id])}>{JOVIAN_TEXT.journal.fromCommon}</button>}
    {next&&(onObserve||next.detailId)&&<button className="journal-next" type="button" data-testid="journal-mission-observe"
      onClick={()=>next.detailId?onDetail(next.detailId):onObserve?.(id,next.siteId,undefined,undefined,next.reference)}>{next.label}</button>}
    {action && onObserve && <button type="button" data-testid="magnetic-observe" onClick={()=>onObserve(id,action.siteId,action.pressure)}>{
      id==='earth-pressure'&&!comparisonId?'새 고정 관측에서 두 압력 기록 시작':action.label
    }</button>}
    {titan && !evidence.ok && evidence.reason===T.titanSource && radarEvidence && <button type="button" data-testid="titan-mission-source" onClick={()=>onDetail(radarEvidence.id)}>온타리오 호수 분광 자료 연결하기</button>}
    {titan && !evidence.ok && evidence.reason!==T.titanSource && onObserve && <button type="button" data-testid="titan-mission-observe"
      onClick={()=>onObserve(id,titanNext??'watershed',undefined,(titanReference && titanRainOf(titanReference)?.comparisonId)??comparisonId,titanReference)}>
      {titanNext==='radar'?'레이더 비교 이어하기':titanNext==='optical'?'광학 경로 관측 이어하기':'타이탄 유역으로 돌아가기'}</button>}
    {jupiter&&onObserve&&<button type="button" data-testid="jupiter-mission-observe"
      onClick={()=>onObserve(id,'magnetic',undefined,jupiterGroup,jupiterReference,jupiterNext)}>
      {jupiterNext?'위치 '+jupiterNext+' 관측 이어하기':jupiterGroup?'이 묶음의 북극 지도 보기':'목성 자기장 수업 열기'}</button>}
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
    const data=jupiterMagneticOf(record)??(validTitanRecord(record)?record.measurement.titanRain:null);
    if(!data || (active?.comparisonId && data.comparisonId!==active.comparisonId))continue;
    const key=record.bodyId+'/'+data.comparisonId;
    const group=groups.get(key)??{first:record,parts:new Set<string>()};
    group.parts.add('phaseId' in data?data.phaseId:data.channel);
    groups.set(key,group);
  }
  for(const group of groups.values())if(group.parts.size===1)return group.first;
}

export function JournalPanel({ records, onClose, onSaveNote, onReload, initialMission, initialRecordId, comparisonId, onObserve,
  returnLabel=T.dismiss,onReturnToActivity,onStartObservation,activeActivity,onDeimosLighting,onNavigateBody }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const visits=useRef(new Map<string,{scroll:number;focus:HTMLElement|null;testId:string|undefined}>());
  const restore=useRef(false);
  const [detailId,setDetailId] = useState<string|null>(initialRecordId??null);
  const [missionId,setMissionId] = useState<MissionId|null>(initialMission??null);
  const [missionView,setMissionView] = useState(Boolean(initialMission));
  const [dashboardView,setDashboardView] = useState(false);
  const [conclusions,setConclusions] = useState<MissionConclusion[]>([]);
  const [surfaceRuns,setSurfaceRuns]=useState<SurfaceRun[]>([]);
  const [surfaceOnly,setSurfaceOnly]=useState(false);
  const displayedRecords=surfaceOnly?records.filter(item=>item.measurement?.marsSurface):records;
  const [ready,setReady] = useState(false);
  const [readAttempt,setReadAttempt]=useState(0);
  const [readError,setReadError]=useState(false);
  const reloadRef=useRef(onReload);
  useLayoutEffect(()=>{reloadRef.current=onReload;},[onReload]);
  const detail = records.find(r=>r.id===detailId);
  const screen=detailId?'record/'+detailId:missionId?'mission/'+missionId:missionView?'missions':dashboardView?'dashboard':surfaceOnly?'surface-records':'records';
  const partial=React.useMemo(()=>unfinishedRecord(records,activeActivity),[records,activeActivity]);
  const jupiter=partial&&jupiterMagneticOf(partial);
  const titan=partial&&titanRainOf(partial);
  useEffect(() => {
    const el = dialog.current;
    const launcher = document.activeElement;
    if (el && !el.open) el.showModal();
    return () => { el?.close(); if(launcher instanceof HTMLElement && launcher.isConnected && !launcher.closest('[inert]')) launcher.focus({preventScroll:true}); };
  }, []);
  useEffect(()=>{
    let current=true;
    void Promise.all([listConclusions(),reloadRef.current(),listSurfaceRuns()]).then(([items,,runs])=>{
      if(!current)return;
      setConclusions(items);
      setSurfaceRuns(runs);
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
    remember();setMissionView(missions);setDashboardView(false);setMissionId(null);setSurfaceOnly(false);
  }
  function showDashboard() {
    remember();setDashboardView(true);setMissionView(false);setMissionId(null);setSurfaceOnly(false);
  }
  function openDashboardMission(id:MissionId) {
    switchTab(true);setMissionId(id);
  }
  const backLabel=detailId?(missionId?'비교 중인 미션으로':'관측 기록으로'):missionId?'관측 미션 목록으로':returnLabel;
  return <dialog ref={dialog} className={'discovery-journal'+(dashboardView&&!detailId?' discovery-journal--dashboard':'')} data-testid="journal-dialog" aria-labelledby="journal-heading"
    onCancel={e=>{e.preventDefault();goBack();}} onKeyDown={e=>e.stopPropagation()}>
    <header><h2 id="journal-heading">{T.title}</h2>
      <button type="button" ref={back} data-testid="journal-back" onClick={goBack}>{backLabel}</button></header>
    {(detailId||missionId)&&onReturnToActivity&&<button className="journal-origin" type="button" data-testid="journal-return-activity" onClick={onReturnToActivity}>{returnLabel}</button>}
    {!detailId && <nav aria-label={T.title}>
      <button type="button" aria-pressed={dashboardView} data-testid="journal-dashboard-tab" onClick={showDashboard}>탐사 현황</button>
      <button type="button" aria-pressed={!dashboardView&&!missionView&&!surfaceOnly} onClick={()=>switchTab(false)}>{T.observations} ({records.length})</button>
      {(import.meta.env.VITE_MARS_SURFACE_ENABLED!=='0'||records.some(item=>item.measurement?.marsSurface)||surfaceRuns.some(run=>run.conclusion))&&<button type="button" aria-pressed={!dashboardView&&!missionView&&surfaceOnly} data-testid="journal-surface-filter" onClick={()=>{remember();setDashboardView(false);setMissionView(false);setMissionId(null);setSurfaceOnly(true);}}>화성 표면 ({records.filter(item=>item.measurement?.marsSurface).length})</button>}
      <button type="button" aria-pressed={missionView} onClick={()=>switchTab(true)}>{T.missions}</button>
    </nav>}
    {!ready&&<p role="status">{T.loading}</p>}
    {ready&&readError&&<div className="journal-storage" data-testid="journal-storage-unavailable">
      <p>기기에 저장된 일지를 읽을 수 없어요. 지금 확인할 수 있는 기록을 표시해요.</p>
      <button type="button" onClick={()=>{setReady(false);setReadAttempt(n=>n+1);}}>일지 다시 읽기</button></div>}
    {detail && <RecordDetail key={detail.id} record={detail} records={records} onSaveNote={onSaveNote} onReload={onReload} onObserve={onObserve} onDeimosLighting={onDeimosLighting??((recordId)=>{onClose();document.dispatchEvent(new CustomEvent('solar:observe-activity',{detail:{bodyId:'mars',activityId:'deimos-lighting',recordId}}));})}/>}
    {ready&&detailId&&!detail&&<p role="status">이 기록을 찾을 수 없어요. 관측 기록에서 다시 선택하세요.</p>}
    <div hidden={Boolean(detailId)||!ready}>
      {dashboardView&&ready ? <React.Suspense fallback={<p role="status">탐사 현황을 계산하는 중</p>}><ExplorationDashboard records={records} conclusions={conclusions} runs={surfaceRuns} readError={readError}
        onNavigate={onNavigateBody??((id,activityId)=>navigateFromDashboard(id,onClose,activityId))}
        onMission={openDashboardMission} onMissions={()=>switchTab(true)}/></React.Suspense>
        : !missionView ? <div className="journal-records">
        {surfaceOnly&&surfaceRuns.filter(run=>run.conclusion).map(run=><details key={run.id} className="journal-prior journal-surface-conclusion" data-testid={'journal-surface-conclusion-'+run.id}>
          <summary>탐구 결과 · {date(run.conclusion?.completedAt)}</summary>
          <h4>내가 본 것</h4><p className="journal-free-text">{run.conclusion?.observed}</p>
          <h4>내 해석</h4><p className="journal-free-text">{run.conclusion?.interpretation}</p>
          {run.conclusion?.question&&<><h4>더 확인할 것</h4><p className="journal-free-text">{run.conclusion.question}</p></>}
          <h4>연결된 관측 증거</h4>
          {run.conclusion?.recordIds.map(id=>{const item=records.find(r=>r.id===id);return item?<button key={id} type="button" onClick={()=>showDetail(id)}>{place(item)} {id===run.conclusion?.citedRecordId?' · 지목한 근거':''}</button>:<p key={id}>관측 기록을 읽을 수 없어요.</p>;})}
        </details>)}
        {!displayedRecords.length && <div className="journal-empty"><p>{readError?'이 탭에서 확인할 수 있는 기록이 없어요.':T.noRecords}</p>
          {onStartObservation&&<button className="journal-next" type="button" data-testid="journal-start-observation" onClick={onStartObservation}>첫 관측 시작</button>}</div>}
        {displayedRecords.map(r=><article className="journal-row" key={r.id}><button data-testid={'journal-record-'+r.id} type="button" onClick={()=>showDetail(r.id)}>
          <strong>{place(r)}</strong><small>{instrumentName(r)} · {date(r.createdAt)}</small>
          <span className="journal-tag">{T.kinds[r.measurement?.kind] ?? T.dataUnknown}</span>
          <small>{isSessionObservation(r.id)?T.memory:T.saved}</small>
        </button>{onObserve && partial?.id===r.id && jupiter && <button type="button" data-testid="journal-resume-incomplete"
          onClick={()=>onObserve('jupiter-io-footprint','magnetic',undefined,jupiter.comparisonId,r,jupiter.phaseId==='A'?'B':'A')}>
          위치 {jupiter.phaseId==='A'?'B':'A'} 관측 이어하기</button>}
        {onObserve && partial?.id===r.id && titan && <button type="button" data-testid="journal-resume-incomplete"
          onClick={()=>onObserve('titan-cycle',titan.channel==='optical'?'radar':'optical',undefined,titan.comparisonId,r)}>
          {titan.channel==='optical'?'레이더 비교 이어하기':'광학 경로 관측 이어하기'}</button>}</article>)}
      </div> : missionId && ready ? <MissionWork key={missionId+'/'+(comparisonId??'')} id={missionId} records={records} previous={conclusions.find(c=>c.id===missionId)} direct={initialMission===missionId} comparisonId={comparisonId} onObserve={onObserve}
        onDetail={showDetail} onReload={onReload} onSubmitted={c=>setConclusions(items=>[...items.filter(item=>item.id!==c.id),c])}/>
        : <div className="journal-records">{MISSIONS.map(m=>{
          const conclusion=conclusions.find(c=>c.id===m.id);
          return <button key={m.id} type="button" data-testid={'mission-'+m.id} onClick={()=>{remember();setMissionId(m.id);}}>
            <strong>{m.title}</strong>{m.bigQuestion&&<small>큰 질문 · {m.bigQuestion}</small>}<small>{isSessionConclusion(m.id)?T.volatileConclusion:conclusion?.completed?T.completed:conclusion?T.revisit:'결론 작성 전'}</small>
          </button>;
        })}</div>}
    </div>
  </dialog>;
}

export default JournalPanel;
