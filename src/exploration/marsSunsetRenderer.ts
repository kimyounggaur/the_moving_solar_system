import * as THREE from 'three';
import {
  directionAt, evaluateSky, horizonAltitudeDeg, projectDirection, sampleDirection,
  SKY_SHADER_GLSL, solarRadiusDeg, sunAltitudeDeg, sunDirection, SUNSET_CAPTURE_VIEW,
  SUNSET_FOV_DEG, viewBasis, type SunsetPlanet, type SunsetSlot,
} from './marsSunset';

export type MarsSunsetRenderState = {
  t: number;
  azimuthDeg: number;
  elevationDeg: number;
  compare: boolean;
  stacked: boolean;
  playing?: boolean;
  collecting?: boolean;
  selected?: readonly SunsetSlot[];
};

export type MarsSunsetViewport = {
  planet: SunsetPlanet;
  x: number;
  y: number;
  width: number;
  height: number;
};

type Options = {
  forceFallback?: boolean;
  onFallback?: (fallback: boolean) => void;
  onLayout?: () => void;
};

export type MarsSunsetRenderer = {
  readonly mode: 'webgl' | '2d';
  render(state: MarsSunsetRenderState): void;
  getLayout(): readonly MarsSunsetViewport[];
  project(slot: SunsetSlot, planet: SunsetPlanet): { x: number; y: number } | null;
  hitTest(clientX: number, clientY: number): SunsetSlot | null;
  capture(t: number): Promise<Blob | undefined>;
  dispose(): void;
};

const DEG = Math.PI / 180;
const GAP = 2;
const SLOTS = ['near', 'far'] as const;

export function sunsetViewports(width: number, height: number, compare: boolean, stacked: boolean): MarsSunsetViewport[] {
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));
  if (!compare) return [{ planet: 'mars', x: 0, y: 0, width: w, height: h }];
  if (stacked) {
    const each = Math.max(1, Math.floor((h - GAP) / 2));
    return [
      { planet: 'mars', x: 0, y: 0, width: w, height: each },
      { planet: 'earth', x: 0, y: each + GAP, width: w, height: each },
    ];
  }
  const each = Math.max(1, Math.floor((w - GAP) / 2));
  return [
    { planet: 'mars', x: 0, y: 0, width: each, height: h },
    { planet: 'earth', x: each + GAP, y: 0, width: each, height: h },
  ];
}

function projected(state: MarsSunsetRenderState, viewport: MarsSunsetViewport, slot: SunsetSlot) {
  const point = projectDirection(
    sampleDirection(slot, state.t), state.azimuthDeg, state.elevationDeg, viewport.width / viewport.height,
  );
  return point ? { x: viewport.x + viewport.width * point.x, y: viewport.y + viewport.height * point.y } : null;
}

const SKY_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }
`;

const SKY_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform vec3 uRight, uUp, uForward, uSun;
uniform float uT, uIsMars, uTanX, uTanY, uRadius;
${SKY_SHADER_GLSL}
void main() {
  vec2 uv = vUv*2.0-1.0;
  vec3 dir = normalize(uForward + uRight*uv.x*uTanX + uUp*uv.y*uTanY);
  vec3 sky = evaluateSkyLinear(uIsMars,dir,uT);
  float separation = degrees(acos(clamp(dot(dir,uSun),-1.0,1.0)));
  float width = max(fwidth(separation)*0.65,0.008);
  float disk = 1.0-smoothstep(uRadius-width,uRadius+width,separation);
  vec3 diskColor = mix(vec3(1.0,0.79,0.53),vec3(1.0,0.94,0.78),uIsMars);
  gl_FragColor = vec4(sunsetLinearToSRGB(mix(sky,diskColor,disk)),1.0);
}
`;

const TERRAIN_VERTEX = /* glsl */ `
varying vec3 vGround;
varying vec3 vNormal;
varying vec3 vColor;
void main() {
  vGround=position; vNormal=normal; vColor=color;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
}
`;

