import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  IO_TARGETS, IO_TERRAIN_BOUNDS, ioBallisticPosition, ioParticleLight, ioParticlePosition,
  ioTargetAt, ioTerrainHeight, ioThermalSignal, makeIoParticles,
} from './ioVolcano';

type FeatureId = 'hotspot' | 'control';
type Channel = 'optical' | 'thermal';
type Rgb = readonly [number, number, number];
export type IoVolcanoRenderState = { plumeTimeSec: number; channel: Channel; playing?: boolean };
type Options = {
  forceFallback?: boolean;
  onFallback?: (fallback:boolean)=>void;
  onLayout?: ()=>void;
};
export type IoVolcanoRenderer = {
  readonly mode: 'webgl' | '2d';
  readonly ready: boolean;
  render(state:IoVolcanoRenderState):void;
  project(feature:FeatureId):{x:number;y:number}|null;
  hitTest(clientX:number,clientY:number):FeatureId|null;
  dispose():void;
};

const LUT_URL = '/exploration/textures/thermal_relative_lut.png';
const TERRAIN_URL = '/exploration/models/io_hotspot_terrain.glb';
const SKY:Rgb = [5, 8, 14];
const X_STEPS=180, Z_STEPS=110;
type GroundColors = (x:number,z:number)=>Rgb|null;

const smooth=(a:number,b:number,x:number)=>{
  const t=THREE.MathUtils.clamp((x-a)/(b-a),0,1);
  return t*t*(3-2*t);
};
const mix = (a:number,b:number,t:number)=>a+(b-a)*t;
const mixRgb=(a:Rgb,b:Rgb,t:number):Rgb=>[
  mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t),
];

function disposeObject(root:THREE.Object3D) {
  const geometry = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse(node=>{
    if(node instanceof THREE.Mesh || node instanceof THREE.Points || node instanceof THREE.Line) {
      geometry.add(node.geometry);
      for(const material of Array.isArray(node.material)?node.material:[node.material])materials.add(material);
    }
  });
  for(const g of geometry)g.dispose();
  const textures=new Set<THREE.Texture>();
  for(const material of materials){
    for(const value of Object.values(material))if(value instanceof THREE.Texture)textures.add(value);
    material.dispose();
  }
  for(const texture of textures)texture.dispose();
}

/**
 * Map the authored sulfur-rich terrain's vertex colors into the lesson's
 * coordinates. The source is a small cutaway; the shared lesson heightfield
 * extends it to a visible horizon and supplies the common optical/thermal
 * raster and pick geometry. The old lava mesh is replaced by our ring mask.
 */
async function loadGroundColors(signal:AbortSignal):Promise<GroundColors|null> {
  const response=await fetch(TERRAIN_URL,{signal});
  if(!response.ok)throw new Error('terrain unavailable');
  const {scene} = await new GLTFLoader().parseAsync(await response.arrayBuffer(),'');
  try {
    scene.updateMatrixWorld(true);
    const surface=scene.getObjectByName('Io_SulfurRichSurface');
    const crater=scene.getObjectByName('Target_VolcanicHotspot');
    const control=scene.getObjectByName('Target_ControlSample');
    if(!(surface instanceof THREE.Mesh)||!crater||!control)return null;
    const geom=surface.geometry;
    const pos=geom.getAttribute('position'),color=geom.getAttribute('color');
    const gridSize=Math.round(Math.sqrt(pos?.count??0));
    if(!pos||!color||gridSize*gridSize!==pos.count||gridSize<2)return null;
    geom.computeBoundingBox();
    const bb=geom.boundingBox!;
    const spanX=bb.max.x-bb.min.x,spanZ=bb.max.z-bb.min.z;
    const colors=new Float32Array(gridSize*gridSize*3);
    const tint=new THREE.Color();
    for(let i=0;i<pos.count;i++){
      const u=Math.round((pos.getX(i)-bb.min.x)/spanX*(gridSize-1));
      const v=Math.round((pos.getZ(i)-bb.min.z)/spanZ*(gridSize-1));
      tint.setRGB(color.getX(i),color.getY(i),color.getZ(i)).convertLinearToSRGB();
      colors.set([tint.r,tint.g,tint.b],(v*gridSize+u)*3);
    }
    const a=surface.worldToLocal(crater.getWorldPosition(new THREE.Vector3()));
    const b=surface.worldToLocal(control.getWorldPosition(new THREE.Vector3()));
    const dx=b.x-a.x,dz=b.z-a.z;
    const scale=Math.hypot(.63,.31)/Math.hypot(dx,dz);
    const angle=Math.atan2(.31,.63)-Math.atan2(dz,dx);
    const cos=Math.cos(angle),sin=Math.sin(angle);
    return (x,z)=>{
      const tx=(x-.02)/scale,tz=(z-.14)/scale;
      const sx=a.x+tx*cos+tz*sin,sz=a.z-tx*sin+tz*cos;
      const u=(sx-bb.min.x)/spanX*(gridSize-1),v=(sz-bb.min.z)/spanZ*(gridSize-1);
      if(u<0||v<0||u>gridSize-1||v>gridSize-1)return null;
      const i=Math.min(gridSize-2,Math.floor(u)),j=Math.min(gridSize-2,Math.floor(v));
      const sample=(col:number,row:number):Rgb=>{
        const k=(row*gridSize+col)*3;
        return [colors[k],colors[k+1],colors[k+2]];
      };
      return mixRgb(mixRgb(sample(i,j),sample(i+1,j),u-i),mixRgb(sample(i,j+1),sample(i+1,j+1),u-i),v-j);
    };
  } finally { disposeObject(scene); }
}

