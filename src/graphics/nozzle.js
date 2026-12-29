import * as T from 'three';
import { THRUSTER_IDS } from '../ship-thruster-output.mjs';
// Port positions in normalized hull coordinates (same coordinates as thrusters).
const ports=[[-.274,-.011,.502],[.274,-.011,.502],[-.274,-.011,-.194],[.274,-.011,-.194],
  [-.274,-.082,.10],[.274,-.082,.10],[-.274,.067,.10],[.274,.067,.10]];
export function nozzlePower(power){return THRUSTER_IDS.map(id=>T.MathUtils.clamp(Number(power?.[id])||0,0,1));}
export function createNozzleBounce(attitude, exclusions=[]){
  const local={value:new T.Matrix4()}, positions={value:ports.map(p=>new T.Vector3(...p))};
  const powers={value:new Float32Array(8)}, patches=new Map();
  let lastChildren=[];
  const restore=m=>{
    const old=patches.get(m);if(!old)return;
    m.onBeforeCompile=old.compile;m.customProgramCacheKey=old.key;m.needsUpdate=true;patches.delete(m);
  };
  function patch(m){
    if(patches.has(m)||(!m.isMeshBasicMaterial&&!m.isMeshStandardMaterial)||m.transparent)return;
    const compile=m.onBeforeCompile,key=m.customProgramCacheKey;patches.set(m,{compile,key});
    m.onBeforeCompile=function(s,r){
      compile.call(this,s,r);
      Object.assign(s.uniforms,{gfxPortFrame:local,gfxPortPositions:positions,gfxPortPower:powers});
      s.vertexShader='uniform mat4 gfxPortFrame; varying vec3 gfxHullPoint;\n'+s.vertexShader;
      s.vertexShader=s.vertexShader.replace('#include <project_vertex>',
        'gfxHullPoint=(gfxPortFrame*modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
      s.fragmentShader='varying vec3 gfxHullPoint; uniform vec3 gfxPortPositions[8]; uniform float gfxPortPower[8];\n'+s.fragmentShader;
      s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
        float glow=0.;
        for(int j=0;j<8;j++){
          float d=length(gfxHullPoint-gfxPortPositions[j]);
          glow+=gfxPortPower[j]*(1.-smoothstep(.015,.13,d));
        }
        outgoingLight+=vec3(.12,.30,.56)*min(glow,.85);
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey=function(){return key.call(this)+'|gfx-port-bounce-v1';};m.needsUpdate=true;
  }
  return {sync(enabled=true){
    const children=enabled?attitude.children.filter(n=>n.visible&&!exclusions.includes(n)):[];
    if(children.length===lastChildren.length&&children.every((n,i)=>n===lastChildren[i]))return;
    lastChildren=children;
    const active=new Set();
    children.forEach(n=>n.traverse(o=>{
      if(!o.isMesh)return;
      for(const m of [o.material].flat())if(m){active.add(m);patch(m);}
    }));
    for(const m of patches.keys())if(!active.has(m))restore(m);
  },update(power){
    attitude.updateWorldMatrix(true,false);local.value.copy(attitude.matrixWorld).invert();
    powers.value.set(nozzlePower(power));
  },dispose(){for(const m of patches.keys())restore(m);lastChildren=[];}};
}
