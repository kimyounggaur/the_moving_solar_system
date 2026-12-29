import * as T from 'three';
import tiers from '../../texture-tiers.json' with { type: 'json' };
import { hashString, mulberry32 } from '../core/random';
import { DEG, direction, type StageMount } from './types';
import { graphicsEnabled } from '../../graphics/config.js';
import { atmosphereProfile, makeScatteringDome } from '../../graphics/atmosphere.js';

export function discArt(name:string) {
  const canvas = document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d')!;
  const earth = /지구|earth/i.test(name), mars=/화성|mars/i.test(name);
  const giant = /목성|토성|jupiter|saturn/i.test(name);
  const rng = mulberry32(hashString(name));
  const gradient = ctx.createRadialGradient(83,63,4,128,128,128);
  gradient.addColorStop(0,earth?'#7bcbff':mars?'#f6c195':giant?'#f6e6bc':'#f2eff0');
  gradient.addColorStop(1,earth?'#1a63a5':mars?'#963f22':giant?'#bf9275':'#948a82');
  ctx.save();
  ctx.beginPath();ctx.arc(128,128,126,0,Math.PI*2);ctx.clip();
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,256,256);
  for(let i=0;i<85;i++) {
    ctx.beginPath();
    const x=rng()*256, y=rng()*256;
    ctx.fillStyle=giant?(i%2?'#6c302c44':'#ffebc666')
      :earth?(i<40?'#84a868aa':'#e6fbffbb'):i%2?'#8a45342b':'#441e1e22';
    if(giant) ctx.ellipse(128,y,164,1+rng()*5,0,0,2*Math.PI);
    else ctx.ellipse(x,y,5+rng()*28,1+rng()*(earth&&i>40?4:14),rng()-.5,0,Math.PI*2);
    ctx.fill();
  }
  if(earth||mars) {
    ctx.fillStyle='#fff8ea99';
    ctx.beginPath();ctx.ellipse(128,12,51,8,-.04,0,Math.PI*2);ctx.fill();
  }
  const shade=ctx.createRadialGradient(56,62,0,62,70,197);
  shade.addColorStop(0,'#fffce138');shade.addColorStop(.55,'#080c2800');
  shade.addColorStop(.78,'#03091788');shade.addColorStop(1,'#00040bff');
  ctx.fillStyle=shade;ctx.fillRect(0,0,256,256);
  ctx.restore();
  return canvas;
}

function sunlight(haze:boolean) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d')!;
  const g=ctx.createRadialGradient(128,128,0,128,128,128);
  g.addColorStop(0,haze?'#fff7daaf':'#ffffffff');
  g.addColorStop(.04,haze?'#ffe5a888':'#fffae9ff');
  g.addColorStop(.13,haze?'#ffcb8755':'#fff3ce55');
  g.addColorStop(.35,'#ffb5701f');g.addColorStop(1,'#ffaa6600');
  ctx.fillStyle=g;ctx.fillRect(0,0,256,256);
  return canvas;
}

function sprite(map: HTMLCanvasElement, size:number, position:T.Vector3) {
  const texture=new T.CanvasTexture(map);
  texture.colorSpace=T.SRGBColorSpace;
  const plane = new T.Sprite(new T.SpriteMaterial({
    map:texture, transparent:true, fog:false, toneMapped:false, depthWrite:false,
  }));
  plane.position.copy(position);
  plane.scale.setScalar(size);
  plane.renderOrder=-1;
  return plane;
}

