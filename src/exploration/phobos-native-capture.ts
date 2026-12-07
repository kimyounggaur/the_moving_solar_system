import * as THREE from 'three';
import { Octree } from 'three/addons/math/Octree.js';
import { DEFAULT_SETTINGS } from './catalog';
import { opticalCaptureSize, captureOpticalPixels, encodeOpticalPng } from './native-optical-photo';
import type { Observation, Vec3 } from './types';

// The observation uses the terrain being rendered, never the target marker.
export const PHOBOS_SCENARIO = 'phobos-stickney-v1';
export const PHOBOS_FRAME = Object.freeze({ margin: .05, minRim: 14, minFloor: 3, minFrame: .2, maxFrame: .75, minimumAngle: 20, minimumLit: 8, maxClearanceRadii: 3, maximumRelativeSpeed:.08, dwellMs: 300, version: 'stickney-composition-v1' });
export type PhobosModel = {
  mesh: THREE.Mesh;
  landmarks: {rim: THREE.Vector3[]; floor: THREE.Vector3[]; center: THREE.Vector3};
  version: string;
  ready: boolean;
};
export type PhobosPhotoEvidence = {
  stage: 'rim'|'floor';
  modelVersion: string;
  coordinateVersion: string;
  ruleVersion: string;
  viewpoint: Vec3;
  shipDirection: Vec3;
  shipLocal: Vec3;
  cameraLocal: Vec3;
  visibleRim: number;
  visibleFloor: number;
  litRim: number;
  frameRatio: number;
  directionAngle?: number;
  shipAngle?: number;
  baselineId?: string;
  captureSize: readonly [number,number];
  cameraFov: number;
  cameraQuaternion: readonly number[];
  projectionMatrix: readonly number[];
  modelMatrix: readonly number[];
  mode: 'continuous-flight';
};
export type PhobosCaptureOptions = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  model: PhobosModel | null;
  ship: THREE.Vector3;
  center: THREE.Vector3;
  sun: THREE.Vector3;
  radius: number;
  time: number;
  mode: number;
  targetId: string | null;
  transitioning?: boolean;
  clearance: number;
  relativeSpeed: number;
  canObserve: boolean;
  anchorId: string | null;
  obstacles?: readonly THREE.Object3D[];
  exclude?: readonly THREE.Object3D[];
  stage: 'rim'|'floor';
  first?: Observation;
  zoom?: number;
};
type FrameInputs = Omit<PhobosCaptureOptions,'renderer'|'scene'> & {width:number; height:number};
export type PhobosAssessment = {evidence: PhobosPhotoEvidence | null; reason: string};
export type CaptureResult = {observation: Observation | null; reason: string};
const failure = (reason:string):PhobosAssessment => ({evidence:null,reason});
const asVec3 = (v:THREE.Vector3):Vec3 => [v.x,v.y,v.z];
const vectorFrom = (v:Vec3) => new THREE.Vector3(...v);
const finite = (v:THREE.Vector3) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
function angle(a:THREE.Vector3,b:THREE.Vector3) {
  return THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(a.dot(b),-1,1)));
}
function isUnit(v:unknown): v is Vec3 {
  return Array.isArray(v)&&v.length===3&&v.every(value=>typeof value==='number'&&Number.isFinite(value))&&Math.abs(Math.hypot(...v)-1)<.005;
}
export function phobosPhotoOf(record:Observation | undefined): PhobosPhotoEvidence|undefined {
  const evidence=record?.measurement?.phobos;
  if(record?.bodyId==='phobos' && record?.instrument==='optical' && record?.measurement?.scenario===PHOBOS_SCENARIO &&
    evidence?.mode==='continuous-flight' && (evidence.stage==='rim'||evidence.stage==='floor') &&
    record.featureId==='stickney-'+evidence.stage && record.photo?.size) return evidence;
  return undefined;
}
export function compatiblePhobosBasis(record:Observation|undefined, modelVersion:string) {
  const e=phobosPhotoOf(record);
  return Boolean(e?.stage==='rim' && e.modelVersion===modelVersion && e.coordinateVersion==='phobos-local-v1' &&
    e.ruleVersion===PHOBOS_FRAME.version && isUnit(e.viewpoint)&&isUnit(e.shipDirection));
}
export function phobosBasis(records:Observation[], version:string) {
  return records.find(record=>compatiblePhobosBasis(record,version));
}
export function phobosCompletion(records:Observation[]) {
  const first = records.find(record=>phobosPhotoOf(record)?.stage==='rim');
  const second = records.find(record=>{
    const e=phobosPhotoOf(record);
    return e?.stage==='floor'&&records.some(base=>base.id===e.baselineId&&phobosPhotoOf(base)?.stage==='rim');
  });
  return {first, second};
}
function inVisibleHierarchy(object:THREE.Object3D) {
  for(let node:THREE.Object3D|null=object;node;node=node.parent) if(!node.visible) return false;
  return true;
}

