import * as T from 'three';

// Project the receiving fragment back to the hull and each shoe along the
// sunlight direction. Thus the shadow follows the mesh even over the stitches,
// without cloning the ship, rendering a depth map or offsetting a second plane.
export function attachGroundShadow(mesh,pose,anchor,headingRad,sun) {
  const level={value:0}, jet={value:0}, strength={value:1};
  const contact=pose.contacts.map(p=>new T.Vector3(p.x,p.y,p.z));
  const shaderUniforms={
    landingOrigin:{value:new T.Vector3(anchor.x,pose.datumY,anchor.z)},
    landingYaw:{value:new T.Vector2(Math.cos(headingRad),Math.sin(headingRad))},
    landingRay:{value:new T.Vector2(sun.x,sun.z).divideScalar(Math.max(.045,sun.y))},
    landingPads:{value:contact}, landingLevel:level, landingJet:jet, landingStrength:strength,
  };
  mesh.material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,shaderUniforms);
    // Mesh positions remain in the same map frame during approach and after
    // transfer. Convert once per vertex, independently of any scene parent.
    shader.vertexShader='varying vec3 landingPoint; uniform vec3 landingOrigin; uniform vec2 landingYaw;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        landingPoint=position-landingOrigin;
        landingPoint.xz=mat2(landingYaw.x,-landingYaw.y,landingYaw.y,landingYaw.x)*landingPoint.xz;
      `);
    shader.fragmentShader=`
      varying vec3 landingPoint;
      uniform vec2 landingRay;
      uniform vec3 landingPads[3];
      uniform float landingLevel,landingJet,landingStrength;
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      if (landingStrength>0.0 && dot(landingPoint.xz,landingPoint.xz)<36000.0) {
        float gap=landingLevel-landingPoint.y;
        vec2 p=landingPoint.xz+landingRay*(gap+2.6);
        float shade=1.0-smoothstep(.9,1.0,length(p/vec2(3.35,4.1)));
        shade=max(shade,1.0-smoothstep(.9,1.0,length((p-vec2(0.,.85))/vec2(4.35,1.5))));
        for (int i=0;i<3;i++) {
          vec3 foot=landingPads[i];
          vec2 pad=landingPoint.xz+landingRay*(gap+foot.y+.09)-foot.xz;
          vec2 strut=p-pad;
          float edge=clamp(dot(-pad,strut)/max(.001,dot(strut,strut)),0.,1.);
          shade=max(shade,1.-smoothstep(.095,.18,length(pad+edge*strut)));
          shade=max(shade,1.-smoothstep(.53,.67,length(pad)));
          float pin=length(landingPoint.xz-foot.xz);
          shade=max(shade,(1.-smoothstep(.38,.79,pin))*(1.-smoothstep(.05,.52,landingLevel)));
        }
        outgoingLight*=1.-shade*landingStrength*.76;
        vec2 nozzle=vec2(abs(landingPoint.x)-2.74,landingPoint.z-1.);
        outgoingLight+=vec3(.21,.41,.87)*landingJet/(1.+dot(nozzle,nozzle));
      }
      #include <opaque_fragment>
    `);
  };
  return (h,power,visible)=>{
    level.value=h;
    jet.value=power;
    strength.value=visible ? (sun.y>.045?1:.42)*(1-T.MathUtils.smoothstep(h,30,55)):0;
    if (sun.y<=.045) shaderUniforms.landingRay.value.set(0,0);
  };
}
