import React,{useState} from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { JournalPanel } from './JournalPanel';
import { saveObservation, isSessionObservation, listObservations, journalReadUnavailable, discardSessionObservation } from './journal';
import { captureDeimosFlight, measureDeimosComposition, DEIMOS_FRAME, deimosCompletedPhoto, type DeimosCaptureOptions, type DeimosAssessment } from './deimos-native-capture';
import { opticalCaptureSize } from './native-optical-photo';
import type { Observation } from './types';
import './deimos-native-ui.css';

type Callbacks={
  getInputs():DeimosCaptureOptions|null;
  onEnterCockpit():void;onPauseChange(paused:boolean):void;onFocusFlight():void;onOpenHelp(origin:HTMLElement):void;
  onShutter():void;onBrakeChange(active:boolean):void;onPrecisionChange(active:boolean):void;onOpticalChange(open:boolean):void;onRetryModel():void;
};
function write(el:HTMLElement,value:string){if(el.textContent!==value)el.textContent=value;}
function openLighting(recordId?:string){document.dispatchEvent(new CustomEvent('solar:observe-activity',{detail:{bodyId:'mars',activityId:'deimos-lighting',recordId}}));}
function NativeJournal({onClose,onRecords,initialRecordId}:{onClose:()=>void;onRecords:(items:Observation[])=>void;initialRecordId?:string}){
  const [records,setRecords]=useState<Observation[]>([]);
  async function reload(){const items=await listObservations();setRecords(items);onRecords(items);}
  return <JournalPanel records={records} onClose={onClose} onReload={reload} initialRecordId={initialRecordId} returnLabel="데이모스 비행으로"/>;
}