export function buildSky(scene:T.Scene, {card,site}: StageMount, low:boolean, invalidate:()=>void) {
  const group = new T.Group();
  const sun = new T.Vector3(...direction(site.sun));
  const air=card.atmosphere;
  if(air) {
    const {top,horizon,fogDensity} = air.sky;
    scene.background = new T.Color(horizon);
    const scatter=graphicsEnabled('scattering',card.bodyId);
    scene.fog = new T.FogExp2(horizon,fogDensity*(scatter?atmosphereProfile(card.bodyId).fogMultiplier:1));
    const mobile=low||matchMedia('(pointer:coarse)').matches||Math.min(innerWidth,innerHeight)<=768;
    const dome = scatter?makeScatteringDome({bodyId:card.bodyId,top,horizon,sun,mobile,radius:500}).mesh:new T.Mesh(new T.SphereGeometry(500,32,16),
      new T.ShaderMaterial({
        side:T.BackSide, depthWrite:false, toneMapped:false,
        uniforms:{zenith:{value:new T.Color(top)},horizon:{value:new T.Color(horizon)}},
        vertexShader:`varying float h;
          void main(){ h=position.y/500.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader:`varying float h;
          uniform vec3 zenith; uniform vec3 horizon;
          void main() {
            gl_FragColor=vec4(mix(horizon,zenith,pow(max(0.,h),.55)),1.);
            #include <colorspace_fragment>
          }`,
      }));
    dome.renderOrder=-5;
    group.add(dome);
  } else {
    scene.background=new T.Color(0x030510);
    const random=mulberry32(hashString(site.id));
    const coords:number[]=[],colors:number[]=[];
    for(let i=0;i<(low?700:1600);i++){
      const a=random()*Math.PI*2, y=random(), r=Math.sqrt(1-y*y);
      const c=.23+random()**2*.77;
      coords.push(452*Math.cos(a)*r,452*y,452*Math.sin(a)*r);
      colors.push(c*.84,c*.91,c);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(coords,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    const stars=new T.Points(g,new T.PointsMaterial({size:1.2,sizeAttenuation:false,vertexColors:true,toneMapped:false,depthWrite:false}));
    stars.renderOrder=-4;
    group.add(stars);
  }
  const feature=site.skyFeature;
  if(feature) {
    const angle=feature.diameterDeg*DEG;
    const position=new T.Vector3(...direction(feature)).multiplyScalar(365);
    const fallback=sprite(discArt(feature.name),2*365*Math.tan(angle/2),position);
    group.add(fallback);
    // Reuse the local orbital-view texture. Keep the diagram visible if the
    // cached material is missing, including during disconnected lessons.
    const id=feature.name==='화성'?'mars':feature.name==='지구'?'earth_day':'';
    const asset=tiers.images.find(entry=>entry.id===id&&entry.width===512);
    if(asset && /^https?:$/.test(location.protocol)) {
      const url=(import.meta.env.BASE_URL||'/')+asset.url;
      const mat=new T.MeshLambertMaterial({fog:false,emissive:0x141416});
      const globe=new T.Mesh(new T.SphereGeometry(365*Math.sin(angle/2),48,32),mat);
      globe.position.copy(position);
      globe.visible=false;
      group.add(globe);
      let live=true;
      mat.addEventListener('dispose',()=>{live=false;});
      mat.map=new T.TextureLoader().load(url,()=>{
        if(!live)return;
        globe.visible=true;
        fallback.visible=false;
        invalidate();
      });
      mat.map.colorSpace=T.SRGBColorSpace;
    }
  }
  const hazy = card.bodyId==='titan' || card.bodyId==='venus';
  if(card.bodyId!=='titan'||!graphicsEnabled('scattering',card.bodyId)){
    const sunlightSprite=sprite(sunlight(hazy),hazy?256:Math.max(12,76/card.sunDistanceAu),sun.clone().multiplyScalar(375));
    sunlightSprite.name='local sun glow';
    group.add(sunlightSprite);
  }
  const key=new T.DirectionalLight(air?0xffedcc:0xfff7ee,hazy?1.39:2.64);
  key.position.copy(sun).multiplyScalar(62);
  scene.add(group,key,new T.HemisphereLight(air?air.sky.horizon:0xe8ecff,card.ground.dark,hazy?2.1:1.35));
  return group;
}