async function loadPalette(signal:AbortSignal):Promise<Uint8Array> {
  const response=await fetch(LUT_URL,{signal});
  if(!response.ok)throw new Error('palette unavailable');
  const objectUrl=URL.createObjectURL(await response.blob());
  try {
    const image=new Image();
    image.src=objectUrl;
    await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=image.width;canvas.height=1;
    const ctx=canvas.getContext('2d');
    if(!ctx)throw new Error('palette decode failed');
    ctx.drawImage(image,0,Math.floor(image.height/2),image.width,1,0,0,image.width,1);
    return new Uint8Array(ctx.getImageData(0,0,image.width,1).data);
  }finally{URL.revokeObjectURL(objectUrl);}
}

// Failure-only defaults approximate the same cold-to-hot palette.
function defaultPalette() {
  const stops:[number,Rgb][]=[
    [0,[9,25,54]],[.22,[54,63,139]],[.45,[129,71,137]],[.64,[210,102,91]],
    [.78,[249,169,74]],[1,[255,250,205]],
  ];
  const data=new Uint8Array(1024*4);
  for(let i=0;i<1024;i++){
    const t=i/1023;
    const n=Math.max(1,stops.findIndex(stop=>stop[0]>=t));
    const [a,c]=stops[n-1],[b,d]=stops[n];
    data.set([...mixRgb(c,d,(t-a)/(b-a)),255],i*4);
  }
  return data;
}
function paletteColor(palette:Uint8Array,h:number):Rgb{
  const x=THREE.MathUtils.clamp(h,0,1)*(palette.length/4-1);
  const a=Math.floor(x)*4,b=Math.min(a+4,palette.length-4);
  const t=x-Math.floor(x);
  return [mix(palette[a],palette[b],t),mix(palette[a+1],palette[b+1],t),mix(palette[a+2],palette[b+2],t)];
}

function groundColor(x:number,z:number,source:GroundColors|null):Rgb {
  const patch=.52+.24*Math.sin(x*7+z*6)+.18*Math.sin(x*14-z*9)*Math.cos(x*10+z*8);
  const oxidized=smooth(.19,.83,patch);
  const sulfur=mixRgb([.55,.33,.19],[.92,.78,.39],oxidized);
  const redRing=1-smooth(.025,.18,Math.abs(Math.hypot(x*.81,z)-.58));
  const ochre=mixRgb(sulfur,[.57,.25,.16],redRing*.63);
  const authored=source?.(x,z);
  return authored?mixRgb(ochre,authored,.55):ochre;
}

