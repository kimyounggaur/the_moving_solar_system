import * as THREE from 'three';
import { EUROPA_PLUME_HEIGHT, EUROPA_PLUME_LIMIT, createEuropaSamples, sampleEuropaParticle,
  hypothesisEnvelope, europaParticleBudget } from './europa-plume-model.js';

// The sole illustrative vent is local to the mapped ice; one ribbon and one
// points batch, with normal alpha blending and the opaque globe in the depth buffer.
const ribbonVertex = `
uniform vec3 axis;
uniform vec3 origin;
uniform float reach;
uniform float age;
varying vec2 plumeUV;
void main() {
  float h = position.y;
  vec3 localCenter = origin + axis * reach * h;
  vec4 center = modelViewMatrix * vec4(localCenter,1.0);
  vec3 projectedAxis = mat3(modelViewMatrix) * axis;
  vec2 side = vec2(-projectedAxis.y,projectedAxis.x);
  side = length(side) > 0.000001 ? normalize(side) : vec2(1.0,0.0);
  float radius = length(modelViewMatrix[0].xyz);
  float width = mix(.012,.095,h*h);
  width *= (1.0+.10*sin(h*9.0-age*.8));
  center.xy += side * radius * position.x * width;
  gl_Position = projectionMatrix * center;
  plumeUV=position.xy;
}`;
const ribbonFragment = `
uniform float envelope;
uniform float rootFade;
uniform vec3 outerColor;
uniform vec3 innerColor;
varying vec2 plumeUV;
void main(){
  float x=abs(plumeUV.x), y=plumeUV.y;
  float core=1.0-smoothstep(.06,.38,x);
  float halo=1.0-smoothstep(.20,1.0,x);
  float alpha=(.23*core+.12*halo) *
    smoothstep(0.0,.04,y)*(1.0-smoothstep(.40,1.0,y)) *
    mix(rootFade,1.0,smoothstep(.05,.55,y))*envelope;
  if(alpha<.002)discard;
  gl_FragColor=vec4(mix(outerColor,innerColor,core),alpha);
  #include <colorspace_fragment>
}`;
const pointVertex = `
attribute float alpha;
attribute float size;
uniform float pixelRatio;
varying float opacity;
void main(){
  opacity=alpha;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
  gl_PointSize=max(1.0,size*pixelRatio);
}`;
const pointFragment = `
uniform vec3 tint;
varying float opacity;
void main(){
  float edge=1.0-smoothstep(.05,.5,length(gl_PointCoord-.5));
  if(edge*opacity<.002)discard;
  gl_FragColor=vec4(tint,edge*opacity);
  #include <colorspace_fragment>
}`;

