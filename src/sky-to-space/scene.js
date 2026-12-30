import * as THREE from 'three';
import {createWorld} from './render/world.js';
import {createLessonVehicle} from './render/vehicle.js';
import {createLessonFlare} from './render/optics.js';

const UP=new THREE.Vector3(0,1,0);
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,Number.isFinite(x)?x:a));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const rads=THREE.MathUtils.degToRad;

export function lessonViewLayout(hM,aspect,x=0) {
  const h=Math.max(0,hM)/1000, portrait=aspect<1;
  const dip=Math.acos(6371/(6371+h));
  const tilt=-3.6+1.6*smooth(0,12,h)+5.4*smooth(25,400,h);
  const travel=.70-.42*smooth(12,17,h)+.42*smooth(24,35,h);
  return {
    fov:portrait?56:46, pitchRad:-dip+rads(tilt),
    xNdc:travel*clamp(x,-1,1),
    yNdc:-.18-.03*smooth(0,20,h),
    roll:rads(13+60*(1-smooth(.85,1.35,aspect)))
  };
}

function sceneDisposables() {
  const geometry=new Set(),materials=new Set();
  return {
    geo:g=>{geometry.add(g);return g;},
    mat:m=>{materials.add(m);return m;},
    dispose(){geometry.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());geometry.clear();materials.clear();}
  };
}
function makeLaunchDeck(resources,mobile) {
  const group=new THREE.Group();
  group.name='Imaginary offshore launch platform';
  const dark=resources.mat(new THREE.MeshStandardMaterial({color:0x3F5561,metalness:.18,roughness:.74}));
  const side=resources.mat(new THREE.MeshStandardMaterial({color:0x697B85,metalness:.15,roughness:.72}));
  const stripe=resources.mat(new THREE.MeshBasicMaterial({color:0xE2BC7B,toneMapped:true}));
  group.add(new THREE.Mesh(resources.geo(new THREE.CylinderGeometry(7.6,7.6,1.2,8)),[side,dark,dark]));
  const guide=new THREE.Mesh(resources.geo(new THREE.RingGeometry(4.7,4.96,32)),stripe);
  guide.rotation.x=-Math.PI*.5; guide.position.y=.61; group.add(guide);
  const panel=resources.geo(new THREE.BoxGeometry(.8,.35,3));
  for (let i=0;i<8;i++) {
    if(mobile&&i%2)continue;
    const a=Math.PI*.25*i;
    const g=new THREE.Mesh(panel,side);
    g.position.set(6.2*Math.sin(a),.78,6.2*Math.cos(a));g.rotation.y=a;group.add(g);
  }
  return group;
}
function makeMarkers(resources,mobile) {
  const group=new THREE.Group();group.name='Educational navigation symbols';
  const ring=new THREE.Group();
  const g=resources.geo(new THREE.TorusGeometry(3,.11,mobile?6:10,mobile?28:48));
  const neon=resources.mat(new THREE.MeshBasicMaterial({color:0x6DE7DF,toneMapped:true,transparent:true,opacity:.82,depthWrite:false}));
  const dark=resources.mat(new THREE.MeshBasicMaterial({color:0x2A7D88,toneMapped:true,transparent:true,opacity:.52,depthWrite:false}));
  ring.add(new THREE.Mesh(g,neon));
  const rim=new THREE.Mesh(g,dark);rim.scale.setScalar(1.12);ring.add(rim);
  const chevron=resources.geo(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-.4,-.18,.05),new THREE.Vector3(0,.4,.05),new THREE.Vector3(.4,-.18,.05)
  ]));
  const chevronMat=resources.mat(new THREE.LineBasicMaterial({color:0xB5F8F2,transparent:true,opacity:.92,depthWrite:false}));
  for(let i=0;i<3;i++){
    const c=new THREE.Line(chevron,chevronMat);
    c.position.set(0,-3.45-i*.47,.05);ring.add(c);
  }
  const storm=new THREE.Group(), stormMat=resources.mat(new THREE.MeshStandardMaterial({color:0x5C687C,roughness:.96,transparent:true,opacity:.79,depthWrite:false}));
  const puff=resources.geo(new THREE.SphereGeometry(1,mobile?8:12,mobile?6:8));
  for(const [x,y,z,s] of [[-1.3,0,0,1],[.2,.35,0,1.5],[1.6,-.1,.1,1.05],[.5,-.6,.3,.9]]){
    const m=new THREE.Mesh(puff,stormMat);m.position.set(x,y,z);m.scale.set(s,s*.76,s*.8);storm.add(m);
  }
  const meteor=new THREE.Group();
  const stoneMat=resources.mat(new THREE.MeshStandardMaterial({color:0x9B7464,roughness:.94,flatShading:true}));
  meteor.add(new THREE.Mesh(resources.geo(new THREE.IcosahedronGeometry(1.35,1)),stoneMat));
  const tail=new THREE.Mesh(resources.geo(new THREE.ConeGeometry(.83,3.3,8,1,true)),resources.mat(new THREE.MeshBasicMaterial({color:0xF5AF77,transparent:true,opacity:.44,depthWrite:false,side:THREE.DoubleSide})));
  tail.position.set(-1.6,1.5,0);tail.rotation.z=rads(41);meteor.add(tail);
  const warning=new THREE.LineLoop(resources.geo(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-2.9,-2.4,.4),new THREE.Vector3(0,2.7,.4),new THREE.Vector3(2.9,-2.4,.4)
  ])),resources.mat(new THREE.LineBasicMaterial({color:0xFFC98C,transparent:true,opacity:.95,depthWrite:false})));
  group.add(ring,storm,meteor,warning);
  return {group, update(marker,layout,aspect){
    group.visible=!!marker;
    if(!marker)return;
    const kind=marker.type??marker.kind, isRing=kind==='ring';
    ring.visible=isRing;storm.visible=kind==='cloud'||kind==='storm';meteor.visible=kind==='meteor';
    warning.visible=!isRing;
    const dist=clamp(Number.isFinite(marker.secondsAhead)?marker.secondsAhead/2.5:marker.distance01);
    const z=48+50*dist, planeHeight=z*Math.tan(rads(layout.fov)*.5);
    const span=.70-.42*smooth(12,17,layout.hKm??0)+.42*smooth(24,35,layout.hKm??0);
    group.position.set(clamp(marker.x,-1,1)*span*planeHeight*aspect,
      (layout.yNdc+.45*dist)*planeHeight,-z);
    group.scale.setScalar(Math.max(.20,.045*planeHeight*(1-.40*dist)));
  }};
}

