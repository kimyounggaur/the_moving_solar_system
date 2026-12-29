import * as THREE from 'three';
import { siteSky } from '../landing-core.js';
import { sunDirection } from './camera.js';
import { graphicsEnabled } from '../../graphics/config.js';
import { makeScatteringDome } from '../../graphics/atmosphere.js';

const rad=THREE.MathUtils.degToRad;
export function direction(azimuth,elevation){
  const a=rad(azimuth),e=rad(elevation);
  return new THREE.Vector3(Math.sin(a)*Math.cos(e),Math.sin(e),-Math.cos(a)*Math.cos(e));
}
const skyColors={moon:0xaeabb3,jupiter:0xd5a888,saturn:0xd7ba82,mars:0xaf7154,earth:0x779ac6,pluto:0xb6a499,charon:0xc4c0bd};
export function makeSky(card,map,hideAtmosphere=false,mobile=false) {
  const dome=new THREE.Group(); dome.name='sky directions';
  const info=siteSky(card), sun=sunDirection(card);
  let seed=182619;const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const positions=[],colors=[];
  for(let i=0;i<1050;i++){
    const a=random()*Math.PI*2,y=random()*2-1,r=Math.sqrt(1-y*y);
    positions.push(Math.sin(a)*r*1.3,y*1.3,Math.cos(a)*r*1.3);
    const v=.12+random()**4*.85;colors.push(v,v*.94,v*.88);
  }
  const geom=new THREE.BufferGeometry();
  geom.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geom.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const stars=new THREE.Points(geom,new THREE.PointsMaterial({size:1.25,sizeAttenuation:false,depthWrite:false,vertexColors:true,fog:false,toneMapped:false}));
  stars.visible=!card.atmosphere||hideAtmosphere;
  dome.add(stars);
  const scatter=card.atmosphere&&graphicsEnabled('scattering',card.id)
    ?makeScatteringDome({bodyId:card.id,top:card.atmosphere.sky.top,horizon:card.atmosphere.sky.horizon,sun,mobile}):null;
  if(scatter){scatter.setBlend(hideAtmosphere?0:1);dome.add(scatter.mesh);}
  // Keep angular diameter accurate under eye translation. A unit distance is
  // intentional: the sky will be centred on the camera and uniformly scaled.
  let feature=null, solar=null;
  const solarDiameter=card.skyBody?.id==='sun'?info.diameter:.53/Math.max(.3,({earth:1,mars:1.52,io:5.2,europa:5.2,ganymede:5.2,callisto:5.2,enceladus:9.6,titan:9.6,pluto:39.5,charon:39.5}[card.id]??1));
  solar=new THREE.Mesh(new THREE.SphereGeometry(Math.max(.00012,Math.sin(rad(solarDiameter/2))),28,16),
    new THREE.MeshBasicMaterial({color:0xffe8b8,fog:false,toneMapped:false}));
  solar.position.copy(sun); dome.add(solar);
  if(info.visible && card.skyBody?.id==='sun')feature=solar;
  else if(info.visible && card.skyBody) {
    const radius=Math.sin(rad(info.diameter/2));
    const mat=new THREE.MeshStandardMaterial({color:map?0xffffff:(skyColors[card.skyBody.id]??0xb6c4d9),
      map:map??null,roughness:1,metalness:0,emissive:0x181f28,emissiveIntensity:.2,fog:false});
    feature=new THREE.Mesh(new THREE.SphereGeometry(radius,64,32),mat);
    feature.position.copy(direction(info.azimuth,info.elevation));
    dome.add(feature);
    if(card.skyBody.id==='saturn'){
      const ring=new THREE.Mesh(new THREE.RingGeometry(radius*1.22,radius*2.23,92,4),
        new THREE.MeshBasicMaterial({color:0xd7c29e,transparent:true,opacity:.78,side:THREE.DoubleSide,fog:false}));
      ring.rotation.set(Math.PI/2-.18,0,.32);
      feature.add(ring);
    }
  }
  if(scatter&&card.id==='titan'&&!hideAtmosphere)solar.visible=false;
  return {dome,feature,solar,stars,setAtmosphere(value){
    scatter?.setBlend(value);
    if(scatter&&card.id==='titan')solar.visible=hideAtmosphere&&value<.4;
  }};
}

export function orientGlobe(mesh,card) {
  const lon=rad(card.longitude),lat=rad(card.latitude);
  const east=new THREE.Vector3(-Math.sin(lon),0,-Math.cos(lon));
  const up=new THREE.Vector3(Math.cos(lon)*Math.cos(lat),Math.sin(lat),-Math.sin(lon)*Math.cos(lat));
  const south=new THREE.Vector3().crossVectors(east,up);
  mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(east,up,south)).invert();
}