// The archived geometry is static in body coordinates; a cached spatial
// tree avoids rescanning all 32k triangles for each camera and sunlight ray.
const terrainTrees=new WeakMap<THREE.BufferGeometry,Octree>();
function terrainTree(geometry:THREE.BufferGeometry) {
  let tree=terrainTrees.get(geometry);
  if(!tree){
    tree=new Octree();
    tree.trianglesPerLeaf=24;
    const material=new THREE.MeshBasicMaterial();
    const reference=new THREE.Mesh(geometry,material);
    try{tree.fromGraphNode(reference);}finally{material.dispose();}
    terrainTrees.set(geometry,tree);
  }
  return tree;
}

/** Screen projection and ray visibility of the body-fixed Stickney landmarks. */
export function measurePhobosComposition(input:FrameInputs):PhobosAssessment {
  const {camera,model,ship,center,sun,radius,width,height,stage,first,obstacles=[],mode,targetId,transitioning,clearance,relativeSpeed}=input;
  if (mode!==1||transitioning) return failure('조종석 광학 시야로 돌아오세요.');
  if (targetId!=='phobos') return failure('포보스를 비행 목표로 지정하세요.');
  if (!model?.ready || !inVisibleHierarchy(model.mesh)) return failure('스틱니 근접 모형을 준비해 주세요.');
  if (![ship,center,sun,camera.position].every(finite) || ![radius,width,height,clearance,relativeSpeed].every(Number.isFinite) || radius<=0||width<=0||height<=0) return failure('광학 위치와 거리를 확인하고 있어요.');
  if (clearance<=0||ship.distanceTo(center)<=radius) return failure('안전 경계 밖으로 물러나세요.');
  const {mesh,landmarks,version}=model;
  if (landmarks.rim.length!==16 || landmarks.floor.length!==5) return failure('스틱니 지형 자료를 확인하고 있어요.');
  mesh.updateWorldMatrix(true,true); camera.updateWorldMatrix(true,false);
  const eye=camera.getWorldPosition(new THREE.Vector3());
  const tolerance=Math.max(radius*.012,1e-7);
  const ray = new THREE.Raycaster();
  const temp = new THREE.Vector3(), origin = new THREE.Vector3();
  const obstacleRoots=obstacles.filter(obstacle=>obstacle!==mesh&&inVisibleHierarchy(obstacle));
  function blocked(from:THREE.Vector3,point:THREE.Vector3) {
    const distance=from.distanceTo(point);
    ray.set(from,temp.subVectors(point,from).normalize());
    ray.near=0;
    ray.far=Math.max(0,distance-tolerance);
    return ray.intersectObjects(obstacleRoots,true).some(hit=>inVisibleHierarchy(hit.object));
  }
  // Detect Mars between craft and crater even before the craft can rendezvous.
  const targetPoint=mesh.localToWorld(landmarks.center.clone());
  if(blocked(eye,targetPoint))return failure('화성 뒤편 · 가장자리를 돌아 접근하세요.');
  if(clearance>Math.max(.03,PHOBOS_FRAME.maxClearanceRadii*radius))return failure('포보스 가까이에서 감속하세요.');
  if(relativeSpeed>PHOBOS_FRAME.maximumRelativeSpeed)return failure('포보스와 속도를 맞추세요.');
  const tree=terrainTree(mesh.geometry);
  const inverse=mesh.matrixWorld.clone().invert();
  const localRay=new THREE.Ray();
  function terrainHit(from:THREE.Vector3,point:THREE.Vector3){
    localRay.set(from,temp.subVectors(point,from).normalize()).applyMatrix4(inverse);
    const hit=tree.rayIntersect(localRay) as false|{position:THREE.Vector3;triangle:THREE.Triangle};
    return hit ? {point:mesh.localToWorld(hit.position.clone()),normal:hit.triangle.getNormal(new THREE.Vector3()).transformDirection(mesh.matrixWorld)} : null;
  }
  function sample(local:THREE.Vector3) {
    const point=mesh.localToWorld(local.clone());
    const projected=point.clone().project(camera);
    const within=finite(projected) && projected.z>=-1 && projected.z<1 &&
      Math.abs(projected.x)<=1-2*PHOBOS_FRAME.margin && Math.abs(projected.y)<=1-2*PHOBOS_FRAME.margin;
    const nearest=within?terrainHit(eye,point):null;
    const visible=within&&Boolean(nearest && nearest.point.distanceTo(point)<=tolerance) && !blocked(eye,point);
    // Trace from the illuminated side, so a back-facing or terrain-hidden
    // sample cannot be counted merely because of ambient light.
    const sunDir=new THREE.Vector3().subVectors(sun,point).normalize();
    const probeDistance=Math.min(sun.distanceTo(point),radius*4);
    origin.copy(point).addScaledVector(sunDir,probeDistance);
    const hit=terrainHit(origin,point);
    const lit=Boolean(hit&&hit.point.distanceTo(point)<=tolerance&&hit.normal.dot(sunDir)>0) && !blocked(sun,point);
    return {within, visible, lit, x:(projected.x+1)*width/2, y:(1-projected.y)*height/2};
  }
  const rim=landmarks.rim.map(sample),floor=landmarks.floor.map(sample);
  const visibleRim=rim.filter(p=>p.visible).length,visibleFloor=floor.filter(p=>p.visible).length,litRim=rim.filter(p=>p.lit).length;
  let diameter=0;
  for(let i=0;i<rim.length;i++) for(let j=i+1;j<rim.length;j++) diameter=Math.max(diameter,Math.hypot(rim[i].x-rim[j].x,rim[i].y-rim[j].y));
  const frameRatio=diameter/Math.min(width,height);
  if (litRim<PHOBOS_FRAME.minimumLit) return failure('햇빛이 닿는 테두리가 보이는 쪽으로 이동하세요.');
  const shipLocal=mesh.worldToLocal(ship.clone()),cameraLocal=mesh.worldToLocal(eye.clone());
  const viewpoint=cameraLocal.clone().sub(landmarks.center).normalize(),shipDirection=shipLocal.clone().sub(landmarks.center).normalize();
  if (!isUnit(asVec3(viewpoint))||!isUnit(asVec3(shipDirection))) return failure('촬영 위치를 확인할 수 없어요.');
  let directionAngle:number|undefined,shipAngle:number|undefined;
  if(stage==='rim'){
    if(!rim.every(p=>p.within)||frameRatio>PHOBOS_FRAME.maxFrame)return failure('조금 뒤로 이동해 테두리를 담으세요.');
    if(frameRatio<PHOBOS_FRAME.minFrame)return failure('스틱니가 조금 더 크게 보이게 접근하거나 확대하세요.');
    const consecutiveGap=rim.some((p,i)=>!p.visible&&!rim[(i+1)%rim.length].visible);
    if(visibleRim<PHOBOS_FRAME.minRim||consecutiveGap)return failure('충돌구 테두리 전체가 보이는 쪽으로 이동하세요.');
  } else {
    if(!compatiblePhobosBasis(first,version))return failure('새 기준 사진부터 촬영하세요.');
    directionAngle=angle(viewpoint,vectorFrom(first!.measurement.phobos!.viewpoint));
    shipAngle=angle(shipDirection,vectorFrom(first!.measurement.phobos!.shipDirection));
    if(Math.min(directionAngle,shipAngle)<PHOBOS_FRAME.minimumAngle)return failure('우주선을 옆으로 이동해 보세요. 줌만 바꾸면 관측 위치는 그대로예요.');
    if(!Number.isFinite(frameRatio)||frameRatio<PHOBOS_FRAME.minFrame||visibleFloor<PHOBOS_FRAME.minFloor||visibleRim<4)
      return failure('충돌구 바닥과 일부 테두리가 함께 보이게 조준하세요.');
    if(!floor.filter(p=>p.visible).some(p=>p.lit))return failure('햇빛이 닿는 바닥이 보이는 쪽으로 이동하세요.');
  }
  return {reason:stage==='rim'?'테두리 전체 · 촬영할 수 있어요.':'충돌구 안쪽 · 촬영할 수 있어요.',
    evidence:{stage,modelVersion:version,coordinateVersion:'phobos-local-v1',ruleVersion:PHOBOS_FRAME.version,
      viewpoint:asVec3(viewpoint),shipDirection:asVec3(shipDirection),shipLocal:asVec3(shipLocal),cameraLocal:asVec3(cameraLocal),
      visibleRim,visibleFloor,litRim,frameRatio,directionAngle,shipAngle,baselineId:stage==='floor'?first!.id:undefined,
      captureSize:[width,height],cameraFov:camera.fov,cameraQuaternion:camera.getWorldQuaternion(new THREE.Quaternion()).toArray(),
      projectionMatrix:camera.projectionMatrix.toArray(),modelMatrix:mesh.matrixWorld.toArray(),mode:'continuous-flight'}};
}

