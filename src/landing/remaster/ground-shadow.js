import * as T from 'three';
import { graphicsEnabled } from '../../graphics/config.js';
import { addChunk,nearContactStrength,surfacePatch } from '../../graphics/surface.js';

// Project to the existing receiving triangles, not an offset plane. The same
// material chain handles texture detail, contact occlusion and the primary
// cast silhouette; none of them moves a vertex or claims a physical contact.
export function attachGroundShadow(mesh,pose,anchor,headingRad,sun,{enhanced=graphicsEnabled('contactShade')}={}) {
  const level={value:0}, jet={value:0}, strength={value:1};
  const contact=pose.contacts.map(p=>new T.Vector3(p.x,p.y,p.z));
  const cast={value:1};
  const actual=contact.map(p=>p.clone());
  const padWeights=new Float32Array(3);
  const ray=new T.Vector2(sun.x,sun.z).divideScalar(Math.max(.045,sun.y));
  if(enhanced) {
    ray.clampLength(0,12);
    if(sun.y<=0) ray.set(0,0);
  }
  const shaderUniforms={
    landingOrigin:{value:new T.Vector3(anchor.x,pose.datumY,anchor.z)},
    landingYaw:{value:new T.Vector2(Math.cos(headingRad),Math.sin(headingRad))},
    landingRay:{value:ray},
    landingPads:{value:contact}, landingLevel:level, landingJet:jet, landingStrength:strength,
  };
  const vertexPatch = shader => {
    Object.assign(shader.uniforms,shaderUniforms);
    shader.vertexShader='varying vec3 landingPoint; uniform vec3 landingOrigin; uniform vec2 landingYaw;\n'+
      addChunk(shader.vertexShader,'begin_vertex',`
        #include <begin_vertex>
        landingPoint=position-landingOrigin;
        landingPoint.xz=mat2(landingYaw.x,-landingYaw.y,landingYaw.y,landingYaw.x)*landingPoint.xz;
      `);
  };
  const baseline=shader=>{
      vertexPatch(shader);
      shader.fragmentShader=`
        varying vec3 landingPoint;
        uniform vec2 landingRay;
        uniform vec3 landingPads[3];
        uniform float landingLevel,landingJet,landingStrength;
      `+addChunk(shader.fragmentShader,'opaque_fragment',`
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
  if(enhanced) {
    surfacePatch(mesh.material,'projected-shadow-v2',shader=>{
      vertexPatch(shader);
      shader.uniforms.gPadPoints={value:actual};
      shader.uniforms.gPadWeights={value:padWeights};
      shader.uniforms.gCastStrength=cast;
      shader.fragmentShader=`
        varying vec3 landingPoint;
        uniform vec2 landingRay;
        uniform vec3 gPadPoints[3];
        uniform float gPadWeights[3];
        uniform float landingLevel, landingJet, landingStrength, gCastStrength;
      `+addChunk(shader.fragmentShader,'aomap_fragment',`
        #include <aomap_fragment>
        if (landingStrength>0.0 && dot(landingPoint.xz,landingPoint.xz)<36000.0) {
          float gGap=landingLevel-landingPoint.y;
          vec2 gHull=landingPoint.xz+landingRay*(gGap+2.6);
          float gCast=1.0-smoothstep(.9,1.0,length(gHull/vec2(3.35,4.1)));
          gCast=max(gCast,1.0-smoothstep(.9,1.0,length((gHull-vec2(0.,.85))/vec2(4.35,1.5))));
          float gContact=0.;
          for(int gi=0;gi<3;gi++){
            vec3 gFoot=gPadPoints[gi];
            if(gPadWeights[gi]>=0.) {
              vec2 gPad=landingPoint.xz+landingRay*(gFoot.y-landingPoint.y+.09)-gFoot.xz;
              vec2 gStrut=gHull-gPad;
              float gEdge=clamp(dot(-gPad,gStrut)/max(.001,dot(gStrut,gStrut)),0.,1.);
              gCast=max(gCast,1.-smoothstep(.095,.18,length(gPad+gEdge*gStrut)));
              gCast=max(gCast,1.-smoothstep(.53,.67,length(gPad)));
              gContact=max(gContact,(1.-smoothstep(.38,.72,length(landingPoint.xz-gFoot.xz)))*gPadWeights[gi]);
            }
          }
          float gDirect=1.-gCast*landingStrength*gCastStrength*.86;
          reflectedLight.directDiffuse*=gDirect;
          reflectedLight.directSpecular*=gDirect;
          reflectedLight.indirectDiffuse*=1.-gContact*landingStrength*.63;
        }
      `);
      shader.fragmentShader=addChunk(shader.fragmentShader,'opaque_fragment',`
        if(landingStrength>0. && dot(landingPoint.xz,landingPoint.xz)<36000.) {
          vec2 nozzle=vec2(abs(landingPoint.x)-2.74,landingPoint.z-1.);
          outgoingLight+=vec3(.21,.41,.87)*landingJet/(1.+dot(nozzle,nozzle));
        }
        #include <opaque_fragment>
      `);
    },baseline);
  } else surfacePatch(mesh.material,'projected-shadow-v1',baseline,baseline);

  // 'feet' contains current visual contact-node positions in the local map
  // metres, not physical touchdown decisions. An empty list suppresses the
  // three supports while the rig is stowed. A static pose uses its saved feet.
  return (h,power,visible,feet)=>{
    level.value=h;
    jet.value=Number.isFinite(power)?power:0;
    if(enhanced) {
      strength.value=visible?1-T.MathUtils.smoothstep(h,30,55):0;
      cast.value=T.MathUtils.smoothstep(sun.y,.018,.095);
      for(let i=0;i<3;i++){
        const p=feet===undefined?{x:contact[i].x,y:contact[i].y+h,z:contact[i].z}:feet[i];
        if(!p||![p.x,p.y,p.z].every(Number.isFinite)) {
          actual[i].set(0,0,0);padWeights[i]=-1;continue;
        }
        actual[i].set(p.x,p.y,p.z);
        const sample=pose.height?pose.height(p.x,p.z):contact[i].y;
        padWeights[i]=nearContactStrength(p.y-sample);
      }
    } else {
      strength.value=visible ? (sun.y>.045?1:.42)*(1-T.MathUtils.smoothstep(h,30,55)):0;
      if (sun.y<=.045) shaderUniforms.landingRay.value.set(0,0);
    }
  };
}