function createRibbon(normal) {
  const geometry=new THREE.BufferGeometry(), position=[], indices=[];
  for(let i=0;i<=16;i++){
    position.push(-1,i/16,0,1,i/16,0);
    if(i){const k=(i-1)*2;indices.push(k,k+1,k+2,k+1,k+3,k+2);}
  }
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geometry.setIndex(indices);
  const material=new THREE.ShaderMaterial({
    vertexShader:ribbonVertex,fragmentShader:ribbonFragment,
    uniforms:{axis:{value:normal.clone()},origin:{value:normal.clone().multiplyScalar(1.006)},
      reach:{value:0},age:{value:0},envelope:{value:0},rootFade:{value:1},
      outerColor:{value:new THREE.Color('#b6d3e4')},innerColor:{value:new THREE.Color('#f0f8ff')}},
    transparent:true,depthTest:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
    blending:THREE.NormalBlending,toneMapped:false,
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='europa-hypothesis-thin-mist';mesh.frustumCulled=false;mesh.renderOrder=8;
  return mesh;
}
function createPoints(){
  const geometry=new THREE.BufferGeometry();
  for(const [name,n] of [['position',3],['alpha',1],['size',1]]) {
    geometry.setAttribute(name,new THREE.BufferAttribute(new Float32Array(EUROPA_PLUME_LIMIT*n),n).setUsage(THREE.DynamicDrawUsage));
  }
  geometry.setDrawRange(0,0);
  const material=new THREE.ShaderMaterial({vertexShader:pointVertex,fragmentShader:pointFragment,
    uniforms:{pixelRatio:{value:1},tint:{value:new THREE.Color('#e0f2ff')}},
    depthTest:true,depthWrite:false,transparent:true,blending:THREE.NormalBlending,toneMapped:false});
  const points=new THREE.Points(geometry,material);
  points.name='europa-hypothesis-dispersed-points';points.frustumCulled=false;points.renderOrder=9;
  return points;
}
export function createEuropaHypothesisPlume({ body, radius, originNormal }) {
  if (!(radius>0) || !body?.isObject3D) throw Error('Invalid Europa plume anchor');
  const normal=originNormal.clone().normalize();
  const group=new THREE.Group();group.name='europa-hypothesis-plume';group.scale.setScalar(radius);group.visible=false;
  const tangent=new THREE.Vector3().crossVectors(normal,Math.abs(normal.y)>.95?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0)).normalize();
  const bitangent=new THREE.Vector3().crossVectors(normal,tangent).normalize();
  const origin=normal.clone().multiplyScalar(1.006), point=new THREE.Vector3(), sampled={};
  const bounds=new THREE.Sphere(), proj=new THREE.Matrix4(), frustum=new THREE.Frustum();
  const ribbon=createRibbon(normal), points=createPoints(), samples=createEuropaSamples();
  group.add(ribbon,points);body.add(group);
  const { position, alpha, size }=points.geometry.attributes;
  let activeCount=0, drawBatches=0, disposed=false, prevTime=-1, prevBudget=-1;

  function hide(){
    group.visible=false;ribbon.visible=false;points.visible=false;
    points.geometry.setDrawRange(0,0);
    activeCount=drawBatches=0;prevTime=-1;
  }
  function update(camera,{active,time,mobile,quality,reduced,pixelRatio=1}={}){
    if(disposed)return;
    const envelope=hypothesisEnvelope(time);
    if(!active || !camera || !envelope){hide();return;}
    group.updateWorldMatrix(true,false);camera.updateWorldMatrix(true,false);
    bounds.center.copy(origin).addScaledVector(normal,.10).applyMatrix4(group.matrixWorld);
    bounds.radius=radius*.29;
    frustum.setFromProjectionMatrix(proj.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    if(!frustum.intersectsSphere(bounds)){hide();return;}
    const budget=europaParticleBudget({mobile,quality,reduced});
    group.visible=true;ribbon.visible=true;
    const u=ribbon.material.uniforms;
    u.envelope.value=envelope;u.age.value=time;
    u.reach.value=EUROPA_PLUME_HEIGHT*MathUtilsSmoothReach(time);
    u.rootFade.value=1-THREE.MathUtils.smoothstep(time,3,4.8);
    points.material.uniforms.pixelRatio.value=pixelRatio;
    if(time!==prevTime || budget!==prevBudget){
      activeCount=0;
      for(let i=0;i<budget;i++){
        sampleEuropaParticle(samples[i],time,sampled);
        if(sampled.opacity<.002)continue;
        point.copy(origin).addScaledVector(normal,sampled.height)
          .addScaledVector(tangent,sampled.sideA).addScaledVector(bitangent,sampled.sideB);
        position.setXYZ(activeCount,point.x,point.y,point.z);
        alpha.setX(activeCount,sampled.opacity);size.setX(activeCount,sampled.size);
        activeCount++;
      }
      points.geometry.setDrawRange(0,activeCount);
      position.needsUpdate=alpha.needsUpdate=size.needsUpdate=true;
      prevTime=time;prevBudget=budget;
    }
    points.visible=activeCount>0;drawBatches=1+Number(points.visible);
  }
  function dispose(){
    if(disposed)return;
    hide();group.removeFromParent();ribbon.geometry.dispose();ribbon.material.dispose();points.geometry.dispose();points.material.dispose();
    disposed=true;
  }
  return {group,update,hide,dispose,getState:()=>({visible:group.visible,activeCount,drawBatches})};
}
function MathUtilsSmoothReach(time){
  return .07+.93*THREE.MathUtils.smoothstep(time,0,1.9);
}
