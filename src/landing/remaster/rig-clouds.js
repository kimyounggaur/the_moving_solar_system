import * as THREE from 'three';
import { graphicsEnabled } from '../../graphics/config.js';
import { phaseAt, phaseBlend, flowDirection, makeFlowTexture, pressureMix, cloudHandoff, continuationPhase, validCloudHandoff } from '../../graphics/clouds.js';

// Classroom colour palettes and visual velocities. These never enter the
// pressure or descent integrator. Use the same seed on both sides of 1 bar.
export const GAS_CLOUDS = {
  jupiter:{seed:74131, dark:0x995d43, light:0xffe7b9, speed:8, width:1.55},
  saturn: {seed:84165, dark:0xb3945e, light:0xffefb1, speed:5, width:1.2},
  uranus: {seed:95223, dark:0x72bcc3, light:0xe4ffff, speed:3, width:1.75},
  neptune:{seed:61138, dark:0x4163bb, light:0xc9eaff, speed:19,width:1.52},
};
const wrap=(x,r)=>THREE.MathUtils.euclideanModulo(x+r,r*2)-r;

export function makeGasClouds(scene,id,mobile,secondStage=false,handoff) {
  const profile=GAS_CLOUDS[id];
  const enhanced=graphicsEnabled('cloudFlow',id);
  const flow=enhanced?makeFlowTexture(id,mobile):null;
  const linked=secondStage&&validCloudHandoff(handoff,id,profile.seed);
  let phase=0, blendAge=0, clock=0, verticalOffset=0;
  let seed=profile.seed;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const group=new THREE.Group(); group.name='aerosol and cloud layers';
  scene.add(group);
  // One batch for the soft atmospheric layer. Edge alpha fades to zero
  // before wrapping, so an entire band cannot jump across the frame.
  const count=mobile?68:132;
  const geometry=new THREE.PlaneGeometry(1,1);
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    defines:enhanced?{CLOUD_FLOW:1}:{},
    uniforms:{opacity:{value:.5},fadeDepth:{value:secondStage?26:175},fieldScale:{value:secondStage?180:640},
      flowMap:{value:flow},phase:{value:0},mixPhase:{value:0},weight:{value:0}},
    vertexShader:`
      uniform float fadeDepth;
      uniform float fieldScale;
      #ifdef CLOUD_FLOW
        attribute vec2 cloudUv;
      #endif
      varying vec2 p;
      varying vec3 tint;
      varying float cameraFade;
      varying vec2 fieldUv;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        p=uv*2.-1.;
        #ifdef CLOUD_FLOW
          fieldUv=cloudUv;
        #else
          fieldUv=vec2(.5);
        #endif
        tint=instanceColor;
        vec4 center=modelViewMatrix*instanceMatrix[3];
        float scale=length(modelViewMatrix[0].xyz);
        // A billboard passing through the eye must fade before its
        // apparent area grows to cover the entire frame.
        cameraFade=smoothstep(.08,1.,-center.z/(fadeDepth*scale));
        center.xy+=position.xy*vec2(instanceMatrix[0][0],instanceMatrix[1][1])*scale;
        gl_Position=projectionMatrix*center;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader:`
      varying vec2 p;
      varying vec3 tint;
      varying float cameraFade;
      uniform float opacity;
      uniform sampler2D flowMap;
      uniform float phase,mixPhase,weight;
      varying vec2 fieldUv;
      float ripple(vec2 q){
        return sin(8.*q.y+1.8*sin(3.*q.x))*cos(2.6*q.x+q.y)*.5+.5;
      }
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float fringe=.09*sin(14.*p.x+6.*p.y)*cos(7.*p.y-6.*p.x);
        float alpha=1.-smoothstep(.06,1.,length(p)*(1.+fringe));
        vec3 c=tint;
        #ifdef CLOUD_FLOW
          vec2 motion=texture2D(flowMap,fieldUv+p*.018).rg*2.-1.;
          float pattern=mix(ripple(p-motion*mixPhase),ripple(p-motion*phase),weight);
          alpha*=.84+.16*pattern;
          c*=.88+.20*pattern;
        #endif
        gl_FragColor=vec4(c,alpha*opacity*cameraFade);
        #include <colorspace_fragment>
      }
    `,
  });
  if(flow)material.addEventListener('dispose',()=>flow.dispose());
  const banks=new THREE.InstancedMesh(geometry,material,count);
  banks.frustumCulled=false;
  banks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const light=new THREE.Color(profile.light),dark=new THREE.Color(profile.dark);
  const spread=secondStage?90:320, scale=secondStage?.21:1;
  const layout=Array.from({length:count},(_,i)=>{
    const band=i%2;
    banks.setColorAt(i,dark.clone().lerp(light,band*.65+random()*.35));
    return {
      x:(random()-.5)*spread*2,z:(random()-.5)*spread*2,
      y:(random()-.5)*spread*1.5,
      w:(124+random()*246)*profile.width*scale,h:(28+random()*80)*scale,
      wind:profile.speed*(id==='jupiter'&&band?-1:1)*(.7+random()*.55),
    };
  });
  group.add(banks);
  const matrix=new THREE.Matrix4();
  const dustCount=mobile ? 80 : 208;
  const source=Float32Array.from({length:dustCount*3},()=>random()*40-20);
  const dust=new THREE.BufferAttribute(source.slice(),3).setUsage(THREE.DynamicDrawUsage);
  const particles=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',dust),
    new THREE.PointsMaterial({size:.094,color:profile.light,transparent:true,opacity:.28,depthWrite:false}));
  particles.frustumCulled=false;
  group.add(particles);
  // Derive the same representative pattern in both local scales. No random
  // sequence or phase data participates in the physical descent.
  if(enhanced){
    const uv=new Float32Array(count*2);
    layout.forEach((v,i)=>{
      const x=v.x/(2*spread)+.5,y=v.y/(1.5*spread)+.5;
      uv.set([x,y],i*2);
      v.direction=flowDirection(id,x,y);
    });
    geometry.setAttribute('cloudUv',new THREE.InstancedBufferAttribute(uv,2));
  }
  function update(view) {
    const h=view.visualHeight??view.height??0;
    const d=pressureMix(view.pressure??1);
    const t=view.reduced?0:view.sceneTime??0;
    blendAge=Math.min(.4,blendAge+Math.max(0,Math.min(.05,view.dt??0)));
    if(enhanced){
      phase=view.reduced?(linked?handoff.phase:0):secondStage?
        continuationPhase(handoff,id,profile.seed,view.depth??0):phaseAt(t);
      const p=phaseBlend(phase);
      material.uniforms.phase.value=p.a;material.uniforms.mixPhase.value=p.b;material.uniforms.weight.value=p.wa;
    }
    const initialClock=linked&&Number.isFinite(handoff.clock)?handoff.clock:
      (linked?handoff.phase:phaseAt((profile.seed%100)/100))*12;
    const flowClock=enhanced?(view.reduced?(secondStage?initialClock:0):
      secondStage?initialClock+(view.depth??0)*.003:t):t;
    const initialVertical=enhanced&&linked&&Number.isFinite(handoff.verticalOffset)?handoff.verticalOffset*spread:0;
    const travel=secondStage?(view.depth??0)*.004+initialVertical:-h;
    clock=flowClock;verticalOffset=travel/spread;
    group.position.y=h;
    const density=(id==='uranus'?.33:.49)+.2*d;
    material.uniforms.opacity.value=(enhanced?density*(1-.22*d):density)*(scene.userData.volumeVisible ? .66 : 1);
    for (let i=0;i<count;i++) {
      const v=layout[i];
      // Same normalized offsets immediately after transfer, despite the
      // two world units. Uranus keeps its low-contrast layers nearly static.
      const driftScale=(spread/320)*(mobile&&id==='uranus'?.08:1);
      const x=wrap(v.x+flowClock*(enhanced?v.direction[0]*profile.speed*driftScale:v.wind*scale),spread);
      const y=wrap(v.y+travel+(enhanced?flowClock*v.direction[1]*profile.speed*driftScale:0),spread*.75);
      const fade=1-THREE.MathUtils.smoothstep(Math.max(Math.abs(x),Math.abs(y)/.75)/spread,.72,1);
      const transition=enhanced&&linked?(1+.25*(1-blendAge/.4)):1;
      matrix.makeScale(v.w*fade*transition,v.h*fade*transition,1).setPosition(x,y,v.z);
      banks.setMatrixAt(i,matrix);
    }
    banks.instanceMatrix.needsUpdate=true;
    particles.visible=!view.reduced && (!secondStage || d>.2);
    if (!particles.visible) return;
    // PointsMaterial attenuates by view-space depth but ignores parent
    // scale. Orbit uses radius units. Without this conversion a dust mote
    // covers the whole camera immediately before a giant-planet handoff.
    particles.material.size=.094*group.parent.scale.x;
    particles.material.opacity=(secondStage?.32:.17)*(1-.5*d);
    for (let i=0; i<dustCount; i++){
      dust.setXYZ(i,wrap(source[3*i]+t*profile.speed*.2,20),wrap(source[3*i+1]+travel*(secondStage?4:1),20),source[3*i+2]);
    }
    dust.needsUpdate=true;
  }
  return {group,update,cloudSnapshot:()=>enhanced?cloudHandoff(id,phase,profile.seed,clock,verticalOffset):undefined,dispose(){}};
}
