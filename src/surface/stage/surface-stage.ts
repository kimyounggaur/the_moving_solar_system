import * as T from 'three';
import { attachPerfRenderer } from '../../perf-overlay.js';
import { classroomRig } from './rigs/classroom-rover';
import { descentKit } from './rigs/descent-kit';
import { landingLayout } from './landing-layout';
import { createFlatStage } from './flat/flat-stage';
import { buildSky } from './sky';
import { buildGround, groundShadow } from './ground';
import { createCloudVolume } from '../../graphics/cloud-volume.js';
import { graphicsEnabled } from '../../graphics/config.js';
import { aboveTerrainSun } from '../../graphics/local-sun.js';
import { pressureMix, phaseAt, continuationPhase } from '../../graphics/clouds.js';
import { GAS_CLOUDS } from '../../landing/remaster/rig-clouds.js';
import { makeTraces } from './traces';
import {
  DEG, direction, appendTrace, type Location, type StageMount, type StageOptions, type StageView, type SurfaceStage,
} from './types';
export type { StageCamera, StageView, StageOptions, SurfaceStage } from './types';

function clearScene(scene:T.Scene, borrowed?:StageMount['terrain']['remasterBorrowed']) {
  const resources = new Set<{dispose():void}>();
  scene.traverse(obj=>{
    if(obj instanceof T.InstancedMesh) resources.add(obj);
    if(obj instanceof T.Line||obj instanceof T.Mesh||obj instanceof T.Points||obj instanceof T.Sprite) {
      resources.add(obj.geometry);
      for(const mat of Array.isArray(obj.material)?obj.material:[obj.material]){
        resources.add(mat);
        if(mat.map) resources.add(mat.map);
      }
    }
  });
  for (const res of resources) if(!borrowed?.has(res))res.dispose();
  scene.clear();
}

