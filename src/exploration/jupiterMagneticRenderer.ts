import * as THREE from 'three';
import {
  JUPITER_PROBE, jupiterFieldLine, jupiterFootprint, jupiterMoment, jupiterOvalVectors,
  jupiterProbe, projectJupiterNorth, type JupiterPhase, type JupiterUV, type JupiterRenderMode,
} from './jupiterMagnetic';
import type { Vec3 } from './types';

export type JupiterMagneticRenderState = {
  scene:'rotation'|'uv'|'connection'; spinAngleDeg:number; axes:boolean; phaseId:JupiterPhase;
  marks?:Partial<Record<JupiterPhase,JupiterUV>>; transition?:number; playing?:boolean;
};
type Bounds = {cx:number;cy:number;radius:number};
type Region = {x:number;y:number;width:number;height:number};
type RendererOptions = {forceFallback?:boolean;onMode?:(mode:JupiterRenderMode)=>void;onLayout?:()=>void};
export type JupiterMagneticRenderer = {
  readonly mode:JupiterRenderMode;
  render(state:JupiterMagneticRenderState):void;
  mapBounds():Bounds|null;
  mapGeometry():Bounds|null;
  hitTest(clientX:number,clientY:number):JupiterUV|null;
  dispose():void;
};
const DARK = '#080c16';
const AQUA = '#62e5e3';
const DEG = Math.PI/180;
const PLANET_TEX = '/assets/system/tex/jupiter.webp';
const IO_TEX = '/assets/system/tex/io.webp';
const INITIAL_STATE:JupiterMagneticRenderState={scene:'rotation',spinAngleDeg:0,axes:false,phaseId:'A'};
const MAX_FIELDS=8;
const SENSOR_LENGTH=.62;
const MOON_RADIUS=.075; // enlarged for legibility in connection view
const SPIN_AXIS:Vec3=[0,1,0];
const vec=(p:Vec3)=>new THREE.Vector3(...p);
const tuple=(v:THREE.Vector3):Vec3=>[v.x,v.y,v.z];
const mul=(p:Vec3,k:number):Vec3=>[p[0]*k,p[1]*k,p[2]*k];
const add=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const clamp=(v:number,low:number,high:number)=>Math.max(low,Math.min(high,v));
const smooth=(v:number)=>{const t=clamp(v,0,1);return t*t*(3-2*t);};
const OVAL_IN=jupiterOvalVectors(13.5).map(p=>projectJupiterNorth(p)!);
const OVAL_OUT=jupiterOvalVectors(16.5).map(p=>projectJupiterNorth(p)!);
const OVAL_MID=jupiterOvalVectors(15).map(p=>projectJupiterNorth(p)!);
const FIELD_SEEDS:Vec3[]=[[-2.18,0,0],[0,0,-2.18],[0,0,2.18],[1.53,0,1.53],[-1.53,0,-1.53],[1.53,0,-1.53],[-1.53,0,1.53]];
const NEAR_PATHS=FIELD_SEEDS.map(seed=>jupiterFieldLine(seed,0,96));
const ROTATION_ANGLE_ARC=Array.from({length:19},(_,i):Vec3=>[1.67*Math.sin(i/18*10*DEG),1.67*Math.cos(i/18*10*DEG),0]);