const TERRAIN_FRAGMENT = /* glsl */ `
varying vec3 vGround;
varying vec3 vNormal;
varying vec3 vColor;
uniform vec3 uLight;
uniform float uDay;
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  vec4 h=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1,0),vec2(127.1,311.7)),dot(i+vec2(0,1),vec2(127.1,311.7)),dot(i+vec2(1,1),vec2(127.1,311.7))))*43758.5453);
  return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
}
vec3 toDisplay(vec3 rgb) {
  rgb=clamp(rgb,0.0,1.0);
  return mix(1.055*pow(rgb,vec3(1.0/2.4))-0.055,rgb*12.92,lessThanEqual(rgb,vec3(0.0031308)));
}
void main() {
  float d=length(vGround.xz);
  vec2 p=vGround.xz;
  float ridges=noise(p*0.18)*0.5+noise(p*0.55)*0.3+noise(p*1.8)*0.2;
  float sand=noise(p*18.0);
  float detail=clamp(1.0-d/130.0,0.0,1.0);
  float grains=mix(0.91+0.17*ridges,0.78+0.38*ridges+0.13*sand,detail);
  float sunAngle=max(0.0,dot(normalize(vNormal),uLight));
  float lighting=(0.83+0.17*sunAngle)*uDay;
  gl_FragColor=vec4(toDisplay(vColor*grains*lighting),1.0);
}
`;

type Landscape = {
  scene: THREE.Scene;
  sky: THREE.ShaderMaterial;
  ground: THREE.ShaderMaterial;
  light: THREE.DirectionalLight;
  ambient: THREE.AmbientLight;
  shadowMesh: THREE.InstancedMesh<THREE.CircleGeometry,THREE.MeshBasicMaterial>;
  shadows: readonly { position: THREE.Vector3; radius: number; height: number }[];
  shadowTransform: THREE.Object3D;
};

const GROUND_RINGS = [0.2, 3, 7, 16, 34, 72, 155, 300, 570, 900] as const;
const MARS_COLORS = ['#945b42','#9b654a','#875039','#925f47','#885f52','#916d5f','#94796b','#877568','#9d8b79','#7f7068'];
const EARTH_COLORS = ['#665d3e','#766747','#655a3f','#70634a','#6b614b','#80745d','#8b7f6b','#867d6f','#8a867a','#77756f'];
const RING_DEPRESSION = [0,0,0,0,0,2.3,1.32,0.75,0.31,0];

function terrainHeight(planet: SunsetPlanet, angleDeg: number, ringIndex: number) {
  const r = GROUND_RINGS[ringIndex];
  const a = angleDeg * DEG;
  if (ringIndex <= 4) return -1.65;
  const depression = RING_DEPRESSION[ringIndex];
  const texture = (Math.sin(a*13+ringIndex*1.7)*0.24 + Math.sin(a*29-ringIndex)*0.12)
    * Math.min(0.8,depression*0.6);
  return r * Math.tan((horizonAltitudeDeg(planet, angleDeg)-depression+texture)*DEG);
}