export function createDeimosNativeUI(callbacks:Callbacks){
  const panel=document.createElement('section');
  panel.id='deimos-native-optics';panel.hidden=true;panel.setAttribute('aria-label','데이모스 광학 관측');
  panel.innerHTML=`<button id="deimos-native-brake" type="button" aria-pressed="false" title="누르는 동안 감속">감속</button>
    <button id="deimos-native-precision" type="button" aria-pressed="false">정밀 속도</button>
    <button id="deimos-native-optical" type="button">데이모스 광학</button>
    <div id="deimos-native-actions" hidden>
      <button id="deimos-native-shutter" type="button" disabled>촬영</button>
      <button id="deimos-native-journal" type="button">관측일지</button>
      <button id="deimos-native-help" type="button">촬영 도움말</button>
      <button id="deimos-native-lighting" type="button" hidden>같은 지형, 다른 빛</button>
      <figure id="deimos-native-recent" hidden><img alt="최근 저장한 데이모스 사진"><figcaption>최근 저장 사진</figcaption></figure>
    </div><button id="deimos-native-retry" type="button" hidden>모형 다시 불러오기</button><p id="deimos-native-message" role="status" aria-live="polite" aria-atomic="true"></p>`;
  (document.getElementById('native-rail')??document.getElementById('ui')!).append(panel);
  const find=<T extends HTMLElement>(id:string)=>panel.querySelector<T>('#deimos-native-'+id)!;
  const brake=find<HTMLButtonElement>('brake'),precisionButton=find<HTMLButtonElement>('precision'),optical=find<HTMLButtonElement>('optical'),
    shutter=find<HTMLButtonElement>('shutter'),journal=find<HTMLButtonElement>('journal'),help=find<HTMLButtonElement>('help'),lighting=find<HTMLButtonElement>('lighting'),
    retry=find<HTMLButtonElement>('retry'),actions=find('actions'),message=find('message'),recentFigure=find('recent'),recentImage=recentFigure.querySelector('img')!;
  const frame=document.createElement('div');frame.id='deimos-native-frame';frame.hidden=true;frame.setAttribute('aria-hidden','true');frame.innerHTML='<span></span><span></span><span></span><span></span>';
  document.getElementById('ui')!.append(frame);
  const preview=document.createElement('dialog');
  preview.className='deimos-native-preview';preview.dataset.testid='deimos-preview';preview.setAttribute('aria-labelledby','deimos-preview-title');
  preview.innerHTML=`<h2 id="deimos-preview-title">촬영됨 · 저장 전</h2><figure><img alt="촬영한 데이모스"><figcaption></figcaption></figure>
    <p role="status" aria-live="polite" class="preview-status"></p><div class="deimos-preview-actions">
      <button type="button" data-action="save" class="primary">일지에 저장</button>
      <button type="button" data-action="again">다시 촬영</button><button type="button" data-action="exit">나가기</button>
    </div><div class="deimos-exit-confirm" hidden><p>저장하지 않은 사진을 버리고 나갈까요?</p>
      <button type="button" data-action="discard">사진 버리기</button><button type="button" data-action="stay">계속 보기</button></div>`;
  document.body.append(preview);
  const image=preview.querySelector('img')!,caption=preview.querySelector('figcaption')!,previewStatus=preview.querySelector<HTMLElement>('.preview-status')!,
    previewActions=preview.querySelector<HTMLElement>('.deimos-preview-actions')!,exitConfirm=preview.querySelector<HTMLElement>('.deimos-exit-confirm')!,
    buttons=Array.from(preview.querySelectorAll<HTMLButtonElement>('button'));
  let active=false,opened=false,busy=false,disposed=false,paused=false,ready=false,precision=false,canRetry=false;
  let mode=1,epoch=0,records:Observation[]=[],recent:Observation|undefined,currentAssessment:DeimosAssessment|null=null;
  let since:number|null=null,lastSample=-Infinity,modelKey:unknown=null,modelVersion='',sizeKey='';
  let nativeJournal:Root|null=null,journalHost:HTMLElement|null=null,pending:Observation|null=null,photoUrl:string|null=null,recentUrl:string|null=null,recentId:string|undefined;
  let notice='',noticeUntil=0;
  const pointers=new Set<number>(),keys=new Set<string>();let pulse:ReturnType<typeof setTimeout>|null=null,braking=false;
  const listeners=new AbortController(),opts={signal:listeners.signal};
  function applyBrake(){const next=pointers.size>0||keys.size>0||pulse!==null;if(next!==braking){braking=next;brake.setAttribute('aria-pressed',String(next));callbacks.onBrakeChange(next);}}
  let shutterPointer:{id:number;x:number;y:number;valid:boolean}|null=null;
  function clearInput(){for(const id of pointers)if(brake.hasPointerCapture(id))brake.releasePointerCapture(id);pointers.clear();keys.clear();if(pulse!==null)clearTimeout(pulse);pulse=null;applyBrake();}
  brake.addEventListener('pointerdown',e=>{if(e.button!==0||!active||busy)return;e.preventDefault();pointers.add(e.pointerId);brake.setPointerCapture(e.pointerId);applyBrake();},opts);
  for(const name of ['pointerup','pointercancel','lostpointercapture'] as const)brake.addEventListener(name,e=>{pointers.delete(e.pointerId);applyBrake();},opts);
  brake.addEventListener('keydown',e=>{if(!['Space','Enter'].includes(e.code)||!active||busy)return;e.preventDefault();e.stopPropagation();keys.add(e.code);applyBrake();},opts);
  window.addEventListener('keyup',e=>{if(keys.delete(e.code))applyBrake();},opts);
  brake.addEventListener('focusout',clearInput,opts);
  brake.addEventListener('click',e=>{if(e.detail||braking||!active||busy)return;pulse=setTimeout(()=>{pulse=null;applyBrake();},300);applyBrake();},opts);
  precisionButton.addEventListener('click',()=>{callbacks.onPrecisionChange(!precision);callbacks.onFocusFlight();},opts);
  retry.addEventListener('click',()=>{resetAssessment();callbacks.onRetryModel();callbacks.onFocusFlight();},opts);
  function resetAssessment(){ready=false;since=null;lastSample=-Infinity;currentAssessment=null;shutterPointer=null;}
  function pause(value:boolean){if(paused!==value){paused=value;callbacks.onPauseChange(value);}}
  function noticeFor(text:string){notice=text;noticeUntil=performance.now()+4500;}
  function refresh(){
    recent=deimosCompletedPhoto(records.filter(r=>!isSessionObservation(r.id)));
    if(recentId!==recent?.id){
      if(recentUrl)URL.revokeObjectURL(recentUrl);
      recentId=recent?.id;recentUrl=recent?.photo?URL.createObjectURL(recent.photo):null;
      if(recentUrl)recentImage.src=recentUrl;else recentImage.removeAttribute('src');
    }
    recentFigure.hidden=!recentUrl;lighting.hidden=!recent;
    write(journal,recent?'일지 · 미션 완료':'관측일지');
  }
  async function load(){
    const current=epoch;
    try{const items=await listObservations();if(current!==epoch||disposed)return;records=items;refresh();
      if(journalReadUnavailable())noticeFor('저장된 일지를 읽지 못했어요. 관측일지에서 다시 읽어 주세요.');
    }catch{if(current===epoch&&!disposed)noticeFor('저장된 일지를 읽지 못했어요.');}
    render();
  }
  function render(){
    if(disposed)return;
    panel.hidden=!active;panel.dataset.open=String(opened);panel.dataset.ready=String(ready);
    panel.dataset.completed=String(Boolean(recent));actions.hidden=!opened;
    frame.hidden=!active||!opened||mode!==1||busy||preview.open||Boolean(nativeJournal);frame.dataset.ready=String(ready);
    brake.disabled=busy;precisionButton.disabled=busy;retry.hidden=!canRetry;
    precisionButton.setAttribute('aria-pressed',String(precision));write(precisionButton,precision?'정밀 속도 · 켜짐':'정밀 속도');
    optical.setAttribute('aria-pressed',String(opened&&mode===1));optical.disabled=busy;
    write(optical,mode!==1?'조종석으로 돌아가 촬영':opened?'광학 닫기':'데이모스 광학');
    shutter.hidden=mode!==1;shutter.disabled=busy||!ready;journal.disabled=busy;help.disabled=busy;lighting.disabled=busy;
    write(message,notice||(opened?'화성 가장자리에 걸쳐 찍기\n'+(currentAssessment?.reason??'데이모스를 조종석 시야에 넣으세요.'):'데이모스 직접 비행'));
  }
  function hidePreview(focus=true,discard=false){
    if(discard&&pending){discardSessionObservation(pending.id);pending=null;}
    image.removeAttribute('src');if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl=null;
    busy=false;if(preview.open)preview.close();previewActions.hidden=false;exitConfirm.hidden=true;buttons.forEach(b=>b.disabled=false);
    pause(false);resetAssessment();render();if(focus&&!disposed)callbacks.onFocusFlight();
  }
  function showPreview(){
    if(!pending?.photo?.size||preview.open)return;
    photoUrl=URL.createObjectURL(pending.photo);image.src=photoUrl;image.alt='데이모스가 화성 가장자리에 걸친 교육 모형 사진';
    const e=pending.measurement.deimos;
    caption.textContent='화성 가장자리와 데이모스 · 앱 내 교육용 모형 촬영'+(e?' · 화성 '+e.marsBackground+'/32, 우주 '+e.spaceBackground+'/32':'');
    previewStatus.textContent=isSessionObservation(pending.id)?'임시 사진 · 저장을 다시 시도하세요.':'사진을 확인한 후 일지에 저장하세요.';
    pause(true);busy=false;preview.showModal();render();preview.querySelector<HTMLButtonElement>('[data-action="save"]')!.focus();
  }
  function requestExit(){if(!busy&&pending){previewActions.hidden=true;exitConfirm.hidden=false;exitConfirm.querySelector<HTMLButtonElement>('[data-action="stay"]')?.focus();}}
  function clear(){
    epoch++;if(opened)callbacks.onOpticalChange(false);opened=false;notice='';clearInput();hidePreview(false); // Keep unconfirmed photos for the same session.
    if(recentUrl)URL.revokeObjectURL(recentUrl);recentUrl=null;recentId=undefined;recentImage.removeAttribute('src');recentFigure.hidden=true;
  }
  optical.addEventListener('click',()=>{
    if(busy)return;
    notice='';resetAssessment();const was=opened;
    if(mode!==1){opened=true;callbacks.onEnterCockpit();}else opened=!opened;
    if(opened!==was)callbacks.onOpticalChange(opened);
    render();callbacks.onFocusFlight();
    if(opened){void load();if(pending)showPreview();}
  },opts);
  help.addEventListener('click',()=>{resetAssessment();callbacks.onOpenHelp(help);},opts);
  lighting.addEventListener('click',()=>{resetAssessment();openLighting(recent?.id);},opts);
  journal.addEventListener('click',()=>{
    if(busy||nativeJournal)return;
    clearInput();pause(true);resetAssessment();
    journalHost=document.createElement('div');document.body.append(journalHost);nativeJournal=createRoot(journalHost);
    function close(){nativeJournal?.unmount();nativeJournal=null;journalHost?.remove();journalHost=null;pause(false);resetAssessment();render();journal.focus({preventScroll:true});}
    nativeJournal.render(<NativeJournal onClose={close} initialRecordId={recent?.id} onRecords={items=>{records=items;refresh();render();}}/>);
  },opts);
  // A touch drag originating on flight controls cannot become a shutter click.
  shutter.addEventListener('pointerdown',e=>{shutterPointer={id:e.pointerId,x:e.clientX,y:e.clientY,valid:!shutter.disabled};},opts);
  shutter.addEventListener('pointermove',e=>{if(shutterPointer?.id===e.pointerId&&Math.hypot(e.clientX-shutterPointer.x,e.clientY-shutterPointer.y)>8)shutterPointer.valid=false;},opts);
  shutter.addEventListener('pointercancel',()=>{shutterPointer=null;},opts);
  document.addEventListener('pointerup',e=>{if(shutterPointer?.id===e.pointerId&&!shutter.contains(e.target as Node))shutterPointer=null;},opts);
  shutter.addEventListener('click',async e=>{
    const realPress=e.detail===0||Boolean(shutterPointer?.valid);shutterPointer=null;
    if(!realPress||!ready||busy||!opened||mode!==1||pending)return;
    const input=callbacks.getInputs();if(!input)return;
    // Only the current synchronous camera/model pose supplies the pixels and evidence.
    busy=true;clearInput();notice='촬영 중…';pause(true);render();const current=++epoch;
    try{
      const result=await captureDeimosFlight(input);
      if(current!==epoch||disposed)return;
      if(document.hidden||!callbacks.getInputs()){noticeFor('관측 상태가 바뀌었어요. 다시 촬영하세요.');hidePreview();return;}
      if(!result.observation?.photo?.size){noticeFor(result.reason);hidePreview();return;}
      pending=result.observation;notice='';showPreview();callbacks.onShutter();
    }catch{if(current===epoch&&!disposed){noticeFor('유효한 광학 사진을 얻지 못했어요. 다시 촬영하세요.');hidePreview();}}
  },opts);
  async function save(){
    if(busy||!pending)return;
    const captured=pending,current=epoch;busy=true;buttons.forEach(b=>b.disabled=true);previewStatus.textContent='저장 중…';
    try{
      const status=await saveObservation(captured);
      if(current!==epoch||disposed)return;
      if(!status.persistent){previewStatus.textContent='사진을 저장하지 못했어요. 다시 시도하세요. 탭을 닫으면 임시 사진이 사라질 수 있어요.';busy=false;buttons.forEach(b=>b.disabled=false);return;}
      records=[captured,...records.filter(r=>r.id!==captured.id)];pending=null;refresh();noticeFor('미션 완료 · 같은 지형, 다른 빛으로 이어가세요.');hidePreview();
    }catch{if(current===epoch&&!disposed){busy=false;buttons.forEach(b=>b.disabled=false);previewStatus.textContent='사진을 저장하지 못했어요. 다시 시도하세요.';}}
  }
  preview.addEventListener('keydown',e=>e.stopPropagation(),opts);
  preview.addEventListener('cancel',e=>{e.preventDefault();requestExit();},opts);
  preview.addEventListener('click',e=>{
    const action=(e.target as HTMLElement).closest<HTMLButtonElement>('button')?.dataset.action;
    if(!action||busy)return;
    if(action==='save')void save();
    if(action==='again'||action==='discard'){notice='';hidePreview(true,true);}
    if(action==='exit')requestExit();
    if(action==='stay'){exitConfirm.hidden=true;previewActions.hidden=false;previewActions.querySelector<HTMLButtonElement>('button')?.focus();}
  },opts);
  function invalidate(){clearInput();resetAssessment();render();}
  window.addEventListener('resize',invalidate,opts);window.addEventListener('blur',invalidate,opts);document.addEventListener('visibilitychange',invalidate,opts);
  return {
    get opticalOpen(){return active&&opened&&mode===1;},clearInput,invalidateAssessment:invalidate,get assessment(){return currentAssessment;},
    update(isActive:boolean,currentMode:number,now:number,precise=false,retryAvailable=false){
      if(disposed)return;precision=precise;canRetry=retryAvailable;
      if(!isActive&&active){active=false;clear();}
      else if(isActive&&!active){active=true;resetAssessment();void load();}
      active=isActive;
      if(mode!==currentMode){mode=currentMode;resetAssessment();}
      if(!active||!opened||mode!==1||busy||preview.open||nativeJournal){render();return;}
      if(notice&&now>=noticeUntil)notice='';
      const input=callbacks.getInputs();
      if(!input){resetAssessment();render();return;}
      const [width,height]=opticalCaptureSize(input.renderer),newSize=width+'x'+height;
      if(modelKey!==input.model?.mesh.geometry||modelVersion!==input.model?.version||sizeKey!==newSize){modelKey=input.model?.mesh.geometry;modelVersion=input.model?.version??'';sizeKey=newSize;resetAssessment();}
      if(!input.model?.ready||input.transitioning||input.clearance<=0||input.relativeSpeed>DEIMOS_FRAME.maxSpeedFraction*input.precisionMaxSpeed){
        // Speed, clearance and context are immediate gates, independent of expensive silhouette cadence.
        ready=false;since=null;
        currentAssessment=measureDeimosComposition({...input,width,height});lastSample=now;
      }else if(now-lastSample>=100){
        if(now-lastSample>250){since=null;ready=false;}
        lastSample=now;currentAssessment=measureDeimosComposition({...input,width,height});
        if(currentAssessment.evidence){since??=now;ready=now-since>=DEIMOS_FRAME.dwellMs;}
        else{since=null;ready=false;}
      }
      render();
    },
    dispose(){
      if(disposed)return;
      nativeJournal?.unmount();nativeJournal=null;journalHost?.remove();journalHost=null;clear();disposed=true;pause(false);listeners.abort();
      panel.remove();frame.remove();preview.remove();
    }
  };
}
