import * as T from 'three';

// A separate optional ray-integrated volume. Only the existing opaque
// geometry is redrawn into half-sized depth. Transparent canopy sequences
// use the billboard path; they are not approximated as solid depth.
export function createCloudVolume(renderer) {
  let depth,field,closed=false,failed=false;
  const depthMat=new T.MeshDepthMaterial({side:T.DoubleSide});
  const geom=new T.PlaneGeometry(2,2),camera2D=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const quadVertex=`varying vec2 screenUv;
    void main(){screenUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
  const marchMat=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,toneMapped:false,
    uniforms:{depthMap:{value:null},projectionInv:{value:new T.Matrix4()},world:{value:new T.Matrix4()},
      texel:{value:new T.Vector2()},tint:{value:new T.Color()},density:{value:0},distanceLimit:{value:100},
      phase:{value:0},scale:{value:.05},layer:{value:new T.Vector2(-100000,100000)}},
    vertexShader:quadVertex,
    fragmentShader:`varying vec2 screenUv;
      uniform sampler2D depthMap;
      uniform mat4 projectionInv,world;
      uniform vec2 texel;
      uniform vec3 tint;
      uniform float density,distanceLimit,phase,scale;uniform vec2 layer;
      float fogPattern(vec3 p) {
        return clamp(.51+.24*sin(dot(p,vec3(.8,.5,.3)))+
          .15*sin(dot(p,vec3(-.4,1.1,1.5))+2.)+
          .10*sin(dot(p,vec3(2.1,-1.4,.7))),0.,1.);
      }
      void main(){
        // Conservative neighbourhood depth avoids bleeding across silhouettes.
        float z=texture2D(depthMap,screenUv).r;
        z=min(z,texture2D(depthMap,screenUv+vec2(texel.x,0.)).r);
        z=min(z,texture2D(depthMap,screenUv-vec2(texel.x,0.)).r);
        z=min(z,texture2D(depthMap,screenUv+vec2(0.,texel.y)).r);
        z=min(z,texture2D(depthMap,screenUv-vec2(0.,texel.y)).r);
        vec4 eye=projectionInv*vec4(screenUv*2.-1.,z*2.-1.,1.);
        vec3 end=eye.xyz/max(eye.w,.0000001);
        vec3 straight=normalize(end);
        float farT=min(length(end),distanceLimit), startT=min(3.,farT);
        // Intersect the view ray with finite local cloud bounds.
        vec3 origin=world[3].xyz;
        float dy=(world*vec4(straight,0.)).y;
        if(abs(dy)<.00001){
          if(origin.y<layer.x||origin.y>layer.y){gl_FragColor=vec4(0.);return;}
        }else{
          vec2 t=(layer-origin.y)/dy;
          startT=max(startT,min(t.x,t.y));
          farT=min(farT,max(t.x,t.y));
        }
        if(farT<=startT){gl_FragColor=vec4(0.);return;}
        float ds=(farT-startT)/12., trans=1.;vec3 c=vec3(0.);
        vec3 drift=vec3(cos(phase*6.283185),0.,sin(phase*6.283185))*1.8;
        for(int i=0;i<12;i++){
          vec3 p=(world*vec4(straight*(startT+(float(i)+.5)*ds),1.)).xyz;
          float rho=smoothstep(.35,.84,fogPattern(p*scale+drift))*density;
          float a=1.-exp(-rho*ds/max(distanceLimit,1.)*2.6);
          c+=trans*a*tint*(.86+.14*fogPattern(p*scale*1.8));
          trans*=1.-a;
          if(trans<.03)break;
        }
        gl_FragColor=vec4(c,1.-trans);
      }`,
  });
  const compositeMat=new T.ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,
    uniforms:{cloudMap:{value:null},depthMap:{value:null},texel:{value:new T.Vector2()}},
    vertexShader:quadVertex,
    fragmentShader:`varying vec2 screenUv;uniform sampler2D cloudMap,depthMap;uniform vec2 texel;
      void main(){
        // Use only neighbours on the same side of a depth edge. The fallback
        // at an uncertain edge is less cloud, never an opaque halo.
        float z=texture2D(depthMap,screenUv).r;
        vec4 c=texture2D(cloudMap,screenUv);float total=1.;
        vec2 xy=vec2(texel.x,0.);vec2 yz=vec2(0.,texel.y);
        vec2 q=screenUv+xy;
        float w=1.-smoothstep(.0005,.002,abs(texture2D(depthMap,q).r-z));
        c+=texture2D(cloudMap,q)*w;total+=w;
        q=screenUv-xy;w=1.-smoothstep(.0005,.002,abs(texture2D(depthMap,q).r-z));
        c+=texture2D(cloudMap,q)*w;total+=w;
        q=screenUv+yz;w=1.-smoothstep(.0005,.002,abs(texture2D(depthMap,q).r-z));
        c+=texture2D(cloudMap,q)*w;total+=w;
        q=screenUv-yz;w=1.-smoothstep(.0005,.002,abs(texture2D(depthMap,q).r-z));
        c+=texture2D(cloudMap,q)*w;total+=w;c/=total;
        gl_FragColor=vec4(c.rgb/max(c.a,.0001),c.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const marchScene=new T.Scene(),compositeScene=new T.Scene();
  marchScene.add(new T.Mesh(geom,marchMat));compositeScene.add(new T.Mesh(geom,compositeMat));
  const size=new T.Vector2(),viewport=new T.Vector4(),scissor=new T.Vector4(),clearColor=new T.Color();
  function releaseTargets(){
    depth?.depthTexture?.dispose();depth?.dispose();field?.dispose();depth=field=undefined;
  }
  function resize(){
    renderer.getDrawingBufferSize(size);
    const w=Math.floor(size.x/2),h=Math.floor(size.y/2);
    if(!w||!h||w*h>1024*1024)return false;
    if(depth?.width===w&&depth.height===h)return true;
    releaseTargets();
    depth=new T.WebGLRenderTarget(w,h,{depthBuffer:true,stencilBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
    depth.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);
    depth.depthTexture.minFilter=depth.depthTexture.magFilter=T.NearestFilter;
    field=new T.WebGLRenderTarget(w,h,{depthBuffer:false,stencilBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
    marchMat.uniforms.depthMap.value=depth.depthTexture;
    compositeMat.uniforms.depthMap.value=depth.depthTexture;
    compositeMat.uniforms.cloudMap.value=field.texture;
    marchMat.uniforms.texel.value.set(1/w,1/h);
    compositeMat.uniforms.texel.value.set(1/w,1/h);
    return true;
  }
  function render(scene,camera,{density=0,tint=0xffffff,distance=100,phase=0,scale=.05,layer=[-100000,100000]}){
    if(closed||failed||!Number.isFinite(density)||density<=0||renderer.getRenderTarget()||
      renderer.capabilities.logarithmicDepthBuffer||renderer.xr.enabled||!camera.isPerspectiveCamera)return false;
    if(renderer.getContext().isContextLost())return false;
    const old={target:renderer.getRenderTarget(),auto:renderer.autoClear,stats:renderer.info.autoReset,
      bg:scene.background,override:scene.overrideMaterial,shadows:renderer.shadowMap.autoUpdate,
      scissorTest:renderer.getScissorTest(),clearAlpha:renderer.getClearAlpha(),shaderError:renderer.debug.onShaderError,
      checkShaderErrors:renderer.debug.checkShaderErrors};
    renderer.getViewport(viewport);renderer.getScissor(scissor);renderer.getClearColor(clearColor);
    const hidden=[];
    function restoreScene(){
      for(const m of hidden)m.visible=true;
      hidden.length=0;
      scene.background=old.bg;scene.overrideMaterial=old.override;
    }
    try{
      if(!resize()) {releaseTargets();return false;}
      renderer.debug.checkShaderErrors=true;
      renderer.debug.onShaderError=()=>{throw new Error('cloud volume shader unavailable');};
      renderer.autoClear=false;renderer.info.autoReset=false;renderer.shadowMap.autoUpdate=false;
      renderer.setScissorTest(false);
      scene.traverseVisible(obj=>{
        if(!obj.material)return;
        const mats=Array.isArray(obj.material)?obj.material:[obj.material];
        if(!obj.isMesh||!mats.every(m=>!m.transparent&&m.depthWrite&&m.depthTest&&m.alphaTest===0)){
          hidden.push(obj);obj.visible=false;
        }
      });
      scene.background=null;scene.overrideMaterial=depthMat;
      renderer.setRenderTarget(depth);
      const gl=renderer.getContext();
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('cloud depth unavailable');
      renderer.clear();renderer.render(scene,camera);
      restoreScene();
      marchMat.uniforms.projectionInv.value.copy(camera.projectionMatrixInverse);
      marchMat.uniforms.world.value.copy(camera.matrixWorld);
      marchMat.uniforms.density.value=T.MathUtils.clamp(density,0,1);
      marchMat.uniforms.tint.value.set(tint);
      marchMat.uniforms.phase.value=phase;
      marchMat.uniforms.distanceLimit.value=Math.max(5,distance);
      marchMat.uniforms.scale.value=scale;
      marchMat.uniforms.layer.value.set(layer[0],layer[1]);
      renderer.setRenderTarget(field);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('cloud field unavailable');
      renderer.clear();renderer.render(marchScene,camera2D);
      renderer.setRenderTarget(null);renderer.setViewport(viewport);renderer.setScissor(scissor);
      renderer.setScissorTest(old.scissorTest);
      renderer.render(compositeScene,camera2D);
      return true;
    }catch{
      failed=true;releaseTargets();return false;
    }finally{
      restoreScene();
      renderer.setRenderTarget(old.target);renderer.setViewport(viewport);renderer.setScissor(scissor);
      renderer.setScissorTest(old.scissorTest);renderer.setClearColor(clearColor,old.clearAlpha);
      renderer.autoClear=old.auto;renderer.info.autoReset=old.stats;renderer.shadowMap.autoUpdate=old.shadows;
      renderer.debug.onShaderError=old.shaderError;renderer.debug.checkShaderErrors=old.checkShaderErrors;
    }
  }
  return {render,dispose(){if(closed)return;closed=true;releaseTargets();geom.dispose();depthMat.dispose();marchMat.dispose();compositeMat.dispose();}};
}