function terrain(planet: SunsetPlanet) {
  // The model's azimuth increases toward +X on screen. Reflection in world X
  // adapts it to Three's camera basis without changing the model geometry.
  const count = 1440;
  const positions: number[] = [], colors: number[] = [], faces: number[] = [];
  const palette = (planet==='mars' ? MARS_COLORS : EARTH_COLORS).map(c=>new THREE.Color(c));
  for (let ring=0; ring<GROUND_RINGS.length; ring++) {
    const radius = GROUND_RINGS[ring];
    for (let i=0; i<=count; i++) {
      const a = -180 + i*360/count;
      positions.push(-radius*Math.sin(a*DEG), terrainHeight(planet,a,ring), radius*Math.cos(a*DEG));
      const color=palette[ring];
      const tint=1+0.085*Math.sin(a*DEG*17+ring)+0.035*Math.sin(a*DEG*47+ring*2.31);
      colors.push(color.r*tint,color.g*tint,color.b*tint);
      if (ring && i) {
        const b=ring*(count+1)+i;
        const a0=b-count-1;
        faces.push(a0-1,a0,b,b,b-1,a0-1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

function createLandscape(planet: SunsetPlanet): Landscape {
  const scene = new THREE.Scene();
  const mars = planet === 'mars';
  const sky = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT,
    uniforms: {
      uRight:{value:new THREE.Vector3()},uUp:{value:new THREE.Vector3()},uForward:{value:new THREE.Vector3()},
      uSun:{value:new THREE.Vector3()},uT:{value:0},uIsMars:{value:mars?1:0},
      uTanX:{value:Math.tan(SUNSET_FOV_DEG/2*DEG)},uTanY:{value:1},uRadius:{value:solarRadiusDeg(planet)},
    },
    depthTest:false, depthWrite:false, toneMapped:false,
  });
  const background = new THREE.Mesh(new THREE.PlaneGeometry(2,2),sky);
  background.frustumCulled = false;
  background.renderOrder=-100;
  scene.add(background);
  const ground = new THREE.ShaderMaterial({
    vertexShader:TERRAIN_VERTEX, fragmentShader:TERRAIN_FRAGMENT,
    uniforms:{uLight:{value:new THREE.Vector3()},uDay:{value:1}},
    vertexColors:true,side:THREE.DoubleSide,toneMapped:false,
  });
  scene.add(new THREE.Mesh(terrain(planet),ground));
  const ambient = new THREE.AmbientLight(mars?0xbca2a3:0xc5c3b7,1.05);
  const light = new THREE.DirectionalLight(0xffe2bc,1.3);
  scene.add(ambient,light);
  const shadowGeometry = new THREE.CircleGeometry(1,28);
  shadowGeometry.rotateX(-Math.PI/2);
  const shadowMaterial = new THREE.MeshBasicMaterial({color:0x17100e,transparent:true,opacity:0.24,depthWrite:false});
  const rockMaterial = new THREE.MeshStandardMaterial({
    color: mars ? 0x826050 : 0x777469,
    roughness:0.95,metalness:0,flatShading:true,
  });
  const rock = new THREE.IcosahedronGeometry(1,1);
  const vertices=rock.getAttribute('position');
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i), y=vertices.getY(i), z=vertices.getZ(i);
    const q=1+0.2*Math.sin(7*x+3*y-4*z)+0.1*Math.sin(13*z+4*x);
    vertices.setXYZ(i,x*q,y*q,z*q);
  }
  rock.computeVertexNormals();
  let seed=mars?921671:414279;
  const rand=() => (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const shadows: {position:THREE.Vector3; radius:number; height:number}[]=[];
  const rocks = [[-23,6.4,0.6,0.35],[37,11.5,0.42,0.24],[72,5.8,0.45,0.25],[112,12,0.48,0.28]];
  for(let index=0;index<29;index++){
    rocks.push([rand()*360-180,5+rand()*27,0.14+rand()*0.42,0.08+rand()*0.19]);
  }
  // All foreground stones and contact shadows share their respective geometry
  // and material. Instancing avoids dozens of draw calls in each comparison pane.
  const rockMesh=new THREE.InstancedMesh(rock,rockMaterial,rocks.length);
  const shadowMesh=new THREE.InstancedMesh(shadowGeometry,shadowMaterial,rocks.length);
  shadowMesh.frustumCulled=false;
  shadowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const transform=new THREE.Object3D();
  rocks.forEach(([angle,radius,size,height],index)=>{
    const p=new THREE.Vector3(-radius*Math.sin(angle*DEG),-1.65+height*0.57,radius*Math.cos(angle*DEG));
    transform.position.copy(p);
    transform.scale.set(size,height,size*(0.58+rand()*0.43));
    transform.rotation.y=rand()*Math.PI;
    transform.updateMatrix();
    rockMesh.setMatrixAt(index,transform.matrix);
    shadows.push({position:p,radius:size,height});
  });
  rockMesh.instanceMatrix.needsUpdate=true;
  scene.add(rockMesh,shadowMesh);
  if(!mars) {
    // Grass tufts are low, muted silhouettes beyond the foreground stones.
    const grassGeo=new THREE.BufferGeometry();
    const grassVertices:number[]=[];
    for (let patch=0;patch<12;patch++){
      const a=(rand()*105-53)*DEG, r=8+rand()*20;
      const x=-r*Math.sin(a),z=r*Math.cos(a);
      for (let blade=0;blade<12;blade++){
        const bx=x+(rand()-.5)*.85,bz=z+(rand()-.5)*.55, h=.10+rand()*.45;
        grassVertices.push(bx-.012,-1.65,bz,bx+.012,-1.65,bz,bx+(rand()-.5)*.12,-1.65+h,bz+(rand()-.5)*.11);
      }
    }
    grassGeo.setAttribute('position',new THREE.Float32BufferAttribute(grassVertices,3));
    grassGeo.computeVertexNormals();
    scene.add(new THREE.Mesh(grassGeo,new THREE.MeshBasicMaterial({color:0x3d4535,side:THREE.DoubleSide})));
  }
  return {scene,sky,ground,light,ambient,shadowMesh,shadows,shadowTransform:new THREE.Object3D()};
}

function disposeLandscape(landscape: Landscape) {
  const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>();
  landscape.scene.traverse(object=>{
    if(object instanceof THREE.Mesh){
      if(object instanceof THREE.InstancedMesh)object.dispose();
      geometries.add(object.geometry);
      for(const material of Array.isArray(object.material)?object.material:[object.material])materials.add(material);
    }
  });
  geometries.forEach(g=>g.dispose());
  materials.forEach(m=>m.dispose());
}
function setLandscape(landscape: Landscape, state: MarsSunsetRenderState, aspect: number, camera: THREE.PerspectiveCamera) {
  const sun = sunDirection(state.t);
  const basis = viewBasis(state.azimuthDeg,state.elevationDeg);
  const uniforms=landscape.sky.uniforms;
  uniforms.uSun.value.set(...sun);
  uniforms.uRight.value.set(...basis.right);
  uniforms.uUp.value.set(...basis.up);
  uniforms.uForward.value.set(...basis.forward);
  uniforms.uT.value=state.t;
  const tanHalf=Math.tan(SUNSET_FOV_DEG*.5*DEG);
  uniforms.uTanY.value=tanHalf/aspect;
  camera.aspect=aspect;
  camera.fov=2*Math.atan(tanHalf/aspect)/DEG;
  camera.updateProjectionMatrix();
  camera.lookAt(-basis.forward[0],basis.forward[1],basis.forward[2]);
  camera.updateMatrixWorld(true);
  const height=sunAltitudeDeg(state.t);
  const daylight=THREE.MathUtils.smoothstep(height,-3,13);
  landscape.ground.uniforms.uDay.value=0.37+0.63*daylight;
  landscape.ground.uniforms.uLight.value.set(-sun[0],Math.max(0.025,sun[1]),sun[2]).normalize();
  landscape.light.position.set(-sun[0],Math.max(0.025,sun[1]),sun[2]).multiplyScalar(12);
  landscape.light.intensity=0.16+1.7*daylight;
  landscape.ambient.intensity=0.48+0.57*daylight;
  const transform=landscape.shadowTransform;
  landscape.shadows.forEach((shadow,index)=>{
    const length=Math.min(6.8,shadow.height/Math.tan(Math.max(1.6,height)*DEG));
    transform.position.set(shadow.position.x,-1.644,shadow.position.z-length*0.38);
    transform.scale.set(shadow.radius*0.98,1,shadow.radius+length*0.54);
    transform.updateMatrix();
    landscape.shadowMesh.setMatrixAt(index,transform.matrix);
  });
  landscape.shadowMesh.instanceMatrix.needsUpdate=true;
  landscape.shadowMesh.material.opacity=0.22*daylight;
}

function renderWebGL(renderer: THREE.WebGLRenderer, scenes: Record<SunsetPlanet,Landscape>,
  camera: THREE.PerspectiveCamera, width: number, height: number, state: MarsSunsetRenderState) {
  renderer.setScissorTest(false);
  renderer.setViewport(0,0,width,height);
  renderer.clear(true,true,true);
  renderer.setScissorTest(true);
  for (const viewport of sunsetViewports(width,height,state.compare,state.stacked)) {
    const y=height-viewport.y-viewport.height;
    renderer.setViewport(viewport.x,y,viewport.width,viewport.height);
    renderer.setScissor(viewport.x,y,viewport.width,viewport.height);
    renderer.clearDepth();
    const landscape=scenes[viewport.planet];
    setLandscape(landscape,state,viewport.width/viewport.height,camera);
    renderer.render(landscape.scene,camera);
  }
  renderer.setScissorTest(false);
}

function blend(a:number,b:number,t:number) {return a+(b-a)*t;}
function smooth(a:number,b:number,x:number) {
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

function paintFallbackViewport(ctx:CanvasRenderingContext2D, viewport:MarsSunsetViewport,
  state:MarsSunsetRenderState, scratch:HTMLCanvasElement, highQuality:boolean) {
  // Use a modest internal resolution on mobile, but preserve the same camera
  // and direction-to-color model as the shader.
  const maxPixels=highQuality?144000:28000;
  const scale=Math.min(1,Math.sqrt(maxPixels/(viewport.width*viewport.height)));
  const width=Math.max(1,Math.round(viewport.width*scale));
  const height=Math.max(1,Math.round(viewport.height*scale));
  scratch.width=width;scratch.height=height;
  const tile=scratch.getContext('2d');
  if(!tile)return;
  const pixels=tile.createImageData(width,height), data=pixels.data;
  const basis=viewBasis(state.azimuthDeg,state.elevationDeg);
  const tanX=Math.tan(SUNSET_FOV_DEG/2*DEG), tanY=tanX*viewport.height/viewport.width;
  const day=smooth(-3,13,sunAltitudeDeg(state.t));
  const nearest=viewport.planet==='mars'?[135,80,56]:[100,83,57];
  const distant=viewport.planet==='mars'?[128,113,104]:[122,119,111];
  const terrainLight=0.57+0.43*day;
  const edgeSize=0.7*SUNSET_FOV_DEG/width;
  for(let y=0;y<height;y++){
    const v=(1-2*(y+.5)/height)*tanY;
    const baseX=basis.forward[0]+basis.up[0]*v;
    const baseY=basis.forward[1]+basis.up[1]*v;
    const baseZ=basis.forward[2]+basis.up[2]*v;
    for(let x=0;x<width;x++){
      const u=(2*(x+.5)/width-1)*tanX;
      const norm=1/Math.sqrt(1+u*u+v*v);
      const dir:[number,number,number]=[
        (baseX+basis.right[0]*u)*norm,
        (baseY+basis.right[1]*u)*norm,
        (baseZ+basis.right[2]*u)*norm,
      ];
      const az=Math.atan2(dir[0],dir[2])/DEG,elev=Math.asin(Math.max(-1,Math.min(1,dir[1])))/DEG;
      const below=horizonAltitudeDeg(viewport.planet,az)-elev;
      const groundWeight=smooth(-edgeSize,edgeSize,below);
      let red=0,green=0,blue=0;
      if(groundWeight<1){
        const sky=evaluateSky(viewport.planet,dir,state.t);
        red=sky[0]*255;green=sky[1]*255;blue=sky[2]*255;
      }
      if(groundWeight>0){
        const depth=smooth(0,17,below);
        const distance=1.65/Math.max(0.015,-dir[1]);
        const xx=dir[0]*distance,zz=dir[2]*distance;
        const hills=.75+.25*smooth(0.24,0.7,below);
        const broad=Math.sin(xx*.65+zz*.32)*Math.cos(zz*.8-xx*.13);
        const grains=Math.sin(xx*20.4+zz*32.54)*Math.cos(zz*16.2+xx*33.9);
        const texture=terrainLight*(1+depth*(.10*broad+.055*grains))*hills;
        red=blend(red,texture*blend(distant[0],nearest[0],depth),groundWeight);
        green=blend(green,texture*blend(distant[1],nearest[1],depth),groundWeight);
        blue=blend(blue,texture*blend(distant[2],nearest[2],depth),groundWeight);
      }
      const i=(y*width+x)*4;data[i]=red;data[i+1]=green;data[i+2]=blue;data[i+3]=255;
    }
  }
  tile.putImageData(pixels,0,0);
  ctx.drawImage(scratch,viewport.x,viewport.y,viewport.width,viewport.height);
  paintFallbackSun(ctx,viewport,state);
  // Perspective-projected foreground rocks, with direction-dependent long shadows.
  ctx.save();
  ctx.beginPath();ctx.rect(viewport.x,viewport.y,viewport.width,viewport.height);ctx.clip();
  const foreground=[[-23,6.4,.6,.35],[37,11.5,.42,.24],[72,5.8,.45,.25],[112,12,.48,.28]];
  for(const [az,dist,radius,height] of foreground){
    const a=az*DEG;
    const at=(dx:number,dy:number,dz:number) => {
      const norm=Math.hypot(dx,dy,dz);
      const p=projectDirection([dx/norm,dy/norm,dz/norm],state.azimuthDeg,state.elevationDeg,viewport.width/viewport.height);
      return p?{x:viewport.x+p.x*viewport.width,y:viewport.y+p.y*viewport.height}:null;
    };
    const xx=dist*Math.sin(a),zz=dist*Math.cos(a);
    const base=at(xx,-1.65,zz), top=at(xx,-1.65+height*1.45,zz);
    const edge=at(xx+radius*Math.cos(a),-1.65,zz-radius*Math.sin(a));
    if(!base||!top||!edge)continue;
    const r=Math.max(1,Math.hypot(edge.x-base.x,edge.y-base.y));
    const tail=at(xx,-1.65,zz-Math.min(6.8,height/Math.tan(Math.max(1.6,sunAltitudeDeg(state.t))*DEG)));
    ctx.fillStyle='rgba(23,16,14,0.24)';
    if(tail){
      ctx.beginPath();ctx.moveTo(base.x-r,base.y);ctx.lineTo(tail.x-r*.6,tail.y);
      ctx.lineTo(tail.x+r*.5,tail.y);ctx.lineTo(base.x+r,base.y);ctx.closePath();ctx.fill();
    }
    const h=Math.max(2,base.y-top.y);
    ctx.fillStyle=viewport.planet==='mars'?'#79584b':'#6c6557';
    ctx.beginPath();ctx.moveTo(base.x-r,base.y);ctx.lineTo(base.x-r*.72,base.y-h*.64);
    ctx.lineTo(base.x-r*.12,base.y-h);ctx.lineTo(base.x+r*.55,base.y-h*.83);
    ctx.lineTo(base.x+r,base.y-h*.28);ctx.lineTo(base.x+r*.7,base.y);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(255,212,179,0.27)';
    ctx.beginPath();ctx.moveTo(base.x-r*.72,base.y-h*.64);ctx.lineTo(base.x-r*.12,base.y-h);
    ctx.lineTo(base.x+r*.55,base.y-h*.83);ctx.lineTo(base.x+r*.10,base.y-h*.38);ctx.closePath();ctx.fill();
  }
  ctx.restore();
}

/** Draw a subpixel-size solar disc at the display resolution. The coarse
 * sky raster never contains the disc, so the central ridge can clip it even
 * when it is only a few pixels wide. */
function paintFallbackSun(ctx:CanvasRenderingContext2D,viewport:MarsSunsetViewport,state:MarsSunsetRenderState){
  const {planet,x,y,width,height}=viewport;
  const aspect=width/height;
  const at=(azimuth:number,elevation:number)=>{
    const p=projectDirection(directionAt(azimuth,elevation),state.azimuthDeg,state.elevationDeg,aspect);
    return p?{x:x+p.x*width,y:y+p.y*height}:null;
  };
  const altitude=sunAltitudeDeg(state.t),radius=solarRadiusDeg(planet);
  const center=at(0,altitude),edgeRight=at(radius/Math.cos(altitude*DEG),altitude),edgeTop=at(0,altitude+radius);
  if(!center||!edgeRight||!edgeTop)return;
  const rx=Math.hypot(center.x-edgeRight.x,center.y-edgeRight.y);
  const ry=Math.hypot(center.x-edgeTop.x,center.y-edgeTop.y);
  const centralHorizon=horizonAltitudeDeg(planet,0);
  if(altitude+radius<=centralHorizon)return;
  ctx.save();ctx.beginPath();ctx.rect(x,y,width,height);ctx.clip();
  if(altitude-radius<centralHorizon){
    const points:{x:number;y:number}[]=[];
    for(let a=-1.4;a<=1.4;a+=.1){
      const point=at(a,horizonAltitudeDeg(planet,a));if(point)points.push(point);
    }
    if(points.length>=2){
      ctx.beginPath();ctx.moveTo(points[0].x,y);
      for(const point of points)ctx.lineTo(point.x,point.y);
      ctx.lineTo(points[points.length-1].x,y);ctx.closePath();ctx.clip();
    }
  }
  ctx.fillStyle=planet==='mars'?'#fff8e5':'#ffe6c1';
  ctx.beginPath();ctx.ellipse(center.x,center.y,Math.max(.01,rx),Math.max(.01,ry),0,0,Math.PI*2);ctx.fill();
  ctx.restore();
}

function renderFallback(canvas:HTMLCanvasElement, scratch:HTMLCanvasElement, width:number,height:number,
  state:MarsSunsetRenderState, highQuality=false){
  if(canvas.width!==width)canvas.width=width;
  if(canvas.height!==height)canvas.height=height;
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  ctx.fillStyle='#121012';ctx.fillRect(0,0,width,height);
  for(const viewport of sunsetViewports(width,height,state.compare,state.stacked)){
    paintFallbackViewport(ctx,viewport,state,scratch,highQuality);
  }
}

function captureLabels(ctx:CanvasRenderingContext2D,state:MarsSunsetRenderState,width:number,height:number){
  for(const viewport of sunsetViewports(width,height,true,false)){
    ctx.save();
    ctx.beginPath();ctx.rect(viewport.x,viewport.y,viewport.width,viewport.height);ctx.clip();
    ctx.font='600 18px system-ui, sans-serif';ctx.textBaseline='middle';
    const label=viewport.planet==='mars'?'화성':'지구';
    ctx.fillStyle='rgba(19,17,16,0.75)';ctx.fillRect(viewport.x+12,viewport.y+12,72,38);
    ctx.fillStyle='#fff';ctx.fillText(label,viewport.x+25,viewport.y+32);
    for(const slot of SLOTS){
      const point=projected(state,viewport,slot);if(!point)continue;
      const {x,y}=point;
      ctx.lineWidth=5;ctx.strokeStyle='rgba(10,15,19,0.75)';
      const shape=()=>{
        ctx.beginPath();
        if(slot==='near')ctx.arc(x,y,8,0,Math.PI*2);
        else{ctx.moveTo(x,y-9);ctx.lineTo(x+9,y);ctx.lineTo(x,y+9);ctx.lineTo(x-9,y);ctx.closePath();}
      };
      shape();ctx.stroke();ctx.lineWidth=2;ctx.strokeStyle='#fff';shape();ctx.stroke();
      const text=slot==='near'?'태양 바로 옆':'옆으로 먼 하늘';
      ctx.font='500 15px system-ui, sans-serif';
      const w=ctx.measureText(text).width+14;
      const lx=THREE.MathUtils.clamp(x-w/2,viewport.x+4,viewport.x+viewport.width-w-4);
      ctx.fillStyle='rgba(19,17,16,0.8)';ctx.fillRect(lx,y-41,w,24);
      ctx.fillStyle='#fff';ctx.fillText(text,lx+7,y-28);
    }
    ctx.font='500 16px system-ui, sans-serif';
    const footer=`교육용 일몰 재현 · 태양 고도 +${sunAltitudeDeg(state.t).toFixed(2)}°`;
    const fw=ctx.measureText(footer).width+20;
    ctx.fillStyle='rgba(19,17,16,0.78)';
    ctx.fillRect(viewport.x+12,height-42,fw,30);
    ctx.fillStyle='#fff';ctx.fillText(footer,viewport.x+22,height-27);
    ctx.restore();
  }
}

function styleCanvas(canvas:HTMLCanvasElement) {
  canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;';
  canvas.setAttribute('aria-hidden','true');
}

/**
 * The lesson owns exactly one live canvas. It receives state from the panel,
 * with no independent animation loop. The current scene is re-rendered
 * synchronously before capture so preserveDrawingBuffer stays disabled.
 */
export function createMarsSunsetRenderer(host:HTMLElement,options:Options={}):MarsSunsetRenderer {
  let disposed=false;
  let renderer:THREE.WebGLRenderer|null=null;
  let scenes:Record<SunsetPlanet,Landscape>|null=null;
  let webglCanvas:HTMLCanvasElement|null=null;
  let fallbackCanvas:HTMLCanvasElement|null=null;
  const scratch=document.createElement('canvas');
  const camera=new THREE.PerspectiveCamera(40,1,.04,1300);
  let width=1,height=1;
  const displayRatio=()=>Math.min(window.devicePixelRatio||1,1.5);
  const preferredRatio=()=>last.playing?Math.min(displayRatio(),.65):displayRatio();
  let last:MarsSunsetRenderState={t:0,azimuthDeg:0,elevationDeg:3,compare:false,stacked:false};
  let layout:readonly MarsSunsetViewport[]=[];
  let raf=0;
  function releaseWebGL(){
    if(scenes){disposeLandscape(scenes.mars);disposeLandscape(scenes.earth);scenes=null;}
    webglCanvas?.removeEventListener('webglcontextlost',onContextLost);
    if(renderer){
      const lost=renderer.getContext().isContextLost();
      renderer.dispose();
      if(!lost)renderer.forceContextLoss();
      renderer=null;
    }
    if(webglCanvas){webglCanvas.remove();webglCanvas=null;}
  }
  function enableFallback(){
    if(disposed||fallbackCanvas)return;
    releaseWebGL();
    fallbackCanvas=document.createElement('canvas');
    styleCanvas(fallbackCanvas);fallbackCanvas.dataset.testid='mars-sunset-fallback-canvas';host.append(fallbackCanvas);
    host.dataset.rendererMode='2d';
    options.onFallback?.(true);
  }
  function onContextLost(event:Event){
    event.preventDefault();
    if(disposed)return;
    enableFallback();
    draw();
  }
  function draw(){
    if(disposed)return;
    layout=sunsetViewports(width,height,last.compare,last.stacked);
    if(renderer&&scenes){
      if(renderer.getContext().isContextLost()){enableFallback();}
      else {
        try {
          renderWebGL(renderer,scenes,camera,width,height,last);
          return;
        }catch{enableFallback();}
      }
    }
    if(fallbackCanvas)renderFallback(fallbackCanvas,scratch,width,height,last);
  }
  function resize(){
    if(disposed)return;
    const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);
    const changed=w!==width||h!==height||layout.length===0;
    width=w;height=h;
    if(renderer&&changed)renderer.setSize(width,height,false);
    if(changed){
      draw();
      options.onLayout?.();
    }
  }
  if(!options.forceFallback){
    try {
      const canvas=document.createElement('canvas');
      webglCanvas=canvas;
      const context=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'low-power',preserveDrawingBuffer:false});
      if(context){
        renderer=new THREE.WebGLRenderer({canvas,context,antialias:true});
        renderer.setPixelRatio(displayRatio());
        renderer.setClearColor(0x121012,1);
        renderer.autoClear=false;
        renderer.outputColorSpace=THREE.SRGBColorSpace;
        renderer.toneMapping=THREE.NoToneMapping;
        scenes={mars:createLandscape('mars'),earth:createLandscape('earth')};
        styleCanvas(canvas);
        canvas.dataset.testid='mars-sunset-webgl-canvas';
        canvas.addEventListener('webglcontextlost',onContextLost);
        host.append(canvas);host.dataset.rendererMode='webgl';
      }
    }catch {releaseWebGL();}
  }
  if(!renderer)enableFallback();
  resize();
  const observer=new ResizeObserver(()=>{
    if(raf)cancelAnimationFrame(raf);
    raf=requestAnimationFrame(()=>{raf=0;resize();});
  });
  observer.observe(host);

  return {
    get mode(){return renderer?'webgl':'2d';},
    render(state){
      const changed=state.t!==last.t||state.azimuthDeg!==last.azimuthDeg||state.elevationDeg!==last.elevationDeg||
        state.compare!==last.compare||state.stacked!==last.stacked||state.playing!==last.playing;
      last={...state};
      if(renderer&&renderer.getPixelRatio()!==preferredRatio())renderer.setPixelRatio(preferredRatio());
      if(changed)draw();
    },
    getLayout(){return layout;},
    project(slot,planet){
      const viewport=layout.find(v=>v.planet===planet);
      return viewport?projected(last,viewport,slot):null;
    },
    hitTest(clientX,clientY){
      if(!last.collecting)return null;
      const rect=host.getBoundingClientRect();
      let nearest:SunsetSlot|null=null,dist=24;
      for(const viewport of layout){
        for(const slot of SLOTS){
          const p=projected(last,viewport,slot);if(!p)continue;
          const d=Math.hypot(clientX-rect.left-host.clientLeft-p.x,clientY-rect.top-host.clientTop-p.y);
          if(d<dist){nearest=slot;dist=d;}
        }
      }
      return nearest;
    },
    async capture(t){
      if(disposed)return undefined;
      const image=document.createElement('canvas');
      const w=1280,h=480;
      image.width=w;image.height=h;
      const ctx=image.getContext('2d');if(!ctx)return undefined;
      const state:MarsSunsetRenderState={t,azimuthDeg:SUNSET_CAPTURE_VIEW.azimuthDeg,elevationDeg:SUNSET_CAPTURE_VIEW.elevationDeg,
        compare:true,stacked:false,collecting:true,selected:SLOTS};
      try {
        if(renderer&&scenes&&webglCanvas&&!renderer.getContext().isContextLost()){
          try {
            renderer.setPixelRatio(displayRatio());
            renderer.setSize(w,h,false);
            renderWebGL(renderer,scenes,camera,w,h,state);
            ctx.drawImage(webglCanvas,0,0,w,h);
          }finally{
            renderer?.setPixelRatio(preferredRatio());
            renderer?.setSize(width,height,false);
            draw();
          }
        }else renderFallback(image,scratch,w,h,state,true);
        captureLabels(ctx,state,w,h);
        return await new Promise<Blob|undefined>(resolve=>image.toBlob(blob=>resolve(blob??undefined),'image/png'));
      }catch{return undefined;}
    },
    dispose(){
      if(disposed)return;
      disposed=true;observer.disconnect();if(raf)cancelAnimationFrame(raf);
      releaseWebGL();fallbackCanvas?.remove();fallbackCanvas=null;
      delete host.dataset.rendererMode;
      scratch.width=1;scratch.height=1;
    },
  };
}
