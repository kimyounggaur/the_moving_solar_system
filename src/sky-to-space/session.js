import * as THREE from 'three';
import {EFFECT_IDS,skyFlags} from './config.js';
import {createLesson} from './lesson.js';
import {createQuality} from './quality.js';
import {adaptExposure,clamp} from './profile.js';
import {createAscentScene} from './scene.js';
import {TERMS,milestoneAt,recommendedTerm} from './terms.js';
import {mountLessonUI,renderHUD,renderPanel,renderTour} from './ui.js';

function rendererState(renderer){
  if(!renderer)return null;
  const canvas=renderer.domElement;
  return {canvas,parent:canvas?.parentNode,next:canvas?.nextSibling,style:canvas?.getAttribute('style'),hidden:canvas?.hidden,
    ratio:renderer.getPixelRatio(),size:renderer.getSize(new THREE.Vector2()),target:renderer.getRenderTarget(),
    viewport:renderer.getViewport(new THREE.Vector4()),scissor:renderer.getScissor(new THREE.Vector4()),
    scissorTest:renderer.getScissorTest(),clearColor:renderer.getClearColor(new THREE.Color()),clearAlpha:renderer.getClearAlpha(),
    autoClear:renderer.autoClear,autoClearColor:renderer.autoClearColor,autoClearDepth:renderer.autoClearDepth,
    autoClearStencil:renderer.autoClearStencil,toneMapping:renderer.toneMapping,toneMappingExposure:renderer.toneMappingExposure,
    outputColorSpace:renderer.outputColorSpace,infoReset:renderer.info.autoReset,sortObjects:renderer.sortObjects,
    xrEnabled:renderer.xr.enabled,shadowAuto:renderer.shadowMap.autoUpdate,
    shaderError:renderer.debug?.onShaderError,shaderCheck:renderer.debug?.checkShaderErrors};
}
function restoreRenderer(renderer,saved){
  if(!saved)return;
  const {canvas,parent,next}=saved;
  if(canvas&&parent){
    parent.insertBefore(canvas,next?.parentNode===parent?next:null);
    canvas.hidden=saved.hidden;
    if(saved.style===null)canvas.removeAttribute('style');else canvas.setAttribute('style',saved.style);
  }
  const safe=fn=>{try{fn();}catch{}};
  Object.assign(renderer,{autoClear:saved.autoClear,autoClearColor:saved.autoClearColor,autoClearDepth:saved.autoClearDepth,
    autoClearStencil:saved.autoClearStencil,toneMapping:saved.toneMapping,toneMappingExposure:saved.toneMappingExposure,
    outputColorSpace:saved.outputColorSpace,sortObjects:saved.sortObjects});
  renderer.info.autoReset=saved.infoReset;renderer.xr.enabled=saved.xrEnabled;renderer.shadowMap.autoUpdate=saved.shadowAuto;
  if(renderer.debug){renderer.debug.onShaderError=saved.shaderError;renderer.debug.checkShaderErrors=saved.shaderCheck;}
  safe(()=>renderer.setRenderTarget(null));safe(()=>renderer.setPixelRatio(saved.ratio));
  safe(()=>renderer.setSize(saved.size.x,saved.size.y,false));safe(()=>renderer.setRenderTarget(saved.target));
  safe(()=>renderer.setViewport(saved.viewport));safe(()=>renderer.setScissor(saved.scissor));
  safe(()=>renderer.setScissorTest(saved.scissorTest));safe(()=>renderer.setClearColor(saved.clearColor,saved.clearAlpha));
}