function makeCanvas(host?:HTMLElement):HTMLCanvasElement {
  const c=document.createElement('canvas');
  if(host){c.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none';c.setAttribute('aria-hidden','true');host.append(c);}
  return c;
}
function font(ctx:CanvasRenderingContext2D,size=11,weight=500){ctx.font=`${weight} ${size}px system-ui, sans-serif`;}
function text(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,color='#aab7ce',size=11,align:CanvasTextAlign='left',weight=500){
  font(ctx,size,weight);ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(value,x,y);
}
function line(ctx:CanvasRenderingContext2D,points:readonly {x:number;y:number}[],color:string,width=1,dash:number[]=[]){
  if(!points.length)return;ctx.save();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash(dash);ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(const p of points.slice(1))ctx.lineTo(p.x,p.y);ctx.stroke();ctx.restore();
}
function circle(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,color:string,stroke=false,width=1){
  ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);if(stroke){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}else{ctx.fillStyle=color;ctx.fill();}
}
function rounded(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number,fill:string,stroke?:string){
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
}
function arrow(ctx:CanvasRenderingContext2D,from:{x:number;y:number},to:{x:number;y:number},color:string,hollow=false,width=1.8,head=7){
  const dx=to.x-from.x,dy=to.y-from.y,d=Math.hypot(dx,dy);if(d<2)return;
  const x=dx/d,y=dy/d,tx=to.x-head*x,ty=to.y-head*y;
  line(ctx,[from,{x:tx,y:ty}],color,width);
  ctx.beginPath();ctx.moveTo(to.x,to.y);ctx.lineTo(tx-head*.5*y,ty+head*.5*x);ctx.lineTo(tx+head*.5*y,ty-head*.5*x);ctx.closePath();
  ctx.strokeStyle=color;ctx.fillStyle=hollow?DARK:color;ctx.lineWidth=1.4;ctx.fill();if(hollow)ctx.stroke();
}
function mapPixel(uv:JupiterUV,b:Bounds){return {x:b.cx+uv[0]*b.radius,y:b.cy-uv[1]*b.radius};}
function mapPath(ctx:CanvasRenderingContext2D,outline:readonly JupiterUV[],bounds:Bounds){
  outline.forEach((uv,i)=>{const p=mapPixel(uv,bounds);if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);});ctx.closePath();
}
function drawMapBase(ctx:CanvasRenderingContext2D,b:Bounds,compact=false){
  const {cx,cy,radius:r}=b;
  const glow=ctx.createRadialGradient(cx,cy,r*.05,cx,cy,r);glow.addColorStop(0,'#152b48');glow.addColorStop(.56,'#101d34');glow.addColorStop(1,'#0a1324');
  circle(ctx,cx,cy,r,'#273954',true);ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fillStyle=glow;ctx.fill();ctx.save();ctx.clip();
  // The graticule and both edges of the main oval use the pole projection from the model.
  for(let ratio=.2;ratio<=1.001;ratio+=.2)circle(ctx,cx,cy,r*ratio,'#50678555',true,.8);
  for(let degree=0;degree<360;degree+=30){const a=DEG*degree;line(ctx,[{x:cx,y:cy},{x:cx+r*Math.cos(a),y:cy-r*Math.sin(a)}],'#50678550',.7);}
  ctx.beginPath();mapPath(ctx,OVAL_OUT,b);mapPath(ctx,OVAL_IN,b);ctx.fillStyle='#638de0b3';ctx.fill('evenodd');
  ctx.beginPath();mapPath(ctx,OVAL_MID,b);ctx.strokeStyle='#a1c3ffbd';ctx.lineWidth=Math.max(1.15,r*.018);ctx.stroke();
  if(!compact){
    // Deterministic diffuse texture, entirely fixed between A and B.
    for(let i=0;i<55;i++){const a=i*2.39996323,rho=.05+.79*((i*31%57)/57),x=cx+r*rho*Math.cos(a),y=cy+r*rho*Math.sin(a);circle(ctx,x,y,Math.max(.5,r*.004),'#b6d3ff19');}
    for(const lat of [60,40])text(ctx,`${lat}°`,cx-5,cy+r*(90-lat)/50-7,'#8c9db8',10,'right');
  }
  circle(ctx,cx,cy,2,'#b2c9e5');line(ctx,[{x:cx-5,y:cy},{x:cx+5,y:cy}],'#a9bdd4');line(ctx,[{x:cx,y:cy-5},{x:cx,y:cy+5}],'#a9bdd4');ctx.restore();
  circle(ctx,cx,cy,r,'#64809e',true,1.3);
  if(compact)return;
  for(const [label,x,y,align] of [['0°',cx+r+9,cy,'left'],['90°',cx,cy-r-12,'center'],['180°',cx-r-9,cy,'right'],['270°',cx,cy+r+12,'center']] as const)text(ctx,label,x,y,'#aabbd2',11,align);
}
function drawSpot(ctx:CanvasRenderingContext2D,b:Bounds,phase:JupiterPhase){
  const {x,y}=mapPixel(jupiterFootprint(phase).uv,b),r=b.radius;
  const radius=r*.073,gradient=ctx.createRadialGradient(x,y,0,x,y,radius);gradient.addColorStop(0,'#f7fdff');gradient.addColorStop(.27,'#d8eeff');gradient.addColorStop(.61,'#8bcdffb5');gradient.addColorStop(1,'#729dff00');ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fillStyle=gradient;ctx.fill();circle(ctx,x,y,Math.max(1.6,r*.017),'#f8feff');
}
function drawMarks(ctx:CanvasRenderingContext2D,b:Bounds,marks:JupiterMagneticRenderState['marks'],compact=false){
  if(!marks)return;
  for(const phase of ['A','B'] as const){const uv=marks[phase];if(!uv)continue;
    const {x,y}=mapPixel(uv,b),size=Math.max(compact?4:7,b.radius*.045),color=phase==='A'?'#ffd08a':'#91f0d5';
    ctx.beginPath();if(phase==='A')ctx.arc(x,y,size,0,Math.PI*2);else{ctx.moveTo(x,y-size);ctx.lineTo(x+size,y);ctx.lineTo(x,y+size);ctx.lineTo(x-size,y);ctx.closePath();}ctx.lineWidth=compact?1.25:1.8;ctx.strokeStyle=color;ctx.stroke();
    text(ctx,phase,x+size+3,y-size-4,color,compact?9:12,'left',700);
  }
}

