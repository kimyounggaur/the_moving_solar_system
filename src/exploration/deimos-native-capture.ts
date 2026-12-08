import * as THREE from 'three';
import { Octree } from 'three/addons/math/Octree.js';
import { DEFAULT_SETTINGS } from './catalog';
import { opticalCaptureSize, captureOpticalPixels, encodeOpticalPng } from './native-optical-photo';
import type { Observation, Vec3 } from './types';

export const DEIMOS_SCENARIO='deimos-mars-limb-v1';
export const DEIMOS_FRAME=Object.freeze({margin:.04,minFrame:.12,maxFrame:.55,samples:32,minRun:4,minLitRun:2,maxSpeedFraction:.15,dwellMs:350,version:'deimos-limb-composition-v1'});
export type DeimosModel={mesh:THREE.Mesh;version:string;ready:boolean};
export type DeimosPhotoEvidence={
  modelVersion:string;coordinateVersion:string;ruleVersion:string;mode:'continuous-flight';
  marsBackground:number;spaceBackground:number;occluded:number;
  marsRun:number;spaceRun:number;litMarsRun:number;litDeimosRun:number;
  frameRatio:number;captureSize:readonly [number,number];cameraFov:number;
  cameraQuaternion:readonly number[];projectionMatrix:readonly number[];modelMatrix:readonly number[];
  cameraLocal:Vec3;shipLocal:Vec3;marsLocal:Vec3;marsCenter:Vec3;marsRadius:number;
  relativeSpeed:number;
};
export type DeimosCaptureOptions={
  renderer:THREE.WebGLRenderer;scene:THREE.Scene;camera:THREE.PerspectiveCamera;
  model:DeimosModel|null;ship:THREE.Vector3;center:THREE.Vector3;sun:THREE.Vector3;
  mars:THREE.Mesh;marsCenter:THREE.Vector3;marsRadius:number;
  radius:number;time:number;mode:number;targetId:string|null;transitioning?:boolean;
  clearance:number;relativeSpeed:number;precisionMaxSpeed:number;
  obstacles?:readonly THREE.Object3D[];exclude?:readonly THREE.Object3D[];zoom?:number;
};
type FrameInputs=Omit<DeimosCaptureOptions,'renderer'|'scene'>&{width:number;height:number};
export type DeimosAssessment={evidence:DeimosPhotoEvidence|null;reason:string;metrics?:Pick<DeimosPhotoEvidence,'marsBackground'|'spaceBackground'|'occluded'|'marsRun'|'spaceRun'|'litMarsRun'|'litDeimosRun'|'frameRatio'>};
const fail=(reason:string,metrics?:DeimosAssessment['metrics']):DeimosAssessment=>({evidence:null,reason,metrics});
const vec=(v:THREE.Vector3):Vec3=>[v.x,v.y,v.z];
const finite=(v:THREE.Vector3)=>v.toArray().every(Number.isFinite);
const visible=(object:THREE.Object3D)=>{for(let n:THREE.Object3D|null=object;n;n=n.parent)if(!n.visible)return false;return true;};
const trees=new WeakMap<THREE.BufferGeometry,Octree>();
function terrainTree(geometry:THREE.BufferGeometry){
  let tree=trees.get(geometry);
  if(!tree){
    tree=new Octree();tree.trianglesPerLeaf=24;
    const material=new THREE.MeshBasicMaterial();
    try{tree.fromGraphNode(new THREE.Mesh(geometry,material));}finally{material.dispose();}
    trees.set(geometry,tree);
  }
  return tree;
}

