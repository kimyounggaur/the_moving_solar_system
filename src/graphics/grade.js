import * as T from 'three';
import { graphicsEnabled } from './config.js';

const palettes = {
  moon:[1.005,1,.995], mercury:[1.02,1,.98], earth:[1,1.005,1.01],
  mars:[1.055,1,.95], venus:[1.035,1,.96], titan:[1.04,1,.95],
  io:[1.025,1.015,.97], europa:[.985,1.01,1.025], ganymede:[1,1.005,1.015],
  callisto:[1.01,1,.99], enceladus:[.99,1.01,1.025], pluto:[1.01,1,.99],
  charon:[.995,1,1.01], phobos:[1.01,1,.99], deimos:[1.01,1,.99],
  jupiter:[1.02,1,.98], saturn:[1.02,1,.98], uranus:[.98,1.01,1.02], neptune:[.98,1,1.03],
};
export function gradeColor(rgb, bodyId) {
  const gains = palettes[bodyId] ?? [1,1,1];
  return rgb.map((v,i)=>Math.max(0, Math.min(1, v * (1 + (gains[i]-1)*(1-v)))));
}
export function createGradeLut(bodyId, n=16) {
  const data=new Uint8Array(n*n*n*4);
  for(let b=0;b<n;b++) for(let g=0;g<n;g++) for(let r=0;r<n;r++) {
    const rgb=gradeColor([r/(n-1),g/(n-1),b/(n-1)],bodyId);
    data.set([...rgb.map(v=>Math.round(v*255)),255],4*(r+n*(g+n*b)));
  }
  const lut=new T.Data3DTexture(data,n,n,n);
  lut.format=T.RGBAFormat;
  lut.colorSpace=T.NoColorSpace;
  lut.minFilter=lut.magFilter=T.LinearFilter;
  lut.unpackAlignment=1;
  lut.needsUpdate=true;
  return lut;
}
const graded = new WeakSet();
// Only call for an owned opaque scenic material, after its other patches.
// Tone mapping has already run; the normal output conversion still runs once.
export function gradeMaterial(material, bodyId, enabled=true, high=false) {
  if(!enabled || !graphicsEnabled('bodyGrade',bodyId) || !palettes[bodyId] ||
      material.transparent || material.toneMapped===false || graded.has(material)) return;
  graded.add(material);
  const old=material.onBeforeCompile, oldKey=material.customProgramCacheKey;
  const gain={value:new T.Vector3(...palettes[bodyId])};
  const lut=high?createGradeLut(bodyId):null;
  material.onBeforeCompile=function(shader,renderer){
    old.call(this,shader,renderer);
    if(lut){
      shader.uniforms.gfxGradeLut={value:lut};
      shader.fragmentShader='uniform highp sampler3D gfxGradeLut;\n'+shader.fragmentShader;
    }else{
      shader.uniforms.gfxGradeGain=gain;
      shader.fragmentShader='uniform vec3 gfxGradeGain;\n'+shader.fragmentShader;
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <colorspace_fragment>',
      (lut?'gl_FragColor.rgb = texture(gfxGradeLut, clamp(gl_FragColor.rgb,0.,1.)*(15./16.)+.5/16.).rgb;'
        :'gl_FragColor.rgb = clamp(gl_FragColor.rgb*(vec3(1.)+(gfxGradeGain-1.)*(1.-clamp(gl_FragColor.rgb,0.,1.))),0.,1.);')
      +'\n#include <colorspace_fragment>');
  };
  material.customProgramCacheKey=function(){return oldKey.call(this)+'|gfx-grade-v1-'+high;};
  material.needsUpdate=true;
  if(lut) material.addEventListener('dispose',()=>lut.dispose());
}
