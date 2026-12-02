import { MathUtils, Vector3 } from 'three';
import { applyNeptuneViewOffset } from './neptune-camera.js';
import { createEuropaRoute, createEuropaCameraSolver, constrainEuropaEye, europaCameraUp,
  europaPointVisible, EUROPA_ROUTE_SECONDS } from './europa-camera.js';
import { EUROPA_LANDMARKS, europaExampleNormal } from './europa-landmarks.js';
import { createHypothesisState, setHypothesis, activateHypothesisReplay, pauseHypothesisReplay,
  advanceHypothesis } from './europa-plume-model.js';
import { createEuropaHypothesisPlume } from './europa-hypothesis-plume.js';
import './europa-observation.css';

export const EUROPA_PRESETS = Object.freeze(['europa-fissures','europa-hypothesis']);
const Y = new Vector3(0,1,0), DEFAULT_RAY = new Vector3(0,0,1);
const changeText = (el,value) => { if(el.textContent!==value)el.textContent=value; };
const visibleRect = el => el && !el.hidden && getComputedStyle(el).display!=='none'
  && getComputedStyle(el).visibility!=='hidden' ? el.getBoundingClientRect() : null;

export function createEuropaObservation({body,jupiter,radius,hostRadius,camera,controls,
  reduceMotion,captureMode,onExit,onChange,onRetry,onError}) {
  const root=document.createElement('section');
  root.id='europa-observation';root.hidden=true;
  root.setAttribute('aria-labelledby','europa-observation-title');
  root.innerHTML=`
    <div id="europa-actions" role="group" aria-label="유로파 관측 조작">
      <button type="button" id="europa-route" aria-pressed="false">균열 경로 재생</button>
      <button type="button" id="europa-hypothesis-toggle" aria-pressed="false" aria-describedby="europa-hypothesis-explanation">가설 보기 OFF</button>
      <button type="button" id="europa-replay" aria-pressed="false" hidden>가능한 분출 재현</button>
      <button type="button" id="europa-facts" aria-expanded="false" aria-controls="europa-facts-panel">관측 근거</button>
      <button type="button" id="europa-exit">관측 종료</button>
    </div>
    <div id="europa-copy">
      <strong id="europa-observation-title">유로파 · 얼음 균열</strong>
      <p class="europa-note">관측 지도 기반 · 색·거리·시간은 학습용</p>
      <p id="europa-surface-note"></p>
      <div id="europa-hypothesis-caption" hidden>
        <strong>가능한 분출 재현 · 가설</strong>
        <p>수증기 검출은 관측 사실. 실제 분출 위치·시기·빈도·규모 미확인. 예시 위치·색·크기·시간은 학습용.</p>
      </div>
      <p id="europa-message" role="status" hidden></p>
      <div id="europa-facts-panel" hidden>
        <p><b>관측 사실:</b> 갈릴레오·보이저 표면 지도. 2019년 유로파 상공 수증기 직접 검출 발표.</p>
        <p><b>과학적 가설:</b> 어느 균열에서 분출하는지, 얼마나 자주·크게 분출하는지는 아직 확정되지 않았습니다. 엔셀라두스의 관측된 분출과 다릅니다.</p>
        <p>옅은 입자와 빛은 가능한 분출 물질의 시각화입니다. 미관측 지형과 색 보정은 실제 측정치가 아닙니다.</p>
        <p><a href="https://science.nasa.gov/missions/europa-clipper/nasa-scientists-confirm-water-vapor-on-europa/" target="_blank" rel="noopener">NASA 수증기 관측</a> · <a href="https://www.nasa.gov/missions/are-water-plumes-spraying-from-europa-nasas-europa-clipper-is-on-the-case/" target="_blank" rel="noopener">분출 가능성</a> · <a href="./assets/europa/NOTICE.txt" target="_blank" rel="noopener">지도 출처</a></p>
      </div>
      <button type="button" id="europa-texture-retry-observation" hidden>지도 다시 불러오기</button>
    </div>
    <div id="europa-pin" hidden>예시 위치</div>
    <p class="europa-sr" id="europa-hypothesis-explanation">가설 보기는 관측된 분출구가 아니라 한 번의 교육용 재현을 허용합니다. 별도로 분출 재현 버튼을 눌러야 시작합니다.</p>
    <span class="europa-sr" role="status" id="europa-replay-status"></span>`;
  document.getElementById('ui').append(root);
  const el=id=>root.querySelector('#'+id);
  const actions=el('europa-actions'),copy=el('europa-copy'),routeButton=el('europa-route'),
    hypothesisButton=el('europa-hypothesis-toggle'),replayButton=el('europa-replay'),
    factsButton=el('europa-facts'),factsPanel=el('europa-facts-panel'),caption=el('europa-hypothesis-caption'),
    retryButton=el('europa-texture-retry-observation'),pin=el('europa-pin'),message=el('europa-message'),
    surfaceNote=el('europa-surface-note'),status=el('europa-replay-status');
  const route=createEuropaRoute(),solver=createEuropaCameraSolver(),hypothesis=createHypothesisState();
  const localEye=new Vector3(),localTarget=new Vector3(),localUp=Y.clone();
  const n=new Vector3(),tangent=new Vector3(),hostLocal=new Vector3(),worldCenter=new Vector3(),
    worldUp=new Vector3(),savedEye=new Vector3(),savedTarget=new Vector3(),previousEye=DEFAULT_RAY.clone(),
    point=new Vector3(),projected=new Vector3(),dir=new Vector3();
  const example=europaExampleNormal(),examplePoint=example.clone().multiplyScalar(radius*1.006);
  let active=false,manual=false,exampleView=false,applying=false,routeState='idle',routeTime=0,progress=0;
  let approach=0,approaching=false,pose=null,safeRect=null,plume=null,fitFailed=false,layoutDirty=false;
  let surface={ready:false,pending:true,error:null,effectiveQuality:null,targetQuality:'standard'};
  let frameStatus='';
  const motionQuery=matchMedia('(prefers-reduced-motion: reduce)');

  function syncUI() {
    changeText(routeButton,routeState==='running'?'균열 일시정지':routeState==='paused'?'균열 계속 보기':
      routeState==='complete'?'균열 다시 보기':'균열 경로 재생');
    routeButton.setAttribute('aria-pressed',String(routeState==='running'));
    hypothesisButton.setAttribute('aria-pressed',String(hypothesis.enabled));
    changeText(hypothesisButton,`가설 보기 ${hypothesis.enabled?'ON':'OFF'}`);
    replayButton.hidden=!hypothesis.enabled;
    caption.hidden=!hypothesis.enabled;
    root.dataset.hypothesis=String(hypothesis.enabled);
    replayButton.setAttribute('aria-pressed',String(hypothesis.replay==='running'));
    changeText(replayButton,hypothesis.replay==='running'?'분출 일시정지':hypothesis.replay==='paused'?'분출 계속 보기':
      hypothesis.replay==='complete'?'분출 다시 보기':'가능한 분출 재현');
    routeButton.disabled=!surface.ready;
    hypothesisButton.disabled=!surface.ready;
    replayButton.disabled=!surface.ready;
    retryButton.hidden=!surface.error;
    const tier={standard:'1K',high:'2K',ultra:'4K'}[surface.effectiveQuality];
    changeText(surfaceNote,surface.error==='standard'?'지도 준비 실패 · 재시도해 주세요.':
      surface.error==='detail'?'세부 지도 실패 · 표준 지도 사용':
      surface.pending?(tier?`표면 ${tier} · 세부 지도 준비 중`:'표면 지도 준비 중…'):
      tier?`표면 ${tier} · 관측 해상도는 지역마다 다름`:'');
    changeText(status,hypothesis.replay==='running'?'가설 재현 중':hypothesis.replay==='paused'?'가설 재현 일시정지':
      hypothesis.replay==='complete'?'가설 재현 종료 · 다시 보기 가능':hypothesis.enabled?'가설 보기 활성화':'가설 보기 비활성화');
    factsButton.setAttribute('aria-expanded',String(!factsPanel.hidden));
  }
  function showMessage(value){
    changeText(message,value);message.hidden=!value;
  }

  function layout(){
    const w=innerWidth,h=innerHeight,margin=10;
    const header=visibleRect(document.querySelector('.topbar'));
    // Reserve the view selector even during the panel-close visibility transition.
    // Its fixed box remains real; relying on transient CSS visibility can place
    // the first action over the toggle on a reduced-motion phone.
    const menuEl=document.getElementById('ship-views');
    const menu=menuEl && !menuEl.hidden && getComputedStyle(menuEl).display!=='none'
      ? menuEl.getBoundingClientRect() : null;
    const list=visibleRect(document.getElementById('selector'));
    const toolbar=visibleRect(document.getElementById('time-toolbar'));
    const panelEl=document.getElementById('panel');
    const panel=panelEl?.classList.contains('open')?visibleRect(panelEl):null;
    const narrow=w<=720;
    const top=Math.max(margin,(header?.bottom??0)+8,narrow&&list?(list.bottom+6):0);
    const left=!narrow&&list?Math.max(margin,list.right+margin):margin;
    const actionTop=Math.max(top,(menu?.bottom??0)+6);
    actions.style.top=`${Math.round(actionTop)}px`;
    actions.style.right=`${Math.max(margin,Math.round(w-(menu?.right??w-margin)))}px`;
    const a=actions.getBoundingClientRect();
    const actionVisible=getComputedStyle(actions).visibility!=='hidden';
    let right=actionVisible?Math.min(w-margin,a.left-margin):w-margin;
    if(panel&&!narrow)right=Math.min(right,panel.left-margin);
    right=Math.max(left+48,right);
    // Keep the compact warning at the bottom of the unobstructed region;
    // when a mobile settings panel covers that area, move it above the panel.
    let bottom=Math.min(h-margin,(toolbar?.top??h)-6);
    if(panel&&narrow)bottom=Math.min(bottom,panel.top-8);
    copy.style.left=`${Math.round(left)}px`;
    const capWidth = h<=500&&w>720 ? 620 : 480;
    const availableWidth = Math.max(84, Math.min(capWidth, right-left));
    // If the caption is below the column, let it use the full width so
    // the uncertainty text needs fewer wrapped lines on a 320px phone.
    const wideWidth = Math.max(availableWidth, Math.min(capWidth, w-left-margin));
    copy.style.width=`${Math.floor(panel&&!narrow?availableWidth:wideWidth)}px`;
    copy.style.bottom=`${Math.max(margin,h-bottom)}px`;
    copy.style.top='auto';
    let copyRect=copy.getBoundingClientRect();
    if(actionVisible && copyRect.top < a.bottom + 6){
      copy.style.width=`${Math.floor(availableWidth)}px`;
      copyRect=copy.getBoundingClientRect();
    }
    if(copyRect.top<top+44){
      // In very small or transient panel layouts, use the visible top edge.
      copy.style.top=`${Math.round(top)}px`;copy.style.bottom='auto';
      copyRect=copy.getBoundingClientRect();
      safeRect={left,top:Math.min(bottom-36,copyRect.bottom+6),right,bottom:Math.max(bottom,top+70)};
    } else {
      safeRect={left,top,right,bottom:Math.max(top+36,copyRect.top-6)};
    }
    safeRect=applyNeptuneViewOffset(camera,safeRect,w,h);
    layoutDirty=false;
  }

  function sampleHost(){
    jupiter.getWorldPosition(worldCenter);
    body.worldToLocal(hostLocal.copy(worldCenter));
  }
  function computePose(){
    if(!active||!safeRect)return false;
    sampleHost();
    if(exampleView){n.copy(example);route.tangentAt(route.exampleProgress,tangent);}
    else {route.pointAt(progress,n);route.tangentAt(progress,tangent);}
    const candidate=solver.fit({normal:n,tangent,radius,jupiterLocal:hostLocal,jupiterRadius:hostRadius,
      camera,safeRect,width:innerWidth,height:innerHeight,plume:exampleView});
    if(candidate){
      pose=candidate;fitFailed=false;
    } else {
      // A whole-globe fallback is always safe; do not start an unframed replay.
      fitFailed=true;
      const eye=n.clone().multiplyScalar(radius*2.8);
      pose={eye,target:new Vector3(),up:europaCameraUp(Y,eye,new Vector3()),ground:n.clone().multiplyScalar(radius),hostHits:0,moonHits:1,candidate:-1};
    }
    if(!manual) {
      localEye.copy(pose.eye);localTarget.copy(pose.target);localUp.copy(pose.up);
    }
    return !fitFailed;
  }

  function captureManual(){
    if(!active||!manual)return;
    const maxDistance=Math.min(.16,hostLocal.length()-hostRadius-.01);
    body.worldToLocal(localEye.copy(camera.position));
    body.worldToLocal(localTarget.copy(controls.target));
    constrainEuropaEye(localEye,radius,camera.near,previousEye,Math.max(radius+.004,maxDistance));
    if(!Number.isFinite(localTarget.lengthSq())||localEye.distanceToSquared(localTarget)<1e-10){
      localTarget.set(0,0,0);
    }
    previousEye.copy(localEye);
    // Preserve local up, avoiding view/up degeneracy on manual rotation.
    europaCameraUp(localUp,localEye,localTarget,localUp);
    applyLocalPose();
  }
  function applyLocalPose(){
    const maxDistance=Math.max(radius+.004,Math.min(.16,hostLocal.length()-hostRadius-.01));
    constrainEuropaEye(localEye,radius,camera.near,previousEye,maxDistance);
    camera.position.copy(body.localToWorld(savedEye.copy(localEye)));
    controls.target.copy(body.localToWorld(savedTarget.copy(localTarget)));
    worldUp.copy(localUp).transformDirection(body.matrixWorld);
    camera.up.copy(worldUp);camera.lookAt(controls.target);
    camera.updateMatrixWorld(true);
    previousEye.copy(localEye);
  }
  function fit(preserve=true){
    if(!active)return false;
    layout();
    if(!preserve){manual=false;approaching=false;}
    if(!manual)computePose();
    applying=true;
    applyLocalPose();controls.update();camera.updateMatrixWorld(true);
    applying=false;
    onChange();
    return !fitFailed;
  }

  function stopTrajectory(){
    if(routeState==='running')routeState='paused';
  }
  function controlStart(){
    if(!active)return;
    // Inputs own the manual pose until an explicit guided replay.
    stopTrajectory();approaching=false;manual=true;captureManual();syncUI();onChange();
  }
  function controlChange(){
    if(active&&manual&&!applying){captureManual();onChange();}
  }
  function dolly(factor){
    if(!active)return false;
    controlStart();
    camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target);
    captureManual();controls.update();onChange();
    return true;
  }
  function routeAction(){
    if(!surface.ready)return;
    if(routeState==='running'){stopTrajectory();}
    else {
      factsPanel.hidden=true;
      if(hypothesis.replay==='running')pauseHypothesisReplay(hypothesis);
      manual=false;exampleView=false;approaching=false;
      if(routeState==='complete'||routeState==='idle')routeTime=0;
      progress=MathUtils.smoothstep(routeTime,0,EUROPA_ROUTE_SECONDS);
      routeState='running';
      showMessage('');fit(false);
    }
    syncUI();onChange();
  }
  function toggleHypothesis(){
    if(!surface.ready)return;
    const enabled=!hypothesis.enabled;
    if(!enabled&&document.activeElement===replayButton)hypothesisButton.focus({preventScroll:true});
    setHypothesis(hypothesis,enabled);
    if(!enabled){plume?.hide();pin.hidden=true;}
    showMessage('');syncUI();
    fit(true);
  }
  function replayAction(){
    if(!surface.ready||!hypothesis.enabled)return;
    if(hypothesis.replay==='running') {
      pauseHypothesisReplay(hypothesis);syncUI();onChange();return;
    }
    stopTrajectory();approaching=false;manual=false;exampleView=true;
    factsPanel.hidden=true;syncUI();
    showMessage('');
    if(!fit(false)||!pose.hostHits){
      showMessage('예시점의 안전한 구도를 확보하지 못했습니다. 화면을 넓힌 뒤 다시 눌러 주세요.');
      syncUI();fit(true);return;
    }
    plume??=createEuropaHypothesisPlume({body,radius,originNormal:example});
    activateHypothesisReplay(hypothesis);
    syncUI();onChange();
  }
  const action = fn => () => { try { fn(); } catch(error) { onError?.(error); } };
  routeButton.onclick=action(routeAction);
  hypothesisButton.onclick=action(toggleHypothesis);
  replayButton.onclick=action(replayAction);
  factsButton.onclick=action(()=>{factsPanel.hidden=!factsPanel.hidden;syncUI();fit(true);});
  const layoutObserver = new MutationObserver(() => {
    if (!active) return;
    layoutDirty = true;
    onChange();
  });
  for (const [id,attributeFilter] of [
    ['panel',['class','hidden']],['selector',['class']],
    ['ship-view-toggle',['aria-expanded']],
  ]) {
    const node = document.getElementById(id);
    if(node)layoutObserver.observe(node,{attributes:true,attributeFilter});
  }
  el('europa-exit').onclick=onExit;
  retryButton.onclick=onRetry;

  function onMotionPreference(event) {
    if (!active || !event.matches) return;
    approaching=false;stopTrajectory();pauseHypothesisReplay(hypothesis);syncUI();onChange();
  }
  motionQuery.addEventListener('change',onMotionPreference);

  function enter(preset){
    active=true;root.hidden=false;manual=false;exampleView=false;routeState='idle';routeTime=progress=0;
    approach=0;approaching=false;fitFailed=false;pose=null;setHypothesis(hypothesis,false);plume?.hide();
    pin.hidden=true;factsPanel.hidden=preset!=='europa-hypothesis';showMessage('');
    syncUI();fit(false);
    if(!reduceMotion&&!motionQuery.matches&&!captureMode&&surface.ready&&!fitFailed){
      approaching=true;
      beforeControls(0);controls.update();afterControls();
    }
    (preset==='europa-hypothesis'?factsButton:routeButton).focus({preventScroll:true});
  }
  function exit(){
    active=false;root.hidden=true;manual=false;exampleView=false;applying=false;approaching=false;
    setHypothesis(hypothesis,false);routeState='idle';routeTime=progress=0;
    plume?.hide();pin.hidden=true;pose=null;safeRect=null;fitFailed=false;showMessage('');syncUI();
  }
  function setSurfaceStatus(next){
    const previous=surface;surface=next;
    if(!active)return;
    if(!surface.ready){
      setHypothesis(hypothesis,false);plume?.hide();pin.hidden=true;stopTrajectory();
    }
    syncUI();
    if(previous.ready!==surface.ready||previous.pending!==surface.pending||previous.error!==surface.error||
      previous.effectiveQuality!==surface.effectiveQuality)layoutDirty=true;
    onChange();
  }

  function beforeControls(dt=0){
    if(!active)return;
    applying=true;
    if(layoutDirty){layout();if(!manual)computePose();}
    if(routeState==='running'&&surface.ready){
      routeTime=Math.min(EUROPA_ROUTE_SECONDS,routeTime+Math.max(0,dt));
      const next=MathUtils.smoothstep(routeTime,0,EUROPA_ROUTE_SECONDS);
      if(next!==progress){progress=next;computePose();}
      if(routeTime>=EUROPA_ROUTE_SECONDS-1e-8){routeTime=EUROPA_ROUTE_SECONDS;routeState='complete';syncUI();}
    }
    if(!manual&&pose){
      localEye.copy(pose.eye);localTarget.copy(pose.target);localUp.copy(pose.up);
      if(approaching){
        approach=Math.min(.78,approach+Math.max(0,dt));
        const amount=1-MathUtils.smoothstep(approach,0,.78);
        dir.copy(localEye).normalize();
        localEye.addScaledVector(dir,radius*1.2*amount);
        if(approach>=.78)approaching=false;
      }
    }
    applyLocalPose();
  }
  function afterControls(){
    if(!active)return;
    if(manual)captureManual();
    else {camera.lookAt(controls.target);camera.updateMatrixWorld(true);}
    applying=false;
  }
  function update(view,{dt=0,mobile=false,quality='high',pixelRatio=1,reduced=false}={}){
    if(!active)return;
    const oldReplay=hypothesis.replay;
    advanceHypothesis(hypothesis,dt);
    if(oldReplay!==hypothesis.replay){syncUI();onChange();}
    plume?.update(view,{active:surface.ready&&hypothesis.enabled&&['running','paused'].includes(hypothesis.replay),
      time:hypothesis.time,mobile,quality,reduced,pixelRatio});
    let pinVisible=false;
    if(hypothesis.enabled&&surface.ready&&safeRect){
      // The point is hidden when the opaque globe occludes it, including
      // the far-side/zoomed-out cases. Ray test uses its actual body frame.
      body.worldToLocal(savedEye.copy(view.position));
      if(europaPointVisible(savedEye,examplePoint,radius)){
        body.localToWorld(point.copy(examplePoint));
        projected.copy(point).project(view);
        const x=(1+projected.x)*innerWidth/2,y=(1-projected.y)*innerHeight/2;
        if(projected.z>=-1&&projected.z<=1&&x>=safeRect.left+35&&x<=safeRect.right-35&&y>=safeRect.top&&y<safeRect.bottom-18){
          pin.style.left=`${Math.round(x)}px`;pin.style.top=`${Math.round(y)}px`;pinVisible=true;
        }
      }
    }
    if(pin.hidden===pinVisible)pin.hidden=!pinVisible;
    // No per-frame text mutation; only announce discrete transitions.
    const nextStatus=`${routeState}:${hypothesis.replay}`;
    if(nextStatus!==frameStatus){frameStatus=nextStatus;syncUI();}
  }
  return {
    get active(){return active;}, get needsAnimation(){return active&&(approaching||routeState==='running'||hypothesis.replay==='running');},
    enter,exit,fit,setSurfaceStatus,beforeControls,afterControls,controlStart,controlChange,dolly,update,
    dispose(){exit();layoutObserver.disconnect();motionQuery.removeEventListener('change',onMotionPreference);plume?.dispose();plume=null;root.remove();},
    getState:()=>({active,hypothesisEnabled:hypothesis.enabled,replay:hypothesis.replay,localTime:hypothesis.time,
      route:{state:routeState,progress,time:routeTime,exampleProgress:route.exampleProgress,arcLength:route.arcLength},
      plume:plume?.getState()??{visible:false,activeCount:0,drawBatches:0},
      camera:{manual,exampleView,fitFailed,safeRect,eyeDistance:active?localEye.length():null,
        hostHits:pose?.hostHits??0,moonHits:pose?.moonHits??0,localEye:active?localEye.toArray():null,
        localTarget:active?localTarget.toArray():null,examplePoint:examplePoint.toArray(),approaching},
      mapRevision:EUROPA_LANDMARKS.mapRevision}),
  };
}