export function deimosPhotoOf(record:Observation|undefined){
  const e=record?.measurement?.deimos;
  if(record?.bodyId==='deimos'&&record.instrument==='optical'&&record.measurement?.scenario===DEIMOS_SCENARIO&&record.featureId==='mars-limb'
    &&e?.mode==='continuous-flight'&&record.photo?.size)return e;
  return undefined;
}
/** Older independently saved valid educational photos remain discoverable, even without new coordinate fields. */
export function deimosCompletedPhoto(records:readonly Observation[]){
  return records.find(record=>{
    if(record.bodyId!=='deimos'||record.featureId!=='mars-limb'||record.instrument!=='optical'
      ||record.measurement?.scenario!==DEIMOS_SCENARIO||record.measurement?.quality!=='valid'||!record.photo?.size)return false;
    const e=record.measurement.deimos;
    if(e?.ruleVersion!==DEIMOS_FRAME.version)return true; // archived earlier rule versions and older coordinate schemas
    return e.mode==='continuous-flight'&&e.occluded===0&&e.marsBackground+e.spaceBackground===DEIMOS_FRAME.samples
      &&e.marsRun>=DEIMOS_FRAME.minRun&&e.marsRun<=e.marsBackground&&e.spaceRun>=DEIMOS_FRAME.minRun&&e.spaceRun<=e.spaceBackground
      &&e.litMarsRun>=DEIMOS_FRAME.minLitRun&&e.litDeimosRun>=DEIMOS_FRAME.minLitRun
      &&e.frameRatio>=DEIMOS_FRAME.minFrame&&e.frameRatio<=DEIMOS_FRAME.maxFrame;
  });
}

export function longestCircularRun(samples:readonly boolean[]){
  let longest=0,run=0;
  for(let i=0;i<samples.length*2;i++){run=samples[i%samples.length]?run+1:0;longest=Math.max(longest,run);}
  return Math.min(samples.length,longest);
}

type Point={x:number;y:number};
type OutlineSample={x:number;y:number;outX:number;outY:number};
type Silhouette={minX:number;maxX:number;minY:number;maxY:number;diameter:number;samples:OutlineSample[]};
/**
 * Rasterize the actual visible geometry into a small local silhouette mask. Its
 * outer boundary (not a marker, sphere, or convex hull) supplies 32 equal-length
 * contour samples. No renderer readback is used during regular flight.
 */
