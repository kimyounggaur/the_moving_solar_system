import * as THREE from 'three';

const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,Number.isFinite(x)?x:lo));
const smooth=(lo,hi,x)=>{const t=clamp((x-lo)/(hi-lo));return t*t*(3-2*t);};

export function flareStrength({hM, geometricDisk01, transmittanceToSun01=1, screenWeight=1, unblocked01=1, allowed=true}={}) {
  if(!allowed)return 0;
  const h=Math.max(0,hM)/1000;
  const window=smooth(17.4,19.7,h)*(1-smooth(22.1,27,h));
  return .12*window*clamp(geometricDisk01)*clamp(transmittanceToSun01)*clamp(screenWeight)*clamp(unblocked01);
}

export function createLessonFlare(renderer) {
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,2);
  camera.position.z=1;
  const mat=new THREE.ShaderMaterial({
    depthTest:false,depthWrite:false,transparent:true,toneMapped:true,
    uniforms:{
      center:{value:new THREE.Vector2()}, strength:{value:0}, halfWidth:{value:.12},
      pxY:{value:1/720},color:{value:new THREE.Color('#8FABE5')}
    },
    vertexShader:`varying vec2 ndc;void main(){ndc=position.xy;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      uniform vec2 center;uniform float strength,halfWidth,pxY;uniform vec3 color;
      varying vec2 ndc;
      void main(){
        vec2 d=ndc-center;
        float x=abs(d.x)/max(.001,halfWidth);
        float row=exp(-pow(d.y/max(.0002,pxY*1.25),2.));
        float tip=1.-smoothstep(.09,1.,x);
        float wide=exp(-pow(d.y/max(.0002,pxY*3.),2.))*(1.-smoothstep(0.,.42,x))*.16;
        float alpha=min(strength,strength*(row*tip+wide));
        gl_FragColor=vec4(color,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const geom=new THREE.PlaneGeometry(2,2);
  const mesh=new THREE.Mesh(geom,mat);mesh.frustumCulled=false;scene.add(mesh);
  const direction=new THREE.Vector3(),view=new THREE.Vector3(), projected=new THREE.Vector3();
  const box=new THREE.Box3(),p=new THREE.Vector3(),bMin=new THREE.Vector2(),bMax=new THREE.Vector2();
  let current=0, disposed=false;
  function render(frame,viewCamera,hull,cssHeight,worldSunTransmission=1) {
    if(disposed)return;
    const allowed=(frame.effects?.has('E12')??true)&&!frame.reducedMotion&&!frame.glareReduced&&frame.quality!==0;
    current=0;
    if(!allowed || !frame.sunDirLocal || frame.hM<=17400 || frame.hM>=27000 || !(frame.geometricDisk01>0))return;
    const trans=frame.cloudCover?0:Math.min(clamp(frame.transmittanceToSun01??1),clamp(worldSunTransmission??1));
    if(trans<=0)return;
    frame.sunDirLocal.isVector3?direction.copy(frame.sunDirLocal):direction.fromArray(frame.sunDirLocal);
    direction.normalize();
    view.copy(direction).transformDirection(viewCamera.matrixWorldInverse);
    if(view.z>=-.000001)return;
    projected.copy(direction).multiplyScalar(100).add(viewCamera.position).project(viewCamera);
    if(Math.abs(projected.x)>1 || Math.abs(projected.y)>1)return;
    const screenWeight=1-smooth(.86,1,Math.max(Math.abs(projected.x),Math.abs(projected.y)));
    let unobstructed=1;
    // Conservative projected envelope of the visible solid hull. A flare
    // must never leak from behind an ambiguous edge of the spacecraft.
    if(hull) {
      box.setFromObject(hull,false);
      if(!box.isEmpty()) {
        bMin.set(Infinity,Infinity);bMax.set(-Infinity,-Infinity);
        for(let i=0;i<8;i++) {
          p.set(i&1?box.max.x:box.min.x,i&2?box.max.y:box.min.y,i&4?box.max.z:box.min.z).project(viewCamera);
          bMin.min(p);bMax.max(p);
        }
        const angularMargin=.015;
        if(projected.x>=bMin.x-angularMargin&&projected.x<=bMax.x+angularMargin&&
           projected.y>=bMin.y-angularMargin&&projected.y<=bMax.y+angularMargin)unobstructed=0;
      }
    }
    current=flareStrength({...frame,transmittanceToSun01:trans,screenWeight,unblocked01:unobstructed,allowed});
    if(current<.0001)return;
    mat.uniforms.center.value.set(projected.x,projected.y);
    mat.uniforms.strength.value=current;
    mat.uniforms.halfWidth.value=.24*Math.sqrt(clamp(frame.geometricDisk01));
    mat.uniforms.pxY.value=2/Math.max(1,cssHeight);
    renderer.render(scene,camera);
  }
  return {render, diagnostics:()=>({flareAlpha:current}),dispose(){if(disposed)return;disposed=true;geom.dispose();mat.dispose();}};
}