function rotationRegion(w:number,h:number):{main:Region;gauge:Region}{
  if(w>=530){const width=Math.max(170,Math.min(235,w*.29));return{main:{x:0,y:0,width:w-width-8,height:h},gauge:{x:w-width,y:8,width:width-8,height:h-16}};}
  const meterH=Math.min(158,Math.max(126,h*.4));return{main:{x:0,y:0,width:w,height:h-meterH},gauge:{x:8,y:h-meterH+3,width:w-16,height:meterH-10}};
}
function uvMapBounds(w:number,h:number):Bounds {
  const wide=w>=530;
  const x=wide?w*.57:w*.5;
  const available=wide?Math.min(x-w*.20,w-x-36):w*.5-27;
  return{cx:x,cy:h*.5-2,radius:Math.max(18,Math.min(available,(h-(wide?58:72))/2))};
}
function connectionRegion(w:number,h:number):{main:Region;inset:Bounds}{
  const wide=w>=530,r=Math.min(wide?65:44,h*.17),m=r+18;
  // Leave room for the classroom's persistent upper-left mode label.
  const inset={cx:m,cy:m+30,radius:r},below=m*2+31;
  return{main:wide?{x:m*2+12,y:0,width:Math.max(10,w-m*2-12),height:h}:{x:0,y:below,width:w,height:Math.max(10,h-below)},inset};
}
function cameraFor(region:Region,state:JupiterMagneticRenderState){
  const a=Math.max(.1,region.width/Math.max(region.height,1));
  const camera=new THREE.OrthographicCamera(-a,a,1,-1,.1,100);
  if(state.scene==='rotation'){
    const half=Math.max(1.85,2.75/a),center=new THREE.Vector3(.65,0,0),back=new THREE.Vector3(.02,.16,1).normalize();
    camera.position.copy(center).addScaledVector(back,12);camera.up.set(0,1,0);camera.lookAt(center);
    camera.left=-half*a;camera.right=half*a;camera.top=half;camera.bottom=-half;
  }else{
    const end=jupiterFootprint(state.phaseId).ioPosition,t=smooth(state.transition??1);
    const center=vec(mul(end,.47*t));const back=new THREE.Vector3(.9*t,1,.29*t).normalize();
    camera.position.copy(center).addScaledVector(back,18);camera.up.set(0,0,-1);camera.lookAt(center);
    const final=Math.max(3.8,4.5/a),half=mix(Math.max(1.22,1.22/a),final,t);camera.top=half;camera.bottom=-half;camera.left=-half*a;camera.right=half*a;
  }
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true);return camera;
}
function screenPoint(p:Vec3,camera:THREE.Camera,region:Region){const q=vec(p).project(camera);return{x:region.x+(q.x*.5+.5)*region.width,y:region.y+(1-q.y)*.5*region.height};}
function screenScale(camera:THREE.OrthographicCamera,region:Region){return region.height/(camera.top-camera.bottom);}
function labelAt(ctx:CanvasRenderingContext2D,label:string,p:{x:number;y:number},region:Region,color:string,dx=5,dy=-8){
  font(ctx,11);const length=ctx.measureText(label).width;
  const x=clamp(p.x+dx,region.x+5,region.x+region.width-length-5),y=clamp(p.y+dy,region.y+9,region.y+region.height-9);
  ctx.fillStyle='#08101de8';ctx.fillRect(x-3,y-7,length+6,14);text(ctx,label,x,y,color,11);
}
function drawGauge(ctx:CanvasRenderingContext2D,r:Region,state:JupiterMagneticRenderState){
  const reading=jupiterProbe(state.spinAngleDeg),old=jupiterProbe(0),tall=r.height>=205;
  rounded(ctx,r.x,r.y,r.width,r.height,9,'#101929','#334960');
  text(ctx,'자력계 · X–Y 측면',r.x+12,r.y+17,'#e0eef8',12,'left',650);
  const meter=tall?{cx:r.x+r.width*.5,cy:r.y+r.height*.43,radius:Math.min(r.width*.34,r.height*.24)}:{cx:r.x+r.width*.31,cy:r.y+r.height*.60,radius:Math.max(15,Math.min(r.width*.18,r.height*.32))};
  const {cx,cy,radius}=meter;
  circle(ctx,cx,cy,radius,'#0a1220');circle(ctx,cx,cy,radius,'#49647b',true);circle(ctx,cx,cy,radius*.5,'#40596b80',true);
  line(ctx,[{x:cx-radius,y:cy},{x:cx+radius,y:cy}],'#55708a');line(ctx,[{x:cx,y:cy-radius},{x:cx,y:cy+radius}],'#55708a');
  text(ctx,'+Y',cx,cy-radius-8,'#c3d5e7',10,'center');text(ctx,'+X',cx+radius+3,cy-8,'#c3d5e7',10);
  for(const [probe,color,hollow] of [[old,'#8292ac',true],[reading,AQUA,false]] as const){const [x,y]=probe.direction;arrow(ctx,{x:cx,y:cy},{x:cx+x*radius*.83,y:cy-y*radius*.83},color,hollow,hollow?1.3:2.3,7);}
  circle(ctx,cx,cy,2.4,'#dfedf3');
  const sx=tall?r.x+12:r.x+r.width*.55,sy=tall?r.y+r.height*.72:r.y+45;
  text(ctx,'시작',sx,sy,'#96a3b9');text(ctx,'현재',sx+42,sy,AQUA);
  text(ctx,'방향차',sx,sy+19,'#aab7ce',10);text(ctx,`${reading.angleFromStartDeg.toFixed(2)}°`,sx+49,sy+19,'#edf7fa',13,'left',650);
  text(ctx,'상대 세기',sx,sy+39,'#aab7ce',10);text(ctx,reading.magnitude.toFixed(5),sx+49,sy+39,'#edf7fa',12,'left',650);
  if(tall)text(ctx,`Z 성분 ${reading.vector[2].toFixed(5)}`,sx,sy+57,'#aab7ce',11);
}

