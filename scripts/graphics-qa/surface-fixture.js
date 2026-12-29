import * as T from 'three';
import { prepareGround } from '../../src/landing/remaster/ground.js';
import { drawLandingGround } from '../../src/landing/remaster/ground-art.js';
import { attachGroundShadow } from '../../src/landing/remaster/ground-shadow.js';
import { sunDirection } from '../../src/landing/motion/camera.js';
import { LANDING_CARDS } from '../../src/landing/landing-core.js';
import { getSurfaceCard } from '../../src/surface/cards/index.ts';
import { attachSurfaceDetail,surfacePatch } from '../../src/graphics/surface.js';

export async function compareTerrain(bodyId,mobile) {
  const card=getSurfaceCard(bodyId), landing=LANDING_CARDS[bodyId];
  const ground=await prepareGround(bodyId,card.sites.at(-1).id);
  const scene=new T.Scene();
  scene.background=new T.Color(0x1b2027);
  const sun=sunDirection(landing);
  const directional=new T.DirectionalLight(0xfff1df,2.6);
  directional.position.copy(sun).multiplyScalar(100);
  scene.add(directional,new T.HemisphereLight(0xf0f5ff,0x554c46,.65));
  const {mesh}=drawLandingGround(scene,landing,mobile,{ground,part:()=>null,graphicsQualityLevel:0});
  const enhanced=mesh.material;
  const base=enhanced.clone();
  attachGroundShadow({material:base},ground,ground.anchor,ground.headingRad,sun,{enhanced:false})(0,0,true);
  ground.updateShadow(0,0,true);
  const camera=new T.PerspectiveCamera(56,800/500,.05,800);
  camera.position.set(4,5,-8);camera.lookAt(0,0,0);
  const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true,logarithmicDepthBuffer:true});
  renderer.setSize(800,500);renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1;
  const errors=[];
  renderer.debug.onShaderError=(gl,program,vertex,fragment)=>errors.push([
    gl.getProgramInfoLog(program),gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment)].join('\n'));
  const captures={};
  for (const [id,mat] of [['before',base],['after',enhanced]]) {
    mesh.material=mat;
    renderer.render(scene,camera);
    renderer.getContext().finish();
    captures[id]={png:renderer.domElement.toDataURL(),...renderer.info.render};
  }
  base.dispose();renderer.dispose();renderer.forceContextLoss();
  enhanced.dispose();
  return {captures,errors,vertexCount:mesh.geometry.attributes.position.count,indexCount:mesh.geometry.index.count};
}

export function compareSlopes(mobile) {
  const scene=new T.Scene();scene.background=new T.Color(0x1b2027);
  const sun=new T.DirectionalLight(0xfff1df,2.7);sun.position.set(-6,12,7);
  scene.add(sun,new T.HemisphereLight(0xffffff,0x888888,.7));
  const meshes=[];
  for(const [i,deg] of [0,45,80].entries()){
    const g=new T.PlaneGeometry(3.0,3.0,2,2);
    g.rotateX(-Math.PI/2+deg*Math.PI/180);
    g.translate(i*4-4,0,0);
    const pixels=new Uint8Array(128*128*4);
    for(let y=0;y<128;y++)for(let x=0;x<128;x++){
      const v=130+Math.floor(95*((x*31+y*19+x*y*7)%257)/257);
      pixels.set([v,v,v,255],(y*128+x)*4);
    }
    const uv=g.attributes.uv, pos=g.attributes.position;
    for(let v=0;v<uv.count;v++)uv.setXY(v,pos.getX(v)*.61,pos.getZ(v)*.61);
    const map=new T.DataTexture(pixels,128,128);
    map.wrapS=map.wrapT=T.RepeatWrapping;map.needsUpdate=true;
    const m=new T.MeshStandardMaterial({map,color:0x986343});
    const mesh=new T.Mesh(g,m);
    attachSurfaceDetail(mesh,{bodyId:'mars',mobile,seed:17});
    meshes.push({mesh,base:m.clone(),enhanced:m});scene.add(mesh);
  }
  const camera=new T.PerspectiveCamera(52,800/500,.05,100);
  camera.position.set(0,6,9);camera.lookAt(0,0,0);
  const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true,logarithmicDepthBuffer:true});
  renderer.setSize(800,500);renderer.toneMapping=T.ACESFilmicToneMapping;
  const errors=[],captures={};
  renderer.debug.onShaderError=(gl,program,vertex,fragment)=>errors.push([
    gl.getProgramInfoLog(program),gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment)].join('\n'));
  for(const id of ['before','after']){
    for(const row of meshes)row.mesh.material=id==='before'?row.base:row.enhanced;
    renderer.render(scene,camera);renderer.getContext().finish();
    captures[id]={png:renderer.domElement.toDataURL(),...renderer.info.render};
  }
  renderer.dispose();renderer.forceContextLoss();
  return {captures,errors};
}

export function checkLinkFallback() {
  const scene=new T.Scene();
  scene.add(new T.AmbientLight(0xffffff,1.5));
  const mesh=new T.Mesh(new T.PlaneGeometry(3,3).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0xa9a9a9}));
  scene.add(mesh);
  const pose={datumY:0,contacts:[{x:0,y:0,z:-1},{x:-1,y:0,z:1},{x:1,y:0,z:1}]};
  attachGroundShadow(mesh,pose,{x:0,z:0},0,new T.Vector3(1,1,0),{enhanced:true})(0,0,true);
  surfacePatch(mesh.material,'forced-test-link-failure',shader=>{shader.fragmentShader+='\nINVALID_TEST_TOKEN';});
  const camera=new T.PerspectiveCamera(54,1,.05,100);camera.position.set(0,3,3);camera.lookAt(0,0,0);
  const renderer=new T.WebGLRenderer({preserveDrawingBuffer:true,logarithmicDepthBuffer:true});
  renderer.setSize(128,128);
  let errors=0;
  renderer.debug.onShaderError=()=>{errors++;};
  renderer.render(scene,camera);
  const firstErrors=errors;
  renderer.render(scene,camera);
  const center=new Uint8Array(4);
  renderer.getContext().readPixels(64,64,1,1,renderer.getContext().RGBA,renderer.getContext().UNSIGNED_BYTE,center);
  const result={firstErrors,errors,center:[...center],key:mesh.material.customProgramCacheKey()};
  renderer.dispose();renderer.forceContextLoss();mesh.material.dispose();
  return result;
}