function schematicMap(card){
  const w=256,h=128,data=new Uint8Array(w*h*4);
  const base=new THREE.Color(card.ground.base),dark=new THREE.Color(card.ground.dark),light=new THREE.Color(card.ground.light),c=new THREE.Color();
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/w,v=y/(h-1),a=u*Math.PI*2,b=(v-.5)*Math.PI;
    const nx=Math.cos(a)*Math.cos(b),ny=Math.sin(b),nz=Math.sin(a)*Math.cos(b);
    let tone=.36*Math.sin(nx*17+ny*11+nz*4)*Math.cos(nz*9-ny*6)+.17*Math.sin(nx*55-nz*33+ny*27);
    if(card.mode==='probe'){
      const warp=v+.012*Math.sin(a*5)+.006*Math.sin(a*11+v*27);
      tone=Math.sin(warp*66)*.36+Math.sin(warp*35)*.42+Math.sin(warp*130)*.09;
      if(card.id==='uranus')tone*=.15;
      if(card.id==='neptune')tone=tone*.46+.14*Math.sin(a*10+v*75);
      if(card.id==='saturn')tone*=.66;
    }
    c.copy(base).lerp(tone<0?dark:light,Math.min(.9,Math.abs(tone)));
    if(card.id==='earth'){
      const land=Math.sin(nx*5+ny*3)+Math.cos(nz*7-ny*2)+Math.sin(nx*12+nz*5)*.35;
      c.set(land>.45?0x6d8666:0x315e93).lerp(light,Math.abs(ny)**8*.55);
    }
    c.convertLinearToSRGB();
    const i=(y*w+x)*4;data[i]=Math.round(c.r*255);data[i+1]=Math.round(c.g*255);data[i+2]=Math.round(c.b*255);data[i+3]=255;
  }
  const map=new THREE.DataTexture(data,w,h);
  map.colorSpace=THREE.SRGBColorSpace;map.wrapS=THREE.RepeatWrapping;
  map.minFilter=THREE.LinearFilter;map.magFilter=THREE.LinearFilter;map.needsUpdate=true;
  return map;
}

export function makeGlobe(card,map,bodyGeometry,mobile,remaster) {
  const frame=remaster?.ground?.dockFrame;
  let geometry;
  if (frame) geometry=frame.makeGeometry();
  else if(card.mode==='dock'&&bodyGeometry){
    geometry=bodyGeometry.clone();
    geometry.computeBoundingSphere();
    const radius=geometry.boundingSphere?.radius;
    if(radius>0)geometry.scale(1/radius,1/radius,1/radius);
  }else{
    geometry=new THREE.SphereGeometry(1,mobile?80:144,mobile?48:84);
    if(card.mode==='dock'){
      // Irregular silhouette even without the optional cached PDS mesh.
      const p=geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const factor=1+.055*Math.sin(5*x+7*y-4*z)+.035*Math.sin(11*x+9*z);
        p.setXYZ(i,x*factor*(card.id==='phobos'?1:.91),y*.73*factor,z*.85*factor);
      }
      geometry.computeVertexNormals();
    }
  }
  let generatedMap;
  if(!geometry.attributes.uv){
    // PDS shape meshes may lack UVs. Preserve their real geometry and add
    // deterministic surface mottling without inventing a mapped landing site.
    const p=geometry.attributes.position,colors=new Float32Array(p.count*3),base=new THREE.Color(card.ground.base),dark=new THREE.Color(card.ground.dark),light=new THREE.Color(card.ground.light),c=new THREE.Color();
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),n=.24*Math.sin(x*19+y*9-z*11)+.13*Math.cos(z*53-x*17);
      c.copy(base).lerp(n<0?dark:light,Math.abs(n)).toArray(colors,3*i);
    }
    geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
    map=null;
  }else if(!map)map=generatedMap=schematicMap(card);
  const mat=new THREE.MeshStandardMaterial({color:0xffffff,map:map??null,vertexColors:!map,
    roughness:1,metalness:0,emissive:0x171b24,emissiveIntensity:.32});
  const globe=new THREE.Mesh(geometry,mat);globe.name='approach globe '+card.id;
  if (frame) globe.quaternion.copy(frame.orientation);
  else orientGlobe(globe,card);
  globe.updateMatrixWorld(true);
  // Landing-point radial intersection uses the same geometry as the globe
  // and prevents an approach ending inside an irregular moon.
  const ray=new THREE.Raycaster(new THREE.Vector3(0,3,0),new THREE.Vector3(0,-1,0),0,4);
  function radialHit(angle){
    if (frame && angle===0) return {point:frame.point.clone().divideScalar(card.radius),normal:frame.normal.clone()};
    const axis=new THREE.Vector3(0,Math.cos(angle),Math.sin(angle));
    ray.set(axis.clone().multiplyScalar(3),axis.clone().negate());
    const hit=ray.intersectObject(globe)[0];
    return {point:hit?.point??axis,normal:hit?.face?.normal.clone().applyQuaternion(globe.quaternion).normalize()??axis};
  }
  const contact=radialHit(0),contactY=remaster && card.mode!=='dock'?1:contact.point.y;
  const arc=rad(card.latitude<-50?-40:40);
  // Cache a short radial profile only for irregular moons, avoiding repeated
  // intersection tests against the larger borrowed shape on every frame.
  const samples=card.mode==='dock'?Array.from({length:25},(_,i)=>radialHit(arc*i/24)):null;
  function sampleSurface(angle){
    if(!samples)return {point:new THREE.Vector3(0,Math.cos(angle),Math.sin(angle)),normal:new THREE.Vector3(0,Math.cos(angle),Math.sin(angle))};
    const p=THREE.MathUtils.clamp(angle/arc,0,1)*24,i=Math.min(23,Math.floor(p)),t=p-i;
    const normal=samples[i].normal.clone().lerp(samples[i+1].normal,t).normalize();
    const point=samples[i].point.clone().lerp(samples[i+1].point,t);
    if (!frame) return {point,normal};
    const basis=frame.basis.clone();
    basis.premultiply(new THREE.Quaternion().setFromUnitVectors(frame.normal,normal));
    return {point,normal,basis};
  }
  const group=new THREE.Group();group.add(globe);
  let updateMarker;
  if (frame?.stickney) {
    const {center,rim}=frame.stickney(geometry);
    const edge=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(rim),
      new THREE.LineBasicMaterial({color:0xffd68e,transparent:true,opacity:.8,depthWrite:false}));
    edge.name='Stickney rim';
    edge.scale.setScalar(1.002);
    edge.visible=false;
    globe.add(edge);
    const site=center.clone().applyQuaternion(globe.quaternion), eye=new THREE.Vector3();
    updateMarker=camera=>{
      // Only mark the near hemisphere. Depth testing hides occluded rim
      // segments on this irregular surface without per-frame raycasts.
      edge.visible=eye.copy(camera.position).sub(site).dot(site)>0;
    };
  }
  if(card.id==='saturn'){
    const ring=new THREE.Mesh(new THREE.RingGeometry(1.25,2.28,128,10),
      new THREE.MeshBasicMaterial({color:0xe1c69d,transparent:true,opacity:.77,side:THREE.DoubleSide,depthWrite:false}));
    ring.rotation.x=Math.PI/2;globe.add(ring);
  }
  if(card.atmosphere){
    const glow=new THREE.Mesh(new THREE.SphereGeometry(1.014,64,36),new THREE.ShaderMaterial({
      uniforms:{color:{value:new THREE.Color(card.atmosphere.sky.horizon)}},
      transparent:true,side:THREE.BackSide,depthWrite:false,
      vertexShader:`varying vec3 n; varying vec3 eye;
        void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);eye=-p.xyz;gl_Position=projectionMatrix*p;}`,
      fragmentShader:`varying vec3 n;varying vec3 eye;uniform vec3 color;
        void main(){float a=.35*pow(1.-abs(dot(normalize(n),normalize(eye))),2.);gl_FragColor=vec4(color,a);}`
    }));group.add(glow);
  }
  return {group,globe,contactY,sampleSurface,updateMarker,dispose(){generatedMap?.dispose();}};
}