export async function capturePhobosFlight(options:PhobosCaptureOptions):Promise<CaptureResult>{
  const {renderer,scene,camera,model,ship,center,sun,time,radius,zoom=1}=options;
  const failed=(reason:string):CaptureResult=>({observation:null,reason});
  try {
    if(renderer.getContext().isContextLost())return failed('WebGL 연결 복구 후 다시 촬영하세요.');
    const [width,height]=opticalCaptureSize(renderer);
    scene.updateMatrixWorld(true);
    const assessment=measurePhobosComposition({...options,width,height});
    if(!assessment.evidence)return failed(assessment.reason);
    const e=assessment.evidence;
    const featureId='stickney-'+e.stage;
    const name=e.stage==='rim'?'테두리 전체':'다른 위치에서 본 바닥';
    const observation:Observation={
      id:crypto.randomUUID(),createdAt:new Date().toISOString(),bodyId:'phobos',featureId,instrument:'optical',
      world:{bodyId:'phobos',featureId,ship:asVec3(ship),camera:asVec3(camera.getWorldPosition(new THREE.Vector3())),
        center:asVec3(center),sun:asVec3(sun),surfaceDistance:options.clearance,radius,time,aimed:true,visible:true,available:true,mode:1,region:e.stage,viewKind:'flight'},
      settings:{...DEFAULT_SETTINGS,zoom},
      measurement:{title:name,kind:'education_model',summary:'앱 내 교육용 모형 촬영 · 포보스 직접 비행 · 안전 경계 기준 거리',unit:'',labels:[],values:[],sourceIds:['phobos-nasa','phobos-pds'],
        details:[{label:'구도',value:name},{label:'보이는 테두리',value:e.visibleRim+'/16'},{label:'보이는 바닥',value:e.visibleFloor+'/5'},...(e.shipAngle===undefined?[]:[{label:'기체 위치 각도 차이',value:e.shipAngle.toFixed(1)+'°'}]),
        {label:'지형',value:model!.version}],scenario:PHOBOS_SCENARIO,quality:'valid',phobos:e},
      evidenceIds:[]
    };
    const pixels=captureOpticalPixels(options,width,height);
    if(!pixels)return failed('유효한 사진을 얻지 못했어요. 다시 촬영하세요.');
    const photo=await encodeOpticalPng(pixels,width,height);
    if(!photo?.size||renderer.getContext().isContextLost())return failed('광학 사진이 완성되지 않았어요. 다시 촬영하세요.');
    return {observation:{...observation,photo},reason:'촬영됨 · 저장 전'};
  } catch { return failed('유효한 광학 사진을 얻지 못했어요. 다시 촬영하세요.'); }
}
