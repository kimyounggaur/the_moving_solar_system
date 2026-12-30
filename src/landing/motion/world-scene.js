import * as THREE from 'three';
import { createShipModel } from '../../ship-model.js';
import { createShipThrusters } from '../../ship-thrusters.js';
import { fov } from '../landing-core.js';
import { frameHeight, impactCompression, samplePathFrame, smooth01 } from './path.js';
import { HULL_HEIGHT, keepAboveGround, makeCockpit, orientSite, portraitLens, makeOrbitPoseApplier, makePoseApplier, surfacePose, sunDirection } from './camera.js';
import { makeLandingRig, makeParachute, makeProbe } from './rig.js';
import { buildSurface, makeRemotePlume, makeSurfaceEffects } from './terrain.js';
import { makeCloudField, makeGlobe, makeSky } from './sky.js';

import { makeSurveyor, drapeGuide } from '../remaster/rig-gear.js';
import { makeProbeAssembly, makeEntryChute } from '../remaster/rig-entry.js';
import { makeGasClouds } from '../remaster/rig-clouds.js';
import { graphicsEnabled } from '../../graphics/config.js';
import { atmosphereProfile } from '../../graphics/atmosphere.js';
import { aboveTerrainSun } from '../../graphics/local-sun.js';
import { skyFlags } from '../../sky-to-space/config.js';
import { createEarthSkyAdapter } from './earth-sky.js';

const rad = THREE.MathUtils.degToRad;
const up = new THREE.Vector3(0,1,0);

// The near endpoint uses exactly the same metre-space camera and vessel
// dimensions as the next stage. Away from it, visual (not physical) vessel
// size lets students retain a readable view of both world and spacecraft.
export function orbitPose(camera, aspect, vessel, globeRadius, card, view, localEndpoint = surfacePose, sampleSurface = null) {
  const inbound = view.phase === 'approach', end = inbound ? (card.entryHeight ?? card.startHeight) : (view.departureHeight ?? 80);
  const {u,point}=view.pathFrame?.point?view.pathFrame:samplePathFrame(view,card);
  const angle=rad(card.latitude-point.latitude);
  const radius = 1+(globeRadius-1)*smooth01((u-.15)/.7);
  const R=radius+point.altitude;
  const actualLength=card.mode==='probe'?3.2:10;
  const blend=smooth01((u-.62)/.38);
  const lengthM=THREE.MathUtils.lerp(Math.max(actualLength,point.heightM*.08),actualLength,blend);
  const pitch=THREE.MathUtils.lerp(-Math.PI/2,Math.atan2(Math.cos(angle)-R,Math.abs(Math.sin(angle))),smooth01(u/.3))*(1-blend);
  if(sampleSurface&&card.mode==='dock'){
    const contact=sampleSurface(angle);
    // Distance along the real outward normal, rather than centre radius.
    vessel.position.copy(contact.point).addScaledVector(contact.normal,point.altitude);
    if (contact.basis) vessel.quaternion.copy(contact.basis);
    else vessel.quaternion.setFromUnitVectors(up,contact.normal);
    vessel.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),pitch));
  } else {
    vessel.position.set(0,R*Math.cos(angle),R*Math.sin(angle));
    vessel.rotation.set(angle+pitch,0,0);
  }
  vessel.scale.setScalar(lengthM/(actualLength*card.radius));
  const farPosition=new THREE.Vector3(0,.85*lengthM,3.2*lengthM);
  let farFocus=new THREE.Vector3(0,0,-3*lengthM);
  if(view.shot===1) {farPosition.set(0,.18*lengthM,-.45*lengthM);farFocus.set(0,-.25*lengthM,-3*lengthM);}
  if(view.shot===3) {farPosition.set(lengthM,1.2*lengthM,4.3*lengthM);}
  if(view.shot===4){
    const az=rad(view.yaw??135),el=rad(THREE.MathUtils.clamp(view.pitch??12,-10,75)),d=3.3*lengthM*(view.zoom??1);
    farPosition.set(Math.sin(az)*Math.cos(el)*d,Math.sin(el)*d,-Math.cos(az)*Math.cos(el)*d);
    farFocus.set(0,0,0);
  }
  if (view.remaster && card.mode==='probe' && [2,3,6].includes(view.shot??6)) {
    const joined=1-smooth01(((view.time??0)-2.6)/1.4);
    farPosition.lerp(new THREE.Vector3(.95*lengthM,.86*lengthM,4.3*lengthM),joined);
    farFocus.lerp(new THREE.Vector3(0,1.03*lengthM,0),joined);
  }
  const farQ=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(farPosition,farFocus,up));
  const endpointView={...view,phase:inbound?'descent':'takeoff',time:inbound?0:5,power:0,height:end,visualHeight:end,parachute:false};
  const near=localEndpoint(endpointView,card,aspect);
  const nearOffset=near.position.clone().sub(new THREE.Vector3(0,end,0));
  // Blend in a common vessel frame. At intermediate distances the
  // illustrative ship scale can still be thousands of times the SI scale.
  if (view.remaster) nearOffset.multiplyScalar(lengthM/actualLength);
  camera.position.copy(farPosition).lerp(nearOffset,blend).multiplyScalar(1/card.radius)
    .applyQuaternion(vessel.quaternion).add(vessel.position);
  camera.quaternion.copy(farQ.slerp(near.quaternion,blend)).premultiply(vessel.quaternion);
  camera.near=Math.max(.055/card.radius,lengthM/card.radius*.005);
  camera.far=8;
  camera.fov=THREE.MathUtils.lerp(fov(aspect),near.fov,blend);
  camera.aspect=aspect;
  camera.updateProjectionMatrix();
  return {u,point};
}

