import React, {useEffect, useId, useRef, useState} from 'react';
import type { CSSProperties } from 'react';
import type { Observation } from './types';
import {
  DEIMOS_LIGHTING_SCENE as scene,DEIMOS_LIGHTING_REFERENCE as target,DEIMOS_LIGHTING_REASONS as reasons,
  DEIMOS_LIGHTING_PRODUCTS, imageLightingChoice, namedLightingChoice, latestDeimosFlightPhoto, validLightingChoice,
  type TerrainChoice,type DeimosLightingMeasurement,type LightSide,type LightingReason,
} from './deimosLighting';
import './deimosLighting.css';

type Props = {
  onExit:()=>void;
  onOpenRulebook:(trigger:HTMLButtonElement)=>void;
  onOpenJournal:(recordId?:string)=>void;
  onSave:(data:DeimosLightingMeasurement,id:string)=>Promise<{persistent:boolean}>;
  records:readonly Observation[];
  referenceRecordId?:string;
  journalOpen:boolean;
  returnLabel:string;
};
const ASSETS='./exploration/deimos-lighting/';
const HIRISE='https://hirise.lpl.arizona.edu/releases/deimos/';
const HIRISE_OBSERVATIONS=[
  {id:DEIMOS_LIGHTING_PRODUCTS[0],asset:'hirise-a.webp',description:'왼쪽 위에서 빛이 들어와 일부 충돌구의 왼쪽 안쪽 벽에 어두운 부분이 보입니다.',
    direct:'https://static.uahirise.org/images/2009/deimos/ESP_012065_9000_COLOR.tif'},
  {id:DEIMOS_LIGHTING_PRODUCTS[1],asset:'hirise-b.webp',description:'오른쪽에서 빛이 들어와 같은 지형의 다른 면이 밝아지고 그림자의 위치가 달라집니다.',
    direct:'https://static.uahirise.org/images/2009/deimos/ESP_012068_9000_COLOR5.tif'},
] as const;
const RETRY='테두리는 같은 자리에 있어요. 그림자가 어느 쪽에 생겼는지 보세요.';
const lightDescription:Record<LightSide,string>={
  A:'빛 A · 왼쪽 위에서 비춥니다. 중앙 충돌구의 왼쪽 안쪽 벽은 어둡고 오른쪽 안쪽 벽은 밝으며, 오른쪽 바깥에 그림자가 드리워집니다.',
  B:'빛 B · 오른쪽 위에서 비춥니다. 중앙 충돌구의 오른쪽 안쪽 벽은 어둡고 왼쪽 안쪽 벽은 밝으며, 왼쪽 바깥에 그림자가 드리워집니다.',
};
function ObservationImage({item,index}:{item:typeof HIRISE_OBSERVATIONS[number];index:number}) {
  const [failed,setFailed]=useState(false);
  const [attempt,setAttempt]=useState(0);
  return <figure className="deimos-light-real-image" data-testid={'deimos-hirise-'+(index+1)}>
    {failed?<div className="deimos-light-image-failure" role="status">
      <p>사진을 불러오지 못했어요. 아래 설명과 원문 링크를 참고해 수업을 계속할 수 있어요.</p>
      <button type="button" onClick={()=>{setFailed(false);setAttempt(value=>value+1);}}>사진 다시 불러오기</button>
    </div>:<img src={ASSETS+item.asset+(attempt?'?retry='+attempt:'')} alt={item.description} onError={()=>setFailed(true)} width={800} height={800} loading="lazy" />}
    <figcaption><strong>{item.id}</strong> · 2009-02-21 · 색 강조 영상
      <p>{item.description}</p>
      <small>NASA/JPL-Caltech/University of Arizona</small>
      <a href={item.direct} target="_blank" rel="noreferrer">원본 TIFF · {item.id}</a>
    </figcaption>
  </figure>;
}
function OriginalPhoto({record,onOpen}:{record:Observation|null;onOpen:()=>void}){
  const [url,setUrl]=useState<string|null>(null);
  useEffect(()=>{
    if(!record?.photo?.size){setUrl(null);return;}
    const local=URL.createObjectURL(record.photo);setUrl(local);
    return()=>URL.revokeObjectURL(local);
  },[record?.photo]);
  if(!record)return <section className="deimos-light-card" data-testid="deimos-light-no-photo">
    <strong>대표 지형에서 시작</strong><p>저장한 데이모스 비행 사진이 없어도 같은 기준 구도로 수업할 수 있어요.</p>
  </section>;
  return <details className="deimos-light-card deimos-light-original" data-testid="deimos-light-original">
    <summary>내가 찍은 데이모스 · 별도로 보관한 원본</summary>
    {url&&<img src={url} alt="내가 직접 비행하며 저장한 데이모스 사진의 원본"/>}
    <p>직접 비행 모형 촬영 · {new Date(record.createdAt).toLocaleString('ko-KR')}. 아래 고정 조명 그림은 이 사진을 편집하거나 다시 찍은 것이 아닙니다.</p>
    <button type="button" onClick={onOpen}>원본 관측일지 열기</button>
  </details>;
}
export function DeimosLightingPanel({onExit,onOpenRulebook,onOpenJournal,onSave,records,referenceRecordId,journalOpen,returnLabel}:Props) {
  const root=useRef<HTMLElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const statusId=useId(),reasonId=useId();
  const [light,setLight]=useState<LightSide>('A');
  const [pickA,setPickA]=useState<TerrainChoice|null>(null);
  const [pickB,setPickB]=useState<TerrainChoice|null>(null);
  const [attemptsB,setAttemptsB]=useState(0);
  const [status,setStatus]=useState('빛 A에서 테두리로 표시된 충돌구를 선택하세요.');
  const [comparisonOpen,setComparisonOpen]=useState(false);
  const [reason,setReason]=useState<LightingReason|null>(null);
  const [reasonError,setReasonError]=useState(false);
  const [failedLights,setFailedLights]=useState<LightSide[]>([]);
  const [saveStatus,setSaveStatus]=useState<'ready'|'saving'|'saved'|'session'|'failed'>('ready');
  const [saveMessage,setSaveMessage]=useState('');
  const original=latestDeimosFlightPhoto(records,referenceRecordId);
  const pending=useRef<{id:string;data:DeimosLightingMeasurement}|null>(null);
  const locked=useRef(false);
  const saveBusy=saveStatus==='saving';
  useEffect(()=>{heading.current?.focus({preventScroll:true});},[]);
  useEffect(()=>{
    const key=(event:KeyboardEvent)=>{
      if(journalOpen||event.defaultPrevented||event.key!=='Escape'||locked.current)return;
      event.preventDefault();onExit();
    };
    window.addEventListener('keydown',key);
    return()=>window.removeEventListener('keydown',key);
  },[onExit,journalOpen]);
  function changeLight(next:LightSide){
    if(next==='B'&&!pickA)return;
    setLight(next);
    setStatus(next==='A'?(pickA?'빛 A에서 지형을 찾았어요. 빛 B에서도 확인하세요.':'빛 A에서 표시된 테두리를 찾으세요.'):
      pickB?'같은 지형을 두 조명에서 찾았어요. 조명만 바꾸어 다시 비교해 보세요.':'정답 표식이 숨겨졌어요. 같은 지형을 다시 찾아보세요.');
  }
  function choose(choice:TerrainChoice|null) {
    if(locked.current||saveStatus==='saved'||pickB)return;
    if(light==='B'&&!pickA)return;
    if(light==='B')setAttemptsB(count=>count+1);
    if(!choice||!validLightingChoice(choice)) {setStatus(RETRY);return;}
    if(light==='A'){
      setPickA(choice);
      setStatus('빛 A에서 찾았어요. 빛 B를 열어 같은 충돌구를 다시 짚어 보세요.');
    }else{
      setPickB(choice);
      setStatus('성공! 테두리 위치는 그대로이고 빛의 방향에 따라 그림자만 바뀌었어요.');
    }
  }
  function reset(){
    if(locked.current)return;
    setLight('A');setPickA(null);setPickB(null);setAttemptsB(0);setComparisonOpen(false);setReason(null);setReasonError(false);
    setStatus('빛 A에서 테두리로 표시된 충돌구를 선택하세요.');
    setSaveStatus('ready');setSaveMessage('');pending.current=null;
  }
  const marker=light==='A'||Boolean(pickB);
  const markerStyle={
    left:(target.screenUV[0]*100)+'%',
    top:(target.screenUV[1]*100)+'%',
    width:(target.radiusUV*200)+'%',
    height:(target.radiusUV*200)+'%',
  } as CSSProperties;
  const canSave=Boolean(pickA&&pickB&&comparisonOpen&&reason==='outline');
  async function save(){
    if(!canSave||!pickA||!pickB||locked.current||saveStatus==='saved')return;
    locked.current=true;setSaveStatus('saving');setSaveMessage('기록 저장 중');
    if(!pending.current)pending.current={
      id:globalThis.crypto?.randomUUID?.()??'deimos-light-'+Date.now()+'-'+Math.random().toString(36).slice(2),
      data:{
        kind:'same-terrain-lighting',modelVersion:scene.version,nativeShapeVersion:scene.nativeShapeVersion,
        terrainId:target.id,bodyFixedKm:target.bodyFixedKm,checkedLights:['A','B'],selectionA:pickA,selectionB:pickB,
        matched:true,attemptsB,reason:'outline',actualComparisonOpened:true,productIds:DEIMOS_LIGHTING_PRODUCTS,
        ...(original?{originalRecordId:original.id}:{}),
      },
    };
    try{
      const response=await onSave(pending.current.data,pending.current.id);
      setSaveStatus(response.persistent?'saved':'session');
      setSaveMessage(response.persistent?'관측일지에 저장했어요.':'이 탭에 임시 저장했어요. 다시 저장할 수 있어요.');
    } catch{
      setSaveStatus('failed');setSaveMessage('저장하지 못했어요. 다시 눌러 주세요.');
    } finally{locked.current=false;}
  }
  return <section ref={root} className="deimos-light-panel" aria-labelledby="deimos-light-title" data-testid="deimos-lighting-panel" data-light={light}>
    <header className="deimos-light-head">
      <button type="button" onClick={onExit} disabled={saveBusy} data-testid="deimos-light-exit">{returnLabel}</button>
      <div><h2 id="deimos-light-title" ref={heading} tabIndex={-1}>같은 지형, 다른 빛</h2><small>데이모스 탐사 · 교육 모형</small></div>
      <button type="button" disabled={saveBusy} onClick={event=>onOpenRulebook(event.currentTarget)}>롤북</button>
      <button type="button" disabled={saveBusy} onClick={()=>onOpenJournal()}>일지</button>
    </header>
    <div className="deimos-light-scroll">
      <p>빛을 바꾸자 충돌구가 사라진 것처럼 보여요. 카메라와 지형은 그대로 두고 같은 위치를 찾아보세요.</p>
      <OriginalPhoto record={original} onOpen={()=>onOpenJournal(original?.id)}/>
      <div className="deimos-light-grid">
        <figure className="deimos-light-field">
          <div className="deimos-light-row" role="group" aria-label="조명 방향">
            <button type="button" data-testid="deimos-light-a" aria-pressed={light==='A'} disabled={saveBusy} onClick={()=>changeLight('A')}>↘ 빛 A</button>
            <button type="button" data-testid="deimos-light-b" aria-pressed={light==='B'} disabled={!pickA||saveBusy} onClick={()=>changeLight('B')}>↙ 빛 B</button>
          </div>
          <div className="deimos-light-terrain" data-testid="deimos-light-terrain" data-scene={scene.version}
            onClick={event=>{
              if(failedLights.includes(light))return;
              const rect=event.currentTarget.getBoundingClientRect();
              choose(imageLightingChoice([(event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height],Math.min(rect.width,rect.height)));
            }}>
            {(['A','B'] as const).map(side=><img key={side} src={ASSETS+'light-'+side.toLowerCase()+'.webp'} alt={lightDescription[side]}
              aria-hidden={light!==side||undefined} hidden={light!==side||failedLights.includes(side)} width={720} height={720}
              onError={()=>setFailedLights(old=>old.includes(side)?old:[...old,side])}/>)}
            {failedLights.includes(light)&&<div className="deimos-light-image-failure">그림을 읽지 못했어요. 방향 설명과 지형 이름으로 같은 위치를 선택해 주세요.</div>}
            <span aria-hidden="true" className="deimos-light-position" data-testid="deimos-light-position"
              style={markerStyle} data-revealed={marker&&!failedLights.includes(light)} />
            <span className="deimos-light-scene-tag">교육용 지형 예시 · 고정 정사영</span>
          </div>
          <figcaption>{lightDescription[light]}<small>공개 볼테르 충돌구 지역 · PDS 5° 형상에 설명용 기복을 더했습니다. 실제 충돌구의 깊이·정밀 형상 재현은 아닙니다.</small></figcaption>
        </figure>
        <section className="deimos-light-card deimos-light-tasks" aria-label="같은 지형 고르기">
          <h3>1. 빛 A에서 충돌구 찾기</h3>
          <p>{pickA?'✓ 빛 A 확인 완료':'그림의 테두리 또는 이름 있는 지형을 선택하세요.'}</p>
          <h3>2. 빛 B에서 같은 지형 찾기</h3>
          <p>{pickB?'✓ 빛 B 확인 완료':'정답 표식 없이 같은 테두리를 찾아보세요.'}</p>
          <fieldset disabled={saveBusy||Boolean(pickB)} className="deimos-light-candidates">
            <legend>지형 이름으로 선택</legend>
            {scene.candidates.map(candidate=><button type="button" data-testid={'deimos-light-candidate-'+candidate.id} key={candidate.id}
              onClick={()=>choose(namedLightingChoice(candidate.id))}>{candidate.label}</button>)}
          </fieldset>
          <p role="status" id={statusId} data-testid="deimos-light-feedback" className="deimos-light-feedback">{status}</p>
          <button type="button" data-testid="deimos-light-reset" disabled={saveBusy} onClick={reset}>처음부터 다시 비교</button>
          <button type="button" data-testid="deimos-light-compare-real" className="deimos-light-primary" disabled={!pickB||saveBusy}
            aria-expanded={comparisonOpen} onClick={()=>setComparisonOpen(true)}>3. 실제 관측과 비교</button>
        </section>
      </div>
      {comparisonOpen&&<section className="deimos-light-card" data-testid="deimos-light-hirise">
        <h3>실제 관측 · 화성 정찰 궤도선 HiRISE</h3>
        <p>두 사진은 같은 날 5시간 35분 간격으로 찍었고 시선은 유사하지만 완전히 동일하지 않습니다. 조명 방향이 달라지면 같은 지형도 다르게 보입니다. 원본 관측의 정밀 대응은 채점하지 않습니다.</p>
        <div className="deimos-light-hirise-pair">{HIRISE_OBSERVATIONS.map((item,index)=><ObservationImage item={item} index={index} key={item.id}/>)}</div>
        <p><a href={HIRISE} target="_blank" rel="noreferrer">HiRISE 관측 설명 및 두 제품 목록</a> · 촬영 해상도 약 20 m/픽셀 · 색 강조: 근적외선, 적색, 청록색</p>
        <fieldset className="deimos-light-reasons" disabled={saveBusy||saveStatus==='saved'}>
          <legend>4. 같은 지형이라고 판단한 근거는 무엇인가요?</legend>
          {(Object.keys(reasons) as LightingReason[]).map(key=><label key={key}>
            <input type="radio" name={reasonId} value={key} data-testid={'deimos-light-reason-'+key}
              checked={reason===key} onChange={()=>{setReason(key);setReasonError(key!=='outline');}}/>{reasons[key]}
          </label>)}
        </fieldset>
        {reasonError&&<p role="status">빛의 방향이 바뀌어도 충돌구 자체는 이동하지 않아요. 테두리와 밝은 면, 그림자의 변화로 다시 판단해 보세요.</p>}
        <div className="deimos-light-row">
          <button type="button" data-testid="deimos-light-save" className="deimos-light-primary" disabled={!canSave||saveBusy||saveStatus==='saved'} onClick={()=>void save()}>
            {saveStatus==='saving'?'저장 중…':saveStatus==='saved'?'저장 완료':'관측일지에 저장'}
          </button>
          {(saveStatus==='saved'||saveStatus==='session')&&<button type="button" data-testid="deimos-light-open-saved" onClick={()=>onOpenJournal(pending.current?.id)}>저장한 수업 기록 보기</button>}
        </div>
        <p role="status" data-testid="deimos-light-save-status">{saveMessage}</p>
      </section>}
      <details className="deimos-light-card deimos-light-sources">
        <summary>모형과 실제 관측의 출처</summary>
        <p>조명 비교: {scene.version} · {scene.nativeShapeVersion} · {scene.shapeProduct}. 재질은 단일 반사색을 사용하며 사진의 그림자를 재질에 넣지 않았습니다.</p>
        <ul>
          <li><a href="https://pds.nasa.gov/ds-view/pds/viewProfile.jsp?dsid=EAR-A-5-DDR-SHAPE-MODELS-V2.1" target="_blank" rel="noreferrer">NASA PDS · Viking 형상 자료</a></li>
          <li><a href="https://planetarynames.wr.usgs.gov/Feature/6431" target="_blank" rel="noreferrer">IAU/USGS · 볼테르 충돌구 22°N, 3.5°W</a></li>
          <li><a href={HIRISE} target="_blank" rel="noreferrer">HiRISE · 2009-02-21 공개 관측 2건</a></li>
        </ul>
        <p>공개 지도는 지형 위치를 참고하는 자료이며 이 모형의 추가 기복이나 HiRISE 사진은 정확히 정합된 지형이 아닙니다. 수업 완료는 직접 비행 촬영 미션과 별개입니다.</p>
      </details>
    </div>
  </section>;
}
