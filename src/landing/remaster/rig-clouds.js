import * as THREE from 'three';

// Classroom colour palettes and visual velocities. These never enter the
// pressure or descent integrator. Use the same seed on both sides of 1 bar.
export const GAS_CLOUDS = {
  jupiter:{seed:74131, dark:0x995d43, light:0xffe7b9, speed:8, width:1.55},
  saturn: {seed:84165, dark:0xb3945e, light:0xffefb1, speed:5, width:1.2},
  uranus: {seed:95223, dark:0x72bcc3, light:0xe4ffff, speed:3, width:1.75},
  neptune:{seed:61138, dark:0x4163bb, light:0xc9eaff, speed:19,width:1.52},
};
const wrap=(x,r)=>THREE.MathUtils.euclideanModulo(x+r,r*2)-r;

export function makeGasClouds(scene,id,mobile,secondStage=false) {
  const profile=GAS_CLOUDS[id];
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
    uniforms:{opacity:{value:.5},fadeDepth:{value:secondStage?26:175}},
    vertexShader:`
      uniform float fadeDepth;
      varying vec2 p;
      varying vec3 tint;
      varying float cameraFade;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        p=uv*2.-1.;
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
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float fringe=.09*sin(14.*p.x+6.*p.y)*cos(7.*p.y-6.*p.x);
        float alpha=1.-smoothstep(.06,1.,length(p)*(1.+fringe));
        gl_FragColor=vec4(tint,alpha*opacity*cameraFade);
        #include <colorspace_fragment>
      }
    `,
  });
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
  function update(view) {
    const h=view.visualHeight??view.height??0;
    const d=THREE.MathUtils.clamp(Math.log(Math.max(1,view.pressure??1))/Math.log(20),0,1);
    const t=view.reduced?0:view.sceneTime??0;
    const travel=secondStage?(view.depth??0)*.004:-h;
    group.position.y=h;
    material.uniforms.opacity.value=(id==='uranus'?.33:.49)+.2*d;
    for (let i=0;i<count;i++) {
      const v=layout[i],x=wrap(v.x+t*v.wind*scale,spread);
      const y=wrap(v.y+travel,spread*.75);
      const fade=1-THREE.MathUtils.smoothstep(Math.max(Math.abs(x),Math.abs(y)/.75)/spread,.72,1);
      matrix.makeScale(v.w*fade,v.h*fade,1).setPosition(x,y,v.z);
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
  return {group,update,dispose(){}};
}