function world(card,orbital=false) {
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(!orbital&&card.atmosphere?card.atmosphere.sky.horizon:0x04060c);
  const sun=new THREE.DirectionalLight(0xfff0dc,orbital?3.0:4.15);
  sun.position.copy(sunDirection(card));
  scene.add(sun,new THREE.HemisphereLight(0xe2edff,0x8a7660,orbital?.5:.8));
  return scene;
}

function guide(world,ground) {
  const group=new THREE.Group();group.name='landing pad guide';world.add(group);
  const mat=new THREE.MeshBasicMaterial({color:0xffd381,side:THREE.DoubleSide,transparent:true,opacity:.85,depthWrite:false,toneMapped:false});
  for(let i=0;i<4;i++){
    const arc=new THREE.Mesh(new THREE.RingGeometry(6.2,6.37,24,1,rad(i*90+6),rad(78)),mat);
    arc.rotation.x=-Math.PI/2;arc.position.y=.027;group.add(arc);
  }
  drapeGuide(group,ground);
  const geo=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,.07,0),new THREE.Vector3(0,1,0)]);
  const tether=new THREE.Line(geo,new THREE.LineDashedMaterial({color:0xffcc68,dashSize:1,gapSize:.5,transparent:true,opacity:.8}));tether.computeLineDistances();tether.frustumCulled=false;
  group.add(tether);
  return view=>{
    group.visible=['descent','touchdown'].includes(view.phase);
    mat.opacity=view.phase==='touchdown'?.85*(1-smooth01((view.time??0)/1.1)):.85;
    tether.visible=view.phase==='descent'&&frameHeight(view)>.5;
    tether.scale.y=frameHeight(view);
  };
}
const materials=(m)=>Array.isArray(m)?m:m?[m]:[];

