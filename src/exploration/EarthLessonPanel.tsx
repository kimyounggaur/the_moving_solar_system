import React, { useId, useMemo } from 'react';
import { earthBoundary, earthInclination, earthMagneticSite, earthRelativePosition, magnetopauseRadius, pressureNose, pressureRegionName, traceEarthField } from './earthMagnetic';
import type { MissionId, PressureLevel, Vec3, WorldSample } from './types';

const RE = 'R_E';
const latitudeText = (value:number)=>Math.abs(value)<.05?'0.0°':`${value.toFixed(1)}°`;
const heading = (value:number) => Math.abs(value)<.05 ? '0.0°' : `${value>0?'아래로':'위로'} ${Math.abs(value).toFixed(1)}°`;
const dot=(a:Vec3,b:Vec3)=>a.reduce((sum,value,index)=>sum+value*b[index],0);
const unit=(v:Vec3)=>v.map(n=>n/Math.hypot(...v)) as unknown as Vec3;
const axis=unit(earthMagneticSite('mag_equator')!);
const north=unit(earthMagneticSite('mag_north')!.map((n,i)=>n-Math.cos(50*Math.PI/180)*1.4*axis[i]) as unknown as Vec3);

function Needle({inclination}:{inclination:number}) {
  const id=useId();
  const angle=inclination*Math.PI/180;
  const tipX=86+43*Math.cos(angle),tipY=54+43*Math.sin(angle);
  return <svg viewBox="0 0 172 110" role="img" aria-label={`이 지점의 수평에서 ${heading(inclination)} 기울어진 바늘`}>
    <defs><marker id={id} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0 0L5 2.5L0 5Z" fill="#7ce5ee"/></marker></defs>
    <path d="M20 54H152" stroke="#f3f6f5" strokeWidth="1.5"/><path d="M86 54V99" stroke="#a5b6bd" strokeDasharray="3 4"/>
    <text x="20" y="45" fill="#f3f6f5">이 지점의 수평</text><text x="92" y="106" fill="#a5b6bd">지표 방향</text>
    <line x1="86" y1="54" x2={tipX} y2={tipY} stroke="#7ce5ee" strokeWidth="2.5" markerEnd={`url(#${id})`}/>
    <path d="M86 50L90 54L86 58L82 54Z" fill="#fff"/>
  </svg>;
}

