/** Scoped adaptation of the moving solar system's flight core and survey vessel.
 * Reference: the_moving_solar_system@5c7788e7d58ebf2732fcb6288e3cd38f21d86ad4.
 * Display distances are scene units, independent of physical instrument data. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BODIES, BODY_BY_ID, getFeature } from './catalog';
import { createFlight, SHIP_LENGTH, type FlightBody } from './flight-core.mjs';
import { createShipView } from './ship-view.mjs';
import { createLayers } from './layers';
import { renderSurveyFrame } from './surveyFrame';
import { magnetopauseRadius } from './instruments';
import { dipoleField, earthMagneticSite, pressureNose } from './earthMagnetic';
import type { Axes, Body, CameraMode, EarthLessonSettings, EarthLessonWorld, Feature, FlightController, InstrumentId, Settings, Vec3, WorldSample } from './types';

type Options = {
  reduced: boolean;
  onSample: (sample:WorldSample) => void;
  onUnavailable: () => void;
  onZoom?: (zoom:number)=>void;
  onHypothesis?: (playing:boolean)=>void;
  onThrust?: (output:ReturnType<typeof createShipView>['thrusterOutput'],visible:boolean)=>void;
};
type BodyNode = FlightBody & {
  body: Body;
  frame: THREE.Group;
  root: THREE.Group;
  ringRoot: THREE.Group;
  sphere: THREE.Mesh<THREE.SphereGeometry,THREE.MeshStandardMaterial|THREE.MeshBasicMaterial>;
  ringFallback?: THREE.Group;
  loaded: boolean;
  requested: boolean;
  textureRequested?: boolean;
};
const ZERO_AXES:Axes = { forward:0, turn:0, lift:0 };
const DEFAULT:Settings = { zoom:1, exposure:0, focus:'auto', hypothesis:false, globalField:false, height:2 };
const UP = new THREE.Vector3(0,1,0);
const DEFAULT_DIRECTION = new THREE.Vector3(.4,.25,1).normalize();
const tuple=(v:THREE.Vector3):Vec3=>[v.x,v.y,v.z];
const clamp=(v:number,a:number,b:number)=>THREE.MathUtils.clamp(v,a,b);
const isRing=(f:Feature|undefined)=>!!f && f.tags.some(tag=>tag==='ring_particle'||tag==='ring_overview');
const hasTag=(f:Feature|undefined,tag:string)=>f?.tags.includes(tag)??false;
const ringModel=(id:string)=>id==='saturn'?'saturn_ring_scene':id==='neptune'?'neptune_ring_scene':undefined;
const ringSpan=(id:string)=>id==='neptune'?2.565:2.31;

function disposeTree(root:THREE.Object3D) {
  const geometry = new Set<THREE.BufferGeometry>(), material = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
  root.traverse(obj=>{
    if (!(obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line)) return;
    if (obj.geometry) geometry.add(obj.geometry);
    for(const mat of Array.isArray(obj.material)?obj.material:[obj.material]) {
      material.add(mat);
      for (const value of Object.values(mat)) if(value instanceof THREE.Texture) textures.add(value);
      if(mat instanceof THREE.ShaderMaterial) {
        for(const u of Object.values(mat.uniforms)) if(u.value instanceof THREE.Texture) textures.add(u.value);
      }
    }
  });
  textures.forEach(t=>t.dispose()); geometry.forEach(g=>g.dispose()); material.forEach(m=>m.dispose());
}
function unavailableController(options:Options):FlightController {
  const body=BODY_BY_ID.moon;
  const sample:WorldSample={bodyId:body.id,featureId:null,ship:[0,0,0],camera:[0,0,0],center:[0,0,0],sun:[0,0,0],surfaceDistance:Infinity,radius:body.radius,time:0,aimed:false,visible:false,mode:1,region:'surface',available:false};
  queueMicrotask(()=>options.onUnavailable());
  return {dispose(){},setTarget(){},setMode(){},approach(){},aim(){},setAxes(){},setInstrument(){},replayHypothesis(){},cancelHypothesis(){},sample:()=>sample,capture:async()=>undefined,setPaused(){}};
}

/** All WebGL, DOM listeners, world clock and GPU resources belong to one canvas. */
export function createFlightController(canvas:HTMLCanvasElement, options:Options):FlightController {
  let renderer:THREE.WebGLRenderer;
  try {
    const context=canvas.getContext('webgl2',{alpha:false,antialias:!options.reduced,powerPreference:'low-power',preserveDrawingBuffer:false});
    if(!context) return unavailableController(options);
    renderer=new THREE.WebGLRenderer({canvas,context,antialias:!options.reduced,powerPreference:'low-power',logarithmicDepthBuffer:true});
  } catch {return unavailableController(options);}
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,options.reduced?1:1.5));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.12;
  renderer.setClearColor(0x040815,1);
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(50,1,.001,150);
  const ambient=new THREE.AmbientLight(0xb0c6e6,.6);
  const sunlight=new THREE.PointLight(0xffedd1,3.0,0,0);
  scene.add(ambient,sunlight);
  const gltf=new GLTFLoader(), textureLoader=new THREE.TextureLoader();
  const bodyNodes=new Map<string,BodyNode>();
  const pickSphere=new THREE.Sphere();
  const ray=new THREE.Ray();
  const hitPoint=new THREE.Vector3();
  let disposed=false, lost=false, suspended=false, frame=0, previous=0, elapsed=0, effectElapsed=0, lastPublish=-Infinity;
  let targetId='moon', selectedFeature:string|null=null, mode:CameraMode=1;
  let instrument:InstrumentId|null=null, settings={...DEFAULT}, axes:Axes={...ZERO_AXES}, paused=false;
  let anchor:{id:string;featureId:string|null;direction:THREE.Vector3;distance:number}|null=null;
  let freeDirection=DEFAULT_DIRECTION.clone(), freeRatio=5.1, baseZoom=1;
  let beforeGlobal: {direction:THREE.Vector3;ratio:number}|null=null, globalAuto=false;
  let lesson:EarthLessonWorld|undefined;
  let pressureTransition:{from:number;elapsed:number}|null=null;
  let previousSettled:'normal'|'high'='normal';
  let blockedPresetReported=false;
  type FlightSnapshot = {
    featureId:string|null; relative:THREE.Vector3; forward:THREE.Vector3; velocity:THREE.Vector3;
    anchor:{id:string;featureId:string|null;direction:THREE.Vector3;distance:number}|null;
    mode:CameraMode; direction:THREE.Vector3; ratio:number; zoom:number;
    beforeGlobal:{direction:THREE.Vector3;ratio:number}|null; globalAuto:boolean; aimLock:boolean;
  };
  let lessonBefore:FlightSnapshot|null=null, pressureBefore:FlightSnapshot|null=null;
  let freeHold:FlightSnapshot|null=null;
  const pressureVisibility = new Map<THREE.Object3D,boolean>();
  const originalFilter=canvas.style.filter;
  let focusBlur=0;
  let rangeReady=false, lastKnown:WorldSample, aimLock=true;

  const stars = new Float32Array(1800*3), starColor = new Float32Array(stars.length);
  let seed=116421;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<stars.length;i+=3) {
    const y=2*rand()-1, a=2*Math.PI*rand(), q=Math.sqrt(1-y*y), r=70+rand()*18;
    stars[i]=r*q*Math.cos(a); stars[i+1]=r*y; stars[i+2]=r*q*Math.sin(a);
    const c=.3+rand()*.7; starColor[i]=c;starColor[i+1]=c*.94;starColor[i+2]=Math.min(1,c*1.1);
  }
  const starGeometry=new THREE.BufferGeometry();
  starGeometry.setAttribute('position',new THREE.BufferAttribute(stars,3));
  starGeometry.setAttribute('color',new THREE.BufferAttribute(starColor,3));
  scene.add(new THREE.Points(starGeometry,new THREE.PointsMaterial({size:1.45,sizeAttenuation:false,vertexColors:true,toneMapped:false})));

  for(const body of BODIES) {
    const bodyFrame=new THREE.Group();bodyFrame.name=body.id;
    const root=new THREE.Group();root.name=body.id+'-surface-frame';
    const ringRoot=new THREE.Group();ringRoot.name=body.id+'-rings';
    bodyFrame.add(root,ringRoot);scene.add(bodyFrame);
    const material=body.id==='sun'?new THREE.MeshBasicMaterial({color:body.color}):new THREE.MeshStandardMaterial({color:body.color,roughness:.96,metalness:0});
    const sphere=new THREE.Mesh(new THREE.SphereGeometry(body.radius,options.reduced?40:64,options.reduced?24:40),material);
    sphere.name=body.id+'-fallback-surface';root.add(sphere);
    // A compact local ring representation is replaced by the detailed authored model
    // once the target is selected. Surface spin is independent of the ring frame.
    let ringFallback:THREE.Group|undefined;
    if(ringModel(body.id)) {
      ringFallback=new THREE.Group();ringRoot.add(ringFallback);
      const specs=body.id==='saturn'?[[1.24,1.46,0xbba480,.45],[1.47,1.93,0xd0bb8e,.81],[2.00,2.27,0xc6ab77,.7]]:[[1.66,1.69,0x838a9c,.25],[1.97,2.01,0xa8b6c9,.28],[2.5,2.565,0xb6c9e3,.38]];
      for (const [inner,outer,color,opacity] of specs) {
        const geometry=new THREE.RingGeometry(body.radius*inner,body.radius*outer,96);
        geometry.rotateX(-Math.PI/2);
        ringFallback.add(new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color,opacity,transparent:true,depthWrite:false,side:THREE.DoubleSide})));
      }
    }
    const node:BodyNode={body,id:body.id,frame:bodyFrame,root,ringRoot,sphere,center:bodyFrame.position,radius:body.radius,orbitRadius:body.orbit,parentId:body.parentId??(body.id==='sun'?undefined:'sun'),velocity:new THREE.Vector3(),ringNormal:ringModel(body.id)?UP.clone():undefined,ringInner:body.id==='neptune'?1.65:1.24,ringOuter:ringSpan(body.id),loaded:false,requested:false,ringFallback};
    bodyNodes.set(body.id,node);
    if(body.orbit>0) {
      const points=Array.from({length:129},(_,i)=>new THREE.Vector3(Math.cos(i*Math.PI/64)*body.orbit,0,Math.sin(i*Math.PI/64)*body.orbit));
      const orbit=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:body.parentId?0x8ca9bf:0x48657c,transparent:true,opacity:body.parentId? .13:.17}));
      orbit.name='orbit-'+body.id;scene.add(orbit);
      orbit.userData.parentId=node.parentId;
    }
  }
  const nodes=[...bodyNodes.values()];
  function updateBodies(t:number) {
    nodes.forEach((node,i)=>{
      const {body}=node,parent=node.parentId?bodyNodes.get(node.parentId):undefined;
      if(body.orbit===0) {node.center.set(0,0,0);node.velocity.set(0,0,0);}
      else {
        const omega=Math.PI*2/body.period, a=i*2.399963+t*omega;
        node.center.set(Math.cos(a)*body.orbit,0,Math.sin(a)*body.orbit);
        node.velocity.set(-Math.sin(a)*body.orbit*omega,0,Math.cos(a)*body.orbit*omega);
        if(parent) {node.center.add(parent.center);node.velocity.add(parent.velocity);}
      }
      // Synchronous spin for satellites and gradual rotation for planets.
      const spinPeriod=body.parentId?body.period:Math.max(12,body.period*.34);
      node.root.rotation.y=body.parentId?i*.37-t*2*Math.PI/spinPeriod:i*.37+t*2*Math.PI/spinPeriod;
      node.frame.updateMatrixWorld(true);
    });
    sunlight.position.copy(bodyNodes.get('sun')!.center);
    scene.children.forEach(obj=>{
      if(obj.name.startsWith('orbit-')) {
        const p=bodyNodes.get(obj.userData.parentId as string);
        if(p) obj.position.copy(p.center);
      }
    });
  }
  function requestTexture(node:BodyNode) {
    if(!node.body.texture||node.textureRequested)return;
    node.textureRequested=true;
    textureLoader.load('/assets/system/tex/'+node.body.texture,t=>{
      if(disposed){t.dispose();return;}
      t.colorSpace=THREE.SRGBColorSpace;
      t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
      node.sphere.material.color.set(0xffffff);node.sphere.material.map=t;node.sphere.material.needsUpdate=true;
      schedule();
    },undefined,()=>{});
  }
  function requestBody(node:BodyNode) {
    if(node.requested)return;
    node.requested=true;
    const model=node.body.model??ringModel(node.id);
    requestTexture(node);
    if(model) gltf.load('/exploration/models/'+model+'.glb',asset=>{
      if(disposed){disposeTree(asset.scene);return;}
      // Globe GLBs are authored at radius 1, using the model's exact Y-up coordinates.
      if(ringModel(node.id)) {
        node.root.add(asset.scene);asset.scene.scale.setScalar(node.radius);
        asset.scene.updateMatrixWorld(true);
        const rings:THREE.Mesh[]=[];
        asset.scene.traverse(obj=>{if(obj instanceof THREE.Mesh && obj.name.includes('_ring'))rings.push(obj);});
        // The entire assembly was unit-scale local; detach each ring to restore fixed azimuth.
        for(const ring of rings) {
          ring.removeFromParent();node.ringRoot.add(ring);ring.scale.multiplyScalar(node.radius);
          const mats=Array.isArray(ring.material)?ring.material:[ring.material];
          mats.forEach(m=>{if(m instanceof THREE.Material){m.depthWrite=false;m.side=THREE.DoubleSide;}});
        }
        if(node.ringFallback)node.ringFallback.visible=false;
      } else {asset.scene.scale.setScalar(node.radius);node.root.add(asset.scene);}
      node.sphere.visible=false;node.loaded=true;schedule();
    },undefined,()=>{});
  }

  updateBodies(0);
  const core=createFlight({reduceMotion:options.reduced});
  core.spawn(nodes);
  // During the staged intro the existing first frame must be publishable
  // before any decorative downloads start.
  const introHost=canvas.closest<HTMLElement>('[data-intro-pending]');
  const shipView=createShipView({scene,camera,reduceMotion:options.reduced,deferAssets:Boolean(introHost),onChange:schedule,cameraArmFraction:(eye,end)=>Math.max(0,core.cameraArmFraction(eye,end)-.01)});
  const assetObserver=introHost ? new MutationObserver(()=>{
    if(disposed||introHost.hasAttribute('data-intro-pending'))return;
    assetObserver?.disconnect();
    if(canvas.isConnected)shipView.startAssets();
  }) : null;
  if(assetObserver&&introHost)assetObserver.observe(introHost,{attributes:true,attributeFilter:['data-intro-pending']});
  function publishThrust() {
    options.onThrust?.(shipView.thrusterOutput,mode===1&&!lost&&!suspended);
  }
  function stopThrust() {
    axes={...ZERO_AXES};
    shipView.clearThrust();
    publishThrust();
  }
  const layers=createLayers(scene,schedule,options.onHypothesis,options.reduced);
  const target=()=>bodyNodes.get(targetId)!;
  const feature=()=>getFeature(targetId,selectedFeature);
  function sunDirection(node:BodyNode) {
    if(node.id==='sun') return new THREE.Vector3(1,0,0);
    return bodyNodes.get('sun')!.center.clone().sub(node.center).normalize();
  }
  function magneticPreset(node:BodyNode,f:Feature|undefined) {
    if(node.id!=='earth'||!lesson)return null;
    const site=earthMagneticSite(f?.id,lesson.sunDirection??tuple(sunDirection(node)));
    return site?new THREE.Vector3(...site):null;
  }
  function snapshotFlight():FlightSnapshot {
    return {
      featureId:selectedFeature,relative:core.position.clone().sub(target().center),
      forward:new THREE.Vector3(0,0,-1).applyQuaternion(core.quaternion),
      velocity:core.velocity.clone(),anchor:anchor?{...anchor,direction:anchor.direction.clone()}:null,
      mode,direction:freeDirection.clone(),ratio:freeRatio,zoom:baseZoom,
      beforeGlobal:beforeGlobal?{direction:beforeGlobal.direction.clone(),ratio:beforeGlobal.ratio}:null,
      globalAuto,aimLock,
    };
  }
  function restoreFlight(value:FlightSnapshot) {
    freeHold=null;
    selectedFeature=value.featureId;anchor=value.anchor;mode=value.mode;
    freeDirection.copy(value.direction);freeRatio=value.ratio;baseZoom=value.zoom;
    beforeGlobal=value.beforeGlobal;globalAuto=value.globalAuto;aimLock=value.aimLock;
    const point=target().center.clone().add(value.relative);
    core.relocate(point,point.clone().add(value.forward),nodes);
    core.velocity.copy(value.velocity);
    if(anchor)placeAnchor();
    stopThrust();rangeReady=false;
    shipView.setMode(mode,performance.now(),true);
    if(lesson?.experiment==='inclination'&&mode===4&&!anchor)freeHold=snapshotFlight();
  }
  function restoreLesson() {
    lesson=undefined;pressureTransition=null;pressureBefore=null;
    restorePressureVisibility();
    if(lessonBefore)restoreFlight(lessonBefore);
    lessonBefore=null;
  }
  function restorePressureVisibility() {
    for(const [object,visible] of pressureVisibility)object.visible=visible;
    pressureVisibility.clear();
  }
  function enterPressure(task:EarthLessonSettings) {
    pressureBefore=snapshotFlight();
    for(const node of nodes)if(node.id!=='earth'){
      pressureVisibility.set(node.frame,node.frame.visible);node.frame.visible=false;
    }
    for(const object of scene.children)if(object.name.startsWith('orbit-')){
      pressureVisibility.set(object,object.visible);object.visible=false;
    }
    const direction=new THREE.Vector3(...(task.sunDirection??tuple(sunDirection(target()))));
    if(!Number.isFinite(direction.lengthSq())||direction.lengthSq()<1e-10)direction.copy(sunDirection(target()));
    direction.normalize();
    lesson={...task,sunDirection:tuple(direction),noseRE:pressureNose(task.pressure),transitioning:false};
    pressureTransition=null;previousSettled=task.pressure;freeHold=null;
    mode=4;stopThrust();clearPointers();baseZoom=1;
    shipView.setMode(4,performance.now(),true);
    selectedFeature='mag_pressure';aimLock=true;rangeReady=false;blockedPresetReported=false;
    anchor={id:'earth',featureId:selectedFeature,direction,distance:target().radius*6.5};
    placeAnchor();
  }
  function changePressure(task:EarthLessonSettings) {
    if(!lesson||lesson.experiment!=='pressure')return;
    const from=lesson.noseRE,oldTarget=lesson.pressure;
    lesson={...lesson,...task,sunDirection:lesson.sunDirection};
    if(task.pressure===oldTarget)return;
    const destination=pressureNose(task.pressure);
    lesson={...lesson,previousPressure:previousSettled};
    if(options.reduced||paused||Math.abs(destination-from)<1e-9) {
      lesson={...lesson,noseRE:destination,transitioning:false,previousPressure:previousSettled===task.pressure?undefined:previousSettled};
      pressureTransition=null;previousSettled=task.pressure;
    } else {
      pressureTransition={from,elapsed:0};
      lesson={...lesson,transitioning:true};
    }
  }
  function advancePressure(dt:number) {
    if(!lesson||!pressureTransition||paused)return;
    pressureTransition.elapsed+=dt;
    const t=clamp(pressureTransition.elapsed/.8,0,1), smooth=t*t*(3-2*t);
    const nose=THREE.MathUtils.lerp(pressureTransition.from,pressureNose(lesson.pressure),smooth);
    // Even a low-refresh display needs one visible frame at the crossing.
    // The geometry and exact same boundary classifier then both report the edge.
    const crossed=(lesson.noseRE-6.5)*(nose-6.5)<0&&Math.abs(lesson.noseRE-6.5)>.02&&Math.abs(nose-6.5)>.02;
    if(crossed){lesson={...lesson,noseRE:6.5,transitioning:true};return;}
    lesson={...lesson,noseRE:nose,transitioning:t<1};
    if(t===1){
      if(lesson.previousPressure===lesson.pressure)lesson={...lesson,previousPressure:undefined};
      pressureTransition=null;previousSettled=lesson.pressure;
    }
  }
  function directionFor(node:BodyNode,f:Feature|undefined) {
    const preset=magneticPreset(node,f);if(preset)return preset.normalize();
    if(hasTag(f,'day')||hasTag(f,'outside')||hasTag(f,'inside')) {
      const direction=sunDirection(node);
      if(hasTag(f,'outside'))direction.y=.12;
      if(hasTag(f,'inside'))direction.y=.42;
      return direction.normalize();
    }
    if(hasTag(f,'night'))return sunDirection(node).negate();
    if(!f) {
      const v=sunDirection(node);v.y=.35;return v.normalize();
    }
    const dir=new THREE.Vector3(...f.direction);
    if(hasTag(f,'ring_particle')) {dir.y=0;if(dir.lengthSq()<.001)dir.x=1;}
    return dir.normalize().applyQuaternion(node.root.quaternion);
  }
  function pointFor(node:BodyNode,f:Feature|undefined) {
    if(hasTag(f,'ring_particle')) return node.center.clone().addScaledVector(directionFor(node,f),1.65*node.radius).addScaledVector(UP,.08*node.radius);
    if(!f||isRing(f)||hasTag(f,'magnetosphere')||hasTag(f,'particle')||hasTag(f,'gravity')) return node.center.clone();
    const surfaceMapOnly=instrument==='thermal'||(instrument==='optical'&&['europa','enceladus'].includes(node.id));
    const elevated=!surfaceMapOnly&&f.asset&&['lunar_crater','venus_radar_terrain','io_hotspot_terrain','enceladus_south_pole','europa_ice_cutaway'].includes(f.asset)?1.08:1;
    return node.center.clone().addScaledVector(directionFor(node,f),node.radius*elevated);
  }
  function desiredApproach(node:BodyNode,f:Feature|undefined) {
    const magnetic=magneticPreset(node,f);
    if(magnetic)return {dir:magnetic.clone().normalize(),distance:node.radius*magnetic.length()};
    const dir=directionFor(node,f);
    if((node.id==='europa' && ['fissure','hypothesis'].includes(f?.id??'') && instrument!=='radar') ||
       (node.id==='enceladus' && f?.id==='plume')) {
      // A local oblique view reveals the rise of the ice/vapour plume while
      // keeping the observation point near the visual center.
      const tangent=UP.clone().addScaledVector(dir,-UP.dot(dir));
      if(tangent.lengthSq()<.01)tangent.set(1,0,0).addScaledVector(dir,-dir.x);
      dir.multiplyScalar(.8660254).addScaledVector(tangent.normalize(),.5).normalize();
    }
    let distance=node.radius+Math.max(node.radius*1.75,SHIP_LENGTH*1.8,.02);
    if(hasTag(f,'ring_overview')) distance=node.radius*3.9;
    if(hasTag(f,'outside'))distance=node.radius*8.5;
    if(hasTag(f,'inside'))distance=node.radius*2.6;
    if(hasTag(f,'wind'))distance=node.radius*2.1;
    if(hasTag(f,'radiation'))distance=node.radius*2.1;
    if(hasTag(f,'ring_particle')) {
      const result=dir.multiplyScalar(1.85).addScaledVector(UP,.95);
      distance=node.radius*result.length();dir.copy(result.normalize());
    } else if(isRing(f)) {
      dir.y=Math.max(.55,dir.y);dir.normalize();
    }
    return {dir,distance};
  }
  function safePosition(node:BodyNode,dir:THREE.Vector3,distance:number) {
    const p=node.center.clone().addScaledVector(dir,distance);
    // Resolve any coincident scene bodies after a preset jumps between orbiting systems.
    // The flight core performs a second swept-volume check using its own margins.
    for(let pass=0;pass<4;pass++)for(const obstacle of nodes) {
      const delta=p.clone().sub(obstacle.center);
      const minimum=obstacle.radius+Math.max(.004,obstacle.radius*.06)+.010;
      if(delta.length()<minimum) p.copy(obstacle.center).addScaledVector(delta.lengthSq()<1e-12?dir:delta.normalize(),minimum+.001);
      if(obstacle.ringNormal) {
        const local=p.clone().sub(obstacle.center),radial=Math.hypot(local.x,local.z);
        if(radial>=1.22*obstacle.radius && radial<=ringSpan(obstacle.id)*obstacle.radius && Math.abs(local.y)<.023) p.y=obstacle.center.y+(local.y>=0?.024:-.024);
      }
    }
    return p;
  }
  function placeAnchor() {
    if(!anchor) return;
    const node=bodyNodes.get(anchor.id)!;
    const f=getFeature(node.id,anchor.featureId);
    let dir=anchor.direction.clone();
    // A named observation point follows its body-local normal. Day/night and
    // plasma presets follow the instantaneous Sun/body axis rather than spin.
    if(f)dir=desiredApproach(node,f).dir;
    const point=safePosition(node,dir,anchor.distance);
    core.relocate(point,pointFor(node,f),nodes);
    const preset=magneticPreset(node,f);
    if(preset&&!blockedPresetReported&&core.position.clone().sub(node.center).divideScalar(node.radius).distanceTo(preset)>.01){
      // An occupied exact observation site cannot produce a comparable reading.
      // Reopen its fixed-point counterpart using the currently published lesson.
      blockedPresetReported=true;
      queueMicrotask(()=>{if(!disposed&&!lost&&lesson)options.onUnavailable();});
    }
  }
  function magneticCamera(node:BodyNode) {
    if(!lesson)return false;
    const pressure=lesson.experiment==='pressure';
    if(!pressure&&!(settings.globalField&&instrument==='magnetometer'))return false;
    const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight);
    const landscape=width>height&&height<=460;
    const stacked=width<=780&&!landscape;
    const safeLeft=stacked?8:width<=840?162:174;
    const safeRight=stacked?width-132:width-Math.min(304,width*.38)-18;
    const safeTop=stacked?180:landscape?66:78;
    const safeBottom=stacked?height-(height<=700?230:250):height-(landscape?66:104);
    const visibleWidth=Math.max(56,safeRight-safeLeft);
    const visibleHeight=Math.max(56,safeBottom-safeTop);
    const sun=new THREE.Vector3(...(pressure&&lesson.sunDirection?lesson.sunDirection:tuple(sunDirection(node))));
    const direction=new THREE.Vector3().crossVectors(UP,sun).normalize();
    if(direction.lengthSq()<.1)direction.set(0,0,1);
    if(!pressure) {
      if(globalAuto) {
        const sample=core.position.clone().sub(node.center),field=dipoleField('earth',tuple(sample),node.radius);
        if(field) {
          const radial=sample.normalize();
          const normal=new THREE.Vector3().crossVectors(radial,new THREE.Vector3(...field.direction)).normalize();
          if(normal.lengthSq()>.1)direction.copy(normal).addScaledVector(radial,.28).normalize();
        }
        freeDirection.copy(direction).normalize();
      }
      direction.copy(freeDirection);
    }
    // The pressure camera frames Earth, the two sunward noses and the probe,
    // leaving the distant end of the tail to continue past the other side of the view.
    // The fit depends on the viewport only, never on the pressure level.
    const extentWidth=pressure?(stacked?10.4:19):8.4;
    const extentHeight=pressure?(stacked?5:16):8.4;
    const tangent=Math.tan(THREE.MathUtils.degToRad(25));
    const ratio=Math.max(pressure?12:10,extentWidth*height/(2*tangent*visibleWidth),extentHeight*height/(2*tangent*visibleHeight),pressure?0:freeRatio);
    const focus=node.center.clone().addScaledVector(sun,pressure?(stacked?3.3:-1)*node.radius:0);
    camera.position.copy(focus).addScaledVector(direction,ratio*node.radius);
    camera.lookAt(focus);
    const offsetX=Math.round(width/2-(safeLeft+safeRight)/2);
    const offsetY=Math.round(height/2-(safeTop+safeBottom)/2);
    const view=camera.view;
    if(!view?.enabled||view.fullWidth!==width||view.fullHeight!==height||view.offsetX!==offsetX||view.offsetY!==offsetY)
      camera.setViewOffset(width,height,offsetX,offsetY,width,height);
    camera.updateMatrixWorld();
    return true;
  }
  function moveFreeCamera() {
    const node=target();
    if(magneticCamera(node))return;
    let ratio=freeRatio;
    if(settings.globalField&&instrument==='magnetometer'){
      // Frame the wide schematic inside the open area between the survey panels.
      // Dimensions match the responsive tool rail, result sheet and control rows.
      // The projection and scale depend on this layout, never on the sampling side.
      const width=Math.max(1,canvas.clientWidth), height=Math.max(1,canvas.clientHeight);
      const stacked=width<=780 && !(width>height && height<=460);
      const short=stacked&&height<=700;
      const safeLeft=stacked?8:174;
      const safeRight=stacked?width-8:width-Math.min(304,width*.38)-18;
      const safeTop=stacked?184:height<=460?66:78;
      const safeBottom=stacked?height-157-(short?112:height*.35):height-(height<=460?66:104);
      const visibleWidth=Math.max(width*.20,safeRight-safeLeft);
      const visibleHeight=Math.max(height*.15,safeBottom-safeTop);
      const extentWidth=node.id==='earth'?21:9.4;
      const extentHeight=node.id==='earth'?8.2:6;
      const fieldFov=Math.tan(THREE.MathUtils.degToRad(25));
      ratio=Math.max(ratio,node.id==='earth'?28:12,
        extentWidth*height/(2*fieldFov*visibleWidth),extentHeight*height/(2*fieldFov*visibleHeight));
      if(globalAuto)freeDirection.crossVectors(UP,sunDirection(node)).addScaledVector(UP,.32).normalize();
      const offsetX=Math.round(width/2-(safeLeft+safeRight)/2);
      const offsetY=Math.round(height/2-(safeTop+safeBottom)/2);
      const view=camera.view;
      if(!view?.enabled||view.fullWidth!==width||view.fullHeight!==height||view.offsetX!==offsetX||view.offsetY!==offsetY)
        camera.setViewOffset(width,height,offsetX,offsetY,width,height);
    } else if(camera.view?.enabled) camera.clearViewOffset();
    const focusPoint=pointFor(node,feature());
    camera.position.copy(node.center).addScaledVector(freeDirection,ratio*node.radius);
    // If a nearby sibling is directly in the arm's path, stop outside it.
    let position=camera.position.clone();
    for(const obstacle of nodes) {
      if(position.distanceTo(obstacle.center)<obstacle.radius+.004) {
        const delta=position.clone().sub(obstacle.center);
        if(delta.lengthSq()<1e-10)delta.copy(freeDirection);
        position=obstacle.center.clone().addScaledVector(delta.normalize(),obstacle.radius+.007);
      }
    }
    camera.position.copy(position);
    if(settings.globalField&&instrument==='magnetometer'&&node.id==='earth') camera.lookAt(node.center.clone().addScaledVector(sunDirection(node),-2.7*node.radius));
    else camera.lookAt(focusPoint);
    camera.updateMatrixWorld();
  }
  function sceneRegion(node:BodyNode,ship:THREE.Vector3) {
    if(node.id==='sun')return 'wind';
    const delta=ship.clone().sub(node.center);
    if(node.id==='jupiter'&&instrument==='particle')return 'radiation';
    if(node.id==='earth'&&instrument==='particle') {
      const d=delta.length()/node.radius;
      const cosine=delta.normalize().dot(sunDirection(node));
      // Illustrative compressed day boundary (7R), elongated night boundary.
      const limit=magnetopauseRadius(node.id,cosine);
      return d>limit?'outside':'inside';
    }
    if(instrument==='magnetometer'||hasTag(feature(),'day')||hasTag(feature(),'night')) return delta.dot(sunDirection(node))>=0?'day':'night';
    return 'surface';
  }
  function unobscured(point:THREE.Vector3,eye:THREE.Vector3,node:BodyNode,f:Feature|undefined) {
    const diff=point.clone().sub(eye),distance=diff.length();
    if(distance<.000001)return false;
    ray.set(eye,diff.normalize());
    // For center/disk targets the selected surface itself is the desired intersection.
    const centerTarget=point.distanceToSquared(node.center)<1e-12;
    let limit=distance;
    if(centerTarget){
      pickSphere.set(node.center,node.radius);
      const hit=ray.intersectSphere(pickSphere,hitPoint);
      if(hit) limit=eye.distanceTo(hit);
    }
    for(const obstacle of nodes) {
      if(obstacle===node && centerTarget)continue;
      pickSphere.set(obstacle.center,obstacle.radius);
      const hit=ray.intersectSphere(pickSphere,hitPoint);
      if(hit&&eye.distanceTo(hit)<limit-Math.max(.0001,node.radius*.024))return false;
    }
    if(hasTag(f,'ring_particle')) {
      // Ring target point is on an opaque-body-checked ring plane; do not allow
      // selecting the other side of the gas giant through the disk.
      return true;
    }
    return true;
  }
  function sample():WorldSample {
    const node=target(), eye=shipView.activeCamera;
    const point=pointFor(node,feature()),direction=point.clone().sub(eye.position).normalize();
    const forward=eye.getWorldDirection(new THREE.Vector3());
    const angle=forward.angleTo(direction);
    const visible=unobscured(point,eye.position,node,feature());
    const distance=Math.max(0,core.position.distanceTo(node.center)-node.radius);
    const limit=instrument==='magnetometer'?(node.id==='jupiter'?49:29):instrument==='particle'?(node.id==='sun'?4:node.id==='jupiter'?49:29):3;
    const ratio=distance/node.radius;
    rangeReady=rangeReady?ratio<=limit*1.1:ratio<=limit;
    let featureId=selectedFeature,earthLesson:EarthLessonWorld|undefined;
    if(lesson) {
      const preset=magneticPreset(node,feature());
      const offPreset=Boolean(preset&&core.position.clone().sub(node.center).divideScalar(node.radius).distanceTo(preset)>.01);
      earthLesson={...lesson,moving:Boolean(anchor&&offPreset)};
      if(offPreset&&!anchor&&lesson.experiment==='inclination')featureId=null;
    }
    return {bodyId:targetId,featureId,ship:tuple(core.position),camera:tuple(eye.position),center:tuple(node.center),sun:tuple(bodyNodes.get('sun')!.center),surfaceDistance:distance,radius:node.radius,time:elapsed,aimed:visible&&angle<=Math.PI/60,visible,mode,region:sceneRegion(node,core.position),available:rangeReady,targetNormal:feature()?tuple(directionFor(node,feature())):undefined,earthLesson};
  }
  function updateCamera(now:number) {
    if(mode===4)moveFreeCamera();
    shipView.update(now,core,paused||suspended?ZERO_AXES:axes);
    publishThrust();
    const active=shipView.activeCamera;
    const base=mode===3?58:50;
    const zoom=instrument==='optical'?clamp(settings.zoom,1,8):baseZoom;
    if(mode!==4 && aimLock) active.lookAt(pointFor(target(),feature()));
    active.fov=THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(base/2))/zoom));
    active.updateProjectionMatrix();active.updateMatrixWorld();
    // Keep background planets recognisable once they become large enough on-screen,
    // without loading all the detailed target GLBs at startup.
    const facing=active.getWorldDirection(new THREE.Vector3());
    for(const node of nodes) {
      if(!node.frame.visible||node.textureRequested||!node.body.texture)continue;
      const relative=node.center.clone().sub(active.position);
      const distance=relative.length();
      if(distance<node.radius*42 && facing.dot(relative.normalize())>.58)requestTexture(node);
    }
  }
  function render(now:number,publish:boolean,preview=true) {
    if(disposed||lost||suspended)return;
    updateCamera(now);
    lastKnown=sample();
    if(lastKnown.earthLesson) {
      const eye=shipView.activeCamera;
      const project=(p:Vec3)=>{
        const v=new THREE.Vector3(...p).project(eye);
        return [(v.x+1)*.5*canvas.clientWidth,(1-v.y)*.5*canvas.clientHeight].map(n=>n.toFixed(2)).join(',');
      };
      canvas.dataset.magneticEarthPx=project(lastKnown.center);
      canvas.dataset.magneticShipPx=project(lastKnown.ship);
    } else {
      delete canvas.dataset.magneticEarthPx;delete canvas.dataset.magneticShipPx;
    }
    layers.update(target().body,lastKnown,instrument,settings,target().root,effectElapsed,paused);
    // A deliberately simple focus aid: near/far manual focus softens an out-of-range
    // scene, and auto restores the original image. Capture uses the same optical cue.
    const ratio=lastKnown.surfaceDistance/lastKnown.radius;
    focusBlur=instrument==='optical'&&settings.focus!=='auto'
      ? clamp(Math.abs(Math.log((ratio+.2)/((settings.focus==='near'?.8:2.8)+.2)))*1.4,0,2.3):0;
    canvas.style.filter=focusBlur>.04?`blur(${focusBlur.toFixed(2)}px)`:originalFilter;
    renderer.toneMappingExposure=1.12*(instrument==='optical'?Math.pow(2,clamp(settings.exposure,-1,1)*.58):1);
    // Capture uses the current optics but excludes the entire vessel and its
    // propulsion effects. The foreground cockpit has its own pass below.
    renderSurveyFrame(shipView.ship,()=>renderer.render(scene,shipView.activeCamera),preview?()=>{
      const cockpit=shipView.renderCockpit(renderer);
      canvas.dataset.shipCockpit=mode===1?(cockpit?'3d':'fallback'):'hidden';
      canvas.dataset.shipMode=String(mode);
      canvas.dataset.opticalActive=String(instrument==='optical');
      layers.renderInstrumentPreview(renderer);
    }:undefined);
    if(publish) options.onSample(lastKnown);
  }
  function draw(now:number) {
    frame=0;
    if(disposed||lost||suspended||document.hidden)return;
    const realDelta=previous===0?0:Math.max(0,(now-previous)/1000);
    const dt=clamp(realDelta,0,.05);
    previous=now;
    const fixed=lesson?.experiment==='pressure';
    if(!paused&&!fixed) elapsed+=dt;
    const pressureMoving=Boolean(fixed&&pressureTransition&&!paused);
    if(fixed)advancePressure(realDelta);
    effectElapsed+=realDelta;
    updateBodies(options.reduced?0:elapsed);
    if(!fixed&&!paused&&mode!==4&&(axes.forward||axes.lift||axes.turn)){anchor=null;aimLock=false;}
    if(anchor)placeAnchor();
    else if(freeHold) {
      const point=target().center.clone().add(freeHold.relative);
      core.relocate(point,point.clone().add(freeHold.forward),nodes);
    }
    else if(!paused)core.update(dt,nodes,mode===4?ZERO_AXES:axes);
    const publish=pressureMoving||now-lastPublish>=100;
    if(publish)lastPublish=now;
    render(now,publish);
    if(!paused||layers.isAnimating()||shipView.decorationAnimating)schedule();
  }
  function schedule() {
    if(!frame&&!disposed&&!lost&&!suspended&&!document.hidden)frame=requestAnimationFrame(draw);
  }
  function resize() {
    if(disposed||lost)return;
    const rect=canvas.getBoundingClientRect();
    renderer.setSize(Math.max(1,Math.round(rect.width)),Math.max(1,Math.round(rect.height)),false);
    camera.aspect=Math.max(1,rect.width)/Math.max(1,rect.height);camera.updateProjectionMatrix();shipView.resize();schedule();
  }
  function publishNow() {
    if(disposed||lost||suspended)return;
    render(performance.now(),true);
    schedule();
  }
  function setTarget(id:string) {
    if(!BODY_BY_ID[id])return;
    if(targetId!==id) {
      if(lesson)restoreLesson();
      stopThrust();
      layers.cancelHypothesis();layers.cancelGravityExperiment();beforeGlobal=null;
      targetId=id;selectedFeature=null;anchor=null;rangeReady=false;aimLock=false;
      core.setTarget(id);requestBody(target());
      if(target().parentId)requestBody(bodyNodes.get(target().parentId!)!);
      if(mode===4) {freeDirection=DEFAULT_DIRECTION.clone();freeRatio=ringModel(id)?6.5:4.5;}
    }
    publishNow();
  }
  function approach(featureId?:string) {
    if(lesson?.experiment==='pressure')return;
    const f=featureId?getFeature(targetId,featureId):feature()??target().body.features[0];
    if(featureId&&!f)return;
    layers.cancelHypothesis();
    selectedFeature=f?.id??null;stopThrust();rangeReady=false;aimLock=true;freeHold=null;blockedPresetReported=false;
    const preset=desiredApproach(target(),f);
    anchor={id:targetId,featureId:selectedFeature,direction:preset.dir.clone(),distance:preset.distance};
    placeAnchor();
    if(mode===4 && !(settings.globalField&&instrument==='magnetometer')) {freeDirection=preset.dir.clone();freeRatio=hasTag(f,'ring_overview')?6.5:Math.max(2.5,preset.distance/target().radius);}
    publishNow();
  }
  function aim(featureId:string) {
    if(lesson?.experiment==='pressure')return;
    const f=getFeature(targetId,featureId);if(!f)return;
    if(selectedFeature!==f.id)layers.cancelHypothesis();
    selectedFeature=f.id;aimLock=true;
    // Preserve ship coordinates. Release the observation-point lock only if
    // aiming at a different feature would implicitly relocate the vessel.
    if(anchor&&anchor.featureId!==featureId)anchor=null;
    if(mode===4&&lesson&&!anchor)freeHold=snapshotFlight();
    if(mode===4)moveFreeCamera();else core.aimAt(pointFor(target(),f));
    publishNow();
  }

  function zoomBy(factor:number) {
    if(lesson?.experiment==='pressure')return;
    if(!Number.isFinite(factor)||factor<=0)return;
    if(instrument==='optical') {
      const zoom=clamp(settings.zoom*factor,1,8);
      settings={...settings,zoom};options.onZoom?.(zoom);
    } else if(mode===4) {
      freeRatio=clamp(freeRatio/factor,1.3,35);
    } else baseZoom=clamp(baseZoom*factor,.85,2.3);
    publishNow();
  }
  function handleWheel(event:WheelEvent) {if(suspended)return;event.preventDefault();zoomBy(Math.exp(clamp(-event.deltaY*.0015,-.3,.3)));}
  const pointers=new Map<number,{x:number;y:number}>();
  let pinchDistance=0;
  function clearPointers() {pointers.clear();pinchDistance=0;}
  function pointerDown(event:PointerEvent) {
    if(suspended)return;
    if(lesson?.experiment==='pressure')return;
    if(event.pointerType==='mouse'&&event.button!==0)return;
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if(pointers.size===2) {
      const [a,b]=[...pointers.values()];pinchDistance=Math.hypot(a.x-b.x,a.y-b.y);
    }
  }
  function pointerMove(event:PointerEvent) {
    if(suspended)return;
    if(lesson?.experiment==='pressure')return;
    const old=pointers.get(event.pointerId);if(!old)return;
    const dx=event.clientX-old.x,dy=event.clientY-old.y;
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if(pointers.size>=2) {
      const [a,b]=[...pointers.values()];const distance=Math.hypot(a.x-b.x,a.y-b.y);
      if(pinchDistance>5)zoomBy(distance/pinchDistance);pinchDistance=distance;return;
    }
    if(mode===4) {
      globalAuto=false;
      const spherical=new THREE.Spherical().setFromVector3(freeDirection);
      spherical.theta-=dx*.005;spherical.phi=clamp(spherical.phi-dy*.005,.08,Math.PI-.08);
      freeDirection.setFromSpherical(spherical).normalize();
    } else {
      const forward=new THREE.Vector3(0,0,-1).applyQuaternion(core.quaternion);
      const spherical=new THREE.Spherical().setFromVector3(forward);
      spherical.theta-=dx*.003;spherical.phi=clamp(spherical.phi-dy*.003,.08,Math.PI-.08);
      anchor=null;aimLock=false;
      core.aimAt(core.position.clone().add(new THREE.Vector3().setFromSpherical(spherical)));
    }
    publishNow();
  }
  function pointerEnd(event:PointerEvent) {pointers.delete(event.pointerId);pinchDistance=0;}
  const clearInput=()=>{stopThrust();clearPointers();previous=0;core.resetSamples();};
  function onVisibility() {clearInput();if(document.hidden){if(frame)cancelAnimationFrame(frame);frame=0;}else schedule();}
  function onContextLost(event:Event) {event.preventDefault();lost=true;clearInput();if(frame)cancelAnimationFrame(frame);frame=0;options.onUnavailable();}
  const observer=new ResizeObserver(resize);
  observer.observe(canvas);
  canvas.addEventListener('pointerdown',pointerDown);
  canvas.addEventListener('pointermove',pointerMove);
  canvas.addEventListener('pointerup',pointerEnd);
  canvas.addEventListener('pointercancel',pointerEnd);
  canvas.addEventListener('lostpointercapture',pointerEnd);
  canvas.addEventListener('wheel',handleWheel,{passive:false});
  canvas.addEventListener('webglcontextlost',onContextLost);
  window.addEventListener('blur',clearInput);
  document.addEventListener('visibilitychange',onVisibility);
  const originalTouch=canvas.style.touchAction;canvas.style.touchAction='none';

  requestBody(target());requestBody(bodyNodes.get('sun')!);requestBody(bodyNodes.get('earth')!);
  shipView.setMode(1,performance.now(),true);
  resize();approach();
  return {
    dispose(){
      if(disposed)return;disposed=true;if(frame)cancelAnimationFrame(frame);frame=0;
      observer.disconnect();assetObserver?.disconnect();clearPointers();
      canvas.removeEventListener('pointerdown',pointerDown);canvas.removeEventListener('pointermove',pointerMove);
      canvas.removeEventListener('pointerup',pointerEnd);canvas.removeEventListener('pointercancel',pointerEnd);
      canvas.removeEventListener('lostpointercapture',pointerEnd);canvas.removeEventListener('wheel',handleWheel);
      canvas.removeEventListener('webglcontextlost',onContextLost);
      window.removeEventListener('blur',clearInput);document.removeEventListener('visibilitychange',onVisibility);
      stopThrust();shipView.dispose();
      canvas.style.touchAction=originalTouch;canvas.style.filter=originalFilter;layers.dispose();disposeTree(scene);renderer.dispose();renderer.forceContextLoss();
    },
    setTarget,setMode(next){
      if(lesson?.experiment==='pressure')return;
      if(mode===next)return;
      if(lesson&&next===4&&!anchor)freeHold=snapshotFlight();
      else if(freeHold&&next!==4){core.velocity.copy(freeHold.velocity);freeHold=null;}
      mode=next;clearInput();
      if(next===4 && !(settings.globalField&&instrument==='magnetometer')){
        freeDirection=anchor&&anchor.featureId===selectedFeature?desiredApproach(target(),feature()).dir:core.position.clone().sub(target().center).normalize();
        if(freeDirection.lengthSq()<.1)freeDirection.copy(DEFAULT_DIRECTION);
        freeRatio=ringModel(targetId)?6.5:4.5;
      }
      shipView.setMode(next,performance.now(),true);publishNow();
    },
    approach,aim,
    setAxes(next){
      if(paused||suspended||mode===4||lesson?.experiment==='pressure'){stopThrust();return;}
      axes={forward:clamp(next.forward,-1,1),turn:clamp(next.turn,-1,1),lift:clamp(next.lift,-1,1)};
      if(!(axes.turn||axes.forward||axes.lift))stopThrust();
      schedule();
    },
    setInstrument(id,next){
      if(instrument!==id){rangeReady=false;layers.cancelHypothesis();layers.cancelGravityExperiment();}
      if(!next.hypothesis)layers.cancelHypothesis();
      const wasGlobal=instrument==='magnetometer'&&settings.globalField;
      const isGlobal=id==='magnetometer'&&next.globalField;
      const task=id==='magnetometer'&&targetId==='earth'?next.earthLesson:undefined;
      const oldLesson=lesson;
      let restored=false;
      if(lesson&&!task){restoreLesson();restored=true;}
      if(task) {
        if(!lesson) {
          lessonBefore=snapshotFlight();
          if(task.experiment==='pressure')enterPressure(task);
          else {
            lesson={...task,noseRE:pressureNose(task.pressure),transitioning:false};
            if(mode===4) {freeRatio=10;if(!anchor)freeHold=snapshotFlight();}
          }
        } else if(task.experiment==='pressure') {
          if(lesson.experiment==='pressure')changePressure(task);
          else enterPressure(task);
        } else {
          lesson={...task,noseRE:pressureNose(task.pressure),transitioning:false};
          pressureTransition=null;
          if(pressureBefore){restorePressureVisibility();restoreFlight(pressureBefore);pressureBefore=null;restored=true;}
        }
      }
      if(!restored&&lesson?.experiment!=='pressure'&&!wasGlobal&&isGlobal) {
        beforeGlobal={direction:freeDirection.clone(),ratio:freeRatio};globalAuto=true;
        const across=new THREE.Vector3().crossVectors(UP,sunDirection(target()));
        freeDirection=across.addScaledVector(UP,.32).normalize();
        freeRatio=lesson?10:targetId==='earth'?28:12;
      } else if(!restored&&oldLesson?.experiment!=='pressure'&&lesson?.experiment!=='pressure'&&wasGlobal&&!isGlobal&&beforeGlobal) {
        freeDirection=beforeGlobal.direction;freeRatio=beforeGlobal.ratio;beforeGlobal=null;globalAuto=false;
      }
      instrument=id;settings={...next};shipView.setOptical(id==='optical');publishNow();
    },
    replayHypothesis(){previous=0;layers.replayHypothesis();publishNow();},
    cancelHypothesis(){layers.cancelHypothesis();publishNow();},
    startGravityExperiment(durationSeconds){previous=0;layers.startGravityExperiment(durationSeconds);publishNow();},
    cancelGravityExperiment(){layers.cancelGravityExperiment();publishNow();},
    sample:()=>disposed||lost?lastKnown:sample(),
    async capture(){
      if(disposed||lost||suspended||renderer.getContext().isContextLost())return undefined;
      const image=document.createElement('canvas');
      const longest=window.innerWidth<600?768:1280,scale=Math.min(1,longest/Math.max(canvas.width,canvas.height));
      image.width=Math.max(1,Math.round(canvas.width*scale));image.height=Math.max(1,Math.round(canvas.height*scale));
      const ctx=image.getContext('2d');if(!ctx)return undefined;
      // Make the copy synchronously while the clean WebGL frame is still
      // current, then redraw the observation view before asynchronous encoding.
      const now=performance.now();
      try {
        render(now,false,false);
        if(renderer.getContext().isContextLost())return undefined;
        if(focusBlur>.04)ctx.filter=`blur(${(focusBlur*scale).toFixed(2)}px)`;
        ctx.drawImage(canvas,0,0,image.width,image.height);
      } catch {
        return undefined;
      } finally {
        if(!disposed&&!lost&&!suspended&&!renderer.getContext().isContextLost())render(now,false);
      }
      return new Promise<Blob|undefined>(resolve=>{image.toBlob(blob=>resolve(blob??undefined),'image/png');});
    },
    shutter(){
      if(!disposed&&!lost&&!suspended&&instrument==='optical'){
        shipView.shutter(performance.now());schedule();
      }
    },
    setPaused(next){if(paused===next)return;paused=next;clearInput();publishNow();},
    setSuspended(next){
      if(suspended===next)return;
      suspended=next;
      clearInput();
      if(frame)cancelAnimationFrame(frame);frame=0;
      if(!suspended)publishNow();
    }
  };
}
