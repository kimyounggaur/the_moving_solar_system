import * as T from 'three';
import {decodeStars,makePointGeometry} from '../../sky-stars.js';
import {createCoastMaps,makeCloudPattern,makeVolumeNoise,makeAirLookup} from './world-maps.js';
import {screenVertex,worldCommon,worldFragment,volumeFragment,starVertex,starFragment} from './world-shaders.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,Number.isFinite(v)?v:a));
const smooth=(a,b,x)=>{const v=clamp((x-a)/(b-a),0,1);return v*v*(3-2*v)};
const uniform=value=>({value});

export function bendHeightKm(d,r=6371){return -d*d/(r+Math.sqrt(r*r-d*d))}
export function ringGeometry(rings,directions){
  const p=[0,0,0], indices=[];
  for(let i=1;i<=rings;i++){
    const d=160*(i/rings)**2;
    for(let j=0;j<=directions;j++){
      const a=(j%directions)*Math.PI*2/directions;
      p.push(d*Math.cos(a),0,d*Math.sin(a));
    }
  }
  for(let j=0;j<directions;j++)indices.push(0,1+j+1,1+j);
  for(let i=1;i<rings;i++){
    const a=1+(i-1)*(directions+1),b=a+directions+1;
    for(let j=0;j<directions;j++)indices.push(a+j,a+j+1,b+j,b+j,a+j+1,b+j+1)
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(indices);
  return g
}
const ringVertex=`
uniform mat4 actualProjection, viewRotation;
uniform float heightKm;
varying vec3 patchPoint;
void main(){
  float d2=dot(position.xz,position.xz);
  float y=-d2/(6371.+sqrt(max(0.,6371.*6371.-d2)));
  patchPoint=vec3(position.x,y,position.z);
  vec3 eye=mat3(viewRotation)*(patchPoint-vec3(0.,heightKm,0.));
  gl_Position=actualProjection*vec4(eye,1.);
}
`
// Use the same surface material for the curved near mesh and the analytic
// distant planet. Composite the same cloud field, and let the far analytic
// surface fill the area past the patch from 110 to 160 km.
const ringFragment=worldFragment.replace('varying vec2 screenUv;','varying vec3 patchPoint;')
  .replace('vec3 ray=rayFor(screenUv),sky=skyColor(ray);','vec2 screenUv=gl_FragCoord.xy/viewportSize;\n  vec3 ray=rayFor(screenUv),sky=skyColor(ray);')
  .replace('float t=seaDistance(ray);\n  vec3 c=t<FAR?earthColor(ray,t,sky):sky;',
  `float t=seaDistance(ray);
  float blend=(1.-smoothstep(110.,160.,length(patchPoint.xz)))*(1.-smoothstep(.8,2.,heightKm));
  if(blend<.001||t>=FAR)discard;
  float meshDistance=length(patchPoint-vec3(0.,heightKm,0.));
  float corrected=mix(t,meshDistance,blend);
  vec3 c=earthColor(ray,corrected,sky);`);

function modelStars(){
  const rows=[];let seed=20261230;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  for(let i=0;i<1627;i++)rows.push({ra:rand()*360,dec:Math.asin(2*rand()-1)*180/Math.PI,mag:.3+5.6*i/1627,bv:null});
  return makePointGeometry(rows)
}

export function createWorld(renderer){
  const maps=createCoastMaps(), pattern=makeCloudPattern(), lut=makeAirLookup();
  const empty=new T.DataTexture(new Uint8Array([0,0,0,0]),1,1);empty.needsUpdate=true;
  const u={
    heightKm:uniform(.002),geometricHeightKm:uniform(0),visualTime:uniform(0),exposure:uniform(0),
    solarDir:uniform(new T.Vector3(0,.021,-1).normalize()),dpr:uniform(1),cloudCover:uniform(0),
    viewportSize:uniform(new T.Vector2(1,1)),inverseProjection:uniform(new T.Matrix4()),
    viewToWorld:uniform(new T.Matrix4()),actualProjection:uniform(new T.Matrix4()),viewRotation:uniform(new T.Matrix4()),
    atmosphereLut:uniform(lut),patternMap:uniform(pattern),scatterOn:uniform(1),phaseOn:uniform(1),
    perspectiveOn:uniform(1),cloudsOn:uniform(1),qualityLevel:uniform(1),localMap:uniform(maps.local),
    farMap:uniform(maps.far),glitterOn:uniform(1),nightOn:uniform(1),curvatureOn:uniform(1),
    reduced:uniform(0),cloudMap:uniform(empty),cloudTexel:uniform(new T.Vector2(1,1)),volumeMix:uniform(0),
    noise3d:uniform(null),viewSteps:uniform(8),lightSteps:uniform(1)
  };
  const mat=(fragmentShader,vertexShader=screenVertex,extra={})=>new T.ShaderMaterial({
    uniforms:u,vertexShader,fragmentShader,depthTest:false,depthWrite:false,...extra
  });
  const plane=new T.PlaneGeometry(2,2);
  const camera2d=new T.OrthographicCamera(-1,1,1,-1,0,2);camera2d.position.z=1;
  const baseScene=new T.Scene(),starsScene=new T.Scene(),volumeScene=new T.Scene();
  const baseMat=mat(worldFragment),patchMat=mat(ringFragment,ringVertex,{side:T.DoubleSide});
  const base=new T.Mesh(plane,baseMat);base.frustumCulled=false;base.renderOrder=0;baseScene.add(base);
  const patch=new T.Mesh(ringGeometry(40,64),patchMat);patch.frustumCulled=false;patch.renderOrder=1;baseScene.add(patch);
  const volumeMat=mat(volumeFragment,screenVertex,{toneMapped:false});
  const volumeQuad=new T.Mesh(plane,volumeMat);volumeQuad.frustumCulled=false;volumeScene.add(volumeQuad);
  const starMat=mat(starFragment,starVertex,{transparent:true});
  const points=new T.Points(modelStars(),starMat);points.frustumCulled=false;starsScene.add(points);
  const abort=new AbortController();
  let disposed=false,cat='model',quality=1,patchQ=1,renderStars=true,volumeScale=0,volumeWanted=false,
    volumeFailed='',volumeTarget=null,noiseTexture=null,noiseSize=0,targetSize=[0,0],cloudMode='thin',cloudForced=false,
    starRequest='',requestedStarCount=1627,starCount=1627;
  // vite public directory paths are served relative to BASE_URL in production.
  function requestCatalogue(path){
    if(starRequest===path)return;starRequest=path;
    fetch((import.meta.env?.BASE_URL??'/')+'sky/'+path,{signal:abort.signal}).then(r=>{
      if(!r.ok)throw new Error('Catalogue unavailable');return r.arrayBuffer()
    }).then(decodeStars).then(rows=>{
      if(disposed||starRequest!==path)return;
      const old=points.geometry;points.geometry=makePointGeometry(rows);old.dispose();cat='XHIP';starCount=rows.length
    }).catch(()=>{if(!disposed&&starRequest===path&&cat!=='XHIP')cat='model'})
  }
  const viewport=new T.Vector4(),scissor=new T.Vector4(),clear=new T.Color(),size=new T.Vector2();
  function releaseVolume(){
    volumeTarget?.dispose();volumeTarget=null;u.cloudMap.value=empty;targetSize=[0,0];
    noiseTexture?.dispose();noiseTexture=null;noiseSize=0;u.noise3d.value=null;
  }
  function prepareVolume(q,width,height){
    const scale=Math.min(Math.max(.125,volumeScale),Math.sqrt(1048576/(width*height)));
    const w=Math.max(1,Math.floor(width*scale)),h=Math.max(1,Math.floor(height*scale)),n=q>=3?64:32;
    if(!volumeTarget||w!==targetSize[0]||h!==targetSize[1]){
      volumeTarget?.dispose();
      volumeTarget=new T.WebGLRenderTarget(w,h,{depthBuffer:false,stencilBuffer:false,
        type:T.UnsignedByteType,format:T.RGBAFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
      volumeTarget.texture.colorSpace=T.NoColorSpace;targetSize=[w,h];
      u.cloudMap.value=volumeTarget.texture;u.cloudTexel.value.set(1/w,1/h);
    }
    if(noiseSize!==n){noiseTexture?.dispose();noiseTexture=makeVolumeNoise(n);noiseSize=n;u.noise3d.value=noiseTexture}
  }
  function update(frame,camera){
    if(disposed)return;
    const h=clamp(frame.heightKm??(frame.hM??0)/1000,0,400);
    u.geometricHeightKm.value=h;u.heightKm.value=Math.max(.002,h);
    const s=frame.sunDirLocal;
    if(s?.isVector3)u.solarDir.value.copy(s).normalize();else if(s?.length===3)u.solarDir.value.fromArray(s).normalize();
    const features=frame.effects;
    const enabled=id=>features instanceof Set?features.has(id):Array.isArray(features)?features.includes(id):true;
    quality=clamp(frame.quality?.quality??frame.settings?.quality??frame.quality??1,0,3)|0;
    u.qualityLevel.value=quality;u.visualTime.value=frame.reducedMotion?0:frame.visualTimeS??0;
    u.exposure.value=enabled('E11')?frame.exposureEV??0:0;u.reduced.value=frame.reducedMotion?1:0;
    for(const [k,id] of [['scatterOn','E01'],['glitterOn','E02'],['cloudsOn','E03'],['phaseOn','E04'],
      ['perspectiveOn','E06'],['curvatureOn','E07'],['nightOn','E10']])u[k].value=enabled(id)?1:0;
    cloudForced=!!frame.cloudCover;u.cloudCover.value=cloudForced?1:0;
    renderStars=enabled('E09')&&h>32;
    if(enabled('E09')&&h>4){
      requestedStarCount=quality>=3?5044:quality===0?519:1627;
      requestCatalogue(quality>=3?'stars.bin':'stars-mobile.bin');
    }
    if(quality!==patchQ&&h<2){
      const dimensions=[[20,32],[40,64],[48,96],[64,128]][quality];
      const old=patch.geometry;patch.geometry=ringGeometry(...dimensions);old.dispose();patchQ=quality;
    }
    patch.visible=enabled('E07')&&h<2;
    const q=typeof frame.quality==='object'?frame.quality:(frame.settings??frame);
    volumeScale=q.cloudScale??0;u.viewSteps.value=clamp(q.viewSteps??0,0,16)|0;
    u.lightSteps.value=clamp(q.lightSteps??0,0,3)|0;
    volumeWanted=enabled('E03')&&quality>=2&&volumeScale>0&&u.viewSteps.value>0&&h<60&&!volumeFailed;
    camera.updateMatrixWorld();
    u.inverseProjection.value.copy(camera.projectionMatrixInverse);
    u.viewToWorld.value.copy(camera.matrixWorld);u.viewRotation.value.copy(camera.matrixWorldInverse);
    u.actualProjection.value.copy(camera.projectionMatrix);
  }
  function render(r=renderer,camera){
    if(disposed||r.getContext().isContextLost())return;
    const target=r.getRenderTarget();
    if(target)size.set(target.width,target.height);else r.getDrawingBufferSize(size);
    u.viewportSize.value.copy(size);u.dpr.value=r.getPixelRatio();
    const auto=r.autoClear,autoStats=r.info.autoReset;
    r.autoClear=false;r.info.autoReset=false;
    try{
      u.volumeMix.value=0;
      cloudMode=u.cloudsOn.value?'thin':'off';
      if(volumeWanted&&size.x>0&&size.y>0&&r.capabilities.isWebGL2&&!r.xr.enabled&&!r.capabilities.logarithmicDepthBuffer){
        const state={target,scissorTest:r.getScissorTest(),alpha:r.getClearAlpha(),
          shaderError:r.debug.onShaderError,check:r.debug.checkShaderErrors};
        r.getViewport(viewport);r.getScissor(scissor);r.getClearColor(clear);
        try{
          prepareVolume(quality,size.x,size.y);
          r.debug.checkShaderErrors=true;
          r.debug.onShaderError=()=>{throw new Error('Volume shader unavailable')};
          r.setScissorTest(false);r.setRenderTarget(volumeTarget);
          const gl=r.getContext();
          if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('Cloud buffer incomplete');
          r.setClearColor(0,0);r.clear();r.render(volumeScene,camera2d);
          u.volumeMix.value=1-smooth(25,60,u.geometricHeightKm.value);cloudMode='volume';
        }catch(error){
          volumeFailed=String(error?.message??error);volumeWanted=false;releaseVolume();cloudMode='thin';
        }finally{
          r.setRenderTarget(state.target);r.setViewport(viewport);r.setScissor(scissor);r.setScissorTest(state.scissorTest);
          r.setClearColor(clear,state.alpha);r.debug.onShaderError=state.shaderError;r.debug.checkShaderErrors=state.check;
        }
      }else if(volumeTarget){releaseVolume()}
      r.render(baseScene,camera2d);
      if(renderStars&&camera){
        points.geometry.setDrawRange(0,Math.min(requestedStarCount,starCount));r.render(starsScene,camera)
      }
    }finally{r.autoClear=auto;r.info.autoReset=autoStats}
  }
  return {update,render,resize(){},diagnostics(){return {
    cloudMode,volumeFailed,cloudWidth:targetSize[0],cloudHeight:targetSize[1],
    noiseSize,starSource:cat,starCount:renderStars?Math.min(requestedStarCount,starCount):0,
    patch:patch.visible, sunTransmission:cloudForced?0:1,
  }},dispose(){
    if(disposed)return;disposed=true;abort.abort();releaseVolume();
    plane.dispose();patch.geometry.dispose();points.geometry.dispose();
    baseMat.dispose();patchMat.dispose();volumeMat.dispose();starMat.dispose();
    maps.dispose();pattern.dispose();lut.dispose();empty.dispose();
  }};
}
