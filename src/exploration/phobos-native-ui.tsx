import React,{useState} from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { JournalPanel } from './JournalPanel';
import { saveObservation, isSessionObservation, listObservations, journalReadUnavailable, discardSessionObservation } from './journal';
import { capturePhobosFlight, measurePhobosComposition, PHOBOS_FRAME, phobosCompletion, phobosBasis, phobosPhotoOf, type PhobosCaptureOptions, type PhobosAssessment } from './phobos-native-capture';
import { opticalCaptureSize } from './native-optical-photo';
import type { Observation } from './types';
import './phobos-native-ui.css';

type Stage = 'rim'|'floor';
type Callbacks = {
  getInputs(stage:Stage,first?:Observation):PhobosCaptureOptions|null;
  onEnterCockpit():void;
  onPauseChange(paused:boolean):void;
  onFocusFlight():void;
  onOpenHelp(origin:HTMLElement):void;
  onShutter():void;
  onBrakeChange(active:boolean):void;
  onPrecisionChange(active:boolean):void;
  onOpticalChange(open:boolean):void;
  onRetryModel():void;
};
function write(el:HTMLElement,value:string){if(el.textContent!==value)el.textContent=value;}

function NativeJournal({onClose,onRecords}:{onClose:()=>void;onRecords:(items:Observation[])=>void}){
  const [records,setRecords]=useState<Observation[]>([]);
  async function reload(){
    const items=await listObservations();
    setRecords(items);onRecords(items);
  }
  return <JournalPanel records={records} onClose={onClose} onReload={reload} returnLabel="포보스 비행으로"/>;
}