function pressurePath(nose:number) {
  const project=(a:number)=> {
    const r=magnetopauseRadius('earth',Math.cos(a),nose);
    return [125-r*Math.cos(a)*11,86-r*Math.sin(a)*11];
  };
  const points=Array.from({length:161},(_,i)=>project(-Math.PI+2*Math.PI*i/160));
  const visible=points.filter(p=>p[0]<=329);
  return visible.map(([x,y],i)=>`${i?'L':'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ');
}

function PressureDiagram({world}:{world:WorldSample}) {
  const lesson=world.earthLesson!;
  const p=earthRelativePosition(world);
  const sample=p&&lesson.sunDirection?earthBoundary(p,lesson.sunDirection,lesson.noseRE):null;
  const shipX=125-(sample?.radiusRE??6.5)*11;
  return <svg className="earth-lesson-static-svg" viewBox="0 0 270 188" role="img" aria-label={`교육용 자기권 단면 · ${sample?pressureRegionName(sample.boundaryRegion):'측정 불가'}`}>
    <rect x="1" y="1" width="268" height="186" rx="10" fill="#06121d" stroke="#3e6879"/>
    <g stroke="#f4c377" strokeWidth="1.6" fill="none"><path d="M8 81H23m-4 -3 4 3 -4 3M8 96H23m-4 -3 4 3 -4 3M12 55L30 48m-5 -1 5 1 -3 4M12 116L30 123m-3 -4 3 4 -5 1"/></g>
    {lesson.previousPressure&&<path d={pressurePath(pressureNose(lesson.previousPressure))} stroke="#a1b7c4" strokeDasharray="4 5" strokeWidth="1.5" fill="none"/>}
    <path d={pressurePath(lesson.noseRE)} fill="none" stroke="#80dce5" strokeWidth="2.3"/>
    <circle cx="125" cy="86" r="11" fill="#3478a7" stroke="#b6e2ec"/>
    <path d={`M${shipX} 80l6 6-6 6-6-6Z`} fill="#f6fcff" stroke="#081826" strokeWidth="1"/>
    <text x="7" y="16" fill="#f4c377">← 태양 쪽</text><text x="265" y="16" fill="#a4c1d1" textAnchor="end">반대쪽 →</text>
    <text x="125" y="110" fill="#e4f4f9" textAnchor="middle">지구</text><text x={shipX} y="106" fill="#fff" textAnchor="middle">우주선</text>
    <text x="14" y="167" fill="#b9d9e1">실선 · 현재 경계</text><text x="150" y="167" fill="#b9d9e1">점선 · 이전 경계</text>
    <text x="14" y="182" fill="#b9d9e1">교육용 모형</text>
  </svg>;
}

function InclinationDiagram({world}:{world:WorldSample}) {
  const p=earthRelativePosition(world);
  const field=p?earthInclination(p):null;
  const trace=useMemo(()=>p&&world.earthLesson?.trace?traceEarthField(p):null,[p?.[0],p?.[1],p?.[2],world.earthLesson?.trace]);
  const id=useId();
  if(!p||!field)return <p className="earth-static-instruction">관측 위치로 이동해 이 지점의 자기장을 확인하세요.</p>;
  const orthogonal=p.map((v,i)=>v-dot(p,north)*north[i]) as unknown as Vec3;
  const horizontal=Math.hypot(...orthogonal)>1e-9?unit(orthogonal):axis;
  const extent=Math.max(1.5,...(trace?.points??[p]).map(v=>Math.hypot(...v)));
  const scale=68/extent;
  const project=(v:Vec3)=>[135+dot(v,horizontal)*scale,85-dot(v,north)*scale];
  const [x,y]=project(p);
  const [dx,dy]=project(p.map((v,i)=>v+field.direction[i]*.5) as unknown as Vec3);
  return <svg className="earth-lesson-static-svg" viewBox="0 0 270 188" role="img" aria-label={`자기장 단면 · ${heading(field.inclinationDeg)}`}>
    <rect x="1" y="1" width="268" height="186" rx="10" fill="#07141e" stroke="#3e6879"/>
    <defs><marker id={id} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0 0L5 2.5L0 5Z" fill="#7ce5ee"/></marker></defs>
    <circle cx="135" cy="85" r={scale} fill="#3478a7" stroke="#b6e2ec" strokeWidth="1.2"/>
    <path d={`M135 ${85-scale}V${85+scale}`} stroke="#b3d0e0" strokeDasharray="3 5" />
    {trace&&<path d={trace.points.map((v,i)=>`${i?'L':'M'}${project(v).map(t=>t.toFixed(2)).join(' ')}`).join(' ')} fill="none" stroke="#94e9f0" strokeWidth="2"/>}
    <path d={`M${x} ${y-4}l4 4-4 4-4-4Z`} fill="#fff"/>
    <line x1={x} y1={y} x2={dx} y2={dy} stroke="#7ce5ee" strokeWidth="2" markerEnd={`url(#${id})`}/>
    <text x="12" y="18" fill="#a4c1d1">자기축 단면 · 교육용 모형</text>
    <text x="12" y="173" fill="#eaf9ff">중심 거리 {field.radiusRE.toFixed(2)} {RE} · 복각 {heading(field.inclinationDeg)}</text>
  </svg>;
}

export function EarthLessonStatic({world}:{world:WorldSample}) {
  return world.earthLesson?.experiment==='pressure'?<PressureDiagram world={world}/>:<InclinationDiagram world={world}/>;
}

export function EarthLessonSummary({world}:{world:WorldSample}) {
  const lesson=world.earthLesson,p=earthRelativePosition(world);
  if(!lesson||!p)return null;
  const field=lesson.experiment==='inclination'?earthInclination(p):null;
  const border=lesson.experiment==='pressure'&&lesson.sunDirection?earthBoundary(p,lesson.sunDirection,lesson.noseRE):null;
  return <span className="inst-earth-summary">{border?`${pressureRegionName(border.boundaryRegion)} · ${border.boundaryRE.toFixed(2)} ${RE}`:lesson.moving?'관측점으로 이동 중':field?`복각 ${heading(field.inclinationDeg)} · ${field.radiusRE.toFixed(2)} ${RE}`:'관측 지점으로 이동하세요'}</span>;
}

export function EarthLessonReadout({world}:{world:WorldSample}) {
  const lesson=world.earthLesson;
  const p=earthRelativePosition(world);
  if(!lesson)return null;
  if(lesson.experiment==='pressure') {
    const sample=p&&lesson.sunDirection?earthBoundary(p,lesson.sunDirection,lesson.noseRE):null;
    return <section className="inst-earth-readout" data-testid="earth-lesson-readout">
      <span className="inst-note">교육용 모형 · 고정 관측 중</span><strong>태양풍 압력 실험</strong>
      <p>← 태양 쪽 · 반대쪽 →</p>
      {sample&&<><p>우주선 거리 <b>{sample.radiusRE.toFixed(2)} {RE}</b></p><p>태양 쪽 경계 <b>{sample.boundaryRE.toFixed(2)} {RE}</b></p></>}
      <p role="status" data-testid="earth-lesson-status">{lesson.transitioning?'경계 변화 중 · ':''}{sample?pressureRegionName(sample.boundaryRegion):'관측 위치로 이동 중'}</p>
      <p className="inst-note">금빛 줄 · 태양풍 / 실선 · 현재 경계 / 점선 · 이전 경계</p>
    </section>;
  }
  const field=p&&earthInclination(p);
  const site=field&&world.featureId?earthMagneticSite(world.featureId):null;
  const matching=field&&site&&Math.hypot(...field.shipRE.map((v,i)=>v-site[i]))<.01;
  return <section className="inst-earth-readout" data-testid="earth-lesson-readout">
    <span className="inst-note">교육용 모형 · 지구 중심 거리</span>
    <strong>{matching?(world.featureId==='mag_equator'?'자기 적도':'북반구 고위도'):'자유 관측'}</strong>
    {lesson.moving?<p data-testid="earth-lesson-status" role="status">관측점으로 이동 중</p>:field?<>
      <p>자기위도 <b>{latitudeText(field.magLatitudeDeg)}</b> · 거리 <b>{field.radiusRE.toFixed(2)} {RE}</b></p>
      <p data-testid="earth-lesson-status">복각 <b>{heading(field.inclinationDeg)}</b></p><Needle inclination={field.inclinationDeg}/>
      <p className="inst-note">흰 선은 이 지점의 수평이에요. 바늘 끝의 기울기를 확인하세요.</p>
      {lesson.trace&&<p className="inst-note">밝은 곡선은 계측 위치를 지나는 자기장선이에요. {field.radiusRE/(Math.cos(field.magLatitudeDeg*Math.PI/180)**2)>4?'표시 범위 끝 · ':''}표시 범위는 4 {RE} 이내예요.</p>}
    </>:<p data-testid="earth-lesson-status" role="status">지구 가까이에서 자기장선을 추적할 수 있어요. 관측 위치로 이동하세요.</p>}
  </section>;
}

export function EarthLessonControls({world,returnLabel,nextAction,savedCount,globalField,busy,onApproach,onTrace,onGlobal,onPressure,onPressureChange,onReturn,onExit,onCompare}:{
  world:WorldSample;returnLabel?:string;nextAction?:string;savedCount:number;globalField:boolean;busy:boolean;onApproach:(id:string)=>void;onTrace:()=>void;onGlobal:()=>void;onPressure:()=>void;onPressureChange:(p:PressureLevel)=>void;onReturn:()=>void;onExit:()=>void;onCompare:(m:MissionId)=>void;
}) {
  const lesson=world.earthLesson;
  if(!lesson)return null;
  const pressure=lesson.experiment==='pressure';
  const p=earthRelativePosition(world);
  const sample=pressure&&p&&lesson.sunDirection?earthBoundary(p,lesson.sunDirection,lesson.noseRE):null;
  const field=!pressure&&p?earthInclination(p):null;
  return <div className="inst-earth-control-group" aria-label="지구 자기장 관측 조작">
    <div className="inst-earth-rail-main">
    {pressure?<>
      <strong className="inst-earth-caption">태양풍 압력 · 기록 {savedCount}/2</strong>
      <span data-testid="earth-lesson-rail-status" className="inst-earth-caption">{lesson.transitioning?'경계 이동 중':sample?pressureRegionName(sample.boundaryRegion):'관측점으로 이동 중'}</span>
      <button data-testid="earth-pressure-normal" className={nextAction==='normal'?'inst-main-action':undefined} disabled={busy} aria-pressed={lesson.pressure==='normal'} onClick={()=>onPressureChange('normal')}>보통</button>
      <button data-testid="earth-pressure-high" className={nextAction==='high'?'inst-main-action':undefined} disabled={busy} aria-pressed={lesson.pressure==='high'} onClick={()=>onPressureChange('high')}>높음</button>
      <button data-testid="earth-lesson-return" disabled={busy} onClick={onReturn}>복각 관측으로 돌아가기</button>
    </>:<>
      <strong className="inst-earth-caption">지구 자기장 · 기록 {savedCount}/2</strong>
      {field&&<span className="inst-earth-caption" data-testid="earth-lesson-rail-angle">복각 {heading(field.inclinationDeg)}</span>}
      <button data-testid="earth-lesson-equator" className={nextAction==='mag_equator'?'inst-main-action':undefined} disabled={busy} aria-pressed={world.featureId==='mag_equator'} onClick={()=>onApproach('mag_equator')}>{world.featureId==='mag_equator'?'자기 적도':'자기 적도로 이동'}</button>
      <button data-testid="earth-lesson-north" className={nextAction==='mag_north'?'inst-main-action':undefined} disabled={busy} aria-pressed={world.featureId==='mag_north'} onClick={()=>onApproach('mag_north')}>{world.featureId==='mag_north'?'북반구 고위도':'북반구 고위도로 이동'}</button>
      <button data-testid="earth-lesson-trace" disabled={busy||!world.available||lesson.moving||!p||!earthInclination(p)} aria-pressed={lesson.trace} onClick={onTrace}>내 위치의 자기장선</button>
    </>}
    </div>
    <div className="inst-earth-rail-extra">
      {!pressure&&<>
        <button data-testid="earth-lesson-global" disabled={busy} aria-pressed={globalField} onClick={onGlobal}>전역 자기권 보기</button>
        <button data-testid="earth-lesson-pressure" disabled={busy} onClick={onPressure}>태양풍 압력 실험</button>
      </>}
      <button data-testid="earth-lesson-compare" className={nextAction==='compare'?'inst-main-action':undefined} onClick={()=>onCompare(pressure?'earth-pressure':'earth-inclination')}>{pressure?'압력 전후 비교':'두 지점의 복각 비교'}</button>
      <button data-testid="earth-lesson-exit" disabled={busy} onClick={onExit}>{returnLabel??'자기장 관측 종료'}</button>
    </div>
  </div>;
}