function projectSilhouette(mesh:THREE.Mesh,camera:THREE.PerspectiveCamera,width:number,height:number):Silhouette|null{
  const position=mesh.geometry.getAttribute('position');
  const index=mesh.geometry.getIndex();
  const matrix=camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).multiply(mesh.matrixWorld);
  const p=new THREE.Vector3();
  const px=new Float64Array(position.count),py=new Float64Array(position.count);
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i).applyMatrix4(matrix);
    if(!finite(p)||p.z< -1||p.z>1)return null;
    const x=px[i]=(p.x+1)*width/2,y=py[i]=(1-p.y)*height/2;
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
  }
  const span=Math.max(maxX-minX,maxY-minY);
  if(!Number.isFinite(span)||span<1)return null;
  // A padded grid at equal pixel scale preserves the screen shape and perimeter.
  const scale=96/span,pad=3,gx=Math.ceil((maxX-minX)*scale)+pad*2+2,gy=Math.ceil((maxY-minY)*scale)+pad*2+2,mask=new Uint8Array(gx*gy);
  for(let i=0;i<px.length;i++){px[i]=(px[i]-minX)*scale+pad;py[i]=(py[i]-minY)*scale+pad;}
  const count=index?.count??position.count;
  for(let i=0;i+2<count;i+=3){
    const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;
    const ax=px[a],ay=py[a],bx=px[b],by=py[b],cx=px[c],cy=py[c];
    const x0=Math.max(0,Math.floor(Math.min(ax,bx,cx))),x1=Math.min(gx-1,Math.ceil(Math.max(ax,bx,cx)));
    const y0=Math.max(0,Math.floor(Math.min(ay,by,cy))),y1=Math.min(gy-1,Math.ceil(Math.max(ay,by,cy)));
    const side=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
    if(Math.abs(side)<1e-9)continue;
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const k=y*gx+x;if(mask[k])continue;
      const xx=x+.5,yy=y+.5;
      const q1=(bx-ax)*(yy-ay)-(by-ay)*(xx-ax);
      const q2=(cx-bx)*(yy-by)-(cy-by)*(xx-bx);
      const q3=(ax-cx)*(yy-cy)-(ay-cy)*(xx-cx);
      if(side>0?q1>=0&&q2>=0&&q3>=0:q1<=0&&q2<=0&&q3<=0)mask[k]=1;
    }
  }
  // Directed boundary edges, interior to the right (screen coordinates y down).
  const stride=gx+1,edges=new Map<number,number[]>();
  const edge=(x:number,y:number,u:number,v:number)=>{const from=y*stride+x,to=v*stride+u;const list=edges.get(from);if(list)list.push(to);else edges.set(from,[to]);};
  for(let y=1;y<gy-1;y++)for(let x=1;x<gx-1;x++)if(mask[y*gx+x]){
    if(!mask[(y-1)*gx+x])edge(x,y,x+1,y);
    if(!mask[y*gx+x+1])edge(x+1,y,x+1,y+1);
    if(!mask[(y+1)*gx+x])edge(x+1,y+1,x,y+1);
    if(!mask[y*gx+x-1])edge(x,y+1,x,y);
  }
  let boundary:number[]=[];
  while(edges.size){
    const start=edges.keys().next().value!;
    const path=[start];let current=start;
    while(edges.has(current)){
      const choices=edges.get(current)!;const next=choices.pop()!;
      if(!choices.length)edges.delete(current);
      current=next;path.push(current);if(current===start)break;
    }
    if(current===start&&path.length>boundary.length)boundary=path;
  }
  if(boundary.length<DEIMOS_FRAME.samples)return null;
  const points:Point[]=boundary.map(v=>({x:v%stride,y:Math.floor(v/stride)}));
  let diameter=0;
  for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++)diameter=Math.max(diameter,Math.hypot(points[i].x-points[j].x,points[i].y-points[j].y));
  const perimeter=points.length-1,samples:OutlineSample[]=[];
  for(let i=0;i<DEIMOS_FRAME.samples;i++){
    const arc=(i+.5)*perimeter/DEIMOS_FRAME.samples,j=Math.floor(arc),t=arc-j;
    const a=points[j],b=points[j+1],dx=b.x-a.x,dy=b.y-a.y,x=a.x+dx*t,y=a.y+dy*t;
    // Average across nearby contour edges to avoid a stair-step normal, then test
    // which nearby cell is actually interior rather than silently losing a ray.
    const prev=points[(j-2+perimeter)%perimeter],next=points[(j+3)%perimeter];
    const tangent=new THREE.Vector2(next.x-prev.x,next.y-prev.y).normalize();
    if(tangent.lengthSq()===0)tangent.set(dx,dy);
    const inward=new THREE.Vector2(-tangent.y,tangent.x);
    const isInside=(x:number,y:number)=>Boolean(mask[Math.floor(y)*gx+Math.floor(x)]);
    let ix=x+inward.x*1.5,iy=y+inward.y*1.5;
    if(!isInside(ix,iy)){ix=x-dy*.7;iy=y+dx*.7;}
    // Probe the backdrop just outside the boundary, not the near-side moon.
    let ox=x-inward.x*1.5,oy=y-inward.y*1.5;
    if(isInside(ox,oy)){ox=x+dy*1.5;oy=y-dx*1.5;}
    samples.push({x:minX+(ix-pad)/scale,y:minY+(iy-pad)/scale,outX:minX+(ox-pad)/scale,outY:minY+(oy-pad)/scale});
  }
  return {minX,maxX,minY,maxY,diameter:diameter/scale,samples};
}