function globeLabelOverlay(ctx:CanvasRenderingContext2D,region:Region,camera:THREE.OrthographicCamera,state:JupiterMagneticRenderState){
  if(state.scene==='rotation'){
    const probe=screenPoint(JUPITER_PROBE,camera,region);circle(ctx,probe.x,probe.y,6,'#e9f9f9',true,1.5);circle(ctx,probe.x,probe.y,2.2,AQUA);
    labelAt(ctx,'고정 탐사점 · 2 Rⱼ',probe,region,'#e4f4fa',-60,19);
    if(state.axes){const m=jupiterMoment(state.spinAngleDeg);labelAt(ctx,'자전축',screenPoint([0,1.84,0],camera,region),region,'#dce8f3',-25,-12);
      labelAt(ctx,'자기축',screenPoint(mul(m,1.84),camera,region),region,AQUA,m[0]>=0?12:-45,8);
      labelAt(ctx,'약 10°',screenPoint(mul(m,1.53),camera,region),region,'#d2e8e8',m[0]>=0?15:-50,22);
      text(ctx,'교육용 자기력선',region.x+10,region.y+region.height-10,AQUA,10);
    }
  }else{
    const f=jupiterFootprint(state.phaseId),io=screenPoint(f.ioPosition,camera,region),point=screenPoint(f.footprint,camera,region);
    const t=state.transition??1;
    if(t>.7){circle(ctx,io.x,io.y,Math.max(4,MOON_RADIUS*screenScale(camera,region)+2),'#f5cf8e',true,1.5);
      labelAt(ctx,`이오 · ${state.phaseId}`,io,region,'#ffe5a9',5,-13);
      labelAt(ctx,'연결 경로 모형',screenPoint(f.connection[Math.floor(f.connection.length*.55)],camera,region),region,AQUA,8,-8);
      text(ctx,'이오 크기 확대 표시',region.x+10,region.y+region.height-10,'#93a5bc',10);
    }
    circle(ctx,point.x,point.y,Math.max(2.4,screenScale(camera,region)*.025),'#effbff');
  }
}

type GlobeImage = {data:ImageData;width:number;height:number};
function readImage(img:HTMLImageElement):GlobeImage|null {
  const c=makeCanvas();c.width=Math.min(img.naturalWidth,1024);c.height=Math.min(img.naturalHeight,512);
  const ctx=c.getContext('2d',{willReadFrequently:true});if(!ctx)return null;ctx.drawImage(img,0,0,c.width,c.height);return{data:ctx.getImageData(0,0,c.width,c.height),width:c.width,height:c.height};
}
/** Orthographic CPU sphere, sampled from the same texture and orientation as the 3D sphere. */
function drawGlobe2d(ctx:CanvasRenderingContext2D,cache:HTMLCanvasElement,tex:GlobeImage|null,center:Vec3,radius:number,angle:number,camera:THREE.OrthographicCamera,region:Region,moon=false){
  const rp=screenScale(camera,region)*radius;if(rp<.2)return;
  const {x:cx,y:cy}=screenPoint(center,camera,region),n=clamp(Math.round(rp*2),12,230),raster=cache.getContext('2d');if(!raster)throw new Error('sphere canvas unavailable');
  if(cache.width!==n||cache.height!==n){cache.width=n;cache.height=n;}
  const image=raster.createImageData(n,n),data=image.data;
  const matrix=camera.matrixWorld.elements,c=Math.cos(angle*DEG),s=Math.sin(angle*DEG);
  const light=new THREE.Vector3(-.45,.7,1).normalize();
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const u=(i+.5)/n*2-1,v=1-(j+.5)/n*2,z0=1-u*u-v*v;if(z0<=0)continue;
    const depth=Math.sqrt(z0),x=matrix[0]*u+matrix[4]*v+matrix[8]*depth,y=matrix[1]*u+matrix[5]*v+matrix[9]*depth,z=matrix[2]*u+matrix[6]*v+matrix[10]*depth;
    const bx=c*x-s*z,bz=s*x+c*z,lat=Math.asin(clamp(y,-1,1)),lon=Math.atan2(bz,-bx),texU=(lon/(2*Math.PI)+1)%1;
    const shade=.38+.62*Math.max(0,x*light.x+y*light.y+z*light.z),k=(j*n+i)*4;
    let red:number,green:number,blue:number;
    if(tex){const a=Math.floor(texU*(tex.width-1)),b=Math.floor((.5-lat/Math.PI)*(tex.height-1)),p=4*(b*tex.width+a);red=tex.data.data[p];green=tex.data.data[p+1];blue=tex.data.data[p+2];}
    else if(moon){const tint=.6+.4*Math.cos(lat*14+lon*7)*Math.sin(lon*4);red=187+40*tint;green=135+48*tint;blue=72+26*tint;}
    else{const stripe=.53+.25*Math.sin(lat*26+.4*Math.sin(lon*4))+.17*Math.sin(lat*47+lon*2);red=172+60*stripe;green=116+76*stripe;blue=88+79*stripe;}
    data[k]=red*shade;data[k+1]=green*shade;data[k+2]=blue*shade;data[k+3]=255;
  }
  raster.putImageData(image,0,0);ctx.drawImage(cache,cx-rp,cy-rp,rp*2,rp*2);
}
function drawPath2d(ctx:CanvasRenderingContext2D,points:readonly Vec3[],camera:THREE.OrthographicCamera,region:Region,color:string,width:number,dash:number[],backHalf:boolean){
  // Draw back segments before the opaque globe, front segments after it. Both share the exact geometry.
  const back=tuple(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,2));
  let current:{x:number;y:number}[]=[];
  const flush=()=>{if(current.length>1)line(ctx,current,color,width,dash);current=[];};
  for(let n=1;n<points.length;n++){
    const a=points[n-1],b=points[n],d=(a[0]+b[0])*back[0]+(a[1]+b[1])*back[1]+(a[2]+b[2])*back[2];
    if((d<0)!==backHalf){flush();continue;}
    if(!current.length)current.push(screenPoint(a,camera,region));current.push(screenPoint(b,camera,region));
  }flush();
}
function rotationPaths(state:JupiterMagneticRenderState,count:number){
  const a=state.spinAngleDeg*DEG,c=Math.cos(a),s=Math.sin(a);
  const rotate=(p:Vec3):Vec3=>[p[0]*c+p[2]*s,p[1],-p[0]*s+p[2]*c];
  return [jupiterFieldLine(JUPITER_PROBE,state.spinAngleDeg,96),jupiterFieldLine(FIELD_SEEDS[0],state.spinAngleDeg,96),...NEAR_PATHS.slice(1,count-1).map(path=>path.map(rotate))];
}