function cloudTexture() {
  const n=64, data=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const a=(x+.5-n/2)/(n/2),b=(y+.5-n/2)/(n/2);
    const radius=Math.sqrt(a*a+b*b)*(.96+.12*Math.sin(7*a-5*b)+.08*Math.cos(12*a+8*b));
    const fade=Math.max(0,Math.min(1,1-radius));
    const i=(y*n+x)*4;data[i]=data[i+1]=data[i+2]=255;data[i+3]=Math.round(255*fade**1.6);
  }
  const texture=new THREE.DataTexture(data,n,n);texture.needsUpdate=true;return texture;
}
export function makeCloudField(world,card,mobile) {
  const tex=cloudTexture(), cloud=new THREE.Group();cloud.name='aerosol and cloud layers';world.add(cloud);
  const base=new THREE.Color(card.atmosphere.sky.horizon);
  const colors=[base.clone().multiplyScalar(.8),base,base.clone().lerp(new THREE.Color(0xf2ddbd),.2)];
  let seed=123904;const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const count=mobile?24:48;
  const probe=card.mode==='probe';
  const items=Array.from({length:count},(_,i)=>{
    const material=new THREE.SpriteMaterial({map:tex,color:colors[i%3],transparent:true,depthWrite:false,opacity:probe?.68:.42,fog:true});
    const sprite=new THREE.Sprite(material),a=random()*Math.PI*2,r=60+random()*420;
    const width=90+random()*300,h=20+random()*52;
    sprite.scale.set(width*(card.id==='jupiter'?1.65:1),h,1);
    const origin=new THREE.Vector3(Math.sin(a)*r,random()*680,Math.cos(a)*r);
    cloud.add(sprite);return {sprite,origin};
  });
  function update(view) {
    const t=view.reduced?0:view.sceneTime??view.time??0,h=view.visualHeight??view.height??0;
    for(const {sprite,origin}of items){
      const speed=card.id==='neptune'?19:card.id==='jupiter'?8:4;
      sprite.position.set((origin.x+t*speed+800)%1600-800,probe?Math.floor((h+175-origin.y%350)/350)*350+origin.y%350:origin.y+Math.max(180,(card.entryHeight??100)*.27),origin.z);
      sprite.material.opacity=probe?.40+.2*Math.sin(origin.y):.33;
    }
  }
  return {group:cloud,update,dispose(){tex.dispose();}};
}