function limbHint(input:FrameInputs,eye:THREE.Vector3){
  const {camera,center,marsCenter,marsRadius,radius}=input;
  const right=new THREE.Vector3(1,0,0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
  function gap(at:THREE.Vector3){
    const moon=center.clone().sub(at).normalize(),mars=marsCenter.clone().sub(at);
    const distance=mars.length();if(distance<=marsRadius)return Infinity;
    return Math.abs(moon.angleTo(mars.normalize())-Math.asin(marsRadius/distance));
  }
  const left=gap(eye.clone().addScaledVector(right,-radius*.5)),r=gap(eye.clone().addScaledVector(right,radius*.5)),before=gap(eye);
  return Math.min(left,r)<before-1e-7
    ? (left<r?'왼쪽':'오른쪽')+'으로 기수를 돌려 짧게 전진한 뒤 데이모스를 다시 조준하세요. 줌만으로 겹침은 바뀌지 않아요.'
    : '기체를 화성 가장자리 쪽으로 옆 이동하세요. 줌만으로 겹침은 바뀌지 않아요.';
}

export function measureDeimosComposition(input:FrameInputs):DeimosAssessment{
  const {camera,model,ship,center,sun,mars,marsCenter,marsRadius,radius,width,height,mode,targetId,transitioning,clearance,relativeSpeed,precisionMaxSpeed,obstacles=[]}=input;
  if(mode!==1||transitioning)return fail('조종석 광학 시야로 돌아오세요.');
  if(targetId!=='deimos')return fail('데이모스를 비행 목표로 지정하세요.');
  if(![ship,center,sun,marsCenter,camera.position].every(finite)||![radius,width,height,clearance,relativeSpeed,precisionMaxSpeed,marsRadius].every(Number.isFinite)||radius<=0||width<=0||height<=0||marsRadius<=0||precisionMaxSpeed<=0)return fail('광학 위치와 거리를 확인하고 있어요.');
  if(clearance<=0||ship.distanceTo(center)<=radius)return fail('안전 경계 밖으로 물러나세요.');
  if(relativeSpeed>precisionMaxSpeed*DEIMOS_FRAME.maxSpeedFraction)return fail('데이모스와 속도를 맞추고 감속하세요.');
  if(!model||!visible(model.mesh))return fail('데이모스 모형을 준비해 주세요.');
  const {mesh,version}=model;
  mesh.updateWorldMatrix(true,false);camera.updateWorldMatrix(true,false);mars.updateWorldMatrix(true,false);
  const eye=camera.getWorldPosition(new THREE.Vector3());
  const ray=new THREE.Raycaster(),localRay=new THREE.Ray();
  const probeDirection=new THREE.Vector3(),ndc=new THREE.Vector2();
  const otherBodies=obstacles.filter(o=>o!==mesh&&o!==mars&&visible(o));
  for(const object of otherBodies)object.updateWorldMatrix(true,true);
  function setScreen(x:number,y:number){
    ndc.set(x/width*2-1,1-y/height*2);ray.setFromCamera(ndc,camera);ray.near=0;ray.far=Infinity;
  }
  function terrainHit(origin:THREE.Vector3,direction:THREE.Vector3){
    localRay.set(origin,direction).applyMatrix4(inverse);
    const hit=tree.rayIntersect(localRay) as false|{position:THREE.Vector3;triangle:THREE.Triangle};
    return hit?{point:mesh.localToWorld(hit.position.clone()),normal:hit.triangle.getNormal(new THREE.Vector3()).transformDirection(mesh.matrixWorld)}:null;
  }
  function marsHit(){return visible(mars)?ray.intersectObject(mars,false)[0]:undefined;}
  function foreground(distance:number){
    ray.far=Math.max(0,distance-radius*.0001);
    const blocked=ray.intersectObjects(otherBodies,true).some(hit=>visible(hit.object));
    ray.far=Infinity;return blocked;
  }
  // Fast center ray detects a body hiding the target before framing hints.
  const aim=center.clone().sub(eye);
  if(aim.lengthSq()>0){
    ray.set(eye,aim.clone().normalize());ray.near=0;ray.far=Infinity;
    const hit=marsHit();
    if((hit&&hit.distance<aim.length()-radius)||foreground(aim.length()-radius))return fail('화성 또는 다른 천체 뒤편 · 가림을 피해 접근하세요.');
  }
  if(!model.ready)return fail('데이모스에 가까이 접근해 근접 모형을 준비하세요.');
  // Reject tiny/far scenes and out-of-frame centers before expensive mesh rasterization.
  const projected=center.clone().project(camera);
  if(!finite(projected)||projected.z< -1||projected.z>1)return fail('데이모스를 조종석 시야에 넣으세요.');
  if(Math.abs(projected.x)>1||Math.abs(projected.y)>1)return fail('데이모스를 사진 중앙 방향으로 조준하세요.');
  const approximate=radius*height/(Math.max(radius,eye.distanceTo(center))*Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV()/2)))/Math.min(width,height);
  if(approximate<DEIMOS_FRAME.minFrame*.7)return fail('데이모스에 접근하거나 확대해 더 크게 보이게 하세요.');
  const outline=projectSilhouette(mesh,camera,width,height);
  if(!outline)return fail('데이모스 전체가 사진 틀에 들어오게 조준하세요.');
  const frameRatio=outline.diameter/Math.min(width,height);
  if(outline.minX<width*DEIMOS_FRAME.margin||outline.maxX>width*(1-DEIMOS_FRAME.margin)||outline.minY<height*DEIMOS_FRAME.margin||outline.maxY>height*(1-DEIMOS_FRAME.margin)||frameRatio>DEIMOS_FRAME.maxFrame)return fail('조금 뒤로 이동하거나 축소해 데이모스 전체를 담으세요.');
  if(frameRatio<DEIMOS_FRAME.minFrame)return fail('데이모스에 접근하거나 확대해 더 크게 보이게 하세요.');
  const inverse=mesh.matrixWorld.clone().invert(),tree=terrainTree(mesh.geometry);
  const samples=outline.samples.map(sample=>{
    setScreen(sample.x,sample.y);
    const moon=terrainHit(eye,ray.ray.direction);
    const marsBackground=marsHit();
    if(!moon)return {background:'occluded',lit:false};
    const distance=eye.distanceTo(moon.point);
    if((marsBackground&&marsBackground.distance<=distance)||foreground(distance))return {background:'occluded',lit:false};
    if(marsBackground){
      // Adjacent exterior point must be directly illuminated on the actual Mars mesh.
      setScreen(sample.outX,sample.outY);
      const near=marsHit();
      const normal=near?.face?.normal.clone().transformDirection(mars.matrixWorld);
      const lit=Boolean(near&&normal&&normal.dot(probeDirection.subVectors(sun,near.point).normalize())>0);
      return {background:'mars',lit};
    }
    probeDirection.subVectors(sun,moon.point).normalize();
    const direct=moon.normal.dot(probeDirection)>0;
    const sunProbe=moon.point.clone().addScaledVector(probeDirection,radius*4);
    const litHit=terrainHit(sunProbe,probeDirection.clone().negate());
    // Also exclude Mars casting a shadow over the moon.
    ray.set(moon.point,probeDirection);ray.near=radius*.0001;ray.far=moon.point.distanceTo(sun);
    const shadow=marsHit();
    const lit=direct&&Boolean(litHit&&litHit.point.distanceTo(moon.point)<radius*.012)&&!shadow;
    return {background:'space',lit};
  });
  const metrics={marsBackground:samples.filter(p=>p.background==='mars').length,spaceBackground:samples.filter(p=>p.background==='space').length,occluded:samples.filter(p=>p.background==='occluded').length,
    marsRun:longestCircularRun(samples.map(p=>p.background==='mars')),spaceRun:longestCircularRun(samples.map(p=>p.background==='space')),
    litMarsRun:longestCircularRun(samples.map(p=>p.background==='mars'&&p.lit)),litDeimosRun:longestCircularRun(samples.map(p=>p.background==='space'&&p.lit)),frameRatio};
  if(metrics.occluded)return fail('화성 또는 다른 천체의 가림을 피해 접근하세요.',metrics);
  if((metrics.marsRun>=DEIMOS_FRAME.minRun&&metrics.litMarsRun<DEIMOS_FRAME.minLitRun)||(metrics.spaceRun>=DEIMOS_FRAME.minRun&&metrics.litDeimosRun<DEIMOS_FRAME.minLitRun))
    return fail('햇빛이 닿는 화성 가장자리와 데이모스 표면이 보이는 쪽으로 이동하세요.',metrics);
  if(metrics.marsRun<DEIMOS_FRAME.minRun||metrics.spaceRun<DEIMOS_FRAME.minRun)return fail(limbHint(input,eye),metrics);
  return {reason:'화성 배경과 우주 배경 · 촬영할 수 있어요.',metrics,evidence:{...metrics,modelVersion:version,coordinateVersion:'deimos-local-v1',ruleVersion:DEIMOS_FRAME.version,mode:'continuous-flight',
    captureSize:[width,height],cameraFov:camera.fov,cameraQuaternion:camera.getWorldQuaternion(new THREE.Quaternion()).toArray(),
    projectionMatrix:camera.projectionMatrix.toArray(),modelMatrix:mesh.matrixWorld.toArray(),cameraLocal:vec(mesh.worldToLocal(eye.clone())),shipLocal:vec(mesh.worldToLocal(ship.clone())),
    marsLocal:vec(mesh.worldToLocal(marsCenter.clone())),marsCenter:vec(marsCenter),marsRadius,relativeSpeed}};
}

