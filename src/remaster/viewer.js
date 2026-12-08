import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createTicketGate } from './registry.js';

function disposeObject(obj) {
  const disposed = new Set();
  function dispose(x) { if (x && !disposed.has(x)) { disposed.add(x); x.dispose?.(); } }
  obj?.traverse(o => {
    dispose(o.geometry);
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m) continue;
      for (const value of Object.values(m)) if (value?.isTexture) dispose(value);
      dispose(m);
    }
  });
}
export function createViewer(host, onStatus) {
  const renderer = new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x101827);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  host.append(renderer.domElement);
  renderer.domElement.setAttribute('aria-label','독립 3D 전시. 드래그해 회전하고 휠 또는 핀치로 확대합니다.');
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(42,1,.01,100);
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.enablePan=false; controls.minDistance=1.5; controls.maxDistance=12;
  scene.add(new THREE.HemisphereLight(0xeaf4ff,0x44516a,2.0));
  const sun=new THREE.DirectionalLight(0xffffff,2.1);
  scene.add(sun);
  const gate=createTicketGate(), draco=new DRACOLoader().setDecoderPath('/remaster/draco/');
  draco.setWorkerLimit(1);
  const loader=new GLTFLoader().setDRACOLoader(draco);
  let model=null, destroyed=false, abort=null, roverEnvironment=null;
  let mixer=null, clips=[], activeAction=null, frameId=null, previousFrame=null;
  function render(){if(!destroyed) renderer.render(scene,camera);}
  function resize(){if(destroyed)return;const w=Math.max(host.clientWidth,1), h=Math.max(host.clientHeight,1);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();render();}
  const ro=new ResizeObserver(resize); ro.observe(host);
  controls.addEventListener('change',render);
  function reset(){camera.position.set(3,2.4,4.5);controls.target.set(0,0,0);controls.update();render();}
  function rotate(delta){ const offset=camera.position.clone().sub(controls.target);offset.applyAxisAngle(new THREE.Vector3(0,1,0),delta);camera.position.copy(controls.target).add(offset);controls.update();render();}
  function zoom(f){ const offset=camera.position.clone().sub(controls.target);offset.setLength(THREE.MathUtils.clamp(offset.length()*f,controls.minDistance,controls.maxDistance));camera.position.copy(controls.target).add(offset);controls.update();render();}
  function light(deg){const r=deg*Math.PI/180;sun.position.set(Math.cos(r)*4,3,Math.sin(r)*4);render();}
  function pauseMotion(){
    if(frameId!==null)cancelAnimationFrame(frameId);
    frameId=null;previousFrame=null;
  }
  function resetMotion(){
    pauseMotion();activeAction?.stop();activeAction=null;render();
  }
  function playMotion(name){
    const clip=clips.find(clip=>clip.name===name);
    if(!mixer || !clip)return false;
    if(activeAction?.getClip()!==clip){
      resetMotion();activeAction=mixer.clipAction(clip).reset().play();
    }
    if(frameId===null){
      const frame=time=>{
        if(previousFrame!==null)mixer.update(Math.min((time-previousFrame)/1000,.1));
        previousFrame=time;render();frameId=requestAnimationFrame(frame);
      };
      frameId=requestAnimationFrame(frame);
    }
    return true;
  }
  function clear(){
    pauseMotion();mixer?.stopAllAction();
    if(mixer)mixer.uncacheRoot(mixer.getRoot());
    mixer=null;clips=[];activeAction=null;
    if(model){scene.remove(model);disposeObject(model);model=null;}
    scene.environment=null;
  }
  function setRoverEnvironment(asset){
    if(asset.id!=='mars-2020-perseverance')return;
    if(!roverEnvironment){
      const generator=new THREE.PMREMGenerator(renderer), room=new RoomEnvironment();
      try { roverEnvironment=generator.fromScene(room,.04,.1,100,{size:128}); }
      catch { return; }
      finally {room.dispose();generator.dispose();}
    }
    scene.environment=roverEnvironment.texture;
  }
  async function load(asset){
    const ticket=gate.next();abort?.abort();abort=new AbortController();clear();onStatus('loading');render();
    try {
      const response=await fetch(asset.model,{signal:abort.signal});if(!response.ok)throw new Error('HTTP '+response.status);
      const buffer=await response.arrayBuffer();
      if(!gate.valid(ticket)||destroyed)return;
      const gltf=await loader.parseAsync(buffer,new URL(asset.model,location.href).href.replace(/[^/]+$/,''));
      if(!gate.valid(ticket)||destroyed){disposeObject(gltf.scene);return;}
      const box=new THREE.Box3().setFromObject(gltf.scene), size=box.getSize(new THREE.Vector3()), center=box.getCenter(new THREE.Vector3());
      const span=Math.max(size.x,size.y,size.z);
      if(!Number.isFinite(span)||span<=0){disposeObject(gltf.scene);throw new Error('Invalid geometry');}
      model=new THREE.Group();const scale=2.8/span;model.add(gltf.scene);model.scale.setScalar(scale);model.position.copy(center).multiplyScalar(-scale);scene.add(model);
      setRoverEnvironment(asset);
      if(asset.id==='mars-2020-perseverance' && gltf.animations.length){mixer=new THREE.AnimationMixer(gltf.scene);clips=gltf.animations;}
      reset();onStatus('ready');render();
    }catch(error){if(gate.valid(ticket)&&!destroyed){clear();onStatus('error');render();}}
  }
  function destroy(){destroyed=true;gate.cancel();abort?.abort();ro.disconnect();controls.dispose();clear();roverEnvironment?.dispose();roverEnvironment=null;draco.dispose();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();}
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    // forceContextLoss() can notify after another model's viewer is already active.
    if (destroyed) return;
    gate.cancel();
    pauseMotion();
    abort?.abort();
    onStatus('error');
  });
  light(40);reset();resize();
  return {load,destroy,reset,rotate,zoom,light,playMotion,pauseMotion,resetMotion};
}
