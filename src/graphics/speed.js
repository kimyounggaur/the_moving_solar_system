import * as T from 'three';
import { WARP_TIMES } from '../warp-timeline.js';
export function warpBlurAmount(t){return T.MathUtils.smoothstep(t,WARP_TIMES.launch,WARP_TIMES.tunnel)*
    (1-T.MathUtils.smoothstep(t,WARP_TIMES.brake,WARP_TIMES.arrival));}
// Only the background pass is sampled. A failed optional target stays on the
// direct rendering path. The target dies at shot end, not at page unload.
export function createSpeedBlur(renderer){
  const size=new T.Vector2(), vp=new T.Vector4(), sc=new T.Vector4();
  let target=null, screen=null, material=null, mesh=null, camera=null, failed=false;
  function release(){target?.dispose();target=null;mesh?.geometry.dispose();material?.dispose();material=mesh=screen=camera=null;}
  function prepare(){
    renderer.getDrawingBufferSize(size);
    if(size.x<=0||size.y<=0||size.x*size.y>3000000||!renderer.extensions.has('EXT_color_buffer_float'))return false;
    const w=Math.max(1,Math.floor(size.x*.75)),h=Math.max(1,Math.floor(size.y*.75));
    if(!target||target.width!==w||target.height!==h){
      target?.dispose();
      target=new T.WebGLRenderTarget(w,h,{depthBuffer:true,stencilBuffer:false,type:T.HalfFloatType});
      target.texture.colorSpace=T.LinearSRGBColorSpace;
    }
    if(!material){
      screen=new T.Scene();camera=new T.OrthographicCamera(-1,1,1,-1,0,2);camera.position.z=1;
      material=new T.ShaderMaterial({
        uniforms:{inputTex:{value:null},strength:{value:0},aspect:{value:1},center:{value:new T.Vector2(.5,.5)}},
        vertexShader:'varying vec2 tex; void main(){tex=uv; gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader:`varying vec2 tex; uniform sampler2D inputTex; uniform float strength,aspect; uniform vec2 center;
          void main(){
            vec2 d=tex-center;
            float edge=smoothstep(.45,.95,length(d*vec2(aspect,1.))*2.);
            vec2 shift=d*strength*edge*.024;
            vec4 c=texture2D(inputTex,tex)*.4;
            for(int i=1;i<=2;i++){vec2 p=shift*float(i)*.5;
              c+=.15*(texture2D(inputTex,clamp(tex+p,0.,1.))+texture2D(inputTex,clamp(tex-p,0.,1.)));
            }
            gl_FragColor=c;
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,depthTest:false,depthWrite:false});
      mesh=new T.Mesh(new T.PlaneGeometry(2,2),material);mesh.frustumCulled=false;screen.add(mesh);
    }
    return true;
  }
  return {release,draw(scene,view,amount,center){
    if(failed||amount<=.001||renderer.getRenderTarget())return false;
    const previous=renderer.getRenderTarget(), auto=renderer.autoClear, scTest=renderer.getScissorTest();
    renderer.getViewport(vp);renderer.getScissor(sc);
    try{
      if(!prepare())return false;
      renderer.setScissorTest(false);renderer.autoClear=true;
      renderer.setRenderTarget(target);renderer.render(scene,view);
      renderer.setRenderTarget(previous);renderer.setViewport(vp);renderer.setScissor(sc);renderer.setScissorTest(scTest);
      material.uniforms.inputTex.value=target.texture;
      material.uniforms.strength.value=amount;
      material.uniforms.aspect.value=Math.max(.5,size.x/size.y);
      material.uniforms.center.value.copy(center);
      renderer.render(screen,camera);
      return true;
    }catch{failed=true;release();return false;}
    finally{renderer.setRenderTarget(previous);renderer.setViewport(vp);renderer.setScissor(sc);renderer.setScissorTest(scTest);renderer.autoClear=auto;}
  }};
}
