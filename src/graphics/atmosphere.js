import * as T from 'three';

// These are display coefficients for classroom scenes, independent of the
// measured surface pressures and the descent integrator.
const vacuum = Object.freeze({fogMultiplier:0,g:0});
const profiles=Object.freeze({
  earth:{fogMultiplier:1,g:.55},
  mars:{fogMultiplier:.8,g:.60},
  titan:{fogMultiplier:1,g:.70},
  venus:{fogMultiplier:1,g:.72},
  jupiter:{fogMultiplier:1,g:.50}, saturn:{fogMultiplier:1,g:.50},
  uranus:{fogMultiplier:1,g:.50}, neptune:{fogMultiplier:1,g:.50},
});
const clamp=(x,a,b)=>Math.min(b,Math.max(a,Number.isFinite(x)?x:0));
export function atmosphereProfile(id){return profiles[id]??vacuum;}
export function aerialTransmittance(distanceM,density){
  return Math.exp(-Math.pow(Math.max(0,Number.isFinite(distanceM)?distanceM:0)*Math.max(0,Number.isFinite(density)?density:0),2));
}
export function skyColor(viewY,mu,sunY,g,top,horizon){
  const m=clamp(mu,-1,1), k=clamp(g,0,.95), h=Math.pow(clamp(viewY,0,1),.55);
  const ray=(1+m*m)*.5;
  const mie=Math.pow(Math.max((1-k)**2,.001)/Math.max(1+k*k-2*k*m,.001),1.5);
  const sun=clamp(.45+sunY*.8,.23,1);
  const brightness=.91+.09*ray+.18*mie*sun;
  return top.map((c,i)=>clamp((h*c+(1-h)*horizon[i])*brightness,0,1));
}
// The shader evaluates the same normalized Rayleigh / forward-scattering
// approximations as the sample function. A table of linear colours replaces
// these operations on the mobile path.
export const skyPhaseGLSL=`
  vec3 scatterSky(vec3 v, vec3 sun, float g, vec3 top, vec3 horizon) {
    float mu=clamp(dot(v,sun),-1.,1.);
    float ray=(1.+mu*mu)*.5;
    float mie=pow(max((1.-g)*(1.-g),.001)/max(1.+g*g-2.*g*mu,.001),1.5);
    float sunWeight=clamp(.45+sun.y*.8,.23,1.);
    return clamp(mix(horizon,top,pow(max(0.,v.y),.55))*(.91+.09*ray+.18*mie*sunWeight),0.,1.);
  }
`;
const LUT_W=64,LUT_H=32, cache=new Map();
export function skyLookup(top,horizon,sunY,g){
  const key=JSON.stringify([top,horizon,sunY,g]);
  if(cache.has(key))return cache.get(key);
  const pixels=new Uint8Array(LUT_W*LUT_H*4);
  const sunHorizontal=Math.sqrt(Math.max(0,1-sunY*sunY));
  for(let y=0;y<LUT_H;y++){
    const tilt=(y/(LUT_H-1)-.5)*Math.PI;
    for(let x=0;x<LUT_W;x++){
      const angle=x/(LUT_W-1)*Math.PI;
      const mu=Math.cos(tilt)*sunHorizontal*Math.cos(angle)+Math.sin(tilt)*sunY;
      const c=skyColor(Math.sin(tilt),mu,sunY,g,top,horizon);
      pixels.set([...c.map(z=>Math.round(z*255)),255],(y*LUT_W+x)*4);
    }
  }
  if(cache.size>=16)cache.delete(cache.keys().next().value);
  cache.set(key,pixels);
  return pixels;
}
export function makeScatteringDome({bodyId,top,horizon,sun,mobile=false,radius=1.36,space=0x04060c}){
  const profile=atmosphereProfile(bodyId);
  const topColor=new T.Color(top), horizonColor=new T.Color(horizon);
  const g=profile.g;
  const s=sun.clone().normalize();
  let lut=null;
  if(mobile){
    lut=new T.DataTexture(skyLookup(topColor.toArray(),horizonColor.toArray(),s.y,g),LUT_W,LUT_H);
    lut.colorSpace=T.NoColorSpace;
    lut.minFilter=lut.magFilter=T.LinearFilter; lut.needsUpdate=true;
  }
  const mat=new T.ShaderMaterial({
    depthWrite:false,side:T.BackSide,toneMapped:false,fog:false,
    defines:mobile?{USE_SKY_LOOKUP:1}:{},
    uniforms:{top:{value:topColor},horizon:{value:horizonColor},sun:{value:s},
      scatterG:{value:g},blend:{value:1},space:{value:new T.Color(space)},skyLut:{value:lut}},
    vertexShader:`varying vec3 skyDir;
      void main(){skyDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 skyDir;
      uniform vec3 top,horizon,sun,space;
      uniform float scatterG,blend;
      uniform sampler2D skyLut;
      ${skyPhaseGLSL}
      void main(){
        vec3 v=normalize(skyDir);
        #ifdef USE_SKY_LOOKUP
          vec2 vh=v.xz,sh=sun.xz;
          float az=acos(clamp(dot(vh,sh)/max(length(vh)*length(sh),.00001),-1.,1.))/3.14159265;
          float el=asin(clamp(v.y,-1.,1.))/3.14159265+.5;
          vec3 c=texture2D(skyLut,(vec2(az,el)*vec2(63.,31.)+.5)/vec2(64.,32.)).rgb;
        #else
          vec3 c=scatterSky(v,sun,scatterG,top,horizon);
        #endif
        gl_FragColor=vec4(mix(space,c,blend),1.);
        #include <colorspace_fragment>
      }`,
  });
  if(lut)mat.addEventListener('dispose',()=>lut.dispose());
  const mesh=new T.Mesh(new T.SphereGeometry(radius,32,16),mat);
  mesh.renderOrder=-10;mesh.frustumCulled=false;mesh.name='directional educational scattering';
  return {mesh, setBlend(value){mat.uniforms.blend.value=clamp(value,0,1);}};
}