class ThreeView {
  private readonly renderer:THREE.WebGLRenderer;
  private readonly scene=new THREE.Scene();
  private readonly material=new THREE.MeshStandardMaterial({color:0xd3ab85,roughness:.9,metalness:0});
  private readonly moonMaterial=new THREE.MeshStandardMaterial({color:0xe4be70,roughness:.95,metalness:0});
  private readonly sphere=new THREE.SphereGeometry(1,48,32);
  private readonly globe=new THREE.Mesh(this.sphere,this.material);
  private readonly moon=new THREE.Mesh(this.sphere,this.moonMaterial);
  private readonly guides=new THREE.Group();
  private readonly fieldLines:THREE.Line[]=[];
  private readonly traceMaterial=new THREE.LineBasicMaterial({color:0x72e1d9,transparent:true,opacity:.76});
  private readonly otherMaterial=new THREE.LineBasicMaterial({color:0x7fb8e7,transparent:true,opacity:.27});
  private readonly spinMaterial=new THREE.LineDashedMaterial({color:0xe4eff6,dashSize:.09,gapSize:.07,transparent:true,opacity:.84});
  private readonly axisMaterial=new THREE.LineBasicMaterial({color:0x76f0e0});
  private readonly linkMaterial=new THREE.LineDashedMaterial({color:0x8bf5e3,dashSize:.07,gapSize:.06});
  private readonly spinAxis:THREE.Line;
  private readonly magneticAxis:THREE.Line;
  private readonly arc:THREE.Line;
  private readonly connection:THREE.Line;
  private readonly fieldArrow=new THREE.ArrowHelper(vec([0,-1,0]),vec(JUPITER_PROBE),SENSOR_LENGTH,0x96f4e6,.16,.09);
  private readonly globeTexture:THREE.Texture[]=[];
  private disposed=false;
  private linkPhase:JupiterPhase|null=null;
  constructor(readonly canvas:HTMLCanvasElement,private readonly failed:()=>void){
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});this.renderer.setClearColor(DARK,1);this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    // ArrowHelper shares module-level static geometry by default. This classroom
    // owns its clone so disposing it cannot invalidate a flight arrow.
    this.fieldArrow.line.geometry=this.fieldArrow.line.geometry.clone();
    this.fieldArrow.cone.geometry=this.fieldArrow.cone.geometry.clone();
    this.scene.add(this.globe,this.moon,this.guides,this.fieldArrow);this.moon.scale.setScalar(MOON_RADIUS);
    this.scene.add(new THREE.HemisphereLight(0xfff5eb,0x4e5784,1.6));const sun=new THREE.DirectionalLight(0xffe9d1,2.6);sun.position.set(-4,6,9);this.scene.add(sun);
    for(let i=0;i<MAX_FIELDS;i++){const l=new THREE.Line(new THREE.BufferGeometry(),i===0?this.traceMaterial:this.otherMaterial);this.guides.add(l);this.fieldLines.push(l);}
    this.spinAxis=new THREE.Line(new THREE.BufferGeometry().setFromPoints([vec([0,-1.93,0]),vec([0,1.93,0])]),this.spinMaterial);this.spinAxis.computeLineDistances();
    this.magneticAxis=new THREE.Line(new THREE.BufferGeometry(),this.axisMaterial);this.arc=new THREE.Line(new THREE.BufferGeometry(),this.axisMaterial);this.connection=new THREE.Line(new THREE.BufferGeometry(),this.linkMaterial);
    this.guides.add(this.spinAxis,this.magneticAxis,this.arc);this.scene.add(this.connection);
    this.canvas.addEventListener('webglcontextlost',this.onLoss);
  }
  private readonly onLoss=(e:Event)=>{e.preventDefault();if(!this.disposed)this.failed();};
  setTexture(image:HTMLImageElement,moon:boolean){if(this.disposed)return;const t=new THREE.Texture(image);t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;t.anisotropy=Math.min(4,this.renderer.capabilities.getMaxAnisotropy());this.globeTexture.push(t);const m=moon?this.moonMaterial:this.material;m.color.setHex(0xffffff);m.map=t;m.needsUpdate=true;}
  setSize(w:number,h:number,dpr:number){if(this.disposed)return;this.renderer.setPixelRatio(dpr);this.renderer.setSize(w,h,false);}
  private updateLine(line:THREE.Line,points:readonly Vec3[]){
    const pos=line.geometry.getAttribute('position');
    if(!pos||pos.count!==points.length){line.geometry.dispose();line.geometry=new THREE.BufferGeometry().setFromPoints(points.map(vec));}
    else {for(let i=0;i<points.length;i++)pos.setXYZ(i,...points[i]);pos.needsUpdate=true;line.geometry.computeBoundingSphere();}
    if(line.material instanceof THREE.LineDashedMaterial){
      const attr=line.geometry.getAttribute('lineDistance');
      if(!attr||attr.count!==points.length)line.computeLineDistances();
      else{let distance=0;attr.setX(0,0);for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i];distance+=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);attr.setX(i,distance);
      }attr.needsUpdate=true;}
    }
  }
  render(state:JupiterMagneticRenderState,r:Region,camera:THREE.OrthographicCamera,fullHeight:number,fieldCount:number){
    if(this.disposed)return;
    const rotation=state.scene==='rotation';this.globe.rotation.y=rotation?state.spinAngleDeg*DEG:0;this.moon.visible=!rotation;this.guides.visible=rotation&&state.axes;this.fieldArrow.visible=rotation;this.connection.visible=!rotation;
    if(rotation){const moment=jupiterMoment(state.spinAngleDeg);this.fieldArrow.setDirection(vec(jupiterProbe(state.spinAngleDeg).direction));
      if(state.axes){const paths=rotationPaths(state,fieldCount);this.fieldLines.forEach((l,i)=>{l.visible=i<paths.length;if(l.visible)this.updateLine(l,paths[i]);});this.updateLine(this.magneticAxis,[mul(moment,-1.93),mul(moment,1.93)]);
        this.updateLine(this.arc,ROTATION_ANGLE_ARC.map(p=>tuple(vec(p).applyAxisAngle(vec(SPIN_AXIS),state.spinAngleDeg*DEG))));}
    }else{const f=jupiterFootprint(state.phaseId);this.moon.position.copy(vec(f.ioPosition));if(this.linkPhase!==state.phaseId){this.updateLine(this.connection,f.connection);this.linkPhase=state.phaseId;}}
    this.renderer.setScissorTest(false);this.renderer.clear();this.renderer.setViewport(r.x,fullHeight-r.y-r.height,r.width,r.height);this.renderer.setScissor(r.x,fullHeight-r.y-r.height,r.width,r.height);this.renderer.setScissorTest(true);this.renderer.render(this.scene,camera);this.renderer.setScissorTest(false);
  }
  dispose(){if(this.disposed)return;this.disposed=true;this.canvas.removeEventListener('webglcontextlost',this.onLoss);this.scene.traverse(obj=>{if(obj instanceof THREE.Line||obj instanceof THREE.Mesh)obj.geometry.dispose();});this.fieldArrow.dispose();for(const m of [this.material,this.moonMaterial,this.traceMaterial,this.otherMaterial,this.spinMaterial,this.axisMaterial,this.linkMaterial])m.dispose();for(const texture of this.globeTexture)texture.dispose();this.renderer.dispose();this.renderer.forceContextLoss();this.canvas.remove();}
}