function terrainGeometry(source:GroundColors|null) {
  const {minX,maxX,minZ,maxZ}=IO_TERRAIN_BOUNDS;
  const positions:number[]=[],colors:number[]=[],indices:number[]=[];
  for(let row=0;row<=Z_STEPS;row++){
    const z=mix(minZ,maxZ,row/Z_STEPS);
    for(let col=0;col<=X_STEPS;col++){
      const x=mix(minX,maxX,col/X_STEPS),y=ioTerrainHeight(x,z);
      positions.push(x,y,z);
      colors.push(...groundColor(x,z,source));
      if(row&&col){
        const d=row*(X_STEPS+1)+col,a=d-X_STEPS-2,b=a+1,c=d-1;
        indices.push(a,c,b,b,c,d);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function heightOnMesh(x:number,z:number) {
  const {minX,maxX,minZ,maxZ}=IO_TERRAIN_BOUNDS;
  const gx=THREE.MathUtils.clamp((x-minX)/(maxX-minX)*X_STEPS,0,X_STEPS);
  const gz=THREE.MathUtils.clamp((z-minZ)/(maxZ-minZ)*Z_STEPS,0,Z_STEPS);
  const i=Math.min(X_STEPS-1,Math.floor(gx)),j=Math.min(Z_STEPS-1,Math.floor(gz));
  const u=gx-i,v=gz-j;
  const x0=mix(minX,maxX,i/X_STEPS),x1=mix(minX,maxX,(i+1)/X_STEPS);
  const z0=mix(minZ,maxZ,j/Z_STEPS),z1=mix(minZ,maxZ,(j+1)/Z_STEPS);
  const b=ioTerrainHeight(x1,z0),c=ioTerrainHeight(x0,z1);
  if(u+v<=1)return ioTerrainHeight(x0,z0)*(1-u-v)+u*b+v*c;
  return ioTerrainHeight(x1,z1)*(u+v-1)+(1-v)*b+(1-u)*c;
}

const GROUND_VERTEX=/* glsl */`
varying vec3 vGround, vColor, vNormal;
void main(){
  vGround=position;
  vColor=color;
  vNormal=normal;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
}
`;
const GROUND_FRAGMENT=/* glsl */`
varying vec3 vGround, vColor, vNormal;
uniform sampler2D uPalette;
uniform float uCount, uHeat, uCold, uHot;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
void main(){
  vec2 p=vGround.xz;
  float rho=length((p-vec2(.02,.14))/vec2(.18,.12));
  float d=abs(rho-1.0)*.12;
  float mask=1.0-smoothstep(.012,.035,d);
  if(uHeat>.5){
    float signal=mix(uCold,uHot,mask);
    gl_FragColor=texture2D(uPalette,vec2((signal*(uCount-1.0)+.5)/uCount,.5));
    return;
  }
  float sun=smoothstep(-.20,.14,-vGround.x+.60*vGround.y);
  float normalLight=max(0.0,dot(normalize(vNormal),normalize(vec3(-.8,.46,-.38))));
  float broad=noise(p*22.0);
  float grit=noise(p*160.0);
  float rough=(.73+.31*broad+.09*grit);
  float cracks=pow(abs(sin((p.x*37.0-p.y*26.0)+noise(p*18.0)*5.0)),18.0);
  rough*=1.0-.19*cracks;
  vec3 color=vColor*(.085+sun*(.66+.24*normalLight))*rough;
  color+=vec3(.012,.015,.021);
  // A dark, cooling crust remains surrounded by the narrow incandescent rim.
  color=mix(color,vec3(.045,.027,.022),.78*(1.0-smoothstep(.84,1.0,rho)));
  float glow=mask*.48+exp(-length(p)*26.0)*.28;
  color=mix(color,vec3(.96,.36,.075),clamp(glow,0.0,.75));
  gl_FragColor=vec4(clamp(color,0.0,1.0),1.0);
}
`;

const PLUME_VERTEX=/* glsl */`
attribute float size;
attribute float alpha;
varying float vAlpha;
uniform float uHeight, uDpr;
void main(){
  vec4 p=modelViewMatrix*vec4(position,1.0);
  gl_Position=projectionMatrix*p;
  vAlpha=alpha;
  gl_PointSize=clamp(size*uHeight*.92*projectionMatrix[1][1]/(-p.z),2.2*uDpr,11.0*uDpr);
}
`;
const PLUME_FRAGMENT=/* glsl */`
varying float vAlpha;
void main(){
  float r=length(gl_PointCoord-.5)*2.0;
  float falloff=(1.0-smoothstep(.02,1.0,r))*0.70+0.30*exp(-r*r*13.0);
  vec3 color=mix(vec3(.56,.70,.78),vec3(.80,.87,.85),1.0-r);
  gl_FragColor=vec4(color,vAlpha*falloff);
}
`;
const STREAM_VERTEX=/* glsl */`
attribute float alpha;
attribute float wing;
varying float vAlpha, vWing;
void main(){
  vAlpha=alpha;vWing=wing;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
}
`;
const STREAM_FRAGMENT=/* glsl */`
varying float vAlpha,vWing;
void main(){
  float r=abs(vWing);
  float soft=1.0-smoothstep(.0,1.0,r);
  gl_FragColor=vec4(.61,.76,.82,vAlpha*soft*soft);
}
`;
const TRAIL_VERTEX=/* glsl */`
attribute float alpha;
varying float vAlpha;
void main(){vAlpha=alpha;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
`;
const TRAIL_FRAGMENT=/* glsl */`
varying float vAlpha;
void main(){gl_FragColor=vec4(.68,.80,.85,vAlpha);}
`;

const PARTICLES=768;
type ParticleFrame={
  points:Float32Array; sizes:Float32Array; alphas:Float32Array;
  trailPoints:Float32Array; trailAlphas:Float32Array;
  count:number; trails:number; streamPoints:Float32Array; streamAlpha:Float32Array; streamWing:Float32Array; streamCount:number; streamLines:{a:[number,number,number];b:[number,number,number];alpha:number;width:number}[];
};
const makeFrame=():ParticleFrame=>({
  points:new Float32Array(PARTICLES*3),sizes:new Float32Array(PARTICLES),alphas:new Float32Array(PARTICLES),
  trailPoints:new Float32Array(1024*3),trailAlphas:new Float32Array(1024),
  count:0,trails:0,streamPoints:new Float32Array(2400*3),streamAlpha:new Float32Array(2400),streamWing:new Float32Array(2400),streamCount:0,streamLines:[],
});

function representativeStreams(particles:ReturnType<typeof makeIoParticles>){
  const edges = (side:number) => particles.slice(0,96)
    .filter(p=>p.w>.32 && side*Math.cos(p.phi)>.86)
    .sort((a,b)=>b.w*Math.abs(Math.cos(b.phi))*b.u-a.w*Math.abs(Math.cos(a.phi))*a.u);
  return [
    ...edges(1).slice(0,3),
    ...edges(-1).slice(0,3),
    ...particles.slice(0,96).filter(p=>p.w<.09).slice(0,2),
  ];
}
function addStreamRibbon(frame:ParticleFrame,a:[number,number,number],b:[number,number,number],
  widthA:number,widthB:number,alphaA:number,alphaB:number){
  // The fixed side view looks along -Z, so the ribbon normal in XY is
  // perpendicular to the projected direction. Its vertices remain real
  // world points and the terrain depth test clips each fragment.
  const dx=b[0]-a[0],dy=b[1]-a[1];
  const length=Math.hypot(dx,dy);
  if(length<1e-5||frame.streamCount+6>2400)return;
  const nx=-dy/length,ny=dx/length;
  const wingPoint=(p:[number,number,number],width:number,sign:number):[number,number,number]=>
    [p[0]+nx*width*sign,p[1]+ny*width*sign,p[2]];
  const vertices=[
    [wingPoint(a,widthA,-1),-1,alphaA],[wingPoint(a,widthA,1),1,alphaA],[wingPoint(b,widthB,-1),-1,alphaB],
    [wingPoint(b,widthB,-1),-1,alphaB],[wingPoint(a,widthA,1),1,alphaA],[wingPoint(b,widthB,1),1,alphaB],
  ] as const;
  for(const [point,wing,alpha] of vertices){
    const i=frame.streamCount++;
    frame.streamPoints.set(point,i*3);frame.streamAlpha[i]=alpha;frame.streamWing[i]=wing;
  }
  frame.streamLines.push({a,b,alpha:(alphaA+alphaB)/2,width:(widthA+widthB)/2});
}

function fillFrame(frame:ParticleFrame,particles:ReturnType<typeof makeIoParticles>,
 representatives:ReturnType<typeof makeIoParticles>,t:number,limit:number){
  frame.count=frame.trails=frame.streamCount=0;frame.streamLines=[];
  // Representative streams show the full airborne portion of a continuous
  // sequence of identical ballistic parcels. A stream still starts from
  // zero length, shuts off after the last emission and disappears at impact.
  for(const stream of representatives){
    const begin=Math.max(0,t-8.5),end=Math.min(t,stream.landAge-.001);
    if(end<=begin)continue;
    const segments=28;
    const width=(age:number)=>stream.w<.09?.018+.014*smooth(0,1,age):.009+.027*smooth(0,1.7,age);
    const alpha=(age:number)=>Math.sqrt(ioParticleLight(stream,stream.b+age))*(stream.w<.09?.34:.25);
    for(let j=0;j<segments;j++){
      const ageA=mix(begin,end,j/segments),ageB=mix(begin,end,(j+1)/segments);
      const a=ioParticlePosition(stream,stream.b+ageA),b=ioParticlePosition(stream,stream.b+ageB);
      if(a&&b)addStreamRibbon(frame,a,b,width(ageA),width(ageB),alpha(ageA),alpha(ageB));
    }
  }
  // A tenuous cap follows the concentration of parcels near apogee.
  // Each cross-section evaluates the ballistic formula at a common age
  // (a cohort released together), across the fan of launch speeds. It
  // represents scattered dust density, not an opaque material surface.
  for(const age of [1.20,1.40]){
    if(t<age||t-age>8.5)continue;
    const segments=40;
    const cohortPoint=(index:number):[number,number,number]=>{
      const fraction=2*index/segments-1;
      const outward=Math.abs(fraction);
      const u=1.13-.11*Math.pow(outward,1.7);
      const w=.565*outward;
      return ioBallisticPosition(u,w,fraction<0?Math.PI:0,age);
    };
    const cohortAlpha=(p:[number,number,number],index:number)=>{
      const outward=Math.abs(2*index/segments-1);
      return .08*Math.sqrt(.14+.86*smooth(-.20,.14,-p[0]+.6*p[1]))*(1-smooth(.65,1,outward));
    };
    for(let j=0;j<segments;j++){
      const a=cohortPoint(j),b=cohortPoint(j+1);
      addStreamRibbon(frame,a,b,.038,.038,cohortAlpha(a,j),cohortAlpha(b,j+1));
    }
  }
  for(let i=0;i<Math.min(limit,particles.length);i++){
    const particle=particles[i];
    const position=ioParticlePosition(particle,t);
    if(!position)continue;
    const light=ioParticleLight(particle,t);
    if(light<=.001)continue;
    const index=frame.count++;
    frame.points.set(position,index*3);
    frame.sizes[index]=particle.size;
    frame.alphas[index]=Math.min(1,Math.sqrt(light)*.70);
    // A sparse deterministic subset leaves short ballistic streaks. These are
    // previous positions of the same particle, never a drawn future path.
    if(i%11!==0)continue;
    let next=position;
    for(let j=1;j<=5&&frame.trails+2<=1024;j++){
      const prior=ioParticlePosition(particle,t-j*.067);
      if(!prior)break;
      const intensity=.33*light*(1-(j-1)/5);
      frame.trailPoints.set(next,frame.trails*3);
      frame.trailAlphas[frame.trails++]=intensity;
      frame.trailPoints.set(prior,frame.trails*3);
      frame.trailAlphas[frame.trails++]=intensity*.75;
      next=prior;
    }
  }
}

function createScene(geometry:THREE.BufferGeometry,palette:Uint8Array,frame:ParticleFrame){
  const scene=new THREE.Scene();
  scene.background=new THREE.Color().setRGB(...SKY.map(v=>v/255) as [number,number,number],THREE.SRGBColorSpace);
  const lut=new THREE.DataTexture(palette,palette.length/4,1);
  lut.colorSpace=THREE.NoColorSpace;
  lut.minFilter=lut.magFilter=THREE.LinearFilter;lut.needsUpdate=true;
  const groundMaterial=new THREE.ShaderMaterial({
    vertexShader:GROUND_VERTEX,fragmentShader:GROUND_FRAGMENT,vertexColors:true,
    uniforms:{
      uPalette:{value:lut},uCount:{value:palette.length/4},uHeat:{value:0},
      uHot:{value:ioThermalSignal(.20,.14)},uCold:{value:ioThermalSignal(.65,.45)},
    },toneMapped:false,
  });
  const ground=new THREE.Mesh(geometry,groundMaterial);
  scene.add(ground);
  const streamGeo=new THREE.BufferGeometry();
  streamGeo.setAttribute('position',new THREE.BufferAttribute(frame.streamPoints,3).setUsage(THREE.DynamicDrawUsage));
  streamGeo.setAttribute('alpha',new THREE.BufferAttribute(frame.streamAlpha,1).setUsage(THREE.DynamicDrawUsage));
  streamGeo.setAttribute('wing',new THREE.BufferAttribute(frame.streamWing,1).setUsage(THREE.DynamicDrawUsage));
  const streamMaterial=new THREE.ShaderMaterial({
    vertexShader:STREAM_VERTEX,fragmentShader:STREAM_FRAGMENT,side:THREE.DoubleSide,
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,
  });
  const streams=new THREE.Mesh(streamGeo,streamMaterial);
  streams.frustumCulled=false;streams.renderOrder=1;scene.add(streams);
  const pointsGeo=new THREE.BufferGeometry();
  pointsGeo.setAttribute('position',new THREE.BufferAttribute(frame.points,3).setUsage(THREE.DynamicDrawUsage));
  pointsGeo.setAttribute('size',new THREE.BufferAttribute(frame.sizes,1).setUsage(THREE.DynamicDrawUsage));
  pointsGeo.setAttribute('alpha',new THREE.BufferAttribute(frame.alphas,1).setUsage(THREE.DynamicDrawUsage));
  const plumeMaterial=new THREE.ShaderMaterial({
    vertexShader:PLUME_VERTEX,fragmentShader:PLUME_FRAGMENT,
    uniforms:{uHeight:{value:400},uDpr:{value:1}},transparent:true,depthWrite:false,toneMapped:false,
    blending:THREE.AdditiveBlending,
  });
  const points=new THREE.Points(pointsGeo,plumeMaterial);
  points.frustumCulled=false;points.renderOrder=2;scene.add(points);
  const trailsGeo=new THREE.BufferGeometry();
  trailsGeo.setAttribute('position',new THREE.BufferAttribute(frame.trailPoints,3).setUsage(THREE.DynamicDrawUsage));
  trailsGeo.setAttribute('alpha',new THREE.BufferAttribute(frame.trailAlphas,1).setUsage(THREE.DynamicDrawUsage));
  const trailMaterial=new THREE.ShaderMaterial({
    vertexShader:TRAIL_VERTEX,fragmentShader:TRAIL_FRAGMENT,transparent:true,depthWrite:false,
    blending:THREE.AdditiveBlending,toneMapped:false,
  });
  const trails=new THREE.LineSegments(trailsGeo,trailMaterial);
  trails.frustumCulled=false;trails.renderOrder=1;scene.add(trails);
  return {scene,ground,groundMaterial,points,trails,streams,plumeMaterial,lut};
}

function updateScene(scene:ReturnType<typeof createScene>,frame:ParticleFrame,channel:Channel,height:number,dpr:number){
  scene.groundMaterial.uniforms.uHeat.value=channel==='thermal'?1:0;
  scene.points.visible=scene.trails.visible=scene.streams.visible=channel==='optical';
  if(channel==='thermal')return;
  scene.plumeMaterial.uniforms.uHeight.value=height*dpr;
  scene.plumeMaterial.uniforms.uDpr.value=dpr;
  scene.points.geometry.setDrawRange(0,frame.count);
  scene.trails.geometry.setDrawRange(0,frame.trails);
  scene.streams.geometry.setDrawRange(0,frame.streamCount);
  for(const obj of [scene.points,scene.trails,scene.streams]){
    for(const attr of Object.values(obj.geometry.attributes))attr.needsUpdate=true;
  }
}

function makeCamera(w:number,h:number){
  const aspect=w/h;
  const halfTan=Math.max(.205,.47/aspect);
  const camera=new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2*Math.atan(halfTan)),aspect,.08,20);
  camera.position.set(0,.82,3.5);camera.lookAt(0,.30,0);
  camera.updateMatrixWorld(true);
  return camera;
}
type ScreenPoint={x:number;y:number;reciprocal:number};
function screenPoint(camera:THREE.PerspectiveCamera,p:THREE.Vector3,w:number,h:number):ScreenPoint{
  const reciprocal=-1/p.clone().applyMatrix4(camera.matrixWorldInverse).z;
  const projected=p.project(camera);
  return {x:(projected.x*.5+.5)*w,y:(.5-.5*projected.y)*h,reciprocal};
}

/** Rasterize the same triangles as WebGL and cache the two static backgrounds.
 * Perspective-correct world XZ and depth keep thermal values and visibility
 * identical in the reduced-motion/context-loss path. */
function fallbackGround(geom:THREE.BufferGeometry,palette:Uint8Array,camera:THREE.PerspectiveCamera,w:number,h:number){
  const surface=document.createElement('canvas');
  surface.width=w;surface.height=h;
  const ctx=surface.getContext('2d')!;
  const optical=ctx.createImageData(w,h),thermal=ctx.createImageData(w,h);
  const depth=new Float32Array(w*h);
  for(let i=0;i<depth.length;i++){
    optical.data.set([...SKY,255],i*4);
    thermal.data.set([...SKY,255],i*4);
  }
  const pos=geom.getAttribute('position'),colors=geom.getAttribute('color');
  const indices=geom.getIndex()!;
  const projected=Array.from({length:pos.count},(_,i)=>screenPoint(camera,
    new THREE.Vector3().fromBufferAttribute(pos,i),w,h));
  for(let i=0;i<indices.count;i+=3){
    const ia=indices.getX(i),ib=indices.getX(i+1),ic=indices.getX(i+2);
    const a=projected[ia],b=projected[ib],c=projected[ic];
    const area=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);
    if(Math.abs(area)<1e-9)continue;
    const minX=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x)));
    const maxX=Math.min(w-1,Math.ceil(Math.max(a.x,b.x,c.x)));
    const minY=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y)));
    const maxY=Math.min(h-1,Math.ceil(Math.max(a.y,b.y,c.y)));
    for(let py=minY;py<=maxY;py++)for(let px=minX;px<=maxX;px++){
      const u=((b.y-c.y)*(px+.5-c.x)+(c.x-b.x)*(py+.5-c.y))/area;
      const v=((c.y-a.y)*(px+.5-c.x)+(a.x-c.x)*(py+.5-c.y))/area;
      const q=1-u-v;
      if(Math.min(u,v,q)<-1e-7)continue;
      const ua=u*a.reciprocal,vb=v*b.reciprocal,qc=q*c.reciprocal,d=ua+vb+qc;
      const pixel=py*w+px;
      if(d<=depth[pixel])continue;
      depth[pixel]=d;
      const x=(pos.getX(ia)*ua+pos.getX(ib)*vb+pos.getX(ic)*qc)/d;
      const y=(pos.getY(ia)*ua+pos.getY(ib)*vb+pos.getY(ic)*qc)/d;
      const z=(pos.getZ(ia)*ua+pos.getZ(ib)*vb+pos.getZ(ic)*qc)/d;
      thermal.data.set([...paletteColor(palette,ioThermalSignal(x,z)),255],pixel*4);
      const tint:Rgb=[
        (colors.getX(ia)*ua+colors.getX(ib)*vb+colors.getX(ic)*qc)/d,
        (colors.getY(ia)*ua+colors.getY(ib)*vb+colors.getY(ic)*qc)/d,
        (colors.getZ(ia)*ua+colors.getZ(ib)*vb+colors.getZ(ic)*qc)/d,
      ];
      const sun=smooth(-.20,.14,-x+.6*y);
      const rough=.87+.10*Math.sin(x*77+z*91)*Math.cos(z*66-x*48);
      const lit=tint.map(c=>(c*(.085+.78*sun)*rough+.014)) as unknown as Rgb;
      const rho=Math.hypot((x-.02)/.18,(z-.14)/.12);
      const crust=mixRgb(lit,[.045,.027,.022],.78*(1-smooth(.84,1,rho)));
      const mask=1-smooth(.012,.035,Math.abs(rho-1)*.12);
      const glow=mask*.48+Math.exp(-Math.hypot(x,z)*26)*.28;
      optical.data.set([...mixRgb(crust,[.96,.36,.075],glow).map(c=>c*255),255],pixel*4);
    }
  }
  ctx.putImageData(optical,0,0);
  const heat=document.createElement('canvas');heat.width=w;heat.height=h;
  heat.getContext('2d')!.putImageData(thermal,0,0);
  return {optical:surface,thermal:heat,depth,w,h};
}

