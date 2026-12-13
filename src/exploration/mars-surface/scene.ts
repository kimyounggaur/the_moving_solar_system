import { attachPerfRenderer, noteUpdate } from '../../perf-overlay.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createDrive, DRIVE_STEP, locateOnVehicle, NO_INPUT, WHEEL_NAMES, type DriveInput, type DriveState, type SurfacePose, type WheelGeometry, type WheelName } from './drive';
import { MAP_BOUNDS, OBSTACLES, ROUTE, SITES, TARGETS, distanceToRoute, terrainHeight, type Point3 } from './terrain';

export type { SurfacePose, DriveInput } from './drive';
export type SurfaceView = 'rear'|'mast'|'top';
export type SurfaceZoom = 1|2|4;
export type DriveSnapshot = DriveState & { view:SurfaceView; zoom:SurfaceZoom; cameraDirection:Point3; cameraFov:number };
export type SurfaceHit = { id:string; pointM:Point3; distanceM:number };
export type SurfaceScene = {
  setInput(input:DriveInput):void; setRadarLimit(enabled:boolean):void; stop():void; recover():DriveSnapshot;
  setView(view:SurfaceView):void; setZoom(zoom:SurfaceZoom):void;
  aimAt(x:number,z:number,y?:number):void; turnMast(yawDelta:number,pitchDelta:number):void;
  hitTest(u?:number,v?:number):SurfaceHit|null; capture():Promise<Blob|null>;
  snapshot():DriveSnapshot; dispose():void;
};
export type SurfaceSceneOptions = { mobile?:boolean; initialPose?:SurfacePose; onStep?:(snapshot:DriveSnapshot)=>void; onError?:(error:unknown)=>void; signal?:AbortSignal };
const DEG=Math.PI/180;
const clamp=THREE.MathUtils.clamp;
const normalizedAngle=(angle:number)=>(angle+540)%360-180;
function makeRandom(seed:number) { return () => { seed=Math.imul(1664525,seed)+1013904223|0;return (seed>>>0)/4294967296; }; }
function disposeTree(root:THREE.Object3D) {
  const disposables=new Set<{dispose():void}>();
  root.traverse(object=>{
    if(!(object instanceof THREE.Mesh || object instanceof THREE.Sprite || object instanceof THREE.Line))return;
    if('geometry' in object)disposables.add(object.geometry);
    const materials=Array.isArray(object.material)?object.material:[object.material];
    for(const material of materials) {
      disposables.add(material);
      for(const value of Object.values(material))if(value instanceof THREE.Texture)disposables.add(value);
    }
  });
  disposables.forEach(item=>item.dispose());
}
function dirtTexture() {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const context=canvas.getContext('2d')!;
  const pixels=context.createImageData(canvas.width,canvas.height), random=makeRandom(2170);
  for(let i=0;i<pixels.data.length;i+=4) {
    const noise=random()*37-18;
    pixels.data[i]=180+noise;pixels.data[i+1]=138+noise;pixels.data[i+2]=108+noise;pixels.data[i+3]=255;
  }
  context.putImageData(pixels,0,0);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(56,46);texture.anisotropy=4;return texture;
}
function rockMaterial(color:number) {return new THREE.MeshStandardMaterial({color,roughness:.96,metalness:.02});}
function setId(mesh:THREE.Mesh,id:string){mesh.userData.surfaceHit=id;return mesh;}
function terrainMesh(mobile:boolean) {
  const geometry=new THREE.PlaneGeometry(MAP_BOUNDS.width,MAP_BOUNDS.depth,mobile?120:240,mobile?100:200);
  geometry.rotateX(-Math.PI*.5);geometry.translate(MAP_BOUNDS.width*.5,0,MAP_BOUNDS.depth*.5);
  const positions=geometry.attributes.position;
  const colors=[] as number[];const rust=new THREE.Color(0xc6a187), dark=new THREE.Color(0x996449), pale=new THREE.Color(0xd6b198), color=new THREE.Color();
  for(let index=0;index<positions.count;index++){
    const x=positions.getX(index),z=positions.getZ(index);positions.setY(index,terrainHeight(x,z));
    const shade=clamp(.5+.27*Math.sin(x*.24+z*.34)+.14*Math.cos(z*.83-x*.25),0,1);
    color.copy(dark).lerp(rust,shade).lerp(pale,clamp(1-distanceToRoute(x,z)/6,0,1)*.32);
    colors.push(color.r,color.g,color.b);
  }
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();
  return setId(new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,map:dirtTexture(),roughness:1})), 'terrain');
}
function marker(label:string,color:string,x:number,z:number) {
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=96;
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#162324';ctx.beginPath();ctx.roundRect(3,3,250,90,18);ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=5;ctx.stroke();
  ctx.font='bold 35px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.fillText(label,128,48);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:true}));
  sprite.scale.set(1.8,.675,1);sprite.position.set(x,terrainHeight(x,z)+2.45,z);sprite.userData.navMarker=true;return sprite;
}
function makeGuides() {
  const guides=new THREE.Group();const markColors=['#9ed6eb','#f6dfa7','#d1e8be','#d1e8be','#d1e8be'];
  for(const [index,[key,loc]] of Object.entries(SITES).entries()){
    const label=({spawn:'출발지',A:'A · 광학',B:'B · 비교',C0:'C · 시작',C1:'C · 끝'})[key as keyof typeof SITES];
    guides.add(marker(label,markColors[index],loc.x,loc.z));
    const ring=new THREE.Mesh(new THREE.RingGeometry(.72,.84,32),new THREE.MeshBasicMaterial({color:markColors[index],transparent:true,opacity:.9,side:THREE.DoubleSide,depthWrite:false}));
    ring.rotation.x=-Math.PI/2;ring.position.set(loc.x,terrainHeight(loc.x,loc.z)+.045,loc.z);guides.add(ring);
  }
  const routePoints:THREE.Vector3[]=[];
  for(let i=1;i<ROUTE.length;i++){
    const a=ROUTE[i-1],b=ROUTE[i];const n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.6);
    for(let j=0;j<=n;j++){
      const x=THREE.MathUtils.lerp(a.x,b.x,j/n),z=THREE.MathUtils.lerp(a.z,b.z,j/n);routePoints.push(new THREE.Vector3(x,terrainHeight(x,z)+.045,z));
    }
  }
  const route=new THREE.Line(new THREE.BufferGeometry().setFromPoints(routePoints),new THREE.LineDashedMaterial({color:0xf6ecd6,dashSize:.38,gapSize:.48,transparent:true,opacity:.48}));route.computeLineDistances();guides.add(route);
  for(const z of [SITES.C0.z-1.5,SITES.C0.z+1.5]) {
    const points=Array.from({length:81},(_,i)=>{const x=SITES.C0.x+i*.25;return new THREE.Vector3(x,terrainHeight(x,z)+.07,z);});
    const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineDashedMaterial({color:0x94dfd8,dashSize:.3,gapSize:.18}));line.computeLineDistances();guides.add(line);
  }
  return guides;
}
function terrainDecor(scene:THREE.Scene,mobile:boolean) {
  const random=makeRandom(85818);const smallRockGeometry=new THREE.IcosahedronGeometry(.5,0), mat=rockMaterial(0xa27255);
  const pebbles=new THREE.InstancedMesh(smallRockGeometry,mat,mobile?420:1050);const dummy=new THREE.Object3D();
  for(let index=0;index<pebbles.count;index++){
    const x=random()*118+1,z=random()*98+1, road=distanceToRoute(x,z), size=(road<2?.05:.09)+random()*(road<2?.1:.45);
    dummy.position.set(x,terrainHeight(x,z)+size*.21,z);dummy.scale.set(size*(.6+random()),size*.5,size*(.7+random()));dummy.rotation.set(random()*.7,random()*6.28,random()*.6);dummy.updateMatrix();pebbles.setMatrixAt(index,dummy.matrix);
    pebbles.setColorAt(index,new THREE.Color().setHSL(.055+random()*.035,.23+random()*.15,.35+random()*.23));
  }
  pebbles.instanceMatrix.needsUpdate=true;scene.add(pebbles);
  // Distant mesas are visual scenery beyond the classroom map, never collision geometry.
  const mesaGeometry=new THREE.CylinderGeometry(1.1,1.55,1,7,1);const distantMat=rockMaterial(0xad7656);
  for(let index=0;index<24;index++){
    const angle=index*Math.PI*2/24, radius=108+random()*30, mesa=new THREE.Mesh(mesaGeometry,distantMat);
    const height=5+random()*16;mesa.scale.set(10+random()*12,height,8+random()*15);mesa.position.set(60+radius*Math.cos(angle),height*.48-2,50+radius*Math.sin(angle));mesa.rotation.y=random()*3.14;scene.add(mesa);
  }
  const distantFloor=new THREE.Mesh(new THREE.PlaneGeometry(600,600),new THREE.MeshStandardMaterial({color:0xb58362,roughness:1}));distantFloor.rotation.x=-Math.PI*.5;distantFloor.position.set(60,-1.75,50);scene.add(distantFloor);
}
function layeredOutcrop() {
  const group=new THREE.Group();const x=TARGETS.A.x,z=TARGETS.A.z;group.position.set(x,terrainHeight(x,z),z);
  const palette=[0x8c664d,0xa98160,0xc4a584,0x795c49,0xab8765,0xd0a887,0xa28468,0x80614c];
  const random=makeRandom(301);const ringCount=11;
  let previousY=-.13;
  for(let layer=0;layer<palette.length;layer++){
    const h=.28+random()*.065, topY=previousY+h;
    const vertices:number[]=[];const triangles:number[]=[];
    for(const y of [previousY,topY])for(let i=0;i<ringCount;i++){
      const angle=2*Math.PI*i/ringCount, taper=1-y*.12, radius=(1.75+.18*Math.sin(i*2.3))*taper;
      vertices.push(Math.cos(angle)*radius,y+.07*Math.sin(angle*2)+.06*Math.cos(angle),Math.sin(angle)*radius*.8);
    }
    const bottomCenter=vertices.length/3;vertices.push(0,previousY,0);const topCenter=vertices.length/3;vertices.push(0,topY,0);
    for(let i=0;i<ringCount;i++){
      const j=(i+1)%ringCount;triangles.push(i,i+ringCount,j, j,i+ringCount,j+ringCount,bottomCenter,i,j,topCenter,j+ringCount,i+ringCount);
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(triangles);g.computeVertexNormals();
    group.add(setId(new THREE.Mesh(g,rockMaterial(palette[layer])),'A'));previousY=topY;
  }
  return group;
}
function buildTargets() {
  const group=new THREE.Group();group.add(layeredOutcrop());
  const rockGeo=new THREE.IcosahedronGeometry(1,1);
  for(const item of OBSTACLES){
    if(item.id==='A-rock')continue;
    const rock=new THREE.Mesh(rockGeo,rockMaterial(item.id==='B-rock'?0x8e6550:0x9f7558));
    rock.position.set(item.x,terrainHeight(item.x,item.z)+item.height*.35,item.z);
    rock.scale.set(item.radius*.85,item.height*(item.id==='B-rock'?.27:.58),item.radius*(item.id==='B-rock'?.52:.8));rock.rotation.y=item.id==='B-rock'?0:item.x*.7;
    group.add(setId(rock,item.id));
  }
  for(const id of ['B-light','B-dark'] as const){
    const loc=TARGETS[id];const rock=new THREE.Mesh(rockGeo,rockMaterial(id==='B-light'?0xded0a5:0x4e4c48));
    rock.position.set(loc.x,loc.y-.12,loc.z);rock.scale.set(.5,.47,.43);rock.rotation.z=id==='B-light'?-.2:.17;group.add(setId(rock,id));
  }
  return group;
}
function makeContactShadow(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=96;const ctx=canvas.getContext('2d')!;
  const gradient=ctx.createRadialGradient(48,48,0,48,48,48);gradient.addColorStop(0,'#251d1c99');gradient.addColorStop(.5,'#251d1c60');gradient.addColorStop(1,'#251d1c00');ctx.fillStyle=gradient;ctx.fillRect(0,0,96,96);
  const map=new THREE.CanvasTexture(canvas);const mesh=new THREE.Mesh(new THREE.PlaneGeometry(3.55,4.35),new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}));mesh.rotation.x=-Math.PI/2;return mesh;
}