function draw2dScene(ctx:CanvasRenderingContext2D,cache:HTMLCanvasElement,jupiter:GlobeImage|null,io:GlobeImage|null,state:JupiterMagneticRenderState,region:Region,camera:THREE.OrthographicCamera){
  ctx.save();ctx.beginPath();ctx.rect(region.x,region.y,region.width,region.height);ctx.clip();
  const rotation=state.scene==='rotation';
  const paths:{points:readonly Vec3[];color:string;width:number;dash:number[]}[]=[];
  if(rotation&&state.axes){
    const moment=jupiterMoment(state.spinAngleDeg);
    rotationPaths(state,4).forEach((points,i)=>paths.push({points,color:i===0?'#6ddedab8':'#87accd49',width:i===0?1.5:1,dash:[]}));
    paths.push({points:[[0,-1.93,0],[0,1.93,0]],color:'#e4eff6d0',width:1.25,dash:[4,5]},{points:[mul(moment,-1.93),mul(moment,1.93)],color:AQUA,width:1.5,dash:[]},
      {points:ROTATION_ANGLE_ARC.map(p=>tuple(vec(p).applyAxisAngle(vec(SPIN_AXIS),state.spinAngleDeg*DEG))),color:AQUA,width:1.1,dash:[]});
  }
  const footprint=jupiterFootprint(state.phaseId);
  if(!rotation)paths.push({points:footprint.connection,color:AQUA,width:1.5,dash:[4,4]});
  for(const p of paths)drawPath2d(ctx,p.points,camera,region,p.color,p.width,p.dash,true);
  drawGlobe2d(ctx,cache,jupiter,[0,0,0],1,rotation?state.spinAngleDeg:0,camera,region);
  for(const p of paths)drawPath2d(ctx,p.points,camera,region,p.color,p.width,p.dash,false);
  if(rotation){const reading=jupiterProbe(state.spinAngleDeg);arrow(ctx,screenPoint(JUPITER_PROBE,camera,region),screenPoint(add(JUPITER_PROBE,mul(reading.direction,SENSOR_LENGTH)),camera,region),'#96f4e6',false,2.4,8);}
  else drawGlobe2d(ctx,cache,io,footprint.ioPosition,MOON_RADIUS,0,camera,region,true);
  ctx.restore();
}
function backdrop(ctx:CanvasRenderingContext2D,w:number,h:number){
  ctx.fillStyle=DARK;ctx.fillRect(0,0,w,h);for(let i=0;i<65;i++){const x=(i*67.37)%w,y=(i*41.23)%h;circle(ctx,x,y,i%11===0?1:.5,i%9===0?'#b9c6db70':'#b8cbe32a');}
}
function orbitInset(ctx:CanvasRenderingContext2D,w:number,h:number,b:Bounds,phase:JupiterPhase){
  const wide=w>=530;
  // The inset uses the same body-fixed phase and angular orientation as the polar map.
  const r=wide?Math.min(45,w*.085):Math.min(20,(b.cy-b.radius-23)*.5);
  if(r<12)return;
  const cx=wide?w*.11:25+r,cy=wide?h*.57:18+r;
  circle(ctx,cx,cy,r,'#6d829477',true);circle(ctx,cx,cy,r*.169,'#d0b292');
  const ioAngle=jupiterFootprint(phase).ioLongitudeDeg*DEG;
  circle(ctx,cx+r*Math.cos(ioAngle),cy-r*Math.sin(ioAngle),3.7,'#ffdc9c');
  text(ctx,`이오 ${phase}`,cx,cy+r+12,'#d9c9a7',11,'center');
}