export function createAscentScene({renderer,ship=null,mobile=false,reduced=false}={}) {
  if(!renderer)throw new Error('A WebGL renderer is required for the sky lesson.');
  const world=createWorld(renderer);
  const scene=new THREE.Scene();
  const cam=new THREE.PerspectiveCamera(56,1,.05,1000);
  const viewGroup=new THREE.Group();scene.add(viewGroup);
  const vehicle=createLessonVehicle(ship,{mobile});viewGroup.add(vehicle.object);
  const optics=createLessonFlare(renderer),resources=sceneDisposables();
  const pad=makeLaunchDeck(resources,mobile),markers=makeMarkers(resources,mobile);
  viewGroup.add(pad,markers.group);
  const ambient=new THREE.HemisphereLight('#CCDCEF','#6E7189',1.65);
  const sunLight=new THREE.DirectionalLight('#FFE0BD',1.9);
  const fill=new THREE.DirectionalLight('#BED8FC',.82);fill.position.set(2,3,5);
  scene.add(ambient,sunLight,fill);
  const yawDir=new THREE.Vector3(),sun=new THREE.Vector3(),look=new THREE.Vector3();
  const coldSun=new THREE.Color('#E6EFFF');
  const oldViewport=new THREE.Vector4(),oldScissor=new THREE.Vector4();
  const originalSize=new THREE.Vector2();renderer.getSize(originalSize);
  const originalDpr=renderer.getPixelRatio(), originalExposure=renderer.toneMappingExposure;
  let cssWidth=originalSize.x||1,cssHeight=originalSize.y||1,currentDpr=originalDpr;
  let disposed=false, stats={}, layout;

  function resize(w,h,dpr=currentDpr){
    if(disposed)return;
    w=Math.max(1,Math.round(w||1));h=Math.max(1,Math.round(h||1));
    dpr=clamp(dpr,.4,2);
    if(w!==cssWidth||h!==cssHeight||dpr!==currentDpr) {
      cssWidth=w;cssHeight=h;currentDpr=dpr;
      if(renderer.getPixelRatio()!==dpr)renderer.setPixelRatio(dpr);
      renderer.setSize(w,h,false);
      world.resize?.(Math.round(w*dpr),Math.round(h*dpr));
    }
  }
  function render(input){
    if(disposed)return;
    if(renderer.getContext().isContextLost())throw new Error('Sky lesson WebGL context lost');
    const hM=Math.max(0,input.hM||0), reducedMotion=input.reducedMotion||reduced;
    const effects=input.effects;
    const exp=(effects?.has('E11')??true)&&!reducedMotion?clamp(input.exposureEV??0,-.35,.75):0;
    const frame={...input,hM,exposureEV:exp,reducedMotion};
    const aspect=cssWidth/cssHeight;
    layout={...lessonViewLayout(hM,aspect,input.x),hKm:hM/1000};
    cam.aspect=aspect;cam.fov=layout.fov;cam.updateProjectionMatrix();
    if(frame.sunDirLocal?.isVector3)sun.copy(frame.sunDirLocal);
    else if(Array.isArray(frame.sunDirLocal)||ArrayBuffer.isView(frame.sunDirLocal))sun.fromArray(frame.sunDirLocal);
    else sun.set(0,-.08,-1);
    if(sun.lengthSq()<.001)sun.set(0,0,-1);
    sun.normalize();
    yawDir.copy(sun);yawDir.y=0;
    if(yawDir.lengthSq()<.001)yawDir.set(0,0,-1);else yawDir.normalize();
    // Camera points to the right of the Sun at every aspect.
    yawDir.applyAxisAngle(UP,-Math.atan(.60*Math.tan(rads(cam.fov)*.5)*aspect));
    look.copy(yawDir).multiplyScalar(Math.cos(layout.pitchRad));look.y=Math.sin(layout.pitchRad);
    cam.position.set(0,0,0);cam.lookAt(look);cam.updateMatrixWorld(true);
    viewGroup.quaternion.copy(cam.quaternion);
    const depth=42,half=depth*Math.tan(rads(cam.fov)*.5);
    const modelSize=2*half*(aspect<1?.18:.21);
    vehicle.object.scale.setScalar(modelSize);
    vehicle.object.position.set(layout.xNdc*half*aspect,layout.yNdc*half,-depth);
    // Legacy ship nose is -Z. Tilt it upward, preserving the authored hull
    // and exhaust socket positions.
    vehicle.object.rotation.set(rads(71),0,layout.roll);
    vehicle.update(frame);
    pad.visible=hM<27;
    if(pad.visible){
      pad.position.set(0,(-.69-.011*hM)*half,-depth-5);
      pad.quaternion.copy(cam.quaternion).invert();
    }
    markers.update(frame.marker,layout,aspect);
    sunLight.position.copy(sun).multiplyScalar(15);
    sunLight.intensity=.25+1.9*clamp(frame.geometricDisk01);
    sunLight.color.set('#FFDEB5').lerp(coldSun,smooth(40,150,hM/1000));
    viewGroup.updateMatrixWorld(true);

    const target=renderer.getRenderTarget(),autoClear=renderer.autoClear,
      autoReset=renderer.info.autoReset, priorExposure=renderer.toneMappingExposure,
      scissorTest=renderer.getScissorTest();
    renderer.getViewport(oldViewport);renderer.getScissor(oldScissor);
    try {
      renderer.setRenderTarget(null);
      renderer.setViewport(0,0,cssWidth,cssHeight);renderer.setScissorTest(false);
      renderer.autoClear=false;
      renderer.info.autoReset=false;renderer.info.reset();
      renderer.toneMappingExposure=originalExposure;
      renderer.clear(true,true,true);
      world.update(frame,cam);
      world.render(renderer,cam);
      renderer.clearDepth();
      // The world path adds EV to its linear output itself. Foreground
      // uses the same gain via its tone mapper, exactly once.
      renderer.toneMappingExposure=originalExposure*2**exp;
      renderer.render(scene,cam);
      const wd=world.diagnostics?.()??{};
      optics.render(frame,cam,vehicle.body,cssHeight,wd.sunTransmission);
      stats={
        drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
        points:renderer.info.render.points,lines:renderer.info.render.lines,
        geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,
        width:cssWidth,height:cssHeight,dpr:currentDpr,exposureEV:exp,
        world:wd,...vehicle.diagnostics(),...optics.diagnostics()
      };
    } finally {
      renderer.autoClear=autoClear;
      renderer.info.autoReset=autoReset;
      renderer.toneMappingExposure=priorExposure;
      renderer.setRenderTarget(target);
      renderer.setViewport(oldViewport);renderer.setScissor(oldScissor);renderer.setScissorTest(scissorTest);
    }
  }
  return {
    render,resize,
    diagnostics:()=>({...stats}),
    dispose(){
      if(disposed)return;
      disposed=true;
      world.dispose();vehicle.dispose();optics.dispose();resources.dispose();
      scene.clear();
      // Session owns canvas reparenting. Restore the previous size.
      if(!renderer.getContext().isContextLost()){
        renderer.setPixelRatio(originalDpr);
        renderer.setSize(originalSize.x,originalSize.y,false);
      }
    }
  };
}
