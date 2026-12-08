import React, {useState} from 'react';
import { MARS_MOONS, MARS_EQUATOR_KM, marsMoonSample, moonComparisonMeasurement, type MarsMoon, type MarsSameSolRecord } from './marsMoons';
import './marsMoons.css';

const MOONS=['phobos','deimos'] as const;
export function OrbitDiagram({time,selected,enlarge,testIdPrefix='mars-moons'}:{time:number;selected:MarsMoon;enlarge:boolean;testIdPrefix?:string}){
  const cx=160,cy=126,R=105;
  const scale=R/MARS_MOONS.deimos.orbitKm;
  const sample=marsMoonSample(selected,time);
  const point=(angle:number,r:number)=>[cx+Math.cos(angle)*r,cy-Math.sin(angle)*r] as const;
  const observer=point(sample.observerAngle,MARS_EQUATOR_KM*scale);
  const chosen=point(sample.orbitAngle,MARS_MOONS[selected].orbitKm*scale);
  return <figure className="mars-moons-figure">
    <svg viewBox="0 0 320 253" role="img" aria-label="화성 북극 위에서 바라본 두 위성의 순행 궤도와 적도 관측자의 위치" data-testid={testIdPrefix+'-orbit'}>
      <rect x="0" y="0" width="320" height="253" rx="12" fill="#081019"/>

      <circle cx={cx} cy={cy} r={MARS_EQUATOR_KM*scale} fill="#b75e3d" stroke="#f3b98e"/>
      <circle cx={cx} cy={cy} r={MARS_MOONS.phobos.orbitKm*scale} fill="none" stroke="#f0d4a9" strokeWidth="1.5"/>
      <circle cx={cx} cy={cy} r={R} fill="none" stroke="#94c7ef" strokeWidth="1.5" strokeDasharray="5 4"/>
      {[R,MARS_MOONS.phobos.orbitKm*scale].map(r=><path key={r} d={`M${cx+5} ${cy-r-3} L${cx-2} ${cy-r} L${cx+5} ${cy-r+3}`} stroke="#f5f6f8" fill="none" strokeWidth="1.6"/>)}

      <line x1={observer[0]} y1={observer[1]} x2={chosen[0]} y2={chosen[1]} stroke={sample.visible?'#f7efc7':'#7b8a95'} strokeDasharray={sample.visible?'none':'3 4'} />
      <circle cx={observer[0]} cy={observer[1]} r="3" fill="#ffdf89" stroke="#704c29"/>
      <line x1={observer[0]} y1={observer[1]} x2={observer[0]} y2={observer[1]-14} stroke="#fce6ab" strokeWidth="1.5"/>
      <path d={`M${observer[0]} ${observer[1]-14} l10 4 -10 4 Z`} fill="#fce6ab"/>
      {MOONS.map(id=>{
        const s=marsMoonSample(id,time);
        const [x,y]=point(s.orbitAngle,MARS_MOONS[id].orbitKm*scale);
        const size=enlarge?7:4;
        return <g key={id} data-moon={id} data-selected={selected===id}>
          {selected===id&&<circle cx={x} cy={y} r={size+4} fill="none" stroke="#f5f6f8" strokeWidth="1"/>}
          {id==='phobos'?<circle cx={x} cy={y} r={size} fill="#f0d4a9"/>:<path d={`M${x} ${y-size} L${x+size} ${y} L${x} ${y+size} L${x-size} ${y} Z`} fill="#94c7ef"/>}
        </g>
      })}
      <text x="12" y="15" fill="#cfd9e5" fontSize="10">북극에서 본 순행 방향 ↺</text>
      <text x="160" y="150" fill="#f6cbad" fontSize="10" textAnchor="middle">화성</text>
      <g fontSize="10.5" fill="#d6e2ed"><circle cx="15" cy="237" r="4" fill="#f0d4a9"/><text x="23" y="241">포보스</text>
      <path d="M86 233l4 4 -4 4 -4 -4Z" fill="#94c7ef"/><text x="93" y="241">데이모스</text>
      <path d="M158 244v-12l9 4 -9 4" fill="#fce6ab"/><text x="176" y="241">적도 관측자</text></g>
    </svg>
    <figcaption>북극 위에서 본 공전과 자전 · 위성 표식 크기는 가독성을 위해 늘렸습니다.</figcaption>
  </figure>;
}
export function SkyDiagram({time,selected,enlarge,testIdPrefix='mars-moons'}:{time:number;selected:MarsMoon;enlarge:boolean;testIdPrefix?:string}){
  const s=marsMoonSample(selected,time);
  const rad=s.altitude*Math.PI/180;
  const x=160+(s.direction==='west'?-1:s.direction==='east'?1:0)*139*Math.cos(rad);
  const y=141-115*Math.sin(rad);
  const r=enlarge?9:5;
  return <figure className="mars-moons-figure">
    <svg viewBox="0 0 320 176" role="img" aria-label={`화성 적도 하늘 · ${MARS_MOONS[selected].name} ${s.visible?s.altitude.toFixed(1)+'도':'지평선 아래'}`} data-testid={testIdPrefix+'-sky'} data-altitude={s.altitude.toFixed(4)} data-visible={s.visible}>
      <rect width="320" height="176" rx="12" fill="#081019"/>
      <path d="M21 141 A139 115 0 0 1 299 141" fill="none" stroke="#668598" strokeDasharray="4 5"/>
      <path d="M15 142 Q57 135 100 142 T177 142 T250 140 T305 142 v18 H15Z" fill="#8b482f"/>
      <line x1="160" y1="26" x2="160" y2="142" stroke="#6b889a" strokeDasharray="3 5"/>
      <line x1="9" x2="311" y1="142" y2="142" stroke="#f4baa0"/>
      {s.visible&&(selected==='phobos'?<circle data-testid={testIdPrefix+'-visible-marker'} cx={x} cy={y} r={r} fill="#f0d4a9"/>:<path data-testid={testIdPrefix+'-visible-marker'} d={`M${x} ${y-r}l${r} ${r} -${r} ${r} -${r} -${r}Z`} fill="#94c7ef"/>)}
      {!s.visible&&<text x="160" y="95" textAnchor="middle" fill="#d4e1ea" fontSize="15">지평선 아래</text>}
      <g fill="#dce7ed" fontSize="10.5"><text x="160" y="17" textAnchor="middle">머리 위 · 90°</text><text x="14" y="169">서쪽</text><text x="306" y="169" textAnchor="end">동쪽</text></g>
    </svg>
    <figcaption>같은 모형 시각에 적도 관측자가 보는 하늘 · 위성 표식 확대</figcaption>
  </figure>;
}