export async function createSurfaceScene(canvas:HTMLCanvasElement,options:SurfaceSceneOptions={}):Promise<SurfaceScene> {
  const mobile=options.mobile??(matchMedia('(max-width: 860px), (pointer: coarse)').matches);
  options.signal?.throwIfAborted();
  const renderer=new THREE.WebGLRenderer({canvas,antialias:!mobile,alpha:false,powerPreference:mobile?'low-power':'high-performance'});
  // A software rasterizer cannot sustain the Web model interactively. Select the
  // already validated Mobile grade before the single fetch and preserve the map/physics.
  const gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info');
  const rendererName=String(gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)??'');
  const software=/swiftshader|llvmpipe|softpipe|software rasterizer/i.test(rendererName);
  const lowQuality=mobile||software;
  canvas.dataset.surfaceQuality=software?'software-low':mobile?'mobile':'web';
  const url=new URL(`${import.meta.env.BASE_URL}remaster/mars-2020-perseverance/${lowQuality?'mobile':'web'}.glb`,location.href);
  let model:THREE.Group;
  try {
    const response=await fetch(url,{signal:options.signal});if(!response.ok)throw new Error(`퍼서비어런스 모델 HTTP ${response.status}`);
    const buffer=await response.arrayBuffer();options.signal?.throwIfAborted();
    model=(await new GLTFLoader().parseAsync(buffer,new URL('.',url).href)).scene;
    if(options.signal?.aborted){disposeTree(model);options.signal.throwIfAborted();}
  }catch(error){renderer.dispose();renderer.forceContextLoss();throw error;}
  const detachPerf = attachPerfRenderer(renderer,'화성 표면');
  let scene:THREE.Scene|null=new THREE.Scene();const disposeScene=scene;
  const camera=new THREE.PerspectiveCamera(56,1,.035,330), raycaster=new THREE.Raycaster();
  const root=new THREE.Group(), tilt=new THREE.Group();root.add(tilt);tilt.add(model);scene.add(root);
  let environment:THREE.WebGLRenderTarget|null=null;
  let resize:ResizeObserver|null=null, frameId=0,disposed=false,previousTime:number|null=null, accumulator=0;
  let input:DriveInput={...NO_INPUT},radarLimit=false,view:SurfaceView='rear',zoom:SurfaceZoom=1,mastYaw=0,mastPitch=-7;
  let aimTarget:THREE.Vector3|null=null, dirty=true,capturing=false;
  const abort=()=>dispose();
  const hidden=()=>{if(document.hidden){input={...NO_INPUT};drive?.stop();accumulator=0;previousTime=null;dirty=true;}};
  const lost=(event:Event)=>{event.preventDefault();if(!disposed){dispose();options.onError?.(new Error('3D 렌더링 연결이 끊겼습니다.'));}};
  function dispose() {
    if(disposed)return;disposed=true;cancelAnimationFrame(frameId);resize?.disconnect();
    options.signal?.removeEventListener('abort',abort);document.removeEventListener('visibilitychange',hidden);canvas.removeEventListener('webglcontextlost',lost);
    detachPerf();disposeTree(disposeScene);environment?.dispose();renderer.dispose();renderer.forceContextLoss();scene=null;
  }
  let drive:ReturnType<typeof createDrive>|null=null;
  try {
    model.updateMatrixWorld(true);
    const required = (name:string) => {const node=model.getObjectByName(name);if(!node)throw new Error(`필수 로버 관절 없음: ${name}`);return node;};
    const joints=Object.fromEntries(WHEEL_NAMES.map(name=>[name,required(`wheel_${name}`)])) as Record<WheelName,THREE.Object3D>;
    const steerNames=['LF','LR','RF','RR'] as const;
    const steering=Object.fromEntries(steerNames.map(name=>[name,required(`steer_${name}`)])) as Record<typeof steerNames[number],THREE.Object3D>;
    const rocker={L:required('rocker_L'),R:required('rocker_R')},bogie={L:required('bogie_L'),R:required('bogie_R')};
    const mast=required('mastcam-z'), mastYawNode=required('mast_yaw'),mastPitchNode=required('mast_pitch');
    const antennaNeutral=required('rimfax').getWorldPosition(new THREE.Vector3());
    const measured={} as Record<WheelName,WheelGeometry>;
    let neutralGround=Infinity;
    for(const name of WHEEL_NAMES){
      const node=joints[name],center=node.getWorldPosition(new THREE.Vector3()),box=new THREE.Box3().setFromObject(node,true);
      const radius=(box.max.y-box.min.y)*.5;
      if(!Number.isFinite(radius)||radius<.1||radius>.6||Math.abs(center.x)>2||Math.abs(center.z)>3)throw new Error(`로버 바퀴 미터 단위 검사 실패: ${name}`);
      measured[name]={right:-center.x,forward:center.z,radius};neutralGround=Math.min(neutralGround,box.min.y);
    }
    const physics=createDrive(options.initialPose,undefined,measured,{right:-antennaNeutral.x,forward:antennaNeutral.z});drive=physics;
    const spinHome=Object.fromEntries(WHEEL_NAMES.map(name=>[name,joints[name].rotation.x])) as Record<WheelName,number>;
    const steerHome=Object.fromEntries(steerNames.map(name=>[name,steering[name].rotation.y])) as Record<typeof steerNames[number],number>;
    const mastYawHome=mastYawNode.rotation.y,mastPitchHome=mastPitchNode.rotation.x;
    const rockerHome={L:rocker.L.rotation.x,R:rocker.R.rotation.x},bogieHome={L:bogie.L.rotation.x,R:bogie.R.rotation.x};
    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,mobile?1:1.4));
    scene.background=new THREE.Color(0xc2a18b);scene.fog=new THREE.FogExp2(0xc2a18b,.0085);
    const sun=new THREE.DirectionalLight(0xffe5cb,3.0);sun.position.set(-35,67,26);scene.add(sun,new THREE.HemisphereLight(0xeed2b9,0xb29785,1.65));
    // IBL makes the existing metal/foil materials readable with bounded environment resolution.
    const generator=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment();
    try{environment=generator.fromScene(room,.05,.1,100,{size:lowQuality?64:128});scene.environment=environment.texture;scene.environmentIntensity=.65;}
    catch{/* diffuse lighting remains available */}finally{room.dispose();generator.dispose();}
    const ground=terrainMesh(lowQuality);const targets=buildTargets(),guides=makeGuides(),shadow=makeContactShadow();scene.add(ground,targets,guides,shadow);terrainDecor(scene,lowQuality);
    if(software){
      // Keep rover materials untouched. Terrain and teaching rocks need only their
      // exact silhouettes/colours, so avoid per-fragment PBR work for local scenery.
      const replacements=new Map<THREE.Material,THREE.Material>();
      for(const child of scene.children){
        if(child===root)continue;
        child.traverse(object=>{
          if(!(object instanceof THREE.Mesh)||!(object.material instanceof THREE.MeshStandardMaterial))return;
          const original=object.material;
          let replacement=replacements.get(original);
          if(!replacement){
            replacement=new THREE.MeshLambertMaterial({map:original.map,color:original.color,vertexColors:original.vertexColors,side:original.side});
            replacements.set(original,replacement);
          }
          object.material=replacement;
        });
      }
      replacements.forEach((_,original)=>original.dispose());
    }
    const sceneRef=scene;
    function updateRig(state:DriveState) {
      const pose=state.pose;const contact={} as Record<WheelName,number>;
      for(const name of WHEEL_NAMES){const g=measured[name],p=locateOnVehicle(pose,g.right,g.forward);contact[name]=terrainHeight(p.x,p.z);}
      const left=(contact.LF+contact.LM+contact.LR)/3,right=(contact.RF+contact.RM+contact.RR)/3;
      const front=(contact.LF+contact.RF)/2,rear=(contact.LR+contact.RR)/2;
      const pitch=clamp(Math.atan2(front-rear,measured.LF.forward-measured.LR.forward),-.28,.28);
      const roll=clamp(Math.atan2(right-left,measured.RF.right-measured.LF.right),-.28,.28);
      root.position.set(pose.x,(left+right)*.5-neutralGround,pose.z);root.rotation.y=Math.PI-pose.headingDeg*DEG;
      tilt.rotation.set(-pitch,0,-roll);
      // Solve remaining contact differences locally. Rocker and bogie axes are +X in model space.
      for(const side of ['L','R'] as const){rocker[side].rotation.x=rockerHome[side];bogie[side].rotation.x=bogieHome[side];}
      root.updateMatrixWorld(true);
      for(const side of ['L','R'] as const){
        const names=[`${side}F`,`${side}M`,`${side}R`] as WheelName[];
        const rockerZ=rocker[side].position.z+model.getObjectByName('chassis')!.position.z;
        const bogieZ=rockerZ+bogie[side].position.z;
        const a=names.map(name=>-(measured[name].forward-rockerZ));
        const b=names.map(name=>name.endsWith('F')?0:-(measured[name].forward-bogieZ));
        const residual=names.map(name=>{const pos=joints[name].getWorldPosition(new THREE.Vector3());return terrainHeight(pos.x,pos.z)+measured[name].radius-pos.y;});
        const dot=(x:number[],y:number[])=>x.reduce((sum,v,i)=>sum+v*y[i],0);
        const aa=dot(a,a),ab=dot(a,b),bb=dot(b,b),ar=dot(a,residual),br=dot(b,residual),det=aa*bb-ab*ab;
        if(Math.abs(det)>1e-6){
          rocker[side].rotation.x=rockerHome[side]+clamp((ar*bb-br*ab)/det,-.17,.17);
          bogie[side].rotation.x=bogieHome[side]+clamp((br*aa-ar*ab)/det,-.17,.17);
        }
      }
      for(const name of steerNames)steering[name].rotation.y=steerHome[name]-state.wheels[name].steerRad;
      for(const name of WHEEL_NAMES)joints[name].rotation.x=spinHome[name]+state.wheels[name].rollRad%(2*Math.PI);
      mastYawNode.rotation.y=mastYawHome-mastYaw*DEG;mastPitchNode.rotation.x=mastPitchHome-mastPitch*DEG;
      root.updateMatrixWorld(true);
      shadow.position.set(pose.x,terrainHeight(pose.x,pose.z)+.022,pose.z);shadow.rotation.set(-Math.PI*.5,0,-pose.headingDeg*DEG);
    }
    function updateCamera(state:DriveState) {
      const pose=state.pose;
      camera.up.set(0,1,0);camera.fov=56;root.visible=view!=='mast';shadow.visible=view!=='mast';guides.visible=view!=='mast';
      if(view==='rear') {
        const p=locateOnVehicle(pose,0,-6.4),look=locateOnVehicle(pose,0,3.2);
        camera.position.set(p.x,Math.max(terrainHeight(p.x,p.z)+1.8,pose.y+3.25),p.z);camera.lookAt(look.x,pose.y+1.25,look.z);
      }else if(view==='top'){
        camera.up.set(0,0,-1);camera.position.set(pose.x,pose.y+30,pose.z);camera.lookAt(pose.x,pose.y,pose.z);camera.fov=62;
      }else{
        const direction=new THREE.Vector3();const yaw=(pose.headingDeg+mastYaw)*DEG,pitch=mastPitch*DEG;
        direction.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
        mast.getWorldPosition(camera.position);
        // Move the virtual lens slightly out of the 3D camera housing.
        camera.position.addScaledVector(direction,.12);
        camera.lookAt(aimTarget??camera.position.clone().add(direction));
        camera.fov=2*Math.atan(Math.tan(56*DEG*.5)/zoom)/DEG;
      }
      // The ground ring and HUD continue to identify the current site. A nearby billboard
      // fades out so it can never cover the camera, rover or observation target.
      for(const object of guides.children){
        if(!(object instanceof THREE.Sprite)||!object.userData.navMarker)continue;
        const distance=Math.hypot(object.position.x-pose.x,object.position.z-pose.z);
        const opacity=clamp((distance-2.5)/3,0,1);
        object.visible=opacity>.02;object.material.opacity=opacity;
      }
      camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    }
    const snapshot=(state=physics.snapshot()):DriveSnapshot=>{const d=camera.getWorldDirection(new THREE.Vector3());return {...state,view,zoom,cameraDirection:[d.x,d.y,d.z],cameraFov:camera.fov};};
    function updateVisual(state=physics.snapshot()) {updateRig(state);updateCamera(state);}
    function render(){if(!disposed){updateVisual();renderer.render(sceneRef,camera);dirty=false;}}
    function changeSize() {
      if(disposed||capturing)return;
      const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);
      const ratio=software?Math.min(.56,Math.sqrt(120000/(w*h))):Math.min(devicePixelRatio||1,mobile?1:1.4);
      renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);camera.aspect=w/h;dirty=true;
    }
    resize=new ResizeObserver(changeSize);resize.observe(canvas);changeSize();render();
    function frame(time:number) {
      noteUpdate();
      if(disposed)return;
      if(!document.hidden){
        if(previousTime!==null)accumulator=Math.min(accumulator+Math.max(0,(time-previousTime)/1000),5*DRIVE_STEP);
        previousTime=time;
        let count=0,shouldRender=dirty;
        while(accumulator+1e-8>=DRIVE_STEP&&count<5){
          accumulator=Math.max(0,accumulator-DRIVE_STEP);count++;
          const state=physics.step(input,radarLimit);
          if(state.discontinuity&&state.warning){input={...NO_INPUT};}
          shouldRender ||= state.moving||Math.abs(input.steer)>0||state.discontinuity;
          options.onStep?.(snapshot(state));
        }
        if(shouldRender&&!capturing)render();
      }else{previousTime=null;accumulator=0;}
      frameId=requestAnimationFrame(frame);
    }
    frameId=requestAnimationFrame(frame);
    options.signal?.addEventListener('abort',abort,{once:true});document.addEventListener('visibilitychange',hidden);canvas.addEventListener('webglcontextlost',lost);
    options.signal?.throwIfAborted();
    function aimAt(x:number,z:number,y=terrainHeight(x,z)+1) {
      if(![x,y,z].every(Number.isFinite))return;
      aimTarget=new THREE.Vector3(x,y,z);const state=physics.snapshot();
      const origin=mast.getWorldPosition(new THREE.Vector3()),dx=x-origin.x,dz=z-origin.z,dy=y-origin.y;
      mastYaw=normalizedAngle(Math.atan2(dx,-dz)/DEG-state.pose.headingDeg);mastPitch=clamp(Math.atan2(dy,Math.hypot(dx,dz))/DEG,-80,80);dirty=true;
      updateVisual(state);
    }
    return {
      setInput(next){if(disposed)return;input={...next};dirty=true;},
      setRadarLimit(enabled){radarLimit=enabled;},
      stop(){if(disposed)return;input={...NO_INPUT};physics.stop();accumulator=0;dirty=true;},
      recover(){if(disposed)return snapshot();input={...NO_INPUT};accumulator=0;const state=physics.recover();dirty=true;updateVisual(state);const result=snapshot(state);options.onStep?.(result);return result;},
      setView(next){if(disposed)return;view=next;dirty=true;updateVisual();},
      setZoom(next){if(disposed)return;zoom=next;dirty=true;updateVisual();},
      aimAt,
      turnMast(yawDelta,pitchDelta){if(disposed)return;aimTarget=null;mastYaw=normalizedAngle(mastYaw+yawDelta);mastPitch=clamp(mastPitch+pitchDelta,-80,80);dirty=true;updateVisual();},
      hitTest(u=.5,v=.5){if(disposed||u<0||u>1||v<0||v>1)return null;updateVisual();raycaster.setFromCamera(new THREE.Vector2(u*2-1,1-v*2),camera);const hit=raycaster.intersectObjects([ground,targets],true)[0];if(!hit)return null;return {id:hit.object.userData.surfaceHit??'terrain',pointM:[hit.point.x,hit.point.y,hit.point.z],distanceM:hit.distance};},
      capture(){
        if(disposed||capturing)return Promise.resolve(null);
        capturing=true;
        // Even on software rendering the evidence photo gets a sharper one-shot render.
        // The lower interactive resolution is restored after the canvas has been read.
        if(software)renderer.setPixelRatio(Math.min(1,1200/Math.max(canvas.clientWidth,canvas.clientHeight,1)));
        render();
        return new Promise(resolve=>canvas.toBlob(blob=>{
          capturing=false;if(!disposed){changeSize();dirty=true;}resolve(blob);
        },'image/png'));
      },
      snapshot(){if(!disposed)updateVisual();return snapshot();}, dispose,
    };
  } catch(error){dispose();throw error;}
}