function worldFor(scene:T.Scene,mount:StageMount,low:boolean,track:boolean,invalidate:()=>void) {
  const {site,terrain,rig}=mount;
  const sky=buildSky(scene,mount,low,invalidate);
  const localSun=sky.getObjectByName('local sun glow') as T.Sprite|undefined;
  const sunDir=new T.Vector3(...direction(site.sun));
  const probeFog=new T.Color(mount.card.ground.dark);
  const moveClouds=buildGround(scene,mount,low,track);
  const craft=classroomRig(mount);
  const updateRoverShade=scene.getObjectByName('terrain')?.userData.updateRoverShade as
    ((feet?:{x:number;z:number;radius:number;gap:number}[])=>void)|undefined;
  const wheelSamples=craft.wheelContacts.map(w=>({x:0,z:0,radius:w.radius,gap:0}));
  const wheelPosition=new T.Vector3();
  const hasWheelShade=!!updateRoverShade&&wheelSamples.length>0;
  const traceFrame=makeTraces(scene,low);
  const shadow=groundShadow();
  scene.add(craft.root,shadow);
  const camera=new T.PerspectiveCamera(54,1,.035,640);
  const target=new T.Vector3(), eye=new T.Vector3(), lens=new T.Vector3();
  const up=new T.Vector3(0,1,0), face=new T.Vector3();
  const skyTarget=site.skyFeature??site.sun;
  let lastView:StageView['view']|undefined;
  const landmark=terrain.remasterSnapshot?.landmarks.find(p=>p.id===terrain.remasterView?.landmarkId);
  let orientFor=landmark?1.2:0;
  let descent:ReturnType<typeof descentKit>|undefined;
  function update(dt:number,view:StageView,aspect:number,orbit:number,instant:boolean,trace:Location[],traceChanged:boolean,reduced=false) {
    const {pose}=view.state;
    const {x,y,z}=pose;
    const isProbe=rig==='probe', skyward=view.view==='sky';
    const surfaceY=isProbe?y:terrain.height(x,z);
    const height=Math.max(0,y-surfaceY);
    craft.sync(view,dt);
    if(view.landing&&!descent) {
      descent=descentKit(mount,craft.root);
      scene.add(descent.root);
    }
    descent?.sync(view);
    craft.root.visible=!skyward;
    if(hasWheelShade){
      if(skyward||view.state.air||view.state.flying||view.landing) updateRoverShade!();
      else {
        // Sample current, articulated wheel centres after the visual rig sync.
        // The contact gap never enters vehicle dynamics or hazard queries.
        craft.root.updateWorldMatrix(true,true);
        for(let i=0;i<wheelSamples.length;i++){
          const {node,radius}=craft.wheelContacts[i],sample=wheelSamples[i];
          node.getWorldPosition(wheelPosition);
          sample.x=wheelPosition.x;sample.z=wheelPosition.z;
          sample.gap=wheelPosition.y-radius-terrain.height(sample.x,sample.z);
        }
        updateRoverShade!(wheelSamples);
      }
    }
    moveClouds?.(view.depthM??view.state.depthM,y,view.landing?1:view.state.pressureBar,graphicsEnabled('cloudFlow',mount.card.bodyId)?reduced:instant,dt);
    if(isProbe&&!view.landing){
      const pressure=Math.max(1,view.state.pressureBar);
      const deep=T.MathUtils.clamp(Math.log(pressure)/Math.log(20),0,1);
      const far=T.MathUtils.lerp(150,23,deep);
      if(!(scene.fog instanceof T.Fog))scene.fog=new T.Fog(probeFog,6,far);
      else {scene.fog.color.copy(probeFog);scene.fog.near=6;scene.fog.far=far;}
      // Pressure is a data-driven visibility cue. Probe/camera stay in
      // neighbouring local space instead of fictitiously descending into terrain.
      if(view.view==='chase'){
        craft.root.rotateZ(Math.sin(view.state.depthM*.001)*.035*(1-deep));
      }
    }
    shadow.visible=!isProbe&&!skyward&&height<45&&(!hasWheelShade||!!view.landing||!!view.state.air||!!view.state.flying);
    if(shadow.visible) {
      const cx=craft.root.position.x, cz=craft.root.position.z;
      shadow.position.set(cx,terrain.height(cx,cz)+.021,cz);
      face.fromArray(terrain.normal(cx,cz)).normalize();
      shadow.quaternion.setFromUnitVectors(up,face);
      shadow.material.opacity=1/(1+.21*Math.max(0,craft.root.position.y-shadow.position.y));
    }
    traceFrame(view,trace,traceChanged||!lastView);
    const side=view.view==='side', ground=view.view==='ground';
    const angle=pose.headingDeg*DEG+orbit;
    const behind=side?0:6.5+Math.min(26,height*.78);
    const lateral=side?(aspect<1?8:11)+Math.min(48,height*1.2):0;
    camera.aspect=aspect;
    const fit=2*Math.atan(1.16*Math.tan((site.skyFeature?.diameterDeg??0)*DEG/2)/aspect)/DEG;
    camera.fov=skyward?Math.max(62,fit):ground?(aspect<1?68:62):54;
    if(skyward) {
      eye.set(x,y+1.86,z);
      target.set(...direction({...skyTarget,azimuthDeg:skyTarget.azimuthDeg+orbit/DEG})).add(eye);
    } else if(ground) {
      const l=view.landing;
      const c=craft.root.position;
      if(isProbe) {
        // The gas probe's physical altitude can be hundreds of kilometres.
        // Its local stage represents only the capsule and surrounding clouds.
        const distance=(aspect<1?13:10.8);
        eye.set(c.x+distance*Math.cos(angle),c.y+.4,c.z+distance*Math.sin(angle));
        target.set(c.x,c.y+.6,c.z);
      } else {
        const above=Math.max(0,c.y-surfaceY);
        const overhead=l?landingLayout(l,rig).overhead:1.8;
        const top=above+overhead;
        const distance=Math.min(128,Math.max(aspect<1?9:7.5,top*.96+3));
        eye.set(x+distance*Math.cos(angle+.55),surfaceY+1.45,z+distance*Math.sin(angle+.55));
        // At the edge of a terrain patch, use a slightly elevated eye rather
        // than put the camera behind the horizon relief.
        eye.y=Math.max(eye.y,terrain.height(eye.x,eye.z)+1.4);
        if(distance>100)eye.y+=Math.min(10,(distance-100)*.32);
        target.set((x+c.x)/2,surfaceY+Math.max(.95,top*.43),(z+c.z)/2);
      }
    } else {
      eye.set(x-behind*Math.sin(angle)+lateral*Math.cos(angle),
        y+(isProbe?2.17:side?1.22:2.4)+(side?0:Math.min(18,height*.45)),
        z+behind*Math.cos(angle)+lateral*Math.sin(angle));
      if(!isProbe) eye.y=Math.max(eye.y,terrain.height(eye.x,eye.z)+1.05);
      target.set(x,y+(isProbe?1.47:.83)-Math.min(side?height*.36:height*.12,side?14:4),z);
    }
    if(orientFor>0 && landmark){
      orientFor=instant||orbit!==0||view.state.moving?0:Math.max(0,orientFor-dt);
      const a=Math.atan2(landmark.x-x,z-landmark.z);
      const r=orientFor/1.2, mix=r*r*(3-2*r);
      const ex=x-7*Math.sin(a), ez=z+7*Math.cos(a);
      eye.lerp(face.set(ex,Math.max(y,terrain.height(ex,ez))+4,ez),mix);
      target.lerp(face.set(x+2*Math.sin(a),y+.9,z-2*Math.cos(a)),mix);
    }
    if(instant||lastView!==view.view||camera.position.distanceToSquared(eye)>250) {
      camera.position.copy(eye);lens.copy(target);
    } else {
      const blend=1-Math.exp(-Math.min(.2,dt)*18);
      camera.position.lerp(eye,blend);lens.lerp(target,blend);
    }
    lastView=view.view;
    camera.lookAt(lens);
    camera.updateProjectionMatrix();
    if(localSun&&!isProbe&&graphicsEnabled('sunVisibility',mount.card.bodyId)){
      const radius=.00465/Math.max(.3,mount.card.sunDistanceAu);
      const visibility=aboveTerrainSun(camera.position,sunDir,terrain.height,radius,80);
      localSun.visible=visibility>.001;
      localSun.material.opacity=visibility;
    }
    sky.position.copy(camera.position);
    return camera.position.distanceToSquared(eye)>1e-6||lens.distanceToSquared(target)>1e-6;
  }
  return {camera,update};
}