/** The photo dialog and journal use the native ship camera and share persisted observations. */
export function createPhobosNativeUI(callbacks:Callbacks) {
  const panel=document.createElement('section');
  panel.id='phobos-native-optics';
  panel.hidden=true;
  panel.setAttribute('aria-label','포보스 스틱니 광학 관측');
  panel.innerHTML=`<button id="phobos-native-brake" type="button" aria-pressed="false" title="누르는 동안 감속">감속</button>
    <button id="phobos-native-precision" type="button" aria-pressed="false">정밀 속도</button>
    <button id="phobos-native-optical" type="button">스틱니 광학</button>
    <div id="phobos-native-actions" hidden>
      <button id="phobos-native-shutter" type="button" disabled>촬영</button>
      <button id="phobos-native-stage" type="button" hidden>테두리 다시 촬영</button>
      <button id="phobos-native-journal" type="button">관측일지</button>
      <button id="phobos-native-help" type="button">촬영 도움말</button>
      <figure id="phobos-native-first" hidden><img alt="테두리 전체 기준 사진"><figcaption>기준 사진</figcaption></figure>
    </div><button id="phobos-native-retry" type="button" hidden>모형 다시 불러오기</button><p id="phobos-native-message" role="status" aria-live="polite" aria-atomic="true"></p>`;
  const host=document.getElementById('native-rail')??document.getElementById('ui')!;
  host.append(panel);
  const brake=panel.querySelector<HTMLButtonElement>('#phobos-native-brake')!;
  const precisionButton=panel.querySelector<HTMLButtonElement>('#phobos-native-precision')!;
  const retry=panel.querySelector<HTMLButtonElement>('#phobos-native-retry')!;
  const optical=panel.querySelector<HTMLButtonElement>('#phobos-native-optical')!;
  const shutter=panel.querySelector<HTMLButtonElement>('#phobos-native-shutter')!;
  const stageButton=panel.querySelector<HTMLButtonElement>('#phobos-native-stage')!;
  const journal=panel.querySelector<HTMLButtonElement>('#phobos-native-journal')!;
  const help=panel.querySelector<HTMLButtonElement>('#phobos-native-help')!;
  const actions=panel.querySelector<HTMLElement>('#phobos-native-actions')!;
  const firstFigure=panel.querySelector<HTMLElement>('#phobos-native-first')!;
  const firstImage=firstFigure.querySelector('img')!;
  const message=panel.querySelector<HTMLElement>('#phobos-native-message')!;
  const frame=document.createElement('div');
  frame.id='phobos-native-frame';frame.hidden=true;frame.setAttribute('aria-hidden','true');
  frame.innerHTML='<span></span><span></span><span></span><span></span>';
  document.getElementById('ui')!.append(frame);

  const preview=document.createElement('dialog');
  preview.className='phobos-native-preview';preview.dataset.testid='phobos-preview';
  preview.setAttribute('role','dialog');preview.setAttribute('aria-labelledby','phobos-preview-title');
  preview.innerHTML=`<h2 id="phobos-preview-title">촬영됨 · 저장 전</h2>
    <figure><img alt=""><figcaption></figcaption></figure>
    <p role="status" aria-live="polite" class="preview-status"></p>
    <div class="phobos-preview-actions">
      <button type="button" data-action="save" class="primary">일지에 저장</button>
      <button type="button" data-action="again">다시 촬영</button>
      <button type="button" data-action="exit">나가기</button>
    </div>
    <div class="phobos-exit-confirm" hidden>
      <p>저장하지 않은 사진을 버리고 나갈까요?</p>
      <button type="button" data-action="discard">사진 버리기</button>
      <button type="button" data-action="stay">계속 보기</button>
    </div>`;
  document.body.append(preview);
  const image=preview.querySelector('img')!, caption=preview.querySelector('figcaption')!;
  const previewStatus=preview.querySelector<HTMLElement>('.preview-status')!;
  const previewActions=preview.querySelector<HTMLElement>('.phobos-preview-actions')!;
  const exitConfirm=preview.querySelector<HTMLElement>('.phobos-exit-confirm')!;
  const buttons=Array.from(preview.querySelectorAll<HTMLButtonElement>('button'));
  let active=false, opened=false, busy=false, disposed=false, paused=false, ready=false;
  let precision=false, canRetry=false;
  const heldPointers=new Set<number>(), heldKeys=new Set<string>();
  let pulse:ReturnType<typeof setTimeout>|null=null;
  let braking=false;
  function updateBrake(){
    const next=heldPointers.size>0||heldKeys.size>0||pulse!==null;
    if(next===braking)return;
    braking=next;brake.setAttribute('aria-pressed',String(next));callbacks.onBrakeChange(next);
  }
  function clearInput(){
    for(const id of heldPointers)if(brake.hasPointerCapture(id))brake.releasePointerCapture(id);
    heldPointers.clear();heldKeys.clear();if(pulse!==null)clearTimeout(pulse);pulse=null;updateBrake();
  }
  const listeners=new AbortController();
  const listenerOptions={signal:listeners.signal};
  brake.addEventListener('pointerdown',event=>{
    if(event.button!==0||!active||busy)return;
    event.preventDefault();heldPointers.add(event.pointerId);brake.setPointerCapture(event.pointerId);updateBrake();
  },listenerOptions);
  for(const name of ['pointerup','pointercancel','lostpointercapture'] as const)brake.addEventListener(name,event=>{heldPointers.delete(event.pointerId);updateBrake();},listenerOptions);
  brake.addEventListener('keydown',event=>{if(!['Space','Enter'].includes(event.code)||!active||busy)return;event.preventDefault();event.stopPropagation(); heldKeys.add(event.code);updateBrake();},listenerOptions);
  window.addEventListener('keyup',event=>{if(heldKeys.delete(event.code))updateBrake();},listenerOptions);
  brake.addEventListener('focusout',clearInput,listenerOptions);
  brake.addEventListener('click',event=>{if(event.detail||braking||!active||busy)return;pulse=setTimeout(()=>{pulse=null;updateBrake();},300);updateBrake();},listenerOptions);
  window.addEventListener('blur',clearInput,listenerOptions);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInput();},listenerOptions);
  precisionButton.addEventListener('click',()=>{callbacks.onPrecisionChange(!precision);callbacks.onFocusFlight();});
  retry.addEventListener('click',()=>{callbacks.onRetryModel();callbacks.onFocusFlight();});
  let mode=1, epoch=0, records:Observation[]=[], first:Observation|undefined, stage:Stage='rim', forceBasic=false;
  let currentAssessment:PhobosAssessment|null=null, since:number|null=null, lastSample=-Infinity;
  let nativeJournal:Root|null=null, journalHost:HTMLElement|null=null;
  let pending:Observation|null=null, photoUrl:string|null=null, basisUrl:string|null=null,basisId:string|undefined;
  let notice='', noticeUntil=0;
  function resetAssessment(){currentAssessment=null;since=null;ready=false;lastSample=-Infinity;}
  function pause(value:boolean){if(paused!==value){paused=value;callbacks.onPauseChange(value);}}
  const persisted=()=>records.filter(r=>!isSessionObservation(r.id));
  function noticeFor(value:string){notice=value;noticeUntil=performance.now()+4500;}
  function refreshBasis(){
    const input=callbacks.getInputs('rim');
    const version=input?.model?.version;
    const saved=persisted();
    first=version?phobosBasis(saved,version):undefined;
    const completed=phobosCompletion(saved);
    const newStage:Stage=first&&!forceBasic?'floor':'rim';
    if(newStage!==stage){stage=newStage;resetAssessment();}
    stageButton.hidden=!first;
    write(stageButton,stage==='floor'?'테두리 다시 찍기':'선택 과제 보기');
    write(journal,completed.second?'일지 · 두 장':completed.first?'일지 · 기본 완료':'관측일지');
    const thumbnail=stage==='floor'?first:undefined;
    if(basisId!==thumbnail?.id){
      if(basisUrl)URL.revokeObjectURL(basisUrl);
      basisId=thumbnail?.id;basisUrl=thumbnail?.photo?URL.createObjectURL(thumbnail.photo):null;
      if(basisUrl)firstImage.src=basisUrl;else firstImage.removeAttribute('src');
    }
    firstFigure.hidden=!basisUrl;
    if(completed.first&&!first&&input?.model?.ready&&records.length) notice='기본 완료 · 새 모형에서 비교하려면 기준 사진을 다시 찍으세요.';
  }
  async function load(){
    const current=epoch;
    try {
      const items=await listObservations();
      if(current!==epoch||disposed)return;
      records=items;refreshBasis();
      if(journalReadUnavailable())noticeFor('저장된 일지를 읽지 못했어요. 관측일지에서 다시 읽어 주세요.');
    } catch { if(current===epoch&&!disposed)noticeFor('저장된 일지를 읽지 못했어요.'); }
    render();
  }
  function render(){
    if(disposed)return;
    panel.hidden=!active;
    panel.dataset.open=String(opened);
    actions.hidden=!opened;
    frame.hidden=!active||!opened||mode!==1||busy||preview.open||Boolean(nativeJournal);
    frame.dataset.ready=String(ready);
    brake.disabled=busy;precisionButton.disabled=busy;retry.hidden=!canRetry;
    precisionButton.setAttribute('aria-pressed',String(precision));write(precisionButton,precision?'정밀 속도 · 켜짐':'정밀 속도');
    optical.setAttribute('aria-pressed',String(opened&&mode===1));optical.disabled=busy;
    write(optical,mode!==1?'조종석 광학으로':opened?'광학 닫기':'스틱니 광학');
    shutter.hidden=mode!==1;shutter.disabled=busy||!ready;
    journal.disabled=busy;help.disabled=busy;stageButton.disabled=busy;
    let text=notice;
    if(!text&&opened){
      const goal=stage==='rim'?'기본 · 테두리 전체':'선택 · 다른 위치에서 바닥';
      text=goal+'\n'+(currentAssessment?.reason??'스틱니를 시야에 넣으세요.');
    }else if(!text)text='직접 비행 · 스틱니 촬영';
    write(message,text);
  }
  function closePreview(focus=true,discard=false){
    if(discard&&pending)discardSessionObservation(pending.id);
    image.removeAttribute('src');if(photoUrl)URL.revokeObjectURL(photoUrl);
    photoUrl=null;pending=null;busy=false;
    if(preview.open)preview.close();
    previewActions.hidden=false;exitConfirm.hidden=true;
    buttons.forEach(button=>button.disabled=false);
    pause(false);resetAssessment();render();
    if(focus&&!disposed)callbacks.onFocusFlight();
  }
  function requestExit(){if(!busy&&pending){previewActions.hidden=true;exitConfirm.hidden=false;exitConfirm.querySelector<HTMLButtonElement>('[data-action="stay"]')?.focus();}}
  function clear(){
    epoch++;if(opened)callbacks.onOpticalChange(false);opened=false;notice='';forceBasic=false;clearInput();
    closePreview(false,true);
    if(basisUrl)URL.revokeObjectURL(basisUrl);
    basisUrl=null;basisId=undefined;firstImage.removeAttribute('src');firstFigure.hidden=true;
  }
  optical.addEventListener('click',()=>{
    if(busy)return;
    notice='';resetAssessment();
    const wasOpened=opened;
    if(mode!==1){opened=true;callbacks.onEnterCockpit();}
    else opened=!opened;
    if(opened!==wasOpened)callbacks.onOpticalChange(opened);
    render();callbacks.onFocusFlight();if(opened)void load();
  });
  stageButton.addEventListener('click',()=>{forceBasic=stage==='floor';notice='';refreshBasis();resetAssessment();render();callbacks.onFocusFlight();});
  help.addEventListener('click',()=>{resetAssessment();callbacks.onOpenHelp(help);});
  journal.addEventListener('click',()=>{
    if(busy||nativeJournal)return;
    clearInput();pause(true);resetAssessment();
    journalHost=document.createElement('div');document.body.append(journalHost);
    nativeJournal=createRoot(journalHost);
    function close(){
      nativeJournal?.unmount();nativeJournal=null;journalHost?.remove();journalHost=null;
      pause(false);resetAssessment();render();journal.focus({preventScroll:true});
    }
    nativeJournal.render(<NativeJournal onClose={close} onRecords={items=>{records=items;refreshBasis();render();}}/>);
  });
  shutter.addEventListener('click',async()=>{
    if(!ready||busy||!opened||mode!==1)return;
    const input=callbacks.getInputs(stage,first);
    if(!input)return;
    // The cached status drives only UI; the shutter validates current geometry synchronously before recording.
    busy=true;notice='촬영 중…';pause(true);render();
    const current=++epoch;
    try {
      const result=await capturePhobosFlight(input);
      if(current!==epoch||disposed)return;
      if(document.hidden||!callbacks.getInputs(stage,first)){noticeFor('관측 상태가 바뀌었어요. 다시 촬영하세요.');closePreview();return;}
      if(!result.observation?.photo?.size){noticeFor(result.reason);closePreview();return;}
      pending=result.observation;
      photoUrl=URL.createObjectURL(pending.photo!);image.src=photoUrl;
      image.alt='포보스 스틱니 '+pending.measurement.title;caption.textContent=pending.measurement.title+' · 앱 내 교육용 모형 촬영';
      previewStatus.textContent='사진을 확인한 후 일지에 저장하세요.';
      notice='';busy=false;preview.showModal();render();callbacks.onShutter();
      preview.querySelector<HTMLButtonElement>('[data-action="save"]')!.focus();
    } catch { if(current===epoch&&!disposed){noticeFor('유효한 광학 사진을 얻지 못했어요. 다시 촬영하세요.');closePreview();} }
  });
  async function save(){
    if(busy||!pending)return;
    const captured=pending,current=epoch;
    busy=true;buttons.forEach(button=>button.disabled=true);previewStatus.textContent='저장 중…';
    try{
      const status=await saveObservation(captured);
      if(current!==epoch||disposed)return;
      if(!status.persistent){
        previewStatus.textContent='사진을 저장하지 못했어요. 다시 시도하세요. 탭을 닫으면 임시 사진이 사라질 수 있어요.';
        busy=false;buttons.forEach(button=>button.disabled=false);return;
      }
      records=[captured,...records.filter(r=>r.id!==captured.id)];
      forceBasic=false;refreshBasis();
      noticeFor(phobosPhotoOf(captured)?.stage==='rim'?'기본 미션 완료 · 선택 과제도 할 수 있어요.':'두 구도 저장 완료 · 일지에서 비교하세요.');
      closePreview();
    } catch {
      if(current!==epoch||disposed)return;
      busy=false;buttons.forEach(button=>button.disabled=false);previewStatus.textContent='사진을 저장하지 못했어요. 다시 시도하세요.';
    }
  }
  preview.addEventListener('keydown',event=>event.stopPropagation());
  preview.addEventListener('cancel',event=>{event.preventDefault();requestExit();});
  preview.addEventListener('click',event=>{
    const action=(event.target as HTMLElement).closest<HTMLButtonElement>('button')?.dataset.action;
    if(!action||busy)return;
    if(action==='save')void save();
    if(action==='again'||action==='discard'){notice='';closePreview(true,true);}
    if(action==='exit')requestExit();
    if(action==='stay'){exitConfirm.hidden=true;previewActions.hidden=false;previewActions.querySelector<HTMLButtonElement>('button')?.focus();}
  });
  function invalidated(){clearInput();resetAssessment();render();}
  window.addEventListener('resize',invalidated);
  return {
    get opticalOpen(){return active&&opened&&mode===1;},
    clearInput,
    get assessment(){return currentAssessment;},
    update(isActive:boolean,currentMode:number,now:number,precise=false,retryAvailable=false){
      precision=precise;canRetry=retryAvailable;
      if(disposed)return;
      const changedActive=active!==isActive;
      if(!isActive&&active){active=false;clear();}
      else if(isActive&&!active){active=true;void load();}
      active=isActive;
      if(mode!==currentMode){mode=currentMode;resetAssessment();}
      if(!active||!opened||mode!==1||busy||preview.open||nativeJournal){render();return;}
      if(notice&&now>=noticeUntil)notice='';
      const input=callbacks.getInputs(stage,first);
      if(!input?.model?.ready||input.transitioning||input.clearance<=0||input.relativeSpeed>PHOBOS_FRAME.maximumRelativeSpeed||input.clearance>Math.max(.03,PHOBOS_FRAME.maxClearanceRadii*input.radius)){
        ready=false;since=null;
        currentAssessment=input?.model?.ready?currentAssessment:{evidence:null,reason:'스틱니 근접 모형을 준비해 주세요.'};
        if(input?.model?.ready&&now-lastSample>=125){
          const [width,height]=opticalCaptureSize(input.renderer);
          // The function exits before expensive landmark rays when outside the approach area.
          currentAssessment=measurePhobosComposition({...input,width,height});
          lastSample=now;
        }
      }else if(now-lastSample>=125){
        lastSample=now;
        refreshBasis();
        const actual=callbacks.getInputs(stage,first);
        if(!actual){resetAssessment();render();return;}
        const [width,height]=opticalCaptureSize(actual.renderer);
        currentAssessment=measurePhobosComposition({...actual,width,height});
        if(currentAssessment.evidence){since??=now;ready=now-since>=PHOBOS_FRAME.dwellMs;}
        else{since=null;ready=false;}
      }
      if(changedActive)resetAssessment();
      render();
    },
    dispose(){
      if(disposed)return;
      nativeJournal?.unmount();nativeJournal=null;journalHost?.remove();journalHost=null;
      clear();disposed=true;pause(false);
      listeners.abort();window.removeEventListener('resize',invalidated);
      panel.remove();frame.remove();preview.remove();
    },
  };
}
