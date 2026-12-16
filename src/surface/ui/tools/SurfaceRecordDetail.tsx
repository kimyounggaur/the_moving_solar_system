import React from 'react';
import type { Observation } from '../../../exploration/types';
import { validSurfaceResult } from '../../core/instruments/mars';
import { SurfaceEvidence } from './InstrumentTools';

const siteNames = { A: 'A · 층이 드러난 바위', B: 'B · 비교 암석', C: 'C · 레이더 주행로', free: '자유 관측' } as const;
const instrumentNames = { opticalPhoto: 'Mastcam-Z 광학 관측', rockPair: 'SuperCam 암석 분석', radarLine: 'RIMFAX 지하 탐사' } as const;

export function surfaceRecordName(record: Observation): string {
  const data=record.measurement.marsSurface;
  return data?.schema===1 ? siteNames[data.siteId]??'저장된 관측' : '저장된 관측';
}
export function surfaceInstrumentName(record:Observation):string {
  const kind=record.measurement.marsSurface?.kind;
  return kind ? instrumentNames[kind]??'지표 관측' : '지표 관측';
}
export function SurfaceRecordDetail({record}:{record:Observation}) {
  const data=record.measurement.marsSurface;
  if(!data || !validSurfaceResult(data,record.photo))return <p role="status">저장된 표면 관측 형식을 읽을 수 없어요. 기록의 제목·출처·날짜를 확인하세요.</p>;
  return <section className="journal-surface-detail" aria-label="화성 표면 관측 자료" data-testid="journal-surface-detail">
    <p className="journal-tag">{data.origin==='lightweight'?'경량 모의 관측':'교육용 시뮬레이션'}</p>
    <dl className="journal-values">
      <dt>관측 위치(m)</dt><dd>X {data.poseM[0].toFixed(2)} · Y {data.poseM[1].toFixed(2)} · Z {data.poseM[2].toFixed(2)}</dd>
      <dt>차체 방위</dt><dd>{data.headingDeg.toFixed(1)}°</dd>
      <dt>지도 버전</dt><dd>{data.mapId} · {data.mapVersion}</dd>
    </dl>
    {data.kind==='radarLine'&&<p>{data.distanceM.toFixed(2)} / 20m · {data.complete?'측선 완료':'부분 관측'}</p>}
    <SurfaceEvidence result={data} photo={record.photo}/>
  </section>;
}