function drawFallback(canvas:HTMLCanvasElement,bg:ReturnType<typeof fallbackGround>,camera:THREE.PerspectiveCamera,
  frame:ParticleFrame,channel:Channel){
  const ctx=canvas.getContext('2d')!;
  const {w,h,depth}=bg;
  ctx.globalCompositeOperation='source-over';
  ctx.globalAlpha=1;
  ctx.drawImage(bg[channel],0,0);
  if(channel==='thermal')return;
  function projected(buffer:Float32Array,i:number){
    const point=screenPoint(camera,new THREE.Vector3().fromArray(buffer,i*3),w,h);
    if(point.x<0||point.y<0||point.x>=w||point.y>=h)return null;
    return point.reciprocal>=depth[Math.floor(point.y)*w+Math.floor(point.x)]-.0001?point:null;
  }
  ctx.globalCompositeOperation='lighter';
  for(const stream of frame.streamLines){
    const a=screenPoint(camera,new THREE.Vector3(...stream.a),w,h);
    const b=screenPoint(camera,new THREE.Vector3(...stream.b),w,h);
    const mx=Math.floor((a.x+b.x)/2),my=Math.floor((a.y+b.y)/2);
    if(mx<0||mx>=w||my<0||my>=h||(a.reciprocal+b.reciprocal)/2<depth[my*w+mx]-.0001)continue;
    const px=stream.width*h*.5*camera.projectionMatrix.elements[5]*(a.reciprocal+b.reciprocal);
    ctx.strokeStyle='#9bbecf';ctx.lineCap='round';
    for(const scale of [1,.65,.32]){
      ctx.globalAlpha=stream.alpha*.30;
      ctx.lineWidth=Math.max(.5,px*scale);
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
    }
  }
  ctx.strokeStyle='#9ab9c7';ctx.lineWidth=.8;
  for(let i=0;i<frame.trails;i+=2){
    const a=projected(frame.trailPoints,i),b=projected(frame.trailPoints,i+1);
    if(!a||!b)continue;
    ctx.globalAlpha=frame.trailAlphas[i];
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
  }
  for(let i=0;i<frame.count;i++){
    const point=projected(frame.points,i);
    if(!point)continue;
    const r=THREE.MathUtils.clamp(frame.sizes[i]*h*.46*camera.projectionMatrix.elements[5]*point.reciprocal,1.1,5.5);
    const glow=ctx.createRadialGradient(point.x,point.y,0,point.x,point.y,r);
    glow.addColorStop(0,'#d3dcd8');glow.addColorStop(1,'rgba(120,170,185,0)');
    ctx.globalAlpha=frame.alphas[i];ctx.fillStyle=glow;
    ctx.fillRect(point.x-r,point.y-r,r*2,r*2);
  }
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
}