// A React remount may reuse the same canvas in the same turn. Only release its
// context if no successor has claimed it by the next paint.
const owners=new WeakMap<HTMLCanvasElement,T.WebGLRenderer>();
export function createSurfaceStage(canvas:HTMLCanvasElement, options:StageOptions):SurfaceStage {
  const events=new AbortController(), signal=events.signal;
  const originalDisplay=canvas.style.display;
  const pixels=window.devicePixelRatio||1;
  const trace:Location[]=[];
  let renderer:T.WebGLRenderer|undefined, scene:T.Scene|undefined, world:ReturnType<typeof worldFor>|undefined;
  let flat:ReturnType<typeof createFlatStage>|undefined, flatCanvas:HTMLCanvasElement|undefined;
  let detach:(()=>void)|undefined;
  let mounted:StageMount|undefined, last:StageView|undefined;
  let volume:ReturnType<typeof createCloudVolume>|undefined;
  let software=false,disposed=false,inFlat=false,forceFlat=!!options.forceFlat;
  let width=0,height=0,desiredDpr=1,orbit=0,dirty=true,track=false;
  let drag:{id:number; start:number; origin:number}|undefined, lastTap=0;
  let lastPose='',hadDust=false;

  function clearWorld() {
    volume?.dispose();volume=undefined;
    if(scene) clearScene(scene,mounted?.terrain.remasterBorrowed);
    renderer?.renderLists.dispose();
    scene=undefined;world=undefined;
  }
  function dropGL() {
    clearWorld();
    detach?.();detach=undefined;
    const retired=renderer;
    renderer=undefined;
    if(!retired)return;
    retired.dispose();
    requestAnimationFrame(()=>{
      if(owners.get(canvas)===retired){
        owners.delete(canvas);
        if(!retired.getContext().isContextLost()) retired.forceContextLoss();
      }
    });
  }
  function fallback() {
    if(disposed||forceFlat) return;
    forceFlat=true;
    dropGL();dirty=true;
    options.onFallback?.('3D 연결이 끊겨 평면 단면으로 이어갑니다.');
  }
  function onLoss(event: Event) {
    event.preventDefault();
    fallback();
  }
  function prepareGL() {
    if(renderer||forceFlat)return;
    try{
      const gl=canvas.getContext('webgl2',{antialias:!matchMedia('(pointer:coarse)').matches,alpha:false});
      if(!gl||gl.isContextLost()) { fallback(); return; }
      renderer=new T.WebGLRenderer({canvas,context:gl,alpha:false});
      owners.set(canvas,renderer);
      const debug=gl.getExtension('WEBGL_debug_renderer_info');
      software=/swiftshader|llvmpipe|softpipe|software rasterizer/i.test(
        String(gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)??''));
      renderer.outputColorSpace=T.SRGBColorSpace;
      renderer.toneMapping=T.ACESFilmicToneMapping;
      detach=attachPerfRenderer(renderer,'표면 탐사');
      canvas.addEventListener('webglcontextlost',onLoss,{signal});
    }catch{fallback();}
  }
  function resize(w:number,h:number) {
    if(disposed) return;
    width=Math.max(1,Math.round(w));height=Math.max(1,Math.round(h));dirty=true;
    desiredDpr=Math.min(pixels,software?Math.min(1,880/Math.max(width,height)):1.5);
    if(renderer) renderer.setDrawingBufferSize(width,height,desiredDpr);
    if(flatCanvas) {
      const ratio=Math.min(pixels,1.5);
      flatCanvas.width=Math.round(width*ratio);flatCanvas.height=Math.round(height*ratio);
    }
  }
  function changeMode(next:boolean) {
    if(next===inFlat&&(!next||flat)) return;
    if(next&&mounted) {
      // A canvas that has held WebGL cannot acquire a 2D context. The sidecar
      // uses exactly the same CSS box and is removed when the activity closes.
      if(!flatCanvas){
        flatCanvas=canvas.cloneNode(false) as HTMLCanvasElement;
        flatCanvas.removeAttribute('id');
        flatCanvas.removeAttribute('data-testid');
        canvas.after(flatCanvas);
        flatCanvas.dataset.surfaceQuality='flat';
        observer.observe(flatCanvas);
      }
      flat=createFlatStage(flatCanvas,mounted);
      flatCanvas.style.display=originalDisplay;
      canvas.style.display='none';
    } else {
      if(flatCanvas) flatCanvas.style.display='none';
      canvas.style.display=originalDisplay;
    }
    inFlat=next;
    const visible=next?flatCanvas!:canvas;
    resize(visible.clientWidth||width,visible.clientHeight||height);
  }
  function measure() {
    const el=inFlat?flatCanvas:canvas;
    if(el&&el.clientWidth&&el.clientHeight&&(el.clientWidth!==width||el.clientHeight!==height))
      resize(el.clientWidth,el.clientHeight);
  }
  const observer=new ResizeObserver(measure);
  observer.observe(canvas);
  canvas.addEventListener('pointerdown',e=>{
    if(drag||!e.isPrimary)return;
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,start:e.clientX,origin:orbit};
  },{signal});
  canvas.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId) return;
    orbit=T.MathUtils.clamp(drag.origin+(e.clientX-drag.start)*Math.PI/Math.max(1,width),-150*DEG,150*DEG);
    dirty=true;
  },{signal});
  canvas.addEventListener('pointerup',e=>{
    if(drag?.id!==e.pointerId)return;
    if(Math.abs(e.clientX-drag.start)<6) {
      if(lastTap&&e.timeStamp-lastTap<350) { orbit=0;dirty=true; }
      lastTap=e.timeStamp;
    } else lastTap=0;
    drag=undefined;
  },{signal});
  canvas.addEventListener('lostpointercapture',()=>{drag=undefined;},{signal});
  document.addEventListener('visibilitychange',()=>{dirty=true;drag=undefined;},{signal});

  function frame(dt:number,view:StageView) {
    if(disposed||!mounted||document.hidden) return;
    last=view;
    const s=view.state,p=s.pose;
    const poseKey=[p.x,p.y,p.z,p.headingDeg,view.view,view.big,view.depthM??s.depthM,s.pressureBar,view.testTrack,s.wheels.LF.steerRad,s.flying,!!view.landing].join('/');
    const dust=!!view.dust?.length;
    if(!view.landing&&!dirty&&!dust&&!hadDust&&!s.flying&&poseKey===lastPose)return;
    lastPose=poseKey;hadDust=dust;
    // Flights must not leave an exploration trail from the sky to the ground.
    if(view.landing)trace.length=0;
    const changed=!!view.landing||appendTrace(trace,p);
    changeMode(forceFlat||view.view==='flat');
    if(inFlat) {
      flat!.frame(dt,view,trace);
      dirty=false;
      return;
    }
    if(!renderer)return;
    try{
      if(!world||track!==!!view.testTrack) {
        clearWorld();
        scene=new T.Scene();track=!!view.testTrack;
        world=worldFor(scene,mounted,software,track,()=>{dirty=true;});
        renderer.toneMappingExposure=mounted.card.exposure;
      }
      dirty=world.update(dt,view,width/height,orbit,options.reducedMotion||!!drag,trace,changed,options.reducedMotion);
      renderer.render(scene!,world.camera);
      // The local pressure view has opaque craft and no translucent canopy.
      // Keep the billboard path for active landing scenes, software/mobile
      // devices, reduced motion and unsupported buffers.
      const highCloud=!software&&!matchMedia('(pointer:coarse)').matches&&width>768&&
        !options.reducedMotion&&!view.landing&&mounted.rig==='probe'&&graphicsEnabled('cloudVolume',mounted.card.bodyId);
      if(highCloud){
        volume??=createCloudVolume(renderer);
        const deep=pressureMix(s.pressureBar);
        const profile=GAS_CLOUDS[mounted.card.bodyId];
        scene!.userData.volumeVisible=volume.render(scene!,world.camera,{density:.24+.48*deep,
          tint:mounted.card.ground.light,distance:90,phase:profile?continuationPhase(mounted.cloudHandoff,mounted.card.bodyId,profile.seed,s.depthM):phaseAt(s.depthM*.003),scale:.045});
      } else {
        volume?.dispose();volume=undefined;scene!.userData.volumeVisible=false;
      }
    } catch(error) {
      fallback();
      changeMode(true);
      flat!.frame(dt,view,trace);
      if(import.meta.env.DEV) console.warn('표면 무대 평면 전환',error);
    }
  }
  return {
    mount(card,site,terrain,rig){
      if(disposed)return;
      clearWorld();flat=undefined;trace.length=0;last=undefined;
      orbit=0;dirty=true;lastPose='';
      mounted={card,site,terrain,rig,cloudHandoff:options.cloudHandoff};
      prepareGL();
      canvas.dataset.surfaceQuality=forceFlat?'flat':software?'software-low':'standard';
      changeMode(forceFlat);
      resize(canvas.clientWidth||flatCanvas?.clientWidth||1,canvas.clientHeight||flatCanvas?.clientHeight||1);
    },
    frame,resize,
    get quality(){return forceFlat?'flat':software?'software-low':'standard';},
    async capture(){
      if(disposed||!last||document.hidden)return null;
      const output=inFlat?flatCanvas:canvas;
      if(!output)return null;
      if(!inFlat&&renderer&&world&&scene){
        renderer.setDrawingBufferSize(width,height,Math.min(2,1440/Math.max(width,height)));
        renderer.render(scene,world.camera);
      }
      try{return await new Promise<Blob|null>(resolve=>output.toBlob(resolve,'image/png'));}
      finally{
        // Resizing clears WebGL. A paused lesson may not submit another frame.
        if(!disposed&&!inFlat&&renderer&&world&&scene){
          renderer.setDrawingBufferSize(width,height,desiredDpr);
          renderer.render(scene,world.camera);
        }
      }
    },
    dispose(){
      if(disposed)return;
      disposed=true;events.abort();observer.disconnect();dropGL();
      flatCanvas?.remove();canvas.style.display=originalDisplay;
      flat=undefined;flatCanvas=undefined;mounted=undefined;last=undefined;trace.length=0;
    },
  };
}