export async function captureDeimosFlight(options:DeimosCaptureOptions):Promise<{observation:Observation|null;reason:string}>{
  const failed=(reason:string)=>({observation:null,reason});
  try{
    const {renderer,scene,camera,ship,center,sun,radius,time,zoom=1}=options;
    if(renderer.getContext().isContextLost())return failed('WebGL 연결 복구 후 다시 촬영하세요.');
    const [width,height]=opticalCaptureSize(renderer);
    scene.updateMatrixWorld(true);
    const assessment=measureDeimosComposition({...options,width,height});
    const e=assessment.evidence;if(!e)return failed(assessment.reason);
    const record:Observation={id:crypto.randomUUID(),createdAt:new Date().toISOString(),bodyId:'deimos',featureId:'mars-limb',instrument:'optical',
      world:{bodyId:'deimos',featureId:'mars-limb',ship:vec(ship),camera:vec(camera.getWorldPosition(new THREE.Vector3())),center:vec(center),sun:vec(sun),surfaceDistance:options.clearance,radius,time,aimed:true,visible:true,available:true,mode:1,region:'mars-limb',viewKind:'flight'},
      settings:{...DEFAULT_SETTINGS,zoom:Number(zoom.toFixed(2))},
      measurement:{title:'화성 가장자리와 데이모스',kind:'education_model',summary:'앱 내 교육용 모형 촬영 · 데이모스 직접 비행 · 두 배경 관측',unit:'',labels:[],values:[],sourceIds:['deimos-nasa','deimos-pds','deimos-hirise'],scenario:DEIMOS_SCENARIO,quality:'valid',deimos:e,
        details:[{label:'화성 배경',value:e.marsBackground+'/32'},{label:'우주 배경',value:e.spaceBackground+'/32'},{label:'가려짐',value:e.occluded+'/32'},{label:'화성 낮 구간',value:String(e.litMarsRun)},{label:'위성 낮 구간',value:String(e.litDeimosRun)},{label:'지형',value:e.modelVersion},{label:'판정',value:e.ruleVersion}]},evidenceIds:[]};
    const pixels=captureOpticalPixels(options,width,height);if(!pixels)return failed('유효한 사진을 얻지 못했어요. 다시 촬영하세요.');
    const photo=await encodeOpticalPng(pixels,width,height);
    if(!photo?.size||renderer.getContext().isContextLost())return failed('광학 사진이 완성되지 않았어요. 다시 촬영하세요.');
    return {observation:{...record,photo},reason:'촬영됨 · 저장 전'};
  }catch{return failed('유효한 광학 사진을 얻지 못했어요. 다시 촬영하세요.');}
}