class JupiterRenderer implements JupiterMagneticRenderer {
  private readonly overlay:HTMLCanvasElement;
  private context:CanvasRenderingContext2D|null;
  private three:ThreeView|null=null;
  private readonly sphereCache=makeCanvas();
  private readonly uvCache=makeCanvas();
  private uvCacheKey='';
  private width=0;
  private height=0;
  private density=1;
  private gpuDensity=1;
  private fieldCount=MAX_FIELDS;
  private frameSamples:number[]=[];
  private lastFrame=0;
  private dead=false;
  private state=INITIAL_STATE;
  private bounds:Bounds|null=null;
  private lastLayout='';
  private readonly observer:ResizeObserver;
  private jupiterImage:GlobeImage|null=null;
  private ioImage:GlobeImage|null=null;
  private readonly imageLoads:HTMLImageElement[]=[];
  private currentMode:JupiterRenderMode='text';
  get mode(){return this.currentMode;}
  constructor(private readonly host:HTMLElement,private readonly options:RendererOptions){
    // Overlay always uses CSS coordinates. If creating it fails, textual controls still work.
    this.overlay=makeCanvas();this.overlay.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none';this.overlay.setAttribute('aria-hidden','true');
    this.context=this.overlay.getContext('2d');
    if(this.context){
      if(!options.forceFallback){const glCanvas=makeCanvas(host);
        try{this.three=new ThreeView(glCanvas,()=>this.use2d());}
        catch{glCanvas.remove();this.three=null;}
      }
      this.currentMode=this.three?'webgl':'2d';
      host.append(this.overlay);
    }
    this.observer=new ResizeObserver(()=>this.draw());this.observer.observe(host);
    if(this.context){this.loadImage(PLANET_TEX,false);this.loadImage(IO_TEX,true);}
    this.options.onMode?.(this.currentMode);
    this.draw();
  }
  private use2d(){
    if(this.dead||!this.three)return;const old=this.three;this.three=null;old.dispose();this.currentMode=this.context?'2d':'text';this.options.onMode?.(this.currentMode);this.draw();
  }
  private loadImage(url:string,moon:boolean){
    const image=new Image();this.imageLoads.push(image);
    image.onload=()=>{
      if(this.dead)return;
      try{const imageData=readImage(image);if(moon)this.ioImage=imageData;else this.jupiterImage=imageData;this.three?.setTexture(image,moon);}
      catch{this.use2d();}
      this.draw();
    };
    image.onerror=()=>{if(!this.dead)this.use2d();};image.src=url;
  }
  private updateSize(){
    const w=Math.max(1,this.host.clientWidth),h=Math.max(1,this.host.clientHeight),density=Math.min(window.devicePixelRatio||1,2);
    if(w===this.width&&h===this.height&&density===this.density)return;
    this.width=w;this.height=h;this.density=density;this.overlay.width=Math.round(w*density);this.overlay.height=Math.round(h*density);
    this.gpuDensity=Math.min(density,w<520?1:1.5);this.fieldCount=w<520?4:MAX_FIELDS;
    this.frameSamples=[];this.lastFrame=0;this.three?.setSize(w,h,this.gpuDensity);this.uvCacheKey='';
  }
  private adapt(){
    if(!this.three||!this.state.playing){this.lastFrame=0;this.frameSamples=[];return;}
    const now=performance.now();if(this.lastFrame)this.frameSamples.push(now-this.lastFrame);this.lastFrame=now;
    if(this.frameSamples.length<180)return;
    const budget=this.width<520?40:25,sorted=this.frameSamples.sort((a,b)=>a-b),p95=sorted[Math.floor(sorted.length*.95)];this.frameSamples=[];
    if(p95<=budget)return;
    if(this.gpuDensity>.61){this.gpuDensity=Math.max(.6,this.gpuDensity*.75);this.three.setSize(this.width,this.height,this.gpuDensity);}
    else this.fieldCount=4;
  }
  private updateLayout(b:Bounds|null){
    this.bounds=b;const key=b?`${b.cx},${b.cy},${b.radius}`:'';if(key===this.lastLayout)return;
    this.lastLayout=key;this.options.onLayout?.();
  }
  private drawPolar(ctx:CanvasRenderingContext2D,b:Bounds,compact=false){
    // Cache the constant map separately from the phase-dependent bright point and student markers.
    const key=`${b.radius},${this.density},${compact}`;
    if(key!==this.uvCacheKey){
      const side=Math.ceil((b.radius+38)*2*this.density);this.uvCache.width=side;this.uvCache.height=side;
      const off=this.uvCache.getContext('2d');if(off){off.setTransform(this.density,0,0,this.density,0,0);const c=side/(2*this.density);drawMapBase(off,{cx:c,cy:c,radius:b.radius},compact);this.uvCacheKey=key;}
    }
    if(this.uvCacheKey===key){const size=this.uvCache.width/this.density;ctx.drawImage(this.uvCache,b.cx-size/2,b.cy-size/2,size,size);}else drawMapBase(ctx,b,compact);
    drawSpot(ctx,b,this.state.phaseId);drawMarks(ctx,b,this.state.marks,compact);
  }
  private draw(){
    if(this.dead)return;
    this.updateSize();this.adapt();const {width:w,height:h,state}=this,ctx=this.context;
    if(!ctx){this.updateLayout(null);return;}
    ctx.setTransform(this.density,0,0,this.density,0,0);ctx.clearRect(0,0,w,h);
    try{
      if(state.scene==='uv'){
        if(this.three)this.three.canvas.style.visibility='hidden';backdrop(ctx,w,h);
        const b=uvMapBounds(w,h);this.drawPolar(ctx,b);orbitInset(ctx,w,h,b,state.phaseId);
        this.updateLayout(b);return;
      }
      this.updateLayout(null);
      if(this.three)this.three.canvas.style.visibility='visible';else backdrop(ctx,w,h);
      const rotation=state.scene==='rotation';
      const rotationLayout=rotation?rotationRegion(w,h):null,connectionLayout=rotation?null:connectionRegion(w,h);
      const base=rotationLayout?.main??connectionLayout!.main;
      const region=base;const camera=cameraFor(region,state);
      if(this.three)this.three.render(state,region,camera,h,this.fieldCount);
      else draw2dScene(ctx,this.sphereCache,this.jupiterImage,this.ioImage,state,region,camera);
      globeLabelOverlay(ctx,region,camera,state);
      if(rotation)drawGauge(ctx,rotationLayout!.gauge,state);
      else {
        const b=connectionLayout!.inset;this.drawPolar(ctx,b,true);text(ctx,'북극 확대',b.cx,b.cy+b.radius+13,'#d9e3f1',11,'center');
        if(w<530){text(ctx,'자외선 재현',b.cx+b.radius+12,b.cy-8,'#a9b9d2',11);text(ctx,'연결 경로 모형',b.cx+b.radius+12,b.cy+10,AQUA,11);}
      }
    }catch{
      if(this.three){this.use2d();return;}
      // A lost or disabled canvas must not make the lesson unusable.
      this.context=null;this.overlay.remove();this.currentMode='text';this.updateLayout(null);this.options.onMode?.('text');
    }
  }
  render(state:JupiterMagneticRenderState){if(this.dead)return;this.state=state;this.draw();}
  mapBounds(){return this.bounds;}
  mapGeometry(){const b=this.bounds;if(!b)return null;const rect=this.host.getBoundingClientRect();return{cx:rect.left+b.cx,cy:rect.top+b.cy,radius:b.radius};}
  hitTest(clientX:number,clientY:number):JupiterUV|null {const b=this.mapGeometry();if(!b||!Number.isFinite(clientX)||!Number.isFinite(clientY))return null;const uv:JupiterUV=[(clientX-b.cx)/b.radius,(b.cy-clientY)/b.radius];return Math.hypot(...uv)<=1?uv:null;}
  dispose(){if(this.dead)return;this.dead=true;this.observer.disconnect();for(const img of this.imageLoads){img.onload=null;img.onerror=null;if(!img.complete)img.removeAttribute('src');}this.three?.dispose();this.three=null;this.overlay.remove();this.uvCache.width=1;this.uvCache.height=1;this.sphereCache.width=1;this.sphereCache.height=1;this.context=null;this.jupiterImage=null;this.ioImage=null;}
}
export function createJupiterMagneticRenderer(host:HTMLElement,options:RendererOptions={}):JupiterMagneticRenderer|null{
  try{return new JupiterRenderer(host,options);}catch{options.onMode?.('text');return null;}
}