/** Recreate a saved observation only when the exact initial conditions and model version validate. */
export function MarsSameSolRecordPreview({record}:{record:MarsSameSolRecord}){
  const [selected,setSelected]=useState<MarsMoon>('deimos');
  if(!moonComparisonMeasurement(record))return <p>기록 당시의 모형 버전과 저장 결과를 아래에 표시합니다. 현재 모형으로 재현할 수 없는 기록입니다.</p>;
  return <section className="mars-moons-journal-preview" aria-label="같은 시각 관측 재현" data-testid="journal-mars-moons-replay">
    <h4>저장된 모형 시각 다시 보기 · {record.solIndex}솔 {record.localMeanSolarTime}</h4>
    <div className="mars-moons-row" aria-label="저장한 시각의 위성 선택">{MOONS.map(moon=><button type="button" key={moon} aria-pressed={moon===selected} onClick={()=>setSelected(moon)}>{MARS_MOONS[moon].name}</button>)}</div>
    <div className="mars-moons-replay-diagrams">
      <OrbitDiagram time={record.elapsedHours} selected={selected} enlarge testIdPrefix="journal-mars-moons"/>
      <SkyDiagram time={record.elapsedHours} selected={selected} enlarge testIdPrefix="journal-mars-moons"/>
    </div>
    <p>{MARS_MOONS[selected].name} · {record[selected].altitudeDegrees.toFixed(1)}° · {record[selected].visible?'지평선 위':'지평선 아래'}</p>
  </section>;
}
