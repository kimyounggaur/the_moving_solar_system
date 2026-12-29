// Offline-only fixed views of the actual landing terrain, lights, and sky.
// Reference pole positions and contour colouring are lab teaching aids.
import * as T from 'three';
import { LANDING_CARDS, cardForSite } from '../src/landing/landing-cards.js';
import { prepareGround } from '../src/landing/remaster/ground.js';
import { drawLandingGround } from '../src/landing/remaster/ground-art.js';
import { makeSky } from '../src/landing/motion/sky.js';
import { sunDirection } from '../src/landing/motion/camera.js';
import { atmosphereProfile } from '../src/graphics/atmosphere.js';
import { addChunk, surfacePatch } from '../src/graphics/surface.js';
const W=960,H=510;
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setSize(W,H,false);
renderer.outputColorSpace=T.SRGBColorSpace;
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1;
document.body.append(renderer.domElement);
const camera=new T.PerspectiveCamera(58,W/H,.08,100000);
let current;
function reference(scene,heightAt,x,z,scale){
  const target=new T.Group();target.name='lab comparison marker';
  const height=heightAt(x,z);target.position.set(x,height,z);target.scale.setScalar(scale);
  const white=new T.MeshBasicMaterial({color:0xf4f3e9}),black=new T.MeshBasicMaterial({color:0x141c27});
  const mast=new T.Mesh(new T.BoxGeometry(.045,1.0,.045),white);mast.position.y=.5;target.add(mast);
  for(let i=0;i<4;i++){
    const patch=new T.Mesh(new T.PlaneGeometry(.27,.27),(i===0||i===3)?white:black);
    patch.position.set((i%2-.5)*.27,1.15+(Math.floor(i/2)-.5)*.27,.04);target.add(patch);
  }
  scene.add(target);return target;
}
function outline(point,caption){
  const q=point.clone().project(camera);return {x:(q.x+1)*W*.5,y:(1-q.y)*H*.5,caption};
}
async function prepare(id){
  // Every option is rendered against this same, deterministically prepared map.
  const selected=id==='mars'?cardForSite(LANDING_CARDS[id],'jezero-real'):LANDING_CARDS[id];
  const card={...selected,sunAzimuth:315,sunElevation:20};
  const ground=await prepareGround(id,card.siteId);
  const scene=new T.Scene();scene.background=new T.Color(0x04060c);
  const sun=new T.DirectionalLight(0xfff0dc,4.15);sun.position.copy(sunDirection(card));
  scene.add(sun,new T.HemisphereLight(0xe2edff,0x8a7660,.8));
  const surface=drawLandingGround(scene,card,false,{ground,part:()=>null,graphicsQualityLevel:0});
  ground.updateShadow?.(0,0,false); // there is no lander in this isolated comparison
  const sky=makeSky(card,null,false,false);scene.add(sky.dome);
  if(card.atmosphere){const a=card.atmosphere.sky;scene.fog=new T.FogExp2(a.horizon,Math.min(.008,Math.max(.0003,a.fogDensity))*atmosphereProfile(id).fogMultiplier);}
  const density=scene.fog?.density??0;
  const terrainMaterial=surface.mesh.material;
  const base=terrainMaterial.clone(); // Three does not copy shader patches; fixed map/geometry remains.
  const contours=base.clone();
  surfacePatch(contours,'lesson-contours',shader=>{
    shader.vertexShader='varying float lessonHeight;\n'+addChunk(shader.vertexShader,'begin_vertex','#include <begin_vertex>\nlessonHeight=(modelMatrix*vec4(position,1.)).y;');
    shader.fragmentShader='varying float lessonHeight;\n'+addChunk(shader.fragmentShader,'map_fragment',`#include <map_fragment>
       float line=abs(fract(lessonHeight/.25+.5)-.5);
       diffuseColor.rgb=mix(vec3(.09,.25,.39),vec3(.05,.68,.80),1.-smoothstep(.018,.085,line));`);
  });
  return {id,card,ground,scene,surface,sky,density,terrainMaterial,base,contours};
}
window.renderLesson=async (lab,id,mode)=>{
  if(current?.id!==id)current=await prepare(id);
  const c=current;
  const markers=[];
  c.scene.remove(...c.scene.children.filter(n=>n.name==='lab comparison marker'));
  if(lab==='L01'){
    c.surface.mesh.material=c.terrainMaterial;
    const base=c.ground.height(0,12);camera.position.set(0,base+5,12);camera.lookAt(0,base+4,-80);
    const near=reference(c.scene,c.ground.height,-3,12-Math.sqrt(100-9),2);
    const far=reference(c.scene,c.ground.height,30,12-Math.sqrt(150*150-900),16);
    markers.push([near,'10 m'],[far,'150 m']);
    c.sky.setAtmosphere(mode==='on'?1:0);
    c.sky.stars.visible=!c.card.atmosphere||mode==='off';
    if(c.id==='titan')c.sky.solar.visible=mode==='off';
    if(c.scene.fog)c.scene.fog.density=mode==='on'?c.density:0;
  }else{
    const height=c.ground.height(0,5);
    camera.position.set(0,height+3.8,5);camera.lookAt(0,c.ground.height(0,-14),-14);
    const point=reference(c.scene,c.ground.height,0,-12,1.4);markers.push([point,'고정 표식']);
    c.sky.setAtmosphere(1);if(c.scene.fog)c.scene.fog.density=c.density;
    c.surface.mesh.material=mode==='height'?c.contours:mode==='base'?c.base:c.terrainMaterial;
  }
  c.sky.dome.position.copy(camera.position);c.sky.dome.scale.setScalar(40000);
  camera.updateMatrixWorld(true);c.scene.updateMatrixWorld(true);
  renderer.render(c.scene,camera);
  return {markers:markers.map(([marker,caption])=>outline(marker.position.clone().add(new T.Vector3(0,1.6*marker.scale.x,0)),caption)),heightM:c.ground.height(0,-12),snapshot:c.ground.snapshot,triangles:renderer.info.render.triangles};
};