// Ownership does not include external flight-renderer textures, geometry or
// materials. All generated and per-scene resources are collected only once.
export function createWorldLandingScene({renderer,card,ship,moonMap,earthMap,bodyGeometry,mobile=false,remaster}) {
  const probe=card.mode==='probe';
  const heading=THREE.MathUtils.radToDeg(remaster?.ground?.headingRad??0);
  if (heading) {
    card={...card,sunAzimuth:card.sunAzimuth-heading,
      skyBody:card.skyBody && {...card.skyBody,azimuth:card.skyBody.azimuth-heading}};
  }
  const surface=world(card), orbit=world(card,true), camera=new THREE.PerspectiveCamera();
  const borrowed=new Set();
  ship?.traverse(object=>{
    if(object.geometry)borrowed.add(object.geometry);
    materials(object.material).forEach(m=>borrowed.add(m));
  });
  const vessel=new THREE.Group();vessel.name=probe?'Atmospheric probe vessel':'landing vessel';surface.add(vessel);
  const body=new THREE.Group();body.name='vessel body';vessel.add(body);
  let rig,probeRig;
  if (remaster && probe) probeRig=makeProbeAssembly(vessel,body,ship,remaster);
  else if (remaster) rig=makeSurveyor(vessel,body,card,ship,remaster);
  else if(probe) {
    body.add(makeProbe());
    body.position.y=1.7;
  } else{
    body.scale.setScalar(10);
    body.add(ship?ship.clone():createShipModel());
    body.position.y=HULL_HEIGHT;
  }
  if (!probe && !remaster) rig=makeLandingRig(vessel,card);
  const cockpit=remaster && !probe && makeCockpit(surface,camera,remaster);
  let terrain,effects,updateGuide=()=>{},updatePlume=()=>{};
  if(!probe){
    terrain=buildSurface(surface,card,mobile,remaster);
    terrain.stones.name='terrain rocks';
    effects=makeSurfaceEffects(surface,vessel,card,sunDirection(card),terrain.heightAt,mobile,remaster);
    updateGuide=guide(surface,remaster?.ground);
    updatePlume=makeRemotePlume(surface,card,mobile,terrain.heightAt,remaster);
  }
  const canopy=card.atmosphere?(remaster?makeEntryChute(vessel,body,remaster):makeParachute(vessel)):null;
  const thrusters=remaster?rig?.engines:!probe?createShipThrusters({ship:body}):null;
  if (!remaster) thrusters?.setPortsVisible(!ship);
  const cloud=probe && (remaster || graphicsEnabled('cloudFlow',card.id)) ? makeGasClouds(surface,card.id,mobile) :
    card.atmosphere?makeCloudField(surface,card,mobile):null;
  if(card.atmosphere){
    const density=card.atmosphere.sky.fogDensity??.001;
    const factor=graphicsEnabled('scattering',card.id)?atmosphereProfile(card.id).fogMultiplier:1;
    surface.fog=new THREE.FogExp2(card.atmosphere.sky.horizon,Math.min(probe?.007:.008,Math.max(.0003,density))*factor);
  }
  const localSky=makeSky(card,earthMap,false,mobile), orbitSky=makeSky(card,earthMap,true,mobile);
  // Light the distant visual independently of its large camera-centred
  // transform; no texture for Mars/Jupiter is borrowed from the wrong body.
  surface.add(localSky.dome);orbit.add(orbitSky.dome);
  const globe=makeGlobe(card,moonMap,bodyGeometry,mobile,remaster);
  orientSite(globe.globe,card,remaster?.ground);
  orbit.add(globe.group);
  // The same terrain (not another random seed) is visible during the last
  // part of the orbit. Reparent it with its metre-to-radius transform.
  const patch=new THREE.Group();patch.name='near approach terrain';orbit.add(patch);
  patch.position.set(0,globe.contactY,0);
  if(card.mode==='dock') {
    const contact=globe.sampleSurface(0);
    if (contact.basis) patch.quaternion.copy(contact.basis);
    else patch.quaternion.setFromUnitVectors(up,contact.normal);
  }
  patch.scale.setScalar(1/card.radius);
  const horizon=card.atmosphere?new THREE.Color(card.atmosphere.sky.horizon):null;
  const spaceColor=new THREE.Color(0x04060c);
  const orbitalFog=horizon?new THREE.FogExp2(horizon,0):null;
  let earthSky = null;
  if(card.id==='earth'&&skyFlags.mainEarth){
    try {earthSky=createEarthSkyAdapter({card,localSky,orbitSky,surface,orbit});}
    catch(error){console.warn('지구 대기 표현을 기본 장면으로 복원',error);}
  }
  let mothership;
  if(probe && !remaster){
    mothership=new THREE.Group();mothership.name='mothership releasing probe';
    const hull=ship?ship.clone():createShipModel();hull.scale.setScalar(10);mothership.add(hull);orbit.add(mothership);
  }
  const applyPose=makePoseApplier(), applyOrbitPose=makeOrbitPoseApplier();
  const scratch=new THREE.Vector3(), target=new THREE.Vector3(0,globe.contactY,0), blank=new THREE.Vector3();
  let sceneTime=0;
  function render(input){
    sceneTime+=Math.max(0,Math.min(.05,input.dt??0));
    const view={...input,sceneTime,remaster,downCamera:probeRig?.downCamera};
    if (heading && view.phase==='surface') view.yaw=(view.yaw??285)-heading;
    const flying=['approach','departure'].includes(view.phase), active=flying?orbit:surface;
    if(vessel.parent!==active)active.add(vessel);
    const canvas=renderer.domElement,width=canvas.clientWidth||canvas.width||1,height=canvas.clientHeight||canvas.height||1,aspect=width/height;
    const sky=flying?orbitSky:localSky;
    let info;
    const elapsed=view.reduced?0:(view.time??0)*1000;
    if(flying){
      body.position.y=probe?1.7:HULL_HEIGHT;
      info=orbitPose(camera,aspect,vessel,globe.contactY,card,view,surfacePose,globe.sampleSurface);
      applyOrbitPose(camera,vessel,view);
      globe.updateMarker?.(camera);
      if(terrain){
        if(terrain.group.parent!==patch)patch.add(terrain.group);
        terrain.group.visible=info.point.distanceKm<3;
        if (remaster) globe.group.visible=info.point.distanceKm>1 || info.point.heightM>3000;
      }
      if(cloud){
        if(cloud.group.parent!==patch)patch.add(cloud.group);
        cloud.group.visible=info.point.distanceKm<6||info.u>.97;
        cloud.update({...view,height:info.point.heightM,visualHeight:info.point.heightM});
        if (probeRig) cloud.group.position.z=vessel.position.z*card.radius;
        const atmosphere=1-smooth01((info.point.heightM-(card.entryHeight??card.startHeight))/Math.max(1400,card.entryHeight??0));
        orbit.background.copy(spaceColor).lerp(horizon,atmosphere);
        orbit.fog=orbitalFog;
        orbitalFog.density=surface.fog.density*card.radius*atmosphere;
        orbitSky.stars.visible=atmosphere<.4;
        orbitSky.setAtmosphere(atmosphere);
        if (remaster && probe) globe.group.visible=atmosphere<.92;
      }
      // A distinct capsule detaches from the carrier during the early
      // approach. It alone continues into the atmospheric model.
      if(mothership){
        const u=info.u,scale=vessel.scale.x;
        mothership.visible=u<.60;
        mothership.scale.setScalar(scale);
        const separation=smooth01((u-.12)/.35);
        mothership.position.set(-1.4-18*separation,4+12*separation,5+8*separation)
          .multiplyScalar(scale).applyQuaternion(vessel.quaternion).add(vessel.position);
        mothership.quaternion.copy(vessel.quaternion);
      }
      thrusters?.update(elapsed,{forward:view.phase==='departure'?.75:.6});
    }else{
      if(terrain&&terrain.group.parent!==surface){surface.add(terrain.group);terrain.group.visible=true;}
      if(cloud&&cloud.group.parent!==surface){surface.add(cloud.group);cloud.group.position.z=0;cloud.group.visible=true;}
      vessel.position.set(0,frameHeight(view),0);vessel.quaternion.identity();vessel.scale.setScalar(1);
      body.position.y=(probe?1.7:HULL_HEIGHT)-(probe?0:impactCompression(view,card));
      if (remaster && rig) {
        rig.update(view);
        view.device=rig.legs[2].shoe;
      }
      const pose=surfacePose(view,card,aspect);
      if(terrain)pose.position.y=Math.max(pose.position.y,terrain.heightAt(pose.position.x,pose.position.z)+.25);
      applyPose(camera,pose,view,aspect);
      keepAboveGround(camera,remaster?.ground);
      const flyingBurn=['descent','takeoff'].includes(view.phase)&&!view.motion;
      const power=flyingBurn?(view.power??0):0;
      const thrust=card.mode==='dock'?-(view.dockCommand??0)*power:card.thrust>0?power:0;
      thrusters?.update(elapsed,{lift:thrust});
      updateGuide(view);updatePlume(view);cloud?.update(view);
    }
    if (flying || !remaster) rig?.update(view);
    portraitLens(camera,view,height);
    rig?.detail?.(camera,height,view);
    probeRig?.update(view);
    canopy?.update(view);
    if (cockpit) cockpit.update(view,aspect);
    if(!flying)effects?.update(view);
    if(!flying&&terrain&&graphicsEnabled('sunVisibility',card.id)){
      const sun=localSky.solar;
      // Keep the Titan scattering policy; terrain depth still clips partial
      // disks while this rejects a fully hidden source behind a local ridge.
      if(card.id!=='titan'||!graphicsEnabled('scattering',card.id))
        sun.visible=aboveTerrainSun(camera.position,sun.position,terrain.heightAt,sun.geometry.parameters.radius,120)>.001;
    }
    sky.dome.position.copy(camera.position);sky.dome.scale.setScalar(flying?5:40000);
    camera.updateMatrixWorld(true);
    active.updateMatrixWorld(true);
    if(earthSky){
      const oldCheck=renderer.debug.checkShaderErrors, oldError=renderer.debug.onShaderError;
      try{
        earthSky.update({flying,sky,heightM:flying?info.point.heightM:frameHeight(view),camera,active});
        renderer.debug.checkShaderErrors=true;
        renderer.debug.onShaderError=()=>{throw new Error('Earth sky shader unavailable');};
        renderer.render(active,camera);
      }catch(error){
        earthSky.dispose();earthSky=null;
        console.warn('지구 하늘 기본 표현으로 계속',error);
        renderer.render(active,camera);
      }finally{renderer.debug.checkShaderErrors=oldCheck;renderer.debug.onShaderError=oldError;}
    }else renderer.render(active,camera);
    const center={x:width*.5,y:height*.5,visible:true};
    function project(pos){
      scratch.copy(pos).applyMatrix4(camera.matrixWorldInverse);
      const behind=scratch.z>=0;
      if(behind)scratch.z=-Math.max(.000001,Math.hypot(scratch.x,scratch.y)*.12);
      scratch.applyMatrix4(camera.projectionMatrix);
      const x=Number.isFinite(scratch.x)?scratch.x:0,y=Number.isFinite(scratch.y)?scratch.y:0;
      return {x:width*(.5+.5*x),y:height*(.5-.5*y),visible:!behind&&Math.abs(x)<=1&&Math.abs(y)<=1};
    }
    const site=project(flying?target:blank);
    if(flying){
      const axis=card.mode==='dock'?globe.sampleSurface(0).normal:up;
      if(new THREE.Vector3().subVectors(camera.position,target).dot(axis)<=0)site.visible=false;
    }
    return {earth:sky.feature?project(sky.feature.getWorldPosition(new THREE.Vector3())):center,
      sun:sky.solar.visible?project(sky.solar.getWorldPosition(new THREE.Vector3())):{...center,visible:false},earthRing:center,site};
  }
  let disposed=false;
  return {render,ready:Promise.resolve(),cloudSnapshot:()=>cloud?.cloudSnapshot?.(),dispose(){
    if(disposed)return;disposed=true;
    earthSky?.dispose();
    if (cockpit) cockpit.dispose();
    effects?.dispose();thrusters?.dispose();cloud?.dispose();globe.dispose();
    remaster?.borrowed?.forEach(resource=>borrowed.add(resource));
    const owned=new Set();
    for(const scene of [surface,orbit])scene.traverse(object=>{
      if(object.geometry&&!borrowed.has(object.geometry))owned.add(object.geometry);
      for(const material of materials(object.material))if(!borrowed.has(material))owned.add(material);
      if(object.isInstancedMesh)owned.add(object);
    });
    owned.forEach(resource=>resource.dispose());
  }};
}
