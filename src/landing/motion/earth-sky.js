import * as T from 'three';
import {horizonDip} from '../../sky-to-space/profile.js';

// Display-only adapter. Existing local/orbit sky, geometry and physics stay owned by the landing scene.
const commonGLSL=`
  uniform vec3 localUp,solarDir,top,horizon;
  uniform float heightKm,dip;
  float airFor(vec3 dir){
    float vert=dot(dir,localUp);
    float limb=exp(-abs(asin(clamp(vert,-1.,1.))+dip)*mix(5.,14.,smoothstep(0.,150.,heightKm)));
    float ambient=exp(-heightKm/8.);
    float tangent=exp(-max(0.,heightKm-100.)/750.)*.35*limb;
    return clamp(ambient*(.55+.45*limb)+tangent*(1.-ambient),0.,1.);
  }
  vec3 skyFor(vec3 dir){
    float mu=clamp(dot(dir,solarDir),-1.,1.);
    float edge=exp(-max(0.,asin(clamp(dot(dir,localUp),-1.,1.))+dip)*3.1);
    vec3 atm=mix(top,horizon,edge);
    atm*=.87+.11*(mu*mu)+.13*pow(max(mu,0.),12.);
    return mix(vec3(.001,.0018,.0037),atm,airFor(dir));
  }
`;
export function createEarthSkyAdapter({card,localSky,orbitSky,surface,orbit}){
  const skyRecords=[];
  const uniformUp=new T.Vector3(0,1,0),sun=localSky.solar.position.clone().normalize();
  const originalSurfaceFog=surface.fog?.clone(),originalOrbitFog=orbit.fog?.clone();
  function create(sky){
    const uniform={localUp:{value:uniformUp.clone()},solarDir:{value:sun.clone()},heightKm:{value:0},dip:{value:0},
      top:{value:new T.Color(card.atmosphere.sky.top)},horizon:{value:new T.Color(card.atmosphere.sky.horizon)}};
    const existing=sky.dome.children.filter(o=>o.name==='directional educational scattering').map(o=>({o,visible:o.visible}));
    for(const item of existing)item.o.visible=false;
    const domeMat=new T.ShaderMaterial({uniforms:uniform,side:T.BackSide,fog:false,toneMapped:false,depthWrite:false,depthTest:false,
      vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec3 dir;${commonGLSL} void main(){gl_FragColor=vec4(skyFor(normalize(dir)),1.);\n#include <colorspace_fragment>\n}`});
    const dome=new T.Mesh(new T.SphereGeometry(1.36,32,16),domeMat);
    dome.frustumCulled=false;dome.renderOrder=-20;sky.dome.add(dome);
    const originalStars=sky.stars.material;
    const starMat=new T.ShaderMaterial({uniforms:uniform,transparent:true,depthWrite:false,depthTest:true,toneMapped:false,fog:false,
      vertexShader:`attribute vec3 color;varying vec3 dir,starColor;void main(){dir=position;starColor=color;gl_PointSize=1.8;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec3 dir,starColor;${commonGLSL} void main(){vec3 d=normalize(dir);float sky=dot(skyFor(d),vec3(.2126,.7152,.0722));float mask=step(-dip,asin(clamp(dot(d,localUp),-1.,1.)))*(1.-smoothstep(.012,.085,sky));float a=mask*(1.-smoothstep(.2,.5,length(gl_PointCoord-.5)));if(a<.003)discard;gl_FragColor=vec4(starColor,a);\n#include <colorspace_fragment>\n}`});
    sky.stars.material=starMat;
    return {sky,uniform,dome,starMat,originalStars,existing,starsVisible:sky.stars.visible};
  }
  try{for(const sky of [localSky,orbitSky])skyRecords.push(create(sky));}
  catch(e){for(const r of skyRecords)restore(r);throw e;}
  function restore(r){r.dome.removeFromParent();r.dome.geometry.dispose();r.dome.material.dispose();r.starMat.dispose();
    r.sky.stars.material=r.originalStars;r.sky.stars.visible=r.starsVisible;for(const item of r.existing)item.o.visible=item.visible;}
  let closed=false, lastOrbitFog=null,lastSurfaceFog=null;
  const fallbackColor = new T.Color(card.atmosphere.sky.horizon),topColor=new T.Color(card.atmosphere.sky.top);
  return {
    update({flying,sky,heightM,camera,active}){
      if(closed||!Number.isFinite(heightM))return;
      const r=skyRecords.find(v=>v.sky===sky);if(!r)return;
      const u=r.uniform;
      if(flying)u.localUp.value.copy(camera.position).normalize();else u.localUp.value.set(0,1,0);
      u.heightKm.value=heightM/1000;u.dip.value=horizonDip(heightM,card.radius);
      sky.stars.visible=true;
      if(active.fog){
        if(flying)lastOrbitFog=active.fog.density;else lastSurfaceFog=active.fog.density;
        // Fog remains the single aerial-perspective path for terrain materials.
        const air=Math.exp(-heightM/8500);
        const d=originalSurfaceFog?.density??.003;
        active.fog.density=d*air*(flying?card.radius:1);
        active.fog.color.copy(fallbackColor).lerp(topColor,.22*(1-air));
      }
    },
    dispose(){if(closed)return;closed=true;skyRecords.forEach(restore);
      if(surface.fog&&originalSurfaceFog){surface.fog.copy?.(originalSurfaceFog);surface.fog.color.copy(originalSurfaceFog.color);surface.fog.density=originalSurfaceFog.density;}
      if(orbit.fog){orbit.fog.color.copy(originalOrbitFog?.color??fallbackColor);orbit.fog.density=lastOrbitFog??0;}
      void lastSurfaceFog;
    },
  };
}