function newCanvas(mode:'webgl'|'2d'){
  const canvas=document.createElement('canvas');canvas.className='io-volcano-canvas';
  canvas.dataset.renderMode=mode;
  canvas.setAttribute('aria-hidden','true');
  canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;';
  return canvas;
}

export function createIoVolcanoRenderer(host:HTMLElement,options:Options={}):IoVolcanoRenderer {
  let mode:'webgl'|'2d'=options.forceFallback?'2d':'webgl';
  let canvas=newCanvas(mode);
  host.prepend(canvas);
  let renderer:THREE.WebGLRenderer|null=null;
  if(mode==='webgl'){
    try{
      renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});
      renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.NoToneMapping;
    }catch{
      mode='2d';const next=newCanvas(mode);canvas.replaceWith(next);canvas=next;
    }
  }
  let ready=false,disposed=false;
  let lastState:IoVolcanoRenderState={plumeTimeSec:0,channel:'optical'};
  let geometry:THREE.BufferGeometry|null=null;
  let scene:ReturnType<typeof createScene>|null=null;
  const frame=makeFrame();
  const particles=makeIoParticles(PARTICLES);
  const representatives=representativeStreams(particles);
  let palette:Uint8Array=defaultPalette();
  let background:ReturnType<typeof fallbackGround>|null=null;
  let camera=makeCamera(1,1);
  let width=0,height=0,lastDpr=0,lastSignature='';
  const raycaster=new THREE.Raycaster();
  let pickMesh:THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>|null=null;
  const abort=new AbortController();

  function draw(){
    if(disposed||!ready||!geometry)return;
    const w=Math.floor(host.clientWidth),h=Math.floor(host.clientHeight);
    if(w<1||h<1){lastSignature="";return;}
    const resized=width!==w||height!==h;
    if(resized){width=w;height=h;camera=makeCamera(w,h);}
    const isCompact=w<600||h<300;
    const dpr=mode==='webgl'?Math.min(window.devicePixelRatio||1,
      lastState.playing?(isCompact?1:1.25):1.5):Math.min(window.devicePixelRatio||1,1.5,Math.sqrt(620000/(w*h)));
    const quality=mode==='2d'?96:isCompact?256:768;
    const signature=[mode,w,h,dpr,lastState.channel,lastState.plumeTimeSec,quality].join('/');
    if(signature===lastSignature)return;
    lastSignature=signature;
    if(lastState.channel==='optical')fillFrame(frame,particles,representatives,lastState.plumeTimeSec,quality);
    if(renderer&&scene){
      if(resized||lastDpr!==dpr){
        renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);lastDpr=dpr;
      }
      updateScene(scene,frame,lastState.channel,h,dpr);
      renderer.render(scene.scene,camera);
    }else {
      const bw=Math.max(1,Math.round(w*dpr)),bh=Math.max(1,Math.round(h*dpr));
      if(!background||background.w!==bw||background.h!==bh){
        canvas.width=bw;canvas.height=bh;
        background=fallbackGround(geometry,palette,camera,bw,bh);
      }
      drawFallback(canvas,background,camera,frame,lastState.channel);
    }
    if(resized)options.onLayout?.();
  }
  function onLost(event:Event){
    event.preventDefault();
    if(disposed||mode==='2d')return;
    canvas.removeEventListener('webglcontextlost',onLost);
    renderer?.dispose();renderer=null;
    if(scene){
      scene.lut.dispose();
      // The ground geometry also belongs to the persisted CPU raster and picker.
      scene.points.geometry.dispose();scene.trails.geometry.dispose();scene.streams.geometry.dispose();
      scene.groundMaterial.dispose();scene.points.material.dispose();scene.trails.material.dispose();scene.streams.material.dispose();
      scene=null;
    }
    mode='2d';const next=newCanvas(mode);canvas.replaceWith(next);canvas=next;
    width=height=0;lastSignature='';
    lastState={...lastState,playing:false};draw();
    options.onFallback?.(true);options.onLayout?.();
  }
  if(mode==='webgl')canvas.addEventListener('webglcontextlost',onLost);

  const observer=new ResizeObserver(draw);
  observer.observe(host);
  const timer=window.setTimeout(()=>abort.abort(),2500);
  // Both assets are resolved before exposing interactive targets; the active
  // geometry and palette are immutable for this visit, even on a slow load.
  void Promise.all([
    loadGroundColors(abort.signal).catch(()=>null),
    loadPalette(abort.signal).catch(()=>null),
  ]).then(([source,loadedPalette])=>{
    if(disposed)return;
    window.clearTimeout(timer);
    palette=loadedPalette??palette;geometry=terrainGeometry(source);
    pickMesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
    if(renderer)scene=createScene(geometry,palette,frame);
    ready=true;draw();
    if(mode==='2d')options.onFallback?.(true);
    options.onLayout?.();
  });
  return {
    get mode(){return mode;},
    get ready(){return ready;},
    render(state){lastState={...state};draw();},
    project(feature){
      if(!ready||!width||!height)return null;
      const target=IO_TARGETS.find(t=>t.id===feature);
      if(!target)return null;
      const p=screenPoint(camera,new THREE.Vector3(target.x,heightOnMesh(target.x,target.z),target.z),width,height);
      if(p.reciprocal<=0||p.x<0||p.y<0||p.x>width||p.y>height)return null;
      return {x:p.x,y:p.y};
    },
    hitTest(clientX,clientY){
      if(!ready||!pickMesh)return null;
      const rect=canvas.getBoundingClientRect();
      if(clientX<rect.left||clientX>=rect.right||clientY<rect.top||clientY>=rect.bottom)return null;
      raycaster.setFromCamera(new THREE.Vector2(2*(clientX-rect.left)/rect.width-1,1-2*(clientY-rect.top)/rect.height),camera);
      const hit=raycaster.intersectObject(pickMesh,false)[0];
      return hit?ioTargetAt(hit.point.x,hit.point.z):null;
    },
    dispose(){
      if(disposed)return;
      disposed=true;
      window.clearTimeout(timer);abort.abort();observer.disconnect();
      canvas.removeEventListener('webglcontextlost',onLost);
      if(scene){disposeObject(scene.scene);scene.lut.dispose();}
      else geometry?.dispose();
      pickMesh?.material.dispose();
      renderer?.dispose();renderer?.forceContextLoss();
      renderer=null;scene=null;background=null;geometry=null;pickMesh=null;
      canvas.remove();
    },
  };
}
