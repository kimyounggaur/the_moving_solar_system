import * as THREE from 'three';
import { SOLAR_ROTATION, solarRotationRate, sampleSolarRotation } from '../solar-rotation.js';
import type { SunRotationRenderMode } from './sunRotation';

type Mode=SunRotationRenderMode;
const RAD=Math.PI/180;
const az=-35*RAD, el=15*RAD;
const view=new THREE.Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el));
const right=new THREE.Vector3(Math.cos(az),0,-Math.sin(az));
const up=new THREE.Vector3().crossVectors(view,right).normalize();
const direction=(lat:number,lon:number)=>new THREE.Vector3(Math.cos(lat*RAD)*Math.sin(lon*RAD),Math.sin(lat*RAD),Math.cos(lat*RAD)*Math.cos(lon*RAD));
const shaderVert=`
varying vec3 n;
void main() { n = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }
`;
const shaderFrag=`
uniform sampler2D map;
uniform float day;
uniform float loaded;
varying vec3 n;
void main() {
  vec3 p = normalize(n);
  float phi = asin(p.y);
  float s=sin(phi); float ss=s*s;
  float rate=14.437-1.48*ss-2.99*ss*ss;
  float lon=atan(p.x,p.z)-radians(rate*day);
  float u=fract(lon/6.28318530718+0.75);
  vec3 tex=texture2D(map,vec2(u,phi/3.14159265359+.5)).rgb;
  vec3 c=mix(vec3(.96,.42,.07),tex,loaded);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}
`;
export type SunRotationRenderer = {render(day:number):void;dispose():void;mode:Mode};
export function createSunRotationRenderer(host:HTMLElement,forceFallback:boolean,onMode:(mode:Mode)=>void):SunRotationRenderer {
  let renderer:THREE.WebGLRenderer|undefined,scene:THREE.Scene|undefined,camera:THREE.OrthographicCamera|undefined,material:THREE.ShaderMaterial|undefined,geometry:THREE.SphereGeometry|undefined;
  let texture:THREE.Texture|undefined,canvas:HTMLCanvasElement|undefined,overlay:HTMLCanvasElement|undefined,context:CanvasRenderingContext2D|null=null;
  let mode:Mode='text', day=0, disposed=false;
  const rendererHost=document.createElement('div');rendererHost.className='sr-visual-canvas';host.append(rendererHost);
  const createOverlay=()=>{
    overlay=document.createElement('canvas');overlay.className='sr-visual-overlay';
    context=overlay.getContext('2d');if(context)rendererHost.append(overlay);
  };
  const destroyWebgl=()=>{
    if(renderer){
      renderer.domElement.removeEventListener('webglcontextlost',lost);
      renderer.dispose();renderer.domElement.remove();
    }
    texture?.dispose();geometry?.dispose();material?.dispose();
    renderer=undefined;geometry=undefined;texture=undefined;material=undefined;scene=undefined;camera=undefined;
  };
  function lost(event:Event){event.preventDefault();destroyWebgl();fallback();render(day);}
  function fallback(){
    mode=context?'2d':'text';
    onMode(mode);
  }
  try {createOverlay();} catch { context=null; }
  if(!forceFallback&&context){
    try{
      renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
      renderer.domElement.className='sr-visual-webgl';renderer.domElement.addEventListener('webglcontextlost',lost);
      rendererHost.prepend(renderer.domElement);renderer.setClearColor(0x000000,0);
      scene=new THREE.Scene();camera=new THREE.OrthographicCamera(-1,1,1,-1,.01,10);camera.position.copy(view.clone().multiplyScalar(4));camera.up.copy(up);camera.lookAt(0,0,0);
      geometry=new THREE.SphereGeometry(1,64,40);
      material=new THREE.ShaderMaterial({vertexShader:shaderVert,fragmentShader:shaderFrag,uniforms:{map:{value:null},day:{value:0},loaded:{value:0}}});
      scene.add(new THREE.Mesh(geometry,material));mode='webgl';onMode(mode);
      texture=new THREE.TextureLoader().load('/assets/system/tex/sun.webp',loaded=>{
        if(disposed||!material){loaded.dispose();return;}
        loaded.colorSpace=THREE.SRGBColorSpace;material.uniforms.map.value=loaded;material.uniforms.loaded.value=1;render(day);
      },undefined,()=>{});
      material.uniforms.map.value=texture;
    }catch{destroyWebgl();fallback();}
  } else fallback();
  function render(next:number){
    day=next;
    if(disposed||mode==='text'||!context||!overlay)return;
    const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);
    const dpr=Math.min(2,window.devicePixelRatio||1);
    const rw=Math.round(w*dpr),rh=Math.round(h*dpr);
    if(overlay.width!==rw||overlay.height!==rh){overlay.width=rw;overlay.height=rh;}
    context.setTransform(dpr,0,0,dpr,0,0);context.clearRect(0,0,w,h);
    const radius=Math.min(w,h)*.39,cx=w/2,cy=h/2;
    if(renderer&&camera&&scene&&material){
      if(renderer.getPixelRatio()!==dpr)renderer.setPixelRatio(dpr);
      const size=renderer.getSize(new THREE.Vector2());if(size.x!==w||size.y!==h)renderer.setSize(w,h,false);
      camera.left=-w/(2*radius);camera.right=w/(2*radius);camera.top=h/(2*radius);camera.bottom=-h/(2*radius);camera.updateProjectionMatrix();
      material.uniforms.day.value=day;
      try{renderer.render(scene,camera);}catch{destroyWebgl();fallback();}
    }
    const c=context;
    if(mode==='2d'){
      const gradient=c.createRadialGradient(cx-radius*.24,cy-radius*.24,radius*.1,cx,cy,radius);
      gradient.addColorStop(0,'#ffd17a');gradient.addColorStop(.52,'#fc9638');gradient.addColorStop(1,'#b74615');
      c.beginPath();c.arc(cx,cy,radius,0,Math.PI*2);c.fillStyle=gradient;c.fill();
    }
    const projected=(p:THREE.Vector3)=>[cx+radius*p.dot(right),cy-radius*p.dot(up),p.dot(view)] as const;
    const line=(base:number,fixed:boolean)=>{
      c.beginPath();let connected=false;
      for(let lat=-89;lat<=89;lat+=1){
        const [x,y,z]=projected(direction(lat,base+(fixed?0:solarRotationRate(lat)*day)));
        if(z<0){connected=false;continue;}
        if(!connected)c.moveTo(x,y);else c.lineTo(x,y);connected=true;
      }
      c.strokeStyle=fixed?'#ffffff':base===0?'#fff2b2':'rgba(255,230,195,.38)';
      c.lineWidth=fixed?1.8:base===0?2.6:1;
      c.setLineDash(fixed?[5,5]:[]);c.stroke();c.setLineDash([]);
    };
    for(let lon=30;lon<360;lon+=30)line(lon,false);
    line(0,false);line(0,true);
    for(const marker of sampleSolarRotation(day)){
      const [x,y,z]=projected(direction(marker.latitude,marker.degrees));
      if(z<0)continue;
      const mark=Math.min(9,Math.max(5,radius*.055));
      c.beginPath();
      if(marker.shape==='circle')c.arc(x,y,mark,0,Math.PI*2);
      else if(marker.shape==='triangle'){c.moveTo(x,y-mark);c.lineTo(x+mark,y+mark);c.lineTo(x-mark,y+mark);c.closePath();}
      else c.rect(x-mark,y-mark,mark*2,mark*2);
      c.strokeStyle='#0b141c';c.lineWidth=3;c.fillStyle=marker.color;c.fill();c.stroke();
      c.font='bold 14px sans-serif';c.textAlign='left';c.lineJoin='round';c.lineWidth=4;c.strokeStyle='#0b141c';c.strokeText(marker.label,x+mark+4,y-7);c.fillStyle=marker.color;c.fillText(marker.label,x+mark+4,y-7);
    }
  }
  const resize=new ResizeObserver(()=>render(day));resize.observe(host);
  return {get mode(){return mode;},render,dispose(){disposed=true;resize.disconnect();destroyWebgl();canvas?.remove();rendererHost.remove();}};
}
