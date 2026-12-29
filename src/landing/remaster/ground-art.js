import * as T from 'three';
import { mulberry32 } from '../../surface/core/random.ts';
import { rockAsset, groundTone } from './ground-relief.js';
import { makeSurveyor } from './rig-gear.js';
import { attachGroundShadow } from './ground-shadow.js';
import { sunDirection } from '../motion/camera.js';
import { graphicsEnabled } from '../../graphics/config.js';
import { attachSurfaceDetail,attachSurfaceOcclusion } from '../../graphics/surface.js';
import { gradeMaterial } from '../../graphics/grade.js';
import { siteTransform } from './site-solver.js';

const UP=new T.Vector3(0,1,0);
const TAU=2*Math.PI;

// A small tiled albedo map is filtered by mip levels. Its seed is independent
// of rock selection, contact geometry and particle density.
function grainMap(seed,mobile) {
  const random=mulberry32(seed^0x61b92d), n=mobile?128:256;
  const data=new Uint8Array(n*n*4);
  for (let i=0;i<n*n;i++) {
    const v=241-45*random()**3+13*random()-36*random()**11;
    data.set([v,v,v,255],i*4);
  }
  const map=new T.DataTexture(data,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

function groundMesh(terrain,palette,mobile) {
  const {bodyId,seed}=terrain.remasterSnapshot;
  const {position,index}=terrain.remasterField;
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(position,3));
  g.setIndex(new T.BufferAttribute(index,1));
  g.computeVertexNormals();
  const base=new T.Color(palette.base),dark=new T.Color(palette.dark),light=new T.Color(palette.light);
  const tint=new T.Color(), rgb=new Float32Array(position.length), uv=new Float32Array(position.length/3*2);
  const random=mulberry32(seed^0x168a30);
  for(let i=0;i<position.length;i+=3) {
    const x=position[i], z=position[i+2];
    const strata=.094*Math.sin(x*.26+z*.37)*Math.sin(z*.071-x*.12);
    const tone=groundTone(bodyId,x,z)+strata+.21*(random()-.5);
    tint.copy(base).lerp(tone<0?dark:light,Math.min(1,Math.abs(tone))).toArray(rgb,i);
    uv[i/3*2]=x*.61; uv[i/3*2+1]=z*.61;
  }
  g.setAttribute('color',new T.BufferAttribute(rgb,3));
  g.setAttribute('uv',new T.BufferAttribute(uv,2));
  const map=grainMap(seed,mobile);
  const material=new T.MeshStandardMaterial({map,vertexColors:true,roughness:bodyId==='europa' ? .76 : .94});
  material.addEventListener('dispose',()=>map.dispose());
  const mesh=new T.Mesh(g,material);
  mesh.name='terrain';
  if(graphicsEnabled('surfaceDetail',bodyId)) attachSurfaceDetail(mesh,{bodyId,seed,mobile});
  if(graphicsEnabled('contactShade',bodyId)){
    const {anchor}=terrain.remasterSnapshot;
    // Only nearby physical stones receive occlusion; no decoration changes
    // the terrain hazard circles or consumes an extra draw call.
    const rocks=terrain.rocks.filter(r=>!r.landmark&&r.r>=.15&&Math.hypot(r.x-anchor.x,r.z-anchor.z)<18)
      .sort((a,b)=>Math.hypot(a.x-anchor.x,a.z-anchor.z)-Math.hypot(b.x-anchor.x,b.z-anchor.z))
      .slice(0,mobile?3:6)
      .map(r=>({...r,slope:1-Math.abs(terrain.normal(r.x,r.z)[1])}));
    mesh.userData.updateRoverShade=attachSurfaceOcclusion(mesh,rocks,mobile);
  }
  return mesh;
}

export function decorationBudget(bodyId,mobile,qualityLevel=0){
  const count=mobile?(bodyId==='mars'?80:175):460;
  return qualityLevel>=1?Math.floor(count/2):count;
}

function addRocks(root,terrain,palette,part,mobile,qualityLevel=0) {
  const {seed,bodyId,anchor}=terrain.remasterSnapshot;
  const asset=rockAsset(bodyId), bundle=part(asset), shapes=[];
  bundle?.traverse(n=>{if (n.isMesh && /^Rock\d+$/.test(n.name)) shapes.push(n);});
  const random=mulberry32(seed^0x3dd89), chunks=shapes.map(()=>[]);
  const plain=[];
  // Preserve every collision body, including distant boulders. Cosmetic
  // gravel is drawn separately and never consumes the boulder PRNG.
  const rocks=terrain.rocks.filter(r=>!r.landmark);
  for (let i=0;i<rocks.length;i++) {
    const b=rocks[i];
    const list=shapes.length?chunks[i%shapes.length]:plain;
    list.push({...b,yaw:i===0?0:random()*TAU});
  }
  const scatter=mulberry32(seed^0x15ec1);
  const count=decorationBudget(bodyId,mobile,graphicsEnabled('surfaceDetail',bodyId)?qualityLevel:0);
  for (let i=0;i<count;i++) {
    const a=scatter()*TAU,d=6.3+scatter()**2*54;
    const x=anchor.x+d*Math.cos(a), z=anchor.z+d*Math.sin(a);
    plain.push({x,z,r:.024+scatter()**3*(bodyId==='titan' ? .19 : .115),yaw:scatter()*TAU});
  }
  const dummy=new T.Object3D(), normal=new T.Vector3(), color=new T.Color();
  const dark=new T.Color(palette.dark), light=new T.Color(palette.light);
  const yaw=new T.Quaternion();
  function batches(src,list) {
    if (!list.length) return;
    const mesh=new T.InstancedMesh(src?.geometry??new T.IcosahedronGeometry(1,0),
      src?.material??new T.MeshLambertMaterial({flatShading:true}),list.length);
    mesh.name=src?asset+' '+src.name:'surface gravel';
    if (src) mesh.onBeforeRender=src.onBeforeRender;
    for(let i=0;i<list.length;i++) {
      const b=list[i], variation=.5+.5*Math.cos(89*b.x+31*b.z);
      dummy.position.set(b.x,terrain.height(b.x,b.z)+(src?0:b.r*.12),b.z);
      normal.fromArray(terrain.normal(b.x,b.z));
      dummy.quaternion.setFromUnitVectors(UP,normal).multiply(yaw.setFromAxisAngle(UP,b.yaw));
      dummy.scale.set(b.r,b.r*(src ? .95 : .34+variation*.33),b.r*(src?1:.72+variation*.21));
      dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
      if (!src) mesh.setColorAt(i,color.copy(dark).lerp(light,.08+.63*variation));
    }
    root.add(mesh);
  }
  shapes.forEach((shape,i)=>batches(shape,chunks[i]));
  batches(null,plain);
}

function addLandmarks(root,terrain,part) {
  const {landmarks,bodyId}=terrain.remasterSnapshot;
  let vent=null;
  for(const mark of landmarks) {
    if (mark.asset===rockAsset(bodyId) && mark.scale<=2) continue;
    const model=part(mark.asset);
    if (!model) continue;
    model.traverse(n=>{if (/^Rock\d+$/.test(n.name)) n.visible=false;});
    model.position.set(mark.x,terrain.height(mark.x,mark.z),mark.z);
    model.rotation.y=mark.yaw;
    model.scale.setScalar(mark.scale);
    model.name=mark.id;
    root.add(model);
    vent??=model.getObjectByName(bodyId==='io'?'Vent':'JetOrigin');
  }
  return vent;
}

function drawMap(terrain,palette,part,mobile,qualityLevel=0) {
  const map=new T.Group();
  map.name='site '+terrain.remasterSnapshot.siteId;
  const mesh=groundMesh(terrain,palette,mobile), stones=new T.Group();
  map.add(mesh,stones);
  addRocks(stones,terrain,palette,part,mobile,qualityLevel);
  const vent=addLandmarks(map,terrain,part);
  return {map,mesh,vent,stones};
}

export function drawLandingGround(world,card,mobile,remaster) {
  const {ground,part}=remaster;
  const {map,mesh,vent,stones}=drawMap(ground.terrain,card.ground,part,mobile,remaster.graphicsQualityLevel);
  const origin=ground.toLocal(0,0);
  map.rotation.y=ground.headingRad;
  map.position.set(origin.x,-ground.datumY,origin.z);
  const group=new T.Group();
  group.name='terrain patch '+card.id;
  group.add(map);
  // Resolve the actual GLB socket before the patch is parented into either
  // the orbit or local scene, so the returned position is in vessel metres.
  const plume=vent?.getWorldPosition(new T.Vector3());
  ground.plume=plume;
  ground.updateShadow=attachGroundShadow(mesh,ground,ground.anchor,ground.headingRad,sunDirection(card),
    {enhanced:graphicsEnabled('contactShade',card.id)});
  gradeMaterial(mesh.material,card.id,true,!mobile&&remaster.graphicsQualityLevel===0);
  world.add(group);
  return {group,mesh,plume,stones,heightAt:ground.height};
}

export function drawExpeditionGround(scene,terrain,palette,mobile) {
  const part=terrain.remasterPart??(()=>null);
  const {map,mesh}=drawMap(terrain,palette,part,mobile);
  scene.add(map);
  const ground=terrain.remasterPose;
  const {bodyId:id,anchor,headingRad}=terrain.remasterSnapshot;
  if (!ground || !terrain.exitPose) {
    gradeMaterial(mesh.material,id);
    return;
  }
  const dock=id==='phobos'||id==='deimos';
  const sun=terrain.remasterSun;
  if(sun) {
    const enhanced=graphicsEnabled('contactShade',id);
    const sampler=siteTransform(anchor,headingRad).localSampler(terrain.height);
    const local={...ground,height:(x,z)=>sampler(x,z)-ground.datumY};
    const light=enhanced?{...sun,sunAzimuth:sun.sunAzimuth-T.MathUtils.radToDeg(headingRad)}:sun;
    attachGroundShadow(mesh,local,anchor,headingRad,sunDirection(light),{enhanced})(0,0,true);
  }
  gradeMaterial(mesh.material,id);
  const vessel=new T.Group(), body=new T.Group();
  vessel.name='landed surveyor';
  vessel.add(body);
  const rig=makeSurveyor(vessel,body,{id,mode:dock?'dock':'retro',thrust:id==='titan'?0:1},null,
    {ground,mobile,part},true);
  rig.update({phase:'surface',time:0,height:0,locked:dock,lock01:dock?1:0});
  vessel.position.set(anchor.x,ground.datumY,anchor.z);
  vessel.rotation.y=-headingRad;
  map.add(vessel);
}