// The caller pauses/restores its flight loop. This lesson owns one RAF and
// temporarily borrows the renderer and its canvas.
export async function runSkyLesson({renderer,ship,signal,reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,mobile=false,qualityLevel=0,flags=skyFlags}={}) {
  if(signal?.aborted)return {reason:'abort',heightM:0,arrived:false};
  const lesson=createLesson(),quality=createQuality({mobile,qualityLevel,volumeAllowed:flags.volume,reduced});
  const blocked=new Set(flags.disable??[]);
  if(reduced){blocked.add('E12');blocked.add('E11');}
  let effects=new Set(EFFECT_IDS.filter(id=>!blocked.has(id)));
  const events=new AbortController(), eventOptions={signal:events.signal};
  let saved,scene,resizeObserver,rafId,resolveDone,finished=false,flat=false,dirty=true;
  let lastTick=null,lastHUD=-Infinity,viewSize='',lastGeometry='',lastProgress='',lastMilestone=null,noteUntil=0,sunAnnounced=false;
  let panel=false,expanded=false,heightLab=false,selected=TERMS[0],prior=null,preview=null,notice='',cloudCover=false,returnFocus=null,tour=null,tourBackup=null;
  const keys=new Set(),heldDirections=new Map();
  let drag=null,targetX=null,arrived=false,qualityNotice='',expoComparison=false,volumeFailed=false,renderDetails={};
  const ui=mountLessonUI({reduced,signal:events.signal,onAction:action});
  const {el,dialog,host}=ui;
  const done=new Promise(resolve=>{resolveDone=resolve;});
  function focus(node){queueMicrotask(()=>{if(!finished&&node?.isConnected&&!node.disabled)node.focus({preventScroll:true});});}
  function release(){
    keys.clear();
    const captures=[...heldDirections].map(([id,direction])=>[direction<0?el('left'):el('right'),id]);
    if(drag)captures.push([host,drag.id]);
    heldDirections.clear();drag=null;targetX=null;
    for(const [element,id] of captures)try{if(element.hasPointerCapture?.(id))element.releasePointerCapture(id);}catch{}
    delete el('left').dataset.held;delete el('right').dataset.held;
  }
  function paintOptions(){
    if(!panel)return;
    const unavailable=new Set(blocked),q=quality.settings();
    if(q.noDecorative||q.quality===0)unavailable.add('E12');
    if(q.quality===0)unavailable.add('E11');
    renderPanel(ui,{panel,expanded,heightLab,term:selected,effects,blocked:unavailable,notice,cloudCover,
      tour,heightM:preview?.hM??lesson.state.hM,reduced,flat});
    dirty=true;
  }
  function normalizeEffects(){
    for(const id of blocked)effects.delete(id);
    for(const term of TERMS)if(term.requires.some(id=>!effects.has(id)))effects.delete(term.id);
  }
  function start(mode){
    if(reduced){enterPanel(true);return;}
    lesson.start(mode);release();lastTick=null;lastMilestone=null;lastProgress='';sunAnnounced=false;arrived=false;
    noteUntil=3;dirty=true;
  }
  function enterPanel(isHeight=false){
    if(panel)return;
    returnFocus=document.activeElement;
    prior={snapshot:lesson.snapshot(),effects:new Set(effects)};
    lesson.pause();release();lastTick=null;panel=true;expanded=false;heightLab=isHeight;
    const original=lesson.frame({effects});
    preview=isHeight?lesson.seekPreview(0,{effects,sunElevationDeg:-4.5}):{...original,marker:null};
    selected=recommendedTerm(preview.hM);cloudCover=false;notice='';
    paintOptions();focus(el('panel-title'));
  }
  function closePanel(){
    if(!panel)return;
    if(tour)exitTour();
    effects=new Set(prior.effects);lesson.restore(prior.snapshot);if(lesson.state.phase==='running')lesson.pause();
    panel=false;preview=null;prior=null;expanded=false;heightLab=false;cloudCover=false;notice='';expoComparison=false;
    ui.panel.hidden=true;dialog.dataset.panel='closed';
    release();lastTick=null;lastMilestone=null;dirty=true;
    const phase=lesson.state.phase;
    const destination=phase==='paused'?el('resume'):phase==='ready'?el(reduced?'height-lab':'auto'):phase==='arrived'?el('arrived-height'):returnFocus;
    returnFocus=null;focus(destination||el('terms'));
  }
  function setHeight(hM,custom={}) {
    if(!panel)return;
    expoComparison=false;
    preview=lesson.seekPreview(clamp(Number(hM)||0,0,400000),{effects,sunElevationDeg:-4.5,...custom,cloudCover,marker:null});
    heightLab=true;dirty=true;if(!tour)paintOptions();
  }
  function chooseTerm(id) {
    const term=TERMS.find(t=>t.id===id);if(!term)return;
    selected=term;
    if(blocked.has(id))notice='현재 기기 또는 실행 설정에서는 이 효과를 켤 수 없어요. '+term.fallbackText;
    else if(term.requires.some(x=>!effects.has(x)))notice='먼저 '+term.requires.map(x=>TERMS.find(t=>t.id===x).ko).join(', ')+' 효과를 켜 주세요.';
    else if(id==='E02'&&preview?.sunElevationDeg<0)notice='지금은 해가 가려져 있어요. 잘 보이는 높이로 이동해 비교할 수 있어요.';
    else if(id==='E12'&&!(preview?.hM>=17400&&preview?.hM<=27000))notice='17~27km에서 가로 빛줄기를 비교할 수 있어요.';
    else if(id==='E05'&&!(preview?.coneAgeS>=0&&preview.coneAgeS<1))notice='응결이 보이는 순간의 고정 장면을 사용할 수 있어요.';
    else notice='';
    paintOptions();
  }
  function applyPreset(){
    const {heightM,heightsKm,exposureTarget,...rest}=selected.preset;
    cloudCover=Boolean(rest.cloudCover);notice=rest.sunElevationDeg===8?'햇빛 방향을 +8°로 바꾼 예시예요.':rest.sunElevationDeg===1.2?'해가 보이는 일몰 전의 예시예요.':'대표 장면에서 비교하고 있어요.';
    for(const id of selected.requires)if(!blocked.has(id))effects.add(id);
    setHeight(heightM,rest);heightLab=false;
    if(selected.id==='E11'){preview={...preview,exposureEV:0};expoComparison=!tour&&effects.has('E11');}
    if(!tour)paintOptions();
  }
  function toggle(id){
    const term=TERMS.find(t=>t.id===id);if(!term||blocked.has(id)||term.requires.some(x=>!effects.has(x)))return;
    if(effects.has(id))effects.delete(id);else effects.add(id);
    normalizeEffects();
    if(id==='E11'&&preview){preview={...preview,exposureEV:0};expoComparison=effects.has(id)&&!tour;}
    paintOptions();
  }
  function startTour(){
    if(tour){exitTour();return;}
    tourBackup={preview:{...preview},selected,effects:new Set(effects),cloudCover,heightLab,notice,expoComparison};expoComparison=false;
    tour={index:0,elapsed:0,running:!reduced,label:'제목'};loadTour();focus(el('tour-pause'));
  }
  function loadTour(){
    selected=TERMS[tour.index];tour.elapsed=0;tour.label='제목';
    effects=new Set(EFFECT_IDS.filter(id=>!blocked.has(id)));effects.delete(selected.id);
    normalizeEffects();applyPreset();paintOptions();
  }
  function exitTour(){
    if(!tour)return;
    ({preview,selected,effects,cloudCover,heightLab,notice,expoComparison}=tourBackup);
    tour=null;tourBackup=null;paintOptions();
  }
  function updateTour(dt){
    if(!tour?.running)return;
    const before=tour.elapsed;tour.elapsed+=dt;
    if(tour.elapsed>=7){
      if(tour.index>=TERMS.length-1){tour.elapsed=7;tour.running=false;renderTour(ui,tour);return;}
      tour.index++;loadTour();return;
    }
    const label=tour.elapsed<1?'제목':tour.elapsed<3?'효과 OFF':tour.elapsed<6?'효과 ON':'정리';
    if(label!==tour.label){
      tour.label=label;
      if(tour.elapsed>=3&&!blocked.has(selected.id)&&selected.requires.every(id=>effects.has(id))){effects.add(selected.id);if(selected.id==='E03'&&!blocked.has('E04'))effects.add('E04');}
      else effects.delete(selected.id);
      normalizeEffects();paintOptions();
    }
    if(selected.id==='E11'&&tour.elapsed>=3&&effects.has('E11')){
      preview={...preview,exposureEV:adaptExposure(preview.exposureEV??0,.5,Math.max(0,tour.elapsed-Math.max(3,before)))};
      dirty=true;
    }
  }
  function action(name,value){
    if(finished)return;
    if(name==='exit'){finish('exit');return;}
    if(name==='auto'||name==='manual'){start(name);return;}
    if(name==='replay'){lesson.reset();release();lastTick=null;lastMilestone=null;lastProgress='';sunAnnounced=false;dirty=true;return;}
    if(name==='pause'&&!panel){
      if(lesson.state.phase==='running'){lesson.pause();release();dialog.dataset.phase='paused';}
      else if(lesson.state.phase==='paused'){lesson.resume();lastTick=null;dialog.dataset.phase='running';}
      dirty=true;return;
    }
    if(name==='height-lab'){enterPanel(true);return;}
    if(name==='terms'){enterPanel(false);return;}
    if(name==='close-panel'){closePanel();return;}
    if(!panel)return;
    if(name==='expand'){expanded=!expanded;paintOptions();}
    else if(name==='height'){if(tour)exitTour();notice='태양 방향을 −4.5°로 고정했어요.';setHeight(value);}
    else if(name==='term-height'){if(tour)exitTour();const {heightM,heightsKm,exposureTarget,...rest}=selected.preset;setHeight(value,rest);heightLab=false;paintOptions();}
    else if(name==='cloud-cover'){cloudCover=!cloudCover;preview={...preview,transmittanceToSun01:cloudCover?0:1,cloudCover};paintOptions();}
    else if(name==='current'){if(tour)exitTour();preview={...lesson.frame({effects}),marker:null};cloudCover=false;heightLab=false;notice='비교를 열기 전의 고도와 햇빛 방향을 되살렸어요.';paintOptions();}
    else if(name==='term'){if(tour)exitTour();chooseTerm(value);}
    else if(name==='toggle'||name==='detail-toggle'){if(tour)exitTour();toggle(name==='toggle'?value:selected.id);}
    else if(name==='preset'){if(tour)exitTour();applyPreset();}
    else if(name==='all-off'||name==='all-on'){if(tour)exitTour();effects=name==='all-off'?new Set():new Set(EFFECT_IDS);normalizeEffects();paintOptions();}
    else if(name==='tour')startTour();
    else if(name==='tour-exit')exitTour();
    else if(tour&&name==='tour-pause'){if(reduced){toggle(selected.id);tour.label=effects.has(selected.id)?'효과 ON':'효과 OFF';}else tour.running=!tour.running;renderTour(ui,tour);}
    else if(tour&&(name==='tour-next'||name==='tour-previous')){tour.index=clamp(tour.index+(name==='tour-next'?1:-1),0,TERMS.length-1);loadTour();}
  }
  function dismiss(){if(panel)closePanel();else finish('exit');}
  function finish(reason='exit'){
    if(finished)return;finished=true;release();resolveDone({reason,heightM:lesson.state.hM,arrived,mobile,flat});
  }
  function gpuOff(reason='그래픽 연결이 끊겼어요. 글과 원리 그림으로 계속할 수 있어요.'){
    try{scene?.dispose();}catch{}scene=null;flat=true;dirty=true;qualityNotice=reason;dialog.dataset.flat='true';
    if(saved?.canvas)saved.canvas.hidden=true;
    el('announcer').textContent=reason;el('fallback').hidden=false;
    if(panel)paintOptions();
  }
  function frameNow(){
    const q=quality.settings();const opts={...q,effects,reducedMotion:reduced};
    if(q.noDecorative)opts.effects=new Set([...effects].filter(id=>id!=='E12'));
    if(q.quality===0)opts.effects=new Set([...opts.effects].filter(id=>!['E12','E11'].includes(id)));
    const view=preview?{...preview,...opts,marker:null,cloudCover,transmittanceToSun01:cloudCover?0:1}:lesson.frame(opts);
    if(!opts.effects.has('E11'))view.exposureEV=0;
    return view;
  }
  function resize(frame){
    if(!scene)return;
    const rect=host.getBoundingClientRect();if(rect.width<1||rect.height<1)return;
    const maxPixels=mobile?1200000:3200000,dpr=Math.min(saved.ratio,window.devicePixelRatio||1,frame.dprCap,Math.sqrt(maxPixels/(rect.width*rect.height)));
    const key=rect.width.toFixed(1)+':'+rect.height.toFixed(1)+':'+dpr.toFixed(3);
    if(key!==viewSize){scene.resize(Math.round(rect.width),Math.round(rect.height),dpr);viewSize=key;}
  }
  function tick(now){
    if(finished)return;
    const gap=lastTick===null?0:now-lastTick;lastTick=now;const stateBefore=lesson.state;
    if(!document.hidden&&!panel&&stateBefore.phase==='running'){
      const axis=Number(keys.has('ArrowRight')||[...heldDirections.values()].includes(1))-Number(keys.has('ArrowLeft')||[...heldDirections.values()].includes(-1));
      lesson.step(gap/1000,{axis,targetX:targetX??undefined});dirty=true;
    }else if(panel&&!document.hidden&&tour?.running){updateTour(Math.min(.1,gap/1000));dirty=true;}
    if(panel&&!tour&&expoComparison&&preview&&!document.hidden){
      if(effects.has('E11')&&quality.settings().quality!==0){
        const target=preview.targetEV??.5;
        const ev=adaptExposure(preview.exposureEV??0,target,Math.max(0,Math.min(.1,gap/1000)));
        preview={...preview,exposureEV:ev};dirty=true;
        if(Math.abs(ev-target)<.002)expoComparison=false;
      } else expoComparison=false;
    }
    const state=lesson.state;
    if(state.phase==='arrived'&&!arrived){arrived=true;release();el('announcer').textContent='400km 도착';}
    if(state.phase==='running')quality.sample(gap,{hM:state.hM,paused:false,hidden:document.hidden});
    const frame=frameNow(),m=milestoneAt(frame.hM);
    let announce='';
    if(!panel&&state.phase==='running'){
      if(m!==lastMilestone){lastMilestone=m;noteUntil=state.visualTimeS+3.3;if(m[0]===3000||m[0]===9000)announce=m[1];}
      if(!sunAnnounced&&frame.hM>=17443.31&&frame.geometricDisk01>.001){
        sunAnnounced=true;announce=frame.transmittanceToSun01<.1?'지평선 위에 있지만 구름에 가려져요':'해가 다시 보임';
      }
    }
    const geometryKey=[panel,expanded,frame.quality,frame.dprCap,viewSize].join(':');
    const elapsed=state.visualTimeS;
    const note=!panel&&state.phase==='running'?elapsed<3?(state.mode==='manual'?'좌우로 밀기 · 방향키로 이동':'조작 없이 감상할 수 있어요'):elapsed<noteUntil?m[2]:'':'';
    if(dirty||geometryKey!==lastGeometry){
      try{if(scene&&!expanded){
        resize(frame);scene.render(frame);
        renderDetails=scene.diagnostics?.()??{};
        if(renderDetails.world?.volumeFailed&&!volumeFailed){
          volumeFailed=true;quality.downgrade('입체 구름 준비 실패 · 간편 구름');qualityNotice='간편 구름 · 입체 경로 오류 후 대체';
          paintOptions();
        }
        if(Number.isFinite(renderDetails.drawCalls))dialog.dataset.drawCalls=String(renderDetails.drawCalls);
        if(Number.isFinite(renderDetails.triangles))dialog.dataset.triangles=String(renderDetails.triangles);
        if(renderDetails.world?.cloudMode)dialog.dataset.cloudMode=renderDetails.world.cloudMode;
      }}catch{gpuOff();}
      lastGeometry=geometryKey;dirty=false;
    }
    const progressKey=[state.phase,panel,expanded,flat].join(':');
    const moved=lastProgress!==progressKey;
    if(now-lastHUD>=100||moved||announce){
      lastHUD=now;lastProgress=progressKey;
      const q=quality.settings();
      renderHUD(ui,frame,{phase:panel?'compare':state.phase,mode:state.mode,panel,cloudCover,flat,term:selected,note,
        feedback:state.feedback,announce,activeQuality:(qualityNotice||q.fallbackText||(renderDetails.world?.cloudMode==='volume'&&scene?'입체 구름 · '+q.viewSteps+' 표본':renderDetails.world?.cloudMode==='off'?'구름 효과 없음':'간편 구름 · '+(scene?'실시간 표현':'원리 그림')))+(renderDetails.world?.starSource==='model'?' · 별 위치 예시':'')});
      if(moved&&!panel){
        if(state.phase==='ready')focus(el(reduced?'height-lab':'auto'));
        if(state.phase==='running')focus(state.mode==='manual'?host:el('pause'));
        if(state.phase==='paused')focus(el('resume'));
        if(state.phase==='arrived')focus(el('arrived-height'));
      }
    }
    if(tour)renderTour(ui,tour);
    rafId=requestAnimationFrame(tick);
  }
  function manualActive(){return !panel&&lesson.state.mode==='manual'&&lesson.state.phase==='running';}
  function keyboard(e,down){
    e.stopPropagation();
    if(down&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)dismiss();return;}
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    if(!down){keys.delete(e.key);return;}
    if(e.target.closest('button,input,select,textarea,a,[contenteditable=true]'))return;
    if(manualActive()){e.preventDefault();keys.add(e.key);}
  }
  function lossOfFocus(){
    release();lastTick=null;dirty=true;
    if(!panel&&lesson.state.phase==='running')lesson.pause();
    if(tour)tour.running=false;
  }
  try{
    saved=rendererState(renderer);
    document.body.append(dialog);dialog.showModal();
    dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss();},eventOptions);
    dialog.addEventListener('keydown',e=>keyboard(e,true),eventOptions);
    dialog.addEventListener('keyup',e=>keyboard(e,false),eventOptions);
    signal?.addEventListener('abort',()=>finish('abort'),{...eventOptions,once:true});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)lossOfFocus();else{lastTick=null;dirty=true;}},eventOptions);
    window.addEventListener('blur',lossOfFocus,eventOptions);
    window.addEventListener('pagehide',()=>finish('pagehide'),eventOptions);
    window.addEventListener('resize',()=>{release();dirty=true;viewSize='';},eventOptions);
    if(typeof ResizeObserver!=='undefined'){resizeObserver=new ResizeObserver(()=>{dirty=true;viewSize='';});resizeObserver.observe(host);}
    for(const [id,direction] of [['left',-1],['right',1]]){
      const b=el(id);
      b.addEventListener('pointerdown',e=>{if(!manualActive()||e.button!==0)return;e.preventDefault();heldDirections.set(e.pointerId,direction);b.dataset.held='true';try{b.setPointerCapture(e.pointerId);}catch{}},eventOptions);
      const clear=e=>{heldDirections.delete(e.pointerId);if(![...heldDirections.values()].includes(direction))delete b.dataset.held;};
      for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,clear,eventOptions);
      b.addEventListener('click',e=>{if(e.detail===0&&manualActive())lesson.step(1/60,{targetX:lesson.state.x+direction*.18});},eventOptions);
    }
    host.addEventListener('pointerdown',e=>{if(!manualActive()||e.button!==0||drag)return;drag={id:e.pointerId,startX:e.clientX,startY:e.clientY,x:lesson.state.x,captured:false};},eventOptions);
    host.addEventListener('pointermove',e=>{
      if(!drag||e.pointerId!==drag.id||!manualActive())return;
      const dx=e.clientX-drag.startX,dy=e.clientY-drag.startY;
      if(!drag.captured){if(Math.abs(dx)<8||Math.abs(dx)<=Math.abs(dy))return;drag.captured=true;try{host.setPointerCapture(e.pointerId);}catch{}}
      if(e.cancelable)e.preventDefault();targetX=clamp(drag.x+dx/(Math.max(1,host.clientWidth)*.32),-1,1);
    },eventOptions);
    for(const type of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(type,e=>{if(drag?.id===e.pointerId){drag=null;targetX=null;}},eventOptions);
    if(renderer&&saved?.canvas&&!renderer.getContext().isContextLost()){
      const canvas=saved.canvas;host.append(canvas);canvas.hidden=false;
      canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lossOfFocus();gpuOff();},eventOptions);
      try{scene=createAscentScene({renderer,ship,mobile,reduced});}catch{gpuOff('3D 장면을 사용할 수 없어 글과 원리 그림으로 계속해요.');}
    }else gpuOff('3D 장면을 사용할 수 없어 글과 원리 그림으로 계속해요.');
    focus(el(reduced?'height-lab':'auto'));tick(performance.now());
    if(signal?.aborted)finish('abort');
    return await done;
  }finally{
    finished=true;cancelAnimationFrame(rafId);release();events.abort();resizeObserver?.disconnect();
    try{scene?.dispose();}catch{}
    restoreRenderer(renderer,saved);
    if(dialog.open)dialog.close();dialog.remove();
  }
}
